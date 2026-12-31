// War in three theatres — land, air and sea — with operations, allies, negotiations and the home front.
//
// Each theatre has a front: the share of it the attacker holds, 0…100, starting at 50. Each season the fighting
// strength of each side (politics.warStrengthOf) is weighed in each theatre, times what its technologies there and its
// running operation there add; the front moves part of the way toward the attacker's share of that strength. The
// attacker's share of the whole fighting is the weighted mean of the three shares (land counts half); it moves morale
// as it always has (politics.moraleCausesOf).
//
// Holding a theatre does more than that:
//   the air  — a side that holds AIR_SUPREMACY_FRONT of the sky bombs the other's roads, grids and factories;
//   the sea  — a side that holds BLOCKADE_FRONT of the sea starves the other's trade;
//   the land — a front deep in a country's own land weighs on its morale (politics.moraleCausesOf).
//
// A war that goes badly costs a government at home (updateHomeFront): the voters of a free country turn to the
// challengers, and the generals of an autocracy lose faith; when they no longer believe in the ruler they remove him
// and ask for peace.
import {
    clamp, addLogEntry, displayName, changeCountryParameter, shiftPolitics, seasonalAmount, seasonalChance, seasonalFactor,
    turnsInYears, isAtWar, listCountries, TURNS_PER_YEAR,
} from './world.js';
import { nextRandom } from './random.js';
import { relationBetweenStates } from './values.js';
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import { factionsOf } from './factions.js';
import { offerPeace, endWar, joinWar, isYoungWorldWar, forceRegimeChange } from './politics.js';

// ── Theatres and fronts ─────────────────────────────────────────────────────

export const THEATRES = [
    { id: 'land', name: 'Land', weight: 0.5, techIds: ['battlefield_perception', 'predictive_logistics', 'robotic_foundation', 'asym_warfare'] },
    { id: 'air', name: 'Air', weight: 0.25, techIds: ['autonomous_drone', 'drone_swarms', 'ooda'] },
    { id: 'sea', name: 'Sea', weight: 0.25, techIds: ['supply_chain_agi', 'strategic_intel', 'transparent_oceans'] },
];
const THEATRE_BY_ID = { land: THEATRES[0], air: THEATRES[1], sea: THEATRES[2] };
export const THEATRE_TECH_STRENGTH = 0.15;      // each technology of a theatre that a main belligerent holds: +15% there
const FRONT_PACE = 0.35;                        // share of the way a front moves toward the balance of strength each season
export const AIR_SUPREMACY_FRONT = 65;          // a side that holds this much of the sky bombs the other
export const BLOCKADE_FRONT = 65;               // a side that holds this much of the sea blockades the other
export const BOMBING_INFRASTRUCTURE_PER_YEAR = 6;
export const BLOCKADE_GDP_LOSS_PER_YEAR = 0.04;
export const DEEP_FRONT = 55;                   // a front past this, in its own land, weighs on a side's morale

// "Russia's", "the United States'".
function possessiveOf(name) { return name + (/s$/.test(name) ? '\'' : '\'s'); }
function otherSide(side) { return side === 'attacker' ? 'defender' : 'attacker'; }
function moraleKeyOf(side) { return side + 'Morale'; }
function supportersOf(war, side) { return side === 'attacker' ? war.attackerSupporters : war.defenderSupporters; }

export function frontsOf(war) { return war.fronts || { land: 50, air: 50, sea: 50 }; }

// The share of a theatre a side holds, 0…100.
export function heldShareOf(war, side, theatreId) {
    const attackerHeld = frontsOf(war)[theatreId];
    return side === 'attacker' ? attackerHeld : 100 - attackerHeld;
}

// What a side's technologies and running operation multiply its strength by in one theatre.
export function theatreFactorOf(world, war, side, theatreId) {
    const main = world.countries[war[side]];
    const theatre = THEATRE_BY_ID[theatreId];
    const heldTechCount = main ? theatre.techIds.filter(function (techId) { return main.techs.includes(techId); }).length : 0;
    const operation = runningOperationOf(war, side, theatreId);
    return (1 + THEATRE_TECH_STRENGTH * heldTechCount) * (operation ? OPERATIONS[operation.operationId].strengthFactor : 1);
}
export function theatreTechNamesOf(world, countryId, theatreId, techById) {
    const country = world.countries[countryId];
    return THEATRE_BY_ID[theatreId].techIds.filter(function (techId) { return country.techs.includes(techId); })
        .map(function (techId) { return techById[techId] ? techById[techId].name : techId; });
}

// The balance of one season: the attacker's share of the strength in each theatre, and of the whole fighting.
// noise multiplies the attacker's strength (the fortunes of the season), the same in every theatre.
export function theatreBalanceOf(world, war, attackerStrength, defenderStrength, noise) {
    const shares = {};
    let attackerShare = 0;
    for (const theatre of THEATRES) {
        const attackerTheatreStrength = attackerStrength * noise * theatreFactorOf(world, war, 'attacker', theatre.id);
        const defenderTheatreStrength = defenderStrength * theatreFactorOf(world, war, 'defender', theatre.id);
        shares[theatre.id] = attackerTheatreStrength / Math.max(1e-9, attackerTheatreStrength + defenderTheatreStrength);
        attackerShare += theatre.weight * shares[theatre.id];
    }
    return { shares: shares, attackerShare: attackerShare };
}

// The fronts move; the side that rules the sky bombs, the side that rules the sea blockades; operations end.
export function advanceFronts(world, war, balance) {
    const fronts = Object.assign({}, frontsOf(war));
    war.frontsBefore = Object.assign({}, fronts);
    for (const theatre of THEATRES) fronts[theatre.id] += FRONT_PACE * (100 * balance.shares[theatre.id] - fronts[theatre.id]);
    war.fronts = fronts;
    for (const side of ['attacker', 'defender']) {
        const enemyId = war[otherSide(side)];
        if (heldShareOf(war, side, 'air') >= AIR_SUPREMACY_FRONT) changeCountryParameter(world, enemyId, 'infrastructure', { add: seasonalAmount(-BOMBING_INFRASTRUCTURE_PER_YEAR) });
        if (heldShareOf(war, side, 'sea') >= BLOCKADE_FRONT) changeCountryParameter(world, enemyId, 'gdp', { multiply: seasonalFactor(1 - BLOCKADE_GDP_LOSS_PER_YEAR) });
    }
    settleOperations(world, war);
}

// ── Operations ──────────────────────────────────────────────────────────────
// An operation multiplies a side's strength in one theatre for a few seasons and costs it men and machines. When it
// ends, its side counts what it won: OPERATION_VICTORY_GAIN front points or more is a victory, less than one a failure.

export const OPERATIONS = {
    land: { theatreId: 'land', name: 'ground offensive', nameInSentence: 'a ground offensive', label: 'Ground Offensive', strengthFactor: 2, seasons: 2, armyLoss: 0.04, cost: 35 },
    air: { theatreId: 'air', name: 'air campaign', nameInSentence: 'an air campaign', label: 'Air Campaign', strengthFactor: 2, seasons: 2, armyLoss: 0.02, cost: 30 },
    sea: { theatreId: 'sea', name: 'naval blockade', nameInSentence: 'a naval blockade', label: 'Naval Blockade', strengthFactor: 1.8, seasons: 3, armyLoss: 0.02, cost: 30 },
};
export const OPERATION_VICTORY_GAIN = 5;
export const VICTORY_OWN_MORALE_GAIN = 4;
export const VICTORY_ENEMY_MORALE_LOSS = 7;
export const FAILURE_OWN_MORALE_LOSS = 5;
const COMPUTER_OPERATION_CHANCE_PER_SEASON = 0.15;

export function runningOperationOf(war, side, theatreId) {
    return (war.operations || []).find(function (operation) { return operation.side === side && OPERATIONS[operation.operationId].theatreId === theatreId && operation.seasonsLeft > 0; }) || null;
}
export function runningOperationsOf(war) {
    return (war.operations || []).filter(function (operation) { return operation.seasonsLeft > 0; });
}

// The side on which a state fights a war: as one of its two main belligerents or with its own armies beside one; else null.
export function fightingSideOf(war, countryId) {
    if (war.attacker === countryId) return 'attacker';
    if (war.defender === countryId) return 'defender';
    const committed = war.committed || [];
    if (!committed.includes(countryId)) return null;
    return war.attackerSupporters.includes(countryId) ? 'attacker' : war.defenderSupporters.includes(countryId) ? 'defender' : null;
}

export function startOperation(world, war, countryId, operationId) {
    const side = fightingSideOf(war, countryId);
    const operation = OPERATIONS[operationId];
    if (!side || runningOperationOf(war, side, operation.theatreId)) return '';
    war.operations = (war.operations || []).filter(function (candidate) { return candidate.seasonsLeft > 0; });
    war.operations.push({ operationId: operationId, side: side, actorId: countryId, seasonsLeft: operation.seasons, heldAtStart: heldShareOf(war, side, operation.theatreId) });
    changeCountryParameter(world, countryId, 'military', { multiply: 1 - operation.armyLoss });
    addLogEntry(world, {
        kind: 'war', actorId: countryId, targetId: war[otherSide(side)], importance: 1,
        text: displayName(world, countryId) + ' opens ' + operation.nameInSentence + ' against ' + displayName(world, war[otherSide(side)]) + ' (' + THEATRE_BY_ID[operation.theatreId].name.toLowerCase() + ' held ' + Math.round(heldShareOf(war, side, operation.theatreId)) + '%)',
    });
    return 'for ' + operation.seasons + ' seasons your strength in the ' + THEATRE_BY_ID[operation.theatreId].name.toLowerCase() + ' doubles' + (operation.strengthFactor === 2 ? '' : ' nearly') + '; the next reports tell what it won';
}

function settleOperations(world, war) {
    for (const operation of war.operations || []) {
        if (operation.seasonsLeft <= 0) continue;
        operation.seasonsLeft -= 1;
        if (operation.seasonsLeft > 0) continue;
        const definition = OPERATIONS[operation.operationId];
        const heldNow = heldShareOf(war, operation.side, definition.theatreId);
        const gain = heldNow - operation.heldAtStart;
        const actorPossessive = possessiveOf(displayName(world, operation.actorId));
        const heldText = Math.round(operation.heldAtStart) + '% → ' + Math.round(heldNow) + '% of the ' + THEATRE_BY_ID[definition.theatreId].name.toLowerCase() + ' held';
        const ownMoraleKey = moraleKeyOf(operation.side);
        const enemyMoraleKey = moraleKeyOf(otherSide(operation.side));
        let text;
        if (gain >= OPERATION_VICTORY_GAIN) {
            war[ownMoraleKey] = clamp(war[ownMoraleKey] + VICTORY_OWN_MORALE_GAIN, 0, 100);
            war[enemyMoraleKey] = clamp(war[enemyMoraleKey] - VICTORY_ENEMY_MORALE_LOSS, 0, 100);
            text = 'VICTORY: ' + actorPossessive + ' ' + definition.name + ' succeeds (' + heldText + '). Its side\'s morale +' + VICTORY_OWN_MORALE_GAIN + ', the enemy\'s −' + VICTORY_ENEMY_MORALE_LOSS;
        } else if (gain < 1) {
            war[ownMoraleKey] = clamp(war[ownMoraleKey] - FAILURE_OWN_MORALE_LOSS, 0, 100);
            text = 'SETBACK: ' + actorPossessive + ' ' + definition.name + ' fails (' + heldText + '). Its side\'s morale −' + FAILURE_OWN_MORALE_LOSS;
        } else {
            text = actorPossessive + ' ' + definition.name + ' ends with little won (' + heldText + ')';
        }
        addLogEntry(world, { kind: 'war', actorId: operation.actorId, targetId: war[otherSide(operation.side)], importance: gain >= OPERATION_VICTORY_GAIN || gain < 1 ? 2 : 1, text: text });
    }
}

// Computer-played belligerents open operations too: in the theatre where they are strongest, when they can pay.
export function runComputerOperations(world, war) {
    for (const side of ['attacker', 'defender']) {
        const countryId = war[side];
        const country = world.countries[countryId];
        if (!country || (world.player && world.player.id === countryId) || war[moraleKeyOf(side)] < 35) continue;
        if (nextRandom(world) >= COMPUTER_OPERATION_CHANCE_PER_SEASON) continue;
        let bestTheatreId = null;
        for (const theatre of THEATRES) {
            if (runningOperationOf(war, side, theatre.id)) continue;
            if (!bestTheatreId || heldShareOf(war, side, theatre.id) * theatreFactorOf(world, war, side, theatre.id) > heldShareOf(war, side, bestTheatreId) * theatreFactorOf(world, war, side, bestTheatreId)) bestTheatreId = theatre.id;
        }
        if (!bestTheatreId) continue;
        const operationId = Object.keys(OPERATIONS).find(function (candidateId) { return OPERATIONS[candidateId].theatreId === bestTheatreId; });
        if (country.powerPoints < OPERATIONS[operationId].cost) continue;
        country.powerPoints -= OPERATIONS[operationId].cost;
        startOperation(world, war, countryId, operationId);
    }
}

// ── Calling on allies ───────────────────────────────────────────────────────
// A belligerent asks the states close to it to come in. Each answers on its own: it fights, it sends arms and money,
// or it stays out. Bloc and patronage bind most; friendship helps; a state tired of war or afraid of a great enemy holds back.

export const ALLY_CALL_REST_SEASONS = TURNS_PER_YEAR;
const MOST_ALLIES_ASKED = 6;

function sideHasFightingMajor(world, war, side) {
    const committed = war.committed || [];
    return [war[side]].concat(supportersOf(war, side).filter(function (countryId) { return committed.includes(countryId); }))
        .some(function (countryId) { return world.countries[countryId] && world.countries[countryId].type === 'major'; });
}
function isInWar(war, countryId) {
    return war.attacker === countryId || war.defender === countryId || war.attackerSupporters.includes(countryId) || war.defenderSupporters.includes(countryId);
}
export function hasMadeSeparatePeace(war, countryId) { return Boolean(war.separatePeace && war.separatePeace[countryId] !== undefined); }

// The states a belligerent could call, with their chances: [{ countryId, tieText, fightChance, armsChance }], likeliest first.
export function allyCandidatesOf(world, war, countryId) {
    const side = fightingSideOf(war, countryId);
    if (!side || war[side] !== countryId) return [];
    const caller = world.countries[countryId];
    const enemy = world.countries[war[otherSide(side)]];
    const callerCampId = caller.type === 'major' ? caller.id : caller.bloc;
    const enemyHasFightingMajor = sideHasFightingMajor(world, war, otherSide(side));
    const candidates = [];
    for (const country of listCountries(world)) {
        if (country.id === countryId || country.machineRule || country.ousted || isInWar(war, country.id) || isAtWar(world, country.id) || hasMadeSeparatePeace(war, country.id)) continue;
        if (world.player && world.player.id === country.id) continue;
        const relation = relationBetweenStates(world, country.id, countryId);
        const isClient = country.patron === countryId;
        const isSameCamp = Boolean(callerCampId) && (country.bloc === callerCampId || country.id === callerCampId);
        if (!isClient && !isSameCamp && relation < 0.4) continue;
        let fightChance = 0.1 + 0.35 * relation + (isSameCamp ? 0.2 : 0) + (isClient ? 0.2 : 0) - 0.4 * (country.warExhaustion || 0);
        if (enemy.type === 'major' && country.type === 'minor') fightChance -= 0.1;
        if (enemy.machineRule) fightChance += 0.15;
        // A great power that comes in against another great power makes a world war: few take that step.
        if (country.type === 'major' && enemyHasFightingMajor) fightChance *= 0.3;
        fightChance = clamp(fightChance, 0, 0.75);
        const armsChance = clamp(0.3 + 0.3 * relation, 0, 0.9 - fightChance);
        const tieText = isClient ? 'your client' : isSameCamp ? (country.id === callerCampId ? 'your bloc leader' : 'your bloc') : 'a friend';
        candidates.push({ countryId: country.id, tieText: tieText, fightChance: fightChance, armsChance: armsChance });
    }
    return candidates.sort(function (first, second) { return second.fightChance - first.fightChance; }).slice(0, MOST_ALLIES_ASKED);
}

// Returns the answers, one sentence each.
export function callAllies(world, war, countryId) {
    const side = fightingSideOf(war, countryId);
    war.allyCallTurns = war.allyCallTurns || {};
    war.allyCallTurns[countryId] = world.turn;
    const answers = [];
    for (const candidate of allyCandidatesOf(world, war, countryId)) {
        const roll = nextRandom(world);
        if (roll < candidate.fightChance) {
            joinWar(world, war, candidate.countryId, side, true);
            answers.push(displayName(world, candidate.countryId) + ' fights beside you');
        } else if (roll < candidate.fightChance + candidate.armsChance) {
            joinWar(world, war, candidate.countryId, side, false);
            answers.push(displayName(world, candidate.countryId) + ' sends arms and money');
        } else {
            answers.push(displayName(world, candidate.countryId) + ' stays out');
        }
    }
    addLogEntry(world, { kind: 'war', actorId: countryId, importance: 2, text: 'CALL TO ARMS: ' + displayName(world, countryId) + ' asks its friends for help. ' + (answers.length ? answers.join('; ') : 'Nobody is close enough to ask') });
    return answers;
}

// ── Negotiation with each enemy ─────────────────────────────────────────────
// With an ally of the enemy: a separate peace — it leaves the war, and its side loses heart.
// With the enemy itself, when you are clearly winning: peace with reparations. (A side that is losing sues for peace:
// actions.sue_for_peace.)

export const SEPARATE_PEACE_MORALE_LOSS = { fighting: 8, supporting: 3 };
export const SEPARATE_PEACE_REST_YEARS = 3;
export const REFUSAL_MORALE_LOSS = 2;

// What negotiating with this enemy would bring, and how likely it is: { kind, chance, text } or null.
// kind: 'separate' (an ally of the enemy leaves the war) or 'reparations' (the enemy pays, and the war is won).
export function peaceTermsOf(world, war, countryId, enemyId) {
    const side = fightingSideOf(war, countryId);
    if (!side || war[side] !== countryId) return null;
    const enemySide = otherSide(side);
    const enemy = world.countries[enemyId];
    if (!enemy || !(war[enemySide] === enemyId || supportersOf(war, enemySide).includes(enemyId))) return null;
    const ownMorale = war[moraleKeyOf(side)];
    const enemyMorale = war[moraleKeyOf(enemySide)];
    const relation = relationBetweenStates(world, enemyId, countryId);
    const isAutocratic = enemy.regime === 'authoritarian' || enemy.regime === 'totalitarian';
    if (war[enemySide] !== enemyId) {
        const isFighting = (war.committed || []).includes(enemyId);
        const chance = clamp(0.15 + 0.5 * (enemy.warExhaustion || 0) + (50 - enemyMorale) / 100 + 0.2 * relation + (isFighting ? 0 : 0.2) + (isAutocratic ? -0.05 : 0.05), 0.05, 0.9);
        return { kind: 'separate', chance: chance, isFighting: isFighting,
            text: displayName(world, enemyId) + ' leaves the war; ' + possessiveOf(displayName(world, war[enemySide])) + ' morale −' + SEPARATE_PEACE_MORALE_LOSS[isFighting ? 'fighting' : 'supporting'] };
    }
    if (!isWinningClearly(war, side)) return null;
    const chance = clamp(0.1 + (ownMorale - enemyMorale) / 100 + (50 - enemyMorale) / 100 - (isAutocratic ? 0.1 : 0), 0.05, 0.85);
    return { kind: 'reparations', chance: chance, text: displayName(world, enemyId) + ' accepts defeat and pays you reparations; the war is won' };
}
export const TERMS_MORALE_LEAD = 20;
export const TERMS_ENEMY_MORALE_BELOW = 50;
export function isWinningClearly(war, side) {
    const ownMorale = war[moraleKeyOf(side)];
    const enemyMorale = war[moraleKeyOf(otherSide(side))];
    return ownMorale >= enemyMorale + TERMS_MORALE_LEAD && enemyMorale < TERMS_ENEMY_MORALE_BELOW;
}

export function makePeace(world, war, countryId, enemyId) {
    const terms = peaceTermsOf(world, war, countryId, enemyId);
    if (!terms) return '';
    const side = fightingSideOf(war, countryId);
    const enemySide = otherSide(side);
    if (terms.kind === 'reparations') { endWar(world, war, side, 'reparations'); return 'the war is won: ' + displayName(world, enemyId) + ' pays'; }
    leaveWar(world, war, enemyId);
    const moraleLoss = SEPARATE_PEACE_MORALE_LOSS[terms.isFighting ? 'fighting' : 'supporting'];
    war[moraleKeyOf(enemySide)] = clamp(war[moraleKeyOf(enemySide)] - moraleLoss, 0, 100);
    addLogEntry(world, { kind: 'war', actorId: countryId, targetId: enemyId, importance: 2, text: 'SEPARATE PEACE: ' + displayName(world, enemyId) + ' makes peace with ' + displayName(world, countryId) + ' and leaves the war. ' + possessiveOf(displayName(world, war[enemySide])) + ' morale −' + moraleLoss });
    return displayName(world, enemyId) + ' is out of the war';
}

export function refusePeace(world, war, countryId, enemyId) {
    const side = fightingSideOf(war, countryId);
    if (side) war[moraleKeyOf(side)] = clamp(war[moraleKeyOf(side)] - REFUSAL_MORALE_LOSS, 0, 100);
    return displayName(world, enemyId) + ' refuses; your side\'s morale −' + REFUSAL_MORALE_LOSS;
}

// A supporting state leaves the war (a separate peace, or new rulers who want no part in it). It does not come back
// to this war for SEPARATE_PEACE_REST_YEARS.
export function leaveWar(world, war, countryId) {
    war.attackerSupporters = war.attackerSupporters.filter(function (supporterId) { return supporterId !== countryId; });
    war.defenderSupporters = war.defenderSupporters.filter(function (supporterId) { return supporterId !== countryId; });
    war.committed = (war.committed || []).filter(function (supporterId) { return supporterId !== countryId; });
    war.loans = (war.loans || []).filter(function (loan) { return loan.lenderId !== countryId; });
    war.separatePeace = war.separatePeace || {};
    war.separatePeace[countryId] = world.turn;
}
export function isBarredFromWar(world, war, countryId) {
    return Boolean(war.separatePeace) && war.separatePeace[countryId] !== undefined && world.turn - war.separatePeace[countryId] < turnsInYears(SEPARATE_PEACE_REST_YEARS);
}

// ── Rallying the nation ─────────────────────────────────────────────────────
export const RALLY_MORALE_GAIN = 6;
export const RALLY_PRESSURE_FACTOR = 0.7;
export const RALLY_ARMY_LOYALTY_GAIN = 6;
export const RALLY_RULING_SUPPORT_GAIN = 0.015;
export function rallyNation(world, war, countryId) {
    const side = fightingSideOf(war, countryId);
    const country = world.countries[countryId];
    if (!side || !country) return '';
    war[moraleKeyOf(side)] = clamp(war[moraleKeyOf(side)] + RALLY_MORALE_GAIN, 0, 100);
    country.warDefeatPressure = (country.warDefeatPressure || 0) * RALLY_PRESSURE_FACTOR;
    if (isAutocratic(country)) factionsOf(world, country).army.loyalty = clamp(factionsOf(world, country).army.loyalty + RALLY_ARMY_LOYALTY_GAIN, 0, 100);
    if (isFree(country)) shiftPolitics(world, countryId, country.regime, RALLY_RULING_SUPPORT_GAIN);
    war.rallyTurns = war.rallyTurns || {};
    war.rallyTurns[countryId] = world.turn;
    return 'your side\'s morale +' + RALLY_MORALE_GAIN;
}

// ── The home front ──────────────────────────────────────────────────────────
// Defeat pressure, 0…1: how badly the war goes for a state that fights it, from the season's share of the fighting and
// its side's morale, followed slowly. A free country's voters turn to the challengers; an autocracy's interest groups,
// the army first, lose faith (factions.js reads the pressure), and an army that has lost it removes the ruler.

const DEFEAT_PRESSURE_PACE = 0.5;
export const DEFEAT_PRESSURE_NOTICED = 0.3;      // from here the home front is told, and the generals may move
export const CHALLENGER_GAIN_PER_YEAR = 0.08;    // politics shift toward the strongest challenger at full pressure
export const LEGITIMACY_LOSS_PER_YEAR = 5;       // at full pressure, in a free country
export const ELECTION_DANGER_MARGIN = 0.15;
export const WAR_COUP_ARMY_LOYALTY = 30;         // below this loyalty the army of a losing autocracy may remove the ruler
export const WAR_COUP_CHANCE_PER_YEAR = 0.6;     // at full pressure

export function defeatPressureNowOf(war, side, attackerShare) {
    const ownShare = side === 'attacker' ? attackerShare : 1 - attackerShare;
    return clamp(2.5 * (0.5 - ownShare) + (60 - war[moraleKeyOf(side)]) / 50, 0, 1);
}

function isFree(country) { return country.regime === 'democracy' || country.regime === 'alib'; }
function isAutocratic(country) { return country.regime === 'authoritarian' || country.regime === 'totalitarian'; }

export function strongestChallengerOf(country) {
    let challenger = null;
    for (const ideology of POLITICAL_IDEOLOGIES) {
        if (ideology === country.regime) continue;
        if (!challenger || country.politics[ideology] > country.politics[challenger]) challenger = ideology;
    }
    return challenger;
}

export function updateHomeFront(world, war, attackerShare) {
    for (const side of ['attacker', 'defender']) {
        const pressureNow = defeatPressureNowOf(war, side, attackerShare);
        const committed = war.committed || [];
        const fighters = [war[side]].concat(supportersOf(war, side).filter(function (countryId) { return committed.includes(countryId); }));
        for (const countryId of fighters) {
            const country = world.countries[countryId];
            if (!country || country.machineRule) continue;
            const weight = countryId === war[side] ? 1 : 0.5;
            country.warDefeatPressure = (country.warDefeatPressure || 0) + DEFEAT_PRESSURE_PACE * (weight * pressureNow - (country.warDefeatPressure || 0));
            feelDefeatAtHome(world, war, country);
            if (world.status !== 'running' || !world.wars.includes(war)) return;
        }
    }
}

function feelDefeatAtHome(world, war, country) {
    const pressure = country.warDefeatPressure || 0;
    if (pressure < 0.05) return;
    const isNoticed = pressure >= DEFEAT_PRESSURE_NOTICED && (country.lastDefeatNoticeTurn === undefined || world.turn - country.lastDefeatNoticeTurn >= TURNS_PER_YEAR);
    if (isFree(country)) {
        const challenger = strongestChallengerOf(country);
        if (challenger) shiftPolitics(world, country.id, challenger, seasonalAmount(CHALLENGER_GAIN_PER_YEAR * pressure));
        changeCountryParameter(world, country.id, 'legitimacy', { add: seasonalAmount(-LEGITIMACY_LOSS_PER_YEAR * pressure) });
        // Told when it could cost the next election: the challenger within this many points of the governing side.
        if (isNoticed && challenger && country.politics[country.regime] - country.politics[challenger] < ELECTION_DANGER_MARGIN) {
            country.lastDefeatNoticeTurn = world.turn;
            addLogEntry(world, { kind: 'regime', actorId: country.id, targetId: country.id, importance: 2,
                text: 'THE WAR AT HOME: in ' + displayName(world, country.id) + ' the voters turn on a government that is losing the war; ' + IDEOLOGY_LABELS[challenger] + ' now polls ' + Math.round(100 * country.politics[challenger]) + '%, ' + IDEOLOGY_LABELS[country.regime] + ' ' + Math.round(100 * country.politics[country.regime]) + '%' });
        }
        return;
    }
    if (!isAutocratic(country)) return;
    const army = factionsOf(world, country).army;
    if (isNoticed && army.loyalty < WAR_COUP_ARMY_LOYALTY + 10) {
        country.lastDefeatNoticeTurn = world.turn;
        addLogEntry(world, { kind: 'regime', actorId: country.id, targetId: country.id, importance: 2,
            text: 'THE GENERALS: the army of ' + displayName(world, country.id) + ' is losing faith in the war (loyalty ' + Math.round(army.loyalty) + '). Below ' + WAR_COUP_ARMY_LOYALTY + ' it may remove the ruler' });
    }
    if (pressure >= DEFEAT_PRESSURE_NOTICED && army.loyalty < WAR_COUP_ARMY_LOYALTY && nextRandom(world) < seasonalChance(WAR_COUP_CHANCE_PER_YEAR * pressure)) {
        generalsRemoveRuler(world, war, country);
    }
}

// The army ends a losing war: a totalitarian state becomes a military dictatorship; an authoritarian one gets new
// rulers in uniform. Either way the ruler is gone — the player with him — and the generals look for a way out.
function generalsRemoveRuler(world, war, country) {
    const cause = 'the generals end a losing war';
    world.stats.coups++;
    country.warDefeatPressure = 0;
    if (country.regime === 'totalitarian') {
        forceRegimeChange(world, country.id, 'authoritarian', cause);
    } else {
        country.legitimacy = clamp(Math.max(45, country.legitimacy * 0.4 + 28), 0, 100);
        country.unrest = clamp(country.unrest - 10, 0, 100);
        country.lastRegimeChangeTurn = world.turn;
        country.factions = null;
        world.stats.regimeChanges.push({ turn: world.turn, year: world.year, countryId: country.id, from: country.regime, to: country.regime, cause: cause, instigatorId: null });
        addLogEntry(world, { kind: 'regime', targetId: country.id, importance: 3, text: 'COUP: in ' + displayName(world, country.id) + ' ' + cause + ': the ruler is arrested and a junta takes power' });
        if (world.player && world.player.id === country.id) {
            country.ousted = true;
            world.status = 'ended';
            world.endReason = 'ousted';
            addLogEntry(world, { kind: 'ending', targetId: country.id, importance: 3, text: 'Your government has fallen (' + cause + ').' });
        }
    }
    if (!world.wars.includes(war)) return;
    const side = fightingSideOf(war, country.id);
    if (side && war[side] === country.id) {
        if (!isYoungWorldWar(world, war) && !world.countries[war[otherSide(side)]].machineRule) offerPeace(world, war, side);
    } else if (side) {
        leaveWar(world, war, country.id);
        addLogEntry(world, { kind: 'war', actorId: country.id, importance: 2, text: 'The new rulers of ' + displayName(world, country.id) + ' bring its armies home from the war' });
    }
}

// What the war does at home to one state that fights it, as rows for the war panel: { label, value, tone }.
export function homeFrontRowsOf(world, countryId) {
    const country = world.countries[countryId];
    if (!country) return [];
    const pressure = country.warDefeatPressure || 0;
    const rows = [{ label: 'The war at home', value: pressure < 0.05 ? 'calm' : pressure < DEFEAT_PRESSURE_NOTICED ? 'uneasy: ' + Math.round(100 * pressure) + '% defeat pressure' : 'against the war: ' + Math.round(100 * pressure) + '% defeat pressure', tone: pressure < 0.05 ? '' : pressure < DEFEAT_PRESSURE_NOTICED ? 'warn' : 'bad' }];
    if (isFree(country)) {
        const challenger = strongestChallengerOf(country);
        if (challenger && pressure >= 0.05) rows.push({ label: 'Each year', value: IDEOLOGY_LABELS[challenger] + ' +' + (100 * CHALLENGER_GAIN_PER_YEAR * pressure).toFixed(1) + ' points, legitimacy −' + (LEGITIMACY_LOSS_PER_YEAR * pressure).toFixed(1), tone: 'bad' });
        if (challenger) rows.push({ label: 'Polls', value: IDEOLOGY_LABELS[country.regime] + ' ' + Math.round(100 * country.politics[country.regime]) + '% · ' + IDEOLOGY_LABELS[challenger] + ' ' + Math.round(100 * country.politics[challenger]) + '%', tone: country.politics[challenger] > country.politics[country.regime] ? 'bad' : '' });
    } else if (isAutocratic(country)) {
        const army = factionsOf(world, country).army;
        const coupChance = pressure >= DEFEAT_PRESSURE_NOTICED && army.loyalty < WAR_COUP_ARMY_LOYALTY ? WAR_COUP_CHANCE_PER_YEAR * pressure : 0;
        rows.push({ label: 'Army loyalty', value: Math.round(army.loyalty) + (coupChance ? ' — coup ' + Math.round(100 * coupChance) + '% a year' : ' (coup risk below ' + WAR_COUP_ARMY_LOYALTY + ')'), tone: army.loyalty < WAR_COUP_ARMY_LOYALTY ? 'bad' : army.loyalty < WAR_COUP_ARMY_LOYALTY + 10 ? 'warn' : '' });
    }
    return rows;
}
