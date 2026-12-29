// How strong is each action? A counterfactual measurement: for several roles, seeds and starting seasons, the world is
// copied, one action is taken in the copy, and both worlds run on for the same number of seasons with the player
// otherwise passive (unanswered questions take their defaults). The differences at the end, per 100 PP spent, are the
// strength of the action. Common random numbers: after the action the branch gets back the random state the control
// has, so both worlds draw the same numbers and differ by what the action did, not by luck. The "null" row is a branch
// that draws one random number and keeps the shifted stream: it shows how chaotic the world is without that pairing.
//
// Usage: node tools/actionstrength.mjs [--roles USA,CHN,…] [--seeds 3] [--starts 4,16] [--seasons 24] [--out file.md]
//        [--actions id,id] (only these actions) [--grant techId,techId] (the player holds these techs from the start season:
//        to measure an action that must be earned as if it had been) [--setup id,id] (self actions the player takes in
//        every branch before the one measured, one per season: to set a scene, such as an AI policy held down)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { loadGameData } from './loadGameData.mjs';
import {
    createGame, endTurn, listAvailableActions, performAction, getActor, actorTypeOf, computeScore, evaluateObjective, incomeOf, rivalsOf,
} from '../engine/index.js';
import { nextRandom } from '../engine/random.js';

const DEFAULT_ROLES = ['USA', 'CHN', 'EU', 'IND', 'BRA', 'SGP', 'google', 'green'];
const STARTING_POWER_POINTS = 400;

function optionValue(argumentList, name, fallback) {
    const index = argumentList.indexOf('--' + name);
    return index >= 0 ? argumentList[index + 1] : fallback;
}

// ── One job: a role, a seed and a starting season ──

function serializedWorldOf(world) {
    const heldLog = world.log;
    const heldHistory = world.stats.history;
    const heldActions = world.stats.actions;
    world.log = [];
    world.stats.history = [];
    world.stats.actions = [];
    const serialized = JSON.stringify(world);
    world.log = heldLog;
    world.stats.history = heldHistory;
    world.stats.actions = heldActions;
    return serialized;
}

function runSeasons(world, gameData, seasonCount) {
    for (let season = 0; season < seasonCount && world.status === 'running'; season++) endTurn(world, gameData);
}

function measuresOf(world, playerId, targetId) {
    const actor = getActor(world, playerId);
    const measures = {
        score: computeScore(world, playerId).score,
        objectivePercent: 100 * (evaluateObjective(world, playerId) || { progress: 0 }).progress,
        incomePerSeason: incomeOf(world, playerId).net,
        powerPoints: actor.powerPoints,
    };
    if (actorTypeOf(world, playerId) === 'state') {
        measures.gdp = actor.gdp;
        measures.legitimacy = actor.legitimacy;
        measures.unrest = actor.unrest;
        measures.military = actor.military;
    }
    const target = targetId && world.countries[targetId] && targetId !== playerId ? world.countries[targetId] : null;
    if (target) {
        measures.targetGdp = target.gdp;
        measures.targetLegitimacy = target.legitimacy;
        measures.targetUnrest = target.unrest;
    }
    return measures;
}

// The differences of a branch from the control, in readable units.
function differenceOf(treated, control) {
    const difference = {
        score: treated.score - control.score,
        objectivePercent: treated.objectivePercent - control.objectivePercent,
        incomePerSeason: treated.incomePerSeason - control.incomePerSeason,
    };
    if (treated.gdp !== undefined && control.gdp) {
        difference.gdpPercent = 100 * (treated.gdp / control.gdp - 1);
        difference.legitimacy = treated.legitimacy - control.legitimacy;
        difference.unrest = treated.unrest - control.unrest;
        difference.militaryPercent = 100 * (treated.military / Math.max(1, control.military) - 1);
    }
    if (treated.targetGdp !== undefined && control.targetGdp) {
        difference.targetGdpPercent = 100 * (treated.targetGdp / control.targetGdp - 1);
        difference.targetLegitimacy = treated.targetLegitimacy - control.targetLegitimacy;
        difference.targetUnrest = treated.targetUnrest - control.targetUnrest;
    }
    return difference;
}

// One target per action: the player itself, a rival (or else the largest economy), the first war, the first own
// corporation or movement.
function chosenOptionsOf(world, playerId, onlyActionIds) {
    const options = listAvailableActions(world, playerId);
    const rivalIds = world.countries[playerId] ? rivalsOf(world, playerId) : [];
    const countriesBySize = Object.values(world.countries).sort(function (first, second) { return second.gdp - first.gdp; }).map(function (country) { return country.id; });
    const home = world.corporations[playerId] ? world.corporations[playerId].home : null;
    const preferredTargets = rivalIds.concat(home ? [home] : []).concat(countriesBySize);
    const chosenByAction = {};
    for (const option of options) {
        if (onlyActionIds && !onlyActionIds.includes(option.action.id)) continue;
        const kept = chosenByAction[option.action.id];
        if (!kept) { chosenByAction[option.action.id] = option; continue; }
        const keptRank = preferredTargets.indexOf(String(kept.targetId));
        const optionRank = preferredTargets.indexOf(String(option.targetId));
        if (optionRank >= 0 && (keptRank < 0 || optionRank < keptRank)) chosenByAction[option.action.id] = option;
    }
    return Object.values(chosenByAction);
}

function runJob(job) {
    const gameData = loadGameData();
    const world = createGame(gameData, { playerId: job.roleId, seed: job.seed, autoResearch: true, withFocusTree: true });
    runSeasons(world, gameData, job.startSeason);
    for (const setupActionId of job.setupActionIds || []) {
        if (world.status !== 'running') break;
        getActor(world, job.roleId).powerPoints = STARTING_POWER_POINTS;
        performAction(world, job.roleId, setupActionId, job.roleId);
        runSeasons(world, gameData, 1);
    }
    if (world.status !== 'running') return [];
    getActor(world, job.roleId).powerPoints = STARTING_POWER_POINTS;
    const grantedActor = world.countries[job.roleId];
    if (grantedActor) for (const techId of job.grantedTechIds || []) if (!grantedActor.techs.includes(techId)) grantedActor.techs.push(techId);
    const serialized = serializedWorldOf(world);
    const options = chosenOptionsOf(world, job.roleId, job.onlyActionIds);

    const control = JSON.parse(serialized);
    const controlMeasuresNow = measuresOf(control, job.roleId, null);
    const controlMeasuresNowByTarget = {};
    function controlMeasuresNowFor(targetId) {
        if (!targetId) return controlMeasuresNow;
        if (!controlMeasuresNowByTarget[targetId]) controlMeasuresNowByTarget[targetId] = measuresOf(JSON.parse(serialized), job.roleId, targetId);
        return controlMeasuresNowByTarget[targetId];
    }
    runSeasons(control, gameData, job.seasonCount);
    const rows = [];

    const nullBranch = JSON.parse(serialized);
    nextRandom(nullBranch);
    runSeasons(nullBranch, gameData, job.seasonCount);
    rows.push({ roleId: job.roleId, actionId: '(null: one random draw)', category: 'noise', cost: 0, success: true, immediateDifference: {},
        difference: differenceOf(measuresOf(nullBranch, job.roleId, null), measuresOf(control, job.roleId, null)) });

    for (const option of options) {
        const branch = JSON.parse(serialized);
        const randomStateBeforeAction = branch.randomState;
        const result = performAction(branch, job.roleId, option.action.id, option.targetId);
        if (!result.ok) continue;
        branch.randomState = randomStateBeforeAction;
        const targetId = option.action.targets === 'self' || option.action.targets === 'war' ? null : String(option.targetId);
        // The power points spent are not counted as a difference: the cost is what the figures are divided by.
        const measuresNow = measuresOf(branch, job.roleId, targetId);
        measuresNow.powerPoints += result.cost;
        const immediateDifference = differenceOf(measuresNow, controlMeasuresNowFor(targetId));
        runSeasons(branch, gameData, job.seasonCount);
        rows.push({
            roleId: job.roleId, actionId: option.action.id, category: option.action.category, targetId: targetId, cost: result.cost, success: result.success,
            immediateDifference: immediateDifference, difference: differenceOf(measuresOf(branch, job.roleId, targetId), measuresOf(control, job.roleId, targetId)),
        });
    }
    return rows;
}

// ── Summary ──

// Columns: [where the difference is kept, the measure, the heading]. "now" is right after the action; the rest at the end.
const COLUMNS = [
    ['immediateDifference', 'score', 'score now'], ['immediateDifference', 'gdpPercent', 'GDP % now'], ['immediateDifference', 'legitimacy', 'legit. now'],
    ['immediateDifference', 'unrest', 'unrest now'], ['immediateDifference', 'militaryPercent', 'military % now'], ['immediateDifference', 'targetGdpPercent', 'target GDP % now'],
    ['difference', 'score', 'score later'], ['difference', 'objectivePercent', 'objective % later'], ['difference', 'gdpPercent', 'GDP % later'],
    ['difference', 'incomePerSeason', 'PP income later'], ['difference', 'legitimacy', 'legit. later'], ['difference', 'unrest', 'unrest later'],
    ['difference', 'militaryPercent', 'military % later'], ['difference', 'targetGdpPercent', 'target GDP % later'], ['difference', 'targetLegitimacy', 'target legit. later'],
];

function meanOf(values) { return values.length ? values.reduce(function (sum, value) { return sum + value; }, 0) / values.length : NaN; }
function spreadOf(values) {
    if (values.length < 2) return 0;
    const mean = meanOf(values);
    return Math.sqrt(values.reduce(function (sum, value) { return sum + (value - mean) * (value - mean); }, 0) / (values.length - 1));
}
function formatted(value, digits) { return Number.isFinite(value) ? (value >= 0 ? '+' : '') + value.toFixed(digits) : ''; }

function summaryMarkdown(rows, settings) {
    const lines = ['# Action strength', '', 'Roles ' + settings.roleIds.join(', ') + '; seeds 1–' + settings.seedCount + '; starting seasons ' + settings.startSeasons.join(', ')
        + '; ' + settings.seasonCount + ' seasons on; the player otherwise passive with ' + STARTING_POWER_POINTS + ' PP at the start.', '',
        'Each figure: the mean difference from the untouched world, scaled to 100 PP spent (the null row is not scaled), ± the standard error of that mean. "now" is right after the action, "later" at the end. '
        + '"score" is computeScore (the standing of the role); GDP, legitimacy, unrest and military are the player\'s own; "target" is the country acted on (a rival or the largest economy).', ''];
    const groups = {};
    for (const row of rows) {
        const key = row.roleId + '\t' + row.actionId;
        (groups[key] = groups[key] || []).push(row);
    }
    const roleIds = settings.roleIds;
    for (const roleId of roleIds) {
        const keys = Object.keys(groups).filter(function (key) { return key.startsWith(roleId + '\t'); });
        if (!keys.length) continue;
        lines.push('## ' + roleId, '');
        const shownColumns = COLUMNS.filter(function (column) { return keys.some(function (key) { return groups[key].some(function (row) { return row[column[0]][column[1]] !== undefined; }); }); });
        lines.push('| action | category | cost | success | n | ' + shownColumns.map(function (column) { return column[2]; }).join(' | ') + ' |');
        lines.push('|' + ' --- |'.repeat(5 + shownColumns.length));
        const summaries = keys.map(function (key) {
            const groupRows = groups[key];
            const meanCost = meanOf(groupRows.map(function (row) { return row.cost; }));
            const scale = meanCost > 0 ? 100 / meanCost : 1;
            const cells = shownColumns.map(function (column) {
                const measureName = column[1];
                const values = groupRows.map(function (row) { return row[column[0]][measureName]; }).filter(function (value) { return value !== undefined && Number.isFinite(value); }).map(function (value) { return value * scale; });
                if (!values.length) return { text: '', mean: NaN };
                const mean = meanOf(values);
                const standardError = spreadOf(values) / Math.sqrt(values.length);
                const digits = measureName === 'score' ? 3 : 1;
                return { text: formatted(mean, digits) + ' ±' + standardError.toFixed(digits), mean: mean };
            });
            return { key: key, groupRows: groupRows, meanCost: meanCost, cells: cells };
        });
        const sortColumnIndex = shownColumns.findIndex(function (column) { return column[0] === 'difference' && column[1] === 'score'; });
        summaries.sort(function (first, second) { return (second.cells[sortColumnIndex].mean || 0) - (first.cells[sortColumnIndex].mean || 0); });
        for (const summary of summaries) {
            const groupRows = summary.groupRows;
            const successShare = groupRows.filter(function (row) { return row.success; }).length / groupRows.length;
            lines.push('| ' + groupRows[0].actionId + ' | ' + groupRows[0].category + ' | ' + Math.round(summary.meanCost) + ' | ' + Math.round(100 * successShare) + '% | ' + groupRows.length + ' | '
                + summary.cells.map(function (cell) { return cell.text; }).join(' | ') + ' |');
        }
        lines.push('');
    }
    return lines.join('\n') + '\n';
}

// ── Workers ──

if (isMainThread) {
    const argumentList = process.argv.slice(2);
    const roleIds = optionValue(argumentList, 'roles', DEFAULT_ROLES.join(',')).split(',');
    const seedCount = Number(optionValue(argumentList, 'seeds', 3));
    const startSeasons = optionValue(argumentList, 'starts', '4,16').split(',').map(Number);
    const seasonCount = Number(optionValue(argumentList, 'seasons', 24));
    const outputPath = optionValue(argumentList, 'out', null);
    const actionsOption = optionValue(argumentList, 'actions', null);
    const onlyActionIds = actionsOption ? actionsOption.split(',') : null;
    const grantOption = optionValue(argumentList, 'grant', null);
    const grantedTechIds = grantOption ? grantOption.split(',') : [];
    const setupOption = optionValue(argumentList, 'setup', null);
    const setupActionIds = setupOption ? setupOption.split(',') : [];
    const jobs = [];
    for (const roleId of roleIds) for (let seed = 1; seed <= seedCount; seed++) for (const startSeason of startSeasons) {
        jobs.push({ roleId: roleId, seed: seed, startSeason: startSeason, seasonCount: seasonCount, onlyActionIds: onlyActionIds, grantedTechIds: grantedTechIds, setupActionIds: setupActionIds });
    }
    const workerCount = Math.max(1, Math.min(jobs.length, cpus().length - 1));
    const rows = [];
    let nextJobIndex = 0;
    let finishedJobCount = 0;
    const startedMilliseconds = Date.now();
    await new Promise(function (resolve, reject) {
        let liveWorkerCount = workerCount;
        for (let workerIndex = 0; workerIndex < workerCount; workerIndex++) {
            const worker = new Worker(fileURLToPath(import.meta.url), { workerData: {} });
            function giveNextJob() {
                if (nextJobIndex >= jobs.length) { worker.postMessage(null); return; }
                worker.postMessage(jobs[nextJobIndex++]);
            }
            worker.on('message', function (message) {
                if (message.rows) {
                    for (const row of message.rows) rows.push(row);
                    finishedJobCount += 1;
                    process.stderr.write('job ' + finishedJobCount + '/' + jobs.length + ' (' + message.job.roleId + ' seed ' + message.job.seed + ' start ' + message.job.startSeason + ') '
                        + Math.round((Date.now() - startedMilliseconds) / 1000) + 's\n');
                }
                giveNextJob();
            });
            worker.on('error', reject);
            worker.on('exit', function () { liveWorkerCount -= 1; if (liveWorkerCount === 0) resolve(); });
        }
    });
    const markdown = summaryMarkdown(rows, { roleIds: roleIds, seedCount: seedCount, startSeasons: startSeasons, seasonCount: seasonCount });
    if (outputPath) {
        writeFileSync(outputPath, markdown);
        writeFileSync(outputPath.replace(/\.md$/, '') + '.json', JSON.stringify(rows));
    }
    process.stdout.write(markdown);
} else {
    parentPort.on('message', function (job) {
        if (!job) { process.exit(0); }
        let rows = [];
        try { rows = runJob(job); } catch (error) { process.stderr.write('job failed ' + job.roleId + ' ' + job.seed + ': ' + error.stack + '\n'); }
        parentPort.postMessage({ job: job, rows: rows });
    });
    parentPort.postMessage({});
}
