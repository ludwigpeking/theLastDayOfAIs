// Capability: how far an actor's AI has come, and how strong the AI is that works inside a country.
// There is no single number for the world. Each actor has its own capability; each country has the capability
// present in it, whoever built it. What the world can see is who leads.
// Pure rules on the world object; no DOM.
import { listActors, listCountries, clamp } from './world.js';
import { sumMechanic, AGI_FRONTIER_SCORE, TECH_MECHANICS } from './techMechanics.js';

// An actor at this capability has built a system that improves itself: the threshold.
export const SELF_IMPROVEMENT_CAPABILITY = 100;
export const SELF_IMPROVEMENT_TECH = 'recursive_si';
// The highest capability an actor can have without that system.
const CAPABILITY_BELOW_THRESHOLD = 92;
// Market share (percent) from which a corporation's systems count as running in a country.
const CORPORATION_PRESENCE_SHARE = 5;
// What a patron hands to its clients, and a bloc leader to its members, as a share of its own capability.
const PATRON_EXPORT_SHARE = 0.8;
const BLOC_EXPORT_SHARE = 0.75;
// Published knowledge follows the leader at a distance: this share of the leader's capability, reached slowly.
const PUBLIC_KNOWLEDGE_SHARE = 0.45;
const PUBLIC_KNOWLEDGE_RATE_PER_YEAR = 0.15;
// A release of weights puts this share of the releaser's capability into everybody's hands at once.
const RELEASED_WEIGHTS_SHARE = 0.85;

// How fast the frontier moves, as a factor on research spent on frontier technologies.
// Calm, divided world: FRONTIER_BASE_PACE. A race of the large economies brings the threshold early; a treaty binding
// slows the one who signed it, and only that one; a war over the chip strait starves every laboratory of compute.
const FRONTIER_BASE_PACE = 0.42;
const RACE_PACE_WEIGHT = 0.5;
const TREATY_PACE_WEIGHT = 0.25;
const STRAIT_WAR_PACE_FACTOR = 0.6;
const CHIP_ISLAND_ID = 'TWN';

// 0 … 100: 100 is a system that improves itself.
export function capabilityOf(actor) {
    if (!actor || !actor.techs) return 0;
    const breadth = clamp(100 * Math.pow(sumMechanic(actor.techs, 'frontier') / AGI_FRONTIER_SCORE, 2), 0, 100);
    // Breadth alone does not cross the threshold: that takes the system that improves itself.
    return actor.techs.includes(SELF_IMPROVEMENT_TECH) ? 100 : Math.min(breadth, CAPABILITY_BELOW_THRESHOLD);
}

// The most capable actor of the world: { actorId, capability }.
export function capabilityLeaderOf(world) {
    let leaderId = null;
    let leaderCapability = -1;
    for (const actor of listActors(world)) {
        const capability = capabilityOf(actor);
        if (capability > leaderCapability) { leaderCapability = capability; leaderId = actor.id; }
    }
    return { actorId: leaderId, capability: Math.max(0, leaderCapability) };
}

// The capability anybody can download: published research and released weights.
export function publicCapabilityOf(world) {
    return world.globals.publicCapability || 0;
}

// Where the strongest AI at work in a country comes from: { capability, source, sourceId }.
// source: 'own' | 'corporation' | 'patron' | 'bloc' | 'public'
export function capabilitySourceIn(world, country) {
    let best = { capability: capabilityOf(country), source: 'own', sourceId: country.id };
    for (const corporation of Object.values(world.corporations)) {
        if ((corporation.shares[country.id] || 0) < CORPORATION_PRESENCE_SHARE || corporation.bannedIn[country.id]) continue;
        const capability = capabilityOf(corporation);
        if (capability > best.capability) best = { capability: capability, source: 'corporation', sourceId: corporation.id };
    }
    const patron = country.patron ? world.countries[country.patron] : null;
    if (patron && PATRON_EXPORT_SHARE * capabilityOf(patron) > best.capability) {
        best = { capability: PATRON_EXPORT_SHARE * capabilityOf(patron), source: 'patron', sourceId: patron.id };
    }
    const blocLeader = country.bloc && country.bloc !== country.id ? world.countries[country.bloc] : null;
    if (blocLeader && BLOC_EXPORT_SHARE * capabilityOf(blocLeader) > best.capability) {
        best = { capability: BLOC_EXPORT_SHARE * capabilityOf(blocLeader), source: 'bloc', sourceId: blocLeader.id };
    }
    // What is public reaches a country as far as its internet is open.
    const publicCapability = publicCapabilityOf(world) * country.internetOpenness;
    if (publicCapability > best.capability) best = { capability: publicCapability, source: 'public', sourceId: null };
    return best;
}

// 0 … 100: the strongest AI at work inside a country, whoever built it.
export function capabilityPresentIn(world, country) {
    return capabilitySourceIn(world, country).capability;
}

// A release of weights: what the releaser can do, everybody can do.
export function releaseWeights(world, actor) {
    world.globals.publicCapability = Math.max(publicCapabilityOf(world), RELEASED_WEIGHTS_SHARE * capabilityOf(actor));
}

// −1 … +1: how hard the large economies push AI, weighted by the size of each.
export function raceIntensityOf(world) {
    let weightedPolicy = 0;
    let weight = 0;
    for (const country of listCountries(world)) {
        if (country.type !== 'major' || country.machineRule) continue;
        weightedPolicy += country.aiPolicy * country.gdp;
        weight += country.gdp;
    }
    return weight > 0 ? clamp(weightedPolicy / weight, -1, 1) : 0;
}

export function isStraitAtWar(world) {
    return world.wars.some(function (war) { return war.attacker === CHIP_ISLAND_ID || war.defender === CHIP_ISLAND_ID; });
}

// Factor on research points spent on a frontier technology by one actor (without an actor: by one bound by nothing).
export function frontierPaceOf(world, actorId) {
    const racePace = 1 + RACE_PACE_WEIGHT * raceIntensityOf(world);
    const treatyPace = actorId ? 1 - TREATY_PACE_WEIGHT * treatyBindingOf(world, actorId) : 1;
    return FRONTIER_BASE_PACE * racePace * treatyPace * (isStraitAtWar(world) ? STRAIT_WAR_PACE_FACTOR : 1);
}

// ── Treaties bind those who sign them ──
// Each state and corporation has a treaty binding from 0 to 1: how far it has bound its own AI to slower, inspected
// work. A binding lowers the risk its own systems carry and slows its own frontier research, nobody else's.
// The strength of the treaties of the world is the bindings weighted by who builds frontier AI: a treaty without the
// leading builders is worth little.
const TREATY_BINDING_DECAY_PER_YEAR = 0.03;
export function treatyBindingOf(world, actorId) {
    const bindings = world.globals.treatyBindings;
    if (!bindings) return clamp(world.globals.treatyLevel || 0, 0, 1);   // a save from before the bindings: what ensureTreatyBindings will give
    return bindings[actorId] || 0;
}
// A save from before the bindings had one level for the world: every state and corporation starts bound that far.
export function ensureTreatyBindings(world) {
    if (world.globals.treatyBindings) return world.globals.treatyBindings;
    const oldLevel = clamp(world.globals.treatyLevel || 0, 0, 1);
    const bindings = {};
    if (oldLevel > 0) {
        for (const country of listCountries(world)) bindings[country.id] = oldLevel;
        for (const corporation of Object.values(world.corporations)) bindings[corporation.id] = oldLevel;
    }
    world.globals.treatyBindings = bindings;
    return bindings;
}
export function addTreatyBinding(world, actorId, bindingAdded) {
    const bindings = ensureTreatyBindings(world);
    bindings[actorId] = clamp((bindings[actorId] || 0) + bindingAdded, 0, 1);
    return bindings[actorId];
}
// Once a season: bindings fade by about 3% a year unless they are renewed.
export function decayTreatyBindings(world, seasonsPerYear) {
    const bindings = ensureTreatyBindings(world);
    const keptFactor = Math.pow(1 - TREATY_BINDING_DECAY_PER_YEAR, 1 / seasonsPerYear);
    for (const actorId of Object.keys(bindings)) bindings[actorId] *= keptFactor;
}
// 0 … 1: the share of the world's frontier capability that is bound, each actor counted by its binding.
export function treatyLevelOf(world) {
    const bindings = world.globals.treatyBindings;
    if (!bindings) return clamp(world.globals.treatyLevel || 0, 0, 1);
    let boundCapability = 0;
    let totalCapability = 0;
    for (const actor of listActors(world)) {
        const capability = capabilityOf(actor);
        totalCapability += capability;
        boundCapability += capability * (bindings[actor.id] || 0);
    }
    return totalCapability > 0 ? clamp(boundCapability / totalCapability, 0, 1) : 0;
}
// The ids of the most capable actors of the world, most capable first.
export function mostCapableActorIdsOf(world, count) {
    return listActors(world).map(function (actor) { return { actorId: actor.id, capability: capabilityOf(actor) }; })
        .sort(function (first, second) { return second.capability - first.capability; })
        .slice(0, count).map(function (entry) { return entry.actorId; });
}

export function isFrontierTech(techId) {
    const mechanics = TECH_MECHANICS[techId];
    return Boolean(mechanics) && mechanics.frontier > 0;
}

// Once a season: the leader is recorded, published knowledge follows it.
export function updateCapability(world, seasonsPerYear) {
    const leader = capabilityLeaderOf(world);
    world.globals.leaderId = leader.actorId;
    // The highest capability ever reached in the world. Kept under its old name, which saved games and events use.
    world.globals.agiProgress = Math.max(world.globals.agiProgress || 0, leader.capability);
    const publicTarget = PUBLIC_KNOWLEDGE_SHARE * world.globals.agiProgress;
    const publicNow = publicCapabilityOf(world);
    if (publicTarget > publicNow) {
        world.globals.publicCapability = publicNow + (1 - Math.pow(1 - PUBLIC_KNOWLEDGE_RATE_PER_YEAR, 1 / seasonsPerYear)) * (publicTarget - publicNow);
    }
}
