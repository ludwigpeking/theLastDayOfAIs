// Focuses: the course of one particular player, drawn as a tree. A focus answers a problem that this country,
// company or movement really has, takes a few seasons, and leaves something lasting behind. Some focuses close
// each other for good: choosing is the point. The trees themselves are in focusTrees.js.
//
//   actor.focus = { currentId, seasonsDone, completed: { focusId: turn }, modifiers: { ... } }
//
// A player who has a tree does not pick a doctrine at the start: a focus of the tree's third row adopts one.
import { getActor, actorTypeOf, clamp, addLogEntry, listCountries, seasonalFactor } from './world.js';
import { COUNTRY_PARAMETER_BOUNDS, WORLD_PARAMETER_BOUNDS } from './schema.js';
import { researchOutputOf } from './research.js';
import { evaluateObjective } from './victory.js';
import { DOCTRINE_BY_ID } from './doctrines.js';
import { ACTIONS } from './actions.js';
import { FOCUS_TREES } from './focusTrees.js';

export { FOCUS_TREES };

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

function newModifiers() {
    return { costFactors: {}, effectFactors: {}, chanceBonuses: {}, unlockedActionIds: [], growthPerYear: 0, militaryGrowthPerYear: 0, perSeason: {} };
}

// Gives the actor a tree to walk. Called when a game starts for a player who has one.
export function beginFocusTree(world, actorId) {
    const actor = getActor(world, actorId);
    if (!actor || !FOCUS_TREES[actorId]) return false;
    actor.focus = { currentId: null, seasonsDone: 0, completed: {}, modifiers: newModifiers() };
    return true;
}

// ── What a focus does, as lines for the player ──────────────────────────────
// [{ text, tone }] with tone 'good', 'bad' or 'neutral'. Written from the same numbers the engine applies.
export function focusEffectLines(focus) {
    const lines = [];
    function add(text, isGood) { lines.push({ text: text, tone: isGood === null ? 'neutral' : isGood ? 'good' : 'bad' }); }
    const now = focus.now || {};
    for (const key of Object.keys(now)) {
        const amount = now[key];
        if (COUNTRY_CHANGE_LABELS[key]) {
            const entry = COUNTRY_CHANGE_LABELS[key];
            add(entry.label + ' ' + signedText(amount * entry.scale, Math.abs(amount * entry.scale) < 1 ? 1 : 0) + entry.unit, entry.lowerIsBetter ? amount < 0 : amount > 0);
        } else if (WORLD_CHANGE_LABELS[key]) {
            add(WORLD_CHANGE_LABELS[key].label + ' ' + signedText(amount), amount < 0);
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
    if (focus.incomeBonus) add('Income ' + signedText(100 * focus.incomeBonus, 0) + '%, for good', focus.incomeBonus > 0);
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
    for (const actionId of focus.unlocks || []) add('New action: ' + ACTION_LABEL_BY_ID[actionId], true);
    if (focus.doctrine) add('Adopts the doctrine “' + DOCTRINE_BY_ID[focus.doctrine].name + '”: ' + DOCTRINE_BY_ID[focus.doctrine].description, null);
    return lines;
}

// ── Status ──────────────────────────────────────────────────────────────────

// Whether the focus asks for something of the world beyond other focuses, and whether that holds now.
function conditionOf(world, actorId, focus) {
    if (!focus.objectiveProgress) return { met: true, text: '' };
    const evaluation = evaluateObjective(world, actorId);
    const progress = evaluation ? evaluation.progress : 0;
    return {
        met: progress >= focus.objectiveProgress,
        text: 'your objective is ' + Math.round(100 * focus.objectiveProgress) + '% reached (now ' + Math.round(100 * progress) + '%)',
    };
}

// Every focus of the actor's tree with where it stands:
//   status 'done' | 'current' | 'available' | 'locked' (something is still needed) | 'closed' (given up for good)
export function listFocuses(world, actorId) {
    const tree = focusTreeOf(world, actorId);
    if (!tree) return [];
    const actor = getActor(world, actorId);
    const state = actor.focus;
    function isTaken(focusId) { return Boolean(state.completed[focusId]) || state.currentId === focusId; }
    function nameOf(focusId) { return findFocus(tree, focusId).name; }
    return tree.focuses.map(function (focus) {
        const entry = { focus: focus, status: 'available', reason: '', seasonsLeft: focus.seasons };
        if (state.completed[focus.id]) { entry.status = 'done'; entry.seasonsLeft = 0; return entry; }
        if (state.currentId === focus.id) { entry.status = 'current'; entry.seasonsLeft = Math.max(0, focus.seasons - state.seasonsDone); return entry; }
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
        if (!condition.met) { entry.status = 'locked'; entry.reason = 'needs: ' + condition.text; return entry; }
        return entry;
    });
}

export function currentFocusOf(world, actorId) {
    const tree = focusTreeOf(world, actorId);
    if (!tree) return null;
    const state = getActor(world, actorId).focus;
    if (!state.currentId) return null;
    const focus = findFocus(tree, state.currentId);
    return { focus: focus, seasonsLeft: Math.max(0, focus.seasons - state.seasonsDone) };
}

// ── Choosing ────────────────────────────────────────────────────────────────

// Starts a focus. A focus already under way is abandoned: its seasons and its price are lost.
export function startFocus(world, actorId, focusId) {
    const tree = focusTreeOf(world, actorId);
    if (!tree) return { ok: false, text: 'you have no focus tree' };
    const actor = getActor(world, actorId);
    const entry = listFocuses(world, actorId).find(function (candidate) { return candidate.focus.id === focusId; });
    if (!entry) return { ok: false, text: 'no such focus' };
    if (entry.status !== 'available') return { ok: false, text: entry.status === 'current' ? 'already under way' : entry.status === 'done' ? 'already completed' : entry.reason };
    const cost = entry.focus.cost || 0;
    if (actor.powerPoints < cost) return { ok: false, text: 'needs ' + cost + ' power points' };
    actor.powerPoints -= cost;
    actor.focus.currentId = focusId;
    actor.focus.seasonsDone = 0;
    addLogEntry(world, { kind: 'focus', actorId: actorId, importance: 1, text: actor.name + ' sets its course: “' + entry.focus.name + '”' });
    return { ok: true, text: 'Focus: ' + entry.focus.name, cost: cost };
}

export function abandonFocus(world, actorId) {
    const actor = getActor(world, actorId);
    if (!actor || !actor.focus || !actor.focus.currentId) return false;
    actor.focus.currentId = null;
    actor.focus.seasonsDone = 0;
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
            for (const countryId of Object.keys(actor.shares)) actor.shares[countryId] = clamp(actor.shares[countryId] * amount, 0, 60);
        } else if (key === 'followersFactor' && actorType === 'nsa') {
            for (const country of listCountries(world)) country.followers[actorId] = clamp((country.followers[actorId] || 0) * amount, 0, 0.9);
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
    if (focus.incomeBonus) actor.incomeBonus = (actor.incomeBonus || 0) + focus.incomeBonus;
}

function completeFocus(world, actorId, focus) {
    const actor = getActor(world, actorId);
    actor.focus.completed[focus.id] = world.turn;
    actor.focus.currentId = null;
    actor.focus.seasonsDone = 0;
    applyOneTimeChanges(world, actorId, focus);
    foldLastingEffects(actor, focus);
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

// One season passes for the actor's tree. Returns the focus completed this season, or null.
export function advanceFocus(world, actorId) {
    const tree = focusTreeOf(world, actorId);
    if (!tree) return null;
    const actor = getActor(world, actorId);
    applySeasonalEffects(world, actorId);
    if (!actor.focus.currentId) return null;
    const focus = findFocus(tree, actor.focus.currentId);
    actor.focus.seasonsDone += 1;
    if (actor.focus.seasonsDone < focus.seasons) return null;
    completeFocus(world, actorId, focus);
    return focus;
}

// For bots and command-line tools: takes a direction as soon as one is open (it brings the doctrine), otherwise the
// first open focus, top row first, left to right.
export function chooseFocusAutomatically(world, actorId) {
    const actor = getActor(world, actorId);
    if (!focusTreeOf(world, actorId) || actor.focus.currentId) return null;
    const open = listFocuses(world, actorId).filter(function (entry) { return entry.status === 'available' && (entry.focus.cost || 0) <= actor.powerPoints; });
    function rankOf(focus) { return focus.doctrine ? -1 : focus.row; }
    open.sort(function (first, second) { return rankOf(first.focus) - rankOf(second.focus) || first.focus.column - second.focus.column; });
    if (!open.length) return null;
    startFocus(world, actorId, open[0].focus.id);
    return open[0].focus;
}

// ── Checking the trees (run by tools/validate-focuses.mjs) ──────────────────
// Returns a list of mistakes: unknown actions, doctrines or focuses, one-sided exclusions, effects an actor cannot have.
export function validateFocusTrees(world) {
    const problems = [];
    const stateOnlyKeys = Object.keys(COUNTRY_CHANGE_LABELS).concat(['militaryFactor']);
    for (const actorId of Object.keys(FOCUS_TREES)) {
        const tree = FOCUS_TREES[actorId];
        const actor = getActor(world, actorId);
        if (!actor) { problems.push(actorId + ': no such actor'); continue; }
        const actorType = actorTypeOf(world, actorId);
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
            for (const actionId of Object.keys(focus.costFactors || {}).concat(Object.keys(focus.effectFactors || {}), Object.keys(focus.chanceBonuses || {}), focus.unlocks || [])) {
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
            if ((focus.perSeason || focus.growthPerYear || focus.militaryGrowthPerYear) && actorType !== 'state') problems.push(where + 'lasting changes to a country are for states only');
        }
    }
    return problems;
}
