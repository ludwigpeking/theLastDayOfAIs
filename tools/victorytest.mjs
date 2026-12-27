// Plays every role and every doctrine with a goal-seeking bot and reports how often and how far each gets
// toward its victory condition. The bot is crude: it tries each affordable action on a copy of the world and
// keeps the one that advances the objective most per power point (falling back on the values-driven AI).
// Usage: node tools/victorytest.mjs [--seeds 3] [--entities USA,CHN,google] [--years 25] [--focus]
// --focus: the roles that have a focus tree walk it instead of starting with a doctrine. Each direction of the tree is
// played in turn: the bot takes the shortest way to it, then the long goal, then whatever else is open.
import { loadGameData } from './loadGameData.mjs';
import {
    createGame, endTurn, listAvailableActions, performAction, evaluateObjective, doctrinesForActor,
    estimateOptionValue, getActor, evaluateMilestones, listDecisions, resolveDecision, electionForecastOf,
    FOCUS_TREES, listFocuses, startFocus, currentFocusOf,
} from '../engine/index.js';

const argumentList = process.argv.slice(2);
function optionValue(name, fallback) {
    const index = argumentList.indexOf('--' + name);
    return index >= 0 ? argumentList[index + 1] : fallback;
}
const seedCount = Number(optionValue('seeds', 2));
const yearCount = Number(optionValue('years', 25));
const entityIds = optionValue('entities', 'USA,EU,UKR,CHN,RUS,PRK,SGP,google,openai,huawei,catholic,islamic,buddhist,opensoc,mars,green,wagner,alqaeda').split(',');
const onlyDoctrine = optionValue('doctrine', null);
const walksFocusTrees = argumentList.includes('--focus');
const gameData = loadGameData();

// Progress on the objective plus a little credit for milestones, so the bot also walks its doctrine.
function standing(world, actorId) {
    const evaluation = evaluateObjective(world, actorId);
    let milestoneCredit = 0;
    for (const milestone of evaluateMilestones(world, actorId)) milestoneCredit += milestone.progress;
    // Groundwork that does not show in the objective yet: dependence of other states, influence over governments.
    let groundwork = 0;
    for (const country of Object.values(world.countries)) groundwork += ((country.dependence || {})[actorId] || 0) / 100;
    const influenceTable = (world.corporations[actorId] || {}).influence || {};
    for (const countryId of Object.keys(influenceTable)) groundwork += influenceTable[countryId] / 100;
    // A free government that trails in the polls is on its way out.
    const forecast = world.countries[actorId] ? electionForecastOf(world, actorId) : null;
    if (forecast) groundwork += 20 * Math.min(0, forecast.lead - 0.06);
    return evaluation.progress + 0.03 * groundwork + 0.05 * milestoneCredit + (world.endReason === 'victory' ? 1 : 0) - (world.endReason === 'ousted' ? 1 : 0);
}

function chooseAction(world, actorId) {
    const actor = getActor(world, actorId);
    const options = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints; });
    if (!options.length) return null;
    const standingNow = standing(world, actorId);
    // Look ahead on the best option per action type by taste, plus a few random ones.
    for (const option of options) option.valueByTaste = Math.max(-0.05, estimateOptionValue(world, actorId, option));
    const bestPerAction = {};
    for (const option of options) {
        const kept = bestPerAction[option.action.id] = bestPerAction[option.action.id] || [];
        kept.push(option);
    }
    const candidates = [];
    for (const actionId of Object.keys(bestPerAction)) {
        const sorted = bestPerAction[actionId].sort(function (first, second) { return second.valueByTaste - first.valueByTaste; });
        candidates.push(sorted[0]);
        if (sorted.length > 2) candidates.push(sorted[1 + Math.floor(Math.random() * (sorted.length - 1))]);
        if (sorted.length > 6) candidates.push(sorted[1 + Math.floor(Math.random() * (sorted.length - 1))]);
    }
    // The copy leaves the logs behind: they are large and the look-ahead does not need them.
    const heldLog = world.log;
    const heldActions = world.stats.actions;
    const heldHistory = world.stats.history;
    world.log = [];
    world.stats.actions = [];
    world.stats.history = [];
    const serialized = JSON.stringify(world);
    world.log = heldLog;
    world.stats.actions = heldActions;
    world.stats.history = heldHistory;
    let best = null;
    for (const option of candidates) {
        const trialCount = option.action.successChance ? 2 : 1;
        let gain = 0;
        for (let trial = 0; trial < trialCount; trial++) {
            const copy = JSON.parse(serialized);
            copy.randomState = (copy.randomState + 7919 * (trial + 1)) >>> 0;
            performAction(copy, actorId, option.action.id, option.targetId);
            gain += (standing(copy, actorId) - standingNow) / trialCount;
        }
        const valueByTaste = option.valueByTaste;
        const score = (gain * 40 + valueByTaste) / option.cost;
        if (!best || score > best.score) best = { option: option, score: score, gain: gain };
    }
    return best && best.score > 0.0002 ? best.option : null;
}

// Answers every pending decision: each affordable answer is tried on a copy, and the one that leaves the actor
// best placed (objective standing, plus a little for power points kept or gained) is given.
const POWER_POINT_STANDING_VALUE = 0.0006;
function answerDecisions(world, actorId, answerCounts) {
    for (const decision of listDecisions(world)) {
        const heldLog = world.log;
        const heldHistory = world.stats.history;
        world.log = [];
        world.stats.history = [];
        const serialized = JSON.stringify(world);
        world.log = heldLog;
        world.stats.history = heldHistory;
        let best = null;
        for (const choice of decision.options) {
            if (!choice.affordable) continue;
            const copy = JSON.parse(serialized);
            resolveDecision(copy, decision.id, choice.id);
            const value = standing(copy, actorId) + POWER_POINT_STANDING_VALUE * getActor(copy, actorId).powerPoints;
            if (!best || value > best.value) best = { choice: choice, value: value };
        }
        if (!best) continue;
        resolveDecision(world, decision.id, best.choice.id);
        const key = decision.kind + (decision.variant ? ':' + decision.variant : '') + '=' + best.choice.id;
        answerCounts[key] = (answerCounts[key] || 0) + 1;
    }
}

// Starts the next focus on the way to one direction of the tree. Lower rank is taken first.
function chooseFocus(world, actorId, directionFocus) {
    if (currentFocusOf(world, actorId)) return;
    const tree = FOCUS_TREES[actorId];
    const actor = getActor(world, actorId);
    const answerIds = directionFocus.requiresAny || [];
    const problemIds = [];
    for (const focus of tree.focuses) if (answerIds.includes(focus.id)) for (const problemId of focus.requires || []) problemIds.push(problemId);
    function rankOf(focus) {
        if (focus.id === directionFocus.id) return 0;
        if (focus.row === 3) return 1;
        if (answerIds.includes(focus.id)) return 2;
        if (problemIds.includes(focus.id)) return 3;
        return 4 + focus.row;
    }
    const open = listFocuses(world, actorId).filter(function (entry) { return entry.status === 'available' && (entry.focus.cost || 0) <= actor.powerPoints; });
    open.sort(function (first, second) { return rankOf(first.focus) - rankOf(second.focus) || first.focus.column - second.focus.column; });
    if (open.length) startFocus(world, actorId, open[0].focus.id);
}

function playGame(entityId, doctrineId, seed, directionFocus) {
    const world = createGame(gameData, { playerId: entityId, seed: seed, autoResearch: true, doctrineId: doctrineId, withFocusTree: Boolean(directionFocus), maxTurns: yearCount * 4 });
    const actionCounts = {};
    const answerCounts = {};
    while (world.status === 'running') {
        if (directionFocus) chooseFocus(world, entityId, directionFocus);
        answerDecisions(world, entityId, answerCounts);
        for (let step = 0; step < 6 && world.status === 'running'; step++) {
            const option = chooseAction(world, entityId);
            if (!option) break;
            const result = performAction(world, entityId, option.action.id, option.targetId);
            if (!result.ok) break;
            actionCounts[option.action.id] = (actionCounts[option.action.id] || 0) + 1;
        }
        if (world.status === 'running') endTurn(world, gameData);
    }
    // There is no verdict any more: the game is told by its finale; the objective's progress is the bot's measure.
    const verdict = { verdict: world.finale ? world.finale.id : String(world.endReason), evaluation: evaluateObjective(world, entityId) };
    return { world: world, verdict: verdict, actionCounts: actionCounts, answerCounts: answerCounts };
}

for (const entityId of entityIds) {
    const probe = createGame(gameData, { playerId: entityId, seed: 1 });
    for (const doctrine of doctrinesForActor(probe, entityId)) {
        if (onlyDoctrine && doctrine.id !== onlyDoctrine) continue;
        const lines = [];
        const directionFocus = walksFocusTrees && FOCUS_TREES[entityId] ? FOCUS_TREES[entityId].focuses.find(function (focus) { return focus.doctrine === doctrine.id; }) : null;
        if (walksFocusTrees && !directionFocus) continue;
        const verdictCounts = {};
        let progressTotal = 0;
        let focusTotal = 0;
        for (let seed = 1; seed <= seedCount; seed++) {
            const started = Date.now();
            const game = playGame(entityId, doctrine.id, seed, directionFocus);
            verdictCounts[game.verdict.verdict] = (verdictCounts[game.verdict.verdict] || 0) + 1;
            progressTotal += game.verdict.evaluation.progress;
            focusTotal += Object.keys((getActor(game.world, entityId).focus || { completed: {} }).completed).length;
            const evaluation = game.verdict.evaluation;
            const topActions = Object.entries(game.actionCounts).sort(function (first, second) { return second[1] - first[1]; }).slice(0, 6)
                .map(function (entry) { return entry[0] + '×' + entry[1]; }).join(' ');
            const milestoneCount = Object.keys(getActor(game.world, entityId).milestones || {}).length;
            lines.push('  seed ' + seed + ': ' + game.verdict.verdict.toUpperCase() + ' in ' + game.world.year + ' (' + game.world.endReason + (game.world.ending ? ' ' + game.world.ending : '') + ') progress '
                + Math.round(100 * evaluation.progress) + '% [' + evaluation.conditions.map(function (condition) { return condition.id + ' ' + Math.round(100 * condition.progress) + '% ' + condition.status; }).join(' | ')
                + '] milestones ' + milestoneCount + '/3 · ' + topActions + ' · ' + Math.round((Date.now() - started) / 1000) + 's');
            if (argumentList.includes('--answers')) lines.push('    answers: ' + Object.entries(game.answerCounts).sort(function (first, second) { return second[1] - first[1]; }).map(function (entry) { return entry[0] + '×' + entry[1]; }).join(' '));
            if (argumentList.includes('--verbose')) {
                lines.push('    regime changes: ' + game.world.stats.regimeChanges.map(function (change) { return change.year + ' ' + change.countryId + ' ' + change.from.slice(0, 4) + '→' + change.to.slice(0, 4) + ' (' + change.cause.slice(0, 22) + ')'; }).join('; '));
                lines.push('    history: ' + game.world.stats.history.filter(function (entry) { return entry.season === 0 && entry.year % 3 === 0; }).map(function (entry) { return entry.year + ' unemp ' + entry.meanUnemployment.toFixed(2) + ' risk ' + Math.round(entry.aiRisk) + ' obj ' + Math.round(100 * entry.objectiveProgress); }).join('; '));
            }
        }
        console.log(entityId + ' — ' + doctrine.name);
        for (const line of lines) console.log(line);
        console.log('SUMMARY\t' + entityId + '\t' + doctrine.id + '\t' + (directionFocus ? 'tree' : 'classic') + '\t' + Math.round(100 * progressTotal / seedCount) + '\t'
            + Object.keys(verdictCounts).sort().map(function (verdict) { return verdict + ' ' + verdictCounts[verdict]; }).join(', ') + '\t' + (focusTotal / seedCount).toFixed(1));
    }
}
