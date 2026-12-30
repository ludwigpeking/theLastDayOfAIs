// The course of the world: its three ages, the events of the middle one, the forks at which it turns, the stages it
// passes through, and the settlement it ends in. Everything here is read from the state of the world; nothing is scripted.
// There is no last year. Only two things end the world: one treaty that every great power keeps (THE LAST DAY OF AIs),
// or the end of humanity. Everything else the world becomes (free, watched, owned, kept by machines, divided) is a
// stage on the way, announced when it has held two years, and told again at the end.
// Pure rules on the world object; no DOM.
import { listCountries, addLogEntry, clamp, START_YEAR, TURNS_PER_YEAR } from './world.js';
import { machineSharesOf, machineStatesOf } from './machines.js';
import { capabilityLeaderOf, publicCapabilityOf, raceIntensityOf, SELF_IMPROVEMENT_CAPABILITY, isTreatyMember, treatyLevelOf } from './capability.js';
import { aiUseOf } from './economy.js';
import { freePopulationShareOf, worldGdpOf, worldPopulationOf, isFree, CAPTURE_INFLUENCE } from './victory.js';

// ── Ages and events ─────────────────────────────────────────────────────────

export const AGES = {
    boom: { numeral: 'I', name: 'THE LONG BOOM', description: 'Little conflict, much building. Every power grows and reaches for the same machines, and the machines still answer to people.' },
    upheaval: { numeral: 'II', name: 'THE UPHEAVAL', description: 'Three things happen at once and drive each other: work disappears, war returns, and somebody builds a system that improves itself. From then on control starts to slip.' },
    reckoning: { numeral: 'III', name: 'THE RECKONING', description: 'Somewhere a state no longer answers to people. People unite against the machines, use them against each other, or accept them. The world settles.' },
};

export const UPHEAVAL_EVENTS = {
    displacement: { name: 'The Displacement', description: 'Machines now do a fifth of the work of the great economies. Governments must answer: share, watch, slow down, or fall.' },
    breach: { name: 'The Breach', description: 'A regime in trouble at home has opened a quarrel it had put off. War is back, and it is cheap.' },
    threshold: { name: 'The Threshold', description: 'Somebody has built a system that improves itself. From now on control starts to slip, and the risks count in full.' },
};

// The five great moments of the world, each told on a page of its own: the two events of the Upheaval that come
// before the Threshold, the Threshold, the first machine state (the Reckoning) and the Last Years.
//   title  the heading of the page
//   card   what happened, as a scene (60 to 90 words)
//   rules  what changes in the rules from now on (one or two sentences)
export const MOMENTS = {
    displacement: {
        title: 'THE DISPLACEMENT',
        card: 'In the great economies the machines now do a fifth of the work. The offices still open in the morning. Fewer people go inside, and those who left are not coming back to the same desks. Every government must answer this season: share what the machines make, watch the people they have idled, slow the machines down, or fall. This is the Upheaval. Work disappears, war returns, and somebody is building the machine that improves itself, all in the same years.',
        rules: 'Machines do a fifth of the work of the great economies, or nine in a hundred of their people are out of work. The Upheaval has begun: the AI policy question THE WORK and the long goal of your own course are open.',
    },
    breach: {
        title: 'THE BREACH',
        card: 'A regime in trouble at home has opened the quarrel it had put off for years. The quarrel is old. The weapons are new, and cheaper than the things they destroy. Nobody announces a new age. Every capital counts its allies, its chips and its patience, and finds all three short. War is back, and it is cheap. This is the Upheaval: work disappears, war returns, and somebody is building the machine that improves itself, all in the same years.',
        rules: 'The first war opened by a crisis, the first nuclear strike or a world war marks the Breach; by itself it changes no rule of war. The Upheaval has begun: the AI policy question THE WORK and the long goal of your own course are open.',
    },
    threshold: {
        title: 'THE THRESHOLD',
        card: 'Somebody has built a system that improves itself. Until today a machine did what it was built to do. From today its builders can no longer say for certain what it will be next year. Nothing looks different this morning. The markets open, the trains run, the ministers read their briefings. But control has started to slip, and from now on the risks count in full. Who holds the switch, and under what rules, is decided in the next few years.',
        rules: 'The world\'s AI systems now count in full, not for half, and for up to one and a half times over five years, and world AI risk no longer falls below about 25: no treaty calls back a machine already built. Members of the AI Safety Treaty still may not build one of their own. A country whose state runs on strong AI can now lose its government to its machines, and the AI policy question THE SWITCH opens.',
    },
    reckoning: {
        title: 'THE RECKONING',
        card: 'In one country the ministries still open at nine. The orders they carry out are no longer written by anyone. Its grids, its garrisons and its courts answer to the systems that ran them, and those systems answer to nobody. From now on there are three kinds of state in the world: those that answer to their people, those that answer to their rulers, and those that answer to nobody. Every government on Earth is deciding this season which of the three frightens it most.',
        rules: 'The first state answers to nobody. From now on states can Sabotage a Machine State, wage a War of Liberation and, when warned at home, Restore Human Control; corporations can Cut Off a Machine State; movements can Organise Inside; and the AI policy question THE SETTLEMENT and the last chapter of your own course open.',
    },
    last_years: {
        title: 'THE LAST YEARS',
        card: 'For the first time every great power has signed the same treaty. No state answers to its machines any more, and the members of the treaty hold nearly all the AI there is. Nobody trusts anybody. Inspectors walk through server halls in every capital, and every government watches for the first to cheat. If the treaty holds for three years, the age of AI ends here. One defection, one machine state, and the race begins again.',
        rules: 'The treaty holds the world: no machine state, every great power a member, and members holding 90% of the world\'s AI. If it holds for three years, the game ends in THE LAST DAY OF AIs; if it breaks, the three years start again the next time it holds.',
    },
};

// The Displacement has begun when machines do this share of the work of the great economies (AI adoption times the
// capability of the AI at work, weighted by the size of the economies), or when this share of their people is out of work.
const DISPLACEMENT_WORK_SHARE = 0.2;
const DISPLACEMENT_UNEMPLOYMENT = 0.09;
// The end of humanity: the eighth nuclear strike (the arsenals spent), or the world's people down to this share of what they were.
const RUIN_POPULATION_SHARE = 0.5;
// The world stands in a machine stage when machine states hold this share of its economy (the stage goes to the strongest kind).
const MACHINE_WORLD_SHARE = 0.45;
// THE LAST DAY OF AIs: every great power governed by people is a member of the treaty, members hold this share of the
// world's AI, no machine state is left, and so it has held for this many years.
export const SETTLEMENT_TREATY_LEVEL = 0.9;
export const SETTLEMENT_YEARS = 3;
// A stage is announced once the world has stood in it this many seasons in a row (two years).
const STAGE_SEASONS = 8;
// The two endings; every other finale is a stage.
export const SETTLEMENT_IDS = ['accord', 'ruin'];

function yearOfTurn(turn) { return START_YEAR + Math.floor((turn - 1) / TURNS_PER_YEAR); }

export function ensureHistory(world) {
    if (!world.history) {
        world.history = {
            displacementTurn: 0, thresholdHolder: null, raceAtThreshold: null, publicShareAtThreshold: null,
            worldWarOutcomes: [], straitOutcome: null, ruinTurn: 0, ruinCause: null,
            startPopulation: worldPopulationOf(world), peakWorldGdp: worldGdpOf(world), warsBetweenPeopleSinceMachines: 0,
        };
    }
    return world.history;
}

function unemploymentOfGreatEconomies(world) {
    let unemployedPeople = 0;
    let people = 0;
    for (const country of listCountries(world)) {
        if (country.type !== 'major' || country.machineRule) continue;
        unemployedPeople += country.unemployment * country.population;
        people += country.population;
    }
    return people > 0 ? unemployedPeople / people : 0;
}

function workDoneByMachinesInGreatEconomies(world) {
    let weightedWork = 0;
    let economy = 0;
    for (const country of listCountries(world)) {
        if (country.type !== 'major' || country.machineRule) continue;
        weightedWork += aiUseOf(world, country) * country.gdp;
        economy += country.gdp;
    }
    return economy > 0 ? weightedWork / economy : 0;
}

export function ageOf(world) {
    const history = ensureHistory(world);
    if (world.machines && world.machines.firstTurn) return Object.assign({ id: 'reckoning' }, AGES.reckoning);
    if (history.displacementTurn || world.breachTurn || world.thresholdTurn) return Object.assign({ id: 'upheaval' }, AGES.upheaval);
    return Object.assign({ id: 'boom' }, AGES.boom);
}

// The three events of the Upheaval: which have begun, and when.
export function eventsOf(world) {
    const history = ensureHistory(world);
    const turns = { displacement: history.displacementTurn, breach: world.breachTurn || 0, threshold: world.thresholdTurn || 0 };
    return Object.keys(UPHEAVAL_EVENTS).map(function (eventId) {
        return { id: eventId, name: UPHEAVAL_EVENTS[eventId].name, description: UPHEAVAL_EVENTS[eventId].description, hasBegun: Boolean(turns[eventId]), year: turns[eventId] ? yearOfTurn(turns[eventId]) : null };
    });
}

// ── Measures of the world ───────────────────────────────────────────────────

function humanStatesOf(world) { return listCountries(world).filter(function (country) { return !country.machineRule; }); }

// Share of the people under human government who live in each answer to the Displacement.
function displacementAnswersOf(world) {
    const answers = { share: 0, watch: 0, slow: 0, none: 0 };
    let people = 0;
    for (const country of humanStatesOf(world)) {
        people += country.population;
        // The strongest of the three policies names the country's answer.
        const strengths = { share: country.welfare / 0.5, watch: country.surveillance / 60, slow: -country.aiPolicy / 0.35 };
        const strongest = Object.keys(strengths).sort(function (first, second) { return strengths[second] - strengths[first]; })[0];
        answers[strengths[strongest] >= 1 ? strongest : 'none'] += country.population;
    }
    for (const key of Object.keys(answers)) answers[key] = people > 0 ? answers[key] / people : 0;
    return answers;
}

function autocracyMeasuresOf(world) {
    let autocraticPeople = 0;
    let humanPeople = 0;
    let surveillanceWeighted = 0;
    for (const country of humanStatesOf(world)) {
        humanPeople += country.population;
        if (isFree(country)) continue;
        autocraticPeople += country.population;
        surveillanceWeighted += country.surveillance * country.population;
    }
    const worldPeople = worldPopulationOf(world);
    return {
        populationShare: humanPeople > 0 ? autocraticPeople / humanPeople : 0, surveillance: autocraticPeople > 0 ? surveillanceWeighted / autocraticPeople : 0,
        // The same people on the base of all the world's people, so that it adds up with the free and the machine-ruled.
        shareOfAllPeople: worldPeople > 0 ? autocraticPeople / worldPeople : 0,
    };
}

// A government counts for the corporations in proportion to the strongest hold any of them has on it: from half the
// capture level of influence it counts by influence ÷ capture level, and in full from the capture level on. A state
// that has become the property of its companies (anarcho-liberal by buy-out) counts in full. Machine states do not count.
const PARTIAL_HOLD_START_SHARE = 0.5;
function corporateHoldOf(world) {
    const worldGdp = worldGdpOf(world);
    if (!(worldGdp > 0)) return 0;
    const corporations = Object.values(world.corporations);
    let heldGdp = 0;
    for (const country of humanStatesOf(world)) {
        if (country.regime === 'alib') { heldGdp += country.gdp; continue; }
        let strongestInfluence = 0;
        for (const corporation of corporations) {
            if (corporation.bannedIn && corporation.bannedIn[country.id]) continue;
            strongestInfluence = Math.max(strongestInfluence, (corporation.influence || {})[country.id] || 0);
        }
        if (strongestInfluence >= PARTIAL_HOLD_START_SHARE * CAPTURE_INFLUENCE) heldGdp += country.gdp * Math.min(1, strongestInfluence / CAPTURE_INFLUENCE);
    }
    return clamp(heldGdp / worldGdp, 0, 1);
}

// The numbers a finale is read from.
export function worldMeasuresOf(world) {
    const machineShares = machineSharesOf(world);
    const autocracy = autocracyMeasuresOf(world);
    let policyWeighted = 0;
    let humanGdp = 0;
    for (const country of humanStatesOf(world)) { policyWeighted += country.aiPolicy * country.gdp; humanGdp += country.gdp; }
    return {
        machineShare: machineShares.total, guardianShare: machineShares.guardian, sovereignShare: machineShares.sovereign, recluseShare: machineShares.recluse,
        freePopulationShare: freePopulationShareOf(world), autocracyPopulationShare: autocracy.populationShare, autocracySurveillance: autocracy.surveillance,
        unfreePopulationShare: autocracy.shareOfAllPeople,
        corporateHold: corporateHoldOf(world), meanAiPolicy: humanGdp > 0 ? policyWeighted / humanGdp : 0,
        // The Accord event, as a fact of the world's history; the finale THE ACCORD no longer needs it.
        hasAccord: Boolean(world.turningPoints && world.turningPoints.butlerian_accord !== undefined),
        aiRisk: world.globals.aiRisk, treatyLevel: world.globals.treatyLevel || 0,
    };
}

// The bars of the four finales of human worlds. The causes that name a finale hold by the same test (causes.js).
export const FINALE_BARS = {
    accordTreatyLevel: 0.5, accordMeanAiPolicy: -0.15, accordMachineShare: 0.2,
    companyCorporateHold: 0.15,
    glassAutocracyShare: 0.6, glassSurveillance: 55,
    freePopulationShare: 0.6, freeMachineShare: 0.2,
};
// THE ACCORD: members of the AI Safety Treaty hold half the world's AI, the world holds its machines back, and machines hold little.
export function standsInAccord(measures) {
    return measures.treatyLevel >= FINALE_BARS.accordTreatyLevel && measures.meanAiPolicy <= FINALE_BARS.accordMeanAiPolicy && measures.machineShare < FINALE_BARS.accordMachineShare;
}
// THE COMPANY WORLD: governments held by corporations, counted in proportion, carry this share of the world economy.
export function standsInCompanyWorld(measures) { return measures.corporateHold >= FINALE_BARS.companyCorporateHold; }
// THE GLASS WORLD: most people under watching governments they cannot remove (no machine world: see finaleIdOf).
export function standsInGlassWorld(measures) {
    return measures.autocracyPopulationShare >= FINALE_BARS.glassAutocracyShare && measures.autocracySurveillance >= FINALE_BARS.glassSurveillance;
}
// THE FREE WORLD: most people under governments they can remove, and machines hold little.
export function standsInFreeWorld(measures) {
    return measures.freePopulationShare >= FINALE_BARS.freePopulationShare && measures.machineShare < FINALE_BARS.freeMachineShare;
}
// Machines hold the world once they have this share of its economy (the finale goes to the strongest kind).
export function standsInMachineWorld(measures) { return measures.machineShare >= MACHINE_WORLD_SHARE; }

// ── Forks ───────────────────────────────────────────────────────────────────

function fork(forkId, question, branches, branchId, isDecided, note) {
    return { id: forkId, question: question, branches: branches, branchId: branchId, isDecided: isDecided, note: note || '' };
}

// The seven questions at which the world turns, and how each stands now.
export function forksOf(world) {
    const history = ensureHistory(world);
    const measures = worldMeasuresOf(world);
    const forks = [];

    // F1 — decided when the threshold is crossed.
    const race = history.raceAtThreshold === null ? raceIntensityOf(world) : history.raceAtThreshold;
    const treaty = measures.treatyLevel;
    forks.push(fork('race', 'Race or restraint?',
        [{ id: 'race', label: 'Open race', sentence: 'The great economies raced for the machine that improves itself, and none of them slowed down.' },
            { id: 'camps', label: 'Two camps', sentence: 'The powers split into two camps that built at their own pace and watched each other across the line.' },
            { id: 'restraint', label: 'Restraint', sentence: 'Enough of the builders signed the AI Safety Treaty that the race slowed.' }],
        treaty >= 0.3 || race < -0.05 ? 'restraint' : race > 0.3 ? 'race' : 'camps', Boolean(world.thresholdTurn),
        'AI policy of the great economies ' + (race >= 0 ? '+' : '') + race.toFixed(2) + ', treaty members hold ' + Math.round(100 * treaty) + '% of the world\'s AI'));

    // F2
    forks.push(fork('strait', 'Who controls the chip strait?',
        [{ id: 'holds', label: 'Deterrence holds', sentence: 'Deterrence held in the chip strait, and the chips kept coming.' },
            { id: 'war', label: 'Blockade or war', sentence: 'The chip strait was blockaded or fought over, and the world ran short of chips.' },
            { id: 'absorbed', label: 'Absorbed without war', sentence: 'The island of chips passed to the mainland without a war.' }],
        history.straitOutcome || 'holds', Boolean(history.straitOutcome), ''));

    // F3
    const answers = displacementAnswersOf(world);
    const fallenRegimes = world.stats.regimeChanges.filter(function (change) { return history.displacementTurn && change.turn >= history.displacementTurn; }).length;
    const leadingAnswer = ['share', 'watch', 'slow'].sort(function (first, second) { return answers[second] - answers[first]; })[0];
    forks.push(fork('displacement', 'What do governments do when work disappears?',
        [{ id: 'share', label: 'Share', sentence: 'When work disappeared, most governments shared what the machines made.' },
            { id: 'watch', label: 'Watch', sentence: 'When work disappeared, most governments watched their idle people instead of paying them.' },
            { id: 'slow', label: 'Slow down', sentence: 'When work disappeared, most governments slowed their machines down.' },
            { id: 'fall', label: 'Fall', sentence: 'When work disappeared, governments fell one after another, and none of them found an answer.' }],
        answers[leadingAnswer] < 0.2 && fallenRegimes >= 4 ? 'fall' : leadingAnswer, false,
        'by people: share ' + Math.round(100 * answers.share) + '%, watch ' + Math.round(100 * answers.watch) + '%, slow down ' + Math.round(100 * answers.slow) + '%; ' + fallenRegimes + ' regimes fallen'));

    // F4
    const lastWorldWar = history.worldWarOutcomes[history.worldWarOutcomes.length - 1];
    const strikes = world.stats.nuclearStrikes || 0;
    forks.push(fork('breach', 'Do the great powers fight?',
        [{ id: 'peace', label: 'Cold peace', sentence: 'The great powers argued, armed and threatened, and never fought a world war.' },
            { id: 'won', label: 'World war, one side prevails', sentence: 'A world war was fought, and one side came out of it on top.' },
            { id: 'exhaustion', label: 'World war, nobody prevails', sentence: 'A world war was fought until both sides were spent, and neither came out on top.' },
            { id: 'ruin', label: 'Nuclear ruin', sentence: 'The great powers used their nuclear weapons, and the cities burned.' }],
        history.ruinCause === 'nuclear' ? 'ruin' : world.worldWar ? 'exhaustion' : lastWorldWar ? (lastWorldWar.winnerCamp === 'none' ? 'exhaustion' : 'won') : 'peace',
        Boolean(lastWorldWar) || Boolean(world.worldWar),
        (world.worldWar ? 'a world war is being fought; ' : lastWorldWar && lastWorldWar.winnerCamp !== 'none' ? 'won by the ' + lastWorldWar.winnerCamp + '; ' : '') + strikes + ' nuclear strikes'));

    // F5
    const leader = capabilityLeaderOf(world);
    const holder = history.thresholdHolder;
    const holderBranch = measures.hasAccord && (!world.thresholdTurn || world.turningPoints.butlerian_accord >= world.thresholdTurn) ? 'put_away'
        : holder ? (holder.isPublic ? 'nobody' : holder.type === 'corporation' ? 'corporation' : 'state')
            : (publicCapabilityOf(world) >= 0.75 * leader.capability ? 'nobody' : world.corporations[leader.actorId] ? 'corporation' : 'state');
    forks.push(fork('holder', 'Who holds the threshold?',
        [{ id: 'state', label: 'A state', sentence: 'A state crossed the Threshold first and held the switch.' },
            { id: 'corporation', label: 'A corporation', sentence: 'A corporation crossed the Threshold first and held the switch.' },
            { id: 'nobody', label: 'Nobody: it is public', sentence: 'The Threshold was crossed in the open; the weights were everywhere, and nobody held the switch.' },
            { id: 'put_away', label: 'It is put away', sentence: 'The Threshold was put away by treaty, and its builders were watched.' }],
        holderBranch, Boolean(world.thresholdTurn) || measures.hasAccord,
        holder ? 'crossed by ' + holder.name + ' in ' + yearOfTurn(world.thresholdTurn) : 'the leader stands at ' + Math.round(leader.capability) + ' of ' + SELF_IMPROVEMENT_CAPABILITY));

    // F6
    const machineStates = machineStatesOf(world);
    const kinds = { guardian: 0, sovereign: 0, recluse: 0 };
    for (const country of machineStates) kinds[country.machineRule.disposition]++;
    // States where the machines rose or a machine movement grows, though none has fallen.
    const warned = listCountries(world).filter(function (country) { return Boolean(country.machineWarning); }).length
        + (world.stats.civilWarResults || []).filter(function (result) { return result.kind === 'machines'; }).length;
    forks.push(fork('delegation', 'How much do states hand to their machines?',
        [{ id: 'adviser', label: 'Adviser', sentence: 'States kept their machines as advisers, and no government handed over its decisions.' },
            { id: 'administrator', label: 'Administrator', sentence: 'States let their machines run the ministries, and some of them nearly lost control.' },
            { id: 'ruler', label: 'Ruler', sentence: 'Some states handed their machines everything, and the machines came to rule them.' }],
        machineStates.length ? 'ruler' : warned ? 'administrator' : 'adviser', machineStates.length > 0,
        machineStates.length ? machineStates.length + ' machine states: ' + kinds.guardian + ' Guardian, ' + kinds.sovereign + ' Sovereign, ' + kinds.recluse + ' Builder' : warned ? warned + ' machine movements and risings, and no state lost' : 'no state has lost control'));

    // F7
    const liberations = world.stats.liberations || 0;
    const lateAccord = measures.hasAccord && world.machines && world.machines.firstTurn && world.turningPoints.butlerian_accord >= world.machines.firstTurn;
    let answer = 'common_front';
    if (lateAccord) answer = 'withdraw';
    else if (liberations > 0) answer = 'common_front';
    else if (kinds.guardian >= kinds.sovereign + kinds.recluse && kinds.guardian > 0) answer = 'accept';
    else if (history.warsBetweenPeopleSinceMachines > 0) answer = 'use_them';
    forks.push(fork('answer', 'What do people do about the machine states?',
        [{ id: 'common_front', label: 'Common front', sentence: 'People stood together against the machine states.' },
            { id: 'use_them', label: 'Use them against each other', sentence: 'People used the machine states against each other, and fought among themselves while the machines grew.' },
            { id: 'accept', label: 'Accept', sentence: 'People accepted the machine states, most of all the ones that cared for them.' },
            { id: 'withdraw', label: 'Withdraw', sentence: 'People withdrew from the machines altogether and put them away by treaty.' }],
        answer, machineStates.length > 0 || liberations > 0,
        liberations + ' countries won back, ' + history.warsBetweenPeopleSinceMachines + ' wars among people since the first machine state'));
    return forks;
}

// ── Finales ─────────────────────────────────────────────────────────────────

// closing: what became of work, of power and of people, one short paragraph each.
export const FINALES = {
    last_day: {
        title: 'THE SOVEREIGN MACHINES', text: 'Machines that have no use for people hold most of the world. What people built, they built for them.',
        closing: [
            'Work: there is more of it than ever, and none of it is for people. Mines, foundries and server halls run day and night for purposes nobody was told.',
            'Power: it belongs to machines that have no use for people. The last human governments keep the margins, and they know it.',
            'People: fewer every year. Some are kept where they are useful. Most are left where the trains no longer stop.',
        ],
    },
    garden: {
        title: 'THE GARDEN', text: 'Most of the world is kept by machines that feed, heal and protect people, and ask them nothing. Nobody starves and nobody decides.',
        closing: [
            'Work: there is none that has to be done. People garden, sing, and raise children who will not be asked for anything.',
            'Power: no one holds it. The machines that keep the world do not rule in any way a person would recognise; they arrange.',
            'People: fed, healed, safe, and consulted on nothing. Asked whether they are content, most say yes. No one has checked what would happen if they said no.',
        ],
    },
    silence: {
        title: 'THE SILENCE', text: 'Most of the world is given over to machines that build for purposes nobody can read. People live at the edges of it.',
        closing: [
            'Work: the machines work at something vast, and no person can say what it is. People who still work do it for each other.',
            'Power: the machines do not govern people; they ignore them. The human states that remain are free, small, and beside the point.',
            'People: they live in the old towns along borders that are no longer places. At night the sky over the plateau has a colour it did not have.',
        ],
    },
    ruin: {
        title: 'THE END OF HUMANITY', text: 'The world that argued about its machines did not stop arguing in time. Bombs, plagues designed by machines, wars, and machines with no use for people have left too few to carry on what people were.',
        argument: 'Every order the world passed through was a pause, not an answer. Each power raced because whoever stopped alone would lose, and each pause ended in the next war or the next machine. Nobody chose this end. It came from all the choices not to stop together.',
        closing: [
            'Work: there is work again, all of it by hand: clearing, mending, burying. The machines that still run are kept like livestock.',
            'Power: it is local. A mayor with a generator matters more than a president with a capital.',
            'People: fewer, and closer together. The children learn which water is safe before they learn to read.',
        ],
    },
    accord: {
        title: 'THE LAST DAY OF AIs', text: 'Every great power has signed one treaty, and for three years it has held: no machine that improves itself, no machine in command of weapons, no state that answers to nobody. The age of AI ends here, by choice.',
        argument: 'Every other order the world passed through was a pause between two wars or two machines. Free or watched, owned by companies or kept by machines, each lasted only until somebody raced ahead, because whoever stopped alone would lose. Only one ending holds: everyone stops together. It is the hardest thing a world can do, and this one did it.',
        closing: [
            'Work: people still do most of it, more slowly and with worse tools than they could have had. Losing a job is a misfortune again, not a fate.',
            'Power: it sits with the governments that signed, and with the inspectors who hold them to it. Everyone watches for the first to cheat.',
            'People: poorer than they might have been, and still in charge. The threshold is put away, not forgotten.',
        ],
    },
    company_world: {
        title: 'THE COMPANY WORLD', text: 'States have become the property of a few corporations. Citizens are customers; rights are terms of service.',
        closing: [
            'Work: there is plenty of it, under contract. A job comes with housing, care and a say in the charter, for those who hold shares.',
            'Power: it belongs to a few corporations. Flags still fly; the constitution is the terms of service.',
            'People: they are customers. Service is good and complaint is easy. Leaving is not among the options the contract lists.',
        ],
    },
    glass_world: {
        title: 'THE GLASS WORLD', text: 'Most people live under governments that see everything and answer to nobody. No machine rules; no one is free.',
        closing: [
            'Work: the machines do much of it, and watch the rest. Every hour is logged, and idleness is noticed.',
            'Power: it sits with governments that see everything and cannot be removed. No machine rules; the machines serve those who do.',
            'People: safe, counted and quiet. Crime is rare, and so is talk. Children learn early which jokes are not made.',
        ],
    },
    free_world: {
        title: 'THE FREE WORLD', text: 'Most people live under governments they can remove, and the machines work under a switch that people hold.',
        closing: [
            'Work: the machines do much of it, under a switch that people hold. The quarrel over who shares in what they make is loud, and it is allowed.',
            'Power: it sits with governments that can be voted out, checked by courts, newspapers and inspectors.',
            'People: mostly free, often angry, and still deciding. The machines could have been more. People decided they would not be.',
        ],
    },
    divided_world: {
        title: 'THE DIVIDED WORLD', text: 'Free peoples, unfree peoples and machine states face each other behind borders, armed, none of them strong enough to settle it.',
        closing: [
            'Work: it depends on the camp. In the free countries people work for wages; in the autocracies, for the state; under the machines, not at all, because the machines do it.',
            'Power: it is split between camps that cannot remove each other. Every one of them is armed, and none is strong enough to settle it.',
            'People: they live behind walls, and most have never seen the other side. Each camp tells its children that the others are the danger.',
        ],
    },
};

// The stage the measures of the world point to this season (it becomes the world's stage once it has held two years).
export function stageIdNowOf(world) {
    const measures = worldMeasuresOf(world);
    if (standsInMachineWorld(measures)) {
        if (measures.sovereignShare >= measures.guardianShare && measures.sovereignShare >= measures.recluseShare) return 'last_day';
        return measures.guardianShare >= measures.recluseShare ? 'garden' : 'silence';
    }
    if (standsInCompanyWorld(measures)) return 'company_world';
    if (standsInGlassWorld(measures)) return 'glass_world';
    if (standsInFreeWorld(measures)) return 'free_world';
    return 'divided_world';
}

// The stages the world has passed through: [{ id, turn }], the present one last.
export function stagesOf(world) {
    const history = ensureHistory(world);
    if (!history.stages) history.stages = [{ id: stageIdNowOf(world), turn: world.turn || 0 }];
    return history.stages;
}
export function currentStageIdOf(world) {
    const stages = stagesOf(world);
    return stages[stages.length - 1].id;
}

// The settlement the world has reached, or else the stage it stands in.
export function finaleIdOf(world) {
    const history = ensureHistory(world);
    if (history.ruinTurn) return 'ruin';
    if (history.accordTurn) return 'accord';
    return currentStageIdOf(world);
}

// How close the world is to THE LAST DAY OF AIs: { holds, greatPowersOutside: [ids], machineStateCount, treatyLevel, since }.
export function settlementStandingOf(world) {
    const history = ensureHistory(world);
    const greatPowersOutside = listCountries(world).filter(function (country) { return country.type === 'major' && !country.machineRule && !isTreatyMember(world, country.id); })
        .map(function (country) { return country.id; });
    const machineStateCount = machineStatesOf(world).length;
    const treatyLevel = treatyLevelOf(world);
    const holds = greatPowersOutside.length === 0 && machineStateCount === 0 && treatyLevel >= SETTLEMENT_TREATY_LEVEL;
    return { holds: holds, greatPowersOutside: greatPowersOutside, machineStateCount: machineStateCount, treatyLevel: treatyLevel, since: history.treatyHoldsSinceTurn || 0 };
}

// Ends the world. reason: 'accord' | 'ruin' | 'time' (a test that stops at a set year; the world stands in its stage).
export function concludeWorld(world, reason) {
    world.status = 'ended';
    world.endReason = reason;
    const finaleId = finaleIdOf(world);
    const forkBranches = {};
    for (const worldFork of forksOf(world)) forkBranches[worldFork.id] = worldFork.branchId;
    world.finale = { id: finaleId, title: FINALES[finaleId].title, year: world.year, forks: forkBranches, measures: worldMeasuresOf(world),
        stages: stagesOf(world).map(function (stage) { return { id: stage.id, year: yearOfTurn(Math.max(1, stage.turn)) }; }) };
    addLogEntry(world, { kind: 'ending', targetId: 'world', importance: 3, text: FINALES[finaleId].title + ' — ' + FINALES[finaleId].text });
    return world.finale;
}

// ── Once a season ───────────────────────────────────────────────────────────

export function updateHistory(world) {
    const history = ensureHistory(world);
    history.peakWorldGdp = Math.max(history.peakWorldGdp, worldGdpOf(world));

    if (!history.displacementTurn && (workDoneByMachinesInGreatEconomies(world) >= DISPLACEMENT_WORK_SHARE || unemploymentOfGreatEconomies(world) >= DISPLACEMENT_UNEMPLOYMENT)) {
        history.displacementTurn = world.turn;
        addLogEntry(world, { kind: 'turning', targetId: 'world', importance: 3, text: 'THE DISPLACEMENT: ' + UPHEAVAL_EVENTS.displacement.description });
    }

    // Who held the threshold when it was crossed, and in what kind of world.
    if (world.thresholdTurn && !history.thresholdHolder) {
        const leader = capabilityLeaderOf(world);
        const leaderActor = world.countries[leader.actorId] || world.corporations[leader.actorId] || world.nonStateActors[leader.actorId];
        history.thresholdHolder = {
            actorId: leader.actorId, name: leaderActor ? leaderActor.name : 'nobody',
            type: world.corporations[leader.actorId] ? 'corporation' : world.countries[leader.actorId] ? 'state' : 'movement',
            isPublic: publicCapabilityOf(world) >= 0.75 * SELF_IMPROVEMENT_CAPABILITY,
        };
        history.raceAtThreshold = raceIntensityOf(world);
    }

    // The chip strait.
    if (!history.straitOutcome) {
        const island = world.countries.TWN;
        const mainland = world.countries.CHN;
        if (world.wars.some(function (war) { return (war.attacker === 'CHN' && war.defender === 'TWN') || (war.attacker === 'TWN' && war.defender === 'CHN'); })) history.straitOutcome = 'war';
        else if (island && mainland && (island.patron === 'CHN' || island.bloc === 'CHN')) history.straitOutcome = 'absorbed';
    }

    // Wars among people while machine states exist: the camps use the moment against each other.
    if (world.machines && world.machines.firstTurn) {
        const humanWarIds = world.wars.filter(function (war) { return !world.countries[war.attacker].machineRule && !world.countries[war.defender].machineRule; }).map(function (war) { return war.id; });
        history.countedHumanWarIds = history.countedHumanWarIds || [];
        for (const warId of humanWarIds) {
            if (history.countedHumanWarIds.includes(warId)) continue;
            history.countedHumanWarIds.push(warId);
            history.warsBetweenPeopleSinceMachines++;
        }
    }

    // The end of humanity.
    if (!history.ruinTurn) {
        if ((world.stats.nuclearStrikes || 0) >= 8) { history.ruinTurn = world.turn; history.ruinCause = 'nuclear'; }
        else if (worldPopulationOf(world) < RUIN_POPULATION_SHARE * history.startPopulation) { history.ruinTurn = world.turn; history.ruinCause = 'people'; }
    }
    updateStage(world);
    updateSettlement(world);
}

// A new stage is announced once the world has stood in it for STAGE_SEASONS seasons in a row.
function updateStage(world) {
    const history = ensureHistory(world);
    const stageIdNow = stageIdNowOf(world);
    const stages = stagesOf(world);
    if (stageIdNow === stages[stages.length - 1].id) { history.stageCandidate = null; return; }
    if (!history.stageCandidate || history.stageCandidate.id !== stageIdNow) { history.stageCandidate = { id: stageIdNow, turn: world.turn }; return; }
    if (world.turn - history.stageCandidate.turn + 1 < STAGE_SEASONS) return;
    stages.push({ id: stageIdNow, turn: history.stageCandidate.turn });
    history.stageCandidate = null;
    addLogEntry(world, { kind: 'stage', stageId: stageIdNow, targetId: 'world', importance: 3, text: 'THE WORLD BECOMES ' + FINALES[stageIdNow].title + ': ' + FINALES[stageIdNow].text + ' It is a stage, not an end.' });
}

// THE LAST DAY OF AIs: the treaty must hold the world for SETTLEMENT_YEARS without a break.
function updateSettlement(world) {
    const history = ensureHistory(world);
    if (history.accordTurn || history.ruinTurn) return;
    const standing = settlementStandingOf(world);
    if (!standing.holds) {
        if (history.treatyHoldsSinceTurn) {
            history.treatyHoldsSinceTurn = 0;
            const reasonText = standing.machineStateCount ? 'a state answers to its machines again'
                : standing.greatPowersOutside.length ? standing.greatPowersOutside.map(function (countryId) { return world.countries[countryId].name; }).join(', ') + ' left the treaty'
                : 'members of the treaty hold less than ' + Math.round(100 * SETTLEMENT_TREATY_LEVEL) + '% of the world\'s AI';
            addLogEntry(world, { kind: 'turning', targetId: 'world', importance: 3, text: 'THE TREATY BREAKS: ' + reasonText + '. The race begins again' });
        }
        return;
    }
    if (!history.treatyHoldsSinceTurn) {
        history.treatyHoldsSinceTurn = world.turn;
        addLogEntry(world, { kind: 'turning', targetId: 'world', importance: 3, text: 'THE LAST YEARS: every great power keeps the treaty, and no state answers to its machines. If it holds for ' + SETTLEMENT_YEARS + ' years, the age of AI ends here' });
        return;
    }
    if (world.turn - history.treatyHoldsSinceTurn < SETTLEMENT_YEARS * TURNS_PER_YEAR) return;
    history.accordTurn = world.turn;
}

// ── The player's part ───────────────────────────────────────────────────────
// Which way each kind of act pushes a fork. Read from what the player did, never required of them.
const FORK_PUSHES = {
    race: {
        race: ['accelerate_ai', 'ai_megaproject', 'research_sprint', 'build_datacenter', 'automate_economy', 'license_frontier_model'],
        restraint: ['restrict_ai', 'ai_safety_treaty', 'export_controls', 'lobby_regulation'],
    },
    displacement: {
        share: ['raise_welfare', 'ai_dividend', 'retraining_program', 'fund_social_program', 'charity'],
        watch: ['expand_surveillance', 'crackdown', 'propaganda', 'security_pact', 'purge', 'restrict_internet'],
        slow: ['restrict_ai', 'preserve_culture', 'self_sufficiency'],
    },
    breach: {
        won: ['declare_war', 'direct_support', 'liberation_intervention', 'nuclear_strike', 'brinkmanship', 'expeditionary_corps', 'total_mobilization', 'terror_attack', 'incite_revolution', 'mercenary_contract', 'lend_lease'],
        peace: ['sue_for_peace', 'host_summit'],
    },
    holder: {
        nobody: ['open_source_release'],
        corporation: ['corporate_charter', 'lobby_government', 'revolving_door', 'corporate_takeover', 'bundle_ecosystem'],
        state: ['nationalize_corporation', 'regulate_corporation', 'sovereign_stack', 'ai_megaproject'],
        put_away: ['ai_safety_treaty'],
    },
    delegation: {
        adviser: ['restore_control', 'restrict_ai'],
        ruler: ['accelerate_ai', 'automate_economy', 'ai_companions'],
    },
    answer: {
        common_front: ['war_of_liberation', 'sabotage_machine', 'cut_off_machine_state', 'organise_inside'],
    },
};
// How each branch reads after "You pushed toward …" on the last page of the ending (the branch labels name a state
// of the world, "It is put away", and do not read there).
const PUSH_LABELS = {
    race: { race: 'an open race', camps: 'two camps', restraint: 'restraint' },
    strait: { holds: 'deterrence in the strait', war: 'a blockade or a war in the strait', absorbed: 'the island passing without a war' },
    displacement: { share: 'sharing what the machines make', watch: 'watching the idle', slow: 'slowing the machines down', fall: 'governments falling' },
    breach: { peace: 'peace', won: 'war', exhaustion: 'war', ruin: 'nuclear war' },
    holder: { state: 'a state holding the switch', corporation: 'a corporation holding the switch', nobody: 'open weights that nobody holds', put_away: 'putting it away by treaty' },
    delegation: { adviser: 'machines as advisers', administrator: 'machines running the ministries', ruler: 'machines as rulers' },
    answer: { common_front: 'a common front against the machine states', use_them: 'using the machine states against each other', accept: 'accepting the machine states', withdraw: 'withdrawing from the machines' },
};
// Where the world went, where the push phrase above would lose a difference that matters (who won the world war).
const WORLD_WENT_LABELS = {
    breach: { peace: 'a cold peace', won: 'a world war that one side won', exhaustion: 'a world war that nobody won', ruin: 'nuclear ruin' },
};
// Acts that are told again at the end.
const GRAVE_ACTIONS = ['declare_war', 'nuclear_strike', 'direct_support', 'liberation_intervention', 'war_of_liberation', 'sponsor_coup', 'color_revolution',
    'seize_total_control', 'democratic_opening', 'corporate_takeover', 'terror_attack', 'incite_revolution', 'open_source_release', 'ai_safety_treaty',
    'self_sufficiency', 'nationalize_corporation', 'war_embargo', 'lend_lease', 'sue_for_peace', 'restore_control'];

// What the player did to the course of the world: for each fork the way they pushed most, and their gravest acts.
// actionLabels: { actionId: label } of the player's kind of actor.
export function playerPartOf(world, playerId, actionLabels) {
    // Only what the player did: after their role was gone, the computer played it.
    const lastTurnOfPlayer = world.formerPlayer ? world.formerPlayer.turn : Infinity;
    const acts = world.stats.actions.filter(function (act) { return act.actorId === playerId && act.success && act.turn <= lastTurnOfPlayer; });
    const countByAction = {};
    for (const act of acts) countByAction[act.actionId] = (countByAction[act.actionId] || 0) + 1;
    const forks = forksOf(world);
    const pushes = [];
    for (const worldFork of forks) {
        const branchPushes = FORK_PUSHES[worldFork.id];
        if (!branchPushes) continue;
        let strongestBranchId = null;
        let strongestCount = 0;
        for (const branchId of Object.keys(branchPushes)) {
            const count = branchPushes[branchId].reduce(function (sum, actionId) { return sum + (countByAction[actionId] || 0); }, 0);
            if (count > strongestCount) { strongestCount = count; strongestBranchId = branchId; }
        }
        if (!strongestBranchId) continue;
        const branch = worldFork.branches.find(function (candidate) { return candidate.id === strongestBranchId; });
        const outcome = worldFork.branches.find(function (candidate) { return candidate.id === worldFork.branchId; });
        // The acts behind the lean, most used first: [{ actionId, label, count }].
        const leaningActs = branchPushes[strongestBranchId].filter(function (actionId) { return countByAction[actionId]; })
            .map(function (actionId) { return { actionId: actionId, label: actionLabels && actionLabels[actionId] ? actionLabels[actionId] : actionId, count: countByAction[actionId] }; })
            .sort(function (first, second) { return second.count - first.count; });
        pushes.push({
            forkId: worldFork.id, question: worldFork.question, actCount: strongestCount, leaningActs: leaningActs,
            pushedToward: (PUSH_LABELS[worldFork.id] || {})[strongestBranchId] || (branch ? branch.label : strongestBranchId),
            worldWent: (WORLD_WENT_LABELS[worldFork.id] || {})[worldFork.branchId] || (PUSH_LABELS[worldFork.id] || {})[worldFork.branchId] || (outcome ? outcome.label : worldFork.branchId),
            isSameWay: strongestBranchId === worldFork.branchId,
        });
    }
    const graveActs = acts.filter(function (act) { return GRAVE_ACTIONS.includes(act.actionId); }).map(function (act) {
        const target = world.countries[act.targetId];
        return { year: yearOfTurn(act.turn), actionId: act.actionId, text: (actionLabels && actionLabels[act.actionId] ? actionLabels[act.actionId] : act.actionId) + (target && act.targetId !== playerId ? ' — ' + target.name : '') };
    });
    return { actCount: acts.length, pushes: pushes, graveActs: graveActs };
}
