// The guide: every new game opens with it, whatever the role. One thing is shown at a time, and the rest of the
// screen appears as it is learned. The player can dismiss it on any card.
// The state of the guide lives in world.guide, so a saved game comes back at the same lesson.
//   world.guide = { tourStepId, lessonsOpened, pendingLessonNumber, finished }
import { ACTIONS, actorTypeOf, getActor, listAvailableActions, causeOfPlayer } from './engine/index.js';

// ── What the guide can keep off the screen. Each feature is switched on by one tour step or one lesson. ──
// 'cause': the cause line on the globe (main.js asks guideHides('cause')); it comes with the step that opens the cause page.
const ALL_FEATURES = ['objective', 'actions', 'endSeason', 'log', 'reportButton', 'tech', 'focus', 'cause', 'layers', 'inspect', 'tabs', 'decisions',
    'milestones', 'race', 'machines', 'fullStatistics', 'wars'];

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function numberWordOf(count) { return NUMBER_WORDS[count] || String(count); }

// The few actions each kind of player starts with. They are the cheap ones.
// A government has three at home and three abroad; a corporation and a movement act inside countries only.
const STARTER_ACTION_IDS = {
    state: ['raise_welfare', 'open_internet', 'accelerate_ai', 'foreign_aid', 'soft_power_campaign', 'sanctions'],
    corporation: ['expand_market', 'media_campaign', 'build_datacenter'],
    nsa: ['recruit', 'charity', 'media_outreach'],
};

// ── The steps of the tour. A step ends with NEXT, or when the player does the thing it asks for. ──
// The first technology is chosen before the first season ends, so that the first project is the player's own choice.
// targets: the parts of the screen the ring is drawn around (the first that is on screen; two or more are ringed together).
// clickTargets: what the player is asked to click (the first selector that is on screen; all its matches are marked together).
// resumeAt: where a loaded game takes the tour up, for a step that needs a window which is no longer open.
// returnsOn: what sends the tour back one step. stepWhenPoor: where NEXT leads when no action can be paid for yet.
// actionPanel: the panel whose actions the step asks for; when none of them can be paid for there, the card says so and offers NEXT.
// entersWith: what the guide opens when the step begins (and again when a saved game takes the tour up there).
// afterwards: what the game does when the step is done, by the player's act or by NEXT.
// ringsTogether: the targets are ringed as one box. keepsClear: what the card must not cover, besides the ring and the pointer.
// labelSide: where the CLICK HERE label sits, so that it covers no text of the thing to click ('above' unless said).
const STEP_WELCOME = { id: 'welcome', place: 'middle', reveals: [],
    title: 'The guide',
    text: function (context) {
        const roleLine = context.actorType === 'corporation' ? 'You run <b>' + context.playerName + '</b>.' : 'You lead <b>' + context.playerName + '</b>.';
        return roleLine + ' One turn is one season of the year.<br><br>This guide shows one thing at a time. The rest of the screen appears as you learn it.<br><br>If you know the game, press <b>DISMISS THE GUIDE</b> and everything is on screen at once.';
    } };
const STEP_OBJECTIVE = { id: 'objective', reveals: ['objective'], targets: ['#status-block'],
    title: 'Where the world stands',
    text: function () { return 'There is nothing to win. The world passes through <b>three ages</b> and many stages. It ends only when every great power keeps one treaty that holds AI down (The Last Day of AIs), or when humanity is destroyed. Top left: the date, the age, and <b>how the world stands</b>. Rest the pointer on a gauge to read its number. You are free to push the world wherever you want.'; } };
const STEP_POWER = { id: 'power', reveals: [], targets: ['#hud-pp'],
    title: 'Power points',
    text: function () { return 'Everything you do costs <b>power points</b>. You receive more every season; the small number shows how many.'; } };
const STEP_RESULT = { id: 'result', reveals: [], targets: ['#toasts', '#hud-pp'], keepsClear: ['#toasts', '#hud-pp'], resumeAt: 'openTechnology',
    title: 'What it changed',
    text: function () { return 'The card in the middle lists what moved: <b>green is good for you, red is bad</b>. Your power points went down by the price.<br><br>Most actions work slowly. Their full effect comes over the following seasons.'; } };
const STEP_OPEN_TECHNOLOGY = { id: 'openTechnology', reveals: ['tech'], targets: ['#tb-tech'], clickTargets: ['#tb-tech'], waitsFor: 'techOpened',
    title: 'Technology',
    text: function (context) { return context.actorType === 'state' ? 'Your laboratories work on <b>one technology at a time</b>. Open the tech tree to choose it.' : 'Your people work on <b>one technology at a time</b>. Open the tech tree to choose it.'; },
    waitText: 'Click TECHNOLOGY at the top right.' };
const STEP_RESEARCH = { id: 'research', reveals: [], targets: ['#tc-detail .tc-node-card', '#tc-status'], clickTargets: ['.tc-nc-research', '#tc-status .tc-chip'], keepsClear: ['#tc-status', '#tc-detail'], labelSide: 'left', waitsFor: 'research', resumeAt: 'openTechnology', returnsOn: 'earthOpened',
    title: 'Learn one technology',
    text: function () { return 'Each box is a technology. Boxes that <b>glow green</b> can be researched now. The ones you have are dim, with a ✓; the dark ones need an earlier technology first.<br><br>Point at a box to read its card. <b>Click a glowing box</b> (or a name in the top bar) to keep its card open, then press <b>BEGIN RESEARCH</b> on the card.'; },
    waitText: 'Click a glowing box, then press BEGIN RESEARCH on its card.', helpLabel: 'Show me the cheapest', help: 'showAvailableTechnology' };
const STEP_BACK_TO_EARTH = { id: 'backToEarth', reveals: [], targets: ['#status-research'], clickTargets: ['#tb-earth'], waitsFor: 'earthOpened', resumeAt: 'endSeason',
    title: 'Research is running',
    text: function () { return 'The block at the top left now shows your project and how many seasons it needs. Research moves when a season ends. When the project is finished you will be told; the next one may be begun for you at once. You can change it on TECHNOLOGY whenever you like.'; },
    waitText: 'Click EARTH at the top right to go back.' };
// Only for a player who has a focus tree (see engine/focusTrees.js).
const STEP_CHOOSE_FOCUS = { id: 'chooseFocus', onlyWithFocusTree: true, reveals: ['focus'], targets: ['#focus-body .focus-popover', '#focus-body .focus-tree-panel.course', '#tb-strategy'], clickTargets: ['#focus-begin:not([disabled])', '#focus-body .focus-tree.course .focus-node.available', '#focus-body .focus-node.available', '#tb-strategy'], keepsClear: ['#focus-body .focus-popover', '#focus-body .focus-node.available', '#focus-body .focus-node.current', '#focus-body .focus-node.done'], labelSide: 'below', waitsFor: 'focusStarted',
    title: 'Your own problems',
    text: function (context) { return '<b>' + context.playerName + '</b> has problems no one else has. Each box is a course of a few seasons that leaves something lasting; <b>boxes joined by ✕ close each other for good</b>. Beside it, <b>AI POLICY</b>: what you do about the machines. <b>One focus runs at a time, from either tree</b>: each time one ends, you choose between the two.'; },
    waitText: 'Open STRATEGY at the top right, click a box with a white border in YOUR COURSE, press BEGIN on its card.' };
// The game is open: the cause is the player's own, and the guide shows where it is chosen. Nothing has to be chosen.
const STEP_CHOOSE_CAUSE = { id: 'chooseCause', reveals: ['cause'], targets: ['#strategy-body .cause-list', '#strategy-body .aims-column:nth-child(2) .dom-section-title', '#strategy-body .aims-column:nth-child(2) .aims-note'], ringsTogether: true,
    keepsClear: ['#strategy-body .aims-column:first-child'], entersWith: 'openCausePage', afterwards: 'showEarth',
    title: 'Your cause',
    text: function (context) {
        const chosenText = context.causeName ? '<br><br>Your cause is now <b>' + context.causeName + '</b>. Every season report says how the world stands for it.' : '';
        return 'No role binds you. On this page you declare what you work for: <b>pick one, or leave it: the game is open</b>.<br><br>Open a cause in the list. <b>WHAT SERVES IT</b>, beside it, names the actions and the answers of your AI policy tree that work for it in your role. It costs nothing, you can change it at any time, and at the end the world is read against it.' + chosenText;
    } };
const STEP_END_SEASON = { id: 'endSeason', reveals: ['endSeason'], targets: ['#btn-end-season'], clickTargets: ['#btn-end-season'], keepsClear: ['#navigation'], waitsFor: 'endTurn',
    title: 'End the season',
    text: function () { return 'Nothing else moves until you end the season. Then every other power on Earth takes its turn, and three months pass.'; },
    waitText: 'Press END SEASON.' };
const STEP_REPORT = { id: 'report', reveals: ['log', 'reportButton', 'decisions'], targets: ['#report'], clickTargets: ['#btn-report-continue'], appearsWith: '#report', waitsFor: 'reportClosed', resumeAt: 'layers',
    title: 'The season report',
    text: function () { return 'After every season: the main event, <b>what changed for you</b>, and the power points you received. You do not need to read every line.<br><br>Often the world puts a <b>decision</b> to you. It comes in a box of its own after the report: pick an answer, or leave it and the one marked IF YOU DO NOT ANSWER is taken.<br><br>The latest news stays at the bottom left, under THIS SEASON.'; },
    waitText: 'Press CONTINUE in the report.' };
const STEP_LAYERS = { id: 'layers', reveals: ['layers'], targets: ['#map-view-buttons'], clickTargets: ['#map-view-ideology'], keepsClear: ['#map-legend', '#turn-block'], waitsFor: 'mapView',
    title: 'Read the world: the map tags',
    text: function () { return 'These tags change what the globe shows: who rules, which company leads, who stands with whom.'; },
    waitText: 'Click IDEOLOGY.' };
const STEP_TABS = { id: 'tabs', reveals: ['tabs'], targets: ['#tb-strategy', '#tb-chronicle'],
    title: 'The tabs at the top right',
    text: function (context) { return '<b>EARTH</b>: the world, and what you do to other countries. <b>STRATEGY</b>: your course. <b>DOMESTIC</b>: ' + (context.actorType === 'state' ? 'your own country' : 'your own organisation') + ', and what you do at home. <b>TECHNOLOGY</b>: research, and your moves on AI (its pace at home, the AI Safety Treaty), in the bar under the tree. <b>LEDGER</b>: every power in one table. <b>CHRONICLE</b>: the history so far, and every act of the last seasons.'; } };
const STEP_ON_YOUR_OWN = { id: 'onYourOwn', place: 'middle', reveals: [],
    title: 'You know the basics',
    text: function (context) { return 'Act, end the season, read what changed, keep a technology in research.<br><br>' + actionCountTextOf(context.actorType) + ' <b>Each season adds a small group of new ones</b>, with a short explanation.'; },
    nextLabel: 'Start playing' };

// How many actions the player has now, counted as the screen shows them: at home in the panel on the left, and on other countries.
function actionCountTextOf(actorType) {
    const world = worldNow();
    const homeActionIds = new Set();
    const abroadActionIds = new Set();
    for (const option of listAvailableActions(world, world.player.id)) {
        if (!guideAllowsAction(option.action.id)) continue;
        if (option.action.targets === 'self') homeActionIds.add(option.action.id); else abroadActionIds.add(option.action.id);
    }
    const homeCount = homeActionIds.size;
    const abroadCount = abroadActionIds.size;
    const totalCount = homeCount + abroadCount;
    const actionWord = totalCount === 1 ? ' action' : ' actions';
    if (!homeCount) return 'You have ' + numberWordOf(totalCount) + actionWord + ' now, all of them used inside countries: click a country to see them.';
    if (!abroadCount) return 'You have ' + numberWordOf(totalCount) + actionWord + ' now, all of them in the panel of your own actions.';
    const homeName = actorType === 'state' ? 'at home' : 'for yourself';
    return 'You have ' + numberWordOf(totalCount) + actionWord + ' now: ' + numberWordOf(homeCount) + ' ' + homeName + ', in the panel of your own actions, and '
        + numberWordOf(abroadCount) + ' that you use on another country, in its panel.';
}

// A government acts at home first, and meets the globe after its first season.
const STATE_TOUR_STEPS = [
    STEP_WELCOME, STEP_OBJECTIVE, STEP_POWER,
    { id: 'firstAction', place: 'below', reveals: ['actions'], targets: ['#panel-self'], clickTargets: ['#panel-self .act-btn:not(.cant)'], labelSide: 'left', waitsFor: 'action', stepWhenPoor: 'openTechnology',
        title: 'Take one action',
        text: function () { return 'These are three things your government can do. <b>Rest the pointer on one</b> to see exactly what it would change. Then <b>click it</b>.'; },
        waitText: 'Click one of the three actions.' },
    STEP_RESULT, STEP_OPEN_TECHNOLOGY, STEP_RESEARCH, STEP_BACK_TO_EARTH, STEP_CHOOSE_FOCUS, STEP_CHOOSE_CAUSE, STEP_END_SEASON, STEP_REPORT, STEP_LAYERS,
    { id: 'inspect', reveals: ['inspect'], targets: ['#map-legend'], waitsFor: 'foreignCountry',
        title: 'Inspect a country',
        text: function () { return 'The legend says what the colours mean. <b>Move the pointer over a country</b> to read it in this layer. Drag the globe to turn it.<br><br>Then <b>click a country other than your own</b>.'; },
        waitText: 'Click another country on the globe.' },
    // After an action the panel may close; the card then waits in the corner, away from the globe.
    { id: 'foreignActions', place: 'corner', reveals: [], targets: ['#panel-country'], resumeAt: 'inspect',
        title: 'Act on a country',
        text: function () { return 'Top: the facts about this country. Below: <b>what you can do to it</b>. Rest the pointer on an action to see the price, the chance of success and the effect.<br><br>Try one if you like. Press NEXT when you have seen enough.'; } },
    STEP_TABS, STEP_ON_YOUR_OWN,
];

// A corporation or a movement has no country of its own: everything it does, it does inside a country, so the globe comes first.
const ORGANISATION_TOUR_STEPS = [
    STEP_WELCOME, STEP_OBJECTIVE, STEP_POWER,
    { id: 'pickCountry', place: 'corner', reveals: ['actions', 'inspect'], targets: [], waitsFor: 'foreignCountry',
        title: 'Choose a country',
        text: function (context) {
            return (context.actorType === 'corporation' ? 'A corporation has no territory. It works <b>inside countries</b>: their markets, their governments, their public.'
                : 'A movement has no territory. It works <b>inside countries</b>: among their people, and on their governments.')
                + '<br><br>Drag the globe to turn it. <b>Click a country</b> to see it and what you can do there.';
        },
        waitText: 'Click a country on the globe.' },
    { id: 'firstAction', reveals: [], targets: ['#panel-country'], clickTargets: ['#panel-country .act-btn:not(.cant)'], actionPanel: '#panel-country', waitsFor: 'action', resumeAt: 'pickCountry', returnsOn: 'countryClosed', stepWhenPoor: 'openTechnology',
        title: 'Take one action',
        text: function () { return 'Top: the facts about this country. Below: <b>what you can do here</b>. Rest the pointer on an action to see the price, the chance of success and what it would change. Then <b>click it</b>.<br><br>A grey action is one you cannot pay for yet.'; },
        waitText: 'Click one of the actions.' },
    STEP_RESULT, STEP_OPEN_TECHNOLOGY, STEP_RESEARCH, STEP_BACK_TO_EARTH, STEP_CHOOSE_FOCUS, STEP_CHOOSE_CAUSE, STEP_END_SEASON, STEP_REPORT,
    Object.assign({}, STEP_LAYERS, { text: function () { return 'These tags change what the globe shows: who rules, which company leads, who stands with whom. Move the pointer over a country to read it in that layer; the legend says what the colours mean.'; } }),
    STEP_TABS, STEP_ON_YOUR_OWN,
];

// ── The lessons after the tour: one group of actions a season, each with one idea. ──
const STATE_LESSONS = [
    { title: 'Building the country', reveals: ['milestones'],
        text: 'Roads, schools and laboratories pay back slowly but for good. Automation brings growth and takes jobs; retraining helps the people it hits. Unemployment feeds unrest, and unrest eats your legitimacy.', hasMilestoneNote: true,
        actionIds: ['invest_infrastructure', 'invest_education', 'fund_research', 'automate_economy', 'retraining_program', 'cut_welfare'] },
    { title: 'Information and order', reveals: ['race'],
        text: 'How much your people may see and say. Openness helps the economy and your standing abroad; control keeps a shaky government in place, at a price.<br><br>Also new on STRATEGY: <b>the forks</b>, the seven questions at which the world turns, with the way each leans now, and how the world would end today.',
        actionIds: ['restrict_internet', 'expand_surveillance', 'reduce_surveillance', 'preserve_culture', 'national_address', 'propaganda', 'crackdown'] },
    { title: 'The machines', reveals: ['machines'],
        text: 'How fast your country takes up artificial intelligence, and how tightly it is held. Speed brings wealth and risk together.<br><br>Also new, top left: <b>Road to the Threshold</b> and <b>Machine danger</b>. Late in the game a state can pass to machine rule.<br><br><b>The AI Safety Treaty</b> divides the world: its members give up the most dangerous machines and may not race; the laissez-faire builders and the autocracies stay out and race. Signing is hard: it needs a careful AI policy, little AI in your economy and a people that stands for democracy. The <b>Treaty</b> map view shows both sides.',
        actionIds: ['restrict_ai', 'restore_control', 'ai_safety_treaty', 'sabotage_machine'] },
    { title: 'Friends and leverage abroad', reveals: ['fullStatistics'],
        text: 'Click a country to use these. Pacts and support win allies; export controls and spies weaken rivals without a war.<br><br>The country panel now shows all its figures. Rest the pointer on a name you do not know to have it explained.',
        actionIds: ['security_pact', 'support_dissidents', 'export_controls', 'espionage'] },
    { title: 'Pressure and force', reveals: ['wars'],
        text: 'The hard end of statecraft: covert attacks, an army, and war itself. Every one of them can fail, and wars are long and costly. Check the chance of success before you pay.<br><br>The wars of the world are now listed at the top of the globe.',
        actionIds: ['build_military', 'information_warfare', 'cyber_attack', 'sponsor_coup', 'color_revolution', 'declare_war', 'war_of_liberation', 'war_embargo', 'lend_lease', 'direct_support', 'sue_for_peace', 'nuclear_strike'] },
    { title: 'Everything else', reveals: [], opensEverything: true,
        text: 'The rest is open now: the actions of your doctrine, the politics of your own regime, and what you can do about the corporations and movements inside your borders.<br><br>That was the guide. The whole game is on screen.' },
];

const CORPORATION_LESSONS = [
    { title: 'Governments and goodwill', reveals: ['milestones', 'fullStatistics'],
        text: 'A market is easier to hold when its government and its public are on your side. Lobbying moves a government toward lighter rules on AI; a social program buys goodwill where your machines take jobs.<br><br>The country panel now shows all its figures, your own share among them.', hasMilestoneNote: true,
        actionIds: ['lobby_government', 'fund_social_program', 'research_sprint', 'open_source_release'] },
    { title: 'Rivals and reach', reveals: ['race'],
        text: 'Other corporations want the same markets. You can buy out a weaker rival where you both sell, and tie customers to you with products they do not want to leave.<br><br>Also new on STRATEGY: <b>the forks</b>, the seven questions at which the world turns, with the way each leans now, and how the world would end today.',
        actionIds: ['acquire_rival', 'ai_companions', 'bundle_ecosystem', 'license_frontier_model'] },
    { title: 'Power beyond the market', reveals: ['machines', 'wars'],
        text: 'The far end of corporate power: your people inside ministries, security forces of your own, and at last a failing state run as a company. All of it is expensive, and governments answer with bans.<br><br>Also new: <b>Road to the Threshold</b> and <b>Machine danger</b> top left, and the wars of the world at the top of the globe.',
        actionIds: ['revolving_door', 'private_army', 'corporate_takeover'] },
    { title: 'Everything else', reveals: [], opensEverything: true,
        text: 'The rest is open now, the action of your doctrine included. From now on each tag has its own actions: <b>EARTH</b> for other countries and the world stage, <b>DOMESTIC</b> for what you build and decide at home, <b>TECHNOLOGY</b> for research and your moves on AI, in the bar under the tree. A greyed action says what would unlock it.<br><br>That was the guide. The whole game is on screen.' },
];

const MOVEMENT_LESSONS = [
    { title: 'Pressure on governments', reveals: ['milestones', 'fullStatistics'],
        text: 'Followers are your strength; these actions spend that strength on a government. Protests and lobbying move its policy toward your cause, an endorsement trades the votes of your followers, and a sanctuary gives you one state as a safe base.<br><br>The country panel now shows all its figures, your own following among them.', hasMilestoneNote: true,
        actionIds: ['protest', 'lobby', 'endorsement', 'seek_sanctuary'] },
    { title: 'Growing the cause', reveals: ['race'],
        text: 'Larger steps: a gathering that raises your following in many countries at once, technology bought in the shadows, and a ruler won over to your creed.<br><br>Also new on STRATEGY: <b>the forks</b>, the seven questions at which the world turns, with the way each leans now, and how the world would end today.',
        actionIds: ['great_gathering', 'acquire_tech', 'convert_ruler', 'mars_program'] },
    { title: 'The hard road', reveals: ['machines', 'wars'],
        text: 'Strikes, sabotage, uprisings and violence. They can break a government, and they bring bans and enemies. Check the chance of success before you pay.<br><br>Also new: <b>Road to the Threshold</b> and <b>Machine danger</b> top left, and the wars of the world at the top of the globe.',
        actionIds: ['general_strike', 'sabotage', 'cyber_operation', 'incite_revolution', 'terror_attack', 'mercenary_contract', 'war_embargo', 'lend_lease', 'direct_support'] },
    { title: 'Everything else', reveals: [], opensEverything: true,
        text: 'The rest is open now, the action of your doctrine included. From now on each tag has its own actions: <b>EARTH</b> for other countries and the world stage, <b>DOMESTIC</b> for what you build and decide at home, <b>TECHNOLOGY</b> for research and your moves on AI, in the bar under the tree. A greyed action says what would unlock it.<br><br>That was the guide. The whole game is on screen.' },
];

function playerActorType() { const world = worldNow(); return actorTypeOf(world, world.player.id); }
function tourStepsNow() {
    const hasFocusTree = hooks.hasFocusTree();
    return (playerActorType() === 'state' ? STATE_TOUR_STEPS : ORGANISATION_TOUR_STEPS).filter(function (step) { return !step.onlyWithFocusTree || hasFocusTree; });
}
function lessonsNow() { const actorType = playerActorType(); return actorType === 'state' ? STATE_LESSONS : actorType === 'corporation' ? CORPORATION_LESSONS : MOVEMENT_LESSONS; }

const MILESTONE_NOTE = '<br><br>Also new on STRATEGY: your <b>doctrine</b> and its three milestones, bonus goals that pay power points.';

const LAYOUT_INTERVAL_MILLISECONDS = 250;
const CARD_GAP_PIXELS = 16;
const SCREEN_MARGIN_PIXELS = 10;
const RING_PADDING_PIXELS = 5;

let hooks = null;
let cardElement = null;
let ringElement = null;
let pointerElement = null;
let layoutTimer = null;
let shownCardKey = null;

function worldNow() { return hooks ? hooks.getWorld() : null; }
function guideStateNow() { const world = worldNow(); return world && world.guide && !world.guide.finished ? world.guide : null; }
function tourStepIndexOf(stepId) { return tourStepsNow().findIndex(function (step) { return step.id === stepId; }); }

export function initGuide(guideHooks) {
    hooks = guideHooks;
    cardElement = document.createElement('div');
    cardElement.id = 'guide-card';
    cardElement.className = 'off';
    ringElement = document.createElement('div');
    ringElement.id = 'guide-ring';
    ringElement.className = 'off';
    // The pointer marks what to click: it is drawn apart from the ring, which marks what the card is about.
    pointerElement = document.createElement('div');
    pointerElement.id = 'guide-pointer';
    pointerElement.className = 'off';
    pointerElement.innerHTML = '<span class="guide-pointer-label">CLICK HERE</span>';
    const hud = document.getElementById('hud');
    hud.appendChild(ringElement);
    hud.appendChild(pointerElement);
    hud.appendChild(cardElement);
}

export function isGuideActive() { return Boolean(guideStateNow()); }

// The features that are on screen so far.
function revealedFeatures(guideState) {
    const revealed = new Set();
    const tourSteps = tourStepsNow();
    const lessons = lessonsNow();
    const tourIndex = guideState.tourStepId ? tourStepIndexOf(guideState.tourStepId) : tourSteps.length - 1;
    for (let stepIndex = 0; stepIndex <= tourIndex; stepIndex++) for (const feature of tourSteps[stepIndex].reveals) revealed.add(feature);
    for (let lessonIndex = 0; lessonIndex < guideState.lessonsOpened; lessonIndex++) for (const feature of lessons[lessonIndex].reveals) revealed.add(feature);
    return revealed;
}

export function guideHides(feature) {
    const guideState = guideStateNow();
    return Boolean(guideState) && !revealedFeatures(guideState).has(feature);
}

export function guideAllowsAction(actionId) {
    const guideState = guideStateNow();
    if (!guideState) return true;
    if (STARTER_ACTION_IDS[playerActorType()].includes(actionId)) return true;
    // An action a completed focus has opened is never held back.
    const actor = getActor(worldNow(), worldNow().player.id);
    if (actor.focus && actor.focus.modifiers.unlockedActionIds.includes(actionId)) return true;
    const lessons = lessonsNow();
    for (let lessonIndex = 0; lessonIndex < guideState.lessonsOpened; lessonIndex++) {
        if (lessons[lessonIndex].opensEverything || lessons[lessonIndex].actionIds.includes(actionId)) return true;
    }
    return false;
}

// Writes on the HUD which features are still kept back; the common style file hides them.
function applyHiddenFeatures() {
    const guideState = guideStateNow();
    const hud = document.getElementById('hud');
    if (!guideState) { hud.removeAttribute('data-guide-hidden'); return; }
    const revealed = revealedFeatures(guideState);
    hud.setAttribute('data-guide-hidden', ALL_FEATURES.filter(function (feature) { return !revealed.has(feature); }).join(' '));
}

function refreshScreen() {
    applyHiddenFeatures();
    hooks.refresh();
    showCurrentCard();
}

export function startGuide() {
    const world = worldNow();
    world.guide = { tourStepId: tourStepsNow()[0].id, lessonsOpened: 0, pendingLessonNumber: null, finished: false };
    shownCardKey = null;
    refreshScreen();
}

// After a saved game is loaded: a step that needs a window which is no longer open is taken up at a point that works.
export function resumeGuide() {
    const guideState = guideStateNow();
    shownCardKey = null;
    if (guideState && guideState.tourStepId) {
        const step = tourStepsNow()[tourStepIndexOf(guideState.tourStepId)];
        if (step && step.resumeAt) guideState.tourStepId = step.resumeAt;
    }
    applyHiddenFeatures();
    showCurrentCard();
    if (guideState && guideState.tourStepId) enterStep(tourStepsNow()[tourStepIndexOf(guideState.tourStepId)]);
}

export function finishGuide() {
    const world = worldNow();
    if (world && world.guide) world.guide.finished = true;
    refreshScreen();
}

// What a step can open when it begins. The cause page is opened through the game's own button handler.
const STEP_ENTRY_ACTIONS = {
    openCausePage: function () { if (typeof window.openCause === 'function') window.openCause(); },
};
function enterStep(step) {
    if (step && step.entersWith && STEP_ENTRY_ACTIONS[step.entersWith]) STEP_ENTRY_ACTIONS[step.entersWith]();
}

function goToTourStep(stepIndex) {
    const guideState = guideStateNow();
    if (!guideState) return;
    const tourSteps = tourStepsNow();
    guideState.tourStepId = stepIndex < tourSteps.length ? tourSteps[stepIndex].id : null;
    refreshScreen();
    enterStep(tourSteps[stepIndex]);
}

// The lesson whose actions the player has just been given, as the labels of those actions (for a government: under its regime),
// split into those that can be used now (they are on screen) and those that appear once they can be used.
function lessonActionLabels(lesson) {
    const world = worldNow();
    const playerCountry = world.countries[world.player.id];
    const usableActionIds = new Set(listAvailableActions(world, world.player.id).map(function (option) { return option.action.id; }));
    const lessonActions = (ACTIONS[playerActorType()] || []).filter(function (action) {
        return lesson.actionIds.includes(action.id) && (!action.regimes || !playerCountry || action.regimes.includes(playerCountry.regime));
    });
    return {
        usableLabels: lessonActions.filter(function (action) { return usableActionIds.has(action.id); }).map(function (action) { return action.label; }),
        laterLabels: lessonActions.filter(function (action) { return !usableActionIds.has(action.id); }).map(function (action) { return action.label; }),
    };
}

function openNextLesson() {
    const guideState = guideStateNow();
    if (!guideState || guideState.tourStepId || guideState.lessonsOpened >= lessonsNow().length) return;
    guideState.lessonsOpened += 1;
    guideState.pendingLessonNumber = guideState.lessonsOpened;
}

function isPlayerAtWar() {
    const world = worldNow();
    return world.wars.some(function (war) { return war.attacker === world.player.id || war.defender === world.player.id; });
}

// What the game tells the guide: 'action', 'endTurn', 'reportClosed', 'tab', 'research', 'mapView', 'country'.
export function guideEvent(eventName, detail) {
    const guideState = guideStateNow();
    if (!guideState) return;
    const step = guideState.tourStepId ? tourStepsNow()[tourStepIndexOf(guideState.tourStepId)] : null;
    let happened = eventName;
    if (eventName === 'tab') happened = detail === 'tech' ? 'techOpened' : detail === 'earth' ? 'earthOpened' : 'otherTab';
    if (eventName === 'country') happened = detail && detail.isForeign ? 'foreignCountry' : 'ownCountry';
    if (eventName === 'mapView' && detail === 'natural') happened = 'naturalView';

    if (step) {
        // Leaving the tech tree without a project, or closing the country before acting in it: the step before is shown again.
        if (step.returnsOn === happened) { goToTourStep(tourStepIndexOf(step.id) - 1); return; }
        if (step.waitsFor === happened) {
            const nextStepIndex = tourStepIndexOf(step.id) + 1;
            if (step.afterwards) hooks[step.afterwards]();
            goToTourStep(nextStepIndex);
        }
        return;
    }
    if (eventName === 'endTurn') {
        // A leader who is attacked needs every means at once: the guide stops holding things back.
        if (isPlayerAtWar() && guideState.lessonsOpened < lessonsNow().length) {
            guideState.lessonsOpened = lessonsNow().length;
            guideState.pendingLessonNumber = null;
            guideState.finished = true;
            applyHiddenFeatures();
            hooks.refresh();
            hooks.tell('You are at war. The guide ends here: every action is open to you.');
            hideCard();
            return;
        }
        // The new lesson is shown when the season report has been read and closed.
        openNextLesson();
        applyHiddenFeatures();
        hooks.refresh();
        return;
    }
    if (eventName === 'reportClosed') showCurrentCard();
}

window.guideNext = function () {
    const guideState = guideStateNow();
    if (!guideState) return;
    if (guideState.tourStepId) {
        const step = tourStepsNow()[tourStepIndexOf(guideState.tourStepId)];
        // NEXT on a step that asks for an action is offered only when none can be paid for: the card about its result is passed over.
        if (step.waitsFor && step.stepWhenPoor) { goToTourStep(tourStepIndexOf(step.stepWhenPoor)); return; }
        if (step.afterwards) hooks[step.afterwards]();
        goToTourStep(tourStepIndexOf(guideState.tourStepId) + 1);
        return;
    }
    const lesson = lessonsNow()[guideState.pendingLessonNumber - 1];
    guideState.pendingLessonNumber = null;
    if (lesson && lesson.opensEverything) { finishGuide(); return; }
    showCurrentCard();
};

// A step may offer to do its first half for the player (the tech tree: open the card of a technology that can be researched).
window.guideHelp = function () {
    const guideState = guideStateNow();
    if (!guideState || !guideState.tourStepId) return;
    const step = tourStepsNow()[tourStepIndexOf(guideState.tourStepId)];
    if (step.help) hooks[step.help]();
};

// One press dismisses the guide: everything it was holding back comes on screen.
window.guideEnd = function () {
    if (!guideStateNow()) return;
    finishGuide();
    hooks.tell('The guide is dismissed. Everything is on screen: where the world stands at the top left, the tabs at the top right, and a click on a country to act on it.');
};

function hideCard() {
    cardElement.classList.add('off');
    ringElement.classList.add('off');
    pointerElement.classList.add('off');
    shownCardKey = null;
    if (layoutTimer) { clearInterval(layoutTimer); layoutTimer = null; }
}

// The card of the moment: the tour step, or the lesson that has just opened.
// Its text is built only when the card changes (buildHtml): the layout asks for the card four times a second.
function currentCard() {
    const guideState = guideStateNow();
    const world = worldNow();
    if (!guideState || world.status !== 'running') return null;
    const endButtonHtml = '<button class="button button-quiet" onclick="guideEnd()">Dismiss the guide</button>';
    if (guideState.tourStepId) {
        const stepIndex = tourStepIndexOf(guideState.tourStepId);
        const tourSteps = tourStepsNow();
        const step = tourSteps[stepIndex];
        // A player who cannot pay for any action yet is not held at the step that asks for one.
        const isTooPoorToAct = Boolean(step.stepWhenPoor) && !hooks.canPayForAnOpenedAction();
        // Nor is one whose open panel has nothing payable (a corporation that clicked a large country first).
        const isPanelTooDear = !isTooPoorToAct && isActionPanelTooDear(step);
        const isWaiting = Boolean(step.waitsFor) && !isTooPoorToAct && !isPanelTooDear;
        const chosenCause = step.id === 'chooseCause' ? causeOfPlayer(world) : null;
        return {
            key: 'tour:' + step.id + ':' + isTooPoorToAct + ':' + isPanelTooDear + ':' + (chosenCause ? chosenCause.id : ''),
            targets: step.targets || [], clickTargets: isWaiting ? step.clickTargets || [] : [], place: step.place || 'beside', appearsWith: step.appearsWith || null,
            keepsClear: step.keepsClear || [], labelSide: step.labelSide || 'above', ringsTogether: Boolean(step.ringsTogether),
            buildHtml: function () {
                const context = { playerName: hooks.playerName(), actorType: playerActorType(), causeName: chosenCause ? chosenCause.name : null };
                return '<div class="label guide-step">Guide · step ' + (stepIndex + 1) + ' of ' + tourSteps.length + '</div>'
                    + '<div class="title guide-title">' + step.title + '</div><div class="guide-text">' + step.text(context) + '</div>'
                    + (isWaiting ? '<div class="guide-wait">▸ ' + step.waitText + '</div>' : '')
                    + (isTooPoorToAct ? '<div class="guide-wait">▸ You cannot pay for any of these yet. Power points arrive when the season ends. Press NEXT.</div>' : '')
                    + (isPanelTooDear ? '<div class="guide-wait">▸ Too dear here: pick a smaller country. Or press NEXT and act later.</div>' : '')
                    + '<div class="guide-foot">' + endButtonHtml
                    + (step.help ? '<button class="button" onclick="guideHelp()">' + step.helpLabel + '</button>' : '')
                    + (isWaiting ? '' : '<button class="button button-primary" onclick="guideNext()">' + (step.nextLabel || 'Next') + ' →</button>') + '</div>';
            },
        };
    }
    if (guideState.pendingLessonNumber) {
        const lessons = lessonsNow();
        const lesson = lessons[guideState.pendingLessonNumber - 1];
        return {
            key: 'lesson:' + guideState.pendingLessonNumber, targets: ['#panel-self', '#panel-country'], clickTargets: [], place: 'below',
            appearsWith: null, keepsClear: [], labelSide: 'above', ringsTogether: false,
            buildHtml: function () {
                const labels = lesson.opensEverything ? { usableLabels: [], laterLabels: [] } : lessonActionLabels(lesson);
                const laterText = labels.laterLabels.length ? '<br><br>Later in this group, once it can be used: <b>' + labels.laterLabels.join('</b>, <b>') + '</b>.' : '';
                return '<div class="label guide-step">New this season · ' + guideState.pendingLessonNumber + ' of ' + lessons.length + '</div>'
                    + '<div class="title guide-title">' + lesson.title + '</div><div class="guide-text">' + lesson.text + (lesson.hasMilestoneNote && !hooks.hasFocusTree() ? MILESTONE_NOTE : '') + laterText + '</div>'
                    + (labels.usableLabels.length ? '<div class="guide-list">' + labels.usableLabels.map(function (label) { return '<span>' + label + '</span>'; }).join('') + '</div>' : '')
                    + '<div class="guide-foot">' + (lesson.opensEverything ? '' : endButtonHtml) + '<button class="button button-primary" onclick="guideNext()">Got it →</button></div>';
            },
        };
    }
    return null;
}

// Whether the panel a step asks the player to act in is open with nothing in it that can be paid for.
function isActionPanelTooDear(step) {
    if (!step.actionPanel) return false;
    const panel = document.querySelector(step.actionPanel);
    if (!isOnScreen(panel)) return false;
    return !panel.querySelector('.act-btn:not(.cant)');
}

// Writes the card's text when the card has changed; the card arrives again with each new step.
function renderCardIfChanged(card) {
    if (card.key === shownCardKey) return;
    shownCardKey = card.key;
    cardElement.innerHTML = card.buildHtml();
    cardElement.classList.remove('off');
    cardElement.classList.remove('guide-arrive');
    void cardElement.offsetWidth;
    cardElement.classList.add('guide-arrive');
}

function showCurrentCard() {
    const card = currentCard();
    if (!card) { hideCard(); return; }
    renderCardIfChanged(card);
    layoutCard();
    if (!layoutTimer) layoutTimer = setInterval(layoutCard, LAYOUT_INTERVAL_MILLISECONDS);
}

function isOnScreen(element) {
    if (!element || element.closest('.off')) return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
}

function unionBoxOf(boxes) {
    if (!boxes.length) return null;
    return {
        left: Math.min.apply(null, boxes.map(function (box) { return box.left; })),
        top: Math.min.apply(null, boxes.map(function (box) { return box.top; })),
        right: Math.max.apply(null, boxes.map(function (box) { return box.right; })),
        bottom: Math.max.apply(null, boxes.map(function (box) { return box.bottom; })),
    };
}

// The box around the targets of the card that are on screen now, or null.
function targetBoxOf(card) {
    const present = [];
    for (const selector of card.targets) {
        const element = document.querySelector(selector);
        if (isOnScreen(element)) present.push(element.getBoundingClientRect());
    }
    if (!present.length) return null;
    // Two ends of a row (the first and the last tab), or a list and the column beside it, are ringed together; alternatives are not.
    return unionBoxOf(card.ringsTogether || card.key.indexOf('tour:tabs') === 0 ? present : [present[0]]);
}

// The box around what the player is asked to click: every match of the first selector that is on screen, or null.
function clickBoxOf(card) {
    for (const selector of card.clickTargets) {
        const boxes = [];
        for (const element of document.querySelectorAll(selector)) if (isOnScreen(element)) boxes.push(element.getBoundingClientRect());
        if (boxes.length) return unionBoxOf(boxes);
    }
    return null;
}

// What the card must never cover: END SEASON, and whatever the step names.
const ALWAYS_CLEAR_SELECTORS = ['#btn-end-season'];
function keepClearBoxesOf(card) {
    const boxes = [];
    for (const selector of card.keepsClear.concat(ALWAYS_CLEAR_SELECTORS)) {
        for (const element of document.querySelectorAll(selector)) if (isOnScreen(element)) boxes.push(element.getBoundingClientRect());
    }
    return boxes;
}

function overlapAreaOf(first, second) {
    const overlapWidth = Math.min(first.right, second.right) - Math.max(first.left, second.left);
    const overlapHeight = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
    return overlapWidth > 0 && overlapHeight > 0 ? overlapWidth * overlapHeight : 0;
}

const POINTER_LABEL_ROOM_PIXELS = 34;
const POINTER_LABEL_SIDE_ROOM_PIXELS = 150;
const POINTER_EDGE_PIXELS = 2;
// The card is placed below the tab bar, and above the bottom bar where it can be.
const TOP_BAR_PIXELS = 48;
const BOTTOM_PLACE_PIXELS = 84;
// Covering the ring, the pointer or its label weighs this many times more than covering what a step keeps clear.
const RING_COVER_WEIGHT = 10;

function clamp(value, lowest, highest) { return Math.max(lowest, Math.min(highest, value)); }

// Where the CLICK HERE label goes: the side the step asks for, if there is room for it on screen.
function labelSideFor(card, clickBox) {
    const hasRoomAbove = clickBox.top - RING_PADDING_PIXELS >= POINTER_LABEL_ROOM_PIXELS;
    if (card.labelSide === 'left' && clickBox.left - RING_PADDING_PIXELS >= POINTER_LABEL_SIDE_ROOM_PIXELS) return 'left';
    if (card.labelSide === 'right' && window.innerWidth - clickBox.right - RING_PADDING_PIXELS >= POINTER_LABEL_SIDE_ROOM_PIXELS) return 'right';
    if (card.labelSide === 'below' || !hasRoomAbove) return 'below';
    return 'above';
}

// The places the card may take, in the order they are preferred.
function candidatePlacesOf(card, targetBox, cardWidth, cardHeight) {
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    const places = [];
    if (card.place === 'middle') return [{ left: (screenWidth - cardWidth) / 2, top: (screenHeight - cardHeight) / 2 }];
    const bottomLeft = { left: SCREEN_MARGIN_PIXELS + 6, top: screenHeight - cardHeight - 20 };
    if (card.place === 'corner' && !targetBox) places.push(bottomLeft);
    if (targetBox) {
        const ringLeft = targetBox.left - RING_PADDING_PIXELS;
        const ringRight = targetBox.right + RING_PADDING_PIXELS;
        const ringTop = targetBox.top - RING_PADDING_PIXELS;
        const ringBottom = targetBox.bottom + RING_PADDING_PIXELS;
        const centredLeft = (ringLeft + ringRight - cardWidth) / 2;
        const belowPlace = { left: centredLeft, top: ringBottom + CARD_GAP_PIXELS };
        // 'below' keeps the place beside a list of actions free: the preview of an action opens there.
        if (card.place === 'below') places.push(belowPlace);
        places.push({ left: ringRight + CARD_GAP_PIXELS, top: ringTop });
        places.push({ left: ringRight + CARD_GAP_PIXELS, top: ringBottom - cardHeight });
        places.push({ left: ringLeft - CARD_GAP_PIXELS - cardWidth, top: ringTop });
        places.push({ left: ringLeft - CARD_GAP_PIXELS - cardWidth, top: ringBottom - cardHeight });
        places.push(belowPlace);
        places.push({ left: centredLeft, top: ringTop - CARD_GAP_PIXELS - cardHeight });
    }
    places.push({ left: (screenWidth - cardWidth) / 2, top: screenHeight - cardHeight - BOTTOM_PLACE_PIXELS });
    places.push(bottomLeft);
    places.push({ left: screenWidth - cardWidth - SCREEN_MARGIN_PIXELS, top: screenHeight - cardHeight - BOTTOM_PLACE_PIXELS });
    places.push({ left: screenWidth - cardWidth - SCREEN_MARGIN_PIXELS, top: TOP_BAR_PIXELS });
    places.push({ left: SCREEN_MARGIN_PIXELS + 6, top: TOP_BAR_PIXELS });
    return places;
}

// Puts the ring around the target, the pointer on what to click, and the card where it covers neither of them nor what the
// step keeps clear: of the places it may take, the first that covers nothing, else the one that covers least.
// All three follow the target if it moves.
function layoutCard() {
    const card = currentCard();
    // A full-screen page (a moment of the world, saved games, the ending) covers the guide, and a decision is answered
    // before the guide goes on: the guide waits, and comes back when the page or the dialog is closed.
    // A card about something that is not on the screen yet (the season report, behind a newly acquired technology) waits for it.
    const isWaitingForItsSubject = Boolean(card && card.appearsWith) && !isOnScreen(document.querySelector(card.appearsWith));
    if (!card || isWaitingForItsSubject || document.querySelector('.screen:not(.off), #decision-dialog:not(.off)')) { cardElement.classList.add('off'); ringElement.classList.add('off'); pointerElement.classList.add('off'); return; }
    renderCardIfChanged(card);
    cardElement.classList.remove('off');
    const targetBox = targetBoxOf(card);
    const clickBox = clickBoxOf(card);
    const coveredBoxes = [];
    if (clickBox) {
        pointerElement.classList.remove('off');
        // The frame stays on the screen, also around a button in a corner.
        const pointerLeft = Math.max(POINTER_EDGE_PIXELS, clickBox.left - RING_PADDING_PIXELS);
        const pointerTop = Math.max(POINTER_EDGE_PIXELS, clickBox.top - RING_PADDING_PIXELS);
        const pointerRight = Math.min(window.innerWidth - POINTER_EDGE_PIXELS, clickBox.right + RING_PADDING_PIXELS);
        const pointerBottom = Math.min(window.innerHeight - POINTER_EDGE_PIXELS, clickBox.bottom + RING_PADDING_PIXELS);
        pointerElement.style.left = pointerLeft + 'px';
        pointerElement.style.top = pointerTop + 'px';
        pointerElement.style.width = (pointerRight - pointerLeft) + 'px';
        pointerElement.style.height = (pointerBottom - pointerTop) + 'px';
        const labelSide = labelSideFor(card, clickBox);
        pointerElement.classList.toggle('label-below', labelSide === 'below');
        pointerElement.classList.toggle('label-left', labelSide === 'left');
        pointerElement.classList.toggle('label-right', labelSide === 'right');
        coveredBoxes.push({ left: pointerLeft, top: pointerTop, right: pointerRight, bottom: pointerBottom });
        const labelElement = pointerElement.querySelector('.guide-pointer-label');
        if (labelElement) coveredBoxes.push(labelElement.getBoundingClientRect());
    } else {
        pointerElement.classList.add('off');
    }
    // When the thing to click lies inside what the card is about, one mark is enough.
    const isClickInsideTarget = Boolean(clickBox) && Boolean(targetBox) && clickBox.left >= targetBox.left - 1 && clickBox.right <= targetBox.right + 1
        && clickBox.top >= targetBox.top - 1 && clickBox.bottom <= targetBox.bottom + 1;
    if (targetBox) {
        coveredBoxes.push({ left: targetBox.left - RING_PADDING_PIXELS, top: targetBox.top - RING_PADDING_PIXELS, right: targetBox.right + RING_PADDING_PIXELS, bottom: targetBox.bottom + RING_PADDING_PIXELS });
    }
    if (targetBox && !isClickInsideTarget) {
        ringElement.classList.remove('off');
        ringElement.style.left = (targetBox.left - RING_PADDING_PIXELS) + 'px';
        ringElement.style.top = (targetBox.top - RING_PADDING_PIXELS) + 'px';
        ringElement.style.width = (targetBox.right - targetBox.left + 2 * RING_PADDING_PIXELS) + 'px';
        ringElement.style.height = (targetBox.bottom - targetBox.top + 2 * RING_PADDING_PIXELS) + 'px';
    } else {
        ringElement.classList.add('off');
    }

    const cardWidth = cardElement.offsetWidth;
    const cardHeight = cardElement.offsetHeight;
    const highestLeft = Math.max(SCREEN_MARGIN_PIXELS, window.innerWidth - cardWidth - SCREEN_MARGIN_PIXELS);
    const highestTop = Math.max(SCREEN_MARGIN_PIXELS, window.innerHeight - cardHeight - SCREEN_MARGIN_PIXELS);
    const keptClearBoxes = keepClearBoxesOf(card);
    let bestPlace = null;
    let bestCoveredArea = Infinity;
    for (const place of candidatePlacesOf(card, targetBox, cardWidth, cardHeight)) {
        const left = Math.round(clamp(place.left, SCREEN_MARGIN_PIXELS, highestLeft));
        const top = Math.round(clamp(place.top, SCREEN_MARGIN_PIXELS, highestTop));
        const cardBox = { left: left, top: top, right: left + cardWidth, bottom: top + cardHeight };
        let coveredArea = 0;
        for (const box of coveredBoxes) coveredArea += RING_COVER_WEIGHT * overlapAreaOf(cardBox, box);
        for (const box of keptClearBoxes) coveredArea += overlapAreaOf(cardBox, box);
        if (coveredArea < bestCoveredArea) { bestCoveredArea = coveredArea; bestPlace = { left: left, top: top }; }
        if (coveredArea === 0) break;
    }
    cardElement.style.left = bestPlace.left + 'px';
    cardElement.style.top = bestPlace.top + 'px';
}
