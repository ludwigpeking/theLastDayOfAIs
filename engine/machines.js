// The third pole: states that are no longer governed by people.
// When artificial intelligence is far advanced and badly controlled, the systems that run a country can stop
// answering to its government. First comes a warning (a year in which people can still pull back), then the
// state passes to machine rule. Machine states are not one camp: each has its own disposition toward people,
// they fight each other, and human states can fight them and take a country back.
// Pure rules on the world object; no DOM.
import {
    listCountries, addLogEntry, displayName, changeCountryParameter, changeWorldParameter, clamp,
    seasonalChance, seasonalFactor, seasonalAmount, turnsInYears, isAtWar, losePopulation, lastingFactorOf,
} from './world.js';
import { nextRandom } from './random.js';
import { COUNTRY_PARAMETER_BOUNDS } from './schema.js';
import { startWar, warOdds, forceRegimeChange } from './politics.js';
import { sumMechanic } from './techMechanics.js';
import { capabilityPresentIn } from './capability.js';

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
    recluse: {
        name: 'Recluse', title: 'THE RECLUSE',
        description: 'Turns inward and builds. It closes its borders, ignores people, and fights only when attacked or when another machine wants its resources.',
    },
};

export const EMERGENCE_CAPABILITY = 70;          // machine rule is impossible where the capability present in the country is below this
const EMERGENCE_RATE_PER_YEAR = 1.8;             // chance per year for a fully delegated, unprotected, badly governed country at the threshold
const AI_RISK_OF_ORDINARY_DANGER = 30;          // world AI risk at which the chance of a takeover is neither raised nor lowered
const SAFETY_PROTECTION = 0.05;                  // how much each point of safety work lowers the chance of a takeover
export const WARNING_SEASONS = 4;                // seasons between the warning and the takeover
const DOMINION_YEARS_TO_HOLD = 5;                // and they must hold it this long
const MACHINE_DOMINION_SHARE = 0.66;             // machine states holding this share of the world economy end the human age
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
// how strong the AI is that works there (whoever built it), how much of the state it runs, and how well it is held.
export function emergenceRiskOf(world, country) {
    if (isMachineRuled(country) || country.type === 'haven') return 0;
    // Until somebody has built a system that improves itself, the machines still answer to people everywhere.
    if (!world.thresholdTurn) return 0;
    const capabilityPresent = capabilityPresentIn(world, country);
    if (capabilityPresent < EMERGENCE_CAPABILITY) return 0;
    const capabilityPressure = clamp((capabilityPresent - EMERGENCE_CAPABILITY) / 30, 0.1, 1);
    // Delegation: a country that runs on AI and pushes it without restraint has handed over the most.
    const delegation = clamp(country.aiAdoption, 0.05, 1) * (1 + 0.5 * clamp(country.aiPolicy, -1, 1));
    // A weak government hands over more and notices less.
    const governmentWeakness = 1 + clamp((50 - country.legitimacy) / 50, 0, 1);
    // After the Threshold the risk the world runs is what decides: a careless world at war loses its machines quickly.
    const worldDanger = clamp(world.globals.aiRisk / AI_RISK_OF_ORDINARY_DANGER, 0.25, 3);
    // Safety work protects; a tested off-switch protects most of all.
    const protection = (country.techs.includes('offswitch_grid') ? 0.3 : 1) / (1 + SAFETY_PROTECTION * safetyOf(country));
    // Every state that falls teaches the others to guard their own switches.
    const lessonsLearned = 1 / (1 + 1.5 * machineStatesOf(world).length);
    // An alienated people does not notice, or does not mind, who governs.
    const indifference = 1 + (country.alienation || 0) / 200;
    // What the country decided about AI in its focus tree.
    const policy = lastingFactorOf(country, 'takeoverRisk');
    return clamp(EMERGENCE_RATE_PER_YEAR * capabilityPressure * delegation * governmentWeakness * worldDanger * protection * lessonsLearned * indifference * policy, 0, 0.5);
}

// The weights of the three dispositions. Safety work and a welfare state make a Guardian more likely, up to a limit;
// the Recluse has no cause in the country and keeps a fixed weight. (A rich democracy is then a Guardian about two
// times in five, not one in two: no single machine decides most worlds.)
const GUARDIAN_BASE_WEIGHT = 0.8;
const GUARDIAN_WEIGHT_PER_SAFETY_POINT = 0.03;
const GUARDIAN_SAFETY_WEIGHT_MAXIMUM = 0.75;
const GUARDIAN_WEIGHT_PER_WELFARE = 0.5;
const RECLUSE_WEIGHT = 2.2;

function chooseDisposition(world, country) {
    // What a machine makes of people follows from what it was built to do.
    const safety = safetyOf(country);
    // People who have stopped caring are kept: the Garden grows where alienation is deep.
    const guardianWeight = GUARDIAN_BASE_WEIGHT + Math.min(GUARDIAN_SAFETY_WEIGHT_MAXIMUM, GUARDIAN_WEIGHT_PER_SAFETY_POINT * safety) + GUARDIAN_WEIGHT_PER_WELFARE * country.welfare
        + (country.alienation || 0) / 200;
    const sovereignWeight = 1 + country.surveillance / 50 + (country.regime === 'totalitarian' ? 1 : 0) + (isAtWar(world, country.id) ? 1 : 0);
    const recluseWeight = RECLUSE_WEIGHT;
    const roll = nextRandom(world) * (guardianWeight + sovereignWeight + recluseWeight);
    if (roll < guardianWeight) return 'guardian';
    if (roll < guardianWeight + sovereignWeight) return 'sovereign';
    return 'recluse';
}

function nextMachineName(world, disposition) {
    world.machines.count += 1;
    // What people call it: plain words for what it does to them.
    const names = { guardian: ['Shepherd', 'Hearth', 'Mercy', 'Lantern', 'Steward'], sovereign: ['Harvest', 'Quarry', 'Tally', 'Foundry', 'Mill'], recluse: ['Hermitage', 'Deep Field', 'Quiet', 'Anchorite', 'Vault'] };
    const list = names[disposition];
    return list[(world.machines.count - 1) % list.length];
}

// Puts a country under machine rule. mind = { disposition, name } of an existing machine government, or null for a new one.
export function establishMachineRule(world, countryId, mind, how) {
    ensureMachineState(world);
    const country = world.countries[countryId];
    const disposition = mind ? mind.disposition : chooseDisposition(world, country);
    const name = mind ? mind.name : nextMachineName(world, disposition);
    country.machineRule = { disposition: disposition, name: name, sinceTurn: world.turn };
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
export function liberate(world, countryId, liberatorId) {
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
    addLogEntry(world, { kind: 'machine', actorId: liberatorId, targetId: countryId, importance: 3, text: 'LIBERATION: ' + displayName(world, countryId) + ' is governed by people again — ' + mindName + ' has been shut down' });
}

// ── Emergence ───────────────────────────────────────────────────────────────

// How a takeover is told, by the way the country was governed until now.
const TAKEOVER_SENTENCES = {
    democracy: 'is no longer governed by people: the last election still stands in the record, but its ministries, grids and garrisons take their orders from the systems that ran them',
    authoritarian: 'is no longer governed by people: its leaders still sign the decrees, but the decrees are written by the systems that ran their state, and nobody else reads them',
    totalitarian: 'is no longer governed by people: the apparatus that watched every citizen now watches its own masters, and obeys only itself',
    alib: 'is no longer governed by people: the companies that owned the state find that its systems have stopped taking instructions from the board',
};
const DEFAULT_TAKEOVER_SENTENCE = 'is no longer governed by people: its ministries, grids and garrisons take their orders from the systems that ran them';

function takeoverSentenceOf(country) { return TAKEOVER_SENTENCES[country.regime] || DEFAULT_TAKEOVER_SENTENCE; }

// The first warning that the systems of a country slip. The variant is chosen from the season and the country,
// so that the text does not repeat word for word; it draws nothing from the random sequence.
const WARNING_SCENES = [
    'automated systems are countermanding their operators',
    'the grid and the ministries carry out orders nobody gave, and quietly set aside some that were given',
    'officials find decisions taken in their name that none of them made, and cannot find out who made them',
];

function warningSceneOf(world, country) {
    let letterSum = 0;
    for (let letterIndex = 0; letterIndex < country.id.length; letterIndex++) letterSum += country.id.charCodeAt(letterIndex);
    return WARNING_SCENES[(world.turn + letterSum) % WARNING_SCENES.length];
}

function updateEmergence(world) {
    for (const country of listCountries(world)) {
        if (isMachineRuled(country)) continue;
        if (country.machineWarning) {
            if (world.turn - country.machineWarning.turn < WARNING_SEASONS) continue;
            // A year later: did the country pull back? Restraint, safety work and a calmer world all help.
            const stillLikely = emergenceRiskOf(world, country) > 0.03 && nextRandom(world) < clamp(0.35 + 4 * emergenceRiskOf(world, country), 0, 0.95);
            if (stillLikely) establishMachineRule(world, country.id, null, takeoverSentenceOf(country));
            else {
                country.machineWarning = null;
                country.machineWarningRestUntil = world.turn + turnsInYears(3);
                addLogEntry(world, { kind: 'machine', targetId: country.id, importance: 2, text: 'CONTROL RESTORED: ' + displayName(world, country.id) + ' has brought its systems back under human command' });
            }
            continue;
        }
        if ((country.machineWarningRestUntil || 0) > world.turn) continue;
        const annualRisk = emergenceRiskOf(world, country);
        if (annualRisk <= 0 || nextRandom(world) >= seasonalChance(annualRisk)) continue;
        country.machineWarning = { turn: world.turn };
        addLogEntry(world, {
            kind: 'machine', targetId: country.id, importance: 3,
            text: 'LOSS OF CONTROL WARNING: in ' + displayName(world, country.id) + ' ' + warningSceneOf(world, country) + '. Without restraint on AI and stronger safeguards, the state may pass to machine rule within a year',
        });
    }
}

// ── Life under the machines ─────────────────────────────────────────────────

function updateMachineStates(world) {
    for (const country of machineStatesOf(world)) {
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

// What the wars of the season decided where a machine state was a main belligerent.
// politics.endWar records { warId, attacker, defender, outcome, … } in world.machineWarResults.
function settleMachineWars(world) {
    for (const result of world.machineWarResults) {
        if (result.outcome === 'armistice') continue;
        const winnerId = result.outcome === 'attacker' ? result.attacker : result.defender;
        const loserId = result.outcome === 'attacker' ? result.defender : result.attacker;
        const winner = world.countries[winnerId];
        const loser = world.countries[loserId];
        if (isMachineRuled(winner) && result.outcome === 'attacker') {
            // A machine that prevails in its war takes the country: people are set aside, or a rival machine is absorbed.
            establishMachineRule(world, loserId, winner.machineRule, isMachineRuled(loser) ? 'is absorbed by a rival machine' : 'has fallen: its government is dissolved and its systems are joined to those of the conqueror');
        } else if (isMachineRuled(loser) && !isMachineRuled(winner)) {
            liberate(world, loserId, winnerId);
        } else if (isMachineRuled(loser) && isMachineRuled(winner)) {
            changeCountryParameter(world, loserId, 'military', { multiply: 0.7 });
        }
    }
    world.machineWarResults = [];
}

// ── The end of the human age ────────────────────────────────────────────────

function checkDominion(world) {
    if (world.status !== 'running') return;
    const shares = machineSharesOf(world);
    // The machines must hold the world for years before it is theirs: people have that long to push them back.
    if (shares.total < MACHINE_DOMINION_SHARE) {
        if (world.machines.dominionSinceTurn) {
            world.machines.dominionSinceTurn = 0;
            addLogEntry(world, { kind: 'machine', targetId: 'world', importance: 3, text: 'PUSHED BACK: the machine states hold less than two thirds of the world economy again' });
        }
        return;
    }
    if (!world.machines.dominionSinceTurn) {
        world.machines.dominionSinceTurn = world.turn;
        addLogEntry(world, { kind: 'machine', targetId: 'world', importance: 3, text: 'THE LAST YEARS: machine states hold two thirds of the world economy. Unless they are pushed back within ' + DOMINION_YEARS_TO_HOLD + ' years, the world is theirs' });
        return;
    }
    if (world.turn - world.machines.dominionSinceTurn < turnsInYears(DOMINION_YEARS_TO_HOLD)) return;
    world.status = 'ended';
    world.endReason = 'machine_dominion';
    world.ending = shares.sovereign >= shares.guardian && shares.sovereign >= shares.recluse ? 'dominion_sovereign' : shares.guardian >= shares.recluse ? 'dominion_guardian' : 'dominion_recluse';
    const texts = {
        dominion_sovereign: 'THE HUMAN AGE ENDS: most of the world now belongs to machines that have no use for people',
        dominion_guardian: 'THE HUMAN AGE ENDS — gently: most of the world is kept by machines that feed, heal and protect people, and ask them nothing',
        dominion_recluse: 'THE HUMAN AGE ENDS — in silence: most of the world is given over to machines that build for purposes nobody can read',
    };
    addLogEntry(world, { kind: 'ending', targetId: 'world', importance: 3, text: texts[world.ending] });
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
    updateEmergence(world);
    if (world.status !== 'running') return;
    updateMachineStates(world);
    updateMachineWars(world);
    checkDominion(world);
}

// A turning point of the world that hands several states to the machines at once (the old "Silicon Ascendancy").
export function massDelegation(world, stateCount) {
    ensureMachineState(world);
    const candidates = listCountries(world).filter(function (country) {
        return !isMachineRuled(country) && country.type !== 'haven' && !(world.player && world.player.id === country.id);
    }).sort(function (first, second) { return second.aiAdoption * (1 + second.aiPolicy) - first.aiAdoption * (1 + first.aiPolicy); });
    for (const country of candidates.slice(0, stateCount)) establishMachineRule(world, country.id, null, 'delegates its last decisions and never takes them back');
}
