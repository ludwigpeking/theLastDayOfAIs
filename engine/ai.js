// Decision AI for NPCs and playtest bots. Every option is scored by the actor's values
// (marginal value of its expected changes × success chance, per PP spent).
// Personalities: 'npc' (values + noise), 'smart' (values, little noise), 'random', 'greedy' (one action type), 'passive'.
import { listAvailableActions, performAction, corporateSaturation } from './actions.js';
import { marginalValue, STATE_VALUE_WEIGHTS, stateIdeologyOf, relationBetweenStates } from './values.js';
import { actorTypeOf, getActor, diminishedAddition } from './world.js';
import { nextRandom, randomPick } from './random.js';
import { TECH_MECHANICS, TECH_BY_ID } from './techMechanics.js';
import { availableTechsFor, researchCostForActor } from './research.js';

const NOISE_BY_PERSONALITY = { npc: 0.45, smart: 0.12, greedy: 0.0 };
const MINIMUM_UTILITY = 0.015;
const MAXIMUM_ACTIONS_PER_TURN = 9;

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
        case 'privateArmy': return actor.privateArmy > 0 ? 0.02 : 0.1;
        case 'leak': return 0.04;
        case 'allCountries': return 0.03;
        default: return 0;
    }
}

export function estimateOptionValue(world, actorId, option) {
    const actor = getActor(world, actorId);
    let changes;
    try {
        changes = option.action.changes(world, actor, option.targetId) || [];
    } catch (error) {
        return -1;
    }
    let value = 0;
    for (const change of changes) {
        if (change.kind === 'param' && change.key !== 'gdp' && world.countries[change.countryId]) {
            const saturation = actorTypeOf(world, actorId) === 'corporation' && change.countryId === option.targetId ? corporateSaturation(world, change.countryId) : 1;
            const appliedDelta = diminishedAddition(world.countries[change.countryId], change.key, change.delta * saturation);
            value += marginalValue(world, actorId, Object.assign({}, change, { delta: appliedDelta }));
        } else if (['param', 'politics', 'followers', 'world', 'share', 'bannedCorporation', 'bannedNonState'].includes(change.kind)) {
            value += marginalValue(world, actorId, change);
        } else {
            value += valueOfSpecialChange(world, actorId, change);
        }
    }
    const chance = option.action.successChance ? option.action.successChance(world, actor, option.targetId) : 1;
    return chance * value - (1 - chance) * 0.01;
}

function gaussianNoise(world) {
    const first = Math.max(1e-9, nextRandom(world));
    const second = nextRandom(world);
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}

function scoreOptions(world, actorId, noise) {
    const actor = getActor(world, actorId);
    const options = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints; });
    for (const option of options) {
        const value = estimateOptionValue(world, actorId, option);
        option.utility = value / option.cost * 100 * Math.exp(noise * gaussianNoise(world));
    }
    return options;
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
            const options = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints; });
            if (!options.length || nextRandom(world) < 0.1) break;
            choice = randomPick(world, options);
        } else {
            const options = scoreOptions(world, actorId, NOISE_BY_PERSONALITY[style] || 0);
            let candidates = options;
            if (style === 'greedy' && greedyActionId) {
                candidates = options.filter(function (option) { return option.action.id === greedyActionId; });
            }
            for (const option of candidates) {
                if (option.utility < MINIMUM_UTILITY) continue;
                if (!choice || option.utility > choice.utility) choice = option;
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
