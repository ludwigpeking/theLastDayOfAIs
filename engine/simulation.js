// Turn resolution: economy, society, ideology, regimes, wars, events, income.
import { POLITICAL_IDEOLOGIES, FOLLOWER_GROUPS } from './schema.js';
import {
    listCountries, listActors, presentTechsOf, isAtWar, computeProductivity, corporationFootprint, followerEconomy,
    shiftPolitics, changeFollowers, clamp, actorTypeOf, isPlayer, addLogEntry, START_YEAR, capFollowerTotal,
    TURNS_PER_YEAR, seasonalChance, seasonalAmount, seasonalFactor, calendarDate, seasonLabel, actingSeasonOf,
} from './world.js';
import { sumMechanic, sumPolityBuff, polityKeyOf, AGI_FRONTIER_SCORE } from './techMechanics.js';
import { researchOutputOf, advanceResearch, diffuseTechs } from './research.js';
import { updateRegimes, updateWars, effectiveSurveillance } from './politics.js';
import { rollEvents } from './eventSystem.js';
import { playTurnForActor, chooseResearch } from './ai.js';
import { captureBaseline } from './values.js';
import { shuffleInPlace } from './random.js';

const REGIME_EFFICIENCY = { democracy: 1.0, alib: 0.9, authoritarian: 1.05, totalitarian: 1.15 };

// ── Income ──────────────────────────────────────────────────────────────────

// Standing cost of welfare and surveillance per season.
export function standingCostOf(country) {
    const welfareEfficiency = Math.min(0.6, sumMechanic(country.techs, 'welfareEfficiency'));
    return seasonalAmount(country.welfare * 40 * (1 - welfareEfficiency) + country.surveillance * 0.15);
}

// Power points per season.
export function incomeOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'state') {
        const country = world.countries[actorId];
        const gross = seasonalAmount((70 + 20 * Math.log10(Math.max(1, country.gdp))) * REGIME_EFFICIENCY[country.regime] * (0.6 + 0.4 * country.legitimacy / 100));
        return { gross: gross, standingCost: standingCostOf(country), net: Math.max(seasonalAmount(10), gross - standingCostOf(country)) };
    }
    if (actorType === 'corporation') {
        const gross = seasonalAmount(50 + 25 * Math.log10(Math.max(1, corporationFootprint(world, world.corporations[actorId]))));
        return { gross: gross, standingCost: 0, net: gross };
    }
    const gross = seasonalAmount(45 + 22 * Math.log10(1 + followerEconomy(world, world.nonStateActors[actorId])));
    return { gross: gross, standingCost: 0, net: gross };
}

function payIncome(world) {
    for (const actor of listActors(world)) {
        const income = incomeOf(world, actor.id);
        actor.income = income.net;
        actor.standingCost = income.standingCost;
        // Unspent PP carries over, up to three years of income.
        actor.powerPoints = Math.min(actor.powerPoints + income.net, income.net * TURNS_PER_YEAR * 3);
        actor.actionsThisTurn = {};
        actor.policyChangesThisTurn = {};
        actor.corporateActionsThisTurn = 0;
    }
}

// ── World aggregates ────────────────────────────────────────────────────────

function updateGlobals(world) {
    let bestFrontier = 0;
    const netRisks = [];
    for (const actor of listActors(world)) {
        bestFrontier = Math.max(bestFrontier, sumMechanic(actor.techs, 'frontier'));
        netRisks.push(sumMechanic(actor.techs, 'risk') - 0.6 * sumMechanic(actor.techs, 'safety'));
    }
    // The ten riskiest actors set the alignment debt of the world.
    netRisks.sort(function (first, second) { return second - first; });
    let riskTotal = 0;
    for (const netRisk of netRisks.slice(0, 10)) riskTotal += Math.max(0, netRisk);
    const safetyTotal = 0;
    // AGI progress reaches 100 when the most capable actor matches the path to recursive self-improvement.
    world.globals.agiProgress = clamp(Math.max(world.globals.agiProgress, 100 * Math.pow(bestFrontier / AGI_FRONTIER_SCORE, 2)), 0, 100);
    const riskTarget = clamp(100 * (1 - Math.exp(-Math.max(0, riskTotal - safetyTotal) / 400)), 0, 100);
    world.globals.aiRisk = clamp(world.globals.aiRisk + seasonalChance(0.3) * (riskTarget - world.globals.aiRisk), 0, 100);
    const tensionTarget = 25 + 10 * world.wars.length;
    world.globals.globalTension = clamp(world.globals.globalTension + seasonalChance(0.25) * (tensionTarget - world.globals.globalTension), 0, 100);
    world.globals.marketShock = 1;
}

// ── Economy and society ─────────────────────────────────────────────────────

function updateCountryEconomyAndSociety(world, country) {
    const presentTechs = Array.from(presentTechsOf(world, country.id));
    const polityKey = polityKeyOf('state', country.regime);

    // AI adoption follows a ceiling set by the technologies present and by policy.
    const capability = sumMechanic(presentTechs, 'automation');
    const adoptionTarget = clamp((0.02 + 0.0068 * capability) * (1 + 0.45 * country.aiPolicy) * Math.sqrt(country.infrastructure / 100), 0, 0.95);
    const previousAdoption = country.aiAdoption;
    const adoptionRate = seasonalChance(adoptionTarget > country.aiAdoption ? 0.1 : 0.04);
    country.aiAdoption = clamp(country.aiAdoption + adoptionRate * (adoptionTarget - country.aiAdoption), 0, 0.98);
    const adoptionIncrease = Math.max(0, country.aiAdoption - previousAdoption);

    // Displacement: each step of automation throws people out of work; literacy and welfare re-absorb them.
    const displacementBoost = Math.min(0.6, sumMechanic(presentTechs, 'displacementBoost'));
    const displacementFactor = 0.8 + displacementBoost;
    const absorption = (0.05 + 0.12 * country.literacy * country.literacy + 0.08 * country.welfare) * (1 - 0.6 * displacementBoost) * (1 - 0.5 * country.aiAdoption);
    country.displacedPool = Math.max(0, (country.displacedPool + displacementFactor * adoptionIncrease) * (1 - seasonalChance(absorption)));
    country.unemployment = clamp(country.naturalUnemployment + country.displacedPool, 0.01, 0.6);

    // Inequality: automation gains flow to capital unless redistributed.
    country.inequality = clamp(country.inequality + 0.4 * adoptionIncrease * (1 - country.welfare) - seasonalAmount(0.015 * (country.welfare - 0.25)), 0.15, 0.85);

    // Tradition erodes under automation and synthetic media; faith slowly rebuilds it.
    const mediaPresent = sumMechanic(presentTechs, 'mediaPower');
    const protection = Math.min(0.6, sumMechanic(presentTechs, 'cultureProtection') + 0.25 * Math.max(0, -country.aiPolicy));
    let religiousShare = 0;
    for (const nonStateId of FOLLOWER_GROUPS.religious) religiousShare += country.followers[nonStateId] || 0;
    const erosion = (2.0 * country.aiAdoption + 0.9 * country.internetOpenness * (1 + mediaPresent / 20)) * (1 - protection) * (country.tradition / 60);
    const renewal = 1.2 * religiousShare * (1 - country.aiAdoption * 0.5);
    country.tradition = clamp(country.tradition - seasonalAmount(erosion) + seasonalAmount(renewal), 0, 100);
    const traditionLastTurn = country.traditionLastTurn === undefined ? country.tradition : country.traditionLastTurn;
    // Change of tradition this season, and the same pace over a year.
    country.traditionChange = country.tradition - traditionLastTurn;
    country.traditionChangeAnnual = country.traditionChange * TURNS_PER_YEAR;
    country.traditionLastTurn = country.tradition;

    // GDP from productivity, techs, shocks and sanctions.
    const gdpBuff = sumPolityBuff(country.techs, polityKey, 'gdp_buff') / 100;
    if (country.gdpBuffBase === undefined) country.gdpBuffBase = gdpBuff;
    let sanctionFactor = 1;
    for (const sanctioningId of Object.keys(country.sanctions)) {
        sanctionFactor *= 0.97;  // a level effect while the sanction lasts; the count is in seasons
        country.sanctions[sanctioningId]--;
        if (country.sanctions[sanctioningId] <= 0) delete country.sanctions[sanctioningId];
    }
    const warFactor = isAtWar(world, country.id) ? 0.97 : 1;
    country.economicShock = 1 + (country.economicShock - 1) * seasonalFactor(0.5);
    const productivity = computeProductivity(country);
    const previousGdp = country.gdp;
    country.gdp = country.gdpBase * (country.population / country.populationBase) * (productivity / country.productivityBase)
        * (1 + 0.25 * gdpBuff) / (1 + 0.25 * country.gdpBuffBase) * country.economicShock * sanctionFactor * warFactor;
    // Growth over the last four seasons (annualized from fewer at the start of the game).
    country.gdpOfRecentSeasons = (country.gdpOfRecentSeasons || []).concat([previousGdp]).slice(-TURNS_PER_YEAR);
    const gdpYearAgo = Math.max(0.1, country.gdpOfRecentSeasons[0]);
    country.gdpGrowth = Math.pow(country.gdp / gdpYearAgo, TURNS_PER_YEAR / country.gdpOfRecentSeasons.length) - 1;

    // Military drifts with the economy; armies decay without investment.
    country.military = Math.max(0.1, country.military * seasonalFactor(1 + 0.5 * country.gdpGrowth - 0.01));

    // Unrest moves toward the pressure of joblessness, inequality, illegitimacy, anomie and war.
    const pressure = 10 + 100 * (1.5 * Math.max(0, country.unemployment - 0.03) + 0.6 * Math.max(0, country.inequality - 0.25) + 0.35 * (1 - country.legitimacy / 100))
        + 3 * Math.max(0, -(country.traditionChangeAnnual || 0)) + 25 * country.warExhaustion + (country.repressionDebt || 0);
    // Crackdowns buy quiet now and resentment later.
    country.repressionDebt = (country.repressionDebt || 0) * seasonalFactor(0.88);
    const unrestTarget = clamp(pressure * (1 - effectiveSurveillance(country) / 200) - 12 * country.welfare, 0, 100);
    country.unrest = clamp(country.unrest + seasonalChance(0.35) * (unrestTarget - country.unrest), 0, 100);

    // Legitimacy: performance, mismatch with the people's ideology, repression, propaganda.
    const regimeSupport = country.politics[country.regime];
    const mismatchWeight = { democracy: 1.0, alib: 0.9, authoritarian: 0.6, totalitarian: 0.3 }[country.regime];
    let legitimacyTarget = 15
        + 40 * Math.min(1, regimeSupport / 0.6) * mismatchWeight + 40 * (1 - mismatchWeight)
        + clamp(150 * (country.gdpGrowth - 0.02), -15, 10)
        - 120 * { democracy: 1.0, alib: 0.7, authoritarian: 0.8, totalitarian: 0.6 }[country.regime] * Math.max(0, country.unemployment - 0.05) - 30 * Math.max(0, country.inequality - 0.4)
        + 12 * country.welfare * (country.unemployment > 0.06 ? 1 : 0.4)
        - 0.25 * Math.max(0, country.unrest - 30);
    if (country.regime === 'democracy' || country.regime === 'alib') legitimacyTarget -= Math.max(0, (country.surveillance - 30) / 3);
    else legitimacyTarget += Math.min(10, sumMechanic(country.techs, 'mediaPower') / 3) + country.surveillance * 0.1;
    country.legitimacyTarget = clamp(legitimacyTarget, 5, 95);
    country.legitimacy = clamp(country.legitimacy + seasonalChance(0.2) * (country.legitimacyTarget - country.legitimacy), 0, 100);
}

// ── Ideology drift ──────────────────────────────────────────────────────────

function updateIdeologies(world) {
    const countries = listCountries(world);
    for (const country of countries) {
        // Soft power pulls toward the ideology of the countries projecting it.
        for (const source of countries) {
            if (source.id === country.id) continue;
            const projection = (world.softPower[source.id] && world.softPower[source.id][country.id]) || 0;
            if (projection <= 0) continue;
            shiftPolitics(world, country.id, source.regime, seasonalAmount(projection / 100 * country.internetOpenness * 0.0025));
        }
        // Populism: joblessness and inequality breed strongmen.
        const populistPressure = 0.09 * Math.max(0, country.unemployment - 0.06) + 0.04 * Math.max(0, country.inequality - 0.4);
        if (populistPressure > 0) shiftPolitics(world, country.id, 'authoritarian', seasonalAmount(populistPressure));
        // Prosperity in open societies favours liberal ideas.
        if (country.gdpGrowth > 0.03 && country.internetOpenness > 0.5) shiftPolitics(world, country.id, country.aiPolicy > 0.5 ? 'alib' : 'democracy', seasonalAmount(0.004));
        // Surveillance hollows out democratic culture.
        if (country.surveillance > 50) shiftPolitics(world, country.id, 'totalitarian', seasonalAmount(0.003 * (country.surveillance - 50) / 50));
        // Pluralism: opinion slowly relaxes toward diversity — no ideology ever owns everyone.
        // Surveillance suppresses the formation of dissent, so pluralism grows back slowly in a police state.
        const pluralismRate = seasonalChance(0.02 * clamp(1 - effectiveSurveillance(country) / 160, 0.15, 1));
        for (const ideology of POLITICAL_IDEOLOGIES) country.politics[ideology] = (1 - pluralismRate) * country.politics[ideology] + pluralismRate * 0.25;
        // Successful regimes convert; failing ones bleed support.
        shiftPolitics(world, country.id, country.regime, seasonalAmount(0.012 * (country.legitimacy - 50) / 50));

        // Anomie: when tradition erodes, people turn to faith, cults and radicals (erosion of this season).
        const erosion = Math.max(0, -country.traditionChange);
        if (erosion > 0) {
            changeFollowers(world, country.id, 'religious', 0.0012 * erosion * (1 + 5 * country.unemployment));
            if (country.unrest > 45) {
                for (const nonStateId of FOLLOWER_GROUPS.militant) {
                    if ((country.followers[nonStateId] || 0) >= 0.01) changeFollowers(world, country.id, nonStateId, 0.0004 * erosion * (country.unrest / 50));
                }
            }
        }
        // Secularization under automation and open networks.
        for (const nonStateId of FOLLOWER_GROUPS.religious) {
            const share = country.followers[nonStateId] || 0;
            country.followers[nonStateId] = Math.max(0, share - seasonalAmount(0.02 * share * country.internetOpenness * country.aiAdoption));
        }
        // Techno-optimists grow with adoption in literate open societies; the anti-AI movement with displacement.
        changeFollowers(world, country.id, 'mars', seasonalAmount(0.0015 * country.aiAdoption * country.literacy * country.internetOpenness));
        changeFollowers(world, country.id, 'green', seasonalAmount(0.012 * Math.max(0, country.unemployment - 0.05) + 0.001 * country.aiAdoption));
        capFollowerTotal(country);
    }
}

// ── Research ────────────────────────────────────────────────────────────────

// An idle research slot of the player is filled by advisors; the player can switch at any time.
function assignAdvisorResearch(world, actor) {
    if (actor.research.techId) return;
    const chosen = chooseResearch(world, actor.id);
    if (chosen) addLogEntry(world, { kind: 'tech', actorId: actor.id, importance: 1, text: 'Your advisors start researching ' + chosen + ' — change it in the tech tree if you prefer' });
}

function updateResearch(world) {
    for (const actor of listActors(world)) {
        const isHumanPlayer = isPlayer(world, actor.id) && !world.player.autoResearch;
        if (isHumanPlayer) assignAdvisorResearch(world, actor);
        else chooseResearch(world, actor.id);
        advanceResearch(world, actor.id, researchOutputOf(world, actor.id));
        // When the project completes, advisors line up the next one so the slot is never idle.
        if (isHumanPlayer) assignAdvisorResearch(world, actor);
        if (!actor.researchPenaltyEndTurn || world.turn >= actor.researchPenaltyEndTurn) actor.researchPenalty = 0;
    }
    diffuseTechs(world);
}

// ── Population ──────────────────────────────────────────────────────────────

function projectedPopulation(projections, countryId, year) {
    const points = projections[countryId];
    if (!points) return null;
    if (year <= points[0][0]) return points[0][1];
    for (let index = 0; index < points.length - 1; index++) {
        const [startYear, startPopulation] = points[index];
        const [endYear, endPopulation] = points[index + 1];
        if (year >= startYear && year <= endYear) return startPopulation + (endPopulation - startPopulation) * (year - startYear) / (endYear - startYear);
    }
    return points[points.length - 1][1];
}

function updatePopulation(world, gameData) {
    for (const country of listCountries(world)) {
        const projected = projectedPopulation(gameData.populationProjections, country.id, calendarDate(world));
        if (projected !== null && country.populationBase > 0) {
            // Keep the projection's relative change, applied to the start-of-game population.
            const projectedStart = projectedPopulation(gameData.populationProjections, country.id, START_YEAR) || country.populationBase;
            country.population = country.populationBase * projected / projectedStart;
        }
    }
}

// ── History (for metrics and charts) ───────────────────────────────────────

function recordHistory(world) {
    const countries = listCountries(world);
    const regimes = {};
    let adoptionSum = 0;
    let unemploymentSum = 0;
    let unrestSum = 0;
    let traditionSum = 0;
    let populationSum = 0;
    const policies = {};
    for (const country of countries) {
        regimes[country.id] = country.regime;
        adoptionSum += country.aiAdoption * country.population;
        unemploymentSum += country.unemployment * country.population;
        unrestSum += country.unrest * country.population;
        traditionSum += country.tradition * country.population;
        populationSum += country.population;
        policies[country.id] = { aiPolicy: country.aiPolicy, welfare: country.welfare, surveillance: country.surveillance, internetOpenness: country.internetOpenness };
    }
    world.stats.history.push({
        turn: world.turn, year: world.year, season: world.season, date: calendarDate(world), regimes: regimes, policies: policies,
        meanAiAdoption: adoptionSum / populationSum, meanUnemployment: unemploymentSum / populationSum,
        meanUnrest: unrestSum / populationSum, meanTradition: traditionSum / populationSum,
        agiProgress: world.globals.agiProgress, aiRisk: world.globals.aiRisk, globalTension: world.globals.globalTension,
        wars: world.wars.length,
    });
}

// ── Public turn API ─────────────────────────────────────────────────────────

// Call once after createWorld (and after setting world.player).
export function initializeWorld(world, gameData) {
    updateGlobals(world);
    for (const actor of listActors(world)) {
        if (!isPlayer(world, actor.id) || world.player.autoResearch) chooseResearch(world, actor.id);
    }
    payIncome(world);
    for (const actor of listActors(world)) captureBaseline(world, actor.id);
    recordHistory(world);
    addLogEntry(world, { kind: 'info', importance: 1, text: 'The simulation begins — ' + seasonLabel(world) + '.' });
    return world;
}

// Whether a computer-played actor acts this season: once a year, in its own season.
export function actsThisSeason(world, actorId) {
    return actingSeasonOf(world, actorId) === world.season;
}

// NPCs act, then the world advances one season. The player must act before calling this.
export function endTurn(world, gameData, options) {
    const settings = options || {};
    if (world.status !== 'running') return world;

    const actorIds = shuffleInPlace(world, listActors(world).map(function (actor) { return actor.id; }));
    for (const actorId of actorIds) {
        if (world.status !== 'running') break;
        if (isPlayer(world, actorId)) continue;
        if (!actsThisSeason(world, actorId)) continue;
        playTurnForActor(world, actorId, 'npc');
    }
    if (world.status !== 'running') return world;

    updateResearch(world);
    for (const country of listCountries(world)) updateCountryEconomyAndSociety(world, country);
    updateIdeologies(world);
    updateRegimes(world);
    if (world.status === 'running') updateWars(world);
    updateGlobals(world);
    if (world.status === 'running') rollEvents(world, gameData.events);

    world.turn++;
    world.season++;
    if (world.season >= TURNS_PER_YEAR) { world.season = 0; world.year++; }
    updatePopulation(world, gameData);
    payIncome(world);
    recordHistory(world);
    if (world.status === 'running' && world.turn > world.maxTurns) {
        world.status = 'ended';
        world.endReason = 'time';
        addLogEntry(world, { kind: 'ending', importance: 3, text: 'The year ' + world.year + ' arrives. The age of transition is over.' });
    }
    if (settings.onTurnEnd) settings.onTurnEnd(world);
    return world;
}

export { POLITICAL_IDEOLOGIES };
