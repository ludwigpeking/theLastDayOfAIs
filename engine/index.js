// Public API of the simulation engine (no DOM — runs in the browser and in Node).
import { buildGameData, DATA_FILES } from './data.js';
import {
    createWorld, actorTypeOf, getActor, displayName, listCountries, presentTechsOf,
    START_YEAR, END_YEAR, TURNS_PER_YEAR, SEASON_NAMES, calendarDate, seasonLabel,
} from './world.js';
import { initializeWorld, endTurn, incomeOf, standingCostOf, actsThisSeason } from './simulation.js';
import { listAvailableActions, listLockedActions, performAction, ACTIONS, findAction, actionCost } from './actions.js';
import { playTurnForActor, chooseResearch, estimateOptionValue } from './ai.js';
import { computeScore, captureBaseline, STATE_VALUE_WEIGHTS, IDEAL_POLICIES } from './values.js';
import { availableTechsFor, researchCostForActor, researchOutputOf } from './research.js';
import { eventOutlookForCountry } from './eventSystem.js';
import { revolutionProbability } from './politics.js';

// Starts a new game. options: { playerId, seed, maxTurns, autoResearch }
export function createGame(gameData, options) {
    const settings = options || {};
    const world = createWorld(gameData, settings);
    if (world.player) {
        const actor = getActor(world, world.player.id);
        if (world.player.type === 'state') world.player.ideology = actor.regime;
        world.player.autoResearch = Boolean(settings.autoResearch);
    }
    return initializeWorld(world, gameData);
}

// Starts or changes the player's research project. Returns false when not available.
export function setResearch(world, actorId, techId) {
    const actor = getActor(world, actorId);
    if (!availableTechsFor(world, actorId).includes(techId)) return false;
    if (actor.research.techId !== techId) actor.research = { techId: techId, progress: actor.research.techId ? 0 : actor.research.progress };
    return true;
}

export {
    buildGameData, DATA_FILES, endTurn, listAvailableActions, listLockedActions, performAction, ACTIONS, findAction, actionCost,
    playTurnForActor, chooseResearch, estimateOptionValue, computeScore, captureBaseline, STATE_VALUE_WEIGHTS, IDEAL_POLICIES,
    availableTechsFor, researchCostForActor, researchOutputOf, eventOutlookForCountry, revolutionProbability,
    actorTypeOf, getActor, displayName, listCountries, presentTechsOf, incomeOf, standingCostOf,
    START_YEAR, END_YEAR, TURNS_PER_YEAR, SEASON_NAMES, calendarDate, seasonLabel, actsThisSeason,
};
