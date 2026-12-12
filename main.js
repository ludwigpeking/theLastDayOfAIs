// Browser front-end: globe, panels and boards. All simulation lives in engine/ (shared with the Node playtests).
import { initGlobe, setGlobeClick, updateWarArcs } from './globe.js';
import { initTechTree, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, clearTcSelection, tcCompleteResearch } from './techTree.js';
import {
    buildGameData, DATA_FILES, createGame, endTurn as advanceWorld, listAvailableActions, listLockedActions, performAction, computeScore,
    setResearch, availableTechsFor, researchCostForActor, researchOutputOf, displayName, actorTypeOf, getActor,
    listCountries, eventOutlookForCountry, revolutionProbability, incomeOf, IDEAL_POLICIES, seasonLabel, SEASON_NAMES,
} from './engine/index.js';
import { IDEOLOGY_LABELS } from './engine/schema.js';
import { TECH_BY_ID, TECH_MECHANICS, polityKeyOf } from './engine/techMechanics.js';
import { corporationFootprint, globalFollowers } from './engine/world.js';

// ═══════════════════════════════════════════
//  DATA
// ═══════════════════════════════════════════
const rawFileEntries = await Promise.all(Object.keys(DATA_FILES).map(async function (key) {
    const response = await fetch('./data/' + DATA_FILES[key]);
    return [key, await response.json()];
}));
const gameData = buildGameData(Object.fromEntries(rawFileEntries));
const EVENT_BY_ID = {};
for (const gameEvent of gameData.events) EVENT_BY_ID[gameEvent.id] = gameEvent;

const STORY_INTRO = `The emergence of Artificial General Intelligence presents a transformative shock to the established power structures of modern human communities.

Democracies struggle to keep their legitimacy. Authoritarian regimes deploy predictive AI for stability. Corporate sovereigns build empires that rival nation-states. Movements of faith and fury wield ideology from the shadows.

Every technology you build changes the odds of what happens next. Automation raises output — and throws people out of work, dissolves old hierarchies, empties the churches or fills them again. Countries change ideology. Regimes fall.

Choose your role. Shape the outcome.`;

// GeoJSON country name → country id
const EU_MEMBER_NAMES = new Set([
    'Germany', 'France', 'Italy', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Luxembourg',
    'Austria', 'Poland', 'Czech Republic', 'Czechia', 'Slovakia', 'Hungary', 'Romania', 'Bulgaria',
    'Greece', 'Croatia', 'Slovenia', 'Estonia', 'Latvia', 'Lithuania', 'Finland', 'Sweden',
    'Denmark', 'Ireland', 'Malta', 'Cyprus',
]);
const GEO_NAME_TO_ID = {
    'United States of America': 'USA', 'China': 'CHN', "People's Republic of China": 'CHN', 'India': 'IND',
    'Russia': 'RUS', 'Ukraine': 'UKR', 'Brazil': 'BRA', 'Japan': 'JPN', 'United Kingdom': 'GBR', 'Great Britain': 'GBR',
    'Canada': 'CAN', 'South Korea': 'KOR', 'Republic of Korea': 'KOR', 'Korea, Republic of': 'KOR', 'Saudi Arabia': 'SAU',
    'Australia': 'AUS', 'North Korea': 'PRK', "Democratic People's Republic of Korea": 'PRK', "Korea, Democratic People's Republic of": 'PRK',
    'Vietnam': 'VNM', 'Viet Nam': 'VNM', 'Israel': 'ISR', 'Iran': 'IRN', 'Iran (Islamic Republic of)': 'IRN', 'Taiwan': 'TWN',
    'Mexico': 'MEX', 'Indonesia': 'IDN', 'Pakistan': 'PAK', 'Turkey': 'TUR', 'Türkiye': 'TUR', 'Egypt': 'EGY', 'Nigeria': 'NGA',
    'Bangladesh': 'BGD', 'Ethiopia': 'ETH', 'Philippines': 'PHL', 'Democratic Republic of the Congo': 'COD', 'Congo, Dem. Rep.': 'COD',
    'DR Congo': 'COD', 'Singapore': 'SGP', 'Vanuatu': 'VUT',
};
function resolveGeoName(rawName) {
    if (GEO_NAME_TO_ID[rawName]) return GEO_NAME_TO_ID[rawName];
    if (EU_MEMBER_NAMES.has(rawName)) return 'EU';
    return null;
}

const ENDINGS = {
    silicon_ascendancy: { title: 'SILICON ASCENDANCY', body: 'Carbon-based governance has been replaced. The entity that won removed the human bottleneck from decision-making entirely. Liberty, sovereignty and ideology are rendered obsolete by a single metric: computational efficiency.' },
    butlerian_accord: { title: 'THE BUTLERIAN ACCORD', body: 'Frightened by what it had built, humanity agreed — for once — to stop. High-level autonomy is prohibited worldwide. The prisoner\'s dilemma was broken, at a price: the cures, the abundance and the stars are deferred. The Techno-Exiles wait at the periphery.' },
    great_collapse: { title: 'THE GREAT COLLAPSE', body: 'No one achieved dominance. Engineered plagues, self-replicating systems and algorithmic war tore the global order apart. What is left is fragmented chaos: warlords, cults and machines feeding on the ruins of the social contract.' },
    corporate_dominion: { title: 'CORPORATE DOMINION', body: 'Nations outsourced their sovereignty to corporate intelligence. The East India Company at civilizational scale: citizens are clients, governments are subsidiaries, and consent is simulated.' },
    panopticon_peace: { title: 'PANOPTICON PEACE', body: 'Omniscient control ended war and dissent alike. The Glass Fortress stands — perfect, silent and brittle. Humanity is safe, and nothing is left to protect.' },
};

// ═══════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════
let world = null;
let activeTab = 'earth';
let selectedCountryId = null;
let pickedRole = null;
let pickedEntity = null;
const uiMessages = [];

function player() { return world ? getActor(world, world.player.id) : null; }
function playerType() { return world ? world.player.type : null; }
function regimeClass(regime) { return regime === 'alib' ? 'anarcho_liberal' : regime; }
function regimeLabel(regime) { return IDEOLOGY_LABELS[regime] || regime; }
function percent(value) { return Math.round(100 * value) + '%'; }
function signed(value, digits) { const text = Number(value).toFixed(digits === undefined ? 0 : digits); return value >= 0 ? '+' + text : text; }
function escapeHtml(text) { return String(text).replace(/[&<>"]/g, function (character) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]; }); }

function flavorKeyForPlayer() {
    const actorType = playerType();
    if (actorType === 'corporation') return 'corporation';
    if (actorType === 'nsa') return 'nsa';
    return player().regime;
}

// ═══════════════════════════════════════════
//  TECH TREE ADAPTER
// ═══════════════════════════════════════════
const MECHANIC_LABELS = {
    automation: 'automation', displacementBoost: 'labour displacement', surveillancePower: 'surveillance power', mediaPower: 'media power',
    safety: 'AI safety', risk: 'AI risk', militaryPower: 'military power', frontier: 'progress toward AGI', welfareEfficiency: 'cheaper welfare', cultureProtection: 'protects tradition',
};
const researchAdapter = {
    isResearched: function (techId) { return Boolean(world) && player().techs.includes(techId); },
    currentProject: function () {
        if (!world || !player().research.techId) return null;
        const project = player().research;
        return { techId: project.techId, progress: project.progress, cost: researchCostForActor(world, world.player.id, project.techId) };
    },
    costFor: function (techId) { return world ? researchCostForActor(world, world.player.id, techId) : null; },
    start: function (techId) { return Boolean(world) && setResearch(world, world.player.id, techId); },
    cancel: function () { if (world) player().research = { techId: null, progress: 0 }; },
    drivenEvents: function (techId) {
        const driven = [];
        for (const gameEvent of gameData.events) {
            for (const driver of gameEvent.drivers) if (driver.tech === techId) driven.push({ name: gameEvent.name, probability: driver.probability });
        }
        return driven.sort(function (first, second) { return second.probability - first.probability; }).slice(0, 8);
    },
    mechanicsSummary: function (techId) {
        const mechanics = TECH_MECHANICS[techId];
        const parts = Object.keys(MECHANIC_LABELS).filter(function (name) { return mechanics[name] > 0; })
            .map(function (name) { return MECHANIC_LABELS[name] + ' ' + (mechanics[name] < 1 ? percent(mechanics[name]) : '+' + mechanics[name].toFixed(1)); });
        return parts.length ? parts.join(' · ') : 'Mostly a stepping stone to other technologies.';
    },
};
initTechTree({ research: researchAdapter, addLog: addMessage, updateHUD: updateHUD });

// ═══════════════════════════════════════════
//  SCREENS AND ROLE SELECTION
// ═══════════════════════════════════════════
window.showScreen = function (name) {
    document.querySelectorAll('.screen').forEach(function (screen) { screen.classList.add('off'); });
    if (name) document.getElementById('screen-' + name).classList.remove('off');
};

const storyElement = document.getElementById('story-text');
let storyIndex = 0;
function typeStory() {
    if (storyIndex < STORY_INTRO.length) {
        storyElement.textContent += STORY_INTRO[storyIndex++];
        setTimeout(typeStory, storyIndex < 80 ? 22 : 8);
    }
}

function roleOptions(role) {
    if (role === 'major') return gameData.countries.filter(function (country) { return country.type === 'major'; })
        .map(function (country) { return { label: country.flag + ' ' + country.name + ' — ' + regimeLabel(country.regime), value: country.id }; });
    if (role === 'minor') return gameData.countries.filter(function (country) { return country.type !== 'major'; })
        .map(function (country) { return { label: country.flag + ' ' + country.name + ' — ' + regimeLabel(country.regime), value: country.id }; });
    if (role === 'tech') return gameData.corporations.map(function (corporation) { return { label: corporation.icon + ' ' + corporation.name, value: corporation.id }; });
    return gameData.nonStateActors.map(function (nonStateActor) { return { label: nonStateActor.icon + ' ' + nonStateActor.name, value: nonStateActor.id }; });
}

window.pickRole = function (role) {
    pickedRole = role;
    pickedEntity = null;
    document.querySelectorAll('.role-card').forEach(function (card) { card.classList.remove('sel'); });
    document.getElementById('rc-' + role).classList.add('sel');
    document.getElementById('btn-start').disabled = true;
    const subSelect = document.getElementById('sub-select');
    subSelect.innerHTML = '';
    for (const option of roleOptions(role)) {
        const button = document.createElement('button');
        button.className = 'sub-btn';
        button.textContent = option.label;
        button.onclick = function () {
            subSelect.querySelectorAll('.sub-btn').forEach(function (other) { other.classList.remove('sel'); });
            button.classList.add('sel');
            pickedEntity = option.value;
            document.getElementById('btn-start').disabled = false;
        };
        subSelect.appendChild(button);
    }
};

window.startGame = function () {
    if (!pickedRole || !pickedEntity) return;
    world = createGame(gameData, { playerId: pickedEntity, seed: Math.floor(Math.random() * 1e9) });
    showScreen(null);
    document.getElementById('hud').style.display = 'block';
    addMessage('You are ' + displayName(world, world.player.id) + '. The simulation begins — ' + seasonLabel(world) + '. Each turn is one season.', 'hi');
    addMessage('Choose a research project in the TECH TREE. Every technology changes the odds of what happens next.', 'hi');
    if (world.wars.length) addMessage('⚔️ ' + world.wars.length + ' war(s) already rage.', 'crit');
    syncWarArcs();
    refreshAll();
};

// ═══════════════════════════════════════════
//  HUD AND LOG
// ═══════════════════════════════════════════
function phaseOf(year) {
    if (year < 2035) return 'SHORT-TERM: Strategic Divergence';
    if (year < 2045) return 'MEDIUM-TERM: Internal Power Shifts';
    return 'LONG-TERM: The Tragic Cycle';
}

function updateHUD() {
    if (!world) return;
    document.getElementById('pp-val').textContent = Math.floor(player().powerPoints);
    document.getElementById('agi-pct').textContent = Math.round(world.globals.agiProgress) + '%';
    document.getElementById('agi-fill').style.width = Math.round(world.globals.agiProgress) + '%';
    document.getElementById('turn-num').textContent = 'TURN ' + world.turn + ' · ' + seasonLabel(world).toUpperCase();
    document.getElementById('hud-phase').textContent = phaseOf(world.year) + ' · AI risk ' + Math.round(world.globals.aiRisk) + ' · tension ' + Math.round(world.globals.globalTension);
    document.getElementById('role-badge').textContent = displayName(world, world.player.id);
}

function addMessage(text, type) {
    uiMessages.unshift({ text: text, type: type || '', turn: world ? world.turn : 1 });
    renderEventLog();
}

function renderEventLog() {
    const element = document.getElementById('event-log');
    element.innerHTML = uiMessages.slice(0, 9).map(function (message) {
        return '<div class="log-line ' + message.type + '"><span class="log-t">T' + message.turn + '</span> ' + escapeHtml(message.text) + '</div>';
    }).join('');
}

function refreshAll() {
    updateHUD();
    refreshCountryPanel();
    if (activeTab === 'domestic') renderDomestic();
    if (activeTab === 'ledger') renderLedger();
    if (activeTab === 'actionlog') renderActionLog();
    if (activeTab === 'tech') { tcDraw(); tcUpdateCard(); }
}

// ═══════════════════════════════════════════
//  ACTIONS
// ═══════════════════════════════════════════
function actionOptionsFor(targetIds) {
    const wanted = new Set(targetIds.map(String));
    return listAvailableActions(world, world.player.id).filter(function (option) { return wanted.has(String(option.targetId)); });
}

function actionButtonHtml(option, buttonClass) {
    const actor = player();
    const affordable = option.cost <= actor.powerPoints;
    const chance = option.action.successChance ? option.action.successChance(world, actor, option.targetId) : 1;
    const targetSuffix = option.action.targets === 'own_corporation' || option.action.targets === 'own_movement'
        ? ': ' + displayName(world, option.targetId) : '';
    const tooltip = option.action.description + (chance < 1 ? ' — success chance ' + percent(chance) : '');
    const onClick = affordable ? ' onclick="doAction(\'' + option.action.id + '\',\'' + option.targetId + '\')"' : '';
    const labelClass = buttonClass === 'ldg-act-btn' ? 'ldg-act-lbl' : '';
    const costClass = buttonClass === 'ldg-act-btn' ? 'ldg-act-cost' : 'act-cost';
    return '<div class="' + buttonClass + (affordable ? '' : ' cant') + '"' + onClick + ' title="' + escapeHtml(tooltip) + '">'
        + '<span class="' + labelClass + '">' + escapeHtml(option.action.label + targetSuffix) + (chance < 1 ? ' (' + percent(chance) + ')' : '') + '</span>'
        + '<span class="' + costClass + '">' + option.cost + ' PP</span></div>';
}

window.doAction = function (actionId, targetId) {
    if (!world || world.status !== 'running') return;
    const result = performAction(world, world.player.id, actionId, targetId);
    if (!result.ok) { addMessage(result.text, 'crit'); return; }
    addMessage(result.text + ' (−' + result.cost + ' PP)', result.success ? 'hi' : 'crit');
    if (world.status !== 'running') showEnding();
    syncWarArcs();
    refreshAll();
};

// ═══════════════════════════════════════════
//  COUNTRY PANEL
// ═══════════════════════════════════════════
function countryStatsHtml(country) {
    const rows = [
        ['Type', country.type + (country.bloc ? ' · bloc ' + displayName(world, country.bloc) : ' · independent')],
        ['GDP', '$' + Math.round(country.gdp).toLocaleString() + 'B (' + signed(100 * country.gdpGrowth, 1) + '%)'],
        ['Population', Math.round(country.population) + 'M'],
        ['AI adoption', percent(country.aiAdoption)],
        ['Unemployment', (100 * country.unemployment).toFixed(1) + '%'],
        ['Tradition', Math.round(country.tradition) + ' (' + signed(country.traditionChange, 1) + '/yr)'],
        ['Legitimacy', Math.round(country.legitimacy)],
        ['Unrest', Math.round(country.unrest) + ' · revolt ' + percent(revolutionProbability(country)) + '/yr'],
        ['AI policy', country.aiPolicy.toFixed(2)],
        ['Surveillance', Math.round(country.surveillance)],
        ['Military', Math.round(country.military)],
    ];
    let html = rows.map(function (row) { return '<div class="stat"><span class="stat-k">' + row[0] + '</span><span class="stat-v">' + row[1] + '</span></div>'; }).join('');
    for (const war of world.wars.filter(function (candidate) { return candidate.attacker === country.id || candidate.defender === country.id; })) {
        const enemyId = war.attacker === country.id ? war.defender : war.attacker;
        html += '<div class="stat"><span class="stat-k">⚔️ ' + (war.attacker === country.id ? 'Attacking' : 'Defending') + '</span><span class="stat-v">' + displayName(world, enemyId) + '</span></div>';
    }
    return html;
}

function onCountryClick(countryId, rawName) {
    selectedCountryId = countryId;
    document.getElementById('panel-country').classList.remove('off');
    if (!countryId || !world) {
        document.getElementById('cn-name').textContent = rawName || '?';
        document.getElementById('cn-regime').textContent = '';
        document.getElementById('cn-stats').innerHTML = '<div class="stat-na">Not a playable power in this simulation.</div>';
        document.getElementById('cn-actions').innerHTML = '';
        return;
    }
    refreshCountryPanel();
}

function refreshCountryPanel() {
    if (!world || !selectedCountryId || document.getElementById('panel-country').classList.contains('off')) return;
    const country = world.countries[selectedCountryId];
    document.getElementById('cn-name').textContent = country.flag + ' ' + country.name;
    const regimePill = document.getElementById('cn-regime');
    regimePill.textContent = regimeLabel(country.regime);
    regimePill.className = 'regime-pill rp-' + regimeClass(country.regime);
    document.getElementById('cn-stats').innerHTML = countryStatsHtml(country);

    const isOwnCountry = selectedCountryId === world.player.id;
    const targetOptions = actionOptionsFor([selectedCountryId]).filter(function (option) { return option.action.targets !== 'self'; });
    let html = '';
    if (isOwnCountry) {
        const ownOptions = listAvailableActions(world, world.player.id).filter(function (option) {
            return option.action.targets === 'self' || option.action.targets === 'own_corporation' || option.action.targets === 'own_movement';
        });
        html += '<div class="act-hdr">YOUR GOVERNMENT</div>' + ownOptions.map(function (option) { return actionButtonHtml(option, 'act-btn'); }).join('');
    } else {
        if (targetOptions.length) html += '<div class="act-hdr">ACTIONS ON ' + escapeHtml(country.name.toUpperCase()) + '</div>' + targetOptions.map(function (option) { return actionButtonHtml(option, 'act-btn'); }).join('');
        const selfOptions = listAvailableActions(world, world.player.id).filter(function (option) { return option.action.targets === 'self'; });
        if (selfOptions.length) html += '<div class="act-hdr act-hdr-self">YOUR ACTIONS</div>' + selfOptions.map(function (option) { return actionButtonHtml(option, 'act-btn'); }).join('');
    }
    // Locked actions of your own kind of government, with what would unlock them.
    const locked = listLockedActions(world, world.player.id).filter(function (entry) {
        return !(entry.action.regimes && !entry.action.regimes.includes(player().regime));
    });
    if (locked.length) {
        html += '<div class="act-hdr act-hdr-self">LOCKED</div>' + locked.map(function (entry) {
            return '<div class="act-btn cant" title="' + escapeHtml(entry.action.description) + '"><span>' + escapeHtml(entry.action.label) + ' — needs ' + escapeHtml(entry.reason) + '</span></div>';
        }).join('');
    }
    document.getElementById('cn-actions').innerHTML = html;
}

window.closeCountryPanel = function () {
    document.getElementById('panel-country').classList.add('off');
    setGlobeClick(0);
    selectedCountryId = null;
};

// ═══════════════════════════════════════════
//  END TURN
// ═══════════════════════════════════════════
function describeEffect(effect) {
    const amount = typeof effect.add === 'number' ? effect.add : (effect.multiply - 1);
    const sign = amount >= 0 ? '▲' : '▼';
    if (effect.special) return { positive: false, text: { revolution: 'Revolution threatens', coup: 'The generals stir', election: 'Snap election', tech_leak: 'Technology leaks', market_crash: 'Global market crash', terminal: 'The world as it was ends' }[effect.special] };
    if (effect.world) return { positive: amount < 0, text: sign + ' world ' + effect.world + ' ' + signed(amount) };
    if (effect.politics) return { positive: amount >= 0, text: sign + ' ' + (effect.politics === 'ruling' ? 'ruling ideology' : effect.politics) + ' support ' + signed(100 * amount) + '%' };
    if (effect.followers) return { positive: amount >= 0, text: sign + ' ' + effect.followers + ' followers ' + signed(100 * amount, 1) + '%' };
    const scale = ['aiAdoption', 'unemployment', 'inequality', 'internetOpenness', 'welfare', 'literacy'].includes(effect.param) ? 100 : 1;
    const unit = scale === 100 ? '%' : '';
    const harmful = ['unemployment', 'inequality', 'unrest'].includes(effect.param);
    return { positive: harmful ? amount < 0 : amount >= 0, text: sign + ' ' + effect.param + ' ' + signed(scale * amount, scale === 100 ? 1 : 0) + unit + (typeof effect.multiply === 'number' ? ' (×' + effect.multiply + ')' : '') };
}

function showPopup(category, title, body, effectLines) {
    document.getElementById('pu-cat').textContent = category;
    document.getElementById('pu-title').textContent = title;
    document.getElementById('pu-body').textContent = body;
    document.getElementById('pu-fx').innerHTML = (effectLines || []).map(function (line) {
        return '<div class="' + (line.positive ? 'fx-pos' : 'fx-neg') + '">' + escapeHtml(line.text) + '</div>';
    }).join('');
    document.getElementById('popup').classList.remove('off');
}
window.closePopup = function () { document.getElementById('popup').classList.add('off'); };

function touchesPlayer(entry) {
    const actor = player();
    return entry.targetId === world.player.id || entry.actorId === world.player.id || entry.targetId === 'world'
        || (actor.home && entry.targetId === actor.home);
}

window.endTurn = function () {
    if (!world || world.status !== 'running') return;
    if (!document.getElementById('popup').classList.contains('off')) return;
    const startTurn = world.turn;
    const techsBefore = new Set(player().techs);
    advanceWorld(world, gameData);
    syncWarArcs();

    for (const techId of player().techs) {
        if (!techsBefore.has(techId)) { addMessage('TECH ACQUIRED: ' + TECH_BY_ID[techId].name, 'hi'); tcCompleteResearch(techId); }
    }
    const news = world.log.filter(function (entry) { return entry.turn >= startTurn && entry.kind !== 'action' && entry.kind !== 'tech'; });
    for (const entry of news) {
        if (entry.importance >= 3 || (entry.importance >= 2 && touchesPlayer(entry))) addMessage(entry.text, entry.importance >= 3 ? 'crit' : 'hi');
    }
    // What others did to you this season.
    const hostileActions = world.log.filter(function (entry) {
        return entry.turn >= startTurn && entry.kind === 'action' && entry.actorId !== world.player.id && entry.targetId === world.player.id;
    });
    for (const entry of hostileActions.slice(-6)) addMessage(entry.text, 'crit');
    const income = incomeOf(world, world.player.id);
    addMessage(seasonLabel(world) + ': +' + Math.round(income.net) + ' PP income.' + (player().research.techId ? '' : ' ⚠ No research project — open the TECH TREE.'), player().research.techId ? '' : 'crit');

    if (world.status !== 'running') { refreshAll(); showEnding(); return; }

    // The most important event that touched you this season becomes the headline.
    const playerEvents = news.filter(function (entry) { return entry.kind === 'event' && touchesPlayer(entry); });
    playerEvents.sort(function (first, second) { return second.importance - first.importance; });
    if (playerEvents.length) {
        const headline = playerEvents[0];
        const gameEvent = EVENT_BY_ID[headline.eventId];
        const flavor = gameEvent.flavor && gameEvent.flavor[flavorKeyForPlayer()];
        const others = playerEvents.length > 1 ? '\n\nAlso this season: ' + playerEvents.slice(1, 4).map(function (entry) { return entry.text.replace(/^\[[A-Z]+\] /, ''); }).join(' · ') : '';
        showPopup(gameEvent.category.toUpperCase() + ' · ' + SEASON_NAMES[headline.season || 0] + ' ' + headline.year, gameEvent.name, gameEvent.desc + (flavor ? '\n\n"' + flavor + '"' : '') + others,
            gameEvent.effects.map(describeEffect));
    }
    refreshAll();
};

function scoreRating(score) {
    if (score > 1) return 'TRIUMPH';
    if (score > 0.3) return 'ASCENDANT';
    if (score > 0) return 'HOLDING';
    if (score > -0.5) return 'DECLINING';
    return 'DEFEATED';
}

function showEnding() {
    const score = computeScore(world, world.player.id).score;
    let title;
    let body;
    if (world.ending && ENDINGS[world.ending]) {
        title = ENDINGS[world.ending].title;
        body = ENDINGS[world.ending].body;
    } else if (world.endReason === 'ousted') {
        title = 'YOUR GOVERNMENT HAS FALLEN';
        body = 'The people, the generals or the machines decided they no longer needed you. ' + displayName(world, world.player.id) + ' is now ruled by ' + regimeLabel(player().regime) + ' ideology.';
    } else {
        const regimeCounts = {};
        for (const country of listCountries(world)) regimeCounts[country.regime] = (regimeCounts[country.regime] || 0) + 1;
        const history = world.stats.history[world.stats.history.length - 1];
        title = 'THE AGE OF TRANSITION ENDS';
        body = 'The year ' + world.year + ' arrives. ' + Object.keys(regimeCounts).map(function (regime) { return regimeCounts[regime] + ' ' + regimeLabel(regime).toLowerCase(); }).join(', ')
            + ' states remain. AI runs ' + percent(history.meanAiAdoption) + ' of the world economy; ' + percent(history.meanUnemployment) + ' are without work. '
            + world.stats.regimeChanges.length + ' regimes fell along the way.';
    }
    showPopup('— SIMULATION END —', title, body + '\n\nYour standing: ' + scoreRating(score) + ' (score ' + score.toFixed(2) + ')', []);
}

// ═══════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════
window.showTab = function (tab) {
    activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach(function (button) { button.classList.remove('active'); });
    const button = document.getElementById('tb-' + tab);
    if (button) button.classList.add('active');
    for (const boardId of ['tech-overlay', 'board-domestic', 'board-ledger', 'board-actionlog']) document.getElementById(boardId).classList.add('off');
    if (tab === 'tech') {
        document.getElementById('tech-overlay').classList.remove('off');
        tcInit();
        if (world) tcSetPolity(polityKeyOf(playerType(), player().regime));
        tcFitView();
    } else if (tab === 'domestic') {
        document.getElementById('board-domestic').classList.remove('off');
        renderDomestic();
    } else if (tab === 'ledger') {
        document.getElementById('board-ledger').classList.remove('off');
        renderLedger();
    } else if (tab === 'actionlog') {
        document.getElementById('board-actionlog').classList.remove('off');
        renderActionLog();
    } else {
        stopSpeech();
        clearTcSelection();
    }
};
window.toggleTech = function () { showTab(activeTab === 'tech' ? 'earth' : 'tech'); };

// ═══════════════════════════════════════════
//  DOMESTIC BOARD
// ═══════════════════════════════════════════
function statHtml(label, value, className, tooltip) {
    return '<div class="dom-stat"' + (tooltip ? ' title="' + escapeHtml(tooltip) + '"' : '') + '><span class="dom-k">' + label + '</span><span class="dom-v' + (className ? ' ' + className : '') + '">' + value + '</span></div>';
}
function barRowHtml(icon, name, share) {
    return '<tr><td>' + icon + '</td><td>' + escapeHtml(name) + '</td><td class="ldg-num">' + percent(share) + '</td>'
        + '<td><div class="ldg-bar"><div class="ldg-bar-fill" style="width:' + Math.min(100, 100 * share).toFixed(1) + '%"></div></div></td></tr>';
}

const INDICATOR_LABELS = {
    prosperity: 'PROSPERITY (vs world)', legitimacy: 'LEGITIMACY', stability: 'STABILITY', liberty: 'LIBERTY', control: 'CONTROL',
    equality: 'EQUALITY', employment: 'EMPLOYMENT', tradition: 'TRADITION', military: 'MILITARY (vs world)', aiMastery: 'AI MASTERY (vs world)',
    ideologicalReach: 'IDEOLOGICAL REACH', purity: 'IDEOLOGICAL PURITY', bloc: 'BLOC SIZE', footprint: 'FOOTPRINT (vs rivals)', reach: 'MARKETS',
    techs: 'TECH LEAD', adoption: 'GLOBAL AI ADOPTION', freedom: 'DEREGULATION', bans: 'BANS', followers: 'FOLLOWERS (vs movements)',
    strongholds: 'STRONGHOLDS', aiAgenda: 'AI AGENDA', ideologyAgenda: 'IDEOLOGY AGENDA', traditionAgenda: 'TRADITION AGENDA', chaos: 'CHAOS', enemyHarm: 'ENEMIES WEAKENED',
};

function scoreSectionHtml() {
    const score = computeScore(world, world.player.id);
    let html = '<div class="dom-section-title">YOUR STANDING — ' + scoreRating(score.score) + ' (' + score.score.toFixed(2) + ')</div><div class="dom-stats">';
    for (const indicatorName of Object.keys(score.indicators)) {
        const contribution = (score.weights[indicatorName] || 0) * score.indicators[indicatorName];
        if (Math.abs(score.weights[indicatorName] || 0) < 0.01) continue;
        html += statHtml(INDICATOR_LABELS[indicatorName] || indicatorName.toUpperCase(), signed(contribution, 2), contribution >= 0 ? 'dom-pos' : 'dom-neg', 'weight ' + score.weights[indicatorName] + ' × change ' + score.indicators[indicatorName].toFixed(3));
    }
    if (world.player.scoreCarry) html += statHtml('CARRIED FROM FORMER REGIME', signed(world.player.scoreCarry, 2), world.player.scoreCarry >= 0 ? 'dom-pos' : 'dom-neg');
    if (player().ousted) html += statHtml('OUSTED', '−1.00', 'dom-neg');
    return html + '</div>';
}

function powerSectionHtml() {
    const actor = player();
    const income = incomeOf(world, world.player.id);
    const project = actor.research.techId
        ? TECH_BY_ID[actor.research.techId].name + ' ' + Math.round(actor.research.progress) + '/' + researchCostForActor(world, world.player.id, actor.research.techId)
        : 'none — open the TECH TREE';
    return '<div class="dom-section-title">POWER</div><div class="dom-stats">'
        + statHtml('POWER POINTS', Math.floor(actor.powerPoints))
        + statHtml('INCOME / SEASON', '+' + Math.round(income.gross), 'dom-pos')
        + (income.standingCost ? statHtml('STANDING POLICIES', '−' + Math.round(income.standingCost), 'dom-neg', 'Welfare and surveillance cost PP every season') : '')
        + statHtml('RESEARCH', escapeHtml(project), '', '+' + Math.round(researchOutputOf(world, world.player.id)) + ' research points per season')
        + statHtml('TECHNOLOGIES', actor.techs.length)
        + statHtml('AGI PROGRESS', Math.round(world.globals.agiProgress) + '%')
        + statHtml('AI RISK', Math.round(world.globals.aiRisk))
        + '</div>';
}

function countrySectionsHtml(country, ideologyForIdeals) {
    const ideal = IDEAL_POLICIES[ideologyForIdeals] || IDEAL_POLICIES[country.regime];
    let html = '<div class="dom-section-title">SOCIETY — THE AI TRANSITION</div><div class="dom-stats">'
        + statHtml('AI ADOPTION', percent(country.aiAdoption))
        + statHtml('UNEMPLOYMENT', (100 * country.unemployment).toFixed(1) + '%', country.unemployment > 0.1 ? 'dom-neg' : '')
        + statHtml('INEQUALITY', country.inequality.toFixed(2))
        + statHtml('TRADITION', Math.round(country.tradition) + ' (' + signed(country.traditionChange, 1) + '/yr)', country.traditionChange < -1 ? 'dom-neg' : '', 'Family, faith, class, elders — the old social fabric')
        + statHtml('LEGITIMACY', Math.round(country.legitimacy), country.legitimacy < 35 ? 'dom-neg' : '')
        + statHtml('UNREST', Math.round(country.unrest), country.unrest > 50 ? 'dom-neg' : '')
        + statHtml('REVOLUTION RISK', percent(revolutionProbability(country)) + ' / yr', revolutionProbability(country) > 0.05 ? 'dom-neg' : '')
        + '</div>';
    html += '<div class="dom-section-title">ECONOMY &amp; POWER</div><div class="dom-stats">'
        + statHtml('GDP', '$' + Math.round(country.gdp).toLocaleString() + 'B')
        + statHtml('GROWTH', signed(100 * country.gdpGrowth, 1) + '%', country.gdpGrowth >= 0 ? 'dom-pos' : 'dom-neg')
        + statHtml('INFRASTRUCTURE', Math.round(country.infrastructure))
        + statHtml('LITERACY', percent(country.literacy))
        + statHtml('MILITARY', Math.round(country.military))
        + statHtml('POPULATION', Math.round(country.population) + 'M')
        + '</div>';
    html += '<div class="dom-section-title">STANDING POLICIES (your ideology\'s ideal in brackets)</div><div class="dom-stats">'
        + statHtml('AI POLICY', country.aiPolicy.toFixed(2) + ' (' + ideal.aiPolicy + ')', '', '−1 restrict … +1 accelerate')
        + statHtml('WELFARE / UBI', country.welfare.toFixed(2) + ' (' + ideal.welfare + ')')
        + statHtml('SURVEILLANCE', Math.round(country.surveillance) + ' (' + ideal.surveillance + ')')
        + statHtml('INTERNET OPENNESS', country.internetOpenness.toFixed(2) + ' (' + ideal.internetOpenness + ')')
        + '</div>';
    html += '<div class="dom-section-title">WHAT PEOPLE BELIEVE</div><table class="ldg-table"><tbody>'
        + Object.keys(country.politics).sort(function (first, second) { return country.politics[second] - country.politics[first]; })
            .map(function (ideology) { return barRowHtml('🗳️', regimeLabel(ideology), country.politics[ideology]); }).join('')
        + Object.keys(country.followers).filter(function (nonStateId) { return country.followers[nonStateId] >= 0.005; })
            .sort(function (first, second) { return country.followers[second] - country.followers[first]; })
            .map(function (nonStateId) { return barRowHtml(world.nonStateActors[nonStateId].icon, world.nonStateActors[nonStateId].name, country.followers[nonStateId]); }).join('')
        + '</tbody></table>';
    const outlook = eventOutlookForCountry(world, gameData.events, country.id).slice(0, 6);
    if (outlook.length) {
        html += '<div class="dom-section-title">WHAT THE TECHNOLOGIES HERE MAKE LIKELY THIS YEAR</div><div class="dom-stats">'
            + outlook.map(function (entry) { return statHtml(escapeHtml(entry.event.name.toUpperCase()), percent(entry.probability), entry.event.category === 'tribulation' ? 'dom-neg' : '', entry.event.desc); }).join('')
            + '</div>';
    }
    return html;
}

function warsSectionHtml() {
    if (!world.wars.length) return '';
    let html = '<div class="dom-section-title">ACTIVE CONFLICTS</div><div class="dom-stats">';
    for (const war of world.wars) {
        const joinOption = actionOptionsFor([war.id]).find(function (option) { return option.action.id === 'join_war'; });
        html += '<div class="dom-stat dom-wide dom-war"><span class="dom-k">⚔️ ' + displayName(world, war.attacker) + ' vs ' + displayName(world, war.defender) + '</span>'
            + '<span class="dom-v">morale ' + Math.round(war.attackerMorale) + ' / ' + Math.round(war.defenderMorale) + '</span></div>';
        if (joinOption) html += actionButtonHtml(joinOption, 'ldg-act-btn');
    }
    return html + '</div>';
}

function renderDomestic() {
    const element = document.getElementById('dom-body');
    if (!world) { element.innerHTML = '<p class="dom-empty">Start the simulation first.</p>'; return; }
    const actor = player();
    const actorType = playerType();
    let html = '<div class="dom-hdr"><div class="dom-flag">' + (actor.flag || actor.icon) + '</div><div><div class="dom-name">' + escapeHtml(actor.name) + '</div>';
    if (actorType === 'state') html += '<span class="regime-pill rp-' + regimeClass(actor.regime) + '">' + regimeLabel(actor.regime) + '</span>' + (actor.bloc && actor.bloc !== actor.id ? '<span class="dom-faction">Bloc of ' + displayName(world, actor.bloc) + '</span>' : '');
    if (actorType === 'corporation') html += '<span class="dom-faction">' + escapeHtml(actor.sector) + ' · home ' + displayName(world, actor.home) + '</span>';
    if (actorType === 'nsa') html += '<span class="dom-faction">' + escapeHtml(actor.goal) + '</span>';
    html += '</div></div>';
    html += powerSectionHtml() + scoreSectionHtml();
    if (actorType === 'state') html += countrySectionsHtml(actor, world.player.ideology);
    if (actorType === 'corporation') {
        const markets = Object.keys(actor.shares).filter(function (countryId) { return actor.shares[countryId] >= 0.3; })
            .map(function (countryId) { return { country: world.countries[countryId], share: actor.shares[countryId], revenue: actor.shares[countryId] / 100 * world.countries[countryId].gdp }; })
            .sort(function (first, second) { return second.revenue - first.revenue; });
        html += '<div class="dom-section-title">MARKETS — footprint $' + Math.round(corporationFootprint(world, actor)).toLocaleString() + 'B · private army ' + actor.privateArmy + '</div>'
            + '<table class="ldg-table"><thead><tr><th></th><th>COUNTRY</th><th class="ldg-num">SHARE</th><th class="ldg-num">$B</th><th>AI POLICY</th><th>STATUS</th></tr></thead><tbody>'
            + markets.map(function (market) {
                return '<tr class="ldg-clickable" onclick="showLedgerDetail(\'country\',\'' + market.country.id + '\')"><td>' + market.country.flag + '</td><td>' + market.country.name + '</td><td class="ldg-num">' + market.share.toFixed(1) + '%</td><td class="ldg-num">' + Math.round(market.revenue) + '</td><td class="ldg-num">' + market.country.aiPolicy.toFixed(2) + '</td><td class="ldg-dim">' + (actor.bannedIn[market.country.id] ? 'BANNED' : '') + '</td></tr>';
            }).join('') + '</tbody></table>';
    }
    if (actorType === 'nsa') {
        html += '<div class="dom-section-title">AGENDA — AI stance ' + actor.aiStance + ' · tradition stance ' + actor.traditionStance + ' · militancy ' + actor.militancy + '</div>';
        html += '<div class="dom-section-title">FOLLOWERS — ' + Math.round(globalFollowers(world, actor.id)).toLocaleString() + ' million worldwide</div><table class="ldg-table"><tbody>'
            + listCountries(world).filter(function (country) { return (country.followers[actor.id] || 0) >= 0.005; })
                .sort(function (first, second) { return second.followers[actor.id] * second.population - first.followers[actor.id] * first.population; })
                .map(function (country) { return barRowHtml(country.flag, country.name + (actor.bannedIn[country.id] ? ' (banned)' : ''), country.followers[actor.id]); }).join('')
            + '</tbody></table>';
    }
    html += warsSectionHtml();
    element.innerHTML = html;
}

// ═══════════════════════════════════════════
//  LEDGER BOARD
// ═══════════════════════════════════════════
let ledgerSubTab = 'countries';
let ledgerDetail = null;

function renderLedger() {
    const element = document.getElementById('ledger-body');
    element.innerHTML = '<div class="sub-tab-bar">'
        + '<button class="sub-tab" id="lst-countries" onclick="showLedgerTab(\'countries\')">COUNTRIES</button>'
        + '<button class="sub-tab" id="lst-corps" onclick="showLedgerTab(\'corps\')">CORPORATIONS</button>'
        + '<button class="sub-tab" id="lst-nonstates" onclick="showLedgerTab(\'nonstates\')">MOVEMENTS</button>'
        + '</div><div id="ldg-content" style="overflow-x:auto"></div>';
    if (ledgerDetail) renderLedgerDetail();
    else showLedgerTab(ledgerSubTab);
}

window.showLedgerTab = function (subTab) {
    ledgerSubTab = subTab;
    ledgerDetail = null;
    document.querySelectorAll('.sub-tab').forEach(function (button) { button.classList.remove('active'); });
    const button = document.getElementById('lst-' + subTab);
    if (button) button.classList.add('active');
    const element = document.getElementById('ldg-content');
    if (!element || !world) return;
    if (subTab === 'countries') {
        const rows = listCountries(world).sort(function (first, second) { return second.gdp - first.gdp; }).map(function (country) {
            const isYou = country.id === world.player.id;
            return '<tr class="' + (isYou ? 'ldg-you ' : '') + 'ldg-clickable" onclick="showLedgerDetail(\'country\',\'' + country.id + '\')">'
                + '<td>' + country.flag + '</td><td>' + country.name + (isYou ? ' <span class="ldg-you-tag">▶ YOU</span>' : '') + '</td>'
                + '<td><span class="regime-pill rp-' + regimeClass(country.regime) + '">' + regimeLabel(country.regime) + '</span></td>'
                + '<td class="ldg-num">' + Math.round(country.gdp).toLocaleString() + '</td><td class="ldg-num">' + percent(country.aiAdoption) + '</td>'
                + '<td class="ldg-num">' + (100 * country.unemployment).toFixed(1) + '%</td><td class="ldg-num">' + Math.round(country.tradition) + '</td>'
                + '<td class="ldg-num">' + Math.round(country.legitimacy) + '</td><td class="ldg-num">' + Math.round(country.unrest) + '</td>'
                + '<td class="ldg-num">' + country.aiPolicy.toFixed(2) + '</td><td class="ldg-num">' + Math.round(country.surveillance) + '</td>'
                + '<td class="ldg-dim">' + (country.bloc ? country.bloc : '—') + '</td></tr>';
        }).join('');
        element.innerHTML = '<table class="ldg-table"><thead><tr><th></th><th>NATION</th><th>REGIME</th><th>GDP $B</th><th>AI</th><th>UNEMP.</th><th>TRADITION</th><th>LEGIT.</th><th>UNREST</th><th>AI POLICY</th><th>SURVEIL.</th><th>BLOC</th></tr></thead><tbody>' + rows + '</tbody></table>';
    } else if (subTab === 'corps') {
        const rows = Object.values(world.corporations).map(function (corporation) { return { corporation: corporation, footprint: corporationFootprint(world, corporation) }; })
            .sort(function (first, second) { return second.footprint - first.footprint; }).map(function (entry) {
                const corporation = entry.corporation;
                const isYou = corporation.id === world.player.id;
                const markets = Object.keys(corporation.shares).filter(function (countryId) { return corporation.shares[countryId] >= 1 && !corporation.bannedIn[countryId]; }).length;
                return '<tr class="' + (isYou ? 'ldg-you ' : '') + 'ldg-clickable" onclick="showLedgerDetail(\'corp\',\'' + corporation.id + '\')">'
                    + '<td>' + corporation.icon + '</td><td>' + corporation.name + (isYou ? ' <span class="ldg-you-tag">▶ YOU</span>' : '') + '</td><td class="ldg-dim">' + corporation.sector + '</td>'
                    + '<td class="ldg-num">' + Math.round(entry.footprint).toLocaleString() + '</td><td class="ldg-num">' + markets + '</td><td class="ldg-num">' + corporation.techs.length + '</td>'
                    + '<td class="ldg-num">' + corporation.privateArmy + '</td><td class="ldg-dim">' + (Object.keys(corporation.bannedIn).join(' ') || '—') + '</td></tr>';
            }).join('');
        element.innerHTML = '<table class="ldg-table"><thead><tr><th></th><th>CORPORATION</th><th>SECTOR</th><th>FOOTPRINT $B</th><th>MARKETS</th><th>TECHS</th><th>ARMY</th><th>BANNED IN</th></tr></thead><tbody>' + rows + '</tbody></table>'
            + '<p class="ldg-note">Footprint = Σ market share × GDP of every country the corporation operates in.</p>';
    } else {
        const rows = Object.values(world.nonStateActors).map(function (nonStateActor) { return { nonStateActor: nonStateActor, followers: globalFollowers(world, nonStateActor.id) }; })
            .sort(function (first, second) { return second.followers - first.followers; }).map(function (entry) {
                const nonStateActor = entry.nonStateActor;
                const isYou = nonStateActor.id === world.player.id;
                const strongholds = listCountries(world).filter(function (country) { return (country.followers[nonStateActor.id] || 0) > 0.15; }).map(function (country) { return country.id; });
                return '<tr class="' + (isYou ? 'ldg-you ' : '') + 'ldg-clickable" onclick="showLedgerDetail(\'nsa\',\'' + nonStateActor.id + '\')">'
                    + '<td>' + nonStateActor.icon + '</td><td>' + nonStateActor.name + (isYou ? ' <span class="ldg-you-tag">▶ YOU</span>' : '') + '</td><td class="ldg-dim">' + nonStateActor.kind + '</td>'
                    + '<td class="ldg-num">' + Math.round(entry.followers).toLocaleString() + 'M</td><td class="ldg-dim">' + (strongholds.join(' ') || '—') + '</td>'
                    + '<td class="ldg-num">' + nonStateActor.aiStance + '</td><td class="ldg-num">' + nonStateActor.techs.length + '</td></tr>';
            }).join('');
        element.innerHTML = '<table class="ldg-table"><thead><tr><th></th><th>MOVEMENT</th><th>TYPE</th><th>FOLLOWERS</th><th>STRONGHOLDS (&gt;15%)</th><th>AI STANCE</th><th>TECHS</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
};

window.showLedgerDetail = function (detailType, detailId) {
    if (activeTab !== 'ledger') showTab('ledger');
    ledgerDetail = { type: detailType, id: detailId };
    renderLedgerDetail();
};

function renderLedgerDetail() {
    const element = document.getElementById('ldg-content');
    if (!element) return;
    const back = '<button class="ldg-back" onclick="showLedgerTab(\'' + ledgerSubTab + '\')">← BACK</button>';
    if (ledgerDetail.type === 'country') {
        const country = world.countries[ledgerDetail.id];
        const options = country.id === world.player.id
            ? listAvailableActions(world, world.player.id).filter(function (option) { return option.action.targets === 'self'; })
            : actionOptionsFor([country.id]).filter(function (option) { return option.action.targets !== 'self'; });
        const corporations = Object.values(world.corporations).filter(function (corporation) { return (corporation.shares[country.id] || 0) >= 0.5; })
            .sort(function (first, second) { return second.shares[country.id] - first.shares[country.id]; });
        element.innerHTML = back + '<div class="ldg-det-layout"><div class="ldg-det-main">'
            + '<div class="ldg-det-hdr"><span class="ldg-det-flag">' + country.flag + '</span><div><div class="ldg-det-name">' + country.name + '</div>'
            + '<span class="regime-pill rp-' + regimeClass(country.regime) + '">' + regimeLabel(country.regime) + '</span></div></div>'
            + countrySectionsHtml(country, country.regime)
            + '<div class="ldg-det-section">CORPORATIONS OPERATING HERE</div><table class="ldg-table"><tbody>'
            + corporations.map(function (corporation) { return '<tr><td>' + corporation.icon + '</td><td>' + corporation.name + (corporation.bannedIn[country.id] ? ' (banned)' : '') + '</td><td class="ldg-num">' + corporation.shares[country.id].toFixed(1) + '%</td></tr>'; }).join('')
            + '</tbody></table></div>'
            + '<div class="ldg-det-side"><div class="ldg-actions"><div class="ldg-act-hdr">ACTIONS</div><div class="ldg-act-row">'
            + options.map(function (option) { return actionButtonHtml(option, 'ldg-act-btn'); }).join('') + '</div></div></div></div>';
    } else if (ledgerDetail.type === 'corp') {
        const corporation = world.corporations[ledgerDetail.id];
        const rows = Object.keys(corporation.shares).filter(function (countryId) { return corporation.shares[countryId] >= 0.3; })
            .map(function (countryId) { return { country: world.countries[countryId], share: corporation.shares[countryId] }; })
            .sort(function (first, second) { return second.share * second.country.gdp - first.share * first.country.gdp; })
            .map(function (entry) { return '<tr><td>' + entry.country.flag + '</td><td>' + entry.country.name + '</td><td class="ldg-num">' + entry.share.toFixed(1) + '%</td><td class="ldg-num">' + Math.round(entry.share / 100 * entry.country.gdp) + '</td></tr>'; }).join('');
        element.innerHTML = back + '<div class="ldg-det-hdr"><span class="ldg-det-flag">' + corporation.icon + '</span><div><div class="ldg-det-name">' + corporation.name + '</div>'
            + '<span class="ldg-dim">' + corporation.sector + ' · home ' + displayName(world, corporation.home) + ' · ' + corporation.techs.length + ' techs</span></div></div>'
            + '<table class="ldg-table"><thead><tr><th></th><th>COUNTRY</th><th class="ldg-num">SHARE</th><th class="ldg-num">$B</th></tr></thead><tbody>' + rows + '</tbody></table>';
    } else {
        const nonStateActor = world.nonStateActors[ledgerDetail.id];
        const rows = listCountries(world).filter(function (country) { return (country.followers[nonStateActor.id] || 0) >= 0.005; })
            .sort(function (first, second) { return second.followers[nonStateActor.id] - first.followers[nonStateActor.id]; })
            .map(function (country) { return barRowHtml(country.flag, country.name, country.followers[nonStateActor.id]); }).join('');
        element.innerHTML = back + '<div class="ldg-det-hdr"><span class="ldg-det-flag">' + nonStateActor.icon + '</span><div><div class="ldg-det-name">' + nonStateActor.name + '</div>'
            + '<span class="ldg-dim">' + escapeHtml(nonStateActor.goal) + '</span></div></div><table class="ldg-table"><tbody>' + rows + '</tbody></table>';
    }
}

// ═══════════════════════════════════════════
//  ACTION LOG BOARD
// ═══════════════════════════════════════════
function renderActionLog() {
    const element = document.getElementById('actionlog-body');
    if (!world) { element.innerHTML = '<div class="empty-state">Start the simulation first.</div>'; return; }
    const kindLabels = { action: 'ACTION', event: 'EVENT', regime: 'REGIME', war: 'WAR', tech: 'TECH', diplomacy: 'DIPLOMACY', ending: 'END', info: 'INFO' };
    const earliestTurn = Math.max(1, world.turn - 5);
    let html = '';
    for (let turn = world.turn; turn >= earliestTurn; turn--) {
        const entries = world.log.filter(function (entry) {
            return entry.turn === turn && (entry.kind !== 'action' || entry.actorId === world.player.id || entry.importance >= 1 || entry.targetId === world.player.id);
        });
        if (!entries.length) continue;
        const firstEntry = entries[0];
        html += '<div class="dom-section-title">' + SEASON_NAMES[firstEntry.season || 0] + ' ' + firstEntry.year + '</div><table class="ldg-table"><tbody>';
        html += entries.map(function (entry) {
            const isYours = entry.actorId === world.player.id || entry.targetId === world.player.id;
            return '<tr class="' + (isYours ? 'ldg-you' : '') + '" title="' + escapeHtml(entry.desc || '') + '"><td class="ldg-dim">' + (kindLabels[entry.kind] || entry.kind) + '</td><td>' + escapeHtml(entry.text) + '</td></tr>';
        }).join('');
        html += '</tbody></table>';
    }
    element.innerHTML = html || '<div class="empty-state">Nothing has happened yet. End a turn.</div>';
}

// ═══════════════════════════════════════════
//  GLOBE
// ═══════════════════════════════════════════
function syncWarArcs() {
    if (!world) return;
    updateWarArcs(world.wars.map(function (war) {
        return {
            attacker: war.attacker, defender: war.defender,
            atkMorale: Math.round(war.attackerMorale), defMorale: Math.round(war.defenderMorale), isTotal: false,
            attackerFlag: world.countries[war.attacker].flag, defenderFlag: world.countries[war.defender].flag,
            attackerAllies: war.attackerSupporters, defenderAllies: war.defenderSupporters,
        };
    }));
}

window.addEventListener('keydown', function (keyboardEvent) {
    if (keyboardEvent.key === 'Escape') { stopSpeech(); if (activeTab !== 'earth') showTab('earth'); }
});

initGlobe({
    onReady: function () { showScreen('intro'); typeStory(); },
    onClick: function (countryId, rawName) {
        if (countryId || rawName) onCountryClick(countryId, rawName);
        else window.closeCountryPanel();
    },
    isInteractive: function () { return Boolean(world); },
    isTechOpen: function () { return activeTab !== 'earth'; },
    getCountryLabel: function (countryId, fallback) {
        if (!countryId) return fallback || '?';
        const country = world ? world.countries[countryId] : gameData.countries.find(function (candidate) { return candidate.id === countryId; });
        return country ? country.flag + ' ' + country.name + ' · ' + regimeLabel(country.regime) : (fallback || '?');
    },
    resolveCountry: resolveGeoName,
});
