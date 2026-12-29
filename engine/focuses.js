// Focuses: the course of one particular player, drawn as a tree. A focus answers a problem that this country,
// company or movement really has, takes a few seasons, and leaves something lasting behind. Some focuses close
// each other for good: choosing is the point. The trees themselves are in focusTrees.js.
//
// Every player has two trees, and one focus under way at a time, from either of them: each time a focus ends, the
// player chooses between its own course and what it does about the machines.
//   'course'    the tree written for this one country, company or movement (focusTrees.js)
//   'aiPolicy'  what it does about AI itself, the same questions for every player of its kind (focusTreesAiPolicy.js)
//
//   actor.focus = { currentId, seasonsDone, completed: { focusId: turn }, modifiers: { ... },
//                   aiPolicy: { currentId, seasonsDone, completed } }
// The first three fields are the course; what both trees leave behind is kept together in modifiers.
//
// A player who has a tree does not pick a doctrine at the start: a focus of the tree's third row adopts one.
//
// A focus can wait for the world (conditionOf): a technology of one's own (requiresAnyTech), a technology anybody
// holds (requiresWorldTech), and opensAt = { moment, year }: the Upheaval, the Threshold, the Reckoning or two years
// into it, or that year, whichever comes first. The late rows of both trees are opened this way, so that a world held
// back still reaches them.
import { getActor, actorTypeOf, clamp, addLogEntry, listCountries, listActors, seasonalFactor, normalizeMarketShares, capFollowerTotal, displayName, TURNS_PER_YEAR } from './world.js';
import { TECH_BY_ID } from './techMechanics.js';
import { ageOf, AGES } from './history.js';
import { AI_POLICY_TREES } from './focusTreesAiPolicy.js';
import { COUNTRY_PARAMETER_BOUNDS, WORLD_PARAMETER_BOUNDS } from './schema.js';
import { researchOutputOf } from './research.js';
import { DOCTRINE_BY_ID } from './doctrines.js';
import { ACTIONS, findAction, performAction } from './actions.js';
import { FOCUS_TREES } from './focusTrees.js';

export { FOCUS_TREES, AI_POLICY_TREES };

export const FOCUS_TRACK_IDS = ['course', 'aiPolicy'];
export const FOCUS_TRACK_NAMES = { course: 'YOUR COURSE', aiPolicy: 'AI POLICY' };

// ── How each effect is named to the player ──────────────────────────────────
// One-time changes to a country. scale: what the stored number is multiplied by to be shown; lowerIsBetter: tone.
const COUNTRY_CHANGE_LABELS = {
    legitimacy:          { label: 'Legitimacy', scale: 1, unit: '' },
    unrest:              { label: 'Unrest', scale: 1, unit: '', lowerIsBetter: true },
    tradition:           { label: 'Tradition', scale: 1, unit: '' },
    infrastructure:      { label: 'Infrastructure', scale: 1, unit: '' },
    surveillance:        { label: 'Surveillance', scale: 1, unit: '' },
    welfare:             { label: 'Welfare', scale: 100, unit: ' points' },
    internetOpenness:    { label: 'Internet openness', scale: 100, unit: ' points' },
    aiPolicy:            { label: 'AI policy (toward deregulation)', scale: 100, unit: ' points' },
    aiAdoption:          { label: 'AI adoption', scale: 100, unit: ' points' },
    inequality:          { label: 'Inequality', scale: 100, unit: ' points', lowerIsBetter: true },
    naturalUnemployment: { label: 'Lasting unemployment', scale: 100, unit: ' points', lowerIsBetter: true },
};
const WORLD_CHANGE_LABELS = {
    globalTension: { label: 'World tension', lowerIsBetter: true },
    aiRisk:        { label: 'World AI risk', lowerIsBetter: true },
};
// Factors that stay for good. higherIsBetter: tone; text: how the change is put.
const LASTING_FACTOR_LABELS = {
    research:     { label: 'Research output', higherIsBetter: true, stateOnly: false },
    aiGrowth:     { label: 'Growth of the economy from AI', higherIsBetter: true, stateOnly: true },
    takeoverRisk: { label: 'Risk of a machine takeover of your country', higherIsBetter: false, stateOnly: true },
    alienation:   { label: 'Alienation of your people tends', higherIsBetter: false, stateOnly: true },
    riskCarried:  { label: 'AI risk carried by your own systems', higherIsBetter: false, stateOnly: false },
};
const SEASONAL_CHANGE_LABELS = {
    legitimacy: { label: 'Legitimacy' },
    unrest:     { label: 'Unrest', lowerIsBetter: true },
    tradition:  { label: 'Tradition' },
};

const ACTION_LABEL_BY_ID = {};
for (const actorType of Object.keys(ACTIONS)) for (const action of ACTIONS[actorType]) ACTION_LABEL_BY_ID[action.id] = action.label;

function signedText(value, decimals) {
    const rounded = decimals ? value.toFixed(decimals) : String(Math.round(value));
    return (value > 0 ? '+' : '') + rounded.replace('-', '−');
}
function percentText(fraction) { return Math.round(100 * Math.abs(fraction)) + '%'; }
// A number shown without trailing zeros: 4, 0.5, 0.25.
function plainNumber(value) { return String(Math.round(value * 100) / 100); }

// ── Lookup ──────────────────────────────────────────────────────────────────

// The tree of an actor who is playing with one, or null.
export function focusTreeOf(world, actorId) {
    const actor = getActor(world, actorId);
    return actor && actor.focus ? FOCUS_TREES[actorId] || null : null;
}

export function hasFocusTree(actorId) { return Boolean(FOCUS_TREES[actorId]); }

function findFocus(tree, focusId) {
    return tree.focuses.find(function (focus) { return focus.id === focusId; }) || null;
}

// The tree of one track for an actor who is playing with focuses, or null.
export function focusTrackTreeOf(world, actorId, trackId) {
    if (!focusTreeOf(world, actorId)) return null;
    return trackId === 'aiPolicy' ? AI_POLICY_TREES[actorTypeOf(world, actorId)] || null : FOCUS_TREES[actorId];
}

// Where the actor stands in one track: { currentId, seasonsDone, completed }. A game saved before the second
// tree existed gets an empty one.
function trackStateOf(actor, trackId) {
    if (trackId !== 'aiPolicy') return actor.focus;
    if (!actor.focus.aiPolicy) actor.focus.aiPolicy = { currentId: null, seasonsDone: 0, completed: {} };
    return actor.focus.aiPolicy;
}

// A focus of either tree of the actor, with the track it belongs to: { focus, trackId } or null.
export function findFocusOf(world, actorId, focusId) {
    for (const trackId of FOCUS_TRACK_IDS) {
        const tree = focusTrackTreeOf(world, actorId, trackId);
        const focus = tree ? findFocus(tree, focusId) : null;
        if (focus) return { focus: focus, trackId: trackId };
    }
    return null;
}

function newModifiers() {
    return {
        costFactors: {}, effectFactors: {}, chanceBonuses: {}, unlockedActionIds: [], growthPerYear: 0, militaryGrowthPerYear: 0, perSeason: {}, lastingFactors: {},
        closedActions: {}, steadyActionIds: [], yearlyActions: [],
    };
}

// ── Focuses that change what the player can do ──
// unlocks: actions the focus opens (even those of another doctrine). closes: actions it closes for good.
// atOnce: [{ actionId, targetId }] done at completion, free and sure to work, if possible then.
// everyYear: [{ actionId, targetId, costShare }] done by itself once a year from then on, at that share of its cost,
// while it is possible and paid for. steadyActions: actions that no longer weaken with repeated use (repetitionFactorOf in actions.js).
const COST_SHARE_WORDS = { 0: 'free', 0.5: 'at half its cost', 1: 'at its full cost' };
function costShareText(costShare) {
    return COST_SHARE_WORDS[costShare] !== undefined ? COST_SHARE_WORDS[costShare] : 'at ' + Math.round(100 * costShare) + '% of its cost';
}
// The actions of a doctrine: those it makes cheaper or stronger, and its own.
function doctrineActionIdsOf(doctrineId) {
    const doctrine = DOCTRINE_BY_ID[doctrineId];
    if (!doctrine) return [];
    const actionIds = Object.keys(doctrine.costFactors || {}).concat(Object.keys(doctrine.effectFactors || {}), Object.keys(doctrine.chanceBonuses || {}));
    for (const actorType of Object.keys(ACTIONS)) {
        for (const action of ACTIONS[actorType]) if (action.doctrines && action.doctrines.includes(doctrineId)) actionIds.push(action.id);
    }
    return actionIds.filter(function (actionId, index) { return actionIds.indexOf(actionId) === index && ACTION_LABEL_BY_ID[actionId]; });
}
function playerDoctrineIdOf(world) {
    const player = world && world.player ? getActor(world, world.player.id) : null;
    return player && player.doctrine ? player.doctrine : null;
}
function actionStepText(world, step) {
    const targetText = step.targetId ? ' → ' + (world ? displayName(world, step.targetId) : step.targetId) : '';
    return (ACTION_LABEL_BY_ID[step.actionId] || step.actionId) + targetText;
}

// Gives the actor a tree to walk. Called when a game starts for a player who has one.
export function beginFocusTree(world, actorId) {
    const actor = getActor(world, actorId);
    if (!actor || !FOCUS_TREES[actorId]) return false;
    actor.focus = { currentId: null, seasonsDone: 0, completed: {}, modifiers: newModifiers(), aiPolicy: { currentId: null, seasonsDone: 0, completed: {} } };
    return true;
}

// ── What a focus does, as lines for the player ──────────────────────────────
// [{ text, tone }] with tone 'good', 'bad' or 'neutral'. Written from the same numbers the engine applies.
export function focusEffectLines(focus, world) {
    const lines = [];
    function add(text, isGood) { lines.push({ text: text, tone: isGood === null ? 'neutral' : isGood ? 'good' : 'bad' }); }
    // What the focus changes in play comes first: the actions it opens, closes and does; then the numbers.
    for (const actionId of focus.unlocks || []) add('Opens the action “' + ACTION_LABEL_BY_ID[actionId] + '”', true);
    for (const step of focus.atOnce || []) add('At once, free and certain: ' + actionStepText(world, step) + ' (if possible then)', true);
    for (const step of focus.everyYear || []) add('Every year, by itself: ' + actionStepText(world, step) + ', ' + costShareText(step.costShare), (step.costShare || 0) < 1 ? true : null);
    for (const actionId of focus.steadyActions || []) add('“' + ACTION_LABEL_BY_ID[actionId] + '” no longer weakens with repeated use', true);
    if (focus.steadyDoctrineActions) {
        const doctrineId = playerDoctrineIdOf(world);
        const actionNames = doctrineId ? doctrineActionIdsOf(doctrineId).map(function (actionId) { return ACTION_LABEL_BY_ID[actionId]; }) : [];
        add('The actions of your direction no longer weaken with repeated use' + (actionNames.length ? ': ' + actionNames.join(', ') : ''), true);
    }
    for (const actionId of focus.closes || []) add('Closes “' + ACTION_LABEL_BY_ID[actionId] + '” to you for good', false);
    const now = focus.now || {};
    for (const key of Object.keys(now)) {
        const amount = now[key];
        if (COUNTRY_CHANGE_LABELS[key]) {
            const entry = COUNTRY_CHANGE_LABELS[key];
            add(entry.label + ' ' + signedText(amount * entry.scale, Math.abs(amount * entry.scale) < 1 ? 1 : 0) + entry.unit, entry.lowerIsBetter ? amount < 0 : amount > 0);
        } else if (WORLD_CHANGE_LABELS[key]) {
            // The world drifts back toward what its machines and wars make of it: a change of this kind fades.
            add(WORLD_CHANGE_LABELS[key].label + ' ' + signedText(amount) + ', for about two years', amount < 0);
        } else if (key === 'militaryFactor') add('Army ' + (amount >= 1 ? '+' : '−') + percentText(amount - 1) + ' at once', amount >= 1);
        else if (key === 'powerPoints') add(signedText(amount) + ' power points', amount > 0);
        else if (key === 'researchSeasons') add('Research: ' + plainNumber(amount) + ' seasons of work added to your project', true);
        else if (key === 'marketShareFactor') add('Market share ' + (amount >= 1 ? '+' : '−') + percentText(amount - 1) + ' in every market you are in', amount >= 1);
        else if (key === 'followersFactor') add('Followers ' + (amount >= 1 ? '+' : '−') + percentText(amount - 1) + ' in every country', amount >= 1);
    }
    const perSeason = focus.perSeason || {};
    for (const key of Object.keys(perSeason)) {
        const entry = SEASONAL_CHANGE_LABELS[key];
        add(entry.label + ' ' + signedText(perSeason[key], 1) + ' every season, for good', entry.lowerIsBetter ? perSeason[key] < 0 : perSeason[key] > 0);
    }
    if (focus.growthPerYear) add('Economy ' + signedText(100 * focus.growthPerYear, 1) + '% a year, for good', focus.growthPerYear > 0);
    if (focus.militaryGrowthPerYear) add('Army ' + signedText(100 * focus.militaryGrowthPerYear, 0) + '% a year, for good', focus.militaryGrowthPerYear > 0);
    if (focus.incomeBonus) add('Power points every season ' + signedText(100 * focus.incomeBonus, 0) + '%, for good', focus.incomeBonus > 0);
    const lastingFactors = focus.lastingFactors || {};
    for (const factorName of Object.keys(lastingFactors)) {
        const entry = LASTING_FACTOR_LABELS[factorName];
        const factor = lastingFactors[factorName];
        add(entry.label + ' ' + (factor >= 1 ? '+' : '−') + percentText(factor - 1) + ', for good', entry.higherIsBetter ? factor >= 1 : factor < 1);
    }
    const costFactors = focus.costFactors || {};
    for (const actionId of Object.keys(costFactors)) {
        add(ACTION_LABEL_BY_ID[actionId] + ' costs ' + percentText(costFactors[actionId] - 1) + (costFactors[actionId] < 1 ? ' less' : ' more'), costFactors[actionId] < 1);
    }
    const effectFactors = focus.effectFactors || {};
    for (const actionId of Object.keys(effectFactors)) {
        add(ACTION_LABEL_BY_ID[actionId] + ' works ' + percentText(effectFactors[actionId] - 1) + (effectFactors[actionId] > 1 ? ' better' : ' worse'), effectFactors[actionId] > 1);
    }
    const chanceBonuses = focus.chanceBonuses || {};
    for (const actionId of Object.keys(chanceBonuses)) {
        add(ACTION_LABEL_BY_ID[actionId] + ': chance of success ' + signedText(100 * chanceBonuses[actionId]) + ' points', chanceBonuses[actionId] > 0);
    }
    if (focus.doctrine) add('Adopts the doctrine “' + DOCTRINE_BY_ID[focus.doctrine].name + '”: ' + DOCTRINE_BY_ID[focus.doctrine].description, null);
    if (focus.renewable) {
        const onceOnlyText = firstCampaignOnlyText(focus);
        add((focus.campaign ? 'Can be fought again after this one' : 'A standing campaign: once complete, it can be fought again')
            + ', for ' + RENEWAL_SEASONS + ' seasons, at ' + Math.round(100 * (RENEWAL_COST_GROWTH - 1)) + '% more each time, leaving '
            + Math.round(100 * renewalEffectShareOf(focus)) + '% of the last lasting effect'
            + renewalIncomeTotalText(focus)
            + (onceOnlyText && !focus.campaign ? '; ' + onceOnlyText + ' come with the first campaign only' : ''), null);
    }
    return lines;
}

// ── Status ──────────────────────────────────────────────────────────────────

// The moments of the world a focus can wait for (opensAt.moment). afterReckoning: this many seasons after the first
// machine state.
const SEASONS_AFTER_RECKONING = 8;
export const FOCUS_MOMENTS = {
    upheaval:       { name: 'the Upheaval', shortName: 'the Upheaval' },
    threshold:      { name: 'the Threshold, when somebody builds a machine that improves itself', shortName: 'the Threshold' },
    reckoning:      { name: 'the Reckoning, when the first state answers to its machines', shortName: 'the Reckoning' },
    afterReckoning: { name: 'two years into the Reckoning', shortName: 'two years into the Reckoning' },
};

function momentHasCome(world, momentId) {
    const ageId = ageOf(world).id;
    const firstMachineTurn = world.machines && world.machines.firstTurn ? world.machines.firstTurn : 0;
    if (momentId === 'upheaval') return ageId !== 'boom';
    if (momentId === 'threshold') return Boolean(world.thresholdTurn) || ageId === 'reckoning';
    if (momentId === 'reckoning') return Boolean(firstMachineTurn);
    if (momentId === 'afterReckoning') return Boolean(firstMachineTurn) && world.turn >= firstMachineTurn + SEASONS_AFTER_RECKONING;
    return false;
}

function isTechHeldInWorld(world, techId) {
    return listActors(world).some(function (actor) { return (actor.techs || []).includes(techId); });
}

function techNamesText(techIds) {
    return techIds.map(function (techId) { return '“' + TECH_BY_ID[techId].name + '”'; }).join(' or ');
}

// What a gated focus waits for, in a few words for the box in the tree ("the Threshold, or 2042"), or '' when it
// waits for nothing of the world.
export function focusWaitText(focus) {
    const parts = [];
    if (focus.requiresAnyTech) parts.push('a technology');
    if (focus.requiresWorldTech) parts.push('a technology in the world');
    if (focus.opensAt && focus.opensAt.moment) parts.push(FOCUS_MOMENTS[focus.opensAt.moment].shortName);
    if (focus.requiresAge) parts.push(AGES[focus.requiresAge].name);
    if (focus.requiresThreshold) parts.push('the Threshold');
    if (focus.opensAt && focus.opensAt.year) parts.push(String(focus.opensAt.year));
    return parts.join(', or ');
}

// Whether the focus asks for something of the world beyond other focuses, and whether that holds now.
// A gate may name several things (a technology of one's own, a technology anyone holds, a moment of the world, a
// year); it opens with whichever comes first.
function conditionOf(world, actorId, focus) {
    const isGated = focus.requiresAnyTech || focus.requiresWorldTech || focus.opensAt;
    if (isGated) {
        const actor = getActor(world, actorId);
        const alternatives = [];
        if (focus.requiresAnyTech) {
            alternatives.push({
                met: focus.requiresAnyTech.some(function (techId) { return actor.techs.includes(techId); }),
                text: 'the technology ' + techNamesText(focus.requiresAnyTech) + ' (research it on the TECH board)',
            });
        }
        if (focus.requiresWorldTech) {
            alternatives.push({
                met: focus.requiresWorldTech.some(function (techId) { return isTechHeldInWorld(world, techId); }),
                text: 'somebody in the world to have the technology ' + techNamesText(focus.requiresWorldTech),
            });
        }
        if (focus.opensAt && focus.opensAt.moment) {
            alternatives.push({ met: momentHasCome(world, focus.opensAt.moment), text: FOCUS_MOMENTS[focus.opensAt.moment].name });
        }
        if (focus.opensAt && focus.opensAt.year) {
            alternatives.push({ met: world.year >= focus.opensAt.year, text: focus.opensAt.year + ' at the latest' });
        }
        const texts = alternatives.map(function (alternative) { return alternative.text; });
        return {
            met: alternatives.some(function (alternative) { return alternative.met; }),
            text: texts.join(', or '),
        };
    }
    if (focus.requiresAge) {
        const ageId = ageOf(world).id;
        return { met: ageId === focus.requiresAge || ageId === 'reckoning', text: 'the world to enter the age of ' + AGES[focus.requiresAge].name };
    }
    if (focus.requiresThreshold) {
        return {
            met: Boolean(world.thresholdTurn) || ageOf(world).id === 'reckoning',
            text: 'the Threshold: somebody in the world builds a machine that improves itself',
        };
    }
    return { met: true, text: '' };
}

// ── Standing campaigns ──
// The answers of the last rows (renewable: true) are standing campaigns. Once complete, an answer can be fought
// again, as often as the game lasts: each campaign takes RENEWAL_SEASONS, costs RENEWAL_COST_GROWTH times the last,
// and leaves RENEWAL_EFFECT_SHARE of what the last one left. A closed answer cannot be renewed.
// Saved per track: campaigns { focusId: campaigns completed } and currentCampaign (the number of the one under way,
// when it is a renewal). The tree keeps one entry per answer; the renewal is computed (renewalFocusOf).
export const RENEWAL_SEASONS = 8;
export const RENEWAL_COST_GROWTH = 1.25;
export const RENEWAL_EFFECT_SHARE = 0.6;
// A focus may set its own share (renewalEffectShare: the long goal's income renews at 30%, focusTreeParts.js).
export function renewalEffectShareOf(focus) {
    return typeof focus.renewalEffectShare === 'number' ? focus.renewalEffectShare : RENEWAL_EFFECT_SHARE;
}
// For a standing campaign that pays income: what its income bonus comes to over every campaign, as words for the card.
function renewalIncomeTotalText(focus) {
    if (!focus.incomeBonus || (focus.firstCampaignOnly || []).includes('incomeBonus')) return '';
    const renewalShare = renewalEffectShareOf(focus);
    const firstIncomeBonus = focus.incomeBonus / Math.pow(renewalShare, (focus.campaign || 1) - 1);
    const secondIncomeBonus = firstIncomeBonus * renewalShare;
    const totalIncomeBonus = firstIncomeBonus / (1 - renewalShare);
    // A campaign may cost income instead (a negative bonus): its sign is written once.
    const sign = firstIncomeBonus < 0 ? '−' : '+';
    return '; power points every season ' + sign + Math.round(100 * Math.abs(firstIncomeBonus)) + '% with the first campaign, ' + sign
        + roundedPercentText(Math.abs(secondIncomeBonus)) + '% with the second, about ' + sign + Math.round(100 * Math.abs(totalIncomeBonus)) + '% in all';
}
function roundedPercentText(share) {
    const percent = 100 * share;
    return percent >= 10 ? String(Math.round(percent)) : String(Math.round(10 * percent) / 10);
}
const CAMPAIGN_ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
function campaignOrdinalOf(campaignNumber) { return CAMPAIGN_ORDINALS[campaignNumber - 1] || campaignNumber + 'th'; }

function scaledFactor(factor, effectShare) { return Math.round(1000 * (1 + (factor - 1) * effectShare)) / 1000; }
function scaledAmount(amount, effectShare) { return Math.round(10000 * amount * effectShare) / 10000; }
function scaledRecord(record, scale) {
    if (!record) return undefined;
    const result = {};
    for (const key of Object.keys(record)) result[key] = scale(record[key]);
    return result;
}

// How many campaigns of a renewable answer are complete (a game saved before campaigns counts its one completion).
function campaignsDoneOf(trackState, focusId) {
    if (!trackState.completed[focusId]) return 0;
    return (trackState.campaigns && trackState.campaigns[focusId]) || 1;
}

// The focus as it is fought for the campaignNumber-th time (2 or more): same answer, shorter, dearer, weaker.
// What a standing campaign pays only the first time: what it gives at once (now), and the effects named in
// firstCampaignOnly (for the long goal, its income bonus). Returned as words for the card, or ''.
const ONCE_ONLY_NAMES = { now: 'what it gives at once', incomeBonus: 'its income bonus' };
function firstCampaignOnlyKeysOf(focus) {
    return (focus.now ? ['now'] : []).concat(focus.firstCampaignOnly || []);
}
function firstCampaignOnlyText(focus) {
    return firstCampaignOnlyKeysOf(focus).map(function (key) { return ONCE_ONLY_NAMES[key] || key; }).join(' and ');
}

export function renewalFocusOf(focus, campaignNumber) {
    const onceOnlyKeys = (focus.firstCampaignOnly || []);
    const onceOnlyText = firstCampaignOnlyText(focus);
    const renewalShare = renewalEffectShareOf(focus);
    const effectShare = Math.pow(renewalShare, campaignNumber - 1);
    function factorScale(factor) { return scaledFactor(factor, effectShare); }
    function amountScale(amount) { return scaledAmount(amount, effectShare); }
    const renewal = Object.assign({}, focus, {
        name: focus.name + ' — ' + campaignOrdinalOf(campaignNumber) + ' campaign',
        seasons: RENEWAL_SEASONS,
        cost: Math.round((focus.cost || 0) * Math.pow(RENEWAL_COST_GROWTH, campaignNumber - 1)),
        problem: focus.problem + ' A standing campaign, fought again: ' + RENEWAL_SEASONS + ' seasons at '
            + Math.round(100 * (RENEWAL_COST_GROWTH - 1)) + '% more than the last, and it adds '
            + Math.round(100 * renewalShare) + '% of what the last campaign left, as listed below.'
            + (onceOnlyText ? ' The one-time payment of the first campaign (' + onceOnlyText + ') is not repeated.' : ''),
        campaign: campaignNumber,
        now: undefined,
        lastingFactors: scaledRecord(focus.lastingFactors, factorScale),
        costFactors: scaledRecord(focus.costFactors, factorScale),
        effectFactors: scaledRecord(focus.effectFactors, factorScale),
        chanceBonuses: scaledRecord(focus.chanceBonuses, amountScale),
        perSeason: scaledRecord(focus.perSeason, amountScale),
        growthPerYear: focus.growthPerYear ? amountScale(focus.growthPerYear) : undefined,
        militaryGrowthPerYear: focus.militaryGrowthPerYear ? amountScale(focus.militaryGrowthPerYear) : undefined,
        incomeBonus: focus.incomeBonus && !onceOnlyKeys.includes('incomeBonus') ? amountScale(focus.incomeBonus) : undefined,
        unlocks: undefined,
        closes: undefined,
        atOnce: undefined,
        everyYear: undefined,
        steadyActions: undefined,
        steadyDoctrineActions: undefined,
        doctrine: undefined,
    });
    for (const key of Object.keys(renewal)) if (renewal[key] === undefined) delete renewal[key];
    // A campaign whose every effect was one-time leaves nothing when fought again: the card says so plainly.
    const isEmptyRenewal = focusEffectLines(renewal).every(function (line) { return line.tone === 'neutral'; });
    if (isEmptyRenewal) {
        renewal.problem = focus.problem + ' A standing campaign, fought again: ' + RENEWAL_SEASONS + ' seasons at '
            + Math.round(100 * (RENEWAL_COST_GROWTH - 1)) + '% more than the last. The first campaign\'s one-time rewards ('
            + onceOnlyText + ') are not paid again, and it leaves nothing lasting of its own.';
    }
    return renewal;
}

// The focus under way in a track, as it is being fought (the renewal when it is one).
function focusUnderWayOf(tree, trackState) {
    const focus = findFocus(tree, trackState.currentId);
    return trackState.currentCampaign && focus.renewable ? renewalFocusOf(focus, trackState.currentCampaign) : focus;
}

// Every focus of the actor's tree with where it stands:
//   status 'done' | 'current' | 'available' | 'locked' (something is still needed) | 'closed' (given up for good)
//   reason    why it is locked or closed, as a phrase for the card
//   waitsFor  only when all it lacks is the world: what it waits for in a few words, e.g. "the Threshold, or 2042"
//   campaignsDone  for a standing campaign: how many times it has been completed. A completed standing campaign is
//                  'available' again, and entry.focus is then the renewal (name, seasons, cost and effects of the next
//                  campaign); under way, entry.focus is the campaign being fought.
export function listFocuses(world, actorId, trackId) {
    const tree = focusTrackTreeOf(world, actorId, trackId || 'course');
    if (!tree) return [];
    const actor = getActor(world, actorId);
    const state = trackStateOf(actor, trackId || 'course');
    function isTaken(focusId) { return Boolean(state.completed[focusId]) || state.currentId === focusId; }
    function nameOf(focusId) { return findFocus(tree, focusId).name; }
    return tree.focuses.map(function (focus) {
        const entry = { focus: focus, status: 'available', reason: '', seasonsLeft: focus.seasons };
        if (focus.renewable) entry.campaignsDone = campaignsDoneOf(state, focus.id);
        if (state.currentId === focus.id) {
            entry.focus = focusUnderWayOf(tree, state);
            entry.status = 'current';
            entry.seasonsLeft = Math.max(0, entry.focus.seasons - state.seasonsDone);
            return entry;
        }
        if (state.completed[focus.id] && focus.renewable) {
            entry.focus = renewalFocusOf(focus, entry.campaignsDone + 1);
            entry.seasonsLeft = entry.focus.seasons;
            return entry;
        }
        if (state.completed[focus.id]) { entry.status = 'done'; entry.seasonsLeft = 0; return entry; }
        const closingFocusId = (focus.exclusiveWith || []).find(isTaken);
        if (closingFocusId) { entry.status = 'closed'; entry.reason = 'closed by “' + nameOf(closingFocusId) + '”'; return entry; }
        const missing = (focus.requires || []).filter(function (requiredId) { return !state.completed[requiredId]; });
        if (missing.length) { entry.status = 'locked'; entry.reason = 'needs “' + missing.map(nameOf).join('” and “') + '”'; return entry; }
        if (focus.requiresAny && !focus.requiresAny.some(function (requiredId) { return state.completed[requiredId]; })) {
            entry.status = 'locked';
            entry.reason = 'needs one of: “' + focus.requiresAny.map(nameOf).join('”, “') + '”';
            return entry;
        }
        const condition = conditionOf(world, actorId, focus);
        if (!condition.met) { entry.status = 'locked'; entry.reason = 'needs: ' + condition.text; entry.waitsFor = focusWaitText(focus); return entry; }
        return entry;
    });
}

export function currentFocusOf(world, actorId, trackId) {
    const tree = focusTrackTreeOf(world, actorId, trackId || 'course');
    if (!tree) return null;
    const state = trackStateOf(getActor(world, actorId), trackId || 'course');
    if (!state.currentId) return null;
    const focus = focusUnderWayOf(tree, state);
    return { focus: focus, seasonsLeft: Math.max(0, focus.seasons - state.seasonsDone) };
}

// ── Choosing ────────────────────────────────────────────────────────────────

// The one focus under way, in whichever tree: { focus, seasonsLeft, trackId } or null.
export function runningFocusOf(world, actorId) {
    for (const trackId of FOCUS_TRACK_IDS) {
        const current = currentFocusOf(world, actorId, trackId);
        if (current) return { focus: current.focus, seasonsLeft: current.seasonsLeft, trackId: trackId };
    }
    return null;
}

// Starts a focus. One focus is under way at a time, from either tree: a focus already under way, in this tree or the
// other, is abandoned, and its seasons and its price are lost.
export function startFocus(world, actorId, focusId) {
    if (!focusTreeOf(world, actorId)) return { ok: false, text: 'you have no focus tree' };
    const actor = getActor(world, actorId);
    const found = findFocusOf(world, actorId, focusId);
    if (!found) return { ok: false, text: 'no such focus' };
    const trackState = trackStateOf(actor, found.trackId);
    const entry = listFocuses(world, actorId, found.trackId).find(function (candidate) { return candidate.focus.id === focusId; });
    if (entry.status !== 'available') return { ok: false, text: entry.status === 'current' ? 'already under way' : entry.status === 'done' ? 'already completed' : entry.reason };
    const cost = entry.focus.cost || 0;
    if (actor.powerPoints < cost) return { ok: false, text: 'needs ' + cost + ' power points' };
    actor.powerPoints -= cost;
    for (const trackId of FOCUS_TRACK_IDS) abandonFocus(world, actorId, trackId);
    trackState.currentId = focusId;
    trackState.seasonsDone = 0;
    if (entry.focus.campaign) trackState.currentCampaign = entry.focus.campaign; else delete trackState.currentCampaign;
    addLogEntry(world, { kind: 'focus', actorId: actorId, importance: 1, text: actor.name + (found.trackId === 'aiPolicy' ? ' decides about AI: “' : ' sets its course: “') + entry.focus.name + '”' });
    return { ok: true, text: 'Focus: ' + entry.focus.name, cost: cost };
}

export function abandonFocus(world, actorId, trackId) {
    const actor = getActor(world, actorId);
    if (!actor || !actor.focus) return false;
    const trackState = trackStateOf(actor, trackId || 'course');
    if (!trackState.currentId) return false;
    trackState.currentId = null;
    trackState.seasonsDone = 0;
    delete trackState.currentCampaign;
    return true;
}

// ── Effects ─────────────────────────────────────────────────────────────────

function applyOneTimeChanges(world, actorId, focus) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    const now = focus.now || {};
    for (const key of Object.keys(now)) {
        const amount = now[key];
        if (key === 'powerPoints') actor.powerPoints = Math.max(0, actor.powerPoints + amount);
        else if (key === 'researchSeasons') actor.research.progress += amount * researchOutputOf(world, actorId);
        else if (WORLD_CHANGE_LABELS[key]) world.globals[key] = clamp(world.globals[key] + amount, WORLD_PARAMETER_BOUNDS[key].minimum, WORLD_PARAMETER_BOUNDS[key].maximum);
        else if (key === 'marketShareFactor' && actorType === 'corporation') {
            for (const countryId of Object.keys(actor.shares)) {
                actor.shares[countryId] = clamp(actor.shares[countryId] * amount, 0, 60);
                if (world.countries[countryId]) normalizeMarketShares(world, world.countries[countryId]);
            }
        } else if (key === 'followersFactor' && actorType === 'nsa') {
            for (const country of listCountries(world)) {
                country.followers[actorId] = clamp((country.followers[actorId] || 0) * amount, 0, 0.9);
                capFollowerTotal(country);
            }
        } else if (actorType === 'state') {
            if (key === 'militaryFactor') actor.military = clamp(actor.military * amount, COUNTRY_PARAMETER_BOUNDS.military.minimum, COUNTRY_PARAMETER_BOUNDS.military.maximum);
            else if (key === 'naturalUnemployment') {
                actor.naturalUnemployment = clamp(actor.naturalUnemployment + amount, 0.01, 0.4);
                actor.unemployment = clamp(actor.naturalUnemployment + actor.displacedPool, COUNTRY_PARAMETER_BOUNDS.unemployment.minimum, COUNTRY_PARAMETER_BOUNDS.unemployment.maximum);
            } else if (COUNTRY_PARAMETER_BOUNDS[key]) actor[key] = clamp(actor[key] + amount, COUNTRY_PARAMETER_BOUNDS[key].minimum, COUNTRY_PARAMETER_BOUNDS[key].maximum);
        }
    }
}

// What stays after a focus is completed: folded into one record that the rest of the engine reads.
function foldLastingEffects(actor, focus) {
    const modifiers = actor.focus.modifiers;
    for (const actionId of Object.keys(focus.costFactors || {})) modifiers.costFactors[actionId] = (modifiers.costFactors[actionId] || 1) * focus.costFactors[actionId];
    for (const actionId of Object.keys(focus.effectFactors || {})) modifiers.effectFactors[actionId] = (modifiers.effectFactors[actionId] || 1) * focus.effectFactors[actionId];
    for (const actionId of Object.keys(focus.chanceBonuses || {})) modifiers.chanceBonuses[actionId] = (modifiers.chanceBonuses[actionId] || 0) + focus.chanceBonuses[actionId];
    for (const actionId of focus.unlocks || []) if (!modifiers.unlockedActionIds.includes(actionId)) modifiers.unlockedActionIds.push(actionId);
    for (const key of Object.keys(focus.perSeason || {})) modifiers.perSeason[key] = (modifiers.perSeason[key] || 0) + focus.perSeason[key];
    modifiers.growthPerYear += focus.growthPerYear || 0;
    modifiers.militaryGrowthPerYear += focus.militaryGrowthPerYear || 0;
    if (!modifiers.lastingFactors) modifiers.lastingFactors = {};
    for (const factorName of Object.keys(focus.lastingFactors || {})) modifiers.lastingFactors[factorName] = (modifiers.lastingFactors[factorName] || 1) * focus.lastingFactors[factorName];
    if (focus.incomeBonus) actor.incomeBonus = (actor.incomeBonus || 0) + focus.incomeBonus;
    if (!modifiers.closedActions) modifiers.closedActions = {};
    if (!modifiers.steadyActionIds) modifiers.steadyActionIds = [];
    if (!modifiers.yearlyActions) modifiers.yearlyActions = [];
    for (const actionId of focus.closes || []) modifiers.closedActions[actionId] = focus.name;
    const steadyActionIds = (focus.steadyActions || []).concat(focus.steadyDoctrineActions && actor.doctrine ? doctrineActionIdsOf(actor.doctrine) : []);
    for (const actionId of steadyActionIds) if (!modifiers.steadyActionIds.includes(actionId)) modifiers.steadyActionIds.push(actionId);
    for (const step of focus.everyYear || []) modifiers.yearlyActions.push({ actionId: step.actionId, targetId: step.targetId || null, costShare: step.costShare || 0, focusName: focus.name });
}

// Does one action for a focus: atOnce steps (free and sure) and yearly steps. Tells the player what could not be done:
// a yearly step only the first year of a run of misses (step.isMissing marks the run), not every year.
function performFocusStep(world, actorId, step, costShare, focusName) {
    const action = findAction(actorTypeOf(world, actorId), step.actionId);
    if (!action) return;
    const targetId = action.targets === 'self' ? actorId : step.targetId;
    const result = performAction(world, actorId, step.actionId, targetId, { costShare: costShare, sureSuccess: costShare === 0 });
    const isPlayer = Boolean(world.player) && world.player.id === actorId;
    if (result.ok) {
        step.isMissing = false;
        return;
    }
    if (isPlayer && !step.isMissing) {
        addLogEntry(world, { kind: 'focus', actorId: actorId, importance: 1,
            text: displayName(world, actorId) + ': “' + focusName + '” could not do ' + actionStepText(world, step) + ' (' + result.text + ')' });
    }
    step.isMissing = true;
}

// The yearly steps of completed focuses: once a year, in the season the game began.
function performYearlyFocusSteps(world, actorId) {
    const actor = getActor(world, actorId);
    const yearlyActions = actor.focus.modifiers.yearlyActions || [];
    if (!yearlyActions.length || world.turn % TURNS_PER_YEAR !== 0) return;
    for (const step of yearlyActions) performFocusStep(world, actorId, step, step.costShare, step.focusName);
}

function completeFocus(world, actorId, focus, trackId) {
    const actor = getActor(world, actorId);
    const trackState = trackStateOf(actor, trackId);
    // A standing campaign counts its campaigns; completed holds the turn of the latest.
    if (focus.renewable) {
        if (!trackState.campaigns) trackState.campaigns = {};
        trackState.campaigns[focus.id] = focus.campaign || 1;
    }
    trackState.completed[focus.id] = world.turn;
    trackState.currentId = null;
    trackState.seasonsDone = 0;
    delete trackState.currentCampaign;
    applyOneTimeChanges(world, actorId, focus);
    foldLastingEffects(actor, focus);
    for (const step of focus.atOnce || []) performFocusStep(world, actorId, Object.assign({}, step), 0, focus.name);
    if (focus.doctrine) {
        actor.doctrine = focus.doctrine;
        actor.doctrineChosenTurn = world.turn;
    }
    addLogEntry(world, { kind: 'focus', actorId: actorId, importance: 2, text: 'FOCUS COMPLETE — ' + actor.name + ': “' + focus.name + '”' });
}

// The lasting effects of completed focuses, season by season (states only: growth, army, and the mood of the country).
function applySeasonalEffects(world, actorId) {
    const actor = getActor(world, actorId);
    if (actorTypeOf(world, actorId) !== 'state') return;
    const modifiers = actor.focus.modifiers;
    if (modifiers.growthPerYear) actor.gdpBase *= seasonalFactor(1 + modifiers.growthPerYear);
    if (modifiers.militaryGrowthPerYear) actor.military *= seasonalFactor(1 + modifiers.militaryGrowthPerYear);
    for (const key of Object.keys(modifiers.perSeason)) {
        actor[key] = clamp(actor[key] + modifiers.perSeason[key], COUNTRY_PARAMETER_BOUNDS[key].minimum, COUNTRY_PARAMETER_BOUNDS[key].maximum);
    }
}

// One season passes for the actor's focus. Returns the focuses completed this season: none or one (two only in a game
// saved when both trees could run a focus at once).
export function advanceFocus(world, actorId) {
    if (!focusTreeOf(world, actorId)) return [];
    const actor = getActor(world, actorId);
    applySeasonalEffects(world, actorId);
    performYearlyFocusSteps(world, actorId);
    const completedFocuses = [];
    for (const trackId of FOCUS_TRACK_IDS) {
        const tree = focusTrackTreeOf(world, actorId, trackId);
        const trackState = trackStateOf(actor, trackId);
        if (!tree || !trackState.currentId) continue;
        const focus = focusUnderWayOf(tree, trackState);
        trackState.seasonsDone += 1;
        if (trackState.seasonsDone < focus.seasons) continue;
        completeFocus(world, actorId, focus, trackId);
        completedFocuses.push(focus);
    }
    return completedFocuses;
}

// For bots and command-line tools, when nothing is under way: takes a direction as soon as one is open (it brings the
// doctrine), otherwise the first open focus of either tree, top row first; between two of one row, the tree with fewer
// focuses completed, then left to right.
export function chooseFocusAutomatically(world, actorId) {
    const actor = getActor(world, actorId);
    if (!focusTreeOf(world, actorId) || runningFocusOf(world, actorId)) return null;
    // Something new comes before a campaign fought again; of the renewals, the last rows (which leave more) first.
    function rankOf(focus) { return focus.doctrine ? -1 : focus.campaign ? 200 - focus.row : focus.row; }
    const candidates = [];
    for (const trackId of FOCUS_TRACK_IDS) {
        const completedCount = Object.keys(trackStateOf(actor, trackId).completed).length;
        for (const entry of listFocuses(world, actorId, trackId)) {
            if (entry.status === 'available' && (entry.focus.cost || 0) <= actor.powerPoints) candidates.push({ focus: entry.focus, completedCount: completedCount });
        }
    }
    if (!candidates.length) return null;
    candidates.sort(function (first, second) {
        return rankOf(first.focus) - rankOf(second.focus) || first.completedCount - second.completedCount || first.focus.column - second.focus.column;
    });
    startFocus(world, actorId, candidates[0].focus.id);
    return candidates[0].focus;
}

// ── Checking the trees (run by tools/validate-focuses.mjs) ──────────────────
// Returns a list of mistakes: unknown actions, doctrines or focuses, one-sided exclusions, effects an actor cannot have.
export function validateFocusTrees(world) {
    const problems = [];
    const stateOnlyKeys = Object.keys(COUNTRY_CHANGE_LABELS).concat(['militaryFactor']);
    const checkedTrees = Object.keys(FOCUS_TREES).map(function (actorId) {
        return { actorId: actorId, tree: FOCUS_TREES[actorId], actorType: getActor(world, actorId) ? actorTypeOf(world, actorId) : null };
    }).concat(Object.keys(AI_POLICY_TREES).map(function (actorType) { return { actorId: 'AI policy of a ' + actorType, tree: AI_POLICY_TREES[actorType], actorType: actorType }; }));
    for (const checked of checkedTrees) {
        const actorId = checked.actorId;
        const tree = checked.tree;
        const actorType = checked.actorType;
        if (!actorType) { problems.push(actorId + ': no such actor'); continue; }
        const knownActionIds = ACTIONS[actorType].map(function (action) { return action.id; });
        const focusIds = tree.focuses.map(function (focus) { return focus.id; });
        const takenCells = {};
        for (const focus of tree.focuses) {
            const where = actorId + '/' + focus.id + ': ';
            const cell = focus.row + ':' + focus.column;
            if (takenCells[cell]) problems.push(where + 'shares its place with ' + takenCells[cell]);
            takenCells[cell] = focus.id;
            if (!focus.name || !focus.problem || !(focus.seasons > 0)) problems.push(where + 'needs a name, a problem and a duration');
            for (const otherId of (focus.requires || []).concat(focus.requiresAny || [], focus.exclusiveWith || [])) {
                if (!focusIds.includes(otherId)) problems.push(where + 'unknown focus ' + otherId);
            }
            for (const otherId of focus.exclusiveWith || []) {
                const other = findFocus(tree, otherId);
                if (other && !(other.exclusiveWith || []).includes(focus.id)) problems.push(where + 'exclusion with ' + otherId + ' is one-sided');
            }
            const stepActionIds = (focus.atOnce || []).concat(focus.everyYear || []).map(function (step) { return step.actionId; });
            for (const step of (focus.atOnce || []).concat(focus.everyYear || [])) {
                const stepAction = findAction(actorType, step.actionId);
                if (stepAction && stepAction.targets !== 'self' && !getActor(world, step.targetId)) problems.push(where + step.actionId + ' needs a known target, not ' + step.targetId);
            }
            for (const actionId of Object.keys(focus.costFactors || {}).concat(Object.keys(focus.effectFactors || {}), Object.keys(focus.chanceBonuses || {}), focus.unlocks || [], focus.closes || [], focus.steadyActions || [], stepActionIds)) {
                if (!knownActionIds.includes(actionId)) problems.push(where + 'unknown action ' + actionId);
            }
            if (focus.doctrine && !DOCTRINE_BY_ID[focus.doctrine]) problems.push(where + 'unknown doctrine ' + focus.doctrine);
            for (const key of Object.keys(focus.now || {})) {
                const isKnown = stateOnlyKeys.includes(key) || WORLD_CHANGE_LABELS[key] || ['powerPoints', 'researchSeasons', 'marketShareFactor', 'followersFactor'].includes(key);
                if (!isKnown) problems.push(where + 'unknown change ' + key);
                if (stateOnlyKeys.includes(key) && actorType !== 'state') problems.push(where + key + ' is for states only');
                if (key === 'marketShareFactor' && actorType !== 'corporation') problems.push(where + key + ' is for corporations only');
                if (key === 'followersFactor' && actorType !== 'nsa') problems.push(where + key + ' is for movements only');
            }
            for (const key of Object.keys(focus.perSeason || {})) if (!SEASONAL_CHANGE_LABELS[key]) problems.push(where + 'unknown seasonal change ' + key);
            for (const factorName of Object.keys(focus.lastingFactors || {})) {
                if (!LASTING_FACTOR_LABELS[factorName]) problems.push(where + 'unknown lasting factor ' + factorName);
                else if (LASTING_FACTOR_LABELS[factorName].stateOnly && actorType !== 'state') problems.push(where + factorName + ' is for states only');
            }
            for (const techId of (focus.requiresAnyTech || []).concat(focus.requiresWorldTech || [])) if (!TECH_BY_ID[techId]) problems.push(where + 'unknown technology ' + techId);
            if (focus.opensAt) {
                if (focus.opensAt.moment && !FOCUS_MOMENTS[focus.opensAt.moment]) problems.push(where + 'unknown moment ' + focus.opensAt.moment);
                if (!(focus.opensAt.year >= 2027 && focus.opensAt.year <= 2055)) problems.push(where + 'a gate opens at a moment or in a year between 2027 and 2055, whichever comes first');
            }
            // World AI risk drifts back to what the machines make of it within two years; a focus that lowers it must
            // leave a lasting factor on the risk its own systems carry instead.
            if (focus.now && focus.now.aiRisk < 0) problems.push(where + 'a one-time cut of world AI risk fades; use lastingFactors.riskCarried');
            // A standing campaign fought again must leave something lasting.
            if (focus.renewable && focusEffectLines(renewalFocusOf(focus, 2)).every(function (line) { return line.tone === 'neutral'; })) {
                problems.push(where + 'a standing campaign whose renewal leaves nothing');
            }
            if (focus.requiresAge && !AGES[focus.requiresAge]) problems.push(where + 'unknown age ' + focus.requiresAge);
            if ((focus.perSeason || focus.growthPerYear || focus.militaryGrowthPerYear) && actorType !== 'state') problems.push(where + 'lasting changes to a country are for states only');
        }
    }
    return problems;
}
