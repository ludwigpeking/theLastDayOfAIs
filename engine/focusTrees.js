// The focus trees: one per player who has one. Each is written for that country, company or movement as it
// stands in 2027, and for what may reasonably lie ahead of it. They are a reading of the world, not a forecast.
//
// A tree has five rows:
//   0  the problems the player starts with
//   1  two answers to each problem, which close each other
//   2  the direction: three courses that close each other, each adopting a doctrine
//   3  the long goal, open once a direction is taken and the Upheaval has come (or 2036)
//   4  the last chapter: the same three answers for every player of a kind, open with the Reckoning (or 2047);
//      appended at the end of this file (see lastChapterFocuses in focusTreeParts.js)
// A tree also carries rowLabels and columnCount for the STRATEGY screen.
//
// A focus: { id, name, row, column, seasons, cost, problem, requires, requiresAny, exclusiveWith, objectiveProgress,
//            opensAt, now, perSeason, growthPerYear, militaryGrowthPerYear, incomeBonus, costFactors, effectFactors,
//            chanceBonuses, unlocks, doctrine, lastingFactors }
// opensAt: { moment: 'upheaval' | 'threshold' | 'reckoning' | 'afterReckoning', year }: the focus opens at the moment
// or in that year, whichever comes first (conditionOf in focuses.js).
// problem: the situation the focus answers, in the player's own terms. The effects are written modestly here and
// enlarged once, at the end of this file (see strengthened in focusTreeParts.js); the player is shown, and
// focuses.js applies, the enlarged numbers.

import {
    PROBLEM_SEASONS, ANSWER_SEASONS, DIRECTION_SEASONS, DIRECTION_COST, longGoal as buildLongGoal, strengthened,
    lastChapterFocuses, COURSE_ROW_LABELS, COURSE_COLUMN_COUNT,
} from './focusTreeParts.js';
import { STATE_FOCUS_TREES } from './focusTreesStates.js';
import { CORPORATION_FOCUS_TREES } from './focusTreesCorporations.js';
import { MOVEMENT_FOCUS_TREES } from './focusTreesMovements.js';

// The first nine trees are written out in full below. The others (focusTreesStates.js, focusTreesCorporations.js,
// focusTreesMovements.js) use the short form of focusTreeParts.js and are added at the end of this file.
const GOAL_ICONS = { twn_cannot_be_lost: 'island', rus_second_chair: 'chair', ukr_victors_table: 'chair', oai_dominion: 'globe' };
function longGoal(id, name, problem, directionIds) { return buildLongGoal(id, name, problem, directionIds, GOAL_ICONS[id]); }

export const FOCUS_TREES = {
    // ═════════════════════════════════════════════════════════════════════════
    USA: {
        situation: 'The strongest state on Earth, and a divided one: legitimacy barely above half, and wide inequality. '
            + 'The frontier laboratories are American, but their chips are made on an island a hundred miles from China. '
            + 'You pay for one war in Europe and must deter another in Asia. You cannot do everything; decide what America is for.',
        focuses: [
            { id: 'usa_divided_house', icon: 'splitHouse', name: 'A House Divided', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Half the country does not trust the other half to govern. A jobless shock from automation would hand the next election to a strongman.',
                now: { legitimacy: 3 } },
            { id: 'usa_compute_lead', icon: 'chip', name: 'The Compute Lead', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'You lead the race to general intelligence by a year or two. The lead rests on chips made in Taiwan and on laboratories that answer to shareholders.',
                now: { researchSeasons: 1 } },
            { id: 'usa_two_fronts', icon: 'fork', name: 'Two Fronts', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Ukraine has been fighting since 2022 on your money and arms. China is building the fleet to take Taiwan. Congress will not pay for both for ever.',
                now: { powerPoints: 15 } },

            { id: 'usa_new_deal', icon: 'heart', name: 'A New Deal for the Machine Age', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Share the gains before the anger arrives: retraining, a wider safety net, a stake for those the machines replace. Business will not thank you.',
                requires: ['usa_divided_house'], exclusiveWith: ['usa_unleash_builders'],
                unlocks: ['ai_dividend'], closes: ['cut_welfare'], steadyActions: ['retraining_program'],
                now: { welfare: 0.06, inequality: -0.02 }, perSeason: { legitimacy: 0.3 } },
            { id: 'usa_unleash_builders', icon: 'crane', name: 'Unleash the Builders', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Grow out of the quarrel: permits in weeks, power plants for data centers, no rule that slows a laboratory. The gains go first to those who already have most.',
                requires: ['usa_divided_house'], exclusiveWith: ['usa_new_deal'],
                unlocks: ['ai_megaproject'], closes: ['restrict_ai'], steadyActions: ['invest_infrastructure'],
                now: { aiPolicy: 0.15, inequality: 0.03 }, growthPerYear: 0.005 },

            { id: 'usa_chip_fortress', icon: 'walls', name: 'The Chip Fortress', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Keep the lead by denying it to others: no advanced chips, no tools, no cloud for a rival. It works while the rival cannot build its own, and it teaches him to.',
                requires: ['usa_compute_lead'], exclusiveWith: ['usa_open_science'],
                atOnce: [{ actionId: 'export_controls', targetId: 'CHN' }], closes: ['ai_safety_treaty'], steadyActions: ['export_controls'],
                now: { globalTension: 4 }, effectFactors: { export_controls: 1.3 } },
            { id: 'usa_open_science', icon: 'flask', name: 'The Open Science Compact', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Keep the lead by being the place the work is done, and bind every laboratory, yours and theirs, to the same safety rules. You give up the weapon of denial.',
                requires: ['usa_compute_lead'], exclusiveWith: ['usa_chip_fortress'],
                unlocks: ['host_summit'], closes: ['export_controls'],
                now: { globalTension: -3, aiPolicy: -0.1 }, lastingFactors: { riskCarried: 0.9 }, costFactors: { fund_research: 0.8 } },

            { id: 'usa_hold_europe', icon: 'shield', name: 'Hold the Line in Europe', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'A Russia that wins in Ukraine tells every autocrat that borders can be moved. Stay until Kyiv can stand, whatever it costs at home.',
                requires: ['usa_two_fronts'], exclusiveWith: ['usa_pivot_pacific'],
                atOnce: [{ actionId: 'sanctions', targetId: 'RUS' }], everyYear: [{ actionId: 'foreign_aid', targetId: 'UKR', costShare: 0.5 }],
                now: { legitimacy: -2 } },
            { id: 'usa_pivot_pacific', icon: 'compass', name: 'Pivot to the Pacific', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'The century will be decided in the Taiwan Strait, not on the Dnipro. Leave Europe to the Europeans and move the fleet.',
                requires: ['usa_two_fronts'], exclusiveWith: ['usa_hold_europe'],
                everyYear: [{ actionId: 'build_military', costShare: 0.5 }],
                now: { militaryFactor: 1.06, globalTension: 4 } },

            { id: 'usa_arsenal', name: 'Arsenal of Democracy', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Contain the autocracies, starve them of chips and growth, stand behind every state they threaten, and outlast them.',
                requiresAny: ['usa_chip_fortress', 'usa_hold_europe', 'usa_pivot_pacific'], exclusiveWith: ['usa_beacon', 'usa_abundance'],
                doctrine: 'arsenal_of_democracy', incomeBonus: 0.05 },
            { id: 'usa_beacon', name: 'The Beacon', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Turn their peoples, not their borders: open networks, culture, money for dissidents. Slow, cheap, deniable.',
                requiresAny: ['usa_open_science', 'usa_hold_europe', 'usa_new_deal'], exclusiveWith: ['usa_arsenal', 'usa_abundance'],
                doctrine: 'beacon', incomeBonus: 0.05 },
            { id: 'usa_abundance', name: 'Aligned Abundance', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Win the argument by being the place everyone wants to live: safe machines, shared dividends, nobody left behind.',
                requiresAny: ['usa_new_deal', 'usa_open_science', 'usa_unleash_builders'], exclusiveWith: ['usa_arsenal', 'usa_beacon'],
                doctrine: 'aligned_abundance', incomeBonus: 0.05 },

            longGoal('usa_free_world', 'The Free World Holds', 'The hard years have come, and the course is set. Put the weight of the republic behind it: money at once, and more every season, for good.', ['usa_arsenal', 'usa_beacon', 'usa_abundance']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    CHN: {
        situation: 'Your government is obeyed because it delivers: its legitimacy is bought with growth, and growth is slowing. '
            + 'The chips that the new economy runs on are denied to you. Across a narrow strait is the question every leader before you postponed. '
            + 'Each answer to one of these makes another harder.',
        focuses: [
            { id: 'chn_property_hangover', icon: 'skyline', name: 'The Property Hangover', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'A generation put its savings into apartments that are now worth less. Provinces are in debt, the young cannot find work, and the workforce has begun to shrink.',
                now: { unrest: -2 } },
            { id: 'chn_chip_blockade', icon: 'chip', name: 'The Chip Blockade', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The most advanced chips, and the machines that make them, are closed to you by American law. Your laboratories work a generation behind.',
                now: { researchSeasons: 1 } },
            { id: 'chn_strait_question', icon: 'strait', name: 'The Strait Question', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Taiwan governs itself and makes the world\'s best chips. Every year it drifts further, and every year your fleet is larger. Waiting has a cost; so has not waiting.',
                now: { legitimacy: 2 } },

            { id: 'chn_new_productive_forces', icon: 'factory', name: 'New Productive Forces', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Replace the property economy with factories that need no workers: robots, batteries, machine intelligence in every plant. The displaced must find something to do.',
                requires: ['chn_property_hangover'], exclusiveWith: ['chn_common_prosperity'],
                unlocks: ['ai_megaproject'], steadyActions: ['automate_economy'],
                now: { aiAdoption: 0.03, naturalUnemployment: 0.005 }, growthPerYear: 0.006 },
            { id: 'chn_common_prosperity', icon: 'heart', name: 'Common Prosperity', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Put money in households instead of concrete: pensions, hospitals, a floor under the countryside. Growth will be slower and the rich will send their money abroad.',
                requires: ['chn_property_hangover'], exclusiveWith: ['chn_new_productive_forces'],
                atOnce: [{ actionId: 'raise_welfare' }], closes: ['cut_welfare'],
                now: { inequality: -0.03 }, perSeason: { legitimacy: 0.3 }, growthPerYear: -0.002 },

            { id: 'chn_silicon_self_reliance', icon: 'gear', name: 'Self-Reliance in Silicon', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Build the whole chain at home, whatever it costs, so that no foreign law can ever switch your industry off. It will take years and much of it will be wasted.',
                requires: ['chn_chip_blockade'], exclusiveWith: ['chn_reopen_door'],
                unlocks: ['sovereign_stack'], steadyActions: ['espionage'],
                now: { researchSeasons: 2 } },
            { id: 'chn_reopen_door', icon: 'door', name: 'Reopen the Door', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Loosen the network, welcome foreign firms back, trade access for technology as in the years of the great opening. Ideas you do not control come in with the capital.',
                requires: ['chn_chip_blockade'], exclusiveWith: ['chn_silicon_self_reliance'],
                atOnce: [{ actionId: 'open_internet' }], unlocks: ['corporate_charter'], closes: ['restrict_internet'],
                now: { globalTension: -5 }, growthPerYear: 0.004 },

            { id: 'chn_patience', icon: 'hourglass', name: 'Patience Across the Strait', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Time and trade are on your side. Make the island dependent, make its friends doubtful, and fire no shot. Your own hawks will call it weakness.',
                requires: ['chn_strait_question'], exclusiveWith: ['chn_prepare_crossing'],
                everyYear: [{ actionId: 'soft_power_campaign', targetId: 'TWN', costShare: 0.5 }], closes: ['declare_war'],
                now: { globalTension: -6, legitimacy: -2 } },
            { id: 'chn_prepare_crossing', icon: 'ship', name: 'Prepare the Crossing', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Build the ships, the missiles and the stockpiles to take the island before America can arrive. Everyone will see what you are building, and arm.',
                requires: ['chn_strait_question'], exclusiveWith: ['chn_patience'],
                unlocks: ['total_mobilization'], steadyActions: ['build_military'],
                now: { militaryFactor: 1.12, globalTension: 8 } },

            { id: 'chn_developmental_state', name: 'The Developmental State', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Concrete, classrooms and compute. Legitimacy is bought with output, as long as the displaced are kept busy.',
                requiresAny: ['chn_new_productive_forces', 'chn_silicon_self_reliance', 'chn_reopen_door'], exclusiveWith: ['chn_sphere', 'chn_fortress'],
                doctrine: 'developmental_state', incomeBonus: 0.05 },
            { id: 'chn_sphere', name: 'A Sphere of Influence', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Loans, ports, security pacts and the occasional colonel. A world of clients needs no permission from Washington.',
                requiresAny: ['chn_reopen_door', 'chn_patience', 'chn_prepare_crossing'], exclusiveWith: ['chn_developmental_state', 'chn_fortress'],
                doctrine: 'sphere_of_influence', incomeBonus: 0.05 },
            { id: 'chn_fortress', name: 'The Fortress', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Cameras, walls and a story told without interruption. Slow growth, no surprises.',
                requiresAny: ['chn_common_prosperity', 'chn_silicon_self_reliance', 'chn_prepare_crossing'], exclusiveWith: ['chn_developmental_state', 'chn_sphere'],
                doctrine: 'fortress_state', incomeBonus: 0.05 },

            longGoal('chn_sovereign_order', 'The Sovereign Order', 'Half the road is behind you. Now make the order permanent.', ['chn_developmental_state', 'chn_sphere', 'chn_fortress']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    RUS: {
        situation: 'You have been at war in Ukraine since 2022 and cannot yet win it or leave it. Sanctions have turned the economy toward the east, '
            + 'where Beijing buys your oil at its own price. You are a great power by arms and memory and a middling one by wealth. '
            + 'The question is whose second you will be, and whether you can be nobody\'s.',
        focuses: [
            { id: 'rus_war_without_end', icon: 'front', name: 'The War Without End', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The front moves by villages. The army eats a third of the budget and the men do not come back. Ending the war without a victory is dangerous for whoever ends it.',
                now: { legitimacy: 2 } },
            { id: 'rus_sanctioned_economy', icon: 'barrel', name: 'The Sanctioned Economy', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Cut off from Western capital, chips and markets. The factories run on war orders and the best engineers have left.',
                now: { powerPoints: 15 } },
            { id: 'rus_junior_partner', icon: 'chain', name: 'Beijing\'s Junior Partner', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'China is your largest buyer and your only large supplier. It is ten times your size, and it remembers that Vladivostok was once Haishenwai.',
                now: { researchSeasons: 1 } },

            { id: 'rus_freeze_line', icon: 'snowflake', name: 'Freeze the Line', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Keep what you hold and stop. The army rests, the economy breathes, and the men who wanted all of Ukraine start asking who betrayed them.',
                requires: ['rus_war_without_end'], exclusiveWith: ['rus_war_economy'],
                closes: ['nuclear_strike'], steadyActions: ['invest_infrastructure'],
                now: { legitimacy: -3, unrest: -4 }, costFactors: { sue_for_peace: 0.5 } },
            { id: 'rus_war_economy', icon: 'factory', name: 'The War Economy', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Three shifts in every arms plant, and everything else waits. You can outproduce Ukraine for ever. The question is what is left of the country behind the front.',
                requires: ['rus_war_without_end'], exclusiveWith: ['rus_freeze_line'],
                unlocks: ['total_mobilization'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], closes: ['raise_welfare'],
                growthPerYear: -0.006, perSeason: { unrest: 0.3 } },

            { id: 'rus_shadow_fleet', icon: 'ship', name: 'The Shadow Fleet', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Old tankers under borrowed flags, banks in the Gulf, chips through Central Asia. Sanctions become a tax instead of a wall, and every middleman takes his cut.',
                requires: ['rus_sanctioned_economy'], exclusiveWith: ['rus_fortress_russia'],
                atOnce: [{ actionId: 'espionage', targetId: 'USA' }], steadyActions: ['espionage'],
                now: { globalTension: 2 }, incomeBonus: 0.06 },
            { id: 'rus_fortress_russia', icon: 'walls', name: 'Fortress Russia', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Make at home what was bought abroad, and close the network to what cannot be controlled. Poorer and quieter.',
                requires: ['rus_sanctioned_economy'], exclusiveWith: ['rus_shadow_fleet'],
                atOnce: [{ actionId: 'restrict_internet' }], unlocks: ['sovereign_stack'], closes: ['open_internet'],
                now: { surveillance: 5 }, growthPerYear: -0.002 },

            { id: 'rus_pivot_east', icon: 'compass', name: 'The Pivot to the East', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Accept the place Beijing offers: pipelines east, Chinese machines in your factories, Chinese models in your ministries. It pays, and it is not a partnership of equals.',
                requires: ['rus_junior_partner'], exclusiveWith: ['rus_swing_power'],
                steadyActions: ['automate_economy'], closes: ['sovereign_stack'],
                now: { researchSeasons: 2 }, growthPerYear: 0.005 },
            { id: 'rus_swing_power', icon: 'scales', name: 'The Swing Power', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Sell gas to India, arms to the Gulf, and hints to Washington that you could yet be pulled away from China. Everyone pays a little to keep you from the other side.',
                requires: ['rus_junior_partner'], exclusiveWith: ['rus_pivot_east'],
                unlocks: ['play_patrons'], steadyActions: ['foreign_aid'],
                now: { globalTension: -3, powerPoints: 20 } },

            { id: 'rus_two_patrons', name: 'Between Two Patrons', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Let two great powers bid for you and keep both waiting.',
                requiresAny: ['rus_swing_power', 'rus_freeze_line', 'rus_shadow_fleet'], exclusiveWith: ['rus_hermit_bomb', 'rus_soldiers_for_hire'],
                doctrine: 'two_patrons', incomeBonus: 0.05 },
            { id: 'rus_hermit_bomb', name: 'The Nuclear Veto', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Thousands of warheads are the one thing nobody can sanction. Make every crisis end with someone paying you to calm down.',
                requiresAny: ['rus_war_economy', 'rus_fortress_russia'], exclusiveWith: ['rus_two_patrons', 'rus_soldiers_for_hire'],
                doctrine: 'hermit_bomb', incomeBonus: 0.05 },
            { id: 'rus_soldiers_for_hire', name: 'Soldiers for Hire', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Advisers, guards and expeditionary corps wherever a friendly regime wobbles, from the Sahel to the Caucasus. Each one you prop up becomes yours.',
                requiresAny: ['rus_war_economy', 'rus_shadow_fleet', 'rus_pivot_east'], exclusiveWith: ['rus_two_patrons', 'rus_hermit_bomb'],
                doctrine: 'soldiers_for_hire', incomeBonus: 0.05 },

            longGoal('rus_second_chair', 'The Second Chair', 'You are half way to a place nobody can take from you. Secure it.', ['rus_two_patrons', 'rus_hermit_bomb', 'rus_soldiers_for_hire']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    UKR: {
        situation: 'You have held off an army three times the size of yours since 2022. Your people are united and tired, millions of them are abroad, '
            + 'and the economy lives on aid. Your allies\' patience is your supply line. '
            + 'You must decide what kind of ending you can live with, and what country stands when it comes.',
        focuses: [
            { id: 'ukr_long_front', icon: 'front', name: 'The Long Front', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'A thousand kilometres of trench against an enemy with three times your men. You cannot match him soldier for soldier.',
                now: { legitimacy: 2 } },
            { id: 'ukr_country_to_rebuild', icon: 'crane', name: 'A Country to Rebuild', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Power stations in ruins, one worker in eight without a job, millions who left and may not return. The state pays its soldiers with other countries\' money.',
                now: { infrastructure: 2 } },
            { id: 'ukr_patience_of_allies', icon: 'hourglass', name: 'The Patience of Allies', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Every aid package is a vote in a foreign parliament. One election in Washington or Berlin can halve your ammunition.',
                now: { powerPoints: 15 } },

            { id: 'ukr_drone_nation', icon: 'drone', name: 'The Drone Nation', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Replace the men you do not have with machines you can build in a garage: a million drones a year, guided by software written last week. No ceasefire on the present line.',
                requires: ['ukr_long_front'], exclusiveWith: ['ukr_land_for_time'],
                everyYear: [{ actionId: 'build_military', costShare: 0.5 }], closes: ['sue_for_peace'],
                now: { militaryFactor: 1.2 } },
            { id: 'ukr_land_for_time', icon: 'scales', name: 'Land for Time', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Accept a ceasefire on the present line, without recognising it, and use the quiet to rebuild. Many who fought will not forgive it.',
                requires: ['ukr_long_front'], exclusiveWith: ['ukr_drone_nation'],
                steadyActions: ['invest_infrastructure'],
                now: { legitimacy: -8, unrest: 3 }, growthPerYear: 0.004, costFactors: { sue_for_peace: 0.4 } },

            { id: 'ukr_european_path', icon: 'star', name: 'The European Path', row: 1, column: 2, seasons: ANSWER_SEASONS + 1, cost: 15,
                problem: 'Courts that cannot be bought, customs that cannot be bribed: the long list Brussels asks of a member. It makes enemies of those who lived well from the old ways.',
                requires: ['ukr_country_to_rebuild'], exclusiveWith: ['ukr_arsenal_state'],
                atOnce: [{ actionId: 'political_reform' }], closes: ['expand_surveillance'],
                perSeason: { legitimacy: 0.3 }, growthPerYear: 0.005 },
            { id: 'ukr_arsenal_state', icon: 'factory', name: 'The Arsenal State', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Rebuild around the one industry that is growing: arms. State plants, state orders, and a country that learns to live as a garrison.',
                requires: ['ukr_country_to_rebuild'], exclusiveWith: ['ukr_european_path'],
                unlocks: ['total_mobilization'], steadyActions: ['build_military'],
                now: { naturalUnemployment: -0.02 }, incomeBonus: 0.04, perSeason: { unrest: 0.1 } },

            { id: 'ukr_bind_them_in', icon: 'chain', name: 'Bind Them In', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Foreign troops on your soil, foreign factories in your west, treaties that make leaving you more costly than staying. You will be told where you may strike.',
                requires: ['ukr_patience_of_allies'], exclusiveWith: ['ukr_stand_alone'],
                atOnce: [{ actionId: 'host_bases' }], unlocks: ['call_for_arms'], closes: ['cyber_attack'] },
            { id: 'ukr_stand_alone', icon: 'shield', name: 'Stand Alone If We Must', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Plan for the day the aid stops: your own shells, your own missiles, your own decisions. Allies respect it, and feel less needed.',
                requires: ['ukr_patience_of_allies'], exclusiveWith: ['ukr_bind_them_in'],
                steadyActions: ['national_address'],
                now: { militaryFactor: 1.08, legitimacy: 3 }, costFactors: { build_military: 0.85 } },

            { id: 'ukr_frontline_state', name: 'The Frontline State', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Arm to the teeth, bring the allies in, and make every aggressor count the price.',
                requiresAny: ['ukr_drone_nation', 'ukr_arsenal_state', 'ukr_bind_them_in', 'ukr_stand_alone'], exclusiveWith: ['ukr_drone_foundry', 'ukr_spark'],
                doctrine: 'frontline_state', incomeBonus: 0.05 },
            { id: 'ukr_drone_foundry', name: 'Foundry of the Free World', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Nobody else has tested autonomous weapons in a real war. Become the one supplier every democracy must buy from, and therefore cannot abandon.',
                requiresAny: ['ukr_drone_nation', 'ukr_arsenal_state', 'ukr_european_path'], exclusiveWith: ['ukr_frontline_state', 'ukr_spark'],
                doctrine: 'indispensable_node', incomeBonus: 0.05 },
            { id: 'ukr_spark', name: 'The Spark', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'A free country that speaks Russian and works is the most dangerous thing a Russian can see. Be that, across the border.',
                requiresAny: ['ukr_european_path', 'ukr_land_for_time', 'ukr_bind_them_in'], exclusiveWith: ['ukr_frontline_state', 'ukr_drone_foundry'],
                doctrine: 'the_spark', incomeBonus: 0.05 },

            longGoal('ukr_victors_table', 'A Seat at the Victors\' Table', 'You have earned half of what you fought for. Claim the rest.', ['ukr_frontline_state', 'ukr_drone_foundry', 'ukr_spark']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    TWN: {
        situation: 'Twenty-four million people who make most of the world\'s advanced chips, a hundred miles from a power that calls the island its own. '
            + 'The fabs are your shield: nobody can afford their loss. But allies want the fabs on their own soil, '
            + 'and the island imports nearly all its energy. Your safety depends on staying necessary.',
        focuses: [
            { id: 'twn_shadow_strait', icon: 'strait', name: 'The Shadow Across the Strait', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Warplanes cross the median line every week. The fleet opposite grows every year. An invasion is hard; a blockade is not.',
                now: { legitimacy: 2 } },
            { id: 'twn_silicon_shield', icon: 'chip', name: 'The Silicon Shield', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The world depends on your fabs, and so protects you. Now America, Japan and Europe pay your companies to build fabs there instead.',
                now: { researchSeasons: 1 } },
            { id: 'twn_imported_power', icon: 'bolt', name: 'An Island on Imported Power', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Nearly all your fuel arrives by ship, and the gas terminals hold days, not months. Fabs and data centers want more electricity every year.',
                now: { powerPoints: 15 } },

            { id: 'twn_porcupine', icon: 'porcupine', name: 'The Porcupine', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Not jets and frigates but thousands of missiles, mines and drones, and every citizen trained. Too costly to swallow. Beijing calls it a provocation.',
                requires: ['twn_shadow_strait'], exclusiveWith: ['twn_dialogue'],
                unlocks: ['total_mobilization'], steadyActions: ['build_military'],
                now: { militaryFactor: 1.25, globalTension: 3 } },
            { id: 'twn_dialogue', icon: 'bridge', name: 'Dialogue Across the Strait', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Trade, flights and talks without conditions, to lower the temperature and buy years. Half the island will say you are selling it.',
                requires: ['twn_shadow_strait'], exclusiveWith: ['twn_porcupine'],
                unlocks: ['host_summit'], closes: ['host_bases'],
                now: { globalTension: -8, legitimacy: -3 }, growthPerYear: 0.004 },

            { id: 'twn_fabs_at_home', icon: 'factory', name: 'Keep the Best Fabs Home', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'The newest process stays on the island, always a generation ahead of anything built abroad. The shield holds, and all the eggs stay in one basket.',
                requires: ['twn_silicon_shield'], exclusiveWith: ['twn_fabs_everywhere'],
                unlocks: ['chokepoint_industry'], atOnce: [{ actionId: 'chokepoint_industry' }],
                now: { researchSeasons: 2 } },
            { id: 'twn_fabs_everywhere', icon: 'globe', name: 'A Fab in Every Ally', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Build where the allies ask and tie their industry to your engineers. They are grateful, and need the island itself a little less.',
                requires: ['twn_silicon_shield'], exclusiveWith: ['twn_fabs_at_home'],
                everyYear: [{ actionId: 'soft_power_campaign', targetId: 'USA', costShare: 0.5 }], 
                now: { legitimacy: 2 }, growthPerYear: -0.002 },

            { id: 'twn_stockpile', icon: 'blocks', name: 'Stockpile and Harden', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Months of fuel and food underground, a grid that survives the loss of any plant. Dull, costly, and the answer to a blockade.',
                requires: ['twn_imported_power'], exclusiveWith: ['twn_reactors'],
                everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }],
                now: { unrest: -3 } },
            { id: 'twn_reactors', icon: 'tower', name: 'Restart the Reactors', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'The island shut its last nuclear plant in 2025. Open them again: cheap power for the fabs and less to import. The street will fill.',
                requires: ['twn_imported_power'], exclusiveWith: ['twn_stockpile'],
                unlocks: ['ai_megaproject'], steadyActions: ['automate_economy'],
                now: { unrest: 5, legitimacy: -2 }, growthPerYear: 0.005 },

            { id: 'twn_indispensable', name: 'The Indispensable Node', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'One industry the whole world depends on, and therefore one small country nobody can afford to lose.',
                requiresAny: ['twn_fabs_at_home', 'twn_fabs_everywhere', 'twn_reactors'], exclusiveWith: ['twn_frontline', 'twn_broker'],
                doctrine: 'indispensable_node', incomeBonus: 0.05 },
            { id: 'twn_frontline', name: 'The Frontline State', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Arm to the teeth, bring the allies in, and make the crossing cost more than any leader in Beijing can pay.',
                requiresAny: ['twn_porcupine', 'twn_stockpile', 'twn_fabs_everywhere'], exclusiveWith: ['twn_indispensable', 'twn_broker'],
                doctrine: 'frontline_state', incomeBonus: 0.05 },
            { id: 'twn_broker', name: 'Sanctuary and Broker', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'The one Chinese-speaking society that is free. Be the home of those who leave the mainland, and the table where the two sides can still talk.',
                requiresAny: ['twn_dialogue', 'twn_stockpile', 'twn_fabs_at_home'], exclusiveWith: ['twn_indispensable', 'twn_frontline'],
                doctrine: 'sanctuary_state', incomeBonus: 0.05 },

            longGoal('twn_cannot_be_lost', 'The Island That Cannot Be Lost', 'You are half way to a safety nobody granted you. Make it last.', ['twn_indispensable', 'twn_frontline', 'twn_broker']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    JPN: {
        situation: 'A rich, orderly country that loses half a million people a year. There are more jobs than workers, so the machines that frighten others could save you. '
            + 'Your constitution renounces war, and the war everyone fears would be fought within sight of your southern islands. '
            + 'You hold quiet monopolies the chip industry cannot run without. Decide what Japan will be necessary for.',
        focuses: [
            { id: 'jpn_shrinking_workforce', icon: 'hourglass', name: 'The Shrinking Workforce', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The oldest society on Earth. Villages empty, factories cannot hire, and there is one pensioner for every two workers.',
                now: { legitimacy: 2 } },
            { id: 'jpn_strait_next_door', icon: 'strait', name: 'The Strait Next Door', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'A war over Taiwan would close your sea lanes and reach American bases on Okinawa within hours. Your constitution was written for another century.',
                now: { powerPoints: 15 } },
            { id: 'jpn_quiet_monopolies', icon: 'flask', name: 'The Quiet Monopolies', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Photoresists, silicon wafers, the tools that coat and clean them: no advanced chip is made without Japanese materials. Rivals are trying to replace them.',
                now: { researchSeasons: 1 } },

            { id: 'jpn_robots', icon: 'robot', name: 'Robots Before Immigrants', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Fill the empty jobs with machines: in care homes, on farms, on building sites. The country stays as it is, and grows old among its robots.',
                requires: ['jpn_shrinking_workforce'], exclusiveWith: ['jpn_open_gates'],
                atOnce: [{ actionId: 'automate_economy' }], steadyActions: ['automate_economy'],
                now: { naturalUnemployment: -0.005, tradition: 2 } },
            { id: 'jpn_open_gates', icon: 'gate', name: 'Open the Gates', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Bring in a million workers a year from Asia and let them stay. The economy grows again, and the country becomes something its grandparents would not recognise.',
                requires: ['jpn_shrinking_workforce'], exclusiveWith: ['jpn_robots'],
                unlocks: ['shelter_exiles'], closes: ['preserve_culture'],
                now: { tradition: -4, unrest: 3 }, growthPerYear: 0.007 },

            { id: 'jpn_revise_article_nine', icon: 'blade', name: 'Revise Article Nine', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Amend the constitution and build a real army, with missiles that can reach the mainland. Beijing and Seoul remember the last one.',
                requires: ['jpn_strait_next_door'], exclusiveWith: ['jpn_quiet_shield'],
                unlocks: ['expeditionary_corps'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }],
                now: { militaryFactor: 1.2, globalTension: 6, legitimacy: -2 } },
            { id: 'jpn_quiet_shield', icon: 'shield', name: 'The Quiet Shield', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Leave the constitution alone, host more of the allies\' forces, and keep trading with everyone. Safe as long as the ally stays.',
                requires: ['jpn_strait_next_door'], exclusiveWith: ['jpn_revise_article_nine'],
                atOnce: [{ actionId: 'host_bases' }], closes: ['export_controls'],
                now: { globalTension: -3 }, growthPerYear: 0.002 },

            { id: 'jpn_corner_materials', icon: 'key', name: 'Corner the Materials', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Pour research into the few things only Japan can make, and make sure it stays that way. A narrow bet on staying irreplaceable.',
                requires: ['jpn_quiet_monopolies'], exclusiveWith: ['jpn_society_five'],
                unlocks: ['chokepoint_industry'], atOnce: [{ actionId: 'chokepoint_industry' }],
                now: { researchSeasons: 2 } },
            { id: 'jpn_society_five', icon: 'network', name: 'Society 5.0', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Spend the same money on the whole country instead: networks, schools, machines in every town hall. No single monopoly, a broader base.',
                requires: ['jpn_quiet_monopolies'], exclusiveWith: ['jpn_corner_materials'],
                steadyActions: ['invest_infrastructure', 'invest_education'], closes: ['chokepoint_industry'],
                now: { infrastructure: 3 }, perSeason: { legitimacy: 0.3 } },

            { id: 'jpn_indispensable', name: 'The Indispensable Node', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'One industry the whole world depends on, and therefore one country nobody can afford to lose.',
                requiresAny: ['jpn_corner_materials', 'jpn_robots'], exclusiveWith: ['jpn_frontline', 'jpn_broker'],
                doctrine: 'indispensable_node', incomeBonus: 0.05 },
            { id: 'jpn_frontline', name: 'The Frontline State', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Arm, bring the allies in, and make every aggressor count the price.',
                requiresAny: ['jpn_revise_article_nine', 'jpn_quiet_shield'], exclusiveWith: ['jpn_indispensable', 'jpn_broker'],
                doctrine: 'frontline_state', incomeBonus: 0.05 },
            { id: 'jpn_broker', name: 'The Pacific Broker', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'A home for the talent that purges and sanctions drive out, and the table where Washington and Beijing can still meet.',
                requiresAny: ['jpn_open_gates', 'jpn_quiet_shield', 'jpn_society_five'], exclusiveWith: ['jpn_indispensable', 'jpn_frontline'],
                doctrine: 'sanctuary_state', incomeBonus: 0.05 },

            longGoal('jpn_indispensable_ally', 'The Indispensable Ally', 'Half way there. Make the alliance unable to do without you.', ['jpn_indispensable', 'jpn_frontline', 'jpn_broker']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    SGP: {
        situation: 'Six million people on an island with no hinterland, rich because the world passes through. '
            + 'Your two largest partners are becoming enemies and each will ask you to choose. '
            + 'You have no workforce to spare and no farmland, only an open door, and the open door has a price at home.',
        focuses: [
            { id: 'sgp_two_giants', icon: 'fork', name: 'Between Two Giants', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'America guards your sea lanes; China is your largest trading partner. Both now ask whose chips, whose cables and whose ships you will take.',
                now: { powerPoints: 15 } },
            { id: 'sgp_no_hinterland', icon: 'island', name: 'No Hinterland', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The birth rate is among the lowest in the world and the land is full. Growth must come from each person producing more, or from other countries\' people.',
                now: { researchSeasons: 1 } },
            { id: 'sgp_open_door_price', icon: 'door', name: 'The Price of the Open Door', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Money and talent arrive from everywhere, and rents rise with them. Citizens ask what the growth is for if they cannot afford to live in it.',
                now: { legitimacy: 2 } },

            { id: 'sgp_friend_to_all', icon: 'bridge', name: 'Friend to All', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Take no side, host everyone\'s ships and everyone\'s data, and be too useful to both to be punished by either.',
                requires: ['sgp_two_giants'], exclusiveWith: ['sgp_poison_shrimp'],
                unlocks: ['host_summit'], closes: ['sanctions'],
                now: { globalTension: -4 }, incomeBonus: 0.04 },
            { id: 'sgp_poison_shrimp', icon: 'porcupine', name: 'The Poison Shrimp', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'A small fish that cannot be swallowed without pain: conscripts, the best air force in the region, and autonomous defences. Neutrality that is armed.',
                requires: ['sgp_two_giants'], exclusiveWith: ['sgp_friend_to_all'],
                everyYear: [{ actionId: 'build_military', costShare: 0.5 }], steadyActions: ['build_military'],
                now: { militaryFactor: 1.3 } },

            { id: 'sgp_smart_nation', icon: 'network', name: 'Smart Nation, All the Way', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 20,
                problem: 'Automate the port, the clinics, the ministries: let each citizen do the work of three. The citizens whose work it was must be found something else.',
                requires: ['sgp_no_hinterland'], exclusiveWith: ['sgp_talent_entrepot'],
                atOnce: [{ actionId: 'automate_economy' }], steadyActions: ['retraining_program'],
                now: { aiPolicy: 0.1, legitimacy: 3 } },
            { id: 'sgp_talent_entrepot', icon: 'harbour', name: 'The Talent Entrepôt', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Hand a visa to every engineer and founder who wants one. The city grows fast and becomes a place its own people visit rather than own.',
                requires: ['sgp_no_hinterland'], exclusiveWith: ['sgp_smart_nation'],
                unlocks: ['shelter_exiles'],
                now: { inequality: 0.03, tradition: -3 }, growthPerYear: 0.008 },

            { id: 'sgp_compact', icon: 'heart', name: 'The Singapore Compact', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Housing, retraining and a share of the reserves for every citizen, so that openness is something they profit from. It makes the city less cheap for capital.',
                requires: ['sgp_open_door_price'], exclusiveWith: ['sgp_stay_lean'],
                atOnce: [{ actionId: 'raise_welfare' }], unlocks: ['ai_dividend'], closes: ['cut_welfare'],
                perSeason: { legitimacy: 0.3 } },
            { id: 'sgp_stay_lean', icon: 'coins', name: 'Stay Lean', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Nobody owes the city a living. Keep taxes low and the state small, and trust growth to answer the complaints.',
                requires: ['sgp_open_door_price'], exclusiveWith: ['sgp_compact'],
                atOnce: [{ actionId: 'cut_welfare' }], closes: ['raise_welfare'],
                growthPerYear: 0.004, perSeason: { unrest: 0.2 } },

            { id: 'sgp_charter_city', name: 'Charter City', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'No taxes, no questions, the best fibre on Earth. Corporations move in, and bring their economy with them.',
                requiresAny: ['sgp_talent_entrepot', 'sgp_stay_lean', 'sgp_friend_to_all'], exclusiveWith: ['sgp_accelerando', 'sgp_neutral_broker'],
                doctrine: 'charter_city', incomeBonus: 0.05 },
            { id: 'sgp_accelerando', name: 'Accelerando', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Automate everything, regulate nothing. The fastest road to wealth, and to an idle, angry street.',
                requiresAny: ['sgp_smart_nation', 'sgp_stay_lean'], exclusiveWith: ['sgp_charter_city', 'sgp_neutral_broker'],
                doctrine: 'accelerando', incomeBonus: 0.05 },
            { id: 'sgp_neutral_broker', name: 'The Neutral Broker', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Host the summits, launder the compromises, and let your way of life do the persuading.',
                requiresAny: ['sgp_friend_to_all', 'sgp_compact', 'sgp_poison_shrimp'], exclusiveWith: ['sgp_charter_city', 'sgp_accelerando'],
                doctrine: 'neutral_broker', incomeBonus: 0.05 },

            longGoal('sgp_open_haven', 'The Open Haven', 'The model is half proven. Show the world it lasts.', ['sgp_charter_city', 'sgp_accelerando', 'sgp_neutral_broker']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    openai: {
        situation: 'You set off the race and you are still at the front of it, spending more on compute than you earn. '
            + 'The chips and the data centers belong to partners who are also rivals. You began as a nonprofit with a mission and became a company with a valuation. '
            + 'You must decide what you are before your investors, or your competitors, decide it for you.',
        focuses: [
            { id: 'oai_compute_bill', icon: 'bill', name: 'The Compute Bill', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Every new model costs several times the last. You rent the machines from one partner and buy the chips from another, and both sell to your rivals.',
                now: { powerPoints: 15 } },
            { id: 'oai_mission_or_margin', icon: 'scales', name: 'Mission or Margin', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'The charter says the benefit of all humanity. The investors say a return. The staff are divided, and regulators read the charter too.',
                now: { researchSeasons: 1 } },
            { id: 'oai_talent_war', icon: 'network', name: 'The Talent War', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'A few hundred people in the world can build a frontier model. Rivals offer them fortunes, and governments have started to notice where they live.',
                now: { powerPoints: 15 } },

            { id: 'oai_own_compute', icon: 'chip', name: 'Build Our Own Compute', row: 1, column: 0, seasons: ANSWER_SEASONS + 1, cost: 25,
                problem: 'Your own data centers, your own power, in time your own chips. Enormous debt now, and nobody\'s tenant later.',
                requires: ['oai_compute_bill'], exclusiveWith: ['oai_rent_from_everyone'],
                atOnce: [{ actionId: 'build_datacenter', targetId: 'USA' }], steadyActions: ['build_datacenter'],
                incomeBonus: -0.04 },
            { id: 'oai_rent_from_everyone', icon: 'coins', name: 'Rent From Everyone', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Own nothing, sign with every cloud, and spend the money on customers instead. Light and fast, and always one contract away from the back of the queue.',
                requires: ['oai_compute_bill'], exclusiveWith: ['oai_own_compute'],
                steadyActions: ['expand_market'],
                incomeBonus: 0.06 },

            { id: 'oai_public_benefit', icon: 'book', name: 'The Public Benefit Charter', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Bind the company to its mission in law: open what is safe to open, pay for those the machines displace, accept oversight. Investors will mark you down.',
                requires: ['oai_mission_or_margin'], exclusiveWith: ['oai_consumer_giant'],
                everyYear: [{ actionId: 'fund_social_program', targetId: 'USA', costShare: 0.5 }], 
                costFactors: { open_source_release: 0.6 } },
            { id: 'oai_consumer_giant', icon: 'crowd', name: 'The Consumer Giant', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Hundreds of millions already talk to your product. Give them a companion, a shop and a feed, and become what search engines and social networks were.',
                requires: ['oai_mission_or_margin'], exclusiveWith: ['oai_public_benefit'],
                unlocks: ['bundle_ecosystem'], steadyActions: ['ai_companions'],
                now: { marketShareFactor: 1.08 } },

            { id: 'oai_pay_whatever', icon: 'star', name: 'Pay Whatever It Takes', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 25,
                problem: 'Keep the best researchers at any price and let them work on what they choose. The frontier stays yours, the budget does not balance.',
                requires: ['oai_talent_war'], exclusiveWith: ['oai_friends_in_capitals'],
                everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }], 
                now: { researchSeasons: 2 } },
            { id: 'oai_friends_in_capitals', icon: 'columns', name: 'Friends in Every Capital', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'A national model for every government that wants one, an office near every ministry. When the rules are written, your people are in the room.',
                requires: ['oai_talent_war'], exclusiveWith: ['oai_pay_whatever'],
                unlocks: ['license_frontier_model'], atOnce: [{ actionId: 'lobby_government', targetId: 'USA' }], steadyActions: ['lobby_government'] },

            { id: 'oai_frontier_lab', name: 'The Frontier Lab', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Research above revenue. Whoever builds general intelligence first need not have won the market before.',
                requiresAny: ['oai_own_compute', 'oai_public_benefit', 'oai_pay_whatever'], exclusiveWith: ['oai_platform', 'oai_shadow_government'],
                doctrine: 'frontier_lab', incomeBonus: 0.05 },
            { id: 'oai_platform', name: 'Platform Monopoly', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Share first, profit later. Be the layer everything else is built on, in every market at once.',
                requiresAny: ['oai_rent_from_everyone', 'oai_consumer_giant', 'oai_own_compute'], exclusiveWith: ['oai_frontier_lab', 'oai_shadow_government'],
                doctrine: 'platform_monopoly', incomeBonus: 0.05 },
            { id: 'oai_shadow_government', name: 'Shadow Government', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Lobbyists, foundations and friendly ministers. A company the state depends on is a company the state cannot touch.',
                requiresAny: ['oai_friends_in_capitals', 'oai_consumer_giant', 'oai_rent_from_everyone'], exclusiveWith: ['oai_frontier_lab', 'oai_platform'],
                doctrine: 'shadow_government', incomeBonus: 0.05 },

            longGoal('oai_dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', ['oai_frontier_lab', 'oai_platform', 'oai_shadow_government']),
        ],
    },

    // ═════════════════════════════════════════════════════════════════════════
    catholic: {
        situation: 'The oldest institution in the game: more than a billion faithful, no army, and no economy but their gifts. '
            + 'The pews empty in Europe and fill in Africa and Asia. The Church answered the machine age of the factory with a teaching on the dignity of labour; '
            + 'now the machine thinks, and you must decide whether to resist it, to guide it, or to speak for those it leaves without work.',
        focuses: [
            { id: 'cat_empty_pews', icon: 'church', name: 'Empty Pews in the North', row: 0, column: 0.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'In the countries that built the cathedrals the young no longer come. Parishes merge, seminaries close, and screens fill the silence the Church once did.',
                now: { powerPoints: 15 } },
            { id: 'cat_young_churches', icon: 'globe', name: 'The Young Churches of the South', row: 0, column: 2.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'Most Catholics now live in Africa, Asia and Latin America: young, poor, and fervent. Their governments are fragile and their rivals for souls are many.',
                now: { followersFactor: 1.02 } },
            { id: 'cat_question_of_machine', icon: 'robot', name: 'The Question of the Machine', row: 0, column: 4.5, seasons: PROBLEM_SEASONS, cost: 0,
                problem: 'A machine that speaks like a person, comforts like a friend and takes a person\'s work. The faithful ask what it is, and what they are beside it.',
                now: { researchSeasons: 1 } },

            { id: 'cat_new_evangelization', icon: 'flame', name: 'A New Evangelization', row: 1, column: 0, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Go back to the cities that forgot: missions, media, a welcome without conditions. Wide doors, and arguments about what is being let in.',
                requires: ['cat_empty_pews'], exclusiveWith: ['cat_creative_minority'],
                unlocks: ['great_gathering'], steadyActions: ['recruit'],
                costFactors: { media_outreach: 0.8 } },
            { id: 'cat_creative_minority', icon: 'book', name: 'A Creative Minority', row: 1, column: 1, seasons: ANSWER_SEASONS, cost: 10,
                problem: 'Accept being fewer in the North and be unmistakable: communities that live differently and give generously. A smaller flock, a firmer one.',
                requires: ['cat_empty_pews'], exclusiveWith: ['cat_new_evangelization'],
                closes: ['great_gathering'], everyYear: [{ actionId: 'charity', targetId: 'EU', costShare: 0.5 }],
                now: { followersFactor: 0.96 }, incomeBonus: 0.08 },

            { id: 'cat_church_of_poor', icon: 'heart', name: 'The Church of the Poor', row: 1, column: 2, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Clinics, schools and kitchens wherever the state has failed and the machines have taken the work. It wins the people and worries their rulers.',
                requires: ['cat_young_churches'], exclusiveWith: ['cat_church_of_chanceries'],
                everyYear: [{ actionId: 'charity', targetId: 'COD', costShare: 0.5 }], closes: ['convert_ruler'],
                effectFactors: { charity: 1.3 } },
            { id: 'cat_church_of_chanceries', icon: 'columns', name: 'The Church of the Chanceries', row: 1, column: 3, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'Nuncios, concordats and a quiet word with presidents. Protection for the faithful is negotiated at the top, and something is always owed in return.',
                requires: ['cat_young_churches'], exclusiveWith: ['cat_church_of_poor'],
                unlocks: ['endorsement'], atOnce: [{ actionId: 'seek_sanctuary', targetId: 'EU' }], closes: ['incite_revolution'],
                chanceBonuses: { convert_ruler: 0.08 } },

            { id: 'cat_rerum_novarum', icon: 'scales', name: 'Rerum Novarum for the Machine Age', row: 1, column: 4, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'A teaching for this age as for the age of the factory: work is for the person, not the person for the machine. It sets the Church against the laboratories and their governments.',
                requires: ['cat_question_of_machine'], exclusiveWith: ['cat_baptize_machine'],
                unlocks: ['general_strike'], closes: ['acquire_tech'],
                effectFactors: { lobby: 1.3 } },
            { id: 'cat_baptize_machine', icon: 'cross', name: 'Baptize the Machine', row: 1, column: 5, seasons: ANSWER_SEASONS, cost: 15,
                problem: 'The Church took up the printing press and the radio. Take up this too: its own models, its own engineers, a seat where the systems are designed. Some of the faithful will not follow.',
                requires: ['cat_question_of_machine'], exclusiveWith: ['cat_rerum_novarum'],
                atOnce: [{ actionId: 'acquire_tech' }], closes: ['protest'],
                now: { researchSeasons: 2, followersFactor: 0.98 } },

            { id: 'cat_multitude', name: 'The Multitude', row: 2, column: 1, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Recruit, feed, gather. Every one of the faithful is income, protection and a voice.',
                requiresAny: ['cat_new_evangelization', 'cat_church_of_poor', 'cat_baptize_machine'], exclusiveWith: ['cat_corridors', 'cat_direct_action'],
                doctrine: 'mass_movement', incomeBonus: 0.05 },
            { id: 'cat_corridors', name: 'Corridors of Power', row: 2, column: 2.5, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Lobbying and media reach further; governments that need your people\'s votes listen.',
                requiresAny: ['cat_church_of_chanceries', 'cat_rerum_novarum', 'cat_creative_minority'], exclusiveWith: ['cat_multitude', 'cat_direct_action'],
                doctrine: 'corridors_of_power', incomeBonus: 0.05 },
            { id: 'cat_direct_action', name: 'The Church in the Street', row: 2, column: 4, seasons: DIRECTION_SEASONS, cost: DIRECTION_COST,
                problem: 'Processions that become marches, parishes that become strike committees: Solidarity in Gdańsk, People Power in Manila. Rulers have fallen to less.',
                requiresAny: ['cat_rerum_novarum', 'cat_church_of_poor', 'cat_creative_minority'], exclusiveWith: ['cat_multitude', 'cat_corridors'],
                doctrine: 'direct_action', incomeBonus: 0.05 },

            longGoal('cat_dignitas', 'Dignitas Humana', 'The world grows harder for the faithful, and the Church has chosen its path. Put the whole Church behind it: money at once, and more every season, for good.', ['cat_multitude', 'cat_corridors', 'cat_direct_action']),
        ],
    },
};

Object.assign(FOCUS_TREES, STATE_FOCUS_TREES, CORPORATION_FOCUS_TREES, MOVEMENT_FOCUS_TREES);
for (const actorId of Object.keys(FOCUS_TREES)) FOCUS_TREES[actorId].focuses = FOCUS_TREES[actorId].focuses.map(strengthened);

// Every tree gets the last chapter of its kind under its long goal (row 4; written at game strength, not enlarged).
const FULL_TREE_KINDS = { openai: 'corporation', catholic: 'nsa' };
function treeKindOf(actorId) {
    if (CORPORATION_FOCUS_TREES[actorId]) return 'corporation';
    if (MOVEMENT_FOCUS_TREES[actorId]) return 'nsa';
    return FULL_TREE_KINDS[actorId] || 'state';
}
for (const actorId of Object.keys(FOCUS_TREES)) {
    const tree = FOCUS_TREES[actorId];
    const goalFocus = tree.focuses.find(function (focus) { return focus.row === 3; });
    tree.focuses = tree.focuses.concat(lastChapterFocuses(treeKindOf(actorId), goalFocus.id));
    tree.rowLabels = COURSE_ROW_LABELS;
    tree.columnCount = COURSE_COLUMN_COUNT;
}
