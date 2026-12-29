// Rivals: the few actors who work against the player. Computer-played rivals weigh the harm an action does to the
// player (to the player's cause, or to the role's objective when the player keeps to it) and move twice a year
// instead of once. Pure data and rules, no DOM.
import { listCountries, actorTypeOf, corporationFootprint, globalFollowers } from './world.js';
import { relationBetweenStates } from './values.js';
import { causeAdversariesOf } from './causes.js';

export const MAXIMUM_RIVALS = 3;

function isAutocraticState(country) {
    return country.regime === 'authoritarian' || country.regime === 'totalitarian';
}

function isDemocraticState(country) { return country.regime === 'democracy'; }

// The states that share the given state's objective and win with it (the democracies, for a democracy).
export function alliesInCauseOf(world, stateId) {
    const state = world.countries[stateId];
    if (!state || !isDemocraticState(state)) return [];
    return listCountries(world).filter(function (country) { return country.type === 'major' && country.id !== stateId && isDemocraticState(country) && !country.machineRule; })
        .map(function (country) { return country.id; });
}

// Free states (the democracies and the open havens) share one cause: they are not rivals and do not strike each other.
export function areFellowFreeStates(world, firstStateId, secondStateId) {
    const first = world.countries[firstStateId];
    const second = world.countries[secondStateId];
    return Boolean(first && second) && first.id !== second.id && !isAutocraticState(first) && !isAutocraticState(second) && !first.machineRule && !second.machineRule;
}

const PEER_SIZE_RATIO = 4;   // a peer's economy is at most this many times larger or smaller

// A smaller state competes with its peers: other states that are not great powers, of similar size.
// The great powers are its weather, not its rivals. Free states share one cause and are not each other's rivals.
function peerRivalsOf(world, state) {
    function sizeDistance(other) { return Math.abs(Math.log(other.gdp / state.gdp)); }
    const peers = listCountries(world).filter(function (other) {
        return other.id !== state.id && other.type !== 'major' && !other.ousted && !other.machineRule
            && !areFellowFreeStates(world, state.id, other.id);
    });
    const similar = peers.filter(function (other) { return sizeDistance(other) <= Math.log(PEER_SIZE_RATIO); });
    return (similar.length ? similar : peers).sort(function (first, second) {
        // The same kind of state first (a haven against havens), then the closest in size.
        const kindDifference = (first.type === state.type ? 0 : 1) - (second.type === state.type ? 0 : 1);
        return kindDifference || sizeDistance(first) - sizeDistance(second);
    });
}

// The rivalries of the real world in the middle of the 2020s, most dangerous first. Each is a standing
// dispute over territory, security or regional leadership, not a guess from size or regime.
const REAL_WORLD_RIVALS = {
    USA: ['CHN', 'RUS', 'IRN'],   // the contest for primacy; the war in Europe; the Gulf
    CHN: ['USA', 'IND', 'JPN'],   // primacy; the Himalayan border; the East China Sea
    EU: ['RUS', 'CHN'],           // the war on its border; trade and technology dependence
    IND: ['CHN', 'PAK'],          // the Himalayan border; Kashmir
    RUS: ['UKR', 'USA', 'EU'],    // the war, and those who arm the other side
    UKR: ['RUS', 'PRK', 'IRN'],   // the invader, and its suppliers of shells and drones
    JPN: ['CHN', 'PRK', 'RUS'],   // the Senkaku islands; missiles over Japan; the Kuril islands
    KOR: ['PRK', 'CHN'],          // the armistice line; pressure from Beijing
    PRK: ['KOR', 'USA', 'JPN'],
    TWN: ['CHN'],                 // the strait
    GBR: ['RUS', 'CHN', 'IRN'],
    CAN: ['RUS', 'CHN'],          // the Arctic; interference and hostage diplomacy
    AUS: ['CHN'],                 // the Pacific and trade coercion
    PHL: ['CHN'],                 // the South China Sea
    VNM: ['CHN'],                 // the South China Sea
    IDN: ['CHN'],                 // the Natuna waters
    ISR: ['IRN', 'TUR'],
    IRN: ['ISR', 'USA', 'SAU'],
    SAU: ['IRN', 'TUR'],          // leadership of the Gulf and of the Sunni world
    TUR: ['ISR', 'EGY', 'SAU'],   // the eastern Mediterranean and regional leadership
    EGY: ['ETH', 'TUR'],          // the Nile dam; Libya and the eastern Mediterranean
    ETH: ['EGY'],                 // the Nile dam
    PAK: ['IND'],
    BGD: ['IND'],                 // water, the border and influence over Dhaka
    NGA: ['EGY', 'ETH'],          // who speaks for Africa
    SGP: ['VNM', 'SAU'],          // rival hubs for capital, factories and data centres; Singapore has competitors, not enemies
};

// A listed rival stops being one when it has fallen, is ruled by a machine, or has become a fellow free state.
function realWorldRivalsOf(world, state) {
    return (REAL_WORLD_RIVALS[state.id] || []).map(function (rivalId) { return world.countries[rivalId]; }).filter(function (rival) {
        return rival && !rival.ousted && !rival.machineRule && !areFellowFreeStates(world, state.id, rival.id);
    });
}

function rivalStatesOf(world, stateId) {
    const state = world.countries[stateId];
    const realWorldRivals = realWorldRivalsOf(world, state);
    if (realWorldRivals.length) return realWorldRivals;
    // No standing rivalry (or all of them settled by history): fall back to camp and size.
    if (state.type !== 'major') return peerRivalsOf(world, state);
    const majors = listCountries(world).filter(function (country) { return country.type === 'major' && country.id !== stateId && !country.ousted; });
    // Great powers of the other camp first, then any great power on bad terms with the state.
    // Democracies share one objective and win together: they are never each other's rivals. Machine states are no one's rival for an objective.
    const possible = majors.filter(function (major) { return !major.machineRule && !(isDemocraticState(major) && isDemocraticState(state)); });
    const opposed = possible.filter(function (major) {
        // Two free states (a democracy and an open haven) are rivals only when they are openly hostile; any other pair needs only bad terms.
        const bothFree = !isAutocraticState(major) && !isAutocraticState(state);
        return isAutocraticState(major) !== isAutocraticState(state) || relationBetweenStates(world, stateId, major.id) < (bothFree ? -0.5 : -0.1);
    });
    // A free state that no great power opposes has the autocracies for rivals — never a friendly democracy picked for want of an enemy.
    const candidates = opposed.length ? opposed : possible.filter(function (major) { return major.id !== state.bloc && (isAutocraticState(major) || isAutocraticState(state)); });
    return candidates.sort(function (first, second) { return relationBetweenStates(world, stateId, first.id) - relationBetweenStates(world, stateId, second.id); });
}

function rivalCorporationsOf(world, corporationId) {
    return Object.values(world.corporations).filter(function (corporation) { return corporation.id !== corporationId; })
        .sort(function (first, second) { return corporationFootprint(world, second) - corporationFootprint(world, first); });
}

function rivalMovementsOf(world, nonStateId) {
    const movement = world.nonStateActors[nonStateId];
    const others = Object.values(world.nonStateActors).filter(function (other) { return other.id !== nonStateId; });
    const opposed = others.filter(function (other) { return (other.aiStance || 0) * (movement.aiStance || 0) < 0; });
    return (opposed.length ? opposed : others).sort(function (first, second) { return globalFollowers(world, second.id) - globalFollowers(world, first.id); });
}

// The rivals of the role: the actors that compete with the given actor in its own trade, most dangerous first.
function roleRivalIdsOf(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    let rivals = [];
    if (actorType === 'state') rivals = rivalStatesOf(world, actorId);
    else if (actorType === 'corporation') rivals = rivalCorporationsOf(world, actorId);
    else if (actorType === 'nsa') rivals = rivalMovementsOf(world, actorId);
    return rivals.slice(0, MAXIMUM_RIVALS).map(function (rival) { return rival.id; });
}

// The ids of the actors that compete with the given actor, most dangerous first. When the player plays for a cause
// other than the tradition of the role, the player's rivals are the strongest rival of the role (first: the player
// still lives in its trade) and the two adversaries of the cause (causes.js).
export function rivalsOf(world, actorId) {
    const roleRivalIds = roleRivalIdsOf(world, actorId);
    const adversaries = world.player && world.player.id === actorId ? causeAdversariesOf(world) : null;
    if (!adversaries) return roleRivalIds;
    const rivalIds = roleRivalIds.slice(0, 1);
    for (const adversary of adversaries) {
        if (rivalIds.length >= MAXIMUM_RIVALS) break;
        if (!rivalIds.includes(adversary.id)) rivalIds.push(adversary.id);
    }
    for (const roleRivalId of roleRivalIds) {
        if (rivalIds.length >= MAXIMUM_RIVALS) break;
        if (!rivalIds.includes(roleRivalId)) rivalIds.push(roleRivalId);
    }
    return rivalIds;
}

// Why an actor is the player's rival, as a short phrase ("races outside the AI Safety Treaty", "the largest autocracy", "your
// market rival"); null when it is not a rival of the player.
export function rivalReasonOf(world, rivalId) {
    if (!isRivalOfPlayer(world, rivalId)) return null;
    const playerId = world.player.id;
    const adversaries = causeAdversariesOf(world) || [];
    const adversary = adversaries.find(function (candidate) { return candidate.id === rivalId; });
    const isRoleRival = roleRivalIdsOf(world, playerId).includes(rivalId) && (!adversary || rivalsOf(world, playerId)[0] === rivalId);
    const roleReason = isRoleRival ? roleRivalReasonOf(world, playerId, rivalId) : null;
    if (adversary && roleReason) return adversary.reason + ', and ' + roleReason;
    return adversary ? adversary.reason : roleReason;
}

function roleRivalReasonOf(world, playerId, rivalId) {
    const playerType = actorTypeOf(world, playerId);
    if (playerType === 'corporation') return 'your market rival';
    if (playerType === 'nsa') return 'a rival movement';
    if ((REAL_WORLD_RIVALS[playerId] || []).includes(rivalId)) return 'your rival of old';
    return world.countries[playerId] && world.countries[playerId].type !== 'major' ? 'a rival of your size' : 'a rival power';
}

export function isRivalOfPlayer(world, actorId) {
    return Boolean(world.player) && world.player.id !== actorId && rivalsOf(world, world.player.id).includes(actorId);
}
