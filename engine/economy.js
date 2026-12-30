// What AI does to an economy, and what refusing it costs:
//   compute           — the chips a country can get; war in the chip strait, embargo and export controls cut it
//   growth from AI    — every year, in proportion to how much of the economy runs on AI and how capable that AI is, capped by compute
//   trade             — a country that falls behind its partners loses income in proportion to how much it lives on trade
//   self-sufficiency  — a standing policy: a full-spectrum economy, inefficient for years, that no longer depends on trade
//   alienation        — people who are no longer needed, in a country its machines run; it weakens the will to keep human government
// Pure rules on the world object; no DOM.
import { listCountries, clamp, seasonalAmount, seasonalChance, turnsInYears, TURNS_PER_YEAR, addLogEntry, displayName, lastingFactorOf } from './world.js';
import { capabilityPresentIn } from './capability.js';

// Share of the world's advanced chips made in each country.
export const CHIP_MAKERS = { TWN: 0.55, KOR: 0.17, USA: 0.12, CHN: 0.08, JPN: 0.05, EU: 0.03 };
const CHIP_OUTPUT_SHARE_AT_WAR = 0.3;          // what a chip maker still produces while it fights a war on its own soil
const HOME_SUPPLY_FACTOR = 2;                  // a maker serves itself first: its own output counts this many times at home
const LOWEST_COMPUTE_ACCESS = 0.15;
export const ORDINARY_GROWTH_PER_YEAR = 0.015;        // what every economy gains in a year without AI: ordinary progress
const AI_GROWTH_PER_YEAR_AT_FULL_USE = 0.09;   // growth of an economy that runs entirely on self-improving AI with all the compute it wants
// AI transforms an economy once; it is not a growth rate that lasts for ever. It can make an economy at most this many
// times as productive as it would be without it, and its growth fades as the economy comes near that (gently at first:
// see aiHeadroomOf).
export const AI_PRODUCTIVITY_CEILING = 10;
const TRADE_RESPONSE = 1.5;                    // share of trade income lost per whole point of AI use behind the world
const TRADE_LOSS_LIMIT = 0.6;
const TRADE_GAIN_LIMIT = 0.4;
const SELF_SUFFICIENCY_YEARS = 12;             // years until a full-spectrum economy is built
const SELF_SUFFICIENCY_FIRST_FLOOR_LOSS = 0.04; // efficiency every economy loses at first by making at home what it bought abroad
const SELF_SUFFICIENCY_FIRST_LOSS = 0.6;       // and more per point of trade dependence: the more it traded, the more it must rebuild
const SELF_SUFFICIENCY_LASTING_FLOOR_LOSS = 0.015; // what remains lost for good
const SELF_SUFFICIENCY_LASTING_LOSS = 0.15;    // and more per point of trade dependence
const SELF_SUFFICIENCY_TRADE_SHARE_LEFT = 0.4; // share of its former trade dependence a self-sufficient country keeps: blunted, not immune
const SELF_SUFFICIENCY_EMBARGO_SHARE_LEFT = 0.5; // share of an embargo's bite it still feels once the economy is built
// Who can make everything at home: a large home market, an industry that can build anything, and chips of its own.
const SELF_SUFFICIENCY_LEAST_POPULATION = 100;             // millions
const SELF_SUFFICIENCY_LEAST_WORLD_GDP_SHARE = 0.03;
export const SELF_SUFFICIENCY_INDUSTRY_TECH_IDS = ['supply_chain_agi', 'robotic_foundation'];
export const SELF_SUFFICIENCY_CHIP_TECH_ID = 'advanced_semiconductor';
const ALIENATION_PACE_PER_YEAR = 0.08;

function isProducingChips(world, country) {
    if (country.machineRule) return country.machineRule.disposition === 'guardian';
    return true;
}
function isMainBelligerent(world, countryId) {
    return world.wars.some(function (war) { return war.attacker === countryId || war.defender === countryId; });
}

// Share of the world's normal chip output that reaches the market this season (0…1).
export function worldChipSupplyOf(world) {
    let supply = 0;
    for (const makerId of Object.keys(CHIP_MAKERS)) {
        const maker = world.countries[makerId];
        if (!maker || !isProducingChips(world, maker)) continue;
        supply += CHIP_MAKERS[makerId] * (isMainBelligerent(world, makerId) ? CHIP_OUTPUT_SHARE_AT_WAR : 1);
    }
    return supply;
}

// The compute a country can get, as a share of what it wants, with the causes of any shortage:
// { access, causes: [{ label, factor }] }
export function computeAccessOf(world, country) {
    const causes = [];
    let access = worldChipSupplyOf(world);
    if (access < 0.999) causes.push({ label: 'chip makers are at war or lost', factor: access });
    const ownShare = CHIP_MAKERS[country.id] || 0;
    if (ownShare && isProducingChips(world, country)) {
        const ownOutput = ownShare * (isMainBelligerent(world, country.id) ? CHIP_OUTPUT_SHARE_AT_WAR : 1);
        access = Math.min(1, access + HOME_SUPPLY_FACTOR * ownOutput);
    }
    const exportControlFactor = 1 - 0.5 * clamp(country.researchPenalty || 0, 0, 0.6);
    if (exportControlFactor < 0.999) { access *= exportControlFactor; causes.push({ label: 'export controls', factor: exportControlFactor }); }
    let embargoWeight = 0;
    for (const war of world.wars) for (const embargo of (war.embargoes || {})[country.id] || []) embargoWeight += embargo.weight;
    if (embargoWeight > 0) { const embargoFactor = 1 - Math.min(0.5, embargoWeight) * embargoShareFeltBy(world, country); access *= embargoFactor; causes.push({ label: 'embargo', factor: embargoFactor }); }
    return { access: clamp(access, LOWEST_COMPUTE_ACCESS, 1), causes: causes };
}

// How much of the economy runs on AI, weighted by how capable that AI is (0…1).
export function aiUseOf(world, country) {
    return country.aiAdoption * capabilityPresentIn(world, country) / 100;
}

// The same for the world, weighted by the size of the economies. Kept on the world once a season.
export function updateWorldAiUse(world) {
    let weightedUse = 0;
    let worldGdp = 0;
    for (const country of listCountries(world)) { weightedUse += aiUseOf(world, country) * country.gdp; worldGdp += country.gdp; }
    world.globals.worldAiUse = worldGdp > 0 ? weightedUse / worldGdp : 0;
    world.globals.worldGdp = worldGdp;
}

export function isSelfSufficient(country) { return Boolean(country.selfSufficiencyTurn); }

// Why a country cannot set out to make everything itself, in words; null when it can.
// A small market cannot carry every industry; without an industry that can build anything, or without chips, it would only be poorer.
export function selfSufficiencyBlockerOf(world, country) {
    const worldGdp = world.globals.worldGdp || 1;
    const worldGdpShare = country.gdp / worldGdp;
    if (country.population < SELF_SUFFICIENCY_LEAST_POPULATION || worldGdpShare < SELF_SUFFICIENCY_LEAST_WORLD_GDP_SHARE) {
        return 'Needs a home market of at least ' + SELF_SUFFICIENCY_LEAST_POPULATION + ' million people and ' + Math.round(100 * SELF_SUFFICIENCY_LEAST_WORLD_GDP_SHARE)
            + '% of the world economy (you have ' + Math.round(country.population) + ' million and ' + (100 * worldGdpShare).toFixed(1) + '%)';
    }
    const hasIndustry = SELF_SUFFICIENCY_INDUSTRY_TECH_IDS.some(function (techId) { return country.techs.includes(techId); });
    if (!hasIndustry) return 'Needs an industry that can build anything: research Supply Chain Sovereignty or Robotic Foundation Models';
    const makesChips = Boolean(CHIP_MAKERS[country.id]) || country.techs.includes(SELF_SUFFICIENCY_CHIP_TECH_ID);
    if (!makesChips) return 'Needs chips of its own: a chip industry, or Advanced Semiconductor Design';
    return null;
}

// What closing costs in power points: a larger economy has more to rebuild.
export function selfSufficiencyCostOf(country) {
    return Math.round(40 + 20 * Math.sqrt(country.gdp / 1000));
}

// The share of an embargo's bite a country feels: all of it, down to SELF_SUFFICIENCY_EMBARGO_SHARE_LEFT once its economy is built.
export function embargoShareFeltBy(world, country) {
    if (!country) return 1;
    return 1 - (1 - SELF_SUFFICIENCY_EMBARGO_SHARE_LEFT) * selfSufficiencyProgressOf(world, country);
}

// How far the full-spectrum economy has been built: 0 at the decision, 1 after SELF_SUFFICIENCY_YEARS.
function selfSufficiencyProgressOf(world, country) {
    if (!isSelfSufficient(country)) return 0;
    return clamp((world.turn - country.selfSufficiencyTurn) / turnsInYears(SELF_SUFFICIENCY_YEARS), 0, 1);
}

// The share of its income a country earns in trade: small open economies most, continental and closed ones least.
export function tradeDependenceOf(world, country) {
    const worldGdp = world.globals.worldGdp || 1;
    const sizeShare = country.gdp / worldGdp;
    const openness = 0.4 + 0.6 * country.internetOpenness;
    const dependence = clamp((0.55 - 0.45 * Math.sqrt(sizeShare / 0.25)) * openness, 0.05, 0.55);
    return dependence * (1 - (1 - SELF_SUFFICIENCY_TRADE_SHARE_LEFT) * selfSufficiencyProgressOf(world, country));
}

export function startSelfSufficiency(world, country) {
    if (isSelfSufficient(country)) return false;
    country.selfSufficiencyTurn = world.turn;
    // The loss is counted on the dependence the country had when it closed.
    country.tradeDependenceAtClosing = tradeDependenceOf(world, { gdp: country.gdp, internetOpenness: country.internetOpenness });
    addLogEntry(world, { kind: 'economy', actorId: country.id, importance: 2, text: 'SELF-SUFFICIENCY: ' + displayName(world, country.id) + ' sets out to make everything itself. It will be poorer for years, and beholden to nobody' });
    return true;
}

export function endSelfSufficiency(world, country) {
    if (!isSelfSufficient(country)) return false;
    country.selfSufficiencyTurn = 0;
    addLogEntry(world, { kind: 'economy', actorId: country.id, importance: 2, text: displayName(world, country.id) + ' reopens its economy to the world' });
    return true;
}

// What the economy of a country gets from AI and from trade this season. Sets on the country:
//   computeAccess, aiGrowthPerYear, aiProductivityFactor, cumulativeGrowthFactor, tradeFactor, selfSufficiencyFactor, alienation
// and returns the three factors of its GDP.
// The share of its full growth that AI still brings an economy it has already made aiProductivityFactor times as
// productive: 1 at the start, 0.9 at twice, 0.5 at five times, 0 at AI_PRODUCTIVITY_CEILING.
export function aiHeadroomOf(aiProductivityFactor) {
    const shareOfCeilingReached = Math.log(Math.max(1, aiProductivityFactor)) / Math.log(AI_PRODUCTIVITY_CEILING);
    return clamp(1 - shareOfCeilingReached * shareOfCeilingReached, 0, 1);
}

export function updateEconomyOf(world, country) {
    const compute = computeAccessOf(world, country);
    country.computeAccess = compute.access;
    const aiUse = aiUseOf(world, country);

    // Growth from AI, every year.
    // A game saved before the two were kept apart counts all its growth so far as growth from AI.
    if (country.aiProductivityFactor === undefined) country.aiProductivityFactor = country.cumulativeGrowthFactor || 1;
    if (country.ordinaryGrowthFactor === undefined) country.ordinaryGrowthFactor = (country.cumulativeGrowthFactor || 1) / country.aiProductivityFactor;
    country.aiGrowthPerYear = country.machineRule ? 0
        : AI_GROWTH_PER_YEAR_AT_FULL_USE * aiUse * compute.access * lastingFactorOf(country, 'aiGrowth') * aiHeadroomOf(country.aiProductivityFactor);
    country.aiProductivityFactor *= 1 + seasonalAmount(country.aiGrowthPerYear);
    country.ordinaryGrowthFactor *= 1 + seasonalAmount(ORDINARY_GROWTH_PER_YEAR);
    country.cumulativeGrowthFactor = country.ordinaryGrowthFactor * country.aiProductivityFactor;

    // Trade: income moves with how the country's use of AI compares with the world's, measured from where it began.
    const worldAiUse = world.globals.worldAiUse === undefined ? aiUse : world.globals.worldAiUse;
    const aiUseGap = aiUse - worldAiUse;
    if (country.aiUseGapAtStart === undefined) country.aiUseGapAtStart = aiUseGap;
    const tradeDependence = tradeDependenceOf(world, country);
    country.tradeDependence = tradeDependence;
    const tradeTarget = 1 + tradeDependence * clamp(TRADE_RESPONSE * (aiUseGap - country.aiUseGapAtStart), -TRADE_LOSS_LIMIT, TRADE_GAIN_LIMIT);
    country.tradeFactor = (country.tradeFactor || 1) + seasonalChance(0.25) * (tradeTarget - (country.tradeFactor || 1));

    // Self-sufficiency: everything made at home, badly at first.
    const progress = selfSufficiencyProgressOf(world, country);
    const dependenceAtClosing = country.tradeDependenceAtClosing || 0;
    const firstLoss = SELF_SUFFICIENCY_FIRST_FLOOR_LOSS + SELF_SUFFICIENCY_FIRST_LOSS * dependenceAtClosing;
    const lastingLoss = SELF_SUFFICIENCY_LASTING_FLOOR_LOSS + SELF_SUFFICIENCY_LASTING_LOSS * dependenceAtClosing;
    const efficiencyLoss = isSelfSufficient(country) ? firstLoss * (1 - progress) + lastingLoss * progress : 0;
    country.selfSufficiencyFactor = (country.selfSufficiencyFactor || 1) + seasonalChance(0.5) * (1 - efficiencyLoss - (country.selfSufficiencyFactor || 1));

    // A computer-played government that restricts AI and is losing its trade closes its economy; one that embraces AI again reopens it.
    const isPlayer = Boolean(world.player && world.player.id === country.id);
    if (!isPlayer && !country.machineRule) {
        if (!isSelfSufficient(country) && country.aiPolicy <= -0.3 && country.tradeFactor < 0.93 && !selfSufficiencyBlockerOf(world, country)) startSelfSufficiency(world, country);
        else if (isSelfSufficient(country) && country.aiPolicy >= 0.2 && progress < 1) endSelfSufficiency(world, country);
    }

    updateAlienationOf(world, country, aiUse);
    return { cumulativeGrowthFactor: country.cumulativeGrowthFactor, tradeFactor: country.tradeFactor, selfSufficiencyFactor: country.selfSufficiencyFactor };
}

// The causes of alienation in a country, in points of the level it tends to: [{ label, points }], and what holds it down.
export function alienationCausesOf(world, country, aiUseNow) {
    const aiUse = aiUseNow === undefined ? aiUseOf(world, country) : aiUseNow;
    const causes = [
        { label: 'the country runs on machines', points: 60 * aiUse },
        { label: 'people paid to do nothing', points: 150 * Math.max(0, country.unemployment - 0.04) * (0.4 + country.welfare) },
        { label: 'tradition lost', points: 30 * (1 - country.tradition / 100) },
    ];
    const holdFactor = 1 - 0.4 * country.tradition / 100;
    return { causes: causes, holdFactor: holdFactor };
}

function updateAlienationOf(world, country, aiUse) {
    if (country.alienation === undefined) country.alienation = 0;
    if (country.machineRule) return;
    const alienation = alienationCausesOf(world, country, aiUse);
    const pressure = alienation.causes.reduce(function (sum, cause) { return sum + cause.points; }, 0);
    const target = clamp(pressure * alienation.holdFactor * lastingFactorOf(country, 'alienation'), 0, 100);
    // The first reading is where the country already stands.
    if (country.alienationIsMeasured === undefined) { country.alienation = target; country.alienationIsMeasured = true; }
    country.alienation = clamp(country.alienation + seasonalChance(ALIENATION_PACE_PER_YEAR) * (target - country.alienation), 0, 100);
}
