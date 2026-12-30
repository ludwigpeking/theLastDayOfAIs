// Runs worlds without a player from 2027 until they settle — the treaty that ends the age of AI (accord), or the end
// of humanity (ruin) — or reach the last year, and prints the history of each: when the ages and events came, how
// many wars and civil wars, how the economy grew, the stages the world passed through, and how it ended.
// It is the measure of the timeline (design/REVISION_PLAN.md).
// Usage: node tools/historytest.mjs [--seeds 20] [--first 1] [--workers 6] [--last-year 2150] [--verbose]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadGameData } from './loadGameData.mjs';
import { createGame, endTurn, listCountries, START_YEAR, TURNS_PER_YEAR } from '../engine/index.js';
import { worldMeasuresOf } from '../engine/history.js';

const argumentList = process.argv.slice(2);
function optionValue(name, fallback) {
    const index = argumentList.indexOf('--' + name);
    return index >= 0 ? argumentList[index + 1] : fallback;
}

function yearOfTurn(turn) { return START_YEAR + Math.floor((turn - 1) / TURNS_PER_YEAR); }
function worldGdpOf(world) {
    let total = 0;
    for (const country of listCountries(world)) total += country.gdp;
    return total;
}

// Plays one world to its end and returns the facts of its history.
const LAST_YEAR = Number(optionValue('last-year', 2150));
const ECONOMY_MEASURED_YEAR = 2055;
function runWorld(gameData, seed) {
    const world = createGame(gameData, { seed: seed, autoResearch: true, maxTurns: (LAST_YEAR - START_YEAR) * TURNS_PER_YEAR });
    const startingWorldGdp = worldGdpOf(world);
    const startingGdpByCountry = {};
    for (const country of listCountries(world)) startingGdpByCountry[country.id] = country.gdp;
    const facts = {
        seed: seed, thresholdYear: null, firstMachineYear: null, firstRisingYear: null, breachYear: null, displacementYear: null,
        worldGdpAfterFiveYears: null, worldGdpIn2055: null, problems: [],
    };
    while (world.status === 'running') {
        endTurn(world, gameData);
        if (!facts.thresholdYear && world.thresholdTurn) facts.thresholdYear = world.year;
        if (!facts.firstMachineYear && world.machines && world.machines.firstTurn) facts.firstMachineYear = world.year;
        if (!facts.firstRisingYear && (world.civilWars || []).some(function (civilWar) { return civilWar.kind === 'machines'; })) facts.firstRisingYear = world.year;
        if (!facts.breachYear && world.breachTurn) facts.breachYear = world.year;
        if (!facts.displacementYear) {
            // The displacement has begun when a tenth of the people of the large economies are out of work.
            const largeEconomies = listCountries(world).filter(function (country) { return country.type === 'major'; });
            let unemployedPeople = 0;
            let people = 0;
            for (const country of largeEconomies) { unemployedPeople += country.unemployment * country.population; people += country.population; }
            if (people > 0 && unemployedPeople / people >= 0.1) facts.displacementYear = world.year;
        }
        if (world.turn === 5 * TURNS_PER_YEAR + 1) facts.worldGdpAfterFiveYears = worldGdpOf(world);
        if (world.turn === (ECONOMY_MEASURED_YEAR - START_YEAR) * TURNS_PER_YEAR + 1) { facts.worldGdpIn2055 = worldGdpOf(world); facts.worldWarsBy2055 = world.stats.worldWars || 0; }
        for (const country of listCountries(world)) {
            if (Number.isNaN(country.gdp) || Number.isNaN(country.legitimacy) || Number.isNaN(country.unrest)) { facts.problems.push('NaN in ' + country.id + ' in ' + world.year); world.status = 'ended'; }
        }
    }
    const warStarts = world.log.filter(function (entry) { return entry.kind === 'war' && /^WAR: /.test(entry.text); });
    const straitWar = warStarts.find(function (entry) { return entry.actorId === 'CHN' && entry.targetId === 'TWN'; });
    facts.endYear = world.year;
    facts.endReason = world.endReason;
    facts.finale = world.finale ? world.finale.id : (world.ending || world.endReason || 'none');
    facts.warCount = warStarts.length;
    facts.worldWarCount = world.stats.worldWars || 0;
    if (facts.worldWarsBy2055 === undefined) facts.worldWarsBy2055 = facts.worldWarCount;
    facts.historyYears = world.year - START_YEAR;
    facts.straitWarYear = straitWar ? yearOfTurn(straitWar.turn) : null;
    facts.warEndings = world.stats.warEndings || {};
    facts.nuclearStrikes = world.stats.nuclearStrikes || 0;
    facts.machineStateCount = listCountries(world).filter(function (country) { return Boolean(country.machineRule); }).length;
    facts.worldGdpMultiple = (facts.worldGdpIn2055 || worldGdpOf(world)) / startingWorldGdp;
    facts.stageIds = world.finale && world.finale.stages ? world.finale.stages.map(function (stage) { return stage.id; }) : [];
    facts.stagesText = world.finale && world.finale.stages ? world.finale.stages.map(function (stage) { return stage.id + ' ' + stage.year; }).join(' → ') : '';
    facts.civilWarCount = (world.stats.civilWarResults || []).length;
    facts.machineTakeovers = world.stats.machineTakeovers || 0;
    const risingResults = (world.stats.civilWarResults || []).filter(function (result) { return result.kind === 'machines'; });
    facts.risingCount = risingResults.length;
    facts.risingsWonByMachines = risingResults.filter(function (result) { return result.outcome === 'rebels'; }).length;
    facts.greatPowersTakenText = risingResults.filter(function (result) { return result.outcome === 'rebels' && world.countries[result.countryId] && world.countries[result.countryId].type === 'major'; })
        .map(function (result) { return result.countryId + ' ' + yearOfTurn(result.turn); }).join(', ');
    facts.machineCollapses = world.stats.machineCollapses || 0;
    facts.catastrophes = world.stats.catastrophes || 0;
    facts.peopleShare = listCountries(world).reduce(function (sum, country) { return sum + country.population; }, 0) / world.history.startPopulation;
    facts.boomGrowthPerYear = facts.worldGdpAfterFiveYears ? Math.pow(facts.worldGdpAfterFiveYears / startingWorldGdp, 1 / 5) - 1 : null;
    const usa = world.countries.USA;
    const china = world.countries.CHN;
    facts.usaGdpMultiple = usa ? usa.gdp / startingGdpByCountry.USA : null;
    facts.chinaGdpMultiple = china ? china.gdp / startingGdpByCountry.CHN : null;
    facts.unreasonedWars = warStarts.filter(function (entry) { return entry.reasoned === false; }).length;
    facts.forks = world.finale && world.finale.forks ? world.finale.forks : null;
    const measures = worldMeasuresOf(world);
    facts.endMeasures = { free: measures.freePopulationShare, machine: measures.machineShare, autocracy: measures.autocracyPopulationShare, treaty: measures.treatyLevel };
    return facts;
}

if (!isMainThread) {
    const gameData = loadGameData();
    parentPort.on('message', function (seed) { parentPort.postMessage(runWorld(gameData, seed)); });
} else {
    const seedCount = Number(optionValue('seeds', 20));
    const firstSeed = Number(optionValue('first', 1));
    const workerCount = Math.min(seedCount, Number(optionValue('workers', Math.max(1, Math.min(8, cpus().length - 2)))));
    const isVerbose = argumentList.includes('--verbose');
    const pendingSeeds = [];
    for (let seed = firstSeed; seed < firstSeed + seedCount; seed++) pendingSeeds.push(seed);
    const results = [];
    const startedAt = Date.now();

    await new Promise(function (resolve) {
        let runningWorkers = 0;
        for (let workerIndex = 0; workerIndex < workerCount; workerIndex++) {
            const worker = new Worker(fileURLToPath(import.meta.url), { workerData: {} });
            runningWorkers++;
            let seedInWork = null;
            const giveNext = function () {
                if (pendingSeeds.length) { seedInWork = pendingSeeds.shift(); worker.postMessage(seedInWork); }
                else { worker.terminate(); runningWorkers--; if (!runningWorkers) resolve(); }
            };
            worker.on('message', function (facts) { results.push(facts); giveNext(); });
            // A world that throws counts as a world with an error (the "no errors" check fails), not as a world never run.
            worker.on('error', function (error) {
                console.error('worker failed on seed ' + seedInWork + ': ' + error.stack);
                results.push({ seed: seedInWork, problems: ['crashed: ' + error.message], crashed: true });
                runningWorkers--;
                if (!runningWorkers) resolve();
            });
            giveNext();
        }
    });

    results.sort(function (first, second) { return first.seed - second.seed; });
    const crashedResults = results.filter(function (facts) { return facts.crashed; });
    for (const facts of crashedResults) console.log('seed ' + facts.seed + ' CRASHED: ' + facts.problems.join('; '));
    const completedResults = results.filter(function (facts) { return !facts.crashed; });
    function show(value) { return value === null || value === undefined ? '  — ' : String(value); }
    console.log('seed  displ. breach thresh. machine  strait  wars  civil  WW  nukes  machines  2055×  boom%/y  USA×  CHN×  end   how it ended');
    for (const facts of completedResults) {
        console.log(String(facts.seed).padStart(4) + '  ' + show(facts.displacementYear).padStart(6) + ' ' + show(facts.breachYear).padStart(6) + ' ' + show(facts.thresholdYear).padStart(7)
            + ' ' + show(facts.firstMachineYear).padStart(7) + ' ' + show(facts.straitWarYear).padStart(7) + ' ' + String(facts.warCount).padStart(5) + ' ' + String(facts.civilWarCount).padStart(6) + ' ' + String(facts.worldWarCount).padStart(3)
            + ' ' + String(facts.nuclearStrikes).padStart(6) + ' ' + String(facts.machineStateCount).padStart(9) + ' ' + facts.worldGdpMultiple.toFixed(1).padStart(7)
            + ' ' + (facts.boomGrowthPerYear === null ? '—' : (100 * facts.boomGrowthPerYear).toFixed(1)).padStart(8) + ' ' + show(facts.usaGdpMultiple && facts.usaGdpMultiple.toFixed(1)).padStart(5)
            + ' ' + show(facts.chinaGdpMultiple && facts.chinaGdpMultiple.toFixed(1)).padStart(5) + '  ' + facts.endYear + '  ' + (facts.endReason === 'time' ? 'still running, in ' + facts.finale : facts.finale)
            + (facts.problems.length ? '   !! ' + facts.problems.join('; ') : ''));
        if (isVerbose) console.log('        stages: ' + facts.stagesText + ' · machine risings ' + facts.risingCount + ' (machines won ' + facts.risingsWonByMachines + '), takeovers ' + facts.machineTakeovers + ', collapses ' + facts.machineCollapses + (facts.greatPowersTakenText ? ' (great powers: ' + facts.greatPowersTakenText + ')' : '') + ' · AI catastrophes ' + facts.catastrophes + ', people ' + Math.round(100 * facts.peopleShare) + '%');
        if (isVerbose && facts.endMeasures) console.log('        at the end: free people ' + Math.round(100 * facts.endMeasures.free) + '%, machine economy ' + Math.round(100 * facts.endMeasures.machine) + '%, people under autocracy ' + Math.round(100 * facts.endMeasures.autocracy) + '%, treaty ' + Math.round(100 * facts.endMeasures.treaty) + '%');
        if (isVerbose && facts.forks) console.log('        forks: ' + Object.keys(facts.forks).map(function (forkId) { return forkId + '=' + facts.forks[forkId]; }).join('  '));
    }

    // The checks of the revision plan.
    const worldCount = results.length;
    function countWhere(test) { return results.filter(test).length; }
    const finaleCounts = {};
    for (const facts of completedResults) finaleCounts[facts.endReason === 'time' ? 'unsettled' : facts.finale] = (finaleCounts[facts.endReason === 'time' ? 'unsettled' : facts.finale] || 0) + 1;
    const stageCounts = {};
    for (const facts of completedResults) for (const stageId of new Set(facts.stageIds)) stageCounts[stageId] = (stageCounts[stageId] || 0) + 1;
    const warEndingCounts = {};
    for (const facts of completedResults) for (const endingId of Object.keys(facts.warEndings)) warEndingCounts[endingId] = (warEndingCounts[endingId] || 0) + facts.warEndings[endingId];
    // World wars by 2055, the span the old timeline measured, and over the whole history per thirty years.
    const meanWorldWars = completedResults.reduce(function (sum, facts) { return sum + facts.worldWarsBy2055; }, 0) / Math.max(1, completedResults.length);
    const worldWarsPerThirtyYears = 30 * completedResults.reduce(function (sum, facts) { return sum + facts.worldWarCount; }, 0) / Math.max(1, completedResults.reduce(function (sum, facts) { return sum + facts.historyYears; }, 0));
    const meanWorldMultiple = completedResults.reduce(function (sum, facts) { return sum + facts.worldGdpMultiple; }, 0) / Math.max(1, completedResults.length);
    const boomGrowths = completedResults.filter(function (facts) { return facts.boomGrowthPerYear !== null; }).map(function (facts) { return facts.boomGrowthPerYear; });
    const meanBoomGrowth = boomGrowths.reduce(function (sum, value) { return sum + value; }, 0) / Math.max(1, boomGrowths.length);
    console.log('\nstages passed (worlds): ' + Object.keys(stageCounts).map(function (stageId) { return stageId + ' ' + stageCounts[stageId]; }).join(' · '));
    console.log('how they ended: ' + Object.keys(finaleCounts).sort(function (first, second) { return finaleCounts[second] - finaleCounts[first]; }).map(function (finaleId) { return finaleId + ' ' + finaleCounts[finaleId]; }).join(' · '));
    console.log('war endings: ' + (Object.keys(warEndingCounts).map(function (endingId) { return endingId + ' ' + warEndingCounts[endingId]; }).join(' · ') || 'not recorded'));
    const share = function (count) { return count + ' of ' + worldCount; };
    const checks = [
        ['threshold in 2036–2044', countWhere(function (facts) { return facts.thresholdYear >= 2036 && facts.thresholdYear <= 2044; }), 0.8 * worldCount],
        // A machine movement grows for years before it rises (machines.js), so the first rising comes some years after the Threshold.
        ['first machine rising within 10 years of the threshold', countWhere(function (facts) { return facts.thresholdYear && facts.firstRisingYear && facts.firstRisingYear - facts.thresholdYear <= 10; }), 0.7 * worldCount],
        ['the machines win at least one rising', countWhere(function (facts) { return facts.risingsWonByMachines > 0; }), 0.6 * worldCount],
        ['an AI catastrophe strikes', countWhere(function (facts) { return facts.catastrophes > 0; }), 0.7 * worldCount],
        ['settles (the treaty or the end of humanity) by ' + LAST_YEAR, countWhere(function (facts) { return facts.endReason === 'accord' || facts.endReason === 'ruin'; }), 0.6 * worldCount],
        // A treaty may come early when a world war and catastrophes frighten every great power into it (seed 14: signed in
        // 2042, ended 2046), but rarely: the age of AI should last a generation in nearly every world.
        ['does not settle before 2050', countWhere(function (facts) { return facts.endReason === 'time' || facts.endYear >= 2050; }), 0.95 * worldCount],
        ['passes through at least two stages', countWhere(function (facts) { return new Set(facts.stageIds).size >= 2; }), 0.7 * worldCount],
        ['has a civil war', countWhere(function (facts) { return facts.civilWarCount > 0; }), 0.8 * worldCount],
        ['strait war breaks out', countWhere(function (facts) { return Boolean(facts.straitWarYear); }), 0.6 * worldCount],
        ['at most two world wars by 2055', countWhere(function (facts) { return facts.worldWarsBy2055 <= 2; }), worldCount],
        ['no war without a reason', countWhere(function (facts) { return facts.unreasonedWars === 0; }), worldCount],
        ['world economy in 2055 under 12-fold', countWhere(function (facts) { return facts.worldGdpMultiple < 12; }), worldCount],
        ['no errors', countWhere(function (facts) { return facts.problems.length === 0; }), worldCount],
    ];
    console.log('');
    for (const check of checks) console.log((check[1] >= check[2] ? 'PASS  ' : 'FAIL  ') + check[0] + ': ' + share(check[1]) + ' (needs ' + Math.ceil(check[2]) + ')');
    const ruinedWorldCount = countWhere(function (facts) { return facts.endReason === 'ruin'; });
    console.log((ruinedWorldCount >= 1 && ruinedWorldCount <= 0.4 * worldCount ? 'PASS  ' : 'FAIL  ') + 'humanity ends in some worlds, at most 40%: ' + share(ruinedWorldCount));
    console.log((Object.keys(stageCounts).length >= 4 ? 'PASS  ' : 'FAIL  ') + 'at least 4 different stages across the worlds: ' + Object.keys(stageCounts).length);
    console.log((meanWorldWars <= 1.2 ? 'PASS  ' : 'FAIL  ') + 'world wars by 2055, mean at most 1.2: ' + meanWorldWars.toFixed(2));
    console.log((worldWarsPerThirtyYears <= 1.5 ? 'PASS  ' : 'FAIL  ') + 'world wars per thirty years of history, at most 1.5: ' + worldWarsPerThirtyYears.toFixed(2));
    console.log((meanBoomGrowth >= 0.04 && meanBoomGrowth <= 0.09 ? 'PASS  ' : 'FAIL  ') + 'world growth in the first five years between 4% and 9% a year: ' + (100 * meanBoomGrowth).toFixed(1) + '%');
    console.log('mean world economy in 2055: ' + meanWorldMultiple.toFixed(1) + '-fold · ' + Math.round((Date.now() - startedAt) / 1000) + ' s');
}
