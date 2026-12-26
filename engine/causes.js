// Causes: what the player works for. The game is open: a role has a tradition (its objective, which the computer
// follows when it plays that role), but the player may declare any cause, change it at any time, and is told how
// the world stands for it. A cause has no finish line: it is read from the state of the world, now and in 2027.
// Pure rules on the world object; no DOM.
import { listCountries, addLogEntry } from './world.js';
import { worldMeasuresOf, ensureHistory } from './history.js';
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
        autocracySurveillance: measures.autocracySurveillance, corporateHold: measures.corporateHold, meanAiPolicy: measures.meanAiPolicy,
        hasAccord: measures.hasAccord,
        tradition: populationMeanOf(world, 'tradition'), alienation: populationMeanOf(world, 'alienation'),
        aiAdoption: populationMeanOf(world, 'aiAdoption'), unemployment: populationMeanOf(world, 'unemployment'),
        tension: world.globals.globalTension, worldWars: world.stats.worldWars || 0, nuclearStrikes: world.stats.nuclearStrikes || 0,
        isRuined: Boolean(ensureHistory(world).ruinTurn),
    };
}

// measure: [number name, label, 'higher' | 'lower' (which way is good for the cause), how the number is written]
// warningText: told to the player once, when the world turns against the cause.
export const CAUSES = [
    {
        id: 'human_hands', name: 'Human hands',
        text: 'Whatever else happens, people keep the switch. Machines stay tools: none governs a country, and the risk they carry is brought down.',
        measures: [['machineShare', 'World economy under machine rule', 'lower', percentText], ['aiRisk', 'World AI risk', 'lower', wholeText], ['treatyLevel', 'Frontier AI bound by treaty', 'higher', percentText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.machineShare < 0.1; },
        warningText: 'A state has passed to its machines, and part of the world\'s economy now answers to nobody. This is what you said you would prevent.',
    },
    {
        id: 'free_world', name: 'A free world',
        text: 'Most people live under governments they can remove. You work for that, in your own country or in others.',
        measures: [['freePopulationShare', 'People under governments they can remove', 'higher', percentText], ['autocracyPopulationShare', 'People under governments they cannot remove', 'lower', percentText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.freePopulationShare >= 0.6 && numbers.machineShare < 0.2; },
        warningText: 'Fewer of the world\'s people can remove their governments than when you began. The free world is shrinking while you watch.',
    },
    {
        id: 'restraint', name: 'Stop at the threshold',
        text: 'The machine that improves itself should not be built, or should be put away. A slower world, and a human one.',
        measures: [['meanAiPolicy', 'How far the world pushes AI (−1 forbids, +1 unleashes)', 'lower', policyText], ['treatyLevel', 'Frontier AI bound by treaty', 'higher', percentText], ['aiRisk', 'World AI risk', 'lower', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.hasAccord && numbers.meanAiPolicy <= -0.15; },
        warningText: 'The world pushes its machines harder than when you began, and the treaties bind less of what it builds. The threshold is coming closer, not going away.',
    },
    {
        id: 'abundance', name: 'The machine age, for everyone',
        text: 'Build it, and share what it makes. The machines do the work; nobody is thrown away by them.',
        measures: [['aiAdoption', 'Work done by AI, mean of the world', 'higher', percentText], ['unemployment', 'Unemployment, mean of the world', 'lower', percentText], ['alienation', 'Alienation, mean of the world', 'lower', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.aiAdoption >= 0.5 && numbers.unemployment <= 0.08 && numbers.machineShare < 0.2; },
        warningText: 'The machines take work faster than anyone shares what they make. You wanted the machines without the idle, and the world is getting the idle.',
    },
    {
        id: 'old_ways', name: 'Keep the old ways',
        text: 'Family, faith, craft and place outlast the machines. People still know what they are for.',
        measures: [['tradition', 'Tradition, mean of the world', 'higher', wholeText], ['alienation', 'Alienation, mean of the world', 'lower', wholeText]],
        holds: function (numbers, startNumbers) { return !numbers.isRuined && numbers.tradition >= 0.9 * startNumbers.tradition && numbers.machineShare < 0.2; },
        warningText: 'The old ways are thinning faster than they are kept. In more places every year, people no longer know what they are for.',
    },
    {
        id: 'peace', name: 'No great war',
        text: 'The powers argue about their machines without burning the world. No world war, no nuclear strike.',
        measures: [['tension', 'World tension', 'lower', wholeText], ['worldWars', 'World wars', 'lower', wholeText], ['nuclearStrikes', 'Nuclear strikes', 'lower', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.worldWars === 0 && numbers.nuclearStrikes === 0; },
        warningText: 'The world is closer to a great war than when you began. The powers are counting their missiles again.',
    },
    {
        id: 'order', name: 'Order',
        text: 'A world that is watched is a world that holds together. Governments that see everything and are not removed.',
        measures: [['autocracyPopulationShare', 'People under governments they cannot remove', 'higher', percentText], ['autocracySurveillance', 'Surveillance in those states', 'higher', wholeText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.autocracyPopulationShare >= 0.6 && numbers.machineShare < 0.2; },
        warningText: 'The governments that watch and cannot be removed rule fewer people than when you began. The order you wanted is coming apart.',
    },
    {
        id: 'company_world', name: 'The company world',
        text: 'States are slow; companies build. The world is run by those who own the machines.',
        measures: [['corporateHold', 'World economy under governments held by corporations', 'higher', percentText], ['meanAiPolicy', 'How far the world pushes AI (−1 forbids, +1 unleashes)', 'higher', policyText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.corporateHold >= 0.3; },
        warningText: 'Governments are slipping out of the companies\' hands, and the states are taking back what they sold.',
    },
    {
        id: 'succession', name: 'Hand it over',
        text: 'People have governed badly. Let machines that care for them do it instead.',
        measures: [['guardianShare', 'World economy under machines that care for people', 'higher', percentText], ['machineShare', 'World economy under machine rule', 'higher', percentText]],
        holds: function (numbers) { return !numbers.isRuined && numbers.guardianShare >= 0.3 && numbers.guardianShare >= numbers.machineShare / 2; },
        warningText: 'The machines that care for people are losing ground, to people or to machines that do not care. This is not the handing-over you wanted.',
    },
    {
        id: 'own_side', name: 'The tradition of your role',
        text: 'What the computer works for when it plays your role.',
        measures: [],
        holds: function () { return false; },
        warningText: 'Your role is further from what it has always worked for than when you began.',
    },
];
export const CAUSE_BY_ID = {};
for (const cause of CAUSES) CAUSE_BY_ID[cause.id] = cause;

// The numbers of the world when the game began (kept the first time they are asked for).
function startNumbersOf(world) {
    if (!world.causeStartNumbers) world.causeStartNumbers = causeNumbersOf(world);
    return world.causeStartNumbers;
}
export function captureCauseBaseline(world) { startNumbersOf(world); }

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

// How the world stands for a cause: each measure now and at the start, and whether it has moved the cause's way.
// { cause, measures: [{ label, nowText, startText, tone: 'good' | 'bad' | '' }], holds, objective (own_side only) }
export function causeStandingOf(world, causeId) {
    const cause = CAUSE_BY_ID[causeId];
    if (!cause) return null;
    const numbers = causeNumbersOf(world);
    const startNumbers = startNumbersOf(world);
    const measures = cause.measures.map(function (measure) {
        const numberName = measure[0];
        const nowValue = numbers[numberName];
        const startValue = startNumbers[numberName];
        const write = measure[3];
        const hasMoved = write(nowValue) !== write(startValue);
        const isBetter = measure[2] === 'higher' ? nowValue > startValue : nowValue < startValue;
        return { label: measure[1], nowText: write(nowValue), startText: write(startValue), tone: !hasMoved ? '' : isBetter ? 'good' : 'bad' };
    });
    if (causeId === 'own_side') {
        const evaluation = evaluateObjective(world, world.player.id);
        return { cause: cause, measures: measures, holds: Boolean(evaluation && evaluation.progress >= 1), objective: evaluation };
    }
    return { cause: cause, measures: measures, holds: cause.holds(numbers, startNumbers), objective: null };
}
