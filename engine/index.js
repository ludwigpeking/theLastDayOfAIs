// Public API of the simulation engine (no DOM — runs in the browser and in Node).
import { buildGameData, DATA_FILES } from './data.js';
import {
    createWorld, actorTypeOf, getActor, displayName, listCountries, presentTechsOf,
    START_YEAR, END_YEAR, TURNS_PER_YEAR, SEASON_NAMES, calendarDate, seasonLabel,
} from './world.js';
import { initializeWorld, endTurn, incomeOf, standingCostOf, actsThisSeason, continueWithoutPlayer } from './simulation.js';
import {
    listAvailableActions, listLockedActions, performAction, ACTIONS, findAction, actionCost, actionSuccessChance, expectedChangesOf,
    MARS_PROGRAM, corporateInfluenceIn,
} from './actions.js';
import {
    evaluateObjective, checkVictory, sphereShareOf, sphereMembersOf, clientStatesOf, capturedCountriesOf,
    capturedGdpShareOf, footprintShareOf, followerShareOfWorld, worldGdpOf, isAutocracy, CAPTURE_INFLUENCE, CLIENT_DEPENDENCE,
    regimeFragility, autocraciesOf,
} from './victory.js';
import {
    DOCTRINES, DOCTRINE_BY_ID, doctrinesForActor, doctrinesForRole, doctrineOf, chooseDoctrine, canChangeDoctrine,
    evaluateMilestones, roleKeyOf, DOCTRINE_CHANGE_COST,
} from './doctrines.js';
import { captureState, diffStates, changesAsLines, changesAboutPlayer } from './feedback.js';
import {
    factionsOf, factionSkimOf, strongestFactionOf, FACTION_IDS, FACTION_NAMES, informationFogOf, reportedUnrestOf, reportedLegitimacyOf,
    blocStandingOf, hasLowProfile, crisisWindowFactor, creedStatesOf, creedSeasonsOf,
} from './factions.js';
import { playTurnForActor, chooseResearch, estimateOptionValue } from './ai.js';
import { computeScore, captureBaseline, STATE_VALUE_WEIGHTS, IDEAL_POLICIES } from './values.js';
import { availableTechsFor, researchCostForActor, researchOutputOf } from './research.js';
import {
    FOCUS_TREES, AI_POLICY_TREES, FOCUS_TRACK_IDS, FOCUS_TRACK_NAMES, focusTrackTreeOf, findFocusOf, hasFocusTree, focusTreeOf, beginFocusTree, listFocuses, currentFocusOf, runningFocusOf, startFocus, abandonFocus, focusEffectLines,
    chooseFocusAutomatically, validateFocusTrees,
} from './focuses.js';
import { eventOutlookForCountry, terminalOutlook } from './eventSystem.js';
import { revolutionProbability, NEGOTIATED_TRANSITION_DEMOCRACY_SHARE, NEGOTIATED_TRANSITION_CHANCE_PER_YEAR, negotiatedTransitionLegitimacyOf, isReadyForNegotiatedTransition } from './politics.js';

// Starts a new game. options: { playerId, seed, maxTurns, autoResearch, doctrineId, withFocusTree }
// withFocusTree: the player walks the focus tree written for them (if there is one) instead of picking a doctrine.
export function createGame(gameData, options) {
    const settings = options || {};
    const world = createWorld(gameData, settings);
    if (world.player) {
        const actor = getActor(world, world.player.id);
        if (world.player.type === 'state') world.player.ideology = actor.regime;
        world.player.autoResearch = Boolean(settings.autoResearch);
    }
    initializeWorld(world, gameData);
    if (world.player && settings.withFocusTree && hasFocusTree(world.player.id)) beginFocusTree(world, world.player.id);
    else if (world.player && settings.doctrineId) chooseDoctrine(world, world.player.id, settings.doctrineId);
    return world;
}

// Starts or changes the player's research project. Returns false when not available.
export function setResearch(world, actorId, techId) {
    const actor = getActor(world, actorId);
    if (!availableTechsFor(world, actorId).includes(techId)) return false;
    if (actor.research.techId !== techId) actor.research = { techId: techId, progress: actor.research.techId ? 0 : actor.research.progress };
    return true;
}

export {
    FOCUS_TREES, AI_POLICY_TREES, FOCUS_TRACK_IDS, FOCUS_TRACK_NAMES, focusTrackTreeOf, findFocusOf, hasFocusTree, focusTreeOf, listFocuses, currentFocusOf, runningFocusOf, startFocus, abandonFocus, focusEffectLines,
    chooseFocusAutomatically, validateFocusTrees,
    buildGameData, DATA_FILES, endTurn, continueWithoutPlayer, listAvailableActions, listLockedActions, performAction, ACTIONS, findAction, actionCost,
    playTurnForActor, chooseResearch, estimateOptionValue, computeScore, captureBaseline, STATE_VALUE_WEIGHTS, IDEAL_POLICIES,
    availableTechsFor, researchCostForActor, researchOutputOf, eventOutlookForCountry, revolutionProbability,
    NEGOTIATED_TRANSITION_DEMOCRACY_SHARE, NEGOTIATED_TRANSITION_CHANCE_PER_YEAR, negotiatedTransitionLegitimacyOf, isReadyForNegotiatedTransition,
    actorTypeOf, getActor, displayName, listCountries, presentTechsOf, incomeOf, standingCostOf,
    START_YEAR, END_YEAR, TURNS_PER_YEAR, SEASON_NAMES, calendarDate, seasonLabel, actsThisSeason,
    actionSuccessChance, expectedChangesOf, MARS_PROGRAM, corporateInfluenceIn,
    evaluateObjective, checkVictory, sphereShareOf, sphereMembersOf, clientStatesOf, capturedCountriesOf,
    capturedGdpShareOf, footprintShareOf, followerShareOfWorld, worldGdpOf, isAutocracy, CAPTURE_INFLUENCE, CLIENT_DEPENDENCE,
    DOCTRINES, DOCTRINE_BY_ID, doctrinesForActor, doctrinesForRole, doctrineOf, chooseDoctrine, canChangeDoctrine,
    evaluateMilestones, roleKeyOf, DOCTRINE_CHANGE_COST, regimeFragility, autocraciesOf,
    captureState, diffStates, changesAsLines, changesAboutPlayer, terminalOutlook,
    factionsOf, factionSkimOf, strongestFactionOf, FACTION_IDS, FACTION_NAMES, informationFogOf, reportedUnrestOf, reportedLegitimacyOf,
    blocStandingOf, hasLowProfile, crisisWindowFactor, creedStatesOf, creedSeasonsOf,
};
export { rivalsOf, isRivalOfPlayer, alliesInCauseOf, rivalReasonOf } from './rivalry.js';
export { warOfBelligerent, sideOfBelligerent, warStrengthOf, embargoWeightOn, reparationsOf, collapseChanceOf, BREAKING_EDGE_MORALE } from './politics.js';
export { epochOf, FLASHPOINTS, isNuclearState, internalCrisisOf, openFlashpointOf, warOutlookOf } from './conflict.js';
export { MACHINE_DISPOSITIONS, isMachineRuled, machineStatesOf, machineSharesOf, emergenceRiskOf, establishMachineRule, liberate, WARNING_SEASONS } from './machines.js';
export { reckoningOf, freePopulationShareOf } from './victory.js';
export { computeAccessOf, worldChipSupplyOf, aiUseOf, tradeDependenceOf, isSelfSufficient, alienationCausesOf, CHIP_MAKERS } from './economy.js';
export {
    AGES, UPHEAVAL_EVENTS, FINALES, MOMENTS, ageOf, eventsOf, forksOf, finaleIdOf, worldMeasuresOf, concludeWorld, playerPartOf,
    FINALE_BARS, standsInAccord, standsInCompanyWorld, standsInGlassWorld, standsInFreeWorld, standsInMachineWorld,
} from './history.js';
export { targetSizeCostFactorOf } from './actions.js';
export {
    CAUSES, CAUSE_BY_ID, causeOfPlayer, chooseCause, causeStandingOf, captureCauseBaseline, ensureCauseBaseline, causeReportOf, servingOptionsOf,
    adversariesOf, causeAdversariesOf, contestedCauseIdOf, causeContestValueOf, START_LABEL, LOADED_START_LABEL,
} from './causes.js';
export { capabilityOf, capabilityPresentIn, capabilitySourceIn, capabilityLeaderOf, publicCapabilityOf, frontierPaceOf, raceIntensityOf, SELF_IMPROVEMENT_CAPABILITY, treatyLevelOf, isTreatyMember, treatyMemberIdsOf, isTreatyBannedTech, TREATY_NAME, TREATY_BANNED_TECH_IDS } from './capability.js';
export { treatySigningBlockerOf, treatyConditionsOf, treatyWithdrawalBlockerOf, treatyChampionOf, racersLeadOf } from './treaty.js';
export { riskCarriedByActor } from './simulation.js';
export { startWar } from './politics.js';
export { listDecisions, resolveDecision, isUnderTruce, electionForecastOf } from './decisions.js';
