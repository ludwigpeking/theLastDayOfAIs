// Strategy bots: plays one role to the end of the game with each of several strategies (and with none), on the same
// seeds, and compares how they end. A strategy is a taste for some actions (weights) and a distaste for others; it walks
// the focus trees toward the focuses whose actions it likes. No look-ahead: the bot is cheap, so many games can be run.
// The questions: do different strategies end differently, does a bad one lose, is one strategy best everywhere?
// Usage: node tools/strategytest.mjs [--seeds 3] [--entities USA,CHN,openai] [--strategies racer,treaty] [--years 28] [--ending]
// --ending prints, for each game, the ending page's lines on the questions of the age (where the world went, which way the player leaned).
import { loadGameData } from './loadGameData.mjs';
import {
    createGame, endTurn, listAvailableActions, performAction, computeScore, getActor, actorTypeOf, evaluateObjective,
    estimateOptionValue, listFocuses, startFocus, runningFocusOf, FOCUS_TRACK_IDS, DOCTRINE_BY_ID, listCountries,
} from '../engine/index.js';
import { isTreatyMember } from '../engine/capability.js';
import { capturedCountriesOf, footprintShareOf } from '../engine/victory.js';
import { playerPartOf } from '../engine/history.js';
import { ACTIONS } from '../engine/actions.js';

const argumentList = process.argv.slice(2);
function optionValue(name, fallback) {
    const index = argumentList.indexOf('--' + name);
    return index >= 0 ? argumentList[index + 1] : fallback;
}
const seedCount = Number(optionValue('seeds', 3));
const yearCount = Number(optionValue('years', 28));
const entityIds = optionValue('entities', 'USA,CHN,openai').split(',');
const onlyStrategyIds = optionValue('strategies', null);
const gameData = loadGameData();

// ── The strategies ──
// weights: how much the bot wants an action (per power point it is worth this much more); avoided: never taken, and a
// focus that opens them is not wanted; a focus that closes a wanted action is shunned.
const STATE_STRATEGIES = [
    { id: 'racer', name: 'Racer: win the race to the Threshold',
        weights: { accelerate_ai: 3, ai_megaproject: 3, fund_research: 2, automate_economy: 2, invest_education: 1, withdraw_from_treaty: 3, open_internet: 1, sovereign_stack: 1, chokepoint_industry: 1 },
        avoided: ['ai_safety_treaty', 'restrict_ai'] },
    { id: 'treaty', name: 'Treaty builder: hold the machine back together',
        weights: { ai_safety_treaty: 4, restrict_ai: 2, host_summit: 2, soft_power_campaign: 2, foreign_aid: 1, retraining_program: 2, raise_welfare: 1, client_signs_treaty: 2, national_address: 1 },
        avoided: ['accelerate_ai', 'ai_megaproject', 'withdraw_from_treaty', 'declare_war', 'nuclear_strike'] },
    { id: 'warmonger', name: 'Warmonger: take what you can by force',
        weights: { build_military: 2, declare_war: 3, total_mobilization: 2, sanctions: 1, cyber_attack: 2, brinkmanship: 2, expeditionary_corps: 2, direct_support: 2, lend_lease: 1, war_of_liberation: 2, liberation_intervention: 2, station_forces: 1, exact_tribute: 2, sponsor_coup: 2 },
        avoided: ['sue_for_peace', 'ai_safety_treaty'] },
    { id: 'isolationist', name: 'Isolationist: close the doors and hold what you have',
        weights: { self_sufficiency: 3, restrict_internet: 2, preserve_culture: 2, sovereign_stack: 2, national_address: 1, propaganda: 1, invest_infrastructure: 1, build_military: 1, crackdown: 1 },
        avoided: ['open_internet', 'foreign_aid', 'declare_war', 'soft_power_campaign', 'expeditionary_corps'] },
    { id: 'opportunist', name: 'Opportunist: whatever looks best this season', weights: {}, avoided: [], followsTaste: true },
    { id: 'passive', name: 'Passive: does nothing', weights: {}, avoided: [], isPassive: true },
];
const CORPORATION_STRATEGIES = [
    { id: 'racer', name: 'Racer: the frontier first',
        weights: { research_sprint: 3, build_datacenter: 2, open_source_release: 1, license_frontier_model: 2, withdraw_from_treaty: 3, take_out_of_treaty: 2 },
        avoided: ['safety_pledge', 'sign_into_treaty'] },
    { id: 'treaty', name: 'Safety lab: bind yourself and the others',
        weights: { safety_pledge: 4, lobby_regulation: 2, fund_social_program: 2, media_campaign: 1, sign_into_treaty: 3 },
        avoided: ['research_sprint', 'open_source_release', 'withdraw_from_treaty', 'private_army', 'corporate_takeover'] },
    { id: 'expansion', name: 'Empire: every market, every rival bought',
        weights: { expand_market: 3, acquire_rival: 2, bundle_ecosystem: 2, build_datacenter: 1, ai_companions: 1, shut_out_rival: 2 },
        avoided: [] },
    { id: 'capture', name: 'Capture: own the governments',
        weights: { lobby_government: 3, revolving_door: 3, media_campaign: 1, corporate_takeover: 2, state_contracts: 3, dictate_ai_law: 2, public_laboratories: 2, private_army: 1 },
        avoided: [], prefersLargeTargets: true },
    { id: 'opportunist', name: 'Opportunist: whatever looks best this season', weights: {}, avoided: [], followsTaste: true },
    { id: 'passive', name: 'Passive: does nothing', weights: {}, avoided: [], isPassive: true },
];
const MOVEMENT_STRATEGIES = [
    { id: 'growth', name: 'Grow: recruit and preach',
        weights: { recruit: 3, media_outreach: 2, charity: 2, great_gathering: 2 }, avoided: ['terror_attack', 'sabotage'] },
    { id: 'politics', name: 'Politics: lobby and endorse',
        weights: { lobby: 3, endorsement: 2, convert_ruler: 3, seek_sanctuary: 1, media_outreach: 1 }, avoided: ['terror_attack'] },
    { id: 'street', name: 'The street: protest, strike, revolt',
        weights: { protest: 2, general_strike: 3, incite_revolution: 3, organise_inside: 2, sabotage: 1 }, avoided: ['lobby', 'endorsement'] },
    { id: 'opportunist', name: 'Opportunist: whatever looks best this season', weights: {}, avoided: [], followsTaste: true },
    { id: 'passive', name: 'Passive: does nothing', weights: {}, avoided: [], isPassive: true },
];
function strategiesFor(actorType) {
    return actorType === 'state' ? STATE_STRATEGIES : actorType === 'corporation' ? CORPORATION_STRATEGIES : MOVEMENT_STRATEGIES;
}

// ── The bot ──
const ACTIONS_PER_SEASON = 4;
const SAME_ACTION_PER_SEASON = 2;
const POWER_POINT_RESERVE = 15;       // kept back for the next focus
const TASTE_SHARE = 0.3;              // how much the values-driven taste counts beside the strategy's weights

function weightOf(strategy, actionId) { return strategy.weights[actionId] || 0; }

// How much the strategy wants a focus: the actions it opens, does or steadies, less those it closes.
function focusAffinityOf(strategy, focus) {
    let affinity = 0;
    const playActionIds = (focus.unlocks || []).concat(focus.steadyActions || [],
        (focus.atOnce || []).map(function (step) { return step.actionId; }), (focus.everyYear || []).map(function (step) { return step.actionId; }));
    for (const actionId of playActionIds) affinity += weightOf(strategy, actionId) - (strategy.avoided.includes(actionId) ? 2 : 0);
    for (const actionId of focus.closes || []) affinity += (strategy.avoided.includes(actionId) ? 1 : 0) - 2 * weightOf(strategy, actionId);
    for (const actionId of Object.keys(focus.costFactors || {}).concat(Object.keys(focus.effectFactors || {}))) affinity += 0.5 * weightOf(strategy, actionId);
    const doctrine = focus.doctrine ? DOCTRINE_BY_ID[focus.doctrine] : null;
    if (doctrine) for (const actionId of Object.keys(doctrine.costFactors || {}).concat(Object.keys(doctrine.effectFactors || {}))) affinity += weightOf(strategy, actionId);
    return affinity;
}

function chooseFocusFor(world, actorId, strategy) {
    if (runningFocusOf(world, actorId)) return null;
    const actor = getActor(world, actorId);
    let best = null;
    for (const trackId of FOCUS_TRACK_IDS) {
        for (const entry of listFocuses(world, actorId, trackId)) {
            if (entry.status !== 'available' || (entry.focus.cost || 0) > actor.powerPoints) continue;
            // Earlier rows first when the taste is equal: the tree is walked downward.
            const score = focusAffinityOf(strategy, entry.focus) - 0.1 * entry.focus.row;
            if (!best || score > best.score) best = { focus: entry.focus, score: score };
        }
    }
    if (best) startFocus(world, actorId, best.focus.id);
    return best ? best.focus : null;
}

// A target at least this share of the world economy counts in full for a strategy that prefers large targets.
const LARGE_TARGET_ECONOMY_SHARE = 0.04;
function chooseActionFor(world, actorId, strategy, takenThisSeason) {
    const actor = getActor(world, actorId);
    const spendable = actor.powerPoints - POWER_POINT_RESERVE;
    let best = null;
    for (const option of listAvailableActions(world, actorId)) {
        const actionId = option.action.id;
        if (option.cost > spendable || strategy.avoided.includes(actionId)) continue;
        if ((takenThisSeason[actionId] || 0) >= SAME_ACTION_PER_SEASON) continue;
        // A strategy that wants governments that count aims at states that are a real share of the world economy.
        const targetCountry = option.targetId ? world.countries[option.targetId] : null;
        const targetFactor = strategy.prefersLargeTargets && targetCountry ? Math.min(1, Math.max(0.05, gdpShareOf(world, targetCountry.id) / LARGE_TARGET_ECONOMY_SHARE)) : 1;
        const weight = weightOf(strategy, actionId) * targetFactor;
        if (!strategy.followsTaste && weight <= 0) continue;
        const taste = estimateOptionValue(world, actorId, option);
        const value = strategy.followsTaste ? taste : weight + TASTE_SHARE * taste;
        if (value <= 0) continue;
        const valuePerPoint = value / Math.max(5, option.cost);
        if (!best || valuePerPoint > best.valuePerPoint) best = { option: option, valuePerPoint: valuePerPoint };
    }
    return best ? best.option : null;
}

// ── One game ──
function gdpShareOf(world, countryId) {
    let worldGdp = 0;
    for (const country of listCountries(world)) worldGdp += country.gdp;
    return world.countries[countryId] ? world.countries[countryId].gdp / worldGdp : null;
}

function playGame(entityId, strategy, seed) {
    const world = createGame(gameData, { playerId: entityId, seed: seed, autoResearch: true, withFocusTree: true, maxTurns: yearCount * 4 });
    const actorType = actorTypeOf(world, entityId);
    const startShare = gdpShareOf(world, entityId);
    const actionCounts = {};
    let focusCount = 0;
    while (world.status === 'running') {
        if (!strategy.isPassive) {
            if (chooseFocusFor(world, entityId, strategy)) focusCount++;
            const takenThisSeason = {};
            for (let step = 0; step < ACTIONS_PER_SEASON && world.status === 'running'; step++) {
                const option = chooseActionFor(world, entityId, strategy, takenThisSeason);
                if (!option) break;
                const result = performAction(world, entityId, option.action.id, option.targetId);
                if (!result.ok) break;
                takenThisSeason[option.action.id] = (takenThisSeason[option.action.id] || 0) + 1;
                actionCounts[option.action.id] = (actionCounts[option.action.id] || 0) + 1;
            }
        }
        endTurn(world, gameData);
        // --trace: the player's state every year, to see why a game ended as it did.
        if (argumentList.includes('--trace') && world.turn % 4 === 0 && actorType === 'state' && world.countries[entityId]) {
            const country = world.countries[entityId];
            console.log('    ' + world.year + ' legitimacy ' + Math.round(country.legitimacy) + ' unrest ' + Math.round(country.unrest) + ' gdp ' + Math.round(country.gdp)
                + ' military ' + Math.round(country.military) + ' power points ' + Math.round(country.powerPoints) + ' regime ' + country.regime
                + ' sanctioned by ' + Object.keys(country.sanctions || {}).filter(function (id) { return country.sanctions[id]; }).join(',')
                + ' wars ' + world.wars.filter(function (war) { return war.attacker === entityId || war.defender === entityId; }).map(function (war) { return war.attacker + '>' + war.defender; }).join(',')
                + ' focuses ' + Object.keys(country.focus.completed).length);
        }
        if (argumentList.includes('--trace') && world.turn % 4 === 0 && actorType === 'corporation') {
            const corporation = world.corporations[entityId];
            const influenceEntries = Object.entries(corporation.influence || {}).sort(function (first, second) { return second[1] - first[1]; }).slice(0, 4);
            console.log('    ' + world.year + ' power points ' + Math.round(corporation.powerPoints) + ' footprint share ' + (100 * footprintShareOf(world, corporation)).toFixed(2) + '%'
                + ' captured ' + capturedCountriesOf(world, corporation).map(function (country) { return country.id; }).join(',')
                + ' influence ' + influenceEntries.map(function (entry) { return entry[0] + ' ' + Math.round(entry[1]); }).join(', ')
                + ' banned in ' + Object.keys(corporation.bannedIn || {}).filter(function (id) { return corporation.bannedIn[id]; }).join(','));
        }
    }
    if (argumentList.includes('--ending')) {
        const actionLabels = {};
        for (const actorTypeKey of Object.keys(ACTIONS)) for (const action of ACTIONS[actorTypeKey]) actionLabels[action.id] = action.label;
        console.log('  ' + entityId + ' ' + strategy.id + ' seed ' + seed + ' — ' + (world.finale ? world.finale.id : '-'));
        for (const push of playerPartOf(world, entityId, actionLabels).pushes) {
            const actsText = push.leaningActs.slice(0, 3).map(function (act) { return act.label + ' ×' + act.count; }).join(', ');
            console.log('    ' + push.question + ' — The world: ' + push.worldWent.toLowerCase());
            console.log('      Your acts leaned toward ' + push.pushedToward + ' (' + actsText + ')' + (push.isSameWay ? ', and the world went that way.' : ', but the world went another way.'));
        }
    }
    if (argumentList.includes('--trace')) {
        for (const entry of world.log.slice(-12)) console.log('    log: ' + String(entry.text).slice(0, 180));
    }
    const objective = evaluateObjective(world, entityId);
    const actor = getActor(world, entityId);
    return {
        endReason: world.endReason, year: world.year, finale: world.finale ? world.finale.id : '-',
        score: computeScore(world, entityId),
        objectiveProgress: objective ? objective.progress : 0,
        gdpShareChange: actorType === 'state' && startShare ? gdpShareOf(world, entityId) / startShare - 1 : null,
        treatyMember: actorType !== 'nsa' ? isTreatyMember(world, entityId) : false,
        machineRuled: Boolean(actor && actor.machineRule),
        focusCount: focusCount,
        topActions: Object.entries(actionCounts).sort(function (first, second) { return second[1] - first[1]; }).slice(0, 4)
            .map(function (entry) { return entry[0] + '×' + entry[1]; }).join(' '),
    };
}

function scoreNumberOf(score) { return typeof score === 'number' ? score : score && typeof score.score === 'number' ? score.score : NaN; }
function signedPercent(fraction) { return (fraction >= 0 ? '+' : '') + Math.round(100 * fraction) + '%'; }

for (const entityId of entityIds) {
    const probe = createGame(gameData, { playerId: entityId, seed: 1 });
    const actorType = actorTypeOf(probe, entityId);
    console.log('\n══ ' + entityId + ' (' + actorType + ') — ' + seedCount + ' seeds, ' + yearCount + ' years');
    const summaries = [];
    for (const strategy of strategiesFor(actorType)) {
        if (onlyStrategyIds && !onlyStrategyIds.split(',').includes(strategy.id)) continue;
        const games = [];
        for (let seed = 1; seed <= seedCount; seed++) games.push(playGame(entityId, strategy, seed));
        const ousted = games.filter(function (game) { return game.endReason === 'ousted' || game.endReason === 'dispersed'; }).length;
        const meanScore = games.reduce(function (sum, game) { return sum + scoreNumberOf(game.score); }, 0) / games.length;
        const meanObjective = games.reduce(function (sum, game) { return sum + game.objectiveProgress; }, 0) / games.length;
        const shareChanges = games.filter(function (game) { return game.gdpShareChange !== null; }).map(function (game) { return game.gdpShareChange; });
        const meanShareChange = shareChanges.length ? shareChanges.reduce(function (sum, value) { return sum + value; }, 0) / shareChanges.length : null;
        summaries.push({ strategy: strategy, meanScore: meanScore, meanObjective: meanObjective, ousted: ousted });
        console.log('\n' + strategy.name);
        for (let index = 0; index < games.length; index++) {
            const game = games[index];
            console.log('  seed ' + (index + 1) + ': ' + game.endReason + ' ' + game.year + ' · finale ' + game.finale + ' · score ' + scoreNumberOf(game.score).toFixed(2)
                + ' · objective ' + Math.round(100 * game.objectiveProgress) + '%' + (game.gdpShareChange !== null ? ' · economy share ' + signedPercent(game.gdpShareChange) : '')
                + (game.treatyMember ? ' · treaty' : '') + (game.machineRuled ? ' · MACHINE-RULED' : '') + ' · focuses ' + game.focusCount + ' · ' + game.topActions);
        }
        console.log('  mean: score ' + meanScore.toFixed(2) + ' · objective ' + Math.round(100 * meanObjective) + '%' + (meanShareChange !== null ? ' · economy share ' + signedPercent(meanShareChange) : '') + ' · lost office ' + ousted + ' of ' + games.length);
    }
    summaries.sort(function (first, second) { return second.meanScore - first.meanScore; });
    console.log('\nRANKING ' + entityId + ' by score: ' + summaries.map(function (summary) { return summary.strategy.id + ' ' + summary.meanScore.toFixed(2); }).join(' > '));
}
