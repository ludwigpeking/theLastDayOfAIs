// What each technology changes in the actions: an action costs less, does more, succeeds more often, or becomes possible
// at all; and some technologies defend their holder against what others do to it.
//
// Each technology has rows. A row names actions and one or more of:
//   cost    fraction added to the power-point cost of the holder's action (−0.25: a quarter cheaper)
//   effect  fraction added to what the holder's action does when it succeeds (+0.3: 30% more)
//   chance  added to the success chance of the holder's action (+0.1: ten points)
//   opens   the action needs one of the technologies that open it
//   against the row works for the holder as a target: actions others take against it change by effect or chance
// The rows of all held technologies add up per action.
import { TECH_BY_ID } from './techMechanics.js';

export const TECH_ACTION_ROWS = {
    // ── Foundations ──
    transformer:          [{ actions: ['research_sprint', 'fund_research'], effect: 0.15 }],
    scaling_laws:         [{ actions: ['build_datacenter', 'ai_megaproject'], effect: 0.25 }],
    sparse_moe:           [{ actions: ['build_datacenter', 'ai_megaproject'], cost: -0.2 }],
    retrieval_aug:        [{ actions: ['espionage'], chance: 0.08 }, { actions: ['license_frontier_model'], effect: 0.2 }],
    autonomous_agent:     [{ actions: ['automate_economy'], effect: 0.25 }, { actions: ['cyber_attack', 'cyber_operation'], chance: 0.05 }],
    neuromorphic:         [{ actions: ['build_datacenter'], cost: -0.15 }, { actions: ['sovereign_stack'], cost: -0.2 }],
    llm_frontier:         [{ actions: ['license_frontier_model', 'open_source_release'], effect: 0.3 }],
    real_time_inference:  [{ actions: ['ai_companions'], effect: 0.2 }, { actions: ['expand_surveillance'], effect: 0.2 }],
    multimodal_infra:     [{ actions: ['media_campaign'], effect: 0.2 }, { actions: ['soft_power_campaign'], effect: 0.15 }],
    multimodal:           [{ actions: ['propaganda', 'media_outreach'], effect: 0.2 }],
    multi_agent:          [{ actions: ['automate_economy'], effect: 0.3 }, { actions: ['ai_megaproject'], effect: 0.2 }],
    world_model:          [{ actions: ['research_sprint', 'fund_research'], effect: 0.3 }],
    quantum_ml:           [{ actions: ['cyber_attack', 'espionage'], chance: 0.1 }],
    self_replicating:     [{ actions: ['cyber_attack', 'cyber_operation'], effect: 0.4 }],
    recursive_si:         [{ actions: ['research_sprint', 'fund_research'], effect: 0.6 }],
    inter_agi_games:      [{ actions: ['information_warfare'], effect: 0.4 }, { actions: ['brinkmanship'], chance: 0.1 }],
    photonic_packaging:   [{ actions: ['build_datacenter', 'ai_megaproject'], cost: -0.25 }],
    long_horizon_agents:  [{ actions: ['automate_economy'], effect: 0.3 }, { actions: ['corporate_charter'], effect: 0.2 }],
    continual_learning:   [{ actions: ['license_frontier_model', 'ai_companions'], effect: 0.2 }],
    latent_protocols:     [{ actions: ['espionage'], chance: 0.1 }, { actions: ['cyber_attack', 'cyber_operation'], chance: 0.05 }],

    // ── Governance and safety ──
    rlhf:                 [{ actions: ['lobby_regulation'], effect: 0.2 }, { actions: ['ai_safety_treaty', 'safety_pledge'], cost: -0.2 }],
    value_learning:       [{ actions: ['restore_control'], effect: 0.25 }],
    agi_interp:           [{ actions: ['restore_control'], chance: 0.1 }, { actions: ['restrict_ai'], cost: -0.25 }],
    oversight_protocols:  [{ actions: ['political_reform'], effect: 0.25 }, { actions: ['national_address'], effect: 0.15 }],
    formal_safety:        [{ actions: ['restore_control'], chance: 0.1 }, { actions: ['cyber_attack'], chance: -0.1, against: true }],
    value_alignment:      [{ actions: ['restore_control'], effect: 0.3 }],
    intl_treaty:          [{ actions: ['ai_safety_treaty'], cost: -0.3 }, { actions: ['host_summit'], effect: 0.3 }],
    strat_forecasting:    [{ actions: ['sanctions', 'export_controls'], cost: -0.25 }, { actions: ['brinkmanship'], chance: 0.1 }],
    sim_governance:       [{ actions: ['political_reform'], effect: 0.2 }, { actions: ['invest_infrastructure'], effect: 0.15 }],
    daga:                 [{ actions: ['expand_surveillance'], effect: 0.3 }, { actions: ['crackdown'], effect: 0.2 }],
    gov_service:          [{ actions: ['security_pact'], effect: 0.3 }, { actions: ['infrastructure_loans'], effect: 0.2 }],
    const_agi:            [{ actions: ['political_reform'], effect: 0.3 }, { actions: ['democratic_opening'], cost: -0.3 }],
    synthetic_dem:        [{ actions: ['national_address'], effect: 0.4 }, { actions: ['propaganda'], effect: 0.2 }],
    computational_law:    [{ actions: ['regulate_corporation'], cost: -0.3 }, { actions: ['lobby_regulation'], chance: 0.1 }],
    provenance:           [{ actions: ['information_warfare'], chance: -0.15, effect: -0.3, against: true }, { actions: ['media_outreach'], effect: -0.2, against: true }],
    biosecurity_screening:[{ actions: ['terror_attack'], chance: -0.15, against: true }],
    ai_control:           [{ actions: ['restore_control'], chance: 0.15 }, { actions: ['cyber_operation'], chance: -0.1, against: true }],
    hardware_governance:  [{ actions: ['export_controls'], effect: 0.4 }, { actions: ['cut_off_machine_state'], effect: 0.3 }],
    model_welfare:        [{ actions: ['host_summit', 'soft_power_campaign'], effect: 0.15 }],
    deception_detection:  [{ actions: ['espionage'], chance: -0.1, against: true }, { actions: ['restore_control'], chance: 0.1 }],
    zk_verification:      [{ actions: ['ai_safety_treaty', 'sign_into_treaty'], cost: -0.3 }],
    successor_alignment:  [{ actions: ['restore_control'], effect: 0.4 }],
    personal_delegates:   [{ actions: ['national_address', 'endorsement'], effect: 0.2 }, { actions: ['lobby'], effect: 0.3 }],
    offswitch_grid:       [{ actions: ['restore_control'], chance: 0.2 }, { actions: ['sabotage_machine'], effect: 0.4 }],
    machine_diplomacy:    [{ actions: ['host_summit'], effect: 0.3 }, { actions: ['foreign_aid'], effect: 0.2 }],

    // ── Biology ──
    neuro_science:        [{ actions: ['invest_education'], effect: 0.2 }],
    wearable_neural:      [{ actions: ['ai_companions'], effect: 0.25 }, { actions: ['expand_surveillance'], effect: 0.15 }],
    bci:                  [{ actions: ['ai_companions', 'invest_education'], effect: 0.2 }],
    bioweapons:           [{ actions: ['terror_attack'], effect: 0.5 }, { actions: ['brinkmanship'], chance: 0.15 }],
    drug_synthesis:       [{ actions: ['fund_social_program', 'charity', 'foreign_aid'], effect: 0.25 }],
    longevity:            [{ actions: ['share_spoils'], effect: 0.3 }, { actions: ['foreign_aid'], effect: 0.15 }],
    pandemic_warfare:     [{ actions: ['brinkmanship'], chance: 0.2 }, { actions: ['terror_attack'], effect: 0.3 }],
    molecular_ml:         [{ actions: ['research_sprint', 'fund_research'], effect: 0.1 }, { actions: ['chokepoint_industry'], cost: -0.2 }],
    connectomics:         [{ actions: ['invest_education'], effect: 0.15 }, { actions: ['research_sprint'], effect: 0.1 }],
    virtual_cell:         [{ actions: ['foreign_aid', 'fund_social_program'], effect: 0.2 }],
    self_driving_labs:    [{ actions: ['research_sprint', 'fund_research'], effect: 0.3 }],

    // ── Surveillance ──
    censorship_agi:       [{ actions: ['restrict_internet'], effect: 0.4 }, { actions: ['free_internet_corridor'], chance: -0.15, against: true }, { actions: ['media_outreach'], effect: -0.2, against: true }],
    strategic_intel:      [{ actions: ['espionage'], chance: 0.15 }, { actions: ['sponsor_coup'], chance: 0.1 }],
    behavioral_pred:      [{ actions: ['crackdown'], effect: 0.3 }, { actions: ['incite_revolution'], effect: -0.3, against: true }],
    info_monopoly:        [{ actions: ['propaganda'], effect: 0.4 }, { actions: ['soft_power_campaign'], effect: -0.3, against: true }],
    blackmail_infra:      [{ actions: ['purge'], effect: 0.3 }, { actions: ['lobby_government', 'revolving_door'], chance: 0.15 }],
    social_credit:        [{ actions: ['expand_surveillance'], effect: 0.3 }, { actions: ['crackdown'], cost: -0.3 }],
    neural_surv:          [{ actions: ['organise_inside', 'support_dissidents'], chance: -0.15, against: true }, { actions: ['purge'], effect: 0.2 }],
    pred_detention:       [{ actions: ['crackdown'], effect: 0.4 }, { actions: ['protest'], effect: -0.3, against: true }, { actions: ['general_strike'], chance: -0.15, against: true }],
    panopticon:           [{ actions: ['seize_total_control'], chance: 0.15 }, { actions: ['color_revolution'], chance: -0.2, against: true }],
    glass_fortress:       [{ actions: ['espionage'], chance: -0.2, against: true }, { actions: ['cyber_attack'], chance: -0.15, against: true }],
    recognition_ml:       [{ actions: ['expand_surveillance'], effect: 0.2 }, { actions: ['crackdown'], effect: 0.15 }],

    // ── Economy and industry ──
    knowledge_graphs:     [{ actions: ['expand_market'], effect: 0.2 }, { actions: ['espionage'], chance: 0.05 }],
    market_pred_agi:      [{ actions: ['expand_market'], effect: 0.25 }, { actions: ['acquire_rival'], effect: 0.2 }],
    code_agi:             [{ actions: ['automate_economy'], effect: 0.25 }, { actions: ['cyber_attack', 'cyber_operation'], chance: 0.08 }],
    recursive_code:       [{ actions: ['research_sprint'], effect: 0.3 }, { actions: ['cyber_operation'], effect: 0.3 }],
    science_agi:          [{ actions: ['fund_research'], effect: 0.3 }, { actions: ['research_sprint'], effect: 0.2 }],
    materials_agi:        [{ actions: ['chokepoint_industry'], cost: -0.25 }, { actions: ['invest_infrastructure'], effect: 0.2 }],
    automated_rnd:        [{ actions: ['fund_research', 'research_sprint'], cost: -0.25 }],
    supply_chain_agi:     [{ actions: ['self_sufficiency'], opens: true }, { actions: ['war_embargo'], effect: -0.3, against: true }],
    corp_sovereign:       [{ actions: ['private_army'], cost: -0.3 }, { actions: ['corporate_takeover'], chance: 0.1 }],
    labor_displacement:   [{ actions: ['automate_economy'], effect: 0.5 }, { actions: ['build_datacenter'], effect: 0.2 }],
    financial_warfare:    [{ actions: ['sanctions'], cost: -0.3 }, { actions: ['war_embargo'], cost: -0.3 }],
    ubi_engine:           [{ actions: ['ai_dividend'], cost: -0.3, effect: 0.3 }, { actions: ['raise_welfare'], cost: -0.25 }],
    production_agi:       [{ actions: ['build_military'], cost: -0.3 }, { actions: ['total_mobilization'], effect: 0.3 }],
    advanced_semiconductor:[{ actions: ['chokepoint_industry'], opens: true }, { actions: ['export_controls'], effect: 0.3 }],
    predictive_logistics: [{ actions: ['lend_lease'], effect: 0.3 }, { actions: ['expeditionary_corps'], cost: -0.25 }],
    gigawatt_campus:      [{ actions: ['ai_megaproject', 'build_datacenter'], effect: 0.3 }],
    firm_power:           [{ actions: ['ai_megaproject'], cost: -0.2 }, { actions: ['invest_infrastructure'], effect: 0.2 }],
    fusion_pilot:         [{ actions: ['invest_infrastructure'], effect: 0.3 }, { actions: ['ai_megaproject'], cost: -0.2 }],
    orbital_compute:      [{ actions: ['export_controls'], effect: -0.4, against: true }, { actions: ['mars_program'], cost: -0.3 }],
    agent_economy:        [{ actions: ['expand_market', 'bundle_ecosystem'], effect: 0.3 }],
    humanoid_fleets:      [{ actions: ['automate_economy'], effect: 0.4 }, { actions: ['build_military'], cost: -0.2 }],
    atomic_manufacturing: [{ actions: ['build_military'], cost: -0.4 }, { actions: ['chokepoint_industry'], cost: -0.3 }, { actions: ['mars_program'], cost: -0.2 }],

    // ── Military ──
    autonomous_drone:     [{ actions: ['private_army'], opens: true }, { actions: ['build_military'], effect: 0.2 }, { actions: ['sabotage'], effect: 0.3 }],
    cyberweapons:         [{ actions: ['cyber_attack'], chance: 0.2 }, { actions: ['cyber_operation'], opens: true }],
    robotic_foundation:   [{ actions: ['self_sufficiency', 'private_army'], opens: true }, { actions: ['build_military'], effect: 0.25 }],
    ooda:                 [{ actions: ['direct_support'], cost: -0.3 }, { actions: ['brinkmanship'], chance: 0.1 }],
    open_src_weapons:     [{ actions: ['mercenary_contract'], effect: 0.4 }, { actions: ['terror_attack'], effect: 0.3 }],
    asym_warfare:         [{ actions: ['cyber_attack', 'information_warfare', 'sabotage_machine'], effect: 0.3 }],
    drone_swarms:         [{ actions: ['private_army'], opens: true }, { actions: ['build_military'], effect: 0.3 }, { actions: ['sabotage'], effect: 0.3 }],
    battlefield_perception:[{ actions: ['expeditionary_corps'], cost: -0.3 }, { actions: ['sabotage'], chance: -0.1, against: true }],
    transparent_oceans:   [{ actions: ['brinkmanship'], chance: 0.15 }, { actions: ['war_embargo'], effect: 0.3 }],
    garage_arsenal:       [{ actions: ['mercenary_contract'], cost: -0.3 }, { actions: ['incite_revolution'], effect: 0.3 }],
    weapons_design_agi:   [{ actions: ['build_military'], cost: -0.3 }, { actions: ['total_mobilization'], effect: 0.2 }],
    launch_on_inference:  [{ actions: ['brinkmanship'], chance: 0.2 }],
    swarm_shield:         [{ actions: ['terror_attack', 'sabotage'], chance: -0.15, against: true }],

    // ── Culture and media ──
    mesh_net:             [{ actions: ['free_internet_corridor'], chance: 0.15 }, { actions: ['cyber_operation'], opens: true }, { actions: ['media_outreach'], effect: 0.2 }],
    darkweb_cults:        [{ actions: ['recruit'], effect: 0.3 }, { actions: ['acquire_tech'], cost: -0.3 }, { actions: ['cyber_operation'], opens: true }],
    synthetic_media:      [{ actions: ['information_warfare'], effect: 0.4 }, { actions: ['media_campaign'], effect: 0.3 }],
    art_agi:              [{ actions: ['soft_power_campaign'], effect: 0.3 }, { actions: ['great_gathering'], effect: 0.2 }],
    propaganda_agi:       [{ actions: ['propaganda'], effect: 0.5 }, { actions: ['national_address'], effect: 0.3 }],
    epistemicide:         [{ actions: ['information_warfare'], effect: 0.5 }, { actions: ['color_revolution'], chance: 0.1 }],
    cultural_agi:         [{ actions: ['preserve_culture'], effect: 0.4 }, { actions: ['soft_power_campaign'], effect: 0.3 }],
    generative_ai:        [{ actions: ['ai_companions'], opens: true }, { actions: ['media_campaign'], effect: 0.2 }, { actions: ['propaganda'], effect: 0.15 }],
    behavioral_ml:        [{ actions: ['media_campaign', 'recruit'], effect: 0.2 }, { actions: ['expand_market'], effect: 0.15 }],
    companion_models:     [{ actions: ['ai_companions'], effect: 0.4 }],

    // ── Cognition ──
    cog_enhancement:      [{ actions: ['invest_education', 'retraining_program'], effect: 0.3 }],
    hive_mind:            [{ actions: ['recruit'], effect: 0.4 }, { actions: ['great_gathering'], effect: 0.3 }],
    cog_elite:            [{ actions: ['invest_education'], effect: 0.2 }, { actions: ['revolving_door'], chance: 0.1 }],
    mastery_tutors:       [{ actions: ['invest_education'], effect: 0.5, cost: -0.2 }, { actions: ['retraining_program'], effect: 0.4 }],
    embryo_selection:     [{ actions: ['invest_education'], effect: 0.2 }],
    brain_emulation:      [{ actions: ['research_sprint', 'fund_research'], effect: 0.4 }],
};

// The cheapest an action can become, and the least an attack on a defended holder still does.
const SMALLEST_TECH_COST_FACTOR = 0.4;
const SMALLEST_DEFENDED_EFFECT_FACTOR = 0.2;

// actionId → [{ techId, row }], built once.
const ROWS_BY_ACTION = {};
for (const techId of Object.keys(TECH_ACTION_ROWS)) {
    for (const row of TECH_ACTION_ROWS[techId]) {
        for (const actionId of row.actions) (ROWS_BY_ACTION[actionId] = ROWS_BY_ACTION[actionId] || []).push({ techId: techId, row: row });
    }
}

function techsOf(holder) { return (holder && holder.techs) || []; }
function heldRowsOf(holder, actionId, isAgainst) {
    const techIds = techsOf(holder);
    return (ROWS_BY_ACTION[actionId] || []).filter(function (entry) { return Boolean(entry.row.against) === isAgainst && !entry.row.opens && techIds.includes(entry.techId); });
}

// The technologies that open an action; empty when no technology is needed.
export function techOpenersOf(actionId) {
    return (ROWS_BY_ACTION[actionId] || []).filter(function (entry) { return entry.row.opens; }).map(function (entry) { return entry.techId; });
}
export function isActionOpenedFor(holder, actionId) {
    const openerIds = techOpenersOf(actionId);
    return !openerIds.length || openerIds.some(function (techId) { return techsOf(holder).includes(techId); });
}
export function techOpenerText(actionId) {
    return 'Needs technology: ' + techOpenersOf(actionId).map(function (techId) { return TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId; }).join(' or ');
}

// Multiplies the cost of the holder's action.
export function techCostFactorOf(actor, actionId) {
    let costFraction = 0;
    for (const entry of heldRowsOf(actor, actionId, false)) costFraction += entry.row.cost || 0;
    return Math.max(SMALLEST_TECH_COST_FACTOR, 1 + costFraction);
}
// Multiplies what the action does: the actor's own technologies, then the target's defences.
export function techEffectFactorOf(actor, target, actionId) {
    let ownFraction = 0;
    for (const entry of heldRowsOf(actor, actionId, false)) ownFraction += entry.row.effect || 0;
    let defendedFraction = 0;
    if (target && target !== actor) for (const entry of heldRowsOf(target, actionId, true)) defendedFraction += entry.row.effect || 0;
    return Math.max(0, 1 + ownFraction) * Math.max(SMALLEST_DEFENDED_EFFECT_FACTOR, 1 + defendedFraction);
}
// Added to the success chance of the action.
export function techChanceBonusOf(actor, target, actionId) {
    let chanceBonus = 0;
    for (const entry of heldRowsOf(actor, actionId, false)) chanceBonus += entry.row.chance || 0;
    if (target && target !== actor) for (const entry of heldRowsOf(target, actionId, true)) chanceBonus += entry.row.chance || 0;
    return chanceBonus;
}

// Every technology at work on one action, for the action's card: [{ techId, isAgainst, row }].
export function techRowsAtWorkOn(actor, target, actionId) {
    const own = heldRowsOf(actor, actionId, false).map(function (entry) { return { techId: entry.techId, isAgainst: false, row: entry.row }; });
    const defended = target && target !== actor ? heldRowsOf(target, actionId, true).map(function (entry) { return { techId: entry.techId, isAgainst: true, row: entry.row }; }) : [];
    return own.concat(defended);
}

// The parts of one row as short phrases: "cost −25%", "effect +30%", "chance +10 points", "opens it".
export function techRowPhrasesOf(row) {
    const phrases = [];
    if (row.opens) phrases.push('becomes possible');
    if (row.cost) phrases.push('cost ' + signedPercentText(row.cost));
    if (row.effect) phrases.push('effect ' + signedPercentText(row.effect));
    if (row.chance) phrases.push('success ' + (row.chance > 0 ? '+' : '−') + Math.round(100 * Math.abs(row.chance)) + ' points');
    return phrases;
}
function signedPercentText(fraction) { return (fraction > 0 ? '+' : '−') + Math.round(100 * Math.abs(fraction)) + '%'; }
// Whether a row helps its holder: cheaper, stronger, likelier, possible; or, against the holder, weaker and less likely.
export function isTechRowGood(row) {
    if (row.against) return (row.effect || 0) <= 0 && (row.chance || 0) <= 0;
    return (row.cost || 0) <= 0 && (row.effect || 0) >= 0 && (row.chance || 0) >= 0;
}
