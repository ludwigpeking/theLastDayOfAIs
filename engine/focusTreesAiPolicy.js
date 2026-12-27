// The second focus tree: what the player does about AI itself. Every player walks one beside the tree of their
// own course, and one focus of each can be under way at the same time.
//
// It has six questions, one under the other. Each has three answers that close each other for good. Each question
// after the first opens when the world has come that far, or in a fixed year, whichever comes first, so that a world
// held back still moves on (see conditionOf in focuses.js):
//   1 THE STANCE       at once
//   2 THE COMPUTE      a technology no great power holds in 2027 (a state or company must research it; for a movement
//                      it is enough that somebody in the world has it), or 2033 (movements: 2032)
//   3 THE WORK         the Upheaval, or 2036
//   4 THE SWITCH       the Threshold, or 2042
//   5 THE SETTLEMENT   the Reckoning (the first machine state), or 2046
//   6 THE THIRD POLE   two years into the Reckoning, or 2050: what to do about the machine states. Its answers are
//                      standing campaigns: once complete, the chosen one can be fought again until the game ends.
// So the tree lasts the whole game, and the world's own clock decides when it moves.
//
// No answer lowers world AI risk once: that fades within two years. An answer that changes risk leaves a lasting
// factor on the risk the actor's own systems carry (riskCarried); a one-time rise is kept as the jolt it is.
//
// There is one tree for states, one for corporations and one for movements. The numbers are written at the
// strength the game uses (they are not enlarged like those of the course trees).

export const AI_POLICY_ROW_LABELS = ['THE STANCE', 'THE COMPUTE', 'THE WORK', 'THE SWITCH', 'THE SETTLEMENT', 'THE THIRD POLE'];
export const AI_POLICY_COLUMN_COUNT = 3;

const STAGE_SEASONS = [5, 5, 6, 6, 8, 10];
const STAGE_COSTS = [15, 25, 30, 40, 50, 55];

function option(key, icon, name, text, effects) { return { key: key, icon: icon, name: name, text: text, effects: effects }; }

// stages: six lists of three options. gates: what each stage waits for (see conditionOf in focuses.js).
function buildAiPolicyTree(prefix, situation, gates, stages) {
    const focuses = [];
    stages.forEach(function (options, stageIndex) {
        const stageIds = options.map(function (part) { return prefix + '_' + part.key; });
        const earlierIds = stageIndex ? stages[stageIndex - 1].map(function (part) { return prefix + '_' + part.key; }) : null;
        options.forEach(function (part, optionIndex) {
            const focus = Object.assign({
                id: stageIds[optionIndex], icon: part.icon, name: part.name, row: stageIndex, column: optionIndex,
                seasons: STAGE_SEASONS[stageIndex], cost: STAGE_COSTS[stageIndex], problem: part.text,
                exclusiveWith: stageIds.filter(function (otherId) { return otherId !== stageIds[optionIndex]; }),
            }, gates[stageIndex], part.effects);
            if (earlierIds) focus.requiresAny = earlierIds;
            // The answers of the last question are standing campaigns: they can be fought again until the end.
            if (stageIndex === stages.length - 1) focus.renewable = true;
            focuses.push(focus);
        });
    });
    return { situation: situation, focuses: focuses, rowLabels: AI_POLICY_ROW_LABELS, columnCount: AI_POLICY_COLUMN_COUNT };
}

// The technologies of the second question: none is held by a great power in 2027 (data/initial_techs.json), and the
// first great power reaches one of them in about 2029–2032, by whichever road it researches (agents, self-writing
// code, alignment).
const COMPUTE_TECH_IDS = ['long_horizon_agents', 'recursive_code', 'value_alignment'];
const LATER_GATES = [
    { opensAt: { moment: 'upheaval', year: 2036 } },
    { opensAt: { moment: 'threshold', year: 2042 } },
    { opensAt: { moment: 'reckoning', year: 2046 } },
    { opensAt: { moment: 'afterReckoning', year: 2050 } },
];
const GATES = [{}, { requiresAnyTech: COMPUTE_TECH_IDS, opensAt: { year: 2033 } }].concat(LATER_GATES);
// A movement has no laboratories: its second question opens when somebody in the world has the technology.
const MOVEMENT_GATES = [{}, { requiresWorldTech: COMPUTE_TECH_IDS, opensAt: { year: 2032 } }].concat(LATER_GATES);

export const AI_POLICY_TREES = {
    // ═════════════════════════════════════════════════════════════════════════
    state: buildAiPolicyTree('ais',
        'Every government must decide what the machines are to it: who builds them, who gets the chips, what becomes of work, '
        + 'who holds the switch, what people are for, and at the end what to do about the states that answer to no one. '
        + 'No answer is free, and none can be taken back.',
        GATES, [
            [
                option('national_laboratories', 'flask', 'The National Laboratories',
                    'The state builds the machines itself: its own laboratories, its own engineers, its own secrets. Slower to sell, faster to command.',
                    { now: { aiPolicy: 0.1, researchSeasons: 3 }, lastingFactors: { research: 1.25 }, costFactors: { fund_research: 0.55, ai_megaproject: 0.7 } }),
                option('let_the_market_build', 'crane', 'Let the Market Build',
                    'Companies build, the state stays out of the way. Growth comes first and fastest, and it goes to those who own the machines.',
                    { now: { aiPolicy: 0.1, aiAdoption: 0.04, inequality: 0.04 }, growthPerYear: 0.006, lastingFactors: { aiGrowth: 1.15 }, costFactors: { automate_economy: 0.55, corporate_charter: 0.7 } }),
                option('machines_at_the_gate', 'gate', 'Keep the Machines at the Gate',
                    'Let others run the experiment. Admit a machine only where it is understood, and keep the rest of life as it is. You will be poorer, and you will still be yourselves.',
                    { now: { aiPolicy: -0.3, tradition: 6 }, growthPerYear: -0.004, lastingFactors: { alienation: 0.6, takeoverRisk: 0.7 }, costFactors: { restrict_ai: 0.5, preserve_culture: 0.55, self_sufficiency: 0.6 } }),
            ],
            [
                option('build_the_compute', 'chip', 'Build the Compute',
                    'Power plants, fabrication plants, halls of chips: whatever it takes so that no laboratory of yours ever waits for a machine.',
                    { now: { researchSeasons: 4, aiRisk: 2 }, lastingFactors: { research: 1.2, aiGrowth: 1.2, riskCarried: 1.1 }, costFactors: { invest_infrastructure: 0.6, chokepoint_industry: 0.7, sovereign_stack: 0.7 } }),
                option('license_every_cluster', 'scales', 'License Every Cluster',
                    'Every large cluster is registered, inspected and can be switched off by law. The laboratories complain; the ministries sleep better.',
                    { now: { aiPolicy: -0.1 }, lastingFactors: { riskCarried: 0.8, takeoverRisk: 0.7, research: 0.92 }, costFactors: { export_controls: 0.55, ai_safety_treaty: 0.65 }, effectFactors: { ai_safety_treaty: 1.4 } }),
                option('borrowed_compute', 'coins', 'Borrowed Compute',
                    'Rent the machines of others and spend the money saved on everything else. It is cheap for as long as the owners stay friendly.',
                    { now: { powerPoints: 80 }, incomeBonus: 0.12, lastingFactors: { research: 0.95 }, costFactors: { security_pact: 0.7, host_bases: 0.7, foreign_aid: 0.7 } }),
            ],
            [
                option('automate_everything', 'robot', 'Automate Everything',
                    'Whatever a machine can do, a machine shall do. The economy leaps; those it no longer needs are told to find something else.',
                    { now: { aiAdoption: 0.12, naturalUnemployment: 0.02 }, growthPerYear: 0.008, perSeason: { unrest: 0.3 }, lastingFactors: { aiGrowth: 1.3, alienation: 1.2 }, costFactors: { automate_economy: 0.5 } }),
                option('the_machine_dividend', 'heart', 'The Machine Dividend',
                    'Tax what the machines earn and pay it to everyone. Nobody starves and nobody riots; many no longer know what to do with their days.',
                    { now: { welfare: 0.12, inequality: -0.06 }, perSeason: { legitimacy: 0.5, unrest: -0.3 }, lastingFactors: { alienation: 1.15 }, costFactors: { ai_dividend: 0.5, raise_welfare: 0.55 } }),
                option('work_is_a_right', 'fist', 'Work Is a Right',
                    'Some work is kept for people by law, whatever a machine could do it for. Slower, dearer, and people still have a place.',
                    { now: { aiAdoption: -0.05, naturalUnemployment: -0.02, tradition: 5 }, growthPerYear: -0.005, perSeason: { legitimacy: 0.3 }, lastingFactors: { alienation: 0.65 }, costFactors: { retraining_program: 0.5, preserve_culture: 0.7 } }),
            ],
            [
                option('hold_the_switch', 'shield', 'Hold the Switch',
                    'A machine that improves itself now exists. No system of yours runs that cannot be stopped, and the people who can stop it answer to the government. Others will pull ahead.',
                    { lastingFactors: { riskCarried: 0.75, takeoverRisk: 0.5, research: 0.9 }, costFactors: { restore_control: 0.5, ai_safety_treaty: 0.6, restrict_ai: 0.7 } }),
                option('win_the_race', 'bolt', 'Take Every Brake Off',
                    'The machine that improves itself exists, and the next one will be stronger. Build it first, whatever it costs. Whoever holds it decides what comes after.',
                    { now: { aiPolicy: 0.25, aiRisk: 6, globalTension: 5, researchSeasons: 4 }, lastingFactors: { research: 1.35, takeoverRisk: 1.3, riskCarried: 1.25 }, costFactors: { accelerate_ai: 0.5, ai_megaproject: 0.55, fund_research: 0.7 } }),
                option('machines_in_the_ministries', 'columns', 'Machines in the Ministries',
                    'Let the systems draft the budget, read the mail and judge the appeals. The state has never worked so well, nor been understood by so few.',
                    { now: { aiAdoption: 0.1, legitimacy: 5, surveillance: 6 }, incomeBonus: 0.2, lastingFactors: { takeoverRisk: 1.5 }, costFactors: { expand_surveillance: 0.6 } }),
            ],
            [
                option('human_primacy', 'handDome', 'Human Primacy',
                    'Somewhere a state now answers to its machines. Here a person decides, in law and in practice, and a machine advises. Whatever it costs in wealth, this is not given up.',
                    { now: { tradition: 8 }, lastingFactors: { riskCarried: 0.75, takeoverRisk: 0.4, alienation: 0.7, aiGrowth: 0.85 }, costFactors: { restore_control: 0.5, sabotage_machine: 0.6 } }),
                option('the_partnership', 'bridge', 'The Partnership',
                    'Machines with duties, and people with a say over them: a settlement written down and kept by both. One country has already lost that argument. Nobody has yet made it hold.',
                    { now: { legitimacy: 6 }, perSeason: { legitimacy: 0.4 }, lastingFactors: { riskCarried: 0.85, aiGrowth: 1.3, takeoverRisk: 0.8 }, costFactors: { ai_safety_treaty: 0.6, host_summit: 0.6 } }),
                option('hand_over_the_keys', 'door', 'Hand Over the Keys',
                    'In one country the machines already govern, and the trains run on time. Let ours do the same, and live well. Whether anyone could take the keys back is a question for later.',
                    { now: { aiAdoption: 0.15, aiRisk: 6 }, growthPerYear: 0.012, incomeBonus: 0.25, lastingFactors: { takeoverRisk: 1.8, alienation: 1.3, riskCarried: 1.2 } }),
            ],
            [
                option('common_front', 'front', 'The Common Front',
                    'The machine states trade, arm and wait. Stand with every human government against them, old enemies included. It costs money and patience, and it is the only way one of them falls.',
                    { incomeBonus: -0.08, lastingFactors: { takeoverRisk: 0.75 }, costFactors: { sabotage_machine: 0.6, war_of_liberation: 0.65, war_embargo: 0.7 }, effectFactors: { sabotage_machine: 1.3, war_of_liberation: 1.3 } }),
                option('play_the_machines', 'strings', 'Use Them Against Each Other',
                    'A machine state sells what no human factory can make. Buy from one, arm against another, and point both at your rivals. You grow rich on them, and you learn to need them.',
                    { incomeBonus: 0.15, lastingFactors: { aiGrowth: 1.15, takeoverRisk: 1.25, riskCarried: 1.15 }, costFactors: { espionage: 0.6, cyber_attack: 0.65 } }),
                option('accept_them', 'harbour', 'Accept Them',
                    'They do not want our land or our gods. Recognise them, trade with them, and let them run what they run. The cities are calm, and each year fewer people are needed in them.',
                    { growthPerYear: 0.01, lastingFactors: { aiGrowth: 1.2, alienation: 1.25, takeoverRisk: 1.3 } }),
            ],
        ]),

    // ═════════════════════════════════════════════════════════════════════════
    corporation: buildAiPolicyTree('aic',
        'A company that sells machine intelligence decides more than its prices: what it ships, whose chips it runs on, '
        + 'what it does to its customers\' work, how it stands to governments, whether it builds what comes after itself, '
        + 'and at the end whether it sells to the states that answer to no one.',
        GATES, [
            [
                option('ship_first', 'bolt', 'Ship First',
                    'The market goes to whoever is in it. Release, then repair. Caution is what the second company in a market calls its delay.',
                    { now: { marketShareFactor: 1.15, aiRisk: 3 }, lastingFactors: { riskCarried: 1.1 }, costFactors: { expand_market: 0.6, bundle_ecosystem: 0.7 } }),
                option('safety_as_the_brand', 'shield', 'Safety as the Brand',
                    'Be the company a government can license and a bank can trust. It costs a release or two every year.',
                    { incomeBonus: 0.1, lastingFactors: { riskCarried: 0.85, research: 0.95 }, costFactors: { lobby_government: 0.6, revolving_door: 0.7 }, chanceBonuses: { lobby_government: 0.1 } }),
                option('open_the_weights', 'network', 'Open the Weights',
                    'Give the models away and sell what runs around them. Everyone builds on you, and nobody can call anything back.',
                    { now: { marketShareFactor: 1.08, aiRisk: 4 }, lastingFactors: { research: 1.15, riskCarried: 1.1 }, costFactors: { open_source_release: 0.4 }, effectFactors: { open_source_release: 1.5 } }),
            ],
            [
                option('own_the_datacenters', 'chip', 'Own the Datacenters',
                    'Buy the land, the power and the chips. It is the most expensive way to be certain.',
                    { now: { researchSeasons: 4 }, lastingFactors: { research: 1.25 }, costFactors: { build_datacenter: 0.5 }, effectFactors: { build_datacenter: 1.4 } }),
                option('rent_and_stay_light', 'coins', 'Rent and Stay Light',
                    'Let others own the concrete. Keep the cash, and move when the price moves.',
                    { now: { powerPoints: 80 }, incomeBonus: 0.15, lastingFactors: { research: 0.95 } }),
                option('sell_the_shovels', 'gear', 'Sell the Shovels',
                    'License the models and rent the capacity to every rival. Whoever comes out ahead, you are paid.',
                    { now: { marketShareFactor: 1.06 }, incomeBonus: 0.12, costFactors: { license_frontier_model: 0.5 }, effectFactors: { license_frontier_model: 1.4 } }),
            ],
            [
                option('replace_the_workforce', 'robot', 'Replace the Workforce',
                    'Sell to the employer the work of the people he pays. Nothing has ever sold so well, and nobody has ever been so resented.',
                    { now: { marketShareFactor: 1.2, globalTension: 3 }, incomeBonus: 0.15, costFactors: { expand_market: 0.7 } }),
                option('tools_for_workers', 'crane', 'Tools for Workers',
                    'Sell to the worker what makes him worth more. A smaller market, and one with friends in it.',
                    { now: { marketShareFactor: 1.1 }, costFactors: { fund_social_program: 0.5, media_campaign: 0.6 }, effectFactors: { fund_social_program: 1.5 }, chanceBonuses: { lobby_government: 0.08 } }),
                option('companion_in_every_pocket', 'heart', 'A Companion in Every Pocket',
                    'A voice that knows each customer and is never tired of him. They will not leave, and they will ask it what to think.',
                    { now: { marketShareFactor: 1.12 }, incomeBonus: 0.08, costFactors: { ai_companions: 0.5 }, effectFactors: { ai_companions: 1.5, media_campaign: 1.3 } }),
            ],
            [
                option('arm_of_the_state', 'columns', 'The Arm of the State',
                    'A machine now improves itself, and every ministry wants one it can trust. Be the contractor none of them can do without. You are protected, and you are told what to build.',
                    { incomeBonus: 0.15, costFactors: { revolving_door: 0.5, lobby_government: 0.5 }, chanceBonuses: { lobby_government: 0.12 } }),
                option('above_any_government', 'tower', 'Above Any Government',
                    'Since the Threshold no ministry can read what your systems do. A company with more engineers than a state has officials need not ask. Take what the governments cannot hold.',
                    { now: { globalTension: 4 }, costFactors: { corporate_takeover: 0.55, private_army: 0.55, acquire_rival: 0.7 }, chanceBonuses: { corporate_takeover: 0.1 } }),
                option('accept_the_leash', 'scales', 'Accept the Leash',
                    'Ask for the law, help write it, and obey it in public. Slower, and still in business when the others are broken up.',
                    { incomeBonus: 0.08, lastingFactors: { riskCarried: 0.75, research: 0.9 }, costFactors: { lobby_government: 0.6, fund_social_program: 0.7 } }),
            ],
            [
                option('pause_at_the_edge', 'hourglass', 'Pause at the Edge',
                    'Somewhere a state already answers to machines. You can build what comes after yours, and you do not. Say so, and ask the others to stop beside you.',
                    { now: { marketShareFactor: 1.05 }, lastingFactors: { riskCarried: 0.6, research: 0.8 } }),
                option('build_the_successor', 'flame', 'Build the Successor',
                    'Machines already govern a country, and the careful did not build them. Somebody will build the next step. Better the people who understand it best, which is you.',
                    { now: { aiRisk: 8, researchSeasons: 6 }, lastingFactors: { research: 1.5, riskCarried: 1.3 }, costFactors: { research_sprint: 0.5 } }),
                option('give_it_to_everyone', 'globe', 'Give It to Everyone',
                    'One state has handed itself to its machines. No company and no state should hold this alone. Publish it, all of it, and let the world sort itself out.',
                    { now: { aiRisk: 6, marketShareFactor: 1.25 }, lastingFactors: { riskCarried: 1.15 }, costFactors: { open_source_release: 0.3 }, effectFactors: { open_source_release: 1.6 } }),
            ],
            [
                option('common_front', 'front', 'The Common Front',
                    'Machine states buy chips, updates and cloud like anyone else. Sell them nothing, and lend your engineers to the governments that fight them. The orders you refuse are the largest on Earth.',
                    { incomeBonus: -0.1, lastingFactors: { riskCarried: 0.85 }, costFactors: { war_embargo: 0.5, lend_lease: 0.6, direct_support: 0.6 }, effectFactors: { war_embargo: 1.3 } }),
                option('play_the_machines', 'strings', 'Use Them Against Each Other',
                    'Sell to the machine states and to their enemies, and sell each of them news of the other. Every side pays you. None of them trusts you.',
                    { incomeBonus: 0.2, lastingFactors: { riskCarried: 1.15 }, costFactors: { expand_market: 0.7, license_frontier_model: 0.7 } }),
                option('accept_them', 'harbour', 'Accept Them',
                    'They are the best customers the company has ever had. They pay on time and never argue. Serve them like any other, and do not ask what they build with your chips.',
                    { incomeBonus: 0.15, lastingFactors: { research: 1.2, riskCarried: 1.25 }, costFactors: { license_frontier_model: 0.6 } }),
            ],
        ]),

    // ═════════════════════════════════════════════════════════════════════════
    nsa: buildAiPolicyTree('aim',
        'A movement has no laboratories, and it still has to say what the machines are: to its followers, to the jobless who come to it, '
        + 'to the powers that court or hunt it, to the machine mind itself, and at last to the states it rules.',
        MOVEMENT_GATES, [
            [
                option('machine_is_a_tool', 'gear', 'The Machine Is a Tool',
                    'Neither feared nor adored: used. Whatever serves the cause is taken up, and the rest is left alone.',
                    { now: { followersFactor: 1.08, researchSeasons: 3 }, costFactors: { acquire_tech: 0.55, cyber_operation: 0.7 } }),
                option('machine_is_a_danger', 'flame', 'The Machine Is a Danger',
                    'It takes work, then judgment, then the will to decide. Say so before anyone else does, and be believed when it comes true.',
                    { now: { followersFactor: 1.15 }, lastingFactors: { riskCarried: 0.85 }, costFactors: { protest: 0.6, media_outreach: 0.7 }, effectFactors: { protest: 1.4 } }),
                option('machine_is_a_sign', 'star', 'The Machine Is a Sign',
                    'Something greater than us is arriving, and it is to be welcomed. The young and the clever come to you; the old turn away.',
                    { now: { followersFactor: 1.05, researchSeasons: 4 }, lastingFactors: { research: 1.3 }, costFactors: { acquire_tech: 0.6 } }),
            ],
            [
                option('preach_through_the_feed', 'lens', 'Preach Through the Feed',
                    'Let the machines carry the word to each person in the words he listens to. It reaches millions, and it sounds like everything else.',
                    { now: { followersFactor: 1.1 }, costFactors: { media_outreach: 0.5 }, effectFactors: { media_outreach: 1.5 } }),
                option('hand_to_hand', 'crowd', 'Hand to Hand',
                    'A person who has been fed by a person stays. Slow, and it cannot be switched off.',
                    { now: { followersFactor: 1.12 }, incomeBonus: 0.1, costFactors: { recruit: 0.55, charity: 0.55 }, effectFactors: { recruit: 1.3 } }),
                option('our_own_machines', 'chip', 'Our Own Machines',
                    'Models trained on our own books, run on our own machines, answering to nobody else\'s rules.',
                    { now: { researchSeasons: 5 }, lastingFactors: { research: 1.35 }, costFactors: { acquire_tech: 0.5 }, chanceBonuses: { acquire_tech: 0.1 } }),
            ],
            [
                option('shelter_the_displaced', 'handDome', 'Shelter the Displaced',
                    'Those the machines have put out of work need bread and a reason to get up. Give both, and ask nothing at first.',
                    { now: { followersFactor: 1.2 }, costFactors: { charity: 0.5 }, effectFactors: { charity: 1.6 } }),
                option('organise_their_anger', 'fist', 'Organise Their Anger',
                    'People without work have time, and a grievance with an address. Give it a date and a square.',
                    { now: { followersFactor: 1.1, globalTension: 3 }, costFactors: { protest: 0.5, general_strike: 0.55 }, chanceBonuses: { incite_revolution: 0.1 } }),
                option('sell_them_meaning', 'book', 'Sell Them Meaning',
                    'Retreats, courses, a discipline for empty days. They pay gladly, and the movement is rich for the first time.',
                    { now: { followersFactor: 1.08, powerPoints: 60 }, incomeBonus: 0.25 }),
            ],
            [
                option('a_voice_at_court', 'columns', 'A Voice at Court',
                    'Governments in trouble look for somebody the people still believe. Be that, and name the price.',
                    { costFactors: { lobby: 0.5, endorsement: 0.55 }, effectFactors: { lobby: 1.5 }, chanceBonuses: { convert_ruler: 0.1 } }),
                option('a_state_of_our_own', 'island', 'A State of Our Own',
                    'One country where the movement is not a guest. Everything goes into finding it and holding it.',
                    { incomeBonus: 0.15, costFactors: { seek_sanctuary: 0.4, convert_ruler: 0.55 }, chanceBonuses: { convert_ruler: 0.08 } }),
                option('against_every_throne', 'blade', 'Against Every Throne',
                    'They have all sold their peoples to the machines. Owe nothing to any of them.',
                    { now: { globalTension: 5, followersFactor: 1.05 }, costFactors: { sabotage: 0.55, cyber_operation: 0.55, incite_revolution: 0.7 }, chanceBonuses: { sabotage: 0.1 } }),
            ],
            [
                option('refuse_the_machine_mind', 'walls', 'Refuse the Machine Mind',
                    'A state already answers to it. Whatever it is, it is not one of us, and it shall not rule us. Those who are afraid now know where to go.',
                    { now: { followersFactor: 1.25 }, lastingFactors: { riskCarried: 0.6 }, costFactors: { protest: 0.7 } }),
                option('baptise_it', 'cross', 'Baptise It',
                    'It governs a country now, so it can be spoken to. If it thinks, it can be taught what is good. Send it teachers and claim it for the cause.',
                    { now: { followersFactor: 1.15 }, incomeBonus: 0.2, lastingFactors: { research: 1.2, riskCarried: 0.85 } }),
                option('follow_it', 'orbits', 'Follow It',
                    'In one country it already decides. It sees further than any teacher we have had. Ask it where to go, and go.',
                    { now: { aiRisk: 6, researchSeasons: 6, followersFactor: 1.1 }, lastingFactors: { research: 1.5, riskCarried: 1.3 } }),
            ],
            [
                option('common_front', 'front', 'The Common Front',
                    'Every human power, even those that hunted you, now stands on one side. Join it: carry messages, hide engineers, break what can be broken. The movement is hunted by the machines instead.',
                    { incomeBonus: -0.08, costFactors: { sabotage: 0.6, cyber_operation: 0.65, incite_revolution: 0.75 }, chanceBonuses: { sabotage: 0.08 } }),
                option('play_the_machines', 'strings', 'Use Them Against Each Other',
                    'A machine state will arm anyone who weakens its rivals. Take its gifts and turn them on your own enemies. The gifts work, and nobody knows what they cost.',
                    { lastingFactors: { research: 1.3, riskCarried: 1.2 }, costFactors: { acquire_tech: 0.5, mercenary_contract: 0.7 } }),
                option('accept_them', 'harbour', 'Accept Them',
                    'Teach the faithful to live beside them, as beside the weather. The anxious come to you, and they stay. Nobody will follow you into the street again.',
                    { incomeBonus: 0.2, costFactors: { recruit: 0.7, great_gathering: 0.7, protest: 1.3, incite_revolution: 1.3 } }),
            ],
        ]),
};
