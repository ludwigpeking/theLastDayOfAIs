// Action catalog. Every action is data plus small functions:
//   cost(world, actor)                  PP cost before the repetition surcharge
//   targets                             'self' | 'foreign_country' | 'any_country' | 'own_corporation' | 'own_movement' | 'war'
//   isAvailable(world, actor, targetId) extra availability conditions
//   successChance(world, actor, targetId)
//   changes(world, actor, targetId)     expected parameter changes on success (used by the AI and applied as-is)
//   onSuccess / onFailure               special logic (wars, coups, tech theft, bans …), returns a short text
// Repeating an action in the same turn costs 75% more each time — a busy turn is a varied turn.
import {
    listCountries, isAtWar, corporationsPresentIn, displayName, addLogEntry, changeCountryParameter,
    changeWorldParameter, shiftPolitics, changeFollowers, clamp, actorTypeOf, getActor, corporationFootprint,
    TURNS_PER_YEAR, turnsInYears,
    stateSectorOf,
    addCorporateInfluence, influenceGainFactorOf, captureNewsImportanceOf,
} from './world.js';
import { nextRandom, randomPick } from './random.js';
import { sumMechanic, TECH_BY_ID } from './techMechanics.js';
import { techCostFactorOf, techEffectFactorOf, techChanceBonusOf, isActionOpenedFor, techOpenerText } from './techActions.js';
import { annualResearchOutputOf, techIsAvailableTo, grantTech, leakTech } from './research.js';
import { relationBetweenStates } from './values.js';
import { releaseWeights, capabilityPresentIn, capabilityOf, isTreatyMember, TREATY_BANNED_TECH_IDS, bannedTechsHeldBy } from './capability.js';
import { treatySigningBlockerOf, treatyWithdrawalBlockerOf, joinTreaty, withdrawFromTreaty, dismantleBannedSystems } from './treaty.js';
import {
    ensureCivilWars, civilWarById, backSide, sideBackedBy, sideNameOf, isMachineSide, launchGovernmentOffensive, offerTerms, termsChanceOf,
    canMovementRise, raiseMovementRebellion, BACKING_KINDS, BACKING_YEARS, ARMED_MOVEMENT_MILITANCY, civilWarIn,
    fightsMachine, humanStateBackersOf, sabotageShareOf,
} from './civilWar.js';
// The technologies the AI Safety Treaty bans, by name, for the texts of the actions.
const TREATY_BANNED_TECH_NAMES_TEXT = TREATY_BANNED_TECH_IDS.map(function (techId) { return TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId; }).join(', ');
import { isSelfSufficient, startSelfSufficiency, endSelfSufficiency, selfSufficiencyBlockerOf, selfSufficiencyCostOf } from './economy.js';
import {
    startWar, joinWar, commitToWar, forceRegimeChange, attemptRevolution, transformRegime, warOdds, endWar, effectiveSurveillance, makeClient,
    warOfBelligerent, sideOfBelligerent, offerPeace, BREAKING_EDGE_MORALE, isYoungWorldWar,
} from './politics.js';
import {
    doctrineAllowsAction, doctrineCostFactor, doctrineEffectFactor, doctrineChanceBonus, dependenceFactorOf, influenceFactorOf,
    updateMilestones, dropUnfitDoctrine, DOCTRINES,
} from './doctrines.js';
import { isAutocracy, checkVictory, evaluateObjective, CLIENT_DEPENDENCE, CAPTURE_INFLUENCE, MARS_PROGRAM_STAGES, followerShareOfWorld } from './victory.js';
import { captureState, diffStates } from './feedback.js';
import { isNuclearState, nuclearStrike, answerNuclearStrike, FLASHPOINTS, quarrelBetween, mayUseNuclearWeaponsIn } from './conflict.js';
import { isMachineRuled, liberate, provokeMachineRising, PROVOKED_FOLLOWING } from './machines.js';
import {
    OPERATIONS, THEATRES, startOperation, runningOperationOf, fightingSideOf, heldShareOf, allyCandidatesOf, callAllies, ALLY_CALL_REST_SEASONS,
    peaceTermsOf, makePeace, refusePeace, rallyNation, RALLY_MORALE_GAIN,
} from './warfare.js';
import {
    factionEffectFactor, feedFaction, purgeStrongestFaction, shareSpoils, factionsOf, crisisWindowFactor, CONTRIBUTION_POINTS, addContribution,
    SELF_COUP_LEAST_LOYALTY, selfCoupChanceOf, selfCoupHoldoutsOf, settleSuccessfulSelfCoup, settleFailedSelfCoup,
} from './factions.js';

const OPEN_REGIME_FACTOR = { alib: 1.5, democracy: 1.0, authoritarian: 0.6, totalitarian: 0.3 };
// The share of its arms a machine movement keeps when it rises against a government that pulled the plug.
const PLUG_PULLED_ARMS_FACTOR = 0.6;
export const MAXIMUM_MARKET_SHARE = 25;

function mediaPowerOf(actor) { return sumMechanic(actor.techs, 'mediaPower'); }
function surveillancePowerOf(actor) { return sumMechanic(actor.techs, 'surveillancePower'); }
function militaryTechOf(actor) { return sumMechanic(actor.techs, 'militaryPower'); }

function param(countryId, key, delta) { return { countryId: countryId, kind: 'param', key: key, delta: delta }; }
function politics(countryId, key, delta) { return { countryId: countryId, kind: 'politics', key: key, delta: delta }; }
function followers(countryId, key, delta) { return { countryId: countryId, kind: 'followers', key: key, delta: delta }; }
function worldChange(key, delta) { return { kind: 'world', key: key, delta: delta }; }
function dependence(fromId, toId, delta) { return { kind: 'dependence', fromId: fromId, toId: toId, delta: delta }; }
function influence(countryId, corporationId, delta) { return { kind: 'influence', countryId: countryId, key: corporationId, delta: delta }; }

// Large economies are harder to buy: influence gained per action shrinks with the size of the country.
// The enemy a belligerent would strike in a war: the main state of the other side. Null if the actor is not in the war.
// Whom a nuclear strike from this actor falls on: the one that last struck it with nuclear weapons, else the main enemy.
function nuclearEnemyOf(war, actorId) {
    if (war.nuclearTargetOf && war.nuclearTargetOf[actorId]) return war.nuclearTargetOf[actorId];
    if (war.attacker === actorId || war.attackerSupporters.includes(actorId)) return war.defender;
    if (war.defender === actorId || war.defenderSupporters.includes(actorId)) return war.attacker;
    return null;
}

// ── Three rules of scale ────────────────────────────────────────────────────
// 1. Diminishing returns: repeating the same action on the same target does less each time, until it has rested.
// 2. Size: a large country is harder to move than a small one.
// 3. Leverage: a small state that works by manoeuvre and secrecy against a much larger one does better than its size says.
const REPETITION_MEMORY_SEASONS = 12;
const REPETITION_FADE_PER_SEASON = 0.8;
const REPETITION_WEIGHT = 0.35;
const SIZE_EXPONENT = 0.2;
const LEVERAGE_CATEGORIES = ['covert', 'diplomacy', 'politics'];
const LEVERAGE_SIZE_RATIO = 3;
const LEVERAGE_EFFECT_FACTOR = 1.6;
const LEVERAGE_CHANCE_BONUS = 0.15;
// Parameters that describe a society, which is harder to move the larger it is (armies, money and research are amounts, not moods).
const SIZE_SENSITIVE_PARAMETERS = ['legitimacy', 'unrest', 'tradition', 'surveillance', 'welfare', 'internetOpenness', 'literacy', 'infrastructure', 'aiAdoption', 'unemployment', 'inequality'];
const SIZE_SENSITIVE_KINDS = ['politics', 'followers', 'dependence', 'softPower'];

function repetitionKey(action, targetId) { return action.id + '|' + targetId; }

// Research spending is exempt (it is paid for by the season's output); so are changes of regime. Everything else,
// treaties and the other technology actions included, does less each time it is repeated.
const ACTIONS_WITHOUT_DIMINISHING_RETURNS = ['fund_research', 'research_sprint'];
// The name of the completed focus that closed an action for the actor for good, or null.
export function focusClosingNameOf(actor, actionId) {
    const closedActions = actor && actor.focus && actor.focus.modifiers.closedActions;
    return closedActions && closedActions[actionId] ? closedActions[actionId] : null;
}
function isSteadyActionOf(actor, actionId) {
    const steadyActionIds = actor && actor.focus && actor.focus.modifiers.steadyActionIds;
    return Boolean(steadyActionIds && steadyActionIds.includes(actionId));
}

export function repetitionFactorOf(world, actorId, action, targetId) {
    if (ACTIONS_WITHOUT_DIMINISHING_RETURNS.includes(action.id) || action.category === 'regime') return 1;
    const actor = getActor(world, actorId);
    if (isSteadyActionOf(actor, action.id)) return 1;
    const uses = (actor.actionMemory && actor.actionMemory[repetitionKey(action, targetId)]) || [];
    let fadedUseCount = 0;
    for (const useTurn of uses) fadedUseCount += Math.pow(REPETITION_FADE_PER_SEASON, Math.max(0, world.turn - useTurn));
    return 1 / (1 + REPETITION_WEIGHT * fadedUseCount);
}

function rememberUse(world, actor, action, targetId) {
    actor.actionMemory = actor.actionMemory || {};
    const key = repetitionKey(action, targetId);
    const uses = (actor.actionMemory[key] || []).filter(function (useTurn) { return world.turn - useTurn < REPETITION_MEMORY_SEASONS; });
    uses.push(world.turn);
    actor.actionMemory[key] = uses;
}

// ── Sums over the world, taken once while nothing changes ──
// Listing the options of an actor, or working out what one action would change, only reads the world. For as long as
// such a reading lasts, the world economy and the footprint of each corporation are summed once and then reused.
// The numbers are exactly those a fresh sum would give, because nothing can change them in between.
let heldReading = null;
function whileWorldIsRead(world, readWorld) {
    if (heldReading && heldReading.world === world) return readWorld();
    const outerReading = heldReading;
    heldReading = { world: world, worldGdp: null, footprintByCorporation: {} };
    try {
        return readWorld();
    } finally {
        heldReading = outerReading;
    }
}
function sumOfWorldGdp(world) {
    let worldGdp = 0;
    for (const country of listCountries(world)) worldGdp += country.gdp;
    return worldGdp;
}
function worldGdpNow(world) {
    if (!heldReading || heldReading.world !== world) return sumOfWorldGdp(world);
    if (heldReading.worldGdp === null) heldReading.worldGdp = sumOfWorldGdp(world);
    return heldReading.worldGdp;
}
function footprintNow(world, corporation) {
    if (!heldReading || heldReading.world !== world) return corporationFootprint(world, corporation);
    if (heldReading.footprintByCorporation[corporation.id] === undefined) heldReading.footprintByCorporation[corporation.id] = corporationFootprint(world, corporation);
    return heldReading.footprintByCorporation[corporation.id];
}

export function sizeFactorOf(world, country) {
    const totalGdp = worldGdpNow(world);
    return clamp(Math.pow(totalGdp / listCountries(world).length / Math.max(1, country.gdp), SIZE_EXPONENT), 0.6, 1.25);
}

// { effectFactor, chanceBonus } for a lesser state acting against a much larger country.
export function leverageOf(world, actorId, action, targetId) {
    const actor = world.countries[actorId];
    const target = world.countries[targetId];
    const applies = actor && target && actorId !== targetId && actor.type !== 'major' && LEVERAGE_CATEGORIES.includes(action.category) && target.gdp >= LEVERAGE_SIZE_RATIO * actor.gdp;
    return applies ? { effectFactor: LEVERAGE_EFFECT_FACTOR, chanceBonus: LEVERAGE_CHANCE_BONUS } : { effectFactor: 1, chanceBonus: 0 };
}

export function corporateInfluenceIn(corporation, countryId) {
    return (corporation.influence || {})[countryId] || 0;
}
// A government captured by a corporation cannot regulate, break up or expel it.
function isCapturedBy(world, countryId, corporationId) {
    return corporateInfluenceIn(world.corporations[corporationId], countryId) >= CAPTURE_INFLUENCE;
}

// The Mars Program: five stages, each needing believers, technologies and a world capable enough.
export const MARS_PROGRAM = [
    { name: 'Orbital Foundry',   cost: 70,  followerShare: 0.012, techCount: 5,  agiProgress: 40 },
    { name: 'Lunar Gateway',     cost: 100, followerShare: 0.016, techCount: 7,  agiProgress: 55 },
    { name: 'Autonomous Fleet',  cost: 130, followerShare: 0.022, techCount: 9,  agiProgress: 70 },
    { name: 'First Landing',     cost: 160, followerShare: 0.030, techCount: 11, agiProgress: 85 },
    { name: 'The City',          cost: 200, followerShare: 0.036, techCount: 13, agiProgress: 95 },
];
export function nextMarsStage(actor) {
    return MARS_PROGRAM[actor.programStage || 0] || null;
}

function regimeIs(actor, regimes) { return regimes.includes(actor.regime); }

// How open a country's internet can be: as far as its network reaches (infrastructure 60 carries openness 0.7).
const OPENNESS_REACH_ABOVE_INFRASTRUCTURE = 0.1;
function opennessReachOf(country) { return country.infrastructure / 100 + OPENNESS_REACH_ABOVE_INFRASTRUCTURE; }

// Top ideology a non-state actor pushes.
function favouriteIdeology(nonStateActor) {
    let best = 'democracy';
    let bestAffinity = -1;
    for (const ideology of Object.keys(nonStateActor.ideologyAffinity || {})) {
        if (nonStateActor.ideologyAffinity[ideology] > bestAffinity) {
            bestAffinity = nonStateActor.ideologyAffinity[ideology];
            best = ideology;
        }
    }
    return best;
}

// How receptive a country is to a non-state actor's recruitment (0.3 … 3).
export function recruitmentReceptiveness(world, nonStateActor, country) {
    let receptiveness = 1;
    const erosion = Math.max(0, -country.traditionChange);
    if (nonStateActor.religious) receptiveness += 0.25 * erosion + 0.6 * country.unemployment * 5 * 0.2 + (country.tradition < 40 ? 0.3 : 0);
    if (nonStateActor.id === 'mars') receptiveness += 1.5 * country.aiAdoption + (country.literacy - 0.8);
    if (nonStateActor.id === 'green') receptiveness += 1.2 * country.aiAdoption + 3 * country.unemployment;
    if (nonStateActor.id === 'opensoc') receptiveness += (country.regime === 'authoritarian' || country.regime === 'totalitarian' ? 0.8 : 0) + country.internetOpenness * 0.5;
    if ((nonStateActor.militancy || 0) > 0.5) receptiveness += country.unrest / 60 + country.unemployment * 4 - country.surveillance / 200;
    if (nonStateActor.bannedIn[country.id]) receptiveness *= 0.3;
    receptiveness *= 1 - Math.min(0.7, effectiveSurveillance(country) / 200);
    return clamp(receptiveness, 0.15, 3);
}

// ── State actions ───────────────────────────────────────────────────────────

// A government that a corporation has lobbied into regulating AI cannot loosen the rules again for a while
// (see Lobby for Regulation).
function isDeregulationForbidden(world, country) { return (country.deregulationForbiddenUntilTurn || 0) > world.turn; }

// A side sues for peace only when its morale has fallen this low.
const PEACE_SEEKING_MORALE = 55;
const SELF_TRANSFORMATION_REST_YEARS = 10;

// A state cannot remake its own system twice in a decade.
function mayTransformItself(world, country) {
    return country.lastSelfTransformationTurn === undefined || world.turn - country.lastSelfTransformationTurn >= turnsInYears(SELF_TRANSFORMATION_REST_YEARS);
}

// Leaked technology on the dark web: anything at least two states hold and the buyer is able to use.
function technologiesForSaleTo(world, buyerId) {
    const holderCount = {};
    for (const country of listCountries(world)) for (const techId of country.techs) holderCount[techId] = (holderCount[techId] || 0) + 1;
    return Object.keys(holderCount).filter(function (techId) {
        return holderCount[techId] >= 2 && techIsAvailableTo(world, buyerId, techId);
    });
}

const STATE_ACTIONS = [
    {
        id: 'invest_infrastructure', label: 'Invest in Infrastructure', category: 'economy', targets: 'self',
        description: 'Roads, grids, fibre, data centers. Raises productivity.',
        cost: function () { return 35; },
        changes: function (world, actor) { return [param(actor.id, 'infrastructure', 4 * (1.1 - actor.infrastructure / 100))]; },
    },
    {
        id: 'invest_education', label: 'Invest in Education', category: 'economy', targets: 'self',
        description: 'Schools and universities. Literacy drives research and re-employment of displaced workers.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'literacy', 0.025 * (1.03 - actor.literacy) / 0.3 + 0.002)]; },
    },
    {
        id: 'fund_research', label: 'Fund AI Research', category: 'technology', targets: 'self',
        description: 'Crash program: +60% of a year’s research output.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return Boolean(actor.research.techId); },
        changes: function (world, actor) { return [{ kind: 'research', actorId: actor.id, delta: 0.6 * annualResearchOutputOf(world, actor.id) }]; },
    },
    {
        id: 'automate_economy', label: 'Subsidize Automation', category: 'technology', targets: 'self',
        description: 'Tax credits for deploying AI. Output rises — and so does displacement.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'aiAdoption', 0.03), param(actor.id, 'tradition', -1)]; },
    },
    {
        id: 'retraining_program', label: 'Retraining Program', category: 'society', targets: 'self',
        description: 'Re-skill displaced workers. It works while there are jobs a machine cannot do: the more capable the AI at work in your country, the less it achieves.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return actor.unemployment > actor.naturalUnemployment + 0.01; },
        changes: function (world, actor) {
            const jobsLeftForPeople = 1 - 0.8 * capabilityPresentIn(world, actor) / 100;
            return [param(actor.id, 'unemployment', -Math.min(0.025, actor.displacedPool * 0.35 + 0.004) * jobsLeftForPeople), param(actor.id, 'legitimacy', 1)];
        },
    },
    {
        id: 'raise_welfare', label: 'Raise Welfare / UBI', category: 'policy', policy: 'welfare', targets: 'self',
        description: 'Standing policy: +0.10 welfare. Calms unrest; costs PP every season.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.welfare < 0.95; },
        changes: function (world, actor) { return [param(actor.id, 'welfare', 0.1), param(actor.id, 'unrest', -3), param(actor.id, 'legitimacy', 1)]; },
    },
    {
        id: 'cut_welfare', label: 'Cut Welfare', category: 'policy', policy: 'welfare', targets: 'self',
        description: 'Standing policy: −0.10 welfare. Frees PP every season; angers the street.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.welfare > 0.05; },
        changes: function (world, actor) { return [param(actor.id, 'welfare', -0.1), param(actor.id, 'unrest', 3), param(actor.id, 'legitimacy', -2)]; },
    },
    {
        id: 'expand_surveillance', label: 'Expand Surveillance', category: 'policy', policy: 'surveillance', targets: 'self',
        description: 'Standing policy: +10 surveillance. Suppresses revolt; democracies pay in legitimacy.',
        cost: function () { return 25; },
        isAvailable: function (world, actor) { return actor.surveillance < 98; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'surveillance', 10), param(actor.id, 'unrest', -2)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -3), politics(actor.id, 'democracy', -0.01));
            else changes.push(politics(actor.id, 'totalitarian', 0.01));
            return changes;
        },
    },
    {
        id: 'reduce_surveillance', label: 'Reduce Surveillance', category: 'policy', policy: 'surveillance', targets: 'self',
        description: 'Standing policy: −10 surveillance.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.surveillance > 5; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'surveillance', -10), politics(actor.id, 'democracy', 0.01)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', 2));
            else changes.push(param(actor.id, 'unrest', 2));
            return changes;
        },
    },
    {
        id: 'open_internet', label: 'Open the Internet', category: 'policy', policy: 'internetOpenness', targets: 'self',
        description: 'Standing policy: +0.08 openness. Growth and foreign ideas flow in. Openness cannot run ahead of the network: it needs the infrastructure to reach people. '
            + 'An autocracy pays in control: unrest, lost belief and a pull toward democracy, less the more it watches.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.internetOpenness < Math.min(0.98, opennessReachOf(actor)); },
        requirementText: function (world, actor) {
            if (actor.internetOpenness >= 0.98) return 'The internet is already open';
            return 'The network does not reach further: openness is held at ' + Math.round(100 * opennessReachOf(actor)) + '% by infrastructure ' + Math.round(actor.infrastructure) + '. Invest in infrastructure first';
        },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'internetOpenness', 0.08)];
            // Foreign news and foreign ideas come in with foreign business; a government that rules by controlling the story
            // loses some of it, unless it watches everything.
            if (regimeIs(actor, ['authoritarian', 'totalitarian'])) {
                const exposure = 1 - 0.5 * actor.surveillance / 100;
                changes.push(param(actor.id, 'unrest', 3 * exposure), param(actor.id, 'legitimacy', -2 * exposure), politics(actor.id, 'democracy', 0.02 * exposure));
            }
            return changes;
        },
    },
    {
        id: 'restrict_internet', label: 'Restrict the Internet', category: 'policy', policy: 'internetOpenness', targets: 'self',
        description: 'Standing policy: −0.08 openness. Blocks foreign influence; costs growth.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.internetOpenness > 0.05; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'internetOpenness', -0.08)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -3));
            return changes;
        },
    },
    {
        id: 'accelerate_ai', label: 'Accelerate AI', category: 'policy', policy: 'aiPolicy', targets: 'self',
        description: 'Standing policy: deregulate AI (+0.25). Faster adoption and research, faster erosion.',
        requirementText: function (world, actor) {
            return isDeregulationForbidden(world, actor) ? 'A law passed at the request of a corporation keeps the AI rules in force for ' + (actor.deregulationForbiddenUntilTurn - world.turn) + ' more seasons.' : 'AI policy below +0.95.';
        },
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.aiPolicy < 0.95 && !isDeregulationForbidden(world, actor); },
        changes: function (world, actor) { return [param(actor.id, 'aiPolicy', 0.25)]; },
    },
    {
        id: 'restore_control', label: 'Pull the Plug', category: 'policy', targets: 'self',
        // A getter: the machine module's numbers are read when the text is shown, not while the modules load.
        get description() {
            return 'Switch off and audit the systems behind the machine movement, and seize its servers. A young movement falls apart; one followed by '
                + Math.round(100 * PROVOKED_FOLLOWING) + '% of the people or more rises at once, but without the ' + Math.round(100 * (1 - PLUG_PULLED_ARMS_FACTOR)) + '% of its arms the shutdown took.';
        },
        requirementText: function () { return 'Only while a machine movement grows in your country.'; },
        cost: function () { return 45; },
        isAvailable: function (world, actor) { return Boolean(actor.machineWarning) && !civilWarIn(world, actor.id); },
        changes: function (world, actor) { return [param(actor.id, 'gdp', -0.03), param(actor.id, 'aiPolicy', -0.3), param(actor.id, 'aiAdoption', -0.05)]; },
        onSuccess: function (world, actor) {
            const outcome = provokeMachineRising(world, actor.id, 'the government pulls the plug on the systems behind it', PLUG_PULLED_ARMS_FACTOR);
            return outcome === 'rising' ? 'the machines rise at once, with less of the army than they would have had' : 'the movement falls apart';
        },
    },
    {
        id: 'sabotage_machine', label: 'Sabotage a Machine State', category: 'covert', targets: 'foreign_country',
        description: 'Strike the power and compute a machine government runs on. Weakens its armies before a war of liberation.',
        requirementText: function () { return 'The target must be under machine rule.'; },
        cost: function () { return 35; },
        isAvailable: function (world, actor, targetId) { return isMachineRuled(world.countries[targetId]); },
        successChance: function (world, actor) { return clamp(0.35 + 0.04 * actor.techs.filter(function (techId) { return sumMechanic([techId], 'safety') > 0; }).length, 0.35, 0.8); },
        changes: function (world, actor, targetId) { return [param(targetId, 'military', -0.15 * world.countries[targetId].military), param(targetId, 'gdp', -0.04)]; },
        onFailure: function (world, actor) {
            changeCountryParameter(world, actor.id, 'infrastructure', { add: -3 });
            return 'traced — your own grid is hit in return';
        },
    },
    {
        id: 'restrict_ai', label: 'Restrict AI', category: 'policy', policy: 'aiPolicy', targets: 'self',
        description: 'Standing policy: regulate AI (−0.25). Slower adoption, protects jobs and tradition.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.aiPolicy > -0.95; },
        changes: function (world, actor) { return [param(actor.id, 'aiPolicy', -0.25), param(actor.id, 'tradition', 0.5)]; },
    },
    {
        id: 'preserve_culture', label: 'Preserve Culture & Tradition', category: 'society', targets: 'self',
        description: 'Heritage, faith and family programs. Slows the erosion of the social fabric.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'tradition', 3), param(actor.id, 'unrest', -1)]; },
    },
    {
        id: 'national_address', label: 'Public Campaign', category: 'society', targets: 'self', regimes: ['democracy', 'alib'],
        description: 'Speeches, town halls, coalition building.',
        cost: function () { return 25; },
        changes: function (world, actor) { return [param(actor.id, 'legitimacy', 3), politics(actor.id, 'ruling', 0.02)]; },
    },
    {
        id: 'propaganda', label: 'State Propaganda', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Saturate media with the regime\'s story. Stronger with media technologies.',
        cost: function () { return 25; },
        changes: function (world, actor) {
            const mediaBoost = 1 + Math.min(1, mediaPowerOf(actor) / 20);
            return [param(actor.id, 'legitimacy', 4 * mediaBoost), politics(actor.id, 'ruling', 0.02 * mediaBoost)];
        },
    },
    {
        id: 'crackdown', label: 'Crackdown', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Arrests and curfews. Unrest falls now; resentment stays.',
        cost: function () { return 30; },
        changes: function (world, actor) {
            const control = 1 + Math.min(1, (actor.surveillance / 100) * (1 + surveillancePowerOf(actor) / 30));
            return [param(actor.id, 'unrest', -8 * control), param(actor.id, 'legitimacy', -2), politics(actor.id, 'democracy', -0.015), { kind: 'repressionDebt', countryId: actor.id, delta: 5 }];
        },
    },
    {
        id: 'political_reform', label: 'Political Reform', category: 'society', targets: 'self', regimes: ['democracy', 'authoritarian', 'alib'],
        description: 'Concessions to the street. Calms unrest, but loosens an authoritarian grip.',
        cost: function () { return 35; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'unrest', -6), param(actor.id, 'legitimacy', 4)];
            changes.push(actor.regime === 'authoritarian' ? politics(actor.id, 'democracy', 0.025) : politics(actor.id, 'ruling', 0.015));
            return changes;
        },
    },
    {
        id: 'purge', label: 'Purge the Disloyal', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Ideological purity through fear.',
        cost: function () { return 35; },
        changes: function (world, actor) {
            return [politics(actor.id, 'ruling', 0.04), param(actor.id, 'legitimacy', -3), param(actor.id, 'unrest', 2), param(actor.id, 'surveillance', 3)];
        },
    },
    {
        id: 'seize_total_control', label: 'Seize Total Control', category: 'regime', targets: 'self', regimes: ['authoritarian'],
        description: 'A coup against your own state\'s last limits: courts, parliament and rivals inside the party go, and it becomes totalitarian. '
            + 'The army and the security services carry it out, so both must be loyal even to try. If it fails, the less loyal of them turns on you. Your values change with it.',
        requirementText: function (world, actor) {
            const holdouts = actor ? selfCoupHoldoutsOf(world, actor) : [];
            if (holdouts.length) return 'Needs the army and the security services at loyalty ' + SELF_COUP_LEAST_LOYALTY + ' or more. Not yet loyal enough: ' + holdouts.join(', ') + '.';
            return 'Needs surveillance of 70 or more, legitimacy of 35 or more, and ten years since your state last changed its own regime.';
        },
        cost: function () { return 120; },
        isAvailable: function (world, actor) {
            return actor.surveillance >= 70 && actor.legitimacy >= 35 && mayTransformItself(world, actor) && selfCoupHoldoutsOf(world, actor).length === 0;
        },
        successChance: function (world, actor) { return selfCoupChanceOf(world, actor); },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'totalitarian', delta: 1 }, param(actor.id, 'surveillance', 10), param(actor.id, 'legitimacy', -5), param(actor.id, 'unrest', 8)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: 10 });
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -5 });
            changeCountryParameter(world, actor.id, 'unrest', { add: 8 });
            settleSuccessfulSelfCoup(world, actor);
            transformRegime(world, actor.id, 'totalitarian', 'self-coup: total control');
            return 'the oligarchs lose their independence and resent it';
        },
        onFailure: function (world, actor) {
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -8 });
            changeCountryParameter(world, actor.id, 'unrest', { add: 10 });
            actor.lastSelfTransformationTurn = world.turn;
            return 'the coup failed: ' + settleFailedSelfCoup(world, actor);
        },
    },
    {
        id: 'democratic_opening', label: 'Democratic Opening', category: 'regime', targets: 'self', regimes: ['authoritarian'],
        description: 'Hold free elections and hand power to the people. Your values change with it.',
        cost: function () { return 60; },
        isAvailable: function (world, actor) { return actor.politics.democracy >= 0.3 && mayTransformItself(world, actor); },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'democracy', delta: 1 }, param(actor.id, 'surveillance', -20), param(actor.id, 'unrest', -10)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: -20 });
            changeCountryParameter(world, actor.id, 'unrest', { add: -10 });
            transformRegime(world, actor.id, 'democracy', 'democratic opening');
            return '';
        },
    },
    {
        id: 'controlled_thaw', label: 'Controlled Thaw', category: 'regime', targets: 'self', regimes: ['totalitarian'],
        description: 'Loosen the grip before it breaks: the state becomes merely authoritarian.',
        cost: function () { return 50; },
        isAvailable: function (world, actor) { return mayTransformItself(world, actor); },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'authoritarian', delta: 1 }, param(actor.id, 'unrest', -8), param(actor.id, 'surveillance', -10)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: -10 });
            changeCountryParameter(world, actor.id, 'unrest', { add: -8 });
            transformRegime(world, actor.id, 'authoritarian', 'controlled thaw');
            return '';
        },
    },
    {
        id: 'build_military', label: 'Build Military', category: 'military', targets: 'self',
        description: '+7% military strength.',
        cost: function () { return 35; },
        changes: function (world, actor) { return [param(actor.id, 'military', actor.military * 0.07)]; },
    },
    {
        id: 'regulate_corporation', label: 'Break Up / Regulate Corporation', category: 'economy', targets: 'own_corporation', regimes: ['democracy', 'alib'],
        description: 'Antitrust: halves a corporation\'s share in your market; voters approve.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, corporationId) { return !isCapturedBy(world, actor.id, corporationId); },
        changes: function (world, actor, corporationId) {
            const share = world.corporations[corporationId].shares[actor.id] || 0;
            return [
                { countryId: actor.id, kind: 'share', key: corporationId, delta: -share / 2 },
                param(actor.id, 'inequality', -0.01), param(actor.id, 'legitimacy', 2),
            ];
        },
    },
    {
        id: 'nationalize_corporation', label: 'Ban / Nationalize Corporation', category: 'economy', targets: 'own_corporation', regimes: ['authoritarian', 'totalitarian'],
        description: 'Expel a foreign corporation and seize one of its technologies.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, corporationId) { return world.corporations[corporationId].home !== actor.id && !isCapturedBy(world, actor.id, corporationId); },
        changes: function (world, actor, corporationId) {
            return [
                { countryId: actor.id, kind: 'bannedCorporation', key: corporationId, delta: 1 },
                param(actor.id, 'gdp', -0.01), { kind: 'research', actorId: actor.id, delta: 0.4 * annualResearchOutputOf(world, actor.id) },
            ];
        },
        onSuccess: function (world, actor, corporationId) {
            const corporation = world.corporations[corporationId];
            // What the corporation held here now belongs to the state.
            actor.stateSector = clamp(stateSectorOf(actor) + (corporation.shares[actor.id] || 0) / 100, 0, 0.95);
            const seizable = corporation.techs.filter(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
            if (seizable.length) grantTech(world, actor.id, randomPick(world, seizable), 'seizes');
            return '';
        },
    },
    {
        id: 'ban_movement', label: 'Ban Movement', category: 'society', targets: 'own_movement',
        description: 'Outlaw a non-state actor: halves its followers here, angers them. A movement you have given sanctuary cannot be banned.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, nonStateId) { return world.nonStateActors[nonStateId].sanctuary !== actor.id && !world.nonStateActors[nonStateId].bannedIn[actor.id]; },
        changes: function (world, actor, nonStateId) {
            const share = actor.followers[nonStateId] || 0;
            const changes = [
                { countryId: actor.id, kind: 'bannedNonState', key: nonStateId, delta: 1 },
                followers(actor.id, nonStateId, -share / 2), param(actor.id, 'unrest', share * 30),
            ];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -2));
            return changes;
        },
    },
    {
        id: 'soft_power_campaign', label: 'Soft Power Campaign', category: 'diplomacy', targets: 'foreign_country',
        description: 'Culture, media, scholarships. Pulls the target toward your ideology over time.',
        cost: function () { return 25; },
        changes: function (world, actor, targetId) {
            const boost = actor.regime === 'democracy' || actor.regime === 'alib' ? 1.3 : 1;
            return [
                { kind: 'softPower', fromId: actor.id, toId: targetId, delta: 6 * boost },
                politics(targetId, actor.regime, 0.014 * boost * (0.5 + world.countries[targetId].internetOpenness)),
            ];
        },
    },
    {
        id: 'information_warfare', label: 'Information Warfare', category: 'covert', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Disinformation and bot armies. Weakens the target regime.',
        cost: function () { return 30; },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.55 + (mediaPowerOf(actor) - surveillancePowerOf(target)) / 60 + target.internetOpenness * 0.2, 0.15, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'legitimacy', -4), param(targetId, 'unrest', 4), politics(targetId, actor.regime, 0.012), worldChange('globalTension', 1)];
        },
        onFailure: function (world, actor, targetId) {
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -1 });
            return 'exposed';
        },
    },
    {
        id: 'cyber_attack', label: 'Cyber Attack', category: 'covert', targets: 'foreign_country',
        description: 'Strike the target\'s grids and networks.',
        cost: function () { return 35; },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.5 + (militaryTechOf(actor) - militaryTechOf(target)) / 40, 0.15, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'infrastructure', -3), param(targetId, 'gdp', -0.01), worldChange('globalTension', 2)];
        },
        onFailure: function (world) { changeWorldParameter(world, 'globalTension', { add: 1 }); return 'traced'; },
    },
    {
        id: 'espionage', label: 'Espionage', category: 'covert', targets: 'foreign_country',
        description: 'Steal a technology the target has and you lack.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) {
            return world.countries[targetId].techs.some(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.55 - target.surveillance / 250 - surveillancePowerOf(target) / 80 + surveillancePowerOf(actor) / 80, 0.1, 0.85);
        },
        changes: function (world, actor) { return [{ kind: 'stolenTech', actorId: actor.id, delta: 1 }, worldChange('globalTension', 1)]; },
        onSuccess: function (world, actor, targetId) {
            const stealable = world.countries[targetId].techs.filter(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
            stealable.sort(function (first, second) { return TECH_BY_ID[second].tier - TECH_BY_ID[first].tier; });
            const stolen = stealable[Math.floor(nextRandom(world) * Math.min(3, stealable.length))];
            if (stolen) grantTech(world, actor.id, stolen, 'steals');
            return stolen ? TECH_BY_ID[stolen].name : '';
        },
    },
    {
        id: 'self_sufficiency', label: 'Go Self-Sufficient', category: 'economy', targets: 'self',
        description: 'Build at home what you bought abroad: fabs, mines, machine tools. Only a large market with an industry that can build anything and chips of its own can try. '
            + 'The economy is less efficient at once (4% plus more the more you traded), recovering over about 12 years to a lasting loss; '
            + 'as the home industry grows, falling behind in AI costs you less trade income (but leading earns you less), and embargoes bite half as hard. Costs more the larger the economy.',
        cost: function (world, actor) { return selfSufficiencyCostOf(actor); },
        isAvailable: function (world, actor) { return !isSelfSufficient(actor) && !selfSufficiencyBlockerOf(world, actor); },
        requirementText: function (world, actor) { return isSelfSufficient(actor) ? 'Already building a self-sufficient economy' : selfSufficiencyBlockerOf(world, actor); },
        changes: function () { return []; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) { startSelfSufficiency(world, actor); return 'the full-spectrum economy will take about 12 years to build'; },
    },
    {
        id: 'reopen_economy', label: 'Reopen the Economy', category: 'economy', targets: 'self',
        description: 'Give up self-sufficiency and trade with the world again: the efficiency comes back within a year or two, and so do the gains and losses of trade in the AI race and the full bite of embargoes. What was built at home is written off; closing again starts from the beginning.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return isSelfSufficient(actor); },
        changes: function () { return []; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) { endSelfSufficiency(world, actor); return ''; },
    },
    {
        id: 'sanctions', label: 'Impose Sanctions', category: 'diplomacy', targets: 'foreign_country',
        description: 'For 3 years the target loses up to 3% of its economy: the full 3% if your economy is at least as large as its own, less in proportion if it is smaller (a tenth its size: 0.3%). An autocracy also loses face: legitimacy −3 and unrest +2, in the same proportion. You lose a little trade.',
        cost: function () { return 25; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return !(actor.bloc && actor.bloc === target.bloc) && !target.sanctions[actor.id];
        },
        changes: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const weight = Math.min(1, actor.gdp / target.gdp);
            const changes = [{ kind: 'sanction', fromId: actor.id, toId: targetId, delta: turnsInYears(3) }, param(targetId, 'gdp', -0.03 * weight), param(actor.id, 'gdp', -0.003), worldChange('globalTension', 2)];
            // A regime that rules by delivering growth loses face when the shelves empty.
            if (isAutocracy(target)) changes.push(param(targetId, 'legitimacy', -3 * weight), param(targetId, 'unrest', 2 * weight));
            return changes;
        },
    },
    {
        id: 'foreign_aid', label: 'Foreign Aid & Alliance', category: 'diplomacy', targets: 'foreign_country',
        description: 'Aid that buys loyalty. Can pull a minor state into your bloc.',
        cost: function () { return 30; },
        changes: function (world, actor, targetId) {
            const changes = [param(targetId, 'legitimacy', 3), param(targetId, 'infrastructure', 1), { kind: 'softPower', fromId: actor.id, toId: targetId, delta: 4 }];
            if (isAutocracy(actor) && world.countries[targetId].type !== 'major') changes.push(dependence(actor.id, targetId, 12));
            if (actor.type === 'major' && world.countries[targetId].type === 'minor' && world.countries[targetId].bloc !== actor.id) {
                changes.push({ kind: 'blocPull', fromId: actor.id, toId: targetId, delta: 1 });
            }
            return changes;
        },
    },
    // ── A client state: what it does for its patron ──
    {
        id: 'station_forces', label: 'Station Your Forces', category: 'client', targets: 'foreign_country',
        description: 'Bases and garrisons in your client, once: your forces reach further (+4% military strength) and its own army stands stronger (+10%). '
            + 'Foreign troops on its soil cost its government some legitimacy.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, targetId) { return isClientOf(world, targetId, actor) && world.countries[targetId].forcesStationedBy !== actor.id; },
        requirementText: function () { return 'Only in a client state of yours (dependence 100), once in each'; },
        changes: function (world, actor, targetId) {
            const client = world.countries[targetId];
            return [param(actor.id, 'military', 0.04 * actor.military), param(targetId, 'military', 0.1 * client.military), param(targetId, 'legitimacy', -3)];
        },
        onSuccess: function (world, actor, targetId) { world.countries[targetId].forcesStationedBy = actor.id; return ''; },
    },
    {
        id: 'exact_tribute', label: 'Exact Tribute', category: 'client', targets: 'foreign_country',
        description: 'Beyond the yearly tribute: concessions, mines and contracts on your terms. Power points at once, more from a larger economy; '
            + 'its economy shrinks and its people grow angry, and anger is how clients are lost. Once a year in each client.',
        cost: function () { return 10; },
        isAvailable: function (world, actor, targetId) { return isClientOf(world, targetId, actor) && seasonsSinceUsedOn(world, actor, 'exact_tribute', targetId) >= TURNS_PER_YEAR; },
        requirementText: function () { return 'Only in a client state of yours (dependence 100); once a year in each'; },
        changes: function (world, actor, targetId) {
            return [{ kind: 'powerPoints', actorId: actor.id, delta: stateContractPowerPointsOf(world.countries[targetId]) }, param(targetId, 'gdp', -0.01), param(targetId, 'unrest', 5)];
        },
        onSuccess: function (world, actor, targetId) { markUsedOn(world, actor, 'exact_tribute', targetId); return ''; },
    },
    {
        id: 'align_client', label: 'Remake Its Government', category: 'client', targets: 'foreign_country',
        description: 'Advisers, schools and party money: your client\'s people turn toward your kind of government. Imposed from outside, it costs its rulers legitimacy.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) { return isClientOf(world, targetId, actor) && world.countries[targetId].politics[actor.regime] < 0.9; },
        requirementText: function () { return 'Only in a client state of yours (dependence 100)'; },
        changes: function (world, actor, targetId) { return [politics(targetId, actor.regime, 0.06), param(targetId, 'legitimacy', -3)]; },
    },
    {
        id: 'client_signs_treaty', label: 'Sign It to the Treaty', category: 'client', targets: 'foreign_country',
        description: 'Your client signs the AI Safety Treaty with you. It must meet the treaty\'s conditions.',
        cost: function () { return 25; },
        isAvailable: function (world, actor, targetId) {
            return isClientOf(world, targetId, actor) && isTreatyMember(world, actor.id) && !isTreatyMember(world, targetId) && !treatySigningBlockerOf(world, targetId);
        },
        requirementText: function () { return 'Only in a client state that meets the treaty\'s conditions, while you are a member'; },
        changes: function () { return [{ kind: 'treaty' }]; },
        onSuccess: function (world, actor, targetId) { joinTreaty(world, targetId, 'at the word of its patron, ' + displayName(world, actor.id)); return ''; },
    },
    {
        id: 'client_leaves_treaty', label: 'Take It Out of the Treaty', category: 'client', targets: 'foreign_country',
        description: 'Your client leaves the AI Safety Treaty with you: it races where you race. Its legitimacy falls.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) {
            return isClientOf(world, targetId, actor) && !isTreatyMember(world, actor.id) && isTreatyMember(world, targetId) && !treatyWithdrawalBlockerOf(world, targetId);
        },
        requirementText: function () { return 'Only in a client state that is a member of the treaty, while you are not'; },
        changes: function (world, actor, targetId) { return [param(targetId, 'legitimacy', -4), { kind: 'treaty' }]; },
        onSuccess: function (world, actor, targetId) { withdrawFromTreaty(world, targetId, 'at the word of its patron, ' + displayName(world, actor.id)); return ''; },
    },
    {
        id: 'declare_war', label: 'Declare War', category: 'military', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Open war. If the enemy capitulates it pays reparations and its regime is replaced by yours; if you capitulate, the same is done to you.',
        cost: function () { return 90; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const restedFromLastWar = actor.lastWarTurn === undefined || world.turn - actor.lastWarTurn >= turnsInYears(5);
            if (!isPlayerActor(world, actor) && !quarrelBetween(actor.id, targetId)) return false;
            return world.wars.length < 5 && !isAtWar(world, actor.id) && !isAtWar(world, targetId) && restedFromLastWar && target.type !== 'haven' && target.bloc !== actor.id
                && relationBetweenStates(world, actor.id, targetId) < -0.3 && warOdds(world, actor.id, targetId) > 1.2;
        },
        changes: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const advantage = clamp(warOdds(world, actor.id, targetId) - 1, -0.5, 1);
            return [
                politics(targetId, actor.regime, 0.12 * advantage), param(targetId, 'infrastructure', -6),
                param(actor.id, 'legitimacy', -6 + 6 * advantage), param(actor.id, 'military', -actor.military * 0.25), param(actor.id, 'unrest', 6), worldChange('globalTension', 10),
                { kind: 'conquest', countryId: targetId, delta: Math.max(0, advantage) },
            ];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            const quarrel = quarrelBetween(actor.id, targetId);
            startWar(world, actor.id, targetId, quarrel ? 'over ' + quarrel.place : 'by decision of its government');
            return '';
        },
    },
    {
        id: 'war_of_liberation', label: 'War of Liberation', category: 'military', targets: 'foreign_country',
        description: 'Go to war against a machine state. Victory returns the country to its people, under your kind of government.',
        requirementText: function () { return 'The target must be under machine rule; neither of you may already be at war.'; },
        cost: function () { return 70; },
        isAvailable: function (world, actor, targetId) {
            return isMachineRuled(world.countries[targetId]) && !isAtWar(world, actor.id) && !isAtWar(world, targetId) && world.wars.length < 5;
        },
        changes: function (world, actor, targetId) {
            const advantage = clamp(warOdds(world, actor.id, targetId) - 1, -0.5, 1);
            return [param(actor.id, 'military', -actor.military * 0.2), param(actor.id, 'legitimacy', 4 + 4 * advantage), param(targetId, 'infrastructure', -6), worldChange('globalTension', 8)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            changeCountryParameter(world, actor.id, 'legitimacy', { add: 4 });
            startWar(world, actor.id, targetId, 'to free it from machine rule');
            return 'odds ' + warOdds(world, actor.id, targetId).toFixed(1);
        },
    },
    {
        id: 'nuclear_strike', label: 'Nuclear Strike', category: 'military', targets: 'war',
        description: 'Use nuclear weapons on the enemy in a war you are fighting. It breaks their will — and they, or a great power beside them, will probably answer in kind.',
        requirementText: function () { return 'You must hold nuclear weapons and fight the war: as its attacker or defender, or with your own armies beside one of them. Only a totalitarian state strikes first; any other may only answer a nuclear strike on its side.'; },
        cost: function () { return 60; },
        // Those who fight the war may strike: its two sides, and states that sent their own armies. A backer that only
        // sends arms cannot (the same rule for every actor).
        isAvailable: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            const fightsTheWar = Boolean(war) && (war.attacker === actor.id || war.defender === actor.id || (war.committed || []).includes(actor.id));
            return fightsTheWar && isNuclearState(world, actor.id) && Boolean(nuclearEnemyOf(war, actor.id)) && mayUseNuclearWeaponsIn(world, war, actor.id);
        },
        changes: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            const enemyId = war ? nuclearEnemyOf(war, actor.id) : null;
            if (!enemyId) return [];
            return [param(enemyId, 'gdp', -0.2), param(enemyId, 'infrastructure', -15), param(enemyId, 'unrest', 20), param(actor.id, 'legitimacy', -15), worldChange('globalTension', 20)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            const enemyId = nuclearEnemyOf(war, actor.id);
            if (war.nuclearTargetOf) delete war.nuclearTargetOf[actor.id];
            nuclearStrike(world, actor.id, enemyId);
            const consequences = answerNuclearStrike(world, war, actor.id, enemyId);
            return consequences.length ? consequences.join(', ') : 'no answer comes';
        },
    },
    {
        id: 'sue_for_peace', label: 'Sue for Peace', category: 'military', targets: 'war',
        description: 'Ask for peace in a war you are fighting. If you are clearly losing you pay reparations and your government is discredited (the enemy may refuse and demand capitulation); otherwise it is a ceasefire and nothing is paid.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (!war || (war.attacker !== actor.id && war.defender !== actor.id) || world.turn - war.startTurn < turnsInYears(2) || isYoungWorldWar(world, war)) return false;
            // Nobody sues for peace while their own side still believes it can win.
            const ownMorale = war.attacker === actor.id ? war.attackerMorale : war.defenderMorale;
            return ownMorale <= PEACE_SEEKING_MORALE;
        },
        changes: function (world, actor) { return [param(actor.id, 'unrest', -4), param(actor.id, 'legitimacy', -3), worldChange('globalTension', -4)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (!war) return '';
            const ownSide = sideOfBelligerent(war, actor.id);
            const ownMorale = ownSide === 'attacker' ? war.attackerMorale : war.defenderMorale;
            const enemyMorale = ownSide === 'attacker' ? war.defenderMorale : war.attackerMorale;
            changeWorldParameter(world, 'globalTension', { add: -4 });
            if (ownMorale < BREAKING_EDGE_MORALE || ownMorale < enemyMorale - 20) {
                const answer = offerPeace(world, war, ownSide);
                if (answer === 'refused') return 'the enemy demands unconditional capitulation; the war goes on';
                changeCountryParameter(world, actor.id, 'unrest', { add: -4 });
                return 'peace, and you pay for it';
            }
            endWar(world, war, 'armistice');
            changeCountryParameter(world, actor.id, 'unrest', { add: -4 });
            return '';
        },
    },
    {
        id: 'sponsor_coup', label: 'Sponsor a Coup', category: 'covert', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Arm the generals of a weak regime. Success: an authoritarian ally. A lesser state can only do this where the target already depends on it, or where it has an old quarrel.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            // Reach: a great power can find generals anywhere; a lesser state only where it already has a hold or an old quarrel.
            const hasReach = actor.type === 'major' || ((target.dependence || {})[actor.id] || 0) >= 30
                || (FLASHPOINTS[actor.id] || []).some(function (quarrel) { return quarrel.targetId === targetId; });
            return hasReach && target.type === 'minor' && target.legitimacy < 45 && target.regime !== 'authoritarian' && target.bloc !== actor.bloc && actor.gdp >= 0.5 * target.gdp;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.12 + (45 - target.legitimacy) / 80 + target.unrest / 300 - target.surveillance / 400, 0.05, 0.6);
        },
        changes: function (world, actor, targetId) {
            return [politics(targetId, 'authoritarian', 0.3), { kind: 'regime', countryId: targetId, key: 'authoritarian', delta: 1 }, worldChange('globalTension', 4)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            forceRegimeChange(world, targetId, 'authoritarian', 'coup sponsored by ' + displayName(world, actor.id), actor.id);
            makeClient(world, actor.id, targetId, 'the new rulers owe their chairs to');
            world.stats.coups++;
            return '';
        },
        onFailure: function (world, actor) {
            changeWorldParameter(world, 'globalTension', { add: 3 });
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -2 });
            return 'plot exposed';
        },
    },
    {
        id: 'color_revolution', label: 'Back a Color Revolution', category: 'covert', targets: 'foreign_country', regimes: ['democracy'],
        description: 'Fund the opposition of an unstable autocracy.',
        cost: function () { return 55; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return (target.regime === 'authoritarian' || target.regime === 'totalitarian') && target.unrest > 40;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.08 + (target.unrest - 35) / 120 + (target.politics.democracy - 0.2) * 0.8 - target.surveillance / 350, 0.03, 0.6);
        },
        changes: function (world, actor, targetId) {
            return [politics(targetId, 'democracy', 0.25), { kind: 'regime', countryId: targetId, key: 'democracy', delta: 1 }, worldChange('globalTension', 4)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            shiftPolitics(world, targetId, 'democracy', 0.1);
            const toppled = attemptRevolution(world, targetId, { bonus: 0.25, cause: 'color revolution backed by ' + displayName(world, actor.id), preferredIdeology: 'democracy', instigatorId: actor.id });
            return toppled ? 'the regime falls' : 'the square fills, the regime holds';
        },
        onFailure: function (world, actor, targetId) {
            changeCountryParameter(world, targetId, 'surveillance', { add: 5 });
            changeWorldParameter(world, 'globalTension', { add: 2 });
            return 'crushed';
        },
    },
    {
        // The computer's states sign by the rules of treaty.js, not by this action.
        id: 'ai_safety_treaty', label: 'Sign the AI Safety Treaty', category: 'diplomacy', targets: 'self',
        description: 'Join the treaty camp. You, and by your law every laboratory at home, may no longer research or hold '
            + TREATY_BANNED_TECH_NAMES_TEXT + ', nor race (Accelerate AI, a megaproject, a research sprint, open weights) until you withdraw. People everywhere who want the machine held back think better of you.',
        cost: function () { return 45; },
        isAvailable: function (world, actor) { return isPlayerActor(world, actor) && !treatySigningBlockerOf(world, actor.id); },
        requirementText: function (world, actor) { return isPlayerActor(world, actor) ? 'Cannot sign: ' + treatySigningBlockerOf(world, actor.id) + '.' : 'Only the player signs by this action.'; },
        changes: function (world, actor) { return [{ kind: 'treatyJoin', actorId: actor.id }, { kind: 'softPower', fromId: actor.id, toId: 'all', delta: 1.5 }]; },
    },
    {
        id: 'withdraw_from_treaty', label: 'Withdraw from the AI Safety Treaty', category: 'diplomacy', targets: 'self',
        description: 'Leave the treaty camp: you and your laboratories at home may research everything and race again. The whole world is told, and the members think less of you.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return isPlayerActor(world, actor) && !treatyWithdrawalBlockerOf(world, actor.id); },
        requirementText: function (world, actor) { return 'Cannot withdraw: ' + treatyWithdrawalBlockerOf(world, actor.id) + '.'; },
        changes: function (world, actor) { return [{ kind: 'treatyWithdraw', actorId: actor.id }, { kind: 'softPower', fromId: actor.id, toId: 'all', delta: -2 }]; },
    },
    {
        id: 'support_dissidents', label: 'Support Dissidents', category: 'covert', targets: 'foreign_country', regimes: ['democracy', 'alib'],
        description: 'Money, tools and safe houses for the opposition of an autocracy. Its people turn toward democracy.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) { return isAutocracy(world.countries[targetId]); },
        successChance: function (world, actor, targetId) { return clamp(0.8 - effectiveSurveillance(world.countries[targetId]) / 220, 0.2, 0.9); },
        changes: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return [politics(targetId, 'democracy', 0.045 * (0.5 + target.internetOpenness)), param(targetId, 'unrest', 2), param(targetId, 'legitimacy', -2), worldChange('globalTension', 1)];
        },
        onFailure: function (world, actor, targetId) {
            changeCountryParameter(world, targetId, 'surveillance', { add: 3 });
            return 'the network is rolled up';
        },
    },
    {
        id: 'free_internet_corridor', label: 'Free Internet Corridor', category: 'covert', targets: 'foreign_country', doctrines: ['beacon'],
        description: 'Satellite links and circumvention tools pierce a censored network. Openness lets every other influence in.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, targetId) { const target = world.countries[targetId]; return isAutocracy(target) && target.internetOpenness < 0.9; },
        successChance: function (world, actor, targetId) { return clamp(0.75 - surveillancePowerOf(world.countries[targetId]) / 40, 0.2, 0.9); },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'internetOpenness', 0.06), politics(targetId, 'democracy', 0.01), { kind: 'softPower', fromId: actor.id, toId: targetId, delta: 3 }];
        },
        onFailure: function () { return 'jammed'; },
    },
    {
        id: 'liberation_intervention', label: 'Liberation Intervention', category: 'military', targets: 'foreign_country', doctrines: ['arsenal_of_democracy'],
        description: 'War on an autocracy that is cracking. Victory brings democracy to a minor state or a discredited regime; defeat can end you.',
        cost: function () { return 80; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const restedFromLastWar = actor.lastWarTurn === undefined || world.turn - actor.lastWarTurn >= turnsInYears(5);
            const cracking = target.legitimacy < 40 || target.unrest > 55;
            return isPlayerActor(world, actor) && isAutocracy(target) && cracking && world.wars.length < 3 && !isAtWar(world, actor.id) && !isAtWar(world, targetId) && restedFromLastWar
                && target.type !== 'haven' && warOdds(world, actor.id, targetId) > 1.0;
        },
        changes: function (world, actor, targetId) {
            const advantage = clamp(warOdds(world, actor.id, targetId) - 1, -0.5, 1);
            return [
                politics(targetId, 'democracy', 0.12 * advantage), param(targetId, 'infrastructure', -6),
                param(actor.id, 'legitimacy', -6 + 6 * advantage), param(actor.id, 'military', -actor.military * 0.25), param(actor.id, 'unrest', 6), worldChange('globalTension', 10),
                { kind: 'regime', countryId: targetId, key: 'democracy', delta: Math.max(0, advantage) },
            ];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) { startWar(world, actor.id, targetId, 'to bring down an autocracy that is cracking'); return 'war'; },
    },
    {
        id: 'ai_dividend', label: 'Pay the AI Dividend', category: 'society', targets: 'self', doctrines: ['aligned_abundance'],
        description: 'Share the gains of automation with every citizen. The more of the economy AI runs, the more there is to share.',
        cost: function () { return 35; },
        isAvailable: function (world, actor) { return actor.aiAdoption >= 0.12; },
        changes: function (world, actor) {
            const dividend = clamp(actor.aiAdoption / 0.3, 0.4, 1.6);
            return [param(actor.id, 'legitimacy', 4 * dividend), param(actor.id, 'unrest', -4 * dividend), param(actor.id, 'inequality', -0.015 * dividend), politics(actor.id, 'ruling', 0.01 * dividend)];
        },
    },
    {
        id: 'ai_megaproject', label: 'National AI Megaproject', category: 'technology', targets: 'self', doctrines: ['developmental_state', 'accelerando'],
        description: 'A state-built compute cluster and the industry around it: adoption, infrastructure and research at once.',
        cost: function () { return 55; },
        changes: function (world, actor) {
            return [param(actor.id, 'aiAdoption', 0.04), param(actor.id, 'infrastructure', 2), { kind: 'research', actorId: actor.id, delta: 0.4 * annualResearchOutputOf(world, actor.id) }];
        },
    },
    {
        id: 'security_pact', label: 'Export the Surveillance Stack', category: 'diplomacy', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Cameras, models and advisers for a nervous autocrat. His streets go quiet; his regime now runs on your systems.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return isAutocracy(target) && target.type !== 'major' && target.patron !== actor.id && (target.unrest > 25 || target.legitimacy < 55)
                && relationBetweenStates(world, actor.id, targetId) > -0.2;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.55 + (surveillancePowerOf(actor) - surveillancePowerOf(target)) / 40 + (actor.gdp > target.gdp ? 0.15 : 0), 0.2, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'surveillance', 8), param(targetId, 'unrest', -5), dependence(actor.id, targetId, 22)];
        },
        onFailure: function () { return 'the offer is declined'; },
    },
    {
        id: 'infrastructure_loans', label: 'Infrastructure-for-Loyalty Loans', category: 'diplomacy', targets: 'foreign_country', doctrines: ['sphere_of_influence', 'puppet_master'],
        description: 'Ports, grids and data centers on credit no one expects to be repaid. Any smaller state may be offered them; states in a rival bloc and elected governments often refuse.',
        cost: function () { return 45; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return target.type !== 'major' && target.patron !== actor.id && target.gdp < 3 * actor.gdp;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const isOwnBloc = target.bloc === actor.id || (actor.bloc && target.bloc === actor.bloc);
            const blocChance = isOwnBloc ? 0.85 : target.bloc ? 0.35 : 0.7;
            const isElected = target.regime === 'democracy' || target.regime === 'alib';
            return clamp(blocChance - (isElected ? 0.2 : 0) + (target.legitimacy < 40 ? 0.1 : 0), 0.1, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'infrastructure', 3), param(targetId, 'gdp', 0.01), param(actor.id, 'gdp', -0.003), dependence(actor.id, targetId, 12)];
        },
        onFailure: function () { return 'the offer is declined'; },
    },
    {
        id: 'sovereign_stack', label: 'Sovereign AI Stack', category: 'technology', targets: 'self', doctrines: ['fortress_state', 'glass_fortress'],
        description: 'Replace every foreign model and platform with your own. Foreign corporations lose a fifth of their market and all their influence here.',
        cost: function () { return 50; },
        isAvailable: function (world, actor) { return actor.surveillance >= 60; },
        changes: function (world, actor) {
            return [param(actor.id, 'internetOpenness', -0.05), param(actor.id, 'surveillance', 5), param(actor.id, 'tradition', 2), param(actor.id, 'legitimacy', 3)];
        },
        onSuccess: function (world, actor) {
            for (const corporation of corporationsPresentIn(world, actor.id)) {
                if (corporation.home === actor.id) continue;
                corporation.shares[actor.id] *= 0.8;
                if (corporation.influence) corporation.influence[actor.id] = 0;
            }
            return 'foreign platforms pushed out';
        },
    },
    {
        id: 'total_mobilization', label: 'Total Mobilization', category: 'military', targets: 'self', doctrines: ['war_machine'],
        description: 'The whole economy under arms: +15% military at once. The street pays for it.',
        cost: function () { return 45; },
        changes: function (world, actor) {
            return [param(actor.id, 'military', actor.military * 0.15), param(actor.id, 'unrest', 3), param(actor.id, 'gdp', -0.01), politics(actor.id, 'ruling', 0.02)];
        },
    },
    {
        id: 'corporate_charter', label: 'Grant Corporate Charters', category: 'economy', targets: 'self', doctrines: ['charter_city'],
        description: 'Invite every corporation in on its own terms. Growth and automation arrive together with their owners.',
        cost: function () { return 40; },
        changes: function (world, actor) {
            return [{ kind: 'allCorporationsShare', countryId: actor.id, delta: 0.5 }, param(actor.id, 'gdp', 0.015), param(actor.id, 'aiAdoption', 0.012), param(actor.id, 'inequality', 0.008)];
        },
    },
    {
        id: 'host_summit', label: 'Host a Summit', category: 'diplomacy', targets: 'self', doctrines: ['neutral_broker'],
        description: 'Rivals meet on your neutral ground. Tension falls; your standing rises everywhere.',
        cost: function () { return 40; },
        changes: function (world, actor) {
            return [worldChange('globalTension', -4), param(actor.id, 'legitimacy', 3), { kind: 'softPower', fromId: actor.id, toId: 'all', delta: 2 }];
        },
    },
    {
        id: 'purge_faction', label: 'Purge the Strongest Faction', category: 'regime', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Cut down the interest group that has grown too strong. The others learn fear; the state loses the people who knew how things worked.',
        cost: function () { return 30; },
        changes: function () { return []; },
        onSuccess: function (world, actor) { return purgeStrongestFaction(world, actor.id); },
    },
    {
        id: 'share_spoils', label: 'Share the Spoils', category: 'regime', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Contracts, ranks and villas for every faction. Loyalty rises — and so does their appetite.',
        cost: function () { return 25; },
        changes: function (world, actor) { return [param(actor.id, 'inequality', 0.01)]; },
        onSuccess: function (world, actor) { shareSpoils(world, actor.id); return 'the factions are paid'; },
    },
    {
        id: 'host_bases', label: 'Host Allied Bases', category: 'diplomacy', targets: 'self', regimes: ['democracy'],
        description: 'Invite the forces of your bloc leader onto your soil, once: its garrison adds to your strength (a tenth of its forces, at most 8), and you count for more in the alliance.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) {
            const leader = actor.bloc ? world.countries[actor.bloc] : null;
            return actor.type === 'minor' && Boolean(leader) && leader.id !== actor.id && !isAutocracy(leader) && actor.hostsBasesOf !== leader.id;
        },
        requirementText: function (world, actor) {
            if (actor.bloc && actor.hostsBasesOf === actor.bloc) return 'The bases of ' + displayName(world, actor.bloc) + ' are already here';
            return 'Only for a lesser democracy in the bloc of a free country';
        },
        changes: function (world, actor) { return [param(actor.id, 'military', Math.min(8, 0.1 * world.countries[actor.bloc].military)), param(actor.id, 'legitimacy', -1)]; },
        onSuccess: function (world, actor) { actor.hostsBasesOf = actor.bloc; return ''; },
    },
    {
        id: 'chokepoint_industry', label: 'Build a Chokepoint Industry', category: 'technology', targets: 'self', doctrines: ['indispensable_node'],
        description: 'One industry the whole world must buy from you. Each one pays power points every season and makes you worth defending.',
        cost: function (world, actor) { return 50 + 15 * (actor.chokepoint || 0); },
        isAvailable: function (world, actor) { return actor.techs.length >= 4 + 2 * (actor.chokepoint || 0); },
        requirementText: function (world, actor) { return (4 + 2 * (actor.chokepoint || 0)) + ' technologies (now ' + actor.techs.length + ')'; },
        changes: function (world, actor) {
            return [param(actor.id, 'gdp', 0.015), { kind: 'research', actorId: actor.id, delta: 0.4 * annualResearchOutputOf(world, actor.id) }, { kind: 'chokepoint', delta: 1 }];
        },
    },
    {
        id: 'shelter_exiles', label: 'Shelter the Exiles', category: 'society', targets: 'self', doctrines: ['sanctuary_state'],
        description: 'Scientists, writers and engineers driven out by purges and sanctions settle with you. Their countries hear from them.',
        cost: function () { return 30; },
        changes: function (world, actor) {
            const changes = [{ kind: 'research', actorId: actor.id, delta: 0.5 * annualResearchOutputOf(world, actor.id) }, param(actor.id, 'literacy', 0.004)];
            const mostRepressive = listCountries(world).filter(isAutocracy).sort(function (first, second) { return second.surveillance - first.surveillance; }).slice(0, 3);
            for (const autocracy of mostRepressive) changes.push(politics(autocracy.id, 'democracy', 0.008));
            return changes;
        },
    },
    {
        id: 'call_for_arms', label: 'Call for Arms', category: 'military', targets: 'self', doctrines: ['frontline_state'],
        description: 'Your allies equip the state that stands in the way. A large addition to your forces.',
        cost: function () { return 35; },
        isAvailable: function (world, actor) { return Boolean(actor.bloc) && actor.bloc !== actor.id; },
        changes: function (world, actor) { return [param(actor.id, 'military', 10 + 0.1 * actor.military), param(actor.id, 'legitimacy', 1)]; },
    },
    {
        id: 'people_power_example', label: 'The Example', category: 'diplomacy', targets: 'self', doctrines: ['the_spark'],
        description: 'Show every autocrat’s subjects a small country that is free and works. Needs a government its own people believe in.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return actor.legitimacy >= 60; },
        changes: function (world, actor) {
            const changes = [];
            for (const autocracy of listCountries(world).filter(isAutocracy)) {
                changes.push(politics(autocracy.id, 'democracy', 0.012 * (0.4 + autocracy.internetOpenness)), param(autocracy.id, 'legitimacy', -1));
            }
            return changes;
        },
    },
    {
        id: 'play_patrons', label: 'Play the Patrons', category: 'diplomacy', targets: 'self', doctrines: ['two_patrons'],
        description: 'Hint to each great power that the other has offered more. Aid arrives from both.',
        cost: function (world, actor) { return 15 + 4 * (actor.patronPlays || 0); },
        successChance: function (world, actor) { return clamp(0.8 - 0.03 * (actor.patronPlays || 0), 0.3, 0.8); },
        onSuccess: function (world, actor) { actor.patronPlays = (actor.patronPlays || 0) + 1; return 'both send aid'; },
        changes: function (world, actor) { return [{ kind: 'powerPoints', actorId: actor.id, delta: 22 }, param(actor.id, 'gdp', 0.008)]; },
        onFailure: function (world, actor) {
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -2 });
            return 'both patrons compare notes';
        },
    },
    {
        id: 'brinkmanship', label: 'Brinkmanship', category: 'military', targets: 'self', doctrines: ['hermit_bomb'],
        description: 'Stage a crisis and let the world pay you to end it. If the bluff is called, the price is yours.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.military >= 30; },
        successChance: function (world, actor) { return clamp(0.45 + actor.military / 400, 0.3, 0.8); },
        changes: function (world, actor) { return [{ kind: 'powerPoints', actorId: actor.id, delta: 45 }, worldChange('globalTension', 5), param(actor.id, 'legitimacy', 2)]; },
        onFailure: function (world, actor) {
            changeCountryParameter(world, actor.id, 'gdp', { multiply: 0.97 });
            changeWorldParameter(world, 'globalTension', { add: 3 });
            return 'the bluff is called; trade is cut';
        },
    },
    {
        id: 'expeditionary_corps', label: 'Send an Expeditionary Corps', category: 'military', targets: 'foreign_country', doctrines: ['soldiers_for_hire'],
        description: 'Your troops prop up a friendly regime in trouble. It survives — in your debt.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            // A corps can only prop up a state of about its own weight.
            const targetWeight = target.military + 0.03 * target.gdp;
            const ownWeight = actor.military + 0.03 * actor.gdp;
            return isAutocracy(target) && target.type === 'minor' && target.patron !== actor.id && (target.unrest > 25 || isAtWar(world, targetId)) && actor.military >= 10 && targetWeight <= 1.2 * ownWeight;
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'unrest', -6), param(targetId, 'legitimacy', 2), param(actor.id, 'military', -0.04 * actor.military),
                dependence(actor.id, targetId, 18), { kind: 'powerPoints', actorId: actor.id, delta: 10 }];
        },
    },
    {
        id: 'export_controls', label: 'Chip Export Controls', category: 'technology', targets: 'foreign_country',
        description: 'Starve a rival of compute: −25% of its research for a year (all controls together cap at −60%).',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) {
            return actor.techs.includes('advanced_semiconductor') && actor.gdp > 1000
                && relationBetweenStates(world, actor.id, targetId) < -0.25 && (world.countries[targetId].researchPenalty || 0) < 0.6;
        },
        changes: function (world, actor, targetId) {
            return [{ kind: 'researchPenalty', actorId: targetId, delta: 0.25 }, param(actor.id, 'gdp', -0.002), worldChange('globalTension', 2)];
        },
    },
];

function chooseWarSide(world, actorId, war) {
    const attackerRelation = relationBetweenStates(world, actorId, war.attacker);
    const defenderRelation = relationBetweenStates(world, actorId, war.defender);
    if (defenderRelation > 0.2 && defenderRelation > attackerRelation) return 'defender';
    if (attackerRelation > 0.2 && attackerRelation > defenderRelation) {
        const actor = world.countries[actorId];
        if (actor && (actor.regime === 'authoritarian' || actor.regime === 'totalitarian')) return 'attacker';
    }
    return null;
}

// ── Corporation actions ─────────────────────────────────────────────────────

// Lobby for Regulation: the AI policy of the government moves this much toward restraint (Lobby Government: +0.15).
const LOBBY_REGULATION_POLICY_CHANGE = 0.12;
const LOBBY_REGULATION_LOCK_SEASONS = 4;           // for this long the government cannot Accelerate AI
// Cut Off a Machine State: its research penalty for a year, and the share of its economy lost, each a base and a part
// for every point of the corporation's market share there.
const CUT_OFF_RESEARCH_PENALTY = 0.15;
const CUT_OFF_RESEARCH_PENALTY_PER_SHARE = 0.03;
const CUT_OFF_GDP_LOSS = 0.005;
const CUT_OFF_GDP_LOSS_PER_SHARE = 0.003;

const CORPORATION_ACTIONS = [
    {
        id: 'expand_market', label: 'Expand Market', category: 'economy', targets: 'any_country',
        description: 'Win market share in a country. Easier in open economies.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const share = actor.shares[countryId] || 0;
            const gain = (0.6 + actor.aggression) * OPEN_REGIME_FACTOR[country.regime] * Math.max(0, 1 - share / MAXIMUM_MARKET_SHARE) * (0.6 + 0.6 * country.internetOpenness);
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: Math.max(0.1, gain) }];
        },
    },
    {
        id: 'build_datacenter', label: 'Build Data Center', category: 'technology', targets: 'any_country',
        description: 'Automation arrives: AI adoption, infrastructure and share rise; jobs and tradition erode.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) { return !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [
                param(countryId, 'aiAdoption', 0.015), param(countryId, 'infrastructure', 1),
                { countryId: countryId, kind: 'share', key: actor.id, delta: 0.5 }, param(countryId, 'tradition', -1),
            ];
        },
    },
    {
        id: 'research_sprint', label: 'Research Sprint', category: 'technology', targets: 'self',
        description: '+60% of a year’s research output.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return Boolean(actor.research.techId); },
        changes: function (world, actor) { return [{ kind: 'research', actorId: actor.id, delta: 0.6 * annualResearchOutputOf(world, actor.id) }]; },
    },
    {
        id: 'lobby_government', label: 'Lobby Government', category: 'politics', targets: 'any_country',
        description: 'Push a government toward AI deregulation and lower social spending.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return (actor.shares[countryId] || 0) >= 0.5 && !actor.bannedIn[countryId]; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const regimeFactor = { alib: 0.9, democracy: 0.7, authoritarian: 0.45, totalitarian: 0.2 }[country.regime];
            return clamp(regimeFactor + (actor.shares[countryId] || 0) / 40, 0.1, 0.95);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'aiPolicy', 0.15), param(countryId, 'welfare', -0.03), influence(countryId, actor.id, 12)];
        },
    },
    {
        id: 'lobby_regulation', label: 'Lobby for Regulation', category: 'politics', targets: 'any_country',
        description: 'Ask a government for the rules your rivals fear: licences, safety audits, a slower frontier. A larger country costs more to persuade. Its AI policy moves toward restraint, and for a year the law cannot be loosened.',
        cost: function () { return 30; },
        // A corporation played by the computer lobbies for its trade (Lobby Government); only a player asks for rules.
        isAvailable: function (world, actor, countryId) {
            return isPlayerActor(world, actor) && (actor.shares[countryId] || 0) > 0 && !actor.bannedIn[countryId] && !isMachineRuled(world.countries[countryId]);
        },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const regimeFactor = { alib: 0.5, democracy: 0.7, authoritarian: 0.45, totalitarian: 0.2 }[country.regime];
            return clamp(regimeFactor + (actor.shares[countryId] || 0) / 40, 0.1, 0.95);
        },
        changes: function (world, actor, countryId) { return [param(countryId, 'aiPolicy', -LOBBY_REGULATION_POLICY_CHANGE)]; },
        onSuccess: function (world, actor, countryId) {
            const country = world.countries[countryId];
            country.deregulationForbiddenUntilTurn = Math.max(country.deregulationForbiddenUntilTurn || 0, world.turn + LOBBY_REGULATION_LOCK_SEASONS);
            return 'the rules hold for a year';
        },
    },
    {
        id: 'cut_off_machine_state', label: 'Cut Off a Machine State', category: 'economy', targets: 'any_country',
        description: 'No more chips, power contracts or updates for a state that answers to its machines. Its research and its economy fall, and the world grows tense. You lose your market there.',
        requirementText: function () { return 'From the first machine state on; the target must be under machine rule.'; },
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) { return Boolean(world.machines && world.machines.firstTurn) && isMachineRuled(world.countries[countryId]); },
        changes: function (world, actor, countryId) {
            const marketShare = actor.shares[countryId] || 0;
            return [
                { kind: 'researchPenalty', actorId: countryId, delta: CUT_OFF_RESEARCH_PENALTY + CUT_OFF_RESEARCH_PENALTY_PER_SHARE * marketShare },
                param(countryId, 'gdp', -(CUT_OFF_GDP_LOSS + CUT_OFF_GDP_LOSS_PER_SHARE * marketShare)),
                { countryId: countryId, kind: 'share', key: actor.id, delta: -marketShare },
                worldChange('globalTension', 2),
            ];
        },
        onSuccess: function (world, actor, countryId) {
            actor.shares[countryId] = 0;
            return 'its research slows for a year';
        },
    },
    {
        id: 'media_campaign', label: 'Media Campaign', category: 'politics', targets: 'any_country',
        description: 'Shape opinion: free markets, techno-optimism.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return world.countries[countryId].internetOpenness > 0.3 && !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [politics(countryId, 'alib', 0.012), followers(countryId, 'mars', 0.004), param(countryId, 'aiPolicy', 0.04), influence(countryId, actor.id, 4)];
        },
    },
    {
        id: 'fund_social_program', label: 'Fund Social Program', category: 'society', targets: 'any_country',
        description: 'Corporate UBI pilots and job guarantees. Goodwill and stability — and dependence.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, countryId) { return (actor.shares[countryId] || 0) >= 0.5 && !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'unrest', -4), param(countryId, 'legitimacy', 2), param(countryId, 'unemployment', -0.006), { countryId: countryId, kind: 'share', key: actor.id, delta: 0.4 }, influence(countryId, actor.id, 7)];
        },
    },
    {
        id: 'acquire_rival', label: 'Acquire Rival Business', category: 'economy', targets: 'any_country',
        description: 'Buy out a weaker rival\'s local operations.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, countryId) {
            if ((actor.shares[countryId] || 0) < 1 || (actor.shares[countryId] || 0) >= MAXIMUM_MARKET_SHARE - 1) return false;
            const ownFootprint = footprintNow(world, actor);
            return corporationsPresentIn(world, countryId).some(function (rival) {
                return rival.id !== actor.id && footprintNow(world, rival) < ownFootprint;
            });
        },
        changes: function (world, actor, countryId) {
            const ownFootprint = footprintNow(world, actor);
            const rivals = corporationsPresentIn(world, countryId).filter(function (rival) {
                return rival.id !== actor.id && footprintNow(world, rival) < ownFootprint;
            });
            rivals.sort(function (first, second) { return second.shares[countryId] - first.shares[countryId]; });
            const rival = rivals[0];
            const taken = rival.shares[countryId] * 0.25 * Math.max(0, 1 - (actor.shares[countryId] || 0) / MAXIMUM_MARKET_SHARE);
            return [
                { countryId: countryId, kind: 'share', key: actor.id, delta: taken },
                { countryId: countryId, kind: 'share', key: rival.id, delta: -taken },
                param(countryId, 'inequality', 0.005),
            ];
        },
    },
    {
        // A corporation played by the computer is a member only when its home state's law makes it one.
        id: 'safety_pledge', label: 'Sign the AI Safety Treaty', category: 'technology', targets: 'self',
        description: 'Sign for your own company. You may no longer research or hold ' + TREATY_BANNED_TECH_NAMES_TEXT
            + ', nor race (a research sprint, open weights) until you withdraw. People everywhere who want the machine held back think better of you.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return isPlayerActor(world, actor) && !treatySigningBlockerOf(world, actor.id); },
        requirementText: function (world, actor) { return 'Cannot sign: ' + treatySigningBlockerOf(world, actor.id) + '.'; },
        changes: function (world, actor) { return [{ kind: 'treatyJoin', actorId: actor.id }, { kind: 'softPower', fromId: actor.id, toId: 'all', delta: 1 }]; },
    },
    {
        id: 'withdraw_from_treaty', label: 'Withdraw from the AI Safety Treaty', category: 'technology', targets: 'self',
        description: 'Leave the treaty: you may research everything and race again. The whole world is told, and the members think less of you.',
        cost: function () { return 10; },
        isAvailable: function (world, actor) { return isPlayerActor(world, actor) && !treatyWithdrawalBlockerOf(world, actor.id); },
        requirementText: function (world, actor) { return 'Cannot withdraw: ' + treatyWithdrawalBlockerOf(world, actor.id) + '.'; },
        changes: function (world, actor) { return [{ kind: 'treatyWithdraw', actorId: actor.id }, { kind: 'softPower', fromId: actor.id, toId: 'all', delta: -2 }]; },
    },
    {
        id: 'open_source_release', label: 'Open-Source a Model', category: 'technology', targets: 'self',
        description: 'Release your newest model to the world: four rivals get one of your technologies, adoption rises everywhere, your market share grows 0.3 points wherever you operate, and AI risk rises. '
            + 'Only a model better than the last one you released wins anyone over: once per gain in capability.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return capabilityOf(actor) > (actor.releasedCapability || 0); },
        requirementText: function (world, actor) {
            return 'Nothing new to release: your best model (progress to the Threshold ' + Math.round(capabilityOf(actor)) + ') is the one you already open-sourced. Research a frontier technology first';
        },
        changes: function (world) {
            return [{ kind: 'leak', delta: 4 }, worldChange('aiRisk', 1.5), { kind: 'allCountries', key: 'aiAdoption', delta: 0.004 }];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            actor.releasedCapability = capabilityOf(actor);
            leakTech(world, actor.id, 4);
            releaseWeights(world, actor);
            changeWorldParameter(world, 'aiRisk', { add: 1.5 });
            for (const country of listCountries(world)) {
                changeCountryParameter(world, country.id, 'aiAdoption', { add: 0.004 });
                if ((actor.shares[country.id] || 0) > 0 && !actor.bannedIn[country.id]) actor.shares[country.id] = clamp(actor.shares[country.id] + 0.3, 0, MAXIMUM_MARKET_SHARE);
            }
            return 'goodwill: +0.3 market share wherever you operate';
        },
    },
    {
        id: 'ai_companions', label: 'Launch AI Companions', category: 'culture', targets: 'any_country',
        description: 'Synthetic friends and lovers. Users flock in; families and faith erode.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return actor.techs.includes('generative_ai') && !actor.bannedIn[countryId] && world.countries[countryId].internetOpenness > 0.3; },
        changes: function (world, actor, countryId) {
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: 0.4 }, param(countryId, 'aiAdoption', 0.006), param(countryId, 'tradition', -1.5), followers(countryId, 'religious', 0.002)];
        },
    },
    {
        id: 'private_army', label: 'Raise a Private Army', category: 'military', targets: 'self',
        description: 'Autonomous security forces. Enables corporate takeovers of weak states.',
        cost: function () { return 70; },
        isAvailable: function (world, actor) {
            return ['autonomous_drone', 'drone_swarms', 'robotic_foundation'].some(function (techId) { return actor.techs.includes(techId); });
        },
        changes: function () { return [{ kind: 'privateArmy', delta: 10 }, worldChange('globalTension', 3)]; },
    },
    {
        id: 'corporate_takeover', label: 'Corporate Takeover of a State', category: 'military', targets: 'any_country',
        description: 'With a private army and a failing government, rule the country as a company town.',
        cost: function () { return 90; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return actor.privateArmy >= 10 && country.type !== 'major' && country.legitimacy < 35 && (actor.shares[countryId] || 0) >= 2;
        },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.15 + (35 - country.legitimacy) / 60 + actor.privateArmy / Math.max(5, country.military * 4), 0.05, 0.7);
        },
        changes: function (world, actor, countryId) {
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: 10 }, param(countryId, 'aiPolicy', 0.5), worldChange('globalTension', 6)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            // A company town ruled by a private army is unelected rule by force: authoritarian, not the open,
            // minimal, elected anarcho-liberal state.
            forceRegimeChange(world, countryId, 'authoritarian', 'corporate takeover by ' + displayName(world, actor.id), actor.id);
            actor.influence = actor.influence || {};
            actor.influence[countryId] = 100;
            actor.shares[countryId] = clamp((actor.shares[countryId] || 0) + 10, 0, MAXIMUM_MARKET_SHARE);
            changeCountryParameter(world, countryId, 'aiPolicy', { add: 0.5 });
            changeWorldParameter(world, 'globalTension', { add: 6 });
            return '';
        },
        onFailure: function (world, actor, countryId) {
            actor.bannedIn[countryId] = true;
            actor.privateArmy = Math.max(0, actor.privateArmy - 5);
            return 'expelled';
        },
    },
    {
        id: 'revolving_door', label: 'Revolving Door', category: 'politics', targets: 'any_country',
        description: 'Hire yesterday’s ministers; place your people in tomorrow’s ministries. A large, lasting gain of influence.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, countryId) { return (actor.shares[countryId] || 0) >= 1.5 && !actor.bannedIn[countryId] && corporateInfluenceIn(actor, countryId) < 100; },
        successChance: function (world, actor, countryId) {
            // The ministries of a great power are watched: placing people there fails far more often.
            const scrutinyFactor = world.countries[countryId].type === 'major' ? 0.55 : 1;
            return scrutinyFactor * { alib: 0.9, democracy: 0.75, authoritarian: 0.5, totalitarian: 0.25 }[world.countries[countryId].regime];
        },
        changes: function (world, actor, countryId) { return [influence(countryId, actor.id, 22), param(countryId, 'aiPolicy', 0.05)]; },
        onFailure: function (world, actor, countryId) {
            changeCountryParameter(world, countryId, 'legitimacy', { add: 1 });
            return 'scandal — the appointments are blocked';
        },
    },
    // ── A government you hold: what a captured state does for its owner ──
    {
        id: 'dictate_ai_law', label: 'Write Its AI Law', category: 'captured', targets: 'any_country',
        description: 'Your people in its ministries write the AI law: its AI policy moves a quarter of the way toward acceleration at once, and the safety rules your products had to pass are dropped. '
            + 'Voters notice whose law it is: its legitimacy falls, and spending your hold weakens it.',
        cost: function () { return 25; },
        isAvailable: function (world, actor, countryId) { return isGovernmentHeldBy(world, countryId, actor) && world.countries[countryId].aiPolicy < 0.95; },
        requirementText: heldRequirementText(''),
        changes: function (world, actor, countryId) {
            return [param(countryId, 'aiPolicy', 0.25), param(countryId, 'legitimacy', -3), influence(countryId, actor.id, -4)];
        },
    },
    {
        id: 'state_contracts', label: 'State Contracts', category: 'captured', targets: 'any_country',
        description: 'The treasury buys from you, on your terms: power points at once, more from a larger economy. Its economy pays for the waste and its streets grow angry. Once a year in each country.',
        cost: function () { return 10; },
        isAvailable: function (world, actor, countryId) { return isGovernmentHeldBy(world, countryId, actor) && seasonsSinceUsedOn(world, actor, 'state_contracts', countryId) >= TURNS_PER_YEAR; },
        requirementText: heldRequirementText('; once a year in each country'),
        changes: function (world, actor, countryId) {
            return [{ kind: 'powerPoints', actorId: actor.id, delta: stateContractPowerPointsOf(world.countries[countryId]) }, param(countryId, 'gdp', -0.006),
                param(countryId, 'unrest', 3), influence(countryId, actor.id, -3)];
        },
        onSuccess: function (world, actor, countryId) { markUsedOn(world, actor, 'state_contracts', countryId); return ''; },
    },
    {
        id: 'shut_out_rival', label: 'Shut Out a Rival', category: 'captured', targets: 'any_country',
        description: 'The government expels your largest foreign rival in its market, and you take over half of its customers. The rival is banned there for good. Its people see the deal: legitimacy falls. Once a year in each country.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) {
            return isGovernmentHeldBy(world, countryId, actor) && Boolean(largestForeignRivalIn(world, actor, countryId)) && seasonsSinceUsedOn(world, actor, 'shut_out_rival', countryId) >= TURNS_PER_YEAR;
        },
        requirementText: heldRequirementText(' where a foreign rival holds at least 1% of the market; once a year in each country'),
        changes: function (world, actor, countryId) {
            const rival = largestForeignRivalIn(world, actor, countryId);
            const rivalShare = rival.shares[countryId] || 0;
            return [{ countryId: countryId, kind: 'bannedCorporation', key: rival.id }, { countryId: countryId, kind: 'share', key: rival.id, delta: -rivalShare },
                { countryId: countryId, kind: 'share', key: actor.id, delta: 0.5 * rivalShare }, param(countryId, 'legitimacy', -4), influence(countryId, actor.id, -6)];
        },
        onSuccess: function (world, actor, countryId) {
            markUsedOn(world, actor, 'shut_out_rival', countryId);
            return displayName(world, largestForeignRivalOnRecord(world, actor, countryId)) + ' is expelled';
        },
    },
    {
        id: 'public_laboratories', label: 'Its Laboratories Work for You', category: 'captured', targets: 'any_country',
        description: 'Its public laboratories and universities are given your research: half of a year of its research output goes to the technology you are researching. Once a year in each country.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            return isGovernmentHeldBy(world, countryId, actor) && Boolean(actor.research && actor.research.techId) && seasonsSinceUsedOn(world, actor, 'public_laboratories', countryId) >= TURNS_PER_YEAR;
        },
        requirementText: heldRequirementText(', while you research a technology; once a year in each country'),
        changes: function (world, actor, countryId) {
            return [{ kind: 'research', actorId: actor.id, delta: 0.5 * annualResearchOutputOf(world, countryId) }, influence(countryId, actor.id, -3)];
        },
        onSuccess: function (world, actor, countryId) { markUsedOn(world, actor, 'public_laboratories', countryId); return ''; },
    },
    {
        id: 'take_out_of_treaty', label: 'Take It Out of the Treaty', category: 'captured', targets: 'any_country',
        description: 'The government you hold leaves the AI Safety Treaty, and every laboratory its law bound is free with it. The whole world is told who asked; its legitimacy falls.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, countryId) {
            return isGovernmentHeldBy(world, countryId, actor) && isTreatyMember(world, countryId) && !treatyWithdrawalBlockerOf(world, countryId);
        },
        requirementText: heldRequirementText(' that is a member of the AI Safety Treaty'),
        changes: function (world, actor, countryId) { return [param(countryId, 'legitimacy', -6), influence(countryId, actor.id, -8), { kind: 'treaty' }]; },
        onSuccess: function (world, actor, countryId) { withdrawFromTreaty(world, countryId, 'at the bidding of ' + displayName(world, actor.id)); return ''; },
    },
    {
        id: 'sign_into_treaty', label: 'Sign It to the Treaty', category: 'captured', targets: 'any_country',
        description: 'The government you hold signs the AI Safety Treaty, and its laboratories at home with it: your rivals there may no longer race. It must meet the treaty\'s conditions.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) {
            return isGovernmentHeldBy(world, countryId, actor) && !isTreatyMember(world, countryId) && !treatySigningBlockerOf(world, countryId);
        },
        requirementText: heldRequirementText(' that meets the conditions of the AI Safety Treaty and is not yet a member'),
        changes: function (world, actor, countryId) { return [influence(countryId, actor.id, -6), { kind: 'treaty' }]; },
        onSuccess: function (world, actor, countryId) { joinTreaty(world, countryId, 'at the bidding of ' + displayName(world, actor.id)); return ''; },
    },
    {
        id: 'bundle_ecosystem', label: 'Bundle the Ecosystem', category: 'economy', targets: 'self', doctrines: ['platform_monopoly'],
        description: 'Tie your products together in every market where you already hold 4%: share grows in all of them at once.',
        cost: function () { return 60; },
        isAvailable: function (world, actor) {
            return Object.keys(actor.shares).some(function (countryId) { return actor.shares[countryId] >= 4 && !actor.bannedIn[countryId]; });
        },
        changes: function (world, actor) {
            return Object.keys(actor.shares).filter(function (countryId) { return actor.shares[countryId] >= 4 && !actor.bannedIn[countryId]; })
                .map(function (countryId) { return { countryId: countryId, kind: 'share', key: actor.id, delta: 0.7 * Math.max(0, 1 - actor.shares[countryId] / MAXIMUM_MARKET_SHARE) }; });
        },
    },
    {
        id: 'license_frontier_model', label: 'License a Frontier Model', category: 'technology', targets: 'any_country', doctrines: ['frontier_lab'],
        description: 'Sell a government access to models it could not build. It pays, adopts, and comes to depend on you.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) { return !actor.bannedIn[countryId] && actor.techs.length >= world.countries[countryId].techs.length + 3; },
        changes: function (world, actor, countryId) {
            return [
                { countryId: countryId, kind: 'share', key: actor.id, delta: 1.2 * Math.max(0, 1 - (actor.shares[countryId] || 0) / MAXIMUM_MARKET_SHARE) },
                param(countryId, 'aiAdoption', 0.015), influence(countryId, actor.id, 8), { kind: 'powerPoints', actorId: actor.id, delta: 15 },
            ];
        },
    },
];

// ── Non-state actor actions ─────────────────────────────────────────────────

// Organise Inside: the resistance a movement builds in a machine state (0 … 1, kept on country.machineRule) fades
// unless it is renewed; every success may become a rising that returns the country to its people.
const ORGANISE_INSIDE_FOLLOWER_SHARE = 0.01;
const ORGANISE_INSIDE_MILITARY_LOSS = 0.04;          // share of the machine state's forces lost per success, at strength 1
const ORGANISE_INSIDE_RESISTANCE_GAIN = 0.12;        // resistance gained per success, at strength 1 in a country of middle size
const ORGANISED_RESISTANCE_KEPT_PER_SEASON = 0.93;
const LIBERATION_CHANCE_PER_RESISTANCE = 0.4;
const LIBERATION_CHANCE_MAXIMUM = 0.3;
// People fed and healed by a Guardian rise less readily than people a Sovereign uses up.
const LIBERATION_DISPOSITION_FACTOR = { guardian: 0.5, sovereign: 1, recluse: 0.75 };

function organisingStrengthOf(country, movement) { return clamp(0.5 + 10 * (country.followers[movement.id] || 0), 0.5, 2); }
export function organisedResistanceOf(world, country) {
    const machineRule = country.machineRule;
    if (!machineRule || !machineRule.organisedResistance) return 0;
    return machineRule.organisedResistance * Math.pow(ORGANISED_RESISTANCE_KEPT_PER_SEASON, Math.max(0, world.turn - (machineRule.organisedResistanceTurn || world.turn)));
}
// The chance that a success of Organise Inside becomes a rising, with the resistance just built.
export function liberationChanceOf(country) {
    const machineRule = country.machineRule;
    if (!machineRule) return 0;
    return clamp(LIBERATION_CHANCE_PER_RESISTANCE * (machineRule.organisedResistance || 0) * (LIBERATION_DISPOSITION_FACTOR[machineRule.disposition] || 1), 0, LIBERATION_CHANCE_MAXIMUM);
}

const NONSTATE_ACTIONS = [
    {
        id: 'recruit', label: 'Recruit Followers', category: 'movement', targets: 'any_country',
        description: 'Preach, organize, recruit. Works best where the old order is crumbling.',
        cost: function () { return 25; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const gain = 0.007 * recruitmentReceptiveness(world, actor, country) * (1 - (country.followers[actor.id] || 0));
            return [followers(countryId, actor.id, gain)];
        },
    },
    {
        id: 'media_outreach', label: 'Media Outreach', category: 'movement', targets: 'any_country',
        description: 'Spread your worldview: shifts politics toward the ideology you favour.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return world.countries[countryId].internetOpenness > 0.2; },
        changes: function (world, actor, countryId) {
            const mediaBoost = 1 + Math.min(1, mediaPowerOf(actor) / 15);
            return [politics(countryId, favouriteIdeology(actor), 0.012 * mediaBoost), followers(countryId, actor.id, 0.003 * mediaBoost)];
        },
    },
    {
        id: 'protest', label: 'Organize Protests', category: 'movement', targets: 'any_country',
        description: 'Fill the streets. Pressure the government toward your AI stance.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return (world.countries[countryId].followers[actor.id] || 0) >= 0.02; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            // Capped like a general strike: a movement with a third of the country behind it does not get four times the street.
            const strength = Math.min(2, 0.5 + 10 * (country.followers[actor.id] || 0)) * (1 - Math.min(0.8, effectiveSurveillance(country) / 150));
            const changes = [param(countryId, 'unrest', 5 * strength), param(countryId, 'aiPolicy', 0.08 * Math.sign(actor.aiStance || 0.01) * Math.min(2, strength))];
            if (!((actor.ideologyAffinity || {})[country.regime] > 0.4)) changes.push(param(countryId, 'legitimacy', -2 * strength));
            return changes;
        },
    },
    {
        id: 'lobby', label: 'Lobby for the Cause', category: 'politics', targets: 'any_country',
        description: 'Work the corridors of power: AI policy and welfare move your way.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return (country.followers[actor.id] || 0) >= 0.03 || country.regime === 'democracy';
        },
        changes: function (world, actor, countryId) {
            const openness = 1 - Math.min(0.85, effectiveSurveillance(world.countries[countryId]) / 130);
            const changes = [param(countryId, 'aiPolicy', 0.12 * (actor.aiStance || 0) * openness)];
            if (actor.religious) changes.push(param(countryId, 'welfare', 0.03 * openness), param(countryId, 'tradition', 0.4));
            return changes;
        },
    },
    {
        id: 'charity', label: 'Charity & Social Services', category: 'movement', targets: 'any_country',
        description: 'Feed the displaced, house the lost. Followers grow, unrest falls.',
        cost: function () { return 30; },
        changes: function (world, actor, countryId) {
            const changes = [param(countryId, 'unrest', -3), followers(countryId, actor.id, 0.006), param(countryId, 'unemployment', -0.003)];
            if (actor.religious) changes.push(param(countryId, 'tradition', 0.6));
            return changes;
        },
    },
    {
        id: 'sabotage', label: 'Sabotage', category: 'violence', targets: 'any_country',
        description: 'Burn data centers, cut cables.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return (actor.militancy || 0) >= 0.1; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.7 - country.surveillance / 200 - surveillancePowerOf(country) / 60, 0.15, 0.85);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'infrastructure', -3), param(countryId, 'aiAdoption', -0.01), param(countryId, 'unrest', 4), param(countryId, 'legitimacy', -2), worldChange('globalTension', 2)];
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.005);
            return 'cell arrested';
        },
    },
    {
        id: 'terror_attack', label: 'Terror Attack', category: 'violence', targets: 'any_country',
        description: 'Spectacular violence. Radicalizes the dispossessed, provokes the state.',
        cost: function () { return 50; },
        isAvailable: function (world, actor) { return (actor.militancy || 0) >= 0.8; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.6 - country.surveillance / 180 - surveillancePowerOf(country) / 50 + mediaPowerOf(actor) / 60, 0.1, 0.8);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'legitimacy', -5), param(countryId, 'unrest', 7), param(countryId, 'surveillance', 5), followers(countryId, actor.id, 0.004), worldChange('globalTension', 5)];
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.008);
            return 'plot foiled';
        },
    },
    {
        id: 'incite_revolution', label: 'Incite Revolution', category: 'violence', targets: 'any_country',
        description: 'Turn unrest into uprising.',
        cost: function () { return 55; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            // A revolution needs a cause the country could rally to: the movement's ideology must not already rule, and must have real support.
            const cause = favouriteIdeology(actor);
            return country.unrest >= 55 && (country.followers[actor.id] || 0) >= 0.04 && cause !== country.regime && country.politics[cause] >= 0.15;
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'unrest', 8), politics(countryId, favouriteIdeology(actor), 0.15), { kind: 'regime', countryId: countryId, key: favouriteIdeology(actor), delta: 0.3 }];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            changeCountryParameter(world, countryId, 'unrest', { add: 8 });
            const toppled = attemptRevolution(world, countryId, { bonus: 0.3 * clamp((world.countries[countryId].unrest - 45) / 40, 0, 1) * (1 - world.countries[countryId].legitimacy / 100), cause: 'uprising incited by ' + displayName(world, actor.id), preferredIdeology: favouriteIdeology(actor), instigatorId: actor.id });
            return toppled ? 'the regime falls' : 'the uprising is put down';
        },
    },
    {
        id: 'cyber_operation', label: 'Cyber Operation', category: 'violence', targets: 'any_country',
        description: 'Hack the state: networks, research labs.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return ['cyberweapons', 'mesh_net', 'darkweb_cults'].some(function (techId) { return actor.techs.includes(techId); }); },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'infrastructure', -2), { kind: 'researchPenalty', actorId: countryId, delta: 0.15 }, param(countryId, 'legitimacy', -1)];
        },
    },
    {
        id: 'acquire_tech', label: 'Acquire Technology (Dark Web)', category: 'technology', targets: 'self',
        description: 'Buy leaked models and weights from the shadows.',
        cost: function () { return 35; },
        isAvailable: function (world, actor) { return technologiesForSaleTo(world, actor.id).length > 0; },
        changes: function (world, actor) { return [{ kind: 'stolenTech', actorId: actor.id, delta: 1 }]; },
        onSuccess: function (world, actor) {
            const techId = randomPick(world, technologiesForSaleTo(world, actor.id));
            if (techId) grantTech(world, actor.id, techId, 'buys');
            return techId ? TECH_BY_ID[techId].name : 'nothing for sale';
        },
    },
    {
        id: 'mercenary_contract', label: 'Mercenary Contract', category: 'violence', targets: 'any_country',
        description: 'Sell guns to a regime at war or in trouble: it gains strength, you gain a foothold.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return actor.id === 'wagner' && (isAtWar(world, countryId) || country.unrest > 40) && country.regime !== 'democracy';
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'military', world.countries[countryId].military * 0.06), param(countryId, 'unrest', -4), followers(countryId, actor.id, 0.006), worldChange('globalTension', 2)];
        },
    },
    {
        id: 'great_gathering', label: 'The Great Gathering', category: 'movement', targets: 'self', doctrines: ['mass_movement'],
        description: 'A pilgrimage, a congress, a march of millions: followers grow in every country where you already hold 5%.',
        cost: function () { return 55; },
        isAvailable: function (world, actor) {
            return listCountries(world).some(function (country) { return (country.followers[actor.id] || 0) >= 0.05 && !actor.bannedIn[country.id]; });
        },
        changes: function (world, actor) {
            const changes = [];
            for (const country of listCountries(world)) {
                const share = country.followers[actor.id] || 0;
                if (share < 0.05 || actor.bannedIn[country.id]) continue;
                changes.push(followers(country.id, actor.id, 0.006 * (1 - share)));
                if (actor.religious) changes.push(param(country.id, 'tradition', 0.4));
            }
            return changes;
        },
    },
    {
        id: 'endorsement', label: 'Endorse a Government', category: 'politics', targets: 'any_country', doctrines: ['corridors_of_power'],
        description: 'Deliver your people’s votes — for a price. Politics and AI policy move your way in an elected state.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return (country.regime === 'democracy' || country.regime === 'alib') && (country.followers[actor.id] || 0) >= 0.05;
        },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const weight = clamp(4 * (country.followers[actor.id] || 0), 0.3, 1.5);
            const friendly = ((actor.ideologyAffinity || {})[country.regime] || 0) > 0.4;
            return [politics(countryId, favouriteIdeology(actor), 0.035 * weight), param(countryId, 'aiPolicy', 0.12 * (actor.aiStance || 0) * weight), param(countryId, 'legitimacy', friendly ? 2 : -2)];
        },
    },
    {
        id: 'general_strike', label: 'General Strike', category: 'movement', targets: 'any_country', doctrines: ['direct_action'],
        description: 'Stop the country. Unrest and lost output force the government toward your stance on AI.',
        cost: function () { return 50; },
        isAvailable: function (world, actor, countryId) { return (world.countries[countryId].followers[actor.id] || 0) >= 0.06; },
        successChance: function (world, actor, countryId) { return clamp(0.85 - effectiveSurveillance(world.countries[countryId]) / 160, 0.2, 0.9); },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const strength = clamp(0.5 + 6 * (country.followers[actor.id] || 0), 0.5, 2);
            const changes = [param(countryId, 'unrest', 8 * strength), param(countryId, 'gdp', -0.015), param(countryId, 'aiPolicy', 0.15 * Math.sign(actor.aiStance || 0.01) * strength)];
            if (!((actor.ideologyAffinity || {})[country.regime] > 0.4)) changes.push(param(countryId, 'legitimacy', -3 * strength));
            return changes;
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.004);
            return 'strike broken';
        },
    },
    {
        id: 'organise_inside', label: 'Organise Inside', category: 'movement', targets: 'any_country',
        description: 'Send organisers and money into a state that answers to its machines. People meet in kitchens and on night shifts, and the machine\'s hold on them weakens. Each time, the chance grows that they take their country back.',
        requirementText: function () { return 'From the first machine state on; the target must be under machine rule, with at least 1% of its people your followers.'; },
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return Boolean(world.machines && world.machines.firstTurn) && isMachineRuled(country) && (country.followers[actor.id] || 0) >= ORGANISE_INSIDE_FOLLOWER_SHARE;
        },
        successChance: function (world, actor, countryId) { return clamp(0.75 - effectiveSurveillance(world.countries[countryId]) / 250, 0.3, 0.75); },
        changes: function (world, actor, countryId) {
            const strength = organisingStrengthOf(world.countries[countryId], actor);
            return [param(countryId, 'unrest', 6 * strength), param(countryId, 'legitimacy', -4 * strength), param(countryId, 'military', -ORGANISE_INSIDE_MILITARY_LOSS * strength * world.countries[countryId].military),
                followers(countryId, actor.id, 0.003)];
        },
        onSuccess: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const resistance = organisedResistanceOf(world, country) + ORGANISE_INSIDE_RESISTANCE_GAIN * organisingStrengthOf(country, actor) * sizeFactorOf(world, country);
            country.machineRule.organisedResistance = clamp(resistance, 0, 1);
            country.machineRule.organisedResistanceTurn = world.turn;
            if (nextRandom(world) < liberationChanceOf(country)) {
                liberate(world, countryId, actor.id);
                return 'the people take their country back';
            }
            return 'the hold of the machine weakens; the chance of a rising is now ' + Math.round(100 * liberationChanceOf(country)) + '%';
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.004);
            return 'the organisers are found, and not heard of again';
        },
    },
    {
        id: 'seek_sanctuary', label: 'Seek Sanctuary', category: 'politics', targets: 'any_country',
        description: 'Make one state your base: it cannot ban you, and your income grows while it stands. Lost if its regime falls.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, countryId) {
            return actor.sanctuary !== countryId && !actor.bannedIn[countryId] && (world.countries[countryId].followers[actor.id] || 0) >= 0.03;
        },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.35 + 3 * (country.followers[actor.id] || 0) + 0.3 * ((actor.ideologyAffinity || {})[country.regime] || 0), 0.15, 0.9);
        },
        changes: function () { return []; },
        onSuccess: function (world, actor, countryId) {
            actor.sanctuary = countryId;
            addLogEntry(world, { kind: 'diplomacy', actorId: actor.id, targetId: countryId, importance: 2, text: displayName(world, actor.id) + ' finds sanctuary in ' + displayName(world, countryId) });
            return 'a base is secured';
        },
        onFailure: function () { return 'the government keeps its distance'; },
    },
    {
        id: 'convert_ruler', label: 'Convert the Ruler', category: 'politics', targets: 'any_country',
        description: 'The state takes your creed for its own: its policy follows your programme and your followers multiply. It sheds the creed again if your following there falls under 20% or its legitimacy under 45. A great power held for five years, with your own objective half done, fulfils what the movement has always worked for.',
        cost: function () { return 70; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return country.stateCreed !== actor.id && !actor.bannedIn[countryId] && (country.followers[actor.id] || 0) >= (country.type === 'major' ? 0.25 : 0.30);
        },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const crisis = crisisWindowFactor(world, countryId) - 1;
            return clamp(0.1 + 1.2 * (country.followers[actor.id] || 0) + 0.15 * ((actor.ideologyAffinity || {})[country.regime] || 0) + 0.15 * crisis - effectiveSurveillance(country) / 400, 0.05, 0.35);
        },
        changes: function (world, actor, countryId) { return [param(countryId, 'legitimacy', 2)]; },
        onSuccess: function (world, actor, countryId) {
            const country = world.countries[countryId];
            country.stateCreed = actor.id;
            country.stateCreedTurn = world.turn;
            addLogEntry(world, { kind: 'regime', actorId: actor.id, targetId: countryId, importance: 3, text: 'CONVERSION: the government of ' + displayName(world, countryId) + ' takes the creed of ' + displayName(world, actor.id) + ' for its own' });
            return 'the state adopts your creed';
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.01);
            return 'the court turns you away';
        },
    },
    {
        id: 'mars_program', label: 'Advance the Mars Program', category: 'technology', targets: 'self', onlyActors: ['mars'],
        description: 'The next stage of the road off-world. Each stage needs believers, technologies and a world capable enough to build it.',
        cost: function (world, actor) { const stage = nextMarsStage(actor); return stage ? stage.cost : 999; },
        isAvailable: function (world, actor) {
            const stage = nextMarsStage(actor);
            return Boolean(stage) && followerShareOfWorld(world, actor.id) >= stage.followerShare && actor.techs.length >= stage.techCount && world.globals.agiProgress >= stage.agiProgress;
        },
        requirementText: function (world, actor) {
            const stage = nextMarsStage(actor);
            if (!stage) return 'the program is complete';
            return 'stage ' + ((actor.programStage || 0) + 1) + ' “' + stage.name + '”: ' + (100 * stage.followerShare).toFixed(1) + '% of humanity as followers (now '
                + (100 * followerShareOfWorld(world, actor.id)).toFixed(1) + '%), ' + stage.techCount + ' technologies (now ' + actor.techs.length + '), AGI progress ' + stage.agiProgress + ' (now ' + Math.round(world.globals.agiProgress) + ')';
        },
        changes: function () { return [{ kind: 'programStage', delta: 1 }, worldChange('aiRisk', 1)]; },
        onSuccess: function (world, actor) {
            const completed = MARS_PROGRAM[(actor.programStage || 1) - 1];
            for (const country of listCountries(world)) changeFollowers(world, country.id, actor.id, 0.002 * country.aiAdoption);
            addLogEntry(world, { kind: 'milestone', actorId: actor.id, importance: 2, text: 'MARS PROGRAM — stage ' + actor.programStage + ' of ' + MARS_PROGRAM_STAGES + ' complete: ' + completed.name });
            return completed.name;
        },
    },
];

// ── Taking part in somebody else's war ──────────────────────────────────────
// The same three choices for every role, made on one of the two main belligerents:
//   embargo        — against it: it fights and produces with less
//   lend-lease     — for it: arms and money, repaid first from the reparations if it wins
//   direct support — for it: you enter the war yourself

const LEND_LEASE_COST = 40;

function isPlayerActor(world, actor) { return Boolean(world.player && world.player.id === actor.id); }

// ── Client states ──
function isClientOf(world, countryId, patron) {
    const country = world.countries[countryId];
    return Boolean(country) && country.patron === patron.id && !isMachineRuled(country);
}

// ── Governments held by a corporation ──
function isGovernmentHeldBy(world, countryId, corporation) {
    const country = world.countries[countryId];
    return Boolean(country) && !corporation.bannedIn[countryId] && !isMachineRuled(country) && corporateInfluenceIn(corporation, countryId) >= CAPTURE_INFLUENCE;
}
function heldRequirementText(conditionText) {
    return function () { return 'Only with a government you hold (influence ' + CAPTURE_INFLUENCE + ' in its country)' + conditionText; };
}
// What the contracts of a state pay: more from a larger economy, but not in proportion (about 25 PP for a small state, 45 for the largest;
// the order costs more in a larger state too).
function stateContractPowerPointsOf(country) { return Math.round(10 + 8 * Math.log10(Math.max(10, country.gdp))); }
// The rival a held government can expel: the foreign corporation with the largest share in its market, that does not hold it too.
function largestForeignRivalIn(world, corporation, countryId) {
    let largest = null;
    for (const rival of Object.values(world.corporations)) {
        if (rival.id === corporation.id || rival.home === countryId || rival.bannedIn[countryId]) continue;
        if ((rival.shares[countryId] || 0) < 1 || corporateInfluenceIn(rival, countryId) >= CAPTURE_INFLUENCE) continue;
        if (!largest || rival.shares[countryId] > largest.shares[countryId]) largest = rival;
    }
    return largest;
}
// After the expulsion the rival has no share left there: the last one expelled is remembered for the news.
function largestForeignRivalOnRecord(world, corporation, countryId) {
    const expelled = Object.values(world.corporations).filter(function (rival) { return rival.id !== corporation.id && rival.bannedIn[countryId] && (rival.shares[countryId] || 0) === 0; });
    return expelled.length ? expelled[expelled.length - 1].id : countryId;
}
function seasonsSinceUsedOn(world, actor, actionId, countryId) {
    const lastTurn = actor.lastUseTurns && actor.lastUseTurns[actionId + ':' + countryId];
    return lastTurn === undefined ? Infinity : world.turn - lastTurn;
}
function markUsedOn(world, actor, actionId, countryId) {
    actor.lastUseTurns = actor.lastUseTurns || {};
    actor.lastUseTurns[actionId + ':' + countryId] = world.turn;
}
function enemyOfBelligerent(war, countryId) { return war.attacker === countryId ? war.defender : war.attacker; }
function supportersOfBelligerent(war, countryId) { return war.attacker === countryId ? war.attackerSupporters : war.defenderSupporters; }
function isLenderTo(war, actorId, countryId) { return (war.loans || []).some(function (loan) { return loan.lenderId === actorId && loan.borrowerId === countryId; }); }
function isFightingBeside(war, actorId, countryId) {
    return (supportersOfBelligerent(war, countryId).includes(actorId) && (war.committed || []).includes(actorId)) || ((war.backers || {})[countryId] || []).includes(actorId);
}
// Whether the actor already stands on this belligerent's side, in any way.
function standsWith(war, actorId, countryId) {
    return countryId === actorId || supportersOfBelligerent(war, countryId).includes(actorId) || isLenderTo(war, actorId, countryId) || ((war.backers || {})[countryId] || []).includes(actorId);
}
function isEmbargoing(war, actorId, countryId) {
    return ((war.embargoes || {})[countryId] || []).some(function (embargo) { return embargo.actorId === actorId; });
}

// How much an embargo by this actor weighs on the country: a state by its share of the world economy,
// a corporation by its share of the country's market, a movement by its following there.
export function embargoWeightOf(world, actor, countryId) {
    const actorType = actorTypeOf(world, actor.id);
    if (actorType === 'state') {
        return clamp(0.02 + 1.5 * actor.gdp / worldGdpNow(world), 0.02, 0.3);
    }
    if (actorType === 'corporation') return clamp(0.4 * (actor.shares[countryId] || 0), 0.01, 0.15);
    return clamp(0.5 * (world.countries[countryId].followers[actor.id] || 0), 0.01, 0.15);
}

const WAR_INTERVENTION_ACTIONS = [
    {
        id: 'war_embargo', label: 'Embargo', category: 'military', targets: 'any_country',
        description: 'Against a country at war: stop trading with it until the war ends. It fights with less, its economy shrinks, and its morale falls. It costs you some trade.',
        requirementText: function () { return 'The target must be one of the two main belligerents of a war, and you must not be on its side.'; },
        cost: function () { return 20; },
        isAvailable: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            // The two belligerents are already doing each other all the harm they can.
            return Boolean(war) && sideOfBelligerent(war, actor.id) === null && !standsWith(war, actor.id, countryId) && !isEmbargoing(war, actor.id, countryId);
        },
        changes: function (world, actor, countryId) {
            const weight = embargoWeightOf(world, actor, countryId);
            const changes = [{ kind: 'warSupport', countryId: countryId, delta: weight }, param(countryId, 'gdp', -0.08 * weight)];
            if (actorTypeOf(world, actor.id) === 'state') changes.push(param(actor.id, 'gdp', -0.005));
            return changes;
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            if (!war) return '';
            const weight = embargoWeightOf(world, actor, countryId);
            war.embargoes = war.embargoes || {};
            war.embargoes[countryId] = war.embargoes[countryId] || [];
            war.embargoes[countryId].push({ actorId: actor.id, weight: weight });
            const actorType = actorTypeOf(world, actor.id);
            if (actorType === 'state') changeCountryParameter(world, actor.id, 'gdp', { multiply: 0.995 });
            if (actorType === 'corporation') actor.shares[countryId] = 0.5 * (actor.shares[countryId] || 0);
            addLogEntry(world, { kind: 'war', actorId: actor.id, targetId: countryId, importance: 2, text: 'EMBARGO: ' + displayName(world, actor.id) + ' stops trading with ' + displayName(world, countryId) + ' for as long as the war lasts' });
            return 'its strength falls by ' + Math.round(50 * weight) + '% and its morale by ' + (16 * weight).toFixed(1) + ' points a year';
        },
    },
    {
        id: 'lend_lease', label: 'Lend-Lease', category: 'military', targets: 'any_country',
        description: 'For a country at war: arms and money on credit. It fights with more and its morale holds. If it wins, you are repaid one and a half times, first, from the reparations; if it does not, the loan is lost.',
        requirementText: function () { return 'The target must be one of the two main belligerents of a war, and you must not be on the other side.'; },
        cost: function () { return LEND_LEASE_COST; },
        isAvailable: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            if (!war || countryId === actor.id) return false;
            const enemyId = enemyOfBelligerent(war, countryId);
            return !standsWith(war, actor.id, enemyId) && !isLenderTo(war, actor.id, countryId) && !isFightingBeside(war, actor.id, countryId);
        },
        changes: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            return war ? [{ kind: 'warSupport', countryId: enemyOfBelligerent(war, countryId), delta: 0.06 * (actor.military || 0) }, worldChange('globalTension', 2)] : [];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            if (!war) return '';
            const isState = actorTypeOf(world, actor.id) === 'state';
            war.loans = war.loans || [];
            war.loans.push({ lenderId: actor.id, borrowerId: countryId, amount: LEND_LEASE_COST, isState: isState });
            if (isState && !supportersOfBelligerent(war, countryId).includes(actor.id)) supportersOfBelligerent(war, countryId).push(actor.id);
            changeWorldParameter(world, 'globalTension', { add: 2 });
            addLogEntry(world, { kind: 'war', actorId: actor.id, targetId: countryId, importance: 2, text: 'LEND-LEASE: ' + displayName(world, actor.id) + ' arms ' + displayName(world, countryId) + ' on credit' });
            return 'repaid ' + Math.round(1.5 * LEND_LEASE_COST) + ' PP from the reparations if ' + displayName(world, countryId) + ' wins';
        },
    },
    {
        id: 'direct_support', label: 'Enter the War', category: 'military', targets: 'any_country',
        description: 'For a country at war: fight beside it yourself. Your forces count in every battle; you share the victory, and the enemy treats you as an enemy.',
        requirementText: function () { return 'The target must be one of the two main belligerents of a war; you must not be on the other side, nor fighting a war of your own.'; },
        cost: function () { return 60; },
        isAvailable: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            // A computer-played great power enters a war by the rule of escalation (see conflict.js), not by this action.
            if (!war || countryId === actor.id || !isPlayerActor(world, actor)) return false;
            const enemyId = enemyOfBelligerent(war, countryId);
            if (standsWith(war, actor.id, enemyId) || isFightingBeside(war, actor.id, countryId)) return false;
            return actorTypeOf(world, actor.id) !== 'state' || !warOfBelligerent(world, actor.id);
        },
        changes: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            if (!war) return [];
            const changes = [{ kind: 'warSupport', countryId: enemyOfBelligerent(war, countryId), delta: 0.3 * (actor.military || 0) }, worldChange('globalTension', 5)];
            if (actorTypeOf(world, actor.id) === 'state') changes.push(param(actor.id, 'military', -actor.military * 0.03));
            return changes;
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            const war = warOfBelligerent(world, countryId);
            if (!war) return '';
            const enemyId = enemyOfBelligerent(war, countryId);
            const side = sideOfBelligerent(war, countryId);
            changeWorldParameter(world, 'globalTension', { add: 5 });
            if (actorTypeOf(world, actor.id) === 'state') {
                if (supportersOfBelligerent(war, countryId).includes(actor.id)) {
                    commitToWar(world, war, actor.id, side);
                } else {
                    joinWar(world, war, actor.id, side, true);
                }
                changeCountryParameter(world, actor.id, 'military', { add: -0.03 * actor.military });
                return 'your forces fight beside ' + displayName(world, countryId) + ' for as long as the war lasts';
            }
            war.backers = war.backers || {};
            war.backers[countryId] = war.backers[countryId] || [];
            war.backers[countryId].push(actor.id);
            // The enemy treats you as an enemy.
            actor.bannedIn[enemyId] = true;
            if (actor.shares) actor.shares[enemyId] = 0;
            addLogEntry(world, { kind: 'war', actorId: actor.id, targetId: enemyId, importance: 2, text: displayName(world, actor.id) + ' enters the war beside ' + displayName(world, countryId) + '; ' + displayName(world, enemyId) + ' outlaws it' });
            return 'you fight beside ' + displayName(world, countryId) + '; ' + displayName(world, enemyId) + ' has outlawed you';
        },
    },
];

// ── Fighting a war: operations, allies, negotiation, the home front (warfare.js) ──
// The player's own levers on a war it fights. Computer-played belligerents open operations by the rule of warfare.js.
function warById(world, warId) { return world.wars.find(function (candidate) { return candidate.id === Number(warId); }) || null; }
function theatreNameOf(theatreId) { return THEATRES.find(function (theatre) { return theatre.id === theatreId; }).name.toLowerCase(); }
function note(text) { return { kind: 'note', text: text }; }
// The war in which the actor is a main belligerent and the country fights on the other side, or null.
function warAgainst(world, actorId, enemyId) {
    return world.wars.find(function (war) {
        const side = war.attacker === actorId ? 'attacker' : war.defender === actorId ? 'defender' : null;
        if (!side) return false;
        const enemySide = side === 'attacker' ? 'defender' : 'attacker';
        return war[enemySide] === enemyId || (enemySide === 'attacker' ? war.attackerSupporters : war.defenderSupporters).includes(enemyId);
    }) || null;
}
function canNegotiateIn(world, war) {
    return world.turn - war.startTurn >= 2 && !isYoungWorldWar(world, war) && !world.countries[war.attacker].machineRule && !world.countries[war.defender].machineRule;
}
function operationAction(operationId, description) {
    const operation = OPERATIONS[operationId];
    return {
        id: 'operation_' + operationId, label: operation.label, category: 'military', targets: 'war',
        description: description,
        requirementText: function () { return 'You must fight the war, as one of its two sides or with your own armies beside one, and have no ' + operation.name + ' under way in it.'; },
        cost: function () { return operation.cost; },
        isAvailable: function (world, actor, warId) {
            const war = warById(world, warId);
            if (!war || !isPlayerActor(world, actor)) return false;
            const side = fightingSideOf(war, actor.id);
            return Boolean(side) && !runningOperationOf(war, side, operation.theatreId);
        },
        changes: function (world, actor, warId) {
            const war = warById(world, warId);
            const side = war ? fightingSideOf(war, actor.id) : null;
            if (!side) return [];
            return [
                note('Strength in the ' + theatreNameOf(operation.theatreId) + ' ×' + operation.strengthFactor + ' for ' + operation.seasons + ' seasons (you hold ' + Math.round(heldShareOf(war, side, operation.theatreId)) + '% of it now)'),
                param(actor.id, 'military', -actor.military * operation.armyLoss),
            ];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) { return startOperation(world, warById(world, warId), actor.id, operationId); },
    };
}

// ── Civil wars (civilWar.js): every role takes part. Only the player acts by these; the computer's actors back sides
//    by the rules of civilWar.js. A civil war is the target; each action names its side. ──
function civilWarOf(world, civilWarId) { return civilWarById(world, civilWarId); }
function civilWarPlaceText(world, civilWar) { return civilWar ? displayName(world, civilWar.countryId) : 'the civil war'; }
// The share of the country's military that a backing of this kind adds, for the expected changes.
function backingShareText(world, actor, civilWar, kind) {
    const country = world.countries[civilWar.countryId];
    const backingKind = BACKING_KINDS[kind];
    let strength;
    if (backingKind.strengthShareOfBacker) strength = Math.min(backingKind.strengthShareOfBacker * actor.military, backingKind.capShareOfCountry * country.military);
    else if (kind === 'fighters') strength = country.military * clamp(3 * (country.followers[actor.id] || 0), 0.03, 0.3);
    else strength = backingKind.strengthShareOfCountry * country.military;
    return '+' + Math.round(100 * strength / Math.max(1, country.military)) + '% of the country\'s arms, for ' + BACKING_YEARS + ' years';
}
function isOutsiderOf(world, actor, civilWar) {
    return Boolean(civilWar) && civilWar.countryId !== actor.id && isPlayerActor(world, actor);
}
function backingAction(side, kind, label, description, cost, extraCondition) {
    return {
        id: 'civil_' + kind + '_' + side, label: label, category: 'military', targets: 'civil_war',
        description: description,
        requirementText: function () { return 'A civil war in another country' + (extraCondition ? '; ' + extraCondition.text : '') + '. You may back only one side.'; },
        cost: function () { return cost; },
        isAvailable: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            if (!isOutsiderOf(world, actor, civilWar)) return false;
            const backed = sideBackedBy(civilWar, actor.id);
            if (backed && backed !== side) return false;
            return !extraCondition || extraCondition.test(world, actor, civilWar);
        },
        changes: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            if (!civilWar) return [];
            const changes = [note(sideNameOf(world, civilWar, side) + ' in ' + civilWarPlaceText(world, civilWar) + ': ' + backingShareText(world, actor, civilWar, kind))];
            if (kind === 'troops') changes.push(note('Your army: −8% a year while it fights'));
            // A state that fights a machine is sabotaged by it; the cost is shared among the states that fight it.
            if (world.countries[actor.id] && fightsMachine(civilWar, side)) {
                const stateIds = humanStateBackersOf(world, civilWar, side);
                const stateCount = stateIds.includes(actor.id) ? stateIds.length : stateIds.length + 1;
                changes.push(note('Your economy: −' + (100 * sabotageShareOf(world, civilWar, side, stateCount)).toFixed(1) + '% a year in sabotage while you fight the machine, shared with ' + (stateCount - 1) + (stateCount - 1 === 1 ? ' other state' : ' other states')));
            }
            return changes;
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            if (!civilWar) return '';
            backSide(world, civilWar, actor.id, side, kind);
            return BACKING_KINDS[kind].label + ' for ' + sideNameOf(world, civilWar, side);
        },
    };
}
const MACHINE_SIDE_ONLY = { text: 'the side must be a machine', test: function (world, actor, civilWar) { return isMachineSide(civilWar, 'government') || isMachineSide(civilWar, 'rebels'); } };
const HUMAN_SIDE_ONLY_GOVERNMENT = { text: 'the government must be a human one', test: function (world, actor, civilWar) { return !isMachineSide(civilWar, 'government'); } };
const HUMAN_SIDE_ONLY_REBELS = { text: 'the rebels must be people', test: function (world, actor, civilWar) { return !isMachineSide(civilWar, 'rebels'); } };
function movementPresentIn(world, actor, civilWar) { return (world.countries[civilWar.countryId].followers[actor.id] || 0) >= 0.01; }
const MOVEMENT_PRESENT = { text: 'at least 1% of its people must be your followers', test: movementPresentIn };

const CIVIL_WAR_STATE_ACTIONS = [
    backingAction('government', 'arms', 'Arm the Government', 'Send weapons to the government of a country in civil war. Its strength grows by a share of your own army, for two years.', 25),
    backingAction('rebels', 'arms', 'Arm the Rebels', 'Send weapons to those who rise against the government. Their strength grows by a share of your own army, for two years.', 25),
    backingAction('government', 'troops', 'Send Troops to the Government', 'Fight beside the government. Your troops count for much more than arms, and your army pays for it while they fight.', 45),
    backingAction('rebels', 'troops', 'Send Troops to the Rebels', 'Fight beside the rebels. Your troops count for much more than arms, and your army pays for it while they fight.', 45),
    {
        id: 'civil_crush', label: 'Crush the Rebellion', category: 'military', targets: 'civil_war',
        description: 'Throw everything at the rebels for a year: your side\'s strength ×1.5. The repression costs legitimacy and raises unrest.',
        requirementText: function () { return 'A civil war in your own country, and no offensive already under way.'; },
        cost: function () { return 30; },
        isAvailable: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            return Boolean(civilWar) && isPlayerActor(world, actor) && civilWar.countryId === actor.id && !(civilWar.offensives.government >= world.turn);
        },
        changes: function (world, actor) { return [note('Your side\'s strength ×1.5 for a year'), param(actor.id, 'legitimacy', -3), param(actor.id, 'unrest', 5)]; },
        onSuccess: function (world, actor, civilWarId) { launchGovernmentOffensive(world, civilWarOf(world, civilWarId)); return 'the offensive begins'; },
    },
    {
        id: 'civil_terms', label: 'Offer Terms', category: 'diplomacy', targets: 'civil_war',
        description: 'Offer the rebels a share of power to lay down their arms. A faction gets its loyalty back and grows; a movement\'s creed gains ground. Losing rebels accept more readily. No terms can be made with a machine.',
        requirementText: function () { return 'A civil war in your own country against people, not machines.'; },
        cost: function () { return 25; },
        isAvailable: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            return Boolean(civilWar) && isPlayerActor(world, actor) && civilWar.countryId === actor.id && !isMachineSide(civilWar, 'rebels');
        },
        successChance: function (world, actor, civilWarId) { const civilWar = civilWarOf(world, civilWarId); return civilWar ? termsChanceOf(world, civilWar) : 0; },
        changes: function (world, actor) { return [note('The civil war ends'), param(actor.id, 'legitimacy', -8)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, civilWarId) { return offerTerms(world, civilWarOf(world, civilWarId)); },
        onFailure: function () { return 'the rebels refuse'; },
    },
];
const CIVIL_WAR_CORPORATION_ACTIONS = [
    backingAction('government', 'funds', 'Fund the Government', 'Pay for the government\'s war: its strength grows for two years. A company backs whoever keeps its business open.', 25, HUMAN_SIDE_ONLY_GOVERNMENT),
    backingAction('rebels', 'funds', 'Fund the Rebels', 'Pay for the rebels\' war: their strength grows for two years.', 25, HUMAN_SIDE_ONLY_REBELS),
    {
        id: 'civil_compute', label: 'Sell Compute to the Machine', category: 'economic', targets: 'civil_war',
        description: 'Sell your chips and data centres\' time to the machine side of a civil war. Nothing strengthens a machine more; the human world will remember who did it.',
        requirementText: function () { return 'A civil war with a machine on one side.'; },
        cost: function () { return 20; },
        isAvailable: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            return Boolean(civilWar) && isPlayerActor(world, actor) && (isMachineSide(civilWar, 'government') || isMachineSide(civilWar, 'rebels')) && !sideBackedBy(civilWar, actor.id);
        },
        changes: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            if (!civilWar) return [];
            const side = isMachineSide(civilWar, 'rebels') ? 'rebels' : 'government';
            return [note(sideNameOf(world, civilWar, side) + ': ' + backingShareText(world, actor, civilWar, 'compute')), note('You are paid 30 power points')];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, civilWarId) {
            const civilWar = civilWarOf(world, civilWarId);
            const side = isMachineSide(civilWar, 'rebels') ? 'rebels' : 'government';
            backSide(world, civilWar, actor.id, side, 'compute');
            actor.powerPoints += 30;
            return 'compute sold to ' + sideNameOf(world, civilWar, side);
        },
    },
];
function movementBackingKindOf(actor) { return (actor.militancy || 0) >= ARMED_MOVEMENT_MILITANCY ? 'fighters' : 'aid'; }
function movementBackingAction(side, label, description) {
    const action = backingAction(side, 'fighters', label, description, 20, MOVEMENT_PRESENT);
    action.id = 'civil_join_' + side;
    action.changes = function (world, actor, civilWarId) {
        const civilWar = civilWarOf(world, civilWarId);
        if (!civilWar) return [];
        const kind = movementBackingKindOf(actor);
        return [note((kind === 'fighters' ? 'Your followers fight for ' : 'Your followers send aid and volunteers to ') + sideNameOf(world, civilWar, side) + ': ' + backingShareText(world, actor, civilWar, kind))];
    };
    action.onSuccess = function (world, actor, civilWarId) {
        const civilWar = civilWarOf(world, civilWarId);
        backSide(world, civilWar, actor.id, side, movementBackingKindOf(actor));
        return 'your followers join ' + sideNameOf(world, civilWar, side);
    };
    return action;
}
const CIVIL_WAR_MOVEMENT_ACTIONS = [
    movementBackingAction('rebels', 'Join the Rebels', 'Your followers in the country join those who rise: a militant movement sends fighters, a peaceful one aid and volunteers.'),
    movementBackingAction('government', 'Join the Government', 'Your followers in the country stand with the government: a militant movement sends fighters, a peaceful one aid and volunteers.'),
    {
        id: 'raise_rebellion', label: 'Raise a Rebellion', category: 'movement', targets: 'any_country',
        description: 'Call your followers to arms against a government of another creed. A civil war begins: your followers hold a fifth of the country, and the outcome is decided by arms and by who backs each side. If you win, your creed rules.',
        requirementText: function () { return 'At least 12% of the people your followers, unrest 50 or more, the government\'s legitimacy under 50, a government of another creed, no machine rule and no civil war there already.'; },
        cost: function () { return 50; },
        isAvailable: function (world, actor, countryId) { return isPlayerActor(world, actor) && canMovementRise(world, actor, world.countries[countryId]); },
        changes: function (world, actor, countryId) { return [note('A civil war begins in ' + displayName(world, countryId)), param(countryId, 'unrest', 10)]; },
        onSuccess: function (world, actor, countryId) { raiseMovementRebellion(world, actor.id, countryId); return 'the rising begins'; },
    },
];
const DISMANTLE_ACTION = {
    id: 'dismantle_banned', label: 'Dismantle the Banned Systems', category: 'domestic', targets: 'self',
    description: 'Destroy every system the AI Safety Treaty bans, yours and your laboratories\' at home, so that you may sign. The research is lost for good.',
    requirementText: function () { return 'You, or a laboratory at home, must hold a technology the treaty bans.'; },
    cost: function () { return 40; },
    isAvailable: function (world, actor) {
        if (!isPlayerActor(world, actor) || !world.countries[actor.id]) return false;
        return bannedTechsHeldBy(actor).length > 0 || Object.values(world.corporations).some(function (corporation) { return corporation.home === actor.id && bannedTechsHeldBy(corporation).length > 0; });
    },
    changes: function (world, actor) {
        const heldNames = bannedTechsHeldBy(actor).map(function (techId) { return TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId; });
        return [note(heldNames.length ? 'You lose: ' + heldNames.join(', ') : 'Your laboratories lose what the treaty bans'), param(actor.id, 'legitimacy', 2)];
    },
    onSuccess: function (world, actor) { dismantleBannedSystems(world, actor.id, 'by its own decision'); return 'the banned systems are destroyed'; },
};

const WAR_FIGHTING_ACTIONS = [
    operationAction('land', 'Throw your armies at the enemy line. For two seasons your strength on land doubles. If you take 5 points of the land front or more, your side\'s morale +4 and the enemy\'s −7; if you take none, yours −5. Your army loses 4%.'),
    operationAction('air', 'Fight for the sky. For two seasons your strength in the air doubles. Whoever holds 65% of the sky bombs the other: infrastructure −6 a year and morale −2 a year. Victory and failure count as for an offensive.'),
    operationAction('sea', 'Close the sea lanes. For three seasons your strength at sea is ×1.8. Whoever holds 65% of the sea blockades the other: its economy −4% a year and morale −2 a year. Victory and failure count as for an offensive.'),
    {
        id: 'call_allies', label: 'Call on Your Allies', category: 'military', targets: 'war',
        description: 'Ask your bloc, your clients and your friends to come in. Each answers on its own: it fights beside you, sends arms and money, or stays out. Once a year.',
        requirementText: function () { return 'You must be one of the two sides of the war, not have called this year, and have a bloc, a client or a friend outside the war.'; },
        cost: function () { return 30; },
        isAvailable: function (world, actor, warId) {
            const war = warById(world, warId);
            if (!war || !isPlayerActor(world, actor) || (war.attacker !== actor.id && war.defender !== actor.id)) return false;
            const lastCallTurn = (war.allyCallTurns || {})[actor.id];
            return (lastCallTurn === undefined || world.turn - lastCallTurn >= ALLY_CALL_REST_SEASONS) && allyCandidatesOf(world, war, actor.id).length > 0;
        },
        changes: function (world, actor, warId) {
            const war = warById(world, warId);
            if (!war) return [];
            return allyCandidatesOf(world, war, actor.id).map(function (candidate) {
                return note(displayName(world, candidate.countryId) + ' (' + candidate.tieText + '): fights ' + Math.round(100 * candidate.fightChance) + '%, sends arms ' + Math.round(100 * candidate.armsChance) + '%');
            });
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) { return callAllies(world, warById(world, warId), actor.id).join('; '); },
    },
    {
        id: 'separate_peace', label: 'Offer a Separate Peace', category: 'military', targets: 'any_country',
        description: 'Talk one ally of your enemy out of the war. If it accepts it leaves the war for good, and your enemy\'s morale falls (−8 if it fought, −3 if it only sent arms). If it refuses, your side\'s morale −2. Tired, losing or friendly states accept more readily.',
        requirementText: function () { return 'The country must be an ally of your enemy in a war you fight as one of its two sides; the war must be at least two seasons old and not a world war in its first year.'; },
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            if (!isPlayerActor(world, actor) || !world.countries[actor.id]) return false;
            const war = warAgainst(world, actor.id, countryId);
            if (!war || !canNegotiateIn(world, war) || war.attacker === countryId || war.defender === countryId) return false;
            return Boolean(peaceTermsOf(world, war, actor.id, countryId));
        },
        successChance: function (world, actor, countryId) {
            const war = warAgainst(world, actor.id, countryId);
            const terms = war ? peaceTermsOf(world, war, actor.id, countryId) : null;
            return terms ? terms.chance : 0;
        },
        changes: function (world, actor, countryId) {
            const war = warAgainst(world, actor.id, countryId);
            const terms = war ? peaceTermsOf(world, war, actor.id, countryId) : null;
            return terms ? [note(terms.text)] : [];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) { return makePeace(world, warAgainst(world, actor.id, countryId), actor.id, countryId); },
        onFailure: function (world, actor, countryId) { return refusePeace(world, warAgainst(world, actor.id, countryId), actor.id, countryId); },
    },
    {
        id: 'demand_terms', label: 'Demand Terms', category: 'military', targets: 'any_country',
        description: 'You are clearly winning: demand that the enemy accept defeat. If it does, the war ends and it pays you reparations for 5 years. If it refuses, your side\'s morale −2. The lower its morale, the likelier it gives in.',
        requirementText: function () { return 'The country must be your enemy in a war you fight as one of its two sides, and you must be clearly winning: your morale 20 or more above its, and its below 50.'; },
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            if (!isPlayerActor(world, actor) || !world.countries[actor.id]) return false;
            const war = warAgainst(world, actor.id, countryId);
            if (!war || !canNegotiateIn(world, war) || (war.attacker !== countryId && war.defender !== countryId)) return false;
            return Boolean(peaceTermsOf(world, war, actor.id, countryId));
        },
        successChance: function (world, actor, countryId) {
            const war = warAgainst(world, actor.id, countryId);
            const terms = war ? peaceTermsOf(world, war, actor.id, countryId) : null;
            return terms ? terms.chance : 0;
        },
        changes: function (world, actor, countryId) {
            const war = warAgainst(world, actor.id, countryId);
            const terms = war ? peaceTermsOf(world, war, actor.id, countryId) : null;
            return terms ? [note(terms.text)] : [];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) { return makePeace(world, warAgainst(world, actor.id, countryId), actor.id, countryId); },
        onFailure: function (world, actor, countryId) { return refusePeace(world, warAgainst(world, actor.id, countryId), actor.id, countryId); },
    },
    {
        id: 'rally_nation', label: 'Rally the Nation', category: 'military', targets: 'war',
        description: 'Speeches, parades, the names of the fallen read aloud. Your side\'s morale +6 and the pressure of defeat at home falls by a third; an autocracy\'s army regains some faith (+6 loyalty), a free country\'s governing side some votes (+1.5 points). Once a year.',
        requirementText: function () { return 'You must fight the war, and not have rallied the nation for it this year.'; },
        cost: function () { return 25; },
        isAvailable: function (world, actor, warId) {
            const war = warById(world, warId);
            if (!war || !isPlayerActor(world, actor) || !fightingSideOf(war, actor.id)) return false;
            const lastRallyTurn = (war.rallyTurns || {})[actor.id];
            return lastRallyTurn === undefined || world.turn - lastRallyTurn >= TURNS_PER_YEAR;
        },
        changes: function () { return [note('Your side\'s morale +' + RALLY_MORALE_GAIN)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) { return rallyNation(world, warById(world, warId), actor.id); },
    },
];

export const ACTIONS = {
    state: STATE_ACTIONS.concat(WAR_INTERVENTION_ACTIONS, WAR_FIGHTING_ACTIONS, CIVIL_WAR_STATE_ACTIONS, [DISMANTLE_ACTION]), corporation: CORPORATION_ACTIONS.concat(WAR_INTERVENTION_ACTIONS, CIVIL_WAR_CORPORATION_ACTIONS), nsa: NONSTATE_ACTIONS.concat(WAR_INTERVENTION_ACTIONS, CIVIL_WAR_MOVEMENT_ACTIONS),
};

// Human-readable requirements, shown to the player when an action is locked.
const REQUIREMENTS = {
    fund_research: 'an active research project',
    research_sprint: 'an active research project',
    retraining_program: 'unemployment above its natural rate',
    seize_total_control: 'surveillance ≥ 70, legitimacy ≥ 35, and ten years since you last changed your own system',
    democratic_opening: 'at least 30% of the people supporting democracy, and ten years since you last changed your own system',
    controlled_thaw: 'ten years since you last changed your own system',
    regulate_corporation: 'a corporation operating in your country',
    nationalize_corporation: 'a foreign corporation operating in your country',
    ban_movement: 'a movement with ≥ 2% followers in your country',
    espionage: 'a target holding a technology you can use',
    sanctions: 'a target outside your bloc that you are not already sanctioning',
    declare_war: 'peace for 5 years, a hostile target not at war, forces ≥ 1.2× its defence (incl. its bloc leader), fewer than 3 wars in the world',
    sue_for_peace: 'a war you are fighting, at least 2 years old, with your side’s morale at ' + PEACE_SEEKING_MORALE + ' or below',
    sponsor_coup: 'a minor state outside your bloc with legitimacy < 45, no more than twice your size',
    color_revolution: 'an autocracy with unrest > 40',
    export_controls: 'Advanced Semiconductor Design, an economy over $1T, and a rival target (relation < −0.25)',
    lobby_government: '≥ 0.5% market share in the country',
    fund_social_program: '≥ 0.5% market share in the country',
    media_campaign: 'internet openness > 0.3',
    acquire_rival: 'a smaller rival in a market where you hold ≥ 1%',
    ai_companions: 'Generative AI, and internet openness > 0.3',
    private_army: 'Autonomous Drones, Drone Swarms or Robotic Foundation Models',
    corporate_takeover: 'a private army, ≥ 2% market share, and a non-major state with legitimacy < 35',
    protest: '≥ 2% followers in the country',
    lobby: '≥ 3% followers in the country, or a democracy',
    media_outreach: 'internet openness > 0.2',
    sabotage: 'a militant movement',
    terror_attack: 'a movement with militancy ≥ 0.8',
    incite_revolution: 'unrest ≥ 55, ≥ 4% followers, and your ideology not in power there but backed by ≥ 15% of the people',
    acquire_tech: 'a technology you can use that at least two states already hold',
    cyber_operation: 'Cyberweapons, Mesh Network AGI or Dark Web AGI Cults',
    mercenary_contract: 'a mercenary group, and a non-democracy at war or in unrest',
    host_bases: 'a small democracy inside a bloc led by a democracy',
    people_power_example: 'legitimacy 60 or more',
    brinkmanship: 'military 30 or more',
    expeditionary_corps: 'a small autocracy of no more than your own weight, in trouble (unrest > 25 or at war), and military 10 or more',
    seek_sanctuary: '≥ 3% followers in a country that has not banned you',
    convert_ruler: '≥ 25% followers in a great power, or 30% in a smaller state',
    support_dissidents: 'an autocracy to work in',
    free_internet_corridor: 'an autocracy whose internet is not already open',
    liberation_intervention: 'peace for 5 years, an autocracy with legitimacy < 40 or unrest > 55, forces at least equal to its defence, fewer than 3 wars in the world',
    ai_dividend: 'AI adoption of 12% or more',
    security_pact: 'a smaller autocracy that is nervous (unrest > 25 or legitimacy < 55), not hostile to you and not already your client',
    infrastructure_loans: 'a non-major state, at most three times your size, that is not already your client (it may refuse: 85% inside your bloc, 70% unaligned, 35% in a rival bloc, less for elected governments)',
    sovereign_stack: 'surveillance 60 or more',
    revolving_door: '≥ 1.5% market share in the country',
    lobby_regulation: 'a market share in a country governed by people',
    bundle_ecosystem: 'a market where you hold 4% or more',
    license_frontier_model: 'at least 3 more technologies than the country has',
    great_gathering: 'a country where you hold 5% or more',
    endorsement: 'an elected government in a country where you hold 5% or more',
    general_strike: '≥ 6% followers in the country',
};
for (const actorType of Object.keys(ACTIONS)) {
    for (const action of ACTIONS[actorType]) action.requirement = REQUIREMENTS[action.id] || null;
}

const DOCTRINE_NAMES = {};
for (const doctrine of DOCTRINES) DOCTRINE_NAMES[doctrine.id] = doctrine.name;

export const ACTION_BY_ID = {};
for (const actorType of Object.keys(ACTIONS)) {
    for (const action of ACTIONS[actorType]) ACTION_BY_ID[actorType + ':' + action.id] = action;
}

export function findAction(actorType, actionId) {
    return ACTION_BY_ID[actorType + ':' + actionId] || null;
}

// ── Targets, costs, availability ───────────────────────────────────────────

export function targetsFor(world, actorId, action) {
    const actor = getActor(world, actorId);
    switch (action.targets) {
        case 'self': return [actorId];
        case 'foreign_country': return listCountries(world).filter(function (country) { return country.id !== actorId; }).map(function (country) { return country.id; });
        case 'any_country': return listCountries(world).map(function (country) { return country.id; });
        case 'own_corporation': return corporationsPresentIn(world, actorId).map(function (corporation) { return corporation.id; });
        case 'own_movement': return Object.keys(actor.followers).filter(function (nonStateId) {
            return (actor.followers[nonStateId] || 0) >= 0.02 && !world.nonStateActors[nonStateId].bannedIn[actorId];
        });
        case 'war': return world.wars.map(function (war) { return war.id; });
        case 'civil_war': return ensureCivilWars(world).map(function (civilWar) { return civilWar.id; });
        default: return [];
    }
}

// Acting on a large economy costs more than acting on a small one: from half the listed cost for the smallest
// countries to twice for the largest. A country with 3% of the world economy costs the listed price.
const SMALLEST_TARGET_COST_FACTOR = 0.5;
const LARGEST_TARGET_COST_FACTOR = 2;
export function targetSizeCostFactorOf(world, actorId, action, targetId) {
    if (action.targets !== 'foreign_country' && action.targets !== 'any_country') return 1;
    const target = world.countries[targetId];
    if (!target || targetId === actorId) return 1;
    return clamp(SMALLEST_TARGET_COST_FACTOR + 3 * Math.sqrt(target.gdp / worldGdpNow(world)), SMALLEST_TARGET_COST_FACTOR, LARGEST_TARGET_COST_FACTOR);
}

export function actionCost(world, actorId, action, targetId) {
    const actor = getActor(world, actorId);
    const usedThisTurn = (actor.actionsThisTurn && actor.actionsThisTurn[action.id]) || 0;
    return Math.round(action.cost(world, actor) * (1 + 0.75 * usedThisTurn) * doctrineCostFactor(world, actorId, action.id) * targetSizeCostFactorOf(world, actorId, action, targetId)
        * techCostFactorOf(actor, action.id));
}

export function isActionAvailable(world, actorId, action, targetId) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    if (world.status !== 'running') return false;
    if (actorType === 'state' && actor.ousted) return false;
    if (action.regimes && !action.regimes.includes(actor.regime)) return false;
    if (action.onlyActors && !action.onlyActors.includes(actorId)) return false;
    if (!doctrineAllowsAction(world, actorId, action)) return false;
    if (focusClosingNameOf(actor, action.id)) return false;
    if (!isActionOpenedFor(actor, action.id)) return false;
    if (action.policy && actor.policyChangesThisTurn && actor.policyChangesThisTurn[action.policy]) return false;
    if (action.isAvailable && !action.isAvailable(world, actor, targetId)) return false;
    // A member of the AI Safety Treaty may not race; it must withdraw first.
    if (RACING_ACTION_IDS.includes(action.id) && isTreatyMember(world, actorId)) return false;
    return true;
}

export function listAvailableActions(world, actorId) {
    return whileWorldIsRead(world, function () {
        const actorType = actorTypeOf(world, actorId);
        const options = [];
        for (const action of ACTIONS[actorType]) {
            for (const targetId of targetsFor(world, actorId, action)) {
                if (!isActionAvailable(world, actorId, action, targetId)) continue;
                options.push({ action: action, targetId: targetId, cost: actionCost(world, actorId, action, targetId) });
            }
        }
        return options;
    });
}

// Actions the actor cannot take right now, with the reason (for the player's interface).
export function listLockedActions(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    const locked = [];
    for (const action of ACTIONS[actorType]) {
        if (action.onlyActors && !action.onlyActors.includes(actorId)) continue;
        if (isTreatyActionOfTheOtherSide(world, actorId, action)) continue;
        const anyTarget = targetsFor(world, actorId, action).some(function (targetId) { return isActionAvailable(world, actorId, action, targetId); });
        if (anyTarget) continue;
        let reason = action.requirementText ? action.requirementText(world, actor) : action.requirement || 'not possible right now';
        if (action.regimes && !action.regimes.includes(actor.regime)) reason = 'only for ' + action.regimes.join(' / ') + ' governments';
        else if (!isActionOpenedFor(actor, action.id) && !action.requirementText) reason = techOpenerText(action.id);
        else if (focusClosingNameOf(actor, action.id)) reason = 'closed for good by your focus “' + focusClosingNameOf(actor, action.id) + '”';
        else if (!doctrineAllowsAction(world, actorId, action)) reason = 'the doctrine “' + action.doctrines.map(function (doctrineId) { return DOCTRINE_NAMES[doctrineId]; }).join('” or “') + '”';
        else if (action.policy && actor.policyChangesThisTurn && actor.policyChangesThisTurn[action.policy]) reason = 'this policy already changed this season';
        else if (RACING_ACTION_IDS.includes(action.id) && isTreatyMember(world, actorId)) reason = 'Not while you are a member of the AI Safety Treaty: withdraw first';
        locked.push({ action: action, reason: reason });
    }
    return locked;
}

// ── The AI Safety Treaty (treaty.js) ─────────────────────────────────────
// Racing ahead: a member of the treaty may not take these; it must withdraw first.
export const RACING_ACTION_IDS = ['accelerate_ai', 'ai_megaproject', 'research_sprint', 'open_source_release'];
const TREATY_SIGNING_ACTION_IDS = ['ai_safety_treaty', 'safety_pledge'];
// Signing and withdrawing take turns in one place: a member is not shown the locked signing, nor an outsider the withdrawal.
function isTreatyActionOfTheOtherSide(world, actorId, action) {
    const isMember = isTreatyMember(world, actorId);
    return (isMember && TREATY_SIGNING_ACTION_IDS.includes(action.id)) || (!isMember && action.id === 'withdraw_from_treaty');
}

// ── Applying changes ────────────────────────────────────────────────────────

export function applyChanges(world, actorId, changes) {
    for (const change of changes) {
        switch (change.kind) {
            case 'param': changeCountryParameter(world, change.countryId, change.key, change.key === 'gdp' ? { multiply: 1 + change.delta } : { add: change.delta }); break;
            case 'politics': shiftPolitics(world, change.countryId, change.key, change.delta); break;
            case 'followers': changeFollowers(world, change.countryId, change.key, change.delta); break;
            case 'world': changeWorldParameter(world, change.key, { add: change.delta }); break;
            case 'share': {
                const corporation = world.corporations[change.key];
                corporation.shares[change.countryId] = clamp((corporation.shares[change.countryId] || 0) + change.delta, 0, MAXIMUM_MARKET_SHARE);
                break;
            }
            case 'bannedCorporation': world.corporations[change.key].bannedIn[change.countryId] = true; break;
            case 'bannedNonState': world.nonStateActors[change.key].bannedIn[change.countryId] = true; break;
            case 'softPower': {
                const recipients = change.toId === 'all' ? listCountries(world).map(function (country) { return country.id; }) : [change.toId];
                for (const recipientId of recipients) {
                    if (recipientId === change.fromId || !world.softPower[change.fromId]) continue;
                    world.softPower[change.fromId][recipientId] = clamp((world.softPower[change.fromId][recipientId] || 0) + change.delta, 0, 100);
                }
                break;
            }
            case 'research': {
                const researcher = getActor(world, change.actorId);
                if (researcher && researcher.research) researcher.research.progress = Math.max(0, researcher.research.progress + change.delta);
                break;
            }
            case 'sanction': world.countries[change.toId].sanctions[change.fromId] = change.delta; break;
            case 'researchPenalty': {
                const penalized = getActor(world, change.actorId);
                // A research penalty lasts a year.
                if (penalized) {
                    penalized.researchPenalty = Math.min(0.6, (penalized.researchPenalty || 0) + change.delta);
                    penalized.researchPenaltyEndTurn = world.turn + TURNS_PER_YEAR;
                }
                break;
            }
            case 'blocPull': {
                const target = world.countries[change.toId];
                const pull = (world.softPower[change.fromId][change.toId] || 0) / 100 + relationBetweenStates(world, change.fromId, change.toId) * 0.3;
                if (relationBetweenStates(world, change.fromId, change.toId) > -0.1 && nextRandom(world) < clamp(pull * 0.35, 0, 0.4)) {
                    target.bloc = change.fromId;
                    addLogEntry(world, { kind: 'diplomacy', actorId: change.fromId, targetId: change.toId, importance: 2, text: displayName(world, change.toId) + ' joins the ' + displayName(world, change.fromId) + ' bloc' });
                }
                break;
            }
            case 'privateArmy': world.corporations[actorId].privateArmy += change.delta; break;
            case 'dependence': {
                const target = world.countries[change.toId];
                target.dependence = target.dependence || {};
                target.dependence[change.fromId] = clamp((target.dependence[change.fromId] || 0) + change.delta * dependenceFactorOf(world, change.fromId), 0, CLIENT_DEPENDENCE);
                if (target.dependence[change.fromId] >= CLIENT_DEPENDENCE && target.patron !== change.fromId && target.type !== 'major') {
                    makeClient(world, change.fromId, change.toId, 'debts and advisers bind it to');
                }
                break;
            }
            case 'influence': {
                const corporation = world.corporations[change.key];
                const country = world.countries[change.countryId];
                // A large company buys a small government more easily than a small company a large one.
                const gainFactor = change.delta > 0 ? influenceGainFactorOf(world, corporation, country) : 1;
                const levels = addCorporateInfluence(corporation, country, change.delta, influenceFactorOf(world, change.key) * gainFactor);
                if (levels.before < CAPTURE_INFLUENCE && levels.after >= CAPTURE_INFLUENCE) {
                    addLogEntry(world, { kind: 'diplomacy', actorId: change.key, targetId: change.countryId, importance: captureNewsImportanceOf(world, change.key, change.countryId), text: 'CAPTURED: the government of ' + displayName(world, change.countryId) + ' now answers to ' + displayName(world, change.key) });
                }
                break;
            }
            case 'allCorporationsShare':
                for (const corporation of Object.values(world.corporations)) {
                    if (corporation.bannedIn[change.countryId]) continue;
                    corporation.shares[change.countryId] = clamp((corporation.shares[change.countryId] || 0) + change.delta, 0, MAXIMUM_MARKET_SHARE);
                }
                break;
            case 'treatyJoin': joinTreaty(world, change.actorId); break;
            case 'treatyWithdraw': withdrawFromTreaty(world, change.actorId, 'by its own decision'); break;
            case 'chokepoint': world.countries[actorId].chokepoint = (world.countries[actorId].chokepoint || 0) + change.delta; break;
            case 'programStage': world.nonStateActors[actorId].programStage = (world.nonStateActors[actorId].programStage || 0) + change.delta; break;
            case 'powerPoints': { const receiver = getActor(world, change.actorId); if (receiver) receiver.powerPoints += change.delta; break; }
            case 'repressionDebt': world.countries[change.countryId].repressionDebt = (world.countries[change.countryId].repressionDebt || 0) + change.delta; break;
            case 'allCountries':
                for (const country of listCountries(world)) changeCountryParameter(world, country.id, change.key, { add: change.delta });
                break;
            default: break;
        }
    }
}

// A market saturates: every further corporation acting on the same country this turn moves it less.
export function corporateSaturation(world, countryId) {
    const country = world.countries[countryId];
    return country ? 1 / (1 + 0.4 * (country.corporateActionsThisTurn || 0)) : 1;
}

function saturateCorporateChanges(world, actorType, targetId, changes) {
    const country = world.countries[targetId];
    if (actorType !== 'corporation' || !country) return changes;
    const factor = corporateSaturation(world, targetId);
    country.corporateActionsThisTurn = (country.corporateActionsThisTurn || 0) + 1;
    return changes.map(function (change) {
        return change.kind === 'param' && change.countryId === targetId ? Object.assign({}, change, { delta: change.delta * factor }) : change;
    });
}

// Executes an action for an actor. Returns { ok, success, text } — ok=false when not allowed.
// options (for what a focus does by itself): costShare, the share of the cost paid (0: free); sureSuccess: it cannot fail.
export function performAction(world, actorId, actionId, targetId, options) {
    const performOptions = options || {};
    const actorType = actorTypeOf(world, actorId);
    const action = findAction(actorType, actionId);
    const actor = getActor(world, actorId);
    if (!action) return { ok: false, text: 'unknown action ' + actionId };
    const resolvedTarget = action.targets === 'self' ? actorId : targetId;
    if (!targetsFor(world, actorId, action).some(function (candidate) { return String(candidate) === String(resolvedTarget); })) {
        return { ok: false, text: 'invalid target' };
    }
    const typedTarget = action.targets === 'war' || action.targets === 'civil_war' ? Number(resolvedTarget) : resolvedTarget;
    if (!isActionAvailable(world, actorId, action, typedTarget)) return { ok: false, text: 'not available' };
    const fullCost = actionCost(world, actorId, action, targetId);
    const cost = typeof performOptions.costShare === 'number' ? Math.round(fullCost * performOptions.costShare) : fullCost;
    if (actor.powerPoints < cost) return { ok: false, text: 'not enough power points' };

    // Feedback is recorded for what the player does and for what is done to the player.
    const playerId = world.player ? world.player.id : null;
    const byPlayer = playerId === actorId;
    const onPlayer = Boolean(playerId) && !byPlayer && (String(typedTarget) === playerId || (world.player.type === 'corporation' && getActor(world, playerId).home === String(typedTarget)));
    const stateBefore = byPlayer || onPlayer ? captureState(world) : null;
    const objectiveBefore = byPlayer ? evaluateObjective(world, actorId) : null;

    actor.powerPoints -= cost;
    actor.actionsThisTurn = actor.actionsThisTurn || {};
    actor.actionsThisTurn[action.id] = (actor.actionsThisTurn[action.id] || 0) + 1;
    if (action.policy) {
        actor.policyChangesThisTurn = actor.policyChangesThisTurn || {};
        actor.policyChangesThisTurn[action.policy] = true;
    }

    const chance = performOptions.sureSuccess ? 1 : actionSuccessChance(world, actorId, action, typedTarget);
    const success = performOptions.sureSuccess ? true : nextRandom(world) < chance;
    const expectedChanges = success && action.applyExpectedChanges !== false ? expectedChangesOf(world, actorId, action, typedTarget) : null;
    rememberUse(world, actor, action, typedTarget);
    let detail = '';
    if (success) {
        if (expectedChanges) applyChanges(world, actorId, saturateCorporateChanges(world, actorType, typedTarget, expectedChanges));
        if (action.onSuccess) detail = action.onSuccess(world, actor, typedTarget) || '';
    } else if (action.onFailure) {
        detail = action.onFailure(world, actor, typedTarget) || '';
    }

    const targetLabel = action.targets === 'self' ? '' : action.targets === 'war' ? ' (war #' + typedTarget + ')' : action.targets === 'civil_war' ? ' (civil war #' + typedTarget + ')' : ' → ' + displayName(world, String(typedTarget));
    const text = displayName(world, actorId) + ': ' + action.label + targetLabel + (success ? '' : ' — failed') + (detail ? ' (' + detail + ')' : '');
    if (success && actorType === 'state') {
        feedFaction(world, actorId, action.id);
        if (CONTRIBUTION_POINTS[action.id]) addContribution(world, actorId, CONTRIBUTION_POINTS[action.id]);
        if (action.category === 'military' || action.category === 'covert' || action.id === 'sanctions') actor.lastHostileTurn = world.turn;
    }
    world.stats.actions.push({ turn: world.turn, actorId: actorId, actionId: action.id, targetId: typedTarget, success: success, cost: cost });
    const logEntry = { kind: 'action', actorId: actorId, targetId: typedTarget, actionId: action.id, success: success, importance: 0, text: text };
    const result = { ok: true, success: success, text: text, cost: cost, chance: chance, label: action.label, detail: detail, changes: [], milestones: [] };
    if (stateBefore) {
        if (action.regimes && actorType === 'state') dropUnfitDoctrine(world, actorId);
        if (byPlayer) result.milestones = updateMilestones(world, actorId);
        result.changes = diffStates(world, stateBefore, captureState(world));
        logEntry.changeLines = result.changes.filter(function (change) { return change.tone !== 'neutral' || change.subjectId === playerId; })
            .slice(0, 6).map(function (change) { return change.name + ' ' + change.text; });
        if (byPlayer) {
            const objectiveAfter = evaluateObjective(world, actorId);
            result.objectiveProgressBefore = objectiveBefore ? objectiveBefore.progress : 0;
            result.objectiveProgressAfter = objectiveAfter ? objectiveAfter.progress : 0;
        }
    }
    addLogEntry(world, logEntry);
    if (byPlayer) checkVictory(world);
    return result;
}

// The country an action is aimed at, whose technologies may defend it; null for actions on oneself, a corporation, a movement or a war.
function countryTargetOf(world, action, targetId) {
    return action.targets === 'foreign_country' || action.targets === 'any_country' ? world.countries[targetId] || null : null;
}

// Success chance of an action, the actor's doctrine and technologies, and the target's technologies, included.
export function actionSuccessChance(world, actorId, action, targetId) {
    if (!action.successChance) return 1;
    const actor = getActor(world, actorId);
    return clamp(action.successChance(world, actor, targetId) + doctrineChanceBonus(world, actorId, action.id) + leverageOf(world, actorId, action, targetId).chanceBonus
        + techChanceBonusOf(actor, countryTargetOf(world, action, targetId), action.id), 0.02, 0.95);
}

// The changes an action is expected to make if it succeeds, scaled by the actor's doctrine.
const SCALED_CHANGE_KINDS = ['param', 'politics', 'followers', 'world', 'share', 'softPower', 'research', 'dependence', 'influence'];
export function expectedChangesOf(world, actorId, action, targetId) {
    return whileWorldIsRead(world, function () { return expectedChangesWhileWorldIsRead(world, actorId, action, targetId); });
}
function expectedChangesWhileWorldIsRead(world, actorId, action, targetId) {
    const changes = action.changes(world, getActor(world, actorId), targetId) || [];
    // Doctrine, the interest group that carries the action out, and — for movements — the crisis of the hour.
    let effectFactor = doctrineEffectFactor(world, actorId, action.id) * factionEffectFactor(world, actorId, action.id);
    if (world.nonStateActors[actorId] && world.countries[targetId] && action.category !== 'technology') effectFactor *= crisisWindowFactor(world, targetId);
    effectFactor *= repetitionFactorOf(world, actorId, action, targetId);
    // What the actor's technologies add, and what the target's take away.
    effectFactor *= techEffectFactorOf(getActor(world, actorId), countryTargetOf(world, action, targetId), action.id);
    const leverageEffectFactor = leverageOf(world, actorId, action, targetId).effectFactor;
    return changes.map(function (change) {
        if (!SCALED_CHANGE_KINDS.includes(change.kind)) return change;
        let changeFactor = effectFactor;
        const subjectId = change.kind === 'dependence' ? change.fromId : change.countryId;
        const subject = world.countries[subjectId];
        const isSizeSensitive = subject && (SIZE_SENSITIVE_KINDS.includes(change.kind) || (change.kind === 'param' && SIZE_SENSITIVE_PARAMETERS.includes(change.key)));
        if (isSizeSensitive) {
            changeFactor *= sizeFactorOf(world, subject);
            if (subjectId === targetId) changeFactor *= leverageEffectFactor;
        }
        return changeFactor === 1 ? change : Object.assign({}, change, { delta: change.delta * changeFactor });
    });
}
