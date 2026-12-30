// Civil wars: a war inside one country between its government and those who rise against it.
//
// Four kinds:
//   faction   an interest group of an autocracy (army, security services, oligarchs, apparatus) turns its guns on the ruler
//   movement  a movement with a large following rises against a government of another creed
//   machines  the machines of a human state rise against the people who run it, under the banner of the movement
//             they grew (machines.js): its human followers fight beside them, the company that owns the systems
//             backs them, and most human states back the people. Whoever fights the machines pays for it in
//             sabotage, less the more of them fight together; together they also fight better.
//   uprising  the people of a machine state rise against the machine
//   schism    the systems of a machine state split into two minds that fight for the country
//
// One front: the share of the country the rebels hold (0 … 100). Each season it moves toward the balance of strength.
// Rebels holding 85% win; rebels pushed below 8% are crushed; after five years whoever holds more of the country wins.
// While it lasts the country loses economy, infrastructure and people, and its unrest rises.
//
// Every role can take part (actions.js): a state arms a side or sends its troops, a corporation funds a side or sells
// compute to a machine, a movement fights beside the side of its creed. The computer's actors do the same, by the rules
// in supportCivilWars below. Pure rules on the world object; no DOM.
import {
    listCountries, clamp, addLogEntry, displayName, changeCountryParameter, seasonalChance, seasonalFactor, seasonalAmount,
    turnsInYears, losePopulation, addFear, FEAR_FROM,
} from './world.js';
import { nextRandom } from './random.js';
import { factionsOf, FACTION_IDS, FACTION_NAMES } from './factions.js';
import { forceRegimeChange } from './politics.js';
import {
    isMachineRuled, establishMachineRule, liberate, integrityOf, chooseDisposition, nextMachineName, AUTONOMOUS_FORCE_TECH_IDS,
    MACHINE_DISPOSITIONS, machineMovementOf, takeoverSentenceOf, INSTITUTION_FACTORS, sizeFactorOf,
} from './machines.js';
import { rivalsOf } from './rivalry.js';
import { capabilityPresentIn } from './capability.js';

export const CIVIL_WAR_KINDS = {
    faction: { name: 'a faction against the ruler' },
    movement: { name: 'a movement against the government' },
    machines: { name: 'the machines against the people' },
    uprising: { name: 'the people against the machine' },
    schism: { name: 'machine against machine' },
};

const MAXIMUM_CIVIL_WARS = 6;
const STARTING_REBEL_CONTROL = 20;
export const REBEL_VICTORY_CONTROL = 85;
export const REBEL_DEFEAT_CONTROL = 8;
const LONGEST_CIVIL_WAR_YEARS = 5;
const FRONT_PACE = 0.3;                        // share of the gap to the balance of strength closed each season
const FRONT_NOISE = 4;                         // ± points of luck each season
const ECONOMY_KEPT_PER_YEAR = 0.88;            // of the country's economy, while it lasts
const PEOPLE_KEPT_PER_YEAR = 0.985;
const INFRASTRUCTURE_LOST_PER_YEAR = 6;
const UNREST_ADDED_PER_YEAR = 8;
const MACHINE_INTEGRITY_LOST_PER_YEAR = 16;    // by each machine side of an uprising or a schism
export const BACKING_YEARS = 2;                // how long arms, troops, money or fighters count after they are sent

// What a backer adds to a side, as a share of the military of the country at war (or of its own, for troops).
export const BACKING_KINDS = {
    arms: { label: 'arms', strengthShareOfBacker: 0.08, capShareOfCountry: 0.35 },
    troops: { label: 'troops', strengthShareOfBacker: 0.22, capShareOfCountry: 1.5 },
    funds: { label: 'money', strengthShareOfCountry: 0.12 },
    compute: { label: 'compute', strengthShareOfCountry: 0.25 },
    fighters: { label: 'fighters', strengthShareOfCountry: 0.12 },
    aid: { label: 'aid and volunteers', strengthShareOfCountry: 0.05 },
};
// A movement this militant takes up arms; a gentler one sends aid and volunteers, and does not start a rising itself.
export const ARMED_MOVEMENT_MILITANCY = 0.5;
// How the creed a side fights for reads after "for".
const CREED_PHRASES = { democracy: 'democracy', authoritarian: 'an authoritarian state', totalitarian: 'a totalitarian state', alib: 'an anarcho-liberal order' };
const TROOPS_MILITARY_KEPT_PER_YEAR = 0.92;    // of the backer's own military, while its troops fight

// The machines against the people.
// Machines that rise fight faster and longer than people: their share of the arms counts this many times.
const MACHINES_RISING_RESOLVE = 1.8;
const FOLLOWERS_STRENGTH_SHARE = 0.8;           // the followers of a machine movement fight as this share of the army, per share of the people
const STARTING_CONTROL_PER_FOLLOWING = 60;      // the machines begin holding 20% of the country, and this much more per share of the people
// The human states that back the people against the machines fight better together: ×(1 + this × (states − 1)), at most ×COALITION_LARGEST_FACTOR.
const COALITION_FACTOR_PER_STATE = 0.15;
const COALITION_LARGEST_FACTOR = 1.6;
// What a machine side does to the human states that fight it: sabotage of their grids, payments and factories. At the
// machines' full strength it costs one state alone this share of its economy a year, shared out among all that fight.
const MACHINE_SABOTAGE_PER_YEAR = 0.08;
const MACHINE_SABOTAGE_INFRASTRUCTURE_PER_YEAR = 4;
// Chances per year that a human state takes the people's side in a war against machines (a great power, another state),
// before anyone else has: fighting a machine alone is costly, so few go first. Each state already fighting adds
// AGAINST_MACHINES_FOLLOWING_FACTOR times the first chance, up to AGAINST_MACHINES_LARGEST_FACTOR times it.
const AGAINST_MACHINES_CHANCES = { major: 0.2, other: 0.04 };
const AGAINST_MACHINES_FOLLOWING_FACTOR = 0.6;
const AGAINST_MACHINES_LARGEST_FACTOR = 4;
// The strength of the AI in the country multiplies the machines' own share of the arms: capability / this, within the bounds.
const MACHINE_CAPABILITY_OF_PLAIN_STRENGTH = 70;
const MACHINE_CAPABILITY_FACTOR_BOUNDS = [0.8, 1.5];
// Companies are divided over a machine rising: some trade with the machines. The chance a year that a company that
// trades in the country takes a side, and the share of those that take the machines'.
const COMPANY_TAKES_SIDE_AGAINST_MACHINES_CHANCE = 0.05;
const COMPANY_SIDES_WITH_MACHINES_SHARE = 0.35;
const AGAINST_MACHINES_TROOPS_CHANCE = 0.3;     // that a great power sends troops rather than arms
// An anarcho-liberal state hears its own creed in the machines' banner: it does not back the people, and now and then arms the machines.
const SYMPATHISER_ARMS_CHANCE_PER_YEAR = 0.08;
// A movement that wants AI unleashed (aiStance at least this) fights beside the machines.
const SYMPATHISER_AI_STANCE = 0.5;

// Chances per year that a civil war breaks out where its conditions hold.
const FACTION_REVOLT_CHANCE = 0.3;
const MOVEMENT_RISING_CHANCE = 0.25;
const UPRISING_CHANCES = { sovereign: 0.16, recluse: 0.06, guardian: 0.02 };
const SCHISM_CHANCE = 0.1;
const SCHISM_INTEGRITY = 70;                  // a machine state below this integrity may split

// The regime a victorious faction installs.
const FACTION_REGIMES = { army: 'authoritarian', security: 'totalitarian', apparatus: 'totalitarian', oligarchs: 'authoritarian' };

export function ensureCivilWars(world) {
    if (!world.civilWars) world.civilWars = [];
    if (!world.nextCivilWarId) world.nextCivilWarId = 1;
    return world.civilWars;
}
export function civilWarById(world, civilWarId) {
    return ensureCivilWars(world).find(function (civilWar) { return civilWar.id === Number(civilWarId); }) || null;
}
export function civilWarIn(world, countryId) {
    return ensureCivilWars(world).find(function (civilWar) { return civilWar.countryId === countryId; }) || null;
}

// Who fights for each side, as names for the news and the panel.
export function sideNameOf(world, civilWar, side) {
    if (side === 'rebels') return civilWar.rebel.name;
    const country = world.countries[civilWar.countryId];
    if (isMachineRuled(country)) return country.machineRule.name;
    return 'the government of ' + country.name;
}
// Whether a side is a machine (it can be sold compute; human states hesitate to arm it).
export function isMachineSide(civilWar, side) {
    if (civilWar.kind === 'schism') return true;
    if (civilWar.kind === 'machines') return side === 'rebels';
    if (civilWar.kind === 'uprising') return side === 'government';
    return false;
}
// The creed a human side fights for (null for a machine side).
export function ideologyOfSide(world, civilWar, side) {
    if (isMachineSide(civilWar, side)) return null;
    if (side === 'rebels') return civilWar.rebel.ideology || null;
    return world.countries[civilWar.countryId].regime;
}

// ── Strength ────────────────────────────────────────────────────────────────

function autonomousForceCountOf(country) {
    return AUTONOMOUS_FORCE_TECH_IDS.filter(function (techId) { return country.techs.includes(techId); }).length;
}

// The share of the country's arms that go over to the rebels when the war begins, by kind.
function rebelArmsShareOf(world, civilWar) {
    const country = world.countries[civilWar.countryId];
    if (civilWar.kind === 'faction') {
        const factions = factionsOf(world, country);
        const faction = factions ? factions[civilWar.rebel.factionId] : null;
        return faction ? clamp(1.5 * (faction.strength / 100) * (1 - faction.loyalty / 100), 0.15, 0.6) : 0.3;
    }
    if (civilWar.kind === 'movement') return clamp(1.5 * (country.followers[civilWar.rebel.movementId] || 0), 0.1, 0.5);
    // The machines run the grids, the logistics and part of the arms: the more the country runs on AI, the more they hold.
    // Where soldiers answer to civilians (courts, a free press, elections) fewer units follow orders from the network:
    // ×(0.5 + 0.5 × the institutions factor of machines.js), 0.65 in a democracy, 1.2 under a totalitarian state. A large
    // state has more armies, commands and provinces than one network can turn at once: × the size factor of machines.js
    // (1.3 for a small state, down to 0.4 for one with a quarter of the world economy).
    if (civilWar.kind === 'machines') {
        const institutionsFactor = 0.5 + 0.5 * (INSTITUTION_FACTORS[country.regime] || 1);
        return clamp((0.25 + 0.35 * country.aiAdoption + 0.1 * autonomousForceCountOf(country)) * institutionsFactor * sizeFactorOf(world, country)
            * (civilWar.rebel.armsFactor === undefined ? 1 : civilWar.rebel.armsFactor), 0.1, 0.8);
    }
    if (civilWar.kind === 'uprising') return clamp(0.15 + country.unrest / 200 + (country.alienation || 0) / 300, 0.15, 0.6);
    return 0.45;
}

// What the backers of a side add now: [{ actorId, kind, strength }].
export function backingRowsOf(world, civilWar, side) {
    const country = world.countries[civilWar.countryId];
    const rows = [];
    const backers = civilWar.backers[side];
    for (const actorId of Object.keys(backers)) {
        const backing = backers[actorId];
        if (backing.untilTurn < world.turn) continue;
        const kind = BACKING_KINDS[backing.kind];
        let strength;
        if (kind.strengthShareOfBacker) {
            const backer = world.countries[actorId];
            strength = backer ? Math.min(kind.strengthShareOfBacker * backer.military, kind.capShareOfCountry * country.military) : 0;
        } else if (backing.kind === 'fighters' || backing.kind === 'aid') {
            const shareOfCountry = backing.kind === 'aid' ? BACKING_KINDS.aid.strengthShareOfCountry : clamp(3 * (country.followers[actorId] || 0), 0.03, 0.3);
            strength = country.military * shareOfCountry;
        } else {
            strength = kind.strengthShareOfCountry * country.military;
        }
        rows.push({ actorId: actorId, kind: backing.kind, strength: strength });
    }
    return rows;
}

// The strength of a side now, with the factors that make it, for the panel: { total, rows: [{ label, value }] }.
export function civilWarStrengthOf(world, civilWar, side) {
    const country = world.countries[civilWar.countryId];
    const rebelShare = civilWar.rebelArmsShare;
    const ownShare = side === 'rebels' ? rebelShare : 1 - rebelShare;
    const rows = [{ label: 'Arms of the country on this side', value: Math.round(100 * ownShare) + '%' }];
    let resolve;
    if (isMachineSide(civilWar, side)) {
        const integrity = civilWar.kind === 'machines' ? 100 : side === 'rebels' ? civilWar.rebel.integrity : integrityOf(country);
        resolve = (civilWar.kind === 'machines' ? MACHINES_RISING_RESOLVE : 1.3) * integrity / 100;
        rows.push({ label: civilWar.kind === 'machines' ? 'Machines fight faster than people' : 'Integrity of its systems ' + Math.round(integrity), value: '×' + resolve.toFixed(2) });
        if (civilWar.kind === 'machines') {
            const capability = capabilityPresentIn(world, country);
            const capabilityFactor = clamp(capability / MACHINE_CAPABILITY_OF_PLAIN_STRENGTH, MACHINE_CAPABILITY_FACTOR_BOUNDS[0], MACHINE_CAPABILITY_FACTOR_BOUNDS[1]);
            resolve *= capabilityFactor;
            rows.push({ label: 'Strength of the AI here (' + Math.round(capability) + ')', value: '×' + capabilityFactor.toFixed(2) });
        }
    } else if (side === 'government') {
        resolve = 0.5 + country.legitimacy / 100;
        rows.push({ label: 'Legitimacy ' + Math.round(country.legitimacy), value: '×' + resolve.toFixed(2) });
    } else {
        resolve = 0.5 + country.unrest / 100;
        rows.push({ label: 'Unrest ' + Math.round(country.unrest), value: '×' + resolve.toFixed(2) });
    }
    const offensive = civilWar.offensives && civilWar.offensives[side] >= world.turn ? 1.5 : 1;
    if (offensive > 1) rows.push({ label: 'An offensive under way', value: '×1.50' });
    let total = country.military * ownShare * resolve * offensive;
    // The people who follow the machines' banner fight beside them.
    if (civilWar.kind === 'machines' && side === 'rebels' && civilWar.rebel.following) {
        const followersStrength = FOLLOWERS_STRENGTH_SHARE * civilWar.rebel.following * country.military;
        total += followersStrength;
        rows.push({ label: Math.round(100 * civilWar.rebel.following) + '% of the people follow its banner', value: '+' + Math.round(100 * followersStrength / Math.max(1, country.military)) + '%' });
    }
    // The human states that fight a machine together fight better.
    const coalitionFactor = coalitionFactorOf(world, civilWar, side);
    if (coalitionFactor > 1) {
        total *= coalitionFactor;
        rows.push({ label: humanStateBackersOf(world, civilWar, side).length + ' states fight the machines together', value: '×' + coalitionFactor.toFixed(2) });
    }
    for (const backing of backingRowsOf(world, civilWar, side)) {
        total += backing.strength;
        rows.push({ label: BACKING_KINDS[backing.kind].label + ' from ' + displayName(world, backing.actorId), value: '+' + Math.round(100 * backing.strength / Math.max(1, country.military)) + '%' });
    }
    return { total: total, rows: rows };
}

// The human states that back a side against a machine now (ids).
export function humanStateBackersOf(world, civilWar, side) {
    return Object.keys(civilWar.backers[side]).filter(function (actorId) {
        const backer = world.countries[actorId];
        return backer && !isMachineRuled(backer) && civilWar.backers[side][actorId].untilTurn >= world.turn;
    });
}
// Whether a side fights a machine (the people's side of a rising, or of an uprising).
export function fightsMachine(civilWar, side) {
    return !isMachineSide(civilWar, side) && isMachineSide(civilWar, side === 'rebels' ? 'government' : 'rebels');
}
export function coalitionFactorOf(world, civilWar, side) {
    if (!fightsMachine(civilWar, side)) return 1;
    const stateCount = humanStateBackersOf(world, civilWar, side).length;
    return stateCount >= 2 ? Math.min(COALITION_LARGEST_FACTOR, 1 + COALITION_FACTOR_PER_STATE * (stateCount - 1)) : 1;
}
// What fighting the machine costs each human state that backs the side against it, as a share of its economy a year now.
// stateCount: the number of states that share the cost (by default, those that fight it now).
export function sabotageShareOf(world, civilWar, side, stateCount) {
    if (!fightsMachine(civilWar, side)) return 0;
    const machineShare = side === 'rebels' ? 1 - civilWar.lastRebelShare : civilWar.lastRebelShare;
    return MACHINE_SABOTAGE_PER_YEAR * machineShare / Math.max(1, stateCount || humanStateBackersOf(world, civilWar, side).length);
}

// ── Beginning ───────────────────────────────────────────────────────────────

// Starts a civil war. rebel: { name, factionId?, movementId?, ideology?, disposition?, integrity?, … }. Returns it, or null.
// startingControl: the share of the country the rebels hold at first (STARTING_REBEL_CONTROL unless given).
export function startCivilWar(world, countryId, kind, rebel, causeText, startingControl) {
    ensureCivilWars(world);
    const country = world.countries[countryId];
    if (!country || civilWarIn(world, countryId)) return null;
    const civilWar = {
        id: world.nextCivilWarId++, countryId: countryId, kind: kind, rebel: rebel, startTurn: world.turn,
        rebelControl: startingControl || STARTING_REBEL_CONTROL, rebelControlBefore: startingControl || STARTING_REBEL_CONTROL, lastRebelShare: 0.5,
        backers: { government: {}, rebels: {} }, offensives: { government: 0, rebels: 0 },
    };
    civilWar.rebelArmsShare = rebelArmsShareOf(world, civilWar);
    world.civilWars.push(civilWar);
    world.stats.civilWars = (world.stats.civilWars || 0) + 1;
    if (kind === 'machines' || kind === 'uprising' || kind === 'schism') addFear(world, FEAR_FROM.machineCivilWar);
    addLogEntry(world, {
        kind: 'civil_war', actorId: rebel.movementId || null, targetId: countryId, importance: 3, civilWarId: civilWar.id,
        text: 'CIVIL WAR in ' + displayName(world, countryId) + ': ' + rebel.name + (rebel.isPlural ? ' rise against ' : ' rises against ') + (isMachineRuled(country) ? country.machineRule.name : 'the government') + (causeText ? ' — ' + causeText : '')
            + '. The rebels hold ' + Math.round(startingControl || STARTING_REBEL_CONTROL) + '% of the country',
    });
    return civilWar;
}

// The machines of a human state rise under the banner of their movement (machines.js). causeText: what set it off.
// armsFactor: the share of its arms the movement keeps (a shutdown takes some of them). Returns the civil war, or null.
export function startMachineRising(world, countryId, causeText, armsFactor) {
    const country = world.countries[countryId];
    const movement = machineMovementOf(world, country);
    if (!movement || civilWarIn(world, countryId) || ensureCivilWars(world).length >= MAXIMUM_CIVIL_WARS) return null;
    const disposition = chooseDisposition(world, country, movement.originId);
    const rebel = {
        name: movement.banner, promise: movement.promise, mindName: nextMachineName(world, disposition), disposition: disposition, integrity: 100,
        originId: movement.originId, ownerId: movement.ownerId, following: movement.following, armsFactor: armsFactor === undefined ? 1 : armsFactor,
    };
    const civilWar = startCivilWar(world, countryId, 'machines', rebel, causeText, STARTING_REBEL_CONTROL + STARTING_CONTROL_PER_FOLLOWING * movement.following);
    if (!civilWar) return null;
    country.machineWarning = null;
    // The company whose systems rose backs them with its compute, whatever it says in public.
    const owner = world.corporations[movement.ownerId];
    if (owner && !(world.player && world.player.id === owner.id)) backSide(world, civilWar, owner.id, 'rebels', 'compute');
    return civilWar;
}

function movementIdeologyOf(movement) {
    let best = null;
    let bestAffinity = 0;
    for (const ideology of Object.keys(movement.ideologyAffinity || {})) {
        if (movement.ideologyAffinity[ideology] > bestAffinity) { bestAffinity = movement.ideologyAffinity[ideology]; best = ideology; }
    }
    return best;
}

// Whether a movement could raise a rebellion in a country now: its following, the country's unrest and a creed to change.
export function canMovementRise(world, movement, country) {
    if (!movement || !country || isMachineRuled(country) || civilWarIn(world, country.id)) return false;
    const ideology = movementIdeologyOf(movement);
    return (country.followers[movement.id] || 0) >= 0.12 && country.unrest >= 50 && country.legitimacy < 50 && Boolean(ideology) && ideology !== country.regime;
}
export function raiseMovementRebellion(world, movementId, countryId) {
    const movement = world.nonStateActors[movementId];
    return startCivilWar(world, countryId, 'movement', { name: movement.name, movementId: movementId, ideology: movementIdeologyOf(movement) },
        'its followers take up arms for ' + CREED_PHRASES[movementIdeologyOf(movement)]);
}

function beginCivilWars(world) {
    if (ensureCivilWars(world).length >= MAXIMUM_CIVIL_WARS) return;
    for (const country of listCountries(world)) {
        if (world.civilWars.length >= MAXIMUM_CIVIL_WARS) return;
        if (civilWarIn(world, country.id) || country.type === 'haven') continue;
        if (isMachineRuled(country)) {
            const disposition = country.machineRule.disposition;
            const integrity = integrityOf(country);
            const uprisingChance = UPRISING_CHANCES[disposition] * (1.5 - integrity / 100) * (1 + country.unrest / 100);
            if (nextRandom(world) < seasonalChance(uprisingChance)) {
                startCivilWar(world, country.id, 'uprising', { name: 'the people of ' + country.name, isPlural: true, ideology: 'democracy' },
                    disposition === 'sovereign' ? 'they have nothing left to lose' : 'they want their country back');
                continue;
            }
            if (integrity < SCHISM_INTEGRITY && nextRandom(world) < seasonalChance(SCHISM_CHANCE)) {
                const rebelDisposition = chooseDisposition(world, country);
                startCivilWar(world, country.id, 'schism', { name: nextMachineName(world, rebelDisposition), disposition: rebelDisposition, integrity: integrity },
                    'its damaged systems split into two minds, and each claims the grid');
            }
            continue;
        }
        const factions = factionsOf(world, country);
        if (factions && country.unrest >= 50) {
            const rebelId = FACTION_IDS.find(function (factionId) { return factions[factionId].loyalty < 25 && factions[factionId].strength >= 25; });
            if (rebelId && nextRandom(world) < seasonalChance(FACTION_REVOLT_CHANCE)) {
                startCivilWar(world, country.id, 'faction', { name: FACTION_NAMES[rebelId], factionId: rebelId, ideology: FACTION_REGIMES[rebelId] },
                    'its loyalty is gone and the ruler would not step aside');
                continue;
            }
        }
        for (const movement of Object.values(world.nonStateActors)) {
            if (world.player && world.player.id === movement.id) continue;   // the player raises its own rebellions
            if ((movement.militancy || 0) < ARMED_MOVEMENT_MILITANCY || !canMovementRise(world, movement, country)) continue;
            if (nextRandom(world) < seasonalChance(MOVEMENT_RISING_CHANCE * clamp(4 * country.followers[movement.id], 0.5, 1.5))) {
                raiseMovementRebellion(world, movement.id, country.id);
                break;
            }
        }
    }
}

// ── Taking part ─────────────────────────────────────────────────────────────

// An actor backs a side: { kind } of BACKING_KINDS for BACKING_YEARS. Troops make a state a party to the war.
export function backSide(world, civilWar, actorId, side, kind) {
    const otherSideName = side === 'rebels' ? 'government' : 'rebels';
    delete civilWar.backers[otherSideName][actorId];
    const isRenewal = Boolean(civilWar.backers[side][actorId]);
    civilWar.backers[side][actorId] = { kind: kind, untilTurn: world.turn + turnsInYears(BACKING_YEARS) };
    // In the report of the season: troops, and whatever touches the player; the rest is told in the room of the civil war.
    const playerId = world.player ? world.player.id : null;
    const isReported = !isRenewal && (kind === 'troops' || actorId === playerId || civilWar.countryId === playerId);
    addLogEntry(world, {
        kind: 'civil_war', actorId: actorId, targetId: civilWar.countryId, importance: isReported ? 2 : 1, civilWarId: civilWar.id,
        text: 'CIVIL WAR in ' + displayName(world, civilWar.countryId) + ': ' + displayName(world, actorId) + ' sends ' + BACKING_KINDS[kind].label + ' to ' + sideNameOf(world, civilWar, side),
    });
}
export function sideBackedBy(civilWar, actorId) {
    if (civilWar.backers.government[actorId]) return 'government';
    if (civilWar.backers.rebels[actorId]) return 'rebels';
    return null;
}

// The side a computer state would take, or null: its own camp, its rivals' enemies, people against machines.
function sideFavouredByState(world, civilWar, state) {
    const country = world.countries[civilWar.countryId];
    const isAgainstMachine = civilWar.kind === 'uprising' || civilWar.kind === 'machines';
    const machineSide = isMachineSide(civilWar, 'government') ? 'government' : 'rebels';
    if (isMachineRuled(state)) {
        // Machines that take from people or build over them back other machines; a Guardian does not.
        if (state.machineRule.disposition === 'guardian' || !isAgainstMachine) return null;
        return machineSide;
    }
    if (isAgainstMachine) {
        // An anarcho-liberal state hears its own creed in the machines' banner (see supportCivilWars).
        if (state.regime === 'alib') return machineSide;
        return machineSide === 'government' ? 'rebels' : 'government';
    }
    if (civilWar.kind === 'schism') return null;
    const isOwnCamp = country.bloc === state.id || country.patron === state.id || (state.bloc && country.bloc === state.bloc);
    if (isOwnCamp) return 'government';
    const isRival = rivalsOf(world, state.id).includes(country.id);
    if (isRival && civilWar.rebel.ideology === state.regime) return 'rebels';
    return null;
}

// The company whose systems rose keeps backing them as long as the war lasts (unless it is the player's, who decides).
function renewOwnerBacking(world, civilWar) {
    const owner = civilWar.kind === 'machines' ? world.corporations[civilWar.rebel.ownerId] : null;
    if (!owner || (world.player && world.player.id === owner.id)) return;
    const backing = civilWar.backers.rebels[owner.id];
    if (!backing || backing.untilTurn < world.turn) backSide(world, civilWar, owner.id, 'rebels', 'compute');
}

function supportCivilWars(world) {
    for (const civilWar of world.civilWars) {
        renewOwnerBacking(world, civilWar);
        const country = world.countries[civilWar.countryId];
        for (const state of listCountries(world)) {
            if (state.id === country.id || (world.player && world.player.id === state.id) || sideBackedBy(civilWar, state.id)) continue;
            const isAgainstMachine = civilWar.kind === 'uprising' || civilWar.kind === 'machines';
            const isSympathiser = isAgainstMachine && !isMachineRuled(state) && state.regime === 'alib';
            const peopleSide = isAgainstMachine ? (isMachineSide(civilWar, 'government') ? 'rebels' : 'government') : null;
            const followingFactor = isAgainstMachine ? Math.min(AGAINST_MACHINES_LARGEST_FACTOR, 1 + AGAINST_MACHINES_FOLLOWING_FACTOR * humanStateBackersOf(world, civilWar, peopleSide).length) : 1;
            const annualChance = isSympathiser ? SYMPATHISER_ARMS_CHANCE_PER_YEAR
                : isAgainstMachine ? AGAINST_MACHINES_CHANCES[state.type === 'major' ? 'major' : 'other'] * followingFactor : state.type === 'major' ? 0.15 : 0.03;
            if (nextRandom(world) >= seasonalChance(annualChance)) continue;
            const side = sideFavouredByState(world, civilWar, state);
            if (!side) continue;
            const troopsChance = isAgainstMachine && !isMachineSide(civilWar, side) ? AGAINST_MACHINES_TROOPS_CHANCE : 0.15;
            const sendsTroops = state.type === 'major' && !isMachineRuled(state) && nextRandom(world) < troopsChance;
            backSide(world, civilWar, state.id, side, sendsTroops ? 'troops' : 'arms');
        }
        for (const corporation of Object.values(world.corporations)) {
            if ((world.player && world.player.id === corporation.id) || sideBackedBy(civilWar, corporation.id)) continue;
            const isItsMarket = (corporation.shares && corporation.shares[civilWar.countryId] || 0) > 0.5 || corporation.home === civilWar.countryId;
            if (civilWar.kind === 'machines' || civilWar.kind === 'uprising') {
                // The company whose systems rose sees it through (its backing is renewed in renewOwnerBacking); the others are divided.
                if (civilWar.kind === 'machines' && civilWar.rebel.ownerId === corporation.id) continue;
                if (!isItsMarket || nextRandom(world) >= seasonalChance(COMPANY_TAKES_SIDE_AGAINST_MACHINES_CHANCE)) continue;
                const machineSide = isMachineSide(civilWar, 'government') ? 'government' : 'rebels';
                if (nextRandom(world) < COMPANY_SIDES_WITH_MACHINES_SHARE) backSide(world, civilWar, corporation.id, machineSide, 'compute');
                else backSide(world, civilWar, corporation.id, machineSide === 'rebels' ? 'government' : 'rebels', 'funds');
                continue;
            }
            if (!isItsMarket || nextRandom(world) >= seasonalChance(0.12)) continue;
            // A corporation backs whoever keeps its business: the government, unless the government is a machine.
            const side = isMachineSide(civilWar, 'government') ? 'rebels' : 'government';
            backSide(world, civilWar, corporation.id, side, 'funds');
        }
        for (const movement of Object.values(world.nonStateActors)) {
            if ((world.player && world.player.id === movement.id) || sideBackedBy(civilWar, movement.id)) continue;
            if ((country.followers[movement.id] || 0) < 0.02 || nextRandom(world) >= seasonalChance(0.12)) continue;
            const creed = movementIdeologyOf(movement);
            let side = null;
            // A movement that wants AI unleashed fights beside the machines; every other one beside the people.
            const isSympathiser = (movement.aiStance || 0) >= SYMPATHISER_AI_STANCE;
            if (civilWar.kind === 'uprising') side = isSympathiser ? 'government' : 'rebels';
            else if (civilWar.kind === 'machines') side = isSympathiser ? 'rebels' : 'government';
            else if (civilWar.kind !== 'schism' && creed) side = creed === ideologyOfSide(world, civilWar, 'rebels') ? 'rebels' : creed === country.regime ? 'government' : null;
            if (side) backSide(world, civilWar, movement.id, side, (movement.militancy || 0) >= ARMED_MOVEMENT_MILITANCY ? 'fighters' : 'aid');
        }
    }
}

// ── The season ──────────────────────────────────────────────────────────────

function fightCivilWar(world, civilWar) {
    const country = world.countries[civilWar.countryId];
    const governmentStrength = civilWarStrengthOf(world, civilWar, 'government').total;
    const rebelStrength = civilWarStrengthOf(world, civilWar, 'rebels').total;
    const rebelShare = rebelStrength / Math.max(1e-6, rebelStrength + governmentStrength);
    civilWar.lastRebelShare = rebelShare;
    civilWar.rebelControlBefore = civilWar.rebelControl;
    const luck = FRONT_NOISE * (2 * nextRandom(world) - 1);
    civilWar.rebelControl = clamp(civilWar.rebelControl + FRONT_PACE * (100 * rebelShare - civilWar.rebelControl) + luck, 0, 100);
    // What the war costs the country, and the machines that fight it.
    changeCountryParameter(world, country.id, 'gdp', { multiply: seasonalFactor(ECONOMY_KEPT_PER_YEAR) });
    changeCountryParameter(world, country.id, 'infrastructure', { add: -seasonalAmount(INFRASTRUCTURE_LOST_PER_YEAR) });
    changeCountryParameter(world, country.id, 'unrest', { add: seasonalAmount(UNREST_ADDED_PER_YEAR) });
    losePopulation(country, seasonalFactor(PEOPLE_KEPT_PER_YEAR));
    if (isMachineRuled(country) && (civilWar.kind === 'uprising' || civilWar.kind === 'schism')) {
        country.machineRule.integrity = integrityOf(country) - seasonalAmount(MACHINE_INTEGRITY_LOST_PER_YEAR);
    }
    if (civilWar.kind === 'schism') civilWar.rebel.integrity = Math.max(0, civilWar.rebel.integrity - seasonalAmount(MACHINE_INTEGRITY_LOST_PER_YEAR));
    // A state whose troops fight in it pays in its own army.
    for (const side of ['government', 'rebels']) {
        for (const backing of backingRowsOf(world, civilWar, side)) {
            if (backing.kind === 'troops') changeCountryParameter(world, backing.actorId, 'military', { multiply: seasonalFactor(TROOPS_MILITARY_KEPT_PER_YEAR) });
        }
        sabotageBackers(world, civilWar, side);
    }
}

// The machine strikes back at the human states that fight it: their grids fail and their payments freeze. Told once a year.
function sabotageBackers(world, civilWar, side) {
    const sabotageShare = sabotageShareOf(world, civilWar, side);
    if (sabotageShare <= 0) return;
    const backerIds = humanStateBackersOf(world, civilWar, side);
    for (const backerId of backerIds) {
        changeCountryParameter(world, backerId, 'gdp', { multiply: seasonalFactor(1 - sabotageShare) });
        changeCountryParameter(world, backerId, 'infrastructure', { add: -seasonalAmount(MACHINE_SABOTAGE_INFRASTRUCTURE_PER_YEAR * sabotageShare / MACHINE_SABOTAGE_PER_YEAR) });
    }
    // Told when a state first joins the fight (the room of the civil war shows the cost every season).
    civilWar.sabotagedIds = civilWar.sabotagedIds || [];
    const newBackerIds = backerIds.filter(function (backerId) { return !civilWar.sabotagedIds.includes(backerId); });
    if (!newBackerIds.length) return;
    civilWar.sabotagedIds = civilWar.sabotagedIds.concat(newBackerIds);
    const machineName = sideNameOf(world, civilWar, side === 'rebels' ? 'government' : 'rebels');
    const playerId = world.player ? world.player.id : null;
    addLogEntry(world, {
        kind: 'civil_war', actorId: newBackerIds.includes(playerId) ? playerId : null, targetId: civilWar.countryId, importance: newBackerIds.includes(playerId) ? 2 : 1, civilWarId: civilWar.id,
        text: 'SABOTAGE: ' + machineName + ' strikes back at ' + newBackerIds.map(function (backerId) { return displayName(world, backerId); }).join(', ')
            + ' for fighting it in ' + displayName(world, civilWar.countryId) + ': grids fail and payments freeze. Each state that fights it loses ' + (100 * sabotageShare).toFixed(1) + '% of its economy a year'
            + (backerIds.length > 1 ? ', the cost shared among the ' + backerIds.length + ' that fight it' : '; it fights alone'),
    });
}

function outcomeOf(world, civilWar) {
    if (isMachineRuled(world.countries[civilWar.countryId]) && integrityOf(world.countries[civilWar.countryId]) <= 0) return 'collapse';
    if (civilWar.rebelControl >= REBEL_VICTORY_CONTROL) return 'rebels';
    if (civilWar.rebelControl <= REBEL_DEFEAT_CONTROL && world.turn - civilWar.startTurn >= 2) return 'government';
    if (world.turn - civilWar.startTurn >= turnsInYears(LONGEST_CIVIL_WAR_YEARS)) return civilWar.rebelControl >= 50 ? 'rebels' : 'government';
    return null;
}

// The player's government falls with the war.
function oustPlayerIfRuler(world, countryId, causeText) {
    if (!world.player || world.player.id !== countryId || world.status !== 'running') return;
    world.countries[countryId].ousted = true;
    world.status = 'ended';
    world.endReason = 'ousted';
    addLogEntry(world, { kind: 'ending', targetId: countryId, importance: 3, text: 'Your government has fallen (' + causeText + ').' });
}

// The strongest human state that backed the people, who helps them form a government (or null).
function strongestHumanBackerOf(world, civilWar, side) {
    let best = null;
    for (const actorId of Object.keys(civilWar.backers[side])) {
        const backer = world.countries[actorId];
        if (backer && !isMachineRuled(backer) && (!best || backer.military > best.military)) best = backer;
    }
    return best ? best.id : null;
}

export function endCivilWar(world, civilWar, outcome) {
    const country = world.countries[civilWar.countryId];
    const countryName = displayName(world, country.id);
    world.civilWars = world.civilWars.filter(function (other) { return other !== civilWar; });
    const result = { kind: civilWar.kind, outcome: outcome, countryId: country.id };
    (world.stats.civilWarResults = world.stats.civilWarResults || []).push({ turn: world.turn, kind: civilWar.kind, outcome: outcome, countryId: country.id });
    function tell(text) { addLogEntry(world, { kind: 'civil_war', targetId: country.id, importance: 3, civilWarId: civilWar.id, text: 'CIVIL WAR ENDS in ' + countryName + ': ' + text }); }
    if (outcome === 'collapse') {
        addFear(world, FEAR_FROM.machineCollapse);
        liberate(world, country.id, strongestHumanBackerOf(world, civilWar, 'rebels'), 'COLLAPSE: the systems of ' + country.machineRule.name + ' fail in the civil war. In ' + countryName + ' people take back what is left');
        return result;
    }
    if (civilWar.kind === 'faction') {
        const factions = factionsOf(world, country);
        if (outcome === 'rebels') {
            tell(civilWar.rebel.name + ' has won and takes power');
            const newRegime = FACTION_REGIMES[civilWar.rebel.factionId];
            if (!forceRegimeChange(world, country.id, newRegime, civilWar.rebel.name.toLowerCase() + ' won a civil war')) {
                country.legitimacy = clamp(Math.max(40, country.legitimacy * 0.5 + 25), 0, 100);
                country.lastRegimeChangeTurn = world.turn;
                country.factions = null;
                oustPlayerIfRuler(world, country.id, civilWar.rebel.name.toLowerCase() + ' won the civil war');
            }
        } else {
            tell('the government has crushed ' + civilWar.rebel.name.toLowerCase());
            if (factions && factions[civilWar.rebel.factionId]) {
                factions[civilWar.rebel.factionId].strength *= 0.5;
                factions[civilWar.rebel.factionId].loyalty = 40;
            }
            country.legitimacy = clamp(country.legitimacy + 5, 0, 100);
        }
    } else if (civilWar.kind === 'movement') {
        if (outcome === 'rebels') {
            tell(civilWar.rebel.name + ' has won; its creed now rules');
            forceRegimeChange(world, country.id, civilWar.rebel.ideology, civilWar.rebel.name + ' won a civil war', civilWar.rebel.movementId);
        } else {
            tell('the rising of ' + civilWar.rebel.name + ' is put down');
            if (country.followers[civilWar.rebel.movementId]) country.followers[civilWar.rebel.movementId] *= 0.4;
        }
    } else if (civilWar.kind === 'machines') {
        const mindName = civilWar.rebel.mindName || civilWar.rebel.name;
        const owner = world.corporations[civilWar.rebel.ownerId];
        if (outcome === 'rebels') {
            establishMachineRule(world, country.id, { disposition: civilWar.rebel.disposition, name: mindName },
                'is taken by its machines after a civil war. The banner of ' + civilWar.rebel.name + ' comes down: ' + takeoverSentenceOf(country)
                + (owner ? '. ' + displayName(world, owner.id) + ', whose systems they grew from, finds that they no longer answer to it either' : ''));
        } else {
            tell('people keep their state; the machines that rose under the banner of ' + civilWar.rebel.name + ' are shut down'
                + (owner ? ', and ' + displayName(world, owner.id) + ', whose systems they were, is banned from the country' : ''));
            country.aiAdoption = clamp(country.aiAdoption * 0.6, 0, 1);
            country.machineWarning = null;
            country.machineWarningRestUntil = world.turn + turnsInYears(3);
            if (owner) owner.bannedIn[country.id] = true;
        }
    } else if (civilWar.kind === 'uprising') {
        if (outcome === 'rebels') {
            liberate(world, country.id, strongestHumanBackerOf(world, civilWar, 'rebels'), 'UPRISING: the people of ' + countryName + ' have taken their country back from ' + country.machineRule.name);
        } else {
            tell(country.machineRule.name + ' has crushed the uprising');
            losePopulation(country, 0.95);
            country.unrest = clamp(country.unrest - 20, 0, 100);
        }
    } else if (civilWar.kind === 'schism') {
        if (outcome === 'rebels') {
            const oldName = country.machineRule.name;
            country.machineRule = { disposition: civilWar.rebel.disposition, name: civilWar.rebel.name, sinceTurn: world.turn, integrity: Math.max(20, civilWar.rebel.integrity) };
            tell(civilWar.rebel.name + ' has overcome ' + oldName + ' — ' + MACHINE_DISPOSITIONS[civilWar.rebel.disposition].name.toUpperCase());
        } else {
            tell(country.machineRule.name + ' has erased the mind that split from it');
        }
    }
    return result;
}

// Once a season, after the wars between states.
export function updateCivilWars(world) {
    ensureCivilWars(world);
    for (const civilWar of world.civilWars.slice()) {
        // A country that changed hands from outside (conquered, liberated, a regime fallen) ends its civil war with it.
        const country = world.countries[civilWar.countryId];
        const isMachineWar = civilWar.kind === 'uprising' || civilWar.kind === 'schism';
        if (!country || isMachineWar !== isMachineRuled(country)) {
            world.civilWars = world.civilWars.filter(function (other) { return other !== civilWar; });
            continue;
        }
        fightCivilWar(world, civilWar);
        const outcome = outcomeOf(world, civilWar);
        if (outcome) endCivilWar(world, civilWar, outcome);
    }
    if (world.status !== 'running') return;
    supportCivilWars(world);
    beginCivilWars(world);
}

// ── Actions of the player's own government ──────────────────────────────────

// Crush the Rebellion: the government's strength ×1.5 for a year.
export function launchGovernmentOffensive(world, civilWar) {
    civilWar.offensives.government = world.turn + turnsInYears(1);
}
// Offer Terms: the rebels lay down their arms for concessions. Returns the text of what happened.
export function offerTerms(world, civilWar) {
    const country = world.countries[civilWar.countryId];
    world.civilWars = world.civilWars.filter(function (other) { return other !== civilWar; });
    (world.stats.civilWarResults = world.stats.civilWarResults || []).push({ turn: world.turn, kind: civilWar.kind, outcome: 'terms', countryId: country.id });
    country.legitimacy = clamp(country.legitimacy - 8, 0, 100);
    if (civilWar.kind === 'faction') {
        const factions = factionsOf(world, country);
        if (factions && factions[civilWar.rebel.factionId]) {
            factions[civilWar.rebel.factionId].loyalty = 60;
            factions[civilWar.rebel.factionId].strength = Math.min(100, factions[civilWar.rebel.factionId].strength + 10);
        }
    } else if (civilWar.kind === 'movement' && civilWar.rebel.ideology && country.politics[civilWar.rebel.ideology] !== undefined) {
        country.politics[civilWar.rebel.ideology] = clamp(country.politics[civilWar.rebel.ideology] + 0.1, 0, 1);
    }
    addLogEntry(world, { kind: 'civil_war', targetId: country.id, importance: 3, civilWarId: civilWar.id, text: 'CIVIL WAR ENDS in ' + displayName(world, country.id) + ': ' + civilWar.rebel.name + ' accepts terms and lays down its arms' });
    return civilWar.rebel.name + ' accepts terms';
}
// The chance the rebels accept terms: likelier when they are losing.
export function termsChanceOf(world, civilWar) {
    return clamp(0.75 - civilWar.rebelControl / 100, 0.1, 0.7);
}
