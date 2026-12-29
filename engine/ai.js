// Decision AI for NPCs and playtest bots. Every option is scored by the actor's values
// (marginal value of its expected changes × success chance, per PP spent).
// Personalities: 'npc' (values + noise), 'smart' (values, little noise), 'random', 'greedy' (one action type), 'passive'.
import {
    listAvailableActions, performAction, corporateSaturation, RACING_ACTION_IDS, BINDING_BREAK_IS_NEWS, BINDING_BROKEN_BY_RACING, BINDING_KEPT_AFTER_RACING,
} from './actions.js';
import { marginalValue, STATE_VALUE_WEIGHTS, stateIdeologyOf, relationBetweenStates } from './values.js';
import { actorTypeOf, getActor, diminishedAddition, listActors, clamp, whileFootprintsAreHeld } from './world.js';
import { capabilityOf, treatyBindingOf } from './capability.js';
import { nextRandom, randomPick } from './random.js';
import { TECH_MECHANICS, TECH_BY_ID } from './techMechanics.js';
import { availableTechsFor, researchCostForActor } from './research.js';
import { isRivalOfPlayer, areFellowFreeStates } from './rivalry.js';
import { evaluateObjective } from './victory.js';
import { contestedCauseIdOf, causeLeadOf, causeContestPushOf, causeContestValueOf } from './causes.js';
import { isHeldByTruce, HOSTILE_ACTION_IDS } from './decisions.js';

// How much a rival cares about hurting the player, next to its own gain: more the closer the player is to winning.
const RIVALRY_BASE_WEIGHT = 0.8;
const RIVALRY_LEAD_WEIGHT = 2.2;
// A rival of the player looks one move ahead: it tries its best few options on a copy of the world and prefers
// the one that advances its own objective and sets the player's back.
const RIVAL_LOOKAHEAD_OPTION_COUNT = 5;
const RIVAL_OBJECTIVE_WEIGHT = 40;          // one point of objective progress is worth this many times the best option's utility, per unit
const RIVAL_SPOILING_WEIGHT = 1.5;          // setting the player back counts this much against advancing oneself

const NOISE_BY_PERSONALITY = { npc: 0.45, smart: 0.12, greedy: 0.0 };
const MINIMUM_UTILITY = 0.015;
const MAXIMUM_ACTIONS_PER_TURN = 9;
// What a computer-played actor makes of binding itself to a treaty, per unit of binding gained.
const TREATY_VALUE_PER_BINDING = 0.25;

function aiMasteryWeight(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'state') return STATE_VALUE_WEIGHTS[stateIdeologyOf(world, actorId)].aiMastery;
    if (actorType === 'corporation') return 0.9;
    return 0.35;
}

function valueOfSpecialChange(world, actorId, change) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    switch (change.kind) {
        case 'research': {
            const researcher = getActor(world, change.actorId);
            if (!researcher || !researcher.research.techId) return 0;
            const cost = researchCostForActor(world, change.actorId, researcher.research.techId) || 1000;
            const share = change.delta / cost;
            const researchWeight = actorTypeOf(world, actorId) === 'corporation' ? 0.9 : 0.45;
            return change.actorId === actorId ? share * researchWeight * aiMasteryWeight(world, actorId) : -share * 0.15;
        }
        case 'stolenTech': return 0.06 * aiMasteryWeight(world, actorId);
        case 'researchPenalty': {
            if (actorType !== 'state' || !world.countries[change.actorId]) return 0;
            const remaining = Math.max(0, 0.6 - (world.countries[change.actorId].researchPenalty || 0));
            return -relationBetweenStates(world, actorId, change.actorId) * 0.1 * Math.min(change.delta, remaining) * aiMasteryWeight(world, actorId);
        }
        case 'softPower': return actorType === 'state' ? 0.0025 * change.delta * (change.toId === 'all' ? 6 : 1) : 0;
        case 'regime': {
            if (actorType === 'state') {
                const ideology = stateIdeologyOf(world, actorId);
                const target = world.countries[change.countryId];
                const importance = Math.min(1.5, Math.sqrt(target.population / 50));
                return (change.key === ideology ? 0.25 : -0.05) * importance * change.delta;
            }
            if (actorType === 'nsa') return ((actor.ideologyAffinity || {})[change.key] || 0) * 0.3 * change.delta;
            return change.key === 'alib' ? 0.2 : 0;
        }
        case 'blocPull': return 0.08;
        case 'conquest': {
            if (actorType !== 'state') return 0;
            const weights = STATE_VALUE_WEIGHTS[stateIdeologyOf(world, actorId)];
            return 0.11 * (weights.military + weights.bloc) * change.delta;
        }
        case 'repressionDebt': return actorType === 'state' && change.countryId === actorId ? -0.004 * change.delta : 0;
        case 'sanction': return 0;
        case 'warSupport': return actorType === 'state' && world.countries[change.countryId] ? -0.12 * relationBetweenStates(world, actorId, change.countryId) : 0;
        case 'privateArmy': return actor.privateArmy > 0 ? 0.02 : 0.1;
        case 'dependence': {
            if (actorType !== 'state' || !world.countries[change.toId]) return 0;
            const weights = STATE_VALUE_WEIGHTS[stateIdeologyOf(world, actorId)];
            const size = Math.min(1.5, Math.sqrt(world.countries[change.toId].gdp / Math.max(1, actor.gdp)) + 0.3);
            return 0.0012 * change.delta * (weights.bloc + 0.4) * size;
        }
        case 'influence': return change.key === actorId ? 0.0035 * change.delta : 0;
        case 'allCorporationsShare': return 0.02;
        case 'programStage': return 0.5;
        case 'treaty': return TREATY_VALUE_PER_BINDING * change.delta;
        case 'powerPoints': return change.actorId === actorId ? change.delta / 100 * 0.08 : 0;
        case 'leak': return 0.04;
        case 'allCountries': return 0.03;
        default: return 0;
    }
}

// The value of an option to its actor.
export function estimateOptionValue(world, actorId, option) {
    return estimateOptionValueFor(world, actorId, actorId, option);
}

// The value, to the judging actor, of an option taken by the acting actor (a rival asks: what does my move cost the player?).
export function estimateOptionValueFor(world, judgeId, actingId, option) {
    const actingActor = getActor(world, actingId);
    let changes;
    try {
        changes = option.action.changes(world, actingActor, option.targetId) || [];
    } catch (error) {
        return -1;
    }
    let value = 0;
    for (const change of changes) {
        if (change.kind === 'param' && change.key !== 'gdp' && world.countries[change.countryId]) {
            const saturation = actorTypeOf(world, actingId) === 'corporation' && change.countryId === option.targetId ? corporateSaturation(world, change.countryId) : 1;
            const appliedDelta = diminishedAddition(world.countries[change.countryId], change.key, change.delta * saturation);
            value += marginalValue(world, judgeId, Object.assign({}, change, { delta: appliedDelta }));
        } else if (['param', 'politics', 'followers', 'world', 'share', 'bannedCorporation', 'bannedNonState'].includes(change.kind)) {
            value += marginalValue(world, judgeId, change);
        } else {
            value += valueOfSpecialChange(world, judgeId, change);
        }
    }
    const chance = option.action.successChance ? option.action.successChance(world, actingActor, option.targetId) : 1;
    return chance * value - (1 - chance) * 0.01;
}

function gaussianNoise(world) {
    const first = Math.max(1e-9, nextRandom(world));
    const second = nextRandom(world);
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}

// ── Solidarity of the free states ──
// The democracies share one cause, so they answer for each other: a free state punishes whoever strikes a fellow
// free state, props up a fellow whose government is failing, and an attacker under a great democracy's
// sanctions thinks twice before striking a free state again.
const SOLIDARITY_MEMORY_SEASONS = 8;
const SOLIDARITY_STRIKES_COUNTED = 6;
const SOLIDARITY_UTILITY_PER_STRIKE = 0.12;
const SOLIDARITY_AID_LEGITIMACY = 50;
const SOLIDARITY_AID_UTILITY_PER_POINT = 0.012;
const SANCTIONED_ATTACKER_FACTOR = 0.5;

function isFreeState(world, stateId) {
    const state = world.countries[stateId];
    return Boolean(state) && state.regime !== 'authoritarian' && state.regime !== 'totalitarian' && !state.machineRule;
}

// How many times each actor has struck a free state other than the given one in recent seasons.
function strikesOnFellowFreeStates(world, stateId) {
    const strikeCountByAttacker = {};
    const records = world.stats.actions;
    for (let index = records.length - 1; index >= 0 && world.turn - records[index].turn <= SOLIDARITY_MEMORY_SEASONS; index--) {
        const record = records[index];
        if (!record.success || !HOSTILE_ACTION_IDS.includes(record.actionId) || isFreeState(world, record.actorId)) continue;
        if (!world.countries[record.actorId] || !areFellowFreeStates(world, stateId, String(record.targetId))) continue;
        strikeCountByAttacker[record.actorId] = (strikeCountByAttacker[record.actorId] || 0) + 1;
    }
    return strikeCountByAttacker;
}

function sanctioningGreatDemocracyCount(world, stateId) {
    const state = world.countries[stateId];
    if (!state || !state.sanctions) return 0;
    return Object.keys(state.sanctions).filter(function (sanctioningId) { return world.countries[sanctioningId] && world.countries[sanctioningId].type === 'major' && isFreeState(world, sanctioningId); }).length;
}

// ── A signed treaty is not broken lightly ──
// An actor bound by a treaty (binding at least BINDING_BREAK_IS_NEWS) weighs the binding it would lose before it races.
// Only an actor whose objective weighs the race heavily, or whose rival side leads its own side in capability by a
// wide margin, still finds racing worth the break. The sides of the race are the free peoples and the autocracies:
// a laboratory of the free world races when the autocracies pull ahead, and the other way round.
const TREATY_BREAK_VALUE_PER_BINDING = 1.0;       // value lost by breaking, per unit of binding held
const RACE_DRIVEN_OBJECTIVE_DRIVE = 0.4;          // share of that loss set aside by an actor whose objective is the race
const RACE_DRIVEN_CORPORATE_AGGRESSION = 0.8;     // corporations at least this aggressive are driven by the race
const RACE_DRIVEN_STATE_AI_MASTERY = 1.0;         // states whose values weigh AI mastery this much are driven by the race
const SIDE_GAP_WITHOUT_DRIVE_POINTS = 0;          // a rival side ahead by this much capability drives nobody yet
const SIDE_GAP_FULL_DRIVE_POINTS = 12;            // a rival side ahead by this much drives the actor to race whatever it signed

// The side an actor races for, from the state itself or a corporation's home: 'free' or 'autocratic' (null: no side).
function raceSideOf(world, actor) {
    const country = world.countries[actor.id] || world.countries[actor.home];
    if (!country || country.machineRule) return null;   // machine states and movements are not in the race of the sides
    return country.regime === 'authoritarian' || country.regime === 'totalitarian' ? 'autocratic' : 'free';
}

// 0 … 1: how hard the race drives the actor to break what it signed.
function raceDriveOf(world, actorId) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    const isDrivenByObjective = actorType === 'corporation' ? (actor.aggression || 0) >= RACE_DRIVEN_CORPORATE_AGGRESSION
        : actorType === 'state' && aiMasteryWeight(world, actorId) >= RACE_DRIVEN_STATE_AI_MASTERY;
    const ownSide = raceSideOf(world, actor);
    let ownSideCapability = 0;
    let rivalSideCapability = 0;
    for (const other of listActors(world)) {
        const otherSide = raceSideOf(world, other);
        if (!otherSide) continue;
        const capability = capabilityOf(other);
        if (otherSide === ownSide) ownSideCapability = Math.max(ownSideCapability, capability);
        else rivalSideCapability = Math.max(rivalSideCapability, capability);
    }
    const gapDrive = clamp((rivalSideCapability - ownSideCapability - SIDE_GAP_WITHOUT_DRIVE_POINTS) / (SIDE_GAP_FULL_DRIVE_POINTS - SIDE_GAP_WITHOUT_DRIVE_POINTS), 0, 1);
    return Math.max(isDrivenByObjective ? RACE_DRIVEN_OBJECTIVE_DRIVE : 0, gapDrive);
}

// The value an actor gives up by breaking its binding (0 for an actor not bound far enough for the break to be news).
function treatyBreakValueOf(world, actorId) {
    const binding = treatyBindingOf(world, actorId);
    if (binding < BINDING_BREAK_IS_NEWS) return 0;
    return TREATY_BREAK_VALUE_PER_BINDING * binding * (1 - raceDriveOf(world, actorId));
}

// ── A rival against the player's cause ──
// The harm an option of a rival does to the player's cause, in the same value as the option's own: its push on the
// cause's contested measures (causes.js) times this value per whole game of the cause. At 1 the harms rivals see in a
// cause have the size of those they see in the role's objective (median about 0.002 for both). A racing act also
// halves the racer's binding (actions.js), which loosens the treaty.
const CAUSE_HARM_VALUE_PER_GAME = 1;

function harmToCauseOf(world, causeId, actingId, option) {
    const actingActor = getActor(world, actingId);
    let changes;
    try {
        changes = option.action.changes(world, actingActor, option.targetId) || [];
    } catch (error) {
        return 0;
    }
    const binding = treatyBindingOf(world, actingId);
    if (RACING_ACTION_IDS.includes(option.action.id) && binding >= BINDING_BROKEN_BY_RACING) {
        changes = changes.concat([{ kind: 'treaty', actorId: actingId, delta: -(1 - BINDING_KEPT_AFTER_RACING) * binding }]);
    }
    const chance = option.action.successChance ? option.action.successChance(world, actingActor, option.targetId) : 1;
    return -chance * causeContestPushOf(world, causeId, changes) * CAUSE_HARM_VALUE_PER_GAME;
}

// Weighing options only reads the world, so the footprints of the corporations are summed once for the whole weighing.
function scoreOptions(world, actorId, noise) {
    return whileFootprintsAreHeld(world, function () { return scoreOptionsWhileFootprintsAreHeld(world, actorId, noise); });
}
function scoreOptionsWhileFootprintsAreHeld(world, actorId, noise) {
    const actor = getActor(world, actorId);
    let breakValue = null;   // computed when the first racing option is scored
    // A truce with the player holds the actor back from striking at the player.
    // No state the player does not lead uses nuclear weapons as a calculated move: that follows the rule of desperation in conflict.js.
    const options = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints && option.action.id !== 'nuclear_strike' && !isHeldByTruce(world, actorId, option.action.id, option.targetId)
            // A free state does not strike another free state.
            && !(HOSTILE_ACTION_IDS.includes(option.action.id) && areFellowFreeStates(world, actorId, String(option.targetId)));
    });
    const isRival = isRivalOfPlayer(world, actorId);
    // A rival sets the player back on the player's cause, or on the role's objective when the player keeps to it.
    const contestedCauseId = isRival ? contestedCauseIdOf(world) : null;
    let playerLead = 0;
    if (contestedCauseId) playerLead = causeLeadOf(world, contestedCauseId);
    else if (isRival) {
        const playerEvaluation = evaluateObjective(world, world.player.id);
        playerLead = playerEvaluation ? playerEvaluation.progress : 0;
    }
    const rivalryWeight = isRival ? RIVALRY_BASE_WEIGHT + RIVALRY_LEAD_WEIGHT * playerLead : 0;
    const actorIsFreeState = isFreeState(world, actorId);
    const strikeCountByAttacker = actorIsFreeState ? strikesOnFellowFreeStates(world, actorId) : {};
    const sanctioningCount = actorIsFreeState ? 0 : sanctioningGreatDemocracyCount(world, actorId);
    for (const option of options) {
        let value = estimateOptionValue(world, actorId, option);
        if (RACING_ACTION_IDS.includes(option.action.id)) {
            if (breakValue === null) breakValue = treatyBreakValueOf(world, actorId);
            value -= breakValue;
        }
        if (isRival) {
            const harmToPlayer = contestedCauseId ? harmToCauseOf(world, contestedCauseId, actorId, option) : -estimateOptionValueFor(world, world.player.id, actorId, option);
            if (harmToPlayer > 0) value += rivalryWeight * harmToPlayer;
        }
        let solidarityUtility = 0;
        const targetId = String(option.targetId);
        const optionIsHostile = HOSTILE_ACTION_IDS.includes(option.action.id);
        if (actorIsFreeState && optionIsHostile && strikeCountByAttacker[targetId]) {
            solidarityUtility = SOLIDARITY_UTILITY_PER_STRIKE * Math.min(SOLIDARITY_STRIKES_COUNTED, strikeCountByAttacker[targetId]);
        }
        if (actorIsFreeState && option.action.id === 'foreign_aid' && areFellowFreeStates(world, actorId, targetId)) {
            solidarityUtility = SOLIDARITY_AID_UTILITY_PER_POINT * Math.max(0, SOLIDARITY_AID_LEGITIMACY - world.countries[targetId].legitimacy);
        }
        value += solidarityUtility * option.cost / 100;
        if (sanctioningCount > 0 && optionIsHostile && isFreeState(world, targetId) && value > 0) value *= Math.pow(SANCTIONED_ATTACKER_FACTOR, sanctioningCount);
        option.utility = value / option.cost * 100 * Math.exp(noise * gaussianNoise(world));
    }
    return options;
}

function worldCopyTextOf(world) {
    const heldLog = world.log;
    const heldActions = world.stats.actions;
    const heldHistory = world.stats.history;
    world.log = [];
    world.stats.actions = [];
    world.stats.history = [];
    const text = JSON.stringify(world);
    world.log = heldLog;
    world.stats.actions = heldActions;
    world.stats.history = heldHistory;
    return text;
}

function chooseAsRival(world, actorId, options) {
    const shortlist = options.filter(function (option) { return option.utility >= MINIMUM_UTILITY; })
        .sort(function (first, second) { return second.utility - first.utility; }).slice(0, RIVAL_LOOKAHEAD_OPTION_COUNT);
    if (shortlist.length < 2) return shortlist[0] || null;
    const playerId = world.player.id;
    // The player's standing: on the player's cause (in shares of a whole game), or on the role's objective.
    const contestedCauseId = contestedCauseIdOf(world);
    function playerStandingIn(someWorld) {
        return contestedCauseId ? causeContestValueOf(someWorld, contestedCauseId) : evaluateObjective(someWorld, playerId).progress;
    }
    const ownProgressBefore = evaluateObjective(world, actorId).progress;
    const playerStandingBefore = playerStandingIn(world);
    const copyText = worldCopyTextOf(world);
    const bestUtility = shortlist[0].utility;
    let choice = null;
    for (const option of shortlist) {
        const copy = JSON.parse(copyText);
        copy.randomState = (copy.randomState + 7919) >>> 0;   // the rival does not get to see the real dice
        performAction(copy, actorId, option.action.id, option.targetId);
        const ownGain = evaluateObjective(copy, actorId).progress - ownProgressBefore;
        const playerLoss = playerStandingBefore - playerStandingIn(copy);
        option.rivalScore = option.utility / bestUtility + RIVAL_OBJECTIVE_WEIGHT * (ownGain + RIVAL_SPOILING_WEIGHT * playerLoss);
        if (!choice || option.rivalScore > choice.rivalScore) choice = option;
    }
    return choice;
}

// Spends the actor's PP for this turn. Returns the list of performed actions.
export function playTurnForActor(world, actorId, personality) {
    const style = personality || 'npc';
    const performed = [];
    if (style === 'passive') return performed;
    const actor = getActor(world, actorId);
    let greedyActionId = null;

    for (let step = 0; step < MAXIMUM_ACTIONS_PER_TURN && world.status === 'running'; step++) {
        let choice = null;
        if (style === 'random') {
            const options = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints && option.action.id !== 'nuclear_strike'; });
            if (!options.length || nextRandom(world) < 0.1) break;
            choice = randomPick(world, options);
        } else {
            const options = scoreOptions(world, actorId, NOISE_BY_PERSONALITY[style] || 0);
            let candidates = options;
            if (style === 'greedy' && greedyActionId) {
                candidates = options.filter(function (option) { return option.action.id === greedyActionId; });
            }
            if (style === 'npc' && isRivalOfPlayer(world, actorId) && evaluateObjective(world, actorId)) {
                choice = chooseAsRival(world, actorId, candidates);
            } else {
                for (const option of candidates) {
                    if (option.utility < MINIMUM_UTILITY) continue;
                    if (!choice || option.utility > choice.utility) choice = option;
                }
            }
            if (!choice) break;
            if (style === 'greedy' && !greedyActionId) greedyActionId = choice.action.id;
        }
        const result = performAction(world, actorId, choice.action.id, choice.targetId);
        if (!result.ok) break;
        performed.push({ actionId: choice.action.id, targetId: choice.targetId, success: result.success });
    }
    return performed;
}

// ── Research choice ─────────────────────────────────────────────────────────

function techValueFor(world, actorId, techId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    const mechanics = TECH_MECHANICS[techId];
    const tech = TECH_BY_ID[techId];
    const polityKey = actorType === 'corporation' ? 'corp' : actorType === 'nsa' ? 'ns' : (actor.regime === 'authoritarian' || actor.regime === 'totalitarian') ? 'auth' : 'dem';
    const buffs = (tech.effects && tech.effects[polityKey]) || {};
    let value = 1 + ((buffs.tech_buff || 0) + (buffs.gdp_buff || 0) + (buffs.mil_buff || 0)) / 8;
    if (actorType === 'state') {
        const weights = STATE_VALUE_WEIGHTS[stateIdeologyOf(world, actorId)];
        value += mechanics.automation * 0.25 * weights.prosperity + mechanics.surveillancePower * 0.35 * Math.max(0, weights.control)
            + mechanics.militaryPower * 0.25 * weights.military + mechanics.safety * 0.3 * Math.max(0, weights.liberty)
            + mechanics.mediaPower * 0.2 * Math.max(0, weights.purity - 0.6) + mechanics.frontier * 0.2 * weights.aiMastery;
    } else if (actorType === 'corporation') {
        value += mechanics.automation * 0.4 + mechanics.frontier * 0.35 + mechanics.mediaPower * 0.15 + mechanics.militaryPower * 0.1
            + mechanics.safety * (actor.safetyFocus || 0);
    } else {
        value += mechanics.mediaPower * 0.4 + mechanics.militaryPower * 0.3 * (actor.militancy || 0) + mechanics.surveillancePower * 0.1;
    }
    return value;
}

// Technologies only a militant non-state actor would set out to build.
const MILITANT_ONLY_TECHS = new Set(['darkweb_cults', 'open_src_weapons', 'bioweapons', 'pandemic_warfare', 'blackmail_infra', 'cyberweapons', 'autonomous_drone', 'drone_swarms']);
const MINIMUM_MILITANCY_FOR_WEAPONS = 0.5;

function refusesTech(world, actorId, techId) {
    if (actorTypeOf(world, actorId) !== 'nsa' || !MILITANT_ONLY_TECHS.has(techId)) return false;
    return (getActor(world, actorId).militancy || 0) < MINIMUM_MILITANCY_FOR_WEAPONS;
}

// Picks a research project when the actor has none. Bots and NPCs use this; the human player chooses.
export function chooseResearch(world, actorId) {
    const actor = getActor(world, actorId);
    if (actor.research.techId) return actor.research.techId;
    const options = availableTechsFor(world, actorId);
    if (!options.length) return null;
    let bestTechId = null;
    let bestScore = -Infinity;
    for (const techId of options) {
        if (refusesTech(world, actorId, techId)) continue;
        const cost = researchCostForActor(world, actorId, techId);
        const score = techValueFor(world, actorId, techId) / Math.sqrt(cost) * (0.8 + 0.4 * nextRandom(world));
        if (score > bestScore) { bestScore = score; bestTechId = techId; }
    }
    actor.research.techId = bestTechId;
    return bestTechId;
}
