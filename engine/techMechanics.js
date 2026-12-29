// What each technology does to the simulation, beyond the per-polity buffs stored in techData.js.
//   automation        → raises the AI-adoption ceiling of every country where the tech is present
//   displacementBoost → extra share of each adoption step that turns into displaced workers
//   surveillancePower → multiplies the effect of surveillance (control, revolution suppression)
//   mediaPower        → speeds tradition erosion, strengthens propaganda and information warfare
//   safety            → reduces world AI risk (alignment debt)
//   risk              → adds to world AI risk while held
//   militaryPower     → multiplies military strength in wars
//   frontier          → weight toward world AGI progress
//   welfareEfficiency → cheaper welfare (fraction of standing cost saved)
//   cultureProtection → fraction of tradition erosion prevented
import { TECHS } from './techData.js';
import { FUTURE_TECH_MECHANICS } from './techDataFuture.js';

const DOMAIN_DEFAULTS = {
    found: { automation: 0.6, risk: 0.6, frontier: 1.0 },
    econ:  { automation: 1.2, frontier: 0.6 },
    surv:  { surveillancePower: 1.0, risk: 0.2 },
    mil:   { militaryPower: 1.0, risk: 0.3 },
    cult:  { mediaPower: 1.0 },
    gov:   { safety: 1.0 },
    bio:   { automation: 0.3, risk: 0.4, frontier: 0.3 },
    cog:   { automation: 0.6, risk: 0.6, frontier: 0.8 },
};

// Hand-tuned values for technologies whose meaning goes beyond their domain.
const OVERRIDES = {
    labor_displacement: { automation: 4.0, displacementBoost: 0.35 },
    robotic_foundation: { automation: 3.0, displacementBoost: 0.15, militaryPower: 1.0 },
    production_agi:     { automation: 3.0, displacementBoost: 0.15 },
    code_agi:           { automation: 1.6, displacementBoost: 0.08 },
    automated_rnd:      { automation: 2.0 },
    supply_chain_agi:   { automation: 1.6 },
    ubi_engine:         { welfareEfficiency: 0.4, automation: 1.0 },
    recursive_si:       { risk: 6.0, frontier: 3.0 },
    inter_agi_games:    { risk: 5.0, frontier: 3.0 },
    self_replicating:   { risk: 4.5, frontier: 1.5 },
    world_model:        { risk: 1.5, frontier: 1.5 },
    multi_agent:        { risk: 1.2, frontier: 1.2 },
    llm_frontier:       { risk: 0.8, frontier: 1.4 },
    hive_mind:          { risk: 1.5, frontier: 1.2 },
    rlhf:               { safety: 1.0 },
    value_learning:     { safety: 1.5 },
    agi_interp:         { safety: 2.5 },
    oversight_protocols:{ safety: 2.0 },
    formal_safety:      { safety: 3.0 },
    value_alignment:    { safety: 3.0 },
    const_agi:          { safety: 4.0 },
    intl_treaty:        { safety: 2.0 },
    computational_law:  { safety: 0.5 },
    daga:               { safety: 1.0, surveillancePower: 1.0 },
    gov_service:        { safety: 0.0, automation: 1.5 },
    synthetic_dem:      { safety: 0.0, mediaPower: 2.0 },
    sim_governance:     { safety: 0.5 },
    generative_ai:      { mediaPower: 1.2 },
    behavioral_ml:      { mediaPower: 0.8, surveillancePower: 0.5 },
    synthetic_media:    { mediaPower: 2.5 },
    propaganda_agi:     { mediaPower: 3.0 },
    epistemicide:       { mediaPower: 3.5 },
    art_agi:            { mediaPower: 1.5 },
    cultural_agi:       { mediaPower: 1.0, cultureProtection: 0.25 },
    mesh_net:           { mediaPower: 0.8 },
    darkweb_cults:      { mediaPower: 1.5, risk: 0.5 },
    recognition_ml:     { surveillancePower: 1.0 },
    behavioral_pred:    { surveillancePower: 1.5 },
    censorship_agi:     { surveillancePower: 1.5 },
    info_monopoly:      { surveillancePower: 2.0, mediaPower: 1.0 },
    social_credit:      { surveillancePower: 2.0 },
    pred_detention:     { surveillancePower: 2.0 },
    blackmail_infra:    { surveillancePower: 1.5 },
    panopticon:         { surveillancePower: 3.0 },
    neural_surv:        { surveillancePower: 3.0 },
    glass_fortress:     { surveillancePower: 3.5 },
    autonomous_drone:   { militaryPower: 1.5 },
    drone_swarms:       { militaryPower: 2.0, risk: 0.6 },
    ooda:               { militaryPower: 2.5, risk: 0.8 },
    asym_warfare:       { militaryPower: 3.0, risk: 1.0 },
    cyberweapons:       { militaryPower: 1.0, risk: 0.6 },
    open_src_weapons:   { militaryPower: 1.0, risk: 1.5 },
    bioweapons:         { risk: 2.5 },
    pandemic_warfare:   { risk: 4.0 },
    cog_elite:          { automation: 1.0 },
    cog_enhancement:    { automation: 0.8 },
};

function buildMechanics() {
    const mechanicsById = {};
    for (const tech of TECHS) {
        const tierFactor = 1 + tech.tier * 0.15;
        const defaults = DOMAIN_DEFAULTS[tech.domain] || {};
        const overrides = OVERRIDES[tech.id] || FUTURE_TECH_MECHANICS[tech.id] || {};
        const mechanics = {
            automation: 0, displacementBoost: 0, surveillancePower: 0, mediaPower: 0, safety: 0,
            risk: 0, militaryPower: 0, frontier: 0, welfareEfficiency: 0, cultureProtection: 0,
        };
        for (const key of Object.keys(defaults)) mechanics[key] = defaults[key];
        for (const key of Object.keys(overrides)) mechanics[key] = overrides[key];
        // Scaling with tier only for the cumulative strength values; fractions stay as authored.
        for (const key of ['automation', 'surveillancePower', 'mediaPower', 'safety', 'risk', 'militaryPower', 'frontier']) {
            mechanics[key] = mechanics[key] * tierFactor;
        }
        mechanicsById[tech.id] = mechanics;
    }
    return mechanicsById;
}

export const TECH_MECHANICS = buildMechanics();

export const TECH_BY_ID = {};
for (const tech of TECHS) TECH_BY_ID[tech.id] = tech;

// Polity key used by the tech data for access and buffs.
export function polityKeyOf(actorType, regime) {
    if (actorType === 'corporation') return 'corp';
    if (actorType === 'nsa') return 'ns';
    if (regime === 'authoritarian' || regime === 'totalitarian') return 'auth';
    return 'dem';
}

// Research cost for this polity, or null if the polity has no access.
export function researchCostFor(techId, polityKey) {
    const tech = TECH_BY_ID[techId];
    if (!tech) return null;
    const access = tech.access[polityKey];
    if (access === false || access === undefined) return null;
    const baseCost = Math.max(250, tech.cost);
    return access === 'partial' ? Math.ceil(baseCost * 1.5) : baseCost;
}

// Sum of a mechanic over a set of tech ids.
export function sumMechanic(techIds, mechanicName) {
    let total = 0;
    for (const techId of techIds) {
        const mechanics = TECH_MECHANICS[techId];
        if (mechanics) total += mechanics[mechanicName];
    }
    return total;
}

// The share of each flat buff in techData.js that works: technologies act mostly through the actions they change
// (techActions.js), so their flat research buff counts at a fraction of its listed size.
export const FLAT_BUFF_SHARES = { tech_buff: 0.5, gdp_buff: 1, mil_buff: 1 };
// One technology's buff for a polity, in percent, as it works in the game.
export function flatBuffOf(techId, polityKey, buffName) {
    const tech = TECH_BY_ID[techId];
    const buffs = tech && tech.effects && tech.effects[polityKey];
    return buffs && buffs[buffName] ? buffs[buffName] * FLAT_BUFF_SHARES[buffName] : 0;
}
// Sum of a per-polity buff (tech_buff, gdp_buff, mil_buff — percentages) over a set of tech ids.
export function sumPolityBuff(techIds, polityKey, buffName) {
    let total = 0;
    for (const techId of techIds) total += flatBuffOf(techId, polityKey, buffName);
    return total;
}

// Maximum possible frontier score (all techs held) — normalizes world AGI progress.
export const FRONTIER_SCORE_MAXIMUM = sumMechanic(TECHS.map(function (tech) { return tech.id; }), 'frontier');

// Frontier score of Recursive Self-Improvement and everything it builds on: an actor this capable has reached AGI.
function prerequisiteClosureOf(techId) {
    const held = new Set([techId]);
    const queue = [techId];
    while (queue.length) {
        for (const prerequisiteId of TECH_BY_ID[queue.pop()].pre) {
            if (!held.has(prerequisiteId)) { held.add(prerequisiteId); queue.push(prerequisiteId); }
        }
    }
    return Array.from(held);
}
export const AGI_FRONTIER_SCORE = sumMechanic(prerequisiteClosureOf('recursive_si'), 'frontier');
