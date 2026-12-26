// Doctrines: the strategic directions of each role. A doctrine makes a family of actions cheaper and stronger,
// unlocks one action nobody else has, and pays out three milestones (power points and a permanent income bonus).
// The player picks one at the start and may change course later, at a price.
import { listCountries, getActor, actorTypeOf, clamp, addLogEntry, corporationFootprint, turnsInYears } from './world.js';
import { TECH_BY_ID } from './techMechanics.js';
import {
    autocraciesOf, isAutocracy, worldGdpOf, sphereShareOf, clientStatesOf, capturedCountriesOf, capturedGdpShareOf,
    footprintShareOf, followerShareOfWorld, safetyTechCountOf,
} from './victory.js';
import { blocStandingOf, creedStatesOf } from './factions.js';

export const DOCTRINE_CHANGE_COST = 60;
export const DOCTRINE_CHANGE_INTERVAL_YEARS = 4;
export const MILESTONE_REWARDS = [
    { powerPoints: 50, incomeBonus: 0 },
    { powerPoints: 80, incomeBonus: 0.05 },
    { powerPoints: 120, incomeBonus: 0.10 },
];

// ── Measures used by milestones ─────────────────────────────────────────────

function ratioProgress(current, target) { return clamp(current / target, 0, 1); }

function liberatedCount(world) {
    return world.stats.regimeChanges.filter(function (change) {
        return (change.from === 'authoritarian' || change.from === 'totalitarian') && (change.to === 'democracy' || change.to === 'alib');
    }).length;
}

function instigatedCount(world, actorId) {
    return world.stats.regimeChanges.filter(function (change) { return change.instigatorId === actorId; }).length;
}

// Regimes that fell to the actor's own uprising, or turned democratic after the actor had worked on them for years.
const BACKING_ACTION_IDS = ['support_dissidents', 'soft_power_campaign', 'free_internet_corridor', 'color_revolution', 'shelter_exiles'];
const BACKING_ACTION_COUNT = 3;
function backedFallCount(world, actorId) {
    return world.stats.regimeChanges.filter(function (change) {
        if (change.instigatorId === actorId) return true;
        if (change.to !== 'democracy' || change.countryId === actorId) return false;
        const backingActions = world.stats.actions.filter(function (record) {
            return record.actorId === actorId && record.targetId === change.countryId && record.success && record.turn <= change.turn && BACKING_ACTION_IDS.includes(record.actionId);
        });
        return backingActions.length >= BACKING_ACTION_COUNT;
    }).length;
}

function sanctionedAutocracies(world, actorId) {
    return autocraciesOf(world).filter(function (country) { return country.sanctions[actorId]; }).length;
}

function autocracyGdpShare(world) {
    let autocracyGdp = 0;
    for (const country of autocraciesOf(world)) autocracyGdp += country.gdp;
    return autocracyGdp / worldGdpOf(world);
}

function freeStateCount(world) {
    return listCountries(world).length - autocraciesOf(world).length;
}

function mostStateTechs(world) {
    let most = 0;
    for (const country of listCountries(world)) most = Math.max(most, country.techs.length);
    return most;
}

function sphereTargetOf(world, country) {
    const ideology = world.player && world.player.id === country.id && world.player.ideology ? world.player.ideology : country.regime;
    if (ideology === 'totalitarian') return country.type === 'major' ? 0.40 : 0.12;
    return country.type === 'major' ? 0.35 : 0.08;
}

function gdpGrowthSinceStart(world, country) {
    return country.gdp / world.victoryBaseline.gdpByCountry[country.id];
}

function economyShareGrowth(world, country) {
    const startShare = world.victoryBaseline.gdpByCountry[country.id] / world.victoryBaseline.worldGdp;
    return (country.gdp / worldGdpOf(world)) / startShare;
}

function strongholdCount(world, nonStateId, minimumShare) {
    return listCountries(world).filter(function (country) { return (country.followers[nonStateId] || 0) >= minimumShare; }).length;
}

function gdpWeightedAiPolicy(world) {
    let weightedSum = 0;
    for (const country of listCountries(world)) weightedSum += country.aiPolicy * country.gdp;
    return weightedSum / worldGdpOf(world);
}

function marketsAbove(world, corporation, minimumShare) {
    return Object.keys(corporation.shares).filter(function (countryId) {
        return corporation.shares[countryId] >= minimumShare && !corporation.bannedIn[countryId];
    }).length;
}

function isLargestCorporation(world, corporation) {
    const ownFootprint = corporationFootprint(world, corporation);
    return Object.values(world.corporations).every(function (rival) { return rival.id === corporation.id || corporationFootprint(world, rival) <= ownFootprint; });
}

function hasMostCorporateTechs(world, corporation) {
    return Object.values(world.corporations).every(function (rival) { return rival.id === corporation.id || rival.techs.length <= corporation.techs.length; });
}

function highestTechTier(actor) {
    let highest = 0;
    for (const techId of actor.techs) highest = Math.max(highest, TECH_BY_ID[techId].tier);
    return highest;
}

// ── Catalog ─────────────────────────────────────────────────────────────────
// milestone.measure(world, actor) returns a progress between 0 and 1; 1 means reached.

const SPHERE_MILESTONES = [
    { id: 'first_client', label: 'Your first client state', measure: function (world, actor) { return ratioProgress(clientStatesOf(world, actor.id).length, 1); } },
    { id: 'network', label: 'Three client states', measure: function (world, actor) { return ratioProgress(clientStatesOf(world, actor.id).length, 3); } },
    { id: 'three_quarters', label: 'Your sphere reaches nine tenths of its goal', measure: function (world, actor) { return ratioProgress(sphereShareOf(world, actor.id), 0.9 * sphereTargetOf(world, actor)); } },
];

export const DOCTRINES = [
    // ── Democracy ──
    {
        id: 'arsenal_of_democracy', role: 'democracy', name: 'Arsenal of Democracy',
        tagline: 'Contain them, starve them, outlast them.',
        description: 'Autocracies run on growth and chips. Deny both, stand behind every state they threaten, and strike when one of them cracks.',
        costFactors: { sanctions: 0.7, export_controls: 0.7, build_military: 0.75, direct_support: 0.7, lend_lease: 0.7 },
        effectFactors: { sanctions: 1.5, export_controls: 1.4 },
        milestones: [
            { id: 'containment', label: 'Three autocracies under your sanctions at once', measure: function (world, actor) { return ratioProgress(sanctionedAutocracies(world, actor.id), 3); } },
            { id: 'first_dominoes', label: 'Two autocracies have become free', measure: function (world) { return ratioProgress(liberatedCount(world), 2); } },
            { id: 'shrunk', label: 'Autocracies hold under 15% of the world economy', measure: function (world) {
                const share = autocracyGdpShare(world);
                return share <= 0.15 ? 1 : clamp((world.victoryBaseline.autocracyGdpShare - share) / (world.victoryBaseline.autocracyGdpShare - 0.15), 0, 0.99);
            } },
        ],
    },
    {
        id: 'beacon', role: 'democracy', name: 'The Beacon',
        tagline: 'Turn their peoples, not their borders.',
        description: 'Culture, open networks and money for dissidents. Slow, cheap and deniable — until the square fills.',
        costFactors: { soft_power_campaign: 0.7, support_dissidents: 0.7, color_revolution: 0.8 },
        effectFactors: { soft_power_campaign: 1.5, support_dissidents: 1.3 },
        chanceBonuses: { color_revolution: 0.12, free_internet_corridor: 0.1 },
        softPowerAppeal: function () { return 1.5; },
        milestones: [
            { id: 'hearts', label: 'Democracy has 35% support in four autocracies', measure: function (world) {
                return ratioProgress(autocraciesOf(world).filter(function (country) { return country.politics.democracy >= 0.35; }).length, 4);
            } },
            { id: 'spark', label: 'A regime falls to a movement you backed', measure: function (world, actor) { return ratioProgress(backedFallCount(world, actor.id), 1); } },
            { id: 'tide', label: 'Twenty-two free states', measure: function (world) {
                return clamp((freeStateCount(world) - world.victoryBaseline.freeStateCount) / (22 - world.victoryBaseline.freeStateCount), 0, 1);
            } },
        ],
    },
    {
        id: 'aligned_abundance', role: 'democracy', name: 'Aligned Abundance',
        tagline: 'Win the argument by being the place everyone wants to live.',
        description: 'Safe AI, shared dividends, nobody left behind. Your legitimacy becomes your foreign policy: the higher it stands, the harder your example pulls on closed societies.',
        costFactors: { raise_welfare: 0.6, retraining_program: 0.7, ai_safety_treaty: 0.7, fund_research: 0.8, invest_education: 0.8 },
        effectFactors: { ai_safety_treaty: 1.5, retraining_program: 1.4 },
        softPowerAppeal: function (world, actor) { return 1 + clamp((actor.legitimacy - 50) / 15, 0, 2.5); },
        milestones: [
            { id: 'soft_landing', label: 'AI adoption 30% with unemployment under 8%', measure: function (world, actor) {
                return ratioProgress(actor.aiAdoption, 0.3) * (actor.unemployment < 0.08 ? 1 : 0.8);
            } },
            { id: 'guardrails', label: 'Six safety technologies in your hands', measure: function (world, actor) { return ratioProgress(safetyTechCountOf(actor), 6); } },
            { id: 'proof', label: 'Legitimacy 70 with AI adoption 45%', measure: function (world, actor) {
                return Math.min(ratioProgress(actor.legitimacy, 70), ratioProgress(actor.aiAdoption, 0.45));
            } },
        ],
    },
    // ── Authoritarian ──
    {
        id: 'developmental_state', role: 'authoritarian', name: 'The Developmental State',
        tagline: 'Deliver growth and nobody asks for a vote.',
        description: 'Concrete, classrooms and compute. Legitimacy is bought with output — as long as the displaced are kept busy.',
        costFactors: { invest_infrastructure: 0.7, invest_education: 0.7, automate_economy: 0.7, fund_research: 0.75, retraining_program: 0.8 },
        effectFactors: { automate_economy: 1.3, invest_infrastructure: 1.3 },
        milestones: [
            { id: 'takeoff', label: 'Economy 40% larger than at the start', measure: function (world, actor) { return clamp((gdpGrowthSinceStart(world, actor) - 1) / 0.4, 0, 1); } },
            { id: 'catch_up', label: 'As many technologies as the leading state', measure: function (world, actor) { return ratioProgress(actor.techs.length, mostStateTechs(world)); } },
            { id: 'weight', label: 'Your share of the world economy grew by a fifth', measure: function (world, actor) { return clamp((economyShareGrowth(world, actor) - 1) / 0.2, 0, 1); } },
        ],
    },
    {
        id: 'sphere_of_influence', role: 'authoritarian', name: 'Sphere of Influence',
        tagline: 'Every weak state needs a patron. Be it.',
        description: 'Loans, security pacts and the occasional colonel. Dependence on you builds 40% faster; each client pays tribute.',
        costFactors: { foreign_aid: 0.7, security_pact: 0.7, sponsor_coup: 0.8, infrastructure_loans: 0.8 },
        dependenceFactor: 1.4,
        milestones: SPHERE_MILESTONES,
    },
    {
        id: 'fortress_state', role: 'authoritarian', name: 'The Fortress',
        tagline: 'What cannot get in cannot bring you down.',
        description: 'Cameras, walls and a story told without interruption. Slow growth, no surprises.',
        costFactors: { expand_surveillance: 0.6, crackdown: 0.7, restrict_internet: 0.6, propaganda: 0.75, purge: 0.75, build_military: 0.85 },
        effectFactors: { propaganda: 1.3, crackdown: 1.2 },
        milestones: [
            { id: 'watchtower', label: 'Surveillance at 85', measure: function (world, actor) { return ratioProgress(actor.surveillance, 85); } },
            { id: 'quiet', label: 'Unrest 20 or less with legitimacy 60 or more', measure: function (world, actor) {
                return Math.min(clamp((100 - actor.unrest) / 80, 0, 1), ratioProgress(actor.legitimacy, 60));
            } },
            { id: 'unshakeable', label: 'Legitimacy 75', measure: function (world, actor) { return ratioProgress(actor.legitimacy, 75); } },
        ],
    },
    // ── Totalitarian ──
    {
        id: 'glass_fortress', role: 'totalitarian', name: 'The Glass Fortress',
        tagline: 'See everything. Fear nothing.',
        description: 'Perfect the machine of control at home. Purges and propaganda work harder; nothing moves that you did not move.',
        costFactors: { expand_surveillance: 0.6, crackdown: 0.65, purge: 0.65, propaganda: 0.7, restrict_internet: 0.6 },
        effectFactors: { propaganda: 1.4, purge: 1.3 },
        milestones: [
            { id: 'one_voice', label: 'Sixty percent of the people believe', measure: function (world, actor) { return ratioProgress(actor.politics.totalitarian, 0.6); } },
            { id: 'silence', label: 'Unrest 15 or less', measure: function (world, actor) { return clamp((100 - actor.unrest) / 85, 0, 1); } },
            { id: 'eternal', label: 'Legitimacy 70', measure: function (world, actor) { return ratioProgress(actor.legitimacy, 70); } },
        ],
    },
    {
        id: 'puppet_master', role: 'totalitarian', name: 'The Puppet Master',
        tagline: 'Why conquer what you can own?',
        description: 'Colonels, kompromat and exported watchtowers. Coups succeed more often; dependence on you builds 40% faster.',
        costFactors: { sponsor_coup: 0.7, security_pact: 0.7, information_warfare: 0.75, foreign_aid: 0.8, infrastructure_loans: 0.8 },
        chanceBonuses: { sponsor_coup: 0.12, security_pact: 0.1 },
        dependenceFactor: 1.4,
        milestones: SPHERE_MILESTONES,
    },
    {
        id: 'war_machine', role: 'totalitarian', name: 'The War Machine',
        tagline: 'The state is an army with a country attached.',
        description: 'Arms first. Cheaper mobilization and war; every victory imposes your order and a new client.',
        costFactors: { build_military: 0.65, declare_war: 0.7, cyber_attack: 0.75 },
        effectFactors: { build_military: 1.4 },
        milestones: [
            { id: 'rearmed', label: 'Military 60% stronger than at the start', measure: function (world, actor) {
                return clamp((actor.military / world.victoryBaseline.militaryByCountry[actor.id] - 1) / 0.6, 0, 1);
            } },
            { id: 'blooded', label: 'A war won', measure: function (world, actor) { return ratioProgress(actor.warsWon || 0, 1); } },
            { id: 'conqueror', label: 'Two wars won', measure: function (world, actor) { return ratioProgress(actor.warsWon || 0, 2); } },
        ],
    },
    // ── Anarcho-liberal ──
    {
        id: 'charter_city', role: 'alib', name: 'Charter City',
        tagline: 'Rent out sovereignty by the square metre.',
        description: 'No taxes, no questions, the best fibre on Earth. Corporations move in, and bring their economy with them.',
        costFactors: { open_internet: 0.6, accelerate_ai: 0.6, invest_infrastructure: 0.75 },
        milestones: [
            { id: 'tenants', label: 'Eight corporations hold 3% or more of your market', measure: function (world, actor) {
                return ratioProgress(Object.values(world.corporations).filter(function (corporation) { return (corporation.shares[actor.id] || 0) >= 3 && !corporation.bannedIn[actor.id]; }).length, 8);
            } },
            { id: 'boom', label: 'Economy 60% larger than at the start', measure: function (world, actor) { return clamp((gdpGrowthSinceStart(world, actor) - 1) / 0.6, 0, 1); } },
            { id: 'entrepot', label: 'Economy 2.4 times its starting size', measure: function (world, actor) { return clamp((gdpGrowthSinceStart(world, actor) - 1) / 1.4, 0, 1); } },
        ],
    },
    {
        id: 'accelerando', role: 'alib', name: 'Accelerando',
        tagline: 'First to the future, whatever it costs.',
        description: 'Automate everything, regulate nothing. The fastest road to wealth — and to an idle, angry street.',
        costFactors: { automate_economy: 0.6, fund_research: 0.7, invest_education: 0.75 },
        effectFactors: { automate_economy: 1.4 },
        milestones: [
            { id: 'thirty', label: 'AI runs 30% of your economy', measure: function (world, actor) { return ratioProgress(actor.aiAdoption, 0.3); } },
            { id: 'fifty', label: 'AI runs 50% of your economy', measure: function (world, actor) { return ratioProgress(actor.aiAdoption, 0.5); } },
            { id: 'library', label: 'Twenty technologies', measure: function (world, actor) { return ratioProgress(actor.techs.length, 20); } },
        ],
    },
    {
        id: 'neutral_broker', role: 'alib', name: 'The Neutral Broker',
        tagline: 'Everyone’s bank, nobody’s ally.',
        description: 'Host the summits, launder the compromises, and let your way of life do the persuading.',
        costFactors: { soft_power_campaign: 0.6, foreign_aid: 0.7, ai_safety_treaty: 0.7, host_summit: 0.8 },
        effectFactors: { soft_power_campaign: 1.5 },
        softPowerAppeal: function () { return 1.6; },
        milestones: [
            { id: 'admirers', label: 'Anarcho-liberalism has 30% support in three foreign states', measure: function (world, actor) {
                return ratioProgress(listCountries(world).filter(function (country) { return country.id !== actor.id && country.politics.alib >= 0.3; }).length, 3);
            } },
            { id: 'imitators', label: 'Three anarcho-liberal states', measure: function (world) {
                return ratioProgress(listCountries(world).filter(function (country) { return country.regime === 'alib'; }).length, 3);
            } },
            { id: 'calm', label: 'Global tension 25 or less', measure: function (world) { return clamp((60 - world.globals.globalTension) / 35, 0, 1); } },
        ],
    },
    // ── Corporation ──
    {
        id: 'platform_monopoly', role: 'corporation', name: 'Platform Monopoly',
        tagline: 'Be the road everyone else must drive on.',
        description: 'Share first, profit later. Expansion and buy-outs are cheaper; your ecosystem locks markets in.',
        costFactors: { expand_market: 0.75, acquire_rival: 0.7, build_datacenter: 0.85, bundle_ecosystem: 0.85 },
        effectFactors: { expand_market: 1.3 },
        milestones: [
            { id: 'eight_markets', label: 'Five percent or more of the market in eight countries', measure: function (world, actor) { return ratioProgress(marketsAbove(world, actor, 5), 8); } },
            { id: 'four_percent', label: 'Your footprint is 4% of the world economy', measure: function (world, actor) { return ratioProgress(footprintShareOf(world, actor), 0.04); } },
            { id: 'largest', label: 'The largest corporation on Earth', measure: function (world, actor) { return isLargestCorporation(world, actor) ? 1 : 0.5 * ratioProgress(footprintShareOf(world, actor), 0.06); } },
        ],
    },
    {
        id: 'shadow_government', role: 'corporation', name: 'Shadow Government',
        tagline: 'Why win elections when you can own the winners?',
        description: 'Lobbyists, foundations and friendly ministers. Influence builds 50% faster; captured governments cannot touch you and pay you rent.',
        costFactors: { lobby_government: 0.7, fund_social_program: 0.75, media_campaign: 0.75, revolving_door: 0.7 },
        influenceFactor: 1.5,
        milestones: [
            { id: 'two_capitals', label: 'Two governments captured', measure: function (world, actor) { return ratioProgress(capturedCountriesOf(world, actor).length, 2); } },
            { id: 'tenth', label: 'Captured governments rule 10% of the world economy', measure: function (world, actor) { return ratioProgress(capturedGdpShareOf(world, actor), 0.10); } },
            { id: 'great_power', label: 'A major power captured', measure: function (world, actor) {
                return capturedCountriesOf(world, actor).some(function (country) { return country.type === 'major'; }) ? 1
                    : Math.max.apply(null, listCountries(world).filter(function (country) { return country.type === 'major'; }).map(function (country) { return ((actor.influence || {})[country.id] || 0) / 60; })) * 0.95;
            } },
        ],
    },
    {
        id: 'frontier_lab', role: 'corporation', name: 'The Frontier Lab',
        tagline: 'Whoever builds it first sets the terms.',
        description: 'Research above revenue. Sprints are cheaper and stronger; licensing your models buys markets and friends.',
        costFactors: { research_sprint: 0.6, open_source_release: 0.7, ai_companions: 0.85, license_frontier_model: 0.85 },
        effectFactors: { research_sprint: 1.4 },
        milestones: [
            { id: 'eight_more', label: 'Eight technologies more than at the start', measure: function (world, actor) { return ratioProgress(actor.techs.length - (actor.techCountAtStart || 0), 8); } },
            { id: 'most_advanced', label: 'More technologies than any other corporation', measure: function (world, actor) { return hasMostCorporateTechs(world, actor) ? 1 : 0.6; } },
            { id: 'frontier', label: 'A tier 9 technology', measure: function (world, actor) { return ratioProgress(highestTechTier(actor), 9); } },
        ],
    },
    // ── Non-state actors ──
    {
        id: 'mass_movement', role: 'nsa', name: 'The Multitude',
        tagline: 'Numbers are the only power you were born with.',
        description: 'Recruit, feed, gather. Every follower is income, protection and a voice.',
        costFactors: { recruit: 0.7, charity: 0.7, great_gathering: 0.85 },
        effectFactors: { recruit: 1.3, charity: 1.2 },
        milestones: [
            { id: 'quarter_more', label: 'A quarter more of humanity follows you than at the start', measure: function (world, actor) {
                return clamp((followerShareOfWorld(world, actor.id) / world.victoryBaseline.followerShares[actor.id] - 1) / 0.25, 0, 1);
            } },
            { id: 'strongholds', label: 'Two more strongholds (15% of a country) than at the start', measure: function (world, actor) {
                return ratioProgress(strongholdCount(world, actor.id, 0.15) - (actor.strongholdsAtStart || 0), 2);
            } },
            { id: 'half_more', label: 'Sixty percent more followers than at the start', measure: function (world, actor) {
                return clamp((followerShareOfWorld(world, actor.id) / world.victoryBaseline.followerShares[actor.id] - 1) / 0.6, 0, 1);
            } },
        ],
    },
    {
        id: 'corridors_of_power', role: 'nsa', name: 'Corridors of Power',
        tagline: 'Laws are written by whoever is in the room.',
        description: 'Lobbying and media reach further; endorsements swing governments that need your people’s votes.',
        costFactors: { lobby: 0.7, media_outreach: 0.7, endorsement: 0.85 },
        effectFactors: { lobby: 1.5, media_outreach: 1.3 },
        milestones: [
            { id: 'first_shift', label: 'World AI policy has moved 0.08 your way', measure: function (world, actor) {
                return clamp(Math.sign(actor.aiStance || 1) * (gdpWeightedAiPolicy(world) - world.victoryBaseline.meanAiPolicy) / 0.08, 0, 1);
            } },
            { id: 'voices', label: 'A voice (3% followers) in twelve countries', measure: function (world, actor) { return ratioProgress(strongholdCount(world, actor.id, 0.03), 12); } },
            { id: 'second_shift', label: 'World AI policy has moved 0.2 your way', measure: function (world, actor) {
                return clamp(Math.sign(actor.aiStance || 1) * (gdpWeightedAiPolicy(world) - world.victoryBaseline.meanAiPolicy) / 0.2, 0, 1);
            } },
        ],
    },
    {
        id: 'direct_action', role: 'nsa', name: 'Direct Action',
        tagline: 'Power concedes nothing without a demand.',
        description: 'The street, the strike and — for those who dare — the fire. Protests hit harder; uprisings you start count as yours.',
        costFactors: { protest: 0.7, sabotage: 0.75, incite_revolution: 0.75, terror_attack: 0.8, cyber_operation: 0.8, general_strike: 0.85 },
        effectFactors: { protest: 1.4 },
        chanceBonuses: { sabotage: 0.1, terror_attack: 0.08 },
        milestones: [
            { id: 'pressure', label: 'Unrest above 50 in four countries where you have 3% followers', measure: function (world, actor) {
                return ratioProgress(listCountries(world).filter(function (country) { return country.unrest >= 50 && (country.followers[actor.id] || 0) >= 0.03; }).length, 4);
            } },
            { id: 'first_fall', label: 'A regime falls to your uprising', measure: function (world, actor) { return ratioProgress(instigatedCount(world, actor.id), 1); } },
            { id: 'three_falls', label: 'Three regimes fall to your uprisings', measure: function (world, actor) { return ratioProgress(instigatedCount(world, actor.id), 3); } },
        ],
    },
    // ── Weak democracies: win with the bloc, by being worth having ──
    {
        id: 'indispensable_node', role: 'minor_democracy', name: 'The Indispensable Node',
        tagline: 'Make the thing nobody can build without.',
        description: 'One industry the whole world depends on — and therefore one small country nobody can afford to lose. Taiwan’s fabs, the Dutch lithography machines.',
        costFactors: { fund_research: 0.75, invest_education: 0.75, chokepoint_industry: 0.8 },
        effectFactors: { fund_research: 1.3 },
        milestones: [
            { id: 'first_chokepoint', label: 'Two chokepoint industries', measure: function (world, actor) { return ratioProgress(actor.chokepoint || 0, 2); } },
            { id: 'rich', label: 'Your economy has grown by 40%', measure: function (world, actor) { return ratioProgress(gdpGrowthSinceStart(world, actor) - 1, 0.4); } },
            { id: 'irreplaceable', label: 'Four chokepoint industries', measure: function (world, actor) { return ratioProgress(actor.chokepoint || 0, 4); } },
        ],
    },
    {
        id: 'frontline_state', role: 'minor_democracy', name: 'The Frontline State',
        tagline: 'Be too costly to swallow.',
        description: 'Arm to the teeth, bring the allies in, and make every aggressor count the price. Finland in 1939, South Korea ever since.',
        costFactors: { build_military: 0.6, direct_support: 0.6, host_bases: 0.7 },
        effectFactors: { build_military: 1.3 },
        milestones: [
            { id: 'armed', label: 'Your forces are half again as strong as at the start', measure: function (world, actor) { return ratioProgress(actor.military / Math.max(1, world.victoryBaseline.militaryByCountry[actor.id]) - 1, 0.5); } },
            { id: 'ally', label: 'Thirty points of contribution to your bloc', measure: function (world, actor) { return ratioProgress(actor.contribution || 0, 30); } },
            { id: 'victor', label: 'You were on the winning side of a war', measure: function (world, actor) { return ratioProgress(actor.warsWon || 0, 1); } },
        ],
    },
    {
        id: 'sanctuary_state', role: 'minor_democracy', name: 'Sanctuary and Broker',
        tagline: 'Take in what they drive out.',
        description: 'Every purge and every sanction sends talent looking for a home. Be that home, and the table where enemies can still talk.',
        costFactors: { shelter_exiles: 0.75, ai_safety_treaty: 0.7, soft_power_campaign: 0.8 },
        effectFactors: { shelter_exiles: 1.4, ai_safety_treaty: 1.3 },
        milestones: [
            { id: 'haven', label: 'Three more technologies than at the start', measure: function (world, actor) { return ratioProgress(actor.techs.length - (actor.techCountAtStart || 0), 3); } },
            { id: 'trusted', label: 'Thirty points of contribution to your bloc', measure: function (world, actor) { return ratioProgress(actor.contribution || 0, 30); } },
            { id: 'academy', label: 'Seven more technologies than at the start', measure: function (world, actor) { return ratioProgress(actor.techs.length - (actor.techCountAtStart || 0), 7); } },
        ],
    },
    {
        id: 'the_spark', role: 'minor_democracy', name: 'The Spark',
        tagline: 'One shipyard strike can end an empire.',
        description: 'A small free country that visibly works is the most subversive thing an autocrat’s subjects can see. Solidarity in Gdańsk, 1980.',
        costFactors: { support_dissidents: 0.7, political_reform: 0.8, people_power_example: 0.8 },
        effectFactors: { support_dissidents: 1.5, soft_power_campaign: 1.4 },
        chanceBonuses: { support_dissidents: 0.1, color_revolution: 0.1 },
        milestones: [
            { id: 'example', label: 'Legitimacy of 70 at home', measure: function (world, actor) { return ratioProgress(actor.legitimacy, 70); } },
            { id: 'first_fall', label: 'An autocracy has become free', measure: function (world) { return ratioProgress(liberatedCount(world), 1); } },
            { id: 'wave', label: 'Three autocracies have become free', measure: function (world) { return ratioProgress(liberatedCount(world), 3); } },
        ],
    },
    // ── Small autocracies: climb inside somebody else's order ──
    {
        id: 'two_patrons', role: 'minor_autocracy', name: 'Between Two Patrons',
        tagline: 'Owe everyone; belong to no one.',
        description: 'Let two great powers bid for you and keep both waiting. Pyongyang between Moscow and Beijing; Cairo between Moscow and Washington.',
        costFactors: { play_patrons: 0.7, invest_infrastructure: 0.8 },
        effectFactors: { play_patrons: 1.4 },
        milestones: [
            { id: 'courted', label: 'Your economy has grown by 30%', measure: function (world, actor) { return ratioProgress(gdpGrowthSinceStart(world, actor) - 1, 0.3); } },
            { id: 'fat', label: 'Your economy has grown by 80%', measure: function (world, actor) { return ratioProgress(gdpGrowthSinceStart(world, actor) - 1, 0.8); } },
            { id: 'second', label: 'Second place in your bloc', measure: function (world, actor) { return blocStandingOf(world, actor.id).rank <= 2 ? 1 : 0.5; } },
        ],
    },
    {
        id: 'hermit_bomb', role: 'minor_autocracy', name: 'The Hermit’s Bomb',
        tagline: 'Be dangerous enough to be paid.',
        description: 'Arms far beyond your size, and a talent for crises that end with someone else paying to calm you down.',
        costFactors: { build_military: 0.75, brinkmanship: 0.8 },
        effectFactors: { build_military: 1.1 },
        chanceBonuses: { brinkmanship: 0.15 },
        milestones: [
            { id: 'armed', label: 'Your forces are 40% stronger than at the start', measure: function (world, actor) { return ratioProgress(actor.military / Math.max(1, world.victoryBaseline.militaryByCountry[actor.id]) - 1, 0.4); } },
            { id: 'feared', label: 'Your forces have doubled', measure: function (world, actor) { return ratioProgress(actor.military / Math.max(1, world.victoryBaseline.militaryByCountry[actor.id]) - 1, 1); } },
            { id: 'second', label: 'Second place in your bloc', measure: function (world, actor) { return blocStandingOf(world, actor.id).rank <= 2 ? 1 : 0.5; } },
        ],
    },
    {
        id: 'soldiers_for_hire', role: 'minor_autocracy', name: 'Soldiers for Hire',
        tagline: 'Your patron’s wars, your clients.',
        description: 'Send advisers, guards and expeditionary corps wherever a friendly regime wobbles. Each one you prop up becomes yours. Cuba in Angola and Ethiopia.',
        costFactors: { expeditionary_corps: 0.75, security_pact: 0.75 },
        effectFactors: { expeditionary_corps: 1.3, security_pact: 1.2 },
        dependenceFactor: 1.3,
        milestones: [
            { id: 'first_client', label: 'Your first client state', measure: function (world, actor) { return ratioProgress(clientStatesOf(world, actor.id).length, 1); } },
            { id: 'network', label: 'Three client states', measure: function (world, actor) { return ratioProgress(clientStatesOf(world, actor.id).length, 3); } },
            { id: 'second', label: 'Second place in your bloc', measure: function (world, actor) { return blocStandingOf(world, actor.id).rank <= 2 ? 1 : 0.5; } },
        ],
    },
];

export const DOCTRINE_BY_ID = {};
for (const doctrine of DOCTRINES) DOCTRINE_BY_ID[doctrine.id] = doctrine;

// ── Lookup ──────────────────────────────────────────────────────────────────

export function roleKeyOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'corporation') return 'corporation';
    if (actorType === 'nsa') return 'nsa';
    const country = world.countries[actorId];
    const ideology = world.player && world.player.id === actorId && world.player.ideology ? world.player.ideology : country.regime;
    // The weak play a different game from the great powers.
    if (country.type === 'minor' && ideology === 'democracy') return 'minor_democracy';
    if (country.type === 'minor' && (ideology === 'authoritarian' || ideology === 'totalitarian')) return 'minor_autocracy';
    return ideology;
}

export function doctrinesForRole(roleKey) {
    return DOCTRINES.filter(function (doctrine) { return doctrine.role === roleKey; });
}

export function doctrinesForActor(world, actorId) {
    return doctrinesForRole(roleKeyOf(world, actorId));
}

export function doctrineOf(world, actorId) {
    const actor = getActor(world, actorId);
    return actor && actor.doctrine ? DOCTRINE_BY_ID[actor.doctrine] || null : null;
}

// Whether a doctrine-bound action belongs to the actor's current doctrine. action.doctrines = list of doctrine ids.
export function doctrineAllowsAction(world, actorId, action) {
    if (!action.doctrines) return true;
    const actor = getActor(world, actorId);
    if (actor && actor.focus && actor.focus.modifiers.unlockedActionIds.includes(action.id)) return true;
    return Boolean(actor && actor.doctrine && action.doctrines.includes(actor.doctrine));
}

// What the completed focuses of an actor have left behind for one action (see focuses.js), or the neutral value.
function focusModifierOf(world, actorId, modifierName, actionId, neutralValue) {
    const actor = getActor(world, actorId);
    const modifiers = actor && actor.focus ? actor.focus.modifiers[modifierName] : null;
    return modifiers && modifiers[actionId] !== undefined ? modifiers[actionId] : neutralValue;
}

export function doctrineCostFactor(world, actorId, actionId) {
    const doctrine = doctrineOf(world, actorId);
    return (doctrine && doctrine.costFactors && doctrine.costFactors[actionId] ? doctrine.costFactors[actionId] : 1) * focusModifierOf(world, actorId, 'costFactors', actionId, 1);
}

export function doctrineEffectFactor(world, actorId, actionId) {
    const doctrine = doctrineOf(world, actorId);
    return (doctrine && doctrine.effectFactors && doctrine.effectFactors[actionId] ? doctrine.effectFactors[actionId] : 1) * focusModifierOf(world, actorId, 'effectFactors', actionId, 1);
}

export function doctrineChanceBonus(world, actorId, actionId) {
    const doctrine = doctrineOf(world, actorId);
    return (doctrine && doctrine.chanceBonuses && doctrine.chanceBonuses[actionId] ? doctrine.chanceBonuses[actionId] : 0) + focusModifierOf(world, actorId, 'chanceBonuses', actionId, 0);
}

export function dependenceFactorOf(world, actorId) {
    const doctrine = doctrineOf(world, actorId);
    return doctrine && doctrine.dependenceFactor ? doctrine.dependenceFactor : 1;
}

export function influenceFactorOf(world, actorId) {
    const doctrine = doctrineOf(world, actorId);
    return doctrine && doctrine.influenceFactor ? doctrine.influenceFactor : 1;
}

// How strongly a state's soft power pulls on other societies (1 = normal).
export function softPowerAppealOf(world, stateId) {
    const doctrine = doctrineOf(world, stateId);
    return doctrine && doctrine.softPowerAppeal ? doctrine.softPowerAppeal(world, world.countries[stateId]) : 1;
}

// ── Choosing ────────────────────────────────────────────────────────────────

export function canChangeDoctrine(world, actorId) {
    const actor = getActor(world, actorId);
    if (actor.focus) return { allowed: false, cost: DOCTRINE_CHANGE_COST, reason: 'your course is set in the focus tree' };
    if (!actor.doctrine) return { allowed: true, cost: 0, reason: '' };
    const turnsSinceChoice = world.turn - (actor.doctrineChosenTurn || 0);
    if (turnsSinceChoice < turnsInYears(DOCTRINE_CHANGE_INTERVAL_YEARS)) {
        return { allowed: false, cost: DOCTRINE_CHANGE_COST, reason: 'a doctrine must stand for ' + DOCTRINE_CHANGE_INTERVAL_YEARS + ' years before it can change' };
    }
    if (actor.powerPoints < DOCTRINE_CHANGE_COST) return { allowed: false, cost: DOCTRINE_CHANGE_COST, reason: 'changing doctrine costs ' + DOCTRINE_CHANGE_COST + ' power points' };
    return { allowed: true, cost: DOCTRINE_CHANGE_COST, reason: '' };
}

// The first choice is free; later changes cost power points. Milestones already reached stay paid.
export function chooseDoctrine(world, actorId, doctrineId) {
    const actor = getActor(world, actorId);
    const doctrine = DOCTRINE_BY_ID[doctrineId];
    if (!actor || !doctrine || doctrine.role !== roleKeyOf(world, actorId)) return { ok: false, text: 'that doctrine is not open to you' };
    if (actor.doctrine === doctrineId) return { ok: false, text: 'already your doctrine' };
    const permission = canChangeDoctrine(world, actorId);
    if (!permission.allowed) return { ok: false, text: permission.reason };
    actor.powerPoints -= permission.cost;
    actor.doctrine = doctrineId;
    actor.doctrineChosenTurn = world.turn;
    actor.milestones = actor.milestones || {};
    if (actor.techCountAtStart === undefined) actor.techCountAtStart = actor.techs.length;
    if (actor.strongholdsAtStart === undefined && actorTypeOf(world, actorId) === 'nsa') actor.strongholdsAtStart = strongholdCount(world, actorId, 0.15);
    addLogEntry(world, { kind: 'doctrine', actorId: actorId, importance: 1, text: actor.name + ' adopts the doctrine “' + doctrine.name + '”' });
    return { ok: true, text: 'Doctrine: ' + doctrine.name, cost: permission.cost };
}

// A regime that changes its nature (self-coup, opening, thaw) loses a doctrine that no longer fits it.
export function dropUnfitDoctrine(world, actorId) {
    const actor = getActor(world, actorId);
    const doctrine = doctrineOf(world, actorId);
    if (doctrine && doctrine.role !== roleKeyOf(world, actorId)) {
        actor.doctrine = null;
        actor.doctrineChosenTurn = undefined;
    }
}

// ── Milestones ──────────────────────────────────────────────────────────────

// [{ id, label, progress, achieved, rewardText }] for the actor's current doctrine.
export function evaluateMilestones(world, actorId) {
    const actor = getActor(world, actorId);
    const doctrine = doctrineOf(world, actorId);
    if (!doctrine || actor.focus) return [];
    return doctrine.milestones.map(function (milestone, index) {
        const reward = MILESTONE_REWARDS[index];
        const achieved = Boolean(actor.milestones && actor.milestones[doctrine.id + ':' + milestone.id]);
        return {
            id: milestone.id, label: milestone.label, achieved: achieved,
            progress: achieved ? 1 : clamp(milestone.measure(world, actor), 0, 1),
            rewardText: '+' + reward.powerPoints + ' PP' + (reward.incomeBonus ? ', +' + Math.round(100 * reward.incomeBonus) + '% power points every season, for good' : ''),
        };
    });
}

// Pays out milestones reached since the last check. Returns the newly reached ones.
export function updateMilestones(world, actorId) {
    const actor = getActor(world, actorId);
    const doctrine = doctrineOf(world, actorId);
    if (!doctrine || actor.focus) return [];
    actor.milestones = actor.milestones || {};
    const reached = [];
    doctrine.milestones.forEach(function (milestone, index) {
        const key = doctrine.id + ':' + milestone.id;
        if (actor.milestones[key]) return;
        if (milestone.measure(world, actor) < 1) return;
        const reward = MILESTONE_REWARDS[index];
        actor.milestones[key] = world.turn;
        actor.powerPoints += reward.powerPoints;
        actor.incomeBonus = (actor.incomeBonus || 0) + reward.incomeBonus;
        const rewardText = '+' + reward.powerPoints + ' PP' + (reward.incomeBonus ? ', +' + Math.round(100 * reward.incomeBonus) + '% power points every season, for good' : '');
        addLogEntry(world, { kind: 'milestone', actorId: actorId, importance: 2, text: 'MILESTONE — ' + doctrine.name + ': ' + milestone.label + ' (' + rewardText + ')' });
        reached.push({ id: milestone.id, label: milestone.label, rewardText: rewardText, doctrineName: doctrine.name });
    });
    return reached;
}

export { isAutocracy };
