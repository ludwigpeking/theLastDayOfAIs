// Runs worlds without a player from 2027 to their end and prints the history of each: when the ages and events
// came, how many wars, how the economy grew, and the finale. It is the measure of the timeline (design/REVISION_PLAN.md).
// Usage: node tools/historytest.mjs [--seeds 20] [--first 1] [--workers 6] [--verbose]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadGameData } from './loadGameData.mjs';
import { createGame, endTurn, listCountries, START_YEAR, TURNS_PER_YEAR } from '../engine/index.js';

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
function runWorld(gameData, seed) {
    const world = createGame(gameData, { seed: seed, autoResearch: true });
    const startingWorldGdp = worldGdpOf(world);
    const startingGdpByCountry = {};
    for (const country of listCountries(world)) startingGdpByCountry[country.id] = country.gdp;
    const facts = {
        seed: seed, thresholdYear: null, firstMachineYear: null, breachYear: null, displacementYear: null,
        worldGdpAfterFiveYears: null, problems: [],
    };
    while (world.status === 'running') {
        endTurn(world, gameData);
        if (!facts.thresholdYear && world.thresholdTurn) facts.thresholdYear = world.year;
        if (!facts.firstMachineYear && world.machines && world.machines.firstTurn) facts.firstMachineYear = world.year;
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
        for (const country of listCountries(world)) {
            if (Number.isNaN(country.gdp) || Number.isNaN(country.legitimacy) || Number.isNaN(country.unrest)) { facts.problems.push('NaN in ' + country.id + ' in ' + world.year); world.status = 'ended'; }
        }
        if (world.turn > 400) { facts.problems.push('did not end'); break; }
    }
    const warStarts = world.log.filter(function (entry) { return entry.kind === 'war' && /^WAR: /.test(entry.text); });
    const straitWar = warStarts.find(function (entry) { return entry.actorId === 'CHN' && entry.targetId === 'TWN'; });
    facts.endYear = world.year;
    facts.endReason = world.endReason;
    facts.finale = world.finale ? world.finale.id : (world.ending || world.endReason || 'none');
    facts.warCount = warStarts.length;
    facts.worldWarCount = world.stats.worldWars || 0;
    facts.straitWarYear = straitWar ? yearOfTurn(straitWar.turn) : null;
    facts.warEndings = world.stats.warEndings || {};
    facts.nuclearStrikes = world.stats.nuclearStrikes || 0;
    facts.machineStateCount = listCountries(world).filter(function (country) { return Boolean(country.machineRule); }).length;
    facts.worldGdpMultiple = worldGdpOf(world) / startingWorldGdp;
    facts.boomGrowthPerYear = facts.worldGdpAfterFiveYears ? Math.pow(facts.worldGdpAfterFiveYears / startingWorldGdp, 1 / 5) - 1 : null;
    const usa = world.countries.USA;
    const china = world.countries.CHN;
    facts.usaGdpMultiple = usa ? usa.gdp / startingGdpByCountry.USA : null;
    facts.chinaGdpMultiple = china ? china.gdp / startingGdpByCountry.CHN : null;
    facts.unreasonedWars = warStarts.filter(function (entry) { return entry.reasoned === false; }).length;
    facts.forks = world.finale && world.finale.forks ? world.finale.forks : null;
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
            const giveNext = function () {
                if (pendingSeeds.length) worker.postMessage(pendingSeeds.shift());
                else { worker.terminate(); runningWorkers--; if (!runningWorkers) resolve(); }
            };
            worker.on('message', function (facts) { results.push(facts); giveNext(); });
            worker.on('error', function (error) { console.error('worker failed: ' + error.stack); runningWorkers--; if (!runningWorkers) resolve(); });
            giveNext();
        }
    });

    results.sort(function (first, second) { return first.seed - second.seed; });
    function show(value) { return value === null || value === undefined ? '  — ' : String(value); }
    console.log('seed  displ. breach thresh. machine  strait  wars  WW  nukes  machines  world×  boom%/y  USA×  CHN×  end   finale');
    for (const facts of results) {
        console.log(String(facts.seed).padStart(4) + '  ' + show(facts.displacementYear).padStart(6) + ' ' + show(facts.breachYear).padStart(6) + ' ' + show(facts.thresholdYear).padStart(7)
            + ' ' + show(facts.firstMachineYear).padStart(7) + ' ' + show(facts.straitWarYear).padStart(7) + ' ' + String(facts.warCount).padStart(5) + ' ' + String(facts.worldWarCount).padStart(3)
            + ' ' + String(facts.nuclearStrikes).padStart(6) + ' ' + String(facts.machineStateCount).padStart(9) + ' ' + facts.worldGdpMultiple.toFixed(1).padStart(7)
            + ' ' + (facts.boomGrowthPerYear === null ? '—' : (100 * facts.boomGrowthPerYear).toFixed(1)).padStart(8) + ' ' + show(facts.usaGdpMultiple && facts.usaGdpMultiple.toFixed(1)).padStart(5)
            + ' ' + show(facts.chinaGdpMultiple && facts.chinaGdpMultiple.toFixed(1)).padStart(5) + '  ' + facts.endYear + '  ' + facts.finale
            + (facts.problems.length ? '   !! ' + facts.problems.join('; ') : ''));
        if (isVerbose && facts.forks) console.log('        forks: ' + Object.keys(facts.forks).map(function (forkId) { return forkId + '=' + facts.forks[forkId]; }).join('  '));
    }

    // The checks of the revision plan.
    const worldCount = results.length;
    function countWhere(test) { return results.filter(test).length; }
    const finaleCounts = {};
    for (const facts of results) finaleCounts[facts.finale] = (finaleCounts[facts.finale] || 0) + 1;
    const warEndingCounts = {};
    for (const facts of results) for (const endingId of Object.keys(facts.warEndings)) warEndingCounts[endingId] = (warEndingCounts[endingId] || 0) + facts.warEndings[endingId];
    const meanWorldWars = results.reduce(function (sum, facts) { return sum + facts.worldWarCount; }, 0) / worldCount;
    const meanWorldMultiple = results.reduce(function (sum, facts) { return sum + facts.worldGdpMultiple; }, 0) / worldCount;
    const boomGrowths = results.filter(function (facts) { return facts.boomGrowthPerYear !== null; }).map(function (facts) { return facts.boomGrowthPerYear; });
    const meanBoomGrowth = boomGrowths.reduce(function (sum, value) { return sum + value; }, 0) / Math.max(1, boomGrowths.length);
    console.log('\nfinales: ' + Object.keys(finaleCounts).sort(function (first, second) { return finaleCounts[second] - finaleCounts[first]; }).map(function (finaleId) { return finaleId + ' ' + finaleCounts[finaleId]; }).join(' · '));
    console.log('war endings: ' + (Object.keys(warEndingCounts).map(function (endingId) { return endingId + ' ' + warEndingCounts[endingId]; }).join(' · ') || 'not recorded'));
    const share = function (count) { return count + ' of ' + worldCount; };
    const checks = [
        ['threshold in 2036–2044', countWhere(function (facts) { return facts.thresholdYear >= 2036 && facts.thresholdYear <= 2044; }), 0.8 * worldCount],
        ['first machine state within 6 years of the threshold', countWhere(function (facts) { return facts.thresholdYear && facts.firstMachineYear && facts.firstMachineYear - facts.thresholdYear <= 6; }), 0.7 * worldCount],
        ['ends in a named finale by 2055', countWhere(function (facts) { return facts.endYear <= 2056 && facts.finale && !['time', 'none', 'null'].includes(String(facts.finale)); }), worldCount],
        ['strait war breaks out', countWhere(function (facts) { return Boolean(facts.straitWarYear); }), 0.6 * worldCount],
        ['at most two world wars', countWhere(function (facts) { return facts.worldWarCount <= 2; }), worldCount],
        ['no war without a reason', countWhere(function (facts) { return facts.unreasonedWars === 0; }), worldCount],
        ['world economy under 12-fold', countWhere(function (facts) { return facts.worldGdpMultiple < 12; }), worldCount],
        ['no errors', countWhere(function (facts) { return facts.problems.length === 0; }), worldCount],
    ];
    console.log('');
    for (const check of checks) console.log((check[1] >= check[2] ? 'PASS  ' : 'FAIL  ') + check[0] + ': ' + share(check[1]) + ' (needs ' + Math.ceil(check[2]) + ')');
    const mostCommonFinaleCount = Math.max.apply(null, Object.values(finaleCounts));
    console.log((mostCommonFinaleCount <= 0.4 * worldCount ? 'PASS  ' : 'FAIL  ') + 'no finale in more than 40% of worlds: the most common has ' + share(mostCommonFinaleCount));
    console.log((Object.keys(finaleCounts).length >= 4 ? 'PASS  ' : 'FAIL  ') + 'at least 4 different finales: ' + Object.keys(finaleCounts).length);
    console.log((meanWorldWars <= 1.2 ? 'PASS  ' : 'FAIL  ') + 'world wars per history, mean at most 1.2: ' + meanWorldWars.toFixed(2));
    console.log((meanBoomGrowth >= 0.04 && meanBoomGrowth <= 0.09 ? 'PASS  ' : 'FAIL  ') + 'world growth in the first five years between 4% and 9% a year: ' + (100 * meanBoomGrowth).toFixed(1) + '%');
    console.log('mean world economy at the end: ' + meanWorldMultiple.toFixed(1) + '-fold · ' + Math.round((Date.now() - startedAt) / 1000) + ' s');
}
