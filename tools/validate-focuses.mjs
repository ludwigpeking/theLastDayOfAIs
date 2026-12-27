// Checks the focus trees: every action, doctrine and focus they name exists, exclusions are two-sided, and every
// tree can be walked to its long goal. Then plays each tree for some years with a simple bot, to see that nothing breaks.
//   node tools/validate-focuses.mjs [--years N]
import { loadGameData } from './loadGameData.mjs';
import {
    createGame, endTurn, FOCUS_TREES, validateFocusTrees, listFocuses, chooseFocusAutomatically, focusEffectLines,
    listAvailableActions, performAction, getActor, evaluateObjective, doctrineOf,
} from '../engine/index.js';

const yearsArgumentIndex = process.argv.indexOf('--years');
const yearCount = yearsArgumentIndex > 0 ? Number(process.argv[yearsArgumentIndex + 1]) : 12;
const gameData = await loadGameData();
let failureCount = 0;

const probeWorld = createGame(gameData, { playerId: 'USA', seed: 1 });
const problems = validateFocusTrees(probeWorld);
for (const problem of problems) { console.log('PROBLEM  ' + problem); failureCount++; }

for (const actorId of Object.keys(FOCUS_TREES)) {
    const tree = FOCUS_TREES[actorId];
    for (const focus of tree.focuses) {
        if (!focusEffectLines(focus).length) { console.log('PROBLEM  ' + actorId + '/' + focus.id + ': does nothing'); failureCount++; }
    }
    const world = createGame(gameData, { playerId: actorId, seed: 11, autoResearch: true, withFocusTree: true, maxTurns: yearCount * 4 });
    const startingProgress = evaluateObjective(world, actorId).progress;
    let seasonCount = 0;
    while (world.status === 'running' && seasonCount < yearCount * 4) {
        chooseFocusAutomatically(world, actorId);
        // One affordable action a season, the cheapest, so that the tree is walked in a living game.
        const actor = getActor(world, actorId);
        const affordable = listAvailableActions(world, actorId).filter(function (option) { return option.cost <= actor.powerPoints - 30; });
        affordable.sort(function (first, second) { return first.cost - second.cost; });
        if (affordable.length) performAction(world, actorId, affordable[0].action.id, affordable[0].targetId);
        endTurn(world, gameData);
        seasonCount++;
    }
    const entries = listFocuses(world, actorId);
    const doneCount = entries.filter(function (entry) { return entry.status === 'done'; }).length;
    const closedCount = entries.filter(function (entry) { return entry.status === 'closed'; }).length;
    const doctrine = doctrineOf(world, actorId);
    console.log(actorId.padEnd(9) + ' ' + seasonCount + ' seasons, ' + world.status + (world.endReason ? ' (' + world.endReason + ')' : '')
        + ' · focuses done ' + doneCount + ', closed ' + closedCount + ', of ' + entries.length
        + ' · doctrine ' + (doctrine ? doctrine.id : 'none')
        + ' · objective ' + Math.round(100 * startingProgress) + '% → ' + Math.round(100 * evaluateObjective(world, actorId).progress) + '%');
    // A government ousted, or a role ended, before the years were played out is the world's doing, not the tree's.
    const roleEnded = world.status !== 'running' && seasonCount < yearCount * 4;
    if (seasonCount >= 16 && !doctrine && (roleEnded || getActor(world, actorId).ousted)) console.log('         ' + actorId + ': no doctrine, but its role ended at T' + world.turn + ' (' + world.endReason + '); not a tree defect');
    else if (seasonCount >= 16 && !doctrine) { console.log('PROBLEM  ' + actorId + ': no doctrine after four years'); failureCount++; }
}
console.log(failureCount ? failureCount + ' problem(s)' : 'all trees pass');
process.exit(failureCount ? 1 : 0);
