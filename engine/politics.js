// Regime change (elections, revolutions, coups, consolidation) and wars.
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import {
    listCountries, displayName, addLogEntry, changeCountryParameter, changeWorldParameter, shiftPolitics, changeFollowers, clamp, isAtWar,
    seasonalChance, seasonalAmount, seasonalFactor, turnsInYears, TURNS_PER_YEAR,
} from './world.js';
import { nextRandom } from './random.js';
import { sumMechanic } from './techMechanics.js';
import { relationBetweenStates, computeScore, captureBaseline } from './values.js';
import { raiseBreakingEdgeDecision, raisePeaceOfferDecision } from './decisions.js';
import { MAXIMUM_MARKET_SHARE } from './actions.js';
import { embargoShareFeltBy } from './economy.js';
import {
    theatreBalanceOf, advanceFronts, updateHomeFront, runComputerOperations, isBarredFromWar, heldShareOf,
    DEEP_FRONT, AIR_SUPREMACY_FRONT, BLOCKADE_FRONT,
} from './warfare.js';

const MAJOR_POWERS = ['USA', 'CHN', 'EU', 'IND'];
const SPOILS_MARKET_SHARE_POINTS = 8;      // percentage points of the loser's market a corporation that backed the winner takes

function sigmoid(value) { return 1 / (1 + Math.exp(-value)); }

export function effectiveSurveillance(country) {
    return clamp(country.surveillance * (1 + sumMechanic(country.techs, 'surveillancePower') / 40), 0, 160);
}

// An autocracy whose people want democracy and whose rulers have lost their standing negotiates its way out
// (Spain 1977, Poland 1989). The more of the people want democracy, the less the rulers' standing protects them:
// at half the people the legitimacy must be under 50, and each further point of support raises that bar by
// 0.6 points, up to 75 (at 87% support, under 72). Shown on the country panel, so the numbers live here.
export const NEGOTIATED_TRANSITION_DEMOCRACY_SHARE = 0.5;
const NEGOTIATED_TRANSITION_LEGITIMACY_AT_HALF = 50;
const NEGOTIATED_TRANSITION_LEGITIMACY_PER_SUPPORT = 60;
const NEGOTIATED_TRANSITION_LEGITIMACY_MAXIMUM = 75;
export const NEGOTIATED_TRANSITION_CHANCE_PER_YEAR = 0.3;
// And the people must be pressing for it: without crowds, strikes and petitions no ruler negotiates himself away.
export const NEGOTIATED_TRANSITION_UNREST = 35;
export function negotiatedTransitionLegitimacyOf(country) {
    const supportAboveHalf = Math.max(0, country.politics.democracy - NEGOTIATED_TRANSITION_DEMOCRACY_SHARE);
    return Math.min(NEGOTIATED_TRANSITION_LEGITIMACY_MAXIMUM, NEGOTIATED_TRANSITION_LEGITIMACY_AT_HALF + NEGOTIATED_TRANSITION_LEGITIMACY_PER_SUPPORT * supportAboveHalf);
}
export function isReadyForNegotiatedTransition(country) {
    return country.politics.democracy > NEGOTIATED_TRANSITION_DEMOCRACY_SHARE && country.legitimacy < negotiatedTransitionLegitimacyOf(country) && country.unrest > NEGOTIATED_TRANSITION_UNREST;
}

// Chance per year that unrest turns into a successful revolution.
export function revolutionProbability(country) {
    const pressure = (country.unrest - 55 - Math.min(30, effectiveSurveillance(country) * 0.3)) / 8;
    return sigmoid(pressure) * (1 - country.legitimacy / 100) * 0.35;
}

function strongestOpposition(country, preferredIdeology) {
    if (preferredIdeology) return preferredIdeology !== country.regime && country.politics[preferredIdeology] >= 0.15 ? preferredIdeology : null;
    let best = null;
    let bestShare = -1;
    for (const ideology of POLITICAL_IDEOLOGIES) {
        if (ideology === country.regime) continue;
        if (country.politics[ideology] > bestShare) { bestShare = country.politics[ideology]; best = ideology; }
    }
    return best;
}

// Minor states re-align with the major power they get along with best.
// How much a great power has courted a country (soft power, 0 to 100) weighs in its choice of camp, so that two
// leaders it likes equally are told apart by who has worked for it; the power that brought the new rulers in weighs more.
const COURTING_WEIGHT_IN_BLOC_CHOICE = 0.05;
const INSTIGATOR_WEIGHT_IN_BLOC_CHOICE = 0.05;

// isFreshChoice: a new government that overthrew the old one chooses its camp afresh, without the loyalty of the
// old rulers: their bloc counts for no more than any other.
function realignBloc(world, countryId, isFreshChoice, instigatorId) {
    const country = world.countries[countryId];
    if (country.type !== 'minor') return;
    const formerBloc = country.bloc;
    if (isFreshChoice) country.bloc = null;
    let bestLeader = country.bloc;
    let bestRelation = country.bloc ? relationBetweenStates(world, countryId, country.bloc) + 0.15 : -1;
    for (const majorId of MAJOR_POWERS) {
        if (!world.countries[majorId]) continue;
        const relation = relationBetweenStates(world, countryId, majorId);
        if (relation <= -0.1) continue;
        const courting = ((world.softPower[majorId] || {})[countryId] || 0) / 100;
        const instigatorCamp = instigatorId && world.countries[instigatorId] ? (world.countries[instigatorId].type === 'major' ? instigatorId : world.countries[instigatorId].bloc) : null;
        const appeal = relation + COURTING_WEIGHT_IN_BLOC_CHOICE * courting + (instigatorCamp === majorId ? INSTIGATOR_WEIGHT_IN_BLOC_CHOICE : 0);
        if (appeal > bestRelation) { bestRelation = appeal; bestLeader = majorId; }
    }
    const newBloc = bestRelation > -0.1 ? bestLeader : null;
    country.bloc = formerBloc;
    if (newBloc !== country.bloc) {
        country.bloc = newBloc;
        addLogEntry(world, {
            kind: 'diplomacy', targetId: countryId, importance: 2,
            text: displayName(world, countryId) + (newBloc ? ' realigns with the ' + displayName(world, newBloc) + ' bloc' : ' leaves its bloc'),
        });
    }
}

// Regime changes come in waves (1848, 1989, 2011): a people that frees itself makes every other autocrat's
// subjects wonder, and a democracy that falls to a strongman makes the next one thinkable.
function spreadWave(world, country, previousRegime, newRegime) {
    const wasAutocracy = previousRegime === 'authoritarian' || previousRegime === 'totalitarian';
    const isFree = newRegime === 'democracy' || newRegime === 'alib';
    const weight = clamp(0.5 + Math.sqrt(country.population / 400), 0.5, 1.5);
    if (wasAutocracy && isFree) {
        for (const other of listCountries(world)) {
            if (other.id === country.id || (other.regime !== 'authoritarian' && other.regime !== 'totalitarian')) continue;
            const closeness = other.bloc && other.bloc === country.bloc ? 1 : 0.6;
            shiftPolitics(world, other.id, 'democracy', 0.035 * weight * closeness * (0.4 + other.internetOpenness));
            changeCountryParameter(world, other.id, 'legitimacy', { add: -3 * weight * closeness });
            changeCountryParameter(world, other.id, 'unrest', { add: 3 * weight * closeness });
        }
        addLogEntry(world, { kind: 'regime', targetId: country.id, importance: 2, text: 'A WAVE: the fall of the regime in ' + displayName(world, country.id) + ' shakes every remaining autocracy' });
    } else if (!wasAutocracy && !isFree) {
        for (const other of listCountries(world)) {
            if (other.id === country.id || (other.regime !== 'democracy' && other.regime !== 'alib')) continue;
            shiftPolitics(world, other.id, 'authoritarian', 0.008 * weight);
        }
    }
}

// The bloc of a great power dissolves: its members go their own way and its clients are released.
export function collapseBloc(world, leaderId, reason) {
    let released = 0;
    for (const other of listCountries(world)) {
        if (other.id === leaderId) continue;
        if (other.bloc === leaderId) { other.bloc = null; released++; }
        if (other.patron === leaderId) { other.patron = null; other.dependence[leaderId] = 30; released++; }
    }
    if (released) addLogEntry(world, { kind: 'diplomacy', actorId: leaderId, importance: 3, text: 'BLOC COLLAPSE: the bloc of ' + displayName(world, leaderId) + ' dissolves — ' + reason });
    return released;
}

// The peace settlement: those who stood with the winner are paid, in proportion to having been there.
function distributeSpoils(world, war, winnerId, loserId, winningSupporters) {
    for (const supporterId of winningSupporters) {
        const supporter = world.countries[supporterId];
        if (!supporter) continue;
        supporter.powerPoints += 40;
        supporter.contribution = (supporter.contribution || 0) + 12;
        supporter.warsWon = (supporter.warsWon || 0) + 1;
        changeCountryParameter(world, supporterId, 'legitimacy', { add: 3 });
        changeCountryParameter(world, supporterId, 'gdp', { multiply: 1.01 });
        addLogEntry(world, { kind: 'war', actorId: supporterId, targetId: loserId, importance: 2, text: 'SPOILS: ' + displayName(world, supporterId) + ' sits at the victors’ table (+40 PP)' });
    }
    const backers = war.backers || {};
    for (const nonStateId of backers[winnerId] || []) {
        const movement = world.nonStateActors[nonStateId];
        if (!movement) continue;   // a corporation: paid below
        movement.powerPoints += 50;
        delete movement.bannedIn[winnerId];
        delete movement.bannedIn[loserId];
        changeFollowers(world, loserId, nonStateId, 0.03);
        changeFollowers(world, winnerId, nonStateId, 0.015);
        addLogEntry(world, { kind: 'war', actorId: nonStateId, targetId: loserId, importance: 2, text: 'SPOILS: ' + displayName(world, nonStateId) + ' backed the winner and enters ' + displayName(world, loserId) + ' with the victors (+50 PP)' });
    }
    for (const nonStateId of backers[loserId] || []) if (world.nonStateActors[nonStateId]) changeFollowers(world, winnerId, nonStateId, -0.01);
    for (const corporationId of backers[winnerId] || []) {
        const corporation = world.corporations[corporationId];
        if (!corporation) continue;
        corporation.powerPoints += 50;
        delete corporation.bannedIn[loserId];
        corporation.shares[loserId] = clamp((corporation.shares[loserId] || 0) + SPOILS_MARKET_SHARE_POINTS, 0, MAXIMUM_MARKET_SHARE);
        addLogEntry(world, { kind: 'war', actorId: corporationId, targetId: loserId, importance: 2, text: 'SPOILS: ' + displayName(world, corporationId) + ' fought beside the winner and takes a share of the market of ' + displayName(world, loserId) + ' (+50 PP)' });
    }
}

// A great power beaten in war loses its bloc with the war (1918, 1945).
function defeatOf(world, loserId) {
    const loser = world.countries[loserId];
    loser.lastWarLostTurn = world.turn;
    if (loser.type === 'major') collapseBloc(world, loserId, 'it lost the war');
}

// A state becomes the client of a patron: it counts toward the patron's sphere and pays tribute.
export function makeClient(world, patronId, countryId, how) {
    const country = world.countries[countryId];
    const patron = world.countries[patronId];
    if (!country || !patron || country.type === 'major' || country.patron === patronId || patronId === countryId) return false;
    country.patron = patronId;
    country.dependence = country.dependence || {};
    country.dependence[patronId] = 100;
    if (patron.type === 'major') country.bloc = patronId;
    addLogEntry(world, {
        kind: 'diplomacy', actorId: patronId, targetId: countryId, importance: 2,
        text: 'CLIENT STATE: ' + displayName(world, countryId) + ' — ' + (how || 'it now answers to') + ' ' + displayName(world, patronId),
    });
    return true;
}

// options.isSelfTransformation: the rulers change their own system. They keep their patron, their clients and their
// standing at home: nothing was overthrown, so there is no fresh mandate and no honeymoon either.
export function forceRegimeChange(world, countryId, newRegime, cause, instigatorId, options) {
    const country = world.countries[countryId];
    if (!country || country.regime === newRegime) return false;
    const isSelfTransformation = Boolean(options && options.isSelfTransformation);
    const previousRegime = country.regime;
    country.regime = newRegime;
    if (!isSelfTransformation) releaseTiesOfFallenRegime(world, country, instigatorId);
    // The new rulers command at least a plurality.
    let largestOther = 0;
    for (const ideology of POLITICAL_IDEOLOGIES) if (ideology !== newRegime) largestOther = Math.max(largestOther, country.politics[ideology]);
    if (country.politics[newRegime] < largestOther + 0.03) shiftPolitics(world, countryId, newRegime, largestOther + 0.03 - country.politics[newRegime]);
    if (isSelfTransformation) {
        country.lastSelfTransformationTurn = world.turn;
    } else {
        country.legitimacy = clamp(Math.max(50, country.legitimacy * 0.4 + 30), 0, 100);
        country.lastRegimeChangeTurn = world.turn;
        country.unrest = clamp(country.unrest - 15, 0, 100);
        country.stateCreed = null;
    }
    // skipsBlocChoice: the caller places the country in a camp itself (a surrender to the victor's camp), so the new
    // rulers do not choose one first, and the news tells one move, not two.
    return finishRegimeChange(world, country, previousRegime, newRegime, cause, instigatorId, !isSelfTransformation, Boolean(options && options.skipsBlocChoice));
}

function releaseTiesOfFallenRegime(world, country, instigatorId) {
    const countryId = country.id;
    // The old rulers' debts die with them: the patron loses its client, corporations lose half their hold,
    // and the clients of a fallen patron go free.
    if (country.patron) {
        addLogEntry(world, { kind: 'diplomacy', actorId: country.patron, targetId: countryId, importance: 2, text: displayName(world, country.patron) + ' loses its client ' + displayName(world, countryId) });
    }
    country.patron = null;
    country.dependence = {};
    for (const corporation of Object.values(world.corporations)) {
        if (corporation.influence && corporation.influence[countryId] && corporation.id !== instigatorId) corporation.influence[countryId] *= 0.5;
    }
    for (const other of listCountries(world)) {
        if (other.patron === countryId) { other.patron = null; other.dependence = {}; }
    }
    // A movement sheltered by the old rulers loses its base with them.
    for (const nonStateActor of Object.values(world.nonStateActors)) {
        if (nonStateActor.sanctuary !== countryId) continue;
        nonStateActor.sanctuary = null;
        addLogEntry(world, { kind: 'diplomacy', actorId: nonStateActor.id, targetId: countryId, importance: 2, text: displayName(world, nonStateActor.id) + ' loses its sanctuary in ' + displayName(world, countryId) });
    }
}

function finishRegimeChange(world, country, previousRegime, newRegime, cause, instigatorId, wasOverthrown, skipsBlocChoice) {
    const countryId = country.id;
    world.stats.regimeChanges.push({ turn: world.turn, year: world.year, countryId: countryId, from: previousRegime, to: newRegime, cause: cause, instigatorId: instigatorId || null });
    addLogEntry(world, {
        kind: 'regime', targetId: countryId, importance: 3,
        text: displayName(world, countryId) + ': ' + IDEOLOGY_LABELS[previousRegime] + ' → ' + IDEOLOGY_LABELS[newRegime] + ' (' + cause + ')',
    });
    spreadWave(world, country, previousRegime, newRegime);
    country.factions = null;
    const fellFromAutocracy = previousRegime === 'authoritarian' || previousRegime === 'totalitarian';
    if (country.type === 'major' && fellFromAutocracy && (newRegime === 'democracy' || newRegime === 'alib')) {
        // 1989–91: when the great power of an order falls, the order goes with it.
        world.stats.majorAutocraciesFallen = (world.stats.majorAutocraciesFallen || 0) + 1;
        collapseBloc(world, countryId, 'its centre has fallen');
        for (const other of listCountries(world)) {
            if (other.id === countryId || (other.regime !== 'authoritarian' && other.regime !== 'totalitarian')) continue;
            changeCountryParameter(world, other.id, 'legitimacy', { add: -15 });
            changeCountryParameter(world, other.id, 'unrest', { add: 12 });
            shiftPolitics(world, other.id, 'democracy', 0.08);
        }
        addLogEntry(world, { kind: 'regime', targetId: countryId, importance: 3, text: 'THE WALL COMES DOWN: with ' + displayName(world, countryId) + ' free, every remaining autocracy trembles' });
    }
    if (world.player && world.player.id === countryId && world.player.ideology && newRegime !== world.player.ideology) {
        country.ousted = true;
        world.status = 'ended';
        world.endReason = 'ousted';
        addLogEntry(world, { kind: 'ending', targetId: countryId, importance: 3, text: 'Your ' + IDEOLOGY_LABELS[world.player.ideology] + ' government has fallen (' + cause + ').' });
    }
    if (!skipsBlocChoice) realignBloc(world, countryId, wasOverthrown, instigatorId);
    return true;
}

// A government deliberately transforms itself. A state player keeps playing under the new ideology;
// the score earned so far is carried over and measured afresh from here.
export function transformRegime(world, countryId, newRegime, cause) {
    const isPlayerCountry = world.player && world.player.id === countryId;
    if (isPlayerCountry) {
        world.player.scoreCarry = computeScore(world, countryId).score;
        world.player.ideology = newRegime;
    }
    const changed = forceRegimeChange(world, countryId, newRegime, cause, null, { isSelfTransformation: true });
    if (isPlayerCountry) captureBaseline(world, countryId);
    return changed;
}

// Rolls a revolution. options: { bonus, cause, preferredIdeology, seasonal }
// seasonal: the regular roll of one season, at the seasonal share of the yearly chance; events roll once at the full chance.
export function attemptRevolution(world, countryId, options) {
    const settings = options || {};
    const country = world.countries[countryId];
    const inHoneymoon = country.lastRegimeChangeTurn !== undefined && world.turn - country.lastRegimeChangeTurn < turnsInYears(3);
    if (inHoneymoon) return false;
    const annualProbability = clamp(revolutionProbability(country) + (settings.bonus || 0), 0, 0.9);
    const probability = settings.seasonal ? seasonalChance(annualProbability) : annualProbability;
    if (nextRandom(world) >= probability) return false;
    const winner = strongestOpposition(country, settings.preferredIdeology);
    if (!winner) return false;
    // Elected governments have a safety valve: unless a third of the people want another system,
    // the street brings down the government, not the constitution.
    const elected = country.regime === 'democracy' || country.regime === 'alib';
    if (elected && !settings.preferredIdeology && country.politics[winner] < 0.33) {
        changeCountryParameter(world, countryId, 'legitimacy', { add: 8 });
        changeCountryParameter(world, countryId, 'unrest', { add: -12 });
        country.lastRegimeChangeTurn = world.turn;
        addLogEntry(world, { kind: 'regime', targetId: countryId, importance: 1, text: displayName(world, countryId) + ': the government falls to the street; a new one is elected' });
        return false;
    }
    changeCountryParameter(world, countryId, 'infrastructure', { add: -3 });
    changeCountryParameter(world, countryId, 'gdp', { multiply: 0.97 });
    world.stats.revolutions++;
    return forceRegimeChange(world, countryId, winner, settings.cause || 'revolution', settings.instigatorId);
}

export function attemptCoup(world, countryId, cause) {
    const country = world.countries[countryId];
    const newRegime = country.regime === 'authoritarian' && country.legitimacy >= 18 ? 'totalitarian' : 'authoritarian';
    world.stats.coups++;
    return forceRegimeChange(world, countryId, newRegime, cause || 'military coup');
}

export function holdElection(world, countryId, cause) {
    const country = world.countries[countryId];
    if (country.regime !== 'democracy' && country.regime !== 'alib') return false;
    let winner = country.regime;
    // The governing side has the advantage of office, the more so the better it is thought of.
    const incumbencyMargin = 0.03 + 0.05 * country.legitimacy / 100;
    for (const ideology of POLITICAL_IDEOLOGIES) if (country.politics[ideology] > country.politics[winner] + incumbencyMargin) winner = ideology;
    if (winner === country.regime) return false;
    return forceRegimeChange(world, countryId, winner, cause || 'election');
}

// Regular political life of every country, each season. Chances below are per year.
export function updateRegimes(world) {
    const countries = listCountries(world);
    countries.forEach(function (country, index) {
        if (world.status !== 'running') return;
        if (country.machineRule) return;   // no elections, coups or revolutions under machine rule: only war changes it
        const regime = country.regime;
        // Elections every 4 years in the autumn, staggered between countries.
        if ((regime === 'democracy' || regime === 'alib') && (world.year + index) % 4 === 0 && world.season === TURNS_PER_YEAR - 1) {
            if (holdElection(world, country.id, 'election')) return;
        }
        // Revolutions.
        if (attemptRevolution(world, country.id, { cause: 'revolution', seasonal: true })) return;
        // Military coups in failing states.
        if (country.legitimacy < 25 && (country.regime !== 'totalitarian' || country.legitimacy < 18)) {
            const coupProbability = 0.06 * (25 - country.legitimacy) / 25 * (country.unrest > 50 ? 1.5 : 1);
            if (nextRandom(world) < seasonalChance(coupProbability)) { attemptCoup(world, country.id, 'military coup'); return; }
        }
        // Consolidation: an authoritarian surveillance state hardens into totalitarianism.
        const isPlayerCountry = world.player && world.player.id === country.id;
        if (!isPlayerCountry && regime === 'authoritarian' && effectiveSurveillance(country) > 85 && country.politics.totalitarian > country.politics.authoritarian * 0.7) {
            if (nextRandom(world) < seasonalChance(0.25)) { forceRegimeChange(world, country.id, 'totalitarian', 'self-coup: total control'); return; }
        }
        // Thaw: a totalitarian state that loosens its grip.
        if (!isPlayerCountry && regime === 'totalitarian' && country.surveillance < 55 && country.politics.totalitarian < 0.25) {
            if (nextRandom(world) < seasonalChance(0.2)) { forceRegimeChange(world, country.id, 'authoritarian', 'the thaw'); return; }
        }
        // Autocracies whose people turned against them peacefully transition.
        if ((regime === 'authoritarian' || regime === 'totalitarian') && isReadyForNegotiatedTransition(country)) {
            if (nextRandom(world) < seasonalChance(NEGOTIATED_TRANSITION_CHANCE_PER_YEAR)) forceRegimeChange(world, country.id, 'democracy', 'negotiated transition');
        }
    });
}

// ── Wars ────────────────────────────────────────────────────────────────────

// Attacker strength ÷ expected defender strength (home advantage and the defender's bloc leader included).
export function warOdds(world, attackerId, defenderId) {
    const defender = world.countries[defenderId];
    const defenderSupporters = defender.bloc && defender.bloc !== defenderId && defender.bloc !== attackerId ? [defender.bloc] : [];
    return sideStrength(world, attackerId, [], 100) / Math.max(0.1, 1.5 * sideStrength(world, defenderId, defenderSupporters, 100));
}

// reasonText: why the war is fought ("over the Taiwan Strait"). A war a computer-played state opens always has one.
export function startWar(world, attackerId, defenderId, reasonText) {
    if (isAtWar(world, attackerId) && world.wars.some(function (war) {
        return (war.attacker === attackerId && war.defender === defenderId) || (war.attacker === defenderId && war.defender === attackerId);
    })) return null;
    const defender = world.countries[defenderId];
    const war = {
        id: world.nextWarId++, attacker: attackerId, defender: defenderId,
        attackerSupporters: [], defenderSupporters: [], attackerMorale: 100, defenderMorale: 100, startTurn: world.turn,
        reason: reasonText || null,
    };
    // The defender's bloc leader stands by its ally.
    if (defender.bloc && defender.bloc !== defenderId && defender.bloc !== attackerId && world.countries[defender.bloc]) {
        war.defenderSupporters.push(defender.bloc);
    }
    world.wars.push(war);
    world.countries[attackerId].lastWarTurn = world.turn;
    changeWorldParameter(world, 'globalTension', { add: 10 });
    addLogEntry(world, {
        kind: 'war', actorId: attackerId, targetId: defenderId, importance: 3, reasoned: Boolean(reasonText),
        text: 'WAR: ' + displayName(world, attackerId) + ' attacks ' + displayName(world, defenderId) + (reasonText ? ' — ' + reasonText : ''),
    });
    return war;
}

// isFullEntry: the state fights the war with its own armies instead of sending arms and money.
export function joinWar(world, war, countryId, side, isFullEntry) {
    // A state that made a separate peace stays out of this war for some years.
    if (isBarredFromWar(world, war, countryId)) return;
    if (side === 'attacker') war.attackerSupporters.push(countryId);
    else war.defenderSupporters.push(countryId);
    if (isFullEntry) { commitToWar(world, war, countryId, side); return; }
    const helpedId = side === 'attacker' ? war.attacker : war.defender;
    addLogEntry(world, { kind: 'war', actorId: countryId, importance: 2, text: displayName(world, countryId) + ' sends arms and money to ' + displayName(world, helpedId) + ' (' + displayName(world, war.attacker) + ' vs ' + displayName(world, war.defender) + ')' });
}

// A state that sends its own armies into a war changes it at once: the side it joins takes heart and the other side
// loses it, by as much as the newcomer's army weighs against the army it now faces. From then on it fights and bleeds.
const ENTRY_MORALE_SHOCK = 20;              // morale points, for a newcomer as strong as the main enemy it faces
export function commitToWar(world, war, countryId, side) {
    war.committed = war.committed || [];
    if (war.committed.includes(countryId) || isBarredFromWar(world, war, countryId)) return;
    war.committed.push(countryId);
    const newcomer = world.countries[countryId];
    const enemyMain = world.countries[side === 'attacker' ? war.defender : war.attacker];
    const weightAgainstEnemy = enemyMain ? newcomer.military * COMMITTED_SHARE_OF_ARMY / Math.max(1, enemyMain.military) : 1;
    const enemyMoraleLoss = Math.round(clamp(ENTRY_MORALE_SHOCK * weightAgainstEnemy, 5, 35));
    const ownMoraleGain = Math.round(enemyMoraleLoss / 2);
    const ownMoraleKey = side + 'Morale', enemyMoraleKey = otherSide(side) + 'Morale';
    war[ownMoraleKey] = clamp(war[ownMoraleKey] + ownMoraleGain, 0, 100);
    war[enemyMoraleKey] = clamp(war[enemyMoraleKey] - enemyMoraleLoss, 0, 100);
    const helpedId = side === 'attacker' ? war.attacker : war.defender;
    addLogEntry(world, { kind: 'war', actorId: countryId, importance: 3, text: 'ESCALATION: ' + displayName(world, countryId) + ' sends its own armies to fight beside ' + displayName(world, helpedId)
        + ' (' + displayName(world, war.attacker) + ' vs ' + displayName(world, war.defender) + '). ' + displayName(world, enemyMain.id) + '\'s morale falls by ' + enemyMoraleLoss + ', ' + displayName(world, helpedId) + '\'s rises by ' + ownMoraleGain });
}

export const COMMITTED_SHARE_OF_ARMY = 0.5;   // a state that has entered a war fights it with half its army
const BACKER_SHARE_OF_ARMY = 0.06;            // one that only sends arms and money adds this much
export function sideStrength(world, mainId, supporterIds, morale, committedIds) {
    const main = world.countries[mainId];
    let strength = main.military * (1 + sumMechanic(main.techs, 'militaryPower') / 30) * (0.4 + 0.6 * morale / 100);
    for (const supporterId of supporterIds) {
        const supporter = world.countries[supporterId];
        // A state that has entered the war fights it; a backer sends arms and money.
        const committedShare = committedIds && committedIds.includes(supporterId) ? COMMITTED_SHARE_OF_ARMY : BACKER_SHARE_OF_ARMY;
        if (supporter) strength += committedShare * supporter.military * (1 + sumMechanic(supporter.techs, 'militaryPower') / 30);
    }
    return strength;
}

// ── Taking part in a war from outside: embargo, lend-lease, direct support ──

export const BREAKING_EDGE_MORALE = 30;    // below this a side may break at any time
const EMBARGO_WEIGHT_CAP = 0.5;            // all embargoes on one belligerent together
const EMBARGO_STRENGTH_LOSS = 0.5;         // share of fighting strength lost at an embargo weight of 1
const EMBARGO_GDP_LOSS_PER_YEAR = 0.08;    // share of the economy lost each year at an embargo weight of 1
const LOAN_REPAYMENT_FACTOR = 1.5;         // a lender is repaid this many times what it lent, from the reparations
const WAR_TERMS = {
    capitulation: { incomeShare: 0.3, years: 8 },
    reparations: { incomeShare: 0.2, years: 5 },
};
// Chance that a computer-played government at the breaking edge asks for peace, when it considers it (once a year).
const PEACE_SEEKING_CHANCE = { democracy: 0.7, alib: 0.7, authoritarian: 0.5, totalitarian: 0.3 };

export function sideOfBelligerent(war, countryId) {
    return war.attacker === countryId ? 'attacker' : war.defender === countryId ? 'defender' : null;
}
function otherSide(side) { return side === 'attacker' ? 'defender' : 'attacker'; }
function moraleOf(war, side) { return side === 'attacker' ? war.attackerMorale : war.defenderMorale; }

// The war in which this country is one of the two main belligerents, or null.
export function warOfBelligerent(world, countryId) {
    return world.wars.find(function (war) { return war.attacker === countryId || war.defender === countryId; }) || null;
}

// How heavily a belligerent is embargoed: 0 … EMBARGO_WEIGHT_CAP.
export function embargoWeightOn(war, countryId) {
    let weight = 0;
    for (const embargo of (war.embargoes || {})[countryId] || []) weight += embargo.weight;
    return Math.min(EMBARGO_WEIGHT_CAP, weight);
}

// What companies and movements add to a belligerent's strength: lenders a little, those who fight beside it more.
function nonStateSupportFactorOf(war, countryId) {
    const lenderCount = (war.loans || []).filter(function (loan) { return loan.borrowerId === countryId && !loan.isState; }).length;
    const fighterCount = ((war.backers || {})[countryId] || []).length;
    return 1 + Math.min(0.15, 0.05 * lenderCount) + Math.min(0.2, 0.1 * fighterCount);
}

// The fighting strength of one side this season: its armies and allies, less what embargoes deny it.
export function warStrengthOf(world, war, side) {
    const mainId = side === 'attacker' ? war.attacker : war.defender;
    const supporters = side === 'attacker' ? war.attackerSupporters : war.defenderSupporters;
    const homeAdvantage = side === 'defender' ? 1.5 : 1;
    return homeAdvantage * sideStrength(world, mainId, supporters, moraleOf(war, side), war.committed)
        * (1 - EMBARGO_STRENGTH_LOSS * embargoWeightOn(war, mainId) * embargoShareFeltBy(world, world.countries[mainId])) * nonStateSupportFactorOf(war, mainId);
}

// The same strength taken apart, for the war room: the army of the main belligerent and what multiplies it, what each
// state beside it adds, and what multiplies the whole. strength equals warStrengthOf.
export const HOME_SOIL_STRENGTH_FACTOR = 1.5;
export const MORALE_STRENGTH_FLOOR = 0.4;   // an army with no morale left still fights with this share of its strength
export { BACKER_SHARE_OF_ARMY };
export function warStrengthPartsOf(world, war, side) {
    const mainId = side === 'attacker' ? war.attacker : war.defender;
    const main = world.countries[mainId];
    const committed = war.committed || [];
    const morale = moraleOf(war, side);
    const technologyFactor = 1 + sumMechanic(main.techs, 'militaryPower') / 30;
    const moraleFactor = MORALE_STRENGTH_FLOOR + (1 - MORALE_STRENGTH_FLOOR) * morale / 100;
    const mainStrength = main.military * technologyFactor * moraleFactor;
    const supporters = [];
    let armiesStrength = mainStrength;
    for (const supporterId of side === 'attacker' ? war.attackerSupporters : war.defenderSupporters) {
        const supporter = world.countries[supporterId];
        if (!supporter) continue;
        const isFighting = committed.includes(supporterId);
        const armyShare = isFighting ? COMMITTED_SHARE_OF_ARMY : BACKER_SHARE_OF_ARMY;
        const supporterTechnologyFactor = 1 + sumMechanic(supporter.techs, 'militaryPower') / 30;
        const strength = armyShare * supporter.military * supporterTechnologyFactor;
        supporters.push({ countryId: supporterId, isFighting: isFighting, armySize: supporter.military, armyShare: armyShare, technologyFactor: supporterTechnologyFactor, strength: strength });
        armiesStrength += strength;
    }
    const homeSoilFactor = side === 'defender' ? HOME_SOIL_STRENGTH_FACTOR : 1;
    const embargoFactor = 1 - EMBARGO_STRENGTH_LOSS * embargoWeightOn(war, mainId) * embargoShareFeltBy(world, main);
    const nonStateFactor = nonStateSupportFactorOf(war, mainId);
    return {
        countryId: mainId, armySize: main.military, morale: morale, technologyFactor: technologyFactor, moraleFactor: moraleFactor, mainStrength: mainStrength,
        supporters: supporters, armiesStrength: armiesStrength, homeSoilFactor: homeSoilFactor, embargoFactor: embargoFactor, nonStateFactor: nonStateFactor,
        strength: homeSoilFactor * armiesStrength * embargoFactor * nonStateFactor,
    };
}

// What moves the morale of one side this season, as named causes in morale points a year.
// attackerShare: the attacker's share of the fighting strength on the field (0…1).
export function moraleCausesOf(world, war, side, attackerShare) {
    const mainId = side === 'attacker' ? war.attacker : war.defender;
    const main = world.countries[mainId];
    const supporters = side === 'attacker' ? war.attackerSupporters : war.defenderSupporters;
    const ownShare = side === 'attacker' ? attackerShare : 1 - attackerShare;
    const causes = [];
    function addCause(label, pointsPerYear) { if (Math.abs(pointsPerYear) >= 0.05) causes.push({ label: label, pointsPerYear: pointsPerYear }); }
    addCause('the war drags on', side === 'attacker' ? -6 : -4);
    const balance = 50 * (ownShare - 0.5);
    addCause(balance >= 0 ? 'the fighting goes well' : 'the fighting goes badly', balance);
    if (side === 'defender' && world.turn - war.startTurn < turnsInYears(2)) addCause('it defends its own soil', 2);
    if (main.unrest > 50) addCause('unrest at home', -0.15 * (main.unrest - 50));
    if (main.legitimacy < 40) addCause('the government is not believed', -0.15 * (40 - main.legitimacy));
    if ((main.alienation || 0) > 50) addCause('a people that no longer cares', -0.1 * (main.alienation - 50));
    addCause('embargo', -16 * embargoWeightOn(war, mainId) * embargoShareFeltBy(world, main));
    const lenderCount = (war.loans || []).filter(function (loan) { return loan.borrowerId === mainId; }).length;
    addCause('lend-lease', Math.min(6, 2 * lenderCount));
    const committed = war.committed || [];
    const allyCount = supporters.filter(function (supporterId) { return committed.includes(supporterId); }).length + ((war.backers || {})[mainId] || []).length;
    addCause('allies fight beside it', Math.min(6, 3 * allyCount));
    // The fronts of the last season (warfare.js): the land lost, the sky and the sea ruled by the enemy.
    const landHeld = heldShareOf(war, side, 'land');
    if (landHeld < 100 - DEEP_FRONT) addCause(side === 'defender' ? 'the enemy holds its land' : 'its armies are thrown back', -0.25 * (100 - DEEP_FRONT - landHeld));
    if (heldShareOf(war, otherSide(side), 'air') >= AIR_SUPREMACY_FRONT) addCause('bombed from the air', -2);
    if (heldShareOf(war, otherSide(side), 'sea') >= BLOCKADE_FRONT) addCause('blockaded at sea', -2);
    return causes;
}

// ── Reparations ─────────────────────────────────────────────────────────────

function baseAnnualIncomeOf(country) { return 70 + 20 * Math.log10(Math.max(1, country.gdp)); }

// The loser pays a share of its income for years. Those who lent to the winner are repaid first.
function imposeReparations(world, war, winnerId, loserId, termsId) {
    const terms = WAR_TERMS[termsId];
    const loser = world.countries[loserId];
    const creditors = (war.loans || []).filter(function (loan) { return loan.borrowerId === winnerId; })
        .map(function (loan) { return { actorId: loan.lenderId, owed: LOAN_REPAYMENT_FACTOR * loan.amount }; });
    world.reparations = world.reparations || [];
    world.reparations.push({
        payerId: loserId, receiverId: winnerId, creditors: creditors,
        annualPayment: terms.incomeShare * baseAnnualIncomeOf(loser), endTurn: world.turn + turnsInYears(terms.years),
    });
    return terms;
}

function payActor(world, actorId, amount) {
    const actor = world.countries[actorId] || world.corporations[actorId] || world.nonStateActors[actorId];
    if (actor) actor.powerPoints += amount;
}

function updateReparations(world) {
    if (!world.reparations || !world.reparations.length) return;
    for (const reparation of world.reparations) {
        const payer = world.countries[reparation.payerId];
        if (!payer || payer.machineRule) { reparation.endTurn = 0; continue; }
        let payment = Math.min(Math.max(0, payer.powerPoints), seasonalAmount(reparation.annualPayment));
        payer.powerPoints -= payment;
        changeCountryParameter(world, payer.id, 'gdp', { multiply: seasonalFactor(0.995) });
        for (const creditor of reparation.creditors) {
            if (payment <= 0 || creditor.owed <= 0) continue;
            const repaid = Math.min(creditor.owed, payment);
            creditor.owed -= repaid;
            payment -= repaid;
            payActor(world, creditor.actorId, repaid);
        }
        if (payment > 0) payActor(world, reparation.receiverId, payment);
    }
    const finished = world.reparations.filter(function (reparation) { return reparation.endTurn <= world.turn; });
    for (const reparation of finished) {
        if (reparation.endTurn > 0) addLogEntry(world, { kind: 'war', actorId: reparation.payerId, targetId: reparation.receiverId, importance: 1, text: displayName(world, reparation.payerId) + ' has paid its last reparations to ' + displayName(world, reparation.receiverId) });
    }
    world.reparations = world.reparations.filter(function (reparation) { return reparation.endTurn > world.turn; });
}

// What a country pays and receives in reparations each year: { paying, receiving } in power points.
export function reparationsOf(world, actorId) {
    let paying = 0;
    let receiving = 0;
    for (const reparation of world.reparations || []) {
        if (reparation.payerId === actorId) paying += reparation.annualPayment;
        const outstanding = reparation.creditors.reduce(function (sum, creditor) { return sum + creditor.owed; }, 0);
        if (reparation.receiverId === actorId && outstanding <= 0) receiving += reparation.annualPayment;
        if (reparation.creditors.some(function (creditor) { return creditor.actorId === actorId && creditor.owed > 0; })) receiving += reparation.annualPayment;
    }
    return { paying: paying, receiving: receiving };
}

// ── How a war ends ──────────────────────────────────────────────────────────
// A world war is not over in a season: the war in which the great powers meet cannot end until it has lasted this long
// as a world war. Until then no side capitulates, sues for peace or agrees to a ceasefire.
const WORLD_WAR_MINIMUM_SEASONS = 4;
export function isYoungWorldWar(world, war) {
    return Boolean(world.worldWar) && world.worldWar.warId === war.id && world.turn - world.worldWar.startTurn < WORLD_WAR_MINIMUM_SEASONS;
}
// outcome: 'attacker' | 'defender' (who won) | 'armistice'
// termsId: 'capitulation' — the loser's armies or home front have broken: reparations, and its regime is replaced
//          'reparations'  — the loser sued for peace: it pays, and its government is discredited
//          'ceasefire'    — nobody won; nothing is paid
export function endWar(world, war, outcome, termsId) {
    const attacker = world.countries[war.attacker];
    const defender = world.countries[war.defender];
    const terms = outcome === 'armistice' ? 'ceasefire' : (termsId || 'capitulation');
    world.wars = world.wars.filter(function (candidate) { return candidate.id !== war.id; });
    // Recorded for the rules of world war and of the machine states, which settle what the war decided.
    const warResult = { warId: war.id, attacker: war.attacker, defender: war.defender, attackerSupporters: war.attackerSupporters.slice(), defenderSupporters: war.defenderSupporters.slice(), outcome: outcome, terms: terms };
    const isMachineWar = Boolean(attacker.machineRule || defender.machineRule);
    if (world.warResults) world.warResults.push(warResult);
    if (isMachineWar && world.machineWarResults) world.machineWarResults.push(warResult);
    world.stats.warsEnded = (world.stats.warsEnded || 0) + 1;
    world.stats.warEndings = world.stats.warEndings || {};
    world.stats.warEndings[terms] = (world.stats.warEndings[terms] || 0) + 1;

    if (terms === 'ceasefire') {
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: -3 });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: -2 });
        const lostLoanCount = (war.loans || []).length;
        addLogEntry(world, {
            kind: 'war', actorId: war.attacker, targetId: war.defender, importance: 2,
            text: 'CEASEFIRE: ' + displayName(world, war.attacker) + ' and ' + displayName(world, war.defender) + ' stop fighting. Nobody has won and nothing is paid' + (lostLoanCount ? '; what was lent to them is lost' : ''),
        });
        return;
    }

    const winnerId = outcome === 'attacker' ? war.attacker : war.defender;
    const loserId = outcome === 'attacker' ? war.defender : war.attacker;
    const winner = world.countries[winnerId];
    const loser = world.countries[loserId];
    const winningSupporters = outcome === 'attacker' ? war.attackerSupporters : war.defenderSupporters;
    const reparationTerms = isMachineWar ? null : imposeReparations(world, war, winnerId, loserId, terms);
    const reparationText = reparationTerms ? ' It pays reparations for ' + reparationTerms.years + ' years' + ((war.loans || []).some(function (loan) { return loan.borrowerId === winnerId; }) ? ', the lenders of the winner first' : '') + '.' : '';
    winner.warsWon = (winner.warsWon || 0) + 1;
    loser.lastWarLostTurn = world.turn;

    if (terms === 'reparations') {
        changeCountryParameter(world, winnerId, 'legitimacy', { add: 6 });
        changeCountryParameter(world, loserId, 'legitimacy', { add: -15 });
        changeCountryParameter(world, loserId, 'unrest', { add: 6 });
        distributeSpoils(world, war, winnerId, loserId, winningSupporters);
        addLogEntry(world, {
            kind: 'war', actorId: winnerId, targetId: loserId, importance: 3,
            text: 'PEACE WITH REPARATIONS: ' + displayName(world, loserId) + ' sues for peace and ' + displayName(world, winnerId) + ' accepts.' + reparationText + ' Its government survives, discredited',
        });
        return;
    }

    // Unconditional capitulation.
    changeCountryParameter(world, winnerId, 'legitimacy', { add: 8 });
    changeCountryParameter(world, loserId, 'legitimacy', { add: -15 });
    changeCountryParameter(world, loserId, 'unrest', { add: 10 });
    if (outcome === 'attacker') changeCountryParameter(world, loserId, 'infrastructure', { add: -5 });
    if (!isMachineWar) shiftPolitics(world, loserId, winner.regime, 0.15);
    defeatOf(world, loserId);
    distributeSpoils(world, war, winnerId, loserId, winningSupporters);
    addLogEntry(world, {
        kind: 'war', actorId: winnerId, targetId: loserId, importance: 3,
        text: 'UNCONDITIONAL CAPITULATION: ' + displayName(world, loserId) + ' surrenders to ' + displayName(world, winnerId) + '.' + reparationText + (isMachineWar ? '' : ' Its regime does not survive the defeat'),
    });
    // The state that surrenders unconditionally goes over to the camp of its conqueror (Germany and Japan after 1945).
    const winnerCamp = winner.type === 'major' ? winner.id : winner.bloc;
    const goesToVictorCamp = !isMachineWar && loser.type === 'minor' && Boolean(winnerCamp);
    if (!isMachineWar && loser.regime !== winner.regime) forceRegimeChange(world, loserId, winner.regime, 'unconditional capitulation', winnerId, { skipsBlocChoice: goesToVictorCamp });
    if (!isMachineWar && loser.type === 'minor' && winnerCamp && loser.bloc !== winnerCamp) {
        loser.bloc = winnerCamp;
        addLogEntry(world, { kind: 'diplomacy', actorId: winnerId, targetId: loserId, importance: 3, text: displayName(world, loserId) + ' goes over to the ' + displayName(world, winnerCamp) + ' bloc, the camp of the victor' });
    }
    // An autocratic conqueror keeps what it took.
    if (!isMachineWar && outcome === 'attacker' && (winner.regime === 'authoritarian' || winner.regime === 'totalitarian')) makeClient(world, winnerId, loserId, 'occupied by');
}

function isPlayerCountry(world, countryId) { return Boolean(world.player && world.player.id === countryId); }

// A side asks for peace. The stronger side accepts reparations, or refuses and demands capitulation.
// Returns 'peace' | 'refused' | 'awaiting' (the player is asked).
export function offerPeace(world, war, suingSide) {
    const strongerSide = otherSide(suingSide);
    const suingId = war[suingSide];
    const strongerId = war[strongerSide];
    const stronger = world.countries[strongerId];
    war.nextPeaceTurn = world.turn + TURNS_PER_YEAR;
    if (isYoungWorldWar(world, war)) {
        addLogEntry(world, { kind: 'war', actorId: suingId, targetId: strongerId, importance: 1, text: displayName(world, suingId) + ' sues for peace; the great powers have only begun their war, and it goes on' });
        return 'refused';
    }
    if (isPlayerCountry(world, strongerId) && raisePeaceOfferDecision(world, war, suingSide)) return 'awaiting';
    const isHard = Boolean(stronger.machineRule) || stronger.regime === 'authoritarian' || stronger.regime === 'totalitarian';
    if (!isPlayerCountry(world, strongerId) && isHard && moraleOf(war, strongerSide) >= 60 && nextRandom(world) < 0.5) {
        addLogEntry(world, { kind: 'war', actorId: suingId, targetId: strongerId, importance: 2, text: displayName(world, suingId) + ' sues for peace; ' + displayName(world, strongerId) + ' demands unconditional capitulation, and the war goes on' });
        return 'refused';
    }
    endWar(world, war, strongerSide, 'reparations');
    return 'peace';
}

// Chance per year that a side at the breaking edge collapses.
export function collapseChanceOf(morale) {
    return clamp(0.1 + 0.6 * (BREAKING_EDGE_MORALE - morale) / BREAKING_EDGE_MORALE, 0, 0.9);
}

// Below 30 morale a side may break: it collapses (capitulation), sues for peace, or fights on.
function resolveBreakingEdge(world, war) {
    const attackerBreaking = war.attackerMorale < BREAKING_EDGE_MORALE;
    const defenderBreaking = war.defenderMorale < BREAKING_EDGE_MORALE;
    if (!attackerBreaking && !defenderBreaking) { war.breakingSide = null; return; }
    if (attackerBreaking && defenderBreaking) {
        if (nextRandom(world) < seasonalChance(0.6)) endWar(world, war, 'armistice');
        return;
    }
    const breakingSide = attackerBreaking ? 'attacker' : 'defender';
    const breakingId = war[breakingSide];
    const breaking = world.countries[breakingId];
    const morale = moraleOf(war, breakingSide);
    if (war.breakingSide !== breakingSide) {
        war.breakingSide = breakingSide;
        war.nextPeaceTurn = world.turn;
        addLogEntry(world, { kind: 'war', actorId: breakingId, targetId: war[otherSide(breakingSide)], importance: 2, text: 'AT THE BREAKING EDGE: the armies and the home front of ' + displayName(world, breakingId) + ' are close to breaking (morale ' + Math.round(morale) + ')' });
    }
    if (nextRandom(world) < seasonalChance(collapseChanceOf(morale))) { endWar(world, war, otherSide(breakingSide), 'capitulation'); return; }
    // Nobody negotiates with a machine state, and a machine state does not ask.
    if (world.countries[war.attacker].machineRule || world.countries[war.defender].machineRule) return;
    if (world.turn < (war.nextPeaceTurn || 0)) return;
    if (isPlayerCountry(world, breakingId)) {
        if (raiseBreakingEdgeDecision(world, war, breakingSide)) war.nextPeaceTurn = world.turn + TURNS_PER_YEAR;
        return;
    }
    war.nextPeaceTurn = world.turn + TURNS_PER_YEAR;
    if (nextRandom(world) < (PEACE_SEEKING_CHANCE[breaking.regime] || 0.5)) offerPeace(world, war, breakingSide);
    else addLogEntry(world, { kind: 'war', actorId: breakingId, importance: 1, text: displayName(world, breakingId) + ' is at the breaking edge and fights on' });
}

export function updateWars(world) {
    updateReparations(world);
    for (const war of world.wars.slice()) {
        const attacker = world.countries[war.attacker];
        const defender = world.countries[war.defender];
        runComputerOperations(world, war);
        const attackerStrength = warStrengthOf(world, war, 'attacker');
        const defenderStrength = warStrengthOf(world, war, 'defender');
        const noise = 0.75 + 0.5 * nextRandom(world);
        // Land, air and sea, each with its front (warfare.js); together they make the share of the season's fighting.
        const balance = theatreBalanceOf(world, war, attackerStrength, defenderStrength, noise);
        const attackerShare = balance.attackerShare;
        war.lastAttackerShare = attackerShare;

        changeCountryParameter(world, war.attacker, 'military', { multiply: seasonalFactor(1 - 0.1 * (1 - attackerShare)) });
        changeCountryParameter(world, war.defender, 'military', { multiply: seasonalFactor(1 - 0.1 * attackerShare) });
        changeCountryParameter(world, war.defender, 'infrastructure', { add: seasonalAmount(-2.5 * attackerShare) });
        changeCountryParameter(world, war.attacker, 'infrastructure', { add: seasonalAmount(-0.5) });
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: seasonalAmount(-1.5) });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: seasonalAmount(world.turn - war.startTurn < turnsInYears(2) ? 2 : -0.5) });
        changeCountryParameter(world, war.attacker, 'unrest', { add: seasonalAmount(2) });
        changeCountryParameter(world, war.defender, 'unrest', { add: seasonalAmount(2) });
        for (const committedId of war.committed || []) {
            const committedCountry = world.countries[committedId];
            if (!committedCountry) continue;
            const enemyShare = war.attackerSupporters.includes(committedId) ? 1 - attackerShare : attackerShare;
            changeCountryParameter(world, committedId, 'military', { multiply: seasonalFactor(1 - 0.05 * enemyShare) });
            changeCountryParameter(world, committedId, 'unrest', { add: seasonalAmount(1) });
            committedCountry.warExhaustion = clamp(committedCountry.warExhaustion + seasonalAmount(0.06), 0, 1);
        }
        attacker.warExhaustion = clamp(attacker.warExhaustion + seasonalAmount(0.12), 0, 1);
        defender.warExhaustion = clamp(defender.warExhaustion + seasonalAmount(0.12), 0, 1);
        changeWorldParameter(world, 'globalTension', { add: seasonalAmount(1.5) });
        // An embargo empties the shelves of the country it is laid on.
        for (const belligerentId of [war.attacker, war.defender]) {
            // A self-sufficient economy feels less of it: it makes what the embargo withholds.
            const embargoWeight = embargoWeightOn(war, belligerentId) * embargoShareFeltBy(world, world.countries[belligerentId]);
            if (embargoWeight > 0) changeCountryParameter(world, belligerentId, 'gdp', { multiply: seasonalFactor(1 - EMBARGO_GDP_LOSS_PER_YEAR * embargoWeight) });
        }

        // Morale moves for named reasons, kept on the war so that they can be shown.
        war.moraleCauses = { attacker: moraleCausesOf(world, war, 'attacker', attackerShare), defender: moraleCausesOf(world, war, 'defender', attackerShare) };
        for (const side of ['attacker', 'defender']) {
            const pointsPerYear = war.moraleCauses[side].reduce(function (sum, cause) { return sum + cause.pointsPerYear; }, 0);
            const moraleKey = side + 'Morale';
            war[moraleKey] = clamp(war[moraleKey] + seasonalAmount(pointsPerYear), 0, 100);
        }
        advanceFronts(world, war, balance);
        // A war that goes badly costs its governments at home; the generals of a losing autocracy may end it.
        updateHomeFront(world, war, attackerShare);
        if (world.status !== 'running' || !world.wars.includes(war)) continue;

        // The great powers have only just met: their war goes on, whatever the morale of its first belligerents.
        if (isYoungWorldWar(world, war)) continue;
        if (war.attackerMorale <= 0) endWar(world, war, 'defender', 'capitulation');
        else if (war.defenderMorale <= 0) endWar(world, war, 'attacker', 'capitulation');
        // A stalemate ends in a ceasefire only once both sides are worn down.
        else if (world.turn - war.startTurn >= turnsInYears(3) && war.attackerMorale < 60 && war.defenderMorale < 60 && war.attackerMorale >= BREAKING_EDGE_MORALE && war.defenderMorale >= BREAKING_EDGE_MORALE
            && nextRandom(world) < seasonalChance(0.2)) endWar(world, war, 'armistice');
        else resolveBreakingEdge(world, war);
    }
    // Countries at peace recover from exhaustion.
    for (const country of listCountries(world)) {
        if (!isAtWar(world, country.id)) {
            country.warExhaustion = Math.max(0, country.warExhaustion - seasonalAmount(0.15));
            country.warDefeatPressure = 0;
        }
    }
}
