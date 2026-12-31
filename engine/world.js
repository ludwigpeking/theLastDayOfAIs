// World state: creation, accessors and bounded parameter changes.
// The world is a plain JSON-serializable object — save it with JSON.stringify, load with JSON.parse.
import { COUNTRY_PARAMETER_BOUNDS, WORLD_PARAMETER_BOUNDS, POLITICAL_IDEOLOGIES, FOLLOWER_GROUPS } from './schema.js';
import { TECH_BY_ID } from './techMechanics.js';

// One turn is one season. The game starts in the winter of 2027, the first season after the real past.
export const START_YEAR = 2027;
export const TURNS_PER_YEAR = 4;
export const SEASON_NAMES = ['Winter', 'Spring', 'Summer', 'Autumn'];
// No last season: the world ends only in a settlement (history.js). Tests pass maxTurns to stop it earlier.
export const DEFAULT_MAX_TURNS = 0;

// The model was tuned with one turn a year. These convert its yearly rates to one season.
// A chance per year, or the share of a gap closed per year → the same per season.
export function seasonalChance(annualChance) {
    return 1 - Math.pow(1 - clamp(annualChance, 0, 1), 1 / TURNS_PER_YEAR);
}
// An amount added per year → the amount per season.
export function seasonalAmount(annualAmount) {
    return annualAmount / TURNS_PER_YEAR;
}
// A factor applied once per year → the factor per season.
export function seasonalFactor(annualFactor) {
    return Math.pow(Math.max(0, annualFactor), 1 / TURNS_PER_YEAR);
}
// A duration in years → turns.
export function turnsInYears(years) {
    return Math.round(years * TURNS_PER_YEAR);
}
// The calendar date of the current turn as a fractional year: 2031.5 is the summer of 2031.
export function calendarDate(world) {
    return world.year + world.season / TURNS_PER_YEAR;
}
export function seasonLabel(world) {
    return SEASON_NAMES[world.season] + ' ' + world.year;
}
// Each actor that the computer plays acts once a year, in its own season, with a year of power points.
export function actingSeasonOf(world, actorId) {
    let hash = 0;
    for (let index = 0; index < actorId.length; index++) hash = (hash * 31 + actorId.charCodeAt(index)) >>> 0;
    return hash % TURNS_PER_YEAR;
}

// What the completed focuses of an actor have left behind as a lasting factor (see focuses.js), or 1.
// factorName: 'research' | 'takeoverRisk' | 'aiGrowth' | 'alienation' | 'riskCarried'
export function lastingFactorOf(actor, factorName) {
    const factors = actor && actor.focus && actor.focus.modifiers ? actor.focus.modifiers.lastingFactors : null;
    return factors && factors[factorName] !== undefined ? factors[factorName] : 1;
}

export function clamp(value, minimum, maximum) {
    if (Number.isNaN(value)) return minimum;
    return Math.min(maximum, Math.max(minimum, value));
}

// Productivity index of a country; GDP scales with productivity relative to the start.
export function computeProductivity(country) {
    const infrastructureFactor = Math.pow(country.infrastructure / 100, 0.6);
    const literacyFactor = Math.pow(country.literacy, 1.5);
    const opennessFactor = 0.6 + 0.4 * country.internetOpenness;
    const automationFactor = 1 + 0.8 * country.aiAdoption;
    const unrestFactor = 1 - 0.4 * country.unrest / 100;
    return infrastructureFactor * literacyFactor * opennessFactor * automationFactor * unrestFactor;
}

export function createWorld(gameData, options) {
    const settings = options || {};
    const world = {
        version: 2,
        turn: 1,
        year: START_YEAR,
        season: 0,
        maxTurns: settings.maxTurns || DEFAULT_MAX_TURNS,
        randomState: (settings.seed === undefined ? Date.now() : settings.seed) >>> 0,
        status: 'running',
        ending: null,
        endReason: null,
        player: null,
        countries: {},
        corporations: {},
        nonStateActors: {},
        softPower: JSON.parse(JSON.stringify(gameData.softPower)),
        wars: [],
        globals: { agiProgress: 0, aiRisk: 10, globalTension: 30, marketShock: 1, treatyLevel: 0, treatyMembers: {} },
        eventCooldowns: {},
        log: [],
        stats: { regimeChanges: [], eventsFired: [], actions: [], history: [], revolutions: 0, coups: 0, peaceSeasons: 0 },
        victoryBaseline: null,
        turnReport: null,
        baselines: {},
        nextWarId: 1,
    };

    for (const source of gameData.countries) {
        const country = {
            id: source.id, name: source.name, flag: source.flag, type: source.type,
            regime: source.regime, bloc: source.bloc,
            population: source.population, populationBase: source.population,
            gdp: source.gdp, gdpBase: source.gdp, gdpGrowth: 0, economicShock: 1,
            infrastructure: source.infrastructure, literacy: source.literacy, internetOpenness: source.internetOpenness,
            aiAdoption: source.aiAdoption, aiPolicy: source.aiPolicy, welfare: source.welfare, surveillance: source.surveillance,
            unemployment: source.unemployment, naturalUnemployment: source.unemployment, displacedPool: 0,
            inequality: source.inequality, tradition: source.tradition, traditionChange: 0,
            stateSector: source.stateSector === undefined ? DEFAULT_STATE_SECTOR_BY_REGIME[source.regime] : source.stateSector,
            legitimacy: source.legitimacy, unrest: source.unrest,
            military: source.military, warExhaustion: 0,
            politics: Object.assign({}, gameData.politicalShares[source.id]),
            followers: Object.assign({}, gameData.followerShares[source.id]),
            techs: (gameData.initialTechs.countries[source.id] || []).filter(function (techId) { return TECH_BY_ID[techId]; }),
            research: { techId: null, progress: 0 },
            powerPoints: 0, income: 0, standingCost: 0,
            sanctions: {},
            policyChangesThisTurn: 0,
            ousted: false,
            patron: null, dependence: {}, warsWon: 0,
            doctrine: null, milestones: {}, incomeBonus: 0,
        };
        if (country.regime === 'democracy' || country.regime === 'alib') ensurePlurality(country, country.regime, 0.08);
        country.productivityBase = computeProductivity(country);
        world.countries[country.id] = country;
    }

    for (const source of gameData.corporations) {
        world.corporations[source.id] = {
            id: source.id, name: source.name, icon: source.icon, sector: source.sector,
            home: source.home, researchIntensity: source.researchIntensity, aggression: source.aggression,
            shares: Object.assign({}, source.shares),
            bannedIn: {}, influence: {},
            techs: (gameData.initialTechs.corporations[source.id] || []).filter(function (techId) { return TECH_BY_ID[techId]; }),
            research: { techId: null, progress: 0 },
            powerPoints: 0, income: 0, privateArmy: 0,
            doctrine: null, milestones: {}, incomeBonus: 0,
        };
    }

    for (const source of gameData.nonStateActors) {
        world.nonStateActors[source.id] = Object.assign({}, source, {
            techs: (gameData.initialTechs.nonStateActors[source.id] || []).filter(function (techId) { return TECH_BY_ID[techId]; }),
            research: { techId: null, progress: 0 },
            powerPoints: 0, income: 0, bannedIn: {},
            doctrine: null, milestones: {}, incomeBonus: 0, programStage: 0,
        });
    }

    for (const warSource of gameData.initialWars) {
        world.wars.push({
            id: world.nextWarId++,
            attacker: warSource.attacker, defender: warSource.defender,
            attackerSupporters: warSource.attackerSupporters.slice(), defenderSupporters: warSource.defenderSupporters.slice(),
            attackerMorale: warSource.attackerMorale, defenderMorale: warSource.defenderMorale,
            startTurn: 1 - turnsInYears(START_YEAR - warSource.startYear),
            // A war already years old has front lines (the share of each theatre its attacker holds); a new one starts at 50.
            fronts: warSource.fronts ? Object.assign({}, warSource.fronts) : undefined,
        });
    }

    if (settings.playerId) {
        world.player = { id: settings.playerId, type: actorTypeOf(world, settings.playerId) };
    }
    return world;
}

// The given ideology gets at least `margin` more support than any other (shares stay normalized).
// ── Business climate: how a state treats private enterprise (0 hostile – 1 open) ──
// The anarcho-liberal state lives by it: no tariffs, low taxes, light rules. An elected government answers to
// voters, and when they are angry or unequal it turns on business (populism). An autocracy keeps business on a
// leash and crowds it out with state firms; a totalitarian state has hardly any left.
export const BUSINESS_CLIMATE_BY_REGIME = { alib: 0.85, democracy: 0.62, authoritarian: 0.5, totalitarian: 0.2 };
// 0–1: how hard the voters of a democracy push their government against business.
export function populistPressureOf(country) {
    if (country.regime !== 'democracy') return 0;
    return clamp((country.unrest - 25) / 50 + 1.5 * (country.inequality - 0.35) + 2 * Math.max(0, country.unemployment - 0.06), 0, 1);
}
export function businessClimateOf(country) {
    const taxBurden = 0.35 * (country.welfare - 0.2);
    const crowdingOut = 0.5 * Math.max(0, stateSectorOf(country) - 0.1);
    const disorder = 0.15 * Math.max(0, country.unrest - 40) / 60;
    const sanctionCount = Object.keys(country.sanctions || {}).length;
    return clamp(BUSINESS_CLIMATE_BY_REGIME[country.regime] + 0.12 * country.aiPolicy + 0.1 * (country.internetOpenness - 0.5)
        - taxBurden - crowdingOut - 0.25 * populistPressureOf(country) - disorder - 0.04 * sanctionCount, 0.05, 1);
}

// Share of the economy in state-owned enterprises (0–1). Countries or old saves without a figure fall back on their regime.
export const DEFAULT_STATE_SECTOR_BY_REGIME = { democracy: 0.08, alib: 0.05, authoritarian: 0.3, totalitarian: 0.8 };
export function stateSectorOf(country) {
    return country.stateSector === undefined ? DEFAULT_STATE_SECTOR_BY_REGIME[country.regime] : country.stateSector;
}

// Deaths outside the demographic projection (war, famine, machines): the population keeps the remaining fraction.
export function losePopulation(country, remainingFraction) {
    country.population *= remainingFraction;
    if (country.populationBase > 0) country.populationBase *= remainingFraction;
}

export function ensurePlurality(country, ideology, margin) {
    let largestOther = 0;
    for (const other of POLITICAL_IDEOLOGIES) if (other !== ideology) largestOther = Math.max(largestOther, country.politics[other]);
    const needed = largestOther + margin - country.politics[ideology];
    if (needed <= 0) return;
    country.politics[ideology] += needed;
    normalizePolitics(country);
    ensurePlurality(country, ideology, margin);
}

// ── Accessors ───────────────────────────────────────────────────────────────

export function actorTypeOf(world, actorId) {
    if (world.countries[actorId]) return 'state';
    if (world.corporations[actorId]) return 'corporation';
    if (world.nonStateActors[actorId]) return 'nsa';
    return null;
}

export function getActor(world, actorId) {
    return world.countries[actorId] || world.corporations[actorId] || world.nonStateActors[actorId] || null;
}

// No country is added or removed after a world is made, so its list of countries is built once, on first use.
// It is kept outside the world (a world loaded from a save is a new object and builds its own) and it is frozen:
// a caller that wants the countries in another order sorts a copy.
const countryListByCountryTable = new WeakMap();
export function listCountries(world) {
    let countries = countryListByCountryTable.get(world.countries);
    if (!countries) {
        countries = Object.freeze(Object.values(world.countries));
        countryListByCountryTable.set(world.countries, countries);
    }
    return countries;
}

// Corporations and movements, like countries, are never added or removed after a world is made.
const actorListByActorTable = new WeakMap();
function cachedListOf(actorTable) {
    let actors = actorListByActorTable.get(actorTable);
    if (!actors) {
        actors = Object.freeze(Object.values(actorTable));
        actorListByActorTable.set(actorTable, actors);
    }
    return actors;
}
export function listActors(world) {
    return listCountries(world).concat(cachedListOf(world.corporations), cachedListOf(world.nonStateActors));
}

export function isPlayer(world, actorId) {
    return Boolean(world.player && world.player.id === actorId);
}

export function displayName(world, actorId) {
    const country = world.countries[actorId];
    if (country) return country.flag + ' ' + country.name;
    const actor = world.corporations[actorId] || world.nonStateActors[actorId];
    if (actor) return actor.icon + ' ' + actor.name;
    return actorId;
}

// Corporations operating in a country (share ≥ 1% and not banned there).
export function corporationsPresentIn(world, countryId) {
    return cachedListOf(world.corporations).filter(function (corporation) {
        return (corporation.shares[countryId] || 0) >= 1 && !corporation.bannedIn[countryId];
    });
}

// Techs present in a country: its own plus those of corporations operating there.
export function presentTechsOf(world, countryId) {
    const country = world.countries[countryId];
    const present = new Set(country.techs);
    for (const corporation of corporationsPresentIn(world, countryId)) {
        for (const techId of corporation.techs) present.add(techId);
    }
    return present;
}

export function isAtWar(world, countryId) {
    return world.wars.some(function (war) {
        return war.attacker === countryId || war.defender === countryId;
    });
}

export function warsOf(world, countryId) {
    return world.wars.filter(function (war) {
        return war.attacker === countryId || war.defender === countryId
            || war.attackerSupporters.includes(countryId) || war.defenderSupporters.includes(countryId);
    });
}

// While an actor only weighs its options nothing in the world changes, so each corporation's footprint is summed once
// and reused until the weighing ends. Keyed by the world object, so a copy made to try an action out is summed afresh.
let heldFootprints = null;
export function whileFootprintsAreHeld(world, readWorld) {
    if (heldFootprints && heldFootprints.world === world) return readWorld();
    const outerFootprints = heldFootprints;
    heldFootprints = { world: world, footprintByCorporationId: {} };
    try {
        return readWorld();
    } finally {
        heldFootprints = outerFootprints;
    }
}

// Corporation footprint in $B: Σ market share × GDP.
export function corporationFootprint(world, corporation) {
    if (heldFootprints && heldFootprints.world === world) {
        const heldFootprint = heldFootprints.footprintByCorporationId[corporation.id];
        if (heldFootprint !== undefined) return heldFootprint;
        return (heldFootprints.footprintByCorporationId[corporation.id] = summedCorporationFootprint(world, corporation));
    }
    return summedCorporationFootprint(world, corporation);
}
function summedCorporationFootprint(world, corporation) {
    let footprint = 0;
    const shares = corporation.shares;
    for (const countryId in shares) {
        const country = world.countries[countryId];
        if (!country || corporation.bannedIn[countryId]) continue;
        footprint += shares[countryId] / 100 * country.gdp;
    }
    return footprint;
}

// Non-state actor "follower economy": Σ followers × GDP × 2%.
export function followerEconomy(world, nonStateActor) {
    let economy = 0;
    for (const country of listCountries(world)) {
        if (nonStateActor.bannedIn[country.id]) continue;
        economy += (country.followers[nonStateActor.id] || 0) * country.gdp * 0.02;
    }
    return economy;
}

// Followers of a non-state actor worldwide, in millions of people.
export function globalFollowers(world, nonStateId) {
    let followers = 0;
    for (const country of listCountries(world)) followers += (country.followers[nonStateId] || 0) * country.population;
    return followers;
}

// ── Bounded changes ─────────────────────────────────────────────────────────

export function changeCountryParameter(world, countryId, parameterName, change) {
    const country = world.countries[countryId];
    if (!country) return 0;
    if (parameterName === 'gdp') {
        // GDP is derived each turn; a GDP effect becomes an economic shock that fades over time.
        const factor = typeof change.multiply === 'number' ? change.multiply : 1;
        country.economicShock = clamp(country.economicShock * factor, 0.5, 1.3);
        country.gdp = country.gdp * factor;
        return factor - 1;
    }
    const bounds = COUNTRY_PARAMETER_BOUNDS[parameterName];
    if (!bounds) return 0;
    const before = country[parameterName];
    let after = before;
    if (typeof change.multiply === 'number') after = after * change.multiply;
    if (typeof change.add === 'number') after = after + diminishedAddition(country, parameterName, change.add);
    after = clamp(after, bounds.minimum, bounds.maximum);
    country[parameterName] = after;
    if (parameterName === 'unemployment') {
        // Unemployment above the natural rate is the displaced pool.
        country.displacedPool = Math.max(0, after - country.naturalUnemployment);
    }
    if (parameterName === 'aiAdoption' && after > before) {
        // Every step of automation — whatever caused it — displaces workers and concentrates wealth.
        country.displacedPool += 0.5 * (after - before);
        country.unemployment = clamp(country.naturalUnemployment + country.displacedPool, 0.01, 0.6);
        country.inequality = clamp(country.inequality + 0.4 * (after - before) * (1 - country.welfare), 0.15, 0.85);
    }
    return after - before;
}

// ── Corporate influence over a government ──
// Large economies are harder to buy: the same effort moves the government of a large country less,
// and its institutions shed bought influence faster.
const INFLUENCE_SIZE_FACTOR_MAXIMUM = 1.2;
export function influenceSizeFactorOf(country) {
    return clamp(1.9 - 0.36 * Math.log10(Math.max(10, country.gdp)), 0.25, INFLUENCE_SIZE_FACTOR_MAXIMUM);
}
// Diminishing returns: the more of a government a corporation already holds, the less each further effort adds.
// Every source of influence (actions and decisions alike) goes through here, so rotating between them does not escape it.
// A corporation that lost its hold on a government cannot buy it back at once: while the lock lasts, influence there
// stops just under the capture level (corporation.captureLocks[countryId] = { seasonsLeft, ceiling }).
export function addCorporateInfluence(corporation, country, rawPoints, corporationFactor) {
    corporation.influence = corporation.influence || {};
    const before = corporation.influence[country.id] || 0;
    const headroomFactor = rawPoints > 0 ? clamp(1 - before / 100, 0, 1) : 1;
    let after = clamp(before + rawPoints * (corporationFactor || 1) * influenceSizeFactorOf(country) * headroomFactor, 0, 100);
    const captureLock = (corporation.captureLocks || {})[country.id];
    if (rawPoints > 0 && captureLock && captureLock.seasonsLeft > 0) after = Math.max(before, Math.min(after, captureLock.ceiling));
    corporation.influence[country.id] = after;
    return { before: before, after: after };
}

// How loud the capture of a government, or the loss of the hold on it, is told: a great power is news for the
// world; a lesser state only when the player is the corporation, or the country, or its home.
export function captureNewsImportanceOf(world, corporationId, countryId) {
    const country = world.countries[countryId];
    if (country && country.type === 'major') return 3;
    if (!world.player) return 1;
    const playerActor = getActor(world, world.player.id);
    const playerHomeId = playerActor && playerActor.home ? playerActor.home : world.player.id;
    return world.player.id === corporationId || world.player.id === countryId || playerHomeId === countryId ? 3 : 1;
}

// The weight of the company against the country: one success adds more the larger the corporation is against the
// government it works on (the cost by size turned round). Its weight is its footprint (market share × GDP in every
// country) against the GDP of the target. Above INFLUENCE_WEIGHT_WITHOUT_GAIN the gain grows with the square root of
// the weight, up to INFLUENCE_GAIN_FACTOR_MAXIMUM times the listed amount. It only makes up for the size of the
// target: together with the size factor it never exceeds what the smallest states give anyway, so a little haven is
// no cheaper to buy than before.
const INFLUENCE_WEIGHT_WITHOUT_GAIN = 0.002;
const INFLUENCE_GAIN_PER_ROOT_OF_WEIGHT = 10;
const INFLUENCE_GAIN_FACTOR_MAXIMUM = 2.5;
export function influenceGainFactorOf(world, corporation, country) {
    const weight = corporationFootprint(world, corporation) / Math.max(1, country.gdp);
    const gainFactor = 1 + INFLUENCE_GAIN_PER_ROOT_OF_WEIGHT * (Math.sqrt(weight) - Math.sqrt(INFLUENCE_WEIGHT_WITHOUT_GAIN));
    const sizeMakeUpMaximum = Math.max(1, INFLUENCE_SIZE_FACTOR_MAXIMUM / influenceSizeFactorOf(country));
    return clamp(gainFactor, 1, Math.min(INFLUENCE_GAIN_FACTOR_MAXIMUM, sizeMakeUpMaximum));
}

// Bought influence fades without upkeep, fastest in the largest states. It fades more slowly where the corporation
// does business (its market share there: at MARKET_SHARE_HALVING_DECAY percent, half as fast), and a government it
// holds forgets it at half the rate again.
export const INFLUENCE_DECAY_PER_YEAR = 6;
const MARKET_SHARE_HALVING_DECAY = 4;
const HELD_GOVERNMENT_DECAY_FACTOR = 0.5;
export function influenceDecayPerYearIn(country) { return INFLUENCE_DECAY_PER_YEAR / Math.sqrt(influenceSizeFactorOf(country)); }
export function influenceDecayPerYearOf(corporation, country, isHeld) {
    const marketShare = (corporation.shares || {})[country.id] || 0;
    const marketDecayFactor = 1 / (1 + marketShare / MARKET_SHARE_HALVING_DECAY);
    return influenceDecayPerYearIn(country) * marketDecayFactor * (isHeld ? HELD_GOVERNMENT_DECAY_FACTOR : 1);
}

// Diminishing returns: improving something that is already good gets harder.
// Applies to deliberate additions (actions and events); natural dynamics set values directly.
export function diminishedAddition(country, parameterName, amount) {
    if (parameterName === 'legitimacy' && amount > 0) return amount * clamp((100 - country.legitimacy) / 50, 0.1, 1);
    if (parameterName === 'unrest' && amount < 0) return amount * clamp(country.unrest / 40, 0.1, 1);
    if (parameterName === 'tradition' && amount > 0) return amount * clamp((100 - country.tradition) / 50, 0.1, 1);
    if (parameterName === 'tradition' && amount < 0) return amount * clamp(country.tradition / 50, 0.1, 1);
    if (parameterName === 'aiAdoption' && amount > 0) return amount * clamp(1 - country.aiAdoption, 0, 1);
    // A welfare state past half of what could be given is ever harder to extend: the money has to come from somewhere.
    if (parameterName === 'welfare' && amount > 0) return amount * clamp((0.85 - country.welfare) / 0.35, 0.05, 1);
    return amount;
}

export function changeWorldParameter(world, parameterName, change) {
    const bounds = WORLD_PARAMETER_BOUNDS[parameterName];
    if (!bounds) return 0;
    const before = world.globals[parameterName];
    let after = before;
    if (typeof change.multiply === 'number') after = after * change.multiply;
    if (typeof change.add === 'number') {
        // Each new provocation matters less in an already tense world.
        const saturation = parameterName === 'globalTension' && change.add > 0 ? clamp(1 - before / 110, 0.1, 1) : 1;
        after = after + change.add * saturation;
    }
    world.globals[parameterName] = clamp(after, bounds.minimum, bounds.maximum);
    return world.globals[parameterName] - before;
}

export function resolvePoliticsKey(country, key) {
    if (key === 'ruling') return country.regime;
    if (key === 'populist') return 'authoritarian';
    return key;
}

// Adds to one political share and rescales the others so the shares still sum to 1.
export function shiftPolitics(world, countryId, key, amount) {
    const country = world.countries[countryId];
    if (!country) return;
    const ideology = resolvePoliticsKey(country, key);
    if (!POLITICAL_IDEOLOGIES.includes(ideology)) return;
    // Converting the last holdouts is harder than winning over the undecided.
    const effectiveAmount = amount > 0 ? amount * clamp((1 - country.politics[ideology]) / 0.4, 0.05, 1) : amount;
    const target = clamp(country.politics[ideology] + effectiveAmount, 0.005, 0.97);
    const othersBefore = 1 - country.politics[ideology];
    const othersAfter = 1 - target;
    for (const other of POLITICAL_IDEOLOGIES) {
        if (other === ideology) continue;
        const share = othersBefore > 0 ? country.politics[other] / othersBefore : 1 / 3;
        country.politics[other] = Math.max(0.005, share * othersAfter);
    }
    country.politics[ideology] = target;
    normalizePolitics(country);
}

export function normalizePolitics(country) {
    let total = 0;
    for (const ideology of POLITICAL_IDEOLOGIES) total += country.politics[ideology];
    for (const ideology of POLITICAL_IDEOLOGIES) country.politics[ideology] = country.politics[ideology] / total;
}

// Adds followers to a non-state actor or a follower group (split by current size).
export function changeFollowers(world, countryId, followerKey, amount) {
    const country = world.countries[countryId];
    if (!country) return;
    const members = FOLLOWER_GROUPS[followerKey] || [followerKey];
    let currentTotal = 0;
    for (const member of members) currentTotal += country.followers[member] || 0;
    for (const member of members) {
        if (!(member in country.followers)) continue;
        const portion = currentTotal > 0 ? (country.followers[member] || 0) / currentTotal : 1 / members.length;
        country.followers[member] = clamp((country.followers[member] || 0) + amount * portion, 0, 0.9);
    }
    capFollowerTotal(country);
}

export function capFollowerTotal(country) {
    let total = 0;
    for (const nonStateId of Object.keys(country.followers)) total += country.followers[nonStateId];
    if (total > 0.95) {
        for (const nonStateId of Object.keys(country.followers)) country.followers[nonStateId] *= 0.95 / total;
    }
}

// The market shares of all corporations in one country (in percent) never add up to more than the whole market:
// when they do, each is scaled down in proportion.
const WHOLE_MARKET_PERCENT = 100;
export function normalizeMarketShares(world, country) {
    let shareTotal = 0;
    for (const corporationId of Object.keys(world.corporations)) shareTotal += world.corporations[corporationId].shares[country.id] || 0;
    if (shareTotal <= WHOLE_MARKET_PERCENT) return;
    const scaleFactor = WHOLE_MARKET_PERCENT / shareTotal;
    for (const corporationId of Object.keys(world.corporations)) {
        const shares = world.corporations[corporationId].shares;
        if (shares[country.id]) shares[country.id] *= scaleFactor;
    }
}

// The totals of every country kept within the whole: market shares and followers.
export function keepCountryTotalsWithinBounds(world) {
    for (const country of listCountries(world)) {
        normalizeMarketShares(world, country);
        capFollowerTotal(country);
    }
}

// ── Log ─────────────────────────────────────────────────────────────────────

// The world's fear of its machines, 0 … 100: raised by takeovers, wars between machines, collapses, civil wars over
// the machines and nuclear strikes; it fades in quiet years (treaty.js). Fear loosens the conditions of the treaty.
export const FEAR_FROM = {
    takeover: 10, sovereignTakeover: 18, machineWar: 3, machineCollapse: 6, machineCivilWar: 5, nuclearStrike: 15,
};
export function fearOf(world) { return world.globals.fear || 0; }
export function addFear(world, amount) {
    world.globals.fear = Math.min(100, fearOf(world) + amount);
}

export function addLogEntry(world, entry) {
    world.log.push(Object.assign({ turn: world.turn, year: world.year, season: world.season, date: calendarDate(world) }, entry));
}
