// The inner politics of autocracies, and the standing arrangements of the weak.
//
// An autocracy has no creed but survival. It rules through four interest groups — army, security services,
// oligarchs, party apparatus — and every strong action feeds one of them. They skim the income, blunt the
// state's actions and, when strong and disloyal, move against the ruler. Closed systems also copy well and
// invent badly, lose talent under sanctions, hear only what their officials dare to report, and pass
// through a succession crisis every decade or so.
import {
    listCountries, clamp, addLogEntry, displayName, changeCountryParameter, shiftPolitics, changeFollowers,
    seasonalAmount, seasonalChance, turnsInYears, isAtWar, getActor,
} from './world.js';
import { nextRandom } from './random.js';

export const FACTION_IDS = ['army', 'security', 'oligarchs', 'apparatus'];
export const FACTION_NAMES = { army: 'The Army', security: 'The Security Services', oligarchs: 'The Oligarchs', apparatus: 'The Party Apparatus' };

// Which interest group an action strengthens.
const ACTION_FACTION = {
    build_military: 'army', total_mobilization: 'army', declare_war: 'army', direct_support: 'army', lend_lease: 'army', expeditionary_corps: 'army', brinkmanship: 'army',
    expand_surveillance: 'security', crackdown: 'security', security_pact: 'security', sovereign_stack: 'security', ban_movement: 'security',
    espionage: 'security', cyber_attack: 'security', sponsor_coup: 'security', information_warfare: 'security',
    ai_megaproject: 'oligarchs', infrastructure_loans: 'oligarchs', automate_economy: 'oligarchs', invest_infrastructure: 'oligarchs',
    foreign_aid: 'oligarchs', nationalize_corporation: 'oligarchs', fund_research: 'oligarchs', play_patrons: 'oligarchs',
    propaganda: 'apparatus', restrict_internet: 'apparatus', preserve_culture: 'apparatus', national_address: 'apparatus', restrict_ai: 'apparatus',
};
const FACTION_GROWTH_PER_ACTION = 4;
export const ARMY_LOYALTY_LOSS_IN_DEFEAT = 40;   // loyalty points off the army's mood at full defeat pressure
const OTHER_LOYALTY_LOSS_IN_DEFEAT = 15;
const PURGE_COST_IN_STRENGTH = 28;

function isAutocraticRegime(regime) { return regime === 'authoritarian' || regime === 'totalitarian'; }

// The factions of an autocracy (created on first need); null for any other regime.
export function factionsOf(world, country) {
    if (!country || !isAutocraticRegime(country.regime)) return null;
    if (!country.factions) {
        const totalitarian = country.regime === 'totalitarian';
        country.factions = {
            army: { strength: 30, loyalty: 65 },
            security: { strength: totalitarian ? 45 : 30, loyalty: 65 },
            oligarchs: { strength: totalitarian ? 15 : 35, loyalty: 60 },
            apparatus: { strength: totalitarian ? 45 : 30, loyalty: 70 },
        };
        country.nextSuccessionTurn = world.turn + turnsInYears(8 + Math.floor(8 * nextRandom(world)));
    }
    return country.factions;
}

export function strongestFactionOf(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return null;
    let strongestId = FACTION_IDS[0];
    for (const factionId of FACTION_IDS) if (factions[factionId].strength > factions[strongestId].strength) strongestId = factionId;
    return strongestId;
}

// Share of the state's income that the interest groups keep for themselves.
export function factionSkimOf(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return 0;
    let totalStrength = 0;
    for (const factionId of FACTION_IDS) totalStrength += factions[factionId].strength;
    return clamp(0.0011 * totalStrength, 0, 0.45);
}

// How much of an action's effect survives the interest group that carries it out.
export function factionEffectFactor(world, actorId, actionId) {
    const country = world.countries[actorId];
    const factionId = ACTION_FACTION[actionId];
    const factions = factionsOf(world, country);
    if (!factions || !factionId) return 1;
    const faction = factions[factionId];
    return clamp(1 - 0.004 * faction.strength - 0.003 * Math.max(0, 50 - faction.loyalty), 0.45, 1);
}

// A successful action strengthens the group that carried it out.
export function feedFaction(world, actorId, actionId) {
    const factions = factionsOf(world, world.countries[actorId]);
    const factionId = ACTION_FACTION[actionId];
    if (!factions || !factionId) return;
    factions[factionId].strength = clamp(factions[factionId].strength + FACTION_GROWTH_PER_ACTION, 0, 100);
}

// The purge: the strongest group is cut down; the others learn fear, and the state loses the people who knew how.
export function purgeStrongestFaction(world, countryId) {
    const country = world.countries[countryId];
    const factions = factionsOf(world, country);
    if (!factions) return '';
    const purgedId = strongestFactionOf(world, country);
    factions[purgedId].strength = Math.max(8, factions[purgedId].strength - PURGE_COST_IN_STRENGTH);
    factions[purgedId].loyalty = 70;
    for (const factionId of FACTION_IDS) if (factionId !== purgedId) factions[factionId].loyalty = clamp(factions[factionId].loyalty - 6, 0, 100);
    if (purgedId === 'army') changeCountryParameter(world, countryId, 'military', { multiply: 0.88 });
    if (purgedId === 'oligarchs') changeCountryParameter(world, countryId, 'gdp', { multiply: 0.98 });
    if (purgedId === 'security') changeCountryParameter(world, countryId, 'surveillance', { add: -6 });
    country.researchPenalty = Math.min(0.6, (country.researchPenalty || 0) + (purgedId === 'apparatus' ? 0.3 : 0.15));
    country.researchPenaltyEndTurn = world.turn + turnsInYears(1);
    return FACTION_NAMES[purgedId] + ' purged';
}

export function shareSpoils(world, countryId) {
    const factions = factionsOf(world, world.countries[countryId]);
    if (!factions) return;
    for (const factionId of FACTION_IDS) {
        factions[factionId].loyalty = clamp(factions[factionId].loyalty + 12, 0, 100);
        factions[factionId].strength = clamp(factions[factionId].strength + 2, 0, 100);
    }
}

// A self-coup, the move from authoritarian to totalitarian rule, is carried out by the army and the security services
// and paid for by everyone else. Both must be loyal enough even to try it; how surely it succeeds depends on how loyal
// all four groups are, the two that hold the guns counting most.
export const SELF_COUP_LEAST_LOYALTY = 70;
const SELF_COUP_BACKING_WEIGHTS = { army: 0.35, security: 0.35, apparatus: 0.2, oligarchs: 0.1 };
export function selfCoupBackingOf(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return 0;
    let backing = 0;
    for (const factionId of FACTION_IDS) backing += SELF_COUP_BACKING_WEIGHTS[factionId] * factions[factionId].loyalty;
    return backing;
}
export function selfCoupChanceOf(world, country) { return clamp((selfCoupBackingOf(world, country) - 45) / 40, 0.1, 0.9); }
// The armed groups not yet loyal enough for a self-coup, as "The Army (loyalty 52)".
export function selfCoupHoldoutsOf(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return [];
    return ['army', 'security'].filter(function (factionId) { return factions[factionId].loyalty < SELF_COUP_LEAST_LOYALTY; })
        .map(function (factionId) { return FACTION_NAMES[factionId] + ' (loyalty ' + Math.round(factions[factionId].loyalty) + ')'; });
}
// It worked: the security services grow, the oligarchs lose what independence they had and resent it.
export function settleSuccessfulSelfCoup(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return;
    factions.security.strength = clamp(factions.security.strength + 10, 0, 100);
    factions.oligarchs.strength = clamp(factions.oligarchs.strength - 15, 0, 100);
    factions.oligarchs.loyalty = clamp(factions.oligarchs.loyalty - 15, 0, 100);
}
// It failed: whichever of the army and the security services was less loyal turns on the ruler.
export function settleFailedSelfCoup(world, country) {
    const factions = factionsOf(world, country);
    if (!factions) return '';
    const turnedId = factions.army.loyalty <= factions.security.loyalty ? 'army' : 'security';
    factionMoves(world, country, turnedId);
    return FACTION_NAMES[turnedId] + ' turned on you';
}

// A strong and disloyal group moves against the ruler.
function factionMoves(world, country, factionId) {
    const faction = country.factions[factionId];
    const name = displayName(world, country.id);
    let text;
    if (factionId === 'army') {
        changeCountryParameter(world, country.id, 'military', { multiply: 0.8 });
        changeCountryParameter(world, country.id, 'legitimacy', { add: -12 });
        changeCountryParameter(world, country.id, 'unrest', { add: 10 });
        text = 'MUTINY in ' + name + ': armoured columns turn toward the capital before a deal is struck';
    } else if (factionId === 'security') {
        changeCountryParameter(world, country.id, 'legitimacy', { add: -15 });
        changeCountryParameter(world, country.id, 'surveillance', { add: -10 });
        for (const other of listCountries(world)) {
            if (other.patron === country.id) { other.patron = null; other.dependence[country.id] = 50; }
        }
        text = 'PALACE COUP in ' + name + ': the security services choose a new face; the clients abroad are forgotten';
    } else if (factionId === 'oligarchs') {
        changeCountryParameter(world, country.id, 'gdp', { multiply: 0.95 });
        country.powerPoints = Math.floor(country.powerPoints * 0.6);
        text = 'CAPITAL FLIGHT from ' + name + ': the oligarchs move their fortunes, and the treasury, abroad';
    } else {
        changeCountryParameter(world, country.id, 'legitimacy', { add: -8 });
        if (country.research) country.research.progress *= 0.5;
        country.researchPenalty = Math.min(0.6, (country.researchPenalty || 0) + 0.3);
        country.researchPenaltyEndTurn = world.turn + turnsInYears(1);
        text = 'PARALYSIS in ' + name + ': the apparatus stops carrying out orders it does not like';
    }
    faction.strength *= 0.6;
    faction.loyalty = 55;
    addLogEntry(world, { kind: 'regime', actorId: country.id, targetId: country.id, importance: 2, text: text });
}

// Seasonal: loyalties drift, rents grow, the strong and disloyal strike, successions come due, clients defect.
export function updateInnerPolitics(world) {
    for (const country of listCountries(world)) {
        if (!isAutocraticRegime(country.regime)) { country.factions = null; continue; }
        const factions = factionsOf(world, country);
        const isPlayerCountry = Boolean(world.player) && world.player.id === country.id;

        if (world.turn >= country.nextSuccessionTurn) {
            country.nextSuccessionTurn = world.turn + turnsInYears(10 + Math.floor(6 * nextRandom(world)));
            for (const factionId of FACTION_IDS) factions[factionId].loyalty = clamp(factions[factionId].loyalty - 20, 0, 100);
            changeCountryParameter(world, country.id, 'legitimacy', { add: -10 });
            changeCountryParameter(world, country.id, 'unrest', { add: 8 });
            addLogEntry(world, { kind: 'regime', actorId: country.id, targetId: country.id, importance: 2, text: 'SUCCESSION CRISIS in ' + displayName(world, country.id) + ': the ruler falters, and every faction counts its guns' });
        }

        for (const factionId of FACTION_IDS) {
            const faction = factions[factionId];
            const growthMood = country.gdpGrowth > 0.03 ? 5 : country.gdpGrowth < 0 ? -10 : 0;
            // A war that goes badly (warfare.js) costs the ruler the army's faith above all.
            const defeatMood = -(factionId === 'army' ? ARMY_LOYALTY_LOSS_IN_DEFEAT : OTHER_LOYALTY_LOSS_IN_DEFEAT) * (country.warDefeatPressure || 0);
            const loyaltyTarget = clamp(50 + 0.3 * (country.legitimacy - 50) - 0.3 * (faction.strength - 40) + growthMood + defeatMood, 5, 95);
            faction.loyalty += seasonalChance(0.35) * (loyaltyTarget - faction.loyalty);
            faction.strength = clamp(faction.strength + seasonalAmount(faction.strength > 25 ? -1 : 1), 0, 100);
            // The patrons' patience returns slowly.
            if (country.patronPlays) country.patronPlays = Math.max(0, country.patronPlays - seasonalAmount(1) / FACTION_IDS.length);
            if (faction.strength > 60 && faction.loyalty < 40 && nextRandom(world) < seasonalChance(0.3)) factionMoves(world, country, factionId);
        }

        // Rulers not played by a human purge when they must and can.
        if (!isPlayerCountry) {
            const strongestId = strongestFactionOf(world, country);
            if (factions[strongestId].strength > 62 && factions[strongestId].loyalty < 45 && country.powerPoints >= 30) {
                country.powerPoints -= 30;
                const outcome = purgeStrongestFaction(world, country.id);
                addLogEntry(world, { kind: 'regime', actorId: country.id, targetId: country.id, importance: 1, text: displayName(world, country.id) + ': ' + outcome });
            }
        }
    }

    // Clients of an autocrat are bought, not convinced: they leave a patron who looks weak.
    for (const country of listCountries(world)) {
        const patron = country.patron ? world.countries[country.patron] : null;
        if (!patron || !isAutocraticRegime(patron.regime)) continue;
        const patronLooksWeak = patron.legitimacy < 40 || (patron.lastWarLostTurn !== undefined && world.turn - patron.lastWarLostTurn < turnsInYears(3));
        if (patronLooksWeak && nextRandom(world) < seasonalChance(0.4)) {
            country.patron = null;
            country.dependence[patron.id] = 40;
            if (country.bloc === patron.id) country.bloc = null;
            addLogEntry(world, { kind: 'diplomacy', actorId: patron.id, targetId: country.id, importance: 2, text: 'DEFECTION: ' + displayName(world, country.id) + ' walks away from a weakened ' + displayName(world, patron.id) });
        }
    }
}

// ── The research dilemma ────────────────────────────────────────────────────

function activeSanctionersOf(world, country) {
    return Object.keys(country.sanctions || {}).filter(function (sanctionerId) { return country.sanctions[sanctionerId] && world.countries[sanctionerId]; });
}

// Closed systems copy quickly and invent slowly; sanctions cut them off from chips, tools and colleagues.
export function researchRegimeFactor(world, country) {
    if (!isAutocraticRegime(country.regime)) return 1;
    const techId = country.research ? country.research.techId : null;
    let factor = 1;
    if (techId) {
        const knownElsewhere = listCountries(world).some(function (other) { return other.id !== country.id && other.techs.includes(techId); })
            || Object.values(world.corporations).some(function (corporation) { return corporation.techs.includes(techId); });
        factor = knownElsewhere ? 1.15 : 0.55 + 0.5 * country.internetOpenness;
    }
    return factor * Math.max(0.55, Math.pow(0.88, activeSanctionersOf(world, country).length));
}

// Under sanctions, part of every season's research walks out of the door — to the richest state that imposed them.
export function brainDrainOf(world, country, researchOutputThisSeason) {
    if (!isAutocraticRegime(country.regime)) return 0;
    const sanctioners = activeSanctionersOf(world, country).map(function (sanctionerId) { return world.countries[sanctionerId]; })
        .filter(function (sanctioner) { return !isAutocraticRegime(sanctioner.regime); });
    if (!sanctioners.length) return 0;
    sanctioners.sort(function (first, second) { return second.gdp - first.gdp; });
    const drained = 0.1 * researchOutputThisSeason;
    if (sanctioners[0].research) sanctioners[0].research.progress += drained;
    if (country.research) country.research.progress = Math.max(0, country.research.progress - drained);
    return drained;
}

// ── The dictator's information problem ──────────────────────────────────────

// 0 … 0.5: how far the reports reaching the ruler stray from the truth. Fear makes officials flatter.
export function informationFogOf(country) {
    if (!isAutocraticRegime(country.regime)) return 0;
    return clamp((country.surveillance - 35) / 130 + (country.repressionDebt || 0) / 120, 0, 0.5);
}
export function reportedUnrestOf(country) { return country.unrest * (1 - informationFogOf(country)); }
export function reportedLegitimacyOf(country) { return country.legitimacy + informationFogOf(country) * 0.6 * (100 - country.legitimacy); }

// ── Standing in a bloc ──────────────────────────────────────────────────────

// Weight of a state among its peers: its arms, its economy, and everything its clients bring.
export function weightOf(world, country) {
    let weight = country.military + 0.03 * country.gdp;
    for (const other of listCountries(world)) if (other.patron === country.id) weight += other.military + 0.03 * other.gdp;
    return weight;
}

// { rank, groupSize, ownWeight, secondWeight }: the state's place in its bloc (leader included);
// a state without a bloc is ranked among all autocracies.
export function blocStandingOf(world, countryId) {
    const country = world.countries[countryId];
    const group = listCountries(world).filter(function (other) {
        if (other.id === countryId) return true;
        return country.bloc ? other.bloc === country.bloc || other.id === country.bloc : isAutocraticRegime(other.regime);
    });
    const ownWeight = weightOf(world, country);
    const rivalWeights = group.filter(function (other) { return other.id !== countryId; }).map(function (other) { return weightOf(world, other); })
        .sort(function (first, second) { return second - first; });
    const rank = 1 + rivalWeights.filter(function (rivalWeight) { return rivalWeight > ownWeight; }).length;
    return { rank: rank, groupSize: group.length, ownWeight: ownWeight, secondWeight: rivalWeights.length > 1 ? rivalWeights[1] : 0 };
}

// ── Standing arrangements of the weak: low profile, creeds ──────────────────

const LOW_PROFILE_YEARS = 2;
const CREED_MINIMUM_FOLLOWER_SHARE = 0.2;
const CREED_MINIMUM_LEGITIMACY = 45;

export function hasLowProfile(world, country) {
    if (country.type === 'major' || isAtWar(world, country.id)) return false;
    if (activeSanctionersOf(world, country).length) return false;
    return country.lastHostileTurn === undefined || world.turn - country.lastHostileTurn >= turnsInYears(LOW_PROFILE_YEARS);
}

// How much a crisis multiplies what a movement does in a country: weeks when decades happen.
export function crisisWindowFactor(world, countryId) {
    const country = world.countries[countryId];
    if (!country) return 1;
    let factor = 1;
    if (country.unrest > 55) factor += 0.4;
    if (isAtWar(world, countryId)) factor += 0.4;
    if (country.lastRegimeChangeTurn !== undefined && world.turn - country.lastRegimeChangeTurn < turnsInYears(2)) factor += 0.5;
    if (country.unemployment > 0.15) factor += 0.2;
    return Math.min(2.2, factor);
}

export function updateArrangements(world) {
    for (const country of listCountries(world)) {
        // Hide and bide: a small state that stays out of quarrels compounds quietly.
        country.lowProfile = hasLowProfile(world, country);
        if (country.lowProfile) changeCountryParameter(world, country.id, 'gdp', { multiply: 1 + seasonalAmount(0.006) });

        // A state that has taken a movement's creed for its own governs by it.
        const creedHolder = country.stateCreed ? world.nonStateActors[country.stateCreed] : null;
        if (creedHolder) {
            const policyGap = (creedHolder.aiStance || 0) - country.aiPolicy;
            country.aiPolicy = clamp(country.aiPolicy + Math.sign(policyGap) * Math.min(Math.abs(policyGap), seasonalAmount(0.06)), -1, 1);
            changeCountryParameter(world, country.id, 'tradition', { add: seasonalAmount(1.0 * (creedHolder.traditionStance || 0)) });
            changeFollowers(world, country.id, creedHolder.id, seasonalAmount(0.01));
            const favoured = Object.keys(creedHolder.ideologyAffinity || {})[0];
            if (favoured) shiftPolitics(world, country.id, favoured, seasonalAmount(0.004));
            // A creed without believers, or worn by a failing government, does not last.
            const isCreedHollow = (country.followers[creedHolder.id] || 0) < CREED_MINIMUM_FOLLOWER_SHARE || country.legitimacy < CREED_MINIMUM_LEGITIMACY;
            if (isCreedHollow && nextRandom(world) < seasonalChance(0.4)) {
                country.stateCreed = null;
                addLogEntry(world, { kind: 'regime', actorId: creedHolder.id, targetId: country.id, importance: 3, text: 'CREED ABANDONED: the government of ' + displayName(world, country.id) + ' drops the creed of ' + displayName(world, creedHolder.id) });
            }
        }
    }
}

// Number of seasons a great power has held the movement's creed, the longest such hold; 0 if none.
export function creedSeasonsOf(world, nonStateId) {
    let longest = 0;
    for (const country of listCountries(world)) {
        if (country.type === 'major' && country.stateCreed === nonStateId) longest = Math.max(longest, world.turn - (country.stateCreedTurn || world.turn));
    }
    return longest;
}

export function creedStatesOf(world, nonStateId) {
    return listCountries(world).filter(function (country) { return country.stateCreed === nonStateId; });
}

// Contribution of a state to the cause of its bloc.
export const CONTRIBUTION_POINTS = {
    sanctions: 3, export_controls: 3, support_dissidents: 3, free_internet_corridor: 3, color_revolution: 6, direct_support: 12, lend_lease: 4, war_embargo: 4, foreign_aid: 2,
    ai_safety_treaty: 3, host_bases: 6, chokepoint_industry: 5, shelter_exiles: 4, call_for_arms: 4, people_power_example: 5, liberation_intervention: 10,
};
export function addContribution(world, actorId, points) {
    const actor = getActor(world, actorId);
    if (actor) actor.contribution = (actor.contribution || 0) + points;
}
