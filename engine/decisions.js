// Decisions: the world addresses the player. A hostile act, a crisis, an offer or a threshold arrives as a question
// with two to four priced answers, to be given before the season ends. An unanswered question takes its default.
//   - hostile act: someone struck you — absorb it, answer in kind, expose it, or settle quietly (a truce)
//   - crisis: forces mass at a flashpoint — mediate, deter, profit, or stay out; the answer moves the odds of war
//   - offer: a corporation, a great power, a movement or an exile wants something from you, and pays or threatens
//   - threshold: the machines pass human ability — pause, race, or watch
// Pure rules on the world object; no DOM. Decisions are plain data, so the world stays serialisable.
import {
    listCountries, addLogEntry, displayName, changeCountryParameter, changeWorldParameter, shiftPolitics, changeFollowers,
    getActor, actorTypeOf, clamp, turnsInYears, TURNS_PER_YEAR, addCorporateInfluence,
} from './world.js';
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import { nextRandom } from './random.js';
import { rivalsOf } from './rivalry.js';
import { endWar, offerPeace, collapseChanceOf } from './politics.js';

const MAXIMUM_PENDING_DECISIONS = 3;
const OFFER_CHANCE_PER_SEASON = 0.3;
const LONGEST_SEASONS_WITHOUT_DECISION = 4;
const TRUCE_YEARS_AFTER_SETTLEMENT = 3;
const TRUCE_YEARS_AFTER_EXPOSURE = 2;
const THRESHOLD_AGI_PROGRESS = 100;
const DETERRENCE_SEASONS = 2;             // an attacker that was answered in kind hesitates this long; nothing else makes it pause

// What counts as striking the player.
export const HOSTILE_ACTION_IDS = [
    'sanctions', 'information_warfare', 'cyber_attack', 'espionage', 'sponsor_coup', 'color_revolution', 'support_dissidents',
    'export_controls', 'regulate_corporation', 'nationalize_corporation', 'ban_movement', 'sabotage', 'cyber_operation',
    'incite_revolution', 'terror_attack', 'protest', 'general_strike',
];

function ensureDecisionState(world) {
    if (!world.decisions) world.decisions = [];
    if (!world.truces) world.truces = {};
    if (!world.nextDecisionId) world.nextDecisionId = 1;
    if (world.lastDecisionTurn === undefined) world.lastDecisionTurn = 0;
}

function playerOf(world) { return world.player ? getActor(world, world.player.id) : null; }

// The country where the player lives: the state itself, a corporation's home, a movement's sanctuary or largest following.
function homeCountryOf(world) {
    const player = playerOf(world);
    if (!player) return null;
    if (world.player.type === 'state') return player;
    if (world.player.type === 'corporation') return world.countries[player.home] || null;
    if (player.sanctuary && world.countries[player.sanctuary]) return world.countries[player.sanctuary];
    return largestBaseOf(world, player.id);
}

function largestBaseOf(world, nonStateId) {
    let largest = null;
    for (const country of listCountries(world)) {
        if (!largest || (country.followers[nonStateId] || 0) * country.population > (largest.followers[nonStateId] || 0) * largest.population) largest = country;
    }
    return largest;
}

function pickAtRandom(world, items) {
    return items.length ? items[Math.floor(nextRandom(world) * items.length)] : null;
}

function isAutocratic(country) { return !country.machineRule && (country.regime === 'authoritarian' || country.regime === 'totalitarian'); }

function givePowerPoints(world, amount) {
    const player = playerOf(world);
    player.powerPoints = Math.max(0, player.powerPoints + amount);
}

// Good or bad standing for the player: legitimacy for a state, money for a corporation or a movement.
function changePlayerStanding(world, legitimacyPoints) {
    if (world.player.type === 'state') changeCountryParameter(world, world.player.id, 'legitimacy', { add: legitimacyPoints });
    else givePowerPoints(world, 5 * legitimacyPoints);
}

// Hurts whoever struck the player, in the place where the two meet.
function strikeBack(world, attackerId, strength) {
    const attackerType = actorTypeOf(world, attackerId);
    const home = homeCountryOf(world);
    if (attackerType === 'state') {
        changeCountryParameter(world, attackerId, 'legitimacy', { add: -3 * strength });
        changeCountryParameter(world, attackerId, 'unrest', { add: 2 * strength });
    } else if (attackerType === 'corporation' && home) {
        const corporation = world.corporations[attackerId];
        if (corporation.shares[home.id]) corporation.shares[home.id] *= 1 - 0.1 * strength;
        if (corporation.influence[home.id]) corporation.influence[home.id] = Math.max(0, corporation.influence[home.id] - 8 * strength);
    } else if (attackerType === 'nsa' && home) {
        changeFollowers(world, home.id, attackerId, -0.1 * strength * (home.followers[attackerId] || 0));
    }
}

// Whether the smaller party is speaking: a small state, a firm or a movement facing a great power is believed more readily.
function hasUnderdogLeverage(world, attackerId) {
    const attacker = world.countries[attackerId];
    if (!attacker || attacker.type !== 'major') return false;
    return world.player.type !== 'state' || playerOf(world).type !== 'major';
}

export function isUnderTruce(world, actorId) {
    return Boolean(world.truces) && (world.truces[actorId] || 0) > world.turn;
}

function isRestingAfterStrike(world, actorId) {
    return Boolean(world.strikeRestUntil) && (world.strikeRestUntil[actorId] || 0) > world.turn;
}

// Whether a computer-played actor is held back from this move by a truce with the player.
export function isHeldByTruce(world, actorId, actionId, targetId) {
    if (!world.player || !HOSTILE_ACTION_IDS.includes(actionId) || !(isUnderTruce(world, actorId) || isRestingAfterStrike(world, actorId))) return false;
    const home = homeCountryOf(world);
    return String(targetId) === world.player.id || (world.player.type !== 'state' && home && String(targetId) === home.id && actionId !== 'protest');
}

function raiseDecision(world, decision) {
    ensureDecisionState(world);
    if (world.decisions.length >= MAXIMUM_PENDING_DECISIONS) return null;
    decision.id = world.nextDecisionId++;
    decision.raisedTurn = world.turn;
    world.decisions.push(decision);
    world.lastDecisionTurn = world.turn;
    addLogEntry(world, { kind: 'decision', targetId: world.player.id, importance: 2, text: 'DECISION: ' + decision.title + ' — your answer is awaited' });
    return decision;
}

function option(id, label, cost, effect) { return { id: id, label: label, cost: cost, effect: effect }; }

// ── Hostile acts ────────────────────────────────────────────────────────────

function raiseHostileActDecision(world, resolvedTurn) {
    const playerId = world.player.id;
    const strikes = world.stats.actions.filter(function (record) {
        return record.turn === resolvedTurn && record.success && record.actorId !== playerId && String(record.targetId) === playerId && HOSTILE_ACTION_IDS.includes(record.actionId);
    });
    if (!strikes.length) return;
    // One question per season: the attacker who struck most often, the first strike named.
    const strikeCountByActor = {};
    for (const record of strikes) strikeCountByActor[record.actorId] = (strikeCountByActor[record.actorId] || 0) + 1;
    const attackerId = Object.keys(strikeCountByActor).sort(function (first, second) { return strikeCountByActor[second] - strikeCountByActor[first]; })[0];
    if (world.decisions.some(function (pending) { return pending.kind === 'hostile_act' && pending.fromId === attackerId; })) return;
    const strike = strikes.find(function (record) { return record.actorId === attackerId; });
    const actionLabel = strike.actionId.replace(/_/g, ' ');
    const attackerName = displayName(world, attackerId);
    const isSanction = strike.actionId === 'sanctions';
    const exposureChance = hasUnderdogLeverage(world, attackerId) ? 0.75 : 0.55;
    raiseDecision(world, {
        kind: 'hostile_act', fromId: attackerId, data: { actionId: strike.actionId, exposureChance: exposureChance },
        title: attackerName + ' strikes at you (' + actionLabel + ')',
        text: attackerName + ' has moved against you: ' + actionLabel + (strikeCountByActor[attackerId] > 1 ? ', ' + strikeCountByActor[attackerId] + ' times this season' : '') + '. How do you answer?',
        defaultOptionId: 'absorb',
        options: [
            option('absorb', 'Absorb it', 0, 'Nothing more happens — and they learn that it is free'),
            option('retaliate', 'Answer in kind', 25, 'They lose standing where you can reach them and hesitate for ' + DETERRENCE_SEASONS + ' seasons; tension +2'),
            option('expose', 'Take it to the world', 12, Math.round(100 * exposureChance) + '% chance: they are shamed, you gain standing, and they leave you alone for ' + TRUCE_YEARS_AFTER_EXPOSURE + ' years'),
            option('settle', 'Settle quietly', 20, 'A truce of ' + TRUCE_YEARS_AFTER_SETTLEMENT + ' years' + (isSanction ? '; the sanctions are lifted' : '') + (world.player.type === 'state' && world.countries[attackerId] ? '; you lean on them a little more' : '')),
        ],
    });
}

function resolveHostileAct(world, decision, optionId) {
    const attackerId = decision.fromId;
    const attackerName = displayName(world, attackerId);
    if (optionId === 'retaliate') {
        strikeBack(world, attackerId, 1);
        changeWorldParameter(world, 'globalTension', { add: 2 });
        if (!world.strikeRestUntil) world.strikeRestUntil = {};
        world.strikeRestUntil[attackerId] = world.turn + DETERRENCE_SEASONS;
        return 'You answer ' + attackerName + ' in kind. They feel it';
    }
    if (optionId === 'expose') {
        if (nextRandom(world) < decision.data.exposureChance) {
            strikeBack(world, attackerId, 1);
            changePlayerStanding(world, 3);
            world.truces[attackerId] = world.turn + turnsInYears(TRUCE_YEARS_AFTER_EXPOSURE);
            return 'The evidence is believed. ' + attackerName + ' is shamed before the world and backs off for ' + TRUCE_YEARS_AFTER_EXPOSURE + ' years';
        }
        return 'You lay out the evidence against ' + attackerName + '. The world shrugs';
    }
    if (optionId === 'settle') {
        world.truces[attackerId] = world.turn + turnsInYears(TRUCE_YEARS_AFTER_SETTLEMENT);
        const player = playerOf(world);
        if (world.player.type === 'state') {
            if (player.sanctions[attackerId]) delete player.sanctions[attackerId];
            if (world.countries[attackerId]) player.dependence[attackerId] = clamp((player.dependence[attackerId] || 0) + 8, 0, 100);
        }
        return 'A quiet settlement with ' + attackerName + ': they will not strike at you for ' + TRUCE_YEARS_AFTER_SETTLEMENT + ' years';
    }
    return 'You let the blow from ' + attackerName + ' pass';
}

// ── Crises ──────────────────────────────────────────────────────────────────

// Called by conflict.js when a regime masses forces at a flashpoint.
export function raiseCrisisDecision(world, crisis) {
    if (!world.player) return;
    ensureDecisionState(world);
    const playerId = world.player.id;
    if (crisis.aggressorId === playerId) return;
    const aggressorName = displayName(world, crisis.aggressorId);
    const targetName = displayName(world, crisis.targetId);
    const base = { kind: 'crisis', fromId: crisis.aggressorId, data: { aggressorId: crisis.aggressorId, targetId: crisis.targetId, place: crisis.place }, defaultOptionId: 'stay_out' };
    let options;
    let text = aggressorName + ' masses forces at ' + crisis.place + '. War with ' + targetName + ' may be two seasons away. ';
    if (crisis.targetId === playerId) {
        base.title = aggressorName + ' threatens you at ' + crisis.place;
        text = aggressorName + ' masses forces at ' + crisis.place + ' — against you. War may be two seasons away. ';
        base.defaultOptionId = 'stand_firm';
        options = [
            option('stand_firm', 'Stand firm', 0, 'The odds stay as they are'),
            option('mobilise', 'Mobilise', 30, 'Army +10%; war is less tempting for them (odds of war −15 points)'),
            option('appeal', 'Appeal to the world', 15, 'Odds of war −20 points; tension +2'),
            option('concede', 'Give ground', 0, 'War is almost surely averted (−60 points); legitimacy −6, they gain face'),
        ];
    } else if (world.player.type === 'state') {
        base.title = 'Crisis at ' + crisis.place + ': ' + aggressorName + ' against ' + targetName;
        const isSmall = playerOf(world).type !== 'major';
        options = [
            option('stay_out', 'Stay out', 0, 'The odds stay as they are'),
            option('mediate', isSmall ? 'Offer neutral ground' : 'Mediate', 25, 'Odds of war −' + (isSmall ? 30 : 22) + ' points; if they stand down you are credited'),
            option('arm_target', 'Arm ' + targetName, 20, 'Their army +8%; odds of war −10 points; they lean on you (+10 dependence)'),
            option('back_aggressor', 'Encourage ' + aggressorName, 15, 'Odds of war +15 points; ' + aggressorName + ' leans on you (+10 dependence); tension +2'),
        ];
    } else if (world.player.type === 'corporation') {
        base.title = 'Crisis at ' + crisis.place + ': ' + aggressorName + ' against ' + targetName;
        options = [
            option('stay_out', 'Stay out', 0, 'The odds stay as they are'),
            option('sell_both', 'Sell to both sides', 0, '+25 PP now; odds of war +6 points; world AI risk +1'),
            option('lobby_restraint', 'Lobby for restraint', 25, 'Odds of war −15 points; influence in ' + aggressorName + ' +6'),
        ];
    } else {
        base.title = 'Crisis at ' + crisis.place + ': ' + aggressorName + ' against ' + targetName;
        options = [
            option('stay_out', 'Stay out', 0, 'The odds stay as they are'),
            option('peace_marches', 'Call peace marches', 15, 'Odds of war −14 points; your following grows in both countries'),
            option('relief', 'Prepare relief', 15, 'Your following in ' + targetName + ' grows by 1.5 points of its people'),
        ];
    }
    base.text = text + 'What do you do?';
    base.options = options;
    raiseDecision(world, base);
}

function findCrisis(world, decision) {
    const crises = world.flashpoints ? world.flashpoints.crises : [];
    return crises.find(function (crisis) { return crisis.aggressorId === decision.data.aggressorId && crisis.targetId === decision.data.targetId; }) || null;
}

function resolveCrisis(world, decision, optionId) {
    const crisis = findCrisis(world, decision);
    if (!crisis) return 'The crisis at ' + decision.data.place + ' has already passed';
    const playerId = world.player.id;
    const aggressorId = crisis.aggressorId;
    const targetId = crisis.targetId;
    const aggressorName = displayName(world, aggressorId);
    const targetName = displayName(world, targetId);
    let warChanceShift = 0;
    let text = 'You keep out of the crisis at ' + crisis.place;
    const player = playerOf(world);
    switch (optionId) {
        case 'mobilise':
            player.military *= 1.1;
            warChanceShift = -0.15;
            text = 'You mobilise. ' + aggressorName + ' counts your divisions again';
            break;
        case 'appeal':
            warChanceShift = -0.2;
            changeWorldParameter(world, 'globalTension', { add: 2 });
            text = 'You appeal to the world against ' + aggressorName;
            break;
        case 'concede':
            warChanceShift = -0.6;
            changeCountryParameter(world, playerId, 'legitimacy', { add: -6 });
            changeCountryParameter(world, aggressorId, 'legitimacy', { add: 4 });
            text = 'You give ground at ' + crisis.place + '. ' + aggressorName + ' claims a victory without a shot';
            break;
        case 'mediate':
            warChanceShift = player.type !== 'major' ? -0.3 : -0.22;
            text = 'You bring ' + aggressorName + ' and ' + targetName + ' to the table';
            break;
        case 'arm_target':
            world.countries[targetId].military *= 1.08;
            world.countries[targetId].dependence[playerId] = clamp((world.countries[targetId].dependence[playerId] || 0) + 10, 0, 100);
            warChanceShift = -0.1;
            text = 'Your weapons reach ' + targetName;
            break;
        case 'back_aggressor':
            world.countries[aggressorId].dependence[playerId] = clamp((world.countries[aggressorId].dependence[playerId] || 0) + 10, 0, 100);
            changeWorldParameter(world, 'globalTension', { add: 2 });
            warChanceShift = 0.15;
            text = 'You let ' + aggressorName + ' know it will not stand alone';
            break;
        case 'sell_both':
            givePowerPoints(world, 25);
            changeWorldParameter(world, 'aiRisk', { add: 1 });
            warChanceShift = 0.06;
            text = 'Both ' + aggressorName + ' and ' + targetName + ' sign your contracts (+25 PP)';
            break;
        case 'lobby_restraint':
            addCorporateInfluence(player, world.countries[aggressorId], 6);
            warChanceShift = -0.15;
            text = 'Your people in ' + aggressorName + ' argue that war is bad for business';
            break;
        case 'peace_marches':
            changeFollowers(world, aggressorId, playerId, 0.006);
            changeFollowers(world, targetId, playerId, 0.006);
            warChanceShift = -0.14;
            text = 'Your marches fill the squares of ' + aggressorName + ' and ' + targetName;
            break;
        case 'relief':
            changeFollowers(world, targetId, playerId, 0.015);
            text = 'Your relief columns stand ready in ' + targetName;
            break;
        default:
    }
    crisis.warChanceShift = (crisis.warChanceShift || 0) + warChanceShift;
    crisis.playerStance = optionId;
    return text + (warChanceShift ? ' (odds of war ' + (warChanceShift > 0 ? '+' : '−') + Math.round(100 * Math.abs(warChanceShift)) + ' points)' : '');
}

// Called by conflict.js when a crisis is decided: the player who moved the odds is credited or blamed.
// Returns a text to add to the news line.
export function creditCrisisOutcome(world, crisis, becameWar, warChanceWithoutPlayer, warChanceWithPlayer) {
    if (!world.player || !crisis.playerStance || !crisis.warChanceShift) return '';
    const before = Math.round(100 * warChanceWithoutPlayer);
    const after = Math.round(100 * warChanceWithPlayer);
    if (!becameWar && crisis.warChanceShift < 0) {
        givePowerPoints(world, 20);
        changePlayerStanding(world, 2);
        return ' — your hand in it is known (odds of war cut from ' + before + '% to ' + after + '%; +20 PP)';
    }
    if (becameWar && crisis.warChanceShift < 0) return ' — despite your effort (odds of war had been cut from ' + before + '% to ' + after + '%)';
    if (becameWar && crisis.warChanceShift > 0) {
        if (crisis.playerStance === 'back_aggressor') changePlayerStanding(world, -2);
        return ' — with your encouragement (odds of war raised from ' + before + '% to ' + after + '%)';
    }
    return '';
}

// ── Offers ──────────────────────────────────────────────────────────────────

function corporationMostPresentIn(world, countryId) {
    let best = null;
    for (const corporation of Object.values(world.corporations)) {
        if (corporation.bannedIn[countryId]) continue;
        if (!best || (corporation.shares[countryId] || 0) > (best.shares[countryId] || 0)) best = corporation;
    }
    return best;
}

function majorsOtherThan(world, excludedIds) {
    return listCountries(world).filter(function (country) { return country.type === 'major' && !country.machineRule && !country.ousted && !excludedIds.includes(country.id); });
}

const OFFERS = {
    // A corporation asks a state for a tax holiday.
    charter: {
        playerType: 'state',
        build: function (world, player) {
            const corporation = corporationMostPresentIn(world, player.id);
            if (!corporation) return null;
            const name = displayName(world, corporation.id);
            return {
                fromId: corporation.id, title: name + ' asks for a tax holiday',
                text: name + ' offers to build its next campus on your soil — if you waive its taxes and look away from its labour practices.',
                defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Refuse', 0, 'Nothing changes'),
                    option('accept', 'Sign', 0, '+25 PP now; inequality rises; ' + name + ' gains influence over your government (+10)'),
                    option('bargain', 'Jobs for access', 0, '55%: unemployment −1.2 points and +15 PP. Otherwise they walk: GDP −0.5%, legitimacy −1'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const corporation = world.corporations[decision.fromId];
            const name = displayName(world, decision.fromId);
            if (optionId === 'accept') {
                givePowerPoints(world, 25);
                changeCountryParameter(world, player.id, 'inequality', { add: 0.02 });
                corporation.influence[player.id] = clamp((corporation.influence[player.id] || 0) + 10, 0, 100);
                return name + ' breaks ground on its campus (+25 PP). Its lawyers now sit in on your cabinet meetings';
            }
            if (optionId === 'bargain') {
                if (nextRandom(world) < 0.55) {
                    changeCountryParameter(world, player.id, 'unemployment', { add: -0.012 });
                    givePowerPoints(world, 15);
                    return name + ' accepts your terms: the campus comes with a hiring quota (+15 PP)';
                }
                changeCountryParameter(world, player.id, 'gdp', { multiply: 0.995 });
                changeCountryParameter(world, player.id, 'legitimacy', { add: -1 });
                return name + ' walks away and builds elsewhere';
            }
            return 'You turn ' + name + ' down';
        },
    },
    // A great power tells a smaller state to choose a side.
    alignment: {
        playerType: 'state',
        build: function (world, player) {
            if (player.type === 'major') return null;
            const suitor = pickAtRandom(world, majorsOtherThan(world, [player.id, player.bloc]));
            if (!suitor) return null;
            const other = pickAtRandom(world, majorsOtherThan(world, [player.id, suitor.id]).filter(function (major) { return isAutocratic(major) !== isAutocratic(suitor); }));
            const name = displayName(world, suitor.id);
            const options = [
                option('refuse', 'Decline politely', 0, '30% chance that ' + name + ' answers with sanctions'),
                option('accept', 'Lean their way', 0, '+25 PP now; dependence on ' + name + ' +15; legitimacy −2'),
            ];
            if (other) options.push(option('play_off', 'Ask ' + displayName(world, other.id) + ' to match it', 10, '55%: +30 PP and no strings. Otherwise both feel used: legitimacy −2'));
            return {
                fromId: suitor.id, data: { otherId: other ? other.id : null }, title: name + ' asks which side you are on',
                text: 'An envoy of ' + name + ' brings credits, contracts — and a question about where you stand.',
                defaultOptionId: 'refuse', options: options,
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const name = displayName(world, decision.fromId);
            if (optionId === 'accept') {
                givePowerPoints(world, 25);
                player.dependence[decision.fromId] = clamp((player.dependence[decision.fromId] || 0) + 15, 0, 100);
                changeCountryParameter(world, player.id, 'legitimacy', { add: -2 });
                return 'You lean toward ' + name + ' (+25 PP). The credits arrive; so do the advisers';
            }
            if (optionId === 'play_off') {
                if (nextRandom(world) < 0.55) {
                    givePowerPoints(world, 30);
                    return displayName(world, decision.data.otherId) + ' outbids ' + name + ' to keep you neutral (+30 PP, no strings)';
                }
                changeCountryParameter(world, player.id, 'legitimacy', { add: -2 });
                return 'Both capitals compare notes. Neither pays, and both remember';
            }
            if (nextRandom(world) < 0.3 && !player.sanctions[decision.fromId] && !isUnderTruce(world, decision.fromId)) {
                player.sanctions[decision.fromId] = turnsInYears(2);
                changeCountryParameter(world, player.id, 'gdp', { multiply: 0.985 });
                return 'You decline. ' + name + ' answers with two years of sanctions';
            }
            return 'You decline. ' + name + ' lets it pass — for now';
        },
    },
    // Dissidents ask a state for asylum.
    exiles: {
        playerType: 'state',
        build: function (world, player) {
            const origin = pickAtRandom(world, listCountries(world).filter(function (country) { return isAutocratic(country) && country.id !== player.id && !country.ousted; }));
            if (!origin) return null;
            const name = displayName(world, origin.id);
            const isFree = player.regime === 'democracy' || player.regime === 'alib';
            return {
                fromId: origin.id, title: 'Exiles from ' + name + ' ask for asylum',
                text: 'Engineers and writers who fled ' + name + ' are at your border. ' + name + ' wants them back.',
                defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Turn them away', 0, 'Nothing changes'),
                    option('shelter', 'Shelter them', 0, 'Your research gains 60 points; democracy in ' + name + ' +2 points; ' + (isFree ? 'legitimacy +2' : 'legitimacy −1') + '; tension +1'),
                    option('hand_back', 'Hand them back', 0, '+12 PP from ' + name + '; ' + (isFree ? 'legitimacy −3' : 'no cost at home')),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const name = displayName(world, decision.fromId);
            const isFree = player.regime === 'democracy' || player.regime === 'alib';
            if (optionId === 'shelter') {
                if (player.research && player.research.techId) player.research.progress += 60;
                shiftPolitics(world, decision.fromId, 'democracy', 0.02);
                changeCountryParameter(world, player.id, 'legitimacy', { add: isFree ? 2 : -1 });
                changeWorldParameter(world, 'globalTension', { add: 1 });
                return 'The exiles from ' + name + ' settle with you. Their letters home are read aloud in kitchens';
            }
            if (optionId === 'hand_back') {
                givePowerPoints(world, 12);
                if (isFree) changeCountryParameter(world, player.id, 'legitimacy', { add: -3 });
                changeCountryParameter(world, decision.fromId, 'legitimacy', { add: 2 });
                return 'You hand the exiles back to ' + name + ' (+12 PP)';
            }
            return 'The exiles from ' + name + ' move on';
        },
    },
    // A rival great power proposes mutual inspection of AI laboratories.
    inspection: {
        playerType: 'state',
        build: function (world, player) {
            if (player.type !== 'major') return null;
            const rivalId = rivalsOf(world, player.id)[0];
            if (!rivalId || !world.countries[rivalId]) return null;
            const name = displayName(world, rivalId);
            return {
                fromId: rivalId, title: name + ' proposes mutual AI inspections',
                text: name + ' offers to open its laboratories to your inspectors if you open yours.',
                defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Refuse', 0, 'Tension +2'),
                    option('accept', 'Accept in good faith', 15, 'World AI risk −3; tension −2'),
                    option('pretend', 'Accept, and hide the real work', 0, 'World AI risk −1. 35% chance you are caught: legitimacy −4, tension +3'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const name = displayName(world, decision.fromId);
            if (optionId === 'accept') {
                changeWorldParameter(world, 'aiRisk', { add: -3 });
                changeWorldParameter(world, 'globalTension', { add: -2 });
                return 'Inspectors from ' + name + ' walk your laboratories, and yours walk theirs';
            }
            if (optionId === 'pretend') {
                changeWorldParameter(world, 'aiRisk', { add: -1 });
                if (nextRandom(world) < 0.35) {
                    changeCountryParameter(world, world.player.id, 'legitimacy', { add: -4 });
                    changeWorldParameter(world, 'globalTension', { add: 3 });
                    return 'The hidden laboratory is found. ' + name + ' publishes the photographs';
                }
                return 'The inspectors from ' + name + ' see what you let them see';
            }
            changeWorldParameter(world, 'globalTension', { add: 2 });
            return 'You refuse the inspections. ' + name + ' draws its conclusions';
        },
    },
    // A government opens an antitrust inquiry into a corporation.
    antitrust: {
        playerType: 'corporation',
        build: function (world, player) {
            const markets = listCountries(world).filter(function (country) { return (player.shares[country.id] || 0) >= 2 && !player.bannedIn[country.id] && !country.machineRule; });
            const market = markets.sort(function (first, second) { return player.shares[second.id] * second.gdp - player.shares[first.id] * first.gdp; })[0];
            if (!market) return null;
            const name = displayName(world, market.id);
            return {
                fromId: market.id, title: name + ' opens an antitrust inquiry',
                text: 'Regulators in ' + name + ' say you have grown too large. Their file is thick.',
                defaultOptionId: 'comply',
                options: [
                    option('comply', 'Comply', 0, 'Market share in ' + name + ' −5%'),
                    option('settle', 'Settle out of court', 30, 'Nothing is lost'),
                    option('fight', 'Fight it', 10, '50%: you win and gain influence (+5). Otherwise market share there −12%'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const marketId = decision.fromId;
            const name = displayName(world, marketId);
            if (optionId === 'settle') return 'The inquiry in ' + name + ' ends in a settlement nobody reads';
            if (optionId === 'fight') {
                if (nextRandom(world) < 0.5) {
                    addCorporateInfluence(player, world.countries[marketId], 5);
                    return 'The court in ' + name + ' throws the case out. The regulators who brought it are looking for work';
                }
                player.shares[marketId] *= 0.88;
                return 'You lose in ' + name + '. The remedies are harsh';
            }
            player.shares[marketId] *= 0.95;
            return 'You comply with the regulators in ' + name;
        },
    },
    // The home government offers a defence contract.
    contract: {
        playerType: 'corporation',
        build: function (world, player) {
            const home = world.countries[player.home];
            if (!home || home.machineRule || player.bannedIn[home.id]) return null;
            const name = displayName(world, home.id);
            return {
                fromId: home.id, title: name + ' offers a defence contract',
                text: 'The defence ministry of ' + name + ' wants your models inside its targeting systems.',
                defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Decline', 0, 'Nothing changes'),
                    option('accept', 'Sign', 0, '+30 PP; influence in ' + name + ' +4; world AI risk +1'),
                    option('safeguards', 'Sign with safeguards', 0, '+15 PP; influence in ' + name + ' +2'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const name = displayName(world, decision.fromId);
            if (optionId === 'accept') {
                givePowerPoints(world, 30);
                addCorporateInfluence(player, world.countries[decision.fromId], 4);
                changeWorldParameter(world, 'aiRisk', { add: 1 });
                return 'Your models go to war for ' + name + ' (+30 PP)';
            }
            if (optionId === 'safeguards') {
                givePowerPoints(world, 15);
                addCorporateInfluence(player, world.countries[decision.fromId], 2);
                return name + ' accepts your conditions: a human signs every strike (+15 PP)';
            }
            return 'You decline the contract. ' + name + ' calls your competitor';
        },
    },
    // A rival corporation starts a price war.
    price_war: {
        playerType: 'corporation',
        build: function (world, player) {
            const rivalId = rivalsOf(world, player.id)[0];
            const rival = world.corporations[rivalId];
            if (!rival) return null;
            const shared = listCountries(world).filter(function (country) { return (player.shares[country.id] || 0) >= 1 && (rival.shares[country.id] || 0) >= 0.5; });
            const market = pickAtRandom(world, shared);
            if (!market) return null;
            const rivalName = displayName(world, rivalId);
            const marketName = displayName(world, market.id);
            return {
                fromId: rivalId, data: { marketId: market.id }, title: rivalName + ' starts a price war in ' + marketName,
                text: rivalName + ' is giving its product away in ' + marketName + ' to take your customers.',
                defaultOptionId: 'yield',
                options: [
                    option('yield', 'Hold your prices', 0, 'Your market share in ' + marketName + ' −10%'),
                    option('match', 'Match them', 25, 'You keep your share; theirs falls by 5%'),
                    option('split', 'Propose to split the market', 0, 'Your share −3%; +15 PP'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const rival = world.corporations[decision.fromId];
            const marketId = decision.data.marketId;
            const rivalName = displayName(world, decision.fromId);
            if (optionId === 'match') {
                if (rival && rival.shares[marketId]) rival.shares[marketId] *= 0.95;
                return 'You match ' + rivalName + ' cut for cut. They blink first';
            }
            if (optionId === 'split') {
                player.shares[marketId] *= 0.97;
                givePowerPoints(world, 15);
                return 'You and ' + rivalName + ' divide the market over dinner (+15 PP)';
            }
            player.shares[marketId] *= 0.9;
            return rivalName + ' takes a tenth of your customers in ' + displayName(world, marketId);
        },
    },
    // A donor offers a movement money with strings.
    donor: {
        playerType: 'nsa',
        build: function (world, player) {
            const base = largestBaseOf(world, player.id);
            if (!base) return null;
            return {
                fromId: null, data: { baseId: base.id }, title: 'A donor offers money, quietly',
                text: 'A fortune made in the machine age wants to fund you — and would rather its name stayed out of it.',
                defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Refuse', 0, 'Nothing changes'),
                    option('accept', 'Take it quietly', 0, '+30 PP; when it leaks you lose 6% of your following in ' + displayName(world, base.id)),
                    option('open', 'Take it openly', 0, '+15 PP'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            if (optionId === 'accept') {
                givePowerPoints(world, 30);
                const base = world.countries[decision.data.baseId];
                if (base) changeFollowers(world, base.id, player.id, -0.06 * (base.followers[player.id] || 0));
                return 'The money arrives (+30 PP). So, a little later, does the story';
            }
            if (optionId === 'open') {
                givePowerPoints(world, 15);
                return 'You announce the gift yourself (+15 PP)';
            }
            return 'You send the donor away';
        },
    },
    // Another movement proposes a joint campaign.
    joint_campaign: {
        playerType: 'nsa',
        build: function (world, player) {
            const rivalIds = rivalsOf(world, player.id);
            const partner = pickAtRandom(world, Object.values(world.nonStateActors).filter(function (other) { return other.id !== player.id && !rivalIds.includes(other.id); }));
            const place = pickAtRandom(world, listCountries(world).filter(function (country) { return (country.followers[player.id] || 0) >= 0.01 && !player.bannedIn[country.id] && !country.machineRule; }));
            if (!partner || !place) return null;
            const partnerName = displayName(world, partner.id);
            const placeName = displayName(world, place.id);
            return {
                fromId: partner.id, data: { placeId: place.id }, title: partnerName + ' proposes a joint campaign in ' + placeName,
                text: partnerName + ' wants to share a stage with you in ' + placeName + '.',
                defaultOptionId: 'decline',
                options: [
                    option('decline', 'Decline', 0, 'Nothing changes'),
                    option('join', 'Join them', 15, 'Both followings in ' + placeName + ' grow by 1.2 points of its people'),
                    option('lead', 'Lead it yourself', 30, 'Your following in ' + placeName + ' grows by 3 points; theirs does not'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const placeId = decision.data.placeId;
            const partnerName = displayName(world, decision.fromId);
            if (optionId === 'join') {
                changeFollowers(world, placeId, player.id, 0.012);
                changeFollowers(world, placeId, decision.fromId, 0.012);
                return 'You and ' + partnerName + ' fill the same square in ' + displayName(world, placeId);
            }
            if (optionId === 'lead') {
                changeFollowers(world, placeId, player.id, 0.03);
                return 'The campaign in ' + displayName(world, placeId) + ' carries your name alone';
            }
            return 'You decline the offer of ' + partnerName;
        },
    },
    // A state warns a movement to tone it down.
    warning: {
        playerType: 'nsa',
        build: function (world, player) {
            const place = pickAtRandom(world, listCountries(world).filter(function (country) {
                return (country.followers[player.id] || 0) >= 0.03 && !player.bannedIn[country.id] && !country.machineRule && player.sanctuary !== country.id;
            }));
            if (!place) return null;
            const name = displayName(world, place.id);
            return {
                fromId: place.id, title: name + ' warns you to tone it down',
                text: 'The interior ministry of ' + name + ' lets you know that your gatherings have been noticed.',
                defaultOptionId: 'comply',
                options: [
                    option('comply', 'Tone it down', 0, 'You lose 8% of your following in ' + name),
                    option('defy', 'Defy them', 0, '60%: your following there grows by 2 points and the government loses face. Otherwise you are banned there'),
                    option('underground', 'Go underground', 15, 'Nothing is lost'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const placeId = decision.fromId;
            const place = world.countries[placeId];
            const name = displayName(world, placeId);
            if (optionId === 'underground') return 'Your people in ' + name + ' stop meeting in the open';
            if (optionId === 'defy') {
                if (nextRandom(world) < 0.6) {
                    changeFollowers(world, placeId, player.id, 0.02);
                    changeCountryParameter(world, placeId, 'legitimacy', { add: -2 });
                    return 'You defy ' + name + '. The crowd is larger than the police';
                }
                player.bannedIn[placeId] = true;
                changeFollowers(world, placeId, player.id, -0.5 * (place.followers[player.id] || 0));
                return name + ' bans you. Half your following there melts away';
            }
            changeFollowers(world, placeId, player.id, -0.08 * (place.followers[player.id] || 0));
            return 'You tone it down in ' + name;
        },
    },
};

function raiseOffer(world) {
    const player = playerOf(world);
    const lastVariant = world.lastOfferVariant;
    const variants = Object.keys(OFFERS).filter(function (variant) { return OFFERS[variant].playerType === world.player.type && variant !== lastVariant; });
    // Try the variants in a random order until one fits the situation.
    while (variants.length) {
        const variant = variants.splice(Math.floor(nextRandom(world) * variants.length), 1)[0];
        const built = OFFERS[variant].build(world, player);
        if (!built) continue;
        built.kind = 'offer';
        built.variant = variant;
        built.data = built.data || {};
        if (raiseDecision(world, built)) world.lastOfferVariant = variant;
        return;
    }
}

// ── War: the breaking edge and the offer of peace ───────────────────────────

function findWar(world, decision) {
    return world.wars.find(function (war) { return war.id === decision.data.warId; }) || null;
}

// The player's own side has fallen below 30 morale. Returns the decision, or null when it could not be raised.
export function raiseBreakingEdgeDecision(world, war, breakingSide) {
    if (!world.player) return null;
    const enemyId = breakingSide === 'attacker' ? war.defender : war.attacker;
    const morale = breakingSide === 'attacker' ? war.attackerMorale : war.defenderMorale;
    const enemyMorale = breakingSide === 'attacker' ? war.defenderMorale : war.attackerMorale;
    const collapsePercent = Math.round(100 * collapseChanceOf(morale));
    return raiseDecision(world, {
        kind: 'breaking_edge', fromId: enemyId, data: { warId: war.id, side: breakingSide }, title: 'Your armies are at the breaking edge',
        text: 'Morale ' + Math.round(morale) + ' against ' + Math.round(enemyMorale) + ' for ' + displayName(world, enemyId) + '. Below 30 an army can break at any time. '
            + 'If it breaks you capitulate without conditions: you pay reparations for 8 years and your regime is replaced.',
        defaultOptionId: 'fight_on',
        options: [
            option('fight_on', 'Fight on', 0, 'Chance of collapse about ' + collapsePercent + '% a year, more as morale falls'),
            option('sue_for_peace', 'Sue for peace', 0, 'Reparations for 5 years (a fifth of your income); legitimacy −15. They may refuse'),
            option('mobilise', 'Call up everyone', 40, 'Morale +12; unrest +10'),
        ],
    });
}

function resolveBreakingEdge(world, decision, optionId) {
    const war = findWar(world, decision);
    if (!war) return 'The war is already over';
    if (optionId === 'sue_for_peace') {
        const answer = offerPeace(world, war, decision.data.side);
        return answer === 'refused' ? 'You ask for peace. ' + displayName(world, decision.fromId) + ' demands unconditional capitulation, and the war goes on' : 'You ask for peace, and get it at a price';
    }
    if (optionId === 'mobilise') {
        const moraleKey = decision.data.side + 'Morale';
        war[moraleKey] = clamp(war[moraleKey] + 12, 0, 100);
        changeCountryParameter(world, world.player.id, 'unrest', { add: 10 });
        return 'Everyone who can carry a rifle is called up (morale +12, unrest +10)';
    }
    return 'You fight on';
}

// The enemy of the player asks for peace. Returns the decision, or null when it could not be raised.
export function raisePeaceOfferDecision(world, war, suingSide) {
    if (!world.player) return null;
    const suingId = suingSide === 'attacker' ? war.attacker : war.defender;
    return raiseDecision(world, {
        kind: 'peace_offer', fromId: suingId, data: { warId: war.id, side: suingSide }, title: displayName(world, suingId) + ' sues for peace',
        text: displayName(world, suingId) + ' is at the breaking edge and asks for terms.',
        defaultOptionId: 'accept',
        options: [
            option('accept', 'Accept: peace with reparations', 0, 'The war ends. They pay you for 5 years; their government survives, discredited'),
            option('refuse', 'Demand unconditional capitulation', 0, 'The war goes on. If they break: 8 years of reparations and their regime is replaced by yours'),
            option('ceasefire', 'Offer a ceasefire', 0, 'The war ends. Nothing is paid'),
        ],
    });
}

function resolvePeaceOffer(world, decision, optionId) {
    const war = findWar(world, decision);
    if (!war) return 'The war is already over';
    const suingId = decision.fromId;
    if (optionId === 'refuse') return 'You demand that ' + displayName(world, suingId) + ' surrender without conditions. The war goes on';
    if (optionId === 'ceasefire') { endWar(world, war, 'armistice'); return 'You let ' + displayName(world, suingId) + ' go without payment'; }
    endWar(world, war, decision.data.side === 'attacker' ? 'defender' : 'attacker', 'reparations');
    return 'You accept. ' + displayName(world, suingId) + ' will pay';
}

// ── The threshold ───────────────────────────────────────────────────────────

function raiseThreshold(world) {
    world.thresholdTurn = world.turn;
    addLogEntry(world, { kind: 'turning', importance: 3, text: 'THE THRESHOLD: there is no longer any task a person does that a machine cannot do as well. Nothing looks different this morning. Everything is' });
    if (!world.player) return;
    raiseDecision(world, {
        kind: 'threshold', fromId: null, data: {}, title: 'The machines have passed us',
        text: 'General machine intelligence is here. Every capital, boardroom and congregation is deciding today what it means.',
        defaultOptionId: 'watch',
        options: [
            option('watch', 'Watch and wait', 0, 'Nothing changes'),
            option('pause', 'Call for a pause', 20, 'World AI risk −4; tension −1'),
            option('race', 'Seize the moment', 0, '+25 PP; world AI risk +3'),
        ],
    });
}

function resolveThreshold(world, decision, optionId) {
    if (optionId === 'pause') {
        changeWorldParameter(world, 'aiRisk', { add: -4 });
        changeWorldParameter(world, 'globalTension', { add: -1 });
        return 'Your call for a pause is heard. For one season the laboratories slow down';
    }
    if (optionId === 'race') {
        givePowerPoints(world, 25);
        changeWorldParameter(world, 'aiRisk', { add: 3 });
        return 'You move first while the others deliberate (+25 PP)';
    }
    return 'You watch, and wait';
}

// ── Elections ───────────────────────────────────────────────────────────────

const ELECTION_SAFE_MARGIN = 0.08;        // a lead this wide is not worth a question

// The next election of a free state: seasons until the vote, and how the governing ideology polls.
// Elections are held every four years in the autumn, staggered between countries (see politics.updateRegimes).
export function electionForecastOf(world, countryId) {
    const country = world.countries[countryId];
    if (!country || country.machineRule || (country.regime !== 'democracy' && country.regime !== 'alib')) return null;
    const countryIndex = listCountries(world).indexOf(country);
    let seasonsUntilVote = TURNS_PER_YEAR - 1 - world.season;
    let year = world.year;
    while ((year + countryIndex) % 4 !== 0) { year++; seasonsUntilVote += TURNS_PER_YEAR; }
    let challenger = null;
    for (const ideology of POLITICAL_IDEOLOGIES) {
        if (ideology === country.regime) continue;
        if (!challenger || country.politics[ideology] > country.politics[challenger]) challenger = ideology;
    }
    return { seasonsUntilVote: seasonsUntilVote, challenger: challenger, lead: country.politics[country.regime] - country.politics[challenger] };
}

function raiseElectionDecision(world) {
    if (world.player.type !== 'state') return;
    const forecast = electionForecastOf(world, world.player.id);
    if (!forecast || (forecast.seasonsUntilVote !== 4 && forecast.seasonsUntilVote !== 2) || forecast.lead >= ELECTION_SAFE_MARGIN) return;
    const player = playerOf(world);
    const ownLabel = IDEOLOGY_LABELS[player.regime];
    const challengerLabel = IDEOLOGY_LABELS[forecast.challenger];
    // The governing side loses office when the challenger leads by more than three points.
    const standing = forecast.lead < -0.03 ? 'On these numbers you lose office.' : forecast.lead < 0.03 ? 'It is too close to call.' : 'You lead, narrowly.';
    raiseDecision(world, {
        kind: 'election', fromId: null, data: { challenger: forecast.challenger },
        title: 'An election in ' + forecast.seasonsUntilVote + ' seasons: ' + ownLabel + ' ' + Math.round(100 * player.politics[player.regime]) + '%, ' + challengerLabel + ' ' + Math.round(100 * player.politics[forecast.challenger]) + '%',
        text: 'Your country votes in ' + forecast.seasonsUntilVote + ' seasons. ' + standing + ' A government that loses the vote is out — and so are you.',
        defaultOptionId: 'trust',
        options: [
            option('trust', 'Trust the voters', 0, 'Nothing changes'),
            option('campaign', 'Campaign', 25, ownLabel + ' support +4 points'),
            option('deliver', 'Deliver something they can feel', 35, 'Legitimacy +4, unemployment −0.8 points, ' + ownLabel + ' support +2 points'),
            option('discredit', 'Discredit the challengers', 15, '60%: ' + ownLabel + ' support +5 points. Otherwise it backfires: −3 points, legitimacy −2'),
        ],
    });
}

function resolveElection(world, decision, optionId) {
    const playerId = world.player.id;
    const player = playerOf(world);
    if (optionId === 'campaign') {
        shiftPolitics(world, playerId, player.regime, 0.04);
        return 'You take the campaign to every square and every screen';
    }
    if (optionId === 'deliver') {
        changeCountryParameter(world, playerId, 'legitimacy', { add: 4 });
        changeCountryParameter(world, playerId, 'unemployment', { add: -0.008 });
        shiftPolitics(world, playerId, player.regime, 0.02);
        return 'The cheques arrive before the ballots do';
    }
    if (optionId === 'discredit') {
        if (nextRandom(world) < 0.6) {
            shiftPolitics(world, playerId, player.regime, 0.05);
            return 'The story about the challengers sticks';
        }
        shiftPolitics(world, playerId, player.regime, -0.03);
        changeCountryParameter(world, playerId, 'legitimacy', { add: -2 });
        return 'The smear is traced back to you';
    }
    return 'You leave it to the voters';
}

// ── The season ──────────────────────────────────────────────────────────────

// Called at the end of a season, after the world has moved: what does the world ask of the player now?
export function raiseSeasonDecisions(world, resolvedTurn) {
    if (!world.player || world.status !== 'running') return;
    ensureDecisionState(world);
    if (!world.thresholdTurn && world.globals.agiProgress >= THRESHOLD_AGI_PROGRESS) raiseThreshold(world);
    raiseElectionDecision(world);
    raiseHostileActDecision(world, resolvedTurn);
    const raisedThisSeason = world.decisions.some(function (pending) { return pending.raisedTurn === world.turn; });
    if (raisedThisSeason) return;
    const isOverdue = world.turn - world.lastDecisionTurn >= LONGEST_SEASONS_WITHOUT_DECISION;
    if (isOverdue || nextRandom(world) < OFFER_CHANCE_PER_SEASON) raiseOffer(world);
}

// The threshold is announced even in a world without a player.
export function announceThresholdWithoutPlayer(world) {
    if (world.player || world.thresholdTurn || world.globals.agiProgress < THRESHOLD_AGI_PROGRESS) return;
    raiseThreshold(world);
}

export function listDecisions(world) {
    const player = playerOf(world);
    return (world.decisions || []).map(function (decision) {
        return Object.assign({}, decision, {
            options: decision.options.map(function (choice) { return Object.assign({}, choice, { affordable: !player || player.powerPoints >= choice.cost }); }),
        });
    });
}

function applyAnswer(world, decision, optionId) {
    if (decision.kind === 'hostile_act') return resolveHostileAct(world, decision, optionId);
    if (decision.kind === 'crisis') return resolveCrisis(world, decision, optionId);
    if (decision.kind === 'threshold') return resolveThreshold(world, decision, optionId);
    if (decision.kind === 'breaking_edge') return resolveBreakingEdge(world, decision, optionId);
    if (decision.kind === 'peace_offer') return resolvePeaceOffer(world, decision, optionId);
    if (decision.kind === 'election') return resolveElection(world, decision, optionId);
    if (decision.kind === 'offer' && OFFERS[decision.variant]) return OFFERS[decision.variant].resolve(world, decision, optionId);
    return '';
}

// The player answers. Returns { ok, text }.
export function resolveDecision(world, decisionId, optionId) {
    ensureDecisionState(world);
    const decision = world.decisions.find(function (pending) { return pending.id === Number(decisionId); });
    if (!decision) return { ok: false, text: 'no such decision' };
    const choice = decision.options.find(function (candidate) { return candidate.id === optionId; });
    if (!choice) return { ok: false, text: 'no such answer' };
    const player = playerOf(world);
    if (player.powerPoints < choice.cost) return { ok: false, text: 'not enough power points' };
    player.powerPoints -= choice.cost;
    world.decisions = world.decisions.filter(function (pending) { return pending !== decision; });
    const text = applyAnswer(world, decision, optionId);
    addLogEntry(world, { kind: 'decision', targetId: world.player.id, importance: 1, text: text });
    return { ok: true, text: text, label: choice.label, cost: choice.cost };
}

// Called at the start of the next season: what was left unanswered takes its default, free of charge.
export function expireDecisions(world) {
    if (!world.player || !world.decisions || !world.decisions.length) return;
    const pending = world.decisions;
    world.decisions = [];
    for (const decision of pending) {
        const text = applyAnswer(world, decision, decision.defaultOptionId);
        addLogEntry(world, { kind: 'decision', targetId: world.player.id, importance: 1, text: 'No answer given — ' + text });
    }
}
