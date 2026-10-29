// Automated playtests: runs paired games (same seed) with different bot personalities for every role,
// measures playability metrics and checks them against the targets in design/GAME_SYSTEMS.md.
// Usage: node tools/playtest.mjs [--seeds 4] [--workers 6] [--roles state-democracy,corporation] [--out playtests/latest]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadGameData, PROJECT_DIRECTORY } from './loadGameData.mjs';
import { createGame, endTurn, playTurnForActor, computeScore, listCountries } from '../engine/index.js';
import { POLITICAL_IDEOLOGIES, COUNTRY_PARAMETER_BOUNDS } from '../engine/schema.js';

export const ROLES = [
    { role: 'state-democracy', entities: ['USA', 'EU', 'IND', 'BRA', 'JPN', 'UKR'] },
    { role: 'state-authoritarian', entities: ['CHN', 'RUS', 'IRN', 'SAU', 'TUR', 'EGY'] },
    { role: 'state-totalitarian', entities: ['PRK'] },
    { role: 'state-alib', entities: ['SGP'] },
    { role: 'corporation', entities: ['google', 'openai', 'huawei', 'tata', 'samsung', 'tiktok'] },
    { role: 'nsa', entities: ['catholic', 'mars', 'green', 'alqaeda', 'opensoc', 'islamic', 'wagner', 'buddhist'] },
];
const PERSONALITIES = ['smart', 'random', 'passive'];

// ── One game ────────────────────────────────────────────────────────────────

function policyDivergence(world) {
    const vectors = {};
    for (const country of listCountries(world)) {
        const vector = [country.aiPolicy / 2, country.welfare, country.surveillance / 100, country.internetOpenness];
        (vectors[country.regime] = vectors[country.regime] || []).push(vector);
    }
    function centroid(list) {
        const sum = [0, 0, 0, 0];
        for (const vector of list) for (let index = 0; index < 4; index++) sum[index] += vector[index];
        return sum.map(function (value) { return value / list.length; });
    }
    function distance(first, second) {
        let total = 0;
        for (let index = 0; index < 4; index++) total += (first[index] - second[index]) ** 2;
        return Math.sqrt(total);
    }
    const groups = Object.values(vectors).filter(function (list) { return list.length >= 2; });
    if (groups.length < 2) return null;
    const centroids = groups.map(centroid);
    let within = 0;
    let withinCount = 0;
    groups.forEach(function (list, groupIndex) {
        for (const vector of list) { within += distance(vector, centroids[groupIndex]); withinCount++; }
    });
    let between = 0;
    let betweenCount = 0;
    for (let first = 0; first < centroids.length; first++) {
        for (let second = first + 1; second < centroids.length; second++) { between += distance(centroids[first], centroids[second]); betweenCount++; }
    }
    return (between / betweenCount) / Math.max(0.01, within / withinCount);
}

function sanityProblems(world) {
    const problems = [];
    for (const country of listCountries(world)) {
        for (const parameterName of Object.keys(COUNTRY_PARAMETER_BOUNDS)) {
            const value = country[parameterName];
            const bounds = COUNTRY_PARAMETER_BOUNDS[parameterName];
            if (typeof value !== 'number' || Number.isNaN(value)) problems.push(country.id + '.' + parameterName + ' is NaN');
            else if (value < bounds.minimum - 1e-6 || value > bounds.maximum + 1e-6) problems.push(country.id + '.' + parameterName + ' out of bounds ' + value);
        }
        let politicsTotal = 0;
        for (const ideology of POLITICAL_IDEOLOGIES) politicsTotal += country.politics[ideology];
        if (Math.abs(politicsTotal - 1) > 0.01) problems.push(country.id + ' politics sum ' + politicsTotal.toFixed(3));
    }
    return problems;
}

export function runGame(gameData, settings) {
    const world = createGame(gameData, { playerId: settings.entity, seed: settings.seed, autoResearch: true, maxTurns: settings.maxTurns || 30 });
    const startFamily = {};
    for (const country of listCountries(world)) startFamily[country.id] = country.regime === 'democracy' || country.regime === 'alib' ? 'free' : 'autocratic';
    const startRegimes = {};
    for (const country of listCountries(world)) startRegimes[country.id] = country.regime;
    const player = world.player;
    let earned = 0;
    let spent = 0;
    let zeroActionTurns = 0;
    let turnsPlayed = 0;
    let peakUnemployment = 0;
    const playerActionCounts = {};
    while (world.status === 'running') {
        const actor = world.countries[player.id] || world.corporations[player.id] || world.nonStateActors[player.id];
        earned += actor.income;
        const before = actor.powerPoints;
        const performed = playTurnForActor(world, player.id, settings.personality);
        spent += before - actor.powerPoints;
        if (!performed.length) zeroActionTurns++;
        for (const action of performed) playerActionCounts[action.actionId] = (playerActionCounts[action.actionId] || 0) + 1;
        turnsPlayed++;
        endTurn(world, gameData);
        const latest = world.stats.history[world.stats.history.length - 1];
        peakUnemployment = Math.max(peakUnemployment, latest.meanUnemployment);
    }

    const playerActions = Object.values(playerActionCounts).reduce(function (sum, count) { return sum + count; }, 0);
    const topActionCount = Math.max(0, ...Object.values(playerActionCounts));
    const eventCounts = {};
    for (const fired of world.stats.eventsFired) eventCounts[fired.eventId] = (eventCounts[fired.eventId] || 0) + 1;
    const regimeCounts = {};
    for (const country of listCountries(world)) regimeCounts[country.regime] = (regimeCounts[country.regime] || 0) + 1;
    const playerCountryId = world.countries[player.id] ? player.id : null;
    const eventsTouchingPlayer = world.stats.eventsFired.filter(function (fired) {
        return fired.targetId === player.id || fired.targetId === 'world' || (playerCountryId === null && player.type === 'corporation' && fired.targetId === world.corporations[player.id].home);
    }).length;
    const lastHistory = world.stats.history[world.stats.history.length - 1];
    const score = computeScore(world, player.id);
    const peerIds = Object.keys(world.countries).concat(Object.keys(world.corporations), Object.keys(world.nonStateActors))
        .filter(function (actorId) { return (world.countries[actorId] ? 'state' : world.corporations[actorId] ? 'corporation' : 'nsa') === player.type; })
        .filter(function (actorId) { return player.type !== 'state' || startFamily[actorId] === startFamily[player.id]; });
    const peerScores = peerIds.map(function (actorId) { return computeScore(world, actorId).score; }).sort(function (first, second) { return second - first; });
    const peerRank = peerScores.indexOf(score.score) + 1;

    return {
        role: settings.role, entity: settings.entity, seed: settings.seed, personality: settings.personality,
        turnsPlayed: turnsPlayed, endReason: world.endReason, ending: world.ending,
        score: score.score, indicators: score.indicators, peerRank: peerRank, peerCount: peerIds.length,
        topHalf: peerRank <= Math.ceil(peerIds.length / 2),
        survived: player.type !== 'state' || !world.countries[player.id].ousted,
        actionsPerTurn: playerActions / Math.max(1, turnsPlayed),
        zeroActionTurnShare: zeroActionTurns / Math.max(1, turnsPlayed),
        spentShare: earned > 0 ? spent / earned : 0,
        distinctActions: Object.keys(playerActionCounts).length,
        topActionShare: playerActions ? topActionCount / playerActions : 0,
        playerActionCounts: playerActionCounts,
        regimeChanges: world.stats.regimeChanges.length,
        countriesChangedIdeology: listCountries(world).filter(function (country) { return country.regime !== startRegimes[country.id]; }).length,
        largestRegimeShare: Math.max(...Object.values(regimeCounts)) / listCountries(world).length,
        finalRegimes: regimeCounts,
        meanAiAdoptionEnd: lastHistory.meanAiAdoption,
        peakMeanUnemployment: peakUnemployment,
        meanTraditionEnd: lastHistory.meanTradition,
        meanUnrestEnd: lastHistory.meanUnrest,
        agiProgressEnd: lastHistory.agiProgress,
        aiRiskEnd: lastHistory.aiRisk,
        eventsFired: world.stats.eventsFired.length,
        eventsPerTurn: world.stats.eventsFired.length / Math.max(1, turnsPlayed),
        tribulations: world.stats.eventsFired.filter(function (fired) { return fired.category === 'tribulation'; }).length,
        distinctEvents: Object.keys(eventCounts).length,
        topEventShare: world.stats.eventsFired.length ? Math.max(...Object.values(eventCounts)) / world.stats.eventsFired.length : 0,
        topEvents: Object.entries(eventCounts).sort(function (first, second) { return second[1] - first[1]; }).slice(0, 5),
        eventsTouchingPlayer: eventsTouchingPlayer,
        revolutions: world.stats.revolutions, coups: world.stats.coups,
        regimeChangeCauses: world.stats.regimeChanges.reduce(function (counts, change) { const cause = change.cause.replace(/ by .*/, '').replace(/^(revolution|election).*/, '$1'); counts[cause] = (counts[cause] || 0) + 1; return counts; }, {}),
        warsStarted: world.nextWarId - 2,
        policyDivergence: policyDivergence(world),
        sanityProblems: sanityProblems(world).slice(0, 5),
    };
}

// ── Aggregation and targets ─────────────────────────────────────────────────

function mean(values) {
    const numbers = values.filter(function (value) { return typeof value === 'number' && !Number.isNaN(value); });
    return numbers.length ? numbers.reduce(function (sum, value) { return sum + value; }, 0) / numbers.length : null;
}

const TARGETS = [
    { metric: 'actionsPerTurn', label: 'Player actions per turn (smart)', scope: 'smart', minimum: 3, maximum: 7 },
    { metric: 'zeroActionTurnShare', label: 'Turns with zero actions (smart)', scope: 'smart', maximum: 0.1 },
    { metric: 'spentShare', label: 'PP spent / earned (smart)', scope: 'smart', minimum: 0.75 },
    { metric: 'distinctActions', label: 'Distinct action types per game (smart)', scope: 'smart', minimum: 6 },
    { metric: 'topActionShare', label: 'Top action share (smart)', scope: 'smart', maximum: 0.35 },
    { metric: 'regimeChanges', label: 'Regime changes per game', scope: 'all', minimum: 3, maximum: 12 },
    { metric: 'warsStarted', label: 'Wars started per game', scope: 'all', minimum: 0.5, maximum: 4 },
    { metric: 'countriesChangedIdeology', label: 'Countries ending under a new ideology', scope: 'all', minimum: 3, maximum: 12 },
    { metric: 'largestRegimeShare', label: 'Largest regime share at end', scope: 'all', maximum: 0.7 },
    { metric: 'meanAiAdoptionEnd', label: 'World mean AI adoption at end', scope: 'all', minimum: 0.4 },
    { metric: 'peakMeanUnemployment', label: 'Peak world mean unemployment', scope: 'all', minimum: 0.08, maximum: 0.25 },
    { metric: 'eventsPerTurn', label: 'Events per turn (world)', scope: 'all', minimum: 3, maximum: 9 },
    { metric: 'tribulations', label: 'Tribulation events per game (world)', scope: 'all', minimum: 30, maximum: 120 },
    { metric: 'eventsTouchingPlayer', label: 'Events touching the player per game', scope: 'smart', minimum: 6, maximum: 30 },
    { metric: 'distinctEvents', label: 'Distinct events per game', scope: 'all', minimum: 20 },
    { metric: 'topEventShare', label: 'Top event share of fired', scope: 'all', maximum: 0.12 },
    { metric: 'policyDivergence', label: 'Policy divergence (between/within)', scope: 'all', minimum: 1.5 },
];

function evaluateTargets(results) {
    const rows = [];
    for (const target of TARGETS) {
        const pool = target.scope === 'smart' ? results.filter(function (result) { return result.personality === 'smart'; }) : results;
        const value = mean(pool.map(function (result) { return result[target.metric]; }));
        const pass = value !== null && (target.minimum === undefined || value >= target.minimum) && (target.maximum === undefined || value <= target.maximum);
        rows.push({ label: target.label, value: value, minimum: target.minimum, maximum: target.maximum, pass: pass });
    }
    // Role-level targets.
    for (const roleEntry of ROLES) {
        const smart = results.filter(function (result) { return result.role === roleEntry.role && result.personality === 'smart'; });
        if (!smart.length) continue;
        const successRate = smart.filter(function (result) { return result.topHalf && result.survived; }).length / smart.length;
        rows.push({ label: 'Success rate (top half of peers, survived) — ' + roleEntry.role, value: successRate, minimum: 0.35, maximum: 0.8, pass: successRate >= 0.35 && successRate <= 0.8 });
        const paired = smart.map(function (smartResult) {
            const randomResult = results.find(function (candidate) {
                return candidate.personality === 'random' && candidate.entity === smartResult.entity && candidate.seed === smartResult.seed;
            });
            return randomResult ? (smartResult.score > randomResult.score ? 1 : 0) : null;
        }).filter(function (value) { return value !== null; });
        const beatRandom = mean(paired);
        rows.push({ label: 'Smart beats random — ' + roleEntry.role, value: beatRandom, minimum: 0.7, pass: beatRandom !== null && beatRandom >= 0.7 });
        if (roleEntry.role.startsWith('state')) {
            const survival = smart.filter(function (result) { return result.survived; }).length / smart.length;
            rows.push({ label: 'Survival rate (smart) — ' + roleEntry.role, value: survival, minimum: 0.5, maximum: 0.9, pass: survival >= 0.5 && survival <= 0.9 });
        }
    }
    const sanity = results.filter(function (result) { return result.sanityProblems.length; });
    rows.push({ label: 'Games with sanity problems', value: sanity.length, maximum: 0, pass: sanity.length === 0 });
    return rows;
}

function formatNumber(value) {
    if (value === null || value === undefined) return '—';
    return Math.abs(value) >= 10 ? value.toFixed(1) : value.toFixed(3);
}

function buildReport(results, rows, elapsedSeconds) {
    const lines = [];
    lines.push('# Playtest report');
    lines.push('');
    lines.push(results.length + ' games · ' + elapsedSeconds.toFixed(0) + ' s · ' + rows.filter(function (row) { return row.pass; }).length + '/' + rows.length + ' targets met');
    lines.push('');
    lines.push('| Target | Value | Range | |');
    lines.push('| --- | --- | --- | --- |');
    for (const row of rows) {
        const range = (row.minimum !== undefined ? '≥ ' + row.minimum : '') + (row.minimum !== undefined && row.maximum !== undefined ? ', ' : '') + (row.maximum !== undefined ? '≤ ' + row.maximum : '');
        lines.push('| ' + row.label + ' | ' + formatNumber(row.value) + ' | ' + range + ' | ' + (row.pass ? '✅' : '❌') + ' |');
    }
    lines.push('');
    lines.push('## By role and personality');
    lines.push('');
    lines.push('| Role | Personality | Games | Score | Survived | Actions/turn | Distinct | Top share | Turns |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const roleEntry of ROLES) {
        for (const personality of PERSONALITIES) {
            const pool = results.filter(function (result) { return result.role === roleEntry.role && result.personality === personality; });
            if (!pool.length) continue;
            lines.push('| ' + roleEntry.role + ' | ' + personality + ' | ' + pool.length + ' | ' + formatNumber(mean(pool.map(function (result) { return result.score; })))
                + ' | ' + formatNumber(pool.filter(function (result) { return result.survived; }).length / pool.length)
                + ' | ' + formatNumber(mean(pool.map(function (result) { return result.actionsPerTurn; })))
                + ' | ' + formatNumber(mean(pool.map(function (result) { return result.distinctActions; })))
                + ' | ' + formatNumber(mean(pool.map(function (result) { return result.topActionShare; })))
                + ' | ' + formatNumber(mean(pool.map(function (result) { return result.turnsPlayed; }))) + ' |');
        }
    }
    lines.push('');
    lines.push('## Smart-bot action mix per role');
    lines.push('');
    for (const roleEntry of ROLES) {
        const totals = {};
        for (const result of results.filter(function (candidate) { return candidate.role === roleEntry.role && candidate.personality === 'smart'; })) {
            for (const actionId of Object.keys(result.playerActionCounts)) totals[actionId] = (totals[actionId] || 0) + result.playerActionCounts[actionId];
        }
        const sum = Object.values(totals).reduce(function (total, count) { return total + count; }, 0);
        const mix = Object.entries(totals).sort(function (first, second) { return second[1] - first[1]; })
            .map(function (entry) { return entry[0] + ' ' + (100 * entry[1] / Math.max(1, sum)).toFixed(0) + '%'; }).join(', ');
        lines.push('- **' + roleEntry.role + '**: ' + mix);
    }
    lines.push('');
    lines.push('## World');
    lines.push('');
    const endings = {};
    for (const result of results) endings[result.ending || result.endReason] = (endings[result.ending || result.endReason] || 0) + 1;
    lines.push('- Endings: ' + JSON.stringify(endings));
    lines.push('- Mean revolutions ' + formatNumber(mean(results.map(function (result) { return result.revolutions; }))) + ', coups ' + formatNumber(mean(results.map(function (result) { return result.coups; })))
        + ', wars started ' + formatNumber(mean(results.map(function (result) { return result.warsStarted; }))) + ', countries changing ideology ' + formatNumber(mean(results.map(function (result) { return result.countriesChangedIdeology; }))));
    lines.push('- Mean end: tradition ' + formatNumber(mean(results.map(function (result) { return result.meanTraditionEnd; }))) + ', unrest ' + formatNumber(mean(results.map(function (result) { return result.meanUnrestEnd; })))
        + ', AGI progress ' + formatNumber(mean(results.map(function (result) { return result.agiProgressEnd; }))) + ', AI risk ' + formatNumber(mean(results.map(function (result) { return result.aiRiskEnd; }))));
    const topEvents = {};
    for (const result of results) for (const entry of result.topEvents) topEvents[entry[0]] = (topEvents[entry[0]] || 0) + entry[1];
    lines.push('- Most frequent events: ' + Object.entries(topEvents).sort(function (first, second) { return second[1] - first[1]; }).slice(0, 8).map(function (entry) { return entry[0] + ' (' + entry[1] + ')'; }).join(', '));
    const regimeTotals = {};
    for (const result of results) for (const regime of Object.keys(result.finalRegimes)) regimeTotals[regime] = (regimeTotals[regime] || 0) + result.finalRegimes[regime] / results.length;
    lines.push('- Mean final regimes: ' + Object.entries(regimeTotals).map(function (entry) { return entry[0] + ' ' + entry[1].toFixed(1); }).join(', '));
    const causes = {};
    for (const result of results) for (const cause of Object.keys(result.regimeChangeCauses || {})) causes[cause] = (causes[cause] || 0) + result.regimeChangeCauses[cause] / results.length;
    lines.push('- Regime changes by cause (per game): ' + Object.entries(causes).sort(function (first, second) { return second[1] - first[1]; }).map(function (entry) { return entry[0] + ' ' + entry[1].toFixed(2); }).join(', '));
    const sanity = results.filter(function (result) { return result.sanityProblems.length; });
    if (sanity.length) lines.push('- Sanity problems: ' + JSON.stringify(sanity[0].sanityProblems));
    return lines.join('\n');
}

// ── Orchestration ───────────────────────────────────────────────────────────

function parseArguments() {
    const settings = { seeds: 3, workers: Math.max(1, cpus().length - 1), roles: null, out: join(PROJECT_DIRECTORY, 'playtests', 'latest'), entitiesPerRole: 3 };
    const argumentList = process.argv.slice(2);
    for (let index = 0; index < argumentList.length; index += 2) {
        const key = argumentList[index].replace(/^--/, '');
        const value = argumentList[index + 1];
        if (key === 'seeds') settings.seeds = Number(value);
        else if (key === 'workers') settings.workers = Number(value);
        else if (key === 'roles') settings.roles = value.split(',');
        else if (key === 'out') settings.out = value;
        else if (key === 'entities') settings.entitiesPerRole = Number(value);
    }
    return settings;
}

if (isMainThread && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const settings = parseArguments();
    const jobs = [];
    for (const roleEntry of ROLES) {
        if (settings.roles && !settings.roles.includes(roleEntry.role)) continue;
        for (let seedIndex = 0; seedIndex < settings.seeds; seedIndex++) {
            const entity = roleEntry.entities[seedIndex % Math.min(roleEntry.entities.length, settings.entitiesPerRole * 2)];
            const seed = 1000 + seedIndex * 7919;
            for (const personality of PERSONALITIES) jobs.push({ role: roleEntry.role, entity: entity, seed: seed, personality: personality });
        }
    }
    const started = Date.now();
    const results = [];
    let nextJob = 0;
    const workerCount = Math.min(settings.workers, jobs.length);
    console.log('Running ' + jobs.length + ' games on ' + workerCount + ' workers…');
    await new Promise(function (resolve, reject) {
        let finishedWorkers = 0;
        for (let workerIndex = 0; workerIndex < workerCount; workerIndex++) {
            const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { isWorker: true } });
            function sendNext() {
                if (nextJob < jobs.length) worker.postMessage(jobs[nextJob++]);
                else worker.postMessage(null);
            }
            worker.on('message', function (message) {
                if (message.result) {
                    results.push(message.result);
                    if (results.length % 10 === 0) console.log('  ' + results.length + '/' + jobs.length);
                }
                sendNext();
            });
            worker.on('error', reject);
            worker.on('exit', function () { finishedWorkers++; if (finishedWorkers === workerCount) resolve(); });
            sendNext();
        }
    });
    const rows = evaluateTargets(results);
    const report = buildReport(results, rows, (Date.now() - started) / 1000);
    mkdirSync(dirname(settings.out + '.md'), { recursive: true });
    writeFileSync(settings.out + '.md', report);
    writeFileSync(settings.out + '.json', JSON.stringify(results, null, 1));
    console.log(report);
} else if (!isMainThread && workerData && workerData.isWorker) {
    const gameData = loadGameData();
    parentPort.on('message', function (job) {
        if (!job) { process.exit(0); }
        try {
            parentPort.postMessage({ result: runGame(gameData, job) });
        } catch (error) {
            parentPort.postMessage({ result: Object.assign({}, job, { error: String(error.stack || error), sanityProblems: ['crash: ' + error.message], playerActionCounts: {}, topEvents: [], finalRegimes: {} }) });
        }
    });
}
