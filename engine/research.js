// Research: output per actor, available techs, completion and diffusion.
import { TECHS } from './techData.js';
import { TECH_BY_ID, polityKeyOf, researchCostFor, sumPolityBuff } from './techMechanics.js';
import { actorTypeOf, getActor, listActors, listCountries, corporationFootprint, followerEconomy, addLogEntry, displayName, clamp, TURNS_PER_YEAR, seasonalChance, lastingFactorOf } from './world.js';
import { nextRandom, randomPick } from './random.js';
import { researchRegimeFactor } from './factions.js';
import { frontierPaceOf, isFrontierTech, isTreatyMember, isTreatyBannedTech } from './capability.js';

export function polityKeyOfActor(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    return polityKeyOf(actorType, actor.regime);
}

// Research points produced per season.
export function researchOutputOf(world, actorId) {
    return annualResearchOutputOf(world, actorId) / TURNS_PER_YEAR;
}

// Research points produced over a year at the current pace.
export function annualResearchOutputOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    const polityKey = polityKeyOf(actorType, actor.regime);
    const techBuff = 1 + sumPolityBuff(actor.techs, polityKey, 'tech_buff') / 100;
    // Export controls and cyber operations suppress this turn's research (capped at 60%).
    const suppression = 1 - Math.min(0.6, actor.researchPenalty || 0);
    let output;
    if (actorType === 'state') {
        const policyFactor = 1 + 0.3 * actor.aiPolicy;
        const opennessFactor = 0.75 + 0.25 * actor.internetOpenness;
        output = 0.55 * Math.pow(actor.gdp, 0.8) * actor.literacy * actor.literacy * policyFactor * opennessFactor * techBuff * researchRegimeFactor(world, actor);
    } else if (actorType === 'corporation') {
        output = 4.0 * actor.researchIntensity * Math.pow(Math.max(1, corporationFootprint(world, actor)), 0.6) * techBuff;
    } else {
        output = 2.0 * Math.pow(Math.max(1, followerEconomy(world, actor)), 0.75) * techBuff;
    }
    // No lab can absorb unlimited compute: output saturates around the cost of a frontier technology.
    const saturatedOutput = output < 3000 ? output : 3000 + 3000 * (1 - Math.exp(-(output - 3000) / 3000));
    return saturatedOutput * suppression * lastingFactorOf(actor, 'research');
}

export function techIsAvailableTo(world, actorId, techId) {
    const actor = getActor(world, actorId);
    const tech = TECH_BY_ID[techId];
    if (!tech || actor.techs.includes(techId)) return false;
    if (researchCostFor(techId, polityKeyOfActor(world, actorId)) === null) return false;
    // A member of the AI Safety Treaty may not research, adopt or be handed what the treaty bans.
    if (isTreatyBannedTech(techId) && isTreatyMember(world, actorId)) return false;
    return tech.pre.every(function (prerequisiteId) { return actor.techs.includes(prerequisiteId); });
}

export function availableTechsFor(world, actorId) {
    return TECHS.filter(function (tech) { return techIsAvailableTo(world, actorId, tech.id); })
        .map(function (tech) { return tech.id; });
}

// Following is cheaper than leading: where other states already have a technology, its papers, its engineers and its
// parts can be had. The cost falls with the share of the world's states that hold it, by CATCH_UP_GREATEST_DISCOUNT
// when every state does. Not on the frontier: frontier systems wait for compute, whoever has built them before.
export const CATCH_UP_GREATEST_DISCOUNT = 0.6;
export function catchUpOf(world, techId) {
    if (isFrontierTech(techId)) return { holderCount: 0, countryCount: 0, discount: 0, isFrontier: true };
    const countries = listCountries(world);
    const holderCount = countries.filter(function (country) { return country.techs.includes(techId); }).length;
    return { holderCount: holderCount, countryCount: countries.length, discount: countries.length ? CATCH_UP_GREATEST_DISCOUNT * holderCount / countries.length : 0 };
}

// The frontier is the slow part of research: it waits for compute and for what the world allows, so its technologies
// cost more work the slower the frontier moves (see frontierPaceOf).
export function researchCostForActor(world, actorId, techId) {
    const baseCost = researchCostFor(techId, polityKeyOfActor(world, actorId));
    if (baseCost === null) return baseCost;
    if (!isFrontierTech(techId)) return Math.ceil(baseCost * (1 - catchUpOf(world, techId).discount));
    return Math.ceil(baseCost / frontierPaceOf(world, actorId));
}

export function grantTech(world, actorId, techId, reason) {
    const actor = getActor(world, actorId);
    if (!actor || actor.techs.includes(techId) || !TECH_BY_ID[techId]) return false;
    if (isTreatyBannedTech(techId) && isTreatyMember(world, actorId)) return false;
    actor.techs.push(techId);
    // Progress on a project that arrives by other means (leak, theft, diffusion) carries over to the next project.
    if (actor.research.techId === techId) actor.research = { techId: null, progress: actor.research.progress };
    addLogEntry(world, {
        kind: 'tech', actorId: actorId, techId: techId, importance: 1,
        text: displayName(world, actorId) + ' ' + (reason || 'acquires') + ' ' + TECH_BY_ID[techId].name,
    });
    return true;
}

// Adds research points to the current project; completes it when paid.
export function advanceResearch(world, actorId, researchPoints) {
    const actor = getActor(world, actorId);
    if (!actor.research.techId || !techIsAvailableTo(world, actorId, actor.research.techId)) {
        actor.research = { techId: null, progress: actor.research.progress || 0 };
        return;
    }
    actor.research.progress += researchPoints;
    const cost = researchCostForActor(world, actorId, actor.research.techId);
    if (actor.research.progress >= cost) {
        const completedTechId = actor.research.techId;
        const overflow = actor.research.progress - cost;
        actor.research = { techId: null, progress: overflow };
        grantTech(world, actorId, completedTechId, 'develops');
    }
}

// Techs spread: the more actors hold a tech and the older (lower tier) it is, the faster it diffuses.
export function diffuseTechs(world) {
    const actors = listActors(world);
    const holderCount = {};
    for (const actor of actors) for (const techId of actor.techs) holderCount[techId] = (holderCount[techId] || 0) + 1;
    for (const actor of actors) {
        const actorId = actor.id;
        const actorType = actorTypeOf(world, actorId);
        let opennessFactor = 1;
        if (actorType === 'state') opennessFactor = 0.4 + 0.6 * actor.internetOpenness;
        if (actorType === 'nsa') opennessFactor = 0.5;
        for (const techId of Object.keys(holderCount)) {
            if (actor.techs.includes(techId)) continue;
            if (!techIsAvailableTo(world, actorId, techId)) continue;
            const tech = TECH_BY_ID[techId];
            const holderFraction = holderCount[techId] / actors.length;
            const ageFactor = tech.tier <= 2 ? 2.0 : tech.tier <= 5 ? 1.0 : 0.5;
            const annualProbability = clamp(0.06 * holderFraction * ageFactor * opennessFactor, 0, 0.12);
            if (nextRandom(world) < seasonalChance(annualProbability)) grantTech(world, actorId, techId, 'adopts (diffusion)');
        }
    }
}

// A tech of the source actor leaks to several others (events, open-source releases).
export function leakTech(world, sourceActorId, recipientCount) {
    const source = getActor(world, sourceActorId);
    if (!source || !source.techs.length) return null;
    const leakableTechs = source.techs.filter(function (techId) { return TECH_BY_ID[techId].tier >= 1; });
    const techId = randomPick(world, leakableTechs.length ? leakableTechs : source.techs);
    const candidates = listActors(world).filter(function (actor) {
        return actor.id !== sourceActorId && techIsAvailableTo(world, actor.id, techId);
    });
    let granted = 0;
    while (granted < recipientCount && candidates.length) {
        const index = Math.floor(nextRandom(world) * candidates.length);
        const recipient = candidates.splice(index, 1)[0];
        if (grantTech(world, recipient.id, techId, 'obtains a leaked copy of')) granted++;
    }
    return techId;
}
