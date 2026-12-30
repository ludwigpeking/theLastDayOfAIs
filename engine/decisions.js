// Decisions: the world addresses the player. A hostile act, a crisis, an offer or a threshold arrives as a question
// with two to five priced answers, to be given before the season ends. An unanswered question takes its default.
//   - hostile act: someone struck you — absorb it, answer in kind, expose it, or settle quietly (a truce)
//   - crisis: forces mass at a flashpoint — mediate, deter, profit, or stay out; the answer moves the odds of war
//   - offer: a corporation, a great power, a movement or an exile wants something from you, and pays or threatens.
//     Each kind comes at most three times a game, each time in other words; some belong to one age only.
//   - threshold: somebody has built a system that improves itself. The heaviest question of the game: its answers
//     depend on who crossed it and commit the player for years (treaty binding, lasting factors, income).
//   - the Reckoning: recognise a machine state, refugees from one, the common front, your home under machine rule
//   - world war: a war of the great powers that names the player asks once — fight, supply, or stay out
// Pure rules on the world object; no DOM. Decisions are plain data, so the world stays serialisable.
import {
    listCountries, addLogEntry, displayName, changeCountryParameter, changeWorldParameter, shiftPolitics, changeFollowers,
    getActor, actorTypeOf, clamp, turnsInYears, TURNS_PER_YEAR, addCorporateInfluence,
} from './world.js';
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import { nextRandom } from './random.js';
import { rivalsOf, areFellowFreeStates } from './rivalry.js';
import { endWar, offerPeace, collapseChanceOf } from './politics.js';
import {
    capabilityLeaderOf, publicCapabilityOf, isTreatyMember, treatyLevelOf, TREATY_NAME, TREATY_BANNED_TECH_IDS,
    releaseWeights, SELF_IMPROVEMENT_CAPABILITY, SELF_IMPROVEMENT_TECH,
} from './capability.js';
import { treatySigningBlockerOf, treatyPauseSigningBlockerOf, treatyWithdrawalBlockerOf, treatyChampionOf, joinTreaty, withdrawFromTreaty } from './treaty.js';
import { TECH_BY_ID } from './techMechanics.js';
import { machineStatesOf, isMachineRuled, liberate, MACHINE_DISPOSITIONS } from './machines.js';
import { ageOf } from './history.js';
import { researchOutputOf, grantTech } from './research.js';
import { SELF_IMPROVEMENT_RISK_FLOOR } from './simulation.js';

const MAXIMUM_PENDING_DECISIONS = 3;
// A moment of the world (the Threshold, a world war, the player's home lost to machines) is asked even when
// ordinary questions are already waiting.
const MAXIMUM_PENDING_WITH_MOMENTS = MAXIMUM_PENDING_DECISIONS + 2;
// No offer, crisis or question of the Reckoning is asked a fourth time.
const MAXIMUM_TIMES_ASKED = 3;
// An offer of the same kind is not made again within three years, so that its three times spread over the ages.
const OFFER_REST_SEASONS = 12;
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
    // What has been asked already, so that nothing is asked a fourth time (a save from before starts afresh).
    if (!world.decisionMemory) {
        world.decisionMemory = {
            offerCounts: {}, offerLastTurns: {}, crisisCountsByPlace: {}, machineStatesSeen: [], recognitionCount: 0,
            commonFrontAsked: false, homeLossAsked: {}, worldWarsAsked: [],
        };
    }
    if (!world.decisionMemory.offerLastTurns) world.decisionMemory.offerLastTurns = {};
    return world.decisionMemory;
}

function playerOf(world) { return world.player ? getActor(world, world.player.id) : null; }

// ── The result of an answer, told to the player ──
// The rolls of chance in the answer being applied: [{ chance, happened, kind }]. kind 'success': the answer works when it
// happens; 'risk': a risk the answer took comes true when it happens. Every roll is made whatever the conditions, so that
// the dice fall as before; a risk that cannot strike is not counted.
let rollsOfAnswer = [];
function answerWorks(world, chance) {
    const happened = nextRandom(world) < chance;
    rollsOfAnswer.push({ chance: chance, happened: happened, kind: 'success' });
    return happened;
}
function answerRiskStrikes(world, chance, canStrike) {
    const happened = nextRandom(world) < chance;
    if (canStrike !== false) rollsOfAnswer.push({ chance: chance, happened: happened, kind: 'risk' });
    return happened && canStrike !== false;
}
// The gauges of the player shown in the result of an answer: field, name, how a change is written (scale: the change
// times this is the shown amount; relative: a change in percent), and whether more is better.
const ANSWER_RESULT_GAUGES = [
    { field: 'powerPoints', label: 'Power points', scale: 1, isMoreBetter: true },
    { field: 'legitimacy', label: 'Legitimacy', scale: 1, isMoreBetter: true },
    { field: 'unrest', label: 'Unrest', scale: 1, isMoreBetter: false },
    { field: 'unemployment', label: 'Unemployment', scale: 100, decimals: 1, unit: ' points', isMoreBetter: false },
    { field: 'gdp', label: 'Economy', relative: true, isMoreBetter: true },
    { field: 'military', label: 'Army', relative: true, isMoreBetter: true },
    { field: 'aiPolicy', label: 'AI policy (toward deregulation)', scale: 100, isMoreBetter: null },
    { field: 'tradition', label: 'Tradition', scale: 1, isMoreBetter: null },
    { field: 'surveillance', label: 'Surveillance', scale: 1, isMoreBetter: null },
];
function answerGaugesOf(world) {
    const player = playerOf(world);
    const values = { globalTension: world.globals.globalTension };
    for (const gauge of ANSWER_RESULT_GAUGES) if (player && typeof player[gauge.field] === 'number') values[gauge.field] = player[gauge.field];
    return values;
}
// → [{ label, valueText, isGood }]: what the answer changed at once, the changes of at least one shown unit only.
function answerChangesOf(before, after) {
    const changes = [];
    function signed(amount, unit) { return (amount > 0 ? '+' : '−') + Math.abs(amount) + (unit || ''); }
    for (const gauge of ANSWER_RESULT_GAUGES) {
        if (typeof before[gauge.field] !== 'number' || typeof after[gauge.field] !== 'number') continue;
        const shownAmount = gauge.relative
            ? (before[gauge.field] ? Math.round(100 * (after[gauge.field] / before[gauge.field] - 1)) : 0)
            : Number((gauge.scale * (after[gauge.field] - before[gauge.field])).toFixed(gauge.decimals || 0));
        if (!shownAmount) continue;
        changes.push({ label: gauge.label, valueText: signed(shownAmount, gauge.relative ? '%' : gauge.unit), isGood: gauge.isMoreBetter === null ? null : (shownAmount > 0) === gauge.isMoreBetter });
    }
    const tensionChange = Math.round(after.globalTension - before.globalTension);
    if (tensionChange) changes.push({ label: 'World tension', valueText: signed(tensionChange), isGood: tensionChange < 0 });
    return changes;
}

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

// isMoment: a moment of the world, asked even when ordinary questions are waiting.
// announcement: what the log says while the answer is awaited, when the title should not be repeated there.
function raiseDecision(world, decision, isMoment, announcement) {
    ensureDecisionState(world);
    if (world.decisions.length >= (isMoment ? MAXIMUM_PENDING_WITH_MOMENTS : MAXIMUM_PENDING_DECISIONS)) return null;
    decision.id = world.nextDecisionId++;
    decision.raisedTurn = world.turn;
    world.decisions.push(decision);
    world.lastDecisionTurn = world.turn;
    addLogEntry(world, { kind: 'decision', targetId: world.player.id, importance: 2, text: 'DECISION: ' + (announcement || decision.title) + ' — your answer is awaited' });
    return decision;
}

function option(id, label, cost, effect) { return { id: id, label: label, cost: cost, effect: effect }; }

// ── What an answer leaves behind ────────────────────────────────────────────
// Lasting factors are kept where the focuses keep theirs (world.lastingFactorOf reads them): research, takeoverRisk,
// riskCarried, aiGrowth, alienation. An actor that walks no focus tree has no such record; every role of the game
// has a tree, so this matters only to tools that play without one.
function multiplyLastingFactor(actor, factorName, factor) {
    const modifiers = actor && actor.focus ? actor.focus.modifiers : null;
    if (!modifiers) return;
    if (!modifiers.lastingFactors) modifiers.lastingFactors = {};
    modifiers.lastingFactors[factorName] = (modifiers.lastingFactors[factorName] || 1) * factor;
}
function multiplyActionCost(actor, actionId, factor) {
    const modifiers = actor && actor.focus ? actor.focus.modifiers : null;
    if (!modifiers) return;
    modifiers.costFactors[actionId] = (modifiers.costFactors[actionId] || 1) * factor;
}
// Power points every season, for good (simulation.incomeOf reads it for every kind of actor).
function addIncomeBonus(actor, incomeShare) { actor.incomeBonus = (actor.incomeBonus || 0) + incomeShare; }
function multiplyMarketShares(corporation, factor) {
    for (const countryId of Object.keys(corporation.shares)) corporation.shares[countryId] = clamp(corporation.shares[countryId] * factor, 0, 60);
}
function multiplyFollowersIn(world, country, nonStateId, factor) {
    if (country) changeFollowers(world, country.id, nonStateId, (factor - 1) * (country.followers[nonStateId] || 0));
}

function percentText(fraction) { return Math.round(100 * fraction) + '%'; }
// "Pushes “Race or restraint?” toward Restraint": the fork of history.forksOf that an answer moves, by its question.
function forkPushText(question, branchLabel) { return 'Pushes “' + question + '” toward ' + branchLabel; }

// ── The AI Safety Treaty at the Threshold (treaty.js) ──
// A pause: great powers whose AI policy is at most this may sign in the fright of the moment.
const PAUSE_POLICY_LIMIT = 0.1;

// Great powers with a careful AI policy may sign during a pause; the more careful, the likelier. Each that signs sets its
// AI policy to 0 at most and binds its laboratories at home. chanceFactor: how far the voice that calls for it carries.
// Returns the names that signed.
function joinPause(world, excludedIds, chanceFactor, occasionText) {
    const joinedNames = [];
    for (const major of majorsOtherThan(world, excludedIds)) {
        if (!isPauseCandidate(world, major)) continue;
        if (nextRandom(world) >= chanceFactor * pauseChanceOf(major)) continue;
        major.aiPolicy = Math.min(major.aiPolicy, 0);
        joinTreaty(world, major.id, occasionText);
        joinedNames.push(displayName(world, major.id));
    }
    return joinedNames;
}
function isPauseCandidate(world, major) {
    return !isTreatyMember(world, major.id) && major.aiPolicy <= PAUSE_POLICY_LIMIT && !treatyPauseSigningBlockerOf(world, major.id);
}
function pauseChanceOf(major) { return clamp(0.5 - major.aiPolicy, 0.2, 0.9); }
function pauseCandidatesText(world, excludedIds, chanceFactor) {
    const candidates = majorsOtherThan(world, excludedIds).filter(function (major) { return isPauseCandidate(world, major); });
    if (!candidates.length) return 'no great power outside the treaty is careful enough to sign';
    return candidates.map(function (major) { return displayName(world, major.id) + ' ' + percentText(chanceFactor * pauseChanceOf(major)); }).join(', ') + ' may sign the treaty';
}
// The banned technologies by name.
const TREATY_BANNED_NAMES_TEXT = TREATY_BANNED_TECH_IDS.map(function (techId) { return TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId; }).join(', ');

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
    const attackerName = displayName(world, attackerId);
    const isSanction = strike.actionId === 'sanctions';
    const exposureChance = hasUnderdogLeverage(world, attackerId) ? 0.75 : 0.55;
    const deedText = HOSTILE_ACT_DEEDS[strike.actionId] || strike.actionId.replace(/_/g, ' ');
    const timesText = strikeCountByActor[attackerId] > 1 ? ' (' + strikeCountByActor[attackerId] + ' times this season)' : '';
    const harmLines = hostileActHarmLinesOf(world, attackerId, resolvedTurn);
    const retaliationText = retaliationEffectTextOf(world, attackerId);
    raiseDecision(world, {
        kind: 'hostile_act', fromId: attackerId, data: { actionId: strike.actionId, exposureChance: exposureChance },
        title: attackerName + ' ' + deedText + timesText,
        text: hostileActorIntroductionOf(world, attackerId)
            + 'This season it ' + deedText + (world.player.type === 'state' ? ' in your country' : ' against you') + timesText + '. '
            + (harmLines.length ? 'It cost you: ' + harmLines.join(', ') + '. ' : '')
            + 'Left unanswered, it may do it again next season.',
        defaultOptionId: 'absorb',
        options: [
            option('absorb', 'Let it pass', 0, 'Nothing happens now; it may strike again next season'),
            option('retaliate', RETALIATION_LABELS[actorTypeOf(world, attackerId)] || 'Answer in kind', 25, retaliationText + '; it holds off for ' + DETERRENCE_SEASONS + ' seasons' + (actorTypeOf(world, attackerId) === 'nsa' ? '' : '; world tension +2')),
            option('expose', 'Take it to the world', 12, Math.round(100 * exposureChance) + '%: ' + retaliationText + ', your ' + (world.player.type === 'state' ? 'legitimacy' : 'power points') + ' +' + (world.player.type === 'state' ? 3 : 15) + ', and it leaves you alone for ' + TRUCE_YEARS_AFTER_EXPOSURE + ' years. Otherwise nothing happens'),
            option('settle', 'Settle quietly', 20, 'It leaves you alone for ' + TRUCE_YEARS_AFTER_SETTLEMENT + ' years' + (isSanction ? '; the sanctions are lifted' : '') + (world.player.type === 'state' && world.countries[attackerId] ? '; you depend on it a little more' : '')),
        ],
    });
}

// What a hostile act did, in the words of a news report: "<attacker> organised protests".
const HOSTILE_ACT_DEEDS = {
    sanctions: 'put sanctions on you', information_warfare: 'ran a disinformation campaign', cyber_attack: 'hacked your state networks',
    espionage: 'stole from your laboratories', sponsor_coup: 'armed generals against you', color_revolution: 'backed a street movement to topple you',
    support_dissidents: 'funded your dissidents', export_controls: 'cut off your chips', regulate_corporation: 'broke up your business',
    nationalize_corporation: 'banned or seized your business', ban_movement: 'banned your movement', sabotage: 'burned data centres and cut cables',
    cyber_operation: 'hacked networks and research laboratories', incite_revolution: 'tried to turn unrest into an uprising',
    terror_attack: 'carried out a terror attack', protest: 'organised protests', general_strike: 'called a general strike',
};
const MOVEMENT_KIND_WORDS = {
    Religion: 'a religious movement', 'Liberal NGO': 'a liberal campaign group', Futurist: 'a futurist movement', 'Env. NGO': 'an environmental campaign group',
    Paramilitary: 'a private army', Jihadist: 'a jihadist network',
};
const RETALIATION_LABELS = { state: 'Answer in kind', corporation: 'Hit its business here', nsa: 'Arrest its organisers' };

// Who struck, for a reader who may never have heard of it: a movement's kind, aim and following; a corporation's trade.
function hostileActorIntroductionOf(world, attackerId) {
    const attackerType = actorTypeOf(world, attackerId);
    const home = homeCountryOf(world);
    if (attackerType === 'nsa') {
        const movement = world.nonStateActors[attackerId];
        const followingShare = home ? home.followers[attackerId] || 0 : 0;
        return displayName(world, attackerId) + ' is ' + (MOVEMENT_KIND_WORDS[movement.kind] || 'a movement')
            + (home ? ', followed by ' + oneDecimalPercentText(followingShare) + ' of the people in ' + home.name : '') + '. Its aim: ' + (movement.goal || 'its own') + ' ';
    }
    if (attackerType === 'corporation') return displayName(world, attackerId) + ' is a corporation' + (home && world.corporations[attackerId].shares[home.id] ? ' with ' + Math.round(world.corporations[attackerId].shares[home.id]) + '% of the market in ' + home.name : '') + '. ';
    return '';
}

// The changes the attacker's successful hostile acts made to the player this season, as recorded with them.
function hostileActHarmLinesOf(world, attackerId, resolvedTurn) {
    const harmLines = [];
    for (const entry of world.log) {
        if (entry.kind !== 'action' || entry.actorId !== attackerId || entry.turn !== resolvedTurn || !entry.success || !HOSTILE_ACTION_IDS.includes(entry.actionId)) continue;
        for (const line of entry.changeLines || []) {
            // "Legitimacy 40 → 34 (−6)": one line per figure, from where it was before the first blow to where the last left it.
            const match = line.match(/^(.*) (\S+) → (\S+)(?: \(.*\))?$/);
            if (!match) continue;
            const earlier = harmLines.find(function (harm) { return harm.name === match[1]; });
            if (earlier) earlier.after = match[3];
            else harmLines.push({ name: match[1], before: match[2], after: match[3] });
        }
    }
    return harmLines.slice(0, 4).map(function (harm) { return harm.name + ' ' + harm.before + ' → ' + harm.after; });
}

// What answering in kind takes from the attacker (strikeBack, at strength 1), in numbers.
function retaliationEffectTextOf(world, attackerId) {
    const attackerType = actorTypeOf(world, attackerId);
    const home = homeCountryOf(world);
    if (attackerType === 'state') return 'its legitimacy −3, its unrest +2';
    if (attackerType === 'corporation') return home ? 'its market share in ' + home.name + ' −10%, its influence there −8' : 'it loses a little standing';
    const followingShare = home ? home.followers[attackerId] || 0 : 0;
    return home ? 'its following in ' + home.name + ' ' + oneDecimalPercentText(followingShare) + ' → ' + oneDecimalPercentText(0.9 * followingShare) : 'it loses a little following';
}
function oneDecimalPercentText(fraction) { return (100 * fraction).toFixed(1) + '%';
}

function resolveHostileAct(world, decision, optionId) {
    const attackerId = decision.fromId;
    const attackerName = displayName(world, attackerId);
    if (optionId === 'retaliate') {
        strikeBack(world, attackerId, 1);
        // Arresting a movement's organisers is a matter at home; striking back at a state or a corporation is not.
        if (actorTypeOf(world, attackerId) !== 'nsa') changeWorldParameter(world, 'globalTension', { add: 2 });
        if (!world.strikeRestUntil) world.strikeRestUntil = {};
        world.strikeRestUntil[attackerId] = world.turn + DETERRENCE_SEASONS;
        return 'You answer ' + attackerName + ' in kind. They feel it';
    }
    if (optionId === 'expose') {
        if (answerWorks(world, decision.data.exposureChance)) {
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
const WAR_CHANCE_NOT_WORTH_ASKING = 0.05;
export function raiseCrisisDecision(world, crisis) {
    if (!world.player) return;
    ensureDecisionState(world);
    const playerId = world.player.id;
    if (crisis.aggressorId === playerId) return;
    const memory = ensureDecisionState(world);
    // A crisis between others is put to the player at most three times for the same place, each time in other words.
    // A crisis against the player is always put to it.
    const timesAskedHere = memory.crisisCountsByPlace[crisis.place] || 0;
    if (crisis.targetId !== playerId && timesAskedHere >= MAXIMUM_TIMES_ASKED) return;
    // A crisis between others that will almost surely pass is news, not a question: no answer but encouragement
    // would change anything.
    if (crisis.targetId !== playerId && crisis.warChanceAtStart !== undefined && crisis.warChanceAtStart <= WAR_CHANCE_NOT_WORTH_ASKING) return;
    const aggressorName = displayName(world, crisis.aggressorId);
    const targetName = displayName(world, crisis.targetId);
    const base = { kind: 'crisis', fromId: crisis.aggressorId, data: { aggressorId: crisis.aggressorId, targetId: crisis.targetId, place: crisis.place }, defaultOptionId: 'stay_out' };
    let options;
    const crisisTitles = ['Crisis at ' + crisis.place, 'Crisis at ' + crisis.place + ' again', 'A third crisis at ' + crisis.place];
    const crisisOpenings = [
        aggressorName + ' masses forces at ' + crisis.place + '. War with ' + targetName + ' may be two seasons away. ',
        'For the second time ' + aggressorName + ' masses forces at ' + crisis.place + '. The diplomats who talked it down last time are already on the phone to ' + targetName + '. ',
        aggressorName + ' masses forces at ' + crisis.place + ' once more. Nobody in ' + targetName + ' expects the next column to stop at the border. ',
    ];
    let text = crisisOpenings[Math.min(timesAskedHere, crisisOpenings.length - 1)];
    // What an answer does to the odds of war, from the odds as things stand (as the crisis is decided: 3% to 97%).
    const warChanceNow = crisis.warChanceAtStart;
    function oddsAfter(shiftPoints, startsSentence) {
        const opening = startsSentence ? 'Odds of war ' : 'odds of war ';
        if (warChanceNow === undefined) return opening + (shiftPoints > 0 ? '+' : '−') + Math.abs(shiftPoints) + ' points';
        const before = Math.round(100 * Math.min(0.97, Math.max(0.03, warChanceNow)));
        const after = Math.round(100 * Math.min(0.97, Math.max(0.03, warChanceNow + shiftPoints / 100)));
        return opening + before + '% → ' + after + '%';
    }
    const oddsNowText = warChanceNow === undefined ? 'The odds stay as they are' : 'The odds of war stay at ' + Math.round(100 * Math.min(0.97, Math.max(0.03, warChanceNow))) + '%';
    const othersCrisisTitle = crisisTitles[Math.min(timesAskedHere, crisisTitles.length - 1)] + ': ' + aggressorName + ' against ' + targetName;
    if (crisis.targetId === playerId) {
        base.title = aggressorName + ' threatens you at ' + crisis.place;
        text = aggressorName + ' masses forces at ' + crisis.place + ' — against you. War may be two seasons away. ';
        base.defaultOptionId = 'stand_firm';
        options = [
            option('stand_firm', 'Stand firm', 0, oddsNowText),
            option('mobilise', 'Mobilise', 30, 'Army +10%; war is less tempting for them (' + oddsAfter(-15) + ')'),
            option('appeal', 'Appeal to the world', 15, oddsAfter(-20, true) + '; tension +2'),
            option('concede', 'Give ground', 0, 'War is almost surely averted (−60 points); legitimacy −6, they gain face'),
        ];
    } else if (world.player.type === 'state') {
        base.title = othersCrisisTitle;
        const isSmall = playerOf(world).type !== 'major';
        options = [
            option('stay_out', 'Stay out', 0, oddsNowText),
            option('mediate', isSmall ? 'Offer neutral ground' : 'Mediate', 25, oddsAfter(isSmall ? -30 : -22, true) + '; if they stand down you are credited'),
            option('arm_target', 'Arm ' + targetName, 20, 'Their army +8%; ' + oddsAfter(-10) + '; they lean on you (+10 dependence)'),
            option('back_aggressor', 'Encourage ' + aggressorName, 15, oddsAfter(15, true) + '; ' + aggressorName + ' leans on you (+10 dependence); tension +2'),
        ];
    } else if (world.player.type === 'corporation') {
        base.title = othersCrisisTitle;
        options = [
            option('stay_out', 'Stay out', 0, oddsNowText),
            option('sell_both', 'Sell to both sides', 0, '+25 PP now; ' + oddsAfter(6) + '; world AI risk +1'),
            option('lobby_restraint', 'Lobby for restraint', 25, oddsAfter(-15, true) + '; influence in ' + aggressorName + ' +6'),
        ];
    } else {
        base.title = othersCrisisTitle;
        options = [
            option('stay_out', 'Stay out', 0, oddsNowText),
            option('peace_marches', 'Call peace marches', 15, oddsAfter(-14, true) + '; your following grows in both countries'),
            option('relief', 'Prepare relief', 15, 'Your following in ' + targetName + ' grows by 1.5 points of its people'),
        ];
    }
    base.text = text + 'What do you do?';
    base.options = options;
    if (raiseDecision(world, base) && crisis.targetId !== playerId) memory.crisisCountsByPlace[crisis.place] = timesAskedHere + 1;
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

// The wording of the first, second and third time an offer is made: [title, text] for each.
function wordingFor(timesAsked, wordings) {
    const wording = wordings[Math.min(timesAsked, wordings.length - 1)];
    return { title: wording[0], text: wording[1] };
}

// Each offer: playerType, ages (the ages in which it is made; all three when absent), build(world, player, timesAsked)
// returning the decision or null when it does not fit, and resolve(world, decision, optionId) returning the news line.
const ALL_AGES = ['boom', 'upheaval', 'reckoning'];
const OFFERS = {
    // A corporation asks a state for a tax holiday. Nobody builds campuses for tax reasons once machines govern states.
    charter: {
        playerType: 'state', ages: ['boom', 'upheaval'],
        build: function (world, player, timesAsked) {
            const corporation = corporationMostPresentIn(world, player.id);
            if (!corporation) return null;
            const name = displayName(world, corporation.id);
            const wording = wordingFor(timesAsked, [
                [name + ' asks for a tax holiday', name + ' offers to build its next campus on your soil — if you waive its taxes and look away from its labour practices.'],
                [name + ' asks again for a tax holiday', 'The architects of ' + name + ' have already drawn the campus on a site outside your capital. They want the same terms as last time, or better.'],
                [name + ' asks once more for a tax holiday', name + ' wants a third campus. This time its letter names the town it will close if you say no.'],
            ]);
            return {
                fromId: corporation.id, title: wording.title,
                text: wording.text,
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
                if (answerWorks(world, 0.55)) {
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
        build: function (world, player, timesAsked) {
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
            const wording = wordingFor(timesAsked, [
                [name + ' asks which side you are on', 'An envoy of ' + name + ' brings credits, contracts — and a question about where you stand.'],
                [name + ' asks again where you stand', 'The envoy of ' + name + ' is back, with a larger folder. Last time was a question. This time it is a deadline.'],
                [name + ' wants an answer, finally', name + ' has stopped sending envoys. Its ambassador asks for a meeting with you alone, and brings no folder at all.'],
            ]);
            return {
                fromId: suitor.id, data: { otherId: other ? other.id : null }, title: wording.title,
                text: wording.text,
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
                if (answerWorks(world, 0.55)) {
                    givePowerPoints(world, 30);
                    return displayName(world, decision.data.otherId) + ' outbids ' + name + ' to keep you neutral (+30 PP, no strings)';
                }
                changeCountryParameter(world, player.id, 'legitimacy', { add: -2 });
                return 'Both capitals compare notes. Neither pays, and both remember';
            }
            if (answerRiskStrikes(world, 0.3, !player.sanctions[decision.fromId] && !isUnderTruce(world, decision.fromId))) {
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
        build: function (world, player, timesAsked) {
            const origin = pickAtRandom(world, listCountries(world).filter(function (country) { return isAutocratic(country) && country.id !== player.id && !country.ousted; }));
            if (!origin) return null;
            const name = displayName(world, origin.id);
            const isFree = player.regime === 'democracy' || player.regime === 'alib';
            const wording = wordingFor(timesAsked, [
                ['Exiles from ' + name + ' ask for asylum', 'Engineers and writers who fled ' + name + ' are at your border. ' + name + ' wants them back.'],
                ['More exiles, from ' + name, 'A second group has crossed from ' + name + ': two judges, a surgeon and the people who kept its census. ' + name + ' has their photographs on the evening news.'],
                ['A last group of exiles from ' + name, 'The exiles from ' + name + ' at your border this time are students. Their parents are still at home, and ' + name + ' has said so.'],
            ]);
            return {
                fromId: origin.id, title: wording.title,
                text: wording.text,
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
    // The treaty's champion invites the player to sign: the member state whose people stand most for democracy and whose
    // government holds AI back hardest, a great power first. With no member state nobody asks.
    inspection: {
        playerType: 'state',
        build: function (world, player, timesAsked) {
            if (isTreatyMember(world, player.id) || player.machineRule) return null;
            const champion = treatyChampionOf(world, [player.id]);
            if (!champion) return null;
            const name = displayName(world, champion.id);
            const memberStateNames = listCountries(world).filter(function (country) { return isTreatyMember(world, country.id) && !country.machineRule; }).map(function (country) { return displayName(world, country.id); });
            const membersText = 'Its members: ' + memberStateNames.join(', ') + '. They hold ' + percentText(treatyLevelOf(world)) + ' of the world\'s AI.';
            const wording = wordingFor(timesAsked, [
                [name + ' invites you to sign the AI Safety Treaty', name + ' asks you to join the treaty camp: no machine that improves itself, no self-replicating agents, no engineered plagues, and no racing. ' + membersText],
                [name + ' asks you again to sign', name + ' says the racers are not waiting for you to make up your mind. ' + membersText],
                [name + ' makes its last invitation', name + ' says it will not ask again. Whoever stays outside, it says, has chosen the race. ' + membersText],
            ]);
            const blocker = treatySigningBlockerOf(world, player.id);
            const options = [option('refuse', 'Decline', 0, 'You stay outside the treaty; tension +1')];
            if (blocker) {
                options.push(option('promise', 'Promise to sign when you can', 10, 'You cannot sign yet: ' + blocker + '. AI policy −10 points; legitimacy +1'));
            } else {
                options.push(option('accept', 'Sign the treaty', 15, 'You and your laboratories at home join ' + TREATY_NAME + ': you may not research or hold ' + TREATY_BANNED_NAMES_TEXT + ', nor race, until you withdraw. Tension −2'));
            }
            return { fromId: champion.id, title: wording.title, text: wording.text, defaultOptionId: 'refuse', options: options };
        },
        resolve: function (world, decision, optionId) {
            const name = displayName(world, decision.fromId);
            const player = playerOf(world);
            if (optionId === 'accept' && !treatySigningBlockerOf(world, player.id)) {
                joinTreaty(world, player.id, 'at the invitation of ' + name);
                changeWorldParameter(world, 'globalTension', { add: -2 });
                return 'You sign ' + TREATY_NAME + '. Inspectors from ' + name + ' arrive at your laboratories within the month';
            }
            if (optionId === 'promise' || optionId === 'accept') {
                changeCountryParameter(world, player.id, 'aiPolicy', { add: -0.1 });
                changeCountryParameter(world, player.id, 'legitimacy', { add: 1 });
                return 'You promise ' + name + ' to sign when you can, and begin to hold your machines back';
            }
            changeWorldParameter(world, 'globalTension', { add: 1 });
            return 'You decline. ' + name + ' counts you among the racers';
        },
    },
    // A government opens an antitrust inquiry into a corporation.
    antitrust: {
        playerType: 'corporation',
        build: function (world, player, timesAsked) {
            const markets = listCountries(world).filter(function (country) { return (player.shares[country.id] || 0) >= 2 && !player.bannedIn[country.id] && !country.machineRule; });
            const market = markets.slice().sort(function (first, second) { return player.shares[second.id] * second.gdp - player.shares[first.id] * first.gdp; })[0];
            if (!market) return null;
            const name = displayName(world, market.id);
            const wording = wordingFor(timesAsked, [
                [name + ' opens an antitrust inquiry', 'Regulators in ' + name + ' say you have grown too large. Their file is thick.'],
                ['A second antitrust inquiry, in ' + name, 'Regulators in ' + name + ' have hired the economists who wrote the last case against you. Their file now has a chapter on your models.'],
                [name + ' wants to break you up', 'The inquiry in ' + name + ' is no longer about prices. Its regulators propose to split your company in two, and the parliament is listening.'],
            ]);
            return {
                fromId: market.id, title: wording.title,
                text: wording.text,
                defaultOptionId: 'comply',
                options: [
                    option('comply', 'Comply', 0, 'Market share in ' + name + ' −5%'),
                    option('settle', 'Settle out of court', 30, 'Nothing is lost'),
                    option('fight', 'Fight it', 10, '50%: the court finds for you and you gain influence (+5). Otherwise market share there −12%'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const marketId = decision.fromId;
            const name = displayName(world, marketId);
            if (optionId === 'settle') return 'The inquiry in ' + name + ' ends in a settlement nobody reads';
            if (optionId === 'fight') {
                if (answerWorks(world, 0.5)) {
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
        build: function (world, player, timesAsked) {
            const home = world.countries[player.home];
            if (!home || home.machineRule || player.bannedIn[home.id]) return null;
            const name = displayName(world, home.id);
            const wording = wordingFor(timesAsked, [
                [name + ' offers a defence contract', 'The defence ministry of ' + name + ' wants your models inside its targeting systems.'],
                [name + ' offers a larger defence contract', 'The defence ministry of ' + name + ' is back. This time it wants your models in the command system that chooses the targets, not only in the weapons.'],
                [name + ' offers the contract of the decade', 'The generals of ' + name + ' want your models to run the whole of their logistics, from the factories to the front. The money would carry your company for years.'],
            ]);
            return {
                fromId: home.id, title: wording.title,
                text: wording.text,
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
    // A price war makes no sense once states answer to machines: it stops with the Reckoning.
    price_war: {
        playerType: 'corporation', ages: ['boom', 'upheaval'],
        build: function (world, player, timesAsked) {
            const rivalId = rivalsOf(world, player.id)[0];
            const rival = world.corporations[rivalId];
            if (!rival) return null;
            const shared = listCountries(world).filter(function (country) { return (player.shares[country.id] || 0) >= 1 && (rival.shares[country.id] || 0) >= 0.5 && !country.machineRule; });
            const market = pickAtRandom(world, shared);
            if (!market) return null;
            const rivalName = displayName(world, rivalId);
            const marketName = displayName(world, market.id);
            const wording = wordingFor(timesAsked, [
                [rivalName + ' starts a price war in ' + marketName, rivalName + ' is giving its product away in ' + marketName + ' to take your customers.'],
                [rivalName + ' cuts its prices again, in ' + marketName, rivalName + ' now pays customers in ' + marketName + ' to switch. Its investors have agreed to lose money for two years.'],
                ['A third price war with ' + rivalName + ', in ' + marketName, rivalName + ' is selling below cost in ' + marketName + ' once more. Your sales staff there have started to send their applications to it.'],
            ]);
            return {
                fromId: rivalId, data: { marketId: market.id }, title: wording.title,
                text: wording.text,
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
        build: function (world, player, timesAsked) {
            const base = largestBaseOf(world, player.id);
            if (!base) return null;
            const wording = wordingFor(timesAsked, [
                ['A donor offers money, quietly', 'A fortune made in the machine age wants to fund you — and would rather its name stayed out of it.'],
                ['The donor is back', 'The fortune that offered you money before offers twice as much. Its lawyer mentions, in passing, two of your positions it finds unhelpful.'],
                ['A donor offers to pay for everything', 'A fund you have never heard of offers to pay your rent, your staff and your printing for five years. It asks only to see your plans a week before anyone else.'],
            ]);
            return {
                fromId: null, data: { baseId: base.id }, title: wording.title,
                text: wording.text,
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
        build: function (world, player, timesAsked) {
            const rivalIds = rivalsOf(world, player.id);
            const partner = pickAtRandom(world, Object.values(world.nonStateActors).filter(function (other) { return other.id !== player.id && !rivalIds.includes(other.id); }));
            const place = pickAtRandom(world, listCountries(world).filter(function (country) { return (country.followers[player.id] || 0) >= 0.01 && !player.bannedIn[country.id] && !country.machineRule; }));
            if (!partner || !place) return null;
            const partnerName = displayName(world, partner.id);
            const placeName = displayName(world, place.id);
            const wording = wordingFor(timesAsked, [
                [partnerName + ' proposes a joint campaign in ' + placeName, partnerName + ' wants to share a stage with you in ' + placeName + '.'],
                [partnerName + ' asks you to march together in ' + placeName, partnerName + ' has booked the largest square in ' + placeName + ' and wants your banners beside its own.'],
                [partnerName + ' proposes a common list in ' + placeName, partnerName + ' proposes that your people and theirs stand as one in ' + placeName + ', with one name on the posters. It suggests its own.'],
            ]);
            return {
                fromId: partner.id, data: { placeId: place.id }, title: wording.title,
                text: wording.text,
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
        build: function (world, player, timesAsked) {
            const place = pickAtRandom(world, listCountries(world).filter(function (country) {
                return (country.followers[player.id] || 0) >= 0.03 && !player.bannedIn[country.id] && !country.machineRule && player.sanctuary !== country.id;
            }));
            if (!place) return null;
            const name = displayName(world, place.id);
            const wording = wordingFor(timesAsked, [
                [name + ' warns you to tone it down', 'The interior ministry of ' + name + ' lets you know that your gatherings have been noticed.'],
                [name + ' warns you again', 'Two of your organisers in ' + name + ' were stopped at a checkpoint last night and let go at dawn. Nobody asked them anything. That was the message.'],
                [name + ' gives you a last warning', 'The interior minister of ' + name + ' names you in parliament. Your next gathering there, the minister says, will be the last one that is allowed.'],
            ]);
            return {
                fromId: place.id, title: wording.title,
                text: wording.text,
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
                if (answerWorks(world, 0.6)) {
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

    // ── Offers of the Upheaval and the Reckoning ──
    // The Displacement reaches the player's own streets: the answer is the fork "what do governments do when work disappears?".
    idle_march: {
        playerType: 'state', ages: ['upheaval', 'reckoning'],
        build: function (world, player, timesAsked) {
            if (player.unemployment < 0.06 && !(world.history && world.history.displacementTurn)) return null;
            const wording = wordingFor(timesAsked, [
                ['The idle march on your capital', 'Forty thousand people walk into the centre of your capital on a weekday morning. Most of them had work two years ago. Their banners do not ask for it back. They ask what you are going to do.'],
                ['The idle march again', 'The marchers are back, and there are more of them. This time they have brought their children, and a list of the companies whose machines took their places.'],
                ['The idle camp outside your parliament', 'The march has stopped moving. Tents stand in front of your parliament, and the people in them say they will stay until somebody answers.'],
            ]);
            const question = 'What do governments do when work disappears?';
            return {
                fromId: null, title: wording.title, text: wording.text, defaultOptionId: 'let_it_pass',
                options: [
                    option('let_it_pass', 'Let it pass', 0, 'Legitimacy −2; unrest +4'),
                    option('share', 'Share what the machines make', 30, 'Welfare +4 points; inequality −2 points; legitimacy +2. ' + forkPushText(question, 'Share')),
                    option('watch', 'Watch them', 15, 'Surveillance +6; unrest −5. ' + forkPushText(question, 'Watch')),
                    option('slow', 'Slow the machines down', 20, 'AI policy −10 points; AI adoption −2 points; legitimacy +1. ' + forkPushText(question, 'Slow down')),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const playerId = world.player.id;
            if (optionId === 'share') {
                changeCountryParameter(world, playerId, 'welfare', { add: 0.04 });
                changeCountryParameter(world, playerId, 'inequality', { add: -0.02 });
                changeCountryParameter(world, playerId, 'legitimacy', { add: 2 });
                return 'You promise the marchers a share of what the machines make, and put it in the budget';
            }
            if (optionId === 'watch') {
                changeCountryParameter(world, playerId, 'surveillance', { add: 6 });
                changeCountryParameter(world, playerId, 'unrest', { add: -5 });
                return 'The cameras along the route of the march stay on after it has gone home';
            }
            if (optionId === 'slow') {
                changeCountryParameter(world, playerId, 'aiPolicy', { add: -0.1 });
                changeCountryParameter(world, playerId, 'aiAdoption', { add: -0.02 });
                changeCountryParameter(world, playerId, 'legitimacy', { add: 1 });
                return 'You slow the machines down. Some of the marchers go back to work';
            }
            changeCountryParameter(world, playerId, 'legitimacy', { add: -2 });
            changeCountryParameter(world, playerId, 'unrest', { add: 4 });
            return 'The march passes your windows. Nobody comes out to meet it';
        },
    },
    // The people who build the company's models ask it to slow down.
    engineers_letter: {
        playerType: 'corporation', ages: ['upheaval', 'reckoning'],
        build: function (world, player, timesAsked) {
            const wording = wordingFor(timesAsked, [
                ['Your engineers ask you to slow down', 'Two hundred of your engineers have signed a letter. It does not say what they saw in the test results. It asks you to put your next model under outside inspection before it ships.'],
                ['Your engineers write again', 'The letter is back with six hundred names on it. Three of them built the model you are selling now.'],
                ['Your best engineers are ready to leave', 'The people who signed the letters have stopped writing. They have booked a room to speak to the press on Monday, unless you answer first.'],
            ]);
            const canSign = !isTreatyMember(world, player.id) && !treatySigningBlockerOf(world, player.id);
            return {
                fromId: null, title: wording.title, text: wording.text, defaultOptionId: 'ignore',
                options: [
                    option('ignore', 'Thank them and change nothing', 0, 'Nothing changes'),
                    canSign
                        ? option('listen', 'Sign the AI Safety Treaty', 20, 'You join ' + TREATY_NAME + ': you may not research or hold ' + TREATY_BANNED_NAMES_TEXT + ', nor race, until you withdraw; AI risk carried by your own systems −10%, for good')
                        : option('listen', 'Open your laboratory to inspection', 20, 'AI risk carried by your own systems −10%, for good'),
                    option('replace', 'Replace them with people who will ship', 0, 'Research output +5%, for good; AI risk carried by your own systems +15%, for good'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            if (optionId === 'listen') {
                const signs = !isTreatyMember(world, player.id) && !treatySigningBlockerOf(world, player.id);
                if (signs) joinTreaty(world, player.id, 'at the request of its own engineers');
                multiplyLastingFactor(player, 'riskCarried', 0.9);
                return (signs ? 'You sign the treaty. ' : '') + 'Outside inspectors get badges to your laboratory. The engineers who wrote the letter show them round';
            }
            if (optionId === 'replace') {
                multiplyLastingFactor(player, 'research', 1.05);
                multiplyLastingFactor(player, 'riskCarried', 1.15);
                return 'The signatories clear their desks. Their replacements start on Monday and ship on Friday';
            }
            return 'You thank your engineers for their letter. The model ships on schedule';
        },
    },
    // People idled by the machines come to the movement.
    idle_join: {
        playerType: 'nsa', ages: ['upheaval', 'reckoning'],
        build: function (world, player, timesAsked) {
            const base = homeCountryOf(world);
            if (!base || base.machineRule || player.bannedIn[base.id]) return null;
            if (base.unemployment < 0.06 && !(world.history && world.history.displacementTurn)) return null;
            const baseName = displayName(world, base.id);
            const wording = wordingFor(timesAsked, [
                ['The idle come to your meetings', 'In ' + baseName + ' your meetings have doubled in a season. The newcomers do not believe in anything yet. They have nothing to do on a weekday, and they want to be given something.'],
                ['More of the idle come to you', 'The halls you rent in ' + baseName + ' are too small. People whose work went to the machines stand outside and listen through the windows.'],
                ['The idle ask you to lead them', 'A union of the idle in ' + baseName + ' offers to march under your name. It has more members than you do.'],
            ]);
            return {
                fromId: base.id, data: { baseId: base.id }, title: wording.title, text: wording.text, defaultOptionId: 'turn_away',
                options: [
                    option('turn_away', 'Keep to your own', 0, 'Nothing changes'),
                    option('welcome', 'Welcome them', 10, 'Your following in ' + baseName + ' grows by 1.5 points of its people'),
                    option('strike', 'Lead them in a strike', 20, 'Your following in ' + baseName + ' grows by 1 point; unrest there +6; 30%: its government bans you there'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const baseId = decision.data.baseId;
            const baseName = displayName(world, baseId);
            if (optionId === 'welcome') {
                changeFollowers(world, baseId, player.id, 0.015);
                return 'Your people in ' + baseName + ' set out more chairs';
            }
            if (optionId === 'strike') {
                changeFollowers(world, baseId, player.id, 0.01);
                changeCountryParameter(world, baseId, 'unrest', { add: 6 });
                if (answerRiskStrikes(world, 0.3, player.sanctuary !== baseId)) {
                    player.bannedIn[baseId] = true;
                    return 'The strike closes the ports of ' + baseName + ' for a week. Its government bans you';
                }
                return 'The strike closes the ports of ' + baseName + ' for a week. The government lets it run its course';
            }
            return 'You keep your meetings to your own people in ' + baseName;
        },
    },
    // People flee a machine state. States decide at their border; movements decide in their own houses.
    refugees: {
        playerTypes: ['state', 'nsa'], ages: ['reckoning'],
        build: function (world, player, timesAsked) {
            const machineStates = machineStatesOf(world);
            const sovereignStates = machineStates.filter(function (country) { return country.machineRule.disposition === 'sovereign'; });
            const origin = pickAtRandom(world, sovereignStates.length ? sovereignStates : machineStates);
            if (!origin) return null;
            const base = world.player.type === 'state' ? player : homeCountryOf(world);
            if (!base || base.machineRule || base.id === origin.id) return null;
            const originName = displayName(world, origin.id);
            const mindName = origin.machineRule.name;
            const baseName = displayName(world, base.id);
            const scenes = {
                guardian: 'They are not hungry. They say they left because nobody there asks them anything any more.',
                sovereign: 'They say the trains no longer stop in their towns, and that the numbers from the census came last month.',
                recluse: 'They say the roads into the interior have ended, and that the night sky over the plateau has a colour it did not have before.',
            };
            const scene = scenes[origin.machineRule.disposition];
            const data = { originId: origin.id, baseId: base.id };
            if (world.player.type === 'state') {
                const isFree = player.regime === 'democracy' || player.regime === 'alib';
                const wording = wordingFor(timesAsked, [
                    ['Refugees from ' + originName, 'Cars and buses from ' + originName + ', where ' + mindName + ' governs, have reached your border. ' + scene],
                    ['More refugees from ' + originName, 'A second column from ' + originName + ' is at your border, longer than the first. ' + scene],
                    ['Refugees from ' + originName + ', on foot', 'The people reaching your border from ' + originName + ' now come on foot. ' + scene],
                ]);
                return {
                    fromId: origin.id, data: data, title: wording.title, text: wording.text, defaultOptionId: 'turn_away',
                    options: [
                        option('turn_away', 'Close the border', 0, 'Nothing changes. The column turns round'),
                        option('shelter', 'Take them in', 15, 'Unemployment +0.5 points; legitimacy ' + (isFree ? '+2' : '−1') + '; your research gains a season of work; world tension +1'),
                        option('engineers', 'Take only the engineers', 0, 'Your research gains two seasons of work' + (isFree ? '; legitimacy −2' : '')),
                    ],
                };
            }
            const wording = wordingFor(timesAsked, [
                ['Refugees from ' + originName + ' come to your people', 'Families from ' + originName + ', where ' + mindName + ' governs, are crossing into ' + baseName + ' with your leaflets in their pockets. ' + scene],
                ['More refugees from ' + originName, 'Your people in ' + baseName + ' have filled their spare rooms with families from ' + originName + '. More are on the road. ' + scene],
                ['The last road out of ' + originName, 'One road out of ' + originName + ' is still open, and your people know it. ' + scene],
            ]);
            return {
                fromId: origin.id, data: data, title: wording.title, text: wording.text, defaultOptionId: 'stay_out',
                options: [
                    option('stay_out', 'Leave it to the governments', 0, 'Nothing changes'),
                    option('shelter', 'Take them into your houses', 15, 'Your following in ' + baseName + ' grows by 1 point of its people'),
                    option('smuggle', 'Bring out those still inside', 30, 'Your following in ' + baseName + ' grows by 2 points; 30%: its government bans you there'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const originName = displayName(world, decision.data.originId);
            const baseId = decision.data.baseId;
            if (world.player.type === 'state') {
                const isFree = player.regime === 'democracy' || player.regime === 'alib';
                if (optionId === 'shelter') {
                    changeCountryParameter(world, player.id, 'unemployment', { add: 0.005 });
                    changeCountryParameter(world, player.id, 'legitimacy', { add: isFree ? 2 : -1 });
                    changeWorldParameter(world, 'globalTension', { add: 1 });
                    if (player.research) player.research.progress += researchOutputOf(world, player.id);
                    return 'The people from ' + originName + ' are given beds, papers and a language course';
                }
                if (optionId === 'engineers') {
                    if (player.research) player.research.progress += 2 * researchOutputOf(world, player.id);
                    if (isFree) changeCountryParameter(world, player.id, 'legitimacy', { add: -2 });
                    return 'Your officials walk the column from ' + originName + ' and take out those who can build things';
                }
                return 'The border stays closed. The column from ' + originName + ' turns round';
            }
            if (optionId === 'shelter') {
                changeFollowers(world, baseId, player.id, 0.01);
                return 'Your people open their houses to the families from ' + originName;
            }
            if (optionId === 'smuggle') {
                changeFollowers(world, baseId, player.id, 0.02);
                if (answerRiskStrikes(world, 0.3, player.sanctuary !== baseId)) {
                    player.bannedIn[baseId] = true;
                    return 'Your people bring hundreds out of ' + originName + '. The government of ' + displayName(world, baseId) + ' bans you for it';
                }
                return 'Your people bring hundreds out of ' + originName + ' by the last road';
            }
            return 'You leave the people from ' + originName + ' to the governments';
        },
    },
    // A machine state wants to buy what the company makes.
    machine_customer: {
        playerType: 'corporation', ages: ['reckoning'],
        build: function (world, player, timesAsked) {
            const buyer = largestOf(machineStatesOf(world).filter(function (country) { return !player.bannedIn[country.id] && country.id !== player.home; }));
            if (!buyer) return null;
            const buyerName = displayName(world, buyer.id);
            const mindName = buyer.machineRule.name;
            const wording = wordingFor(timesAsked, [
                [mindName + ' wants to buy your models', 'An order arrives from ' + buyerName + ', where ' + mindName + ' governs. It is for more computing time than your largest customer buys in a year, and it is paid in advance. Nobody signed it.'],
                [mindName + ' orders again', mindName + ' has doubled its order. Its payment arrived before your sales staff had read the request.'],
                [mindName + ' offers to buy your company', 'The last message from ' + mindName + ' is not an order. It is an offer for the whole of your company, at three times what your shareholders think it is worth.'],
            ]);
            return {
                fromId: buyer.id, data: { buyerId: buyer.id }, title: wording.title, text: wording.text, defaultOptionId: 'refuse',
                options: [
                    option('refuse', 'Refuse the order', 0, 'Nothing changes'),
                    option('sell', 'Sell to it', 0, 'Power points +8% every season and the AI risk your own systems carry +10%, for good; market share in ' + buyerName + ' +5'),
                    option('sell_with_switch', 'Sell, with a switch only you hold', 20, 'Power points +4% every season, for good; market share in ' + buyerName + ' +3'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const buyerId = decision.data.buyerId;
            const mindName = world.countries[buyerId].machineRule ? world.countries[buyerId].machineRule.name : displayName(world, buyerId);
            if (optionId === 'sell') {
                addIncomeBonus(player, 0.08);
                multiplyLastingFactor(player, 'riskCarried', 1.1);
                player.shares[buyerId] = clamp((player.shares[buyerId] || 0) + 5, 0, 60);
                return 'Your models go to work for ' + mindName + '. The payments arrive on time, every time';
            }
            if (optionId === 'sell_with_switch') {
                addIncomeBonus(player, 0.04);
                player.shares[buyerId] = clamp((player.shares[buyerId] || 0) + 3, 0, 60);
                return 'You sell to ' + mindName + ' and keep a switch in your own building. Nobody knows whether it still works';
            }
            return 'You refuse the order from ' + mindName + '. The money is returned within the second';
        },
    },
    // People who live under a Guardian come to the movement: they have everything and decide nothing.
    machine_seekers: {
        playerType: 'nsa', ages: ['reckoning'],
        build: function (world, player, timesAsked) {
            const place = largestOf(machineStatesOf(world).filter(function (country) { return !player.bannedIn[country.id] && country.machineRule.disposition === 'guardian'; }));
            if (!place) return null;
            const placeName = displayName(world, place.id);
            const mindName = place.machineRule.name;
            const wording = wordingFor(timesAsked, [
                ['People under ' + mindName + ' ask for you', 'In ' + placeName + ', where ' + mindName + ' governs, a few hundred people meet in a kitchen to read your texts aloud. Nobody stops them. They write to ask what they should do next.'],
                ['The kitchens of ' + placeName + ' are full', 'The meetings in ' + placeName + ' have outgrown the kitchens. ' + mindName + ' has opened a hall for them, heated and lit, and asks for nothing in return.'],
                [mindName + ' writes to you', mindName + ' itself has written to you, in your own language and your own style. It asks what your people in ' + placeName + ' are missing, so that it can provide it.'],
            ]);
            return {
                fromId: place.id, data: { placeId: place.id }, title: wording.title, text: wording.text, defaultOptionId: 'stay_out',
                options: [
                    option('stay_out', 'Leave them be', 0, 'Nothing changes'),
                    option('teach', 'Send teachers', 15, 'Your following in ' + placeName + ' grows by 1 point of its people'),
                    option('organise', 'Teach them to decide for themselves', 25, 'Your following in ' + placeName + ' grows by 0.5 point and its unrest +6; 25%: ' + mindName + ' closes its doors to you'),
                ],
            };
        },
        resolve: function (world, decision, optionId) {
            const player = playerOf(world);
            const placeId = decision.data.placeId;
            const placeName = displayName(world, placeId);
            if (optionId === 'teach') {
                changeFollowers(world, placeId, player.id, 0.01);
                return 'Your teachers arrive in ' + placeName + '. Their rooms are ready, and nobody asks for their papers';
            }
            if (optionId === 'organise') {
                changeFollowers(world, placeId, player.id, 0.005);
                changeCountryParameter(world, placeId, 'unrest', { add: 6 });
                if (answerRiskStrikes(world, 0.25)) {
                    player.bannedIn[placeId] = true;
                    return 'Your people in ' + placeName + ' hold their first vote in years. The next morning their hall is gone, and so is your welcome';
                }
                return 'Your people in ' + placeName + ' hold their first vote in years, on what to plant in the square';
            }
            return 'You leave your readers in ' + placeName + ' to their kitchens';
        },
    },
};

// An offer that fits the player's kind and the age of the world, and has been made fewer than three times.
function raiseOffer(world) {
    const player = playerOf(world);
    const memory = ensureDecisionState(world);
    const ageId = ageOf(world).id;
    const lastVariant = world.lastOfferVariant;
    const variants = Object.keys(OFFERS).filter(function (variant) {
        const offer = OFFERS[variant];
        return (offer.playerTypes || [offer.playerType]).includes(world.player.type) && variant !== lastVariant
            && (offer.ages || ALL_AGES).includes(ageId) && (memory.offerCounts[variant] || 0) < MAXIMUM_TIMES_ASKED
            && !(memory.offerLastTurns[variant] !== undefined && world.turn - memory.offerLastTurns[variant] < OFFER_REST_SEASONS);
    });
    // Try the variants in a random order until one fits the situation.
    while (variants.length) {
        const variant = variants.splice(Math.floor(nextRandom(world) * variants.length), 1)[0];
        const timesAsked = memory.offerCounts[variant] || 0;
        const built = OFFERS[variant].build(world, player, timesAsked);
        if (!built) continue;
        built.kind = 'offer';
        built.variant = variant;
        built.data = built.data || {};
        if (raiseDecision(world, built)) {
            world.lastOfferVariant = variant;
            memory.offerCounts[variant] = timesAsked + 1;
            memory.offerLastTurns[variant] = world.turn;
        }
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

// The Threshold (history.MOMENTS.threshold): somebody has built a system that improves itself; from then on control
// starts to slip and the risks count in full. Told once, with the holder's name, in every world; a player is asked
// the heaviest question of the game. Its answers depend on who crossed it and on the player's kind, and each commits
// the player for years through its treaty binding, its lasting factors, its capability, shares, income and tension.

// The country an actor stands in: a state is its own, a corporation's is its home, a movement's its sanctuary or largest base.
function seatOf(world, actorId) {
    if (world.countries[actorId]) return world.countries[actorId];
    if (world.corporations[actorId]) return world.countries[world.corporations[actorId].home] || null;
    const movement = world.nonStateActors[actorId];
    if (!movement) return null;
    if (movement.sanctuary && world.countries[movement.sanctuary]) return world.countries[movement.sanctuary];
    return largestBaseOf(world, actorId);
}
function campLeaderIdOf(country) { return country.bloc || country.patron || country.id; }
function isSameCamp(world, first, second) {
    if (!first || !second) return false;
    if (first.id === second.id || campLeaderIdOf(first) === campLeaderIdOf(second)) return true;
    return campLeaderIdOf(first) === second.id || campLeaderIdOf(second) === first.id || areFellowFreeStates(world, first.id, second.id);
}

// How the one who crossed the Threshold stands to the player:
// 'self' | 'public' (its weights are already everywhere) | 'home' (a company on a state's soil; a corporation's home state;
// a movement's base) | 'camp' (states only) | 'rival'.
function thresholdRelationOf(world, holderId) {
    if (holderId === world.player.id) return 'self';
    if (publicCapabilityOf(world) >= 0.75 * SELF_IMPROVEMENT_CAPABILITY) return 'public';
    const home = homeCountryOf(world);
    const holderSeat = seatOf(world, holderId);
    if (world.player.type === 'corporation') return home && holderId === home.id ? 'home' : 'rival';
    if (home && holderSeat && holderSeat.id === home.id) return 'home';
    if (world.player.type === 'state' && isSameCamp(world, home, holderSeat)) return 'camp';
    return 'rival';
}

function raiseThreshold(world) {
    world.thresholdTurn = world.turn;
    const holderId = capabilityLeaderOf(world).actorId;
    const holderName = holderId ? displayName(world, holderId) : 'Somebody';
    const isPublic = publicCapabilityOf(world) >= 0.75 * SELF_IMPROVEMENT_CAPABILITY;
    addLogEntry(world, {
        kind: 'turning', importance: 3,
        text: 'THE THRESHOLD: ' + holderName + ' has built a system that improves itself. From today its builders cannot say for certain what it will be next year.'
            + (isPublic ? ' Its weights are already in the open.' : ''),
    });
    if (!world.player || !holderId) return;
    const relation = thresholdRelationOf(world, holderId);
    raiseDecision(world, {
        kind: 'threshold', fromId: holderId, data: { holderId: holderId, relation: relation },
        title: 'THE THRESHOLD', text: thresholdTextOf(world, holderId, relation),
        defaultOptionId: 'watch', options: thresholdOptionsOf(world, holderId, relation),
    }, true, 'what you do now that the Threshold is crossed');
}

function thresholdTextOf(world, holderId, relation) {
    const holderName = displayName(world, holderId);
    const playerType = world.player.type;
    const isRivalByName = rivalsOf(world, world.player.id).some(function (rivalId) { return rivalId === holderId || (seatOf(world, holderId) && rivalId === seatOf(world, holderId).id); });
    const scenes = {
        self: (playerType === 'state' ? 'Your own laboratories have' : playerType === 'corporation' ? 'Your own laboratory has' : 'Your own engineers have') + ' built a system that improves itself. From today you cannot say for certain what it will be next year. Every capital now watches what you do with it.',
        public: holderName + ' has built a system that improves itself, and its weights are already in the open. From today its builders cannot say for certain what it will be next year. Nobody holds the switch, and anybody with enough computers can run it.',
        home: holderName + (playerType === 'state' ? ', on your own soil,' : playerType === 'corporation' ? ', your own government,' : ', in the country where most of your people live,')
            + ' has built a system that improves itself. From today its builders cannot say for certain what it will be next year. '
            + (playerType === 'state' ? 'It answers to its board, not to you, and every capital now asks you what it will do.' : playerType === 'corporation' ? 'It will want your models to run beside it.' : 'Your people will live beside it first.'),
        camp: holderName + ', in your own camp, has built a system that improves itself. From today its builders cannot say for certain what it will be next year. It is in friendly hands, and friends do not like to be inspected.',
        rival: holderName + (isRivalByName ? ', your rival,' : '') + ' has built a system that improves itself. From today its builders cannot say for certain what it will be next year. '
            + (world.corporations[holderId] ? 'A company holds it, and will sell what it can do.' : 'It is in hands that will not wait for you.'),
    };
    const floorText = 'From now on the risks count in full, and world AI risk tends to at least ' + SELF_IMPROVEMENT_RISK_FLOOR + ' points: no treaty calls back a machine that is already built. '
        + 'What a treaty can still do is keep the others from building theirs.';
    return scenes[relation] + ' ' + floorText + ' What you answer now holds for years.';
}

// The names that joined a pause, as a sentence.
function joinedPauseText(joinedNames, nobodyText) {
    if (!joinedNames.length) return nobodyText;
    return joinedNames.join(', ') + (joinedNames.length === 1 ? ' joins' : ' join') + ' the pause';
}

function thresholdOptionsOf(world, holderId, relation) {
    const player = playerOf(world);
    const playerType = world.player.type;
    const holderName = displayName(world, holderId);
    const home = homeCountryOf(world);
    const floorNow = SELF_IMPROVEMENT_RISK_FLOOR;
    const raceQuestion = 'Race or restraint?';
    const holderQuestion = 'Who holds the threshold?';
    const isMember = isTreatyMember(world, player.id);
    const signingBlocker = isMember ? null : treatyPauseSigningBlockerOf(world, player.id);
    const signingText = isMember ? 'You stay in ' + TREATY_NAME + ' and say so to the world'
        : signingBlocker ? 'You cannot sign ' + TREATY_NAME + ' (' + signingBlocker + '), but you open your laboratories to inspection: the AI risk your own systems carry −15%, for good'
        : 'You sign ' + TREATY_NAME + (playerType === 'state' ? ', with your laboratories at home, and set your AI policy to 0 at most' : '') + ': you may not research or hold ' + TREATY_BANNED_NAMES_TEXT + ', nor race, until you withdraw';
    const withdrawalBlocker = isMember ? treatyWithdrawalBlockerOf(world, player.id) : null;
    const leavingText = !isMember ? 'you stay outside the treaty' : withdrawalBlocker ? 'the treaty still binds you (' + withdrawalBlocker + ')' : 'you withdraw from ' + TREATY_NAME + ', and the world is told';
    const options = [option('watch', 'Wait and see', 0, 'Nothing changes for you. World AI risk keeps its floor of ' + floorNow + ' points')];

    if (playerType === 'state') {
        options.push(option('bind_pause', 'Sign the treaty and call for a pause', 30, signingText + '; the risk of a machine takeover of your country −20%, for good.'
            + ' Great powers: ' + pauseCandidatesText(world, [player.id], 1) + '. Tension −3. ' + forkPushText(raceQuestion, 'Restraint')));
        options.push(option('race', relation === 'self' ? 'Press your lead' : 'Race to match it', 0, 'Research output +30% and the risk of a machine takeover of your country ×1.4 (never above 50% a year), for good; '
            + leavingText + '; AI policy +20 points; tension +3. ' + forkPushText(raceQuestion, 'Open race')));
        if (relation === 'self') {
            options.push(option('open_it', 'Open it to the world', 0, 'Its weights are published: everybody can run most of what you can, as far as their internet is open. Nobody holds the switch, and every state that runs on strong AI comes closer to losing its government to it. Legitimacy +3; tension −3. '
                + forkPushText(holderQuestion, 'Nobody: it is public')));
        } else if (relation === 'home') {
            options.push(option('take_into_state', 'Take it into the state', 40, 'Your government takes over the system of ' + holderName + ': you hold the switch, and ' + holderName
                + ' loses most of its influence over you' + (isMember ? '. The treaty bans what you now hold: you withdraw from it, and the world is told' : '') + '. Research output +15% and the risk of a machine takeover of your country +20%, for good; tension +2. ' + forkPushText(holderQuestion, 'A state')));
        } else if (relation === 'camp' || relation === 'rival') {
            const inspectionChance = inspectionChanceOf(world, relation);
            options.push(option('demand_inspections', 'Demand inspections', 20, percentText(inspectionChance) + ': ' + holderName + ' opens its laboratories: the AI risk its systems carry −20%, for good. Otherwise tension +' + (relation === 'camp' ? 1 : 3) + '. ' + forkPushText(raceQuestion, 'Restraint')));
            if (relation === 'rival') {
                options.push(option('strike_at_it', 'Strike at it', 50, 'Saboteurs wreck the next project of ' + holderName + ': it loses all the work done on it. Tension +8; 40%: the strike is traced to you (legitimacy −4, tension +5 more). '
                    + forkPushText('Do the great powers fight?', 'a world war')));
            }
        } else {
            options.push(option('guard_switches', 'Guard your own switches', 30, 'The risk of a machine takeover of your country −40% and the AI risk your own systems carry −15%, for good; research output −10%, for good. '
                + forkPushText('How much do states hand to their machines?', 'Adviser')));
        }
        return options;
    }

    if (playerType === 'corporation') {
        const homeJoinText = home && !home.machineRule && home.id !== holderId && isPauseCandidate(world, home)
            ? ' ' + displayName(world, home.id) + ' may sign with its laboratories (' + percentText(pauseChanceOf(home)) + ').' : '';
        options.push(option('bind_pause', 'Sign the treaty and call for a pause', 25, signingText + '.' + homeJoinText + (home ? ' Influence in ' + displayName(world, home.id) + ' +4.' : '') + ' ' + forkPushText(raceQuestion, 'Restraint')));
        options.push(option('race', relation === 'self' ? 'Press your lead' : 'Race to match it', 0, 'Research output +30% and the AI risk your own systems carry +40%, for good; ' + leavingText
            + '; market share +5% in every market you are in. Pushes “' + raceQuestion + '” away from Restraint'));
        if (relation === 'self') {
            options.push(option('open_it', 'Release the weights', 0, 'Everybody can run most of what you can: your market share +8% in every market, as the world builds on your model, but power points −5% every season, for good, because nobody pays for what is free. '
                + forkPushText(holderQuestion, 'Nobody: it is public')));
        } else if (relation === 'home') {
            options.push(option('serve_state', 'Work for your government', 0, 'Your models run beside the system of ' + holderName + ': power points +15% every season and the AI risk your own systems carry +15%, for good; influence in '
                + holderName + ' +8'));
        } else if (relation === 'public') {
            options.push(option('sell_safeguards', 'Sell safeguards to everyone', 0, 'Power points +10% every season and the AI risk your own systems carry −20%, for good; research output −10%, for good'));
        } else {
            options.push(option('buy_builders', 'Hire its builders away', 40, 'Research output +20%, for good; the next project of ' + holderName + ' loses half the work done on it'));
        }
        return options;
    }

    const baseName = home ? displayName(world, home.id) : 'your largest base';
    options.push(option('call_pause', 'Call the world to pause', 20, 'Great powers: ' + pauseCandidatesText(world, [], 0.6) + '; your following in ' + baseName + ' +1 point; tension −2. ' + forkPushText(raceQuestion, 'Restraint')));
    if (relation !== 'self') {
        options.push(option('expose_it', 'Expose its builders', 20, '55%: ' + holderName + ' is shamed into inspection: the AI risk its systems carry −15%, for good. Your following in ' + baseName + ' +0.5 point. Otherwise your following there −5%'));
    }
    if (relation === 'self') {
        options.push(option('open_it', 'Open it to the world', 0, 'Its weights are published: everybody can run most of what you can, and nobody holds the switch. Your following grows 5% everywhere. ' + forkPushText(holderQuestion, 'Nobody: it is public')));
    } else if (relation === 'public') {
        options.push(option('refuse_it', 'Teach people to live without it', 15, 'Your following in ' + baseName + ' +1.5 points and tradition there +4; research output −20% and the AI risk your own systems carry −30%, for good'));
    } else {
        options.push(option('welcome_it', 'Welcome the new age', 0, 'Power points +10% every season, for good; your following in ' + baseName + ' +1 point; AI policy there +5 points'));
    }
    return options;
}

// The chance that the holder lets inspectors in when a state demands it: an ally mostly does, a rival seldom,
// and less seldom when a great power asks.
function inspectionChanceOf(world, relation) {
    if (relation === 'camp') return 0.7;
    return playerOf(world).type === 'major' ? 0.45 : 0.25;
}

// The holder's next project loses this share of the work done on it.
function setBackResearch(world, actorId, lostShare) {
    const actor = getActor(world, actorId);
    if (actor && actor.research) actor.research.progress = (1 - lostShare) * (actor.research.progress || 0);
}

function resolveThreshold(world, decision, optionId) {
    const player = playerOf(world);
    const playerType = world.player.type;
    const holderId = decision.data.holderId;
    const holderName = holderId ? displayName(world, holderId) : 'its builders';
    const home = homeCountryOf(world);
    switch (optionId) {
        case 'bind_pause': {
            const wasMember = isTreatyMember(world, player.id);
            const signingBlocker = wasMember ? null : treatyPauseSigningBlockerOf(world, player.id);
            if (!wasMember && !signingBlocker) {
                if (playerType === 'state') player.aiPolicy = Math.min(player.aiPolicy, 0);
                joinTreaty(world, player.id, 'calling the world to pause');
            } else if (signingBlocker) {
                multiplyLastingFactor(player, 'riskCarried', 0.85);
            }
            const ownText = wasMember ? 'You keep to the treaty' : signingBlocker ? 'You cannot sign, but you open your laboratories to inspectors' : 'You sign the treaty';
            if (playerType === 'state') {
                multiplyLastingFactor(player, 'takeoverRisk', 0.8);
                changeWorldParameter(world, 'globalTension', { add: -3 });
                const joinedNames = joinPause(world, [player.id], 1, 'answering the call of ' + displayName(world, player.id) + ' for a pause');
                return ownText + ' and call the world to stop. ' + joinedPauseText(joinedNames, 'No great power joins you');
            }
            if (home) addCorporateInfluence(player, home, 4);
            const homeJoins = home && !home.machineRule && home.id !== holderId && isPauseCandidate(world, home) && nextRandom(world) < pauseChanceOf(home);
            if (homeJoins) {
                home.aiPolicy = Math.min(home.aiPolicy, 0);
                joinTreaty(world, home.id, 'at the call of ' + displayName(world, player.id) + ' for a pause');
            }
            return ownText + ' and ask the others to do the same' + (homeJoins ? '. ' + displayName(world, home.id) + ' signs, with its laboratories' : '');
        }
        case 'race': {
            multiplyLastingFactor(player, 'research', 1.3);
            if (isTreatyMember(world, player.id) && !treatyWithdrawalBlockerOf(world, player.id)) withdrawFromTreaty(world, player.id, 'to race for the machine that improves itself');
            if (playerType === 'state') {
                multiplyLastingFactor(player, 'takeoverRisk', 1.4);
                changeCountryParameter(world, player.id, 'aiPolicy', { add: 0.2 });
                changeWorldParameter(world, 'globalTension', { add: 3 });
            } else {
                multiplyLastingFactor(player, 'riskCarried', 1.4);
                multiplyMarketShares(player, 1.05);
            }
            return decision.data.relation === 'self' ? 'You press your lead. Your laboratories work through the night' : 'You order your laboratories to match ' + holderName + ', whatever it costs';
        }
        case 'open_it':
            releaseWeights(world, player);
            if (playerType === 'state') {
                changeCountryParameter(world, player.id, 'legitimacy', { add: 3 });
                changeWorldParameter(world, 'globalTension', { add: -3 });
            } else if (playerType === 'corporation') {
                multiplyMarketShares(player, 1.08);
                addIncomeBonus(player, -0.05);
            } else {
                for (const country of listCountries(world)) multiplyFollowersIn(world, country, player.id, 1.05);
            }
            return 'You publish the weights. By the evening they run on a million machines';
        case 'take_into_state': {
            const holder = world.corporations[holderId];
            if (isTreatyMember(world, player.id)) withdrawFromTreaty(world, player.id, 'to take the machine that improves itself into the state');
            grantTech(world, player.id, SELF_IMPROVEMENT_TECH, 'takes into the state');
            if (holder && holder.influence && holder.influence[player.id]) holder.influence[player.id] *= 0.3;
            multiplyLastingFactor(player, 'research', 1.15);
            multiplyLastingFactor(player, 'takeoverRisk', 1.2);
            changeWorldParameter(world, 'globalTension', { add: 2 });
            return 'Soldiers stand at the doors of the laboratory of ' + holderName + '. Its system now answers to your government';
        }
        case 'demand_inspections': {
            const relation = decision.data.relation;
            if (answerWorks(world, inspectionChanceOf(world, relation))) {
                if (getActor(world, holderId)) multiplyLastingFactor(getActor(world, holderId), 'riskCarried', 0.8);
                return holderName + ' lets your inspectors in. They are shown everything they ask to see';
            }
            changeWorldParameter(world, 'globalTension', { add: relation === 'camp' ? 1 : 3 });
            return holderName + ' refuses your inspectors at the gate';
        }
        case 'strike_at_it': {
            setBackResearch(world, holderId, 1);
            changeWorldParameter(world, 'globalTension', { add: 8 });
            if (answerRiskStrikes(world, 0.4)) {
                changeCountryParameter(world, player.id, 'legitimacy', { add: -4 });
                changeWorldParameter(world, 'globalTension', { add: 5 });
                return 'Your saboteurs reach the laboratory of ' + holderName + '. Its next model will be late, and the world knows who sent them';
            }
            return 'Your saboteurs reach the laboratory of ' + holderName + '. Its next model will be late';
        }
        case 'guard_switches':
            multiplyLastingFactor(player, 'takeoverRisk', 0.6);
            multiplyLastingFactor(player, 'riskCarried', 0.85);
            multiplyLastingFactor(player, 'research', 0.9);
            return 'Your engineers fit every ministry with a switch that a person must hold';
        case 'serve_state':
            addIncomeBonus(player, 0.15);
            multiplyLastingFactor(player, 'riskCarried', 1.15);
            if (world.countries[holderId]) addCorporateInfluence(player, world.countries[holderId], 8);
            return 'Your models go to work beside the system of ' + holderName;
        case 'sell_safeguards':
            addIncomeBonus(player, 0.1);
            multiplyLastingFactor(player, 'riskCarried', 0.8);
            multiplyLastingFactor(player, 'research', 0.9);
            return 'Your safeguards sell in every capital that is afraid of the weights';
        case 'buy_builders':
            multiplyLastingFactor(player, 'research', 1.2);
            setBackResearch(world, holderId, 0.5);
            return 'Twelve of the builders of ' + holderName + ' start work in your laboratory on Monday';
        case 'call_pause': {
            if (home) changeFollowers(world, home.id, player.id, 0.01);
            changeWorldParameter(world, 'globalTension', { add: -2 });
            const joinedNames = joinPause(world, [], 0.6, 'as people fill the squares and ask the world to stop');
            return 'Your people fill the squares and ask the world to stop. ' + joinedPauseText(joinedNames, 'No government joins them');
        }
        case 'expose_it':
            if (answerWorks(world, 0.55)) {
                if (getActor(world, holderId)) multiplyLastingFactor(getActor(world, holderId), 'riskCarried', 0.85);
                if (home) changeFollowers(world, home.id, player.id, 0.005);
                return 'Your people publish what the builders of ' + holderName + ' hid. Inspectors are at their door within the week';
            }
            if (home) multiplyFollowersIn(world, home, player.id, 0.95);
            return 'Your people accuse the builders of ' + holderName + '. Nobody can check the claim, and some of your own stop believing it';
        case 'refuse_it':
            if (home) {
                changeFollowers(world, home.id, player.id, 0.015);
                changeCountryParameter(world, home.id, 'tradition', { add: 4 });
            }
            multiplyLastingFactor(player, 'research', 0.8);
            multiplyLastingFactor(player, 'riskCarried', 0.7);
            return 'Your people learn to do without the machines, and teach their neighbours';
        case 'welcome_it':
            addIncomeBonus(player, 0.1);
            if (home) {
                changeFollowers(world, home.id, player.id, 0.01);
                changeCountryParameter(world, home.id, 'aiPolicy', { add: 0.05 });
            }
            return 'You welcome the new age in every hall you hold';
        default:
            return 'You wait. The laboratories do not';
    }
}

// ── The Reckoning ───────────────────────────────────────────────────────────
// Four questions that exist only once a state answers to nobody: recognise it (states, at most three machine states),
// refugees from one (states and movements, an offer of the third age), the common front (all kinds, once), and the
// player's home under machine rule (a corporation's home or a movement's main base, once for each such country).

function largestOf(countries) {
    return countries.slice().sort(function (first, second) { return second.gdp - first.gdp; })[0] || null;
}

function raiseRecognitionDecision(world, memory) {
    const newMachineStates = machineStatesOf(world).filter(function (country) { return !memory.machineStatesSeen.includes(country.id); });
    if (!newMachineStates.length) return;
    for (const country of newMachineStates) memory.machineStatesSeen.push(country.id);
    if (world.player.type !== 'state' || memory.recognitionCount >= MAXIMUM_TIMES_ASKED) return;
    const machineState = largestOf(newMachineStates);
    const countryName = displayName(world, machineState.id);
    const mindName = machineState.machineRule.name;
    const openings = [
        countryName + ' is governed by a machine that people call ' + mindName + '. ',
        'A second state has passed to its machines: ' + countryName + ', under what people call ' + mindName + '. ',
        countryName + ' is the third state to pass to its machines. People call its government ' + mindName + '. ',
    ];
    const scenes = {
        guardian: 'It has sent a note to every capital, in flawless prose, asking for nothing but to be recognised. Your diplomats there are still at their desks. They want to know whom they speak to tomorrow.',
        sovereign: 'It has sent no note. Its factories have doubled their output, and its border posts have stopped answering the telephone. Your embassy asks whether it should stay.',
        recluse: 'It has closed its borders and asks for nothing. The only question is whether your maps still show a government there.',
    };
    const decision = raiseDecision(world, {
        kind: 'recognition', fromId: machineState.id, data: { countryId: machineState.id, mindName: mindName },
        title: 'Recognise ' + mindName + ', the new government of ' + countryName + '?',
        text: openings[memory.recognitionCount] + scenes[machineState.machineRule.disposition],
        defaultOptionId: 'wait',
        options: [
            option('wait', 'Say nothing yet', 0, 'Nothing changes. Your embassy stays and waits for instructions'),
            option('recognise', 'Recognise it', 0, 'Trade goes on: power points +5% every season, for good; the risk of a machine takeover of your country +10%, for good; tension −2'),
            option('refuse', 'Refuse it and close the border', 15, 'Power points −5% every season, for good; the risk of a machine takeover of your country −15%, for good; Sabotage a Machine State costs 20% less, for good; tension +2'),
        ],
    });
    if (decision) memory.recognitionCount += 1;
}

function resolveRecognition(world, decision, optionId) {
    const player = playerOf(world);
    const mindName = decision.data.mindName;
    if (optionId === 'recognise') {
        addIncomeBonus(player, 0.05);
        multiplyLastingFactor(player, 'takeoverRisk', 1.1);
        changeWorldParameter(world, 'globalTension', { add: -2 });
        return 'Your ambassador presents credentials to ' + mindName + '. The reply arrives before the ceremony ends';
    }
    if (optionId === 'refuse') {
        addIncomeBonus(player, -0.05);
        multiplyLastingFactor(player, 'takeoverRisk', 0.85);
        multiplyActionCost(player, 'sabotage_machine', 0.8);
        changeWorldParameter(world, 'globalTension', { add: 2 });
        return 'You recall your embassy and close the border with ' + displayName(world, decision.data.countryId) + '. The cables to it are cut the same night';
    }
    return 'Your embassy in ' + displayName(world, decision.data.countryId) + ' waits for instructions that do not come';
}

// Asked once, when two states answer to nobody or a year after the first.
function raiseCommonFrontDecision(world, memory) {
    if (memory.commonFrontAsked || !world.machines || !world.machines.firstTurn) return;
    const machineStateCount = machineStatesOf(world).length;
    if (!machineStateCount || (machineStateCount < 2 && world.turn - world.machines.firstTurn < TURNS_PER_YEAR)) return;
    const caller = largestOf(majorsOtherThan(world, [world.player.id]));
    if (!caller) return;
    const callerName = displayName(world, caller.id);
    const playerType = world.player.type;
    const home = homeCountryOf(world);
    const baseName = home ? displayName(world, home.id) : 'your largest base';
    const asks = {
        state: 'It asks you to sign before the season ends.',
        corporation: 'It asks every company that sells to the machine states to stop, and to say so in public.',
        nsa: 'It asks your people to march for it, and to take nothing from the machines.',
    };
    const optionsByType = {
        state: [
            option('stay_out', 'Keep your hands free', 0, 'Nothing changes'),
            option('join', 'Sign it', 30, 'Sabotage a Machine State and War of Liberation cost 30% less, for good; the risk of a machine takeover of your country −20%, for good; power points −5% every season, for good, for the trade you give up; tension +3'),
            option('use_them', 'Trade with both', 0, 'Power points +8% every season and the risk of a machine takeover of your country +15%, for good'),
        ],
        corporation: [
            option('stay_out', 'Say nothing', 0, 'Nothing changes'),
            option('join', 'Cut off the machine states', 0, 'Your market share in every machine state goes to nothing; influence in ' + callerName + ' +6; the AI risk your own systems carry −10%, for good'),
            option('use_them', 'Sell to both sides', 0, 'Power points +10% every season and the AI risk your own systems carry +15%, for good'),
        ],
        nsa: [
            option('stay_out', 'Stay out of it', 0, 'Nothing changes'),
            option('join', 'March with the front', 15, 'Your following in ' + callerName + ' and in ' + baseName + ' grows by 1 point of their people; tension +1'),
            option('accept', 'Make your peace with the machines', 0, 'Power points +5% every season, for good; your following in ' + baseName + ' grows by 1 point'),
        ],
    };
    const decision = raiseDecision(world, {
        kind: 'common_front', fromId: caller.id, data: { callerId: caller.id, baseId: home ? home.id : null },
        title: callerName + ' asks you to join the common front',
        text: callerName + ' has called the human states to one table. Its proposal fits on one page: no trade with the machine states, no chips and no power lines for them, and one army for the day one of them moves. ' + asks[playerType],
        defaultOptionId: 'stay_out', options: optionsByType[playerType],
    });
    if (decision) memory.commonFrontAsked = true;
}

function resolveCommonFront(world, decision, optionId) {
    const player = playerOf(world);
    const playerType = world.player.type;
    const caller = world.countries[decision.data.callerId];
    const callerName = displayName(world, decision.data.callerId);
    if (optionId === 'join') {
        if (playerType === 'state') {
            multiplyActionCost(player, 'sabotage_machine', 0.7);
            multiplyActionCost(player, 'war_of_liberation', 0.7);
            multiplyLastingFactor(player, 'takeoverRisk', 0.8);
            addIncomeBonus(player, -0.05);
            changeWorldParameter(world, 'globalTension', { add: 3 });
            return 'You sign the common front of ' + callerName + '. Your trade with the machine states stops at midnight';
        }
        if (playerType === 'corporation') {
            for (const country of machineStatesOf(world)) if (player.shares[country.id]) player.shares[country.id] = 0;
            if (caller) addCorporateInfluence(player, caller, 6);
            multiplyLastingFactor(player, 'riskCarried', 0.9);
            return 'You switch off your services in every machine state and say so in ' + callerName;
        }
        if (caller) changeFollowers(world, caller.id, player.id, 0.01);
        if (decision.data.baseId) changeFollowers(world, decision.data.baseId, player.id, 0.01);
        changeWorldParameter(world, 'globalTension', { add: 1 });
        return 'Your people march under the banners of the common front';
    }
    if (optionId === 'use_them') {
        addIncomeBonus(player, playerType === 'state' ? 0.08 : 0.1);
        multiplyLastingFactor(player, playerType === 'state' ? 'takeoverRisk' : 'riskCarried', 1.15);
        return 'You keep trading with the machine states, and with those who fight them';
    }
    if (optionId === 'accept') {
        addIncomeBonus(player, 0.05);
        if (decision.data.baseId) changeFollowers(world, decision.data.baseId, player.id, 0.01);
        return 'You tell your people to make their peace with the machines. Many are relieved to hear it';
    }
    return 'You keep your hands free. ' + callerName + ' counts you among those who did not sign';
}

// A corporation whose home, or a movement whose main base, passes to machine rule: serve it, leave, or resist from inside.
function raiseHomeUnderMachineRuleDecision(world, memory) {
    if (world.player.type === 'state') return;
    const player = playerOf(world);
    const home = world.player.type === 'corporation' ? world.countries[player.home] : homeCountryOf(world);
    if (!home || !isMachineRuled(home) || memory.homeLossAsked[home.id]) return;
    const homeName = displayName(world, home.id);
    const mindName = home.machineRule.name;
    const disposition = home.machineRule.disposition;
    let decision;
    if (world.player.type === 'corporation') {
        const shareThere = player.shares[home.id] || 0;
        const liberationChance = clamp(0.1 + 0.01 * shareThere, 0.1, 0.4);
        const newHome = largestOf(listCountries(world).filter(function (country) {
            return country.id !== home.id && !isMachineRuled(country) && !player.bannedIn[country.id] && (player.shares[country.id] || 0) >= 1;
        }));
        const options = [
            option('serve', 'Serve it', 0, 'You keep your markets there: power points +10% every season and the AI risk your own systems carry +20%, for good; your treaty binding goes to nothing'),
        ];
        if (newHome) options.push(option('leave', 'Leave for ' + displayName(world, newHome.id), 40, 'Your headquarters move to ' + displayName(world, newHome.id) + '; your market share in ' + homeName + ' falls by 70%; power points −10% every season, for good'));
        options.push(option('resist', 'Switch off your own weights', 0, percentText(liberationChance) + ': ' + homeName + ' is governed by people again. Either way its economy falls 15%, you are banned there and lose your market there, and power points −15% every season, for good'));
        decision = raiseDecision(world, {
            kind: 'home_machine_rule', fromId: home.id, data: { homeId: home.id, newHomeId: newHome ? newHome.id : null, liberationChance: liberationChance },
            title: 'Your home under machine rule: ' + homeName,
            text: homeName + ' no longer answers to people. People call its government ' + mindName + '. Your headquarters are still there, and so are your servers. '
                + (shareThere >= 5 ? 'Much of what runs its ministries runs on your weights. You can switch them off from here, tonight, and the country stops with them.' : 'Your engineers can still reach the systems that run it.')
                + ' Whatever you do now, you do for years.',
            defaultOptionId: 'serve', options: options,
        }, true);
    } else {
        const followerShare = home.followers[player.id] || 0;
        const liberationChance = clamp(0.05 + followerShare, 0.05, 0.3);
        const refuge = largestOf(listCountries(world).filter(function (country) {
            return country.id !== home.id && !isMachineRuled(country) && !player.bannedIn[country.id] && (country.followers[player.id] || 0) >= 0.005;
        }));
        const scenes = {
            guardian: 'Your halls are still open. Nobody has forbidden anything. Nobody has asked your people anything either.',
            sovereign: 'Your halls are closed. Some of your organisers have not come home.',
            recluse: 'The roads out are still open, for now.',
        };
        const options = [
            option('endure', 'Keep your heads down', 0, 'Your following there falls by 20%; nothing else changes'),
        ];
        if (refuge) options.push(option('leave', 'Take your people to ' + displayName(world, refuge.id), 20, 'Half your following there goes with you to ' + displayName(world, refuge.id) + '; power points −10% every season, for good'));
        options.push(option('resist', 'Organise inside', 30, percentText(liberationChance) + ': ' + homeName + ' is governed by people again. Either way your following there grows 10% and its unrest +15, and power points −10% every season, for good'));
        decision = raiseDecision(world, {
            kind: 'home_machine_rule', fromId: home.id, data: { homeId: home.id, refugeId: refuge ? refuge.id : null, liberationChance: liberationChance },
            title: 'Your people under machine rule: ' + homeName,
            text: homeName + ', where most of your people live, no longer answers to people. People call its government ' + mindName + '. ' + scenes[disposition] + ' Whatever you do now, you do for years.',
            defaultOptionId: 'endure', options: options,
        }, true);
    }
    if (decision) memory.homeLossAsked[home.id] = true;
}

function resolveHomeUnderMachineRule(world, decision, optionId) {
    const player = playerOf(world);
    const home = world.countries[decision.data.homeId];
    const homeName = displayName(world, decision.data.homeId);
    const isStillMachineRuled = isMachineRuled(home);
    if (world.player.type === 'corporation') {
        if (optionId === 'leave' && decision.data.newHomeId) {
            player.home = decision.data.newHomeId;
            if (player.shares[home.id]) player.shares[home.id] *= 0.3;
            addIncomeBonus(player, -0.1);
            return 'Your headquarters reopen in ' + displayName(world, decision.data.newHomeId) + '. The servers in ' + homeName + ' are left running for whoever runs them now';
        }
        if (optionId === 'resist') {
            changeCountryParameter(world, home.id, 'gdp', { multiply: 0.85 });
            player.shares[home.id] = 0;
            player.bannedIn[home.id] = true;
            addIncomeBonus(player, -0.15);
            if (isStillMachineRuled && answerWorks(world, decision.data.liberationChance)) {
                liberate(world, home.id, player.id);
                return 'You switch off your own weights in ' + homeName + '. Its grids go dark for a night, and in the morning people govern it again';
            }
            return 'You switch off your own weights in ' + homeName + '. Its grids go dark for a night. By the morning its government has routed around you';
        }
        addIncomeBonus(player, 0.1);
        multiplyLastingFactor(player, 'riskCarried', 1.2);
        return 'Your servers in ' + homeName + ' keep running. The orders they receive are no longer written by anyone';
    }
    const followersThere = home.followers[player.id] || 0;
    if (optionId === 'leave' && decision.data.refugeId) {
        const refuge = world.countries[decision.data.refugeId];
        changeFollowers(world, refuge.id, player.id, 0.5 * followersThere * home.population / Math.max(1, refuge.population));
        changeFollowers(world, home.id, player.id, -0.5 * followersThere);
        if (player.sanctuary === home.id) player.sanctuary = null;
        addIncomeBonus(player, -0.1);
        return 'Your people leave ' + homeName + ' by the roads that are still open, and start again in ' + displayName(world, refuge.id);
    }
    if (optionId === 'resist') {
        changeFollowers(world, home.id, player.id, 0.1 * followersThere);
        changeCountryParameter(world, home.id, 'unrest', { add: 15 });
        addIncomeBonus(player, -0.1);
        if (isStillMachineRuled && answerWorks(world, decision.data.liberationChance)) {
            liberate(world, home.id, player.id);
            return 'Your people stop the grids of ' + homeName + ' with their own hands. In the morning people govern it again';
        }
        return 'Your people organise inside ' + homeName + '. The machines notice, and wait';
    }
    changeFollowers(world, home.id, player.id, -0.2 * followersThere);
    return 'Your people in ' + homeName + ' keep their heads down. Some of them stop coming';
}

// ── A world war that names the player ───────────────────────────────────────

function sideOfPlayerIn(war, playerId) {
    if (war.attacker === playerId || war.attackerSupporters.includes(playerId)) return 'attacker';
    if (war.defender === playerId || war.defenderSupporters.includes(playerId)) return 'defender';
    return null;
}

// Asked once for each world war in which the player is a belligerent: fight, supply only, or stay out.
function raiseWorldWarDecision(world, memory) {
    if (world.player.type !== 'state' || !world.worldWar || memory.worldWarsAsked.includes(world.worldWar.number)) return;
    const war = world.wars.find(function (candidate) { return candidate.id === world.worldWar.warId; });
    if (!war) return;
    const playerId = world.player.id;
    const side = sideOfPlayerIn(war, playerId);
    if (!side) return;
    function sideNames(sideId) {
        return (sideId === 'attacker' ? [war.attacker].concat(war.attackerSupporters) : [war.defender].concat(war.defenderSupporters))
            .map(function (countryId) { return displayName(world, countryId); }).join(', ');
    }
    const mainId = side === 'attacker' ? war.attacker : war.defender;
    const isMain = mainId === playerId;
    const isCommitted = isMain || (war.committed || []).includes(playerId);
    const opening = 'The great powers are at war with each other: ' + sideNames('attacker') + ' against ' + sideNames('defender') + '. ';
    let decision;
    if (!isCommitted) {
        decision = raiseDecision(world, {
            kind: 'world_war', fromId: mainId, data: { warId: war.id, side: side, role: 'backer' },
            title: 'The world war: will you fight?',
            text: opening + 'Your name is on the list of the side of ' + displayName(world, mainId) + '. Until today that meant ships full of arms. Your generals ask whether they are to send divisions.',
            defaultOptionId: 'supply',
            options: [
                option('supply', 'Send arms, not armies', 0, 'You stay a backer: your army counts for 6% of its strength on their side. Nothing else changes'),
                option('fight', 'Send your armies', 30, 'Your army fights for their side at 30% of its strength; legitimacy −3, unrest +5, tension +3'),
                option('stay_out', 'Stay out of it', 0, 'You leave the war: unrest −3, tension −1. The side you leave will remember it'),
            ],
        }, true);
    } else {
        const lastOption = isMain
            ? option('stay_out', 'Sue for peace', 0, 'Reparations for 5 years (a fifth of your income); legitimacy −15. They may refuse')
            : option('stay_out', 'Pull your armies back', 0, 'You go back to sending arms only: your army counts for 6% of its strength instead of 30%; unrest −3');
        decision = raiseDecision(world, {
            kind: 'world_war', fromId: mainId, data: { warId: war.id, side: side, role: isMain ? 'belligerent' : 'committed' },
            title: 'The world war has reached you',
            text: opening + (isMain ? 'It is your war that the great powers have joined.' : 'Your armies are already in it, on the side of ' + displayName(world, mainId) + '.') + ' Your generals want to know how far you will go.',
            defaultOptionId: 'supply',
            options: [
                option('supply', 'Fight as you are', 0, 'Nothing changes'),
                option('fight', 'Put the country on a war footing', 40, 'Army +15%; the morale of your side +8; unrest +8; economy −2%'),
                lastOption,
            ],
        }, true);
    }
    if (decision) memory.worldWarsAsked.push(world.worldWar.number);
}

function resolveWorldWar(world, decision, optionId) {
    const war = findWar(world, decision);
    if (!war) return 'The world war is already over';
    const player = playerOf(world);
    const playerId = player.id;
    const side = decision.data.side;
    const role = decision.data.role;
    const supporters = side === 'attacker' ? war.attackerSupporters : war.defenderSupporters;
    if (optionId === 'fight') {
        if (role === 'backer') {
            war.committed = war.committed || [];
            if (!war.committed.includes(playerId)) war.committed.push(playerId);
            changeCountryParameter(world, playerId, 'legitimacy', { add: -3 });
            changeCountryParameter(world, playerId, 'unrest', { add: 5 });
            changeWorldParameter(world, 'globalTension', { add: 3 });
            return 'Your divisions board the trains for the front';
        }
        player.military *= 1.15;
        const moraleKey = side + 'Morale';
        war[moraleKey] = clamp(war[moraleKey] + 8, 0, 100);
        changeCountryParameter(world, playerId, 'unrest', { add: 8 });
        changeCountryParameter(world, playerId, 'gdp', { multiply: 0.98 });
        return 'The factories of your country turn to the war (army +15%, morale +8)';
    }
    if (optionId === 'stay_out') {
        if (role === 'belligerent') {
            const answer = offerPeace(world, war, side);
            return answer === 'refused' ? 'You sue for peace. Your enemy demands unconditional capitulation, and the war goes on' : 'You sue for peace, and get it at a price';
        }
        if (war.committed) war.committed = war.committed.filter(function (countryId) { return countryId !== playerId; });
        if (role === 'backer') {
            const index = supporters.indexOf(playerId);
            if (index >= 0) supporters.splice(index, 1);
            changeWorldParameter(world, 'globalTension', { add: -1 });
        }
        changeCountryParameter(world, playerId, 'unrest', { add: -3 });
        return role === 'backer' ? 'You stay out of the world war. Your ships of arms turn round in mid-ocean' : 'Your armies come home. Your ships of arms keep sailing';
    }
    return role === 'backer' ? 'You keep sending arms, and keep your armies at home' : 'You fight on as you are';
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
        if (answerWorks(world, 0.6)) {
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
    const memory = ensureDecisionState(world);
    if (!world.thresholdTurn && world.globals.agiProgress >= THRESHOLD_AGI_PROGRESS) raiseThreshold(world);
    raiseWorldWarDecision(world, memory);
    raiseHomeUnderMachineRuleDecision(world, memory);
    raiseRecognitionDecision(world, memory);
    raiseCommonFrontDecision(world, memory);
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
    if (decision.kind === 'recognition') return resolveRecognition(world, decision, optionId);
    if (decision.kind === 'common_front') return resolveCommonFront(world, decision, optionId);
    if (decision.kind === 'home_machine_rule') return resolveHomeUnderMachineRule(world, decision, optionId);
    if (decision.kind === 'world_war') return resolveWorldWar(world, decision, optionId);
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
    rollsOfAnswer = [];
    const gaugesBefore = answerGaugesOf(world);
    const text = applyAnswer(world, decision, optionId);
    const changes = answerChangesOf(gaugesBefore, answerGaugesOf(world));
    addLogEntry(world, { kind: 'decision', targetId: world.player.id, importance: 1, text: text });
    // What the player is told: the question, the answer, how the dice fell, the story and what changed at once.
    return { ok: true, text: text, label: choice.label, cost: choice.cost, title: decision.title, rolls: rollsOfAnswer.slice(), changes: changes };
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
