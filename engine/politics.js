// Regime change (elections, revolutions, coups, consolidation) and wars.
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import {
    listCountries, displayName, addLogEntry, changeCountryParameter, changeWorldParameter, shiftPolitics, changeFollowers, clamp, isAtWar,
    seasonalChance, seasonalAmount, seasonalFactor, turnsInYears, TURNS_PER_YEAR,
} from './world.js';
import { nextRandom } from './random.js';
import { sumMechanic } from './techMechanics.js';
import { relationBetweenStates, computeScore, captureBaseline } from './values.js';

const MAJOR_POWERS = ['USA', 'CHN', 'EU', 'IND'];

function sigmoid(value) { return 1 / (1 + Math.exp(-value)); }

export function effectiveSurveillance(country) {
    return clamp(country.surveillance * (1 + sumMechanic(country.techs, 'surveillancePower') / 40), 0, 160);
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
function realignBloc(world, countryId) {
    const country = world.countries[countryId];
    if (country.type !== 'minor') return;
    let bestLeader = country.bloc;
    let bestRelation = country.bloc ? relationBetweenStates(world, countryId, country.bloc) + 0.15 : -1;
    for (const majorId of MAJOR_POWERS) {
        if (!world.countries[majorId]) continue;
        const relation = relationBetweenStates(world, countryId, majorId);
        if (relation > bestRelation) { bestRelation = relation; bestLeader = majorId; }
    }
    const newBloc = bestRelation > -0.1 ? bestLeader : null;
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
        if (!movement) continue;
        movement.powerPoints += 50;
        delete movement.bannedIn[winnerId];
        delete movement.bannedIn[loserId];
        changeFollowers(world, loserId, nonStateId, 0.03);
        changeFollowers(world, winnerId, nonStateId, 0.015);
        addLogEntry(world, { kind: 'war', actorId: nonStateId, targetId: loserId, importance: 2, text: 'SPOILS: ' + displayName(world, nonStateId) + ' backed the winner and enters ' + displayName(world, loserId) + ' with the victors (+50 PP)' });
    }
    for (const nonStateId of backers[loserId] || []) changeFollowers(world, winnerId, nonStateId, -0.01);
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
    return finishRegimeChange(world, country, previousRegime, newRegime, cause, instigatorId);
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

function finishRegimeChange(world, country, previousRegime, newRegime, cause, instigatorId) {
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
    realignBloc(world, countryId);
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
        if ((regime === 'authoritarian' || regime === 'totalitarian') && country.politics.democracy > 0.5 && country.legitimacy < 50) {
            if (nextRandom(world) < seasonalChance(0.3)) forceRegimeChange(world, country.id, 'democracy', 'negotiated transition');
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

export function startWar(world, attackerId, defenderId) {
    if (isAtWar(world, attackerId) && world.wars.some(function (war) {
        return (war.attacker === attackerId && war.defender === defenderId) || (war.attacker === defenderId && war.defender === attackerId);
    })) return null;
    const defender = world.countries[defenderId];
    const war = {
        id: world.nextWarId++, attacker: attackerId, defender: defenderId,
        attackerSupporters: [], defenderSupporters: [], attackerMorale: 100, defenderMorale: 100, startTurn: world.turn,
    };
    // The defender's bloc leader stands by its ally.
    if (defender.bloc && defender.bloc !== defenderId && defender.bloc !== attackerId && world.countries[defender.bloc]) {
        war.defenderSupporters.push(defender.bloc);
    }
    world.wars.push(war);
    world.countries[attackerId].lastWarTurn = world.turn;
    changeWorldParameter(world, 'globalTension', { add: 10 });
    addLogEntry(world, { kind: 'war', actorId: attackerId, targetId: defenderId, importance: 3, text: 'WAR: ' + displayName(world, attackerId) + ' attacks ' + displayName(world, defenderId) });
    return war;
}

// isFullEntry: the state fights the war with its own armies instead of sending arms and money.
export function joinWar(world, war, countryId, side, isFullEntry) {
    if (side === 'attacker') war.attackerSupporters.push(countryId);
    else war.defenderSupporters.push(countryId);
    if (isFullEntry) { war.committed = war.committed || []; war.committed.push(countryId); }
    addLogEntry(world, { kind: 'war', actorId: countryId, importance: 2, text: displayName(world, countryId) + ' joins the war on the ' + side + '\'s side (' + displayName(world, war.attacker) + ' vs ' + displayName(world, war.defender) + ')' });
}

export function sideStrength(world, mainId, supporterIds, morale, committedIds) {
    const main = world.countries[mainId];
    let strength = main.military * (1 + sumMechanic(main.techs, 'militaryPower') / 30) * (0.4 + 0.6 * morale / 100);
    for (const supporterId of supporterIds) {
        const supporter = world.countries[supporterId];
        // A state that has entered the war fights it; a backer sends arms and money.
        const committedShare = committedIds && committedIds.includes(supporterId) ? 0.3 : 0.06;
        if (supporter) strength += committedShare * supporter.military * (1 + sumMechanic(supporter.techs, 'militaryPower') / 30);
    }
    return strength;
}

export function endWar(world, war, outcome) {
    const attacker = world.countries[war.attacker];
    const defender = world.countries[war.defender];
    world.wars = world.wars.filter(function (candidate) { return candidate.id !== war.id; });
    // Recorded for the rules of world war and of the machine states, which settle what the war decided.
    const warResult = { warId: war.id, attacker: war.attacker, defender: war.defender, attackerSupporters: war.attackerSupporters.slice(), defenderSupporters: war.defenderSupporters.slice(), outcome: outcome };
    const isMachineWar = Boolean(attacker.machineRule || defender.machineRule);
    if (world.warResults) world.warResults.push(warResult);
    if (isMachineWar && world.machineWarResults) world.machineWarResults.push(warResult);
    world.stats.warsEnded = (world.stats.warsEnded || 0) + 1;
    if (outcome === 'attacker') {
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: 8 });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: -15 });
        changeCountryParameter(world, war.defender, 'unrest', { add: 10 });
        changeCountryParameter(world, war.defender, 'infrastructure', { add: -5 });
        if (!isMachineWar) shiftPolitics(world, war.defender, attacker.regime, 0.15);
        if (!isMachineWar && defender.type === 'minor') defender.bloc = attacker.type === 'major' ? attacker.id : attacker.bloc;
        attacker.warsWon = (attacker.warsWon || 0) + 1;
        defeatOf(world, war.defender);
        distributeSpoils(world, war, war.attacker, war.defender, war.attackerSupporters);
        addLogEntry(world, { kind: 'war', actorId: war.attacker, targetId: war.defender, importance: 3, text: 'VICTORY: ' + displayName(world, war.attacker) + ' defeats ' + displayName(world, war.defender) });
        if (!isMachineWar && (defender.type === 'minor' || defender.legitimacy < 35) && defender.regime !== attacker.regime) forceRegimeChange(world, war.defender, attacker.regime, 'imposed by the victor', war.attacker);
        // An autocratic victor keeps what it took.
        if (!isMachineWar && (attacker.regime === 'authoritarian' || attacker.regime === 'totalitarian')) makeClient(world, war.attacker, war.defender, 'occupied by');
    } else if (outcome === 'defender') {
        changeCountryParameter(world, war.defender, 'legitimacy', { add: 8 });
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: -12 });
        changeCountryParameter(world, war.attacker, 'unrest', { add: 10 });
        defender.warsWon = (defender.warsWon || 0) + 1;
        defeatOf(world, war.attacker);
        distributeSpoils(world, war, war.defender, war.attacker, war.defenderSupporters);
        addLogEntry(world, { kind: 'war', actorId: war.attacker, targetId: war.defender, importance: 3, text: 'DEFEAT: ' + displayName(world, war.defender) + ' repels ' + displayName(world, war.attacker) });
    } else {
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: -3 });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: -2 });
        addLogEntry(world, { kind: 'war', importance: 2, text: 'ARMISTICE: ' + displayName(world, war.attacker) + ' and ' + displayName(world, war.defender) + ' sign a ceasefire' });
    }
}

export function updateWars(world) {
    for (const war of world.wars.slice()) {
        const attacker = world.countries[war.attacker];
        const defender = world.countries[war.defender];
        const attackerStrength = sideStrength(world, war.attacker, war.attackerSupporters, war.attackerMorale, war.committed);
        const defenderStrength = 1.5 * sideStrength(world, war.defender, war.defenderSupporters, war.defenderMorale, war.committed);
        const noise = 0.75 + 0.5 * nextRandom(world);
        const attackerShare = attackerStrength * noise / (attackerStrength * noise + defenderStrength);

        changeCountryParameter(world, war.attacker, 'military', { multiply: seasonalFactor(1 - 0.1 * (1 - attackerShare)) });
        changeCountryParameter(world, war.defender, 'military', { multiply: seasonalFactor(1 - 0.1 * attackerShare) });
        changeCountryParameter(world, war.defender, 'infrastructure', { add: seasonalAmount(-2.5 * attackerShare) });
        changeCountryParameter(world, war.attacker, 'infrastructure', { add: seasonalAmount(-0.5) });
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: seasonalAmount(-1.5) });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: seasonalAmount(world.turn - war.startTurn < turnsInYears(2) ? 2 : -0.5) });
        changeCountryParameter(world, war.attacker, 'unrest', { add: seasonalAmount(2) });
        changeCountryParameter(world, war.defender, 'unrest', { add: seasonalAmount(2) });
        attacker.warExhaustion = clamp(attacker.warExhaustion + seasonalAmount(0.12), 0, 1);
        defender.warExhaustion = clamp(defender.warExhaustion + seasonalAmount(0.12), 0, 1);
        changeWorldParameter(world, 'globalTension', { add: seasonalAmount(1.5) });

        war.attackerMorale = clamp(war.attackerMorale - seasonalAmount(6 + 50 * (0.5 - attackerShare)), 0, 100);
        war.defenderMorale = clamp(war.defenderMorale - seasonalAmount(4 + 50 * (attackerShare - 0.5)), 0, 100);

        if (war.attackerMorale <= 0) endWar(world, war, 'defender');
        else if (war.defenderMorale <= 0) endWar(world, war, 'attacker');
        // A stalemate ends in a ceasefire only once both sides are worn down.
        else if (world.turn - war.startTurn >= turnsInYears(3) && war.attackerMorale + war.defenderMorale < 110 && nextRandom(world) < seasonalChance(0.2)) endWar(world, war, 'armistice');
    }
    // Countries at peace recover from exhaustion.
    for (const country of listCountries(world)) {
        if (!isAtWar(world, country.id)) country.warExhaustion = Math.max(0, country.warExhaustion - seasonalAmount(0.15));
    }
}
