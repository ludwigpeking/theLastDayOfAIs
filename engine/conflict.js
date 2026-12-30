// The breach: how a world that began in development slides into war.
//   - Flashpoints: every regime has quarrels it has put off. A regime in trouble at home reaches for them, in order.
//   - Escalation: great powers stand by their side; when great powers meet on opposite sides it is a world war,
//     and its outcome moves the border between the ideologies.
//   - Nuclear use: a nuclear state that is losing may strike; a struck side that can answer usually does.
//   - Drone warfare: once the machines of war can be built at home, every angry province has an air force.
// Pure rules on the world object; no DOM.
import {
    listCountries, addLogEntry, displayName, changeCountryParameter, changeWorldParameter, shiftPolitics, clamp,
    seasonalChance, seasonalAmount, turnsInYears, isAtWar, calendarDate, START_YEAR, losePopulation,
    addFear, FEAR_FROM,
} from './world.js';
import { capabilityPresentIn, raceIntensityOf } from './capability.js';
import { CHIP_MAKERS } from './economy.js';
import { ageOf, UPHEAVAL_EVENTS } from './history.js';
import { nextRandom } from './random.js';
import { startWar, joinWar, commitToWar, warOdds, sideStrength } from './politics.js';
import { raiseCrisisDecision, creditCrisisOutcome } from './decisions.js';

// The quarrels each state has put off, in the order it would take them up.
// heat: the chance per year that the quarrel flares into a crisis on its own, from the record up to 2026 (Kashmir: armed
// crises in 2016, 2019 and 2025; Iran and Israel: direct strikes in 2024 and a war in 2025). It counts from the first
// year; the rest of the chance (trouble at home, world tension, the chip prize) grows after the quiet years.
export const FLASHPOINTS = {
    CHN: [{ targetId: 'TWN', place: 'the Taiwan Strait', heat: 0.08 }, { targetId: 'PHL', place: 'the South China Sea', heat: 0.1 }, { targetId: 'IND', place: 'the Himalayan border', heat: 0.06 }, { targetId: 'VNM', place: 'the Paracel waters', heat: 0.04 }],
    RUS: [{ targetId: 'UKR', place: 'the Donbas line', heat: 0.1 }, { targetId: 'EU', place: 'the Baltic frontier', heat: 0.03 }],
    PRK: [{ targetId: 'KOR', place: 'the Demilitarized Zone', heat: 0.06 }],
    IRN: [{ targetId: 'ISR', place: 'the skies over the Levant', heat: 0.15 }, { targetId: 'SAU', place: 'the Gulf', heat: 0.04 }],
    PAK: [{ targetId: 'IND', place: 'Kashmir', heat: 0.15 }],
    IND: [{ targetId: 'PAK', place: 'Kashmir', heat: 0.1 }],
    ISR: [{ targetId: 'IRN', place: 'the enrichment sites', heat: 0.15 }],
    SAU: [{ targetId: 'IRN', place: 'the Gulf', heat: 0.03 }],
    TUR: [{ targetId: 'ISR', place: 'the eastern Mediterranean', heat: 0.02 }],
    ETH: [{ targetId: 'EGY', place: 'the Nile dam', heat: 0.03 }],
    EGY: [{ targetId: 'ETH', place: 'the Nile dam', heat: 0.03 }],
    COD: [{ targetId: 'ETH', place: 'the Great Lakes', heat: 0.01 }],
    VNM: [{ targetId: 'PHL', place: 'the Spratly reefs', heat: 0.02 }],
};

// States that hold nuclear weapons when the game begins.
export const NUCLEAR_STATES = ['USA', 'RUS', 'CHN', 'IND', 'PAK', 'PRK', 'ISR', 'GBR', 'EU'];

const QUIET_YEARS = 3;                     // the long boom: almost no new quarrel is opened before START_YEAR + QUIET_YEARS
const CRISIS_SEASONS = 2;                  // seasons between a crisis and the decision for war or stand-down
const FLASHPOINT_REST_YEARS = 4;           // a quarrel that was stood down is not reopened before this
const CHIP_PRIZE_CHANCE_PER_YEAR = 0.09;     // chance per year that a state opens its quarrel with a great chip maker for the chips alone
const MAXIMUM_WORLD_WARS = 2;                // great powers do not fight each other a third time
const WORLD_WAR_REST_YEARS = 12;           // nor again within this many years of the last time
const WORLD_WAR_RELUCTANCE = 0.2;          // how much less readily a great power enters a war against another great power
const NUCLEAR_DESPERATION_MORALE = 25;     // a nuclear belligerent below this morale may strike
const NUCLEAR_WINTER_STRIKES = 8;
const DRONE_TECHS = ['drone_swarms', 'open_src_weapons', 'autonomous_drone', 'asym_warfare', 'garage_arsenal'];
// States that could build a bomb quickly once they decide to, and the neighbour that would make them decide.
const NUCLEAR_THRESHOLD_STATES = { IRN: 'ISR', KOR: 'PRK', JPN: 'CHN', TWN: 'CHN', SAU: 'IRN', UKR: 'RUS', TUR: 'RUS', BRA: null, EGY: 'ISR', VNM: 'CHN' };
const DRONE_CAPABILITY = 55;                // capability present in a country from which its angry provinces can build swarms

export function isNuclearState(world, countryId) {
    return (world.nuclearStates || NUCLEAR_STATES).includes(countryId);
}

function isMachineRuled(country) { return Boolean(country && country.machineRule); }

// How badly a regime needs a victory abroad: 0 (secure) to 1 (about to fall).
export function internalCrisisOf(country) {
    const legitimacyTrouble = clamp((50 - country.legitimacy) / 30, 0, 1);
    const streetTrouble = clamp((country.unrest - 40) / 40, 0, 1);
    return clamp(0.6 * legitimacyTrouble + 0.6 * streetTrouble, 0, 1);
}

function flashpointKey(aggressorId, targetId) { return aggressorId + '>' + targetId; }

// The old quarrel between two states, as the aggressor holds it, or null.
export function quarrelBetween(aggressorId, targetId) {
    return (FLASHPOINTS[aggressorId] || []).find(function (quarrel) { return quarrel.targetId === targetId; }) || null;
}

// The next quarrel a state could take up, or null.
export function openFlashpointOf(world, aggressorId) {
    const aggressor = world.countries[aggressorId];
    const quarrels = FLASHPOINTS[aggressorId] || [];
    const settled = world.flashpoints.settled;
    const rested = world.flashpoints.restUntil;
    for (const quarrel of quarrels) {
        const target = world.countries[quarrel.targetId];
        const key = flashpointKey(aggressorId, quarrel.targetId);
        if (!target || settled[key] || (rested[key] || 0) > world.turn) continue;
        if (target.patron === aggressorId || aggressor.patron === quarrel.targetId) continue;
        if (target.bloc && (target.bloc === aggressor.bloc || target.bloc === aggressorId)) continue;
        return quarrel;
    }
    return null;
}

function ensureConflictState(world) {
    if (!world.flashpoints) world.flashpoints = { settled: {}, restUntil: {}, crises: [] };
    if (!world.stats.nuclearStrikes) world.stats.nuclearStrikes = 0;
    if (!world.nuclearStates) world.nuclearStates = NUCLEAR_STATES.slice();
    if (!world.warResults) world.warResults = [];
    // The war the world inherited is a quarrel already taken up.
    for (const war of world.wars) world.flashpoints.settled[flashpointKey(war.attacker, war.defender)] = true;
}

// ── Flashpoints ─────────────────────────────────────────────────────────────

function eraFactor(world) {
    const yearsIn = calendarDate(world) - START_YEAR;
    return clamp((yearsIn - QUIET_YEARS) / 5, 0.04, 1);
}

// Where the target makes the chips everybody races for, the quarrel is also about a prize, and a race raises its price.
function chipPrizeChancePerYearOf(world, targetId) {
    return (CHIP_MAKERS[targetId] || 0) >= 0.1 ? CHIP_PRIZE_CHANCE_PER_YEAR * (1 + Math.max(0, raceIntensityOf(world))) : 0;
}

// The chance per year that a regime turns a quarrel it has put off into a crisis: trouble at home, world tension, the chip prize.
function crisisChancePerYearOf(world, aggressor, quarrel) {
    const tensionShare = world.globals.globalTension / 100;
    return (quarrel.heat || 0) + eraFactor(world) * (0.02 + 0.5 * internalCrisisOf(aggressor) + 0.12 * tensionShare + chipPrizeChancePerYearOf(world, quarrel.targetId));
}

// When both sides hold the bomb, a crisis turns into war less often: they mass forces, strike once, and pull back.
const WAR_FACTOR_BETWEEN_NUCLEAR_STATES = 0.4;

// The chance that a crisis ends in war when it comes to the decision, before anything the player does.
// A target that makes the chips everybody races for is a prize worth a war even to a regime not in trouble at home.
const CHIP_PRIZE_WAR_CHANCE = 0.15;
function warChanceAfterCrisisOf(world, aggressor, targetId) {
    const odds = warOdds(world, aggressor.id, targetId);
    const chipPrize = (CHIP_MAKERS[targetId] || 0) >= 0.1 ? CHIP_PRIZE_WAR_CHANCE : 0;
    // Desperation and the prize push toward war; the certainty of losing, and a calmer world, pull back.
    const chance = clamp(0.3 + 0.5 * internalCrisisOf(aggressor) + chipPrize + (odds > 1 ? 0.15 : odds < 0.5 ? -0.25 : 0) - (world.globals.globalTension < 30 ? 0.15 : 0), 0.05, 0.95);
    const bothNuclear = isNuclearState(world, aggressor.id) && isNuclearState(world, targetId);
    return bothNuclear ? chance * WAR_FACTOR_BETWEEN_NUCLEAR_STATES : chance;
}

// Who may fight whom, for the player: the crises open now, and the quarrels most likely to become crises this year.
// Read only; draws no random numbers. A quarrel the player would open is listed too: the player decides it.
export function warOutlookOf(world, quarrelCount) {
    if (!world.flashpoints) world.flashpoints = { settled: {}, restUntil: {}, crises: [] };
    const openCrisisList = world.flashpoints.crises.map(function (crisis) {
        return { aggressorId: crisis.aggressorId, targetId: crisis.targetId, place: crisis.place,
            seasonsToDecision: Math.max(0, CRISIS_SEASONS - (world.turn - crisis.startTurn)),
            warChanceAtDecision: world.countries[crisis.aggressorId] ? clamp(warChanceAfterCrisisOf(world, world.countries[crisis.aggressorId], crisis.targetId) + (crisis.warChanceShift || 0), 0.03, 0.97) : 0 };
    });
    const likelyQuarrels = [];
    for (const aggressorId of Object.keys(FLASHPOINTS)) {
        const aggressor = world.countries[aggressorId];
        if (!aggressor || isMachineRuled(aggressor) || aggressor.ousted) continue;
        if (isAtWar(world, aggressorId) || aggressor.warExhaustion > 0.3) continue;
        if (world.flashpoints.crises.some(function (crisis) { return crisis.aggressorId === aggressorId; })) continue;
        const quarrel = openFlashpointOf(world, aggressorId);
        if (!quarrel) continue;
        const crisisChancePerYear = Math.min(1, crisisChancePerYearOf(world, aggressor, quarrel));
        likelyQuarrels.push({ aggressorId: aggressorId, targetId: quarrel.targetId, place: quarrel.place,
            crisisChancePerYear: crisisChancePerYear,
            warChancePerYear: crisisChancePerYear * warChanceAfterCrisisOf(world, aggressor, quarrel.targetId) });
    }
    likelyQuarrels.sort(function (first, second) { return second.crisisChancePerYear - first.crisisChancePerYear; });
    return { openCrises: openCrisisList, likelyQuarrels: likelyQuarrels.slice(0, quarrelCount || 3) };
}

function openCrises(world) {
    const crises = world.flashpoints.crises;
    for (const aggressorId of Object.keys(FLASHPOINTS)) {
        const aggressor = world.countries[aggressorId];
        if (!aggressor || isMachineRuled(aggressor) || aggressor.ousted) continue;
        if (world.player && world.player.id === aggressorId) continue;   // the player decides the player's wars
        if (isAtWar(world, aggressorId) || aggressor.warExhaustion > 0.3) continue;
        if (crises.some(function (crisis) { return crisis.aggressorId === aggressorId; })) continue;
        const quarrel = openFlashpointOf(world, aggressorId);
        if (!quarrel) continue;
        const severity = internalCrisisOf(aggressor);
        const chipPrize = chipPrizeChancePerYearOf(world, quarrel.targetId);
        const annualChance = crisisChancePerYearOf(world, aggressor, quarrel);
        if (nextRandom(world) >= seasonalChance(annualChance)) continue;
        const crisis = { aggressorId: aggressorId, targetId: quarrel.targetId, place: quarrel.place, startTurn: world.turn };
        // The odds as things stand, so the player can weigh an answer that moves them.
        crisis.warChanceAtStart = warChanceAfterCrisisOf(world, aggressor, quarrel.targetId);
        crises.push(crisis);
        raiseCrisisDecision(world, crisis);
        changeWorldParameter(world, 'globalTension', { add: 6 });
        // The first crisis over a quarrel is news; a repeat is told in one short sentence, unless it touches the player.
        if (!world.flashpoints.crisesTold) world.flashpoints.crisesTold = {};
        const quarrelKey = aggressorId + '@' + quarrel.place;
        const earlierCrisisCount = world.flashpoints.crisesTold[quarrelKey] || 0;
        world.flashpoints.crisesTold[quarrelKey] = earlierCrisisCount + 1;
        const touchesPlayer = Boolean(world.player) && world.player.id === quarrel.targetId;
        if (earlierCrisisCount && !touchesPlayer) {
            addLogEntry(world, {
                kind: 'war', actorId: aggressorId, targetId: quarrel.targetId, importance: 2,
                text: 'CRISIS AGAIN: ' + displayName(world, aggressorId) + ' masses forces at ' + quarrel.place + ' once more',
            });
            continue;
        }
        addLogEntry(world, {
            kind: 'war', actorId: aggressorId, targetId: quarrel.targetId, importance: 3,
            text: 'CRISIS: ' + displayName(world, aggressorId) + ' masses forces at ' + quarrel.place + (severity > 0.3 ? ' — a regime in trouble at home looks abroad' : chipPrize > 0 ? ' — the chips made there are the prize' : '')
                + '. War with ' + displayName(world, quarrel.targetId) + ' may be two seasons away',
        });
    }
}

function resolveCrises(world) {
    const remaining = [];
    for (const crisis of world.flashpoints.crises) {
        if (world.turn - crisis.startTurn < CRISIS_SEASONS) { remaining.push(crisis); continue; }
        const aggressor = world.countries[crisis.aggressorId];
        const key = flashpointKey(crisis.aggressorId, crisis.targetId);
        const canFight = aggressor && !isMachineRuled(aggressor) && !isAtWar(world, crisis.aggressorId) && world.countries[crisis.targetId];
        if (!canFight) continue;
        const warChanceWithoutPlayer = warChanceAfterCrisisOf(world, aggressor, crisis.targetId);
        // What the player did during the crisis moves the odds.
        const warChance = clamp(warChanceWithoutPlayer + (crisis.warChanceShift || 0), 0.03, 0.97);
        if (nextRandom(world) < warChance) {
            world.flashpoints.settled[key] = true;
            startWar(world, crisis.aggressorId, crisis.targetId, 'over ' + crisis.place);
            const blame = creditCrisisOutcome(world, crisis, true, warChanceWithoutPlayer, warChance);
            if (blame) addLogEntry(world, { kind: 'war', actorId: crisis.aggressorId, targetId: crisis.targetId, importance: 2, text: 'The crisis at ' + crisis.place + ' ends in war' + blame });
        } else {
            world.flashpoints.restUntil[key] = world.turn + turnsInYears(FLASHPOINT_REST_YEARS);
            changeCountryParameter(world, crisis.aggressorId, 'legitimacy', { add: -4 });
            changeWorldParameter(world, 'globalTension', { add: -4 });
            addLogEntry(world, { kind: 'war', actorId: crisis.aggressorId, targetId: crisis.targetId, importance: 2, text: 'STAND-DOWN: ' + displayName(world, crisis.aggressorId) + ' pulls its forces back from ' + crisis.place + creditCrisisOutcome(world, crisis, false, warChanceWithoutPlayer, warChance) });
        }
    }
    world.flashpoints.crises = remaining;
}

// ── Escalation and world war ────────────────────────────────────────────────

function sideMembers(war, side) {
    return side === 'attacker' ? [war.attacker].concat(war.attackerSupporters) : [war.defender].concat(war.defenderSupporters);
}
// Great powers that fight the war themselves: the main belligerent, or one that has fully entered.
function fightingMembers(war, side) {
    const committed = war.committed || [];
    return sideMembers(war, side).filter(function (countryId, index) { return index === 0 || committed.includes(countryId); });
}
function hasMajor(world, countryIds) {
    return countryIds.some(function (countryId) { return world.countries[countryId] && world.countries[countryId].type === 'major'; });
}
function isInvolved(war, countryId) {
    return sideMembers(war, 'attacker').includes(countryId) || sideMembers(war, 'defender').includes(countryId);
}
function isAutocratic(country) { return !isMachineRuled(country) && (country.regime === 'authoritarian' || country.regime === 'totalitarian'); }

// Which side a great power would take: its bloc's, otherwise the side of its own kind of regime.
function sideOfMajor(world, war, major) {
    const attacker = world.countries[war.attacker];
    const defender = world.countries[war.defender];
    if (attacker.bloc === major.id || attacker.patron === major.id) return 'attacker';
    if (defender.bloc === major.id || defender.patron === major.id) return 'defender';
    if (isMachineRuled(attacker) !== isMachineRuled(defender)) return isMachineRuled(attacker) ? 'defender' : 'attacker';   // humans stand with humans
    if (isAutocratic(attacker) === isAutocratic(defender)) return null;
    return isAutocratic(major) === isAutocratic(attacker) ? 'attacker' : 'defender';
}

function escalateWars(world) {
    const majors = listCountries(world).filter(function (country) { return country.type === 'major' && !isMachineRuled(country) && !country.ousted; });
    for (const war of world.wars) {
        const attackerHasMajor = hasMajor(world, fightingMembers(war, 'attacker'));
        const defenderHasMajor = hasMajor(world, fightingMembers(war, 'defender'));
        for (const major of majors) {
            if ((war.committed || []).includes(major.id) || war.attacker === major.id || war.defender === major.id) continue;
            if (world.player && world.player.id === major.id) continue;   // the player joins wars by decision
            if (isAtWar(world, major.id) && !isInvolved(war, major.id)) continue;
            const side = sideOfMajor(world, war, major);
            if (!side) continue;
            // A great power steps in when its side is losing, or when a rival great power already has.
            const sideMorale = side === 'attacker' ? war.attackerMorale : war.defenderMorale;
            const enemyMorale = side === 'attacker' ? war.defenderMorale : war.attackerMorale;
            const rivalIsIn = side === 'attacker' ? defenderHasMajor : attackerHasMajor;
            // Entering against another great power makes it a world war: nobody does that lightly, and not a third time.
            if (rivalIsIn && ((world.stats.worldWars || 0) >= MAXIMUM_WORLD_WARS || world.worldWar
                || (world.stats.lastWorldWarEndTurn !== undefined && world.turn - world.stats.lastWorldWarEndTurn < turnsInYears(WORLD_WAR_REST_YEARS)))) continue;
            // A great power steps in to save a side that is losing, seldom otherwise.
            const isLosing = sideMorale < 50 && sideMorale < enemyMorale;
            const annualChance = (isLosing ? 0.3 : 0.03) * (rivalIsIn ? WORLD_WAR_RELUCTANCE : 1) + 0.1 * world.globals.globalTension / 100 * (rivalIsIn ? WORLD_WAR_RELUCTANCE : 1);
            if (nextRandom(world) >= seasonalChance(annualChance * eraFactor(world))) continue;
            // A backer that was sending arms now sends armies.
            if (isInvolved(war, major.id)) {
                if (!sideMembers(war, side).includes(major.id)) continue;
                commitToWar(world, war, major.id, side);
            } else {
                joinWar(world, war, major.id, side, true);
            }
        }
    }
    // A world war: great powers on both sides of the same war.
    const greatWar = world.wars.find(function (war) { return hasMajor(world, fightingMembers(war, 'attacker')) && hasMajor(world, fightingMembers(war, 'defender')); });
    if (greatWar && !world.worldWar) {
        world.stats.worldWars = (world.stats.worldWars || 0) + 1;
        world.worldWar = { warId: greatWar.id, startTurn: world.turn, number: world.stats.worldWars };
        world.stats.lastCatastropheTurn = world.turn;
        changeWorldParameter(world, 'globalTension', { add: 20 });
        for (const country of listCountries(world)) changeCountryParameter(world, country.id, 'gdp', { multiply: 0.97 });
        addLogEntry(world, {
            kind: 'war', actorId: greatWar.attacker, targetId: 'world', importance: 3,
            text: 'WORLD WAR: the great powers are at war with each other — ' + sideMembers(greatWar, 'attacker').map(function (id) { return displayName(world, id); }).join(', ')
                + ' against ' + sideMembers(greatWar, 'defender').map(function (id) { return displayName(world, id); }).join(', '),
        });
    }
    if (world.worldWar) {
        const war = world.wars.find(function (candidate) { return candidate.id === world.worldWar.warId; });
        if (war) {
            // The blocs are pulled in behind their leaders.
            for (const country of listCountries(world)) {
                if (isInvolved(war, country.id) || isMachineRuled(country) || isAtWar(world, country.id)) continue;
                if (world.player && world.player.id === country.id) continue;
                const leaderId = country.patron || country.bloc;
                if (!leaderId || leaderId === country.id) continue;
                const side = sideMembers(war, 'attacker').includes(leaderId) ? 'attacker' : sideMembers(war, 'defender').includes(leaderId) ? 'defender' : null;
                if (side && nextRandom(world) < seasonalChance(0.5)) joinWar(world, war, country.id, side);
            }
        }
    }
}

// "China", "China and Iran", "China, Iran and Pakistan".
function namesInSentence(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

// What a finished war leaves behind. politics.endWar records { warId, attacker, defender, attackerSupporters, defenderSupporters, outcome }.
function settleWarResults(world) {
    for (const result of world.warResults) {
        const isWorldWar = world.worldWar && world.worldWar.warId === result.warId;
        if (!isWorldWar) continue;
        world.worldWar = null;
        world.stats.lastCatastropheTurn = world.turn;
        world.stats.lastWorldWarEndTurn = world.turn;
        const winners = result.outcome === 'attacker' ? [result.attacker].concat(result.attackerSupporters) : result.outcome === 'defender' ? [result.defender].concat(result.defenderSupporters) : [];
        const losers = result.outcome === 'attacker' ? [result.defender].concat(result.defenderSupporters) : result.outcome === 'defender' ? [result.attacker].concat(result.attackerSupporters) : [];
        changeWorldParameter(world, 'globalTension', { add: -15 });
        // Recorded for the course of the world: which camp won the war of the great powers.
        if (world.history) {
            const winningState = winners.length ? world.countries[winners[0]] : null;
            world.history.worldWarOutcomes.push({ turn: world.turn, winnerCamp: !winningState ? 'none' : isMachineRuled(winningState) ? 'machines' : isAutocratic(winningState) ? 'autocracies' : 'democracies' });
        }
        if (!winners.length) {
            addLogEntry(world, { kind: 'war', targetId: 'world', importance: 3, text: 'THE WORLD WAR ENDS in exhaustion: no side has won, and nothing is settled' });
            continue;
        }
        const victor = world.countries[winners[0]];
        // The border between the ideologies moves: the losing camp is discredited, the winner's system is admired.
        for (const loserId of losers) {
            const loser = world.countries[loserId];
            if (!loser || isMachineRuled(loser)) continue;
            changeCountryParameter(world, loserId, 'legitimacy', { add: -12 });
            changeCountryParameter(world, loserId, 'unrest', { add: 10 });
            if (!isMachineRuled(victor)) shiftPolitics(world, loserId, victor.regime, 0.1);
        }
        for (const country of listCountries(world)) {
            if (isMachineRuled(country) || isMachineRuled(victor)) continue;
            shiftPolitics(world, country.id, victor.regime, 0.03);
            if (isAutocratic(country) !== isAutocratic(victor)) changeCountryParameter(world, country.id, 'legitimacy', { add: -5 });
        }
        for (const winnerId of winners) changeCountryParameter(world, winnerId, 'legitimacy', { add: 8 });
        addLogEntry(world, {
            kind: 'war', actorId: winners[0], targetId: 'world', importance: 3,
            text: 'THE WORLD WAR ENDS: ' + namesInSentence(winners.map(function (id) { return displayName(world, id); })) + (winners.length === 1 ? ' has won' : ' have won') + '. The system of the victors is admired everywhere; the losers\' order is discredited',
        });
    }
    world.warResults = [];
}

// ── Nuclear use ─────────────────────────────────────────────────────────────

function holdsTech(country, techId) { return country.techs.includes(techId); }

// Only a totalitarian state, or a Sovereign machine (for which people are material), uses nuclear weapons first. Any
// other nuclear state may only answer: once a member of the other side of a war has used them, every nuclear state on
// its own side may.
export function mayStrikeFirst(country) {
    if (!country) return false;
    if (isMachineRuled(country)) return country.machineRule.disposition === 'sovereign';
    return country.regime === 'totalitarian';
}
// A Sovereign machine at war with people fires its bombs once its morale is below this, with this chance a year
// (it does not wait for despair, as a human government would).
const SOVEREIGN_STRIKE_MORALE = 50;
const SOVEREIGN_STRIKE_CHANCE_PER_YEAR = 0.1;
export function hasBeenStruckInWar(war, countryId) {
    const ownSide = sideMembers(war, 'attacker').includes(countryId) ? 'attacker' : sideMembers(war, 'defender').includes(countryId) ? 'defender' : null;
    if (!ownSide) return false;
    const enemyMembers = sideMembers(war, ownSide === 'attacker' ? 'defender' : 'attacker');
    return (war.nuclearUsers || []).some(function (userId) { return enemyMembers.includes(userId); });
}
export function mayUseNuclearWeaponsIn(world, war, countryId) {
    return mayStrikeFirst(world.countries[countryId]) || hasBeenStruckInWar(war, countryId);
}

export function nuclearStrike(world, strikerId, victimId) {
    const victim = world.countries[victimId];
    // Remembered on every war the two fight, for the rule of first use.
    for (const war of world.wars) {
        if (!isInvolved(war, strikerId) || !isInvolved(war, victimId)) continue;
        war.nuclearUsers = war.nuclearUsers || [];
        if (!war.nuclearUsers.includes(strikerId)) war.nuclearUsers.push(strikerId);
    }
    losePopulation(victim, 0.93);
    addFear(world, FEAR_FROM.nuclearStrike);
    changeCountryParameter(world, victimId, 'gdp', { multiply: 0.8 });
    changeCountryParameter(world, victimId, 'infrastructure', { add: -15 });
    changeCountryParameter(world, victimId, 'military', { multiply: 0.8 });
    changeCountryParameter(world, victimId, 'legitimacy', { add: -10 });
    changeCountryParameter(world, victimId, 'unrest', { add: 20 });
    changeCountryParameter(world, strikerId, 'legitimacy', { add: -15 });
    changeWorldParameter(world, 'globalTension', { add: 20 });
    for (const country of listCountries(world)) changeCountryParameter(world, country.id, 'unrest', { add: 3 });
    world.stats.nuclearStrikes += 1;
    world.stats.lastCatastropheTurn = world.turn;
    addLogEntry(world, { kind: 'war', actorId: strikerId, targetId: victimId, importance: 3, text: 'NUCLEAR STRIKE: ' + displayName(world, strikerId) + ' uses nuclear weapons on ' + displayName(world, victimId) + ' — cities are gone' });
    if (world.stats.nuclearStrikes === NUCLEAR_WINTER_STRIKES) {
        for (const country of listCountries(world)) {
            losePopulation(country, 0.92);
            changeCountryParameter(world, country.id, 'gdp', { multiply: 0.78 });
            changeCountryParameter(world, country.id, 'unrest', { add: 20 });
        }
        addLogEntry(world, { kind: 'war', targetId: 'world', importance: 3, text: 'NUCLEAR WINTER: soot from burning cities dims the sun. Harvests fail on every continent' });
    }
}

// Who answers a nuclear strike, and how surely. The struck state answers for itself if it can; otherwise the strongest
// nuclear power on its side: one that fights beside it answers more surely than one that only sends arms.
const ANSWER_CHANCE_BY_SELF = 0.85;
const ANSWER_CHANCE_BY_FIGHTING_ALLY = 0.65;
const ANSWER_CHANCE_BY_BACKER = 0.35;
const COUNTER_ANSWER_CHANCE = 0.7;          // a striker answered by a third power answers that power in turn
const MORALE_LOSS_FROM_STRIKE = 25;

function isPlayer(world, countryId) { return Boolean(world.player) && world.player.id === countryId; }
function moraleKeyOfSideWith(war, countryId) { return sideMembers(war, 'attacker').includes(countryId) ? 'attackerMorale' : 'defenderMorale'; }

function nuclearAnswererFor(world, war, victimId) {
    if (isNuclearState(world, victimId)) return { countryId: victimId, chance: ANSWER_CHANCE_BY_SELF };
    const victimSide = sideMembers(war, 'attacker').includes(victimId) ? 'attacker' : 'defender';
    const committed = war.committed || [];
    const nuclearAllies = sideMembers(war, victimSide).filter(function (countryId) { return countryId !== victimId && isNuclearState(world, countryId); })
        .sort(function (first, second) { return world.countries[second].military - world.countries[first].military; });
    if (!nuclearAllies.length) return null;
    const allyId = nuclearAllies[0];
    return { countryId: allyId, chance: committed.includes(allyId) ? ANSWER_CHANCE_BY_FIGHTING_ALLY : ANSWER_CHANCE_BY_BACKER };
}

// A strike has landed: the struck side may answer, and a striker answered by a third power answers that power.
// The player is never made to fire: when the answer would be the player's, it is left to the player.
// Returns sentences describing what followed, for the action's result line.
export function answerNuclearStrike(world, war, strikerId, victimId) {
    const sentences = [];
    war[moraleKeyOfSideWith(war, victimId)] = clamp(war[moraleKeyOfSideWith(war, victimId)] - MORALE_LOSS_FROM_STRIKE, 0, 100);
    const answerer = nuclearAnswererFor(world, war, victimId);
    if (!answerer) { sentences.push('nobody on their side can answer in kind'); return sentences; }
    if (isPlayer(world, answerer.countryId)) {
        war.nuclearTargetOf = war.nuclearTargetOf || {};
        war.nuclearTargetOf[answerer.countryId] = strikerId;
        addLogEntry(world, { kind: 'war', actorId: strikerId, targetId: answerer.countryId, importance: 3, text: 'Whether to answer ' + displayName(world, strikerId) + '\'s strike in kind is your decision' });
        return sentences;
    }
    if (nextRandom(world) >= answerer.chance) {
        addLogEntry(world, { kind: 'war', actorId: answerer.countryId, targetId: strikerId, importance: 3, text: displayName(world, answerer.countryId) + ' holds its fire: no answer in kind, this time' });
        sentences.push(displayName(world, answerer.countryId) + ' holds its fire');
        return sentences;
    }
    nuclearStrike(world, answerer.countryId, strikerId);
    war[moraleKeyOfSideWith(war, strikerId)] = clamp(war[moraleKeyOfSideWith(war, strikerId)] - MORALE_LOSS_FROM_STRIKE, 0, 100);
    addLogEntry(world, { kind: 'war', actorId: answerer.countryId, targetId: strikerId, importance: 3, text: 'NUCLEAR EXCHANGE: ' + displayName(world, answerer.countryId) + ' answers ' + displayName(world, strikerId) + ' in kind' });
    sentences.push(displayName(world, answerer.countryId) + ' answers in kind');
    // A third power has struck the striker: the striker answers it.
    if (answerer.countryId === victimId || !isNuclearState(world, strikerId)) return sentences;
    if (isPlayer(world, strikerId)) {
        war.nuclearTargetOf = war.nuclearTargetOf || {};
        war.nuclearTargetOf[strikerId] = answerer.countryId;
        addLogEntry(world, { kind: 'war', actorId: answerer.countryId, targetId: strikerId, importance: 3, text: 'Whether to answer ' + displayName(world, answerer.countryId) + ' in kind is your decision' });
        return sentences;
    }
    if (nextRandom(world) < COUNTER_ANSWER_CHANCE) {
        nuclearStrike(world, strikerId, answerer.countryId);
        war[moraleKeyOfSideWith(war, answerer.countryId)] = clamp(war[moraleKeyOfSideWith(war, answerer.countryId)] - MORALE_LOSS_FROM_STRIKE, 0, 100);
        addLogEntry(world, { kind: 'war', actorId: strikerId, targetId: answerer.countryId, importance: 3, text: 'NUCLEAR EXCHANGE: ' + displayName(world, strikerId) + ' answers ' + displayName(world, answerer.countryId) + ' in turn' });
        sentences.push('and ' + displayName(world, strikerId) + ' answers ' + displayName(world, answerer.countryId) + ' in turn');
    }
    return sentences;
}

function updateNuclearUse(world) {
    for (const war of world.wars.slice()) {
        const sides = [
            { mainId: war.attacker, morale: war.attackerMorale, enemyId: war.defender, enemySide: 'defender', moraleKey: 'defenderMorale' },
            { mainId: war.defender, morale: war.defenderMorale, enemyId: war.attacker, enemySide: 'attacker', moraleKey: 'attackerMorale' },
        ];
        for (const side of sides) {
            if (!isNuclearState(world, side.mainId)) continue;
            const striker = world.countries[side.mainId];
            const enemy = world.countries[side.enemyId];
            const isSovereignAgainstPeople = isMachineRuled(striker) && striker.machineRule.disposition === 'sovereign' && !isMachineRuled(enemy) && side.morale < SOVEREIGN_STRIKE_MORALE;
            if (!isSovereignAgainstPeople && side.morale >= NUCLEAR_DESPERATION_MORALE) continue;
            if (isPlayer(world, side.mainId)) continue;   // the player's weapons are fired only by the player
            if (!mayUseNuclearWeaponsIn(world, war, side.mainId)) continue;
            if (isSovereignAgainstPeople) {
                if (nextRandom(world) >= seasonalChance(SOVEREIGN_STRIKE_CHANCE_PER_YEAR)) continue;
                nuclearStrike(world, side.mainId, side.enemyId);
                answerNuclearStrike(world, war, side.mainId, side.enemyId);
                continue;
            }
            // Oceans that hide nothing make a first strike tempting; inspection regimes make it rarer.
            const instability = (holdsTech(striker, 'transparent_oceans') || holdsTech(enemy, 'transparent_oceans') ? 1.6 : 1) * (world.globals.treatyLevel > 0.3 ? 0.5 : 1)
                * (holdsTech(striker, 'launch_on_inference') ? 1.5 : 1);
            if (nextRandom(world) >= seasonalChance(0.12 * instability)) continue;
            nuclearStrike(world, side.mainId, side.enemyId);
            answerNuclearStrike(world, war, side.mainId, side.enemyId);
        }
    }
}

// Proliferation: AI-assisted weapons design shortens the road to a bomb; a threatened state takes it.
function updateProliferation(world) {
    if (world.globals.agiProgress < 50) return;
    for (const countryId of Object.keys(NUCLEAR_THRESHOLD_STATES)) {
        const country = world.countries[countryId];
        if (!country || isNuclearState(world, countryId) || isMachineRuled(country)) continue;
        const threatId = NUCLEAR_THRESHOLD_STATES[countryId];
        const threatened = isAtWar(world, countryId) || (threatId && isAtWar(world, threatId)) || world.globals.globalTension > 60;
        // Automated weapons design turns years into months.
        const annualChance = (threatened ? 0.12 : 0.015) * (world.globals.treatyLevel > 0.3 ? 0.4 : 1) * (holdsTech(country, 'weapons_design_agi') ? 4 : 1);
        if (nextRandom(world) >= seasonalChance(annualChance)) continue;
        world.nuclearStates.push(countryId);
        changeWorldParameter(world, 'globalTension', { add: 6 });
        // The first breakout of the game is told in full; later ones in one short sentence.
        const earlierBreakoutCount = world.stats.nuclearBreakouts || 0;
        world.stats.nuclearBreakouts = earlierBreakoutCount + 1;
        if (earlierBreakoutCount) addLogEntry(world, { kind: 'war', actorId: countryId, targetId: 'world', importance: 2, text: 'NUCLEAR BREAKOUT: ' + displayName(world, countryId) + ' has the bomb too' });
        else addLogEntry(world, { kind: 'war', actorId: countryId, targetId: 'world', importance: 3, text: 'NUCLEAR BREAKOUT: ' + displayName(world, countryId) + ' tests a weapon designed in months by its own models. Another finger is on the trigger' });
    }
}

// ── Drone warfare ───────────────────────────────────────────────────────────

function holdsDroneTech(country) { return DRONE_TECHS.some(function (techId) { return country.techs.includes(techId); }); }

function updateDroneWarfare(world) {
    // Published weapon designs reach everybody; otherwise the swarm comes where the capability present allows it.
    const designsArePublic = listCountries(world).some(function (country) { return holdsTech(country, 'open_src_weapons') || holdsTech(country, 'garage_arsenal'); });
    // Home-made air forces: an angry province no longer needs an army to hurt the state.
    for (const country of listCountries(world)) {
        if (isMachineRuled(country) || country.unrest < 60 || holdsTech(country, 'swarm_shield')) continue;
        if (!designsArePublic && capabilityPresentIn(world, country) < DRONE_CAPABILITY) continue;
        if (nextRandom(world) >= seasonalChance(0.2)) continue;
        changeCountryParameter(world, country.id, 'infrastructure', { add: -4 });
        changeCountryParameter(world, country.id, 'legitimacy', { add: -5 });
        changeCountryParameter(world, country.id, 'military', { multiply: 0.95 });
        changeCountryParameter(world, country.id, 'surveillance', { add: 5 });
        world.stats.droneInsurgencies = (world.stats.droneInsurgencies || 0) + 1;
        addLogEntry(world, { kind: 'war', targetId: country.id, importance: country.type === 'major' ? 3 : 2, text: 'DRONE INSURGENCY: home-built swarms strike power stations and ministries in ' + displayName(world, country.id) });
    }
    // In war the swarm is the weapon of the weaker side.
    for (const war of world.wars) {
        const attackerStrength = sideStrength(world, war.attacker, war.attackerSupporters, 100, war.committed);
        const defenderStrength = sideStrength(world, war.defender, war.defenderSupporters, 100, war.committed);
        const weakerId = attackerStrength < defenderStrength ? war.attacker : war.defender;
        if (!holdsDroneTech(world.countries[weakerId])) continue;
        const strongerMoraleKey = weakerId === war.attacker ? 'defenderMorale' : 'attackerMorale';
        war[strongerMoraleKey] = clamp(war[strongerMoraleKey] - seasonalAmount(5), 0, 100);
        if (!war.droneWarAnnounced) {
            war.droneWarAnnounced = true;
            addLogEntry(world, { kind: 'war', actorId: weakerId, importance: 2, text: 'DRONE WAR: ' + displayName(world, weakerId) + ' answers a larger army with cheap swarms — the stronger side bleeds' });
        }
    }
}

// The age of the world (see history.js). Kept under its old name for the callers that use it.
export function epochOf(world) { return ageOf(world); }

// The Breach, one of the three events of the Upheaval: the first war that a crisis opened, the first nuclear weapon used, or a world war.
function markBreach(world, warCountBefore) {
    if (world.breachTurn) return;
    if (world.wars.length <= warCountBefore && !world.worldWar && !world.stats.nuclearStrikes) return;
    world.breachTurn = world.turn;
    addLogEntry(world, { kind: 'turning', targetId: 'world', importance: 3, text: 'THE BREACH: ' + UPHEAVAL_EVENTS.breach.description });
}

// ── Season update ───────────────────────────────────────────────────────────


// Called once a season, after the wars of the season were fought.
export function updateConflict(world) {
    ensureConflictState(world);
    settleWarResults(world);
    const warCountBefore = world.wars.length;
    resolveCrises(world);
    openCrises(world);
    escalateWars(world);
    updateNuclearUse(world);
    updateProliferation(world);
    updateDroneWarfare(world);
    markBreach(world, warCountBefore);
}
