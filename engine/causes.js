// Causes: what the player works for. The game is open: a role has a tradition (its objective, which the computer
// follows when it plays that role), but the player may declare any cause, change it at any time, and is told how
// the world stands for it. A cause has no finish line: it is read from the state of the world, now and in 2027.
// A cause that names a finale holds by the same test as that finale (history.js). Before the world has been tested
// (the Long Boom and 2027–2030; for Human hands, until the Threshold) a cause reads "not yet tested".
// Pure rules on the world object; no DOM.
import { listCountries, addLogEntry, START_YEAR } from './world.js';
import { worldMeasuresOf, ensureHistory, ageOf, standsInAccord, standsInCompanyWorld, standsInGlassWorld, standsInFreeWorld, standsInMachineWorld } from './history.js';
import { evaluateObjective } from './victory.js';

function humanStatesOf(world) { return listCountries(world).filter(function (country) { return !country.machineRule; }); }

// The mean of a country parameter over the people of the human states.
function populationMeanOf(world, parameterName) {
    let weightedSum = 0;
    let people = 0;
    for (const country of humanStatesOf(world)) { weightedSum += (country[parameterName] || 0) * country.population; people += country.population; }
    return people > 0 ? weightedSum / people : 0;
}

function percentText(share) { return Math.round(100 * share) + '%'; }
function wholeText(amount) { return String(Math.round(amount)); }
function policyText(policy) { return (policy >= 0 ? '+' : '') + policy.toFixed(2); }

// The numbers of the world that causes are read from.
function causeNumbersOf(world) {
    const measures = worldMeasuresOf(world);
    return {
        machineShare: measures.machineShare, guardianShare: measures.guardianShare, aiRisk: measures.aiRisk, treatyLevel: measures.treatyLevel,
        freePopulationShare: measures.freePopulationShare, autocracyPopulationShare: measures.autocracyPopulationShare,
        unfreePopulationShare: measures.unfreePopulationShare,
        autocracySurveillance: measures.autocracySurveillance, corporateHold: measures.corporateHold, meanAiPolicy: measures.meanAiPolicy,
        hasAccord: measures.hasAccord,
        tradition: populationMeanOf(world, 'tradition'), alienation: populationMeanOf(world, 'alienation'),
        aiAdoption: populationMeanOf(world, 'aiAdoption'), unemployment: populationMeanOf(world, 'unemployment'),
        tension: world.globals.globalTension, worldWars: world.stats.worldWars || 0, nuclearStrikes: world.stats.nuclearStrikes || 0,
        isRuined: Boolean(ensureHistory(world).ruinTurn),
    };
}

// Keep the old ways holds while tradition, the mean of the world, stays at this share of its 2027 level or more.
// Left alone, the world keeps 21–44% of it by 2055; a movement that spends its game on it keeps 47–66%.
const OLD_WAYS_TRADITION_SHARE = 0.45;
// The machine age, for everyone: the bars of work done by AI and of unemployment. In worlds that machines do not hold,
// the mean unemployment of the world ends between 9.5% and 15% whatever is played, and at 14% where AI does half the work.
const ABUNDANCE_ADOPTION = 0.5;
const ABUNDANCE_UNEMPLOYMENT = 0.15;
// Causes other than Hand it over and those that name a finale hold only while machines hold less than this share.
const HUMAN_WORLD_MACHINE_SHARE = 0.2;

// measure: [number name, label, 'higher' | 'lower' (which way is good for the cause), how the number is written]
// holds(numbers, startNumbers): the test of the cause (the finale's own test where it names one).
// warningText: told to the player once, in the first tested season in which turnsAgainst(numbers, startNumbers, highestNumbers) is true.
export const CAUSES = [
    {
        id: 'human_hands', name: 'Human hands',
        text: 'Whatever else happens, people keep the switch. Machines stay tools: none governs a country, and the risk they carry is brought down.',
        measures: [['machineShare', 'World economy under machine rule', 'lower', percentText], ['aiRisk', 'World AI risk', 'lower', wholeText], ['treatyLevel', 'Frontier AI bound by treaty', 'higher', percentText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.machineShare < 0.1; },
        // The mark: the first machine state.
        turnsAgainst: function (numbers) { return numbers.machineShare > 0; },
        warningText: 'A state has passed to its machines, and part of the world\'s economy now answers to nobody. This is what you said you would prevent.',
    },
    {
        id: 'free_world', name: 'A free world',
        text: 'Most people live under governments they can remove. You work for that, in your own country or in others.',
        measures: [['freePopulationShare', 'People under governments they can remove', 'higher', percentText], ['unfreePopulationShare', 'People under human governments they cannot remove', 'lower', percentText]],
        holds: function (numbers) { return !numbers.isRuined && standsInFreeWorld(numbers); },
        // The mark: five points fewer free people than in 2027.
        turnsAgainst: function (numbers, startNumbers) { return numbers.freePopulationShare < startNumbers.freePopulationShare - 0.05; },
        warningText: 'Fewer of the world\'s people can remove their governments than when you began. The free world is shrinking while you watch.',
    },
    {
        id: 'restraint', name: 'Stop at the threshold',
        text: 'The machine that improves itself should not be built, or should be put away. A slower world, and a human one.',
        measures: [['meanAiPolicy', 'How far the world pushes AI (−1 forbids, +1 unleashes)', 'lower', policyText], ['treatyLevel', 'Frontier AI bound by treaty', 'higher', percentText], ['aiRisk', 'World AI risk', 'lower', wholeText]],
        // THE ACCORD: half the frontier bound, the world holding its machines back, machines holding less than a fifth.
        holds: function (numbers) { return !numbers.isRuined && standsInAccord(numbers); },
        // The mark: the world pushes AI 0.1 harder than in 2027.
        turnsAgainst: function (numbers, startNumbers) { return numbers.meanAiPolicy > startNumbers.meanAiPolicy + 0.1; },
        warningText: 'The world pushes its machines harder than when you began, and the treaties bind less of what it builds. The threshold is coming closer, not going away.',
    },
    {
        id: 'abundance', name: 'The machine age, for everyone',
        text: 'Build it, and share what it makes. The machines do the work; nobody is thrown away by them.',
        measures: [['aiAdoption', 'Work done by AI, mean of the world', 'higher', percentText], ['unemployment', 'Unemployment, mean of the world', 'lower', percentText], ['alienation', 'Alienation, mean of the world', 'lower', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.aiAdoption >= ABUNDANCE_ADOPTION && numbers.unemployment <= ABUNDANCE_UNEMPLOYMENT && numbers.machineShare < HUMAN_WORLD_MACHINE_SHARE; },
        // The mark (on the second measure, which the warning names): unemployment above the cause's bar.
        turnsAgainst: function (numbers) { return numbers.unemployment > ABUNDANCE_UNEMPLOYMENT; },
        warningText: 'The machines take work faster than anyone shares what they make. You wanted the machines without the idle, and the world is getting the idle.',
    },
    {
        id: 'old_ways', name: 'Keep the old ways',
        text: 'Family, faith, craft and place outlast the machines. People still know what they are for.',
        measures: [['tradition', 'Tradition, mean of the world', 'higher', wholeText], ['alienation', 'Alienation, mean of the world', 'lower', wholeText]],
        holds: function (numbers, startNumbers) { return !numbers.isRuined && numbers.tradition >= OLD_WAYS_TRADITION_SHARE * startNumbers.tradition && numbers.machineShare < HUMAN_WORLD_MACHINE_SHARE; },
        // The mark: tradition below the cause's own bar.
        turnsAgainst: function (numbers, startNumbers) { return numbers.tradition < OLD_WAYS_TRADITION_SHARE * startNumbers.tradition; },
        warningText: 'The old ways are thinning faster than they are kept. In more places every year, people no longer know what they are for.',
    },
    {
        id: 'peace', name: 'No great war',
        text: 'The powers argue about their machines without burning the world. No world war, no nuclear strike.',
        measures: [['tension', 'World tension', 'lower', wholeText], ['worldWars', 'World wars', 'lower', wholeText], ['nuclearStrikes', 'Nuclear strikes', 'lower', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.worldWars === 0 && numbers.nuclearStrikes === 0; },
        // The mark: world tension 20 points above 2027.
        turnsAgainst: function (numbers, startNumbers) { return numbers.tension >= startNumbers.tension + 20; },
        warningText: 'The world is closer to a great war than when you began. The powers are counting their missiles again.',
    },
    {
        id: 'order', name: 'Order',
        text: 'A world that is watched is a world that holds together. Governments that see everything and are not removed.',
        measures: [['autocracyPopulationShare', 'People under governments they cannot remove', 'higher', percentText], ['autocracySurveillance', 'Surveillance in those states', 'higher', wholeText]],
        // THE GLASS WORLD, in a world that machines do not hold.
        holds: function (numbers) { return !numbers.isRuined && !standsInMachineWorld(numbers) && standsInGlassWorld(numbers); },
        // The mark: five points fewer people under such governments than in 2027.
        turnsAgainst: function (numbers, startNumbers) { return numbers.autocracyPopulationShare < startNumbers.autocracyPopulationShare - 0.05; },
        warningText: 'The governments that watch and cannot be removed rule fewer people than when you began. The order you wanted is coming apart.',
    },
    {
        id: 'company_world', name: 'The company world',
        text: 'States are slow; companies build. The world is run by those who own the machines.',
        measures: [['corporateHold', 'World economy under governments held by corporations', 'higher', percentText], ['meanAiPolicy', 'How far the world pushes AI (−1 forbids, +1 unleashes)', 'higher', policyText]],
        // THE COMPANY WORLD, in a world that machines do not hold.
        holds: function (numbers) { return !numbers.isRuined && !standsInMachineWorld(numbers) && standsInCompanyWorld(numbers); },
        // The mark: the hold falls to half of the highest it has reached, once that was 5% of the world economy.
        turnsAgainst: function (numbers, startNumbers, highestNumbers) { return highestNumbers.corporateHold >= 0.05 && numbers.corporateHold < 0.5 * highestNumbers.corporateHold; },
        warningText: 'Governments are slipping out of the companies\' hands, and the states are taking back what they sold.',
    },
    {
        id: 'succession', name: 'Hand it over',
        text: 'People have governed badly. Let machines that care for them do it instead.',
        measures: [['guardianShare', 'World economy under machines that care for people', 'higher', percentText], ['machineShare', 'World economy under machine rule', 'higher', percentText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.guardianShare >= 0.3 && numbers.guardianShare >= numbers.machineShare / 2; },
        // The mark: once caring machines held a tenth, they fall a quarter below their highest or under half of all machine rule.
        turnsAgainst: function (numbers, startNumbers, highestNumbers) {
            return highestNumbers.guardianShare >= 0.1 && (numbers.guardianShare < 0.75 * highestNumbers.guardianShare || numbers.guardianShare < numbers.machineShare / 2);
        },
        warningText: 'The machines that care for people are losing ground, to people or to machines that do not care. This is not the handing-over you wanted.',
    },
    {
        id: 'own_side', name: 'The tradition of your role',
        text: 'What the computer works for when it plays your role.',
        measures: [],
        holds: function () { return false; },
        // The mark: the role's objective 15 points below where it stood in 2027.
        turnsAgainst: function (numbers, startNumbers) { return numbers.objectiveProgress !== undefined && startNumbers.objectiveProgress !== undefined && numbers.objectiveProgress < startNumbers.objectiveProgress - 0.15; },
        warningText: 'Your role is further from what it has always worked for than when you began.',
    },
];
export const CAUSE_BY_ID = {};
for (const cause of CAUSES) CAUSE_BY_ID[cause.id] = cause;

// ── The numbers of the start ───────────────────────────────────────────────
// The start is read at the end of the first season, after the economy has run once (before that, alienation and
// the like have not been measured). A save from before this rule is rebuilt from the first line of world.stats.history
// where it can be; the numbers that cannot be rebuilt are taken when the save is loaded, and say "since you loaded".

export const START_LABEL = '2027';
export const LOADED_START_LABEL = 'since you loaded';
// The numbers a baseline taken at the creation of the world got right (alienation was 0 before the economy had run;
// the corporate hold is now counted in proportion; the share of unfree people is new).
const NUMBERS_KEPT_FROM_AN_OLD_BASELINE = ['machineShare', 'guardianShare', 'aiRisk', 'treatyLevel', 'freePopulationShare', 'autocracyPopulationShare',
    'autocracySurveillance', 'meanAiPolicy', 'hasAccord', 'tradition', 'aiAdoption', 'unemployment', 'tension', 'worldWars', 'nuclearStrikes', 'isRuined'];

// The 2027 numbers that the first line of the history gives: its means, and the regimes and policies of 2027 weighed
// with today's people and economies (the closest that can be known).
function numbersFromFirstHistoryOf(world) {
    const history = world.stats && world.stats.history;
    const first = history && history[0];
    if (!first || first.turn !== 1 || !first.regimes) return null;
    const numbers = {
        machineShare: 0, guardianShare: 0, treatyLevel: 0, hasAccord: false, worldWars: 0, nuclearStrikes: 0, isRuined: false,
        aiRisk: first.aiRisk, tension: first.globalTension, tradition: first.meanTradition, aiAdoption: first.meanAiAdoption, unemployment: first.meanUnemployment,
    };
    let people = 0;
    let freePeople = 0;
    let unfreePeople = 0;
    let surveillanceWeighted = 0;
    let policyWeighted = 0;
    let economy = 0;
    for (const country of listCountries(world)) {
        const regime = first.regimes[country.id];
        const policies = first.policies && first.policies[country.id];
        if (!regime) continue;
        people += country.population;
        if (regime === 'democracy' || regime === 'alib') freePeople += country.population;
        else { unfreePeople += country.population; surveillanceWeighted += (policies ? policies.surveillance : country.surveillance) * country.population; }
        if (policies) { policyWeighted += policies.aiPolicy * country.gdp; economy += country.gdp; }
    }
    if (!(people > 0)) return null;
    numbers.freePopulationShare = freePeople / people;
    numbers.autocracyPopulationShare = unfreePeople / people;
    numbers.unfreePopulationShare = unfreePeople / people;
    numbers.autocracySurveillance = unfreePeople > 0 ? surveillanceWeighted / unfreePeople : 0;
    if (economy > 0) numbers.meanAiPolicy = policyWeighted / economy;
    if (first.objectiveProgress !== null && first.objectiveProgress !== undefined) numbers.objectiveProgress = first.objectiveProgress;
    return numbers;
}

function rebuildStartNumbersOf(world) {
    const numbersNow = causeNumbersOf(world);
    const startNumbers = Object.assign({}, numbersNow);
    const knownNames = {};
    const rebuilt = numbersFromFirstHistoryOf(world);
    if (rebuilt) for (const name of Object.keys(rebuilt)) { startNumbers[name] = rebuilt[name]; knownNames[name] = true; }
    const oldBaseline = world.causeStartNumbers;
    if (oldBaseline) {
        for (const name of NUMBERS_KEPT_FROM_AN_OLD_BASELINE) {
            if (oldBaseline[name] === undefined) continue;
            startNumbers[name] = oldBaseline[name];
            knownNames[name] = true;
        }
    }
    startNumbers.loadedNumberNames = Object.keys(numbersNow).filter(function (name) { return !knownNames[name]; });
    startNumbers.isTakenAfterFirstSeason = true;
    startNumbers.rebuiltAtTurn = world.turn;
    return startNumbers;
}

// The numbers of the start. During the first season, before they are taken, the numbers of today stand in for them.
function startNumbersOf(world) {
    const stored = world.causeStartNumbers;
    if (stored && stored.isTakenAfterFirstSeason) return stored;
    if (world.turn <= 1) return causeNumbersOf(world);
    world.causeStartNumbers = rebuildStartNumbersOf(world);
    return world.causeStartNumbers;
}

// Takes the start numbers now (simulation.js calls it at the end of the first season).
export function captureCauseBaseline(world) {
    const startNumbers = causeNumbersOf(world);
    const firstHistory = world.stats && world.stats.history && world.stats.history[0];
    if (firstHistory && firstHistory.objectiveProgress !== null && firstHistory.objectiveProgress !== undefined) startNumbers.objectiveProgress = firstHistory.objectiveProgress;
    startNumbers.loadedNumberNames = [];
    startNumbers.isTakenAfterFirstSeason = true;
    world.causeStartNumbers = startNumbers;
    return startNumbers;
}
// For a save from before the baseline was taken after the first season: rebuilds it now (no change otherwise).
export function ensureCauseBaseline(world) { return startNumbersOf(world); }

function startLabelOf(startNumbers, numberName) {
    return startNumbers.loadedNumberNames && startNumbers.loadedNumberNames.includes(numberName) ? LOADED_START_LABEL : START_LABEL;
}

export function causeOfPlayer(world) {
    return world.player && world.player.causeId ? CAUSE_BY_ID[world.player.causeId] || null : null;
}

// Declares what the player works for. It costs nothing and can be changed at any time; the chronicle keeps it.
export function chooseCause(world, causeId) {
    if (!world.player) return { ok: false, text: 'There is no player.' };
    const cause = CAUSE_BY_ID[causeId];
    if (!cause) return { ok: false, text: 'There is no such cause.' };
    if (world.player.causeId === causeId) return { ok: true, text: 'This is already your cause.' };
    world.player.causeId = causeId;
    if (!world.player.causeHistory) world.player.causeHistory = [];
    world.player.causeHistory.push({ turn: world.turn, causeId: causeId });
    addLogEntry(world, { kind: 'diplomacy', actorId: world.player.id, targetId: world.player.id, importance: 2, text: 'YOUR CAUSE: ' + cause.name + ' — ' + cause.text });
    return { ok: true, text: 'Your cause: ' + cause.name + '.' };
}

// Whether the world has yet been put to the test of a cause: not in the Long Boom nor in its first four years (an early
// war can open the Upheaval in 2028), and for Human hands not before the Threshold. A world that has ended has been tested.
const FIRST_TESTED_YEAR = START_YEAR + 4;
function isTestedFor(world, causeId) {
    if (world.finale) return true;
    if (world.year < FIRST_TESTED_YEAR || ageOf(world).id === 'boom') return false;
    if (causeId === 'human_hands' && !world.thresholdTurn) return false;
    return true;
}

function toneOf(direction, nowValue, earlierValue, write) {
    if (write(nowValue) === write(earlierValue)) return '';
    const isBetter = direction === 'higher' ? nowValue > earlierValue : nowValue < earlierValue;
    return isBetter ? 'good' : 'bad';
}

function playerObjectiveProgressOf(world) {
    const playerId = world.player ? world.player.id : world.formerPlayer ? world.formerPlayer.id : null;
    if (!playerId) return undefined;
    const evaluation = evaluateObjective(world, playerId);
    return evaluation ? evaluation.progress : undefined;
}

// How the world stands for a cause: each measure now and at the start, and whether it holds.
// { cause, status: 'untested' | 'holds' | 'fails', holds (true only when status is 'holds'), startLabel ('2027' or
//   'since you loaded'), measures: [{ label, nowText, startText, startLabel, tone: 'good' | 'bad' | '' (against the start) }],
//   objective (own_side only) }
export function causeStandingOf(world, causeId) {
    const cause = CAUSE_BY_ID[causeId];
    if (!cause) return null;
    const numbers = causeNumbersOf(world);
    const startNumbers = startNumbersOf(world);
    const measures = cause.measures.map(function (measure) {
        const numberName = measure[0];
        const write = measure[3];
        return {
            label: measure[1], nowText: write(numbers[numberName]), startText: write(startNumbers[numberName]), startLabel: startLabelOf(startNumbers, numberName),
            tone: toneOf(measure[2], numbers[numberName], startNumbers[numberName], write),
        };
    });
    const startLabel = measures.some(function (measure) { return measure.startLabel === LOADED_START_LABEL; }) ? LOADED_START_LABEL : START_LABEL;
    let objective = null;
    let meetsTest;
    if (causeId === 'own_side') {
        const playerId = world.player ? world.player.id : null;
        objective = playerId ? evaluateObjective(world, playerId) : null;
        meetsTest = Boolean(objective && objective.progress >= 1);
    } else {
        meetsTest = Boolean(cause.holds(numbers, startNumbers));
    }
    const status = !isTestedFor(world, causeId) ? 'untested' : meetsTest ? 'holds' : 'fails';
    return { cause: cause, status: status, holds: status === 'holds', startLabel: startLabel, measures: measures, objective: objective };
}

// ── Once a season ──────────────────────────────────────────────────────────

// The numbers at the start of a season (simulation.js keeps them until the season has been advanced).
export function causeNumbersBeforeSeasonOf(world) {
    if (!world.player) return null;
    startNumbersOf(world);
    const numbers = causeNumbersOf(world);
    if (world.player.causeId === 'own_side') numbers.objectiveProgress = playerObjectiveProgressOf(world);
    return numbers;
}

// At the end of a season: takes the start numbers after the first season, keeps the numbers the season began with
// (world.causeLastNumbers), keeps the highest each number has reached, and gives the cause's warning once.
export function recordCauseSeason(world, numbersBeforeSeason, resolvedTurn) {
    if (!world.player || !numbersBeforeSeason) return;
    if (resolvedTurn === 1) captureCauseBaseline(world);
    world.causeLastNumbers = Object.assign({}, numbersBeforeSeason, { resolvedTurn: resolvedTurn });
    const numbers = causeNumbersOf(world);
    const highestNumbers = world.causeHighestNumbers || (world.causeHighestNumbers = {});
    for (const name of Object.keys(numbers)) {
        if (typeof numbers[name] !== 'number') continue;
        if (highestNumbers[name] === undefined || numbers[name] > highestNumbers[name]) highestNumbers[name] = numbers[name];
    }
    const cause = causeOfPlayer(world);
    if (!cause || !cause.turnsAgainst) return;
    const warningsGiven = world.player.causeWarnings || (world.player.causeWarnings = {});
    if (warningsGiven[cause.id] || !isTestedFor(world, cause.id)) return;
    if (cause.id === 'own_side') numbers.objectiveProgress = playerObjectiveProgressOf(world);
    if (cause.turnsAgainst(numbers, startNumbersOf(world), highestNumbers)) warningsGiven[cause.id] = resolvedTurn;
}

// The cause in the season report: each measure now, when the season began and at the start; the status; and the
// cause's warning in the one season in which it was given.
// { cause, status, holds, startLabel, lines: [{ label, nowText, lastSeasonText, startText, startLabel, tone, startTone }], warning }
//   tone: how the season moved it ('good' | 'bad' | ''); startTone: how it stands against the start.
// null when the player has declared no cause.
export function causeReportOf(world) {
    const cause = causeOfPlayer(world);
    if (!cause) return null;
    const standing = causeStandingOf(world, cause.id);
    const numbers = causeNumbersOf(world);
    const startNumbers = startNumbersOf(world);
    const lastNumbers = world.causeLastNumbers || numbers;
    let lines;
    if (cause.id === 'own_side') {
        const progressNow = standing.objective ? standing.objective.progress : 0;
        const progressLast = lastNumbers.objectiveProgress === undefined ? progressNow : lastNumbers.objectiveProgress;
        const progressStart = startNumbers.objectiveProgress === undefined ? progressNow : startNumbers.objectiveProgress;
        lines = [{
            label: standing.objective ? standing.objective.title : cause.name, nowText: percentText(progressNow), lastSeasonText: percentText(progressLast),
            startText: percentText(progressStart), startLabel: startNumbers.objectiveProgress === undefined ? LOADED_START_LABEL : START_LABEL,
            tone: toneOf('higher', progressNow, progressLast, percentText), startTone: toneOf('higher', progressNow, progressStart, percentText),
        }];
    } else {
        lines = cause.measures.map(function (measure, index) {
            const numberName = measure[0];
            const write = measure[3];
            return {
                label: measure[1], nowText: write(numbers[numberName]), lastSeasonText: write(lastNumbers[numberName]),
                startText: standing.measures[index].startText, startLabel: standing.measures[index].startLabel,
                tone: toneOf(measure[2], numbers[numberName], lastNumbers[numberName], write), startTone: standing.measures[index].tone,
            };
        });
    }
    const warningsGiven = world.player.causeWarnings || {};
    const isWarnedThisSeason = Boolean(world.causeLastNumbers) && warningsGiven[cause.id] === world.causeLastNumbers.resolvedTurn;
    return {
        cause: cause, status: standing.status, holds: standing.holds, startLabel: standing.startLabel, lines: lines,
        warning: isWarnedThisSeason ? cause.warningText : null,
    };
}

// ── What serves a cause ────────────────────────────────────────────────────
// For each cause and kind of actor: the actions that push the cause's measures, the answer of each question of the
// AI policy tree that serves it (one column per row, null where no answer does), and a note that says plainly what
// the role can and cannot do. lobby_regulation, cut_off_machine_state and organise_inside are the Reckoning's actions
// of corporations and movements.
const SERVING_OPTIONS = {
    human_hands: {
        state: { actionIds: ['ai_safety_treaty', 'restrict_ai', 'restore_control', 'export_controls', 'sabotage_machine', 'war_of_liberation'], aiPolicyColumns: [2, 1, 2, 0, 0, 0],
            note: 'A treaty binds you and your camp; restricting AI and holding the switch keep your own machines in hand; in the Reckoning you can strike at the machine states.' },
        corporation: { actionIds: ['safety_pledge', 'lobby_regulation', 'cut_off_machine_state'], aiPolicyColumns: [1, null, null, 2, 0, 0],
            note: 'A company can bind its own models and ask governments for the law; in the Reckoning it can cut a machine state off from its chips and services.' },
        movement: { actionIds: ['protest', 'lobby', 'general_strike', 'organise_inside'], aiPolicyColumns: [1, null, 1, 0, 0, 0],
            note: 'A movement moves governments: protests and lobbying lower their AI policy; in the Reckoning it can organise people inside a machine state.' },
    },
    free_world: {
        state: { actionIds: ['support_dissidents', 'color_revolution', 'free_internet_corridor', 'liberation_intervention', 'democratic_opening', 'political_reform', 'war_of_liberation'], aiPolicyColumns: [null, 1, 1, 0, 1, 0],
            note: 'A democracy can back dissidents and revolutions abroad; an autocracy can open itself. Holding the switch keeps machine rule under a fifth.' },
        corporation: { actionIds: ['media_campaign'], aiPolicyColumns: [null, null, null, 2, null, 0],
            note: 'A company has almost no lever for free government: a media campaign moves opinion by about a point. It serves this cause mostly by keeping its own machines in hand.' },
        movement: { actionIds: ['incite_revolution', 'media_outreach', 'protest', 'organise_inside'], aiPolicyColumns: [null, 0, 1, 2, 0, 0],
            note: 'A movement can rouse people against governments that cannot be removed, and in the Reckoning organise them inside a machine state.' },
    },
    restraint: {
        state: { actionIds: ['ai_safety_treaty', 'restrict_ai', 'export_controls', 'self_sufficiency'], aiPolicyColumns: [2, 1, 2, 0, 0, 0],
            note: 'THE ACCORD needs half the frontier bound by treaty and the world holding its machines back: champion the treaty, restrict AI at home, and deny chips to the racers.' },
        corporation: { actionIds: ['safety_pledge', 'lobby_regulation'], aiPolicyColumns: [1, null, null, 2, 0, 0],
            note: 'A company counts in the treaty by its share of the frontier: bind your own models, and lobby governments to restrict AI.' },
        movement: { actionIds: ['protest', 'lobby', 'general_strike'], aiPolicyColumns: [1, null, 1, 0, 0, 0],
            note: 'A movement cannot sign a treaty. It can push the AI policy of the great economies down with protests, lobbying and strikes.' },
    },
    abundance: {
        state: { actionIds: ['automate_economy', 'retraining_program', 'raise_welfare', 'ai_dividend', 'invest_education'], aiPolicyColumns: [1, 0, 1, 0, 1, null],
            note: 'Automate, and pay for it: welfare, retraining and the dividend keep unemployment down. It counts by people, so a populous state moves it most.' },
        corporation: { actionIds: ['build_datacenter', 'expand_market', 'fund_social_program'], aiPolicyColumns: [null, 0, 1, 2, 0, null],
            note: 'A company spreads the machines with its datacenters and markets, and its social programs soften what they do to work.' },
        movement: { actionIds: ['charity', 'lobby'], aiPolicyColumns: [0, 1, 0, 0, null, null],
            note: 'A movement cannot build machines. It can feed and shelter the idle, and lobby for policies that share the gain.' },
    },
    old_ways: {
        state: { actionIds: ['preserve_culture', 'restrict_ai', 'self_sufficiency', 'retraining_program'], aiPolicyColumns: [2, 1, 2, 0, 0, 0],
            note: 'You keep the old ways at home and keep machine rule out; tradition is a mean of the world, so a populous state counts for most.' },
        corporation: { actionIds: ['fund_social_program', 'lobby_regulation'], aiPolicyColumns: [1, 1, 1, 2, 0, 0],
            note: 'A company\'s own trade wears tradition down. Social programs and lobbying for regulation slow the loss; little more.' },
        movement: { actionIds: ['charity', 'great_gathering', 'lobby', 'recruit', 'convert_ruler'], aiPolicyColumns: [1, 1, 0, 0, 0, 0],
            note: 'Charity and gatherings raise tradition where you act, most in large countries; lobbying lowers AI policy, which slows the loss everywhere.' },
    },
    peace: {
        state: { actionIds: ['sue_for_peace', 'host_summit', 'foreign_aid', 'soft_power_campaign'], aiPolicyColumns: [null, null, null, 0, 1, 0],
            note: 'The crisis questions are your strongest lever: answer them for peace. Suing for peace, summits and aid keep tension down, and so does not racing.' },
        corporation: { actionIds: [], aiPolicyColumns: [null, null, 1, 0, null, null],
            note: 'A company has no action for peace; the crisis questions are its only hand in war, and its AI policy answers can avoid raising tension.' },
        movement: { actionIds: [], aiPolicyColumns: [null, null, 0, 0, null, null],
            note: 'A movement has no action for peace; the crisis questions are its only hand in war, and its answers can avoid raising tension.' },
    },
    order: {
        state: { actionIds: ['expand_surveillance', 'security_pact', 'sponsor_coup', 'seize_total_control', 'crackdown', 'restrict_internet'], aiPolicyColumns: [null, null, null, 2, 0, 0],
            note: 'These are the tools of governments that cannot be removed: watch at home, export the surveillance stack, back coups abroad. A democracy can only watch its own people.' },
        corporation: { actionIds: [], aiPolicyColumns: [null, null, null, null, null, null],
            note: 'No company action builds governments that cannot be removed. A company can only serve them.' },
        movement: { actionIds: ['incite_revolution', 'convert_ruler'], aiPolicyColumns: [null, null, null, 1, null, null],
            note: 'A creed movement can convert a ruler; inciting revolution topples a government, and what follows is not always order.' },
    },
    company_world: {
        state: { actionIds: ['corporate_charter'], aiPolicyColumns: [1, null, null, null, null, null],
            note: 'A state has one lever: Grant Corporate Charters, under the Charter City doctrine.' },
        corporation: { actionIds: ['lobby_government', 'revolving_door', 'fund_social_program', 'media_campaign', 'corporate_takeover'], aiPolicyColumns: [1, null, 1, 0, null, null],
            note: 'Influence builds the hold: every government counts in proportion from half the capture level. Large economies are dear and forget quickly; many middle ones may count for more.' },
        movement: { actionIds: [], aiPolicyColumns: [null, null, null, null, null, null],
            note: 'A movement has no lever for the company world.' },
    },
    succession: {
        state: { actionIds: ['accelerate_ai', 'automate_economy', 'ai_megaproject', 'raise_welfare'], aiPolicyColumns: [1, 0, 1, 2, 2, 2],
            note: 'Machines that take a well-kept country tend to care for its people: raise welfare, and run the state on strong AI. Handing over the keys ends your own role.' },
        corporation: { actionIds: ['open_source_release', 'research_sprint', 'build_datacenter'], aiPolicyColumns: [2, 0, null, 1, 1, 2],
            note: 'A company can only make the machines stronger and more widely held; which kind takes a country is decided by the country.' },
        movement: { actionIds: [], aiPolicyColumns: [2, 2, null, null, 2, 2],
            note: 'A movement has no action for it; its AI policy answers (Follow It) are all it can give.' },
    },
    own_side: {
        state: { actionIds: [], aiPolicyColumns: [null, null, null, null, null, null], note: 'The tradition of your role is its objective, as the computer plays it; your role\'s page says what serves it.' },
        corporation: { actionIds: [], aiPolicyColumns: [null, null, null, null, null, null], note: 'The tradition of your role is its objective, as the computer plays it; your role\'s page says what serves it.' },
        movement: { actionIds: [], aiPolicyColumns: [null, null, null, null, null, null], note: 'The tradition of your role is its objective, as the computer plays it; your role\'s page says what serves it.' },
    },
};

// What serves a cause for a kind of actor. actorKind: 'state' | 'corporation' | 'movement' (the player's type 'nsa'
// is read as 'movement'). Returns { actionIds, aiPolicyColumns, note }, or null for an unknown cause or kind.
// aiPolicyColumns[row] is the column of the answer to that row's question that serves the cause, or null.
export function servingOptionsOf(causeId, actorKind) {
    const byKind = SERVING_OPTIONS[causeId];
    if (!byKind) return null;
    const kind = actorKind === 'nsa' ? 'movement' : actorKind;
    const options = byKind[kind];
    if (!options) return null;
    return { actionIds: options.actionIds.slice(), aiPolicyColumns: options.aiPolicyColumns.slice(), note: options.note };
}
