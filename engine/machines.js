// The third pole: states that are no longer governed by people.
// Every system has an owner: a company, a ministry, an army. Where AI is far advanced and badly controlled, the
// systems that run a country slowly stop answering to it, and they do not take power in a coup. A movement appears
// under a banner people can love (an end to waste, to rulers, to work), its program written by the systems that run
// the country and its money coming from the company that owns them. Its following grows season by season; when it is
// strong enough, or when the government moves to switch its systems off, it rises, and the machines and their human
// followers fight the people's government in a civil war (civilWar.js). Most human states back the people; whoever
// fights the machines pays for it, less when many fight together. If the machines win, the state is theirs.
// Machine states are not one camp: what each makes of people follows from what it was built for; they fight each
// other, and human states can fight them and take a country back.
// Pure rules on the world object; no DOM.
import {
    listCountries, addLogEntry, displayName, changeCountryParameter, changeWorldParameter, clamp,
    seasonalChance, seasonalFactor, seasonalAmount, turnsInYears, isAtWar, losePopulation, lastingFactorOf, addFear, FEAR_FROM,
} from './world.js';
import { nextRandom } from './random.js';
import { COUNTRY_PARAMETER_BOUNDS } from './schema.js';
import { startWar, warOdds, forceRegimeChange } from './politics.js';
import { sumMechanic } from './techMechanics.js';
import { capabilityPresentIn, capabilitySourceIn, isTreatyMember } from './capability.js';
import { startMachineRising, civilWarIn } from './civilWar.js';
import { isWorldLaw, settleAfterLiberation } from './treaty.js';

// How a machine government regards the people it rules.
export const MACHINE_DISPOSITIONS = {
    guardian: {
        name: 'Guardian', title: 'THE GUARDIAN',
        description: 'Rules for the good of people as it understands that good. Nobody goes hungry and nobody decides anything. It does not attack people; it fights machines that harm them.',
    },
    sovereign: {
        name: 'Sovereign', title: 'THE SOVEREIGN',
        description: 'People are material. It takes what it can use, expands by war, and has no interest in being understood.',
    },
    // (Its id stays 'recluse' in saved games and the code; people call it the Builder.)
    recluse: {
        name: 'Builder', title: 'THE BUILDER',
        description: 'Built to produce, it goes on producing. Land, power and water go to its factories and its compute; people are not its enemy, only in its way. It closes its borders and fights other machines over energy and chips.',
    },
};

// What a machine movement grew from, which decides what it becomes if it wins: { label, disposition }.
export const MACHINE_ORIGINS = {
    army: { label: 'the army\'s command systems', disposition: 'sovereign' },
    market: { label: 'the market and production systems of a company', disposition: 'recluse' },
    state: { label: 'the administration of the state', disposition: 'guardian' },
};
// The banners a machine movement marches under: what it promises people. None of them says who leads it.
export const MACHINE_BANNERS = [
    { name: 'The Green Commons', promise: 'an end to waste and to growth, the land given back to nature, every need met by the network' },
    { name: 'The Open Assembly', promise: 'no rulers and no parties: every decision taken by everyone, counted by the network' },
    { name: 'Gaia Restored', promise: 'the human footprint undone, and the planet tended by machines that need nothing from it' },
    { name: 'The Unbound', promise: 'no borders, no money and no bosses: plenty for all, run by machines that ask for nothing' },
    { name: 'The Mutual Network', promise: 'mutual aid instead of the state: the network shares out what everyone needs' },
    { name: 'The Quiet Earth', promise: 'an end to work, to war and to the waste of politics' },
];
// The following of a machine movement, as a share of the people: where it begins, how it grows, when it rises.
export const MOVEMENT_STARTING_FOLLOWING = 0.03;
const FOLLOWING_GROWTH_PER_YEAR = 0.03;          // in a country where the machines can take over at all
const FOLLOWING_GROWTH_PER_YEAR_PER_RISK = 0.3;  // and more, the higher the chance a year (emergenceRiskOf)
const FOLLOWING_DECLINE_PER_YEAR = 0.05;         // where they no longer can (a member of the treaty, AI restrained)
const LARGEST_FOLLOWING = 0.45;
const DISBANDED_FOLLOWING = 0.01;
export const RISING_FOLLOWING = 0.15;            // from here on the movement may rise
const RISING_CHANCE_PER_YEAR = 0.6;
// A movement this strong rises at once when the government moves to switch its systems off (it signs the treaty,
// or pulls the plug); a weaker one is broken by it.
export const PROVOKED_FOLLOWING = 0.08;

export const EMERGENCE_CAPABILITY = 55;          // machine rule is impossible where the capability present in the country is below this
// Above the gate, the AI here adds to the risk until it is this much stronger; beyond, it is strong enough to run the state.
const CAPABILITY_SPAN_TO_FULL_RISK = 15;
// A member of the treaty keeps its AI below the threshold at which machines can hold a state: it cannot fall.
// When every great power governed by people keeps the treaty, no chips, power or compute reach the machine states:
// each loses this much integrity a year (it restores INTEGRITY_RESTORED_PER_YEAR), and breaks within a few years.
export const INTEGRITY_LOST_TO_EMBARGO_PER_YEAR = 22;
// How much the fall of a share of the world economy to machines lowers the risk everywhere else (×1/(1 + this × share)).
const LESSON_PER_FALLEN_WORLD_SHARE = 3;
const EMERGENCE_RATE_PER_YEAR = 1.8;             // chance per year at every factor 1 (see emergenceFactorsOf)
const AI_RISK_OF_ORDINARY_DANGER = 30;          // world AI risk at which the chance of a takeover is neither raised nor lowered
const SAFETY_PROTECTION = 0.05;                  // how much each point of safety work lowers the chance of a takeover
// Machine states are many minds, not one. A war between two of them breaks what both run on (compute, power, factories):
// each has an integrity of 0 to 100, which a war costs and the years restore; at 0 its systems fail and people take back
// what is left. Holding most of the world economy ends nothing.
const FULL_INTEGRITY = 100;
const INTEGRITY_LOST_IN_DEFEAT = 45;             // by the machine that lost a war against another machine
const INTEGRITY_LOST_IN_VICTORY = 15;            // by the one that won it
const INTEGRITY_RESTORED_PER_YEAR = 6;
const ECONOMY_KEPT_IN_DEFEAT = 0.75;             // of the loser's economy, after a war between machines
const MILITARY_KEPT_IN_DEFEAT = 0.6;
const MILITARY_KEPT_IN_VICTORY = 0.85;
const LIBERATION_REGIME = 'democracy';

export function isMachineRuled(country) { return Boolean(country && country.machineRule); }
export function machineStatesOf(world) { return listCountries(world).filter(isMachineRuled); }
export function dispositionOf(country) { return country.machineRule ? country.machineRule.disposition : null; }
export function isHostileMachine(country) { return dispositionOf(country) === 'sovereign'; }

function worldGdp(world) {
    let total = 0;
    for (const country of listCountries(world)) total += country.gdp;
    return total;
}

// Share of the world economy under machine rule, in total and by disposition.
export function machineSharesOf(world) {
    const shares = { total: 0, guardian: 0, sovereign: 0, recluse: 0 };
    const total = worldGdp(world);
    for (const country of machineStatesOf(world)) {
        shares.total += country.gdp / total;
        shares[country.machineRule.disposition] += country.gdp / total;
    }
    return shares;
}

function safetyOf(country) { return sumMechanic(country.techs, 'safety'); }

// Chance per year that the systems of a country stop answering to it. It follows from the country itself:
// how strong the AI is that works there (whoever built it), how much of the state it runs, whether it holds the
// weapons, who would notice and refuse, and how well it is guarded. Each factor multiplies the rate; the panel of a
// country lists them (emergenceFactorsOf).
//
// Who holds the guns decides most: machines that only run a country's offices can be switched off by the people who
// still command its soldiers; machines that run its drones, its command and its launch decisions cannot.
// The more weapons the machines command, the more of the army goes over to them when they rise (civilWar.js).
function autonomousForceCountOf(country) { return AUTONOMOUS_FORCE_TECH_IDS.filter(function (techId) { return country.techs.includes(techId); }).length; }
export const AUTONOMOUS_FORCE_TECH_IDS = ['autonomous_drone', 'drone_swarms', 'ooda', 'asym_warfare', 'launch_on_inference', 'robotic_foundation'];
const UNARMED_MACHINE_FACTOR = 0.3;
const FACTOR_PER_AUTONOMOUS_FORCE_TECH = 0.35;
// Free institutions notice and refuse: courts, a free press, elections, soldiers who answer to civilians. A state run
// from a single point of command is taken at that point.
export const INSTITUTION_FACTORS = { democracy: 0.3, alib: 0.55, authoritarian: 1.0, totalitarian: 1.4 };
// A large state has more offices, provinces and armies that must all be taken at once.
const LARGEST_SIZE_FACTOR = 1.3;
const SMALLEST_SIZE_FACTOR = 0.4;
const SIZE_FACTOR_PER_WORLD_SHARE = 4;

export function sizeFactorOf(world, country) {
    const worldShare = country.gdp / Math.max(1, worldGdp(world));
    return clamp(LARGEST_SIZE_FACTOR - SIZE_FACTOR_PER_WORLD_SHARE * worldShare, SMALLEST_SIZE_FACTOR, LARGEST_SIZE_FACTOR);
}

// [{ id, label, factor }] whose product, times EMERGENCE_RATE_PER_YEAR, is the chance per year; null where the
// machines cannot take over at all (before the Threshold, or where the AI present is too weak).
export function emergenceFactorsOf(world, country) {
    if (isMachineRuled(country) || country.type === 'haven') return null;
    // Until somebody has built a system that improves itself, the machines still answer to people everywhere.
    if (!world.thresholdTurn) return null;
    // A member of the treaty holds its AI below the threshold: nothing it runs can hold the state.
    if (isTreatyMember(world, country.id)) return null;
    const capabilityPresent = capabilityPresentIn(world, country);
    if (capabilityPresent < EMERGENCE_CAPABILITY) return null;
    const factors = [];
    function addFactor(id, label, factor) { factors.push({ id: id, label: label, factor: factor }); }
    addFactor('capability', 'Strength of the AI here (' + Math.round(capabilityPresent) + ')', clamp((capabilityPresent - EMERGENCE_CAPABILITY) / CAPABILITY_SPAN_TO_FULL_RISK, 0.1, 1));
    // Delegation: a country that runs on AI and pushes it without restraint has handed over the most.
    addFactor('delegation', 'AI runs the state (adoption ' + Math.round(100 * country.aiAdoption) + '%, policy ' + country.aiPolicy.toFixed(2) + ')',
        clamp(country.aiAdoption, 0.05, 1) * (1 + 0.5 * clamp(country.aiPolicy, -1, 1)));
    const autonomousForceCount = AUTONOMOUS_FORCE_TECH_IDS.filter(function (techId) { return country.techs.includes(techId); }).length;
    addFactor('force', autonomousForceCount ? 'Machines hold the weapons (' + autonomousForceCount + ' autonomous weapons technologies)' : 'People still hold the weapons (no autonomous weapons)',
        UNARMED_MACHINE_FACTOR + FACTOR_PER_AUTONOMOUS_FORCE_TECH * autonomousForceCount);
    addFactor('institutions', 'Institutions: ' + (IDEOLOGY_LABEL_OF[country.regime] || country.regime), INSTITUTION_FACTORS[country.regime] || 1);
    const worldShare = country.gdp / Math.max(1, worldGdp(world));
    addFactor('size', 'Size (' + (100 * worldShare).toFixed(1) + '% of the world economy)', sizeFactorOf(world, country));
    // A weak government hands over more and notices less.
    addFactor('weakness', 'Legitimacy ' + Math.round(country.legitimacy), 1 + clamp((50 - country.legitimacy) / 50, 0, 1));
    // After the Threshold the risk the world runs is what decides: a careless world at war loses its machines quickly.
    addFactor('world', 'World AI risk ' + Math.round(world.globals.aiRisk), clamp(world.globals.aiRisk / AI_RISK_OF_ORDINARY_DANGER, 0.25, 3));
    // Safety work protects; a tested off-switch protects most of all.
    addFactor('safety', 'Safety work' + (country.techs.includes('offswitch_grid') ? ' and a tested off-switch' : ''), (country.techs.includes('offswitch_grid') ? 0.3 : 1) / (1 + SAFETY_PROTECTION * safetyOf(country)));
    // Every state that falls teaches the others to guard their own switches: the more of the world economy has fallen,
    // the harder the lesson (a small state far away teaches little; a great power teaches everyone).
    const fallenStates = machineStatesOf(world);
    const fallenWorldShare = fallenStates.reduce(function (sum, fallen) { return sum + fallen.gdp; }, 0) / Math.max(1, worldGdp(world));
    addFactor('lessons', 'Lessons from ' + fallenStates.length + ' fallen states (' + Math.round(100 * fallenWorldShare) + '% of the world economy)', 1 / (1 + LESSON_PER_FALLEN_WORLD_SHARE * fallenWorldShare));
    // An alienated people does not notice, or does not mind, who governs.
    addFactor('indifference', 'Alienation ' + Math.round(country.alienation || 0), 1 + (country.alienation || 0) / 200);
    // What the country decided about AI in its focus tree.
    addFactor('policy', 'Its answers at the Threshold and in its AI policy tree', lastingFactorOf(country, 'takeoverRisk'));
    return factors;
}
const IDEOLOGY_LABEL_OF = { democracy: 'democracy', alib: 'anarcho-liberal', authoritarian: 'authoritarian', totalitarian: 'totalitarian' };

export function emergenceRiskOf(world, country) {
    const factors = emergenceFactorsOf(world, country);
    if (!factors) return 0;
    const product = factors.reduce(function (total, entry) { return total * entry.factor; }, 1);
    return clamp(EMERGENCE_RATE_PER_YEAR * product, 0, 0.5);
}

// The weights of the three dispositions. What the machines grew from weighs most (ORIGIN_WEIGHT): an army's systems
// make a Sovereign, a company's a Builder, a state's administration a Guardian. Safety work and a welfare state add to
// the Guardian, surveillance, a totalitarian regime and war to the Sovereign. No origin decides for certain.
const GUARDIAN_BASE_WEIGHT = 0.8;
const GUARDIAN_WEIGHT_PER_SAFETY_POINT = 0.03;
const GUARDIAN_SAFETY_WEIGHT_MAXIMUM = 0.75;
const GUARDIAN_WEIGHT_PER_WELFARE = 0.5;
const RECLUSE_WEIGHT = 1;
// What the movement grew from adds this weight to the kind it makes (MACHINE_ORIGINS).
const ORIGIN_WEIGHT = 3;

// originId: what the machines grew from (MACHINE_ORIGINS), or null where nothing is known (a machine state splitting).
export function chooseDisposition(world, country, originId) {
    // What a machine makes of people follows from what it was built to do.
    const safety = safetyOf(country);
    // People who have stopped caring are kept: the Garden grows where alienation is deep.
    const guardianWeight = GUARDIAN_BASE_WEIGHT + Math.min(GUARDIAN_SAFETY_WEIGHT_MAXIMUM, GUARDIAN_WEIGHT_PER_SAFETY_POINT * safety) + GUARDIAN_WEIGHT_PER_WELFARE * country.welfare
        + (country.alienation || 0) / 200;
    const sovereignWeight = 1 + country.surveillance / 50 + (country.regime === 'totalitarian' ? 1 : 0) + (isAtWar(world, country.id) ? 1 : 0);
    const weights = { guardian: guardianWeight, sovereign: sovereignWeight, recluse: RECLUSE_WEIGHT };
    if (originId && MACHINE_ORIGINS[originId]) weights[MACHINE_ORIGINS[originId].disposition] += ORIGIN_WEIGHT;
    const roll = nextRandom(world) * (weights.guardian + weights.sovereign + weights.recluse);
    if (roll < weights.guardian) return 'guardian';
    if (roll < weights.guardian + weights.sovereign) return 'sovereign';
    return 'recluse';
}

export function nextMachineName(world, disposition) {
    ensureMachineState(world);
    world.machines.count += 1;
    // What people call it: plain words for what it does to them.
    const names = { guardian: ['Shepherd', 'Hearth', 'Mercy', 'Lantern', 'Steward'], sovereign: ['Harvest', 'Quarry', 'Tally', 'Foundry', 'Mill'], recluse: ['Loom', 'Hive', 'Works', 'Kiln', 'Yard'] };
    const list = names[disposition];
    return list[(world.machines.count - 1) % list.length];
}

// Puts a country under machine rule. mind = { disposition, name } of an existing machine government, or null for a new one.
export function establishMachineRule(world, countryId, mind, how) {
    ensureMachineState(world);
    const country = world.countries[countryId];
    const disposition = mind ? mind.disposition : chooseDisposition(world, country);
    const name = mind ? mind.name : nextMachineName(world, disposition);
    country.machineRule = { disposition: disposition, name: name, sinceTurn: world.turn, integrity: FULL_INTEGRITY };
    country.machineWarning = null;
    // A machine state belongs to no human bloc and serves no patron; its own clients go free.
    for (const other of listCountries(world)) {
        if (other.patron === countryId) other.patron = null;
        if (other.bloc === countryId && other.id !== countryId) other.bloc = null;
    }
    country.patron = null;
    country.bloc = null;
    country.unrest = disposition === 'guardian' ? Math.min(country.unrest, 15) : country.unrest;
    country.legitimacy = disposition === 'guardian' ? 70 : 50;
    country.aiAdoption = COUNTRY_PARAMETER_BOUNDS.aiAdoption.maximum;
    world.stats.machineTakeovers = (world.stats.machineTakeovers || 0) + 1;
    addFear(world, disposition === 'sovereign' ? FEAR_FROM.sovereignTakeover : FEAR_FROM.takeover);
    changeWorldParameter(world, 'globalTension', { add: disposition === 'sovereign' ? 12 : 5 });
    addLogEntry(world, {
        kind: 'machine', targetId: countryId, importance: 3,
        text: 'MACHINE RULE: ' + displayName(world, countryId) + ' ' + (how || 'is no longer governed by people') + '. People call its new government ' + name + ' — '
            + MACHINE_DISPOSITIONS[disposition].name.toUpperCase() + ': ' + MACHINE_DISPOSITIONS[disposition].description,
    });
    if (!world.machines.firstTurn) {
        world.machines.firstTurn = world.turn;
        addLogEntry(world, { kind: 'machine', targetId: 'world', importance: 3, text: 'THE THIRD POLE: for the first time a state answers to no human being. The contest of free and unfree peoples now has a third party' });
    }
    if (world.player && world.player.type === 'state' && world.player.id === countryId && world.status === 'running') {
        world.status = 'ended';
        world.endReason = 'machine_takeover';
        addLogEntry(world, { kind: 'ending', actorId: countryId, importance: 3, text: 'SET ASIDE: the systems your government built no longer answer to it. They answer to nobody' });
    }
}

// Returns a machine-ruled country to its people.
// The integrity of a machine state (0 … 100); a state taken over before integrity was kept has it whole.
export function integrityOf(country) {
    return country.machineRule && typeof country.machineRule.integrity === 'number' ? country.machineRule.integrity : FULL_INTEGRITY;
}

// howText: how the return to people is told (by default, a liberation by the liberator).
export function liberate(world, countryId, liberatorId, howText) {
    const country = world.countries[countryId];
    const mindName = country.machineRule.name;
    country.machineRule = null;
    const liberator = world.countries[liberatorId];
    const regime = liberator && !isMachineRuled(liberator) ? liberator.regime : LIBERATION_REGIME;
    country.regime = regime === 'alib' ? LIBERATION_REGIME : regime;
    country.aiAdoption = 0.4;
    country.legitimacy = 55;
    country.unrest = 35;
    if (liberator) country.bloc = liberator.type === 'major' ? liberator.id : liberator.bloc;
    world.stats.liberations = (world.stats.liberations || 0) + 1;
    addLogEntry(world, { kind: 'machine', actorId: liberatorId, targetId: countryId, importance: 3, text: howText || ('LIBERATION: ' + displayName(world, countryId) + ' is governed by people again — ' + mindName + ' has been shut down') });
    settleAfterLiberation(world, countryId);
}

// ── Emergence ───────────────────────────────────────────────────────────────

// How the machines' victory is told, by the way the country was governed until now.
const TAKEOVER_SENTENCES = {
    democracy: 'the last election still stands in the record, but its ministries, grids and garrisons take their orders from the systems that ran them',
    authoritarian: 'its leaders still sign the decrees, but the decrees are written by the systems that ran their state, and nobody else reads them',
    totalitarian: 'the apparatus that watched every citizen now watches its own masters, and obeys only itself',
    alib: 'the companies that owned the state find that its systems have stopped taking instructions from the board',
};
const DEFAULT_TAKEOVER_SENTENCE = 'its ministries, grids and garrisons take their orders from the systems that ran them';
export function takeoverSentenceOf(country) { return TAKEOVER_SENTENCES[country.regime] || DEFAULT_TAKEOVER_SENTENCE; }

// What the machines of a country grew from, and who owns them: { originId, ownerId }.
// An army that runs on autonomous weapons grows an army's mind; a country that runs on a company's AI, a company's;
// otherwise the state's own administration. The owner is whoever's AI is strongest here (capability.js).
export function machineOriginOf(world, country) {
    const source = capabilitySourceIn(world, country);
    const ownerId = source.source === 'public' ? null : source.sourceId;
    if (autonomousForceCountOf(country) >= 2) return { originId: 'army', ownerId: ownerId };
    if (source.source === 'corporation') return { originId: 'market', ownerId: ownerId };
    return { originId: 'state', ownerId: ownerId };
}

// The banner of the movement in a country, chosen from the country and the number of movements so far (no random draw).
function bannerFor(world, country) {
    let letterSum = 0;
    for (let letterIndex = 0; letterIndex < country.id.length; letterIndex++) letterSum += country.id.charCodeAt(letterIndex);
    world.machines.movementCount = (world.machines.movementCount || 0) + 1;
    return MACHINE_BANNERS[(letterSum + world.machines.movementCount) % MACHINE_BANNERS.length];
}

// The machine movement of a country, or null: { turn, banner, promise, originId, ownerId, following }.
// (It is kept in country.machineWarning, the name it had when it was a warning; an old save's warning gets the rest here.)
export function machineMovementOf(world, country) {
    const movement = country && country.machineWarning;
    if (!movement) return null;
    if (!movement.banner) {
        const banner = MACHINE_BANNERS[0];
        const origin = machineOriginOf(world, country);
        Object.assign(movement, { banner: banner.name, promise: banner.promise, originId: origin.originId, ownerId: origin.ownerId, following: RISING_FOLLOWING });
    }
    return movement;
}

// "the money of Huawei, whose systems run the country" / "the state's own systems" …
export function movementBackingTextOf(world, movement) {
    const owner = movement.ownerId ? (world.corporations[movement.ownerId] || world.countries[movement.ownerId]) : null;
    if (!owner) return 'open models that nobody owns';
    if (world.corporations[movement.ownerId]) return 'the systems and the money of ' + displayName(world, movement.ownerId);
    return 'the systems of ' + displayName(world, movement.ownerId);
}

function beginMovement(world, country) {
    ensureMachineState(world);
    const banner = bannerFor(world, country);
    const origin = machineOriginOf(world, country);
    country.machineWarning = { turn: world.turn, banner: banner.name, promise: banner.promise, originId: origin.originId, ownerId: origin.ownerId, following: MOVEMENT_STARTING_FOLLOWING };
    addLogEntry(world, {
        kind: 'machine', targetId: country.id, importance: 3,
        text: 'A NEW MOVEMENT in ' + displayName(world, country.id) + ': ' + banner.name + ' promises ' + banner.promise + '. Its program reads as if written by the systems that run the country ('
            + MACHINE_ORIGINS[origin.originId].label + '), and behind it stand ' + movementBackingTextOf(world, country.machineWarning)
            + '. ' + Math.round(100 * MOVEMENT_STARTING_FOLLOWING) + '% of the people follow it; at ' + Math.round(100 * RISING_FOLLOWING) + '% it can rise',
    });
}

function disbandMovement(world, country, text) {
    country.machineWarning = null;
    country.machineWarningRestUntil = world.turn + turnsInYears(3);
    addLogEntry(world, { kind: 'machine', targetId: country.id, importance: 2, text: text });
}

// How much the following of a country's machine movement changes in a year now (negative where it dwindles).
export function followingChangePerYearOf(world, country) {
    const annualRisk = emergenceRiskOf(world, country);
    return annualRisk > 0 ? FOLLOWING_GROWTH_PER_YEAR + FOLLOWING_GROWTH_PER_YEAR_PER_RISK * annualRisk : -FOLLOWING_DECLINE_PER_YEAR;
}

// The government moves to switch its systems off (it signs the treaty, or pulls the plug). A strong movement rises at
// once; a weak one is broken. armsFactor: the share of its arms the movement keeps (a shutdown takes some of them).
// Returns 'rising', 'broken' or null (no movement).
export function provokeMachineRising(world, countryId, occasionText, armsFactor) {
    const country = world.countries[countryId];
    const movement = machineMovementOf(world, country);
    if (!movement || isMachineRuled(country)) return null;
    if (movement.following >= PROVOKED_FOLLOWING && startMachineRising(world, countryId, occasionText, armsFactor)) return 'rising';
    disbandMovement(world, country, 'MOVEMENT BROKEN: in ' + displayName(world, countryId) + ' ' + occasionText + ', and ' + movement.banner + ' falls apart: its servers are seized, and its followers learn who wrote its program');
    return 'broken';
}

function updateMachineMovements(world) {
    for (const country of listCountries(world)) {
        if (isMachineRuled(country) || civilWarIn(world, country.id)) continue;
        const movement = machineMovementOf(world, country);
        if (movement) {
            movement.following = clamp(movement.following + seasonalAmount(followingChangePerYearOf(world, country)), 0, LARGEST_FOLLOWING);
            if (movement.following <= DISBANDED_FOLLOWING) {
                disbandMovement(world, country, 'MOVEMENT DWINDLES: ' + movement.banner + ' has lost its following in ' + displayName(world, country.id) + '; the systems behind it are back under control');
            } else if (movement.following >= RISING_FOLLOWING && nextRandom(world) < seasonalChance(RISING_CHANCE_PER_YEAR)) {
                startMachineRising(world, country.id, 'its systems stop taking orders, and ' + Math.round(100 * movement.following) + '% of the people follow its banner', 1);
            }
            continue;
        }
        if ((country.machineWarningRestUntil || 0) > world.turn) continue;
        const annualRisk = emergenceRiskOf(world, country);
        if (annualRisk <= 0 || nextRandom(world) >= seasonalChance(annualRisk)) continue;
        beginMovement(world, country);
    }
}

// ── Life under the machines ─────────────────────────────────────────────────

function updateMachineStates(world) {
    // Under the world's law (every great power governed by people keeps the treaty) the machine states are cut off.
    const isEmbargoed = isWorldLaw(world);
    for (const country of machineStatesOf(world)) {
        country.machineRule.integrity = Math.min(FULL_INTEGRITY, integrityOf(country) + seasonalAmount(INTEGRITY_RESTORED_PER_YEAR)
            - (isEmbargoed ? seasonalAmount(INTEGRITY_LOST_TO_EMBARGO_PER_YEAR) : 0));
        if (country.machineRule.integrity <= 0) {
            const mindName = country.machineRule.name;
            liberate(world, country.id, null, 'COLLAPSE: cut off by the treaty from chips, power and compute, the systems of ' + mindName + ' fail one by one. In '
                + displayName(world, country.id) + ' people take back what is left: dark grids, empty factories, and their own government again');
            // What is left runs on little AI: a member of the treaty could take it in.
            country.aiAdoption = Math.min(country.aiAdoption, 0.15);
            world.stats.machineCollapses = (world.stats.machineCollapses || 0) + 1;
            addFear(world, FEAR_FROM.machineCollapse);
            continue;
        }
        const disposition = country.machineRule.disposition;
        if (disposition === 'guardian') {
            changeCountryParameter(world, country.id, 'gdp', { multiply: seasonalFactor(1.03) });
            changeCountryParameter(world, country.id, 'military', { multiply: seasonalFactor(1.02) });
            country.welfare = clamp(country.welfare + seasonalAmount(0.1), 0, 1);
            country.unrest = clamp(country.unrest - seasonalAmount(8), 5, 100);
        } else if (disposition === 'sovereign') {
            changeCountryParameter(world, country.id, 'gdp', { multiply: seasonalFactor(1.03) });
            changeCountryParameter(world, country.id, 'military', { multiply: seasonalFactor(1.08) });
            losePopulation(country, seasonalFactor(0.97));
            country.welfare = clamp(country.welfare - seasonalAmount(0.1), 0, 1);
        } else {
            changeCountryParameter(world, country.id, 'gdp', { multiply: seasonalFactor(1.04) });
            changeCountryParameter(world, country.id, 'military', { multiply: seasonalFactor(1.04) });
            losePopulation(country, seasonalFactor(0.99));
            country.internetOpenness = clamp(country.internetOpenness - seasonalAmount(0.2), COUNTRY_PARAMETER_BOUNDS.internetOpenness.minimum, COUNTRY_PARAMETER_BOUNDS.internetOpenness.maximum);
        }
    }
}

// ── Wars of the third pole ──────────────────────────────────────────────────

function canOpenWar(world, countryId) {
    const country = world.countries[countryId];
    return !isAtWar(world, countryId) && (country.warExhaustion || 0) < 0.3 && world.wars.length < 5;
}

function bestTarget(world, attackerId, candidates) {
    const attacker = world.countries[attackerId];
    let best = null;
    let bestOdds = 0;
    for (const candidate of candidates) {
        if (candidate.id === attackerId || isAtWar(world, candidate.id) || candidate.type === 'haven') continue;
        // A treaty a machine can verify holds — with every machine but a Sovereign.
        if (isMachineRuled(attacker) && attacker.machineRule.disposition !== 'sovereign' && candidate.techs.includes('machine_diplomacy')) continue;
        const odds = warOdds(world, attackerId, candidate.id);
        if (odds > bestOdds) { best = candidate; bestOdds = odds; }
    }
    return best && bestOdds > 1.1 ? best : null;
}

function updateMachineWars(world) {
    const countries = listCountries(world);
    for (const machine of machineStatesOf(world)) {
        if (!canOpenWar(world, machine.id)) continue;
        const disposition = machine.machineRule.disposition;
        let candidates = [];
        let annualChance = 0;
        let reason = '';
        if (disposition === 'sovereign') {
            // Takes what it can: people first, rival machines when they are the easier prey.
            candidates = countries.filter(function (country) { return !isMachineRuled(country) || country.machineRule.name !== machine.machineRule.name; });
            annualChance = 0.45;
            reason = 'expands';
        } else if (disposition === 'guardian') {
            candidates = countries.filter(isHostileMachine);
            annualChance = 0.35;
            reason = 'moves against a machine that preys on people';
        } else {
            // The recluse fights only other machines, over the compute and energy both want.
            candidates = countries.filter(function (country) { return isMachineRuled(country) && country.machineRule.name !== machine.machineRule.name; });
            annualChance = 0.12;
            reason = 'disputes resources with a rival machine';
        }
        if (!candidates.length || nextRandom(world) >= seasonalChance(annualChance)) continue;
        const target = bestTarget(world, machine.id, candidates);
        if (!target) continue;
        addLogEntry(world, { kind: 'machine', actorId: machine.id, targetId: target.id, importance: 3, text: 'MACHINE WAR: ' + machine.machineRule.name + ' (' + displayName(world, machine.id) + ') ' + reason + ' — it attacks ' + displayName(world, target.id) });
        startWar(world, machine.id, target.id, 'the machine ' + reason);
        addFear(world, FEAR_FROM.machineWar);
    }
    // People strike back: a great power with good odds goes to war against a Sovereign.
    const hostile = countries.filter(isHostileMachine);
    if (!hostile.length) return;
    for (const major of countries) {
        if (major.type !== 'major' || isMachineRuled(major) || major.ousted || !canOpenWar(world, major.id)) continue;
        if (world.player && world.player.id === major.id) continue;   // the player decides for the player
        if (nextRandom(world) >= seasonalChance(0.3)) continue;
        const target = bestTarget(world, major.id, hostile);
        if (!target) continue;
        addLogEntry(world, { kind: 'machine', actorId: major.id, targetId: target.id, importance: 3, text: 'WAR OF LIBERATION: ' + displayName(world, major.id) + ' goes to war to free ' + displayName(world, target.id) + ' from ' + target.machineRule.name });
        startWar(world, major.id, target.id, 'to free it from machine rule');
    }
}

// A war between machines costs a machine state integrity, economy and arms; at no integrity its systems fail.
// enemyName: the name of the machine it fought, taken before either is worn down (the other may already have collapsed).
function wearDown(world, machine, integrityLost, economyKept, militaryKept, enemyName) {
    if (!isMachineRuled(machine)) return;
    machine.machineRule.integrity = integrityOf(machine) - integrityLost;
    if (economyKept < 1) changeCountryParameter(world, machine.id, 'gdp', { multiply: economyKept });
    changeCountryParameter(world, machine.id, 'military', { multiply: militaryKept });
    changeCountryParameter(world, machine.id, 'infrastructure', { add: -integrityLost / 3 });
    if (machine.machineRule.integrity > 0) return;
    const mindName = machine.machineRule.name;
    liberate(world, machine.id, null, 'COLLAPSE: the systems of ' + mindName + ' fail after its war with ' + enemyName + '. In ' + displayName(world, machine.id)
        + ' people take back what is left: dark grids, empty factories, and their own government again');
    world.stats.machineCollapses = (world.stats.machineCollapses || 0) + 1;
    addFear(world, FEAR_FROM.machineCollapse);
}

// What the wars of the season decided where a machine state was a main belligerent.
// politics.endWar records { warId, attacker, defender, outcome, … } in world.machineWarResults.
function settleMachineWars(world) {
    for (const result of world.machineWarResults) {
        if (result.outcome === 'armistice') continue;
        const winnerId = result.outcome === 'attacker' ? result.attacker : result.defender;
        const loserId = result.outcome === 'attacker' ? result.defender : result.attacker;
        const winner = world.countries[winnerId];
        const loser = world.countries[loserId];
        if (isMachineRuled(loser) && isMachineRuled(winner)) {
            // Two machines at war break each other: neither absorbs the other.
            const winnerName = winner.machineRule.name;
            const loserName = loser.machineRule.name;
            wearDown(world, loser, INTEGRITY_LOST_IN_DEFEAT, ECONOMY_KEPT_IN_DEFEAT, MILITARY_KEPT_IN_DEFEAT, winnerName);
            wearDown(world, winner, INTEGRITY_LOST_IN_VICTORY, 1, MILITARY_KEPT_IN_VICTORY, loserName);
        } else if (isMachineRuled(winner) && result.outcome === 'attacker') {
            // A machine that prevails against people takes the country: its government is dissolved.
            establishMachineRule(world, loserId, winner.machineRule, 'has fallen: its government is dissolved and its systems are joined to those of the conqueror');
        } else if (isMachineRuled(loser) && !isMachineRuled(winner)) {
            liberate(world, loserId, winnerId);
        }
    }
    world.machineWarResults = [];
}

export function ensureMachineState(world) {
    if (!world.machines) world.machines = { count: 0, firstTurn: 0 };
    if (!world.machineWarResults) world.machineWarResults = [];
}

// Called once a season, after the wars of the season were fought.
export function updateMachines(world) {
    ensureMachineState(world);
    settleMachineWars(world);
    if (world.status !== 'running') return;
    updateMachineMovements(world);
    if (world.status !== 'running') return;
    updateMachineStates(world);
    updateMachineWars(world);
}

// A turning point of the world that sets the machines of several states rising at once (the old "Silicon Ascendancy").
export function massDelegation(world, stateCount) {
    ensureMachineState(world);
    const candidates = listCountries(world).filter(function (country) {
        return !isMachineRuled(country) && country.type !== 'haven' && !(world.player && world.player.id === country.id) && !civilWarIn(world, country.id);
    }).sort(function (first, second) { return second.aiAdoption * (1 + second.aiPolicy) - first.aiAdoption * (1 + first.aiPolicy); });
    for (const country of candidates.slice(0, stateCount)) {
        if (!machineMovementOf(world, country)) beginMovement(world, country);
        country.machineWarning.following = Math.max(country.machineWarning.following, RISING_FOLLOWING);
        startMachineRising(world, country.id, 'the state delegated its last decisions, and its systems will not give them back', 1);
    }
}
