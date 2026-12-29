// Tech-driven events. No event is scheduled: every event has, for every eligible target, a chance per year of
//   (1 − Π(1 − driverProbability) over driver techs present) × Π condition factors  (capped at 0.5)
// rolled each season as the equivalent seasonal chance, and applies declarative parameter effects when it fires.
// A country, corporation or movement has at most one event a calendar year; the world at most two.
// Cooldowns in the data are in years. An event fires at most twice a game in the whole world, and at most once
// for each country, corporation or movement, so that no story is told until it is stale. A country or actor event that
// raises AI adoption, AI policy or world AI risk may fire up to four times a game (still once per target): such events
// are how the world comes to run on its machines, and a cap of two would slow the coming of the machine states.
// The stories written for the machine states (isMachineStory) keep the ordinary limit of two.
// Machine rule: a country under machine rule draws only the events written for it (`machineDisposition` names the
// dispositions it fits); every other country event skips it. Conditions may also read the number of machine states
// in the world (`machineStates`, or `machineStates.guardian` / `.sovereign` / `.recluse`). Once the first machine state
// has fallen (the Reckoning), the country and actor stories written for the earlier ages are told a tenth as often;
// world events and turning points are not, because they carry the world's drift (AI risk, tension).
import {
    listCountries, presentTechsOf, isAtWar, corporationsPresentIn, changeCountryParameter, changeWorldParameter,
    shiftPolitics, changeFollowers, addLogEntry, displayName, clamp, listActors, seasonalChance, turnsInYears,
} from './world.js';
import { nextRandom, shuffleInPlace } from './random.js';
import { COUNTRY_PARAMETER_BOUNDS } from './schema.js';
import { attemptRevolution, attemptCoup, holdElection } from './politics.js';
import { leakTech } from './research.js';
import { releaseWeights } from './capability.js';
import { forceIntoTreaty } from './treaty.js';
import { getActor } from './world.js';
import { forceRegimeChange } from './politics.js';
import { massDelegation, isMachineRuled, machineStatesOf } from './machines.js';

const MAXIMUM_PROBABILITY = 0.5;
const COUNTRY_EVENT_SCALE = 0.65;
const MAXIMUM_WORLD_EVENTS_PER_YEAR = 2;
const MAXIMUM_FIRINGS_PER_GAME = 2;          // of one event, in the whole world
const MAXIMUM_FIRINGS_PER_GAME_OF_AI_DRIFT = 4;   // of a country or actor event that raises AI adoption, AI policy or world AI risk
const MAXIMUM_FIRINGS_PER_TARGET = 1;        // of one event, for one country, corporation or movement
const MACHINE_STATES_PARAMETER = 'machineStates';
const EARLIER_STORY_FACTOR_IN_RECKONING = 0.1;    // chance factor, in the Reckoning, of a country or actor event not written for the machine states

// Events already fired this calendar year, by target id ('world' for world events).
function eventCountThisYear(world, targetId) {
    if (!world.eventCountsOfYear || world.eventCountsOfYear.year !== world.year) world.eventCountsOfYear = { year: world.year, countByTarget: {} };
    return world.eventCountsOfYear.countByTarget[targetId] || 0;
}
function countEventThisYear(world, targetId) {
    eventCountThisYear(world, targetId);
    world.eventCountsOfYear.countByTarget[targetId] = (world.eventCountsOfYear.countByTarget[targetId] || 0) + 1;
}
function firesThisSeason(world, annualProbability) {
    return annualProbability > 0 && nextRandom(world) < seasonalChance(annualProbability);
}

// ── Condition values ────────────────────────────────────────────────────────

// 'machineStates' = the number of machine states in the world; 'machineStates.<disposition>' = those of one disposition.
function isMachineStatesParameter(parameterName) {
    return parameterName === MACHINE_STATES_PARAMETER || parameterName.startsWith(MACHINE_STATES_PARAMETER + '.');
}
function dispositionOfParameter(parameterName) {
    return parameterName === MACHINE_STATES_PARAMETER ? null : parameterName.slice(MACHINE_STATES_PARAMETER.length + 1);
}
function machineStateCountOf(world, parameterName) {
    const disposition = dispositionOfParameter(parameterName);
    return machineStatesOf(world).filter(function (country) { return !disposition || country.machineRule.disposition === disposition; }).length;
}

function countryConditionValue(world, country, parameterName) {
    if (isMachineStatesParameter(parameterName)) return machineStateCountOf(world, parameterName);
    if (parameterName.startsWith('world.')) return world.globals[parameterName.slice(6)];
    if (parameterName.startsWith('politics.')) return country.politics[parameterName.slice(9)] || 0;
    if (parameterName.startsWith('followers.')) return country.followers[parameterName.slice(10)] || 0;
    if (parameterName === 'atWar') return isAtWar(world, country.id) ? 1 : 0;
    return country[parameterName];
}

// Average of a condition over countries, weighted by weightOf(country).
function weightedConditionValue(world, parameterName, weightOf) {
    if (isMachineStatesParameter(parameterName)) return machineStateCountOf(world, parameterName);
    if (parameterName.startsWith('world.')) return world.globals[parameterName.slice(6)];
    let weightedSum = 0;
    let weightSum = 0;
    for (const country of listCountries(world)) {
        const weight = weightOf(country);
        if (weight <= 0) continue;
        weightedSum += countryConditionValue(world, country, parameterName) * weight;
        weightSum += weight;
    }
    return weightSum > 0 ? weightedSum / weightSum : 0;
}

function conditionFactor(condition, value) {
    if (value === undefined || Number.isNaN(value)) return 0;
    const floor = condition.floor === undefined ? 0 : condition.floor;
    const ramp = clamp((value - condition.from) / (condition.to - condition.from), 0, 1);
    return floor + (1 - floor) * ramp;
}

function driverProbability(event, presentTechs) {
    let noneFires = 1;
    for (const driver of event.drivers) {
        if (presentTechs.has(driver.tech)) noneFires *= 1 - driver.probability;
    }
    return 1 - noneFires;
}

// A follow-up event is likely only after the event it follows has fired recently
// (for the same target, or anywhere in the world when follows.anywhere is set).
function followsFactor(world, event, targetId) {
    if (!event.follows) return 1;
    const earliestTurn = world.turn - turnsInYears(event.follows.withinYears);
    const happened = world.stats.eventsFired.some(function (fired) {
        return fired.eventId === event.follows.event && fired.turn >= earliestTurn && (event.follows.anywhere || fired.targetId === targetId);
    });
    return happened ? 1 : (event.follows.otherwise || 0);
}

function conditionsProduct(event, valueOf) {
    let product = 1;
    for (const condition of event.conditions || []) {
        product *= conditionFactor(condition, valueOf(condition.param));
        if (product === 0) break;
    }
    return product;
}

// ── Probability per scope ───────────────────────────────────────────────────

// A story of the Reckoning: written for a machine state, or for the world beside the machine states.
export function isMachineStory(event) {
    if (event.machineDisposition) return true;
    return (event.conditions || []).some(function (condition) { return isMachineStatesParameter(condition.param); });
}
function ageFactorOf(world, event) {
    const isReckoning = Boolean(world.machines && world.machines.firstTurn);
    if (!isReckoning || event.category === 'terminal' || event.scope === 'world' || isMachineStory(event)) return 1;
    return EARLIER_STORY_FACTOR_IN_RECKONING;
}

// A country under machine rule has only the stories written for its disposition; every other country has none of those.
function fitsMachineRule(event, country) {
    if (!isMachineRuled(country)) return !event.machineDisposition;
    return Boolean(event.machineDisposition) && event.machineDisposition.includes(country.machineRule.disposition);
}

export function countryEventProbability(world, event, countryId, presentTechs) {
    const country = world.countries[countryId];
    if (!fitsMachineRule(event, country)) return 0;
    if (event.regimes && !event.regimes.includes(country.regime)) return 0;
    const fromTechs = driverProbability(event, presentTechs || presentTechsOf(world, countryId));
    if (fromTechs === 0) return 0;
    const conditions = conditionsProduct(event, function (parameterName) { return countryConditionValue(world, country, parameterName); });
    return Math.min(MAXIMUM_PROBABILITY, fromTechs * conditions * COUNTRY_EVENT_SCALE * followsFactor(world, event, countryId) * ageFactorOf(world, event));
}

function actorEventProbability(world, event, actor, actorType) {
    const fromTechs = driverProbability(event, new Set(actor.techs));
    if (fromTechs === 0) return 0;
    const weightOf = actorType === 'corporation'
        ? function (country) { return (actor.shares[country.id] || 0) * country.gdp; }
        : function (country) { return (country.followers[actor.id] || 0) * country.population; };
    const conditions = conditionsProduct(event, function (parameterName) { return weightedConditionValue(world, parameterName, weightOf); });
    return Math.min(MAXIMUM_PROBABILITY, fromTechs * conditions * followsFactor(world, event, actor.id) * ageFactorOf(world, event));
}

function worldEventProbability(world, event, techsAnywhere) {
    const fromTechs = driverProbability(event, techsAnywhere);
    if (fromTechs === 0) return 0;
    const conditions = conditionsProduct(event, function (parameterName) {
        return weightedConditionValue(world, parameterName, function (country) { return country.population; });
    });
    return Math.min(MAXIMUM_PROBABILITY, fromTechs * conditions * followsFactor(world, event, 'world') * ageFactorOf(world, event));
}

// ── Effects ─────────────────────────────────────────────────────────────────

function applyCountryEffect(world, countryId, effect) {
    if (effect.politics) { shiftPolitics(world, countryId, effect.politics, effect.add || 0); return; }
    if (effect.followers) { changeFollowers(world, countryId, effect.followers, effect.add || 0); return; }
    if (effect.param && effect.param in COUNTRY_PARAMETER_BOUNDS) {
        changeCountryParameter(world, countryId, effect.param, { add: effect.add, multiply: effect.multiply });
    }
}

function applyActorEffect(world, actor, actorType, effect) {
    if (effect.param === 'powerPoints') { actor.powerPoints = Math.max(0, actor.powerPoints + (effect.add || 0)); return; }
    if (actorType === 'corporation' && effect.param === 'marketShare') {
        for (const countryId of Object.keys(actor.shares)) actor.shares[countryId] = clamp(actor.shares[countryId] * (effect.multiply || 1) + (effect.add || 0), 0, 60);
        return;
    }
    if (actorType === 'nsa' && effect.param === 'followersEverywhere') {
        for (const country of listCountries(world)) {
            const current = country.followers[actor.id] || 0;
            country.followers[actor.id] = clamp(current * (effect.multiply || 1) + (effect.add || 0), 0, 0.9);
        }
    }
}

function applySpecial(world, effect, context) {
    const countryId = context.countryId;
    switch (effect.special) {
        case 'revolution':
            // An event can tip an angry country over the edge; a calm one shrugs it off.
            if (countryId) attemptRevolution(world, countryId, { bonus: 0.3 * clamp((world.countries[countryId].unrest - 40) / 40, 0, 1), cause: context.eventName });
            break;
        case 'coup':
            if (countryId && world.countries[countryId].legitimacy < 50) attemptCoup(world, countryId, context.eventName);
            else if (countryId) changeCountryParameter(world, countryId, 'legitimacy', { add: -8 });
            break;
        case 'election':
            if (countryId) holdElection(world, countryId, context.eventName);
            break;
        case 'tech_leak':
            leakTech(world, context.actorId || countryId, 4);
            releaseWeights(world, getActor(world, context.actorId || countryId));
            break;
        case 'market_crash':
            for (const country of listCountries(world)) changeCountryParameter(world, country.id, 'gdp', { multiply: 0.96 });
            changeWorldParameter(world, 'globalTension', { add: 4 });
            break;
        case 'terminal':
            applyTurningPoint(world, effect.ending, context);
            break;
        default: break;
    }
}

// The great turning points. They used to end the game; now each one remakes the world and the struggle goes on in it.
function applyTurningPoint(world, turningPointId, context) {
    world.turningPoints = world.turningPoints || {};
    world.turningPoints[turningPointId] = world.turn;
    const countries = listCountries(world);
    let consequence = '';
    if (turningPointId === 'silicon_ascendancy') {
        massDelegation(world, 3);
        consequence = 'three states hand their government to their machines in a single season';
    } else if (turningPointId === 'butlerian_accord') {
        for (const country of countries) {
            if (country.machineRule) continue;
            country.aiPolicy = Math.min(country.aiPolicy, -0.5);
            changeCountryParameter(world, country.id, 'gdp', { multiply: 0.95 });
        }
        changeWorldParameter(world, 'agiProgress', { add: -12 });
        changeWorldParameter(world, 'aiRisk', { add: -25 });
        // Every great power and every laboratory is a member of the AI Safety Treaty, and gives up what it bans.
        for (const bound of countries.filter(function (country) { return country.type === 'major' && !country.machineRule; }).concat(Object.values(world.corporations))) forceIntoTreaty(world, bound.id, 'under the Accord');
        consequence = 'every great power and every laboratory joins the AI Safety Treaty and destroys what it bans; the frontier is rolled back';
    } else if (turningPointId === 'great_collapse') {
        for (const country of countries) {
            changeCountryParameter(world, country.id, 'gdp', { multiply: 0.78 });
            changeCountryParameter(world, country.id, 'unrest', { add: 18 });
            changeCountryParameter(world, country.id, 'legitimacy', { add: -8 });
        }
        changeWorldParameter(world, 'globalTension', { add: 25 });
        consequence = 'a fifth of the world economy is gone in a year; hungry regimes look for enemies';
    } else if (turningPointId === 'corporate_dominion') {
        const captured = countries.filter(function (country) { return !country.machineRule && country.type !== 'major' && country.regime !== 'alib' && !(world.player && world.player.id === country.id); })
            .sort(function (first, second) {
                return corporationsPresentIn(world, second.id).reduce(function (sum, corporation) { return sum + corporation.shares[second.id]; }, 0)
                    - corporationsPresentIn(world, first.id).reduce(function (sum, corporation) { return sum + corporation.shares[first.id]; }, 0);
            }).slice(0, 3);
        for (const country of captured) forceRegimeChange(world, country.id, 'alib', 'its government is bought out by its corporations');
        for (const corporation of Object.values(world.corporations)) corporation.powerPoints += 80;
        consequence = 'three states become the property of the companies that ran them';
    } else if (turningPointId === 'panopticon_peace') {
        for (const country of countries) {
            if (country.machineRule) continue;
            const isAutocratic = country.regime === 'authoritarian' || country.regime === 'totalitarian';
            changeCountryParameter(world, country.id, 'surveillance', { add: isAutocratic ? 20 : 12 });
            changeCountryParameter(world, country.id, 'legitimacy', { add: isAutocratic ? 15 : -6 });
            changeCountryParameter(world, country.id, 'unrest', { add: isAutocratic ? -15 : 0 });
        }
        changeWorldParameter(world, 'globalTension', { add: -20 });
        consequence = 'total surveillance makes revolt impossible and war pointless; the autocracies are safe, the democracies have copied them';
    }
    addLogEntry(world, { kind: 'turning', targetId: 'world', importance: 3, text: 'A TURNING POINT — ' + context.eventName + ': ' + consequence });
}

function countriesForTarget(world, target, countryId) {
    if (target === 'all_countries') return listCountries(world).map(function (country) { return country.id; });
    if (target === 'bloc' && countryId) {
        const bloc = world.countries[countryId].bloc;
        if (!bloc) return [countryId];
        return listCountries(world).filter(function (country) { return country.bloc === bloc; }).map(function (country) { return country.id; });
    }
    return countryId ? [countryId] : [];
}

function applyEventEffects(world, event, context) {
    for (const effect of event.effects) {
        if (world.status !== 'running' && effect.special !== 'terminal') break;
        if (effect.special) { applySpecial(world, effect, context); continue; }
        const target = effect.target || 'self';
        if (effect.world) { changeWorldParameter(world, effect.world, { add: effect.add, multiply: effect.multiply }); continue; }
        if (target === 'present_corporations' && context.countryId) {
            for (const corporation of corporationsPresentIn(world, context.countryId)) {
                if (effect.param === 'marketShare') {
                    corporation.shares[context.countryId] = clamp(corporation.shares[context.countryId] * (effect.multiply || 1) + (effect.add || 0), 0, 60);
                } else {
                    applyActorEffect(world, corporation, 'corporation', effect);
                }
            }
            continue;
        }
        if (context.actor && target === 'self') { applyActorEffect(world, context.actor, context.actorType, effect); continue; }
        // Country effects: world-scope events with target "self" affect every country.
        const scopeTarget = context.scope === 'world' && target === 'self' ? 'all_countries' : target;
        for (const affectedId of countriesForTarget(world, scopeTarget, context.countryId)) applyCountryEffect(world, affectedId, effect);
    }
}

// How often each event has fired this game, in all and by target. Kept on the world; rebuilt from the record of
// fired events for a world saved before it existed.
function firingTallyOf(world) {
    if (!world.eventFirings) {
        world.eventFirings = { countByEvent: {}, targetsByEvent: {} };
        for (const fired of world.stats.eventsFired) tallyFiring(world.eventFirings, fired.eventId, fired.targetId);
    }
    return world.eventFirings;
}
function tallyFiring(tally, eventId, targetId) {
    tally.countByEvent[eventId] = (tally.countByEvent[eventId] || 0) + 1;
    const targets = tally.targetsByEvent[eventId] || (tally.targetsByEvent[eventId] = {});
    targets[targetId] = (targets[targetId] || 0) + 1;
}

// The machine state an event under or beside machine rule is about: the target itself when it is machine-ruled;
// otherwise the largest machine state of the disposition its condition names.
function machineStateOfEvent(world, event, targetId) {
    const target = world.countries[targetId];
    if (isMachineRuled(target)) return target;
    const machineCondition = (event.conditions || []).find(function (condition) { return isMachineStatesParameter(condition.param); });
    if (!machineCondition) return null;
    const disposition = dispositionOfParameter(machineCondition.param);
    const candidates = machineStatesOf(world).filter(function (country) { return !disposition || country.machineRule.disposition === disposition; });
    candidates.sort(function (first, second) { return second.gdp - first.gdp; });
    return candidates[0] || null;
}

function recordEvent(world, event, targetId, context) {
    // A turning point of the world happens once.
    world.eventCooldowns[event.id + '|' + targetId] = world.turn + turnsInYears(event.category === 'terminal' ? 200 : event.cooldown === undefined ? 4 : event.cooldown);
    countEventThisYear(world, targetId);
    world.stats.eventsFired.push({ turn: world.turn, eventId: event.id, targetId: targetId, category: event.category, scope: event.scope });
    tallyFiring(firingTallyOf(world), event.id, targetId);
    const targetLabel = targetId === 'world' ? 'World' : displayName(world, targetId);
    const importance = event.category === 'terminal' ? 3 : (event.scope === 'world' || event.category === 'tribulation' || event.category === 'politics') ? 2 : 1;
    // A story of the machine states names the one it is about, by the name its people gave it.
    const machineState = machineStateOfEvent(world, event, targetId);
    let machineLabel = '';
    if (machineState && machineState.id === targetId) machineLabel = ' (under ' + machineState.machineRule.name + ')';
    else if (machineState) machineLabel = ' (beside ' + machineState.machineRule.name + ', which governs ' + displayName(world, machineState.id) + ')';
    const entry = {
        kind: 'event', eventId: event.id, targetId: targetId, category: event.category, importance: importance,
        text: '[' + event.category.toUpperCase() + '] ' + targetLabel + machineLabel + ': ' + event.name, desc: event.desc,
        regime: context.countryId ? world.countries[context.countryId].regime : null,
    };
    if (machineState) {
        entry.machineName = machineState.machineRule.name;
        entry.machineStateId = machineState.id;
    }
    addLogEntry(world, entry);
}

// The world target ('world') has no country to spare: only the limit per game applies to it.
function raisesAiUseOrRisk(event) {
    return event.effects.some(function (effect) {
        const isAiUseOrRisk = effect.param === 'aiAdoption' || effect.param === 'aiPolicy' || effect.world === 'aiRisk';
        return isAiUseOrRisk && ((effect.add || 0) > 0 || (effect.multiply || 1) > 1);
    });
}

function isCoolingDown(world, event, targetId) {
    const eventId = event.id;
    if (world.turningPoints && world.turningPoints[eventId] !== undefined) return true;   // a turning point happens once
    const tally = firingTallyOf(world);
    const carriesAiDrift = raisesAiUseOrRisk(event) && event.scope !== 'world' && !isMachineStory(event);
    const firingLimit = carriesAiDrift ? MAXIMUM_FIRINGS_PER_GAME_OF_AI_DRIFT : MAXIMUM_FIRINGS_PER_GAME;
    if ((tally.countByEvent[eventId] || 0) >= firingLimit) return true;
    const targets = tally.targetsByEvent[eventId];
    if (targetId !== 'world' && targets && (targets[targetId] || 0) >= MAXIMUM_FIRINGS_PER_TARGET) return true;
    const availableTurn = world.eventCooldowns[eventId + '|' + targetId];
    return availableTurn !== undefined && world.turn < availableTurn;
}

// ── Rolling ─────────────────────────────────────────────────────────────────

export function rollEvents(world, events) {
    const countryEvents = events.filter(function (event) { return event.scope === 'country'; });
    const actorEvents = events.filter(function (event) { return event.scope === 'actor'; });
    const worldEvents = events.filter(function (event) { return event.scope === 'world'; });

    // Country events: at most one per country per year.
    const countryOrder = shuffleInPlace(world, listCountries(world).map(function (country) { return country.id; }));
    for (const countryId of countryOrder) {
        if (world.status !== 'running') return;
        if (eventCountThisYear(world, countryId) >= 1) continue;
        const presentTechs = presentTechsOf(world, countryId);
        const candidates = shuffleInPlace(world, countryEvents.slice());
        for (const event of candidates) {
            if (isCoolingDown(world, event, countryId)) continue;
            const probability = countryEventProbability(world, event, countryId, presentTechs);
            if (firesThisSeason(world, probability)) {
                const context = { scope: 'country', countryId: countryId, eventName: event.name };
                recordEvent(world, event, countryId, context);
                applyEventEffects(world, event, context);
                break;
            }
        }
    }

    // Actor events: at most one per corporation / non-state actor per year.
    const actorTargets = Object.values(world.corporations).map(function (corporation) { return { actor: corporation, actorType: 'corporation' }; })
        .concat(Object.values(world.nonStateActors).map(function (nonStateActor) { return { actor: nonStateActor, actorType: 'nsa' }; }));
    for (const entry of shuffleInPlace(world, actorTargets)) {
        if (world.status !== 'running') return;
        if (eventCountThisYear(world, entry.actor.id) >= 1) continue;
        const candidates = shuffleInPlace(world, actorEvents.filter(function (event) { return event.actorTypes.includes(entry.actorType); }));
        for (const event of candidates) {
            if (isCoolingDown(world, event, entry.actor.id)) continue;
            const probability = actorEventProbability(world, event, entry.actor, entry.actorType);
            if (firesThisSeason(world, probability)) {
                const context = { scope: 'actor', actor: entry.actor, actorType: entry.actorType, actorId: entry.actor.id, countryId: entry.actorType === 'corporation' ? entry.actor.home : null, eventName: event.name };
                recordEvent(world, event, entry.actor.id, context);
                applyEventEffects(world, event, context);
                break;
            }
        }
    }

    // World events: at most two per year.
    const techsAnywhere = new Set();
    for (const actor of listActors(world)) for (const techId of actor.techs) techsAnywhere.add(techId);
    let worldEventsFired = eventCountThisYear(world, 'world');
    for (const event of shuffleInPlace(world, worldEvents.slice())) {
        if (world.status !== 'running' || worldEventsFired >= MAXIMUM_WORLD_EVENTS_PER_YEAR) return;
        if (isCoolingDown(world, event, 'world')) continue;
        const probability = worldEventProbability(world, event, techsAnywhere);
        if (firesThisSeason(world, probability)) {
            const context = { scope: 'world', countryId: null, eventName: event.name };
            recordEvent(world, event, 'world', context);
            applyEventEffects(world, event, context);
            worldEventsFired++;
        }
    }
}

// Chance per year of each event in a country (for UI and tech cards).
// Chance per year of each world-ending event, for the player's warning display.
export function terminalOutlook(world, events) {
    const techsAnywhere = new Set();
    for (const actor of listActors(world)) for (const techId of actor.techs) techsAnywhere.add(techId);
    return events.filter(function (event) { return event.category === 'terminal'; }).map(function (event) {
        let probability = 0;
        if (isCoolingDown(world, event, 'world')) probability = 0;
        else if (event.scope === 'world') probability = worldEventProbability(world, event, techsAnywhere);
        else if (event.scope === 'actor') {
            for (const corporation of Object.values(world.corporations)) probability = Math.max(probability, actorEventProbability(world, event, corporation, 'corporation'));
        }
        return { event: event, probability: probability };
    }).sort(function (first, second) { return second.probability - first.probability; });
}

export function eventOutlookForCountry(world, events, countryId) {
    const presentTechs = presentTechsOf(world, countryId);
    return events.filter(function (event) { return event.scope === 'country'; }).map(function (event) {
        return { event: event, probability: isCoolingDown(world, event, countryId) ? 0 : countryEventProbability(world, event, countryId, presentTechs) };
    }).filter(function (entry) { return entry.probability > 0; }).sort(function (first, second) { return second.probability - first.probability; });
}
