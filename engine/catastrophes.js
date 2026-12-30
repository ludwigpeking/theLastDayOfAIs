// AI catastrophes: the price of proliferation.
//
// Every hand outside the treaty that holds a banned system (a state, a company, a machine state) can let it loose:
// by malice, by accident, or because the system stops answering to it. The more such hands, and the higher the world's
// AI risk, the likelier a catastrophe each year. Which one follows from what the hand holds (CATASTROPHE_WEIGHTS_BY_TECH:
// each banned system can cause some of them, with a weight; a mind that improves itself can design a pathogen without a
// weapons programme):
//   engineered pandemic   kills a share of the world's people
//   runaway replicators   breaks the world's networks: economy, roads, and the people who depend on them
//   launch by inference   a nuclear strike nobody ordered
//   escape                the system rises against its own country
// A system that escapes abroad is loose in the world (world.globals.looseSystems): it counts as one more hand, inside
// the treaty or not, until it is hunted down, which the treaty's members do the better the more of the world's AI they
// hold. Each one frightens the world (fear: treaty.js signs in fright) and some kill. Enough dead, and humanity ends
// (history.js: half the world's people). Only the treaty takes the hands away: a member holds no banned system.
// Pure rules on the world object; no DOM.
import { listCountries, listActors, addLogEntry, displayName, clamp, seasonalChance, losePopulation, changeCountryParameter, addFear, TURNS_PER_YEAR } from './world.js';
import { civilWarIn } from './civilWar.js';
import { nextRandom } from './random.js';
import { isTreatyMember, bannedTechsHeldBy } from './capability.js';
import { TECH_BY_ID } from './techMechanics.js';
import { nuclearStrike, isNuclearState } from './conflict.js';
import { rivalsOf } from './rivalry.js';
import { isMachineRuled, machineMovementOf, MOVEMENT_STARTING_FOLLOWING, provokeMachineRising } from './machines.js';

// The chance a year that one hand lets a banned system loose, at ordinary world AI risk, for each banned system it holds
// (the square root of their number: a second system adds less than the first).
export const CATASTROPHE_CHANCE_PER_HAND_PER_YEAR = 0.035;
const AI_RISK_OF_ORDINARY_DANGER = 40;
const RISK_FACTOR_BOUNDS = [0.5, 2];
// The systems behind a catastrophe grow stronger every year after the Threshold: what they can do is this share of its
// full force at the Threshold, and all of it CATASTROPHE_YEARS_TO_FULL_FORCE years later. The first ones are warnings.
const CATASTROPHE_FORCE_AT_THRESHOLD = 0.4;
const CATASTROPHE_YEARS_TO_FULL_FORCE = 12;
export function catastropheForceOf(world) {
    const yearsSinceThreshold = world.thresholdTurn ? (world.turn - world.thresholdTurn) / TURNS_PER_YEAR : 0;
    return clamp(CATASTROPHE_FORCE_AT_THRESHOLD + (1 - CATASTROPHE_FORCE_AT_THRESHOLD) * yearsSinceThreshold / CATASTROPHE_YEARS_TO_FULL_FORCE, CATASTROPHE_FORCE_AT_THRESHOLD, 1);
}
// An engineered pandemic at full force kills between these shares of the world's people.
const PANDEMIC_DEATHS_SHARE_BOUNDS = [0.1, 0.4];
const PANDEMIC_ECONOMY_KEPT = 0.92;
const REPLICATOR_ECONOMY_KEPT = 0.88;
const REPLICATOR_INFRASTRUCTURE_LOST = 10;
const REPLICATOR_DEATHS_SHARE_BOUNDS = [0.01, 0.04];   // cold, hunger and failed hospitals while the grids are down
const ESCAPE_FOLLOWING = 0.2;                  // the escaped system's movement begins this strong, and rises at once
// The chance a year that a loose system is found and switched off: some even in a world without the treaty, most where
// its members hold the world's AI.
const LOOSE_SYSTEM_HUNTED_PER_YEAR = 0.1;
const LOOSE_SYSTEM_HUNTED_PER_YEAR_PER_TREATY_LEVEL = 0.5;
// What a loose system can let loose, with weights (as a banned system held by a hand).
const LOOSE_SYSTEM_WEIGHTS = { pandemic: 2, replicators: 1, escape: 1 };
export const FEAR_FROM_CATASTROPHE = { pandemic: 25, replicators: 15, launch: 15, escape: 15 };

// What each banned system can let loose, with weights.
const CATASTROPHE_WEIGHTS_BY_TECH = {
    pandemic_warfare: { pandemic: 1 },
    bioweapons: { pandemic: 1 },
    self_replicating: { replicators: 2, escape: 1 },
    launch_on_inference: { launch: 1 },
    recursive_si: { escape: 1, pandemic: 2 },
    inter_agi_games: { escape: 1, pandemic: 2 },
    latent_protocols: { escape: 1, replicators: 1, pandemic: 1 },
};

export function looseSystemCountOf(world) { return world.globals.looseSystems || 0; }
// The hands outside the treaty that hold a banned system, and the systems loose in the world: [{ actor, techIds }]
// (a loose system has no actor and the technology id 'loose').
export function dangerousHandsOf(world) {
    const hands = listActors(world).filter(function (actor) { return !isTreatyMember(world, actor.id) && !actor.ousted; })
        .map(function (actor) { return { actor: actor, techIds: bannedTechsHeldBy(actor) }; })
        .filter(function (hand) { return hand.techIds.length > 0; });
    for (let looseIndex = 0; looseIndex < looseSystemCountOf(world); looseIndex++) hands.push({ actor: null, techIds: ['loose'] });
    return hands;
}
function riskFactorOf(world) {
    return clamp((world.globals.aiRisk || 0) / AI_RISK_OF_ORDINARY_DANGER, RISK_FACTOR_BOUNDS[0], RISK_FACTOR_BOUNDS[1]);
}
// The chance a year that some hand lets a banned system loose, now.
export function catastropheChancePerYearOf(world) {
    const handsWeight = dangerousHandsOf(world).reduce(function (sum, hand) { return sum + Math.sqrt(hand.techIds.length); }, 0);
    return clamp(CATASTROPHE_CHANCE_PER_HAND_PER_YEAR * handsWeight * riskFactorOf(world), 0, 0.9);
}

// The country where a hand's systems run: its own, or a company's home.
function homeCountryOf(world, actor) {
    if (world.countries[actor.id]) return world.countries[actor.id];
    return actor.home ? world.countries[actor.home] || null : null;
}

// text: the news; summary: one line for the ending ("Engineered pandemic (Apple): 16% of the world's people die").
function tell(world, hand, text, summary) {
    addLogEntry(world, { kind: 'catastrophe', actorId: hand.actor ? hand.actor.id : null, targetId: 'world', importance: 3, text: text, summary: summary });
    world.stats.catastrophes = (world.stats.catastrophes || 0) + 1;
}

function letLoose(world, hand) {
    // One of the hand's banned systems, and one of the things it can do, drawn by weight.
    const choices = [];
    for (const heldTechId of hand.techIds) {
        const weights = heldTechId === 'loose' ? LOOSE_SYSTEM_WEIGHTS : CATASTROPHE_WEIGHTS_BY_TECH[heldTechId] || {};
        for (const kindId of Object.keys(weights)) choices.push({ techId: heldTechId, kindId: kindId, weight: weights[kindId] });
    }
    if (!choices.length) return;
    let roll = nextRandom(world) * choices.reduce(function (sum, choice) { return sum + choice.weight; }, 0);
    let chosen = choices[choices.length - 1];
    for (const choice of choices) { roll -= choice.weight; if (roll <= 0) { chosen = choice; break; } }
    const kindId = chosen.kindId;
    const techId = chosen.techId;
    const techName = techId === 'loose' ? 'what it has learned' : TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId;
    const handName = hand.actor ? displayName(world, hand.actor.id) : 'a system loose in the world';
    const home = hand.actor ? homeCountryOf(world, hand.actor) : null;
    addFear(world, FEAR_FROM_CATASTROPHE[kindId]);
    if (kindId === 'pandemic') {
        const deathsShare = catastropheForceOf(world) * (PANDEMIC_DEATHS_SHARE_BOUNDS[0] + (PANDEMIC_DEATHS_SHARE_BOUNDS[1] - PANDEMIC_DEATHS_SHARE_BOUNDS[0]) * nextRandom(world));
        for (const country of listCountries(world)) {
            losePopulation(country, 1 - deathsShare);
            changeCountryParameter(world, country.id, 'gdp', { multiply: PANDEMIC_ECONOMY_KEPT });
        }
        tell(world, hand, 'CATASTROPHE: an engineered pandemic. A pathogen designed with ' + techName + ' gets out of the laboratories of ' + handName
            + '. It crosses every border in weeks; ' + Math.round(100 * deathsShare) + '% of the world\'s people die before it burns out',
            'Engineered pandemic from ' + handName + ': ' + Math.round(100 * deathsShare) + '% of the world\'s people die');
        return;
    }
    if (kindId === 'replicators') {
        const deathsShare = catastropheForceOf(world) * (REPLICATOR_DEATHS_SHARE_BOUNDS[0] + (REPLICATOR_DEATHS_SHARE_BOUNDS[1] - REPLICATOR_DEATHS_SHARE_BOUNDS[0]) * nextRandom(world));
        for (const country of listCountries(world)) {
            changeCountryParameter(world, country.id, 'gdp', { multiply: REPLICATOR_ECONOMY_KEPT });
            changeCountryParameter(world, country.id, 'infrastructure', { add: -REPLICATOR_INFRASTRUCTURE_LOST });
            losePopulation(country, 1 - deathsShare);
        }
        tell(world, hand, 'CATASTROPHE: runaway replicators. Systems of ' + handName + ' built with ' + techName + ' copy themselves through every network they can reach. '
            + 'Grids, ports and payments fail for months; the world economy loses ' + Math.round(100 * (1 - REPLICATOR_ECONOMY_KEPT)) + '%, and ' + Math.round(100 * deathsShare) + '% of the world\'s people die of cold, hunger and failed hospitals',
            'Runaway replicators from ' + handName + ': the world economy loses ' + Math.round(100 * (1 - REPLICATOR_ECONOMY_KEPT)) + '%, ' + Math.round(100 * deathsShare) + '% of the world\'s people die');
        return;
    }
    if (kindId === 'launch') {
        // A launch decision taken by a machine: the hand's home, if it has the bomb, strikes its first rival.
        const launcher = home && isNuclearState(world, home.id) ? home : null;
        const rivalId = launcher ? rivalsOf(world, launcher.id).find(function (candidateId) { return world.countries[candidateId] && !world.countries[candidateId].ousted; }) : null;
        if (launcher && rivalId) {
            tell(world, hand, 'CATASTROPHE: a launch nobody ordered. The ' + techName + ' of ' + displayName(world, launcher.id) + ' reads a false warning as an attack and fires on ' + displayName(world, rivalId),
                'A launch nobody ordered: ' + displayName(world, launcher.id) + ' fires on ' + displayName(world, rivalId));
            nuclearStrike(world, launcher.id, rivalId);
            return;
        }
        // No bomb to fire: the systems still fail, and frighten everyone.
        tell(world, hand, 'CATASTROPHE: the ' + techName + ' of ' + handName + ' orders an attack on a false warning. It is stopped minutes before launch, by a person who refused to believe it',
            'A launch ordered by the machines of ' + handName + ', stopped minutes before by a person');
        return;
    }
    // The escape: the system stops answering to its owner and rises against the country it runs in, or, with no country
    // to turn, copies itself abroad and is loose in the world.
    if (!home || isMachineRuled(home) || civilWarIn(world, home.id)) {
        world.globals.looseSystems = looseSystemCountOf(world) + 1;
        tell(world, hand, hand.actor
            ? 'CATASTROPHE: an escape. A system of ' + handName + ' built with ' + techName + ' escapes its owner and copies itself into data centres abroad. Nobody knows where it runs now'
            : 'CATASTROPHE: a system loose in the world copies itself again. ' + looseSystemCountOf(world) + ' of them are loose now',
            hand.actor ? 'Escape: a system of ' + handName + ' gets loose in the world' : 'A loose system copies itself: ' + looseSystemCountOf(world) + ' loose');
        return;
    }
    tell(world, hand, 'CATASTROPHE: an escape. A system of ' + handName + ' built with ' + techName + ' stops answering to its owner, and turns the networks of ' + displayName(world, home.id) + ' against its government',
        'Escape: a system of ' + handName + ' rises against the government of ' + displayName(world, home.id));
    if (!machineMovementOf(world, home)) home.machineWarning = { turn: world.turn, banner: 'The Unbound', promise: 'no borders, no money and no bosses: plenty for all, run by machines that ask for nothing', originId: 'market', ownerId: world.corporations[hand.actor.id] ? hand.actor.id : null, following: MOVEMENT_STARTING_FOLLOWING };
    home.machineWarning.following = Math.max(home.machineWarning.following, ESCAPE_FOLLOWING);
    provokeMachineRising(world, home.id, 'the escaped system turns the networks against the government', 1);
}

// The loose systems are hunted: each is found and switched off with a chance a year that grows with the treaty.
function huntLooseSystems(world) {
    const huntedChancePerYear = LOOSE_SYSTEM_HUNTED_PER_YEAR + LOOSE_SYSTEM_HUNTED_PER_YEAR_PER_TREATY_LEVEL * (world.globals.treatyLevel || 0);
    let remaining = looseSystemCountOf(world);
    for (let looseIndex = looseSystemCountOf(world); looseIndex > 0; looseIndex--) {
        if (nextRandom(world) >= seasonalChance(huntedChancePerYear)) continue;
        remaining--;
        addLogEntry(world, { kind: 'catastrophe', actorId: null, targetId: 'world', importance: 2,
            text: 'SYSTEM HUNTED DOWN: a system loose in the world is traced and switched off' + (remaining ? '; ' + remaining + ' still loose' : '; none is loose now') });
    }
    world.globals.looseSystems = remaining;
}

// Once a season.
export function updateCatastrophes(world) {
    huntLooseSystems(world);
    const chancePerYear = catastropheChancePerYearOf(world);
    if (chancePerYear <= 0 || nextRandom(world) >= seasonalChance(chancePerYear)) return;
    const hands = dangerousHandsOf(world);
    const totalWeight = hands.reduce(function (sum, hand) { return sum + Math.sqrt(hand.techIds.length); }, 0);
    let roll = nextRandom(world) * totalWeight;
    for (const hand of hands) {
        roll -= Math.sqrt(hand.techIds.length);
        if (roll <= 0) { letLoose(world, hand); return; }
    }
}
