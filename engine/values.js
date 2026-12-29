// Values of every actor type. The same weights drive the NPC decision AI (marginal values of
// parameter changes) and the score of the player (indicators measured against the start).
import { POLITICAL_IDEOLOGIES } from './schema.js';
import { isTreatyMember } from './capability.js';
import { capturedReachOf } from './victory.js';

// The AI Safety Treaty is a side: its members trust each other, and distrust the states outside it that push AI hard.
const TREATY_FELLOW_RELATION = 0.15;
const TREATY_AGAINST_RACER_RELATION = 0.15;
const RACER_AI_POLICY = 0.3;
import {
    listCountries, corporationFootprint, globalFollowers, corporationsPresentIn, actorTypeOf, getActor, clamp,
} from './world.js';

export const STATE_VALUE_WEIGHTS = {
    democracy:     { prosperity: 1.0, legitimacy: 1.2, stability: 0.8, liberty: 0.6, control: -0.4, equality: 0.6, employment: 0.8, tradition: 0.2, military: 0.3, aiMastery: 0.6, ideologicalReach: 1.5, purity: 0.8, bloc: 0.4 },
    authoritarian: { prosperity: 1.0, legitimacy: 0.8, stability: 1.2, liberty: -0.3, control: 0.8, equality: 0.2, employment: 0.6, tradition: 0.5, military: 0.8, aiMastery: 0.8, ideologicalReach: 1.0, purity: 1.0, bloc: 0.6 },
    totalitarian:  { prosperity: 0.4, legitimacy: 0.4, stability: 1.0, liberty: -0.8, control: 1.4, equality: 0.1, employment: 0.3, tradition: 0.2, military: 1.2, aiMastery: 0.6, ideologicalReach: 1.0, purity: 1.4, bloc: 0.6 },
    alib:          { prosperity: 1.4, legitimacy: 0.6, stability: 0.4, liberty: 0.9, control: -1.0, equality: -0.1, employment: 0.3, tradition: -0.1, military: 0.1, aiMastery: 1.0, ideologicalReach: 1.0, purity: 0.6, bloc: 0.2 },
};

// Policy positions each ideology drifts toward. This is where ideologies take different paths.
export const IDEAL_POLICIES = {
    democracy:     { aiPolicy: 0.15, welfare: 0.55, surveillance: 20, internetOpenness: 0.9 },
    authoritarian: { aiPolicy: 0.55, welfare: 0.30, surveillance: 70, internetOpenness: 0.45 },
    totalitarian:  { aiPolicy: 0.35, welfare: 0.25, surveillance: 95, internetOpenness: 0.1 },
    alib:          { aiPolicy: 0.95, welfare: 0.15, surveillance: 10, internetOpenness: 1.0 },
};

// governments: the share of the world economy ruled by governments you have captured, as the objective counts it (0.16 is the goal).
export const CORPORATION_VALUE_WEIGHTS = { footprint: 2.0, reach: 0.6, techs: 0.8, adoption: 0.3, freedom: 0.4, bans: 0.5, governments: 6.0 };
export const NONSTATE_VALUE_WEIGHTS = { followers: 2.0, strongholds: 0.8, aiAgenda: 1.0, ideologyAgenda: 0.8, traditionAgenda: 0.6, chaos: 0.4, enemyHarm: 0.8 };

const REGIME_POSITION = { alib: 0, democracy: 1, authoritarian: 2, totalitarian: 3 };

// ── World aggregates ────────────────────────────────────────────────────────

function totalPopulation(world) {
    let total = 0;
    for (const country of listCountries(world)) total += country.population;
    return total;
}

// Half population share, half share of countries: one giant changing sides is not the whole story.
export function populationShareRuledBy(world, ideology) {
    let ruled = 0;
    let countriesRuled = 0;
    const countries = listCountries(world);
    for (const country of countries) if (country.regime === ideology) { ruled += country.population; countriesRuled++; }
    return 0.5 * ruled / totalPopulation(world) + 0.5 * countriesRuled / countries.length;
}

export function populationWeightedMean(world, parameterName) {
    let weightedSum = 0;
    let populationSum = 0;
    for (const country of listCountries(world)) {
        weightedSum += country[parameterName] * country.population;
        populationSum += country.population;
    }
    return weightedSum / populationSum;
}

export function gdpWeightedMean(world, parameterName) {
    let weightedSum = 0;
    let gdpSum = 0;
    for (const country of listCountries(world)) {
        weightedSum += country[parameterName] * country.gdp;
        gdpSum += country.gdp;
    }
    return weightedSum / gdpSum;
}

export function blocMemberCount(world, blocLeaderId) {
    return listCountries(world).filter(function (country) {
        return country.bloc === blocLeaderId && country.id !== blocLeaderId;
    }).length;
}

// ── Relations between states ────────────────────────────────────────────────

// −1 (enemies) … +1 (close allies).
export function relationBetweenStates(world, firstId, secondId) {
    if (firstId === secondId) return 1;
    const first = world.countries[firstId];
    const second = world.countries[secondId];
    if (!first || !second) return 0;
    let relation = 0;
    const ideologyDistance = Math.abs(REGIME_POSITION[first.regime] - REGIME_POSITION[second.regime]) / 3;
    relation -= 0.6 * ideologyDistance;
    if (first.regime === second.regime) relation += 0.25;
    if (first.bloc && first.bloc === second.bloc) relation += 0.45;
    else if (first.bloc && second.bloc) relation -= 0.2;
    const firstIsMember = isTreatyMember(world, firstId);
    const secondIsMember = isTreatyMember(world, secondId);
    if (firstIsMember && secondIsMember) relation += TREATY_FELLOW_RELATION;
    else if (firstIsMember !== secondIsMember && (firstIsMember ? second : first).aiPolicy > RACER_AI_POLICY) relation -= TREATY_AGAINST_RACER_RELATION;
    for (const war of world.wars) {
        const firstAttacks = war.attacker === firstId || war.attackerSupporters.includes(firstId);
        const firstDefends = war.defender === firstId || war.defenderSupporters.includes(firstId);
        const secondAttacks = war.attacker === secondId || war.attackerSupporters.includes(secondId);
        const secondDefends = war.defender === secondId || war.defenderSupporters.includes(secondId);
        if ((firstAttacks && secondDefends) || (firstDefends && secondAttacks)) relation -= 0.9;
        if ((firstAttacks && secondAttacks) || (firstDefends && secondDefends)) relation += 0.4;
    }
    if ((firstId === 'USA' && secondId === 'CHN') || (firstId === 'CHN' && secondId === 'USA')) relation -= 0.3;
    return clamp(relation, -1, 1);
}

// ── Indicators and score ────────────────────────────────────────────────────
// Growth-type indicators are measured relative to the world: riding the global tide is not success.

function worldTotals(world) {
    let gdp = 0;
    let military = 0;
    let stateTechs = 0;
    const countries = listCountries(world);
    for (const country of countries) { gdp += country.gdp; military += country.military; stateTechs += country.techs.length; }
    let footprint = 0;
    let corporationTechs = 0;
    const corporations = Object.values(world.corporations);
    for (const corporation of corporations) { footprint += corporationFootprint(world, corporation); corporationTechs += corporation.techs.length; }
    let followers = 0;
    for (const nonStateId of Object.keys(world.nonStateActors)) followers += globalFollowers(world, nonStateId);
    return {
        gdp: gdp, military: military, meanStateTechs: stateTechs / countries.length,
        footprint: footprint, meanCorporationTechs: corporationTechs / Math.max(1, corporations.length), followers: followers,
    };
}

function stateIndicatorSnapshot(world, country, ideology) {
    const totals = worldTotals(world);
    return {
        worldGdp: totals.gdp, worldMilitary: totals.military, meanTechCount: totals.meanStateTechs,
        gdp: country.gdp, legitimacy: country.legitimacy, unrest: country.unrest,
        internetOpenness: country.internetOpenness, surveillance: country.surveillance,
        inequality: country.inequality, unemployment: country.unemployment, tradition: country.tradition,
        military: country.military, techCount: country.techs.length,
        ideologicalReach: populationShareRuledBy(world, ideology), purity: country.politics[ideology],
        blocMembers: blocMemberCount(world, country.id),
    };
}

function corporationIndicatorSnapshot(world, corporation) {
    const presentCountries = listCountries(world).filter(function (country) {
        return (corporation.shares[country.id] || 0) >= 1 && !corporation.bannedIn[country.id];
    });
    let policySum = 0;
    for (const country of presentCountries) policySum += country.aiPolicy;
    const totals = worldTotals(world);
    return {
        totalFootprint: totals.footprint, meanTechCount: totals.meanCorporationTechs,
        footprint: corporationFootprint(world, corporation),
        reach: presentCountries.length,
        techCount: corporation.techs.length,
        adoption: gdpWeightedMean(world, 'aiAdoption'),
        freedom: presentCountries.length ? policySum / presentCountries.length : 0,
        bans: Object.keys(corporation.bannedIn).length,
        governments: capturedReachOf(world, corporation),
    };
}

function nonStateIndicatorSnapshot(world, nonStateActor) {
    let ideologyReach = 0;
    for (const ideology of Object.keys(nonStateActor.ideologyAffinity || {})) {
        ideologyReach += nonStateActor.ideologyAffinity[ideology] * populationShareRuledBy(world, ideology);
    }
    let enemyLegitimacy = 0;
    const enemies = (nonStateActor.enemies || []).filter(function (enemyId) { return world.countries[enemyId]; });
    for (const enemyId of enemies) enemyLegitimacy += world.countries[enemyId].legitimacy;
    return {
        totalFollowers: worldTotals(world).followers,
        followers: globalFollowers(world, nonStateActor.id),
        // Each country counts gradually from 5% to 20% followers.
        strongholds: listCountries(world).reduce(function (sum, country) {
            return sum + clamp(((country.followers[nonStateActor.id] || 0) - 0.05) / 0.15, 0, 1);
        }, 0),
        aiPolicy: gdpWeightedMean(world, 'aiPolicy'),
        ideologyReach: ideologyReach,
        tradition: populationWeightedMean(world, 'tradition'),
        tension: world.globals.globalTension,
        enemyLegitimacy: enemies.length ? enemyLegitimacy / enemies.length : 50,
    };
}

// The ideology a state actor stands for: the player keeps the ideology they started with.
export function stateIdeologyOf(world, countryId) {
    if (world.player && world.player.id === countryId && world.player.ideology) return world.player.ideology;
    return world.countries[countryId].regime;
}

export function captureBaseline(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    if (actorType === 'state') world.baselines[actorId] = stateIndicatorSnapshot(world, actor, stateIdeologyOf(world, actorId));
    else if (actorType === 'corporation') world.baselines[actorId] = corporationIndicatorSnapshot(world, actor);
    else if (actorType === 'nsa') world.baselines[actorId] = nonStateIndicatorSnapshot(world, actor);
}

function safeLogRatio(current, base) {
    return Math.log(Math.max(1e-6, current) / Math.max(1e-6, base));
}

// Returns { score, indicators, weights } for an actor, relative to its baseline.
export function computeScore(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    if (!world.baselines[actorId]) captureBaseline(world, actorId);
    const base = world.baselines[actorId];
    let indicators;
    let weights;
    if (actorType === 'state') {
        const ideology = stateIdeologyOf(world, actorId);
        const now = stateIndicatorSnapshot(world, actor, ideology);
        weights = STATE_VALUE_WEIGHTS[ideology];
        indicators = {
            prosperity: safeLogRatio(now.gdp, base.gdp) - safeLogRatio(now.worldGdp, base.worldGdp),
            legitimacy: (now.legitimacy - base.legitimacy) / 100,
            stability: -(now.unrest - base.unrest) / 100,
            liberty: (now.internetOpenness - base.internetOpenness) - (now.surveillance - base.surveillance) / 100,
            control: (now.surveillance - base.surveillance) / 100,
            equality: -(now.inequality - base.inequality),
            employment: -(now.unemployment - base.unemployment),
            tradition: (now.tradition - base.tradition) / 100,
            military: (safeLogRatio(now.military, base.military) - safeLogRatio(now.worldMilitary, base.worldMilitary)) * 0.5,
            aiMastery: 0.6 * (safeLogRatio(now.techCount + 1, base.techCount + 1) - safeLogRatio(now.meanTechCount + 1, base.meanTechCount + 1)),
            ideologicalReach: now.ideologicalReach - base.ideologicalReach,
            purity: now.purity - base.purity,
            bloc: (now.blocMembers - base.blocMembers) / 10,
        };
    } else if (actorType === 'corporation') {
        const now = corporationIndicatorSnapshot(world, actor);
        weights = CORPORATION_VALUE_WEIGHTS;
        indicators = {
            footprint: safeLogRatio(now.footprint, base.footprint) - safeLogRatio(now.totalFootprint, base.totalFootprint),
            reach: (now.reach - base.reach) / 10,
            techs: 0.6 * (safeLogRatio(now.techCount + 1, base.techCount + 1) - safeLogRatio(now.meanTechCount + 1, base.meanTechCount + 1)),
            adoption: now.adoption - base.adoption,
            freedom: now.freedom - base.freedom,
            bans: -(now.bans - base.bans) / 5,
            governments: now.governments - (base.governments || 0),
        };
    } else {
        const now = nonStateIndicatorSnapshot(world, actor);
        weights = NONSTATE_VALUE_WEIGHTS;
        indicators = {
            followers: safeLogRatio(now.followers + 1, base.followers + 1) - 0.6 * safeLogRatio(now.totalFollowers + 1, base.totalFollowers + 1),
            strongholds: (now.strongholds - base.strongholds) / 5,
            aiAgenda: (actor.aiStance || 0) * (now.aiPolicy - base.aiPolicy),
            ideologyAgenda: now.ideologyReach - base.ideologyReach,
            traditionAgenda: (actor.traditionStance || 0) * (now.tradition - base.tradition) / 100,
            chaos: (actor.militancy || 0) * (now.tension - base.tension) / 100,
            enemyHarm: (actor.enemies && actor.enemies.length) ? -(now.enemyLegitimacy - base.enemyLegitimacy) / 100 : 0,
        };
    }
    let score = 0;
    for (const indicatorName of Object.keys(indicators)) score += (weights[indicatorName] || 0) * indicators[indicatorName];
    if (actorType === 'state' && actor.ousted) score -= 1;
    if (world.player && world.player.id === actorId && world.player.scoreCarry) score += world.player.scoreCarry;
    return { score: score, indicators: indicators, weights: weights };
}

// ── Marginal values (used by the decision AI) ──────────────────────────────

// How much an actor values a change of `delta` in a country parameter / politics / followers / world param.
// `change` = { countryId?, kind: 'param'|'politics'|'followers'|'world'|'share'|'bannedCorporation'|'bannedNonState', key, delta }
export function marginalValue(world, actorId, change) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'state') return stateMarginalValue(world, actorId, change);
    if (actorType === 'corporation') return corporationMarginalValue(world, actorId, change);
    return nonStateMarginalValue(world, actorId, change);
}

function idealDistanceGain(current, delta, ideal, scale) {
    return (Math.abs(ideal - current) - Math.abs(ideal - (current + delta))) / scale;
}

function stateMarginalValue(world, actorId, change) {
    const self = world.countries[actorId];
    const ideology = stateIdeologyOf(world, actorId);
    const weights = STATE_VALUE_WEIGHTS[ideology];
    const ideal = IDEAL_POLICIES[ideology];

    if (change.kind === 'world') {
        if (change.key === 'aiRisk') return -0.004 * change.delta;
        if (change.key === 'globalTension') return -0.002 * change.delta * (weights.stability + weights.prosperity) / 2;
        return 0;
    }
    if (change.kind === 'share' || change.kind === 'bannedCorporation' || change.kind === 'bannedNonState') {
        if (change.countryId !== actorId) return 0;
        if (change.kind === 'bannedNonState') {
            const nonStateActor = world.nonStateActors[change.key];
            const hostile = nonStateActor && ((nonStateActor.militancy || 0) > 0.5 || (nonStateActor.ideologyAffinity || {})[ideology] === undefined);
            const followers = self.followers[change.key] || 0;
            return hostile ? (0.3 * weights.control + 0.4 * weights.stability) * followers * 4 : -0.2 * followers;
        }
        return 0;
    }

    const delta = change.delta;
    if (change.countryId === actorId) {
        // Survival multiplier: when the regime is in danger, stability and legitimacy matter much more.
        const danger = clamp((self.unrest - 40) / 40, 0, 1) + clamp((40 - self.legitimacy) / 40, 0, 1)
            + clamp((0.45 - self.politics[ideology]) / 0.3, 0, 1);
        const survival = 1 + 1.5 * danger;
        const unemploymentPressure = clamp(self.unemployment / 0.15, 0, 2);
        switch (change.kind === 'param' ? change.key : change.kind) {
            case 'infrastructure': return delta / 100 * (1.2 * weights.prosperity + 0.2);
            case 'literacy': return delta * (1.0 * weights.prosperity + 0.6 * weights.aiMastery + 0.4 * weights.employment + 0.2);
            case 'internetOpenness': return delta * (0.4 * weights.prosperity + 0.8 * weights.liberty) + 0.6 * idealDistanceGain(self.internetOpenness, delta, ideal.internetOpenness, 1);
            case 'aiAdoption': return delta * (1.4 * weights.prosperity + 0.6 * weights.aiMastery - 0.6 * weights.employment * unemploymentPressure);
            case 'aiPolicy': return 0.5 * idealDistanceGain(self.aiPolicy, delta, ideal.aiPolicy, 1);
            case 'welfare': return 0.6 * idealDistanceGain(self.welfare, delta, ideal.welfare, 1)
                + delta * unemploymentPressure * 0.5 * (weights.stability + weights.employment) * survival;
            case 'surveillance': return 0.7 * idealDistanceGain(self.surveillance, delta, ideal.surveillance, 100)
                + delta / 100 * (0.5 * weights.control - 0.4 * weights.liberty) + delta / 100 * 0.3 * weights.stability * (survival - 1);
            case 'unemployment': return -delta * (weights.employment + 1.2 * weights.stability) * survival;
            case 'inequality': return -delta * (weights.equality + 0.5 * weights.stability);
            case 'tradition': return delta / 100 * (weights.tradition + 0.3 * weights.stability);
            case 'legitimacy': return delta / 100 * weights.legitimacy * survival * 1.5;
            case 'unrest': return -delta / 100 * weights.stability * survival * 1.5;
            case 'military': return weights.military * 0.5 * Math.log(Math.max(0.1, self.military + delta) / Math.max(0.1, self.military));
            case 'gdp': return weights.prosperity * delta;
            case 'politics': {
                const targetIdeology = change.key === 'ruling' ? self.regime : change.key === 'populist' ? 'authoritarian' : change.key;
                const purityValue = (weights.purity + 0.6) * survival;
                return targetIdeology === ideology ? delta * purityValue : -delta * purityValue * 0.4;
            }
            case 'followers': {
                const nonStateActor = world.nonStateActors[change.key];
                if (!nonStateActor) return 0;
                const affinity = (nonStateActor.ideologyAffinity || {})[ideology] || 0;
                return delta * (affinity - 0.3 - (nonStateActor.militancy || 0) * weights.stability);
            }
            default: return 0;
        }
    }

    // Changes in another country: hurt rivals, help allies, spread the ideology.
    const target = world.countries[change.countryId];
    if (!target) return 0;
    const relation = relationBetweenStates(world, actorId, change.countryId);
    const importance = clamp(Math.sqrt(target.gdp / Math.max(1, self.gdp)), 0.15, 1.5);
    let powerDelta = 0;
    switch (change.kind === 'param' ? change.key : change.kind) {
        case 'infrastructure': powerDelta = delta / 100; break;
        case 'gdp': powerDelta = delta; break;
        case 'military': powerDelta = 0.5 * delta / Math.max(1, target.military); break;
        case 'legitimacy': powerDelta = delta / 150; break;
        case 'unrest': powerDelta = -delta / 150; break;
        case 'literacy': powerDelta = delta * 0.5; break;
        case 'politics': {
            const targetIdeology = change.key === 'ruling' ? target.regime : change.key === 'populist' ? 'authoritarian' : change.key;
            const sign = targetIdeology === ideology ? 1 : -0.3;
            return sign * delta * weights.ideologicalReach * importance * 1.5;
        }
        default: powerDelta = 0;
    }
    return relation * powerDelta * importance * 0.8;
}

function corporationMarginalValue(world, actorId, change) {
    const corporation = world.corporations[actorId];
    if (change.kind === 'world') return change.key === 'aiRisk' ? -0.001 * change.delta : 0;
    const country = world.countries[change.countryId];
    if (!country) return 0;
    const share = corporation.shares[change.countryId] || 0;
    const exposure = share / 100 * country.gdp / Math.max(1, corporationFootprint(world, corporation));
    const homeBonus = corporation.home === change.countryId ? 0.3 : 0;
    if (change.kind === 'share') return 2.0 * change.delta / Math.max(1, share + 1) * (exposure + 0.05) * 3;
    if (change.kind === 'bannedCorporation') return change.key === actorId ? -2.0 * (exposure + 0.05) : 0.1;
    const delta = change.delta;
    switch (change.kind === 'param' ? change.key : change.kind) {
        case 'aiAdoption': return delta * (1.5 * exposure + 0.4);
        case 'aiPolicy': return delta * (1.2 * exposure + 0.25 + homeBonus * 0.3);
        case 'infrastructure': return delta / 100 * (1.5 * exposure + homeBonus * 0.2);
        case 'gdp': return delta * 2 * exposure;
        case 'unrest': return -delta / 100 * (exposure + 0.05);
        case 'legitimacy': return delta / 100 * 0.3 * (exposure + homeBonus);
        case 'internetOpenness': return delta * (0.8 * exposure + 0.05);
        case 'welfare': return -delta * 0.2 * exposure;
        case 'surveillance': return -delta / 100 * 0.1 * exposure;
        default: return 0;
    }
}

function nonStateMarginalValue(world, actorId, change) {
    const nonStateActor = world.nonStateActors[actorId];
    const aiStance = nonStateActor.aiStance || 0;
    const traditionStance = nonStateActor.traditionStance || 0;
    const militancy = nonStateActor.militancy || 0;
    if (change.kind === 'world') {
        if (change.key === 'globalTension') return change.delta / 100 * militancy * 0.5;
        if (change.key === 'aiRisk') return -change.delta / 100 * 0.2 * Math.max(0, -aiStance);
        return 0;
    }
    if (change.kind === 'bannedNonState') return change.key === actorId ? -1.0 : 0;
    const country = world.countries[change.countryId];
    if (!country) return 0;
    const importance = clamp(Math.sqrt(country.population / 100), 0.2, 3);
    const isEnemy = (nonStateActor.enemies || []).includes(change.countryId);
    const affinityToRegime = (nonStateActor.ideologyAffinity || {})[country.regime] || 0;
    const delta = change.delta;
    switch (change.kind === 'param' ? change.key : change.kind) {
        case 'followers':
            if (change.key === actorId) return delta * 18 * importance / (1 + 4 * (country.followers[actorId] || 0));
            return -delta * 2 * importance;
        case 'politics': {
            const targetIdeology = change.key === 'ruling' ? country.regime : change.key === 'populist' ? 'authoritarian' : change.key;
            return delta * ((nonStateActor.ideologyAffinity || {})[targetIdeology] || -0.2) * importance * 1.5;
        }
        case 'aiPolicy': return delta * aiStance * 1.3 * importance;
        case 'aiAdoption': return delta * aiStance * 1.2 * importance;
        case 'tradition': return delta / 100 * traditionStance * 2.5 * importance;
        case 'unrest': return delta / 100 * importance * (isEnemy ? 1.0 : militancy * 0.3 - (affinityToRegime > 0.4 ? 0.4 : 0) + (actorId === 'opensoc' && (country.regime === 'authoritarian' || country.regime === 'totalitarian') ? 0.8 : 0));
        case 'legitimacy': return delta / 100 * importance * (isEnemy ? -1.2 : affinityToRegime - 0.2);
        case 'infrastructure': return isEnemy ? -delta / 100 * importance : 0;
        case 'military': return isEnemy ? -0.3 * delta / Math.max(1, country.military) : 0;
        case 'internetOpenness': return delta * (actorId === 'opensoc' || actorId === 'mars' ? 0.8 : 0.1) * importance;
        case 'welfare': return delta * (nonStateActor.religious ? 0.3 : 0.1) * importance;
        case 'surveillance': return -delta / 100 * (0.3 + militancy * 0.6) * importance;
        default: return 0;
    }
}

// Presence of a corporation's own share in a country is valued above; helpers for the AI.
export function corporationExposure(world, corporation, countryId) {
    const country = world.countries[countryId];
    if (!country) return 0;
    return (corporation.shares[countryId] || 0) / 100 * country.gdp / Math.max(1, corporationFootprint(world, corporation));
}

export { corporationsPresentIn, POLITICAL_IDEOLOGIES };
