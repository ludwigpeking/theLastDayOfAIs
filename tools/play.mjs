// Text interface to play the simulation turn by turn (used by human testers and AI-agent playtesters).
// The game is saved to a JSON file between commands.
//
//   node tools/play.mjs new <entityId> [--seed N] [--doctrine id] [--save file]   start a game as a country / corporation / movement
//   node tools/play.mjs doctrine [doctrineId] [--save file]          list your doctrines, or adopt one
//   node tools/play.mjs status            [--save file]              your situation, score and recent news
//   node tools/play.mjs actions [filter]  [--save file]              what you can do this season (with costs)
//   node tools/play.mjs do <actionId> [targetId] [; <actionId> [targetId] ...] [--save file]
//   node tools/play.mjs research [techId] [--save file]              list available research, or start a project
//   node tools/play.mjs focus [focusId]   [--save file]              list the focuses you can start (with what they do), or start one
//   node tools/play.mjs world             [--save file]              world overview
//   node tools/play.mjs country <id>      [--save file]              one country in detail
//   node tools/play.mjs decide <number> <answerId> [--save file]     answer a decision that awaits you (listed in status)
//   node tools/play.mjs end               [--save file]              end the turn (NPCs act, the world advances)
//   node tools/play.mjs entities                                     list playable entities
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { loadGameData, PROJECT_DIRECTORY } from './loadGameData.mjs';
import {
    createGame, endTurn, listAvailableActions, listLockedActions, performAction, computeScore, setResearch, availableTechsFor,
    researchCostForActor, researchOutputOf, displayName, actorTypeOf, getActor, listCountries, eventOutlookForCountry,
    revolutionProbability, incomeOf, seasonLabel, evaluateObjective, evaluateMilestones, doctrinesForActor, doctrineOf, chooseDoctrine,
    changesAsLines, actionSuccessChance, listDecisions, resolveDecision, CAPTURE_INFLUENCE,
    listFocuses, runningFocusOf, startFocus, focusEffectLines, FOCUS_TRACK_IDS,
} from '../engine/index.js';
import { TECH_BY_ID } from '../engine/techMechanics.js';
import { businessClimateOf } from '../engine/world.js';
import { IDEOLOGY_LABELS } from '../engine/schema.js';
import { corporationFootprint, globalFollowers } from '../engine/world.js';
import { recruitmentReceptiveness } from '../engine/actions.js';

// Filled once the game data is loaded (see below).
const EVENT_BY_ID = {};

// Short text for an event effect, e.g. "legitimacy −6", "followers.religious +2%".
function effectText(effect) {
    if (effect.special) return effect.special.replace('_', ' ').toUpperCase();
    const amount = typeof effect.add === 'number' ? effect.add : effect.multiply;
    const operator = typeof effect.add === 'number' ? (amount >= 0 ? '+' : '') : '×';
    const name = effect.world ? 'world ' + effect.world : effect.politics ? effect.politics + ' support' : effect.followers ? effect.followers + ' followers' : effect.param;
    const scaled = typeof effect.add === 'number' && (effect.politics || effect.followers || ['aiAdoption', 'unemployment', 'inequality'].includes(effect.param)) ? (100 * amount).toFixed(1) + '%' : String(+amount.toFixed(2));
    return name + ' ' + operator + scaled + (effect.target && effect.target !== 'self' ? ' (' + effect.target + ')' : '');
}

const argumentList = process.argv.slice(2);
function optionValue(name, fallback) {
    const index = argumentList.indexOf('--' + name);
    return index >= 0 ? argumentList[index + 1] : fallback;
}
function positionalArguments() {
    const positional = [];
    for (let index = 0; index < argumentList.length; index++) {
        if (argumentList[index].startsWith('--')) { index++; continue; }
        positional.push(argumentList[index]);
    }
    return positional;
}

const savePath = optionValue('save', join(PROJECT_DIRECTORY, 'playtests', 'sessions', 'game.json'));
const gameData = loadGameData();
for (const gameEvent of gameData.events) EVENT_BY_ID[gameEvent.id] = gameEvent;
const [command, ...rest] = positionalArguments();

function loadWorld() {
    if (!existsSync(savePath)) { console.log('No game at ' + savePath + ' — start one with: new <entityId>'); process.exit(1); }
    return JSON.parse(readFileSync(savePath, 'utf8'));
}
function saveWorld(world) {
    mkdirSync(dirname(savePath), { recursive: true });
    writeFileSync(savePath, JSON.stringify(world));
}
function percent(value) { return (100 * value).toFixed(0) + '%'; }
function fixed(value, digits) { return Number(value).toFixed(digits === undefined ? 0 : digits); }

function describeCountry(world, country, detailed) {
    const lines = [];
    lines.push(displayName(world, country.id) + ' — ' + IDEOLOGY_LABELS[country.regime] + (country.bloc ? ', bloc: ' + country.bloc : ', no bloc') + ', ' + country.type);
    lines.push('  GDP $' + fixed(country.gdp) + 'B (' + (country.gdpGrowth >= 0 ? '+' : '') + fixed(100 * country.gdpGrowth, 1) + '%/yr) · population ' + fixed(country.population) + 'M · military ' + fixed(country.military, 1));
    lines.push('  AI adoption ' + percent(country.aiAdoption) + ' · unemployment ' + fixed(100 * country.unemployment, 1) + '% · inequality ' + fixed(country.inequality, 2) + ' · tradition ' + fixed(country.tradition) + ' (' + (country.traditionChange >= 0 ? '+' : '') + fixed(country.traditionChange, 1) + '/yr)');
    lines.push('  legitimacy ' + fixed(country.legitimacy) + ' · unrest ' + fixed(country.unrest) + ' · revolution risk ' + percent(revolutionProbability(country)) + '/yr');
    lines.push('  policies: AI policy ' + fixed(country.aiPolicy, 2) + ' (−1 restrict … +1 accelerate) · welfare ' + fixed(country.welfare, 2) + ' · surveillance ' + fixed(country.surveillance) + ' · internet openness ' + fixed(country.internetOpenness, 2));
    lines.push('  politics: ' + Object.keys(country.politics).map(function (ideology) { return IDEOLOGY_LABELS[ideology] + ' ' + percent(country.politics[ideology]); }).join(', '));
    if (detailed) {
        const followers = Object.entries(country.followers).filter(function (entry) { return entry[1] >= 0.005; })
            .sort(function (first, second) { return second[1] - first[1]; }).map(function (entry) { return displayName(world, entry[0]) + ' ' + percent(entry[1]); });
        lines.push('  movements: ' + (followers.join(', ') || 'none'));
        lines.push('  techs (' + country.techs.length + '): ' + country.techs.map(function (techId) { return TECH_BY_ID[techId].name; }).join(', '));
        const outlook = eventOutlookForCountry(world, gameData.events, country.id).slice(0, 6);
        lines.push('  likeliest events this year: ' + outlook.map(function (entry) { return entry.event.name + ' ' + percent(entry.probability); }).join(', '));
        const wars = world.wars.filter(function (war) { return war.attacker === country.id || war.defender === country.id; });
        for (const war of wars) lines.push('  AT WAR: #' + war.id + ' ' + war.attacker + ' vs ' + war.defender + ' (morale ' + fixed(war.attackerMorale) + '/' + fixed(war.defenderMorale) + ')');
    }
    return lines.join('\n');
}

// The victory objective, its conditions and the milestones of the doctrine.
function describeObjective(world) {
    const playerId = world.player.id;
    const evaluation = evaluateObjective(world, playerId);
    const doctrine = doctrineOf(world, playerId);
    const lines = ['OBJECTIVE — ' + evaluation.title + ' (' + percent(evaluation.progress) + '): ' + evaluation.summary];
    for (const condition of evaluation.conditions) lines.push('  ' + (condition.met ? '[x] ' : '[ ] ') + condition.label + ' — ' + condition.status + ' (' + percent(condition.progress) + ')');
    lines.push('DOCTRINE — ' + (doctrine ? doctrine.name : 'none: choose one with: doctrine <id>'));
    for (const milestone of evaluateMilestones(world, playerId)) lines.push('  ' + (milestone.achieved ? '[x] ' : '[ ] ') + milestone.label + ' (' + percent(milestone.progress) + ') → ' + milestone.rewardText);
    if (world.status !== 'running') lines.push(world.finale ? 'FINALE — ' + world.finale.title + ' (' + world.finale.year + ')' : 'THE ROLE ENDS — ' + world.endReason);
    return lines.join('\n');
}

function describePlayer(world) {
    const playerId = world.player.id;
    const actor = getActor(world, playerId);
    const actorType = actorTypeOf(world, playerId);
    const score = computeScore(world, playerId);
    const lines = [];
    lines.push(describeObjective(world));
    lines.push('== ' + seasonLabel(world) + ' (season ' + world.turn + (world.maxTurns ? ' of ' + world.maxTurns : '') + ') — you are ' + displayName(world, playerId) + (world.player.ideology ? ' [' + IDEOLOGY_LABELS[world.player.ideology] + ']' : '') + ' ==');
    if (world.status !== 'running') {
        lines.push('GAME OVER: ' + world.endReason + (world.ending ? ' — ' + world.ending : ''));
        const peers = Object.keys(world.countries).concat(Object.keys(world.corporations), Object.keys(world.nonStateActors))
            .filter(function (actorId) { return actorTypeOf(world, actorId) === world.player.type; })
            .map(function (actorId) { return { id: actorId, score: computeScore(world, actorId).score }; })
            .sort(function (first, second) { return second.score - first.score; });
        lines.push('Final ranking among ' + peers.length + ' peers: #' + (peers.findIndex(function (entry) { return entry.id === world.player.id; }) + 1) + ' — top: ' + peers.slice(0, 5).map(function (entry) { return entry.id + ' ' + fixed(entry.score, 2); }).join(', '));
        lines.push(world.stats.regimeChanges.length + ' regime changes, ' + world.stats.eventsFired.length + ' events, final AGI progress ' + fixed(world.globals.agiProgress) + ', AI risk ' + fixed(world.globals.aiRisk) + '.');
    }
    const income = incomeOf(world, playerId);
    lines.push('Power Points: ' + Math.floor(actor.powerPoints) + ' (income +' + fixed(income.net) + ' per season: base ' + fixed(income.gross) + (income.bonus ? ' + milestones ' + fixed(income.bonus) : '') + (income.tribute ? ' + tribute ' + fixed(income.tribute) : '') + (income.standingCost ? ' − standing policies ' + fixed(income.standingCost) : '') + ')');
    const crises = world.flashpoints ? world.flashpoints.crises : [];
    for (const crisis of crises) lines.push('CRISIS: ' + displayName(world, crisis.aggressorId) + ' masses forces at ' + crisis.place + ' against ' + displayName(world, crisis.targetId) + (crisis.playerStance ? ' — your stance: ' + crisis.playerStance.replace(/_/g, ' ') : ''));
    for (const decision of listDecisions(world)) {
        lines.push('DECISION #' + decision.id + ' — ' + decision.title + ': ' + decision.text + '  (answer with: decide ' + decision.id + ' <answerId>; unanswered = ' + decision.defaultOptionId + ')');
        for (const choice of decision.options) lines.push('    ' + choice.id + ' — ' + choice.label + (choice.cost ? ' (' + choice.cost + ' PP' + (choice.affordable ? '' : ', cannot afford') + ')' : '') + ': ' + choice.effect);
    }
    lines.push('Score: ' + fixed(score.score, 2) + ' — ' + Object.keys(score.indicators).map(function (name) {
        const contribution = (score.weights[name] || 0) * score.indicators[name];
        return name + ' ' + (contribution >= 0 ? '+' : '') + fixed(contribution, 2);
    }).join(', ') + (world.player.scoreCarry ? ', carried from former regime ' + fixed(world.player.scoreCarry, 2) : '') + (actor.ousted ? ', ousted −1.00' : ''));
    if (actorType === 'state') lines.push(describeCountry(world, actor, true));
    if (actorType === 'corporation') {
        const markets = Object.entries(actor.shares).filter(function (entry) { return entry[1] >= 0.5 && !actor.bannedIn[entry[0]]; })
            .sort(function (first, second) { return second[1] * world.countries[second[0]].gdp - first[1] * world.countries[first[0]].gdp; })
            .map(function (entry) { return entry[0] + ' ' + fixed(entry[1], 1) + '%'; });
        const influenceEntries = Object.entries(actor.influence || {}).filter(function (entry) { return entry[1] >= 1; }).sort(function (first, second) { return second[1] - first[1]; });
        lines.push('Influence over governments (captured at ' + CAPTURE_INFLUENCE + '): ' + (influenceEntries.map(function (entry) { return entry[0] + ' ' + fixed(entry[1]) + '/' + CAPTURE_INFLUENCE; }).join(', ') || 'none'));
        lines.push('Home: ' + actor.home + ' · private army ' + actor.privateArmy + ' · banned in: ' + (Object.keys(actor.bannedIn).join(', ') || 'nowhere'));
        lines.push('Markets (share of economy, max 25%): ' + markets.join(', '));
        const rivals = Object.values(world.corporations).map(function (corporation) { return { corporation: corporation, footprint: corporationFootprint(world, corporation) }; })
            .sort(function (first, second) { return second.footprint - first.footprint; });
        const rank = rivals.findIndex(function (entry) { return entry.corporation.id === playerId; }) + 1;
        lines.push('Rivals by footprint ($B) — you are #' + rank + ': ' + rivals.slice(0, 8).map(function (entry) { return entry.corporation.id + ' ' + fixed(entry.footprint); }).join(', '));
        lines.push('Techs (' + actor.techs.length + '): ' + actor.techs.map(function (techId) { return TECH_BY_ID[techId].name; }).join(', '));
    }
    if (actorType === 'nsa') {
        lines.push('Agenda: ' + actor.goal);
        lines.push('AI stance ' + actor.aiStance + ' · tradition stance ' + actor.traditionStance + ' · militancy ' + actor.militancy + ' · favours ' + JSON.stringify(actor.ideologyAffinity) + (actor.enemies.length ? ' · enemies ' + actor.enemies.join(', ') : ''));
        const strongholds = listCountries(world).filter(function (country) { return (country.followers[playerId] || 0) >= 0.01; })
            .sort(function (first, second) { return second.followers[playerId] * second.population - first.followers[playerId] * first.population; })
            .map(function (country) { return country.id + ' ' + percent(country.followers[playerId]) + (country.followers[playerId] >= 0.2 ? '★' : '') + (actor.bannedIn[country.id] ? ' (banned)' : ''); });
        lines.push('Followers (each country counts toward strongholds from 5% to 20% — ★ = full): ' + strongholds.join(', '));
        const movements = Object.keys(world.nonStateActors).map(function (nonStateId) { return { id: nonStateId, followers: globalFollowers(world, nonStateId) }; })
            .sort(function (first, second) { return second.followers - first.followers; });
        lines.push('Movements worldwide (millions): ' + movements.map(function (entry) { return entry.id + ' ' + fixed(entry.followers); }).join(', '));
        const windows = listCountries(world).map(function (country) { return { country: country, receptiveness: recruitmentReceptiveness(world, actor, country) }; })
            .sort(function (first, second) { return second.receptiveness - first.receptiveness; }).slice(0, 6);
        lines.push('Recruitment is easiest in: ' + windows.map(function (entry) { return entry.country.id + ' ×' + entry.receptiveness.toFixed(1); }).join(', ') + ' (crumbling tradition, joblessness and unrest open hearts; surveillance closes them)');
        lines.push('Techs (' + actor.techs.length + '): ' + actor.techs.map(function (techId) { return TECH_BY_ID[techId].name; }).join(', '));
    }
    const research = actor.research.techId
        ? TECH_BY_ID[actor.research.techId].name + ' ' + fixed(actor.research.progress) + '/' + researchCostForActor(world, playerId, actor.research.techId)
        : 'none — choose with: research <techId>';
    lines.push('Research: ' + research + ' (+' + fixed(researchOutputOf(world, playerId)) + '/turn)');
    lines.push('World: AGI progress ' + fixed(world.globals.agiProgress) + ' · AI risk ' + fixed(world.globals.aiRisk) + ' · tension ' + fixed(world.globals.globalTension) + ' · wars ' + world.wars.length);
    return lines.join('\n');
}

function recentNews(world, sinceTurn, playerOnly) {
    const playerId = world.player.id;
    const actor = getActor(world, playerId);
    const relevant = world.log.filter(function (entry) {
        if (entry.turn < sinceTurn) return false;
        if (entry.kind === 'action') return playerOnly && entry.actorId !== playerId && entry.targetId === playerId;
        if (!playerOnly) return entry.importance >= 2;
        const touchesPlayer = entry.actorId === playerId || entry.targetId === playerId || entry.targetId === 'world'
            || (actor.home && entry.targetId === actor.home);
        return touchesPlayer || entry.importance >= 3;
    });
    return relevant.map(function (entry) {
        let line = '  ' + entry.year + ' ' + (entry.kind === 'action' ? '⚠ ' : '') + entry.text;
        if (playerOnly && entry.kind === 'event' && EVENT_BY_ID[entry.eventId]) {
            const gameEvent = EVENT_BY_ID[entry.eventId];
            line += '\n      ' + gameEvent.desc + '\n      effects: ' + gameEvent.effects.map(effectText).join(', ');
        }
        return line;
    });
}

function listActions(world, filterText) {
    const playerId = world.player.id;
    const actor = getActor(world, playerId);
    const options = listAvailableActions(world, playerId);
    const byAction = new Map();
    for (const option of options) {
        if (!byAction.has(option.action.id)) byAction.set(option.action.id, { action: option.action, cost: option.cost, targets: [], lowestChance: 1, highestChance: 0 });
        const chance = actionSuccessChance(world, playerId, option.action, option.targetId);
        byAction.get(option.action.id).lowestChance = Math.min(byAction.get(option.action.id).lowestChance, chance);
        byAction.get(option.action.id).highestChance = Math.max(byAction.get(option.action.id).highestChance, chance);
        if (option.action.targets !== 'self') byAction.get(option.action.id).targets.push(String(option.targetId));
    }
    const lines = ['You have ' + Math.floor(actor.powerPoints) + ' PP. Repeating an action this season costs +75% each time. Policy levers can change once per season.'];
    for (const entry of byAction.values()) {
        if (filterText && !(entry.action.id + entry.action.label + entry.action.category).toLowerCase().includes(filterText.toLowerCase())) continue;
        const affordable = entry.cost <= actor.powerPoints ? '' : ' (cannot afford)';
        const targets = entry.action.targets === 'self' ? '' : ' → targets: ' + (entry.targets.length > 12 ? entry.targets.length + ' countries (any id)' : entry.targets.join(' '));
        const odds = entry.lowestChance >= 1 ? '' : ' · success ' + percent(entry.lowestChance) + (entry.highestChance > entry.lowestChance + 0.01 ? '–' + percent(entry.highestChance) : '');
        lines.push('- ' + entry.action.id + ' [' + entry.action.category + '] ' + entry.cost + ' PP' + odds + affordable + ': ' + entry.action.description + targets);
    }
    const locked = listLockedActions(world, playerId).filter(function (entry) { return !(entry.action.regimes && !entry.action.regimes.includes(actor.regime)); });
    if (locked.length && !filterText) {
        lines.push('Locked right now:');
        for (const entry of locked) lines.push('  - ' + entry.action.id + ': needs ' + entry.reason);
    }
    return lines.join('\n');
}

function worldOverview(world) {
    const lines = ['== World, ' + seasonLabel(world) + ' =='];
    lines.push('AGI progress ' + fixed(world.globals.agiProgress) + ' · AI risk ' + fixed(world.globals.aiRisk) + ' · tension ' + fixed(world.globals.globalTension));
    const regimes = {};
    for (const country of listCountries(world)) (regimes[country.regime] = regimes[country.regime] || []).push(country.id);
    for (const regime of Object.keys(regimes)) lines.push(IDEOLOGY_LABELS[regime] + ': ' + regimes[regime].join(' '));
    lines.push('Country | regime | GDP | AI | unemp | tradition | legit | unrest');
    for (const country of listCountries(world).slice().sort(function (first, second) { return second.gdp - first.gdp; })) {
        lines.push(country.id + ' | ' + country.regime + ' | ' + fixed(country.gdp) + ' | ' + percent(country.aiAdoption) + ' | ' + fixed(100 * country.unemployment, 1) + '% | ' + fixed(country.tradition) + ' | ' + fixed(country.legitimacy) + ' | ' + fixed(country.unrest));
    }
    for (const war of world.wars) lines.push('WAR #' + war.id + ': ' + war.attacker + ' vs ' + war.defender + ' (attacker supporters: ' + (war.attackerSupporters.join(',') || '—') + '; defender supporters: ' + (war.defenderSupporters.join(',') || '—') + ')');
    return lines.join('\n');
}

switch (command) {
    case 'entities': {
        const world = createGame(gameData, { seed: 1 });
        console.log('Countries: ' + listCountries(world).map(function (country) { return country.id + ' (' + country.name + ', ' + country.regime + ')'; }).join(', '));
        console.log('Corporations: ' + Object.values(world.corporations).map(function (corporation) { return corporation.id + ' (' + corporation.name + ')'; }).join(', '));
        console.log('Movements: ' + Object.values(world.nonStateActors).map(function (nonStateActor) { return nonStateActor.id + ' (' + nonStateActor.name + ')'; }).join(', '));
        break;
    }
    case 'new': {
        const entityId = rest[0];
        const world = createGame(gameData, { playerId: entityId, seed: Number(optionValue('seed', Date.now() % 100000)), doctrineId: optionValue('doctrine', undefined), withFocusTree: true });
        if (!world.player || !world.player.type) { console.log('Unknown entity ' + entityId + ' — see: entities'); process.exit(1); }
        saveWorld(world);
        console.log(describePlayer(world));
        console.log('\nStart research with: research <techId>   ·   see options with: actions');
        break;
    }
    case 'status': {
        const world = loadWorld();
        console.log(describePlayer(world));
        console.log('News since last turn:');
        console.log(recentNews(world, world.turn - 1, true).join('\n') || '  (quiet)');
        break;
    }
    case 'actions': {
        console.log(listActions(loadWorld(), rest[0]));
        break;
    }
    case 'do': {
        const world = loadWorld();
        const commands = rest.join(' ').split(/[;,]/).map(function (part) { return part.trim(); }).filter(Boolean);
        for (const actionCommand of commands) {
            const [actionId, targetId] = actionCommand.split(/\s+/);
            const chosenOption = listAvailableActions(world, world.player.id).find(function (option) { return option.action.id === actionId && (option.action.targets === 'self' || String(option.targetId) === String(targetId)); });
            const chance = chosenOption && chosenOption.action.successChance ? chosenOption.action.successChance(world, getActor(world, world.player.id), chosenOption.targetId) : 1;
            const result = performAction(world, world.player.id, actionId, targetId);
            if (result.ok && chance < 1) console.log('  (success chance was ' + percent(chance) + ')');
            console.log((result.ok ? (result.success ? '✓ ' : '✗ ') : '! ') + (result.ok ? result.text + ' (−' + result.cost + ' PP)' : actionId + ': ' + result.text));
            if (result.ok) {
                for (const line of changesAsLines(result.changes, 8)) console.log('    ' + line);
                for (const milestone of result.milestones) console.log('    ★ MILESTONE: ' + milestone.label + ' (' + milestone.rewardText + ')');
            }
        }
        saveWorld(world);
        console.log('PP left: ' + Math.floor(getActor(world, world.player.id).powerPoints));
        break;
    }
    case 'doctrine': {
        const world = loadWorld();
        if (rest[0]) {
            const result = chooseDoctrine(world, world.player.id, rest[0]);
            console.log(result.text);
            saveWorld(world);
        } else {
            for (const doctrine of doctrinesForActor(world, world.player.id)) {
                console.log(doctrine.id + ' — ' + doctrine.name + ': ' + doctrine.description);
                console.log('    milestones: ' + doctrine.milestones.map(function (milestone) { return milestone.label; }).join(' → '));
            }
        }
        break;
    }
    case 'research': {
        const world = loadWorld();
        const playerId = world.player.id;
        if (rest[0]) {
            console.log(setResearch(world, playerId, rest[0]) ? 'Researching ' + TECH_BY_ID[rest[0]].name : 'Not available: ' + rest[0]);
            saveWorld(world);
            break;
        }
        const options = availableTechsFor(world, playerId).map(function (techId) {
            const tech = TECH_BY_ID[techId];
            return '- ' + techId + ' (' + tech.domain + ', tier ' + tech.tier + ', ' + researchCostForActor(world, playerId, techId) + ' pts): ' + tech.name + ' — ' + tech.desc;
        });
        console.log('Research output ' + fixed(researchOutputOf(world, playerId)) + '/turn. Available:\n' + options.join('\n'));
        break;
    }
    case 'focus': {
        const world = loadWorld();
        const playerId = world.player.id;
        if (rest[0]) {
            console.log(startFocus(world, playerId, rest[0]).text);
            saveWorld(world);
            break;
        }
        const running = runningFocusOf(world, playerId);
        console.log(running ? 'Under way: ' + running.focus.name + ' (' + running.seasonsLeft + ' seasons left)' : 'No focus under way.');
        for (const trackId of FOCUS_TRACK_IDS) {
            for (const entry of listFocuses(world, playerId, trackId)) {
                if (entry.status !== 'available') continue;
                console.log('- ' + entry.focus.id + ' [' + trackId + '] ' + entry.focus.name + ' · ' + entry.seasonsLeft + ' seasons · ' + (entry.focus.cost || 0) + ' PP');
                for (const line of focusEffectLines(entry.focus, world)) console.log('      ' + line.text);
            }
        }
        break;
    }
    case 'world': {
        console.log(worldOverview(loadWorld()));
        break;
    }
    case 'country': {
        const world = loadWorld();
        const country = world.countries[rest[0]];
        console.log(country ? describeCountry(world, country, true) : 'Unknown country ' + rest[0]);
        break;
    }
    case 'decide': {
        const world = loadWorld();
        const result = resolveDecision(world, rest[0], rest[1]);
        console.log(result.ok ? '✓ ' + result.label + (result.cost ? ' (−' + result.cost + ' PP)' : '') + ': ' + result.text : '! ' + result.text);
        saveWorld(world);
        break;
    }
    case 'end': {
        const world = loadWorld();
        const startTurn = world.turn;
        endTurn(world, gameData);
        saveWorld(world);
        console.log('— The season turns. —');
        console.log('World news:');
        console.log(recentNews(world, startTurn, false).slice(-14).join('\n') || '  (quiet)');
        if (world.turnReport) {
            console.log('What changed for you:');
            console.log(changesAsLines(world.turnReport.changes, 12).map(function (line) { return '  ' + line; }).join('\n') || '  (nothing you would notice)');
        }
        console.log('Your news:');
        console.log(recentNews(world, startTurn, true).join('\n') || '  (quiet)');
        console.log('');
        console.log(describePlayer(world));
        break;
    }
    default:
        console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 13).join('\n'));
}
