// Turn resolution: economy, society, ideology, regimes, wars, events, income.
import { POLITICAL_IDEOLOGIES, FOLLOWER_GROUPS } from './schema.js';
import {
    listCountries, listActors, presentTechsOf, isAtWar, computeProductivity, corporationFootprint, followerEconomy,
    shiftPolitics, changeFollowers, clamp, actorTypeOf, isPlayer, addLogEntry, START_YEAR, capFollowerTotal,
    TURNS_PER_YEAR, seasonalChance, seasonalAmount, seasonalFactor, calendarDate, seasonLabel, actingSeasonOf, displayName,
    influenceDecayPerYearOf, INFLUENCE_DECAY_PER_YEAR, captureNewsImportanceOf, businessClimateOf, getActor, lastingFactorOf,
    keepCountryTotalsWithinBounds,
} from './world.js';
import { sumMechanic, sumPolityBuff, polityKeyOf } from './techMechanics.js';
import { updateCapability, capabilityPresentIn, ensureTreatyBindings, decayTreatyBindings, treatyBindingOf, treatyLevelOf } from './capability.js';
import { updateEconomyOf, updateWorldAiUse, computeAccessOf, ORDINARY_GROWTH_PER_YEAR } from './economy.js';
import { ensureHistory, updateHistory, concludeWorld } from './history.js';
import { researchOutputOf, advanceResearch, diffuseTechs } from './research.js';
import { updateRegimes, updateWars, effectiveSurveillance } from './politics.js';
import { rollEvents } from './eventSystem.js';
import { updateConflict } from './conflict.js';
import { updateMachines } from './machines.js';
import { playTurnForActor, chooseResearch } from './ai.js';
import { isRivalOfPlayer, rivalsOf } from './rivalry.js';
import { expireDecisions, raiseSeasonDecisions, announceThresholdWithoutPlayer } from './decisions.js';

const INCOME_BASE_FACTOR = 1.1;          // every actor can afford a little more than one move a season from the start
const INCOME_GROWTH_PER_DOUBLING = 0.3;  // and an actor that doubles in size earns this much more of its income again

import { captureBaseline } from './values.js';
import { causeNumbersBeforeSeasonOf, recordCauseSeason } from './causes.js';
import { shuffleInPlace } from './random.js';
import { captureVictoryBaseline, checkVictory, evaluateObjective, clientStatesOf, capturedCountriesOf, CAPTURE_INFLUENCE } from './victory.js';
import { softPowerAppealOf, updateMilestones } from './doctrines.js';
import { advanceFocus } from './focuses.js';
import { captureState, diffStates, changesAboutPlayer } from './feedback.js';
import { updateInnerPolitics, updateArrangements, factionSkimOf, brainDrainOf, creedStatesOf } from './factions.js';

const CAPITAL_RESPONSE = 0.8;             // capital gained or lost, as a share, per whole point of business climate gained or lost against the world
const CAPITAL_MOBILITY_PER_YEAR = 0.12;   // yearly growth of a country's capital per whole point of business climate above the world's
const REGIME_EFFICIENCY = { democracy: 1.0, alib: 0.9, authoritarian: 1.05, totalitarian: 1.15 };

// ── Income ──────────────────────────────────────────────────────────────────

// Standing cost of welfare and surveillance per season.
export function standingCostOf(country) {
    const welfareEfficiency = Math.min(0.6, sumMechanic(country.techs, 'welfareEfficiency'));
    return seasonalAmount(country.welfare * 40 * (1 - welfareEfficiency) + country.surveillance * 0.15);
}

// Power points per season.
// { gross, standingCost, tribute, bonus, net }: tribute comes from client states or captured governments,
// bonus from the doctrine milestones reached.
// The size that income grows with: the economy of a state, the footprint of a corporation, the following of a movement.
export function scaleOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'state') return world.countries[actorId].gdp;
    if (actorType === 'corporation') return corporationFootprint(world, world.corporations[actorId]);
    return followerEconomy(world, world.nonStateActors[actorId]);
}

// How much more (or less) an actor earns than at the start, because it has grown (or shrunk).
function growthIncomeFactorOf(world, actorId) {
    const actor = world.countries[actorId] || world.corporations[actorId] || world.nonStateActors[actorId];
    if (!actor.startingScale) return 1;
    const doublings = Math.log2(Math.max(0.01, scaleOf(world, actorId)) / actor.startingScale);
    return clamp(1 + INCOME_GROWTH_PER_DOUBLING * doublings, 0.7, 1.7);
}

export function incomeOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    let gross;
    let standingCost = 0;
    let tribute = 0;
    let incomeBonus = 0;
    if (actorType === 'state') {
        const country = world.countries[actorId];
        gross = seasonalAmount((70 + 20 * Math.log10(Math.max(1, country.gdp))) * REGIME_EFFICIENCY[country.regime] * (0.6 + 0.4 * country.legitimacy / 100));
        // The interest groups of an autocracy keep their share; a chokepoint industry is paid by everyone.
        gross *= 1 - factionSkimOf(world, country);
        tribute += seasonalAmount(8 * (country.chokepoint || 0));
        standingCost = standingCostOf(country);
        for (const client of clientStatesOf(world, actorId)) tribute += seasonalAmount(4 + 3 * Math.log10(Math.max(1, client.gdp)));
        incomeBonus = country.incomeBonus || 0;
    } else if (actorType === 'corporation') {
        const corporation = world.corporations[actorId];
        gross = seasonalAmount(50 + 25 * Math.log10(Math.max(1, corporationFootprint(world, corporation))));
        if (corporation.influence) {
            for (const captured of capturedCountriesOf(world, corporation)) tribute += seasonalAmount(3 + 3 * Math.log10(Math.max(1, captured.gdp)));
        }
        incomeBonus = corporation.incomeBonus || 0;
    } else {
        const nonStateActor = world.nonStateActors[actorId];
        gross = seasonalAmount(45 + 22 * Math.log10(1 + followerEconomy(world, nonStateActor)));
        incomeBonus = (nonStateActor.incomeBonus || 0) + (nonStateActor.sanctuary && world.countries[nonStateActor.sanctuary] ? 0.15 : 0) + 0.2 * creedStatesOf(world, actorId).length;
    }
    gross *= INCOME_BASE_FACTOR * growthIncomeFactorOf(world, actorId);
    const bonus = gross * incomeBonus;
    return {
        gross: gross, standingCost: standingCost, tribute: tribute, bonus: bonus,
        net: Math.max(seasonalAmount(10), gross + tribute + bonus - standingCost),
    };
}

function payIncome(world) {
    for (const actor of listActors(world)) {
        if (!actor.startingScale) actor.startingScale = Math.max(0.01, scaleOf(world, actor.id));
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

const RISK_SHARE_BEFORE_THRESHOLD = 0.5;   // share of the alignment debt that counts while the machines still answer to people
// A treaty binding takes this share, at most, off the risk its signer's own systems carry; after the Threshold it protects less.
const BINDING_RISK_REDUCTION_BEFORE_THRESHOLD = 0.7;
export const BINDING_RISK_REDUCTION_AFTER_THRESHOLD = 0.35;
// The alignment debt of the world becomes world AI risk on this scale (points of debt for about 63 points of risk).
const RISK_TARGET_SCALE = 400;
// Since the Threshold world AI risk tends to at least this, less what the leader's binding holds back.
export const SELF_IMPROVEMENT_RISK_FLOOR = 25;

// The risk each actor's own systems carry: what its technologies risk, less its own safety work and a part of the best
// safety work anywhere (alignment research is published), less what its treaty binding holds back, times what its
// focuses have left behind. { actorId: points, never below 0 }
export function riskCarriedByActor(world) {
    let bestSafety = 0;
    for (const actor of listActors(world)) bestSafety = Math.max(bestSafety, sumMechanic(actor.techs, 'safety'));
    const bindingRiskReduction = world.thresholdTurn ? BINDING_RISK_REDUCTION_AFTER_THRESHOLD : BINDING_RISK_REDUCTION_BEFORE_THRESHOLD;
    const riskByActorId = {};
    for (const actor of listActors(world)) {
        const netRisk = sumMechanic(actor.techs, 'risk') - 0.6 * sumMechanic(actor.techs, 'safety') - 0.4 * bestSafety;
        const bindingFactor = 1 - bindingRiskReduction * treatyBindingOf(world, actor.id);
        riskByActorId[actor.id] = Math.max(0, netRisk) * bindingFactor * lastingFactorOf(actor, 'riskCarried');
    }
    return riskByActorId;
}

function updateGlobals(world) {
    // Treaty bindings fade unless they are renewed; the strength of the treaties is who they bind.
    ensureTreatyBindings(world);
    decayTreatyBindings(world, TURNS_PER_YEAR);
    world.globals.treatyLevel = treatyLevelOf(world);
    // The ten riskiest actors set the alignment debt of the world.
    const riskByActorId = riskCarriedByActor(world);
    const netRisks = Object.values(riskByActorId);
    netRisks.sort(function (first, second) { return second - first; });
    let riskTotal = 0;
    for (const netRisk of netRisks.slice(0, 10)) riskTotal += netRisk;
    const safetyTotal = 0;
    // Restraint lowers the danger: a world that restricts AI and inspects its labs runs less risk from the same machines.
    let policyWeightedSum = 0;
    let gdpSum = 0;
    for (const country of listCountries(world)) { policyWeightedSum += country.aiPolicy * country.gdp; gdpSum += country.gdp; }
    const policyFactor = clamp((1 + 0.6 * policyWeightedSum / gdpSum) / 1.185, 0.4, 1.5);
    riskTotal = riskTotal * policyFactor;
    // The Threshold is where control starts to slip: before it the same systems carry half the danger,
    // after it the danger grows for five years as they improve themselves.
    const yearsSinceThreshold = world.thresholdTurn ? (world.turn - world.thresholdTurn) / TURNS_PER_YEAR : 0;
    riskTotal *= world.thresholdTurn ? 1 + 0.1 * Math.min(5, yearsSinceThreshold) : RISK_SHARE_BEFORE_THRESHOLD;
    // Capability belongs to each actor; the world only records who leads and what has been published.
    updateCapability(world, TURNS_PER_YEAR);
    // War hands the decision loop to machines: every war, and a world war most of all, raises the danger.
    const warRisk = 2.5 * world.wars.length + (world.worldWar ? 8 : 0);
    const systemsRisk = 100 * (1 - Math.exp(-Math.max(0, riskTotal - safetyTotal) / RISK_TARGET_SCALE));
    // Since the Threshold a system that improves itself is loose in the world. Published safety work does not hold it;
    // only the binding of the one who leads holds back part of it.
    const selfImprovementRisk = world.thresholdTurn
        ? SELF_IMPROVEMENT_RISK_FLOOR * (1 - BINDING_RISK_REDUCTION_AFTER_THRESHOLD * treatyBindingOf(world, world.globals.leaderId)) : 0;
    const riskTarget = clamp(Math.max(systemsRisk, selfImprovementRisk) + warRisk, 0, 100);
    const thresholdFactor = world.thresholdTurn ? 1 + 0.1 * Math.min(5, yearsSinceThreshold) : RISK_SHARE_BEFORE_THRESHOLD;
    world.globals.causes = {
        aiRisk: {
            unit: 'points', tendsTo: riskTarget,
            causes: [
                selfImprovementRisk > systemsRisk
                    ? { label: 'a system that improves itself, held back only by the binding of the one who leads', value: selfImprovementRisk }
                    : { label: 'risky systems in the hands of the ten most reckless actors', value: systemsRisk },
                { label: world.wars.length + (world.wars.length === 1 ? ' war' : ' wars') + (world.worldWar ? ', one of them a world war' : ''), value: warRisk },
            ],
            notes: [
                world.thresholdTurn ? 'Since the Threshold the systems count ' + thresholdFactor.toFixed(1) + ' times' : 'Before the Threshold the systems count for half',
                'AI policy of the economies of the world: ×' + policyFactor.toFixed(2),
                'Treaties bind ' + Math.round(100 * world.globals.treatyLevel) + '% of the world\'s frontier AI',
                world.thresholdTurn
                    ? 'Since the Threshold a binding takes at most ' + Math.round(100 * BINDING_RISK_REDUCTION_AFTER_THRESHOLD) + '% off the risk of its signer\'s own systems (' + Math.round(100 * BINDING_RISK_REDUCTION_BEFORE_THRESHOLD) + '% before)'
                    : 'A binding takes at most ' + Math.round(100 * BINDING_RISK_REDUCTION_BEFORE_THRESHOLD) + '% off the risk of its signer\'s own systems',
            ],
        },
        globalTension: {
            unit: 'points', tendsTo: 25 + 10 * world.wars.length + (world.worldWar ? 25 : 0),
            causes: [
                { label: 'ordinary rivalry', value: 25 },
                { label: world.wars.length + (world.wars.length === 1 ? ' war' : ' wars'), value: 10 * world.wars.length },
                { label: 'a world war', value: world.worldWar ? 25 : 0 },
            ],
        },
    };
    world.globals.aiRisk = clamp(world.globals.aiRisk + seasonalChance(0.3) * (riskTarget - world.globals.aiRisk), 0, 100);
    const tensionTarget = 25 + 10 * world.wars.length + (world.worldWar ? 25 : 0);
    world.globals.globalTension = clamp(world.globals.globalTension + seasonalChance(0.25) * (tensionTarget - world.globals.globalTension), 0, 100);
    world.globals.marketShock = 1;
}

// ── Economy and society ─────────────────────────────────────────────────────

function updateCountryEconomyAndSociety(world, country) {
    const presentTechs = Array.from(presentTechsOf(world, country.id));
    const polityKey = polityKeyOf('state', country.regime);

    // AI adoption follows a ceiling set by the technologies present and by policy.
    const capability = sumMechanic(presentTechs, 'automation');
    // Without chips the machines are not installed: a shortage of compute lowers the ceiling.
    const computeCeiling = 0.5 + 0.5 * computeAccessOf(world, country).access;
    const adoptionTarget = clamp((0.02 + 0.0068 * capability) * (1 + 0.45 * country.aiPolicy) * Math.sqrt(country.infrastructure / 100) * computeCeiling, 0, 0.95);
    const previousAdoption = country.aiAdoption;
    const adoptionRate = seasonalChance(adoptionTarget > country.aiAdoption ? 0.1 : 0.04);
    country.aiAdoption = clamp(country.aiAdoption + adoptionRate * (adoptionTarget - country.aiAdoption), 0, 0.98);
    const adoptionIncrease = Math.max(0, country.aiAdoption - previousAdoption);

    // Displacement: each step of automation throws people out of work; literacy and welfare re-absorb them.
    const displacementBoost = Math.min(0.6, sumMechanic(presentTechs, 'displacementBoost'));
    // The more capable the AI at work in the country, the more of each job it takes.
    const capabilityShare = capabilityPresentIn(world, country) / 100;
    const displacementFactor = (0.8 + displacementBoost) * (0.3 + 1.5 * capabilityShare);
    const absorption = (0.05 + 0.12 * country.literacy * country.literacy + 0.08 * country.welfare) * (1 - 0.6 * displacementBoost) * (1 - 0.5 * country.aiAdoption)
        * (1 - 0.4 * capabilityShare);   // and the new jobs are ones it can do too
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
    // Capital goes where it is welcome: a climate better than the world's draws investment in, a worse one drives it out.
    country.businessClimate = businessClimateOf(country);
    // What moves it is the change since the game began: the economy a country starts with already reflects the climate it starts with.
    const worldBusinessClimate = world.globals.worldBusinessClimate === undefined ? country.businessClimate : world.globals.worldBusinessClimate;
    const climateAdvantage = country.businessClimate - worldBusinessClimate;
    if (country.climateAdvantageAtStart === undefined) country.climateAdvantageAtStart = climateAdvantage;
    const capitalTarget = clamp(1 + CAPITAL_RESPONSE * (climateAdvantage - country.climateAdvantageAtStart), 0.6, 1.6);
    country.capitalFactor = (country.capitalFactor || 1) + seasonalChance(CAPITAL_MOBILITY_PER_YEAR) * (capitalTarget - (country.capitalFactor || 1));
    // Open markets pay the owners of capital first.
    country.inequality = clamp(country.inequality + seasonalAmount(0.004 * (country.businessClimate - 0.6)), 0.15, 0.85);
    const productivity = computeProductivity(country);
    // Growth from AI every year, income from trade, and the cost of making everything at home.
    const economy = updateEconomyOf(world, country);
    const previousGdp = country.gdp;
    country.gdp = country.gdpBase * (country.population / country.populationBase) * (productivity / country.productivityBase)
        * (1 + 0.25 * gdpBuff) / (1 + 0.25 * country.gdpBuffBase) * country.economicShock * sanctionFactor * warFactor * country.capitalFactor
        * economy.cumulativeGrowthFactor * economy.tradeFactor * economy.selfSufficiencyFactor;
    // What moved the economy this season, each as growth a year (kept for the interface: see causesOf).
    const factorLogs = {
        people: Math.log(country.population), productivity: Math.log(productivity), technologies: Math.log(1 + 0.25 * gdpBuff),
        disruption: Math.log(country.economicShock * sanctionFactor * warFactor), capital: Math.log(country.capitalFactor),
        trade: Math.log(economy.tradeFactor), selfSufficiency: Math.log(economy.selfSufficiencyFactor),
    };
    const previousFactorLogs = country.gdpFactorLogs || factorLogs;
    function growthFrom(factorName) { return TURNS_PER_YEAR * (factorLogs[factorName] - previousFactorLogs[factorName]); }
    country.gdpFactorLogs = factorLogs;
    const growthCauses = [
        { label: 'growth from AI', value: country.aiGrowthPerYear },
        { label: 'ordinary progress', value: ORDINARY_GROWTH_PER_YEAR },
        { label: 'more of the economy runs on AI; infrastructure, literacy, order', value: growthFrom('productivity') },
        { label: 'technologies', value: growthFrom('technologies') },
        { label: 'capital moving in or out', value: growthFrom('capital') },
        { label: 'trade', value: growthFrom('trade') },
        { label: 'self-sufficiency', value: growthFrom('selfSufficiency') },
        { label: 'shocks, sanctions, war', value: growthFrom('disruption') },
        { label: 'population', value: growthFrom('people') },
    ];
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
    const unrestCauses = [
        { label: 'ordinary discontent', value: 10 },
        { label: 'people out of work', value: 150 * Math.max(0, country.unemployment - 0.03) },
        { label: 'inequality', value: 60 * Math.max(0, country.inequality - 0.25) },
        { label: 'distrust of the government', value: 35 * (1 - country.legitimacy / 100) },
        { label: 'tradition being lost', value: 3 * Math.max(0, -(country.traditionChangeAnnual || 0)) },
        { label: 'war weariness', value: 25 * country.warExhaustion },
        { label: 'resentment of past crackdowns', value: country.repressionDebt || 0 },
        { label: 'surveillance holds it down', value: -pressure * effectiveSurveillance(country) / 200 },
        { label: 'welfare', value: -12 * country.welfare },
    ];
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
    else {
        legitimacyTarget += Math.min(10, sumMechanic(country.techs, 'mediaPower') / 3) + country.surveillance * 0.1;
        // A regime without a creed is judged by what it delivers: slow growth costs it, fast growth barely helps.
        legitimacyTarget += clamp(250 * (country.gdpGrowth - 0.03), -12, 4);
    }
    country.legitimacyTarget = clamp(legitimacyTarget, 5, 95);
    const isFreeRegime = country.regime === 'democracy' || country.regime === 'alib';
    const legitimacyCauses = [
        { label: 'the people\'s support for this kind of rule', value: 15 + 40 * Math.min(1, regimeSupport / 0.6) * mismatchWeight + 40 * (1 - mismatchWeight) },
        { label: 'growth of the economy', value: clamp(150 * (country.gdpGrowth - 0.02), -15, 10) + (isFreeRegime ? 0 : clamp(250 * (country.gdpGrowth - 0.03), -12, 4)) },
        { label: 'people out of work', value: -120 * { democracy: 1.0, alib: 0.7, authoritarian: 0.8, totalitarian: 0.6 }[country.regime] * Math.max(0, country.unemployment - 0.05) },
        { label: 'inequality', value: -30 * Math.max(0, country.inequality - 0.4) },
        { label: 'welfare', value: 12 * country.welfare * (country.unemployment > 0.06 ? 1 : 0.4) },
        { label: 'unrest', value: -0.25 * Math.max(0, country.unrest - 30) },
        isFreeRegime ? { label: 'surveillance is resented', value: -Math.max(0, (country.surveillance - 30) / 3) }
            : { label: 'propaganda and surveillance', value: Math.min(10, sumMechanic(country.techs, 'mediaPower') / 3) + country.surveillance * 0.1 },
    ];
    country.causes = {
        gdpGrowth: { unit: 'percentPerYear', causes: growthCauses },
        unrest: { unit: 'points', tendsTo: unrestTarget, causes: unrestCauses },
        legitimacy: { unit: 'points', tendsTo: country.legitimacyTarget, causes: legitimacyCauses },
    };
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
            shiftPolitics(world, country.id, source.regime, seasonalAmount(projection / 100 * country.internetOpenness * 0.0025 * softPowerAppealOf(world, source.id)));
        }
        // Populism: joblessness and inequality breed strongmen.
        // A welfare state blunts it; and where the strongman already rules, the jobless blame him instead.
        const populistPressure = (0.09 * Math.max(0, country.unemployment - 0.06) + 0.04 * Math.max(0, country.inequality - 0.4)) * clamp(1 - 1.5 * country.welfare, 0.3, 1);
        const strongmanRules = country.regime === 'authoritarian' || country.regime === 'totalitarian';
        if (populistPressure > 0) shiftPolitics(world, country.id, strongmanRules ? 'democracy' : 'authoritarian', seasonalAmount(strongmanRules ? 0.6 * populistPressure : populistPressure));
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
        const researchOutputThisSeason = researchOutputOf(world, actor.id);
        advanceResearch(world, actor.id, researchOutputThisSeason);
        if (world.countries[actor.id]) brainDrainOf(world, actor, researchOutputThisSeason);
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
        objectiveProgress: world.player ? (evaluateObjective(world, world.player.id) || { progress: 0 }).progress : null,
    });
}

// ── Spheres and captured governments ───────────────────────────────────────

// A corporation that loses its hold on a government cannot capture it again for this many seasons.
const CAPTURE_LOCK_SEASONS = 8;

function updateDependenceAndInfluence(world) {
    for (const country of listCountries(world)) {
        // Dependence fades unless it is renewed; a client stays a client until its regime falls.
        if (country.dependence) {
            for (const patronId of Object.keys(country.dependence)) {
                if (country.patron === patronId) continue;
                country.dependence[patronId] = Math.max(0, country.dependence[patronId] - seasonalAmount(4));
            }
        }
        // Clients drift toward the ideology of their patron.
        if (country.patron && world.countries[country.patron]) shiftPolitics(world, country.id, world.countries[country.patron].regime, seasonalAmount(0.01));
    }
    for (const corporation of Object.values(world.corporations)) {
        if (!corporation.influence) continue;
        // A lost hold cannot be bought back for CAPTURE_LOCK_SEASONS seasons.
        for (const countryId of Object.keys(corporation.captureLocks || {})) {
            const captureLock = corporation.captureLocks[countryId];
            captureLock.seasonsLeft--;
            if (captureLock.seasonsLeft <= 0) delete corporation.captureLocks[countryId];
        }
        for (const countryId of Object.keys(corporation.influence)) {
            const country = world.countries[countryId];
            const wasCaptured = corporation.influence[countryId] >= CAPTURE_INFLUENCE;
            const decayPerYear = country ? influenceDecayPerYearOf(corporation, country, wasCaptured) : INFLUENCE_DECAY_PER_YEAR;
            corporation.influence[countryId] = corporation.bannedIn[countryId] ? 0 : Math.max(0, corporation.influence[countryId] - seasonalAmount(decayPerYear));
            // A captured government legislates for its owner.
            if (wasCaptured && country) {
                changeCountryParameterQuietly(country, 'aiPolicy', seasonalAmount(0.04), -1, 1);
                if (corporation.influence[countryId] < CAPTURE_INFLUENCE) {
                    corporation.captureLocks = corporation.captureLocks || {};
                    corporation.captureLocks[countryId] = { seasonsLeft: CAPTURE_LOCK_SEASONS, ceiling: CAPTURE_INFLUENCE - 1 };
                    addLogEntry(world, { kind: 'diplomacy', actorId: corporation.id, targetId: countryId, importance: captureNewsImportanceOf(world, corporation.id, countryId), text: 'HOLD LOST: ' + displayName(world, corporation.id) + ' loses its hold on the government of ' + displayName(world, countryId) });
                }
            }
        }
    }
    world.stats.peaceSeasons = world.wars.length ? 0 : (world.stats.peaceSeasons || 0) + 1;
}

function changeCountryParameterQuietly(country, parameterName, amount, minimum, maximum) {
    country[parameterName] = clamp(country[parameterName] + amount, minimum, maximum);
}

// ── Public turn API ─────────────────────────────────────────────────────────

// Call once after createWorld (and after setting world.player).
export function initializeWorld(world, gameData) {
    updateGlobals(world);
    ensureHistory(world);
    captureVictoryBaseline(world);
    // The numbers a cause is measured against are taken at the end of the first season, after the economy has run
    // once (recordCauseSeason).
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
// The player's rivals move twice a year: their budget is the same, but they are never far away.
export function actsThisSeason(world, actorId) {
    const actingSeason = actingSeasonOf(world, actorId);
    if (actingSeason === world.season) return true;
    if (!isRivalOfPlayer(world, actorId)) return false;
    // A rival moves twice a year.
    return (actingSeason + TURNS_PER_YEAR / 2) % TURNS_PER_YEAR === world.season;
}

// One news line for what the player's rivals did this season, so the competition is seen and not only felt.
function reportRivalMoves(world, resolvedTurn) {
    if (!world.player) return;
    const rivalIds = rivalsOf(world, world.player.id);
    const movesByRival = {};
    for (let index = world.stats.actions.length - 1; index >= 0; index--) {
        const record = world.stats.actions[index];
        if (record.turn !== resolvedTurn) break;
        if (!rivalIds.includes(record.actorId) || !record.success) continue;
        // Only what a rival does abroad is news; its housekeeping is its own affair.
        if (typeof record.targetId !== 'string' || record.targetId === record.actorId) continue;
        (movesByRival[record.actorId] = movesByRival[record.actorId] || []).push(record.actionId.replace(/_/g, ' ') + ' → ' + displayName(world, record.targetId));
    }
    for (const rivalId of Object.keys(movesByRival)) {
        addLogEntry(world, { kind: 'rival', actorId: rivalId, targetId: world.player.id, importance: 1, text: 'RIVAL MOVES: ' + displayName(world, rivalId) + ' — ' + movesByRival[rivalId].slice(0, 4).join(', ') });
    }
}

// NPCs act, then the world advances one season. The player must act before calling this.
export function endTurn(world, gameData, options) {
    const settings = options || {};
    if (world.status !== 'running') return world;
    const playerId = world.player ? world.player.id : null;
    const stateBefore = playerId ? captureState(world) : null;
    const objectiveBefore = playerId ? evaluateObjective(world, playerId) : null;
    const resolvedSeason = seasonLabel(world);
    const resolvedTurn = world.turn;
    // The numbers of the player's cause as the season begins, for the report of how the season moved them.
    const causeNumbersBefore = causeNumbersBeforeSeasonOf(world);
    // Questions the player left unanswered take their default.
    expireDecisions(world);

    const actorIds = shuffleInPlace(world, listActors(world).map(function (actor) { return actor.id; }));
    for (const actorId of actorIds) {
        if (world.status !== 'running') break;
        if (isPlayer(world, actorId)) continue;
        if (!actsThisSeason(world, actorId)) continue;
        if (world.countries[actorId] && world.countries[actorId].machineRule) continue;   // machine states follow their own rules (machines.js)
        playTurnForActor(world, actorId, 'npc');
    }
    // The player's role can end during the moves of the others (a coup, a revolution): the season stops here, and the
    // market shares those moves added are still kept within the whole.
    if (world.status !== 'running') {
        keepCountryTotalsWithinBounds(world);
        return world;
    }
    reportRivalMoves(world, resolvedTurn);

    updateResearch(world);
    // The climate capital compares each country against: the average of the world, weighted by the size of each economy.
    let weightedClimateTotal = 0;
    let worldGdpTotal = 0;
    for (const country of listCountries(world)) { weightedClimateTotal += businessClimateOf(country) * country.gdp; worldGdpTotal += country.gdp; }
    world.globals.worldBusinessClimate = weightedClimateTotal / Math.max(1, worldGdpTotal);
    updateWorldAiUse(world);
    for (const country of listCountries(world)) updateCountryEconomyAndSociety(world, country);
    updateIdeologies(world);
    updateRegimes(world);
    if (world.status === 'running') updateWars(world);
    if (world.status === 'running') updateConflict(world);
    if (world.status === 'running') updateMachines(world);
    updateDependenceAndInfluence(world);
    updateInnerPolitics(world);
    updateArrangements(world);
    updateGlobals(world);
    if (world.status === 'running') rollEvents(world, gameData.events);
    // The course of the world is read from its state: events of the Upheaval, forks, and the Ruin if it has come.
    updateHistory(world);
    if (world.status === 'running' && world.history.ruinTurn) concludeWorld(world, 'ruin');

    world.turn++;
    world.season++;
    if (world.season >= TURNS_PER_YEAR) { world.season = 0; world.year++; }
    updatePopulation(world, gameData);
    payIncome(world);
    announceThresholdWithoutPlayer(world);
    raiseSeasonDecisions(world, resolvedTurn);
    // What the season did to the player: changes, milestones, objective.
    if (playerId) {
        const milestones = world.status === 'running' ? updateMilestones(world, playerId) : [];
        const completedFocuses = world.status === 'running' ? advanceFocus(world, playerId) : [];
        const objectiveAfter = evaluateObjective(world, playerId);
        world.turnReport = {
            turn: resolvedTurn, season: resolvedSeason,
            changes: changesAboutPlayer(world, diffStates(world, stateBefore, captureState(world))),
            income: incomeOf(world, playerId),
            milestones: milestones,
            completedFocusIds: completedFocuses.map(function (focus) { return focus.id; }),
            objectiveProgressBefore: objectiveBefore ? objectiveBefore.progress : 0,
            objectiveProgressAfter: objectiveAfter ? objectiveAfter.progress : 0,
        };
        if (world.status === 'running') checkVictory(world);
    }
    keepCountryTotalsWithinBounds(world);
    recordHistory(world);
    if (world.status === 'running' && world.turn > world.maxTurns) {
        addLogEntry(world, { kind: 'ending', importance: 3, text: 'The year ' + world.year + ' arrives. What the world has become, it now is.' });
        concludeWorld(world, 'time');
    }
    // Machine states that have come to hold the world end it in their own finale.
    if (world.status === 'ended' && world.endReason === 'machine_dominion' && !world.finale) concludeWorld(world, 'machine_dominion');
    // The player's cause: the start numbers after the first season, the numbers the season began with, its warning.
    recordCauseSeason(world, causeNumbersBefore, resolvedTurn);
    if (settings.onTurnEnd) settings.onTurnEnd(world);
    return world;
}

// The player's role is gone (its government fell, it was scattered, its country passed to machines) and the player
// chooses to see how the world ends: the world goes on, every actor played by the computer.
export function continueWithoutPlayer(world) {
    if (!world.player || world.finale) return false;
    world.formerPlayer = { id: world.player.id, type: world.player.type, ideology: world.player.ideology, endReason: world.endReason, year: world.year, turn: world.turn };
    const actor = getActor(world, world.player.id);
    if (actor && actor.ousted) actor.ousted = false;
    world.player = null;
    world.decisions = [];
    world.status = 'running';
    world.endReason = null;
    return true;
}

export { POLITICAL_IDEOLOGIES };
