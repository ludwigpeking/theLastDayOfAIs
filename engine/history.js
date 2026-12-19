// The course of the world: its three ages, the events of the middle one, the forks at which it turns, and the
// finale it ends in. Everything here is read from the state of the world; nothing is scripted.
// Pure rules on the world object; no DOM.
import { listCountries, addLogEntry, clamp, START_YEAR, TURNS_PER_YEAR } from './world.js';
import { machineSharesOf, machineStatesOf } from './machines.js';
import { capabilityLeaderOf, publicCapabilityOf, raceIntensityOf, SELF_IMPROVEMENT_CAPABILITY } from './capability.js';
import { aiUseOf } from './economy.js';
import { freePopulationShareOf, worldGdpOf, worldPopulationOf, capturedGdpShareOf, isFree } from './victory.js';

// ── Ages and events ─────────────────────────────────────────────────────────

export const AGES = {
    boom: { numeral: 'I', name: 'THE LONG BOOM', description: 'Little conflict, much building. Every power grows and reaches for the same machines.' },
    upheaval: { numeral: 'II', name: 'THE UPHEAVAL', description: 'Three things happen at once and drive each other: work disappears, war returns, and the machine that improves itself is built.' },
    reckoning: { numeral: 'III', name: 'THE RECKONING', description: 'Somewhere a state no longer answers to people. People unite against the machines, use them against each other, or accept them. The world settles.' },
};

export const UPHEAVAL_EVENTS = {
    displacement: { name: 'The Displacement', description: 'Machines now do a fifth of the work of the great economies. Governments must answer: share, watch, slow down, or fall.' },
    breach: { name: 'The Breach', description: 'A regime in trouble at home has opened a quarrel it had put off. War is back, and it is cheap.' },
    threshold: { name: 'The Threshold', description: 'Somebody has built a system that improves itself. Whose it is, and under what rules, is decided now.' },
};

// The Displacement has begun when machines do this share of the work of the great economies (AI adoption times the
// capability of the AI at work, weighted by the size of the economies), or when this share of their people is out of work.
const DISPLACEMENT_WORK_SHARE = 0.2;
const DISPLACEMENT_UNEMPLOYMENT = 0.09;
// The Ruin: the eighth nuclear strike, or this share of the world's people or of its largest economy lost.
const RUIN_POPULATION_SHARE = 0.75;
const RUIN_ECONOMY_SHARE = 0.55;
// At the end of the game machines "hold the world" with this share of its economy (during the game: 66%, in machines.js).
const MACHINE_WORLD_SHARE = 0.45;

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
    return { populationShare: humanPeople > 0 ? autocraticPeople / humanPeople : 0, surveillance: autocraticPeople > 0 ? surveillanceWeighted / autocraticPeople : 0 };
}

function corporateHoldOf(world) {
    let capturedShare = 0;
    for (const corporation of Object.values(world.corporations)) capturedShare += capturedGdpShareOf(world, corporation);
    // States that have become the property of their companies (anarcho-liberal by buy-out) count as held.
    let companyStateGdp = 0;
    for (const country of humanStatesOf(world)) if (country.regime === 'alib') companyStateGdp += country.gdp;
    return clamp(capturedShare + companyStateGdp / worldGdpOf(world), 0, 1);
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
        corporateHold: corporateHoldOf(world), meanAiPolicy: humanGdp > 0 ? policyWeighted / humanGdp : 0,
        hasAccord: Boolean(world.turningPoints && world.turningPoints.butlerian_accord !== undefined),
        aiRisk: world.globals.aiRisk, treatyLevel: world.globals.treatyLevel || 0,
    };
}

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
        [{ id: 'race', label: 'Open race' }, { id: 'camps', label: 'Two camps' }, { id: 'restraint', label: 'Restraint' }],
        treaty >= 0.3 || race < -0.05 ? 'restraint' : race > 0.3 ? 'race' : 'camps', Boolean(world.thresholdTurn),
        'AI policy of the great economies ' + (race >= 0 ? '+' : '') + race.toFixed(2) + ', treaties ' + Math.round(100 * treaty) + '%'));

    // F2
    forks.push(fork('strait', 'Who controls the chip strait?',
        [{ id: 'holds', label: 'Deterrence holds' }, { id: 'war', label: 'Blockade or war' }, { id: 'absorbed', label: 'Absorbed without war' }],
        history.straitOutcome || 'holds', Boolean(history.straitOutcome), ''));

    // F3
    const answers = displacementAnswersOf(world);
    const fallenRegimes = world.stats.regimeChanges.filter(function (change) { return history.displacementTurn && change.turn >= history.displacementTurn; }).length;
    const leadingAnswer = ['share', 'watch', 'slow'].sort(function (first, second) { return answers[second] - answers[first]; })[0];
    forks.push(fork('displacement', 'What do governments do when work disappears?',
        [{ id: 'share', label: 'Share' }, { id: 'watch', label: 'Watch' }, { id: 'slow', label: 'Slow down' }, { id: 'fall', label: 'Fall' }],
        answers[leadingAnswer] < 0.2 && fallenRegimes >= 4 ? 'fall' : leadingAnswer, false,
        'by people: share ' + Math.round(100 * answers.share) + '%, watch ' + Math.round(100 * answers.watch) + '%, slow down ' + Math.round(100 * answers.slow) + '%; ' + fallenRegimes + ' regimes fallen'));

    // F4
    const lastWorldWar = history.worldWarOutcomes[history.worldWarOutcomes.length - 1];
    const strikes = world.stats.nuclearStrikes || 0;
    forks.push(fork('breach', 'Do the great powers fight?',
        [{ id: 'peace', label: 'Cold peace' }, { id: 'won', label: 'World war, one side wins' }, { id: 'exhaustion', label: 'World war, nobody wins' }, { id: 'ruin', label: 'Nuclear ruin' }],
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
        [{ id: 'state', label: 'A state' }, { id: 'corporation', label: 'A corporation' }, { id: 'nobody', label: 'Nobody: it is public' }, { id: 'put_away', label: 'It is put away' }],
        holderBranch, Boolean(world.thresholdTurn) || measures.hasAccord,
        holder ? 'crossed by ' + holder.name + ' in ' + yearOfTurn(world.thresholdTurn) : 'the leader stands at ' + Math.round(leader.capability) + ' of ' + SELF_IMPROVEMENT_CAPABILITY));

    // F6
    const machineStates = machineStatesOf(world);
    const kinds = { guardian: 0, sovereign: 0, recluse: 0 };
    for (const country of machineStates) kinds[country.machineRule.disposition]++;
    const warned = listCountries(world).filter(function (country) { return Boolean(country.machineWarning); }).length;
    forks.push(fork('delegation', 'How much do states hand to their machines?',
        [{ id: 'adviser', label: 'Adviser' }, { id: 'administrator', label: 'Administrator' }, { id: 'ruler', label: 'Ruler' }],
        machineStates.length ? 'ruler' : warned ? 'administrator' : 'adviser', machineStates.length > 0,
        machineStates.length ? machineStates.length + ' machine states: ' + kinds.guardian + ' Guardian, ' + kinds.sovereign + ' Sovereign, ' + kinds.recluse + ' Recluse' : warned ? warned + ' states under a loss-of-control warning' : 'no state has lost control'));

    // F7
    const liberations = world.stats.liberations || 0;
    const lateAccord = measures.hasAccord && world.machines && world.machines.firstTurn && world.turningPoints.butlerian_accord >= world.machines.firstTurn;
    let answer = 'common_front';
    if (lateAccord) answer = 'withdraw';
    else if (liberations > 0) answer = 'common_front';
    else if (kinds.guardian >= kinds.sovereign + kinds.recluse && kinds.guardian > 0) answer = 'accept';
    else if (history.warsBetweenPeopleSinceMachines > 0) answer = 'use_them';
    forks.push(fork('answer', 'What do people do about the machine states?',
        [{ id: 'common_front', label: 'Common front' }, { id: 'use_them', label: 'Use them against each other' }, { id: 'accept', label: 'Accept' }, { id: 'withdraw', label: 'Withdraw' }],
        answer, machineStates.length > 0 || liberations > 0,
        liberations + ' countries won back, ' + history.warsBetweenPeopleSinceMachines + ' wars among people since the first machine state'));
    return forks;
}

// ── Finales ─────────────────────────────────────────────────────────────────

export const FINALES = {
    last_day: { title: 'THE LAST DAY', text: 'Machines that have no use for people hold most of the world. What people built, they built for them.' },
    garden: { title: 'THE GARDEN', text: 'Most of the world is kept by machines that feed, heal and protect people, and ask them nothing. Nobody starves and nobody decides.' },
    silence: { title: 'THE SILENCE', text: 'Most of the world is given over to machines that build for purposes nobody can read. People live at the edges of it.' },
    ruin: { title: 'THE RUIN', text: 'The world that argued about its machines has burned or broken before the argument ended. The survivors are counted.' },
    accord: { title: 'THE ACCORD', text: 'Frightened by what it had built, humanity agreed, for once, to stop. The threshold is put away. It is a slower world, and a human one.' },
    company_world: { title: 'THE COMPANY WORLD', text: 'States have become the property of a few corporations. Citizens are customers; rights are terms of service.' },
    glass_world: { title: 'THE GLASS WORLD', text: 'Most people live under governments that see everything and answer to nobody. No machine rules; no one is free.' },
    free_world: { title: 'THE FREE WORLD', text: 'Most people live under governments they can remove, and the machines work under a switch that people hold.' },
    divided_world: { title: 'THE DIVIDED WORLD', text: 'Free peoples, unfree peoples and machine states face each other behind borders, armed, none of them able to win.' },
};

// Which finale the world stands in now, read from its measures.
export function finaleIdOf(world) {
    const history = ensureHistory(world);
    const measures = worldMeasuresOf(world);
    if (history.ruinTurn) return 'ruin';
    if (measures.machineShare >= MACHINE_WORLD_SHARE) {
        if (measures.sovereignShare >= measures.guardianShare && measures.sovereignShare >= measures.recluseShare) return 'last_day';
        return measures.guardianShare >= measures.recluseShare ? 'garden' : 'silence';
    }
    if (measures.hasAccord && measures.meanAiPolicy <= -0.15) return 'accord';
    if (measures.corporateHold >= 0.3) return 'company_world';
    if (measures.autocracyPopulationShare >= 0.6 && measures.autocracySurveillance >= 55) return 'glass_world';
    if (measures.freePopulationShare >= 0.6 && measures.machineShare < 0.2) return 'free_world';
    return 'divided_world';
}

// Ends the world in its finale. reason: 'time' | 'machine_dominion' | 'ruin'
export function concludeWorld(world, reason) {
    world.status = 'ended';
    world.endReason = reason;
    const finaleId = finaleIdOf(world);
    const forkBranches = {};
    for (const worldFork of forksOf(world)) forkBranches[worldFork.id] = worldFork.branchId;
    world.finale = { id: finaleId, title: FINALES[finaleId].title, year: world.year, forks: forkBranches, measures: worldMeasuresOf(world) };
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

    // The Ruin.
    if (!history.ruinTurn) {
        if ((world.stats.nuclearStrikes || 0) >= 8) { history.ruinTurn = world.turn; history.ruinCause = 'nuclear'; }
        else if (worldPopulationOf(world) < RUIN_POPULATION_SHARE * history.startPopulation) { history.ruinTurn = world.turn; history.ruinCause = 'people'; }
        else if (worldGdpOf(world) < RUIN_ECONOMY_SHARE * history.peakWorldGdp) { history.ruinTurn = world.turn; history.ruinCause = 'collapse'; }
    }
}

// ── The player's part ───────────────────────────────────────────────────────
// Which way each kind of act pushes a fork. Read from what the player did, never required of them.
const FORK_PUSHES = {
    race: {
        race: ['accelerate_ai', 'ai_megaproject', 'fund_research', 'research_sprint', 'build_datacenter', 'automate_economy', 'license_frontier_model'],
        restraint: ['restrict_ai', 'ai_safety_treaty', 'export_controls'],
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
        common_front: ['war_of_liberation', 'sabotage_machine'],
    },
};
const PUSH_LABELS = { breach: { won: 'War', peace: 'Peace' } };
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
        pushes.push({
            forkId: worldFork.id, question: worldFork.question, actCount: strongestCount,
            pushedToward: (PUSH_LABELS[worldFork.id] || {})[strongestBranchId] || (branch ? branch.label : strongestBranchId),
            worldWent: outcome ? outcome.label : worldFork.branchId, isSameWay: strongestBranchId === worldFork.branchId,
        });
    }
    const graveActs = acts.filter(function (act) { return GRAVE_ACTIONS.includes(act.actionId); }).map(function (act) {
        const target = world.countries[act.targetId];
        return { year: yearOfTurn(act.turn), actionId: act.actionId, text: (actionLabels && actionLabels[act.actionId] ? actionLabels[act.actionId] : act.actionId) + (target && act.targetId !== playerId ? ' — ' + target.name : '') };
    });
    return { actCount: acts.length, pushes: pushes, graveActs: graveActs };
}
