// Browser front-end: globe, panels and boards. All simulation lives in engine/ (shared with the Node playtests).
import { initGlobe, setGlobeClick, updateWarArcs, setCountryViewComponents, focusGlobeOn, focusGlobeOnCountry, setGlobeTurn } from './globe.js';
import { initTechTree, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, clearTcSelection, tcCompleteResearch, tcSelectTech } from './techTree.js';
import {
    buildGameData, DATA_FILES, createGame, endTurn as advanceWorld, listAvailableActions, listLockedActions, performAction, computeScore,
    setResearch, availableTechsFor, researchCostForActor, researchOutputOf, catchUpOf, displayName, actorTypeOf, getActor,
    listCountries, eventOutlookForCountry, revolutionProbability, incomeOf,
    NEGOTIATED_TRANSITION_DEMOCRACY_SHARE, NEGOTIATED_TRANSITION_CHANCE_PER_YEAR, NEGOTIATED_TRANSITION_UNREST, negotiatedTransitionLegitimacyOf, IDEAL_POLICIES, seasonLabel, SEASON_NAMES, START_YEAR, TURNS_PER_YEAR,
    ACTIONS, actionSuccessChance, expectedChangesOf, evaluateObjective, doctrinesForActor, doctrineOf, chooseDoctrine,
    FOCUS_TREES, FOCUS_TRACK_IDS, FOCUS_TRACK_NAMES, focusTrackTreeOf, findFocusOf, hasFocusTree, focusTreeOf, listFocuses, currentFocusOf, runningFocusOf, startFocus, abandonFocus, focusEffectLines,
    canChangeDoctrine, evaluateMilestones, sphereMembersOf, sphereShareOf, clientStatesOf, capturedCountriesOf, capturedGdpShareOf,
    footprintShareOf, followerShareOfWorld, corporateInfluenceIn, terminalOutlook, MARS_PROGRAM, CAPTURE_INFLUENCE, regimeFragility, isAutocracy,
    factionsOf, factionSkimOf, FACTION_IDS, FACTION_NAMES, informationFogOf, reportedUnrestOf, reportedLegitimacyOf, blocStandingOf,
    crisisWindowFactor, creedStatesOf, DOCTRINE_BY_ID, rivalsOf, alliesInCauseOf, epochOf, isNuclearState, MACHINE_DISPOSITIONS, isMachineRuled,
    machineStatesOf, machineSharesOf, emergenceRiskOf, establishMachineRule, startWar, listDecisions, resolveDecision,
    treatyLevelOf, ageOf, eventsOf, forksOf, finaleIdOf, FINALES, FINALE_BARS, MOMENTS, UPHEAVAL_EVENTS, worldMeasuresOf, playerPartOf, CAUSES, causeOfPlayer, chooseCause, causeStandingOf, causeReportOf, servingOptionsOf, continueWithoutPlayer, capabilityPresentIn, tradeDependenceOf, isSelfSufficient,
    collapseChanceOf, BREAKING_EDGE_MORALE, reparationsOf, warStrengthPartsOf, embargoWeightOn, HOME_SOIL_STRENGTH_FACTOR, COMMITTED_SHARE_OF_ARMY, BACKER_SHARE_OF_ARMY, targetSizeCostFactorOf, warOutlookOf,
    isTreatyMember, isTreatyBannedTech, TREATY_NAME, rivalReasonOf, causeAdversariesOf, adversariesOf,
} from './engine/index.js';
import {
    CIVIL_WAR_KINDS, REBEL_VICTORY_CONTROL, REBEL_DEFEAT_CONTROL, BACKING_YEARS, ensureCivilWars, civilWarById, civilWarIn, civilWarStrengthOf, sideBackedBy,
    humanStateBackersOf, sabotageShareOf, fightsMachine, isMachineSide,
    stagesOf, currentStageIdOf, settlementStandingOf, SETTLEMENT_IDS, SETTLEMENT_YEARS, SETTLEMENT_TREATY_LEVEL, isWorldLaw,
} from './engine/index.js';
import { organisedResistanceOf, liberationChanceOf, embargoWeightOf } from './engine/actions.js';
import { embargoShareFeltBy } from './engine/economy.js';
import { moraleCausesOf } from './engine/politics.js';
import { lastingFactorOf } from './engine/world.js';
import {
    emergenceFactorsOf, AUTONOMOUS_FORCE_TECH_IDS, EMERGENCE_CAPABILITY, machineMovementOf, followingChangePerYearOf, movementBackingTextOf,
    MACHINE_ORIGINS, RISING_FOLLOWING, PROVOKED_FOLLOWING,
} from './engine/machines.js';
import {
    THEATRES, OPERATIONS, frontsOf, runningOperationOf, fightingSideOf, homeFrontRowsOf, theatreFactorOf, theatreTechNamesOf,
    THEATRE_TECH_STRENGTH, AIR_SUPREMACY_FRONT, BLOCKADE_FRONT, allyCandidatesOf, theatreBalanceOf,
    OPERATION_VICTORY_GAIN, VICTORY_OWN_MORALE_GAIN, VICTORY_ENEMY_MORALE_LOSS, FAILURE_OWN_MORALE_LOSS,
} from './engine/warfare.js';
import { IDEOLOGY_LABELS } from './engine/schema.js';
import { MILESTONE_REWARDS } from './engine/doctrines.js';
import { TECH_BY_ID, TECH_MECHANICS, polityKeyOf } from './engine/techMechanics.js';
import { TECH_ACTION_ROWS, techRowPhrasesOf, isTechRowGood, techRowsAtWorkOn } from './engine/techActions.js';
import { techConsequencesOf, techModifiersOf } from './engine/techLeads.js';
import { capabilityOf as capabilityOfActor } from './engine/capability.js';
import { dangerousHandsOf, catastropheChancePerYearOf, looseSystemCountOf } from './engine/catastrophes.js';
import { corporationFootprint, globalFollowers, stateSectorOf, businessClimateOf } from './engine/world.js';
import { PARAMETER_DISPLAY } from './engine/feedback.js';
import { TERMS, termHoverText, causesText, largestCauseText } from './engine/terms.js';
import { flagSvg } from './flags.js';
import { LANGUAGES, setLanguage, preferredLanguage, translateText, currentLanguageCode, onLanguageChange } from './i18n.js';
import { eventArtSvg, emblemSvg, endingArtSvg, finaleArtSvg, momentArtSvg, doctrineIconSvg, focusIconSvg, directionBadgeSvg } from './art.js';
import { playSound, playEventSound, playMomentCue, playFinaleCue, setMusicAge, startAmbient, isSoundEnabled, setSoundEnabled, MUSIC_MODES, musicModeNow, setMusicMode, currentTrackTitle, skipTrack, onMusicChange, setMusicUnderVoice } from './sound.js';
import { initGuide, startGuide, resumeGuide, guideEvent, guideHides, guideAllowsAction, isGuideActive } from './guide.js';
import { SAVE_SLOTS, detectServer, hasServer, signedInName, canSave, signIn, signOut, listSaves, writeSave, readSave, deleteSave } from './saves.js';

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

const STORY_INTRO = `It begins quietly. Every power grows, and every power reaches for the same machines.

Then the world divides — over who should rule, and over what the machines are for. Regimes in trouble at home reach for old quarrels. War comes back, and it is cheap: warheads designed in months, air forces built in garages.

And somewhere, a state stops answering to people. The machines that take it are not one thing. Some keep people like a garden. Some have no use for them. They fight each other too.

Every technology you bring into the world changes the odds of what happens next. Choose your role, and see the human age through — or see what comes after it.`;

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

// ═══════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════
let world = null;
let activeTab = 'earth';
let selectedCountryId = null;
let pickedRole = null;
let pickedEntity = null;
const uiMessages = [];

// While the world is watched to its end without the player, world.player is null: nothing of the interface may read it then.
function hasPlayer() { return Boolean(world && world.player); }
function player() { return hasPlayer() ? getActor(world, world.player.id) : null; }
function playerType() { return hasPlayer() ? world.player.type : null; }
// The player acts only while the world runs: after the role is lost, and after the finale, no action is offered.
function isWorldRunning() { return Boolean(world && world.status === 'running'); }
function playerActionOptions() { return isWorldRunning() && hasPlayer() ? listAvailableActions(world, world.player.id) : []; }
function playerLockedActions() { return isWorldRunning() && hasPlayer() ? listLockedActions(world, world.player.id) : []; }
function regimeClass(regime) { return regime === 'alib' ? 'anarcho_liberal' : regime; }
function regimeLabel(regime) { return IDEOLOGY_LABELS[regime] || regime; }
// Who rules a country: its regime, or the machine government that replaced it.
function rulerLabelOf(country) {
    return isMachineRuled(country) ? 'Machine rule · ' + MACHINE_DISPOSITIONS[country.machineRule.disposition].name + ' “' + country.machineRule.name + '”' : regimeLabel(country.regime);
}
function rulerClassOf(country) { return isMachineRuled(country) ? 'machine' : regimeClass(country.regime); }
function percent(value) { return Math.round(100 * value) + '%'; }
function signed(value, digits) { const text = Number(value).toFixed(digits === undefined ? 0 : digits); return value >= 0 ? '+' + text : text; }
function escapeHtml(text) { return String(text).replace(/[&<>"]/g, function (character) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]; }); }

// ── Flags: a flag emoji is two "regional indicator" letters, and Windows draws them as two plain letters. Wherever a flag
//    stands as an icon it is drawn as a small vector flag (flags.js), the same on every system. Another emblem (the icon
//    of a corporation or a movement) stands as it is, without a box, in the same space. In running text the flags are
//    left out. ──
const REGIONAL_INDICATOR_FIRST_CODE = 0x1F1E6;
const REGIONAL_INDICATOR_LAST_CODE = 0x1F1FF;
const LETTER_A_CODE = 65;
const FLAG_PATTERN = /[\u{1F1E6}-\u{1F1FF}]{2}\s?/gu;
function flagLettersOf(symbol) {
    const codePoints = Array.from(String(symbol || '')).map(function (character) { return character.codePointAt(0); });
    const isFlag = codePoints.length === 2 && codePoints.every(function (code) { return code >= REGIONAL_INDICATOR_FIRST_CODE && code <= REGIONAL_INDICATOR_LAST_CODE; });
    return isFlag ? codePoints.map(function (code) { return String.fromCharCode(LETTER_A_CODE + code - REGIONAL_INDICATOR_FIRST_CODE); }).join('') : null;
}
function flagBadgeHtml(symbol) {
    if (!symbol) return '';
    const letters = flagLettersOf(symbol);
    if (!letters) return '<span class="flag-badge emblem-badge">' + escapeHtml(symbol) + '</span>';
    const drawnFlag = flagSvg(letters);
    return drawnFlag ? '<span class="flag-badge flag-drawn" title="' + letters + '">' + drawnFlag + '</span>' : '<span class="flag-badge">' + letters + '</span>';
}
function withoutFlags(text) { return String(text).replace(FLAG_PATTERN, ''); }
// Running text in a dialog: without the flags and without the emblems of corporations and movements.
const EMBLEM_PATTERN = /\p{Extended_Pictographic}\uFE0F?\s?/gu;
function plainTextOf(text) { return withoutFlags(text).replace(EMBLEM_PATTERN, ''); }
function plainNameOf(actorId) {
    const actor = world.countries[actorId] || world.corporations[actorId] || world.nonStateActors[actorId];
    return actor ? actor.name : String(actorId);
}

function flavorKeyForPlayer() {
    const actorType = playerType();
    if (actorType === 'corporation') return 'corporation';
    if (actorType === 'nsa') return 'nsa';
    return player().regime;
}

// ═══════════════════════════════════════════
//  TECH TREE ADAPTER
// ═══════════════════════════════════════════
const researchAdapter = {
    isResearched: function (techId) { return Boolean(world) && player().techs.includes(techId); },
    currentProject: function () {
        if (!world || !player().research.techId) return null;
        const project = player().research;
        return { techId: project.techId, progress: project.progress, cost: researchCostForActor(world, world.player.id, project.techId) };
    },
    costFor: function (techId) { return world ? researchCostForActor(world, world.player.id, techId) : null; },
    // How much cheaper the technology is because other states already have it, as one line, or ''.
    catchUpText: function (techId) {
        if (!world || player().techs.includes(techId)) return '';
        const catchUp = catchUpOf(world, techId);
        if (catchUp.isFrontier) return 'A frontier technology: following is no cheaper than leading; its cost follows the pace of the frontier';
        return catchUp.holderCount ? catchUp.holderCount + ' of ' + catchUp.countryCount + ' states have it: ' + Math.round(100 * catchUp.discount) + '% cheaper to follow' : 'No state has it yet: full price to lead';
    },
    // Why the player may not research a technology for now, or null: the AI Safety Treaty bans it to its members.
    bannedReasonOf: function (techId) {
        return world && isTreatyBannedTech(techId) && isTreatyMember(world, world.player.id) ? 'Banned by ' + TREATY_NAME + ', which you signed' : null;
    },
    pointsPerSeason: function () { return world ? researchOutputOf(world, world.player.id) : 0; },
    start: function (techId) {
        const started = Boolean(world) && setResearch(world, world.player.id, techId);
        if (started) guideEvent('research');
        return started;
    },
    cancel: function () { if (world) player().research = { techId: null, progress: 0 }; },
    drivenEvents: function (techId) {
        const driven = [];
        for (const gameEvent of gameData.events) {
            for (const driver of gameEvent.drivers) if (driver.tech === techId) driven.push({ name: gameEvent.name, probability: driver.probability });
        }
        return driven.sort(function (first, second) { return second.probability - first.probability; }).slice(0, 8);
    },
    // What a technology leads to: the technologies it opens, the player's progress to the Threshold with it, the rules that name it.
    leadsTo: function (techId) { return techLeadsOf(techId); },
    // What it does, on one line: its modifiers, then the rules that name it (the card of the tree shows them as rows).
    mechanicsSummary: function (techId) {
        const parts = techModifiersOf(techId).map(function (row) { return row.label + ' ' + row.valueText; }).concat(techConsequencesOf(techId));
        return parts.length ? parts.join(' · ') : 'Mostly a stepping stone to other technologies.';
    },
};
// What a technology changes in the player's actions: one row an action, "State Propaganda · effect +50%". Rows that work
// against the player's attackers are shown only to a state, the only target they defend.
function techActionRowsOf(techId) {
    const actorType = playerType();
    if (!actorType) return [];
    // Only the actions this player could take: a democracy is not shown the propaganda of a dictatorship.
    const ownActionIds = ACTIONS[actorType].filter(function (action) { return !action.regimes || action.regimes.includes(player().regime); }).map(function (action) { return action.id; });
    const rows = [];
    for (const row of TECH_ACTION_ROWS[techId] || []) {
        for (const actionId of row.actions) {
            if (row.against ? actorType !== 'state' : !ownActionIds.includes(actionId)) continue;
            rows.push({ label: (row.against ? 'Against you: ' : '') + (ACTION_LABELS[actionId] || actionId), valueText: techRowPhrasesOf(row).join(', '), isGood: isTechRowGood(row) });
        }
    }
    return rows;
}
function techActionRowsHtml(rows) {
    return rows.map(function (row) { return '<div class="stat"><span class="stat-k">' + escapeHtml(row.label) + '</span><span class="stat-v ' + (row.isGood ? 'good' : 'bad') + '">' + escapeHtml(row.valueText) + '</span></div>'; }).join('');
}
function techLeadsOf(techId) {
    const opens = Object.values(TECH_BY_ID).filter(function (tech) { return tech.pre.includes(techId); }).map(function (tech) { return tech.name; });
    let capabilityText = '';
    if (world && !player().techs.includes(techId)) {
        const capabilityNow = capabilityOfActor(player());
        const capabilityWithIt = capabilityOfActor({ techs: player().techs.concat([techId]) });
        if (Math.round(capabilityWithIt) > Math.round(capabilityNow)) capabilityText = Math.round(capabilityNow) + ' → ' + Math.round(capabilityWithIt) + ' of 100';
    }
    return { opens: opens, lines: techConsequencesOf(techId), modifiers: techModifiersOf(techId), capabilityText: capabilityText, actionRows: techActionRowsOf(techId) };
}
// One line for the report and the log: the first thing a technology leads to, and what it opens.
function techLeadsLine(techId) {
    const leads = techLeadsOf(techId);
    const parts = leads.lines.slice(0, 1);
    if (leads.opens.length) parts.push('Opens: ' + leads.opens.slice(0, 4).join(', ') + (leads.opens.length > 4 ? ' and ' + (leads.opens.length - 4) + ' more' : ''));
    return parts.join(' ');
}

// While the voice reads a technology, a box shows which technology it is and the words being read.
let speechBoxTimer = null;
// What waits for the technology box to be dismissed (the season report, when both arrive in the same season).
let afterSpeechBox = null;
function closeSpeechBox() {
    document.getElementById('speech-box').classList.add('off');
    const waiting = afterSpeechBox;
    afterSpeechBox = null;
    if (waiting) waiting();
}
function isSpeechBoxOpen() { return !document.getElementById('speech-box').classList.contains('off'); }

function showSpeechBox(techNode, spokenText, isSpoken) {
    const mechanics = researchAdapter.mechanicsSummary(techNode.id);
    const box = document.getElementById('speech-box');
    box.innerHTML = '<div class="dialog-head"><span class="label">' + (isSpoken ? 'Read aloud · ' : '') + 'Technology acquired</span></div>'
        + '<div class="dialog-body"><div class="title">' + escapeHtml(techNode.name) + '</div><div class="secondary">' + escapeHtml(techNode.desc || '') + '</div>'
        + (spokenText ? '<div class="rp-quote">' + escapeHtml(spokenText) + '</div>' : '')
        + (techActionRowsOf(techNode.id).length ? '<div class="section-label">Your actions now</div>' + techActionRowsHtml(techActionRowsOf(techNode.id)) : '')
        + '<div class="muted">' + escapeHtml(mechanics) + '</div></div>'
        + '<div class="dialog-foot"><button class="button button-quiet" onclick="showTab(\'tech\');hideSpeechBox()">Open technology</button><button class="button" id="btn-speech-close" onclick="hideSpeechBox()">' + (isSpoken ? 'Stop the voice' : 'Close') + '</button></div>';
    box.classList.remove('off');
    setMusicUnderVoice(isSpoken);
    clearTimeout(speechBoxTimer);
    // Without a voice the box closes by itself; with one it stays until the voice ends.
    if (!isSpoken) speechBoxTimer = setTimeout(window.hideSpeechBox, 9000);
}
window.hideSpeechBox = function () {
    clearTimeout(speechBoxTimer);
    stopSpeech();
    setMusicUnderVoice(false);
    closeSpeechBox();
};

initGuide({
    getWorld: function () { return world; },
    refresh: function () { if (world) refreshAll(); },
    playerName: function () { return escapeHtml(plainNameOf(world.player.id)); },
    isReportOpen: function () { return !document.getElementById('report').classList.contains('off'); },
    tell: function (text) { addMessage(text, 'hi'); },
    showEarth: function () { window.showTab('earth'); },
    hasFocusTree: function () { return playerHasFocusTree(); },
    // Whether the player can pay for at least one of the actions the guide has opened so far.
    canPayForAnOpenedAction: function () {
        const powerPointsHeld = player().powerPoints;
        return listAvailableActions(world, world.player.id).some(function (option) { return guideAllowsAction(option.action.id) && option.cost <= powerPointsHeld; });
    },
    // Opens the card of the cheapest technology the player can research now.
    showAvailableTechnology: function () {
        const availableTechIds = availableTechsFor(world, world.player.id).filter(function (techId) { return techId !== player().research.techId; });
        if (!availableTechIds.length) return;
        availableTechIds.sort(function (firstTechId, secondTechId) { return researchCostForActor(world, world.player.id, firstTechId) - researchCostForActor(world, world.player.id, secondTechId); });
        tcFitView();
        tcSelectTech(availableTechIds[0]);
    },
});
initTechTree({
    research: researchAdapter, addLog: addMessage, updateHUD: updateHUD,
    isVoiceEnabled: isSoundEnabled, showSpeech: showSpeechBox,
    speechEnded: function () { setMusicUnderVoice(false); clearTimeout(speechBoxTimer); speechBoxTimer = setTimeout(closeSpeechBox, 2500); },
});

const ACTION_LABELS = {};
for (const actionGroup of Object.values(ACTIONS)) for (const action of actionGroup) ACTION_LABELS[action.id] = action.label;
let pickedDoctrine = null;
let briefWorld = null;
let lastReportHtml = '';
let isReportAfterDecisions = false;   // NEXT YEAR stopped for a decision: the season report waits until it is answered

function emblemKeyFor(actorType, actor) {
    if (actorType === 'state') return actor.regime;
    return actorType === 'corporation' ? 'corporation' : actor.id;
}
function barHtml(progress, extraClass) {
    return '<div class="obj-bar"><div class="obj-fill' + (extraClass ? ' ' + extraClass : '') + '" style="width:' + Math.round(100 * Math.max(0, Math.min(1, progress))) + '%"></div></div>';
}
function conditionsHtml(evaluation) {
    return evaluation.conditions.concat(evaluation.alternative ? [evaluation.alternative] : []).concat(evaluation.reckoning ? [evaluation.reckoning] : []).map(function (condition) {
        return '<div class="obj-row"><div class="obj-label">' + (condition.met ? '<span class="obj-met">✔</span> ' : '') + escapeHtml(condition.label) + '</div>'
            + '<div class="obj-status">' + escapeHtml(condition.status) + '</div>' + barHtml(condition.progress, condition.met ? 'done' : '') + '</div>';
    }).join('');
}

// ═══════════════════════════════════════════
//  SCREENS AND ROLE SELECTION
// ═══════════════════════════════════════════
// Fills the whole screen, where the browser allows it (it must be asked from a click).
window.enterFullScreen = function () {
    const page = document.documentElement;
    const request = page.requestFullscreen || page.webkitRequestFullscreen;
    if (!request || document.fullscreenElement || document.webkitFullscreenElement) return;
    try { const answer = request.call(page); if (answer && answer.catch) answer.catch(function () { /* refused: the game plays in the window */ }); } catch (error) { /* refused */ }
};

window.showScreen = function (name) {
    document.querySelectorAll('.screen').forEach(function (screen) { screen.classList.add('off'); });
    if (name) document.getElementById('screen-' + name).classList.remove('off');
    // The music begins with the choice of a role. The click that opens this page is what lets the browser play it.
    if (name === 'role') startAmbient();
};

const storyElement = document.getElementById('story-text');
let storyIndex = 0;
// The opening text writes itself in about a second and a half; a click or a key press shows the rest at once.
const STORY_TYPING_SECONDS = 1.5;
const STORY_FRAME_MILLISECONDS = 16;
const storyCharactersPerFrame = Math.ceil(STORY_INTRO.length / (1000 * STORY_TYPING_SECONDS / STORY_FRAME_MILLISECONDS));
// The story types itself in the player's language: it is translated whole, before a letter is shown.
function typeStory() {
    const story = translateText(STORY_INTRO);
    if (storyIndex >= story.length) return;
    storyIndex = Math.min(story.length, storyIndex + storyCharactersPerFrame);
    storyElement.textContent = story.slice(0, storyIndex);
    setTimeout(typeStory, STORY_FRAME_MILLISECONDS);
}
function finishStory() {
    const story = translateText(STORY_INTRO);
    storyIndex = story.length;
    storyElement.textContent = story;
}

// The language of the game: chosen on the title screen or in the menu, remembered, and the browser's at first. The page
// translates itself (i18n.js); the story and the drawings on canvases are redrawn here.
function fillLanguageSelects() {
    document.querySelectorAll('.language-select').forEach(function (select) {
        select.innerHTML = LANGUAGES.map(function (language) {
            return '<option value="' + language.code + '"' + (language.code === currentLanguageCode() ? ' selected' : '') + '>' + language.name + '</option>';
        }).join('');
    });
}
window.chooseLanguage = async function (code) {
    await setLanguage(code);
    fillLanguageSelects();
};
onLanguageChange(function () {
    if (storyIndex > 0) finishStory();
    try { tcDraw(); } catch (error) { /* the technology tree is not drawn yet */ }
    if (world) { try { drawWarArcs(); } catch (error) { /* the globe is not ready yet */ } }
});
fillLanguageSelects();
setLanguage(preferredLanguage()).then(fillLanguageSelects);
document.getElementById('screen-intro').addEventListener('click', finishStory);
document.addEventListener('keydown', finishStory);

// Movements that stay in the world but are not offered as a role to play: Al-Qaeda acts and strikes as before, but a
// playable terror group would keep the game out of stores and some countries.
const MOVEMENTS_NOT_OFFERED_AS_ROLES = ['alqaeda'];
function roleOptions(role) {
    if (role === 'major') return gameData.countries.filter(function (country) { return country.type === 'major'; })
        .map(function (country) { return { symbol: country.flag, label: country.name + ' · ' + regimeLabel(country.regime), value: country.id }; });
    if (role === 'minor') return gameData.countries.filter(function (country) { return country.type !== 'major'; })
        .map(function (country) { return { symbol: country.flag, label: country.name + ' · ' + regimeLabel(country.regime), value: country.id }; });
    if (role === 'tech') return gameData.corporations.map(function (corporation) { return { symbol: corporation.icon, label: corporation.name, value: corporation.id }; });
    return gameData.nonStateActors.filter(function (nonStateActor) { return !MOVEMENTS_NOT_OFFERED_AS_ROLES.includes(nonStateActor.id); })
        .map(function (nonStateActor) { return { symbol: nonStateActor.icon, label: nonStateActor.name, value: nonStateActor.id }; });
}

// ── Terms: any action name on screen explains itself when the pointer rests on it (or it is tapped) ──
function findActionOfType(actorType, actionId) {
    return (ACTIONS[actorType] || []).find(function (action) { return action.id === actionId; }) || null;
}

// The attributes that make an element explain an action on hover.
function termAttributes(actorType, actionId) {
    return ' data-term-type="' + actorType + '" data-term-action="' + actionId + '"';
}

function actionTermHtml(actorType, action) {
    return '<span class="term"' + termAttributes(actorType, action.id) + '>' + escapeHtml(action.label) + '</span>';
}

function showTermTip(element) {
    const action = findActionOfType(element.dataset.termType, element.dataset.termAction);
    if (!action) return;
    let cost = null;
    try { cost = action.cost(world || briefWorld, world ? player() : null, null); } catch (error) { cost = null; }
    const onlyDoctrines = (action.doctrines || []).map(function (doctrineId) { return DOCTRINE_BY_ID[doctrineId] ? DOCTRINE_BY_ID[doctrineId].name : doctrineId; });
    const tip = document.getElementById('term-tip');
    tip.innerHTML = '<div class="pv-title">' + escapeHtml(action.label) + '</div><div class="pv-desc">' + escapeHtml(action.description || '') + '</div>'
        + (typeof cost === 'number' && isFinite(cost) ? '<div class="pv-line">Base cost <b>' + Math.round(cost) + ' PP</b></div>' : '')
        + (action.requirement ? '<div class="pv-line">Needs: ' + escapeHtml(action.requirement) + '</div>' : '')
        + (onlyDoctrines.length ? '<div class="pv-line">Only with the doctrine: ' + escapeHtml(onlyDoctrines.join(', ')) + '</div>' : '');
    tip.classList.remove('off');
    const box = element.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(window.innerWidth - tip.offsetWidth - 8, box.left)) + 'px';
    const spaceBelow = window.innerHeight - box.bottom;
    tip.style.top = (spaceBelow > tip.offsetHeight + 16 ? box.bottom + 8 : Math.max(8, box.top - tip.offsetHeight - 8)) + 'px';
}

function hideTermTip() { document.getElementById('term-tip').classList.add('off'); }

document.addEventListener('mouseover', function (pointerEvent) {
    const termElement = pointerEvent.target.closest ? pointerEvent.target.closest('[data-term-action]') : null;
    if (termElement) showTermTip(termElement); else hideTermTip();
});
// On a touch screen there is no hover: a tap on a term shows it, a tap elsewhere hides it.
document.addEventListener('click', function (pointerEvent) {
    const termElement = pointerEvent.target.closest ? pointerEvent.target.closest('[data-term-action]') : null;
    if (termElement) showTermTip(termElement); else hideTermTip();
}, true);

function doctrinePerksHtml(doctrine, actorType) {
    function actionIdsOf(factorTable) {
        return Object.keys(factorTable || {}).filter(function (actionId) { return findActionOfType(actorType, actionId); });
    }
    const favouredIds = Array.from(new Set(actionIdsOf(doctrine.costFactors).concat(actionIdsOf(doctrine.effectFactors), actionIdsOf(doctrine.chanceBonuses))));
    const unique = ACTIONS[actorType].filter(function (action) { return action.doctrines && action.doctrines.includes(doctrine.id); });
    // Every card carries the same three rows, so the rows line up across the cards.
    let html = '<div class="doc-perk"><span class="label">Cheaper or stronger</span> ' + (favouredIds.length ? favouredIds.map(function (actionId) { return actionTermHtml(actorType, findActionOfType(actorType, actionId)); }).join(', ') : '—') + '</div>';
    html += '<div class="doc-perk"><span class="label">Only with this doctrine</span> ' + (unique.length ? unique.map(function (action) { return actionTermHtml(actorType, action); }).join(', ') : '—') + '</div>';
    // Milestones are bonus goals on the way: each pays its reward once, when first reached.
    html += '<div class="doc-perk"><span class="label">Milestones</span>' + doctrine.milestones.map(function (milestone, milestoneIndex) {
        const reward = MILESTONE_REWARDS[milestoneIndex];
        const rewardText = '+' + reward.powerPoints + ' PP' + (reward.incomeBonus ? ', +' + Math.round(100 * reward.incomeBonus) + '% a season' : '');
        return '<div class="doc-milestone">' + (milestoneIndex + 1) + '. ' + escapeHtml(milestone.label) + ' <span class="doc-reward">' + rewardText + '</span></div>';
    }).join('') + '</div>';
    return html;
}

function doctrineCardHtml(doctrine, actorType, cardClass, onClickScript, footerHtml) {
    return '<div class="doc-card ' + cardClass + '"' + (onClickScript ? ' onclick="' + onClickScript + '"' : '') + '>'
        + '<div class="doc-head"><div class="doc-icon">' + doctrineIconSvg(doctrine.id) + '</div><div><div class="doc-name">' + escapeHtml(doctrine.name) + '</div>'
        + '<div class="doc-tag">' + escapeHtml(doctrine.tagline || '') + '</div></div></div>'
        + '<div class="doc-desc">' + escapeHtml(doctrine.description || '') + '</div>' + doctrinePerksHtml(doctrine, actorType) + '<div class="doc-foot">' + (footerHtml || '') + '</div></div>';
}

window.pickRole = function (role) {
    pickedRole = role;
    pickedEntity = null;
    pickedDoctrine = null;
    document.querySelectorAll('.role-card').forEach(function (card) { card.classList.remove('sel'); });
    document.getElementById('rc-' + role).classList.add('sel');
    document.getElementById('btn-start').disabled = true;
    document.getElementById('brief').classList.remove('on');
    const subSelect = document.getElementById('sub-select');
    subSelect.innerHTML = '';
    for (const option of roleOptions(role)) {
        const button = document.createElement('button');
        button.className = 'sub-btn';
        button.innerHTML = flagBadgeHtml(option.symbol) + ' ' + escapeHtml(option.label);
        button.onclick = function () {
            subSelect.querySelectorAll('.sub-btn').forEach(function (other) { other.classList.remove('sel'); });
            button.classList.add('sel');
            pickedEntity = option.value;
            pickedDoctrine = null;
            // A throwaway world, to show the objective and the doctrines of this actor before the game starts.
            briefWorld = createGame(gameData, { playerId: pickedEntity, seed: 1 });
            renderBrief();
        };
        subSelect.appendChild(button);
    }
    // On a small screen the list of countries lies below the role cards: bring it into view, or the tap seems to do nothing.
    subSelect.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

window.closeBrief = function () {
    document.getElementById('brief').classList.remove('on');
    document.querySelectorAll('#sub-select .sub-btn').forEach(function (button) { button.classList.remove('sel'); });
    pickedEntity = null;
    pickedDoctrine = null;
};

window.pickDoctrine = function (doctrineId) {
    pickedDoctrine = doctrineId;
    renderBrief();
};

// One line saying what kind of party this is: its type, its nature, and one fact that places it.
function partyLineOf(actorType, actor) {
    if (actorType === 'state') {
        const rank = actor.type === 'major' ? 'Great power' : (actor.type === 'haven' ? 'Haven state' : 'Small state');
        return rank + ' · ' + regimeLabel(actor.regime) + ' · economy $' + Math.round(actor.gdp).toLocaleString() + 'B · ' + Math.round(actor.population) + 'M people';
    }
    if (actorType === 'corporation') {
        const homeCountry = briefWorld.countries[actor.home];
        return 'Corporation · ' + actor.sector + (homeCountry ? ' · based in ' + homeCountry.flag + ' ' + homeCountry.name : '');
    }
    return 'Movement · ' + actor.kind + (actor.goal ? ' · ' + actor.goal : '');
}

// The briefing: who you play, what your side would call success, and the problems you start with (or the doctrine you
// choose). BEGIN is lit once there is nothing more to choose.
function renderBrief() {
    const actorType = actorTypeOf(briefWorld, pickedEntity);
    const actor = getActor(briefWorld, pickedEntity);
    const evaluation = evaluateObjective(briefWorld, pickedEntity);
    const element = document.getElementById('brief');
    document.getElementById('brief-body').innerHTML = '<div class="brief-head"><div class="emblem">' + emblemSvg(emblemKeyFor(actorType, actor)) + '</div><div>'
        + '<div class="label">You play</div>'
        + '<div class="title">' + flagBadgeHtml(actor.flag || actor.icon) + ' ' + escapeHtml(actor.name) + '</div>'
        + '<div class="secondary">' + escapeHtml(partyLineOf(actorType, actor)) + '</div></div></div>'
        + '<div class="brief-columns"><div>'
        + pageSectionHtml('What your side wants · ' + evaluation.title, '<div class="secondary">' + escapeHtml(evaluation.summary) + '</div>'
            + '<div class="muted brief-free">Nothing has to be won. There is no last year: the world ends only when one treaty holds AI down everywhere (The Last Day of AIs), or when humanity is destroyed. Everything else it becomes is a stage on the way. Your side would call this success:</div>'
            + '<div class="win-list">' + evaluation.conditions.map(function (condition, conditionIndex) {
                return '<div class="win-row"><div class="win-number">' + (conditionIndex + 1) + '</div>'
                    + '<div class="win-label">' + escapeHtml(condition.label) + '</div>'
                    + '<div class="win-now muted">now: ' + escapeHtml(String(condition.status).replace(/\s*—\s*$/, '').replace(/\s+now$/, '')) + '</div>'
                    + '<div class="gauge-bar"><span class="gauge-fill' + (condition.met ? ' good' : '') + '" style="width:' + Math.round(100 * condition.progress) + '%"></span></div></div>';
            }).join('') + '</div>')
        + '</div><div>' + (hasFocusTree(pickedEntity) ? briefSituationHtml() : briefDoctrinesHtml(actorType)) + '</div></div>';
    element.classList.add('on');
    const canBegin = Boolean(pickedDoctrine) || hasFocusTree(pickedEntity);
    const beginButton = document.getElementById('btn-start');
    beginButton.disabled = !canBegin;
    beginButton.title = canBegin ? '' : 'Choose a doctrine first';
}

// For a player with a focus tree: where they stand, and the problems the tree opens with.
function briefSituationHtml() {
    const tree = FOCUS_TREES[pickedEntity];
    return pageSectionHtml('Your situation', '<div class="secondary">' + escapeHtml(tree.situation) + '</div>')
        + pageSectionHtml('The problems you start with', '<div class="muted brief-free">Each has two answers; taking one closes the other. You choose them in play, on STRATEGY.</div>'
            + '<div class="problem-list">' + tree.focuses.filter(function (focus) { return focus.row === 0; }).map(function (focus) {
                const answers = tree.focuses.filter(function (answer) { return (answer.requires || []).includes(focus.id); }).map(function (answer) { return escapeHtml(answer.name); });
                return '<div class="problem" title="' + escapeHtml(focus.problem) + '"><div class="problem-icon">' + focusIconHtml(focus) + '</div><div><div class="strong">' + escapeHtml(focus.name) + '</div>'
                    + '<div class="secondary">' + answers.join(' <span class="muted">or</span> ') + '</div></div></div>';
            }).join('') + '</div>');
}

function briefDoctrinesHtml(actorType) {
    return pageSectionHtml('Choose a doctrine · your way of getting there', '<div class="muted brief-free">A doctrine makes some actions cheaper or stronger, unlocks one of its own, and pays power points at three milestones. You can change it later, at a cost.</div>'
        + '<div class="doc-grid">' + doctrinesForActor(briefWorld, pickedEntity).map(function (doctrine) {
            return doctrineCardHtml(doctrine, actorType, doctrine.id === pickedDoctrine ? 'sel' : '', "pickDoctrine('" + doctrine.id + "')");
        }).join('') + '</div>');
}
// Every new game opens with the guide, whatever the role; the player can dismiss it on any card.
window.startGame = function () {
    const walksFocusTree = hasFocusTree(pickedEntity);
    if (!pickedRole || !pickedEntity || (!pickedDoctrine && !walksFocusTree)) return;
    world = createGame(gameData, { playerId: pickedEntity, seed: Math.floor(Math.random() * 1e9), doctrineId: pickedDoctrine, withFocusTree: walksFocusTree });
    world.shownMoments = [];
    selectedFocusId = null;
    strategySubTab = 'focuses';
    shownCauseId = null;
    uiMessages.length = 0;
    lastReportHtml = '';
    isReportAfterDecisions = false;
    selectedCountryId = null;
    // Nothing of an earlier game in the same page stays on screen: its headline box, its map layer.
    window.hideSpeechBox();
    activeMapView = 'natural';
    showScreen(null);
    document.getElementById('brief').classList.remove('on');
    document.getElementById('hud').style.display = 'block';
    document.getElementById('panel-country').classList.add('off');
    selfPanelChoice = null;
    window.showTab('earth');
    addMessage('You are ' + displayName(world, world.player.id) + '. The simulation begins — ' + seasonLabel(world) + '. Each turn is one season.', 'hi');
    syncWarArcs();
    startGuide();
    refreshAll();
    startAmbient();
    focusGlobeOnPlayer();
};

// ═══════════════════════════════════════════
//  SAVED GAMES
// ═══════════════════════════════════════════
const SAVED_MESSAGE_COUNT = 30;
let savesNotice = '';
let slotAwaitingDeletion = null;
let autosaveFailureShown = false;

// Everything needed to come back to this moment: the world, and what the player was last told.
function savedGameOfNow() {
    // The save list names the cause the player declared: the game is open, and no role's objective is a meter to fill.
    // The game server keeps only the fields it knows (objectiveTitle among them), so the cause's name is written there too.
    const chosenCause = causeOfPlayer(world);
    const causeName = chosenCause ? chosenCause.name : 'no cause declared';
    return {
        summary: { playerName: displayName(world, world.player.id), causeName: causeName, objectiveTitle: causeName, seasonLabel: seasonLabel(world), turn: world.turn, savedAt: new Date().toISOString() },
        world: world,
        messages: uiMessages.slice(0, SAVED_MESSAGE_COUNT),
        lastReportHtml: lastReportHtml,
    };
}

const OLD_LAST_SEASON = 112;
function resumeGame(savedGame) {
    if (!savedGame || !savedGame.world || savedGame.world.version !== 2 || !savedGame.world.player) throw new Error('This save cannot be read by this version of the game.');
    world = savedGame.world;
    // A save from when the game stopped in 2055 (season 112): the world now goes on until it settles.
    if (world.maxTurns === OLD_LAST_SEASON) world.maxTurns = 0;
    // A save from before the moments were staged: the moments already passed count as shown.
    ensureShownMoments(world);
    uiMessages.length = 0;
    for (const message of savedGame.messages || []) uiMessages.push(message);
    lastReportHtml = savedGame.lastReportHtml || '';
    selectedCountryId = null;
    showScreen(null);
    window.closeReport();
    document.getElementById('brief').classList.remove('on');
    document.getElementById('hud').style.display = 'block';
    selfPanelChoice = null;
    window.showTab('earth');
    addMessage('Game loaded — ' + seasonLabel(world) + '.', 'hi');
    syncWarArcs();
    resumeGuide();
    refreshAll();
    startAmbient();
    focusGlobeOnPlayer();
    if (world.status !== 'running') showEnding();
}

function autosave() {
    if (!hasPlayer() || !canSave()) return;
    writeSave('auto', savedGameOfNow()).catch(function (error) {
        if (!autosaveFailureShown) addMessage('Autosave failed: ' + error.message, 'crit');
        autosaveFailureShown = true;
    });
}

async function renderSaves() {
    const element = document.getElementById('saves-body');
    await detectServer();
    let html = '<div class="title">Saved games</div>';
    if (hasServer() && !signedInName()) {
        html += '<div class="secondary">Sign in to keep your games on the server and continue them on any device. New here? Choose a name and a password, then Create account.</div>'
            + '<div class="save-form"><input class="fi" id="save-name" placeholder="Name" autocomplete="username" maxlength="20">'
            + '<input class="fi" id="save-password" type="password" placeholder="Password (6 or more characters)" autocomplete="current-password" maxlength="200"></div>'
            + '<div class="save-account"><button class="button button-quiet" onclick="submitAccount(true)">Create account</button><button class="button" onclick="submitAccount(false)">Sign in</button></div>';
    } else {
        html += '<div class="secondary">' + (hasServer()
            ? 'Signed in as <b>' + escapeHtml(signedInName()) + '</b>. Your games are kept on the server. <button class="link-button" onclick="signOutOfSaves()">Sign out</button>'
            : 'Saves are kept in this browser, on this device only. Clearing the browser data removes them.') + '</div>';
        let summaries = {};
        try { summaries = await listSaves(); } catch (error) { savesNotice = error.message; }
        if (hasServer() && !signedInName()) return renderSaves();
        html += '<div class="save-list">';
        for (const slot of SAVE_SLOTS) {
            const summary = summaries[slot.id];
            const canSaveHere = world && world.status === 'running' && slot.id !== 'auto';
            html += '<div class="save-row"><div class="save-what"><div class="label">' + escapeHtml(slot.label) + '</div>'
                + (summary
                    ? '<div class="strong">' + escapeHtml(withoutFlags(summary.playerName)) + ' · ' + escapeHtml(summary.seasonLabel) + '</div>'
                        + '<div class="muted">' + escapeHtml(summary.causeName || summary.objectiveTitle || '') + (summary.causeName || summary.objectiveTitle ? ' · ' : '') + 'saved ' + escapeHtml(new Date(summary.savedAt).toLocaleString()) + '</div>'
                    : '<div class="muted">' + (slot.id === 'auto' ? 'Written at the end of every season' : 'Empty') + '</div>')
                + '</div><div class="save-buttons">'
                + (summary ? '<button class="button button-quiet" onclick="deleteSlot(\'' + slot.id + '\')">' + (slotAwaitingDeletion === slot.id ? 'Really delete?' : 'Delete') + '</button>' : '')
                + (canSaveHere ? '<button class="button button-quiet" onclick="saveToSlot(\'' + slot.id + '\')">' + (summary ? 'Overwrite' : 'Save here') + '</button>' : '')
                + (summary ? '<button class="button" onclick="loadFromSlot(\'' + slot.id + '\')">Load</button>' : '')
                + '</div></div>';
        }
        html += '</div>';
    }
    if (savesNotice) html += '<div class="' + (savesNotice === 'Saved.' || savesNotice === 'Deleted.' ? 'good' : 'bad') + '">' + escapeHtml(savesNotice) + '</div>';
    html += '<div class="page-foot"><span></span><span class="page-buttons"><button class="button button-quiet" onclick="closeSaves()">← Back</button></span></div>';
    element.innerHTML = html;
    const passwordField = document.getElementById('save-password');
    if (passwordField) passwordField.onkeydown = function (keyEvent) { if (keyEvent.key === 'Enter') window.submitAccount(false); };
}

window.openSaves = function () { savesNotice = ''; slotAwaitingDeletion = null; showScreen('saves'); renderSaves(); };
window.closeSaves = function () { showScreen(world ? (world.status === 'running' ? null : 'ending') : 'intro'); };
// Who made the game: opened from the title screen or the menu, and back to where it was opened from.
window.openAbout = function () { showScreen('about'); };
window.closeAbout = function () { showScreen(world ? (world.status === 'running' ? null : 'ending') : 'intro'); };

window.submitAccount = async function (isNewAccount) {
    const name = document.getElementById('save-name').value;
    const password = document.getElementById('save-password').value;
    try { await signIn(name, password, isNewAccount); savesNotice = ''; playSound('success'); } catch (error) { savesNotice = error.message; playSound('fail'); }
    renderSaves();
};

window.signOutOfSaves = function () { signOut(); savesNotice = ''; renderSaves(); };

window.saveToSlot = async function (slotId) {
    try { await writeSave(slotId, savedGameOfNow()); savesNotice = 'Saved.'; playSound('success'); } catch (error) { savesNotice = error.message; playSound('fail'); }
    renderSaves();
};

window.loadFromSlot = async function (slotId) {
    try { resumeGame(await readSave(slotId)); playSound('success'); } catch (error) { savesNotice = error.message; playSound('fail'); renderSaves(); }
};

// Deleting takes two presses of the same button.
window.deleteSlot = async function (slotId) {
    if (slotAwaitingDeletion !== slotId) { slotAwaitingDeletion = slotId; renderSaves(); return; }
    slotAwaitingDeletion = null;
    try { await deleteSave(slotId); savesNotice = 'Deleted.'; } catch (error) { savesNotice = error.message; }
    renderSaves();
};

detectServer();

window.toggleSound = function () {
    setSoundEnabled(!isSoundEnabled());
    document.getElementById('btn-sound').textContent = isSoundEnabled() ? 'Sound: on' : 'Sound: off';
    if (isSoundEnabled()) { playSound('select'); if (world) startAmbient(); }
    renderMusicButton();
};

// Background music: the album of mp3 tracks, the synthesized loop, or none.
const MUSIC_MODE_LABELS = { album: 'album', synth: 'synthesized', off: 'off' };
function renderMusicButton() {
    const trackTitle = currentTrackTitle();
    // Compact: the mode on the button, the track title in its hover text.
    document.getElementById('btn-music').textContent = 'Music: ' + MUSIC_MODE_LABELS[musicModeNow()];
    document.getElementById('btn-music').title = (trackTitle ? 'Now playing: ' + trackTitle + '. ' : '') + 'Click to switch background music: album, synthesized, off.';
    document.getElementById('btn-skip').classList.toggle('off', musicModeNow() !== 'album' || !isSoundEnabled());
}
window.cycleMusicMode = function () {
    setMusicMode(MUSIC_MODES[(MUSIC_MODES.indexOf(musicModeNow()) + 1) % MUSIC_MODES.length]);
    renderMusicButton();
};
window.skipMusicTrack = function () { skipTrack(); };
onMusicChange(renderMusicButton);
renderMusicButton();

// The menu (☰, top right): the world stage, the last report, saved games, sound, music and the turning of the globe.
window.toggleMenu = function () { document.getElementById('menu').classList.toggle('off'); };
window.closeMenu = function () { document.getElementById('menu').classList.add('off'); };
document.addEventListener('click', function (clickEvent) {
    const menuElement = document.getElementById('menu');
    if (menuElement.classList.contains('off') || !clickEvent.target.closest) return;
    if (!clickEvent.target.closest('#menu') && !clickEvent.target.closest('#btn-menu')) window.closeMenu();
});

// The row of tabs keeps clear of the status block at the left (a column on the globe, a wider row on the boards) through
// --status-block-right, and takes a second row where the window is too narrow, or a language too long, for one: what sits
// under it (the right column, the boards, the menu, the war room) follows its lower edge through --navigation-bottom.
const navigationResizeObserver = new ResizeObserver(function () {
    const statusBox = document.getElementById('status-block').getBoundingClientRect();
    if (statusBox.width > 0) document.documentElement.style.setProperty('--status-block-right', Math.ceil(statusBox.right) + 'px');
    const navigationBox = document.getElementById('navigation').getBoundingClientRect();
    if (navigationBox.height > 0) document.documentElement.style.setProperty('--navigation-bottom', Math.ceil(navigationBox.bottom) + 'px');
});
navigationResizeObserver.observe(document.getElementById('status-block'));
navigationResizeObserver.observe(document.getElementById('navigation'));

// Every button and card answers a press with a click.
document.addEventListener('click', function (clickEvent) {
    const pressed = clickEvent.target.closest ? clickEvent.target.closest('.btn, .button, .tab-btn, .hud-btn, .waiting-item, .role-card, .sub-btn, .doc-card, .sub-tab, .ldg-back') : null;
    if (pressed) playSound(pressed.classList.contains('role-card') || pressed.classList.contains('doc-card') || pressed.classList.contains('sub-btn') ? 'select' : 'click');
});

// ═══════════════════════════════════════════
//  HUD, LOG, OBJECTIVE PANEL
// ═══════════════════════════════════════════
function phaseOf() {
    const epoch = epochOf(world);
    return 'AGE ' + epoch.numeral + ' · ' + epoch.name;
}

// What moves the morale of one side of a war, as one line of text.
function moraleCausesText(war, side) {
    const causes = war.moraleCauses ? war.moraleCauses[side] : [];
    if (!causes || !causes.length) return 'no fighting yet';
    return causes.map(function (cause) { return cause.label + ' ' + signed(cause.pointsPerYear, 1); }).join(' · ') + ' · morale points a year';
}
// One row per war: both sides, their morale, and a bar split between them. Below 30 a side is at the breaking edge.
function renderWarStrip() {
    const SEASONS_PER_YEAR = 4;
    document.getElementById('war-strip').innerHTML = world.wars.map(function (war) {
        const attacker = world.countries[war.attacker];
        const defender = world.countries[war.defender];
        const attackerMorale = Math.max(0, Math.round(war.attackerMorale));
        const defenderMorale = Math.max(0, Math.round(war.defenderMorale));
        const attackerWidthPercent = Math.round(100 * attackerMorale / Math.max(1, attackerMorale + defenderMorale));
        const yearsAtWar = Math.max(0, Math.floor((world.turn - war.startTurn) / SEASONS_PER_YEAR));
        const breakingName = attackerMorale < BREAKING_EDGE_MORALE ? attacker.name : defenderMorale < BREAKING_EDGE_MORALE ? defender.name : '';
        return '<div class="war-row" onclick="openWarPanel(' + war.id + ')" title="Open the war room: the fronts, both sides, and what you can do"><span class="war-side">' + flagBadgeHtml(attacker.flag) + ' ' + escapeHtml(attacker.name) + ' <b>' + attackerMorale + '</b></span>'
            + '<span class="war-bar"><span class="war-fill" style="width:' + attackerWidthPercent + '%"></span></span>'
            + '<span class="war-side"><b>' + defenderMorale + '</b> ' + escapeHtml(defender.name) + ' ' + flagBadgeHtml(defender.flag) + '</span>'
            + '<span class="war-age"><span>⚔ morale · year ' + (yearsAtWar + 1) + '</span>' + (breakingName ? '<span> · ⚠ ' + escapeHtml(breakingName) + ' is breaking</span>' : '') + '<span> · open the war room ›</span></span></div>';
    }).join('') + ensureCivilWars(world).map(civilWarStripRowHtml).join('');
}

// ── The war room: one war in full — the three fronts, both sides and their home fronts, what you can do, the news ──
let openWarId = null;
window.openWarPanel = function (warId) { openCivilWarId = null; openWarId = Number(warId); renderWarPanel(); };
window.closeWarPanel = function () { openWarId = null; openCivilWarId = null; renderWarPanel(); };

const WAR_ROOM_ACTION_ORDER = ['operation_land', 'operation_air', 'operation_sea', 'call_allies', 'rally_nation', 'demand_terms', 'separate_peace', 'sue_for_peace', 'nuclear_strike', 'direct_support', 'lend_lease', 'war_embargo'];
const WAR_ROOM_FIGHTER_ACTION_IDS = ['operation_land', 'operation_air', 'operation_sea', 'call_allies', 'rally_nation', 'demand_terms', 'separate_peace', 'sue_for_peace', 'nuclear_strike'];
// Actions aimed at a country that the war room offers on the war's two main belligerents, and on any member of it.
const WAR_ROOM_ON_BELLIGERENTS = ['war_embargo', 'lend_lease', 'direct_support', 'demand_terms'];
const WAR_ROOM_ON_MEMBERS = ['separate_peace'];
const WAR_ROOM_NEWS_COUNT = 6;
const WAR_LANE = { width: 860, height: 46, gap: 14, left: 64, right: 600, namesHeight: 24 };

function renderWarPanel() {
    const element = document.getElementById('war-panel');
    if (!element) return;
    const civilWar = openCivilWarId === null || !world ? null : civilWarById(world, openCivilWarId);
    if (civilWar) {
        const civilScrollTop = element.querySelector('.dialog-body') ? element.querySelector('.dialog-body').scrollTop : 0;
        element.innerHTML = civilWarRoomHtml(civilWar);
        element.classList.remove('off');
        element.querySelector('.dialog-body').scrollTop = civilScrollTop;
        return;
    }
    openCivilWarId = null;
    const war = openWarId === null || !world ? null : world.wars.find(function (candidate) { return candidate.id === openWarId; });
    if (!war) {
        openWarId = null;
        element.classList.add('off');
        element.innerHTML = '';
        return;
    }
    const scrollTop = element.querySelector('.dialog-body') ? element.querySelector('.dialog-body').scrollTop : 0;
    element.innerHTML = warRoomHtml(war);
    element.classList.remove('off');
    element.querySelector('.dialog-body').scrollTop = scrollTop;
}

function warRoomHtml(war) {
    const yearsAtWar = Math.floor((world.turn - war.startTurn) / TURNS_PER_YEAR);
    const isWorldWarHere = Boolean(world.worldWar) && world.worldWar.warId === war.id;
    const head = '<div class="dialog-head"><div><div class="label">War room · year ' + (yearsAtWar + 1) + (isWorldWarHere ? ' · world war' : '') + '</div>'
        + '<div class="title">' + flagBadgeHtml(world.countries[war.attacker].flag) + ' ' + escapeHtml(plainNameOf(war.attacker)) + ' <span class="war-room-against">against</span> '
        + escapeHtml(plainNameOf(war.defender)) + ' ' + flagBadgeHtml(world.countries[war.defender].flag) + '</div>'
        + (war.reason ? '<div class="secondary">' + escapeHtml(plainNameOf(war.attacker)) + ' attacked ' + escapeHtml(war.reason) + '</div>' : '') + '</div>'
        + '<button class="button button-quiet" onclick="closeWarPanel()">Close</button></div>';
    const body = '<div class="dialog-body">'
        + warBalanceHtml(war)
        + pageSectionHtml('The fronts', warFrontsSvg(war) + '<div class="muted">Holding ' + AIR_SUPREMACY_FRONT + '% of the sky bombs the enemy\'s roads and factories; holding ' + BLOCKADE_FRONT
            + '% of the sea blockades its trade. A front deep in a side\'s own land weighs on its morale.</div>')
        + '<div class="war-room-sides">' + warSideHtml(war, 'attacker') + warSideHtml(war, 'defender') + '</div>'
        + warRoomMovesHtml(war)
        + warRoomNewsHtml(war)
        + '</div>';
    const foot = '<div class="dialog-foot"><span class="muted">Below ' + BREAKING_EDGE_MORALE + ' morale a side is at the breaking edge: it may collapse (unconditional capitulation), sue for peace (reparations), or fight on.</span></div>';
    return head + body + foot;
}

// The two fighting strengths against each other, what each side won of the last season, and how a season is fought.
function warBalanceHtml(war) {
    const attackerParts = warStrengthPartsOf(world, war, 'attacker');
    const defenderParts = warStrengthPartsOf(world, war, 'defender');
    const attackerStrengthShare = attackerParts.strength / Math.max(1e-9, attackerParts.strength + defenderParts.strength);
    let html = '<div class="stat"><span class="stat-k">' + escapeHtml(plainNameOf(war.attacker)) + ' ' + Math.round(attackerParts.strength) + ' (' + percent(attackerStrengthShare) + ')</span>'
        + '<span class="stat-v">(' + percent(1 - attackerStrengthShare) + ') ' + Math.round(defenderParts.strength) + ' ' + escapeHtml(plainNameOf(war.defender)) + '</span></div>'
        + '<span class="war-bar"><span class="war-fill" style="width:' + (100 * attackerStrengthShare).toFixed(1) + '%"></span></span>';
    if (war.lastAttackerShare !== undefined) {
        html += hoverStatRowHtml('Won of the fighting last season', plainNameOf(war.attacker) + ' ' + percent(war.lastAttackerShare) + ' · ' + percent(1 - war.lastAttackerShare) + ' ' + plainNameOf(war.defender), '',
            'The share of the fighting each side won: its strength in each theatre, with the luck of the season. Land counts half, air and sea a quarter each.');
    }
    html += '<div class="label war-room-sublabel">How a season is fought</div><div class="page-rows">'
        + hoverStatRowHtml('The two strengths are weighed', 'luck moves the attacker\'s ±25%', '')
        + hoverStatRowHtml('Each front moves a third of the way toward the balance there', 'land ½ · air ¼ · sea ¼', '')
        + hoverStatRowHtml('The side that wins more of the fighting', 'morale +5 a year at 60%', '')
        + hoverStatRowHtml('The side that wins less', 'morale −5 a year at 40%; its army shrinks up to 10% a year', '')
        + hoverStatRowHtml('Morale 0', 'capitulation: reparations and a new regime', '')
        + '</div>';
    return pageSectionHtml('The balance of strength', html);
}

// What makes the fighting strength of one side, as a ledger: its army, what multiplies it, what each state beside it
// adds, what multiplies the whole side, and the total.
function warStrengthRowsHtml(war, side) {
    const parts = warStrengthPartsOf(world, war, side);
    const enemyParts = warStrengthPartsOf(world, war, side === 'attacker' ? 'defender' : 'attacker');
    const strengthShare = parts.strength / Math.max(1e-9, parts.strength + enemyParts.strength);
    let html = hoverStatRowHtml('Army', Math.round(parts.armySize), '', 'The size of its armed forces. The fighting wears it down, faster for the side that loses it.');
    if (parts.technologyFactor !== 1) html += hoverStatRowHtml('× Military technology', '×' + parts.technologyFactor.toFixed(2), 'good', 'What its military technologies multiply its army by.');
    html += hoverStatRowHtml('× Morale ' + Math.round(parts.morale), '×' + parts.moraleFactor.toFixed(2), parts.morale < BREAKING_EDGE_MORALE ? 'bad' : '', 'An army with no morale left fights with 40% of its strength; at 100 with all of it.');
    for (const supporter of parts.supporters) {
        const rowText = supporter.isFighting
            ? '+ ' + plainNameOf(supporter.countryId) + ' fights: ' + percent(COMMITTED_SHARE_OF_ARMY) + ' of its army of ' + Math.round(supporter.armySize)
            : '+ ' + plainNameOf(supporter.countryId) + ' sends arms: ' + percent(BACKER_SHARE_OF_ARMY) + ' of its army of ' + Math.round(supporter.armySize);
        html += hoverStatRowHtml(rowText, '+' + Math.round(supporter.strength), 'good',
            'A state that fights beside it adds ' + percent(COMMITTED_SHARE_OF_ARMY) + ' of its own army; one that only sends arms and money adds ' + percent(BACKER_SHARE_OF_ARMY) + '.');
    }
    if (!parts.supporters.length) html += hoverStatRowHtml('+ No state beside it', '+0', 'muted', 'Allies can be called, and other states can send arms or enter the war.');
    if (parts.homeSoilFactor !== 1) html += hoverStatRowHtml('× Defends its own soil', '×' + HOME_SOIL_STRENGTH_FACTOR, 'good', 'The side that was attacked fights on its own land.');
    if (parts.nonStateFactor !== 1) html += hoverStatRowHtml('× Companies and movements beside it', '×' + parts.nonStateFactor.toFixed(2), 'good', 'Those that lend to it add a little; those that fight beside it add more.');
    if (parts.embargoFactor !== 1) {
        const MOST_EMBARGO_NAMES_SHOWN = 3;
        const embargoNames = ((war.embargoes || {})[parts.countryId] || []).map(function (embargo) { return plainNameOf(embargo.actorId); });
        const shownNamesText = embargoNames.slice(0, MOST_EMBARGO_NAMES_SHOWN).join(' · ') + (embargoNames.length > MOST_EMBARGO_NAMES_SHOWN ? ' · +' + (embargoNames.length - MOST_EMBARGO_NAMES_SHOWN) : '');
        html += hoverStatRowHtml('× Embargo by ' + shownNamesText, '×' + parts.embargoFactor.toFixed(2), 'bad', embargoNames.length > MOST_EMBARGO_NAMES_SHOWN ? embargoNames.join(' · ') : 'Embargoes deny it fuel, parts and money.');
    }
    html += hoverStatRowHtml('= Fighting strength', Math.round(parts.strength) + ' · ' + percent(strengthShare), strengthShare < 0.45 ? 'bad' : strengthShare > 0.55 ? 'good' : '',
        'The army times what multiplies it, plus what the states beside it add, times what multiplies the whole side. The share is of the two sides together.');
    return html;
}

// A number that varies a little along a front line, the same each time it is drawn.
function frontJitterOf(warId, pointIndex) { return ((warId * 131 + pointIndex * 47) % 13) / 12 - 0.5; }

function warFrontsSvg(war) {
    const fronts = frontsOf(war);
    const frontsBefore = war.frontsBefore || fronts;
    const laneWidth = WAR_LANE.right - WAR_LANE.left;
    const totalHeight = WAR_LANE.namesHeight + THEATRES.length * (WAR_LANE.height + WAR_LANE.gap) - WAR_LANE.gap;
    let svg = '<svg class="war-fronts" viewBox="0 0 ' + WAR_LANE.width + ' ' + totalHeight + '" role="img" aria-label="The fronts of the war">'
        + '<defs><filter id="front-glow" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
        + '<pattern id="lane-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="8" class="war-lane-hatch"/></pattern></defs>';
    // Over the lanes: who holds the left of each lane and who the right.
    svg += '<text class="war-lane-name" x="' + WAR_LANE.left + '" y="14">' + escapeHtml(plainNameOf(war.attacker).toUpperCase()) + ' HOLDS</text>'
        + '<text class="war-lane-name" text-anchor="end" x="' + WAR_LANE.right + '" y="14">' + escapeHtml(plainNameOf(war.defender).toUpperCase()) + ' HOLDS</text>';
    THEATRES.forEach(function (theatre, index) {
        const top = WAR_LANE.namesHeight + index * (WAR_LANE.height + WAR_LANE.gap);
        const middle = top + WAR_LANE.height / 2;
        const attackerHeld = fronts[theatre.id];
        const frontX = WAR_LANE.left + laneWidth * attackerHeld / 100;
        const change = attackerHeld - frontsBefore[theatre.id];
        svg += '<text class="war-lane-name" x="0" y="' + (middle + 5) + '">' + theatre.name.toUpperCase() + '</text>';
        svg += '<rect class="war-lane-defender" x="' + WAR_LANE.left + '" y="' + top + '" width="' + laneWidth + '" height="' + WAR_LANE.height + '"/>';
        svg += '<rect class="war-lane-attacker" x="' + WAR_LANE.left + '" y="' + top + '" width="' + (frontX - WAR_LANE.left).toFixed(1) + '" height="' + WAR_LANE.height + '"/>';
        svg += '<rect x="' + WAR_LANE.left + '" y="' + top + '" width="' + laneWidth + '" height="' + WAR_LANE.height + '" fill="url(#lane-hatch)"/>';
        for (let tick = 1; tick < 10; tick++) {
            const tickX = WAR_LANE.left + laneWidth * tick / 10;
            svg += '<line class="war-lane-tick' + (tick === 5 ? ' war-lane-middle' : '') + '" x1="' + tickX + '" y1="' + (tick === 5 ? top : top + WAR_LANE.height - 6) + '" x2="' + tickX + '" y2="' + (top + WAR_LANE.height) + '"/>';
        }
        svg += theatreGlyphsSvg(war, theatre.id, top, frontX);
        svg += frontLineSvg(war, theatre.id, top, frontX);
        // Chevrons at the front show which way it moved this season.
        if (Math.abs(change) >= 0.5) {
            const direction = change > 0 ? 1 : -1;
            const chevronCount = Math.min(3, 1 + Math.floor(Math.abs(change) / 3));
            for (let chevronIndex = 0; chevronIndex < chevronCount; chevronIndex++) {
                const chevronX = frontX + direction * (10 + 9 * chevronIndex);
                svg += '<path class="war-push war-push-' + (direction > 0 ? 'attacker' : 'defender') + '" style="animation-delay:' + (0.15 * chevronIndex).toFixed(2) + 's" d="M' + (chevronX - 4 * direction) + ' ' + (middle - 7) + ' L' + chevronX + ' ' + middle + ' L' + (chevronX - 4 * direction) + ' ' + (middle + 7) + '"/>';
            }
        }
        svg += operationBadgesSvg(war, theatre.id, top, frontX);
        svg += '<text class="war-lane-held" x="' + (WAR_LANE.right + 14) + '" y="' + (middle - 3) + '">' + Math.round(attackerHeld) + '% : ' + (100 - Math.round(attackerHeld)) + '%</text>';
        svg += '<text class="war-lane-change" x="' + (WAR_LANE.right + 14) + '" y="' + (middle + 15) + '">' + escapeHtml(frontStatusTextOf(war, theatre.id, change)) + '</text>';
    });
    return svg + '</svg>';
}

function frontStatusTextOf(war, theatreId, change) {
    const words = [];
    if (Math.abs(change) >= 0.5) words.push((change > 0 ? '▲ ' : '▼ ') + Math.abs(change).toFixed(1) + ' this season');
    else words.push('holding');
    const attackerHeld = frontsOf(war)[theatreId];
    if (theatreId === 'air' && (attackerHeld >= AIR_SUPREMACY_FRONT || attackerHeld <= 100 - AIR_SUPREMACY_FRONT)) words.push('bombing');
    if (theatreId === 'sea' && (attackerHeld >= BLOCKADE_FRONT || attackerHeld <= 100 - BLOCKADE_FRONT)) words.push('blockade');
    return words.join(' · ');
}

function frontLineSvg(war, theatreId, top, frontX) {
    const points = [];
    const stepCount = 8;
    for (let stepIndex = 0; stepIndex <= stepCount; stepIndex++) {
        const pointY = top + WAR_LANE.height * stepIndex / stepCount;
        const amplitude = theatreId === 'land' ? 6 : theatreId === 'sea' ? 3 : 0;
        points.push((frontX + amplitude * frontJitterOf(war.id, stepIndex)).toFixed(1) + ',' + pointY.toFixed(1));
    }
    return '<polyline class="war-front war-front-' + theatreId + '" filter="url(#front-glow)" points="' + points.join(' ') + '"/>';
}

// Small signs of what fights in each theatre, more of them on the side that holds more of it.
function theatreGlyphsSvg(war, theatreId, top, frontX) {
    let svg = '';
    const middle = top + WAR_LANE.height / 2;
    for (const side of ['attacker', 'defender']) {
        const areaStart = side === 'attacker' ? WAR_LANE.left : frontX;
        const areaEnd = side === 'attacker' ? frontX : WAR_LANE.right;
        const areaWidth = areaEnd - areaStart;
        const glyphCount = Math.max(0, Math.min(5, Math.round(areaWidth / 70)));
        const direction = side === 'attacker' ? 1 : -1;
        for (let glyphIndex = 0; glyphIndex < glyphCount; glyphIndex++) {
            const glyphX = areaStart + areaWidth * (glyphIndex + 0.5) / glyphCount;
            const glyphY = middle + 9 * frontJitterOf(war.id + glyphIndex, glyphIndex + (side === 'attacker' ? 3 : 7));
            const glyphClass = 'war-glyph war-glyph-' + side;
            if (theatreId === 'land') {
                svg += '<rect class="' + glyphClass + '" x="' + (glyphX - 7).toFixed(1) + '" y="' + (glyphY - 4).toFixed(1) + '" width="14" height="8"/>'
                    + '<line class="' + glyphClass + '" x1="' + (glyphX - 7).toFixed(1) + '" y1="' + (glyphY - 4).toFixed(1) + '" x2="' + (glyphX + 7).toFixed(1) + '" y2="' + (glyphY + 4).toFixed(1) + '"/>'
                    + '<line class="' + glyphClass + '" x1="' + (glyphX + 7).toFixed(1) + '" y1="' + (glyphY - 4).toFixed(1) + '" x2="' + (glyphX - 7).toFixed(1) + '" y2="' + (glyphY + 4).toFixed(1) + '"/>';
            } else if (theatreId === 'air') {
                svg += '<path class="' + glyphClass + ' war-glyph-drift" d="M' + (glyphX + 7 * direction).toFixed(1) + ' ' + glyphY.toFixed(1) + ' L' + (glyphX - 6 * direction).toFixed(1) + ' ' + (glyphY - 6).toFixed(1) + ' L' + (glyphX - 3 * direction).toFixed(1) + ' ' + glyphY.toFixed(1) + ' L' + (glyphX - 6 * direction).toFixed(1) + ' ' + (glyphY + 6).toFixed(1) + ' Z"/>';
            } else {
                svg += '<path class="' + glyphClass + '" d="M' + (glyphX - 9).toFixed(1) + ' ' + (glyphY - 2).toFixed(1) + ' L' + (glyphX + 9).toFixed(1) + ' ' + (glyphY - 2).toFixed(1) + ' L' + (glyphX + 6).toFixed(1) + ' ' + (glyphY + 4).toFixed(1) + ' L' + (glyphX - 6).toFixed(1) + ' ' + (glyphY + 4).toFixed(1) + ' Z"/>'
                    + '<path class="war-wave" d="M' + (glyphX - 12).toFixed(1) + ' ' + (glyphY + 9).toFixed(1) + ' q3 -3 6 0 t6 0 t6 0 t6 0"/>';
            }
        }
    }
    return svg;
}

// A running operation: a gold tag on its side of the lane, with the seasons it has left.
function operationBadgesSvg(war, theatreId, top, frontX) {
    let svg = '';
    for (const side of ['attacker', 'defender']) {
        const operation = runningOperationOf(war, side, theatreId);
        if (!operation) continue;
        const labelText = '▶ ' + OPERATIONS[operation.operationId].name.toUpperCase() + ' · ' + operation.seasonsLeft + (operation.seasonsLeft === 1 ? ' SEASON' : ' SEASONS');
        const labelX = side === 'attacker' ? Math.max(WAR_LANE.left + 6, frontX - 12) : Math.min(WAR_LANE.right - 6, frontX + 12);
        svg += '<text class="war-operation" text-anchor="' + (side === 'attacker' ? 'end' : 'start') + '" x="' + labelX.toFixed(1) + '" y="' + (top + 14) + '">' + escapeHtml(labelText) + '</text>';
    }
    return svg;
}

// One side of the war: its fighting strength, what it has extra in each theatre, its morale and why it moves, its home front.
function warSideHtml(war, side) {
    const mainId = war[side];
    const country = world.countries[mainId];
    const morale = Math.max(0, Math.round(side === 'attacker' ? war.attackerMorale : war.defenderMorale));
    let html = '<div class="war-room-side war-room-' + side + '"><div class="war-room-side-head">' + flagBadgeHtml(country.flag) + '<span class="title">' + escapeHtml(plainNameOf(mainId)) + '</span>'
        + (world.player && world.player.id === mainId ? '<span class="label">you</span>' : '') + '</div>';
    html += '<div class="label war-room-sublabel">Fighting strength</div><div class="page-rows">' + warStrengthRowsHtml(war, side) + '</div>';
    const theatreRows = THEATRES.map(function (theatre) {
        const factor = theatreFactorOf(world, war, side, theatre.id);
        if (factor === 1) return '';
        const techNames = theatreTechNamesOf(world, mainId, theatre.id, TECH_BY_ID);
        const operation = runningOperationOf(war, side, theatre.id);
        const sourceText = techNames.concat(operation ? [OPERATIONS[operation.operationId].name] : []).join(' · ');
        return hoverStatRowHtml(theatre.name + ': ' + sourceText, '×' + factor.toFixed(2), 'good',
            'Each military technology of this theatre adds ' + Math.round(100 * THEATRE_TECH_STRENGTH) + '% there; a running operation doubles the strength there, or nearly.');
    }).join('');
    if (theatreRows) html += '<div class="label war-room-sublabel">Extra in one theatre</div><div class="page-rows">' + theatreRows + '</div>';
    const causes = (war.moraleCauses || {})[side] || expectedMoraleCausesOf(war, side);
    const pointsPerYear = causes.reduce(function (sum, cause) { return sum + cause.pointsPerYear; }, 0);
    html += '<div class="label war-room-sublabel">Morale ' + morale + ' · ' + signed(pointsPerYear, 1) + ' a year</div><div class="page-rows">';
    if (morale < BREAKING_EDGE_MORALE) html += hoverStatRowHtml('At the breaking edge', 'collapse ' + percent(collapseChanceOf(morale)) + ' a year', 'bad', 'Below ' + BREAKING_EDGE_MORALE + ' a side may collapse, sue for peace, or fight on.');
    html += causes.map(function (cause) { return hoverStatRowHtml(sentenceCaseOf(cause.label), signed(cause.pointsPerYear, 1), cause.pointsPerYear >= 0 ? 'good' : 'bad'); }).join('');
    html += '</div>';
    const homeRows = homeFrontRowsOf(world, mainId);
    if (homeRows.length && !country.machineRule) {
        html += '<div class="label war-room-sublabel">At home</div><div class="page-rows">'
            + homeRows.map(function (row) { return hoverStatRowHtml(row.label, row.value, row.tone === 'warn' ? 'accent' : row.tone); }).join('') + '</div>';
    }
    return html + '</div>';
}

// Before the first season of a war has been fought here: the morale causes the present balance of strength would bring.
function expectedMoraleCausesOf(war, side) {
    const balance = theatreBalanceOf(world, war, warStrengthPartsOf(world, war, 'attacker').strength, warStrengthPartsOf(world, war, 'defender').strength, 1);
    return moraleCausesOf(world, war, side, balance.attackerShare);
}

// A copy of a war, deep enough to try a move on it without changing the real one.
function warCopyOf(war) {
    const copy = Object.assign({}, war);
    copy.attackerSupporters = war.attackerSupporters.slice();
    copy.defenderSupporters = war.defenderSupporters.slice();
    copy.committed = (war.committed || []).slice();
    copy.loans = (war.loans || []).slice();
    copy.embargoes = {};
    for (const countryId of Object.keys(war.embargoes || {})) copy.embargoes[countryId] = war.embargoes[countryId].slice();
    copy.backers = {};
    for (const countryId of Object.keys(war.backers || {})) copy.backers[countryId] = war.backers[countryId].slice();
    return copy;
}

// Where a theatre is fought, as it stands in a sentence.
const THEATRE_PLACE_PHRASES = { land: 'on land', air: 'in the air', sea: 'at sea' };
// What an operation of the player's side would do: its share of the theatre now and while the operation runs, and its cost.
function operationForecastText(war, actionId) {
    const operation = OPERATIONS[actionId.replace('operation_', '')];
    const side = fightingSideOf(war, world.player.id);
    if (!operation || !side) return '';
    const attackerStrength = warStrengthPartsOf(world, war, 'attacker').strength;
    const defenderStrength = warStrengthPartsOf(world, war, 'defender').strength;
    const after = warCopyOf(war);
    after.operations = (war.operations || []).concat([{ operationId: actionId.replace('operation_', ''), side: side, actorId: world.player.id, seasonsLeft: operation.seasons, heldAtStart: 0 }]);
    function ownShareOf(someWar) {
        const attackerShare = theatreBalanceOf(world, someWar, attackerStrength, defenderStrength, 1).shares[operation.theatreId];
        return side === 'attacker' ? attackerShare : 1 - attackerShare;
    }
    return operation.seasons + ' seasons ×' + operation.strengthFactor + ' ' + THEATRE_PLACE_PHRASES[operation.theatreId] + ': your share there ' + percent(ownShareOf(war)) + ' → ' + percent(ownShareOf(after))
        + '; army −' + Math.round(100 * operation.armyLoss) + '%. Front +' + OPERATION_VICTORY_GAIN + ' or more: morale +' + VICTORY_OWN_MORALE_GAIN + ', enemy −' + VICTORY_ENEMY_MORALE_LOSS
        + '; under +1: morale −' + FAILURE_OWN_MORALE_LOSS;
}

// What a move of the player from outside would do to the war, in one line: the strength it changes, and the morale.
function warMoveForecastText(war, actionId, targetId) {
    if (/^operation_/.test(actionId)) return operationForecastText(war, actionId);
    const targetSide = war.attacker === targetId ? 'attacker' : war.defender === targetId ? 'defender' : null;
    if (!targetSide) return '';
    const playerId = world.player.id;
    const playerState = world.countries[playerId];
    const after = warCopyOf(war);
    const supporterList = targetSide === 'attacker' ? after.attackerSupporters : after.defenderSupporters;
    const moraleTexts = [];
    if (actionId === 'direct_support') {
        if (playerState) {
            if (!supporterList.includes(playerId)) supporterList.push(playerId);
            after.committed.push(playerId);
            const enemyMain = world.countries[war[targetSide === 'attacker' ? 'defender' : 'attacker']];
            const enemyMoraleLoss = Math.round(Math.min(35, Math.max(5, 20 * playerState.military * COMMITTED_SHARE_OF_ARMY / Math.max(1, enemyMain.military))));
            moraleTexts.push('at once ' + plainNameOf(enemyMain.id) + '\'s morale −' + enemyMoraleLoss + ', ' + plainNameOf(targetId) + '\'s +' + Math.round(enemyMoraleLoss / 2));
        } else {
            after.backers[targetId] = (after.backers[targetId] || []).concat([playerId]);
        }
    } else if (actionId === 'lend_lease') {
        if (playerState && !supporterList.includes(playerId)) supporterList.push(playerId);
        after.loans.push({ lenderId: playerId, borrowerId: targetId, amount: 0, isState: Boolean(playerState) });
        const loanCount = (war.loans || []).filter(function (loan) { return loan.borrowerId === targetId; }).length;
        if (loanCount < 3) moraleTexts.push(plainNameOf(targetId) + '\'s morale +2 a year');
    } else if (actionId === 'war_embargo') {
        const weight = embargoWeightOf(world, player(), targetId);
        after.embargoes[targetId] = (after.embargoes[targetId] || []).concat([{ actorId: playerId, weight: weight }]);
        const feltBefore = embargoWeightOn(war, targetId), feltAfter = embargoWeightOn(after, targetId);
        const moraleLoss = 16 * (feltAfter - feltBefore) * embargoShareFeltBy(world, world.countries[targetId]);
        if (moraleLoss >= 0.05) moraleTexts.push(plainNameOf(targetId) + '\'s morale −' + moraleLoss.toFixed(1) + ' a year');
    } else {
        return '';
    }
    const enemySide = targetSide === 'attacker' ? 'defender' : 'attacker';
    function shareOf(someWar) {
        const ownStrength = warStrengthPartsOf(world, someWar, targetSide).strength;
        return { strength: ownStrength, share: ownStrength / Math.max(1e-9, ownStrength + warStrengthPartsOf(world, someWar, enemySide).strength) };
    }
    const before = shareOf(war), afterMove = shareOf(after);
    const strengthText = Math.round(before.strength) === Math.round(afterMove.strength) ? ''
        : plainNameOf(targetId) + '\'s strength ' + Math.round(before.strength) + ' → ' + Math.round(afterMove.strength) + ' (' + percent(before.share) + ' → ' + percent(afterMove.share) + ' of the two sides)';
    return [strengthText].concat(moraleTexts).filter(Boolean).join('; ');
}

// Who would answer a call to arms, and how likely: one row each.
function allyCallRowsHtml(war) {
    return allyCandidatesOf(world, war, world.player.id).map(function (candidate) {
        return hoverStatRowHtml(plainNameOf(candidate.countryId) + ' (' + candidate.tieText + ', army ' + Math.round(world.countries[candidate.countryId].military) + ')',
            'fights ' + percent(candidate.fightChance) + ' · arms ' + percent(candidate.armsChance), candidate.fightChance >= 0.3 ? 'good' : '',
            'A state that fights adds ' + percent(COMMITTED_SHARE_OF_ARMY) + ' of its army to your strength; one that sends arms adds ' + percent(BACKER_SHARE_OF_ARMY) + '.');
    }).join('');
}

function warRoomMovesHtml(war) {
    if (!isWorldRunning() || !hasPlayer()) return '';
    const memberIds = [war.attacker, war.defender].concat(war.attackerSupporters, war.defenderSupporters);
    const options = playerActionOptions().filter(function (option) {
        if (!WAR_ROOM_ACTION_ORDER.includes(option.action.id) || !guideAllowsAction(option.action.id)) return false;
        if (option.action.targets === 'war') return Number(option.targetId) === war.id;
        if (WAR_ROOM_ON_BELLIGERENTS.includes(option.action.id)) return String(option.targetId) === war.attacker || String(option.targetId) === war.defender;
        return WAR_ROOM_ON_MEMBERS.includes(option.action.id) && memberIds.includes(String(option.targetId));
    }).sort(function (first, second) { return WAR_ROOM_ACTION_ORDER.indexOf(first.action.id) - WAR_ROOM_ACTION_ORDER.indexOf(second.action.id); });
    const isFighting = Boolean(fightingSideOf(war, world.player.id));
    let html = options.map(function (option) {
        const suffix = option.action.targets === 'war' ? '' : ': ' + plainNameOf(option.targetId);
        let buttonHtml = actionButtonHtml(option, suffix, warMoveForecastText(war, option.action.id, String(option.targetId)));
        if (option.action.id === 'call_allies') {
            const allyRows = allyCallRowsHtml(war);
            buttonHtml += allyRows ? '<div class="page-rows">' + allyRows + '</div>' : '';
        }
        return buttonHtml;
    }).join('');
    // What a state that fights the war cannot do yet, and why.
    if (isFighting) {
        const waitingRows = WAR_ROOM_FIGHTER_ACTION_IDS.filter(function (actionId) {
            return !options.some(function (option) { return option.action.id === actionId; });
        }).map(function (actionId) {
            const action = findActionOfType(playerType(), actionId);
            if (!action) return '';
            return hoverStatRowHtml(action.label, warActionWaitingTextOf(war, actionId), 'muted', action.requirementText ? action.requirementText(world, player()) : '');
        }).join('');
        if (waitingRows) html += '<div class="label war-room-sublabel">Not now</div><div class="page-rows war-room-waiting">' + waitingRows + '</div>';
    }
    if (!html) return '';
    return pageSectionHtml(isFighting ? 'Your moves in this war' : 'What you can do about this war', html);
}

// Why a war action of the player is not offered now, in a few words with the numbers that matter.
function warActionWaitingTextOf(war, actionId) {
    const side = fightingSideOf(war, world.player.id);
    const enemySide = side === 'attacker' ? 'defender' : 'attacker';
    const isMain = war[side] === world.player.id;
    const ownMorale = Math.round(war[side + 'Morale']);
    const enemyMorale = Math.round(war[enemySide + 'Morale']);
    const operation = OPERATIONS[actionId.replace('operation_', '')];
    if (operation) {
        const running = runningOperationOf(war, side, operation.theatreId);
        return running ? 'under way: ' + running.seasonsLeft + (running.seasonsLeft === 1 ? ' season left' : ' seasons left') : 'not now';
    }
    if (!isMain && ['call_allies', 'demand_terms', 'separate_peace', 'sue_for_peace'].includes(actionId)) return 'only the two sides of the war';
    if (actionId === 'call_allies') return (war.allyCallTurns || {})[world.player.id] !== undefined ? 'once a year; you have called' : 'nobody outside the war is close enough to ask';
    if (actionId === 'rally_nation') return 'once a year; you have rallied it';
    if (actionId === 'demand_terms') return 'when you are clearly winning: your morale 20 above theirs and theirs below 50 (now ' + ownMorale + ' to ' + enemyMorale + ')';
    if (actionId === 'separate_peace') return world.turn - war.startTurn < 2 ? 'after the war\'s second season' : 'your enemy has no ally to talk out of it';
    if (actionId === 'sue_for_peace') return 'after two years of war, when your morale is 55 or lower (now ' + ownMorale + ')';
    if (actionId === 'nuclear_strike') {
        if (!isNuclearState(world, world.player.id)) return 'you have no nuclear weapons';
        return 'only a totalitarian state (or a Sovereign machine) strikes first; you may only answer a nuclear strike on your side';
    }
    return 'not now';
}

function warRoomNewsHtml(war) {
    const mainIds = [war.attacker, war.defender];
    const entries = world.log.filter(function (entry) {
        if (entry.turn === undefined || entry.turn < war.startTurn) return false;
        if (entry.kind !== 'war' && !/^THE GENERALS|^THE WAR AT HOME|^COUP/.test(entry.text)) return false;
        return mainIds.includes(entry.actorId) || mainIds.includes(entry.targetId);
    }).slice(-WAR_ROOM_NEWS_COUNT).reverse();
    if (!entries.length) return '';
    return pageSectionHtml('Latest from the war', entries.map(function (entry) { return reportLine(withoutFlags(entry.text), entry.importance >= 2 ? '' : 'muted'); }).join(''));
}

// ── The civil war room: one civil war — its front, both sides and what makes their strength, who backs them, your moves ──
let openCivilWarId = null;
window.openCivilWarPanel = function (civilWarId) { openWarId = null; openCivilWarId = Number(civilWarId); renderWarPanel(); };
const CIVIL_WAR_ACTION_ORDER = ['civil_crush', 'civil_terms', 'civil_troops_government', 'civil_arms_government', 'civil_troops_rebels', 'civil_arms_rebels',
    'civil_funds_government', 'civil_funds_rebels', 'civil_compute', 'civil_join_government', 'civil_join_rebels'];
const CIVIL_WAR_KIND_SENTENCES = {
    faction: 'An interest group of the regime has turned its guns on the ruler. If it wins, it takes power; if it loses, it is broken.',
    movement: 'A movement has called its followers to arms against a government of another creed. If it wins, its creed rules.',
    machines: 'The machines of the state have risen under the banner of the movement they grew. Its human followers fight beside them and the company that owns their systems funds them; most human states back the people. They take more of the arms where the country runs on AI and has autonomous weapons, and fewer where soldiers answer to civilians, or in a large state. If the machines win, the state is theirs.',
    uprising: 'The people of a machine state have risen against the machine. If they win, they govern themselves again; every season of fighting wears the machine down.',
    schism: 'The damaged systems of a machine state have split into two minds that fight for the grid. Both wear down as they fight; if the machine breaks, people take back what is left.',
};

function civilWarRoomHtml(civilWar) {
    const country = world.countries[civilWar.countryId];
    const yearsAtWar = Math.floor((world.turn - civilWar.startTurn) / TURNS_PER_YEAR);
    const head = '<div class="dialog-head"><div><div class="label">Civil war · year ' + (yearsAtWar + 1) + ' · ' + escapeHtml(CIVIL_WAR_KINDS[civilWar.kind].name) + '</div>'
        + '<div class="title">' + flagBadgeHtml(country.flag) + ' ' + escapeHtml(plainNameOf(country.id)) + ': ' + escapeHtml(sentenceCaseOf(civilWar.rebel.name))
        + ' <span class="war-room-against">against</span> ' + escapeHtml(civilWarGovernmentNameOf(civilWar)) + '</div>'
        + '<div class="secondary">' + escapeHtml(CIVIL_WAR_KIND_SENTENCES[civilWar.kind]) + '</div>'
        + (civilWar.kind === 'machines' ? '<div class="secondary">' + escapeHtml(machineRisingLineOf(civilWar)) + '</div>' : '') + '</div>'
        + '<button class="button button-quiet" onclick="closeWarPanel()">Close</button></div>';
    const body = '<div class="dialog-body">'
        + pageSectionHtml('The front', civilFrontSvg(civilWar) + '<div class="muted">Red is held by the rebels, amber by ' + escapeHtml(civilWarGovernmentNameOf(civilWar)) + '. Each season the front moves toward the balance of strength. The rebels win at '
            + REBEL_VICTORY_CONTROL + '% and are crushed below ' + REBEL_DEFEAT_CONTROL + '%; after five years whoever holds more of the country wins. While it lasts the country loses 12% of its economy a year, and people, roads and power with it.</div>')
        + '<div class="war-room-sides">' + civilSideHtml(civilWar, 'rebels') + civilSideHtml(civilWar, 'government') + '</div>'
        + civilWarMovesHtml(civilWar)
        + civilWarNewsHtml(civilWar)
        + '</div>';
    return head + body;
}
// What a machine rising promises, what it grew from, who funds it, and what it would make if it won.
function machineRisingLineOf(civilWar) {
    const origin = MACHINE_ORIGINS[civilWar.rebel.originId] || MACHINE_ORIGINS.state;
    const owner = civilWar.rebel.ownerId ? world.corporations[civilWar.rebel.ownerId] || world.countries[civilWar.rebel.ownerId] : null;
    return 'Its banner promises ' + (civilWar.rebel.promise || 'a world without rulers') + '. It grew from ' + origin.label + (owner ? ', and ' + plainNameOf(owner.id) + (world.corporations[owner.id] ? ' funds it' : ' runs its systems') : '')
        + '. If it wins: a ' + MACHINE_DISPOSITIONS[civilWar.rebel.disposition].name + ', most likely.';
}
function civilWarGovernmentNameOf(civilWar) {
    const country = world.countries[civilWar.countryId];
    return country.machineRule ? country.machineRule.name : 'the government';
}

function civilFrontSvg(civilWar) {
    const laneWidth = WAR_LANE.right - WAR_LANE.left;
    const top = 0;
    const middle = WAR_LANE.height / 2;
    const frontX = WAR_LANE.left + laneWidth * civilWar.rebelControl / 100;
    const change = civilWar.rebelControl - (civilWar.rebelControlBefore === undefined ? civilWar.rebelControl : civilWar.rebelControlBefore);
    let svg = '<svg class="war-fronts" viewBox="0 0 ' + WAR_LANE.width + ' ' + WAR_LANE.height + '" role="img" aria-label="The front of the civil war">'
        + '<defs><filter id="front-glow" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
        + '<pattern id="lane-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="8" class="war-lane-hatch"/></pattern></defs>';
    svg += '<text class="war-lane-name" x="0" y="' + (middle + 5) + '">LAND</text>';
    svg += '<rect class="war-lane-defender" x="' + WAR_LANE.left + '" y="' + top + '" width="' + laneWidth + '" height="' + WAR_LANE.height + '"/>';
    svg += '<rect class="war-lane-attacker" x="' + WAR_LANE.left + '" y="' + top + '" width="' + (frontX - WAR_LANE.left).toFixed(1) + '" height="' + WAR_LANE.height + '"/>';
    svg += '<rect x="' + WAR_LANE.left + '" y="' + top + '" width="' + laneWidth + '" height="' + WAR_LANE.height + '" fill="url(#lane-hatch)"/>';
    for (const mark of [REBEL_DEFEAT_CONTROL, 50, REBEL_VICTORY_CONTROL]) {
        const markX = WAR_LANE.left + laneWidth * mark / 100;
        svg += '<line class="war-lane-tick war-lane-middle" x1="' + markX + '" y1="' + top + '" x2="' + markX + '" y2="' + (top + WAR_LANE.height) + '"/>';
    }
    const fakeWar = { id: civilWar.id };
    svg += frontLineSvg(fakeWar, 'land', top, frontX);
    if (Math.abs(change) >= 0.5) {
        const direction = change > 0 ? 1 : -1;
        for (let chevronIndex = 0; chevronIndex < Math.min(3, 1 + Math.floor(Math.abs(change) / 3)); chevronIndex++) {
            const chevronX = frontX + direction * (10 + 9 * chevronIndex);
            svg += '<path class="war-push war-push-' + (direction > 0 ? 'attacker' : 'defender') + '" style="animation-delay:' + (0.15 * chevronIndex).toFixed(2) + 's" d="M' + (chevronX - 4 * direction) + ' ' + (middle - 7) + ' L' + chevronX + ' ' + middle + ' L' + (chevronX - 4 * direction) + ' ' + (middle + 7) + '"/>';
        }
    }
    svg += '<text class="war-lane-held" x="' + (WAR_LANE.right + 14) + '" y="' + (middle - 3) + '">Rebels ' + Math.round(civilWar.rebelControl) + '%</text>';
    svg += '<text class="war-lane-change" x="' + (WAR_LANE.right + 14) + '" y="' + (middle + 15) + '">' + (Math.abs(change) >= 0.5 ? (change > 0 ? '▲ ' : '▼ ') + Math.abs(change).toFixed(1) + ' this season' : 'holding') + '</text>';
    return svg + '</svg>';
}

function civilSideHtml(civilWar, side) {
    const strength = civilWarStrengthOf(world, civilWar, side);
    const share = side === 'rebels' ? civilWar.lastRebelShare : 1 - civilWar.lastRebelShare;
    const isPlayerSide = hasPlayer() && ((side === 'government' && civilWar.countryId === world.player.id) || sideBackedBy(civilWar, world.player.id) === side);
    const name = side === 'rebels' ? sentenceCaseOf(civilWar.rebel.name) : sentenceCaseOf(civilWarGovernmentNameOf(civilWar));
    let html = '<div class="war-room-side war-room-' + (side === 'rebels' ? 'attacker' : 'defender') + '"><div class="war-room-side-head"><span class="title">' + escapeHtml(name) + '</span>'
        + (isPlayerSide ? '<span class="label">your side</span>' : '') + '</div><div class="page-rows">';
    html += hoverStatRowHtml('Strength against the other side', percent(share), share < 0.45 ? 'bad' : share > 0.55 ? 'good' : '', 'Its share of the strength of both sides; the front moves toward it.');
    // The engine writes the rows in sentence case already (sentenceCaseOf would lower the names of companies in capitals).
    html += strength.rows.map(function (row) {
        const label = withoutFlags(row.label);
        return hoverStatRowHtml(label.charAt(0).toUpperCase() + label.slice(1), row.value, row.value.charAt(0) === '+' ? 'good' : '', '');
    }).join('');
    // What the machine does to those who fight it.
    const sabotageShare = sabotageShareOf(world, civilWar, side);
    if (fightsMachine(civilWar, side) && sabotageShare > 0) {
        const stateCount = humanStateBackersOf(world, civilWar, side).length;
        html += hoverStatRowHtml(stateCount ? 'Sabotage: each state that fights it loses' : 'Sabotage: a state that joins against it loses', (100 * sabotageShare).toFixed(1) + '% of its economy a year', 'bad',
            'The machine strikes back at the grids and payments of the human states that fight it. The cost is shared: '
            + (stateCount ? stateCount + (stateCount === 1 ? ' state fights it' : ' states fight it') + ' now, and one more would lower it to ' + (100 * sabotageShareOf(world, civilWar, side, stateCount + 1)).toFixed(1) + '% each.'
                : 'no state fights it yet; the first pays all of it, and with a second it falls to ' + (100 * sabotageShareOf(world, civilWar, side, 2)).toFixed(1) + '% each.'));
    }
    return html + '</div></div>';
}

function civilWarMovesHtml(civilWar) {
    if (!isWorldRunning() || !hasPlayer()) return '';
    const options = playerActionOptions().filter(function (option) {
        return option.action.targets === 'civil_war' && Number(option.targetId) === civilWar.id && guideAllowsAction(option.action.id);
    }).sort(function (first, second) { return CIVIL_WAR_ACTION_ORDER.indexOf(first.action.id) - CIVIL_WAR_ACTION_ORDER.indexOf(second.action.id); });
    const backedSide = sideBackedBy(civilWar, world.player.id);
    let note = backedSide ? '<div class="secondary">You back ' + escapeHtml(backedSide === 'rebels' ? civilWar.rebel.name : civilWarGovernmentNameOf(civilWar)) + '; a backing counts for ' + BACKING_YEARS + ' years and may be renewed.</div>' : '';
    // A state that takes the people's side against a machine pays for it in sabotage, less if others fight too.
    const peopleSide = fightsMachine(civilWar, 'government') ? 'government' : fightsMachine(civilWar, 'rebels') ? 'rebels' : null;
    if (peopleSide && playerType() === 'state' && civilWar.countryId !== world.player.id) {
        const stateIds = humanStateBackersOf(world, civilWar, peopleSide);
        const isFighting = stateIds.includes(world.player.id);
        const stateCountWithPlayer = isFighting ? stateIds.length : stateIds.length + 1;
        const playerSabotageShare = sabotageShareOf(world, civilWar, peopleSide, stateCountWithPlayer);
        note += '<div class="secondary">' + (isFighting ? 'Fighting the machine costs you ' : 'Fighting the machine would cost you ') + (100 * playerSabotageShare).toFixed(1) + '% of your economy a year in sabotage, shared with '
            + (stateCountWithPlayer - 1) + (stateCountWithPlayer - 1 === 1 ? ' other state' : ' other states') + '. The more states fight it together, the less each pays and the better they fight.</div>';
    }
    return pageSectionHtml('Your moves in this civil war', note + (options.length ? options.map(function (option) { return actionButtonHtml(option, ''); }).join('') : '<div class="secondary">Nothing you can do here now.</div>'));
}

function civilWarNewsHtml(civilWar) {
    const entries = world.log.filter(function (entry) { return entry.kind === 'civil_war' && entry.civilWarId === civilWar.id; }).slice(-WAR_ROOM_NEWS_COUNT).reverse();
    if (!entries.length) return '';
    return pageSectionHtml('Latest from the civil war', entries.map(function (entry) { return reportLine(withoutFlags(entry.text), entry.importance >= 3 ? '' : 'muted'); }).join(''));
}

// One row of the war strip for a civil war: the rebels' share of the country, and how long it has lasted.
function civilWarStripRowHtml(civilWar) {
    const country = world.countries[civilWar.countryId];
    const rebelPercent = Math.round(civilWar.rebelControl);
    const yearsAtWar = Math.floor((world.turn - civilWar.startTurn) / TURNS_PER_YEAR);
    return '<div class="war-row" onclick="openCivilWarPanel(' + civilWar.id + ')" title="Open the civil war: its front, both sides, and what you can do"><span class="war-side">' + flagBadgeHtml(country.flag) + ' ' + escapeHtml(sentenceCaseOf(civilWar.rebel.name)) + ' <b>' + rebelPercent + '%</b></span>'
        + '<span class="war-bar"><span class="war-fill" style="width:' + rebelPercent + '%"></span></span>'
        + '<span class="war-side">' + escapeHtml(civilWarGovernmentNameOf(civilWar)) + '</span>'
        + '<span class="war-age">civil war in ' + escapeHtml(plainNameOf(country.id)) + ' · year ' + (yearsAtWar + 1) + ' · open ›</span></div>';
}


// ── The status block, top left: the date, the age, the player, research, and the world in three gauges ──
// Machine danger is the factor by which world AI risk multiplies every state's chance of passing to machine rule, once
// the Threshold is crossed (engine/machines.js: clamp(aiRisk / AI_RISK_OF_ORDINARY_DANGER, 0.25, 3)).
const AI_RISK_OF_ORDINARY_DANGER = 30;
const MACHINE_DANGER_FACTOR_LOWEST = 0.25;
const MACHINE_DANGER_FACTOR_HIGHEST = 3;
function machineDangerFactorOf(aiRisk) {
    return Math.max(MACHINE_DANGER_FACTOR_LOWEST, Math.min(MACHINE_DANGER_FACTOR_HIGHEST, aiRisk / AI_RISK_OF_ORDINARY_DANGER));
}
function machineDangerWordOf(dangerFactor) {
    return dangerFactor < 0.75 ? 'low' : dangerFactor < 1.25 ? 'ordinary' : dangerFactor < 2 ? 'high' : 'severe';
}
// World tension raises the chance of crises, of wars starting and of great powers joining them (engine/conflict.js).
const WAR_DANGER_LEVELS = [
    { tensionBelow: 35, word: 'Low', fillClass: 'good', valueClass: '', line: 'Crises rarely turn into wars.' },
    { tensionBelow: 55, word: 'Rising', fillClass: 'accent', valueClass: '', line: 'Crises turn into wars more often.' },
    { tensionBelow: 75, word: 'High', fillClass: 'bad', valueClass: 'bad', line: 'Crises easily turn into wars, and great powers join them.' },
    { tensionBelow: Infinity, word: 'Extreme', fillClass: 'bad', valueClass: 'bad', line: 'Any crisis may become a war, and great powers join in.' },
];
const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
function countWordOf(count) { return COUNT_WORDS[count] || String(count); }
function warDangerLevelOf(tension) {
    return WAR_DANGER_LEVELS.find(function (level) { return tension < level.tensionBelow; });
}
function warsNowText(level) {
    if (world.worldWar) return 'A world war is under way.';
    const warCount = world.wars.length;
    const crisisCount = world.flashpoints ? world.flashpoints.crises.length : 0;
    const warText = countWordOf(warCount) + (warCount === 1 ? ' war' : ' wars') + ' in the world';
    const crisisText = crisisCount ? ', ' + countWordOf(crisisCount).toLowerCase() + (crisisCount === 1 ? ' crisis' : ' crises') + ' open' : '';
    return warText + crisisText + '. ' + level.line;
}
// One gauge of the console: a line icon, a word, the value; a bar of twenty segments; what it means now. The numbers
// stand in the hover text. The tone (machine, accent, good, bad, or none) colours the icon, the lit segments and the value.
const GAUGE_SEGMENT_COUNT = 20;
const GAUGE_ICON_PATHS = {
    threshold: '<path d="M12 3 L21 20 H3 Z"/><path d="M12 9 V14"/><path d="M12 17 V17.2"/>',
    machine: '<rect x="5" y="7" width="14" height="11"/><path d="M9 7 V4 M15 7 V4 M9 12 h1 M14 12 h1 M9 15 h6"/>',
    war: '<path d="M4 20 L20 4 M14 4 H20 V10 M4 4 L10 10 M14 14 L20 20"/>',
    treaty: '<path d="M6 3 H15 L19 7 V21 H6 Z"/><path d="M9 10 H16 M9 14 H16 M9 18 L11 16 L13 18 L16 15"/>',
};
function gaugeIconSvg(iconName) {
    return '<svg class="gauge-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' + GAUGE_ICON_PATHS[iconName] + '</svg>';
}
function gaugeSegmentsHtml(fillPercent) {
    const litSegmentCount = Math.round(GAUGE_SEGMENT_COUNT * Math.max(0, Math.min(100, fillPercent)) / 100);
    let segmentsHtml = '';
    for (let segmentIndex = 0; segmentIndex < GAUGE_SEGMENT_COUNT; segmentIndex++) segmentsHtml += segmentIndex < litSegmentCount ? '<i class="lit"></i>' : '<i></i>';
    return '<span class="gauge-segments">' + segmentsHtml + '</span>';
}
function gaugeHtml(elementId, iconName, word, valueText, valueClass, fillPercent, toneClass, noteText, hoverText, detailHtml) {
    return '<div class="gauge' + (toneClass ? ' gauge-' + toneClass : '') + '" id="' + elementId + '" title="' + escapeHtml(hoverText) + '">'
        + gaugeIconSvg(iconName) + '<span class="gauge-word">' + escapeHtml(word) + '</span><span class="gauge-value' + (valueClass ? ' ' + valueClass : '') + '">' + escapeHtml(valueText) + '</span>'
        + gaugeSegmentsHtml(fillPercent) + (detailHtml || '')
        + '<span class="gauge-note">' + escapeHtml(noteText) + '</span></div>';
}
function thresholdGaugeHtml() {
    const leadingProgressPercent = world.globals.agiProgress;
    const hoverText = 'Progress to the Threshold: the most advanced AI in the world stands at ' + Math.round(leadingProgressPercent) + ' of 100. At 100 somebody has built a system that improves itself.';
    if (!world.thresholdTurn) {
        return gaugeHtml('gauge-threshold', 'threshold', 'Road to the Threshold', Math.min(99, Math.floor(leadingProgressPercent)) + '%', '', leadingProgressPercent, 'machine',
            'When one system improves itself, machines can begin to take states.', hoverText);
    }
    const holder = world.history && world.history.thresholdHolder ? world.history.thresholdHolder.name : '';
    return gaugeHtml('gauge-threshold', 'threshold', 'Road to the Threshold', 'crossed', '', 100, 'machine',
        'Crossed in ' + yearOfTurnNumber(world.thresholdTurn) + (holder ? ' by ' + holder : '') + '.', hoverText);
}
function machineDangerGaugeHtml() {
    const aiRisk = world.globals.aiRisk;
    const hoverText = 'World AI risk ' + Math.round(aiRisk) + ' of 100 (' + AI_RISK_OF_ORDINARY_DANGER + ' is ordinary). ' + termHoverText('aiRisk') + ' NOW: ' + worldCausesText('aiRisk');
    if (!world.thresholdTurn) {
        return gaugeHtml('gauge-machine-danger', 'machine', 'Machine danger', 'not yet', 'secondary', aiRisk, '',
            'How carelessly AI is built. After the Threshold it sets how fast states fall.', hoverText);
    }
    const dangerFactor = machineDangerFactorOf(aiRisk);
    const factorText = '×' + dangerFactor.toFixed(1);
    const dangerWord = machineDangerWordOf(dangerFactor);
    return gaugeHtml('gauge-machine-danger', 'machine', 'Machine danger', dangerWord + ' ' + factorText, dangerWord === 'high' || dangerWord === 'severe' ? 'bad' : '',
        100 * dangerFactor / MACHINE_DANGER_FACTOR_HIGHEST, 'machine', 'Each state\'s chance of losing control is ' + factorText + ' the ordinary.', hoverText);
}
// ── The end of the age: how far the world is from the one peace that ends it — every great power in the treaty,
//    no machine state, members holding most of the world's AI, for SETTLEMENT_YEARS years — and the fear that drives it. ──
function settlementGaugeHtml() {
    const standing = settlementStandingOf(world);
    const fear = Math.round(world.globals.fear || 0);
    // Before the Threshold, with no treaty and no fear, there is nothing to show.
    if (!world.thresholdTurn && standing.treatyLevel < 0.1 && fear < 5) return '';
    const lines = [];
    // ✔ = the condition holds now; ○ = not yet (as the forks are marked).
    function lineHtml(kindText, valueText, isMet) {
        return '<span class="quarrel-line"><span class="quarrel-kind">' + (isMet ? '✔ ' : '○ ') + escapeHtml(kindText) + '</span><span class="quarrel-chance">' + escapeHtml(valueText) + '</span></span>';
    }
    lines.push(lineHtml('Great powers outside', standing.greatPowersOutside.length ? standing.greatPowersOutside.map(plainNameOf).join(', ') : 'none', !standing.greatPowersOutside.length));
    lines.push(lineHtml('Machine states', String(standing.machineStateCount), standing.machineStateCount === 0));
    lines.push(lineHtml('AI held by members', Math.round(100 * standing.treatyLevel) + '% of ' + Math.round(100 * SETTLEMENT_TREATY_LEVEL) + '%', standing.treatyLevel >= SETTLEMENT_TREATY_LEVEL));
    const fearLine = '<span class="quarrel-line"><span class="quarrel-kind">Fear of the machines</span><span class="quarrel-chance">' + fear + ' of 100</span></span>';
    // The price of waiting: every hand outside the treaty holding a banned system may let it loose.
    const looseCount = looseSystemCountOf(world);
    const holderCount = dangerousHandsOf(world).length - looseCount;
    const dangerParts = [];
    if (holderCount) dangerParts.push(countWordOf(holderCount) + (holderCount === 1 ? ' holder' : ' holders') + ' of banned AI outside the treaty');
    if (looseCount) dangerParts.push(countWordOf(looseCount).toLowerCase() + (looseCount === 1 ? ' system' : ' systems') + ' loose in the world');
    const catastropheLine = dangerParts.length ? '<span class="quarrel-line crisis" title="Each holder of a banned AI system outside the treaty (a state, a company, a machine state) may let it loose: an engineered pandemic, runaway replicators, a launch nobody ordered, an escape. An escaped system is loose in the world until it is hunted down, faster the more of the world keeps the treaty. Only the treaty takes the systems away.">'
        + '<span class="quarrel-kind">AI catastrophe</span><span class="quarrel-chance">' + warPercentText(catastropheChancePerYearOf(world)) + ' a year</span>'
        + '<span class="quarrel-place">' + escapeHtml(dangerParts.join(', ').charAt(0).toUpperCase() + dangerParts.join(', ').slice(1)) + '</span></span>' : '';
    const yearsHeld = standing.since ? Math.floor((world.turn - standing.since) / TURNS_PER_YEAR) : 0;
    const valueText = standing.holds ? 'year ' + (yearsHeld + 1) + ' of ' + SETTLEMENT_YEARS : 'not yet';
    const hoverText = 'The age of AI ends only when every great power governed by people keeps ' + TREATY_NAME + ', no state answers to its machines, and members hold '
        + Math.round(100 * SETTLEMENT_TREATY_LEVEL) + '% of the world\'s AI, for ' + SETTLEMENT_YEARS + ' years. Fear grows with each state the machines take, each war between machines, each AI catastrophe and each nuclear strike; it loosens the treaty\'s conditions and makes governments sign. '
        + 'When every great power has signed, the treaty is the law of the world: the rest must sign or be cut off, and the machine states, without chips or power, break within a few years.';
    return gaugeHtml('gauge-settlement', 'treaty', 'The last day of AIs', valueText, standing.holds ? '' : 'secondary', 100 * standing.treatyLevel, 'good',
        'Ends the age of AI: the whole world in the treaty, for ' + SETTLEMENT_YEARS + ' years.', hoverText, '<span class="quarrel-list">' + lines.join('') + fearLine + catastropheLine + '</span>');
}
// ── War: who may fight whom. The crises open now (they decide within a few seasons), then the quarrels most likely to
//    become crises, with their chance a year. A line that concerns the player is in the colour of acting. The wars under
//    way are in the war strip at the top, and are not repeated here. ──
const WAR_QUARRELS_IN_STATUS = 3;
const WAR_QUARRELS_IN_LEDGER = 50;
const WAR_GAUGE_NOTE = 'World tension raises every quarrel\'s chance; crises turn into wars.';
// The flags stand beside the names where there is room for them (the ledger), not in the narrow status block.
function quarrelPairHtml(aggressorId, targetId, showsFlags) {
    const aggressor = world.countries[aggressorId];
    const target = world.countries[targetId];
    return '<span class="quarrel-pair">' + (showsFlags && aggressor ? flagBadgeHtml(aggressor.flag) + ' ' : '') + escapeHtml(plainTextOf(displayName(world, aggressorId)))
        + ' <span class="quarrel-dash">–</span> ' + escapeHtml(plainTextOf(displayName(world, targetId))) + (showsFlags && target ? ' ' + flagBadgeHtml(target.flag) : '') + '</span>';
}
// A small chance of war is still a chance: below one percent it reads "<1%", not "0%".
function warPercentText(chance) { return chance > 0 && chance < 0.005 ? '<1%' : percent(chance); }
function warOutlookLinesHtml(quarrelCount, showsFlags) {
    const outlook = warOutlookOf(world, quarrelCount);
    const playerId = world.player.id;
    function concernsPlayer(entry) { return entry.aggressorId === playerId || entry.targetId === playerId; }
    const crisisLinesHtml = outlook.openCrises.map(function (crisis) {
        return '<span class="quarrel-line crisis' + (concernsPlayer(crisis) ? ' yours' : '') + '"><span class="quarrel-kind">Crisis</span>' + quarrelPairHtml(crisis.aggressorId, crisis.targetId, showsFlags)
            + '<span class="quarrel-chance">' + 'war ' + percent(crisis.warChanceAtDecision) + ' · ' + (crisis.seasonsToDecision > 0 ? 'decides in ' + seasonsText(crisis.seasonsToDecision) : 'decides now') + '</span>'
            + '<span class="quarrel-place">' + escapeHtml(crisis.place) + '</span></span>';
    }).join('');
    const visibleQuarrels = outlook.likelyQuarrels.filter(function (quarrel) { return Math.round(100 * quarrel.crisisChancePerYear) > 0; });
    const quarrelLinesHtml = visibleQuarrels.map(function (quarrel) {
        return '<span class="quarrel-line' + (concernsPlayer(quarrel) ? ' yours' : '') + '">' + quarrelPairHtml(quarrel.aggressorId, quarrel.targetId, showsFlags)
            + '<span class="quarrel-chance" title="The chance this year that the quarrel flares into a crisis, and that it ends in war">'
            + 'crisis ' + percent(quarrel.crisisChancePerYear) + ' · war ' + warPercentText(quarrel.warChancePerYear) + ' a year</span>'
            + '<span class="quarrel-place">' + escapeHtml(quarrel.place) + '</span></span>';
    }).join('');
    const emptyHtml = !crisisLinesHtml && !quarrelLinesHtml ? '<span class="quarrel-none">No quarrel close to a crisis.</span>' : '';
    return '<span class="quarrel-list">' + crisisLinesHtml + quarrelLinesHtml + emptyHtml + '</span>';
}
function warDangerGaugeHtml() {
    const tension = world.globals.globalTension;
    const level = warDangerLevelOf(tension);
    const hoverText = 'World tension ' + Math.round(tension) + ' of 100. ' + warsNowText(level) + ' ' + termHoverText('globalTension') + ' NOW: ' + worldCausesText('globalTension');
    return gaugeHtml('gauge-war', 'war', 'War', level.word, level.valueClass, tension, level.fillClass, WAR_GAUGE_NOTE, hoverText, warOutlookLinesHtml(WAR_QUARRELS_IN_STATUS, false));
}

// The research under way, in one line of the status block (it opens TECHNOLOGY).
function renderResearchLine() {
    const researchElement = document.getElementById('status-research');
    const researchProject = player().research && player().research.techId ? player().research : null;
    const researchOutput = Math.round(researchOutputOf(world, world.player.id));
    researchElement.title = 'Research: ' + researchOutput + ' points a season. Open TECHNOLOGY to choose what is researched.';
    if (!researchProject) {
        researchElement.innerHTML = '<span class="label">Research</span><span class="status-research-name bad">Nothing in research</span>';
        return;
    }
    const projectCost = researchCostForActor(world, world.player.id, researchProject.techId);
    const seasonsLeft = researchOutput > 0 ? Math.ceil(Math.max(0, projectCost - researchProject.progress) / researchOutput) : null;
    researchElement.innerHTML = '<span class="label">Research</span><span class="status-research-name">' + escapeHtml(TECH_BY_ID[researchProject.techId].name) + '</span>'
        + '<span class="status-research-value">' + percent(Math.min(1, researchProject.progress / projectCost)) + (seasonsLeft === null ? '' : ' · ' + seasonsText(seasonsLeft)) + '</span>';
}

// ── WAITING FOR YOU, bottom right: everything that needs the player now, the most urgent first ──
function waitingItemsNow() {
    const items = [];
    const home = controlWarningHomeOf();
    if (home && home.machineWarning) {
        const movement = machineMovementOf(world, home);
        items.push({ kind: 'Machine movement', name: movement.banner + ' in ' + home.name, line: percent(movement.following) + ' of the people follow it (' + followingChangeText(home) + '); it can rise at ' + percent(RISING_FOLLOWING) + '.', goText: 'Open →', pressScript: 'openControlWarning()' });
    }
    for (const decision of pendingDecisions()) {
        items.push({ kind: 'Decision', name: plainTextOf(decision.title), line: 'Unanswered, one answer is taken for you when the season ends.', goText: 'Answer →', pressScript: 'openDecisions()' });
    }
    if (playerHasFocusTree() && !guideHides('focus')) {
        if (isFocusIdle()) items.push({ kind: 'Focus', name: 'Focus', line: 'No focus under way. Choose one, from your course or AI policy.', goText: 'Choose →', pressScript: 'showTab(\'focus\')' });
    }
    if (!guideHides('tech') && !(player().research && player().research.techId) && !world.player.autoResearch) {
        items.push({ kind: 'Research', name: 'Research', line: 'Nothing in research.', goText: 'Choose →', pressScript: 'showTab(\'tech\')' });
    }
    if (!guideHides('cause') && ageOf(world).id !== 'boom' && !causeOfPlayer(world)) {
        items.push({ kind: 'Cause', name: 'Your cause', line: 'None declared. The game is open: declare one, or leave it.', goText: 'Choose →', pressScript: 'openCause()' });
    }
    return items;
}
function renderWaiting() {
    const element = document.getElementById('waiting');
    const endSeasonButton = document.getElementById('btn-end-season');
    if (!isWorldRunning()) {
        element.innerHTML = '<div class="label">Waiting for you</div><div class="secondary">Your part is over. The ending tells how the world went on.</div>';
        endSeasonButton.classList.remove('is-waiting');
        return;
    }
    const items = waitingItemsNow();
    element.innerHTML = '<div class="label">Waiting for you' + (items.length ? ' · ' + items.length : '') + '</div>'
        + (items.length ? items.map(function (item, itemIndex) {
            return '<button class="waiting-item' + (itemIndex === 0 ? ' waiting-item-first' : '') + '" onclick="' + item.pressScript + '">'
                + '<span class="waiting-kind">' + escapeHtml(item.kind) + '</span><span class="waiting-name">' + escapeHtml(item.name) + '</span><span class="waiting-go">' + item.goText + '</span>'
                + '<span class="waiting-line">' + escapeHtml(item.line) + '</span></button>';
        }).join('') : '<div class="waiting-none">Nothing waits for you.</div>');
    // END SEASON is lit only when it is the thing to do.
    endSeasonButton.classList.toggle('is-waiting', items.length > 0);
}
window.openControlWarning = function () {
    if (!isMomentPageOpen() && controlWarningHomeOf() && controlWarningHomeOf().machineWarning) showMomentPages([CONTROL_WARNING_PAGE_ID], false, refreshAll);
};

function updateHUD() {
    if (!hasPlayer()) return;
    const actor = player();
    // Once the role is lost, or the world has ended, the season no longer advances: the button leads back to the ending.
    document.getElementById('btn-end-season').textContent = isWorldRunning() ? 'End season →' : 'Back to the ending';
    document.getElementById('btn-your-actions').hidden = !isWorldRunning();
    // NEXT YEAR comes after the guided first game, which goes one season at a time.
    document.getElementById('btn-next-year').hidden = !isWorldRunning() || isGuideActive();
    document.getElementById('turn-date').textContent = seasonLabel(world);
    document.getElementById('turn-count').textContent = 'season ' + world.turn;
    document.getElementById('status-age').textContent = phaseOf();
    document.getElementById('status-flag').innerHTML = flagBadgeHtml(actor.flag || actor.icon);
    document.getElementById('role-badge').textContent = actor.name;
    const chosenCause = causeOfPlayer(world);
    document.getElementById('status-cause').textContent = chosenCause ? chosenCause.name : 'No cause declared';
    animateNumber(document.getElementById('pp-val'), Math.floor(actor.powerPoints));
    const netIncome = Math.round(incomeOf(world, world.player.id).net);
    const incomeElement = document.getElementById('pp-income');
    incomeElement.innerHTML = '<span class="big-number-word">Power</span> <span class="' + (netIncome >= 0 ? 'good' : 'bad') + '">' + signed(netIncome, 0) + '</span> a season';
    renderResearchLine();
    document.getElementById('status-world').innerHTML = '<div class="label">The world</div>' + thresholdGaugeHtml() + machineDangerGaugeHtml() + settlementGaugeHtml() + warDangerGaugeHtml();
    renderWarStrip();
    renderWaiting();
    // A gold dot on a tab that needs the player: an idle focus tree on STRATEGY, nothing in research on TECHNOLOGY.
    const isStrategyIdle = isWorldRunning() && playerHasFocusTree() && !guideHides('focus') && isFocusIdle();
    const strategyTab = document.getElementById('tb-strategy');
    strategyTab.innerHTML = 'Strategy' + (isStrategyIdle ? '<span class="tab-dot"></span>' : '');
    strategyTab.title = isStrategyIdle
        ? 'No focus under way: open STRATEGY and choose the next one, from your course or AI policy.'
        : 'Your course: the focus trees, your doctrine, and your cause';
    const isResearchIdle = isWorldRunning() && !guideHides('tech') && !(actor.research && actor.research.techId) && !world.player.autoResearch;
    document.getElementById('tb-tech').innerHTML = 'Technology' + (isResearchIdle ? '<span class="tab-dot"></span>' : '');
}

// kind: 'news' (a line of the world's news), 'technology' (a technology the player gained), or none (what the interface
// says to the player). Only news and technologies are shown under THIS SEASON.
function addMessage(text, type, detailHtml, kind) {
    uiMessages.unshift({ text: text, type: type || '', turn: world ? world.turn : 1, detailHtml: detailHtml || '', kind: kind || '' });
    renderEventLog();
}

// THIS SEASON, bottom left: the three latest lines of the world's news, each with a quiet word for its kind, and the way
// to the full report. The engine's tag ("[SECURITY] World: …") becomes that word; flags are left out of the line.
const NEWS_LINES_SHOWN = 3;
const NEWS_TAG_PATTERN = /^\[([A-Z_ ]+)\]\s*/;
const TECHNOLOGY_PREFIX = 'TECH ACQUIRED: ';
function isNewsMessage(message) {
    if (message.kind) return message.kind === 'news' || message.kind === 'technology';
    // A message kept in a save made before messages had a kind.
    return NEWS_TAG_PATTERN.test(message.text) || message.text.indexOf(TECHNOLOGY_PREFIX) === 0;
}
function newsLinePartsOf(message) {
    let text = withoutFlags(message.text);
    let kindWord = message.kind === 'technology' ? 'Technology' : 'News';
    if (text.indexOf(TECHNOLOGY_PREFIX) === 0) { text = text.slice(TECHNOLOGY_PREFIX.length); kindWord = 'Technology'; }
    const tagMatch = text.match(NEWS_TAG_PATTERN);
    if (tagMatch) {
        kindWord = tagMatch[1].charAt(0) + tagMatch[1].slice(1).toLowerCase().replace(/_/g, ' ');
        text = text.slice(tagMatch[0].length).replace(/^World: /, '');
    }
    return { kindWord: kindWord, text: text };
}
function renderEventLog() {
    const element = document.getElementById('event-log');
    const newsMessages = uiMessages.filter(isNewsMessage).slice(0, NEWS_LINES_SHOWN);
    element.innerHTML = '<div class="label">This season</div>'
        + (newsMessages.length ? newsMessages.map(function (message) {
            const parts = newsLinePartsOf(message);
            return '<div class="news-line ' + message.type + '"><span class="news-kind">' + escapeHtml(parts.kindWord) + '</span><span class="news-text">' + escapeHtml(parts.text) + '</span></div>';
        }).join('') : '<div class="secondary">A quiet season so far.</div>')
        + (lastReportHtml ? '<button class="news-more" onclick="reopenReport()">Full report →</button>' : '');
}

function milestonesHtml() {
    const doctrine = doctrineOf(world, world.player.id);
    if (!doctrine) return '<div class="obj-sub">NO DOCTRINE — choose one in STRATEGY</div>';
    return '<div class="obj-sub">DOCTRINE · ' + escapeHtml(doctrine.name.toUpperCase()) + '</div>'
        + evaluateMilestones(world, world.player.id).map(function (milestone) {
            return '<div class="obj-row"><div class="obj-label">' + (milestone.achieved ? '<span class="obj-met">✔</span> ' : '') + escapeHtml(milestone.label) + '</div>'
                + '<div class="obj-status">' + escapeHtml(milestone.rewardText) + '</div>' + barHtml(milestone.progress, milestone.achieved ? 'done' : 'gold') + '</div>';
        }).join('');
}

function worldCausesText(worldKey) {
    return world.globals.causes ? causesText(world.globals.causes[worldKey]) : '';
}

// One fork as a sentence: the question, its answers, and which way it went or leans.
function forkLineText(worldFork) {
    const branch = worldFork.branches.find(function (candidate) { return candidate.id === worldFork.branchId; });
    return worldFork.question + ' ' + worldFork.branches.map(function (candidate) { return candidate.label; }).join(' / ') + '. ' + (worldFork.isDecided ? 'Decided: ' : 'Leans to: ') + (branch ? branch.label : '') + (worldFork.note ? ' — ' + worldFork.note : '') + '.';
}

// The seven forks in full, one line each (on STRATEGY › aims, where the panel's fork line leads).
function forksListHtml() {
    const finale = FINALES[finaleIdOf(world)];
    return '<div class="dom-section-title" title="The questions at which the world turns. ✔ = decided; ○ = still open, with the way it leans now. Nothing here has to be won.">THE SEVEN FORKS · THE WORLD NOW: ' + escapeHtml(finale.title) + '</div>'
        + forksOf(world).map(function (worldFork) {
            const branch = worldFork.branches.find(function (candidate) { return candidate.id === worldFork.branchId; });
            return '<div class="obj-line' + (worldFork.isDecided ? ' met' : '') + '" title="' + escapeHtml(forkLineText(worldFork)) + '"><span class="obj-mark">' + (worldFork.isDecided ? '✔' : '○') + '</span>'
                + '<span class="obj-label">' + escapeHtml(worldFork.question) + '<span class="obj-status"> · ' + escapeHtml(branch ? branch.label : '') + '</span></span></div>';
        }).join('');
}

// The look and the music follow the age of the world; after the Threshold the status block keeps a rule of the machines' colour.
function syncAgeTheme() {
    if (!world) return;
    const ageId = ageOf(world).id;
    const isPastThreshold = Boolean(world.thresholdTurn);
    document.body.dataset.age = ageId;
    document.body.dataset.threshold = String(isPastThreshold);
    setMusicAge(ageId, isPastThreshold);
}

function refreshAll() {
    syncAgeTheme();
    if (!hasPlayer()) return;
    renderDecisions();
    updateHUD();
    renderWarPanel();
    renderSelfPanel();
    refreshCountryPanel();
    if (activeTab === 'strategy') { renderFocus(); renderStrategy(); }
    if (activeTab === 'domestic') renderDomestic();
    if (activeTab === 'ledger') renderLedger();
    if (activeTab === 'chronicle') renderChronicle();
    if (activeTab === 'tech') { tcDraw(); tcUpdateCard(); renderTechActions(); }
}

// ═══════════════════════════════════════════
//  ACTIONS: buttons, preview, result cards
// ═══════════════════════════════════════════
// The moves on AI itself stand with research on the TECHNOLOGY board, whatever their kind: how far the country pushes AI,
// and the AI Safety Treaty.
const AI_MOVE_ACTION_IDS = ['accelerate_ai', 'restrict_ai', 'ai_safety_treaty', 'dismantle_banned', 'withdraw_from_treaty', 'safety_pledge'];
// Where an action is done. EARTH: what is done to another country, in a war, or on the world stage.
// DOMESTIC: what is built or decided at home. TECH: research and AI. LEDGER: what is done to one corporation or movement.
function placeOfAction(action) {
    if (action.targets === 'foreign_country' || action.targets === 'any_country' || action.targets === 'war') return 'earth';
    // Actions in a civil war are taken in its civil war room only.
    if (action.targets === 'civil_war') return 'civil_war';
    // What is done to one corporation or one movement is done from its entry in the LEDGER.
    if (action.targets === 'own_corporation' || action.targets === 'own_movement') return 'ledger';
    if (action.category === 'technology' || AI_MOVE_ACTION_IDS.includes(action.id)) return 'tech';
    if (action.category === 'diplomacy') return 'earth';
    return 'domestic';
}
const OWN_TARGETS = ['self'];
// The player's own actions of one place, optionally of some kinds only.
function ownOptionsAt(place, categories) {
    return playerActionOptions().filter(function (option) {
        return OWN_TARGETS.includes(option.action.targets) && placeOfAction(option.action) === place
            && (!categories || categories.includes(option.action.category)) && guideAllowsAction(option.action.id);
    });
}
// What the player cannot do yet in one place, with the reason. Nothing in the guided first game, where the list is kept short.
function lockedActionsAt(place, categories) {
    if (isGuideActive()) return [];
    return playerLockedActions().filter(function (entry) {
        return placeOfAction(entry.action) === place && (!categories || categories.includes(entry.action.category))
            && !(entry.action.regimes && !entry.action.regimes.includes(player().regime));
    });
}
// The actions whose lock is explained in words under the button, not only on hover: the actions of the Reckoning, and
// Accelerate AI (a corporation's law may hold it shut). Their requirement is the first thing a player needs to know.
const REASON_SHOWN_ACTION_IDS = ['lobby_regulation', 'cut_off_machine_state', 'organise_inside', 'accelerate_ai', 'ai_safety_treaty', 'safety_pledge', 'ai_megaproject', 'research_sprint', 'open_source_release'];
// An action that is not open yet: its name, and in its hover text what opens it.
function lockedButtonHtml(entry) {
    const reasonText = (/^[A-Z]/.test(entry.reason) ? '' : 'Needs ') + entry.reason;
    const buttonHtml = '<div class="act-btn cant" title="' + escapeHtml(reasonText) + '"><span>🔒 ' + escapeHtml(entry.action.label) + '</span></div>';
    return REASON_SHOWN_ACTION_IDS.includes(entry.action.id) ? withNoteHtml(buttonHtml, reasonText, '') : buttonHtml;
}
// On the panels of the globe a locked action says in words what opens it.
function lockedButtonWithReasonHtml(entry) {
    const reasonText = (/^[A-Z]/.test(entry.reason) ? '' : 'Needs ') + entry.reason;
    return '<div class="act-btn cant"><span class="act-label">🔒 ' + escapeHtml(entry.action.label) + '<span class="act-reason">' + escapeHtml(reasonText) + '</span></span></div>';
}
// A button with a line of words under it, kept together (one cell where buttons stand in a grid).
function withNoteHtml(buttonHtml, noteText, toneClass) {
    return '<div>' + buttonHtml + '<div class="obj-status' + (toneClass ? ' ' + toneClass : '') + '">' + escapeHtml(noteText) + '</div></div>';
}
// What an action can be done with nowhere, or not on this country: the engine's requirement for it.
function requirementTextOf(action) {
    return action.requirementText ? action.requirementText(world, player()) : action.requirement || 'not possible right now';
}
// On another country: the actions of the Reckoning (and Lobby for Regulation) that cannot be done there, locked, with
// what they need. Cut Off and Organise Inside are named only on a machine state, where they belong.
function lockedCountryActionsHtml(country, everyTargetOption) {
    if (isGuideActive()) return '';
    const actorType = actorTypeOf(world, world.player.id);
    return (ACTIONS[actorType] || []).filter(function (action) {
        if (!['lobby_regulation', 'cut_off_machine_state', 'organise_inside'].includes(action.id)) return false;
        if (everyTargetOption.some(function (option) { return option.action.id === action.id; })) return false;
        return action.id === 'lobby_regulation' || isMachineRuled(country);
    }).map(function (action) { return lockedButtonWithReasonHtml({ action: action, reason: requirementTextOf(action) }); }).join('');
}

// The resistance a movement has organised in a machine state (as it stands now, after fading) and the chance of a rising
// that the last success of Organise Inside left (engine/actions.js: organisedResistanceOf, liberationChanceOf).
function machineStateResistanceHtml(country) {
    if (!isMachineRuled(country) || isGuideActive()) return '';
    const resistance = organisedResistanceOf(world, country);
    let html = resistance > 0 ? '<div class="obj-status">Resistance organised here: ' + percent(resistance) + ' (it fades a little every season unless it is renewed)</div>' : '';
    if (playerType() === 'nsa') {
        const risingChance = liberationChanceOf(country);
        html += '<div class="obj-status">' + (risingChance > 0
            ? 'Chance that a success of Organise Inside becomes a rising that takes ' + escapeHtml(nameInSentenceOf(country)) + ' back: <b>' + percent(risingChance) + '</b> (as your last success left it; each success raises it)'
            : 'No resistance organised here yet. Each success of Organise Inside builds it, and with it the chance of a rising.') + '</div>';
    }
    return html;
}

// The action buttons of one section of a board: what can be done, then what is locked and why.
function boardActionsHtml(place, categories, title) {
    const options = ownOptionsAt(place, categories);
    const locked = lockedActionsAt(place, categories);
    if (!options.length && !locked.length) return '';
    return (title ? '<div class="act-hdr">' + title + '</div>' : '') + '<div class="action-grid">'
        + options.map(function (option) { return actionButtonHtml(option); }).join('') + locked.map(lockedButtonHtml).join('') + '</div>';
}
const CATEGORY_TITLES = {
    captured: 'THE GOVERNMENT YOU HOLD', client: 'YOUR CLIENT STATE', diplomacy: 'DIPLOMACY', economy: 'ECONOMY', politics: 'POLITICS', movement: 'THE MOVEMENT', society: 'SOCIETY', culture: 'CULTURE',
    technology: 'TECHNOLOGY', covert: 'COVERT', violence: 'VIOLENCE', military: 'WAR AND ARMS', policy: 'STANDING POLICIES', regime: 'THE REGIME',
};
const SECTIONED_ACTION_COUNT = 7;
// The actions on another country: one open list, under plain headings by kind when it is long.
function sectionedActionsHtml(options) {
    if (isGuideActive() || options.length < SECTIONED_ACTION_COUNT) return options.map(function (option) { return actionButtonHtml(option); }).join('');
    return Object.keys(CATEGORY_TITLES).map(function (category) {
        const inCategory = options.filter(function (option) { return option.action.category === category; });
        return inCategory.length ? '<div class="act-hdr">' + CATEGORY_TITLES[category] + '</div>' + inCategory.map(function (option) { return actionButtonHtml(option); }).join('') : '';
    }).join('') + options.filter(function (option) { return !CATEGORY_TITLES[option.action.category]; }).map(function (option) { return actionButtonHtml(option); }).join('');
}
// The actions of the TECH board, research and AI: a bar under the tree, always in view. What can be done now comes first;
// what cannot says in words what opens it.
function renderTechActions() {
    const element = document.getElementById('tc-actions');
    if (!world) { element.innerHTML = ''; return; }
    const options = ownOptionsAt('tech');
    const locked = lockedActionsAt('tech');
    // Actions that only another doctrine opens are named together in one line, not one box each.
    const lockedByDoctrine = locked.filter(function (entry) { return /^the doctrine /.test(entry.reason); });
    const lockedOtherwise = locked.filter(function (entry) { return !/^the doctrine /.test(entry.reason); });
    const lockedHtml = lockedOtherwise.map(function (entry) {
        const reasonText = (/^[A-Z]/.test(entry.reason) ? '' : 'needs ') + entry.reason;
        return '<div class="act-btn cant tc-locked"><span>🔒 ' + escapeHtml(entry.action.label) + ' <span class="act-reason">· ' + escapeHtml(reasonText) + '</span></span></div>';
    }).join('');
    const doctrineNoteHtml = lockedByDoctrine.length ? '<div class="tc-doctrine-note muted"><span>With another doctrine:</span> ' + lockedByDoctrine.map(function (entry) { return '<span>' + escapeHtml(entry.action.label) + '</span>'; }).join(' · ') + '</div>' : '';
    element.innerHTML = '<div class="act-hdr">Your moves on research and AI</div><div class="tc-actions-row">'
        + (options.length || lockedOtherwise.length ? options.map(function (option) { return actionButtonHtml(option); }).join('') + lockedHtml : '<span class="muted">None is open to you now.</span>')
        + '</div>' + doctrineNoteHtml;
}

function actionOptionsFor(targetIds) {
    const wanted = new Set(targetIds.map(String));
    return playerActionOptions().filter(function (option) { return wanted.has(String(option.targetId)); });
}

function isFavouredByDoctrine(action) {
    const doctrine = doctrineOf(world, world.player.id);
    if (!doctrine) return false;
    return Boolean(action.doctrines && action.doctrines.includes(doctrine.id)) || (doctrine.costFactors || {})[action.id] < 1
        || (doctrine.effectFactors || {})[action.id] > 1 || (doctrine.chanceBonuses || {})[action.id] > 0;
}

function warSuffixOf(warId) {
    const war = world.wars.find(function (candidate) { return candidate.id === Number(warId); });
    return war ? ': ' + world.countries[war.attacker].name + ' – ' + world.countries[war.defender].name : '';
}
// The actions on a war (or on every war, when war is null). Nuclear Strike is offered only to one of the two main
// belligerents of that war, never to a state that only supports a side, and never on DOMESTIC (isOnDomestic).
function warOptionsOf(war, isOnDomestic) {
    return playerActionOptions().filter(function (option) {
        if (option.action.targets !== 'war' || (war && Number(option.targetId) !== war.id) || !guideAllowsAction(option.action.id)) return false;
        if (option.action.id !== 'nuclear_strike') return true;
        const targetWar = world.wars.find(function (candidate) { return candidate.id === Number(option.targetId); });
        return !isOnDomestic && Boolean(targetWar) && (targetWar.attacker === world.player.id || targetWar.defender === world.player.id);
    });
}
// Nuclear Strike takes two presses: the first arms the button ("CONFIRM: this cannot be undone"), the second strikes.
// The button disarms itself after a few seconds.
const NUCLEAR_CONFIRM_SECONDS = 6;
let armedNuclearWarId = null;
let nuclearDisarmTimer = null;
window.armNuclearStrike = function (warId) {
    armedNuclearWarId = String(warId);
    clearTimeout(nuclearDisarmTimer);
    nuclearDisarmTimer = setTimeout(function () { armedNuclearWarId = null; if (world) refreshAll(); }, NUCLEAR_CONFIRM_SECONDS * 1000);
    refreshAll();
};
// suffixOverride: the words after the label instead of the usual target (the war room names only the country, or nothing).
// forecastText: one line under the label of what the move would do (the war room), or nothing.
function actionButtonHtml(option, suffixOverride, forecastText) {
    const actor = player();
    const affordable = option.cost <= actor.powerPoints;
    const chance = actionSuccessChance(world, world.player.id, option.action, option.targetId);
    const targetSuffix = typeof suffixOverride === 'string' ? suffixOverride : option.action.targets === 'own_corporation' || option.action.targets === 'own_movement'
        ? ': ' + plainNameOf(option.targetId) : option.action.targets === 'war' ? warSuffixOf(option.targetId) : '';
    const isNuclearStrike = option.action.id === 'nuclear_strike';
    const isArmed = isNuclearStrike && armedNuclearWarId === String(option.targetId);
    const pressHandler = isNuclearStrike && !isArmed ? 'armNuclearStrike(\'' + option.targetId + '\')' : 'doAction(\'' + option.action.id + '\',\'' + option.targetId + '\')';
    const handlers = ' onmouseenter="previewAction(\'' + option.action.id + '\',\'' + option.targetId + '\',this)" onmouseleave="hidePreview()"'
        + (affordable ? ' onclick="' + pressHandler + '"' : '');
    const buttonHtml = '<div class="act-btn' + (affordable ? '' : ' cant') + '"' + handlers + '>'
        + '<span' + (forecastText ? ' class="act-label"' : '') + '><span>' + (isFavouredByDoctrine(option.action) ? '<span class="act-star">★</span>' : '') + escapeHtml(isArmed ? 'CONFIRM: this cannot be undone' : option.action.label + targetSuffix)
        + (chance < 1 ? '<span class="act-chance">' + percent(chance) + '</span>' : '') + '</span>'
        + (forecastText ? '<span class="act-reason">' + escapeHtml(forecastText) + '</span>' : '') + '</span>'
        + '<span class="act-cost">' + option.cost + ' PP' + (affordable ? '<span class="act-go">▶</span>' : '') + '</span></div>';
    return buttonHtml;
}

const OTHER_CHANGE_TEXTS = {
    warSupport: 'Your forces add to your ally\'s strength for the rest of the war',
    blocPull: 'May pull the country into your bloc', stolenTech: 'May bring home a stolen technology', researchPenalty: 'Slows their research for a year',
    repressionDebt: 'Builds resentment that returns later', treaty: 'Changes who is a member of the AI Safety Treaty',
    programStage: 'The Mars Program advances one stage', allCorporationsShare: 'Every corporation gains market share here',
    conquest: 'Territory and people change hands', leak: 'A technology leaks to the world',
};
const WORLD_LABELS = { aiRisk: 'World AI risk', globalTension: 'World tension', agiProgress: 'Progress to the Threshold' };

// One line of an action's expected changes, in the player's words.
function describeExpectedChange(change) {
    if (change.kind === 'note') return change.text;
    const where = change.countryId && world.countries[change.countryId] ? plainNameOf(change.countryId) + ': ' : '';
    switch (change.kind) {
        case 'param': {
            const display = PARAMETER_DISPLAY[change.key] || { label: change.key, kind: 'index' };
            let amount;
            if (change.key === 'gdp') amount = signed(100 * change.delta, 1) + '%';
            else if (display.kind === 'percent') amount = signed(100 * change.delta, 1) + ' pts';
            else if (display.kind === 'fraction') amount = signed(change.delta, 2);
            else amount = signed(change.delta, Math.abs(change.delta) < 2 ? 1 : 0);
            return where + display.label + ' ' + amount;
        }
        case 'politics': return where + 'support for ' + (change.key === 'ruling' ? 'the ruling ideology' : regimeLabel(change.key)) + ' ' + signed(100 * change.delta, 1) + ' pts';
        case 'followers': return where + world.nonStateActors[change.key].name + ' followers ' + signed(100 * change.delta, 2) + ' pts';
        case 'world': return (WORLD_LABELS[change.key] || change.key) + ' ' + signed(change.delta, 1);
        case 'share': return where + world.corporations[change.key].name + ' market share ' + signed(change.delta, 1) + ' pts';
        case 'softPower': return 'Your soft power in ' + (change.toId === 'all' ? 'every country' : plainNameOf(change.toId)) + ' ' + signed(change.delta, 1);
        case 'research': return 'Research ' + signed(change.delta, 0) + ' points';
        case 'sanction': return 'Sanctions on ' + plainNameOf(change.toId) + ' for ' + Math.round(change.delta / 4) + ' years';
        case 'dependence': return plainNameOf(change.toId) + ': dependence on you ' + signed(change.delta, 0) + ' (a client at 100)';
        case 'influence': if (change.delta < 0) return where + 'your influence ' + signed(change.delta, 0) + ' (spent)';
            return where + 'your influence up to ' + signed(change.delta, 0) + ' (captured at ' + CAPTURE_INFLUENCE + '; less in large economies, and less the more you already hold)';
        case 'powerPoints': return signed(change.delta, 0) + ' power points';
        case 'privateArmy': return 'Private army ' + signed(change.delta, 0);
        case 'regime': return change.delta > 0 ? 'Victory may bring ' + regimeLabel(change.key) + ' to ' + plainNameOf(change.countryId) : null;
        case 'bannedCorporation': return where + world.corporations[change.key].name + ' is banned';
        case 'bannedNonState': return where + world.nonStateActors[change.key].name + ' is banned';
        default: return OTHER_CHANGE_TEXTS[change.kind] || null;
    }
}

window.previewAction = function (actionId, targetId, element) {
    if (!world) return;
    const option = listAvailableActions(world, world.player.id).find(function (candidate) { return candidate.action.id === actionId && String(candidate.targetId) === String(targetId); });
    if (!option) return;
    const chance = actionSuccessChance(world, world.player.id, option.action, option.targetId);
    let lines = [];
    try {
        lines = expectedChangesOf(world, world.player.id, option.action, option.targetId).map(describeExpectedChange).filter(Boolean);
    } catch (error) { lines = []; }
    const preview = document.getElementById('action-preview');
    preview.innerHTML = '<div class="pv-title">' + escapeHtml(option.action.label) + '</div><div class="pv-desc">' + escapeHtml(option.action.description) + '</div>'
        + '<div class="pv-line">Cost <b>' + option.cost + ' PP</b> of ' + Math.floor(player().powerPoints) + (chance < 1 ? ' · success chance <b>' + percent(chance) + '</b>' : ' · certain') + '</div>'
        + (isFavouredByDoctrine(option.action) ? '<div class="pv-line"><span class="act-star">★</span>favoured by your doctrine</div>' : '')
        + techAtWorkHtml(option)
        + (lines.length ? '<div class="pv-head">IF IT SUCCEEDS</div>' + lines.slice(0, 9).map(function (line) { return '<div class="pv-line">' + escapeHtml(line) + '</div>'; }).join('') : '');
    preview.classList.remove('off');
    const box = element.getBoundingClientRect();
    const left = box.left > 330 ? box.left - 312 : box.right + 12;
    preview.style.left = Math.max(8, left) + 'px';
    preview.style.top = Math.max(60, Math.min(window.innerHeight - preview.offsetHeight - 60, box.top - 20)) + 'px';
};
// The technologies that change this action now: the player's own, and the target's defences.
function techAtWorkHtml(option) {
    const target = option.action.targets === 'foreign_country' || option.action.targets === 'any_country' ? world.countries[option.targetId] : null;
    const rowsAtWork = techRowsAtWorkOn(player(), target, option.action.id).filter(function (entry) { return !entry.row.opens; });
    if (!rowsAtWork.length) return '';
    return '<div class="pv-head">TECHNOLOGY AT WORK</div>' + rowsAtWork.map(function (entry) {
        const techName = TECH_BY_ID[entry.techId] ? TECH_BY_ID[entry.techId].name : entry.techId;
        const isGoodForPlayer = entry.isAgainst ? !isTechRowGood(entry.row) : isTechRowGood(entry.row);
        return '<div class="pv-line">' + escapeHtml((entry.isAgainst ? 'Their ' : 'Your ') + techName + ': ') + '<span class="' + (isGoodForPlayer ? 'good' : 'bad') + '">'
            + escapeHtml(techRowPhrasesOf(entry.row).join(', ')) + '</span></div>';
    }).join('');
}
window.hidePreview = function () { document.getElementById('action-preview').classList.add('off'); };

// The result card of an action is weighed: what changed for the world first (AI risk, the treaties, tension), then the
// player's own, then the rest; three lines are shown, and the smaller changes are folded behind a click.
const RESULT_CARD_LINE_COUNT = 3;
const RESULT_CARD_FOLDED_LINE_COUNT = 12;
const UNFOLDED_CARD_SECONDS = 15;
function treatyChangesOf(treatyLevelBefore, treatyLevelAfter, wasPlayerMember, isPlayerMember) {
    const changes = [];
    function percentChangeText(before, after) { return Math.round(100 * before) + '% → ' + Math.round(100 * after) + '% (' + signed(Math.round(100 * (after - before)), 0) + ')'; }
    if (Math.round(100 * treatyLevelAfter) !== Math.round(100 * treatyLevelBefore)) {
        changes.push({ subjectId: 'world', subject: '🌐 World', name: 'World AI held by treaty members', text: percentChangeText(treatyLevelBefore, treatyLevelAfter), tone: treatyLevelAfter > treatyLevelBefore ? 'good' : 'bad', weight: 3.5 });
    }
    if (wasPlayerMember !== isPlayerMember) {
        changes.push({ subjectId: 'self', subject: displayName(world, world.player.id), name: 'AI Safety Treaty', text: isPlayerMember ? 'you are a member' : 'you are no longer a member', tone: 'neutral', weight: 6 });
    }
    return changes;
}
function isPlayersOwnChange(change) {
    return change.subjectId === 'self' || change.subjectId === world.player.id || (player().home && change.subjectId === player().home);
}
function weighedChangeLinesHtml(changes) {
    function rankOf(change) { return change.subjectId === 'world' ? 0 : isPlayersOwnChange(change) ? 1 : 2; }
    const sorted = changes.slice().sort(function (first, second) { return rankOf(first) - rankOf(second) || second.weight - first.weight; });
    function lineHtml(change) {
        return '<div class="stat toast-line"><span class="stat-k">' + escapeHtml(changeWordOf(change)) + '</span><span class="stat-v tone-' + change.tone + '">' + escapeHtml(change.text) + '</span></div>';
    }
    const smallerChanges = sorted.slice(RESULT_CARD_LINE_COUNT);
    let html = sorted.slice(0, RESULT_CARD_LINE_COUNT).map(lineHtml).join('');
    if (smallerChanges.length) {
        const hiddenCount = smallerChanges.length - RESULT_CARD_FOLDED_LINE_COUNT;
        html += '<details onclick="event.stopPropagation()"><summary class="toast-line tone-neutral">and ' + smallerChanges.length + ' smaller ' + (smallerChanges.length === 1 ? 'change' : 'changes') + '</summary>'
            + smallerChanges.slice(0, RESULT_CARD_FOLDED_LINE_COUNT).map(lineHtml).join('')
            + (hiddenCount > 0 ? '<div class="toast-line tone-neutral">… and ' + hiddenCount + ' more</div>' : '') + '</details>';
    }
    return html;
}

// A number in the HUD counts to its new value instead of jumping, and flashes in the colour of the change.
function animateNumber(element, targetValue) {
    const startValue = Number(element.dataset.shownValue === undefined ? targetValue : element.dataset.shownValue);
    element.dataset.shownValue = targetValue;
    if (startValue === targetValue) { element.textContent = targetValue; return; }
    const startTime = performance.now();
    const durationMilliseconds = 600;
    element.classList.remove('num-up', 'num-down');
    element.classList.add(targetValue > startValue ? 'num-up' : 'num-down');
    function step(now) {
        if (Number(element.dataset.shownValue) !== targetValue) return;
        // A frame can be stamped a little before the count began: never a fraction below 0, which would overshoot.
        const fraction = Math.max(0, Math.min(1, (now - startTime) / durationMilliseconds));
        const eased = 1 - Math.pow(1 - fraction, 3);
        element.textContent = Math.round(startValue + (targetValue - startValue) * eased);
        if (fraction < 1) requestAnimationFrame(step);
        else element.classList.remove('num-up', 'num-down');
    }
    requestAnimationFrame(step);
}

// A number that rises from an element and fades: the cost leaving the treasury, the reward arriving.
function showFloatingNumber(anchorElement, text, toneClass) {
    const box = anchorElement.getBoundingClientRect();
    const floating = document.createElement('div');
    floating.className = 'float-num ' + toneClass;
    floating.textContent = text;
    floating.style.left = (box.left + box.width / 2) + 'px';
    floating.style.top = (box.bottom + 4) + 'px';
    document.body.appendChild(floating);
    setTimeout(function () { floating.remove(); }, 1500);
}

function pulseElement(elementId, pulseClass) {
    const element = document.getElementById(elementId);
    element.classList.remove(pulseClass);
    void element.offsetWidth;
    element.classList.add(pulseClass);
}

// A result card in the middle of the screen: it pops in, its lines arrive one after another, and it drifts away.
function showToast(html, toastClass, lifetimeSeconds) {
    const toast = document.createElement('div');
    toast.className = 'toast ' + (toastClass || '');
    toast.innerHTML = html;
    const lines = toast.querySelectorAll('.toast-subject, .toast-line, .toast-obj');
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) lines[lineIndex].style.animationDelay = (150 + 70 * lineIndex) + 'ms';
    function dismiss() {
        if (toast.classList.contains('leaving')) return;
        toast.classList.add('leaving');
        setTimeout(function () { toast.remove(); }, 380);
    }
    toast.onclick = dismiss;
    const container = document.getElementById('toasts');
    container.appendChild(toast);
    while (container.children.length > 2) container.firstChild.remove();
    let dismissTimer = setTimeout(dismiss, 1000 * (lifetimeSeconds || 6));
    // Unfolding the smaller changes gives the card time to be read.
    const foldedPart = toast.querySelector('details');
    if (foldedPart) foldedPart.addEventListener('toggle', function () { clearTimeout(dismissTimer); dismissTimer = setTimeout(dismiss, 1000 * UNFOLDED_CARD_SECONDS); });
}

function showMilestoneToasts(milestones) {
    for (const milestone of milestones || []) {
        showToast('<div class="toast-head"><span>★ MILESTONE — ' + escapeHtml(milestone.doctrineName) + '</span><span class="toast-cost tone-good">' + escapeHtml(milestone.rewardText) + '</span></div>'
            + '<div class="toast-line">' + escapeHtml(milestone.label) + '</div>', 'gold', 9);
        playSound('milestone');
        showFloatingNumber(document.getElementById('pp-val'), milestone.rewardText.split(',')[0], 'tone-good');
        addMessage('★ MILESTONE: ' + milestone.label + ' (' + milestone.rewardText + ')', 'hi');
    }
}

window.doAction = function (actionId, targetId) {
    if (!world || world.status !== 'running') return;
    window.hidePreview();
    const treatyLevelBefore = treatyLevelOf(world);
    const wasPlayerMember = isTreatyMember(world, world.player.id);
    const result = performAction(world, world.player.id, actionId, targetId);
    if (actionId === 'nuclear_strike') { armedNuclearWarId = null; clearTimeout(nuclearDisarmTimer); }
    if (!result.ok) { addMessage(result.text, 'crit'); playSound('fail'); return; }
    addMessage(result.text + ' (−' + result.cost + ' PP)', result.success ? 'hi' : 'crit');
    playSound(result.success ? 'success' : 'fail');
    showFloatingNumber(document.getElementById('pp-val'), '−' + result.cost + ' PP', 'tone-bad');
    const progressChange = isOwnSideTheCause() ? Math.round(1000 * (result.objectiveProgressAfter - result.objectiveProgressBefore)) / 10 : 0;
    const treatyChanges = treatyChangesOf(treatyLevelBefore, treatyLevelOf(world), wasPlayerMember, isTreatyMember(world, world.player.id));
    const changes = treatyChanges.concat(result.changes);
    showToast('<div class="toast-head"><span>' + (result.success ? '✔ ' : '✘ ') + escapeHtml(result.label) + (result.success ? '' : ' — FAILED') + (result.chance < 1 ? ' <span class="act-chance">(' + percent(result.chance) + ' chance)</span>' : '')
        + '</span><span class="toast-cost">−' + result.cost + ' PP</span></div>'
        + (result.detail ? '<div class="toast-line tone-neutral">' + escapeHtml(result.detail) + '</div>' : '')
        + (changes.length ? weighedChangeLinesHtml(changes) : '<div class="toast-line tone-neutral">No visible change.</div>')
        + (Math.abs(progressChange) >= 0.1 ? '<div class="toast-obj">Your cause · ' + escapeHtml(evaluateObjective(world, world.player.id).title) + ' ' + signed(progressChange, 1) + ' points → ' + percent(result.objectiveProgressAfter) + '</div>' : ''),
        result.success ? '' : 'fail');
    if (Math.abs(progressChange) >= 0.1) pulseElement('status-block', progressChange > 0 ? 'pulse-good' : 'pulse-bad');
    showMilestoneToasts(result.milestones);
    if (world.status !== 'running') showEnding();
    showNewHeadlines();
    syncWarArcs();
    refreshAll();
    guideEvent('action');
};

// ═══════════════════════════════════════════
//  YOUR ACTIONS PANEL AND COUNTRY PANEL
// ═══════════════════════════════════════════
// Questions the world puts to the player: each with its answers, their price and what they do.
// ── Decisions: what the world puts to the player has a box of its own, one decision at a time. ──
// A decision set aside with DECIDE LATER stays out of the way until the player opens it again; the set belongs to one world.
let postponedDecisionIds = new Set();
let postponedDecisionWorld = null;

function pendingDecisions() {
    return world && world.status === 'running' && !guideHides('decisions') ? listDecisions(world) : [];
}

function postponedDecisionIdsNow() {
    if (postponedDecisionWorld !== world) { postponedDecisionWorld = world; postponedDecisionIds = new Set(); }
    return postponedDecisionIds;
}

// One line in the season report when a decision waits; its CONTINUE opens the decision.
function decisionsNoteHtml() {
    const decisions = pendingDecisions();
    if (!decisions.length) return '';
    const firstTitle = plainTextOf(decisions[0].title);
    const waitingText = decisions.length === 1 ? 'A decision waits: ' + firstTitle + '.' : decisions.length + ' decisions wait, the first: ' + firstTitle + '.';
    return '<div class="report-waiting">' + escapeHtml(waitingText) + ' Continue opens it.</div>';
}

// The head of the box for the questions of the later ages; the others read "A decision".
const DECISION_KIND_HEADS = {
    threshold: 'A moment of the world · your answer', recognition: 'A machine state asks to be recognised', common_front: 'The common front',
    home_machine_rule: 'Your home under machine rule', world_war: 'The world war',
};
// The question's context: its first sentences up to this many characters in view, the rest behind a fold.
const DECISION_LEAD_CHARACTERS = 170;
function decisionContextHtml(text) {
    const sentences = String(text).match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) || [String(text)];
    let leadText = sentences[0];
    let sentenceIndex = 1;
    while (sentenceIndex < sentences.length && (leadText + sentences[sentenceIndex]).length <= DECISION_LEAD_CHARACTERS) { leadText += sentences[sentenceIndex]; sentenceIndex++; }
    const restText = sentences.slice(sentenceIndex).join('').trim();
    return '<div class="secondary decision-lead">' + escapeHtml(leadText.trim()) + '</div>' + (restText ? foldHtml('More', '<div class="secondary">' + escapeHtml(restText) + '</div>') : '');
}
// What an answer does, in short lines: its effect text cut at its semicolons and sentences.
function answerEffectLinesOf(effectText) {
    return String(effectText).split(/;\s+|\.\s+(?=\S)/).map(function (part) { return part.trim().replace(/\.$/, ''); }).filter(Boolean)
        .map(function (part) { return part.charAt(0).toUpperCase() + part.slice(1); });
}
// The result of the answer just given, shown in the dialog until the player goes on: null when there is none.
let decisionResultShown = null;
function decisionResultHtml(result) {
    // How the dice fell: for an answer that may work, whether it did; for a risk it took, whether it came true.
    const rollsHtml = result.rolls.map(function (roll) {
        const chanceText = Math.round(100 * roll.chance) + '%';
        const isGood = roll.kind === 'success' ? roll.happened : !roll.happened;
        const text = roll.kind === 'success' ? (roll.happened ? 'It worked' : 'It failed') + ' (' + chanceText + ' chance)'
            : (roll.happened ? 'The risk came true' : 'The risk passed') + ' (' + chanceText + ' risk)';
        return '<div class="decision-outcome ' + (isGood ? 'good' : 'bad') + '">' + text + '</div>';
    }).join('');
    const changesHtml = result.changes.length ? '<div class="section-label">Changed now</div>' + result.changes.map(function (change) {
        return '<div class="stat"><span class="stat-k">' + escapeHtml(change.label) + '</span><span class="stat-v' + (change.isGood === true ? ' good' : change.isGood === false ? ' bad' : '') + '">' + escapeHtml(change.valueText) + '</span></div>';
    }).join('') : '';
    return '<div class="dialog-head"><span class="label decision-kind">Your answer</span></div>'
        + '<div class="dialog-body"><div class="title decision-title">' + escapeHtml(plainTextOf(result.label)) + '</div>'
        + '<div class="muted">' + escapeHtml(plainTextOf(result.title)) + (result.cost ? ' · ' + result.cost + ' PP' : '') + '</div>'
        + rollsHtml + '<div class="decision-story">' + escapeHtml(plainTextOf(result.text)) + '.</div>' + changesHtml + '</div>'
        + '<div class="dialog-foot"><span></span><button class="button button-primary" id="decision-result-continue" onclick="closeDecisionResult()">Continue</button></div>';
}
window.closeDecisionResult = function () {
    decisionResultShown = null;
    renderDecisionDialog();
    showReportAfterDecisions();
};

function renderDecisionDialog() {
    const dialog = document.getElementById('decision-dialog');
    if (decisionResultShown) {
        dialog.className = 'dialog decision-result';
        dialog.innerHTML = decisionResultHtml(decisionResultShown);
        dialog.classList.remove('off');
        return;
    }
    const isReportOpen = !document.getElementById('report').classList.contains('off');
    const postponedIds = postponedDecisionIdsNow();
    const everyDecision = pendingDecisions();
    const waitingDecisions = everyDecision.filter(function (decision) { return !postponedIds.has(decision.id); });
    if (!waitingDecisions.length || isReportOpen || isSpeechBoxOpen() || isMomentPageOpen()) { dialog.classList.add('off'); return; }
    const decision = waitingDecisions[0];
    const answeredPosition = everyDecision.length - waitingDecisions.length + 1;
    const defaultChoice = decision.options.find(function (choice) { return choice.id === decision.defaultOptionId; });
    // The Threshold wears the colour of its moment; a question of four or five answers lays them out in two columns.
    dialog.className = 'dialog' + (decision.kind === 'threshold' ? ' moment-threshold' : '') + (decision.options.length > 3 ? ' many-answers' : '');
    dialog.innerHTML = '<div class="dialog-head"><span class="label decision-kind">' + escapeHtml(DECISION_KIND_HEADS[decision.kind] || 'A decision') + '</span>'
        + (everyDecision.length > 1 ? '<span class="label">' + answeredPosition + ' of ' + everyDecision.length + '</span>' : '') + '</div>'
        + '<div class="dialog-body"><div class="title decision-title">' + escapeHtml(plainTextOf(decision.title)) + '</div>' + decisionContextHtml(plainTextOf(decision.text))
        + '<div class="answers">' + decision.options.map(function (choice) {
            const isDefault = choice.id === decision.defaultOptionId;
            return '<button class="answer"' + (choice.affordable ? '' : ' disabled title="Not enough power points"') + ' onclick="answerDecision(' + decision.id + ',\'' + choice.id + '\')">'
                + '<span class="answer-head"><span class="strong">' + escapeHtml(plainTextOf(choice.label)) + '</span><span class="answer-cost' + (choice.cost ? '' : ' muted') + '">' + (choice.cost ? choice.cost + ' PP' : 'free') + '</span></span>'
                + answerEffectLinesOf(plainTextOf(choice.effect)).map(function (line) { return '<span class="answer-line">' + escapeHtml(line) + '</span>'; }).join('')
                + (isDefault ? '<span class="label answer-default">If you do not answer</span>' : '') + '</button>';
        }).join('') + '</div></div>'
        + '<div class="dialog-foot"><span class="muted">' + (defaultChoice ? 'Unanswered, “' + escapeHtml(plainTextOf(defaultChoice.label)) + '” is taken when the season ends.' : '') + '</span>'
        + '<button class="button button-quiet" onclick="postponeDecision(' + decision.id + ')">Decide later</button></div>';
    dialog.classList.remove('off');
}

function renderDecisions() {
    const reportSlot = document.getElementById('report-decisions');
    if (reportSlot) reportSlot.innerHTML = decisionsNoteHtml();
    renderReportButton();
    renderDecisionDialog();
}

window.postponeDecision = function (decisionId) {
    postponedDecisionIdsNow().add(decisionId);
    renderDecisionDialog();
    addMessage('The decision waits under WAITING FOR YOU until the season ends.', 'hi');
    showReportAfterDecisions();
};
window.openDecisions = function () {
    postponedDecisionIdsNow().clear();
    renderDecisionDialog();
};

window.answerDecision = function (decisionId, optionId) {
    if (!world || world.status !== 'running') return;
    const result = resolveDecision(world, decisionId, optionId);
    if (!result.ok) { addMessage(result.text, 'crit'); return; }
    addMessage(result.label.toUpperCase() + ': ' + result.text, 'hi');
    // The dialog tells what came of the answer before the next question or the season's report.
    decisionResultShown = result;
    const isWorse = result.rolls.some(function (roll) { return roll.kind === 'success' ? !roll.happened : roll.happened; });
    playSound(isWorse ? 'fail' : 'season');
    refreshAll();
    autosave();
    renderDecisionDialog();
};

// ON THE WORLD STAGE opens from the menu or the player's own flag. In the guided first game the few actions there are stay
// together on the globe, open from the start. selfPanelChoice: null = that default, true or false = the player's choice.
let selfPanelChoice = null;
function isSelfPanelWanted() { return selfPanelChoice === null ? isGuideActive() : selfPanelChoice; }
function renderSelfPanel() {
    const element = document.getElementById('panel-self');
    const countryPanelOpen = !document.getElementById('panel-country').classList.contains('off');
    if (!isWorldRunning() || !hasPlayer() || activeTab !== 'earth' || countryPanelOpen || !isSelfPanelWanted()) { element.classList.add('off'); return; }
    element.classList.remove('off');
    const everyOwnOption = playerActionOptions().filter(function (option) {
        return option.action.targets === 'self' || option.action.targets === 'own_corporation' || option.action.targets === 'own_movement';
    });
    const ownOptions = everyOwnOption.filter(function (option) { return guideAllowsAction(option.action.id); });
    // In the guided first game the few actions there are stay together on the globe.
    if (isGuideActive()) {
        element.innerHTML = '<div class="p-head"><div class="p-name title">Your actions</div><button class="panel-close" onclick="toggleSelfPanel()" title="Close">✕</button></div>'
            + '<div class="act-hint">Click an action to do it. Rest the pointer on one to see what it changes.</div>'
            + (guideHides('inspect') ? '' : '<div class="act-hint secondary">To act abroad, click a country on the globe.' + (guideHides('milestones') ? '' : ' ★ = favoured by your doctrine.') + '</div>')
            + ownOptions.map(function (option) { return actionButtonHtml(option); }).join('')
            + laterActionsNoteHtml(everyOwnOption.length - ownOptions.length);
        return;
    }
    // Afterwards the globe holds what concerns the world; home is DOMESTIC, research is TECH.
    const stageOptions = ownOptionsAt('earth').concat(warOptionsOf(null));
    // Locked here: what is done at home or in a war, and the actions on other countries that the Reckoning opens
    // (or Lobby for Regulation), which can be done on no country yet; each says what it needs.
    const lockedOnStage = lockedActionsAt('earth').filter(function (entry) {
        return entry.action.targets === 'self' || entry.action.targets === 'war' || REASON_SHOWN_ACTION_IDS.includes(entry.action.id);
    });
    const domesticCount = ownOptionsAt('domestic').length;
    const techCount = ownOptionsAt('tech').length;
    element.innerHTML = '<div class="p-head"><div class="p-name title">On the world stage</div><button class="panel-close" onclick="toggleSelfPanel()" title="Close">✕</button></div>'
        + '<div class="act-hint">What you can do beyond your borders. To act on a country, click it on the globe.' + (playerType() === 'state' ? ' Your own country opens DOMESTIC.' : '') + ' ★ = favoured by your doctrine.</div>'
        + stageOptions.map(function (option) { return actionButtonHtml(option); }).join('')
        + lockedOnStage.map(lockedButtonWithReasonHtml).join('')
        + '<div class="act-hdr act-hdr-self">Elsewhere</div>'
        + '<div class="panel-links"><button class="button" onclick="showTab(\'domestic\')">Domestic · ' + domesticCount + (domesticCount === 1 ? ' action' : ' actions') + ' at home</button>'
        + '<button class="button" onclick="showTab(\'tech\')">Technology · ' + techCount + (techCount === 1 ? ' action' : ' actions') + ' on research</button></div>';
}

// In the guided first game: how many actions are still to come, so that the short list is not mistaken for the whole game.
function laterActionsNoteHtml(heldBackCount) {
    if (!isGuideActive() || heldBackCount <= 0) return '';
    return '<div class="stat-na">' + heldBackCount + ' more ' + (heldBackCount === 1 ? 'action arrives' : 'actions arrive') + ' in the coming seasons, a few at a time.</div>';
}
window.toggleSelfPanel = function () {
    if (activeTab !== 'earth') { selfPanelChoice = true; window.showTab('earth'); return; }
    selfPanelChoice = document.getElementById('panel-self').classList.contains('off');
    if (selfPanelChoice) window.closeCountryPanel();
    renderSelfPanel();
};

// ── A country's panel: the name and the regime, one line on how it stands with you, what you can do there, and its
//    numbers behind DETAILS (two columns, a word before every number) ──
function statRowHtml(word, valueText, valueClass, isWide) {
    return '<div class="stat' + (isWide ? ' wide' : '') + '"><span class="stat-k">' + escapeHtml(word) + '</span><span class="stat-v' + (valueClass ? ' ' + valueClass : '') + '">' + escapeHtml(String(valueText)) + '</span></div>';
}
function countryStatsHtml(country) {
    const isFogged = isFoggedForPlayer(country);
    let html = statRowHtml('Economy', '$' + Math.round(country.gdp).toLocaleString() + 'B')
        + statRowHtml('Growth', signed(100 * country.gdpGrowth, 1) + '%', country.gdpGrowth >= 0 ? 'good' : 'bad')
        + statRowHtml('People', Math.round(country.population) + 'M')
        + statRowHtml('Military', Math.round(country.military))
        + statRowHtml('AI adoption', percent(country.aiAdoption))
        + statRowHtml('Unemployment', (100 * country.unemployment).toFixed(1) + '%')
        + statRowHtml('Legitimacy', Math.round(isFogged ? reportedLegitimacyOf(country) : country.legitimacy) + (isFogged ? ' reported' : ''))
        + statRowHtml('Unrest', Math.round(isFogged ? reportedUnrestOf(country) : country.unrest) + (isFogged ? ' reported' : ''))
        + statRowHtml('Revolt a year', percent(revolutionProbability(country)))
        + statRowHtml('Tradition', Math.round(country.tradition) + ' (' + signed(country.traditionChange, 1) + ')')
        + statRowHtml('AI policy', country.aiPolicy.toFixed(2))
        + statRowHtml('Surveillance', Math.round(country.surveillance))
        + statRowHtml('Democracy support', percent(country.politics.democracy));
    if (isAutocracy(country)) html += statRowHtml('Regime fragility', percent(regimeFragility(country)));
    if (isAutocracy(country)) html += negotiatedTransitionRowHtml(country, isFogged);
    if (country.stateCreed) html += statRowHtml('State creed', world.nonStateActors[country.stateCreed].name, '', true);
    if (country.lowProfile) html += statRowHtml('Low profile', 'growing quietly', '', true);
    for (const war of world.wars.filter(function (candidate) { return candidate.attacker === country.id || candidate.defender === country.id; })) {
        const enemyId = war.attacker === country.id ? war.defender : war.attacker;
        html += statRowHtml(war.attacker === country.id ? 'Attacking' : 'Defending against', plainNameOf(enemyId), 'bad', true);
    }
    return html;
}

// How far an autocracy is from negotiating its way to democracy: what is still missing, or the chance once nothing is.
// Under fog it is judged on the legitimacy the regime reports, as the row above it shows.
function negotiatedTransitionRowHtml(country, isFogged) {
    const legitimacyShown = Math.round(isFogged ? reportedLegitimacyOf(country) : country.legitimacy);
    const legitimacyNeeded = Math.round(negotiatedTransitionLegitimacyOf(country));
    const missing = [];
    if (country.politics.democracy <= NEGOTIATED_TRANSITION_DEMOCRACY_SHARE) missing.push('democracy support over ' + percent(NEGOTIATED_TRANSITION_DEMOCRACY_SHARE) + ' (now ' + percent(country.politics.democracy) + ')');
    if (legitimacyShown >= legitimacyNeeded) missing.push('legitimacy under ' + legitimacyNeeded + ' (now ' + legitimacyShown + (isFogged ? ' reported' : '') + '; the bar rises with democracy support)');
    const unrestShown = Math.round(isFogged ? reportedUnrestOf(country) : country.unrest);
    if (unrestShown <= NEGOTIATED_TRANSITION_UNREST) missing.push('unrest over ' + NEGOTIATED_TRANSITION_UNREST + ' (now ' + unrestShown + (isFogged ? ' reported' : '') + ')');
    const text = missing.length ? 'needs ' + missing.join(' and ') : (isFogged ? 'may be under way: ' : 'under way: ') + percent(NEGOTIATED_TRANSITION_CHANCE_PER_YEAR) + ' a year';
    return statRowHtml('Peaceful transition', text, missing.length ? '' : 'good', true);
}

// One line in plain words: how the country stands with the player.
function relationLineOf(country) {
    const playerId = world.player.id;
    const parts = [];
    const isAtWarWithPlayer = world.wars.some(function (war) {
        return (war.attacker === country.id && war.defender === playerId) || (war.defender === country.id && war.attacker === playerId);
    });
    if (isAtWarWithPlayer) parts.push('At war with you');
    if (isTreatyMember(world, country.id)) parts.push('AI Safety Treaty member');
    else if (rivalsOf(world, playerId).includes(country.id)) parts.push('Your rival');
    if (playerType() === 'state') {
        const dependenceOnPlayer = (country.dependence || {})[playerId] || 0;
        if (country.patron === playerId) parts.push('your client: it pays you tribute');
        else if (country.patron) parts.push('client of ' + plainNameOf(country.patron));
        else if (country.bloc === playerId) parts.push('in your bloc');
        else if (country.bloc && country.bloc === player().bloc) parts.push('in your bloc, led by ' + plainNameOf(country.bloc));
        else if (country.bloc && country.bloc !== country.id) parts.push('in the bloc of ' + plainNameOf(country.bloc));
        else if (!country.bloc) parts.push('in no bloc');
        if (dependenceOnPlayer > 0 && country.patron !== playerId) parts.push('depends on you ' + Math.round(dependenceOnPlayer) + ' of 100');
    } else if (playerType() === 'corporation') {
        const influence = corporateInfluenceIn(player(), country.id);
        if (player().bannedIn[country.id]) parts.push('you are banned here');
        parts.push('your market share ' + (player().shares[country.id] || 0).toFixed(1) + '%');
        parts.push(influence >= CAPTURE_INFLUENCE ? 'its government is yours' : 'your influence ' + Math.round(influence) + ' of ' + CAPTURE_INFLUENCE);
    } else {
        parts.push('your followers ' + (100 * (country.followers[playerId] || 0)).toFixed(1) + '%');
        if (player().bannedIn[country.id]) parts.push('banned here');
        if (player().sanctuary === country.id) parts.push('your sanctuary');
        if (crisisWindowFactor(world, country.id) > 1) parts.push('a crisis: your actions ×' + crisisWindowFactor(world, country.id).toFixed(1));
    }
    const line = parts.join(' · ');
    return line.charAt(0).toUpperCase() + line.slice(1) + '.';
}

// A ruler who governs by fear is told what he wants to hear about his own country.
function isFoggedForPlayer(country) {
    return Boolean(world) && world.player.id === country.id && informationFogOf(country) >= 0.05;
}

// The interest groups of the player's autocracy.
function factionsHtml() {
    const factions = playerType() === 'state' ? factionsOf(world, player()) : null;
    if (!factions) return '';
    let html = '<section class="board-section"><div class="section-label">The factions of your regime</div><div class="section-lead">They keep ' + percent(factionSkimOf(world, player())) + ' of your power points; every action feeds one of them.</div><div class="dom-stats">';
    for (const factionId of FACTION_IDS) {
        const faction = factions[factionId];
        const dangerous = faction.strength > 60 && faction.loyalty < 40;
        html += statHtml(FACTION_NAMES[factionId], 'strength ' + Math.round(faction.strength) + ' · loyalty ' + Math.round(faction.loyalty), dangerous ? 'dom-neg' : '',
            'A faction above strength 60 with loyalty under 40 moves against you. Purge it, or share the spoils.');
    }
    const fog = informationFogOf(player());
    if (fog >= 0.05) html += statHtml('Reliability of your reports', percent(1 - fog), fog > 0.25 ? 'dom-neg' : '', 'Surveillance and repression make officials flatter: reported unrest is lower, reported legitimacy higher, than the truth.');
    return html + '</div></section>';
}

// The few figures a new player is shown about a country; the full list comes with a later lesson of the guide.
function firstStatisticsHtml(country) {
    return statRowHtml('Economy', '$' + Math.round(country.gdp).toLocaleString() + 'B')
        + statRowHtml('Growth', signed(100 * country.gdpGrowth, 1) + '%', country.gdpGrowth >= 0 ? 'good' : 'bad')
        + statRowHtml('People', Math.round(country.population) + 'M')
        + statRowHtml('Unemployment', (100 * country.unemployment).toFixed(1) + '%')
        + statRowHtml('Legitimacy', Math.round(isFoggedForPlayer(country) ? reportedLegitimacyOf(country) : country.legitimacy) + ' of 100')
        + statRowHtml('Unrest', Math.round(country.unrest) + ' of 100');
}

// Whether the player last left DETAILS of a country's panel open; the panel opens the same way next time.
let isCountryDetailsOpen = false;
window.rememberCountryDetails = function (isOpen) { if (!isGuideActive()) isCountryDetailsOpen = isOpen; };

function onCountryClick(countryId, rawName) {
    // In the guided first game the globe answers clicks only once inspecting a country has been shown.
    if (world && guideHides('inspect')) { setGlobeClick(0); return; }
    // Your own country is the DOMESTIC board: its numbers, and what you can do about each.
    if (world && countryId && countryId === world.player.id && !isGuideActive()) { setGlobeClick(0); selectedCountryId = null; showTab('domestic'); return; }
    selectedCountryId = countryId;
    document.getElementById('panel-country').classList.remove('off');
    document.getElementById('panel-self').classList.add('off');
    if (!countryId || !world) {
        document.getElementById('cn-name').textContent = rawName || '?';
        document.getElementById('cn-regime').textContent = '';
        document.getElementById('cn-relation').textContent = 'Not a power in this simulation.';
        document.getElementById('cn-details').hidden = true;
        document.getElementById('cn-actions').innerHTML = '';
        return;
    }
    refreshCountryPanel();
    guideEvent('country', { isForeign: countryId !== world.player.id });
}

function refreshCountryPanel() {
    if (!world || !selectedCountryId || document.getElementById('panel-country').classList.contains('off')) return;
    const country = world.countries[selectedCountryId];
    document.getElementById('cn-name').innerHTML = flagBadgeHtml(country.flag) + ' ' + escapeHtml(country.name);
    const regimePill = document.getElementById('cn-regime');
    regimePill.textContent = rulerLabelOf(country);
    regimePill.className = 'regime-pill rp-' + rulerClassOf(country);
    const isOwnCountry = selectedCountryId === world.player.id;
    const civilWarHere = civilWarIn(world, country.id);
    const movementHere = !civilWarHere && !country.machineRule ? machineMovementOf(world, country) : null;
    document.getElementById('cn-relation').innerHTML = escapeHtml(isOwnCountry ? 'Your own country.' : relationLineOf(country))
        + (civilWarHere ? ' <button class="button button-quiet civil-war-link" onclick="openCivilWarPanel(' + civilWarHere.id + ')">⚔ Civil war: ' + escapeHtml(civilWarHere.rebel.name) + ' holds ' + Math.round(civilWarHere.rebelControl) + '% · open ›</button>' : '')
        + (movementHere ? ' <span class="tone-bad" title="' + escapeHtml('A machine movement: its program is written by the systems that run the country (' + MACHINE_ORIGINS[movementHere.originId].label + '). It can rise at '
            + percent(RISING_FOLLOWING) + ' of the people; it is changing by ' + followingChangeText(country) + '.') + '">Machine movement: ' + escapeHtml(movementHere.banner) + ', ' + percent(movementHere.following) + ' follow it</span>' : '');
    const detailsElement = document.getElementById('cn-details');
    detailsElement.hidden = false;
    // In the guided first game the numbers are shown at once: the guide speaks of them.
    const isDetailsOpenWanted = isGuideActive() || isCountryDetailsOpen;
    if (detailsElement.open !== isDetailsOpenWanted) detailsElement.open = isDetailsOpenWanted;
    document.getElementById('cn-stats').innerHTML = guideHides('fullStatistics') ? firstStatisticsHtml(country) : countryStatsHtml(country);

    let html = '';
    if (isOwnCountry) {
        const everyOwnOption = playerActionOptions().filter(function (option) {
            return option.action.targets === 'self' || option.action.targets === 'own_corporation' || option.action.targets === 'own_movement';
        });
        const ownOptions = everyOwnOption.filter(function (option) { return guideAllowsAction(option.action.id); });
        html += '<div class="act-hdr">Your government</div>' + ownOptions.map(function (option) { return actionButtonHtml(option); }).join('')
            + laterActionsNoteHtml(everyOwnOption.length - ownOptions.length);
    } else {
        const everyTargetOption = actionOptionsFor([selectedCountryId]).filter(function (option) { return option.action.targets !== 'self'; });
        const targetOptions = everyTargetOption.filter(function (option) { return guideAllowsAction(option.action.id); });
        const sizeCostFactor = targetSizeCostFactorOf(world, world.player.id, { targets: 'any_country' }, selectedCountryId);
        html += '<div class="act-hdr act-hdr-row"><span>Actions on ' + escapeHtml(country.name) + '</span>'
            + '<span class="act-hdr-note" title="Acting on a large economy costs more than acting on a small one: from half the listed cost for the smallest countries to twice for the largest.">costs ×' + sizeCostFactor.toFixed(1) + ' here</span></div>'
            + machineStateResistanceHtml(country)
            + (targetOptions.length ? sectionedActionsHtml(targetOptions)
                : (everyTargetOption.length ? '' : '<div class="stat-na">Nothing you can do here right now.</div>'))
            + lockedCountryActionsHtml(country, everyTargetOption)
            + laterActionsNoteHtml(everyTargetOption.length - targetOptions.length);
    }
    document.getElementById('cn-actions').innerHTML = html;
}

window.closeCountryPanel = function () {
    const wasOpen = !document.getElementById('panel-country').classList.contains('off');
    document.getElementById('panel-country').classList.add('off');
    setGlobeClick(0);
    selectedCountryId = null;
    window.hidePreview();
    renderSelfPanel();
    if (wasOpen && world) guideEvent('countryClosed');
};

// ═══════════════════════════════════════════
//  END OF SEASON: THE REPORT
// ═══════════════════════════════════════════
// How each quantity an event can change is named to the player, the unit it is counted in, and whether more of it hurts.
const EFFECT_QUANTITIES = {
    gdp: { label: 'Economy (GDP)', unit: '', scale: 1 },
    legitimacy: { label: 'Legitimacy', unit: ' points', scale: 1 },
    unrest: { label: 'Unrest', unit: ' points', scale: 1, harmful: true },
    tradition: { label: 'Tradition', unit: ' points', scale: 1 },
    infrastructure: { label: 'Infrastructure', unit: ' points', scale: 1 },
    surveillance: { label: 'Surveillance', unit: ' points', scale: 1, harmful: true },
    military: { label: 'Military strength', unit: ' points', scale: 1 },
    unemployment: { label: 'Unemployment', unit: ' percentage points', scale: 100, harmful: true },
    inequality: { label: 'Inequality', unit: ' percentage points', scale: 100, harmful: true },
    literacy: { label: 'Literacy', unit: ' percentage points', scale: 100 },
    aiAdoption: { label: 'AI adoption', unit: ' percentage points', scale: 100 },
    internetOpenness: { label: 'Internet openness', unit: ' percentage points', scale: 100 },
    welfare: { label: 'Welfare', unit: ' percentage points', scale: 100 },
    aiPolicy: { label: 'AI policy (higher = freer)', unit: '', scale: 1, digits: 2 },
    marketShare: { label: 'Market share', unit: ' percentage points', scale: 100 },
    powerPoints: { label: 'Power points', unit: ' PP', scale: 1 },
    followersEverywhere: { label: 'Followers in every country', unit: ' percentage points', scale: 100 },
    globalTension: { label: 'World tension', unit: ' points', scale: 1, harmful: true },
    aiRisk: { label: 'World AI risk', unit: ' points', scale: 1, harmful: true },
    agiProgress: { label: 'Progress to the Threshold', unit: ' points', scale: 1 },
};
const EFFECT_SPECIALS = { revolution: 'A revolution may break out', coup: 'The army may attempt a coup', election: 'A snap election is held', tech_leak: 'A technology leaks to rivals', market_crash: 'Global market crash', terminal: 'The world as it was ends' };
const FOLLOWER_GROUP_LABELS = { religious: 'the religious movements', anti_ai: 'the movements against AI', pro_ai: 'the movements for AI', militant: 'the armed movements', liberal: 'the liberal movements' };
const EFFECT_TARGETS = { all_countries: ' (in every country)', present_corporations: ' (for corporations present there)', bloc: ' (across its bloc)' };

// One effect of an event, in parts: its arrow, what it moves, by how much, and where. The parts stay apart in the
// page, so that each is translated on its own; text is all of them in one line.
function describeEffect(effect) {
    if (effect.special) return effectLine(false, '', EFFECT_SPECIALS[effect.special], '', '');
    const isMultiplied = typeof effect.multiply === 'number';
    const amount = isMultiplied ? effect.multiply - 1 : effect.add;
    const arrow = amount >= 0 ? '▲' : '▼';
    const where = EFFECT_TARGETS[effect.target] || '';
    if (effect.politics) {
        // "populist" in an event is the strongman side of politics, counted with the authoritarians (engine/schema.js)
        const ideology = effect.politics === 'ruling' ? 'the ruling ideology' : effect.politics === 'populist' ? 'strongman populists' : regimeLabel(effect.politics);
        return effectLine(amount >= 0, arrow, 'Support for ' + ideology, signed(100 * amount, 1) + ' percentage points', where);
    }
    if (effect.followers) {
        // one movement by its name, or a group of them (engine/schema.js FOLLOWER_GROUPS) by what they share
        const movement = world && world.nonStateActors && world.nonStateActors[effect.followers] ? plainNameOf(effect.followers)
            : (FOLLOWER_GROUP_LABELS[effect.followers] || effect.followers.replace('_', '-') + ' movements');
        return effectLine(amount >= 0, arrow, 'Followers of ' + movement, signed(100 * amount, 1) + ' percentage points', where);
    }
    const quantityId = effect.world || effect.param;
    const quantity = EFFECT_QUANTITIES[quantityId] || { label: quantityId, unit: '', scale: 1 };
    const isGood = quantity.harmful ? amount < 0 : amount >= 0;
    if (isMultiplied) return effectLine(isGood, arrow, quantity.label, signed(100 * amount, 1) + '%', where);
    return effectLine(isGood, arrow, quantity.label, signed(quantity.scale * amount, quantity.digits === undefined ? (quantity.scale === 100 ? 1 : 0) : quantity.digits) + quantity.unit, where);
}

function effectLine(isPositive, arrow, label, valueText, whereText) {
    const text = (arrow ? arrow + ' ' : '') + label + (valueText ? ' ' + valueText : '') + whereText;
    const html = (arrow ? arrow + ' ' : '') + '<span>' + escapeHtml(label) + '</span>' + (valueText ? ' <span>' + escapeHtml(valueText) + '</span>' : '')
        + (whereText ? ' <span>' + escapeHtml(whereText.trim()) + '</span>' : '');
    return { positive: isPositive, text: text, html: html };
}

// The effects of an event as one line of numbers, as HTML: each effect and each of its parts translated on its own.
function eventEffectsHtml(gameEvent) {
    return gameEvent.effects.map(describeEffect).filter(function (line) { return line && line.text; }).map(function (line) { return line.html; }).join(' · ');
}

// What an event is and what it did: its description, then its numbers. Empty for news that is not an event.
// The compact form, for the running log, puts the numbers first and keeps only the first sentence of the description.
function eventExplanationHtml(entry, isCompact) {
    const gameEvent = entry.kind === 'event' ? EVENT_BY_ID[entry.eventId] : null;
    if (!gameEvent) return '';
    if (isCompact) {
        const firstSentence = gameEvent.desc.split(/(?<=[.!?])\s/)[0];
        return '<div class="rp-sub tone-neutral">' + eventEffectsHtml(gameEvent) + '</div><div class="rp-sub">' + escapeHtml(firstSentence) + '</div>';
    }
    return '<div class="rp-sub">' + escapeHtml(gameEvent.desc) + '</div><div class="rp-sub tone-neutral">' + eventEffectsHtml(gameEvent) + '</div>';
}

function touchesPlayer(entry) { return hasPlayer() && entryTouchesPlayer(world, entry); }

// ── HEADLINE RANKING BEGIN ── The heaviest news of a season, of any kind. Pure functions of the world and the season's
// entries (no DOM, no state of the interface), so that a Node tool can read this block from the file and test it.
const WAR_END_PREFIXES = ['CEASEFIRE', 'PEACE WITH REPARATIONS', 'UNCONDITIONAL CAPITULATION'];
const WORLD_WAR_PREFIXES = ['WORLD WAR:', 'THE WORLD WAR ENDS'];
// Heavier first: the player's own fall or the end of the world; the Threshold; the other turning points; the machines and
// the whole world; machine rule in the player's home or in a great power; the start or end of a world war; the start or end
// of a war the player is in; a data event that touches the player; any other data event of weight; anything else of the
// highest importance.
const HEADLINE_WEIGHTS = { ending: 9, threshold: 8, turning: 7, worldMachine: 6, machineRule: 5, worldWar: 4, war: 3, playerEvent: 2, worldEvent: 1, otherNews: 0 };
// Kinds of news that are never a headline: the player's own acts, technologies, rival summaries, the decision notice and
// a finished focus (each is told in its own place in the report).
const KINDS_NEVER_HEADLINE = ['action', 'tech', 'rival', 'decision', 'focus'];

// The country the player stands in: its own state, or the home of its corporation or movement.
function playerCountryIdOf(world) {
    if (!world.player) return null;
    if (world.player.type === 'state') return world.player.id;
    const organisation = world.corporations[world.player.id] || world.nonStateActors[world.player.id];
    return organisation && organisation.home ? organisation.home : null;
}
function entryTouchesPlayer(world, entry) {
    if (!world.player) return false;
    const playerCountryId = playerCountryIdOf(world);
    return entry.targetId === world.player.id || entry.actorId === world.player.id || entry.targetId === 'world'
        || Boolean(playerCountryId && entry.targetId === playerCountryId);
}
function warPairKeyOf(firstId, secondId) { return [String(firstId), String(secondId)].sort().join('|'); }
// The player is in a war as a belligerent, a supporter or a backer, or because its home country fights it.
function isPlayerInWar(world, war) {
    if (!world.player) return false;
    const playerCountryId = playerCountryIdOf(world);
    let memberIds = [war.attacker, war.defender].concat(war.attackerSupporters || [], war.defenderSupporters || []);
    const backersBySide = war.backers || {};
    for (const sideId of Object.keys(backersBySide)) memberIds = memberIds.concat(backersBySide[sideId]);
    return memberIds.includes(world.player.id) || Boolean(playerCountryId && (war.attacker === playerCountryId || war.defender === playerCountryId));
}
// The pairs of main belligerents of the wars the player is in now.
function playerWarPairKeysOf(world) {
    return world.wars.filter(function (war) { return isPlayerInWar(world, war); }).map(function (war) { return warPairKeyOf(war.attacker, war.defender); });
}
function startsWithAny(text, prefixes) { return prefixes.some(function (prefix) { return String(text).indexOf(prefix) === 0; }); }
// The entry that tells of a country passing to machine rule: its rule began on the turn of the entry, and nobody acted.
function isMachineTakeoverEntry(world, entry) {
    const country = world.countries[entry.targetId];
    return Boolean(country && country.machineRule && country.machineRule.sinceTurn === entry.turn && !entry.actorId);
}
function isWarStartEntry(world, entry) {
    return world.wars.some(function (war) { return war.attacker === entry.actorId && war.defender === entry.targetId && war.startTurn === entry.turn; });
}
// An event that happened to someone else is told only when it matters beyond its own place: it is about the whole world,
// a great power, or one of the few largest companies. A fire at a small laboratory far away is not the player's news;
// it stays in the Chronicle.
const LARGEST_COMPANIES_TOLD = 3;
function isEventWorthTelling(world, entry) {
    if (entryTouchesPlayer(world, entry)) return true;
    const gameEvent = EVENT_BY_ID[entry.eventId];
    if (!gameEvent) return false;
    if (gameEvent.scope === 'world' || entry.targetId === 'world') return true;
    const subjectId = entry.targetId || entry.actorId;
    const subjectCountry = world.countries[subjectId];
    if (subjectCountry) return subjectCountry.type === 'major';
    const subjectCompany = world.corporations[subjectId];
    if (!subjectCompany) return false;
    const largestCompanyIds = Object.values(world.corporations)
        .sort(function (first, second) { return corporationFootprint(world, second) - corporationFootprint(world, first); })
        .slice(0, LARGEST_COMPANIES_TOLD).map(function (company) { return company.id; });
    return largestCompanyIds.includes(subjectId);
}
// How heavy one entry is as the headline of its season; −1 for an entry that is no headline at all.
function headlineWeightOf(world, entry, playerWarPairKeys, eventById) {
    if (KINDS_NEVER_HEADLINE.includes(entry.kind)) return -1;
    if (entry.kind === 'ending') return HEADLINE_WEIGHTS.ending;
    // The Threshold is the one turning point told for no place: the world crossed it on this turn.
    if (entry.kind === 'turning') return world.thresholdTurn === entry.turn && !entry.targetId ? HEADLINE_WEIGHTS.threshold : HEADLINE_WEIGHTS.turning;
    if (entry.kind === 'machine' && entry.targetId === 'world') return HEADLINE_WEIGHTS.worldMachine;
    if (entry.kind === 'machine' && isMachineTakeoverEntry(world, entry)
        && (entry.targetId === playerCountryIdOf(world) || world.countries[entry.targetId].type === 'major')) return HEADLINE_WEIGHTS.machineRule;
    if (entry.kind === 'war') {
        if (entry.targetId === 'world' && startsWithAny(entry.text, WORLD_WAR_PREFIXES)) return HEADLINE_WEIGHTS.worldWar;
        const isStartOrEnd = isWarStartEntry(world, entry) || startsWithAny(entry.text, WAR_END_PREFIXES);
        if (isStartOrEnd && playerWarPairKeys.includes(warPairKeyOf(entry.actorId, entry.targetId))) return HEADLINE_WEIGHTS.war;
    }
    if (entry.kind === 'event' && eventById[entry.eventId]) {
        if (entryTouchesPlayer(world, entry)) return HEADLINE_WEIGHTS.playerEvent;
        if (entry.importance >= 2 && isEventWorthTelling(world, entry)) return HEADLINE_WEIGHTS.worldEvent;
        return -1;
    }
    if (entry.importance >= 3 || (entry.importance >= 2 && entryTouchesPlayer(world, entry))) return HEADLINE_WEIGHTS.otherNews;
    return -1;
}
// The season's news that could lead the report, heaviest first: by weight, then importance, then in the order it happened.
// playerWarPairKeys: the wars the player was in at the start of the season or is in now (a war that ended is gone from the world).
function rankSeasonNews(world, seasonEntries, playerWarPairKeys, eventById) {
    return seasonEntries.map(function (entry, position) { return { entry: entry, weight: headlineWeightOf(world, entry, playerWarPairKeys, eventById), position: position }; })
        .filter(function (ranked) { return ranked.weight >= 0; })
        .sort(function (first, second) { return second.weight - first.weight || second.entry.importance - first.entry.importance || first.position - second.position; })
        .map(function (ranked) { return ranked.entry; });
}
// ── HEADLINE RANKING END ──

function reportLine(text, lineClass) { return '<div class="rp-line' + (lineClass ? ' ' + lineClass : '') + '">' + escapeHtml(text) + '</div>'; }

// ── The pieces every page over the game is built of: a section with its label, a row with a word before its number, and
//    a fold that keeps what is beyond the first lines behind a click ──
function pageSectionHtml(labelText, innerHtml) {
    return '<section class="page-section"><div class="section-label">' + escapeHtml(labelText) + '</div>' + innerHtml + '</section>';
}
function hoverStatRowHtml(word, valueText, valueClass, hoverText) {
    return '<div class="stat"' + (hoverText ? ' title="' + escapeHtml(hoverText) + '"' : '') + '><span class="stat-k">' + escapeHtml(word) + '</span>'
        + '<span class="stat-v' + (valueClass ? ' ' + valueClass : '') + '">' + escapeHtml(String(valueText)) + '</span></div>';
}
function foldHtml(summaryText, innerHtml) {
    return '<details class="fold"><summary>' + escapeHtml(summaryText) + '</summary><div class="fold-body">' + innerHtml + '</div></details>';
}
// A headline: its picture beside it when it has one, its kind and place, its title and one paragraph.
function headlineBlockHtml(pictureSvg, kickerText, titleText, leadText) {
    return '<div class="report-headline' + (pictureSvg ? '' : ' no-picture') + '">' + (pictureSvg ? '<div class="art-wide report-picture">' + pictureSvg + '</div>' : '')
        + '<div class="report-headline-text"><div class="label">' + escapeHtml(kickerText) + '</div><div class="title">' + escapeHtml(titleText) + '</div>'
        + (leadText ? '<div class="secondary">' + escapeHtml(leadText) + '</div>' : '') + '</div></div>';
}
// What an event did, in short lines, two to a row.
function effectLinesHtml(gameEvent) {
    const lines = gameEvent.effects.map(describeEffect).filter(function (line) { return line && line.text; });
    if (!lines.length) return '';
    return '<div class="effect-lines">' + lines.map(function (line) { return '<span class="' + (line.positive ? 'good' : 'bad') + '">' + line.html + '</span>'; }).join('') + '</div>';
}

function headlineHtml(headline) {
    const gameEvent = EVENT_BY_ID[headline.eventId];
    const flavor = gameEvent.flavor && gameEvent.flavor[flavorKeyForPlayer()];
    const where = headline.targetId === 'world' ? 'The world' : withoutFlags(displayName(world, headline.targetId));
    const moreHtml = (flavor ? '<div class="rp-quote">' + escapeHtml(flavor) + '</div>' : '') + (gameEvent.basis ? '<div class="muted">Grounded in: ' + escapeHtml(gameEvent.basis) + '</div>' : '');
    return headlineBlockHtml(eventArtSvg(gameEvent), gameEvent.category + ' · ' + where, gameEvent.name, gameEvent.desc)
        + effectLinesHtml(gameEvent) + (moreHtml ? foldHtml('More about this', moreHtml) : '');
}

// A headline that is not a data event: a moment of the world, a turning point, the machines, a war, the end.
// It wears the picture of the moment it belongs to (the finale wears its own).
const MACHINE_WAR_PREFIXES = ['MACHINE WAR', 'WAR OF LIBERATION'];
function headlinePictureOf(entry) {
    const momentId = momentIdOfEntry(entry);
    if (momentId) return momentArtSvg(momentId);
    if (entry.kind === 'ending') return world.finale ? finaleArtSvg(world.finale.id) : endingArtSvg('defeat');
    if (entry.kind === 'stage' && FINALES[entry.stageId]) return finaleArtSvg(entry.stageId);
    if (entry.kind === 'civil_war') return momentArtSvg('breach');
    if (entry.kind === 'catastrophe') return finaleArtSvg('ruin');
    if (entry.kind === 'war' || startsWithAny(entry.text, MACHINE_WAR_PREFIXES)) return momentArtSvg('breach');
    if (entry.kind === 'machine') return momentArtSvg('reckoning');
    return momentArtSvg('threshold');
}
function sentenceOf(text) {
    const trimmed = String(text).trim();
    const capitalised = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return /[.!?]$/.test(capitalised) ? capitalised : capitalised + '.';
}
// isMomentPage: the moment was shown on a page of its own this season; the report keeps what changes now behind a fold.
function newsHeadlineHtml(entry, isMomentPage) {
    const headline = headlineOf(entry);
    const momentId = momentIdOfEntry(entry);
    const placeId = entry.targetId && entry.targetId !== 'world' ? entry.targetId : entry.actorId;
    const where = placeId && placeId !== 'world' && getActor(world, placeId) ? withoutFlags(displayName(world, placeId)) : 'The world';
    const finale = entry.kind === 'ending' && world.finale ? FINALES[world.finale.id] : null;
    // An entry without a title of its own is titled by its own sentence, so that its kind is not said twice.
    let title = headline.hasTitlePrefix ? headline.title : sentenceOf(headline.text);
    let text = headline.hasTitlePrefix ? sentenceOf(headline.text) : '';
    if (momentId) title = MOMENTS[momentId].title;
    // The Threshold is told in the one definition the game uses everywhere.
    if (momentId === 'threshold') text = UPHEAVAL_EVENTS.threshold.description;
    if (finale) { title = finale.title; text = finale.text; }
    if (entry.kind === 'stage' && FINALES[entry.stageId]) { title = FINALES[entry.stageId].title; text = FINALES[entry.stageId].text + ' It is a stage, not an end.'; }
    return headlineBlockHtml(headlinePictureOf(entry), (NEWS_KIND_TITLES[entry.kind] || 'News') + ' · ' + where, plainTextOf(title), plainTextOf(text))
        + (momentId && isMomentPage ? foldHtml('What changes now', '<div>' + escapeHtml(MOMENTS[momentId].rules) + '</div>') : '');
}

// Every war the player is in is named in every report until it ends: one row each, its morale on the right.
function playerWarRowsHtml() {
    const SEASONS_PER_YEAR = 4;
    return world.wars.filter(function (war) { return isPlayerInWar(world, war); }).map(function (war) {
        const yearsAtWar = Math.max(0, Math.floor((world.turn - war.startTurn) / SEASONS_PER_YEAR));
        return hoverStatRowHtml('War: ' + plainNameOf(war.attacker) + ' against ' + plainNameOf(war.defender), 'morale ' + Math.max(0, Math.round(war.attackerMorale)) + ' to ' + Math.max(0, Math.round(war.defenderMorale)),
            'bad', 'Year ' + (yearsAtWar + 1) + ' of the war');
    }).join('');
}

// The report is kept short: the first lines of each section, the rest behind a fold; the log and the chronicle hold more.
const GUIDED_REPORT_CHANGE_COUNT = 6;
const REPORT_CHANGE_COUNT = 12;
const REPORT_FIRST_CHANGE_COUNT = 4;
const REPORT_MOVES_PER_RIVAL = 3;
const REPORT_DONE_BY_OTHERS_COUNT = 4;
const REPORT_WORLD_NEWS_COUNT = 5;
// The largest cause the simulation recorded for a change of this number, as "why: …", or nothing.
const CAUSE_KEY_BY_CHANGE_NAME = { Unrest: 'unrest', Legitimacy: 'legitimacy', GDP: 'gdpGrowth' };
const WORLD_CAUSE_KEY_BY_CHANGE_NAME = { 'World AI risk': 'aiRisk', 'World tension': 'globalTension' };
function whyOfChange(change) {
    const direction = /\(\+/.test(change.text) ? 1 : -1;
    let record = null;
    if (change.subjectId === 'world') record = world.globals.causes ? world.globals.causes[WORLD_CAUSE_KEY_BY_CHANGE_NAME[change.name]] : null;
    else if (world.countries[change.subjectId] && world.countries[change.subjectId].causes) record = world.countries[change.subjectId].causes[CAUSE_KEY_BY_CHANGE_NAME[change.name]];
    const cause = largestCauseText(record, direction);
    return cause ? 'Why: ' + cause : '';
}
// The word of a change: its name alone for the player's own numbers, else whose it is and its name.
function changeWordOf(change) {
    const isOwn = change.subjectId === 'self' || change.subjectId === world.player.id;
    if (isOwn) return change.name;
    const subjectName = change.subjectId === 'world' ? 'World' : withoutFlags(change.subject);
    return change.name.indexOf('World') === 0 ? change.name : subjectName + ' · ' + change.name;
}
function changeRowHtml(change) {
    return hoverStatRowHtml(changeWordOf(change), change.text, change.tone === 'good' ? 'good' : change.tone === 'bad' ? 'bad' : '', whyOfChange(change));
}

// ── The cause in the report and on its pages ──
const CAUSE_STATUS_TEXTS = { untested: 'not yet tested', holds: 'holds', fails: 'does not hold' };
// How a number of the start is named: "2027: 31%", or, for a number first taken when an old save was loaded, "when you loaded: 31%".
function startPhraseOf(startLabel, startText) {
    return (/^\d{4}$/.test(String(startLabel)) ? startLabel : 'when you loaded') + ': ' + startText;
}
// The cause in the season report: its status, each measure with its value now (last season and the start on hover), and its
// warning in the season it is given. With no cause declared, one line offers to declare one.
function causeReportHtml() {
    const report = causeReportOf(world);
    if (!report) {
        if (guideHides('cause')) return '';
        return pageSectionHtml('Your cause', '<button class="link-button" onclick="closeReport();openCause()">None declared. Choose what you work for →</button>');
    }
    return pageSectionHtml('Your cause · ' + report.cause.name, hoverStatRowHtml('Status', CAUSE_STATUS_TEXTS[report.status], report.status === 'holds' ? 'good' : report.status === 'fails' ? 'bad' : '')
        + (report.warning ? reportLine(report.warning, 'tone-bad') : '')
        + report.lines.map(function (line) {
            return hoverStatRowHtml(line.label, line.nowText, line.tone === 'good' ? 'good' : line.tone === 'bad' ? 'bad' : '', 'Last season ' + line.lastSeasonText + ' · ' + startPhraseOf(line.startLabel, line.startText));
        }).join(''));
}

// Power: what came in, what is held, and what was gained this season.
function powerReportHtml(report, newTechIds) {
    const income = report.income;
    const incomeParts = ['base +' + Math.round(income.gross)];
    if (income.tribute) incomeParts.push((playerType() === 'corporation' ? 'rent from captured governments +' : 'tribute from client states +') + Math.round(income.tribute));
    if (income.bonus) incomeParts.push('focuses and doctrine +' + Math.round(income.bonus));
    if (income.standingCost) incomeParts.push('standing policies −' + Math.round(income.standingCost));
    let html = hoverStatRowHtml('Received this season', signed(Math.round(income.net), 0) + ' PP', income.net >= 0 ? 'good' : 'bad', 'In power points: ' + incomeParts.join(', '))
        + hoverStatRowHtml('You hold', Math.floor(player().powerPoints) + ' PP', '', '');
    for (const techId of newTechIds) html += hoverStatRowHtml('New technology', TECH_BY_ID[techId].name, 'good', techLeadsLine(techId));
    for (const milestone of report.milestones) html += hoverStatRowHtml('Milestone · ' + milestone.label, milestone.rewardText, 'accent', '');
    if (playerHasFocusTree() && !guideHides('focus')) {
        const completedFocusIds = report.completedFocusIds || (report.completedFocusId ? [report.completedFocusId] : []);
        for (const completedFocusId of completedFocusIds) {
            const found = findFocusOf(world, world.player.id, completedFocusId);
            if (found) html += hoverStatRowHtml('Focus complete', found.focus.name, 'accent', '');
        }
    }
    return pageSectionHtml('Power', html);
}

// What changed for the player: the first rows in view; the rest, the rivals' moves and what others did to the player behind a fold.
function changesReportHtml(seasonEntries, report) {
    const playerId = world.player.id;
    const changes = report.changes.slice().sort(function (first, second) { return second.weight - first.weight; }).slice(0, isGuideActive() ? GUIDED_REPORT_CHANGE_COUNT : REPORT_CHANGE_COUNT);
    const firstCount = isGuideActive() ? GUIDED_REPORT_CHANGE_COUNT : REPORT_FIRST_CHANGE_COUNT;
    let foldedHtml = changes.slice(firstCount).map(changeRowHtml).join('');
    let foldedCount = Math.max(0, changes.length - firstCount);

    const rivalIds = rivalsOf(world, playerId);
    const rivalMoves = seasonEntries.filter(function (entry) { return entry.kind === 'action' && rivalIds.includes(entry.actorId); });
    if (rivalMoves.length && !guideHides('race')) {
        for (const rivalId of rivalIds) {
            const moves = rivalMoves.filter(function (entry) { return entry.actorId === rivalId; });
            if (!moves.length) continue;
            const rivalReason = rivalReasonOf(world, rivalId);
            foldedHtml += '<div class="fold-label label">' + escapeHtml(plainNameOf(rivalId) + ' moved') + '</div>' + (rivalReason ? '<div class="muted">' + escapeHtml(rivalReason) + '</div>' : '');
            for (const entry of moves.slice(0, REPORT_MOVES_PER_RIVAL)) {
                const isAimedAtPlayer = entry.targetId === playerId || (player().home && entry.targetId === player().home);
                foldedHtml += '<div class="rp-line term' + (isAimedAtPlayer ? ' tone-bad' : '') + '"' + termAttributes(actorTypeOf(world, entry.actorId), entry.actionId) + '>'
                    + (isAimedAtPlayer ? 'Against you: ' : '') + escapeHtml(withoutFlags(entry.text)) + '</div>';
                foldedCount += 1;
            }
        }
    }
    const doneToPlayer = seasonEntries.filter(function (entry) {
        return entry.kind === 'action' && entry.actorId !== playerId && !rivalIds.includes(entry.actorId) && (entry.targetId === playerId || (player().home && entry.targetId === player().home && entry.importance >= 1));
    });
    if (doneToPlayer.length) {
        foldedHtml += '<div class="fold-label label">Done to you by others</div>';
        for (const entry of doneToPlayer.slice(-REPORT_DONE_BY_OTHERS_COUNT)) {
            foldedHtml += '<div class="rp-line tone-bad term"' + termAttributes(actorTypeOf(world, entry.actorId), entry.actionId) + '>' + escapeHtml(withoutFlags(entry.text)) + '</div>';
            foldedCount += 1;
        }
    }
    const firstHtml = changes.length ? changes.slice(0, firstCount).map(changeRowHtml).join('') : '<div class="muted">Nothing you would notice.</div>';
    return pageSectionHtml('What changed for you', firstHtml + (foldedCount ? foldHtml(foldedCount + ' more', foldedHtml) : ''));
}

// seasonEntries: the log entries written while this season was advanced (taken by position in the log, so that nothing is
// told in two reports). playerWarPairKeys: the wars the player was in at the start of the season or is in now.
// shownMomentIds: the moments shown on pages of their own this season. finaleShiftText: one line when the finale the
// world would end in today has changed this season, or ''.
// The report: the season and the headline; the player's wars and the rest of the news (folded); then, side by side, what
// changed for the player, and the cause and power.
// skippedSeasonsPartHtml: the seasons NEXT YEAR passed over, and why it stopped, as HTML, or ''.
function buildReportHtml(seasonEntries, playerWarPairKeys, resolvedSeason, newTechIds, shownMomentIds, finaleShiftText, skippedSeasonsPartHtml) {
    const report = world.turnReport || { changes: [], milestones: [], income: incomeOf(world, world.player.id), objectiveProgressBefore: 0, objectiveProgressAfter: 0 };
    const news = seasonEntries.filter(function (entry) { return entry.kind !== 'action' && entry.kind !== 'tech'; });
    const events = news.filter(function (entry) { return entry.kind === 'event' && EVENT_BY_ID[entry.eventId]; });
    const playerEvents = events.filter(touchesPlayer).sort(function (first, second) { return second.importance - first.importance; });
    const worldEvents = events.filter(function (entry) { return !touchesPlayer(entry) && entry.importance >= 2 && isEventWorthTelling(world, entry); });
    const headline = seasonHeadlineOf(seasonEntries, playerWarPairKeys, shownMomentIds || []);
    const isMomentPage = Boolean(headline && (shownMomentIds || []).includes(momentIdOfEntry(headline)));

    let html = '<div class="label report-season">' + escapeHtml(resolvedSeason) + ' · what happened</div><div id="report-decisions"></div>' + (skippedSeasonsPartHtml || '');
    html += !headline ? headlineBlockHtml('', 'A quiet season', 'Nothing of note touched you', 'The machines kept learning.')
        : headline.kind === 'event' && EVENT_BY_ID[headline.eventId] ? headlineHtml(headline) : newsHeadlineHtml(headline, isMomentPage);
    if (finaleShiftText) html += '<div class="report-note">' + escapeHtml(finaleShiftText) + '</div>';
    html += playerWarRowsHtml();
    html += treatyReportHtml(news, headline);
    const otherNews = news.filter(function (entry) { return entry !== headline && !entry.treatyChange && (entry.importance >= 3 || (entry.importance >= 2 && (touchesPlayer(entry) || entry.kind !== 'event'))); });
    const alsoEvents = playerEvents.concat(worldEvents).filter(function (entry) { return entry !== headline && !otherNews.includes(entry); }).slice(0, 4);
    const moreNews = otherNews.concat(alsoEvents).slice(0, REPORT_WORLD_NEWS_COUNT);
    if (moreNews.length) {
        html += foldHtml(moreNews.length + (moreNews.length === 1 ? ' more piece of news' : ' more pieces of news'), moreNews.map(function (entry) {
            const gameEvent = entry.kind === 'event' ? EVENT_BY_ID[entry.eventId] : null;
            return reportLine(withoutFlags(entry.text), entry.importance >= 3 ? 'tone-bad' : '') + (gameEvent ? '<div class="muted">' + eventEffectsHtml(gameEvent) + '</div>' : '');
        }).join(''));
    }
    html += '<div class="report-columns"><div>' + changesReportHtml(seasonEntries, report) + '</div><div>' + causeReportHtml() + powerReportHtml(report, newTechIds) + '</div></div>';
    return html;
}

// Who signed the AI Safety Treaty this season and who left it, in one line, and what share of the world's AI its
// members now hold. Nothing when nobody signed or left.
function treatyReportHtml(news, headline) {
    const treatyEntries = news.filter(function (entry) { return entry.treatyChange && entry !== headline; });
    if (!treatyEntries.length) return '';
    function namesOf(change) {
        return treatyEntries.filter(function (entry) { return entry.treatyChange === change; }).map(function (entry) { return entry.actorId === world.player.id ? 'you' : plainNameOf(entry.actorId); });
    }
    const signedNames = namesOf('join');
    const leftNames = namesOf('withdraw');
    const parts = [];
    if (signedNames.length) parts.push(signedNames.join(', ') + ' signed');
    if (leftNames.length) parts.push(leftNames.join(', ') + ' withdrew');
    const playerStanding = (isWorldLaw(world) ? 'Every great power keeps it: it is the law of the world, and machine states get no chips or power. ' : '')
        + (isTreatyMember(world, world.player.id) ? 'You are a member.' : 'You are not a member.');
    return '<div class="report-note">' + escapeHtml(TREATY_NAME.charAt(0).toUpperCase() + TREATY_NAME.slice(1) + ': ' + parts.join('; ') + '. Its members now hold '
        + percent(treatyLevelOf(world)) + ' of the world\'s AI. ' + playerStanding) + '</div>';
}

// ═══════════════════════════════════════════
//  THE MOMENTS OF THE WORLD
// ═══════════════════════════════════════════
// Five moments stop the game, each once, on a page of its own: the Upheaval (opened by the Displacement or the Breach,
// or by the Threshold when it comes first), the Threshold, the Reckoning (the first machine state), the Last Years, and
// the finale (the ending screen). world.shownMoments keeps the ids of the moments already shown; it is saved with the world.
const MOMENT_ENTRY_PREFIXES = { displacement: 'THE DISPLACEMENT:', breach: 'THE BREACH:', threshold: 'THE THRESHOLD:', reckoning: 'THE THIRD POLE:', last_years: 'THE LAST YEARS:' };
const UPHEAVAL_MOMENT_IDS = ['displacement', 'breach', 'threshold'];
const OPENING_MOMENT_IDS = ['displacement', 'breach'];

// The moment a log entry tells of, or null.
function momentIdOfEntry(entry) {
    if (!entry || (entry.kind !== 'turning' && entry.kind !== 'machine')) return null;
    return Object.keys(MOMENT_ENTRY_PREFIXES).find(function (momentId) { return String(entry.text).indexOf(MOMENT_ENTRY_PREFIXES[momentId]) === 0; }) || null;
}

// The turn on which each moment began (0: not yet).
function momentTurnsOf(world) {
    const history = world.history || {};
    const machines = world.machines || {};
    // The Last Years: the first season the treaty held the whole world (history.treatyHoldsSinceTurn, or its news).
    let lastYearsTurn = history.treatyHoldsSinceTurn || 0;
    if (!lastYearsTurn) {
        const firstLastYearsEntry = world.log.find(function (entry) { return momentIdOfEntry(entry) === 'last_years'; });
        lastYearsTurn = firstLastYearsEntry ? firstLastYearsEntry.turn : 0;
    }
    return { displacement: history.displacementTurn || 0, breach: world.breachTurn || 0, threshold: world.thresholdTurn || 0, reckoning: machines.firstTurn || 0, last_years: lastYearsTurn };
}

// The moments that have begun and not yet been shown, in the order they are shown.
function momentsDueOf(world) {
    const turns = momentTurnsOf(world);
    const shownIds = world.shownMoments || [];
    const dueIds = [];
    // The Upheaval has one page: for the event that opened it. When the Threshold comes first, its own page opens the age.
    const isUpheavalShown = UPHEAVAL_MOMENT_IDS.some(function (momentId) { return shownIds.includes(momentId); });
    const openingIds = OPENING_MOMENT_IDS.filter(function (momentId) { return turns[momentId] > 0; })
        .sort(function (firstId, secondId) { return turns[firstId] - turns[secondId]; });
    // An event that comes only after the Reckoning has begun is news of the third age, not the opening of the second.
    const openingTurn = openingIds.length ? turns[openingIds[0]] : 0;
    if (!isUpheavalShown && openingTurn && (!turns.threshold || openingTurn <= turns.threshold) && (!turns.reckoning || openingTurn <= turns.reckoning)) dueIds.push(openingIds[0]);
    for (const momentId of ['threshold', 'reckoning', 'last_years']) {
        if (turns[momentId] && !shownIds.includes(momentId)) dueIds.push(momentId);
    }
    return dueIds;
}

// A world from before the moments were staged counts every moment it has already passed as shown.
function ensureShownMoments(world) {
    if (Array.isArray(world.shownMoments)) return;
    world.shownMoments = [];
    world.shownMoments = momentsDueOf(world);
}

// The log entry of each moment shown this season: from the season's own news, else the latest in the log.
let shownMomentEntries = [];
function momentEntriesOf(world, seasonEntries, momentIds) {
    return momentIds.map(function (momentId) {
        const inSeason = seasonEntries.filter(function (entry) { return momentIdOfEntry(entry) === momentId; });
        if (inSeason.length) return inSeason[0];
        for (let position = world.log.length - 1; position >= 0; position--) if (momentIdOfEntry(world.log[position]) === momentId) return world.log[position];
        return null;
    }).filter(Boolean);
}

// The headline of the season: the heaviest news, except that a moment of the world leads whenever one began
// (only the end of the world or of the player's role weighs more).
function seasonHeadlineOf(seasonEntries, playerWarPairKeys, shownMomentIds) {
    const ranked = rankSeasonNews(world, seasonEntries, playerWarPairKeys, EVENT_BY_ID);
    if (ranked[0] && ranked[0].kind === 'ending') return ranked[0];
    const rankedMoment = ranked.find(function (entry) { return Boolean(momentIdOfEntry(entry)); });
    if (rankedMoment) return rankedMoment;
    // A moment brought about outside the season's own advance (by the test console) still leads its report.
    const pageEntries = momentEntriesOf(world, [], shownMomentIds);
    if (pageEntries.length) return rankSeasonNews(world, pageEntries, playerWarPairKeys, EVENT_BY_ID)[0] || pageEntries[0];
    return ranked[0] || null;
}

// The stage of the world has changed: one sentence with the largest reason the measures give.
const FINALE_PRECEDENCE = ['ruin', 'machine', 'accord', 'company_world', 'glass_world', 'free_world', 'divided_world'];
const MACHINE_FINALE_IDS = ['last_day', 'garden', 'silence'];
const MACHINE_KIND_PHRASES = { sovereign: 'machines that have no use for people', guardian: 'machines that keep people', recluse: 'machines that ignore people' };
function finalePrecedenceOf(finaleId) { return FINALE_PRECEDENCE.indexOf(MACHINE_FINALE_IDS.includes(finaleId) ? 'machine' : finaleId); }
function wholePercent(share) { return Math.round(100 * share) + '%'; }
// Why the world now stands in this finale.
function finaleReachedReasonOf(world, finaleId, measures, seasonEntries) {
    if (finaleId === 'ruin') {
        const ruinCause = (world.history || {}).ruinCause;
        if (ruinCause === 'nuclear') return 'With ' + (world.stats.nuclearStrikes || 0) + ' nuclear strikes';
        if (ruinCause === 'people') return 'With half of the world\'s people dead';
        return 'With the world economy fallen to half of what it was';
    }
    if (MACHINE_FINALE_IDS.includes(finaleId)) {
        // The largest state that passed to a machine this season names the reason, if there is one.
        const takenCountries = seasonEntries.filter(function (entry) { return entry.kind === 'machine' && isMachineTakeoverEntry(world, entry); })
            .map(function (entry) { return world.countries[entry.targetId]; })
            .sort(function (first, second) { return second.gdp - first.gdp; });
        if (takenCountries.length) return 'With ' + displayName(world, takenCountries[0].id) + ' under a machine';
        const largestKind = finaleId === 'last_day' ? 'sovereign' : finaleId === 'garden' ? 'guardian' : 'recluse';
        return 'With ' + MACHINE_KIND_PHRASES[largestKind] + ' ahead, and machine states holding ' + wholePercent(measures.machineShare) + ' of the world economy';
    }
    if (finaleId === 'accord') return 'With members of the AI Safety Treaty holding ' + wholePercent(measures.treatyLevel) + ' of the world\'s AI and the world holding its machines back (AI policy ' + signed(measures.meanAiPolicy, 2) + ')';
    if (finaleId === 'company_world') return 'With corporations holding ' + wholePercent(measures.corporateHold) + ' of the world economy';
    if (finaleId === 'glass_world') return 'With ' + wholePercent(measures.autocracyPopulationShare) + ' of the people under governments that watch them and cannot be removed';
    if (finaleId === 'free_world') return 'With ' + wholePercent(measures.freePopulationShare) + ' of the people under governments they can remove';
    return 'With no camp strong enough to settle it';
}
// Why the world no longer stands in the finale it stood in.
function finaleLostReasonOf(previousFinaleId, measures) {
    if (MACHINE_FINALE_IDS.includes(previousFinaleId)) return 'With the machine states pushed back to ' + wholePercent(measures.machineShare) + ' of the world economy';
    if (previousFinaleId === 'accord') {
        if (measures.machineShare >= FINALE_BARS.accordMachineShare) return 'With machine states holding ' + wholePercent(measures.machineShare) + ' of the world economy';
        if (measures.treatyLevel < FINALE_BARS.accordTreatyLevel) return 'With members of the AI Safety Treaty holding only ' + wholePercent(measures.treatyLevel) + ' of the world\'s AI';
        return 'With the world pushing its machines again (AI policy ' + signed(measures.meanAiPolicy, 2) + ')';
    }
    if (previousFinaleId === 'company_world') return 'With the corporations\' hold down to ' + wholePercent(measures.corporateHold) + ' of the world economy';
    if (previousFinaleId === 'glass_world') return 'With watched, unremovable governments down to ' + wholePercent(measures.autocracyPopulationShare) + ' of the people';
    if (previousFinaleId === 'free_world' && measures.machineShare >= 0.2) return 'With machine states holding ' + wholePercent(measures.machineShare) + ' of the world economy';
    return 'With free governments down to ' + wholePercent(measures.freePopulationShare) + ' of the people';
}
function finaleShiftTextOf(world, previousFinaleId, finaleId, seasonEntries) {
    if (!previousFinaleId || previousFinaleId === finaleId) return '';
    const measures = worldMeasuresOf(world);
    const isLowerFinale = finalePrecedenceOf(finaleId) > finalePrecedenceOf(previousFinaleId);
    const reason = isLowerFinale ? finaleLostReasonOf(previousFinaleId, measures) : finaleReachedReasonOf(world, finaleId, measures, seasonEntries);
    return reason + ', the world has become ' + FINALES[finaleId].title + ' (it was ' + FINALES[previousFinaleId].title + '). It is a stage, not an end.';
}

// ── A page over the game (a moment, the loss of control, the ending): the picture, the time and place in a label, the title
//    at display size, one paragraph, a panel of what matters, and the one button that is the thing to do ──
function pageHeadHtml(pictureSvg, titleText, titleClass, metaText) {
    return (pictureSvg ? '<div class="art-wide page-picture">' + pictureSvg + '</div>' : '')
        + '<div class="label page-meta">' + escapeHtml(metaText) + '</div>'
        + '<h1 class="page-title' + (titleClass ? ' ' + titleClass : '') + '">' + escapeHtml(titleText) + '</h1>';
}
function pagePanelHtml(labelText, innerHtml) {
    return '<div class="page-panel"><div class="section-label">' + escapeHtml(labelText) + '</div>' + innerHtml + '</div>';
}
function pageFootHtml(leftText, buttonsHtml) {
    return '<div class="page-foot"><span class="muted">' + escapeHtml(leftText) + '</span><span class="page-buttons">' + buttonsHtml + '</span></div>';
}
function seasonAndAgeText() {
    const age = ageOf(world);
    return seasonLabel(world) + ' · Age ' + age.numeral + ' · ' + age.name;
}

// The cause on a moment page, as one row: its status, its first measure on hover. causeId: the player's declared cause (kept through the watch).
function momentCauseHtml(causeId) {
    if (!causeId) return hasPlayer() ? hoverStatRowHtml('Your cause', 'none declared', 'muted', 'The game is open; declare one in STRATEGY.') : '';
    const standing = causeId === 'own_side' && !hasPlayer() ? null : causeStandingOf(world, causeId);
    if (!standing) return '';
    if (causeId === 'own_side') {
        return standing.objective ? hoverStatRowHtml('Your cause · ' + standing.objective.title, percent(standing.objective.progress), 'accent', standing.cause.name) : '';
    }
    const measure = standing.measures[0];
    return hoverStatRowHtml('Your cause · ' + standing.cause.name, CAUSE_STATUS_TEXTS[standing.status], standing.status === 'holds' ? 'good' : standing.status === 'fails' ? 'bad' : '',
        measure.label + ' ' + measure.nowText + ' (' + startPhraseOf(measure.startLabel, measure.startText) + ')');
}

// pagePositionText: where this page stands among the moments of the season ("1 of 3"), or ''.
function momentPageHtml(momentId, causeId, isTimed, pagePositionText) {
    const moment = MOMENTS[momentId];
    const finale = FINALES[finaleIdOf(world)];
    return pageHeadHtml(momentArtSvg(momentId), moment.title, 'moment-' + momentId, seasonAndAgeText())
        + '<p class="page-text">' + escapeHtml(plainTextOf(moment.card)) + '</p>'
        + pagePanelHtml('What changes now', '<div>' + escapeHtml(moment.rules) + '</div>')
        + '<div class="page-rows">' + hoverStatRowHtml('The world now', sentenceCaseOf(finale.title), '', finale.text + ' It is a stage, not an end.') + momentCauseHtml(causeId) + '</div>'
        + (isTimed ? '' : pageFootHtml(pagePositionText ? 'Moment ' + pagePositionText + ' of this season' : '',
            '<button class="button button-primary" onclick="continueFromMoment()">' + (momentPageQueue.length ? 'Next: ' + escapeHtml(pageTitleOf(momentPageQueue[0])) + ' →' : 'Continue →') + '</button>'));
}
function pageTitleOf(pageId) { return pageId === CONTROL_WARNING_PAGE_ID ? CONTROL_WARNING_TITLE : MOMENTS[pageId].title; }

// ── A machine movement in the player's own country ──
// When a machine movement appears in the player's state (or in a corporation's or movement's home), a page stops the
// game, once for each movement: what it promises, what it grew from and who funds it, how fast it grows and when it can
// rise, and what pulling the plug would do now. world.shownControlWarnings keeps "country:turn the movement began" for
// each page shown; it is saved.
const CONTROL_WARNING_PAGE_ID = 'loss_of_control';
const CONTROL_WARNING_TITLE = 'A MACHINE MOVEMENT';
let pulledPlugTurn = null;   // the season in which Pull the Plug was pressed on the page
function controlWarningHomeOf() {
    if (!hasPlayer()) return null;
    return playerType() === 'state' ? player() : world.countries[player().home] || null;
}
// Whether a movement in the player's country awaits its page; it counts as shown from now on.
function takeDueControlWarning() {
    const home = controlWarningHomeOf();
    if (!home || !home.machineWarning || world.status !== 'running') return false;
    const warningKey = home.id + ':' + home.machineWarning.turn;
    world.shownControlWarnings = world.shownControlWarnings || [];
    if (world.shownControlWarnings.includes(warningKey)) return false;
    world.shownControlWarnings.push(warningKey);
    pulledPlugTurn = null;
    return true;
}
function restoreControlOption() {
    if (playerType() !== 'state') return null;
    return playerActionOptions().find(function (option) { return option.action.id === 'restore_control'; }) || null;
}
// "+4.5% a year" / "−5.0% a year": how the following of a movement changes now.
function followingChangeText(country) {
    const changePerYear = followingChangePerYearOf(world, country);
    return (changePerYear >= 0 ? '+' : '−') + (100 * Math.abs(changePerYear)).toFixed(1) + ' points a year';
}
// The rows that tell where a machine movement stands: its following, its pace, when it can rise, what it would make.
function machineMovementRowsHtml(country) {
    const movement = machineMovementOf(world, country);
    const changePerYear = followingChangePerYearOf(world, country);
    const yearsToRise = changePerYear > 0 && movement.following < RISING_FOLLOWING ? Math.ceil((RISING_FOLLOWING - movement.following) / changePerYear) : null;
    const origin = MACHINE_ORIGINS[movement.originId];
    return hoverStatRowHtml('People who follow it', percent(movement.following), movement.following >= RISING_FOLLOWING ? 'bad' : '', 'The share of the people who march under its banner.')
        + hoverStatRowHtml(changePerYear >= 0 ? 'Growing' : 'Dwindling', followingChangeText(country), changePerYear >= 0 ? 'bad' : 'good',
            changePerYear >= 0 ? 'It grows faster the higher the chance that the machines here can take over (see below).' : 'The machines here can no longer take over: a member of the treaty, or AI held down.')
        + hoverStatRowHtml('It can rise', movement.following >= RISING_FOLLOWING ? 'now, any season' : 'at ' + percent(RISING_FOLLOWING) + (yearsToRise ? ', in about ' + yearsToRise + (yearsToRise === 1 ? ' year' : ' years') : ''), movement.following >= RISING_FOLLOWING ? 'bad' : '',
            'When it rises, its machines, its followers and the company that owns its systems fight the government in a civil war; most human states back the government.')
        + hoverStatRowHtml('If it wins', 'most likely ' + MACHINE_DISPOSITIONS[origin.disposition].name, '', 'It grew from ' + origin.label + ', which most often makes a ' + MACHINE_DISPOSITIONS[origin.disposition].name + ': '
            + MACHINE_DISPOSITIONS[origin.disposition].description);
}
// The chance of a machine takeover and what multiplies it, one factor after another.
function takeoverRiskHoverText(country) {
    const factors = emergenceFactorsOf(world, country);
    const definition = 'The chance each year that the machines of this country take over its government. Nothing before the Threshold, nor where the AI here is weaker than ' + EMERGENCE_CAPABILITY + ', nor in a member of ' + TREATY_NAME + '.';
    if (!factors) return definition;
    return definition + ' NOW: ' + factors.filter(function (entry) { return Math.abs(entry.factor - 1) >= 0.005; })
        .map(function (entry) { return entry.label + ' ×' + entry.factor.toFixed(2); }).join('; ') + '.';
}
// What lowers the risk besides the shutdown, each with its number now.
function takeoverRiskLeversHtml(home, isOwnState) {
    const takeoverFactor = lastingFactorOf(home, 'takeoverRisk');
    const isMember = isTreatyMember(world, home.id);
    const factorFigure = takeoverFactor.toFixed(2);
    const weaponsHeld = AUTONOMOUS_FORCE_TECH_IDS.filter(function (techId) { return home.techs.includes(techId); }).length;
    const weaponsCount = AUTONOMOUS_FORCE_TECH_IDS.length;
    const policyFigure = signed(home.aiPolicy, 2);
    // Each line is one whole sentence for each case (your own state, or another), so that it can be translated whole.
    let answersLine;
    if (isOwnState) answersLine = takeoverFactor < 1 ? 'Your answers at the Threshold and in the AI policy tree lower it: takeover risk ×' + factorFigure + '.'
        : takeoverFactor > 1 ? 'Your answers at the Threshold and in the AI policy tree raise it: takeover risk ×' + factorFigure + '.'
            : 'Your answers at the Threshold and in the AI policy tree leave it as it is (×1.00).';
    else answersLine = takeoverFactor < 1 ? 'Its answers at the Threshold and in the AI policy tree lower it: takeover risk ×' + factorFigure + '.'
        : takeoverFactor > 1 ? 'Its answers at the Threshold and in the AI policy tree raise it: takeover risk ×' + factorFigure + '.'
            : 'Its answers at the Threshold and in the AI policy tree leave it as it is (×1.00).';
    const weaponsLine = isOwnState
        ? 'Machines that run the weapons can hold a country; machines that only run its offices can be switched off. Your autonomous weapons technologies: ' + weaponsHeld + ' of ' + weaponsCount + '. Free institutions and a large state resist best.'
        : 'Machines that run the weapons can hold a country; machines that only run its offices can be switched off. Its autonomous weapons technologies: ' + weaponsHeld + ' of ' + weaponsCount + '. Free institutions and a large state resist best.';
    const policyLine = isOwnState
        ? 'Your AI policy is ' + policyFigure + '. A state that pushes AI hands more of itself to its systems; Restrict AI (DOMESTIC) pulls it back.'
        : 'Its AI policy is ' + policyFigure + '. A state that pushes AI hands more of itself to its systems; Lobby for Regulation, if you trade there, pulls it back.';
    let treatyLine;
    if (isMember) treatyLine = isOwnState ? 'You are a member of ' + TREATY_NAME + ': your AI is held below the threshold, and you cannot fall to your machines.'
        : 'It is a member of ' + TREATY_NAME + ': its AI is held below the threshold, and it cannot fall to its machines.';
    else treatyLine = isOwnState ? 'You are not a member of ' + TREATY_NAME + '. A member cannot fall to its machines; outside it, the world\'s risk drives this chance; Sign the AI Safety Treaty (DIPLOMACY) when you can.'
        : 'It is not a member of ' + TREATY_NAME + '. A member cannot fall to its machines; outside it, the world\'s risk drives this chance.';
    const lines = [
        'As things stand, the chance that ' + nameInSentenceOf(home) + ' passes to machine rule is ' + percent(emergenceRiskOf(world, home)) + ' a year.',
        answersLine, weaponsLine, policyLine, treatyLine
    ];
    return '<ul>' + lines.map(function (line) { return '<li>' + escapeHtml(line) + '</li>'; }).join('') + '</ul>';
}
// A country's name as it stands in a sentence: "the United States", "the Netherlands", "Brazil".
const NAMES_WITH_THE = /^(United |Republic |Netherlands|Philippines|Czech Republic|Central African|Democratic Republic|Gambia|Bahamas)/;
function nameInSentenceOf(country) { return (NAMES_WITH_THE.test(country.name) ? 'the ' : '') + country.name; }
function controlWarningPageHtml() {
    const home = controlWarningHomeOf();
    const homeName = nameInSentenceOf(home);
    const isOwnState = playerType() === 'state';
    const age = ageOf(world);
    let html = pageHeadHtml(momentArtSvg('threshold'), CONTROL_WARNING_TITLE, 'loss-of-control', seasonLabel(world) + ' · Age ' + age.numeral + ' · ' + home.name + (isOwnState ? '' : ', your home'));
    if (!home.machineWarning) {
        // The plug was pulled on this page: the movement fell apart, or its machines rose at once.
        const civilWarHere = civilWarIn(world, home.id);
        if (civilWarHere && civilWarHere.kind === 'machines') {
            return html + '<p class="page-text">The shutdown began, and the machines did not wait for it to finish. ' + escapeHtml(civilWarHere.rebel.name) + ' has risen: its systems, its followers and the money behind it against your government. '
                + 'The shutdown took part of their arms; the rest is in the field.</p>'
                + pageFootHtml('Civil war', '<button class="button button-quiet" onclick="continueFromMoment()">Continue</button><button class="button button-primary" onclick="continueFromMoment(); openCivilWarPanel(' + civilWarHere.id + ')">Open the civil war →</button>');
        }
        return html + '<p class="page-text">The shutdown holds. Engineers walk the halls of the ministries with printed checklists, the servers of the movement are seized, and its followers read, for the first time, who wrote its program. '
            + escapeHtml(homeName.charAt(0).toUpperCase() + homeName.slice(1)) + ' is governed by people, this season.</p>'
            + pageFootHtml('The movement falls apart', '<button class="button button-primary" onclick="continueFromMoment()">Continue →</button>');
    }
    const movement = machineMovementOf(world, home);
    html += '<p class="page-text">In ' + escapeHtml(homeName) + ' a movement has appeared under the banner of ' + escapeHtml(movement.banner) + '. It promises ' + escapeHtml(movement.promise) + '. '
        + 'Its program reads as if written by the systems that run the country (' + escapeHtml(MACHINE_ORIGINS[movement.originId].label) + '), and behind it stand ' + escapeHtml(withoutFlags(movementBackingTextOf(world, movement))) + '. '
        + 'Most of its followers do not know who leads it.</p>';
    html += pagePanelHtml('Where it stands', machineMovementRowsHtml(home));
    const option = restoreControlOption();
    let leverHtml = '';
    if (isOwnState && option) {
        const willRise = movement.following >= PROVOKED_FOLLOWING;
        let effectLines = [];
        // The changes fall on the player's own country, so its name is left off each line.
        const ownPrefix = plainNameOf(world.player.id) + ': ';
        try {
            effectLines = expectedChangesOf(world, world.player.id, option.action, option.targetId).map(describeExpectedChange).filter(Boolean).map(withoutFlags)
                .map(function (line) { return line.indexOf(ownPrefix) === 0 ? line.slice(ownPrefix.length) : line; });
        } catch (error) { effectLines = []; }
        leverHtml += hoverStatRowHtml('Pull the Plug costs', option.cost + ' PP', '', 'You hold ' + Math.floor(player().powerPoints) + ' PP')
            + hoverStatRowHtml('What happens now', willRise ? 'it rises at once, with less of the army' : 'it falls apart', willRise ? 'bad' : 'good',
                'Below ' + percent(PROVOKED_FOLLOWING) + ' of the people it is broken; from ' + percent(PROVOKED_FOLLOWING) + ' it rises at once, but without the part of its arms the shutdown took. Waiting lets it grow.')
            + (effectLines.length ? hoverStatRowHtml('It also costs', effectLines.join(', '), 'bad', option.action.description) : '');
    } else if (isOwnState) {
        leverHtml += '<div class="secondary">Pull the Plug cannot be ordered now.</div>';
    } else {
        leverHtml += '<div class="secondary">Only the government of ' + escapeHtml(homeName) + ' can pull the plug. If the machines rise, you can take a side in the civil war; if they win, you will be asked what to do: serve the machine, leave, or '
            + (playerType() === 'corporation' ? 'switch it off.' : 'organise inside.') + '</div>';
    }
    html += pagePanelHtml('The lever', leverHtml) + foldHtml('What slows it', takeoverRiskLeversHtml(home, isOwnState));
    const canPull = Boolean(option) && option.cost <= player().powerPoints;
    html += pageFootHtml(percent(movement.following) + ' follow it', option
        ? '<button class="button button-quiet" onclick="continueFromMoment()">Not now</button><button class="button button-primary"' + (canPull ? '' : ' disabled title="Not enough power points"') + ' onclick="restoreControlFromWarning()">Pull the Plug · ' + option.cost + ' PP</button>'
        : '<button class="button button-primary" onclick="continueFromMoment()">Continue →</button>');
    return html;
}
window.restoreControlFromWarning = function () {
    const option = restoreControlOption();
    if (!option || option.cost > player().powerPoints || !isMomentPageOpen()) return;
    pulledPlugTurn = world.turn;
    window.doAction('restore_control', option.targetId);
    document.getElementById('ending-body').innerHTML = controlWarningPageHtml();
};

// The pages of the moments shown now, one after the other; afterPages runs when the last is closed.
// isTimed: during the watch each page stays for a few seconds and goes by itself.
const MOMENT_PAGE_SECONDS = 6;
let momentPageQueue = [];
let momentPageCount = 0;   // the pages of this season's moments, shown and to be shown
let isMomentPageShowing = false;
let afterMomentPages = null;
let momentPageTimer = null;
let isMomentPageTimed = false;
let watchedFormerPlayer = null;   // during the watch: the player whose role is gone
function isMomentPageOpen() { return isMomentPageShowing; }
function showMomentPages(momentIds, isTimed, afterPages) {
    if (!momentIds.length) { afterPages(); return; }
    momentPageQueue = momentIds.slice();
    momentPageCount = momentIds.length;
    afterMomentPages = afterPages;
    isMomentPageTimed = isTimed;
    // Nothing else is told over a moment: the banner waits for the report.
    document.getElementById('headline').className = 'off';
    window.closeReport();
    showNextMomentPage();
}
function showNextMomentPage() {
    clearTimeout(momentPageTimer);
    const momentId = momentPageQueue.shift();
    if (!momentId) {
        isMomentPageShowing = false;
        showScreen(null);
        const waiting = afterMomentPages;
        afterMomentPages = null;
        if (waiting) waiting();
        return;
    }
    isMomentPageShowing = true;
    const causeId = hasPlayer() ? world.player.causeId || null : watchedFormerPlayer ? watchedFormerPlayer.causeId || null : null;
    const pagePositionText = momentPageCount > 1 ? (momentPageCount - momentPageQueue.length) + ' of ' + momentPageCount : '';
    const isWarningPage = momentId === CONTROL_WARNING_PAGE_ID;
    document.getElementById('ending-body').innerHTML = isWarningPage ? controlWarningPageHtml() : momentPageHtml(momentId, causeId, isMomentPageTimed, pagePositionText);
    document.getElementById('screen-ending').scrollTop = 0;
    showScreen('ending');
    renderDecisionDialog();
    if (isWarningPage) playSound('machine');
    else playMomentCue(momentId);
    if (isMomentPageTimed) momentPageTimer = setTimeout(showNextMomentPage, MOMENT_PAGE_SECONDS * 1000);
}
window.continueFromMoment = function () { if (isMomentPageShowing && !isMomentPageTimed) showNextMomentPage(); };
// The test console plays seasons without the pages: they are closed at once (they were already marked as shown).
function skipMomentPages() { momentPageQueue = []; if (isMomentPageShowing) showNextMomentPage(); }

// One season of the world advanced, and what it brought. Nothing is shown yet but the lines of the event log.
function advanceOneSeason() {
    const resolvedSeason = seasonLabel(world);
    const techsBefore = new Set(player().techs);
    const decisionIdsBefore = new Set(pendingDecisions().map(function (decision) { return decision.id; }));
    // The season's news is what the log gains while the season is advanced (the log only ever grows), so that an entry
    // written after the season counter moved on is told in this report and not again in the next.
    const logLengthBefore = world.log.length;
    const playerWarPairKeysBefore = playerWarPairKeysOf(world);
    const finaleIdBefore = finaleIdOf(world);
    ensureShownMoments(world);
    advanceWorld(world, gameData);
    const seasonEntries = world.log.slice(logLengthBefore);
    const playerWarPairKeys = playerWarPairKeysBefore.concat(world.player ? playerWarPairKeysOf(world) : []);
    // The moments that began this season are marked as shown at once, so that a save made now never shows them again.
    const dueMomentIds = momentsDueOf(world);
    world.shownMoments = world.shownMoments.concat(dueMomentIds);
    const isControlWarningDue = takeDueControlWarning();
    const finaleShiftText = world.status === 'running' ? finaleShiftTextOf(world, finaleIdBefore, finaleIdOf(world), seasonEntries) : '';
    const newTechIds = player().techs.filter(function (techId) { return !techsBefore.has(techId); });
    const news = seasonEntries.filter(function (entry) { return entry.kind !== 'action' && entry.kind !== 'tech'; });
    for (const entry of news) {
        // The start and the end of any war is always told: a war that only vanished from the map would be a riddle.
        // A decision is not news: it waits under WAITING FOR YOU.
        if (entry.kind === 'decision') continue;
        if (entry.importance >= 3 || entry.kind === 'war' || (entry.importance >= 2 && touchesPlayer(entry))) addMessage(entry.text, entry.importance >= 3 ? 'crit' : 'hi', eventExplanationHtml(entry, true), 'news');
    }
    const turnReport = world.turnReport || {};
    const completedFocusIds = turnReport.completedFocusIds || (turnReport.completedFocusId ? [turnReport.completedFocusId] : []);
    const newDecisionCount = pendingDecisions().filter(function (decision) { return !decisionIdsBefore.has(decision.id); }).length;
    return {
        newDecisionCount: newDecisionCount,
        resolvedSeason: resolvedSeason, seasonEntries: seasonEntries, playerWarPairKeys: playerWarPairKeys, dueMomentIds: dueMomentIds,
        isControlWarningDue: isControlWarningDue, finaleShiftText: finaleShiftText, newTechIds: newTechIds, news: news, completedFocusCount: completedFocusIds.length,
    };
}

// The season that was advanced last is shown: its moments (each on a page), the warning on the player's own country,
// then the ending or the season report. skippedSeasonLines: one line for each season NEXT YEAR passed over before it.
function presentSeason(season, skippedSeasonLines, stopReason, isNextYear) {
    shownMomentEntries = momentEntriesOf(world, season.seasonEntries, season.dueMomentIds);
    syncWarArcs();
    // NEXT YEAR shows the box of a new technology only when the technology is why it stopped; otherwise the technology is
    // a line of the report, like the rest of the year.
    const isTechnologyBoxShown = !isNextYear || stopReason === STOP_REASON_TECHNOLOGY;
    for (const techId of season.newTechIds) {
        addMessage(TECHNOLOGY_PREFIX + TECH_BY_ID[techId].name, 'hi', '', 'technology');
        if (isTechnologyBoxShown) tcCompleteResearch(techId);
    }
    if (!isTechnologyBoxShown) { tcDraw(); tcUpdateCard(); }
    // When NEXT YEAR stopped for a decision, the decision comes first and the season report follows its answer.
    isReportAfterDecisions = isNextYear && stopReason === STOP_REASON_DECISION;
    lastReportHtml = buildReportHtml(season.seasonEntries, season.playerWarPairKeys, season.resolvedSeason, season.newTechIds, season.dueMomentIds, season.finaleShiftText, skippedSeasonsHtml(skippedSeasonLines, stopReason || ''));
    refreshAll();
    guideEvent('endTurn');
    autosave();
    // The sound of the season: war and regime change first, otherwise the category of the headline event.
    // A moment of the world brings its own cue with its page.
    const loudest = season.news.filter(function (entry) { return entry.importance >= 2; }).sort(function (first, second) { return second.importance - first.importance; })[0];
    const isPageSeason = season.dueMomentIds.length > 0 || season.isControlWarningDue;
    if (!isPageSeason && loudest && loudest.kind === 'war') playSound('war');
    else if (!isPageSeason && loudest && loudest.kind === 'regime') playSound('regime');
    else if (!isPageSeason && loudest && loudest.kind === 'event') playEventSound(loudest.category);
    else if (!isPageSeason) playSound('season');
    const incomeReceived = world.turnReport ? Math.round(world.turnReport.income.net) : 0;
    if (incomeReceived) showFloatingNumber(document.getElementById('pp-val'), '+' + incomeReceived + ' PP', 'tone-good');
    // The moments of the season come first, each on a page of its own; then the ending, or the season report.
    if (world.status !== 'running') { showMomentPages(season.dueMomentIds, false, showEnding); return; }
    const pageIds = season.dueMomentIds.concat(season.isControlWarningDue ? [CONTROL_WARNING_PAGE_ID] : []);
    // One thing at a time: a newly acquired technology is shown first, and the season report follows when it is dismissed.
    function showPagesThenReport() {
        showMomentPages(pageIds, false, function () {
            if (isReportAfterDecisions) {
                renderDecisionDialog();
                if (!document.getElementById('decision-dialog').classList.contains('off')) return;
                isReportAfterDecisions = false;
            }
            showSeasonReport();
        });
    }
    if (season.newTechIds.length && isSpeechBoxOpen()) {
        afterSpeechBox = showPagesThenReport;
        const dismissButton = document.getElementById('btn-speech-close');
        if (dismissButton) { dismissButton.textContent = 'Season report →'; dismissButton.className = 'button button-primary'; }
    } else {
        showPagesThenReport();
    }
}

function showSeasonReport() { window.reopenReport(); showNewHeadlines(); guideEvent('reportOpened'); }
// The season report held back behind a decision is shown once no decision waits on screen.
function showReportAfterDecisions() {
    if (!isReportAfterDecisions || !document.getElementById('decision-dialog').classList.contains('off')) return;
    isReportAfterDecisions = false;
    showSeasonReport();
}

// Whether the season may end now: nothing that must be seen first is on screen.
function isSeasonReadyToEnd() {
    return document.getElementById('report').classList.contains('off') && !isMomentPageOpen() && !afterSpeechBox && !decisionResultShown;
}

window.endTurn = function () {
    if (!hasPlayer()) return;
    // The role is gone or the world has ended: the same button leads back to the ending.
    if (!isWorldRunning()) { showEnding(); return; }
    // A season report is still waiting behind the technology box: show it before anything else happens.
    if (afterSpeechBox) { window.hideSpeechBox(); return; }
    // While a report or a moment of the world is on screen, the season cannot end.
    if (!isSeasonReadyToEnd()) return;
    window.hidePreview();
    presentSeason(advanceOneSeason(), [], '', false);
};

// NEXT YEAR: up to four seasons in a row. It stops after a season that brings what the player must see or answer: a
// moment, the warning on the player's own country, a decision first put this season (not one set aside with DECIDE
// LATER), news of the first importance about the player, the player's war, the machines or a moment, a focus finished
// that leaves its tree idle, or a technology finished with nothing in research. Everything else becomes one line of the
// skipped seasons, and the report of the season it stopped on says why it stopped. A decision is put first and the
// report follows its answer, so that a stop for a decision costs one press more than the answer.
const SEASONS_IN_NEXT_YEAR = 4;
const STOP_REASON_DECISION = 'a decision put to you this season';
const STOP_REASON_TECHNOLOGY = 'a technology finished, and nothing is in research';
// Whether a line of the first importance is the player's business: it names the player, tells of the player's war, of
// the machines, or of a moment of the world.
function isPlayersBusiness(entry, playerWarPairKeys) {
    if (entry.importance < 3) return false;
    if (touchesPlayer(entry) || entry.kind === 'machine' || momentIdOfEntry(entry)) return true;
    return entry.kind === 'war' && Boolean(entry.actorId && entry.targetId) && playerWarPairKeys.includes(warPairKeyOf(entry.actorId, entry.targetId));
}
// Why NEXT YEAR stops after this season, in words, or '' when it goes on.
function stopReasonOf(season) {
    if (world.status !== 'running') return 'the world has ended';
    if (season.dueMomentIds.length) return 'a moment of the world';
    if (season.isControlWarningDue) return 'the warning on your own country';
    if (season.newDecisionCount) return STOP_REASON_DECISION;
    if (season.seasonEntries.some(function (entry) { return isPlayersBusiness(entry, season.playerWarPairKeys); })) return 'news that concerns you';
    if (season.completedFocusCount && isFocusIdle()) return 'a focus finished, and nothing is under way';
    if (season.newTechIds.length && !player().research.techId && !world.player.autoResearch) return STOP_REASON_TECHNOLOGY;
    return '';
}
function skippedSeasonLineOf(season) {
    const headline = seasonHeadlineOf(season.seasonEntries, season.playerWarPairKeys, []);
    const headlineText = !headline ? 'A quiet season.' : headline.kind === 'event' && EVENT_BY_ID[headline.eventId] ? EVENT_BY_ID[headline.eventId].name : sentenceOf(headline.text);
    const techText = season.newTechIds.length ? ' Technology acquired: ' + season.newTechIds.map(function (techId) { return TECH_BY_ID[techId].name; }).join(', ') + '.' : '';
    return season.resolvedSeason + ': ' + headlineText + techText;
}
function skippedSeasonsHtml(skippedSeasonLines, stopReason) {
    if (!skippedSeasonLines.length && !stopReason) return '';
    return (stopReason ? '<div class="report-note">Next year stopped here for ' + escapeHtml(stopReason) + '.</div>' : '')
        + (skippedSeasonLines.length ? foldHtml('The seasons before (' + skippedSeasonLines.length + ')', skippedSeasonLines.map(function (line) { return reportLine(line); }).join('')) : '');
}
window.endYear = function () {
    if (!hasPlayer() || isGuideActive()) return;
    if (!isWorldRunning()) { showEnding(); return; }
    if (afterSpeechBox) { window.hideSpeechBox(); return; }
    if (isMomentPageOpen()) return;
    // A report on screen has been read: the press closes it and goes on, unless a decision waits behind it.
    if (!document.getElementById('report').classList.contains('off')) {
        window.closeReport();
        if (pendingDecisions().some(function (decision) { return !postponedDecisionIdsNow().has(decision.id); })) return;
    }
    // A decision on screen is answered first (or set aside with DECIDE LATER).
    if (!document.getElementById('decision-dialog').classList.contains('off')) return;
    window.hidePreview();
    const skippedSeasonLines = [];
    let season = advanceOneSeason();
    let stopReason = stopReasonOf(season);
    for (let seasonNumber = 1; seasonNumber < SEASONS_IN_NEXT_YEAR && !stopReason; seasonNumber++) {
        skippedSeasonLines.push(skippedSeasonLineOf(season));
        for (const techId of season.newTechIds) addMessage(TECHNOLOGY_PREFIX + TECH_BY_ID[techId].name, 'hi', '', 'technology');

        season = advanceOneSeason();
        stopReason = stopReasonOf(season);
    }
    presentSeason(season, skippedSeasonLines, stopReason, true);
};

// The foot of the report: where the world stands now, and its one button. When a decision waits, the button opens it.
function renderReportButton() {
    const button = document.getElementById('btn-report-continue');
    button.textContent = pendingDecisions().length ? 'Answer the decision →' : 'Continue';
}
window.continueFromReport = function () {
    const hasDecision = pendingDecisions().length > 0;
    window.closeReport();
    if (hasDecision) window.openDecisions();
};
window.reopenReport = function () {
    if (!lastReportHtml) return;
    document.getElementById('report-body').innerHTML = lastReportHtml;
    document.getElementById('report-body').scrollTop = 0;
    // (two whole lines, so that each language gets the line whole)
    const reportFootText = !world ? '' : world.status === 'running'
        ? 'Now ' + seasonLabel(world) + ' · the world now: ' + sentenceCaseOf(FINALES[finaleIdOf(world)].title)
        : 'Now ' + seasonLabel(world);
    document.getElementById('report-foot').textContent = reportFootText;
    document.getElementById('report').classList.remove('off');
    // After the report is on screen: the decision box waits until the report is closed.
    renderDecisions();
};
window.closeReport = function () {
    const wasOpen = !document.getElementById('report').classList.contains('off');
    document.getElementById('report').classList.add('off');
    if (wasOpen && world) guideEvent('reportClosed');
    if (world) renderDecisionDialog();
};

// How the role's standing compares with 2027, in plain words (no verdict on the player).
function scoreRating(score) {
    if (score > 0.05) return 'AHEAD OF 2027';
    if (score < -0.05) return 'BEHIND 2027';
    return 'LEVEL WITH 2027';
}

// ═══════════════════════════════════════════
//  ENDING
// ═══════════════════════════════════════════
function yearOfTurnNumber(turn) { return START_YEAR + Math.floor((turn - 1) / TURNS_PER_YEAR); }

// A role that saw the world to its end: one sentence for each kind of role in each finale ({name} is the role's name).
const FATE_IN_FINALE = {
    state: {
        last_day: '{name} is one of the last human governments, kept at the margins of a world whose machines no longer need people.',
        garden: '{name} still has a government of its own. Around it the kept countries ask their people nothing, and some of its own people envy them.',
        silence: '{name} governs its own people beside the vast works of the machines: small, free and unconsulted.',
        ruin: '{name} came through the burning. Its government counts its people again and rations what is left.',
        accord: '{name} lives under the Accord: slower machines, inspectors in its laboratories, and its own hands on the switch.',
        company_world: '{name} still flies its flag, and more of its laws are written by the companies that hold its neighbours.',
        glass_world: '{name} keeps its government in a world where most people are watched and cannot remove theirs.',
        free_world: '{name} keeps its government in a world where most people can remove theirs.',
        divided_world: '{name} stands behind one of the walls of a divided world, armed and watching the others.',
    },
    corporation: {
        last_day: '{name} still runs, as a supplier to machines that have no use for its customers.',
        garden: '{name} has nothing left to sell to people who are given everything. Its servers work for the machines that keep them.',
        silence: '{name} trades along the human edges of the world. The machines build without it.',
        ruin: '{name} sells generators and water filters in the ruins. Its datacenters are cold.',
        accord: '{name} builds under inspection. Its frontier models are licensed, counted and slowed.',
        company_world: '{name} is one of the owners of the world. Governments answer to its board.',
        glass_world: '{name} serves the governments that watch. Its systems log every hour of their people.',
        free_world: '{name} is a company among others: regulated, sued, and argued over in elections.',
        divided_world: '{name} sells on one side of the walls and is banned on the others.',
    },
    nsa: {
        last_day: '{name} keeps its people together in the places the machines have not yet wanted.',
        garden: '{name} meets in the gardens of the kept world. Its members are fed, and still argue about what they are for.',
        silence: '{name} lives on in the old towns at the edges of the machines\' works.',
        ruin: '{name} is one of the few things still standing that people trust. It feeds the living and buries the dead.',
        accord: '{name} lives in a slower world, and many of its members say it is the one they asked for.',
        company_world: '{name} organises customers who have no vote. It meets where the contracts do not reach.',
        glass_world: '{name} is watched at every meeting it holds. It speaks carefully, or it speaks in secret.',
        free_world: '{name} marches, petitions and argues in a world that still lets it.',
        divided_world: '{name} is welcome on one side of the walls and hunted on the other.',
    },
};

// What became of the player's role, as { title, text }.
function fateOfRole() {
    const name = displayName(world, world.player.id);
    const former = world.formerPlayer;
    const endReason = former ? former.endReason : world.endReason;
    const fellText = former ? ' in ' + former.year : '';
    if (endReason === 'ousted') return { title: 'YOUR GOVERNMENT FELL' + fellText.toUpperCase(), text: 'The people, the generals or the victors decided they no longer needed you. ' + name + ' is now ruled by ' + regimeLabel(player().regime) + ' ideology.' };
    if (endReason === 'machine_takeover') return { title: 'SET ASIDE' + fellText.toUpperCase(), text: name + ' passed to machine rule' + fellText + '. ' + (player().machineRule ? MACHINE_DISPOSITIONS[player().machineRule.disposition].description : 'People have since taken it back.') };
    if (endReason === 'dispersed') return { title: 'SCATTERED' + fellText.toUpperCase(), text: name + ' lost what it stood on' + fellText + ': no markets, or no followers, were left to it.' };
    const kind = playerType() === 'state' ? 'state' : playerType() === 'corporation' ? 'corporation' : 'nsa';
    const finaleId = world.finale ? world.finale.id : finaleIdOf(world);
    let text = FATE_IN_FINALE[kind][finaleId].replace('{name}', name);
    if (kind === 'state') {
        const worldGdp = listCountries(world).reduce(function (sum, country) { return sum + country.gdp; }, 0);
        text += ' It is governed by ' + rulerLabelOf(player()) + ', with ' + percent(player().gdp / worldGdp) + ' of the world economy.';
    } else if (kind === 'corporation') {
        const heldCount = capturedCountriesOf(world, player()).length;
        text += ' Its footprint is ' + (100 * footprintShareOf(world, player())).toFixed(1) + '% of the world economy' + (heldCount ? ', and it holds ' + heldCount + (heldCount === 1 ? ' government.' : ' governments.') : '.');
    } else {
        text += ' Its followers are ' + (100 * followerShareOfWorld(world, world.player.id)).toFixed(1) + '% of humanity.';
    }
    return { title: 'YOU SAW IT THROUGH', text: text };
}

// ── The ending, in three pages ──
// (1) THE LAST DAY OF THIS WORLD: the finale, its picture, the year, what became of work, power and people, the counts.
// (2) HOW IT CAME TO THIS: the seven forks as sentences, each with its year where it has one; the fate of the role.
// (3) YOUR PART: the cause, where the player pushed the world, and the player's acts grouped by action.
const ENDING_ACT_LINE_COUNT = 8;
const ENDING_PAGE_TITLES = ['THE LAST DAY OF THIS WORLD', 'HOW IT CAME TO THIS', 'YOUR PART'];
let endingPageIndex = 0;

// The year in which a fork was decided, or null where no single year decided it.
function forkYearOf(worldFork) {
    const history = world.history || {};
    const machines = world.machines || {};
    const accordTurn = world.turningPoints ? world.turningPoints.butlerian_accord : undefined;
    let turn = 0;
    if (worldFork.id === 'race') turn = world.thresholdTurn || 0;
    else if (worldFork.id === 'displacement') turn = history.displacementTurn || 0;
    else if (worldFork.id === 'breach') {
        const outcomes = history.worldWarOutcomes || [];
        turn = worldFork.branchId === 'ruin' ? history.ruinTurn || 0 : outcomes.length ? outcomes[outcomes.length - 1].turn : 0;
    } else if (worldFork.id === 'holder') turn = worldFork.branchId === 'put_away' && accordTurn !== undefined ? accordTurn : world.thresholdTurn || 0;
    else if (worldFork.id === 'delegation') turn = worldFork.branchId === 'ruler' ? machines.firstTurn || 0 : 0;
    else if (worldFork.id === 'answer') turn = worldFork.branchId === 'withdraw' && accordTurn !== undefined ? accordTurn : 0;
    return turn ? yearOfTurnNumber(turn) : null;
}

function endingFirstPageHtml(finale) {
    const shares = machineSharesOf(world);
    const livingShare = listCountries(world).reduce(function (sum, country) { return sum + country.population; }, 0) / Math.max(1, (world.history || {}).startPopulation || 1);
    const machineStateCount = machineStatesOf(world).length;
    return pageHeadHtml(finaleArtSvg(world.finale.id), finale.title, 'finale-' + world.finale.id, world.finale.year + ' · ' + ENDING_PAGE_TITLES[0])
        + finaleClosingHtml(finale)
        + (finale.argument ? pagePanelHtml('Why the world ended here', '<p class="page-text">' + escapeHtml(finale.argument) + '</p>') : '')
        + pageSectionHtml('The count', '<div class="page-rows two-columns">'
            + hoverStatRowHtml('States governed by machines', machineStateCount, machineStateCount ? 'machine' : '', machineStateCount ? 'They hold ' + percent(shares.total) + ' of the world economy' : '')
            + hoverStatRowHtml('Machine states that fell', (world.stats.liberations || 0) + (world.stats.machineCollapses || 0), '', 'Taken back by people, or broken in wars between machines')
            + hoverStatRowHtml('Civil wars', world.stats.civilWars || 0, '', '')
            + hoverStatRowHtml('Regimes that fell', world.stats.regimeChanges.length, '', '')
            + hoverStatRowHtml('World wars', world.stats.worldWars || 0, (world.stats.worldWars || 0) ? 'bad' : '', '')
            + hoverStatRowHtml('Nuclear strikes', world.stats.nuclearStrikes || 0, (world.stats.nuclearStrikes || 0) ? 'bad' : '', '')
            + hoverStatRowHtml('AI catastrophes', world.stats.catastrophes || 0, (world.stats.catastrophes || 0) ? 'bad' : '', 'Pandemics, replicators, launches and escapes let loose by banned AI outside the treaty')
            + hoverStatRowHtml('People alive', percent(livingShare) + ' of 2027', livingShare < 0.9 ? 'bad' : '', 'Of the world\'s people in 2027; humanity ends below half') + '</div>');
}

// The stages the world passed through before it settled, each with its years.
function endingStagesHtml() {
    const stages = (world.finale && world.finale.stages) || stagesOf(world).map(function (stage) { return { id: stage.id, year: yearOfTurnNumber(Math.max(1, stage.turn)) }; });
    return pageSectionHtml('The stages it passed through', stages.map(function (stage, stageIndex) {
        const nextStage = stages[stageIndex + 1];
        const untilYear = nextStage ? nextStage.year : world.finale.year;
        return '<div class="fork-row"><span class="strong">' + stage.year + (untilYear !== stage.year ? '–' + untilYear : '') + '</span><span>' + escapeHtml(sentenceCaseOf(FINALES[stage.id].title)) + ': ' + escapeHtml(FINALES[stage.id].text) + '</span></div>';
    }).join('') + '<div class="muted">Each held for a while, and none of them was an end.</div>');
}

// The AI catastrophes of the world, each in its year: the deaths the forks do not tell.
const ENDING_CATASTROPHE_LINE_COUNT = 8;
function endingCatastrophesHtml() {
    const entries = world.log.filter(function (entry) { return entry.kind === 'catastrophe' && entry.importance >= 3; });
    if (!entries.length) return '';
    const rowsHtml = entries.slice(0, ENDING_CATASTROPHE_LINE_COUNT).map(function (entry) {
        return '<div class="fork-row"><span class="strong">' + entry.year + '</span><span>' + escapeHtml(sentenceOf(plainTextOf(withoutFlags(entry.summary || entry.text.replace(/^CATASTROPHE:\s*/, ''))))) + '</span></div>';
    }).join('');
    const moreCount = entries.length - ENDING_CATASTROPHE_LINE_COUNT;
    return pageSectionHtml('The AI catastrophes', rowsHtml + '<div class="muted">' + (moreCount > 0 ? moreCount + ' more. ' : '')
        + 'Each came from banned AI held outside the treaty, or from a system that had escaped its owner.</div>');
}
function endingSecondPageHtml(finale) {
    let html = pageHeadHtml('', ENDING_PAGE_TITLES[1], 'finale-' + world.finale.id, world.finale.year + ' · ' + finale.title)
        + endingStagesHtml()
        + endingCatastrophesHtml()
        + pageSectionHtml('The seven forks', forksOf(world).map(function (worldFork) {
            const branch = worldFork.branches.find(function (candidate) { return candidate.id === worldFork.branchId; });
            const year = forkYearOf(worldFork);
            return '<div class="fork-row"><span class="strong">' + (year || '') + '</span><span>' + escapeHtml(branch ? branch.sentence || branch.label : worldFork.question) + '</span></div>';
        }).join(''));
    if (hasPlayer()) {
        const fate = fateOfRole();
        html += pageSectionHtml(plainNameOf(world.player.id) + ' · ' + fate.title, '<p class="page-text">' + escapeHtml(plainTextOf(fate.text)) + '</p>');
    }
    return html;
}

// The player's own acts (not the computer's after the role was gone), grouped by action, the most frequent first:
// [{ label, count, firstYear, lastYear }].
function playerActsByActionOf(actionLabels) {
    const lastTurnOfPlayer = world.formerPlayer ? world.formerPlayer.turn : Infinity;
    const groupByActionId = {};
    for (const act of world.stats.actions) {
        if (act.actorId !== world.player.id || !act.success || act.turn > lastTurnOfPlayer) continue;
        const year = yearOfTurnNumber(act.turn);
        const group = groupByActionId[act.actionId] || (groupByActionId[act.actionId] = { label: actionLabels[act.actionId] || act.actionId, count: 0, firstYear: year, lastYear: year });
        group.count += 1;
        group.firstYear = Math.min(group.firstYear, year);
        group.lastYear = Math.max(group.lastYear, year);
    }
    return Object.values(groupByActionId).sort(function (first, second) { return second.count - first.count || first.firstYear - second.firstYear; });
}
function actGroupText(group) {
    const timesText = group.count === 1 ? 'once' : group.count === 2 ? 'twice' : group.count + ' times';
    return timesText + ', ' + (group.firstYear === group.lastYear ? group.firstYear : group.firstYear + '–' + group.lastYear);
}

function endingThirdPageHtml(finale) {
    const actionLabels = {};
    for (const action of ACTIONS[playerType() === 'state' ? 'state' : playerType() === 'corporation' ? 'corporation' : 'nsa']) actionLabels[action.id] = action.label;
    const part = playerPartOf(world, world.player.id, actionLabels);
    let html = pageHeadHtml('', ENDING_PAGE_TITLES[2], 'finale-' + world.finale.id, plainNameOf(world.player.id) + ' · ' + finale.title);
    const chosenCause = causeOfPlayer(world);
    if (!chosenCause) {
        html += pageSectionHtml('Your cause', '<div class="secondary">You declared none. You played as you saw fit.</div>');
    } else {
        const standing = causeStandingOf(world, chosenCause.id);
        let causeHtml = hoverStatRowHtml(chosenCause.name, standing.holds ? 'it holds' : 'it did not hold', standing.holds ? 'good' : 'bad', chosenCause.text || '');
        if (chosenCause.id === 'own_side') {
            if (standing.objective) causeHtml += hoverStatRowHtml(standing.objective.title, percent(standing.objective.progress) + ' of the way', standing.holds ? 'accent' : '', '');
        } else {
            causeHtml += standing.measures.map(function (measure) {
                return hoverStatRowHtml(measure.label, startPhraseOf(measure.startLabel, measure.startText) + ' → ' + measure.nowText, measure.tone === 'good' ? 'good' : measure.tone === 'bad' ? 'bad' : '', '');
            }).join('');
        }
        html += pageSectionHtml('Your cause', causeHtml);
    }
    if (part.pushes.length) {
        html += pageSectionHtml('The questions of the age: where the world went, and which way your acts leaned', part.pushes.map(function (push) {
            const actsText = push.leaningActs.slice(0, 3).map(function (act) { return act.label + ' ×' + act.count; }).join(', ');
            return hoverStatRowHtml(push.question, 'The world: ' + push.worldWent.toLowerCase(), '', '')
                + '<div class="secondary ending-lean">Your acts leaned toward ' + escapeHtml(push.pushedToward) + (actsText ? ' (' + escapeHtml(actsText) + ')' : '')
                + (push.isSameWay ? ', and the world went that way.' : ', but the world went another way.') + '</div>';
        }).join(''));
    }
    const actGroups = playerActsByActionOf(actionLabels);
    html += pageSectionHtml('What you did', actGroups.length
        ? '<div class="page-rows two-columns">' + actGroups.slice(0, ENDING_ACT_LINE_COUNT).map(function (group) { return hoverStatRowHtml(group.label, actGroupText(group), '', ''); }).join('') + '</div>'
            + (actGroups.length > ENDING_ACT_LINE_COUNT ? '<div class="muted">And ' + (actGroups.length - ENDING_ACT_LINE_COUNT) + ' other kinds of act.</div>' : '')
        : '<div class="secondary">You did nothing the world recorded.</div>');
    return html;
}

// What became of work, of power and of people: three short paragraphs, each led by its word.
function finaleClosingHtml(finale) {
    return '<div class="page-closing">' + (finale.closing || []).map(function (paragraph) {
        const separatorIndex = paragraph.indexOf(':');
        return separatorIndex > 0 && separatorIndex < 12
            ? '<p class="page-text"><b>' + escapeHtml(paragraph.slice(0, separatorIndex)) + '</b>' + escapeHtml(paragraph.slice(separatorIndex)) + '</p>'
            : '<p class="page-text">' + escapeHtml(paragraph) + '</p>';
    }).join('') + '</div>';
}

// The finale's cue is heard once, the first time its ending is shown; coming back to the ending is quiet.
let finaleCueWorld = null;
window.showEndingPage = function (pageIndex) {
    endingPageIndex = pageIndex;
    playSound('select');
    renderEnding();
};
function renderEnding() {
    const finale = world.finale ? FINALES[world.finale.id] : null;
    // A world watched from the title screen has no player: its ending is the finale alone.
    const chronicleHtml = hasPlayer() ? '<button class="button button-quiet" onclick="showScreen(null);showTab(\'chronicle\')">Read the chronicle</button>' : '';
    let html;
    if (!finale) {
        // The player's role is gone, and the world is not over. The role's fall wears the picture of a fall, never a finale's.
        const fate = fateOfRole();
        html = pageHeadHtml(endingArtSvg('defeat'), fate.title, 'defeat', world.year + ' · The world goes on')
            + '<p class="page-text">' + escapeHtml(plainTextOf(fate.text)) + '</p><div class="secondary">The world has not ended. You can watch where it goes without you.</div>'
            + pageFootHtml('', chronicleHtml + '<button class="button button-quiet" onclick="location.reload()">Play again</button>'
                + '<button class="button button-primary" onclick="seeHowTheWorldEnds()">See how the world ends →</button>');
    } else {
        const pageCount = hasPlayer() ? 3 : 2;
        const pageIndex = Math.min(endingPageIndex, pageCount - 1);
        const pageBuilders = [endingFirstPageHtml, endingSecondPageHtml, endingThirdPageHtml];
        const isLastPage = pageIndex === pageCount - 1;
        const backHtml = pageIndex > 0 ? '<button class="button button-quiet" onclick="showEndingPage(' + (pageIndex - 1) + ')">← Back</button>' : '';
        // The one bright button: the next page, and on the last page, a new game.
        const playAgainHtml = '<button class="button ' + (isLastPage ? 'button-primary' : 'button-quiet') + '" onclick="location.reload()">Play again</button>';
        const nextHtml = isLastPage ? '' : '<button class="button button-primary" onclick="showEndingPage(' + (pageIndex + 1) + ')">' + escapeHtml(sentenceCaseOf(ENDING_PAGE_TITLES[pageIndex + 1])) + ' →</button>';
        html = pageBuilders[pageIndex](finale) + pageFootHtml('Page ' + (pageIndex + 1) + ' of ' + pageCount, backHtml + chronicleHtml + playAgainHtml + nextHtml);
    }
    document.getElementById('ending-body').innerHTML = html;
    document.getElementById('screen-ending').scrollTop = 0;
}

function showEnding() {
    const finale = world.finale ? FINALES[world.finale.id] : null;
    endingPageIndex = 0;
    renderEnding();
    // Nothing of the game is told over the ending.
    headlineQueue = [];
    document.getElementById('headline').className = 'off';
    window.closeReport();
    showScreen('ending');
    if (finaleCueWorld === world) return;
    // The finale's own cue, whatever the player's success; the fall of the role is a fall, told by the defeat cue.
    if (finale) { finaleCueWorld = world; playFinaleCue(world.finale.id); }
    else playSound('defeat');
}

// ═══════════════════════════════════════════
//  THE WATCH: the world goes on to its end, seen on the globe
// ═══════════════════════════════════════════
// One season every WATCH_STEP_MILLISECONDS on the globe in the IDEOLOGY view, so that the map is seen to darken as the
// machines take states; a caption gives the year and the latest great news; the moments stop it for a few seconds each.
const WATCH_STEP_MILLISECONDS = 700;
// During the watch the earth turns by itself, slowly and steadily, once in this many seconds, so that the darkening is
// seen around the world.
const WATCH_SECONDS_PER_TURN_OF_THE_EARTH = 80;
let isWatching = false;
function watchCaptionHtml(latestLine) {
    const age = ageOf(world);
    return '<div class="label">' + (watchedFormerPlayer ? 'The world goes on without you · ' : '') + 'Age ' + age.numeral + ' · ' + escapeHtml(age.name) + '</div>'
        + '<div class="page-title">' + escapeHtml(seasonLabel(world)) + '</div>'
        + (latestLine ? '<div class="watch-news">' + escapeHtml(sentenceOf(withoutFlags(latestLine))) + '</div>' : '');
}
function drawWatchedGlobe() {
    syncMapView();
    drawWarArcs();
}
// formerPlayer: the player whose role is gone (its cause is shown on the moment pages), or null; afterWatch runs once the world has ended.
function runWatch(formerPlayer, afterWatch) {
    const captionElement = document.getElementById('watch-caption');
    const hudElement = document.getElementById('hud');
    const wasHudShown = hudElement.style.display !== 'none';
    isWatching = true;
    watchedFormerPlayer = formerPlayer;
    ensureShownMoments(world);
    headlineQueue = [];
    document.getElementById('headline').className = 'off';
    window.closeReport();
    showScreen(null);
    // The film is the globe: the panels step aside, and the map shows who rules each country.
    hudElement.style.display = 'none';
    activeMapView = 'ideology';
    syncAgeTheme();
    drawWatchedGlobe();
    setGlobeTurn(2 * Math.PI / WATCH_SECONDS_PER_TURN_OF_THE_EARTH);
    let latestLine = '';
    function finishWatch() {
        isWatching = false;
        setGlobeTurn(0);
        captionElement.classList.add('off');
        if (wasHudShown) hudElement.style.display = 'block';
        // Nothing the world logged during the watch comes back later as a banner.
        headlineWorld = world;
        headlineLogCount = world.log.length;
        afterWatch();
    }
    function showCaption() {
        captionElement.innerHTML = watchCaptionHtml(latestLine);
        captionElement.classList.remove('off');
    }
    function step() {
        const logLengthBefore = world.log.length;
        if (world.status === 'running') advanceWorld(world, gameData);
        const seasonEntries = world.log.slice(logLengthBefore);
        const greatNews = seasonEntries.filter(function (entry) { return entry.importance >= 3; });
        if (greatNews.length) latestLine = greatNews[greatNews.length - 1].text;
        // The camera flies to the largest state that passed to a machine this season, so that it is seen to go dark.
        const takenCountries = seasonEntries.filter(function (entry) { return entry.kind === 'machine' && isMachineTakeoverEntry(world, entry); })
            .map(function (entry) { return world.countries[entry.targetId]; })
            .sort(function (first, second) { return second.gdp - first.gdp; });
        if (takenCountries.length) focusGlobeOnCountry(takenCountries[0].id);
        syncAgeTheme();
        drawWatchedGlobe();
        const dueMomentIds = momentsDueOf(world);
        world.shownMoments = world.shownMoments.concat(dueMomentIds);
        const nextStep = world.status === 'running' ? function () { showCaption(); setTimeout(step, WATCH_STEP_MILLISECONDS); } : finishWatch;
        if (dueMomentIds.length) {
            captionElement.classList.add('off');
            showMomentPages(dueMomentIds, true, nextStep);
            return;
        }
        nextStep();
    }
    showCaption();
    setTimeout(step, WATCH_STEP_MILLISECONDS);
}

// The player's role is gone: the world goes on, played by the computer, to its finale.
window.seeHowTheWorldEnds = function () {
    if (!hasPlayer() || isWatching) return;
    // The whole player object is kept (the declared cause and its history, automatic research, everything) and put back
    // at the end, so that the finale is told with the cause the player declared.
    const formerPlayer = world.player;
    if (!continueWithoutPlayer(world)) return;
    runWatch(formerPlayer, function () {
        // The interface reads the player's role everywhere: it is put back, for the telling only.
        world.player = formerPlayer;
        watchedFormerPlayer = null;
        refreshAll();
        showEnding();
        autosave();
    });
};

// For filming: from the title screen, a world without a player runs the same watch from 2027 to its end.
// It is reached from the console only: watchWorld(3).
window.watchWorld = function (seed) {
    if (isWatching || (world && world.player)) return 'a game is under way: reload the page first';
    const worldSeed = Number.isFinite(seed) ? seed : Math.floor(Math.random() * 1e9);
    world = createGame(gameData, { seed: worldSeed });
    world.shownMoments = [];
    uiMessages.length = 0;
    lastReportHtml = '';
    isReportAfterDecisions = false;
    runWatch(null, showEnding);
    return 'watching the world of seed ' + worldSeed;
};

// ═══════════════════════════════════════════
//  TABS
// ═══════════════════════════════════════════
const BOARD_IDS = ['tech-overlay', 'board-strategy', 'board-domestic', 'board-ledger', 'board-chronicle'];
// The focus tree is part of STRATEGY, the log of acts part of the CHRONICLE.
const ABSORBED_TABS = { focus: 'strategy', actionlog: 'chronicle' };
window.showTab = function (tab) {
    if (tab === 'actionlog') chronicleSubTab = 'acts';
    if (tab === 'focus') strategySubTab = 'focuses';
    tab = ABSORBED_TABS[tab] || tab;
    activeTab = tab;
    window.closeMenu();
    // The globe's own controls and title show only over the globe.
    document.getElementById('hud').classList.toggle('in-board', tab !== 'earth');
    window.hidePreview();
    // The name of the country under the pointer belongs to the globe, not to a board.
    document.getElementById('hover-label').classList.add('off');
    document.querySelectorAll('.tab-btn').forEach(function (button) { button.classList.remove('active'); });
    const button = document.getElementById('tb-' + tab);
    if (button) button.classList.add('active');
    for (const boardId of BOARD_IDS) document.getElementById(boardId).classList.add('off');
    if (tab === 'tech') {
        document.getElementById('tech-overlay').classList.remove('off');
        tcInit();
        if (hasPlayer()) tcSetPolity(polityKeyOf(playerType(), player().regime));
        tcFitView();
    } else if (tab === 'earth') {
        stopSpeech();
        clearTcSelection();
    } else {
        document.getElementById('board-' + tab).classList.remove('off');
    }
    if (hasPlayer()) { refreshAll(); guideEvent('tab', tab); }
    else if (!world && tab !== 'earth' && tab !== 'tech') document.getElementById('board-' + tab).querySelector('.brd-body').innerHTML = '<p class="dom-empty">Start the simulation first.</p>';
};
window.toggleTech = function () { showTab(activeTab === 'tech' ? 'earth' : 'tech'); };

// ═══════════════════════════════════════════
//  STRATEGY BOARD
// ═══════════════════════════════════════════
const REACH_NOTES = {
    state: 'How far your word carries. A country that depends on you enough becomes a client and pays tribute.',
    corporation: 'Influence comes from lobbying, programs and media. At ' + CAPTURE_INFLUENCE
        + ' a government is captured: it pays you rent, cannot ban you, and loosens its rules on AI.',
    nsa: 'A country where you are strong may take your creed as its own, which raises what you receive.',
};
// A long explanation, one sentence to a line.
function sentenceLinesHtml(text) {
    return String(text || '').split(/(?<=[.;]) +/).filter(Boolean).map(function (sentence) {
        return '<div class="aims-line">' + escapeHtml(sentence.replace(/;$/, '.').replace(/^[a-z]/, function (letter) { return letter.toUpperCase(); })) + '</div>';
    }).join('');
}
// The doctrine of a player with a focus tree: the one adopted, or the three the directions of the tree lead to.
function treeDoctrineHtml() {
    const playerId = world.player.id;
    const adopted = doctrineOf(world, playerId);
    const title = '<div class="dom-section-title">YOUR DOCTRINE</div>';
    if (adopted) {
        return title + '<div class="aims-note">The standing way your side works. It came with the direction you chose in YOUR COURSE and lasts.</div>'
            + '<div class="doc-grid">' + doctrineCardHtml(adopted, playerType(), 'sel locked', '', '') + '</div>';
    }
    const doctrineById = {};
    for (const doctrine of doctrinesForActor(world, playerId)) doctrineById[doctrine.id] = doctrine;
    const directions = focusTreeOf(world, playerId).focuses.filter(function (focus) { return focus.doctrine && doctrineById[focus.doctrine]; });
    return title + '<div class="aims-note">The standing way your side works. You have none yet: it comes with the direction you choose in the third row of YOUR COURSE.</div>'
        + directions.map(function (focus) {
            const doctrine = doctrineById[focus.doctrine];
            // A direction named as its doctrine is named once.
            const directionText = focus.name === doctrine.name ? doctrine.name : focus.name + ' → ' + doctrine.name;
            return '<div class="obj-row"><div class="obj-label">' + escapeHtml(directionText) + '</div>'
                + '<div class="obj-status">' + escapeHtml(doctrine.description || '') + '</div></div>';
        }).join('');
}
function reachHtml() {
    const playerId = world.player.id;
    const actor = player();
    let html = '<div class="dom-section-title">Your reach</div><div class="aims-note">' + REACH_NOTES[playerType()] + '</div><div class="dom-stats">';

    if (playerType() === 'state') {
        const members = sphereMembersOf(world, playerId).filter(function (member) { return member.id !== playerId; });
        const clients = clientStatesOf(world, playerId);
        html += statHtml('Sphere, of the world economy', (100 * sphereShareOf(world, playerId)).toFixed(1) + '%', '', 'Yourself, the members of your bloc and your client states')
            + statHtml('Bloc and clients', members.length + (members.length === 1 ? ' country' : ' countries'), '', members.map(function (member) { return member.name; }).join(', '))
            + statHtml('Client states', escapeHtml(clients.map(function (client) { return client.name; }).join(', ') || 'none'))
            + statHtml('WARS WON', actor.warsWon || 0);
        if (actor.type === 'minor') {
            const standing = blocStandingOf(world, playerId);
            html += statHtml('STANDING IN YOUR BLOC', 'rank ' + standing.rank + ' of ' + standing.groupSize, '', 'Weight = military + 3% of GDP, yours and your clients’')
                + statHtml('CONTRIBUTION TO THE CAUSE', Math.round(actor.contribution || 0) + ' points')
                + statHtml('LOW PROFILE', actor.lowProfile ? 'yes — the economy compounds faster' : 'no', '', 'Two years without war, sanctions or hostile acts')
                + (actor.chokepoint ? statHtml('CHOKEPOINT INDUSTRIES', actor.chokepoint) : '');
        }
        const courted = listCountries(world).filter(function (country) { return country.patron !== playerId && ((country.dependence || {})[playerId] || 0) > 0; })
            .sort(function (first, second) { return second.dependence[playerId] - first.dependence[playerId]; }).slice(0, 6);
        for (const country of courted) html += statHtml(escapeHtml(country.name) + ': dependence', Math.round(country.dependence[playerId]) + ' of 100');
    } else if (playerType() === 'corporation') {
        html += statHtml('Your footprint, of the world economy', (100 * footprintShareOf(world, actor)).toFixed(1) + '%', '', 'Your market share times the economy, summed over every country')
            + statHtml('Economy under captured governments', (100 * capturedGdpShareOf(world, actor)).toFixed(1) + '%', '', 'The share of the world economy ruled by governments you hold')
            + statHtml('Governments you hold', escapeHtml(capturedCountriesOf(world, actor).map(function (country) { return country.name; }).join(', ') || 'none'));
        const influenced = Object.keys(actor.influence || {}).filter(function (countryId) { return actor.influence[countryId] >= 1 && actor.influence[countryId] < CAPTURE_INFLUENCE; })
            .sort(function (first, second) { return actor.influence[second] - actor.influence[first]; }).slice(0, 8);
        for (const countryId of influenced) html += statHtml(escapeHtml(plainNameOf(countryId)) + ': influence', Math.round(actor.influence[countryId]) + ' of ' + CAPTURE_INFLUENCE);
    } else {
        const strongholds = listCountries(world).filter(function (country) { return (country.followers[playerId] || 0) > 0.15; });
        const bannedCountryIds = Object.keys(actor.bannedIn);
        html += statHtml('Followers, of humanity', (100 * followerShareOfWorld(world, playerId)).toFixed(2) + '%')
            + statHtml('Strongholds, over 15%', strongholds.length + (strongholds.length === 1 ? ' country' : ' countries'), '', strongholds.map(function (country) { return country.name; }).join(', '))
            + statHtml('Banned in', bannedCountryIds.length + (bannedCountryIds.length === 1 ? ' country' : ' countries'), bannedCountryIds.length ? 'dom-neg' : '', bannedCountryIds.map(plainNameOf).join(', '))
            + statHtml('Sanctuary', escapeHtml(actor.sanctuary ? plainNameOf(actor.sanctuary) : 'none'))
            + statHtml('States that hold your creed', escapeHtml(creedStatesOf(world, playerId).map(function (country) { return country.name; }).join(', ') || 'none'));
        if (playerId === 'mars') {
            const stage = MARS_PROGRAM[actor.programStage || 0];
            html += statHtml('MARS PROGRAM', 'stage ' + (actor.programStage || 0) + ' of ' + MARS_PROGRAM.length)
                + (stage ? statHtml('NEXT: ' + escapeHtml(stage.name.toUpperCase()), stage.cost + ' PP · ' + (100 * stage.followerShare).toFixed(1) + '% followers · ' + stage.techCount + ' techs · Leading AI ' + stage.agiProgress) : '');
        }
    }
    return html + '</div>';
}

window.switchDoctrine = function (doctrineId) {
    const result = chooseDoctrine(world, world.player.id, doctrineId);
    addMessage(result.text + (result.cost ? ' (−' + result.cost + ' PP)' : ''), result.ok ? 'hi' : 'crit');
    refreshAll();
};

// ── The cause: what the player works for. Any role may take any cause, and change it. ──
let shownCauseId = null;
window.showCause = function (causeId) { shownCauseId = causeId; playSound('select'); renderStrategy(); };
window.pickCause = function (causeId) {
    const result = chooseCause(world, causeId);
    addMessage(result.text, result.ok ? 'hi' : 'crit');
    playSound(result.ok ? 'success' : 'fail');
    shownCauseId = causeId;
    refreshAll();
    autosave();
};
window.openCause = function () { strategySubTab = 'aims'; showTab('strategy'); };
function isOwnSideTheCause() { const chosen = causeOfPlayer(world); return Boolean(chosen && chosen.id === 'own_side'); }

// The measures of a cause: now, last season (for the declared cause) and at the start. Green: better than at the start. Red: worse.
function causeMeasuresHtml(causeId) {
    const standing = causeStandingOf(world, causeId);
    const report = causeOfPlayer(world) && causeOfPlayer(world).id === causeId ? causeReportOf(world) : null;
    return '<div class="dom-stats">' + standing.measures.map(function (measure, measureIndex) {
        const reportLineOfMeasure = report ? report.lines[measureIndex] : null;
        const earlierText = (reportLineOfMeasure ? 'last season ' + reportLineOfMeasure.lastSeasonText + ' · ' : '') + startPhraseOf(measure.startLabel, measure.startText);
        return statHtml(escapeHtml(measure.label), measure.nowText + ' <span class="cause-start">' + escapeHtml(earlierText) + '</span>', measure.tone === 'good' ? 'dom-pos' : measure.tone === 'bad' ? 'dom-neg' : '');
    }).join('') + '</div>'
        + '<div class="aims-note">As the world stands today, this cause <b>' + CAUSE_STATUS_TEXTS[standing.status] + '</b>.'
        + (standing.status === 'untested' ? ' The world is not put to its test before ' + (causeId === 'human_hands' ? 'the Threshold.' : 'the Upheaval, nor before 2031.') : '')
        + ' Green: better than at the start; red: worse.</div>';
}

// The cause shown on the page: the one the player opened, else the declared one, else none.
function shownCauseIdNow() {
    const chosen = causeOfPlayer(world);
    return shownCauseId || (chosen ? chosen.id : null);
}

function causeColumnHtml() {
    const chosen = causeOfPlayer(world);
    const shownId = shownCauseIdNow();
    // While nothing is declared and nothing is open, the list itself is the thing to do: it says so, and its edges are gold.
    const listNeedsChoice = !chosen && !shownId;
    let html = '<div class="dom-section-title">Your cause' + (chosen ? '' : '<span class="choose-tag">Choose one ▸</span>') + '</div>'
        + '<div class="aims-note">Your cause is the world you play for: your own goal, beyond what your role wants. '
        + 'Every season you see whether the world stands as it asks; when the world ends it is judged against it. '
        + (chosen ? 'Change it when you like.' : 'Click one to see how it is measured and what serves it, then declare it.') + '</div>'
        + '<div class="cause-list' + (listNeedsChoice ? ' needs-choice' : '') + '">' + CAUSES.map(function (cause) {
            const isChosen = Boolean(chosen && chosen.id === cause.id);
            return '<button class="hud-btn cause-btn' + (cause.id === shownId ? ' shown' : '') + (isChosen ? ' chosen' : '') + '" onclick="showCause(\'' + cause.id + '\')">'
                + '<span class="cause-marker">' + (isChosen ? '✔' : '') + '</span>'
                + '<span class="cause-words"><span class="cause-name">' + escapeHtml(cause.name) + '</span>'
                + '<span class="cause-line">' + escapeHtml(cause.text) + '</span></span></button>';
        }).join('') + '</div>';
    return html;
}

// The cause the player opened, at the head of the middle column beside the list, with the button that declares it.
function causeCardHtml() {
    const chosen = causeOfPlayer(world);
    const shownId = shownCauseIdNow();
    if (!shownId) return '';
    const cause = CAUSES.find(function (candidate) { return candidate.id === shownId; });
    let html = '<div class="cause-card"><div class="title">' + escapeHtml(cause.name) + '</div><div class="aims-note">' + escapeHtml(cause.text) + '</div>';
    // Declaring a cause is the thing to do on this page while none is declared; changing one is a quiet choice.
    html += chosen && chosen.id === shownId ? '<div class="cause-declared good">✔ This is your cause</div>'
        : '<button class="button' + (chosen ? '' : ' button-primary') + ' cause-pick" onclick="pickCause(\'' + shownId + '\')">' + (chosen ? 'Make this your cause instead' : 'Make this your cause') + '</button>';
    return html + '</div>';
}

// WHAT SERVES IT, for this role: the actions by name (each explains itself on hover), the answers of the AI policy
// tree, and the note that says plainly what the role can and cannot do. An action the rules do not have yet is named
// by its id, marked pending.
function servingOptionsHtml(causeId) {
    const options = servingOptionsOf(causeId, playerType());
    if (!options) return '';
    const actorType = playerType() === 'state' ? 'state' : playerType() === 'corporation' ? 'corporation' : 'nsa';
    let html = '<div class="dom-section-title">What serves it</div><div class="aims-note">' + escapeHtml(options.note) + '</div>';
    if (options.actionIds.length) {
        html += '<div class="aims-line">Actions: ' + options.actionIds.map(function (actionId) {
            const action = findActionOfType(actorType, actionId);
            return action ? actionTermHtml(actorType, action) : escapeHtml(actionId) + ' (pending)';
        }).join(' · ') + '</div>';
    }
    const aiPolicyTree = playerHasFocusTree() ? focusTrackTreeOf(world, world.player.id, 'aiPolicy') : null;
    if (aiPolicyTree) {
        const answerLines = [];
        options.aiPolicyColumns.forEach(function (column, row) {
            if (column === null || column === undefined) return;
            const answer = aiPolicyTree.focuses.find(function (focus) { return focus.row === row && focus.column === column; });
            if (answer) answerLines.push('<div class="aims-line">' + escapeHtml((aiPolicyTree.rowLabels[row] || 'Row ' + (row + 1)) + ': ' + answer.name) + '</div>');
        });
        if (answerLines.length) html += '<div class="aims-note">In the AI policy tree:</div>' + answerLines.join('');
    }
    return html;
}

// WHO STANDS AGAINST IT: for the declared cause, the player's rivals, each with the reason it is one, then the other
// actors that push the cause's first measure the other way. For a cause only opened, those who would become rivals.
const OTHER_ADVERSARIES_SHOWN = 2;
function causeOpponentsHtml(causeId) {
    const chosen = causeOfPlayer(world);
    const isDeclared = Boolean(chosen && chosen.id === causeId);
    let html = '<div class="dom-section-title" title="Your rivals work against you, and they measure the harm they do on your cause.">WHO STANDS AGAINST IT</div>';
    if (!isDeclared) {
        const wouldBeAdversaryIds = adversariesOf(world, causeId, world.player.id);
        if (!wouldBeAdversaryIds.length) return html + '<div class="aims-note">Nobody pushes its first measure the other way today.</div>';
        return html + '<div class="aims-note">Declare it, and these become your rivals beside the rival of your trade: they push its first measure the other way today.</div>'
            + wouldBeAdversaryIds.map(function (actorId) { return '<div class="aims-line">' + escapeHtml(plainNameOf(actorId)) + '</div>'; }).join('');
    }
    const rivalIds = rivalsOf(world, world.player.id);
    html += rivalIds.map(function (rivalId) {
            const rivalReason = rivalReasonOf(world, rivalId);
            return '<div class="aims-line"><b>' + escapeHtml(plainNameOf(rivalId)) + '</b>' + (rivalReason ? ' — ' + escapeHtml(rivalReason) : '') + ' · your rival</div>';
        }).join('');
    const otherAdversaries = (causeAdversariesOf(world) || []).filter(function (adversary) { return !rivalIds.includes(adversary.id); }).slice(0, OTHER_ADVERSARIES_SHOWN);
    if (otherAdversaries.length) {
        html += '<div class="aims-note">Also against it: ' + otherAdversaries.map(function (adversary) {
            return escapeHtml(plainNameOf(adversary.id) + ' (' + adversary.reason + ')');
        }).join(' · ') + '</div>';
    }
    return html;
}

// The cause, on the globe: one line that opens its page.
function renderStrategy() {
    const element = document.getElementById('strategy-body');
    const playerId = world.player.id;
    renderStrategyTabs();
    if (playerHasFocusTree() && strategySubTab === 'focuses') { element.innerHTML = ''; element.classList.remove('board-page', 'aims'); return; }
    const actor = player();
    const evaluation = evaluateObjective(world, playerId);
    const permission = canChangeDoctrine(world, playerId);
    const shownId = shownCauseIdNow();
    // First column: the cause the player works for, chosen freely.
    // Under it the seven forks, where the fork line of the globe's panel leads.
    const wantsHtml = causeColumnHtml() + (playerHasFocusTree() ? '' : milestonesHtml()) + (guideHides('race') ? '' : forksListHtml());
    // Second column: what serves the cause for this role (for the tradition of the role: how it works), and the reach.
    let servingColumnHtml;
    if (shownId === 'own_side') {
        servingColumnHtml = '<div class="dom-section-title">THE TRADITION OF YOUR ROLE — ' + escapeHtml(evaluation.title) + ' · ' + percent(evaluation.progress) + '</div>'
            + '<div class="aims-note">' + escapeHtml(evaluation.summary) + '</div>' + conditionsHtml(evaluation)
            + (evaluation.hint ? '<div class="dom-section-title">HOW IT WORKS</div>' + sentenceLinesHtml(evaluation.hint) : '');
    } else if (shownId) {
        servingColumnHtml = servingOptionsHtml(shownId) + causeOpponentsHtml(shownId);
    } else {
        servingColumnHtml = '<div class="dom-section-title">What serves it</div><div class="aims-note">Click a cause on the left to see which actions and answers serve it for your role.</div>';
    }
    servingColumnHtml = causeCardHtml() + servingColumnHtml + reachHtml();
    // Third column: the cause's measures (for the tradition of the role: its standing), the great events ahead, the doctrine.
    const outlook = terminalOutlook(world, gameData.events).slice(0, 5);
    let standingHtml = shownId === 'own_side' ? scoreSectionHtml()
        : shownId ? '<div class="dom-section-title">HOW THE WORLD STANDS FOR IT</div>' + causeMeasuresHtml(shownId) : '';
    standingHtml += '<div class="dom-section-title">Turning points ahead</div>'
        + '<div class="aims-note">The great events nearest, with their chance this year. Each remakes the world once.</div>'
        + '<div class="dom-stats paired">' + outlook.map(function (entry) {
            return statHtml(escapeHtml(entry.event.name), percent(entry.probability), entry.probability >= 0.05 ? 'dom-neg' : '', entry.event.desc);
        }).join('') + '</div>';
    let doctrineHtml = '';
    if (playerHasFocusTree()) {
        standingHtml += treeDoctrineHtml();
    } else {
        doctrineHtml = '<div class="dom-section-title">DOCTRINES — ' + (permission.allowed ? 'changing course costs ' + permission.cost + ' PP' : escapeHtml(permission.reason)) + '</div><div class="doc-grid">'
            + doctrinesForActor(world, playerId).map(function (doctrine) {
                const isCurrent = actor.doctrine === doctrine.id;
                const footer = isCurrent ? '<div class="doc-perk"><b>YOUR DOCTRINE</b></div>'
                    : permission.allowed ? '<div class="doc-foot"><button class="hud-btn" onclick="switchDoctrine(\'' + doctrine.id + '\')">ADOPT (' + permission.cost + ' PP)</button></div>' : '';
                return doctrineCardHtml(doctrine, playerType(), isCurrent ? 'sel locked' : 'locked', '', footer);
            }).join('') + '</div>';
    }
    element.classList.add('board-page', 'aims');
    element.innerHTML = '<div class="aims-grid"><div class="aims-column">' + wantsHtml + '</div><div class="aims-column">' + servingColumnHtml + '</div><div class="aims-column">' + standingHtml + '</div></div>' + doctrineHtml;
}

// ═══════════════════════════════════════════
//  FOCUS: the course of this player, as a tree
// ═══════════════════════════════════════════
// A tree carries its own row labels and column count; these are for a tree that does not.
const FOCUS_ROW_LABELS = ['YOUR PROBLEMS', 'TWO ANSWERS TO EACH', 'YOUR DIRECTION', 'THE LONG GOAL'];
const FOCUS_COLUMN_COUNT = 6;
let selectedFocusId = null;
// The two pages of the STRATEGY board: the two focus trees, and what your side wants.
let strategySubTab = 'focuses';
window.showStrategyTab = function (subTab) { strategySubTab = subTab; playSound('select'); renderFocus(); renderStrategy(); };

function playerHasFocusTree() { return Boolean(hasPlayer() && focusTreeOf(world, world.player.id)); }

function seasonsText(seasonCount) { return seasonCount + (seasonCount === 1 ? ' season' : ' seasons'); }

// The names of the two trees inside a sentence (FOCUS_TRACK_NAMES are the headings).
const FOCUS_TRACK_NAMES_IN_TEXT = { course: 'Your course', aiPolicy: 'AI policy' };

// One focus runs at a time, from either tree. Idle: nothing is under way although something could be begun.
function isFocusIdle() {
    if (runningFocusOf(world, world.player.id)) return false;
    return FOCUS_TRACK_IDS.some(function (trackId) {
        return listFocuses(world, world.player.id, trackId).some(function (entry) { return entry.status === 'available'; });
    });
}

// One line under the name of a focus in the tree: where it stands.
function focusStandingText(entry) {
    if (entry.status === 'done') return '✔ done';
    // A standing campaign fought once or more is open again.
    if (entry.status === 'available' && entry.campaignsDone) return '✔ ×' + entry.campaignsDone + ' · fight again';
    if (entry.status === 'current') return '▶ ' + seasonsText(entry.seasonsLeft) + ' left';
    if (entry.status === 'closed') return '✕ closed';
    if (entry.status === 'locked') {
        // What the world must come to first, when that is all that is missing.
        if (!entry.reason.startsWith('needs: ')) return '';
        if (entry.waitsFor) return 'waits for ' + entry.waitsFor;
        return entry.focus.requiresAnyTech ? 'needs a technology' : entry.focus.requiresAge ? 'waits for the Upheaval' : entry.focus.requiresThreshold ? 'waits for the Threshold' : '';
    }
    return seasonsText(entry.focus.seasons) + (entry.focus.cost ? ' · ' + entry.focus.cost + ' PP' : '');
}

// The badge of a focus: a direction wears the picture of the doctrine it adopts on a winged medallion; the others their own
// picture on the badge of their kind.
function focusIconHtml(focus) {
    if (focus.doctrine) return directionBadgeSvg(focus.doctrine);
    return focusIconSvg(focus.icon || focus.id, focus.objectiveProgress ? 'goal' : focus.row === 0 ? 'problem' : 'answer');
}

function focusEffectLinesHtml(focus, lineClass) {
    return focusEffectLines(focus, world).map(function (line) { return '<div class="' + lineClass + ' tone-' + line.tone + '">' + escapeHtml(line.text) + '</div>'; }).join('');
}

// One tree, drawn: a frame of equal row bands with their labels, and the boxes, the crosses and the lines placed on a
// grid of equal columns by layoutFocusBoard once the frame has its size.
function focusTreeHtml(trackId, entries, rowLabels, columnCount, boardRowCount) {
    const rowCount = rowLabels.length;
    const currentEntry = entries.find(function (entry) { return entry.status === 'current'; });
    const running = runningFocusOf(world, world.player.id);
    const isIdle = !running && entries.some(function (entry) { return entry.status === 'available'; });
    // A cross between two neighbours of one row that close each other.
    let crossesHtml = '';
    for (const entry of entries) {
        for (const otherId of entry.focus.exclusiveWith || []) {
            const other = entries.find(function (candidate) { return candidate.focus.id === otherId; });
            if (!other || other.focus.row !== entry.focus.row || other.focus.column <= entry.focus.column) continue;
            const isNeighbour = !entries.some(function (between) { return between.focus.row === entry.focus.row && between.focus.column > entry.focus.column && between.focus.column < other.focus.column; });
            if (isNeighbour) crossesHtml += '<div class="focus-cross" data-left-id="' + entry.focus.id + '" data-right-id="' + other.focus.id + '" title="Taking one closes the other for good">or</div>';
        }
    }
    const nodesHtml = entries.map(function (entry) {
        const isSelected = entry.focus.id === selectedFocusId;
        let progressHtml = '';
        if (entry.status === 'current') {
            const seasonsSpent = Math.max(0, entry.focus.seasons - entry.seasonsLeft);
            progressHtml = '<span class="focus-node-progress"><span class="focus-node-progress-fill" style="width:' + Math.round(100 * seasonsSpent / Math.max(1, entry.focus.seasons)) + '%"></span></span>';
        }
        // On the board a focus is its emblem and its name; where it stands is said by its colour, and in words when the
        // pointer rests on it and in its card.
        const standingText = focusStandingText(entry);
        return '<button class="focus-node ' + entry.status + (isSelected ? ' selected' : '') + '" data-focus-id="' + entry.focus.id + '" title="' + escapeHtml(entry.focus.name + (standingText ? ' · ' + standingText : '')) + '" aria-expanded="' + isSelected + '"'
            + ' onclick="focusSelect(\'' + entry.focus.id + '\')"><span class="focus-node-badge"><span class="focus-node-icon">' + focusIconHtml(entry.focus) + '</span></span>'
            + '<span class="focus-node-plate"><span class="focus-node-name">' + escapeHtml(entry.focus.name) + '</span>' + progressHtml + '</span></button>';
    }).join('');
    const rowBandsHtml = rowLabels.map(function (label) {
        return '<div class="focus-row-band"><span class="focus-row-label">' + label + '</span></div>';
    }).join('');
    const doneCount = entries.filter(function (entry) { return entry.status === 'done' || entry.campaignsDone > 0; }).length;
    const tree = focusTrackTreeOf(world, world.player.id, trackId);
    // Over each tree, what it is doing now: the one focus under way, here or in the other tree, or that a choice waits.
    const stateHtml = currentEntry ? '<div class="focus-tree-state">Under way: ' + escapeHtml(currentEntry.focus.name) + ' · ' + seasonsText(currentEntry.seasonsLeft) + ' left</div>'
        : running ? '<div class="focus-tree-state">Waiting · the focus under way is in ' + FOCUS_TRACK_NAMES_IN_TEXT[running.trackId] + '</div>'
        : isIdle ? '<div class="focus-tree-state idle">Nothing under way: begin one of the gold boxes</div>' : '<div class="focus-tree-state">Nothing more to begin now</div>';
    return '<section class="focus-tree-panel ' + trackId + '" style="--column-count:' + columnCount + ';--row-count:' + rowCount + ';--board-row-count:' + boardRowCount + '">'
        + '<div class="focus-tree-title" title="' + escapeHtml(tree.situation || '') + '"><div class="focus-tree-name"><span class="label">' + FOCUS_TRACK_NAMES[trackId]
        + '</span><span class="muted">' + doneCount + ' of ' + entries.length + ' done</span></div>' + stateHtml + '</div>'
        + '<div class="focus-tree-area"><div class="focus-tree ' + trackId + '" data-track-id="' + trackId + '">' + rowBandsHtml
        + '<svg class="focus-lines"></svg>' + crossesHtml + nodesHtml + '</div>'
        + (trackId === 'course' ? '<div class="focus-foot-note muted">One focus at a time, from either tree. Gold boxes can be begun now; click one to read it. Boxes joined by “or” close each other for good. Later rows open with a moment of the world or a given year.</div>' : '')
        + '</div></section>';
}

function renderStrategyTabs() {
    document.getElementById('strategy-tabs').innerHTML = playerHasFocusTree() ? strategySubTabsHtml() : '';
}
function strategySubTabsHtml() {
    return '<div class="sub-tab-bar">'
        + '<button class="sub-tab' + (strategySubTab === 'focuses' ? ' active' : '') + '" onclick="showStrategyTab(\'focuses\')">The two focus trees</button>'
        + '<button class="sub-tab' + (strategySubTab === 'aims' ? ' active' : '') + '" onclick="showStrategyTab(\'aims\')">Your cause and standing</button>'
        + '</div>';
}

// What the boxes of the board are, kept for laying them out: per tree its entries, rows and columns.
let focusBoardTrees = {};

function renderFocus() {
    const element = document.getElementById('focus-body');
    const playerId = world.player.id;
    if (!focusTreeOf(world, playerId)) { element.innerHTML = ''; element.classList.remove('fills-board'); strategySubTab = 'aims'; return; }
    element.classList.toggle('fills-board', strategySubTab === 'focuses');
    if (strategySubTab !== 'focuses') { element.innerHTML = ''; return; }
    focusBoardTrees = {};
    let boardRowCount = 0;
    for (const trackId of FOCUS_TRACK_IDS) {
        const tree = focusTrackTreeOf(world, playerId, trackId);
        const rowLabels = tree.rowLabels || FOCUS_ROW_LABELS;
        focusBoardTrees[trackId] = { entries: listFocuses(world, playerId, trackId), rowLabels: rowLabels, columnCount: tree.columnCount || FOCUS_COLUMN_COUNT };
        boardRowCount = Math.max(boardRowCount, rowLabels.length);
    }
    const selectedEntry = selectedFocusId ? focusBoardEntryOf(selectedFocusId) : null;
    if (!selectedEntry) selectedFocusId = null;
    const treesHtml = FOCUS_TRACK_IDS.map(function (trackId) {
        const treeData = focusBoardTrees[trackId];
        return focusTreeHtml(trackId, treeData.entries, treeData.rowLabels, treeData.columnCount, boardRowCount);
    }).join('');
    // While nothing is under way the boxes that can be begun are gold: the one thing to do now.
    element.innerHTML = '<div class="focus-board' + (isFocusIdle() ? ' idle' : '') + '">' + treesHtml + (selectedEntry ? focusCardHtml(selectedEntry.entry, selectedEntry.trackId) : '') + '</div>';
    layoutFocusBoard();
    if (!focusBoardResizeObserver) {
        // The board is laid out again whenever it changes size: the window, or the board coming into view.
        focusBoardResizeObserver = new ResizeObserver(function () { layoutFocusBoard(); });
        focusBoardResizeObserver.observe(element);
    }
}
let focusBoardResizeObserver = null;

// The entry of a focus on the board, with the tree it is in: { entry, trackId } or null.
function focusBoardEntryOf(focusId) {
    for (const trackId of FOCUS_TRACK_IDS) {
        const treeData = focusBoardTrees[trackId];
        const entry = treeData && treeData.entries.find(function (candidate) { return candidate.focus.id === focusId; });
        if (entry) return { entry: entry, trackId: trackId };
    }
    return null;
}

// The card of one focus, opened beside its box: what it is, what it takes, what it does, and BEGIN.
function focusCardHtml(selected, trackId) {
    const playerId = world.player.id;
    const actor = player();
    const focus = selected.focus;
    const treeData = focusBoardTrees[trackId];
    // The one focus under way, in either tree: beginning another abandons it.
    const current = runningFocusOf(world, playerId);
    function nameOf(focusId) { const found = focusBoardEntryOf(focusId); return found ? found.entry.focus.name : focusId; }
    function statusOf(focusId) { const found = focusBoardEntryOf(focusId); return found ? found.entry.status : ''; }
    // What this answer closes: for an answer still to be begun, only what is not closed already.
    const closedNames = (focus.exclusiveWith || []).filter(function (otherId) { return selected.status !== 'available' || statusOf(otherId) !== 'closed'; }).map(nameOf);
    const campaignsDone = selected.campaignsDone || 0;
    const statusTexts = { done: 'Completed', current: 'Under way', available: campaignsDone ? 'Completed ×' + campaignsDone + ' · open again' : 'Open to you', locked: 'Not yet open', closed: 'Closed for good' };
    const rowLabel = treeData.rowLabels[focus.row] || '';
    let html = '<div class="focus-popover-head"><div class="focus-popover-icon ' + selected.status + '">' + focusIconHtml(focus) + '</div><div class="focus-popover-heading">'
        + '<div class="label">' + FOCUS_TRACK_NAMES[trackId] + ' · ' + escapeHtml(rowLabel) + '</div>'
        + '<div class="focus-popover-name">' + escapeHtml(focus.name) + '</div>'
        + '<div class="focus-popover-status ' + selected.status + '">' + statusTexts[selected.status] + '</div></div>'
        + '<button class="focus-popover-close" onclick="focusCloseCard()" aria-label="Close">✕</button></div>';
    html += '<div class="focus-popover-body">'
        + '<div class="stat"><span class="stat-k">It takes</span><span class="stat-v">' + seasonsText(focus.seasons) + (focus.cost ? ' · ' + focus.cost + ' power points' : ' · no power points') + '</span></div>';
    // A box that waits only for the world says what it waits for: a moment of the world, or a year, whichever comes first.
    const reasonText = selected.status === 'locked' && selected.waitsFor ? 'Opens with ' + selected.waitsFor + ', whichever comes first' : selected.reason;
    if (reasonText) html += '<div class="focus-popover-line tone-bad">' + escapeHtml(reasonText.charAt(0).toUpperCase() + reasonText.slice(1)) + '.</div>';
    html += '<div class="focus-popover-text">' + escapeHtml(focus.problem) + '</div>'
        + '<div class="section-label">When complete</div>' + focusEffectLinesHtml(focus, 'focus-popover-line');
    // Where this leads: the boxes of the next rows that need it.
    const leadsToNames = treeData.entries.filter(function (candidate) {
        return (candidate.focus.requires || []).concat(candidate.focus.requiresAny || []).indexOf(focus.id) >= 0 && candidate.status !== 'closed';
    }).map(function (candidate) { return candidate.focus.name; });
    if (leadsToNames.length) html += '<div class="focus-popover-line tone-neutral">Leads to: “' + leadsToNames.map(escapeHtml).join('”, “') + '”</div>';
    if (campaignsDone) html += '<div class="focus-popover-line tone-good">A standing campaign: fought ' + (campaignsDone === 1 ? 'once' : campaignsDone === 2 ? 'twice' : campaignsDone + ' times') + ' so far. It can be fought again until the game ends.</div>';
    if (closedNames.length && selected.status !== 'closed') {
        html += '<div class="focus-popover-line tone-bad">' + (selected.status === 'done' || selected.status === 'current' ? 'Closed' : 'Closes') + ' for good: “' + closedNames.map(escapeHtml).join('”, “') + '”</div>';
    }
    html += '</div>';
    // The foot: the one thing to do with this focus, or where it stands.
    let footHtml = '';
    if (selected.status === 'available') {
        const isAffordable = actor.powerPoints >= (focus.cost || 0);
        // BEGIN is the one thing to do when no focus is under way; when one is, in either tree, beginning this one
        // abandons that, and the button is quiet.
        const isPrimary = !current;
        footHtml = '<button class="button' + (isPrimary ? ' button-primary' : '') + '" id="focus-begin"' + (isAffordable ? '' : ' disabled') + ' onclick="focusBegin(\'' + focus.id + '\')">'
            + (campaignsDone ? 'Begin again' : isPrimary ? 'Begin' : 'Begin instead') + '</button>'
            + (isAffordable ? '' : '<div class="focus-popover-line tone-bad">Needs ' + focus.cost + ' power points.</div>')
            + (current && isAffordable ? '<div class="focus-popover-line tone-bad">One focus runs at a time. This abandons “' + escapeHtml(current.focus.name) + '”'
                + (current.trackId === trackId ? '' : ' in ' + FOCUS_TRACK_NAMES_IN_TEXT[current.trackId]) + ': its seasons and price are lost.</div>' : '');
    } else if (selected.status === 'current') {
        const seasonsSpent = Math.max(0, focus.seasons - selected.seasonsLeft);
        footHtml = '<div class="focus-popover-progress"><span class="focus-popover-progress-fill" style="width:' + Math.round(100 * seasonsSpent / Math.max(1, focus.seasons)) + '%"></span></div>'
            + '<div class="focus-popover-line tone-neutral">' + seasonsSpent + ' of ' + seasonsText(focus.seasons) + ' done · ' + seasonsText(selected.seasonsLeft) + ' left</div>'
            + '<button class="button" onclick="focusAbandon(\'' + trackId + '\')">Abandon</button><div class="focus-popover-line tone-neutral">Abandoning loses the seasons already spent.</div>';
    } else if (selected.status === 'done') {
        footHtml = '<div class="focus-popover-line tone-good">✔ Completed. What it gave stays for good.</div>';
    } else if (selected.status === 'closed') {
        footHtml = '<div class="focus-popover-line tone-bad">✕ This path is closed for good.</div>';
    } else if (selected.status === 'locked' && focus.requiresAnyTech && selected.reason.startsWith('needs: ')) {
        footHtml = '<button class="button" onclick="openTechnology(\'' + focus.requiresAnyTech[0] + '\')">Show it in the technology tree →</button>';
    } else {
        footHtml = '<div class="focus-popover-line tone-neutral">It can be begun once it opens.</div>';
    }
    return '<div class="focus-popover" role="dialog" aria-label="' + escapeHtml(focus.name) + '">' + html + '<div class="focus-popover-foot">' + footHtml + '</div></div>';
}

// The measures of the board that are not in the stylesheet: the room for a row's label over its boxes, and how far above
// a row its incoming lines run across.
// The space above each row of boxes where the lines from the row before run across.
const FOCUS_ROW_LABEL_PIXELS = 18;
// The least space left below a box before the next row's lines.
const FOCUS_ROW_SPARE_PIXELS = 6;
// The height a focus needs for its full emblem and two lines of name at the reading size; a lower one has a smaller
// emblem and smaller letters.
const FOCUS_BOX_HEIGHT_FOR_FULL_EMBLEM_PIXELS = 80;
// The emblem takes the height the name plate leaves: two lines of name (17 pixels a line, 16 in a low focus), the plate's
// padding and edges, less the part of the plate tucked under the emblem (style.css).
const FOCUS_NAME_LINE_PIXELS = 17;
const FOCUS_LOW_NAME_LINE_PIXELS = 16;
const FOCUS_PLATE_PADDING_AND_EDGES_PIXELS = 13;
const FOCUS_PLATE_UNDER_EMBLEM_PIXELS = 6;
const FOCUS_SMALLEST_EMBLEM_PIXELS = 22;
const FOCUS_LARGEST_EMBLEM_PIXELS = 42;
const FOCUS_LINE_RUN_ABOVE_BOX_PIXELS = 10;
const FOCUS_CARD_POINTER_MARGIN_PIXELS = 22;

// Places every box on its tree's grid of equal columns and equal row bands, the crosses midway between rivals, the lines
// between them, and the open card beside its box. Positions are whole pixels, so that edges and lines stay sharp.
function layoutFocusBoard() {
    const board = document.querySelector('#focus-body .focus-board');
    if (!board || !board.offsetWidth) return;
    const treeElements = board.querySelectorAll('.focus-tree');
    // One row height for both trees, in whole pixels, so that their row bands lie exactly side by side. (On a phone the
    // stylesheet gives the rows their height.)
    const isPhone = window.matchMedia('(max-width: 820px)').matches;
    let boardRowCount = 0;
    for (const trackId of FOCUS_TRACK_IDS) boardRowCount = Math.max(boardRowCount, focusBoardTrees[trackId].rowLabels.length);
    const treeAreaHeight = Math.min.apply(null, Array.prototype.map.call(board.querySelectorAll('.focus-tree-area'), function (area) { return area.clientHeight; }));
    const rowHeight = Math.floor((treeAreaHeight - 2) / boardRowCount);
    for (const treeElement of treeElements) {
        treeElement.style.height = isPhone ? '' : (rowHeight * focusBoardTrees[treeElement.dataset.trackId].rowLabels.length + 2) + 'px';
    }
    // One width for every box of both trees, in whole pixels: the narrower column of the two, less the gap between boxes.
    const boxGap = parseFloat(getComputedStyle(board).getPropertyValue('--focus-box-gap')) || 0;
    let narrowestColumnWidth = Infinity;
    for (const treeElement of treeElements) narrowestColumnWidth = Math.min(narrowestColumnWidth, treeElement.clientWidth / focusBoardTrees[treeElement.dataset.trackId].columnCount);
    board.style.setProperty('--focus-box-width', Math.floor(narrowestColumnWidth - boxGap) + 'px');
    board.style.setProperty('--focus-line-space', FOCUS_ROW_LABEL_PIXELS + 'px');
    // A box as tall as the stylesheet asks, but never so tall that it reaches into the lines of the row below.
    board.style.removeProperty('--focus-box-height');
    const wantedBoxHeight = parseFloat(getComputedStyle(board).getPropertyValue('--focus-box-height')) || 0;
    const boxHeight = Math.min(wantedBoxHeight, rowHeight - FOCUS_ROW_LABEL_PIXELS - FOCUS_ROW_SPARE_PIXELS);
    if (!isPhone) board.style.setProperty('--focus-box-height', boxHeight + 'px');
    const isLow = !isPhone && boxHeight < FOCUS_BOX_HEIGHT_FOR_FULL_EMBLEM_PIXELS;
    board.classList.toggle('low-boxes', isLow);
    const emblemPixels = Math.max(FOCUS_SMALLEST_EMBLEM_PIXELS, Math.min(FOCUS_LARGEST_EMBLEM_PIXELS,
        boxHeight + FOCUS_PLATE_UNDER_EMBLEM_PIXELS - 2 * (isLow ? FOCUS_LOW_NAME_LINE_PIXELS : FOCUS_NAME_LINE_PIXELS) - FOCUS_PLATE_PADDING_AND_EDGES_PIXELS));
    if (isPhone) board.style.removeProperty('--focus-badge-size'); else board.style.setProperty('--focus-badge-size', emblemPixels + 'px');
    for (const treeElement of treeElements) layoutFocusTree(treeElement, focusBoardTrees[treeElement.dataset.trackId]);
    placeFocusCard(board);
}

function layoutFocusTree(treeElement, treeData) {
    if (!treeData) return;
    const treeWidth = treeElement.clientWidth;
    const treeHeight = treeElement.clientHeight;
    const rowCount = treeData.rowLabels.length;
    const columnWidth = treeWidth / treeData.columnCount;
    const rowHeight = treeHeight / rowCount;
    const nodeElements = treeElement.querySelectorAll('.focus-node');
    if (!nodeElements.length) return;
    const boxWidth = nodeElements[0].offsetWidth;
    const boxHeight = nodeElements[0].offsetHeight;
    // The middle of a name plate, below the top of its focus: the level of the "or" between two rivals.
    const plateElement = nodeElements[0].querySelector('.focus-node-plate');
    const plateMiddleBelowTop = plateElement ? plateElement.offsetTop + plateElement.offsetHeight / 2 : boxHeight / 2;
    const boxById = {};
    for (const entry of treeData.entries) {
        const centreX = columnWidth * (entry.focus.column + 0.5);
        const left = Math.round(centreX - boxWidth / 2);
        const bandTop = rowHeight * entry.focus.row;
        const top = Math.round(bandTop + FOCUS_ROW_LABEL_PIXELS + (rowHeight - FOCUS_ROW_LABEL_PIXELS - boxHeight) / 2);
        // The middle of a box on a pixel's centre, so that a one-pixel line drawn through it is sharp.
        boxById[entry.focus.id] = { left: left, top: top, right: left + boxWidth, bottom: top + boxHeight, centreX: Math.floor(left + boxWidth / 2) + 0.5, centreY: Math.floor(top + boxHeight / 2) + 0.5 };
    }
    for (const nodeElement of nodeElements) {
        const box = boxById[nodeElement.dataset.focusId];
        nodeElement.style.left = box.left + 'px';
        nodeElement.style.top = box.top + 'px';
    }
    // An "or" midway between the facing edges of two rivals, level with the middle of their name plates.
    for (const crossElement of treeElement.querySelectorAll('.focus-cross')) {
        const leftBox = boxById[crossElement.dataset.leftId];
        const rightBox = boxById[crossElement.dataset.rightId];
        // the word is centred by the style sheet: a translated word is wider than the English one measured here
        crossElement.style.left = Math.round((leftBox.right + rightBox.left) / 2) + 'px';
        crossElement.style.top = Math.round(leftBox.top + plateMiddleBelowTop) + 'px';
    }
    // Lines from each focus to the ones it needs: down from the parent, across just above the child's row, down into the
    // child. Lines of one row run across on one level and join there. Walked lines are drawn last, on top.
    let linesSvg = '';
    let walkedLinesSvg = '';
    let selectedLinesSvg = '';
    const entryById = {};
    for (const entry of treeData.entries) entryById[entry.focus.id] = entry;
    for (const entry of treeData.entries) {
        const parentIds = (entry.focus.requires || []).concat(entry.focus.requiresAny || []);
        const childBox = boxById[entry.focus.id];
        for (const parentId of parentIds) {
            const parent = entryById[parentId];
            if (!parent) continue;
            const parentBox = boxById[parentId];
            const isWalked = parent.status === 'done' && (entry.status === 'done' || entry.status === 'current');
            const isDead = parent.status === 'closed' || entry.status === 'closed';
            const runY = childBox.top - FOCUS_LINE_RUN_ABOVE_BOX_PIXELS + 0.5;
            const lineSvg = '<path d="M' + parentBox.centreX + ' ' + parentBox.bottom + 'V' + runY + 'H' + childBox.centreX + 'V' + childBox.top
                + '" class="focus-line' + (isWalked ? ' walked' : isDead ? ' dead' : '') + '"/>';
            if (isWalked) walkedLinesSvg += lineSvg; else if (isDead) linesSvg = lineSvg + linesSvg; else linesSvg += lineSvg;
            // The links of the open box are drawn again on top, so that what it needs and what it opens can be read.
            if (!isDead && (parentId === selectedFocusId || entry.focus.id === selectedFocusId)) selectedLinesSvg += lineSvg.replace('class="focus-line', 'class="focus-line linked');
        }
    }
    const linesElement = treeElement.querySelector('.focus-lines');
    linesElement.setAttribute('width', treeWidth);
    linesElement.setAttribute('height', treeHeight);
    linesElement.setAttribute('viewBox', '0 0 ' + treeWidth + ' ' + treeHeight);
    linesElement.innerHTML = linesSvg + walkedLinesSvg + selectedLinesSvg;
}

// The open card on the far side of the board from its box, so that the tree being read stays in view; its top near the
// box's row and inside the board. On a phone it is a sheet at the bottom of the screen (style.css), not placed here.
function placeFocusCard(board) {
    const cardElement = board.querySelector('.focus-popover');
    const nodeElement = selectedFocusId ? board.querySelector('.focus-node[data-focus-id="' + selectedFocusId + '"]') : null;
    if (!cardElement || !nodeElement) return;
    if (window.matchMedia('(max-width: 820px)').matches) { cardElement.style.left = ''; cardElement.style.top = ''; return; }
    const boardBox = board.getBoundingClientRect();
    const nodeBox = nodeElement.getBoundingClientRect();
    const cardWidth = cardElement.offsetWidth;
    const cardHeight = cardElement.offsetHeight;
    const nodeLeft = nodeBox.left - boardBox.left;
    const nodeRight = nodeBox.right - boardBox.left;
    const nodeCentreY = (nodeBox.top + nodeBox.bottom) / 2 - boardBox.top;
    const isBoxOnLeftHalf = (nodeLeft + nodeRight) / 2 < boardBox.width / 2;
    const left = isBoxOnLeftHalf ? boardBox.width - cardWidth : 0;
    // The card's top a little above the box, so that its pointer meets the box near the card's head; never off the board.
    const highestTop = Math.max(0, boardBox.height - cardHeight);
    const top = Math.floor(Math.max(0, Math.min(highestTop, nodeCentreY - 2 * FOCUS_CARD_POINTER_MARGIN_PIXELS)));
    cardElement.style.left = Math.round(left) + 'px';
    cardElement.style.top = top + 'px';
}

// A click on a box opens its card; on the open box, closes it. A click anywhere else, or Esc, closes it too.
window.focusSelect = function (focusId) {
    selectedFocusId = selectedFocusId === focusId ? null : focusId;
    playSound('select');
    renderFocus();
};
window.focusCloseCard = function () {
    if (!selectedFocusId) return false;
    selectedFocusId = null;
    if (activeTab === 'strategy') renderFocus();
    return true;
};
document.addEventListener('click', function (clickEvent) {
    if (!selectedFocusId || !(clickEvent.target instanceof Element)) return;
    if (clickEvent.target.closest('.focus-node, .focus-popover')) return;
    window.focusCloseCard();
});
window.focusBegin = function (focusId) {
    const result = startFocus(world, world.player.id, focusId);
    if (!result.ok) { addMessage(result.text, 'crit'); playSound('fail'); return; }
    addMessage(result.text + (result.cost ? ' (−' + result.cost + ' PP)' : ''), 'hi');
    playSound('success');
    refreshAll();
    autosave();
    guideEvent('focusStarted');
};
window.focusAbandon = function (trackId) {
    abandonFocus(world, world.player.id, trackId);
    addMessage('The focus is abandoned.', 'crit');
    refreshAll();
    autosave();
};
// Opens the TECH board on one technology.
window.openTechnology = function (techId) { showTab('tech'); tcSelectTech(techId); };

// ═══════════════════════════════════════════
//  CHRONICLE: the history as it unfolded
// ═══════════════════════════════════════════
let chronicleSubTab = 'history';
// Which entries of the history are shown: every one, the player's, the wars, the changes of regime, or the events.
let chronicleFilter = 'all';
const CHRONICLE_FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'yours', label: 'Yours' },
    { id: 'events', label: 'Events' },
    { id: 'wars', label: 'Wars' },
    { id: 'regimes', label: 'Regimes' },
];
window.showChronicleTab = function (subTab) { chronicleSubTab = subTab; playSound('select'); renderChronicle(); };
window.filterChronicle = function (filterId) { chronicleFilter = filterId; playSound('select'); renderChronicle(); };
function segmentedHtml(options, activeId, pressFunctionName) {
    return '<div class="sub-tab-bar">' + options.map(function (option) {
        return '<button class="sub-tab' + (option.id === activeId ? ' active' : '') + '" onclick="' + pressFunctionName + '(\'' + option.id + '\')">' + escapeHtml(option.label) + '</button>';
    }).join('') + '</div>';
}
function renderChronicle() {
    const element = document.getElementById('chronicle-body');
    element.classList.add('board-page', 'chronicle-page');
    element.innerHTML = '<div class="board-bar">'
        + segmentedHtml([{ id: 'history', label: 'The history' }, { id: 'acts', label: 'Every act of the last seasons' }], chronicleSubTab, 'showChronicleTab')
        + (chronicleSubTab === 'history' ? segmentedHtml(CHRONICLE_FILTERS, chronicleFilter, 'filterChronicle') : '')
        + '</div>' + (chronicleSubTab === 'history' ? chronicleHistoryHtml() : actionLogHtml());
}
const CHRONICLE_KIND_LABELS = { event: 'Event', regime: 'Regime', war: 'War', diplomacy: 'Diplomacy', ending: 'End', milestone: 'Milestone', doctrine: 'Doctrine', focus: 'Focus' };
function isInChronicleFilter(entry) {
    if (chronicleFilter === 'yours') return touchesPlayer(entry) && entry.targetId !== 'world';
    if (chronicleFilter === 'events') return entry.kind === 'event';
    if (chronicleFilter === 'wars') return entry.kind === 'war';
    if (chronicleFilter === 'regimes') return entry.kind === 'regime';
    return true;
}
function chronicleHistoryHtml() {
    const everyEntry = world.log.filter(function (entry) {
        if (!CHRONICLE_KIND_LABELS[entry.kind]) return false;
        if (entry.kind === 'event') return entry.importance >= 2 || touchesPlayer(entry);
        return entry.importance >= 2 || entry.actorId === world.player.id;
    });
    const entries = everyEntry.filter(isInChronicleFilter);
    let html = '<div class="chronicle-head"><div class="title">The chronicle</div><div class="secondary">' + (entries.length === 1 ? 'The history of the transition in this world: 1 entry. Yours are marked.'
        : 'The history of the transition in this world: ' + entries.length + ' entries, the newest first. Yours are marked.') + '</div></div>';
    let currentYear = null;
    for (let index = entries.length - 1; index >= 0; index--) {
        const entry = entries[index];
        if (entry.year !== currentYear) { currentYear = entry.year; html += '<div class="chron-year">' + currentYear + '</div>'; }
        const gameEvent = entry.kind === 'event' ? EVENT_BY_ID[entry.eventId] : null;
        const withArt = gameEvent && (gameEvent.scope === 'world' || gameEvent.category === 'terminal' || touchesPlayer(entry)) && entries.length - index <= 60;
        const isYours = touchesPlayer(entry) && entry.targetId !== 'world';
        const kindWord = gameEvent ? gameEvent.category.charAt(0).toUpperCase() + gameEvent.category.slice(1) : CHRONICLE_KIND_LABELS[entry.kind];
        html += '<div class="chron-item' + (isYours ? ' you' : '') + '"><div class="chron-side"><div class="label">' + escapeHtml(kindWord) + ' · ' + SEASON_NAMES[entry.season || 0] + '</div>'
            + (withArt ? '<div class="art-wide art-thumb">' + eventArtSvg(gameEvent) + '</div>' : '') + '</div>'
            + '<div class="chron-body"><div class="chron-text">' + escapeHtml(withoutFlags(entry.text.replace(NEWS_TAG_PATTERN, '').replace(/^World: /, ''))) + '</div>'
            + (gameEvent ? '<div class="chron-desc"' + (gameEvent.basis ? ' title="' + escapeHtml('Grounded in: ' + gameEvent.basis) + '"' : '') + '>' + escapeHtml(gameEvent.desc) + '</div><div class="chron-effects">' + eventEffectsHtml(gameEvent) + '</div>' : '')
            + '</div></div>';
    }
    return html + (entries.length ? '' : '<div class="empty-state">' + (everyEntry.length ? 'Nothing of this kind yet.' : 'Nothing has happened yet. End a season.') + '</div>');
}

// A label written in capitals is read in sentence case; the names of things that are written in capitals stay so.
const KEPT_CAPITALS = ['AI', 'GDP', 'UBI', 'PP', 'EU', 'UN', 'USA', 'UK', 'CEO', 'AGI', 'II', 'III', 'IV', 'VI'];
function sentenceCaseOf(text) {
    const lowered = String(text).replace(/\b[A-Z][A-Z]+\b/g, function (word) { return KEPT_CAPITALS.includes(word) ? word : word.toLowerCase(); });
    return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}
// One number of a board: a word, then the number, on one line.
function statHtml(label, value, className, tooltip) {
    return '<div class="dom-stat"' + (tooltip ? ' title="' + escapeHtml(tooltip) + '"' : '') + '><span class="dom-k">' + sentenceCaseOf(label) + '</span><span class="dom-v' + (className ? ' ' + className : '') + '">' + value + '</span></div>';
}
// iconHtml: a badge (already HTML), or nothing.
function barRowHtml(iconHtml, name, share) {
    return '<tr><td class="ldg-flag">' + iconHtml + '</td><td>' + escapeHtml(name) + '</td><td class="ldg-num">' + percent(share) + '</td>'
        + '<td class="ldg-bar-cell"><div class="ldg-bar"><div class="ldg-bar-fill" style="width:' + Math.min(100, 100 * share).toFixed(1) + '%"></div></div></td></tr>';
}

const INDICATOR_LABELS = {
    prosperity: 'PROSPERITY (vs world)', legitimacy: 'LEGITIMACY', stability: 'STABILITY', liberty: 'LIBERTY', control: 'CONTROL',
    equality: 'EQUALITY', employment: 'EMPLOYMENT', tradition: 'TRADITION', military: 'MILITARY (vs world)', aiMastery: 'AI MASTERY (vs world)',
    ideologicalReach: 'IDEOLOGICAL REACH', purity: 'IDEOLOGICAL PURITY', bloc: 'BLOC SIZE', footprint: 'FOOTPRINT (vs rivals)', reach: 'MARKETS',
    techs: 'TECH LEAD', adoption: 'GLOBAL AI ADOPTION', freedom: 'DEREGULATION', bans: 'BANS', governments: 'CAPTURED GOVERNMENTS', followers: 'FOLLOWERS (vs movements)',
    strongholds: 'STRONGHOLDS', aiAgenda: 'AI AGENDA', ideologyAgenda: 'IDEOLOGY AGENDA', traditionAgenda: 'TRADITION AGENDA', chaos: 'CHAOS', enemyHarm: 'ENEMIES WEAKENED',
};

function scoreSectionHtml() {
    const score = computeScore(world, world.player.id);
    let html = '<div class="dom-section-title">YOUR STANDING — ' + (Math.abs(score.score) < 0.005 ? 'UNCHANGED' : scoreRating(score.score) + ' (' + score.score.toFixed(2) + ')') + '</div>'
        + '<div class="aims-note">How your side has changed since 2027, each thing weighed by what your side values. Above zero is a gain.</div><div class="dom-stats paired">';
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
    const projectText = actor.research.techId
        ? TECH_BY_ID[actor.research.techId].name + ' · ' + Math.round(actor.research.progress) + ' / ' + researchCostForActor(world, world.player.id, actor.research.techId)
        : 'none: open Technology';
    // Where the power points of a season come from: the base, then what is added and taken.
    return '<section class="board-section"><div class="dom-section-title">Power points and research</div><div class="dom-stats">'
        + statHtml('Base, a season', '+' + Math.round(income.gross), '', 'What your economy, people or followers pay you every season')
        + (income.tribute ? statHtml(playerType() === 'corporation' ? 'Rent from captured governments' : 'Tribute from clients', '+' + Math.round(income.tribute), 'dom-pos') : '')
        + (income.bonus ? statHtml('Focuses and doctrine', '+' + Math.round(income.bonus), 'dom-pos', 'Lasting percentages on your base power points, from completed focuses and doctrine milestones') : '')
        + (income.standingCost ? statHtml('Standing policies', '−' + Math.round(income.standingCost), 'dom-neg', 'Welfare and surveillance cost PP every season') : '')
        + statHtml('Net, a season', signed(Math.round(income.net), 0), income.net < 0 ? 'dom-neg' : 'dom-pos')
        + statHtml('Research points, a season', '+' + Math.round(researchOutputOf(world, world.player.id)))
        + statHtml('In research', escapeHtml(projectText), actor.research.techId ? '' : 'dom-neg')
        + statHtml('Technologies held', actor.techs.length)
        + '</div></section>';
}

// actionsOf(categories, title): the action buttons of a section, on the player's own DOMESTIC board only.
function countrySectionPartsOf(country, ideologyForIdeals, actionsOf) {
    function sectionActions(categories, title) { return actionsOf ? actionsOf(categories, title) : ''; }
    const ideal = IDEAL_POLICIES[ideologyForIdeals] || IDEAL_POLICIES[country.regime];
    // The definition of a number, and what moves it in this country now.
    function hoverWithCauses(termId, causeKey) {
        const causes = country.causes ? causesText(country.causes[causeKey]) : '';
        return termHoverText(termId) + (causes ? ' NOW: ' + causes : '');
    }
    const takeoverRisk = emergenceRiskOf(world, country);
    const capabilityPresent = capabilityPresentIn(world, country);
    const parts = {};
    parts.society = '<section class="board-section"><div class="dom-section-title">Society and the AI transition</div><div class="dom-stats">'
        + statHtml('AI ADOPTION', percent(country.aiAdoption), '', termHoverText('aiAdoption'))
        + statHtml('UNEMPLOYMENT', (100 * country.unemployment).toFixed(1) + '%', country.unemployment > 0.1 ? 'dom-neg' : '', termHoverText('unemployment'))
        + statHtml('INEQUALITY', country.inequality.toFixed(2))
        + statHtml('BUSINESS CLIMATE', Math.round(100 * businessClimateOf(country)) + (world && world.globals.worldBusinessClimate !== undefined ? ' (world ' + Math.round(100 * world.globals.worldBusinessClimate) + ')' : ''),
            world && businessClimateOf(country) < (world.globals.worldBusinessClimate || 0) ? 'dom-neg' : '',
            'How open the state is to private business, 0–100. Low taxes and welfare, light AI rules, an open internet and a small state sector raise it; unrest, sanctions and angry voters in a democracy (populism) lower it. Above the world average, capital flows in and the economy grows faster, with rising inequality; below it, capital leaves.')
        + statHtml('TRADITION', Math.round(country.tradition) + ' (' + signed(country.traditionChange, 1) + '/yr)', country.traditionChange < -1 ? 'dom-neg' : '', termHoverText('tradition'))
        + statHtml('LEGITIMACY', Math.round(country.legitimacy), country.legitimacy < 35 ? 'dom-neg' : '', hoverWithCauses('legitimacy', 'legitimacy'))
        + statHtml('UNREST', Math.round(country.unrest), country.unrest > 50 ? 'dom-neg' : '', hoverWithCauses('unrest', 'unrest'))
        + statHtml('STRENGTH OF AI HERE', Math.round(capabilityPresent) + ' of 100', '', termHoverText('capabilityPresent'))
        + statHtml('ALIENATION', Math.round(country.alienation || 0), (country.alienation || 0) > 50 ? 'dom-neg' : '', termHoverText('alienation'))
        + statHtml('MACHINE TAKEOVER RISK', world.thresholdTurn ? percent(takeoverRisk) + ' / yr' : 'none before the Threshold', takeoverRisk > 0.03 ? 'dom-neg' : '',
            takeoverRiskHoverText(country))
        + statHtml('REVOLUTION RISK', percent(revolutionProbability(country)) + ' a year', revolutionProbability(country) > 0.05 ? 'dom-neg' : '')
        + '</div>' + sectionActions(['society'], 'What you can do') + '</section>';
    parts.economy = '<section class="board-section"><div class="dom-section-title">Economy and army</div><div class="dom-stats">'
        + statHtml('GDP', '$' + Math.round(country.gdp).toLocaleString() + 'B', '', termHoverText('gdp'))
        + statHtml('GROWTH', signed(100 * country.gdpGrowth, 1) + '%', country.gdpGrowth >= 0 ? 'dom-pos' : 'dom-neg', 'Growth of the economy over the last year. THIS SEASON, as growth a year: ' + (country.causes ? causesText(country.causes.gdpGrowth, 9) : ''))
        + statHtml('COMPUTE', percent(country.computeAccess === undefined ? 1 : country.computeAccess), (country.computeAccess === undefined ? 1 : country.computeAccess) < 0.8 ? 'dom-neg' : '', termHoverText('computeAccess'))
        + statHtml('TRADE DEPENDENCE', percent(tradeDependenceOf(world, country)) + (isSelfSufficient(country) ? ' · self-sufficient' : ''), '', termHoverText('tradeDependence'))
        + statHtml('INFRASTRUCTURE', Math.round(country.infrastructure))
        + statHtml('LITERACY', percent(country.literacy))
        + statHtml('MILITARY', Math.round(country.military))
        + statHtml('POPULATION', Math.round(country.population) + 'M')
        + '</div>' + sectionActions(['economy'], 'The economy: what you can do') + sectionActions(['military'], 'The army: what you can do') + '</section>';
    parts.policies = '<section class="board-section"><div class="dom-section-title">Standing policies</div><div class="section-lead">In brackets: what the ideology in power would set.</div><div class="dom-stats">'
        + statHtml('AI POLICY', country.aiPolicy.toFixed(2) + ' (' + ideal.aiPolicy + ')', '', termHoverText('aiPolicy'))
        + statHtml('WELFARE / UBI', country.welfare.toFixed(2) + ' (' + ideal.welfare + ')')
        + statHtml('SURVEILLANCE', Math.round(country.surveillance) + ' (' + ideal.surveillance + ')', '', termHoverText('surveillance'))
        + statHtml('INTERNET OPENNESS', country.internetOpenness.toFixed(2) + ' (' + ideal.internetOpenness + ')')
        + '</div>' + sectionActions(['policy'], 'What you can do') + '</section>';
    parts.beliefs = '<section class="board-section"><div class="dom-section-title">What people believe</div><table class="ldg-table ldg-compact"><tbody>'
        + Object.keys(country.politics).sort(function (first, second) { return country.politics[second] - country.politics[first]; })
            .map(function (ideology) { return barRowHtml('', regimeLabel(ideology), country.politics[ideology]); }).join('')
        + Object.keys(country.followers).filter(function (nonStateId) { return country.followers[nonStateId] >= 0.005; })
            .sort(function (first, second) { return country.followers[second] - country.followers[first]; })
            .map(function (nonStateId) { return barRowHtml(flagBadgeHtml(world.nonStateActors[nonStateId].icon), world.nonStateActors[nonStateId].name, country.followers[nonStateId]); }).join('')
        + '</tbody></table></section>';
    const outlook = eventOutlookForCountry(world, gameData.events, country.id).slice(0, 4);
    parts.outlook = '';
    if (outlook.length) {
        parts.outlook = '<section class="board-section"><div class="dom-section-title" title="Events the technologies here make possible, with the chance of each in a year.">Likely this year, from the technologies here</div><div class="dom-stats">'
            + outlook.map(function (entry) { return statHtml(escapeHtml(entry.event.name), percent(entry.probability), entry.event.category === 'tribulation' ? 'dom-neg' : '', entry.event.desc); }).join('')
            + '</div></section>';
    }
    return parts;
}

// The wars and reparations of the world. A corporation or a movement sees only the wars it can act on, and no reparations:
// those are paid between states.
function warsSectionHtml() {
    const isState = playerType() === 'state';
    const reparations = isState ? (world.reparations || []) : [];
    const wars = isState ? world.wars : world.wars.filter(function (war) { return warOptionsOf(war, true).length > 0; });
    const civilWars = ensureCivilWars(world);
    if (!wars.length && !reparations.length && !civilWars.length) return '';
    let html = '<section class="board-section"><div class="dom-section-title" title="Click a war or a civil war to open it: its fronts, both sides, and what you can do.">Wars, civil wars and reparations</div><div class="dom-stats">';
    for (const war of wars) {
        html += '<div class="dom-stat dom-wide dom-war" onclick="openWarPanel(' + war.id + ')" title="Open the war room: the fronts, both sides, and what you can do"><span class="dom-k">' + escapeHtml(plainNameOf(war.attacker)) + ' against ' + escapeHtml(plainNameOf(war.defender)) + (war.reason ? ', ' + escapeHtml(war.reason) : '') + '</span>'
            + '<span class="dom-v">morale ' + Math.round(war.attackerMorale) + ' / ' + Math.round(war.defenderMorale) + '</span></div>';
        for (const side of ['attacker', 'defender']) {
            const morale = side === 'attacker' ? war.attackerMorale : war.defenderMorale;
            html += '<div class="dom-stat dom-wide"><span class="dom-k">' + escapeHtml(plainNameOf(war[side])) + ': ' + escapeHtml(moraleCausesText(war, side)) + '</span>'
                + '<span class="dom-v' + (morale < BREAKING_EDGE_MORALE ? ' dom-neg' : '') + '">' + (morale < BREAKING_EDGE_MORALE ? 'breaking — collapse ' + percent(collapseChanceOf(morale)) + ' / yr' : '') + '</span></div>';
        }
        html += warOptionsOf(war, true).map(function (option) { return actionButtonHtml(option); }).join('');
    }
    for (const civilWar of civilWars) {
        html += '<div class="dom-stat dom-wide dom-war" onclick="openCivilWarPanel(' + civilWar.id + ')" title="Open the civil war: its front, both sides, and what you can do"><span class="dom-k">Civil war in ' + escapeHtml(plainNameOf(civilWar.countryId)) + ': '
            + escapeHtml(civilWar.rebel.name) + ' against ' + escapeHtml(civilWarGovernmentNameOf(civilWar)) + '</span><span class="dom-v">rebels hold ' + Math.round(civilWar.rebelControl) + '% · open ›</span></div>';
    }
    for (const reparation of reparations) {
        html += '<div class="dom-stat dom-wide"><span class="dom-k">Reparations: ' + escapeHtml(plainNameOf(reparation.payerId) + ' pays ' + plainNameOf(reparation.receiverId)) + '</span>'
            + '<span class="dom-v">' + Math.round(reparation.annualPayment) + ' PP a year until ' + (world.year + Math.ceil((reparation.endTurn - world.turn) / 4)) + '</span></div>';
    }
    return html + '</div></section>';
}

function domesticColumnsHtml(columns, layoutClass) {
    return '<div class="dom-columns' + (layoutClass ? ' ' + layoutClass : '') + '">' + columns.map(function (columnHtml) { return '<div class="dom-column">' + columnHtml + '</div>'; }).join('') + '</div>';
}

// ── DOMESTIC: one line of what matters most, then the sections in columns, each with its numbers and, under them, what
//    you can do about them ──
// A figure of a board's head: a word, then the number.
function figureHtml(word, valueText, valueClass, hoverText) {
    return '<div class="figure"' + (hoverText ? ' title="' + escapeHtml(hoverText) + '"' : '') + '><span class="figure-word">' + escapeHtml(word) + '</span>'
        + '<span class="figure-value' + (valueClass ? ' ' + valueClass : '') + '">' + escapeHtml(String(valueText)) + '</span></div>';
}
function boardHeadHtml(emblemSymbol, nameText, subtitleHtml, figuresHtml) {
    return '<div class="board-head"><div class="board-name">' + flagBadgeHtml(emblemSymbol) + '<div><div class="title">' + escapeHtml(nameText) + '</div>'
        + '<div class="board-subtitle">' + subtitleHtml + '</div></div></div><div class="figures">' + figuresHtml + '</div></div>';
}
function powerFiguresHtml(actor) {
    const income = Math.round(incomeOf(world, world.player.id).net);
    const project = actor.research && actor.research.techId ? actor.research : null;
    const researchText = project ? percent(Math.min(1, project.progress / researchCostForActor(world, world.player.id, project.techId))) : 'none';
    return figureHtml('Power points', Math.floor(actor.powerPoints), '', termHoverText('powerPoints'))
        + figureHtml('A season', signed(income, 0), income >= 0 ? 'good' : 'bad', 'Power points gained every season, after tribute, bonuses and standing costs')
        + figureHtml('Research', researchText, project ? '' : 'bad', project ? TECH_BY_ID[project.techId].name : 'Nothing in research: open TECHNOLOGY');
}
function renderDomestic() {
    const element = document.getElementById('dom-body');
    if (!world) { element.innerHTML = '<p class="dom-empty">Start the simulation first.</p>'; return; }
    const actor = player();
    const actorType = playerType();
    element.classList.add('board-page');
    if (actorType === 'state') {
        const takeoverRisk = emergenceRiskOf(world, actor);
        const subtitleHtml = '<span class="regime-pill rp-' + rulerClassOf(actor) + '">' + escapeHtml(rulerLabelOf(actor)) + '</span>'
            + (actor.bloc && actor.bloc !== actor.id ? ' <span class="secondary">in the bloc of ' + escapeHtml(plainNameOf(actor.bloc)) + '</span>' : '');
        const figuresHtml = powerFiguresHtml(actor)
            + figureHtml('Legitimacy', Math.round(actor.legitimacy), actor.legitimacy < 35 ? 'bad' : '', termHoverText('legitimacy'))
            + figureHtml('Unrest', Math.round(actor.unrest), actor.unrest > 50 ? 'bad' : '', termHoverText('unrest'))
            + figureHtml('Growth', signed(100 * actor.gdpGrowth, 1) + '%', actor.gdpGrowth >= 0 ? 'good' : 'bad')
            + figureHtml('Unemployment', (100 * actor.unemployment).toFixed(1) + '%', actor.unemployment > 0.1 ? 'bad' : '', termHoverText('unemployment'))
            + figureHtml('Machine takeover', world.thresholdTurn ? percent(takeoverRisk) + ' a year' : 'not yet', takeoverRisk > 0.03 ? 'bad' : '', 'The chance each year that the machines of your country take over its government. Nothing before the Threshold.');
        const DOMESTIC_PLACE_CATEGORIES = ['society', 'economy', 'military', 'policy', 'regime'];
        const otherCategories = Object.keys(CATEGORY_TITLES).filter(function (category) { return !DOMESTIC_PLACE_CATEGORIES.includes(category); });
        const parts = countrySectionPartsOf(actor, world.player.ideology, function (categories, title) { return boardActionsHtml('domestic', categories, title); });
        element.innerHTML = boardHeadHtml(actor.flag, actor.name, subtitleHtml, figuresHtml) + domesticColumnsHtml([
            // The state and those who hold it.
            powerSectionHtml() + factionsHtml() + boardActionsHtml('domestic', ['regime'], 'The regime: what you can do') + clientStatesSectionHtml(actor) + warsSectionHtml(),
            // The people.
            parts.society + parts.outlook,
            // What the country makes and what it can fight with.
            parts.economy + boardActionsHtml('domestic', otherCategories, 'Also at home'),
            // The settings of the state, and what the people make of them.
            parts.policies + parts.beliefs
                + '<button class="button dom-ledger-link" title="To regulate, nationalize or ban one corporation or movement in your country, open its row in the LEDGER" onclick="showTab(\'ledger\')">Corporations and movements here → Ledger</button>',
        ]);
        return;
    }
    let subtitleHtml;
    let figuresHtml = powerFiguresHtml(actor);
    let listHtml = '';
    if (actorType === 'corporation') {
        const markets = Object.keys(actor.shares).filter(function (countryId) { return actor.shares[countryId] >= 0.3; })
            .map(function (countryId) { return { country: world.countries[countryId], share: actor.shares[countryId], revenue: actor.shares[countryId] / 100 * world.countries[countryId].gdp }; })
            .sort(function (first, second) { return second.revenue - first.revenue; });
        subtitleHtml = '<span class="secondary">' + escapeHtml(actor.sector) + ' · based in ' + escapeHtml(plainNameOf(actor.home)) + '</span>';
        figuresHtml += figureHtml('Footprint', '$' + Math.round(corporationFootprint(world, actor)).toLocaleString() + 'B', '', termHoverText('footprint'))
            + figureHtml('Markets', markets.length)
            + figureHtml('Governments held', capturedCountriesOf(world, actor).length)
            + figureHtml('Private army', actor.privateArmy)
            + figureHtml('Technologies', actor.techs.length);
        listHtml = '<section class="board-section board-section-fill"><div class="section-label">Your markets</div>'
            + '<div class="section-lead">Your share of each market, what it is worth, and how loose its rules on AI are. A row opens the country.</div>'
            + '<div class="dom-list"><table class="ldg-table"><thead><tr><th></th><th>Country</th><th class="ldg-num">Share</th><th class="ldg-num">Worth $B</th><th class="ldg-num">Your influence</th><th class="ldg-num">AI policy</th><th>Status</th></tr></thead><tbody>'
            + markets.map(function (market) {
                const influence = corporateInfluenceIn(actor, market.country.id);
                return '<tr class="ldg-clickable" onclick="showLedgerDetail(\'country\',\'' + market.country.id + '\')"><td class="ldg-flag">' + flagBadgeHtml(market.country.flag) + '</td><td>' + escapeHtml(market.country.name) + '</td><td class="ldg-num">' + market.share.toFixed(1) + '%</td><td class="ldg-num">' + Math.round(market.revenue).toLocaleString() + '</td>'
                    + '<td class="ldg-num">' + Math.round(influence) + (influence >= CAPTURE_INFLUENCE ? '' : ' of ' + CAPTURE_INFLUENCE) + '</td><td class="ldg-num">' + market.country.aiPolicy.toFixed(2) + '</td>'
                    + '<td class="ldg-dim">' + (actor.bannedIn[market.country.id] ? '<span class="bad">banned</span>' : influence >= CAPTURE_INFLUENCE ? '<span class="good">captured</span>' : '') + '</td></tr>';
            }).join('') + '</tbody></table></div></section>';
    } else {
        const followedCountries = listCountries(world).filter(function (country) { return (country.followers[actor.id] || 0) >= 0.005; })
            .sort(function (first, second) { return second.followers[actor.id] * second.population - first.followers[actor.id] * first.population; });
        subtitleHtml = '<span class="secondary">' + escapeHtml(actor.kind) + ' · ' + escapeHtml(actor.goal) + '</span>';
        figuresHtml += figureHtml('Followers', Math.round(globalFollowers(world, actor.id)).toLocaleString() + 'M')
            + figureHtml('Strongholds', listCountries(world).filter(function (country) { return (country.followers[actor.id] || 0) > 0.15; }).length, '', 'Countries where more than 15% follow you')
            + figureHtml('Banned in', Object.keys(actor.bannedIn).length, Object.keys(actor.bannedIn).length ? 'bad' : '')
            + figureHtml('Technologies', actor.techs.length);
        listHtml = '<section class="board-section board-section-fill"><div class="section-label">Your followers</div>'
            + '<div class="section-lead">The share of each people that follows you. Your agenda: AI stance ' + actor.aiStance + ', tradition stance ' + actor.traditionStance + ', militancy ' + actor.militancy + '.</div>'
            + '<div class="dom-list"><table class="ldg-table"><thead><tr><th></th><th>Country</th><th class="ldg-num">Followers</th><th class="ldg-bar-cell"></th></tr></thead><tbody>'
            + followedCountries.map(function (country) { return barRowHtml(flagBadgeHtml(country.flag), country.name + (actor.bannedIn[country.id] ? ' (banned)' : ''), country.followers[actor.id]); }).join('')
            + '</tbody></table></div></section>';
    }
    const homeHtml = '<section class="board-section"><div class="section-label">' + (actorType === 'corporation' ? 'The company' : 'The movement') + ': what you can do</div>'
        + '<div class="section-lead">To act in a country, click it on Earth.</div>'
        + (boardActionsHtml('domestic', null, '') || '<div class="stat-na">Nothing at home right now.</div>') + '</section>'
        + (actorType === 'corporation' ? heldGovernmentsSectionHtml(actor) : '')
        + powerSectionHtml() + warsSectionHtml();
    element.innerHTML = boardHeadHtml(actor.flag || actor.icon, actor.name, subtitleHtml, figuresHtml) + domesticColumnsHtml([homeHtml, listHtml], 'wide-right');
}

// A state's clients, each with the orders it can give it; nothing when it has none.
function clientStatesSectionHtml(patron) {
    const clients = clientStatesOf(world, patron.id);
    if (!clients.length) return '';
    const options = listAvailableActions(world, patron.id).filter(function (option) { return option.action.category === 'client'; });
    return '<section class="board-section"><div class="dom-section-title">Your client states</div>'
        + '<div class="section-lead">They pay you tribute every season and take your orders. Push one too hard and its unrest can bring down the government that serves you.</div>'
        + clients.map(function (client) {
            const clientOptions = options.filter(function (option) { return option.targetId === client.id; });
            return '<div class="act-hdr">' + flagBadgeHtml(client.flag) + ' ' + escapeHtml(client.name) + ' · unrest ' + Math.round(client.unrest) + '</div>'
                + (clientOptions.length ? '<div class="action-grid">' + clientOptions.map(function (option) { return actionButtonHtml(option); }).join('') + '</div>'
                    : '<div class="stat-na">Nothing to order here this season.</div>');
        }).join('') + '</section>';
}

// The governments a corporation holds, each with what it can make that government do.
function heldGovernmentsSectionHtml(corporation) {
    const heldCountries = capturedCountriesOf(world, corporation);
    let bodyHtml;
    if (!heldCountries.length) {
        bodyHtml = '<div class="section-lead">None yet. A government is yours when your influence in its country reaches ' + CAPTURE_INFLUENCE
            + ': Lobby Government, Revolving Door, Media Campaign and Social Programs build it. A government you hold writes your AI law, buys from you, expels your rivals, lends you its laboratories, and signs or leaves the AI Safety Treaty at your word.</div>';
    } else {
        const options = listAvailableActions(world, corporation.id).filter(function (option) { return option.action.category === 'captured'; });
        bodyHtml = '<div class="section-lead">What a government you hold does at your word. Each order spends some of your influence there.</div>'
            + heldCountries.map(function (country) {
                const countryOptions = options.filter(function (option) { return option.targetId === country.id; });
                return '<div class="act-hdr">' + flagBadgeHtml(country.flag) + ' ' + escapeHtml(country.name) + ' · influence ' + Math.round(corporateInfluenceIn(corporation, country.id)) + '</div>'
                    + (countryOptions.length ? '<div class="action-grid">' + countryOptions.map(function (option) { return actionButtonHtml(option); }).join('') + '</div>'
                        : '<div class="stat-na">Nothing to order here this season.</div>');
            }).join('');
        // The orders no government you hold can take now, each with what it needs.
        const lockedOrders = listLockedActions(world, corporation.id).filter(function (entry) { return entry.action.category === 'captured'; });
        if (lockedOrders.length) bodyHtml += '<div class="act-hdr">Not now</div>' + lockedOrders.map(lockedButtonWithReasonHtml).join('');
    }
    return '<section class="board-section"><div class="section-label">Governments you hold</div>' + bodyHtml + '</section>';
}

// ═══════════════════════════════════════════
//  LEDGER BOARD
// ═══════════════════════════════════════════
let ledgerSubTab = 'countries';
let ledgerDetail = null;

// Which column each table of the ledger is ranked by, and in which direction.
const ledgerSorting = {
    countries: { columnId: 'gdp', isDescending: true },
    corps: { columnId: 'footprint', isDescending: true },
    nonstates: { columnId: 'followers', isDescending: true },
};

function renderLedger() {
    const element = document.getElementById('ledger-body');
    element.innerHTML = '<div class="board-bar"><div class="sub-tab-bar">'
        + '<button class="sub-tab" id="lst-countries" onclick="showLedgerTab(\'countries\')">Countries</button>'
        + '<button class="sub-tab" id="lst-corps" onclick="showLedgerTab(\'corps\')">Corporations</button>'
        + '<button class="sub-tab" id="lst-nonstates" onclick="showLedgerTab(\'nonstates\')">Movements</button>'
        + '<button class="sub-tab" id="lst-terms" onclick="showLedgerTab(\'terms\')">What the numbers mean</button>'
        + '</div><span id="ldg-note" class="muted"></span></div><div id="ldg-content"></div>';
    if (ledgerDetail) renderLedgerDetail();
    else showLedgerTab(ledgerSubTab);
}

function youTagHtml(isYou) { return isYou ? ' <span class="ldg-you-tag">You</span>' : ''; }

function numberCell(text) { return '<td class="ldg-num">' + text + '</td>'; }

// The rows and columns of one table of the ledger. A column that has a sortValue can be ranked by a click on its header.
function ledgerTableOf(subTab) {
    if (subTab === 'countries') {
        return {
            detailType: 'country',
            rows: listCountries(world).map(function (country) { return { id: country.id, country: country }; }),
            columns: [
                { id: 'flag', label: '', cellHtml: function (row) { return '<td class="ldg-flag">' + flagBadgeHtml(row.country.flag) + '</td>'; } },
                { id: 'name', label: 'Nation', sortValue: function (row) { return row.country.name; },
                    cellHtml: function (row) { return '<td>' + row.country.name + youTagHtml(row.id === world.player.id) + '</td>'; } },
                { id: 'regime', label: 'Regime', sortValue: function (row) { return rulerLabelOf(row.country); },
                    cellHtml: function (row) { return '<td><span class="regime-pill rp-' + rulerClassOf(row.country) + '">' + escapeHtml(rulerLabelOf(row.country)) + '</span></td>'; } },
                { id: 'gdp', label: 'GDP $B', isNumber: true, termId: 'gdp', sortValue: function (row) { return row.country.gdp; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.gdp).toLocaleString()); } },
                { id: 'population', label: 'People M', isNumber: true, hover: 'Population in millions.', sortValue: function (row) { return row.country.population; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.population).toLocaleString()); } },
                { id: 'military', label: 'Military', isNumber: true, hover: 'Military strength. It grows with the economy and with what is spent on it; wars are decided by it.', sortValue: function (row) { return row.country.military; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.military)); } },
                { id: 'aiAdoption', label: 'AI adoption', isNumber: true, termId: 'aiAdoption', sortValue: function (row) { return row.country.aiAdoption; },
                    cellHtml: function (row) { return numberCell(percent(row.country.aiAdoption)); } },
                { id: 'unemployment', label: 'Unemployment', isNumber: true, termId: 'unemployment', sortValue: function (row) { return row.country.unemployment; },
                    cellHtml: function (row) { return numberCell((100 * row.country.unemployment).toFixed(1) + '%'); } },
                { id: 'tradition', label: 'Tradition', isNumber: true, termId: 'tradition', sortValue: function (row) { return row.country.tradition; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.tradition)); } },
                { id: 'legitimacy', label: 'Legitimacy', isNumber: true, termId: 'legitimacy', sortValue: function (row) { return row.country.legitimacy; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.legitimacy)); } },
                { id: 'unrest', label: 'Unrest', isNumber: true, termId: 'unrest', sortValue: function (row) { return row.country.unrest; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.unrest)); } },
                { id: 'aiPolicy', label: 'AI policy', isNumber: true, termId: 'aiPolicy', sortValue: function (row) { return row.country.aiPolicy; },
                    cellHtml: function (row) { return numberCell(row.country.aiPolicy.toFixed(2)); } },
                { id: 'surveillance', label: 'Surveillance', isNumber: true, termId: 'surveillance', sortValue: function (row) { return row.country.surveillance; },
                    cellHtml: function (row) { return numberCell(Math.round(row.country.surveillance)); } },
                { id: 'bloc', label: 'Bloc', sortValue: function (row) { return row.country.bloc || '~'; },
                    cellHtml: function (row) { return '<td class="ldg-dim">' + escapeHtml((row.country.bloc ? plainNameOf(row.country.bloc) : '—') + (row.country.patron ? ' · client of ' + plainNameOf(row.country.patron) : '')) + '</td>'; } },
            ],
        };
    }
    if (subTab === 'corps') {
        return {
            detailType: 'corp',
            rows: Object.values(world.corporations).map(function (corporation) {
                return {
                    id: corporation.id, corporation: corporation, footprint: corporationFootprint(world, corporation),
                    marketCount: Object.keys(corporation.shares).filter(function (countryId) { return corporation.shares[countryId] >= 1 && !corporation.bannedIn[countryId]; }).length,
                };
            }),
            columns: [
                { id: 'icon', label: '', cellHtml: function (row) { return '<td class="ldg-flag">' + flagBadgeHtml(row.corporation.icon) + '</td>'; } },
                { id: 'name', label: 'Corporation', sortValue: function (row) { return row.corporation.name; },
                    cellHtml: function (row) { return '<td>' + row.corporation.name + youTagHtml(row.id === world.player.id) + '</td>'; } },
                { id: 'sector', label: 'Sector', sortValue: function (row) { return row.corporation.sector; },
                    cellHtml: function (row) { return '<td class="ldg-dim">' + row.corporation.sector + '</td>'; } },
                { id: 'footprint', label: 'Footprint $B', isNumber: true, termId: 'footprint', sortValue: function (row) { return row.footprint; },
                    cellHtml: function (row) { return numberCell(Math.round(row.footprint).toLocaleString()); } },
                { id: 'markets', label: 'Markets', isNumber: true, hover: 'Countries where the corporation holds at least 1% of the market and is not banned.', sortValue: function (row) { return row.marketCount; },
                    cellHtml: function (row) { return numberCell(row.marketCount); } },
                { id: 'techs', label: 'Technologies', isNumber: true, hover: 'Technologies the corporation holds.', sortValue: function (row) { return row.corporation.techs.length; },
                    cellHtml: function (row) { return numberCell(row.corporation.techs.length); } },
                { id: 'army', label: 'Army', isNumber: true, hover: 'Private armed force of the corporation.', sortValue: function (row) { return row.corporation.privateArmy; },
                    cellHtml: function (row) { return numberCell(row.corporation.privateArmy); } },
                { id: 'banned', label: 'Banned in', sortValue: function (row) { return Object.keys(row.corporation.bannedIn).length; },
                    cellHtml: function (row) { return '<td class="ldg-dim">' + escapeHtml(Object.keys(row.corporation.bannedIn).map(plainNameOf).join(', ') || '—') + '</td>'; } },
            ],
        };
    }
    return {
        detailType: 'nsa',
        rows: Object.values(world.nonStateActors).map(function (nonStateActor) {
            return {
                id: nonStateActor.id, nonStateActor: nonStateActor, followers: globalFollowers(world, nonStateActor.id),
                strongholds: listCountries(world).filter(function (country) { return (country.followers[nonStateActor.id] || 0) > 0.15; }).map(function (country) { return country.id; }),
            };
        }),
        columns: [
            { id: 'icon', label: '', cellHtml: function (row) { return '<td class="ldg-flag">' + flagBadgeHtml(row.nonStateActor.icon) + '</td>'; } },
            { id: 'name', label: 'Movement', sortValue: function (row) { return row.nonStateActor.name; },
                cellHtml: function (row) { return '<td>' + row.nonStateActor.name + youTagHtml(row.id === world.player.id) + '</td>'; } },
            { id: 'kind', label: 'Type', sortValue: function (row) { return row.nonStateActor.kind; },
                cellHtml: function (row) { return '<td class="ldg-dim">' + row.nonStateActor.kind + '</td>'; } },
            { id: 'followers', label: 'Followers', isNumber: true, termId: 'followers', sortValue: function (row) { return row.followers; },
                cellHtml: function (row) { return numberCell(Math.round(row.followers).toLocaleString() + 'M'); } },
            { id: 'strongholds', label: 'Strongholds', hover: 'Countries where more than 15% of the people follow the movement.', sortValue: function (row) { return row.strongholds.length; },
                cellHtml: function (row) { return '<td class="ldg-dim">' + escapeHtml(row.strongholds.map(plainNameOf).join(', ') || '—') + '</td>'; } },
            { id: 'aiStance', label: 'AI stance', isNumber: true, hover: 'From -1 (against AI) to +1 (for AI): what the movement pushes governments toward.', sortValue: function (row) { return row.nonStateActor.aiStance; },
                cellHtml: function (row) { return numberCell(row.nonStateActor.aiStance); } },
            { id: 'techs', label: 'Technologies', isNumber: true, hover: 'Technologies the movement holds.', sortValue: function (row) { return row.nonStateActor.techs.length; },
                cellHtml: function (row) { return numberCell(row.nonStateActor.techs.length); } },
        ],
    };
}

// WHAT THE NUMBERS MEAN: first the three gauges of the world in plain words, with the numbers under them; then every
// number of the game, what it is and what moves it.
// The gauges of the main screen are named for what they do; the numbers under them keep their names in the table.
const GAUGE_NAMES_OF_TERMS = { agiProgress: 'Road to the Threshold', aiRisk: 'Machine danger', globalTension: 'War' };
function worldGaugeCardHtml(gaugeName, nowText, plainText, numbersText, detailHtml) {
    return '<div class="gauge-card"><div class="gauge-card-name">' + escapeHtml(gaugeName) + '</div><div class="gauge-card-now"><span class="label">Now</span> ' + escapeHtml(nowText) + '</div>'
        + (detailHtml || '') + '<div class="secondary">' + escapeHtml(plainText) + '</div><div class="muted">' + escapeHtml(numbersText) + '</div></div>';
}
function worldGaugesHtml() {
    const leadingProgressPercent = Math.round(world.globals.agiProgress);
    const aiRisk = Math.round(world.globals.aiRisk);
    const tension = Math.round(world.globals.globalTension);
    const dangerFactor = machineDangerFactorOf(world.globals.aiRisk);
    const warLevel = warDangerLevelOf(world.globals.globalTension);
    return '<section class="board-section"><div class="section-label">The world, in three gauges</div><div class="gauge-cards">'
        + worldGaugeCardHtml('Road to the Threshold', world.thresholdTurn ? 'crossed in ' + yearOfTurnNumber(world.thresholdTurn) : leadingProgressPercent + ' of 100',
            'How close the most advanced AI in the world is to a system that improves itself. At 100 it is built: the Threshold. From then on, machines can take over states.',
            'In the numbers: progress to the Threshold, ' + leadingProgressPercent + ' of 100. It never falls.')
        + worldGaugeCardHtml('Machine danger', world.thresholdTurn ? machineDangerWordOf(dangerFactor) + ', ×' + dangerFactor.toFixed(1) : 'not yet',
            'How carelessly AI is built. It does nothing before the Threshold. After it, it multiplies every state\'s chance of losing control to its machines: ×1 is ordinary, ×3 the worst.',
            'In the numbers: World AI risk, ' + aiRisk + ' of 100. ' + AI_RISK_OF_ORDINARY_DANGER + ' is ordinary (×1); below ' + Math.round(0.75 * AI_RISK_OF_ORDINARY_DANGER) + ' low, from ' + Math.round(1.25 * AI_RISK_OF_ORDINARY_DANGER) + ' high, from ' + 2 * AI_RISK_OF_ORDINARY_DANGER + ' severe.')
        + worldGaugeCardHtml('War', warLevel.word + '. ' + warsNowText(warLevel),
            'Who may fight whom: the crises open now, then every quarrel that could become one, with its chance a year. ' + WAR_GAUGE_NOTE + ' Tension also makes great powers join a war.',
            'In the numbers: World tension, ' + tension + ' of 100. Low below 35, rising to 55, high to 75, extreme above. It rests at 25 in a world at peace.',
            warOutlookLinesHtml(WAR_QUARRELS_IN_LEDGER, true))
        + '</div></section>';
}
function termsTableHtml() {
    const rows = Object.keys(TERMS).map(function (termId) {
        const term = TERMS[termId];
        const gaugeName = GAUGE_NAMES_OF_TERMS[termId];
        return '<tr><td class="ldg-term-name">' + escapeHtml(term.name) + (gaugeName ? '<div class="muted">shown as ' + escapeHtml(gaugeName) + '</div>' : '') + '</td><td>' + escapeHtml(term.meaning) + ' <span class="ldg-dim">' + escapeHtml(term.scale) + '</span></td>'
            + '<td>' + escapeHtml(term.rises) + '</td><td>' + escapeHtml(term.falls) + '</td><td>' + escapeHtml(term.matters) + '</td></tr>';
    }).join('');
    return worldGaugesHtml() + '<section class="board-section"><div class="section-label">Every number of the game</div>'
        + '<table class="ldg-table ldg-terms"><thead><tr><th>Number</th><th>What it is</th><th>▲ Goes up with</th><th>▼ Goes down with</th><th>What it does</th></tr></thead><tbody>' + rows + '</tbody></table></section>';
}

window.sortLedgerBy = function (columnId) {
    const sorting = ledgerSorting[ledgerSubTab];
    if (!sorting) return;
    if (sorting.columnId === columnId) sorting.isDescending = !sorting.isDescending;
    else {
        const column = ledgerTableOf(ledgerSubTab).columns.find(function (candidate) { return candidate.id === columnId; });
        const firstValue = column && world ? column.sortValue(ledgerTableOf(ledgerSubTab).rows[0]) : 0;
        // Numbers start with the largest on top, names with A.
        ledgerSorting[ledgerSubTab] = { columnId: columnId, isDescending: typeof firstValue === 'number' };
    }
    window.showLedgerTab(ledgerSubTab);
};

window.showLedgerTab = function (subTab) {
    ledgerSubTab = subTab;
    ledgerDetail = null;
    document.querySelectorAll('.sub-tab').forEach(function (button) { button.classList.remove('active'); });
    const button = document.getElementById('lst-' + subTab);
    if (button) button.classList.add('active');
    const element = document.getElementById('ldg-content');
    if (!element || !world) return;
    const noteElement = document.getElementById('ldg-note');
    if (noteElement) noteElement.textContent = subTab === 'terms' ? '' : 'Click a row to act on it. Click a column to sort by it.';
    if (subTab === 'terms') { element.innerHTML = termsTableHtml(); return; }
    const table = ledgerTableOf(subTab);
    const sorting = ledgerSorting[subTab];
    const sortColumn = table.columns.find(function (column) { return column.id === sorting.columnId; }) || table.columns[1];
    const direction = sorting.isDescending ? -1 : 1;
    table.rows.sort(function (first, second) {
        const firstValue = sortColumn.sortValue(first);
        const secondValue = sortColumn.sortValue(second);
        if (typeof firstValue === 'number') return direction * (firstValue - secondValue);
        return direction * String(firstValue).localeCompare(String(secondValue));
    });
    const headerHtml = '<th class="ldg-num" title="Place in the ranking by the chosen column.">#</th>' + table.columns.map(function (column) {
        if (!column.sortValue) return '<th>' + column.label + '</th>';
        const isActive = column.id === sortColumn.id;
        const hover = (column.termId ? termHoverText(column.termId) : column.hover || '') + ' Click to rank by this column.';
        return '<th class="ldg-sort' + (isActive ? ' active' : '') + (column.isNumber ? ' ldg-num' : '') + '" title="' + escapeHtml(hover.trim()) + '" onclick="sortLedgerBy(\'' + column.id + '\')">'
            + column.label + '<span class="ldg-arrow">' + (isActive ? (sorting.isDescending ? '▼' : '▲') : '') + '</span></th>';
    }).join('');
    const rowsHtml = table.rows.map(function (row, rowIndex) {
        return '<tr class="' + (row.id === world.player.id ? 'ldg-you ' : '') + 'ldg-clickable" onclick="showLedgerDetail(\'' + table.detailType + '\',\'' + row.id + '\')">'
            + '<td class="ldg-num ldg-dim">' + (rowIndex + 1) + '</td>'
            + table.columns.map(function (column) { return column.cellHtml(row); }).join('') + '</tr>';
    }).join('');
    element.innerHTML = '<table class="ldg-table ldg-main"><thead><tr>' + headerHtml + '</tr></thead><tbody>' + rowsHtml + '</tbody></table>';

};

window.showLedgerDetail = function (detailType, detailId) {
    if (activeTab !== 'ledger') showTab('ledger');
    ledgerDetail = { type: detailType, id: detailId };
    renderLedgerDetail();
};

// What the player can do to a corporation or a movement of the ledger.
function ledgerEntryActionsHtml(entryId) {
    const options = actionOptionsFor([entryId]).filter(function (option) { return guideAllowsAction(option.action.id); });
    if (!options.length) return '<div class="stat-na">Nothing you can do to it right now.</div>';
    return options.map(function (option) { return actionButtonHtml(option); }).join('');
}
// One entry of the ledger, opened: its head, its numbers in columns, and beside them what you can do to it.
function ledgerDetailLayoutHtml(headHtml, mainHtml, actionsHtml) {
    return '<button class="button button-quiet ldg-back" onclick="showLedgerTab(\'' + ledgerSubTab + '\')">← Back to the table</button>' + headHtml
        + '<div class="ldg-det-layout"><div class="ldg-det-main">' + mainHtml + '</div>'
        + '<div class="ldg-det-side"><div class="section-label">What you can do</div>' + actionsHtml + '</div></div>';
}
function renderLedgerDetail() {
    const element = document.getElementById('ldg-content');
    if (!element) return;
    const noteElement = document.getElementById('ldg-note');
    if (noteElement) noteElement.textContent = '';
    if (ledgerDetail.type === 'country') {
        const country = world.countries[ledgerDetail.id];
        const isOwnCountry = country.id === world.player.id;
        const options = isOwnCountry ? [] : actionOptionsFor([country.id]).filter(function (option) { return option.action.targets !== 'self' && guideAllowsAction(option.action.id); });
        const corporations = Object.values(world.corporations).filter(function (corporation) { return (corporation.shares[country.id] || 0) >= 0.5; })
            .sort(function (first, second) { return second.shares[country.id] - first.shares[country.id]; });
        const parts = countrySectionPartsOf(country, country.regime);
        const corporationsHtml = '<section class="board-section"><div class="section-label">Corporations here</div><table class="ldg-table ldg-compact"><tbody>'
            + (corporations.map(function (corporation) { return '<tr><td class="ldg-flag">' + flagBadgeHtml(corporation.icon) + '</td><td>' + escapeHtml(corporation.name) + (corporation.bannedIn[country.id] ? ' <span class="bad">banned</span>' : '') + '</td><td class="ldg-num">' + corporation.shares[country.id].toFixed(1) + '%</td></tr>'; }).join('') || '<tr><td class="ldg-dim">none</td></tr>')
            + '</tbody></table></section>';
        const headHtml = boardHeadHtml(country.flag, country.name,
            '<span class="regime-pill rp-' + rulerClassOf(country) + '">' + escapeHtml(rulerLabelOf(country)) + '</span> <span class="secondary">' + escapeHtml(isOwnCountry ? 'Your own country.' : relationLineOf(country)) + '</span>',
            figureHtml('Economy', '$' + Math.round(country.gdp).toLocaleString() + 'B') + figureHtml('Growth', signed(100 * country.gdpGrowth, 1) + '%', country.gdpGrowth >= 0 ? 'good' : 'bad')
                + figureHtml('People', Math.round(country.population) + 'M') + figureHtml('Legitimacy', Math.round(country.legitimacy)) + figureHtml('Unrest', Math.round(country.unrest)));
        const actionsHtml = isOwnCountry ? '<button class="button" onclick="showTab(\'domestic\')">Your country: act in Domestic</button>'
            : options.map(function (option) { return actionButtonHtml(option); }).join('') || '<div class="stat-na">Nothing you can do here right now.</div>';
        element.innerHTML = ledgerDetailLayoutHtml(headHtml, '<div class="ldg-det-columns"><div>' + parts.society + parts.outlook + '</div><div>' + parts.economy + parts.policies + '</div><div>' + parts.beliefs + corporationsHtml + '</div></div>', actionsHtml);
    } else if (ledgerDetail.type === 'corp') {
        const corporation = world.corporations[ledgerDetail.id];
        const rows = Object.keys(corporation.shares).filter(function (countryId) { return corporation.shares[countryId] >= 0.3; })
            .map(function (countryId) { return { country: world.countries[countryId], share: corporation.shares[countryId] }; })
            .sort(function (first, second) { return second.share * second.country.gdp - first.share * first.country.gdp; })
            .map(function (entry) { return '<tr><td class="ldg-flag">' + flagBadgeHtml(entry.country.flag) + '</td><td>' + escapeHtml(entry.country.name) + '</td><td class="ldg-num">' + entry.share.toFixed(1) + '%</td><td class="ldg-num">' + Math.round(entry.share / 100 * entry.country.gdp).toLocaleString() + '</td></tr>'; }).join('');
        const headHtml = boardHeadHtml(corporation.icon, corporation.name, '<span class="secondary">' + escapeHtml(corporation.sector + ' · based in ' + plainNameOf(corporation.home)) + '</span>',
            figureHtml('Footprint', '$' + Math.round(corporationFootprint(world, corporation)).toLocaleString() + 'B') + figureHtml('Technologies', corporation.techs.length) + figureHtml('Private army', corporation.privateArmy));
        element.innerHTML = ledgerDetailLayoutHtml(headHtml, '<section class="board-section"><div class="section-label">Its markets</div><table class="ldg-table ldg-compact"><thead><tr><th></th><th>Country</th><th class="ldg-num">Share</th><th class="ldg-num">Worth $B</th></tr></thead><tbody>' + rows + '</tbody></table></section>', ledgerEntryActionsHtml(corporation.id));
    } else {
        const nonStateActor = world.nonStateActors[ledgerDetail.id];
        const rows = listCountries(world).filter(function (country) { return (country.followers[nonStateActor.id] || 0) >= 0.005; })
            .sort(function (first, second) { return second.followers[nonStateActor.id] - first.followers[nonStateActor.id]; })
            .map(function (country) { return barRowHtml(flagBadgeHtml(country.flag), country.name, country.followers[nonStateActor.id]); }).join('');
        const headHtml = boardHeadHtml(nonStateActor.icon, nonStateActor.name, '<span class="secondary">' + escapeHtml(nonStateActor.goal) + '</span>',
            figureHtml('Followers', Math.round(globalFollowers(world, nonStateActor.id)).toLocaleString() + 'M') + figureHtml('Technologies', nonStateActor.techs.length));
        element.innerHTML = ledgerDetailLayoutHtml(headHtml, '<section class="board-section"><div class="section-label">Its followers</div><table class="ldg-table ldg-compact"><thead><tr><th></th><th>Country</th><th class="ldg-num">Followers</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></section>', ledgerEntryActionsHtml(nonStateActor.id));
    }
}

// ═══════════════════════════════════════════
//  THE LOG OF ACTS (in the CHRONICLE)
// ═══════════════════════════════════════════
function actionLogHtml() {
    const kindLabels = { action: 'ACTION', event: 'EVENT', regime: 'REGIME', war: 'WAR', tech: 'TECH', diplomacy: 'DIPLOMACY', ending: 'END', info: 'INFO', milestone: 'MILESTONE', doctrine: 'DOCTRINE', focus: 'FOCUS' };
    const earliestTurn = Math.max(1, world.turn - 5);
    let html = '';
    for (let turn = world.turn; turn >= earliestTurn; turn--) {
        const entries = world.log.filter(function (entry) {
            return entry.turn === turn && (entry.kind !== 'action' || entry.actorId === world.player.id || entry.importance >= 1 || entry.targetId === world.player.id);
        });
        if (!entries.length) continue;
        const firstEntry = entries[0];
        html += '<section class="board-section"><div class="section-label">' + SEASON_NAMES[firstEntry.season || 0] + ' ' + firstEntry.year + '</div><table class="ldg-table ldg-acts"><tbody>';
        html += entries.map(function (entry) {
            const isYours = entry.actorId === world.player.id || entry.targetId === world.player.id;
            return '<tr class="' + (isYours ? 'ldg-you' : '') + '"' + (entry.kind === 'action' && entry.actionId ? termAttributes(actorTypeOf(world, entry.actorId), entry.actionId) : '') + '><td class="label ldg-kind">' + (kindLabels[entry.kind] || entry.kind) + '</td><td>' + escapeHtml(withoutFlags(entry.text.replace(NEWS_TAG_PATTERN, ''))) + (entry.changeLines && entry.changeLines.length ? '<div class="muted">' + escapeHtml(entry.changeLines.join(' · ')) + '</div>' : '') + eventExplanationHtml(entry) + '</td></tr>';
        }).join('');
        html += '</tbody></table></section>';

    }
    return html || '<div class="empty-state">Nothing has happened yet. End a season.</div>';
}

// ═══════════════════════════════════════════
//  GLOBE
// ═══════════════════════════════════════════
// Where each movement began or keeps its seat: [latitude, longitude].
const MOVEMENT_ORIGINS = {
    catholic: [41.90, 12.45],    // the Vatican
    islamic: [21.42, 39.83],     // Mecca
    buddhist: [24.70, 84.99],    // Bodh Gaya
    opensoc: [40.71, -74.01],    // New York
    mars: [25.99, -97.16],       // the launch site in south Texas
    green: [59.33, 18.07],       // Stockholm
    wagner: [59.94, 30.31],      // Saint Petersburg
    alqaeda: [34.0, 70.5],       // the Afghan–Pakistani border
};

// The game opens looking at the player's own ground: the country, the headquarters, or the place a movement comes from.
function focusGlobeOnPlayer() {
    if (!world) return;
    const actorType = playerType();
    if (actorType === 'state') focusGlobeOnCountry(world.player.id);
    else if (actorType === 'corporation') focusGlobeOnCountry(player().home);
    else if (MOVEMENT_ORIGINS[world.player.id]) focusGlobeOn(MOVEMENT_ORIGINS[world.player.id][0], MOVEMENT_ORIGINS[world.player.id][1]);
}

// ── Data views of the globe ──
const IDEOLOGY_VIEW_COLORS = { democracy: [74, 158, 255], authoritarian: [255, 170, 60], totalitarian: [230, 60, 60], alib: [0, 212, 170] };
const BLOC_VIEW_COLORS = { USA: [74, 158, 255], CHN: [230, 60, 60], IND: [255, 170, 60], EU: [240, 215, 90], RUS: [170, 120, 255] };
const SPARE_VIEW_COLORS = [[0, 212, 170], [255, 120, 200], [150, 220, 90], [74, 158, 255], [255, 140, 60], [190, 140, 255], [240, 215, 90], [230, 60, 60], [255, 255, 255], [0, 120, 110], [150, 90, 40], [130, 150, 255]];
const UNALIGNED_VIEW_COLOR = [120, 130, 140];
const EMPTY_GRAIN_COLOR = [38, 44, 54];           // the part of a whole that no component holds
const OTHER_CORPORATIONS_COLOR = [150, 150, 160];
const ADOPTION_GRAIN_COLOR = [0, 200, 255];
const LEGITIMACY_GRAIN_COLOR = [60, 200, 110];
const DISCONTENT_GRAIN_COLOR = [225, 55, 55];
const MACHINE_VIEW_COLORS = { guardian: [235, 235, 245], sovereign: [20, 20, 24], recluse: [110, 120, 135] };
const STATE_OWNED_GRAIN_COLOR = [150, 60, 170];
const SMALL_BUSINESS_GRAIN_COLOR = [96, 122, 78];
// The TREATY view: the two sides of the AI Safety Treaty, and the states between them.
const TREATY_MEMBER_COLOR = [70, 170, 230];
const TREATY_RACER_COLOR = [225, 90, 50];
const TREATY_OUTSIDER_COLOR = [120, 130, 140];
const TREATY_RACER_AI_POLICY = 0.3;   // a state outside the treaty that pushes AI this hard races
const CORPORATIONS_SHOWN_PER_COUNTRY = 5;
const MAP_VIEWS = [
    { id: 'natural', label: 'Earth' },
    { id: 'ideology', label: 'Ideology' },
    { id: 'corporate', label: 'Corporations' },
    { id: 'bloc', label: 'Blocs' },
    { id: 'treaty', label: 'Treaty' },
    { id: 'adoption', label: 'AI adoption' },
    { id: 'legitimacy', label: 'Legitimacy' },
];
let activeMapView = 'natural';

function cssColor(color) { return 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')'; }
// The ordinary EARTH view: a machine state wears its IDEOLOGY colour blended over the colour of the land.
const NATURAL_LAND_COLOR = [36, 44, 34];   // the land of the globe in shadow: a Sovereign state then reads as black
const MACHINE_COLOR_SHARE_ON_LAND = 0.6;
function naturalMachineColorOf(disposition) {
    return MACHINE_VIEW_COLORS[disposition].map(function (channel, channelIndex) {
        return Math.round(MACHINE_COLOR_SHARE_ON_LAND * channel + (1 - MACHINE_COLOR_SHARE_ON_LAND) * NATURAL_LAND_COLOR[channelIndex]);
    });
}
// Corporations that lead at least one national market, the one leading most countries first: only these need a colour.
function leadingCorporationIds() {
    const countriesLed = {};
    for (const country of listCountries(world)) {
        const market = largestCorporationIn(country.id);
        if (market.largest) countriesLed[market.largest.corporation.id] = (countriesLed[market.largest.corporation.id] || 0) + 1;
    }
    return Object.keys(countriesLed).sort(function (first, second) { return countriesLed[second] - countriesLed[first]; });
}
function corporationViewColor(corporationId, leaderIds) {
    return SPARE_VIEW_COLORS[Math.max(0, leaderIds.indexOf(corporationId)) % SPARE_VIEW_COLORS.length];
}
// The leader a country follows: its patron first, otherwise the head of its bloc; a leader follows itself.
function blocLeaderOf(country) {
    if (country.patron) return country.patron;
    if (country.bloc) return country.bloc;
    const leadsSomeone = listCountries(world).some(function (other) { return other.patron === country.id || other.bloc === country.id; });
    return leadsSomeone ? country.id : null;
}
function blocViewColor(leaderId) {
    if (!leaderId) return UNALIGNED_VIEW_COLOR;
    if (BLOC_VIEW_COLORS[leaderId]) return BLOC_VIEW_COLORS[leaderId];
    return SPARE_VIEW_COLORS[Object.keys(world.countries).indexOf(leaderId) % SPARE_VIEW_COLORS.length];
}
function largestCorporationIn(countryId) {
    let largest = null;
    let totalSharePercent = 0;
    for (const corporation of Object.values(world.corporations)) {
        const sharePercent = corporation.bannedIn[countryId] ? 0 : (corporation.shares[countryId] || 0);
        totalSharePercent += sharePercent;
        if (sharePercent > 0 && (!largest || sharePercent > largest.sharePercent)) largest = { corporation: corporation, sharePercent: sharePercent };
    }
    return { largest: largest, totalSharePercent: totalSharePercent };
}

// { components: [{ color: [red, green, blue], share }], text: what the hover label says } for one country in the active view.
// The globe fills the country with grains; the share of grains of a colour is the share of that component.
function mapViewOf(country) {
    if (isMachineRuled(country) && (activeMapView === 'ideology' || activeMapView === 'bloc' || activeMapView === 'treaty' || activeMapView === 'legitimacy')) {
        return { components: [{ color: MACHINE_VIEW_COLORS[country.machineRule.disposition], share: 1 }], text: rulerLabelOf(country) };
    }
    // On the ordinary view a machine state goes dark (or pale, or grey) without being asked: its machine colour over the land.
    if (activeMapView === 'natural') {
        return isMachineRuled(country) ? { components: [{ color: naturalMachineColorOf(country.machineRule.disposition), share: 1 }], text: rulerLabelOf(country) } : { components: [], text: rulerLabelOf(country) };
    }
    if (activeMapView === 'ideology') {
        const components = Object.keys(IDEOLOGY_VIEW_COLORS).map(function (ideology) { return { color: IDEOLOGY_VIEW_COLORS[ideology], share: country.politics[ideology] || 0 }; });
        const text = Object.keys(IDEOLOGY_VIEW_COLORS).map(function (ideology) { return regimeLabel(ideology) + ' ' + percent(country.politics[ideology] || 0); }).join(' · ');
        return { components: components, text: text };
    }
    if (activeMapView === 'corporate') {
        const market = largestCorporationIn(country.id);
        // The economy outside the corporations: state-owned enterprises, and small business for the rest.
        const stateSharePercent = 100 * stateSectorOf(country);
        const smallBusinessSharePercent = Math.max(0, 100 - market.totalSharePercent - stateSharePercent);
        const ownershipText = 'state-owned ' + stateSharePercent.toFixed(0) + '% · small business ' + smallBusinessSharePercent.toFixed(0) + '%';
        if (!market.largest) {
            return { components: [{ color: STATE_OWNED_GRAIN_COLOR, share: stateSharePercent }, { color: SMALL_BUSINESS_GRAIN_COLOR, share: smallBusinessSharePercent }],
                text: 'no corporation present · ' + ownershipText };
        }
        // One grain is one percent of the economy: the largest corporations each in their colour, the smaller ones together, the rest dark.
        const leaderIds = leadingCorporationIds();
        const present = Object.values(world.corporations).map(function (corporation) {
            return { corporation: corporation, sharePercent: corporation.bannedIn[country.id] ? 0 : (corporation.shares[country.id] || 0) };
        }).filter(function (entry) { return entry.sharePercent > 0; }).sort(function (first, second) { return second.sharePercent - first.sharePercent; });
        const scale = Math.max(100, market.totalSharePercent + stateSharePercent);
        const components = present.slice(0, CORPORATIONS_SHOWN_PER_COUNTRY).map(function (entry) {
            return { color: leaderIds.includes(entry.corporation.id) ? corporationViewColor(entry.corporation.id, leaderIds) : OTHER_CORPORATIONS_COLOR, share: entry.sharePercent / scale };
        });
        const smallerSharePercent = present.slice(CORPORATIONS_SHOWN_PER_COUNTRY).reduce(function (sum, entry) { return sum + entry.sharePercent; }, 0);
        if (smallerSharePercent > 0) components.push({ color: OTHER_CORPORATIONS_COLOR, share: smallerSharePercent / scale });
        components.push({ color: STATE_OWNED_GRAIN_COLOR, share: stateSharePercent / scale });
        if (smallBusinessSharePercent > 0) components.push({ color: SMALL_BUSINESS_GRAIN_COLOR, share: smallBusinessSharePercent / scale });
        return { components: components,
            text: market.largest.corporation.name + ' leads with ' + market.largest.sharePercent.toFixed(1) + '% · all corporations ' + market.totalSharePercent.toFixed(1) + '% · ' + ownershipText };
    }
    if (activeMapView === 'bloc') {
        const leaderId = blocLeaderOf(country);
        const isLeader = leaderId === country.id;
        const text = !leaderId ? 'non-aligned' : isLeader ? 'leads its own bloc' : (country.patron ? 'client of ' : 'in the bloc of ') + plainNameOf(leaderId);
        // A client or bloc member shows how far it leans on its leader: dependence as grains of the leader's colour.
        const dependenceShare = !leaderId ? 0 : isLeader ? 1 : Math.max(0.5, Math.min(1, ((country.dependence || {})[leaderId] || 0) / 100));
        const components = leaderId ? [{ color: blocViewColor(leaderId), share: dependenceShare }] : [];
        if (dependenceShare < 1) components.push({ color: UNALIGNED_VIEW_COLOR, share: 1 - dependenceShare });
        return { components: components, text: text + (leaderId && !isLeader ? ' · ' + percent(dependenceShare) + ' of the grains' : '') };
    }
    if (activeMapView === 'treaty') {
        if (isTreatyMember(world, country.id)) return { components: [{ color: TREATY_MEMBER_COLOR, share: 1 }], text: 'member of ' + TREATY_NAME };
        const isRacer = country.aiPolicy > TREATY_RACER_AI_POLICY;
        return { components: [{ color: isRacer ? TREATY_RACER_COLOR : TREATY_OUTSIDER_COLOR, share: 1 }],
            text: (isRacer ? 'outside the treaty, racing' : 'outside the treaty') + ' · AI policy ' + signed(country.aiPolicy, 2) };
    }
    if (activeMapView === 'adoption') {
        return { components: [{ color: ADOPTION_GRAIN_COLOR, share: country.aiAdoption }, { color: EMPTY_GRAIN_COLOR, share: 1 - country.aiAdoption }], text: 'AI adoption ' + percent(country.aiAdoption) };
    }
    if (activeMapView === 'legitimacy') {
        return { components: [{ color: LEGITIMACY_GRAIN_COLOR, share: country.legitimacy / 100 }, { color: DISCONTENT_GRAIN_COLOR, share: 1 - country.legitimacy / 100 }],
            text: 'legitimacy ' + Math.round(country.legitimacy) + ' / 100' };
    }
    return null;
}

function swatchHtml(color, label) {
    return '<span class="map-key"><span class="map-swatch" style="background:' + cssColor(color) + '"></span>' + escapeHtml(label) + '</span>';
}
function mapLegendHtml() {
    if (activeMapView === 'ideology') {
        return Object.keys(IDEOLOGY_VIEW_COLORS).map(function (ideology) { return swatchHtml(IDEOLOGY_VIEW_COLORS[ideology], regimeLabel(ideology)); }).join('')
            + (machineStatesOf(world).length ? Object.keys(MACHINE_VIEW_COLORS).map(function (disposition) { return swatchHtml(MACHINE_VIEW_COLORS[disposition], 'Machine: ' + MACHINE_DISPOSITIONS[disposition].name); }).join('') : '')
            + '<span class="map-note">each grain is a share of the population: count the colours to read a country\'s leanings</span>';
    }
    if (activeMapView === 'corporate') {
        const leaderIds = leadingCorporationIds();
        return leaderIds.map(function (corporationId) { return swatchHtml(corporationViewColor(corporationId, leaderIds), world.corporations[corporationId].name); }).join('')
            + swatchHtml(OTHER_CORPORATIONS_COLOR, 'Smaller corporations') + swatchHtml(STATE_OWNED_GRAIN_COLOR, 'State-owned') + swatchHtml(SMALL_BUSINESS_GRAIN_COLOR, 'Small business')
            + '<span class="map-note">each grain is a share of the national economy, coloured by who holds it</span>';
    }
    if (activeMapView === 'bloc') {
        const leaderIds = [];
        for (const country of listCountries(world)) { const leaderId = blocLeaderOf(country); if (leaderId && !leaderIds.includes(leaderId)) leaderIds.push(leaderId); }
        return leaderIds.map(function (leaderId) { return swatchHtml(blocViewColor(leaderId), plainNameOf(leaderId)); }).join('') + swatchHtml(UNALIGNED_VIEW_COLOR, 'Non-aligned')
            + '<span class="map-note">A bloc is a camp led by a great power. Its members do not fight or sanction one another; the leader defends a member that is attacked and calls its members into its world war; members get the leader\'s AI. '
            + 'A country joins a bloc when a great power courts it (foreign aid), beats it in a war, or when its new rulers like that power best. A member shows grains of its leader\'s colour by how far it depends on it.</span>';
    }
    if (activeMapView === 'treaty') {
        const memberStateCount = listCountries(world).filter(function (country) { return isTreatyMember(world, country.id) && !isMachineRuled(country); }).length;
        return swatchHtml(TREATY_MEMBER_COLOR, 'Member') + swatchHtml(TREATY_RACER_COLOR, 'Racing (AI policy above +' + TREATY_RACER_AI_POLICY.toFixed(1) + ')') + swatchHtml(TREATY_OUTSIDER_COLOR, 'Outside')
            + '<span class="map-note">The AI Safety Treaty bans the machine that improves itself, self-replicating agents and engineered plagues to its members. '
            + (memberStateCount === 1 ? '1 state is a member' : memberStateCount + ' states are members') + '; with their laboratories they hold ' + percent(treatyLevelOf(world)) + ' of the world\'s AI. '
            + 'A state signs only with a careful AI policy, little AI in its economy and a people that stands for democracy; its laboratories sign with it.</span>';
    }
    if (activeMapView === 'adoption') {
        return swatchHtml(ADOPTION_GRAIN_COLOR, 'Run with AI') + swatchHtml(EMPTY_GRAIN_COLOR, 'Not yet') + '<span class="map-note">each grain is a share of the national economy</span>';
    }
    if (activeMapView === 'legitimacy') {
        return swatchHtml(LEGITIMACY_GRAIN_COLOR, 'Accepts the government') + swatchHtml(DISCONTENT_GRAIN_COLOR, 'Does not') + '<span class="map-note">each grain is a share of the people</span>';
    }
    if (activeMapView === 'natural' && machineStatesOf(world).length) {
        return Object.keys(MACHINE_VIEW_COLORS).map(function (disposition) { return swatchHtml(naturalMachineColorOf(disposition), 'Machine: ' + MACHINE_DISPOSITIONS[disposition].name); }).join('');
    }
    return '';
}

function syncMapView() {
    const container = document.getElementById('map-views');
    if (!world) { container.innerHTML = ''; setCountryViewComponents(null); return; }
    // The ordinary view draws only the machine states; the other views draw every country.
    let componentsByCountryCode = null;
    if (activeMapView !== 'natural' || machineStatesOf(world).length) {
        componentsByCountryCode = {};
        for (const country of listCountries(world)) componentsByCountryCode[country.id] = mapViewOf(country).components;
    }
    setCountryViewComponents(componentsByCountryCode);
    const legendHtml = mapLegendHtml();
    container.innerHTML = (legendHtml ? '<div id="map-legend">' + legendHtml + '</div>' : '')
        + '<div id="map-view-buttons" class="surface">' + MAP_VIEWS.map(function (view) {
            return '<button class="map-view-btn' + (view.id === activeMapView ? ' on' : '') + '" id="map-view-' + view.id + '" onclick="setMapView(\'' + view.id + '\')">' + view.label + '</button>';
        }).join('') + '</div>';
}
window.setMapView = function (viewId) { activeMapView = viewId; playSound('select'); syncMapView(); guideEvent('mapView', viewId); };

// ── Headlines: the few events that change the shape of the world take over the screen for a moment ──
const HEADLINE_SECONDS = 6;
let headlineWorld = null;
let headlineLogCount = 0;
let headlineQueue = [];
let headlineTimer = null;

const NEWS_KIND_TITLES = { regime: 'REGIME CHANGE', war: 'WAR', diplomacy: 'THE ORDER SHIFTS', event: 'WORLD EVENT', machine: 'THE MACHINES', turning: 'A TURNING POINT', ending: 'THE END', stage: 'THE WORLD BECOMES', civil_war: 'CIVIL WAR', catastrophe: 'CATASTROPHE' };
function headlineOf(entry) {
    const separatorIndex = entry.text.indexOf(':');
    const prefix = separatorIndex > 0 ? entry.text.slice(0, separatorIndex) : '';
    const hasTitlePrefix = prefix && prefix === prefix.toUpperCase() && prefix.length <= 24;
    const target = entry.targetId && world.countries[entry.targetId] ? world.countries[entry.targetId] : null;
    return {
        hasTitlePrefix: Boolean(hasTitlePrefix),
        title: hasTitlePrefix ? prefix : (NEWS_KIND_TITLES[entry.kind] || 'NEWS'),
        text: hasTitlePrefix ? entry.text.slice(separatorIndex + 1).trim() : entry.text,
        flag: target ? target.flag : '',
        tone: touchesPlayer(entry) ? 'mine' : '',
        kind: entry.kind,
        date: seasonLabel(world),
    };
}
// Only what reshapes the world: wars, the fall or capture of a great power, a bloc dissolving, or anything of that weight done by or to the player.
function isHeadlineWorthy(entry) {
    if (entry.importance < 3 || entry.kind === 'ending' || entry.kind === 'action' || entry.kind === 'tech') return false;
    if (entry.kind === 'war' || entry.kind === 'machine' || entry.kind === 'turning' || entry.kind === 'catastrophe' || touchesPlayer(entry)) return true;
    if (entry.text.indexOf('BLOC COLLAPSE') === 0 || entry.text.indexOf('THE WALL COMES DOWN') === 0) return true;
    const target = world.countries[entry.targetId];
    const actor = world.countries[entry.actorId];
    return Boolean((target && target.type === 'major') || (actor && actor.type === 'major'));
}
function showNextHeadline() {
    const element = document.getElementById('headline');
    clearTimeout(headlineTimer);
    const headline = headlineQueue.shift();
    if (!headline) { element.className = 'off'; return; }
    element.innerHTML = '<div class="headline-band"><div class="headline-date">' + escapeHtml(headline.date.toUpperCase()) + (headline.tone === 'mine' ? ' · <span>THIS CONCERNS YOU</span>' : '') + '</div>'
        + '<div class="headline-title">' + escapeHtml(headline.title) + '</div>'
        + '<div class="headline-text">' + escapeHtml(sentenceOf(plainTextOf(headline.text))) + '</div>'
        + '<div class="headline-hint">' + (headlineQueue.length ? '<span>' + headlineQueue.length + ' more</span> · ' : '') + '<span>click to continue</span></div></div>';
    element.className = 'kind-' + headline.kind + ' ' + headline.tone;
    void element.offsetWidth;   // restart the entry animation for the next headline
    element.classList.add('on');
    // A machine taking a state is a bell answered a tritone away; of the alarms, one at most is heard in a season.
    if (headline.kind === 'war') playSound('war');
    else if (headline.kind === 'regime') playSound('regime');
    else if (headline.kind === 'machine') playSound('machine');
    else if (!hasAlarmSoundedThisSeason) { hasAlarmSoundedThisSeason = true; playSound('alarm'); }
    headlineTimer = setTimeout(showNextHeadline, HEADLINE_SECONDS * 1000);
}
window.dismissHeadline = function () { showNextHeadline(); };
let hasAlarmSoundedThisSeason = false;
function showNewHeadlines() {
    if (!world) return;
    if (headlineWorld !== world) { headlineWorld = world; headlineLogCount = world.log.length; return; }
    // A moment already shown on a page of its own this season is not told again in a banner.
    const fresh = world.log.slice(headlineLogCount).filter(isHeadlineWorthy).filter(function (entry) { return !shownMomentEntries.includes(entry); });
    headlineLogCount = world.log.length;
    hasAlarmSoundedThisSeason = false;
    if (!fresh.length) return;
    const wasIdle = !headlineQueue.length && document.getElementById('headline').classList.contains('off');
    headlineQueue = headlineQueue.concat(fresh.slice(0, 4).map(headlineOf));
    if (wasIdle) showNextHeadline();
}

function syncWarArcs() {
    if (!world) return;
    if (headlineWorld !== world) showNewHeadlines();
    syncMapView();
    drawWarArcs();
}
// The wars and civil wars on the globe (globe.js): fronts for the missiles, fleets and sparks; backers for the supply.
function drawWarArcs() {
    const wars = world.wars.map(function (war) {
        return {
            attacker: war.attacker, defender: war.defender,
            attackerName: translateText(plainNameOf(war.attacker)).toUpperCase(), defenderName: translateText(plainNameOf(war.defender)).toUpperCase(),
            atkMorale: Math.round(war.attackerMorale), defMorale: Math.round(war.defenderMorale), fronts: war.fronts,
        };
    });
    const civilWars = ensureCivilWars(world).map(function (civilWar) {
        const backers = [];
        for (const side of ['government', 'rebels']) {
            for (const actorId of Object.keys(civilWar.backers[side])) {
                if (civilWar.backers[side][actorId].untilTurn < world.turn) continue;
                // A company's supply comes from its home country.
                const fromId = world.countries[actorId] ? actorId : world.corporations[actorId] ? world.corporations[actorId].home : null;
                if (fromId) backers.push({ fromId: fromId, isMachineSide: isMachineSide(civilWar, side) });
            }
        }
        const isMachineWar = civilWar.kind === 'machines' || civilWar.kind === 'uprising' || civilWar.kind === 'schism';
        return { countryId: civilWar.countryId, rebelControl: civilWar.rebelControl, isMachineWar: isMachineWar, backers: backers,
            label: translateText(civilWar.rebel.name).toUpperCase() + ' ' + Math.round(civilWar.rebelControl) + '%' };
    });
    updateWarArcs(wars, civilWars);
}

// ── Test console (the ~ key): read and change anything in the running world ──
const CHEAT_HELP = [
    'Any JavaScript works. Names you can use:',
    '  world, me (your actor), countries, corporations, movements, globals',
    '  countries.CHN.legitimacy = 20        globals.aiRisk = 80        me.powerPoints = 999',
    'Shortcuts:',
    '  pp(500)            set your power points',
    '  tech("fusion_pilot")   give yourself a technology;   alltech()   every technology',
    '  turns(8)           play eight seasons without the reports',
    '  agi(90)  risk(30)  tension(60)     world AGI progress, AI risk, global tension',
    '  influence("USA", 60)   your corporation\'s influence in a country (60 = captured)',
    '  followers("IND", 0.3)  your movement\'s share of a country',
    '  rivals()           your rivals and how far each has come',
    '  machine("JPN", "sovereign")   put a state under machine rule (guardian, sovereign or recluse)',
    '  war("CHN", "TWN")   start a war',
    '  win()  lose()      end the game now',
    '  clear()            empty this console        Esc or ~ closes it',
];
let cheatHistory = [];
let cheatHistoryIndex = 0;

function cheatPrint(text, lineClass) {
    const log = document.getElementById('cheat-log');
    const line = document.createElement('div');
    line.className = 'cheat-out ' + (lineClass || '');
    line.textContent = text;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
}
function cheatText(value) {
    if (value === undefined) return 'done';
    if (typeof value === 'string') return value;
    let text;
    try { text = JSON.stringify(value, function (propertyName, inner) { return typeof inner === 'number' ? Math.round(inner * 1000) / 1000 : inner; }); } catch (error) { text = String(value); }
    return text === undefined ? String(value) : text.length > 900 ? text.slice(0, 900) + ' …' : text;
}
function cheatHelpers() {
    const actor = world ? player() : null;
    return {
        world: world, me: actor,
        countries: world ? world.countries : {}, corporations: world ? world.corporations : {}, movements: world ? world.nonStateActors : {}, globals: world ? world.globals : {},
        help: function () { return CHEAT_HELP.join('\n'); },
        clear: function () { document.getElementById('cheat-log').innerHTML = ''; return ''; },
        pp: function (amount) { actor.powerPoints = amount; return 'power points ' + amount; },
        tech: function (techId) {
            if (!TECH_BY_ID[techId]) return 'no such technology: ' + techId;
            if (!actor.techs.includes(techId)) { actor.techs.push(techId); tcCompleteResearch(techId); }
            return 'you hold ' + TECH_BY_ID[techId].name;
        },
        alltech: function () { for (const techId of Object.keys(TECH_BY_ID)) if (!actor.techs.includes(techId)) actor.techs.push(techId); return 'you hold ' + actor.techs.length + ' technologies'; },
        turns: function (seasonCount) {
            for (let season = 0; season < seasonCount && world.status === 'running'; season++) { window.endTurn(); window.hideSpeechBox(); skipMomentPages(); window.closeReport(); headlineQueue = []; showNextHeadline(); }
            return 'now ' + seasonLabel(world);
        },
        agi: function (level) { world.globals.agiProgress = level; return 'AGI progress ' + level; },
        risk: function (level) { world.globals.aiRisk = level; return 'AI risk ' + level; },
        tension: function (level) { world.globals.globalTension = level; return 'global tension ' + level; },
        influence: function (countryId, level) { actor.influence = actor.influence || {}; actor.influence[countryId] = level; return 'influence in ' + countryId + ' ' + level; },
        followers: function (countryId, share) { world.countries[countryId].followers[world.player.id] = share; return 'followers in ' + countryId + ' ' + share; },
        machine: function (countryId, disposition) { establishMachineRule(world, countryId, disposition ? { disposition: disposition, name: 'Test' } : null, 'is handed to the machines by the console'); return countryId + ' is under machine rule'; },
        war: function (attackerId, defenderId) { startWar(world, attackerId, defenderId); return 'war: ' + attackerId + ' attacks ' + defenderId; },
        rivals: function () { return rivalsOf(world, world.player.id).map(function (rivalId) { return displayName(world, rivalId); }).join('\n') || 'no rivals'; },
        win: function () { world.status = 'ended'; world.endReason = 'victory'; showEnding(); return 'victory'; },
        lose: function () { world.status = 'ended'; world.endReason = 'dispersed'; showEnding(); return 'defeat'; },
    };
}
function runCheat(source) {
    cheatPrint('> ' + source, 'cheat-in');
    const helpers = cheatHelpers();
    const names = Object.keys(helpers);
    const values = names.map(function (name) { return helpers[name]; });
    let result;
    try {
        let compiled;
        try { compiled = new Function(names.join(','), '"use strict"; return (' + source + ');'); }
        catch (syntaxError) { compiled = new Function(names.join(','), '"use strict"; ' + source); }
        result = compiled.apply(null, values);
        cheatPrint(cheatText(result), 'cheat-ok');
    } catch (error) {
        cheatPrint(String(error), 'cheat-bad');
    }
    if (world) { syncWarArcs(); refreshAll(); }
}
window.toggleConsole = function () {
    const element = document.getElementById('cheat-console');
    const isOpening = element.classList.contains('off');
    element.classList.toggle('off', !isOpening);
    if (isOpening) {
        if (!document.getElementById('cheat-log').childElementCount) cheatPrint('Test console. Type help() and press Enter.', 'cheat-ok');
        document.getElementById('cheat-input').focus();
    }
};
document.getElementById('cheat-input').addEventListener('keydown', function (keyboardEvent) {
    const input = keyboardEvent.target;
    keyboardEvent.stopPropagation();
    if (keyboardEvent.code === 'Backquote' || keyboardEvent.key === 'Escape') { keyboardEvent.preventDefault(); window.toggleConsole(); return; }
    if (keyboardEvent.key === 'Enter' && input.value.trim()) {
        cheatHistory.push(input.value);
        cheatHistoryIndex = cheatHistory.length;
        runCheat(input.value.trim());
        input.value = '';
    } else if (keyboardEvent.key === 'ArrowUp' && cheatHistoryIndex > 0) {
        cheatHistoryIndex -= 1; input.value = cheatHistory[cheatHistoryIndex];
    } else if (keyboardEvent.key === 'ArrowDown' && cheatHistoryIndex < cheatHistory.length) {
        cheatHistoryIndex += 1; input.value = cheatHistory[cheatHistoryIndex] || '';
    }
});

window.addEventListener('keydown', function (keyboardEvent) {
    const isTyping = keyboardEvent.target && (keyboardEvent.target.tagName === 'INPUT' || keyboardEvent.target.tagName === 'TEXTAREA');
    if (keyboardEvent.code === 'Backquote' && !isTyping) { keyboardEvent.preventDefault(); window.toggleConsole(); return; }
    // Esc closes the open card of a focus first, and only then the board.
    if (keyboardEvent.key === 'Escape' && activeTab === 'strategy' && window.focusCloseCard()) return;
    if (keyboardEvent.key === 'Escape') { if (isSpeechBoxOpen()) window.hideSpeechBox(); else stopSpeech(); if (activeTab !== 'earth') showTab('earth'); }
});

initGlobe({
    onReady: function () { showScreen('intro'); typeStory(); },
    onClick: function (countryId, rawName) {
        if (countryId || rawName) onCountryClick(countryId, rawName);
        else window.closeCountryPanel();
    },
    isInteractive: function () { return hasPlayer(); },
    isTechOpen: function () { return activeTab !== 'earth'; },
    getCountryLabel: function (countryId, fallback) {
        if (!countryId) return fallback || '?';
        const country = world ? world.countries[countryId] : gameData.countries.find(function (candidate) { return candidate.id === countryId; });
        if (!country) return fallback || '?';
        const viewText = world && activeMapView !== 'natural' ? mapViewOf(country).text : world ? rulerLabelOf(country) : regimeLabel(country.regime);
        return country.name + ' · ' + viewText;

    },
    resolveCountry: resolveGeoName,
});
