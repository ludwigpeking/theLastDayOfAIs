// Focus trees of the countries that are not in focusTrees.js. Each is written for that country as it stands in 2027.
// They are a reading of the world, not a forecast. The form is explained in focusTreeParts.js.
import { buildTree, problem, answer, direction, goal } from './focusTreeParts.js';

export const STATE_FOCUS_TREES = {
    // ═════════════════════════════════════════════════════════════════════════
    IND: buildTree('ind',
        'The most populous country on Earth and the youngest of the great powers: growing fast from a low base, with machines barely in use. '
        + 'China sits on your northern border and Pakistan on your western one. You buy arms from Moscow, technology from Washington and oil from the Gulf, '
        + 'and each of them would like you to choose.',
        [
            problem('million_a_month', 'crowd', 'A Million Jobs a Month',
                'A million young Indians reach working age every month. The office work that lifted the last generation is the first work the machines take.', { now: { legitimacy: 2 } }),
            answer('factory_of_world', 'factory', 'The Next Factory of the World',
                'Take the plants that are leaving China: ports, power and land for industry. Farmers and unions will fight every acre and every law.', 15,
                { unlocks: ['corporate_charter'], steadyActions: ['invest_infrastructure'], now: { unrest: 2 }, growthPerYear: 0.006 }),
            answer('stack_for_minds', 'network', 'A Public Stack for Minds',
                'You gave a billion people an identity and a payment system as public goods. Do the same with machine intelligence, in twenty-two languages. Those without schooling are left further behind.', 15,
                { unlocks: ['ai_megaproject'], steadyActions: ['invest_education'], now: { aiAdoption: 0.03, inequality: 0.02 } }),

            problem('two_borders', 'front', 'Two Hostile Borders',
                'Chinese and Indian soldiers have died in the Himalaya within this decade. Pakistan has the bomb and a grievance. You cannot afford a rich country\'s army.', { now: { powerPoints: 15 } }),
            answer('mountain_army', 'shield', 'The Mountain Army',
                'Roads to the passes, drones over the ridges, an army that can hold both fronts. It is paid for with schools that are not built.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.1 }, growthPerYear: -0.002 }),
            answer('trade_over_ridge', 'bridge', 'Trade Over the Ridge',
                'Settle the line quietly and let Chinese capital and components in. Growth comes; so does the charge that you sold the border.', 10,
                { closes: ['export_controls'], now: { globalTension: -4, legitimacy: -2 }, growthPerYear: 0.004 }),

            problem('everyones_friend', 'fork', 'Everyone\'s Friend, No One\'s Ally',
                'Russian missiles, American chips, Iranian ports, Gulf oil. Strategic autonomy has served you well, and every partner now reads it as hedging.', { now: { powerPoints: 15 } }),
            answer('lean_on_quad', 'ship', 'Lean on the Quad',
                'Open the bases and the shipyards to America, Japan and Australia. You gain their technology and inherit their quarrels.', 15,
                { atOnce: [{ actionId: 'sanctions', targetId: 'CHN' }], now: { researchSeasons: 2, globalTension: 3 } }),
            answer('voice_of_south', 'globe', 'Voice of the Global South',
                'Speak for the countries that were never asked: cheap medicines, open software, a seat at every table. Applause is easier to win than allies.', 10,
                { unlocks: ['host_summit'], everyYear: [{ actionId: 'foreign_aid', targetId: 'NGA', costShare: 0.5 }] }),
        ],
        [
            direction('arsenal', 'Arsenal of the Indo-Pacific', 'Contain the autocracy across the mountains: arm, deny, and stand behind every neighbour it leans on.', 'arsenal_of_democracy', ['mountain_army', 'lean_on_quad', 'factory_of_world']),
            direction('beacon', 'The Largest Democracy', 'A billion voters are an argument no pamphlet can match. Turn their peoples, not their borders.', 'beacon', ['voice_of_south', 'stack_for_minds', 'trade_over_ridge']),
            direction('abundance', 'Abundance for a Billion', 'Show that the machine age can lift a poor country without leaving half of it behind.', 'aligned_abundance', ['stack_for_minds', 'factory_of_world', 'voice_of_south']),
        ],
        goal('free_century', 'A Free Century', 'The hard years have come, and the course is set. Put the weight of a billion people behind it: money at once, and more every season, for good.', 'globe')),

    // ═════════════════════════════════════════════════════════════════════════
    EU: buildTree('eu',
        'Twenty-seven governments, one market, and no single voice. You write the world\'s rules for the machine and build few of the machines. '
        + 'A war is being fought on your eastern edge with American weapons, and America has begun to ask why. '
        + 'You are rich, old and slow, and you must decide whether you are a power or a marketplace.',
        [
            problem('twenty_seven_vetoes', 'splitHouse', 'Twenty-Seven Vetoes',
                'Every large decision needs every capital. One government with a friend in Moscow or a grudge in Brussels can stop the rest.', { now: { legitimacy: 2 } }),
            answer('federal_leap', 'columns', 'The Federal Leap',
                'Majority votes on money and war, a common debt, a common treasury. A real power at last, and a gift to every nationalist who warned of it.', 20,
                { steadyActions: ['sanctions', 'foreign_aid'], now: { legitimacy: -3 }, incomeBonus: 0.06 }),
            answer('europe_of_nations', 'blocks', 'A Europe of Nations',
                'Hand powers back and keep the market. The capitals are content and the Union stays what it is: a customs office with a flag.', 10,
                { closes: ['political_reform'], steadyActions: ['preserve_culture'], now: { legitimacy: 4, tradition: 2 }, growthPerYear: -0.002 }),

            problem('regulator_not_builder', 'book', 'A Regulator, Not a Builder',
                'You passed the first law on artificial intelligence and own none of the frontier laboratories, clouds or chip designers it governs.', { now: { researchSeasons: 1 } }),
            answer('eurostack', 'chip', 'The EuroStack',
                'Public money for European compute, models and chips, and lighter rules for those who build them. Late, expensive, and your own.', 20,
                { unlocks: ['ai_megaproject', 'chokepoint_industry'], now: { researchSeasons: 2, aiPolicy: 0.1 } }),
            answer('brussels_effect', 'scales', 'The Brussels Effect',
                'You cannot build it, so govern it: whoever sells to four hundred million rich customers follows your rules everywhere. It works while they still want the market.', 15,
                { closes: ['accelerate_ai'], steadyActions: ['regulate_corporation'], lastingFactors: { riskCarried: 0.9 } }),

            problem('war_next_door', 'front', 'The War Next Door',
                'Ukraine has fought since 2022 on your border. The American guarantee you grew up under now comes with a bill and a question mark.', { now: { powerPoints: 15 } }),
            answer('rearm', 'shield', 'Rearm Europe',
                'Factories for shells and drones, a common air defence, armies that can fight without Washington. The money comes out of pensions and hospitals.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.12, welfare: -0.03 } }),
            answer('bring_ukraine_in', 'bridge', 'Bring Ukraine In',
                'Membership, reconstruction money and a market for its grain. You import a war-hardened ally and its unfinished war.', 15,
                { atOnce: [{ actionId: 'sanctions', targetId: 'RUS' }], everyYear: [{ actionId: 'foreign_aid', targetId: 'UKR', costShare: 0.5 }], now: { legitimacy: -2 } }),
        ],
        [
            direction('arsenal', 'The Armed Union', 'Contain the autocracies, starve them of technology, and stand behind every state they threaten.', 'arsenal_of_democracy', ['rearm', 'bring_ukraine_in', 'eurostack']),
            direction('beacon', 'The Union as Promise', 'Half a continent joined you by choice. Keep the door open and let their neighbours see through it.', 'beacon', ['bring_ukraine_in', 'brussels_effect', 'federal_leap']),
            direction('abundance', 'The European Model', 'Safe machines, short weeks, nobody left behind: the welfare state rebuilt for the age of the machine.', 'aligned_abundance', ['brussels_effect', 'europe_of_nations', 'eurostack', 'federal_leap']),
        ],
        goal('europe_whole', 'Europe Whole and Free', 'The hard years have come, and the course is set. Put the weight of the Union behind what it was founded for: money at once, and more every season, for good.', 'columns')),

    // ═════════════════════════════════════════════════════════════════════════
    BRA: buildTree('bra',
        'A continent-sized democracy that feeds a tenth of the world and is trusted by few of its own citizens. '
        + 'The rainforest that the world wants kept is the land your farmers want cleared. China buys your harvest; your neighbour to the north expects your loyalty. '
        + 'Two halves of the country have stopped speaking to each other.',
        [
            problem('forest_and_herd', 'wheat', 'The Forest and the Herd',
                'Soy and cattle pay the country\'s bills and push the frontier into the Amazon. The forest is worth more standing, to everyone except those who live beside it.', { now: { powerPoints: 15 } }),
            answer('green_superpower', 'globe', 'The Green Superpower',
                'Keep the forest and charge the world for it: carbon, biodiversity, clean power. The farm lobby and the frontier states will not forgive you.', 15,
                { atOnce: [{ actionId: 'soft_power_campaign', targetId: 'EU' }], steadyActions: ['soft_power_campaign'], now: { legitimacy: 2 }, growthPerYear: -0.002 }),
            answer('farm_of_world', 'coins', 'The Farm of the World',
                'Clear, plant and ship. Autonomous harvesters on land that was forest, and a harvest no hungry country can refuse.', 10,
                { everyYear: [{ actionId: 'automate_economy', costShare: 0.5 }], now: { inequality: 0.02 }, growthPerYear: 0.005 }),

            problem('two_brazils', 'splitHouse', 'Two Brazils',
                'One Brazil stormed the capital when the other won the election. Behind the quarrel are the favelas, the gangs and the widest gap between rich and poor of any large democracy.', { now: { legitimacy: 2 } }),
            answer('digital_bolsa', 'heart', 'A Family Grant for the Machine Age',
                'The cash grant that once halved hunger, widened to those the machines displace. It works, and it is called vote-buying.', 15,
                { steadyActions: ['raise_welfare'], closes: ['cut_welfare'], now: { welfare: 0.06, inequality: -0.03 } }),
            answer('order_and_progress', 'shield', 'Order and Progress',
                'Cameras in the favelas, soldiers on the streets, prisons built fast. The murder rate falls and so does the number of people who feel free.', 15,
                { steadyActions: ['expand_surveillance'], closes: ['reduce_surveillance'], now: { surveillance: 6, unrest: -5, legitimacy: -2 } }),

            problem('whose_cloud', 'network', 'Whose Cloud',
                'Your largest customer is China and your neighbourhood is America\'s. Both want to build your networks, and to see what runs on them.', { now: { powerPoints: 15 } }),
            answer('bridge_of_south', 'bridge', 'The Bridge of the South',
                'Belong to everyone\'s club: host the summits of the rising powers and the old ones in the same year. Useful to all, defended by none.', 10,
                { unlocks: ['host_summit'], closes: ['sanctions'], now: { globalTension: -3 }, incomeBonus: 0.04 }),
            answer('compute_on_hydropower', 'bolt', 'Compute on Hydropower',
                'Rivers that already light the country can run data centers for both sides. Build them and let the tenants compete.', 15,
                { unlocks: ['corporate_charter'], steadyActions: ['invest_infrastructure'], now: { infrastructure: 3, aiAdoption: 0.02 } }),
        ],
        [
            direction('node', 'The World\'s Larder', 'Food, ore and clean power that no bloc can do without, and therefore a country no bloc can afford to lose.', 'indispensable_node', ['farm_of_world', 'compute_on_hydropower', 'order_and_progress']),
            direction('broker', 'The Table of the South', 'The one capital where Washington, Beijing and the poor countries all still take the call.', 'sanctuary_state', ['bridge_of_south', 'green_superpower', 'digital_bolsa']),
            direction('spark', 'The Democracy That Feeds Its People', 'A large, unequal, noisy democracy that visibly works is an argument its neighbours can see.', 'the_spark', ['digital_bolsa', 'green_superpower', 'compute_on_hydropower']),
        ],
        goal('country_of_future', 'The Country of the Future, At Last', 'For a century they said the future was yours and always would be. It is half here.', 'wheat')),

    // ═════════════════════════════════════════════════════════════════════════
    GBR: buildTree('gbr',
        'An island that left its continent and has not yet found what to be instead. Fifteen years without real growth, a capital far richer than the country around it, '
        + 'and a share of the world\'s machine-intelligence talent out of all proportion to your size. '
        + 'You still have a seat at every table. You must decide what you bring to it.',
        [
            problem('alone_after_brexit', 'island', 'Alone After Brexit',
                'You left the largest market in the world to be free, and found that freedom is a small bargaining position. Washington is less sentimental than it was.', { now: { powerPoints: 15 } }),
            answer('atlantic_bridge', 'ship', 'The Atlantic Bridge',
                'Intelligence shared, submarines built together, bases wherever America wants them. The special relationship, at the price of having no other.', 15,
                { atOnce: [{ actionId: 'host_bases' }], everyYear: [{ actionId: 'espionage', targetId: 'CHN', costShare: 0.5 }], now: { globalTension: 2 } }),
            answer('back_toward_europe', 'bridge', 'Back Toward Europe',
                'A customs deal, shared rules, perhaps one day more. Trade recovers; the half of the country that voted to leave calls it betrayal.', 15,
                { closes: ['self_sufficiency'], now: { legitimacy: -3 }, growthPerYear: 0.005 }),

            problem('fifteen_flat_years', 'hourglass', 'Fifteen Flat Years',
                'Wages are where they were in 2008. Nothing gets built: not houses, not railways, not power lines. The young are leaving for Australia and Dubai.', { now: { legitimacy: 2 } }),
            answer('growth_zones', 'crane', 'Build, Whatever the Neighbours Say',
                'Planning law torn up, data centers beside every power station, the lightest rules in Europe for the laboratories. The gains go south and east first.', 15,
                { unlocks: ['corporate_charter'], closes: ['restrict_ai'], now: { aiPolicy: 0.12 }, growthPerYear: 0.005 }),
            answer('safety_capital', 'flask', 'The World\'s Safety Institute',
                'You hosted the first summit on the dangers of the machine. Be the place every frontier model is tested before it is released. Respect does not pay wages.', 15,
                { unlocks: ['host_summit'], closes: ['accelerate_ai'], now: { researchSeasons: 1 }, lastingFactors: { riskCarried: 0.9 } }),

            problem('city_and_the_rest', 'skyline', 'The City and the Rest',
                'London earns like Switzerland; the old industrial towns earn like the poorest regions of Europe. They were promised levelling up and got slogans.', { now: { powerPoints: 15 } }),
            answer('level_up_for_real', 'heart', 'Level Up, For Real',
                'Railways, colleges and power for the north, paid for by the south-east. Slow, expensive, and the only thing that has ever worked.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { inequality: -0.02 }, perSeason: { legitimacy: 0.2 } }),
            answer('global_city', 'coins', 'One Global City',
                'London is the asset. Make it the world\'s vault, court and marketplace for the machine economy, and let the rest of the country live off the taxes.', 10,
                { unlocks: ['shelter_exiles'], closes: ['regulate_corporation'], now: { inequality: 0.03 }, incomeBonus: 0.07 }),
        ],
        [
            direction('node', 'The Indispensable Island', 'Chip designs, safety audits, finance and intelligence: small things the whole world routes through you.', 'indispensable_node', ['growth_zones', 'atlantic_bridge', 'global_city']),
            direction('broker', 'The Honest Broker', 'An old diplomatic service, a trusted court and a neutral time zone. Be the table where enemies still talk.', 'sanctuary_state', ['safety_capital', 'global_city', 'back_toward_europe']),
            direction('spark', 'The Oldest Parliament', 'A free country that visibly works again is worth more than any broadcast about freedom.', 'the_spark', ['level_up_for_real', 'safety_capital', 'back_toward_europe']),
        ],
        goal('a_role_found', 'A Role Found', 'They said you had lost an empire and not found a role. You are half way to one.', 'island')),

    // ═════════════════════════════════════════════════════════════════════════
    CAN: buildTree('can',
        'The second-largest country on Earth, with the population of a large city spread along one border. Three quarters of what you sell goes to one customer, '
        + 'and that customer has started to talk about tariffs and annexation as if they were jokes. '
        + 'The ice in the north is opening. The science of the machine was born in your universities and went south to be built.',
        [
            problem('beside_the_elephant', 'fork', 'Sleeping Beside the Elephant',
                'Every twitch of the American economy is an earthquake in yours. Their president can close your factories with a signature.', { now: { powerPoints: 15 } }),
            answer('fortress_north_america', 'walls', 'Fortress North America',
                'One market, one perimeter, one energy grid. Give Washington what it asks on the border and on China, and stay inside the wall.', 10,
                { atOnce: [{ actionId: 'host_bases' }, { actionId: 'sanctions', targetId: 'CHN' }], growthPerYear: 0.004 }),
            answer('third_option', 'compass', 'The Third Option',
                'Pipelines to both oceans, trade pacts with Europe and Asia, a slow weaning from one customer. It was tried in the 1970s and abandoned.', 15,
                { closes: ['host_bases'], steadyActions: ['soft_power_campaign'], now: { infrastructure: 3 }, incomeBonus: 0.04 }),

            problem('opening_arctic', 'snowflake', 'The Opening Arctic',
                'The passage through your northern islands is ice-free for longer each summer. Russian and Chinese ships use it; your navy can barely reach it.', { now: { researchSeasons: 1 } }),
            answer('arctic_guard', 'shield', 'Guard the North',
                'Icebreakers, radar lines, a base that works in January. Sovereignty is what you can patrol.', 20,
                { unlocks: ['call_for_arms'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.2 } }),
            answer('northern_corridor', 'crane', 'The Northern Corridor',
                'Ports, rail and mines for the minerals every battery and chip needs, built with the peoples who live there. Wealth, and a wilderness that is one no longer.', 15,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { tradition: -2 }, growthPerYear: 0.005 }),

            problem('invented_here', 'flask', 'Invented Here, Built There',
                'Deep learning came out of Toronto and Montreal. The companies, the patents and most of the graduates are now in California.', { now: { researchSeasons: 1 } }),
            answer('sovereign_compute', 'chip', 'Sovereign Compute',
                'Cheap hydropower and a cold climate: build the public data centers and keep the researchers by giving them machines no university has.', 20,
                { unlocks: ['ai_megaproject'], now: { researchSeasons: 2, aiAdoption: 0.02 } }),
            answer('open_door_for_talent', 'door', 'The Open Door',
                'When others close their borders to engineers, open yours wider. The cities grow fast, and so do the rents.', 10,
                { unlocks: ['shelter_exiles'], now: { inequality: 0.02, tradition: -2 }, growthPerYear: 0.006 }),
        ],
        [
            direction('node', 'The Storehouse', 'Minerals, energy and fresh water the continent cannot do without. Nobody annexes a supplier they need willing.', 'indispensable_node', ['northern_corridor', 'sovereign_compute', 'fortress_north_america']),
            direction('frontline', 'The Northern Flank', 'Hold the Arctic and bring the allies in. Every ship that enters uninvited should count the price.', 'frontline_state', ['arctic_guard', 'fortress_north_america']),
            direction('broker', 'Peaceable Kingdom', 'A home for the talent every purge and visa ban sets loose, and a middle power everyone can sit beside.', 'sanctuary_state', ['open_door_for_talent', 'third_option', 'sovereign_compute']),
        ],
        goal('true_north', 'The True North', 'Half way to a country that is nobody\'s backyard.', 'snowflake')),

    // ═════════════════════════════════════════════════════════════════════════
    KOR: buildTree('kor',
        'Seventy years of armistice with a nuclear neighbour whose artillery can reach your capital. The lowest birth rate ever recorded in a country at peace. '
        + 'A handful of family conglomerates make the memory chips the whole machine age runs on, and much else besides. '
        + 'You rose faster than any country in history, and nobody is sure there will be Koreans to enjoy it.',
        [
            problem('neighbour_with_bomb', 'radiation', 'The Neighbour With the Bomb',
                'Pyongyang has warheads, missiles that reach America, and a new treaty with Moscow. Most of your people now say you should have a bomb of your own.', { now: { powerPoints: 15 } }),
            answer('own_deterrent', 'shield', 'A Deterrent of Our Own',
                'Missiles, submarines and everything short of the warhead itself, perhaps not short of it. Washington will object, and Beijing will punish.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.15, globalTension: 6 } }),
            answer('sunshine_again', 'bridge', 'Sunshine, Again',
                'Rice, factories at the border, family reunions. It bought quiet twice before, and both times the North kept building.', 10,
                { everyYear: [{ actionId: 'foreign_aid', targetId: 'PRK', costShare: 0.5 }], now: { globalTension: -6, legitimacy: -2 } }),

            problem('empty_cradles', 'hourglass', 'Empty Cradles',
                'Fewer than one child per woman. Schools are closing, the army cannot fill its ranks, and by mid-century half the country will be past sixty.', { now: { researchSeasons: 1 } }),
            answer('robot_republic', 'robot', 'The Robot Republic',
                'More robots per worker than anywhere on Earth already. Finish the job: factories, farms and care homes that need almost nobody.', 15,
                { everyYear: [{ actionId: 'automate_economy', costShare: 0.5 }], steadyActions: ['accelerate_ai'], now: { aiAdoption: 0.04 } }),
            answer('open_the_gates', 'door', 'Open the Gates',
                'A country that has thought of itself as one family for a thousand years invites millions of strangers to stay. Nothing else adds people.', 15,
                { unlocks: ['shelter_exiles'], closes: ['preserve_culture'], now: { tradition: -5 }, growthPerYear: 0.007 }),

            problem('republic_of_chaebol', 'chain', 'The Republic of the Conglomerates',
                'A few families own the firms that make a fifth of the economy. Presidents who crossed them fell; presidents who served them went to prison.', { now: { legitimacy: 2 } }),
            answer('break_the_families', 'scales', 'Break the Families\' Grip',
                'Courts that convict heirs, boards that answer to shareholders, room for firms that are not born inside a group. The groups will move investment abroad.', 15,
                { steadyActions: ['regulate_corporation'], now: { inequality: -0.03 }, perSeason: { legitimacy: 0.3 }, growthPerYear: -0.002 }),
            answer('national_champions', 'star', 'National Champions',
                'The groups built the country and their chips are its shield. Give them land, power and subsidies, and ask no questions about the heirs.', 10,
                { unlocks: ['chokepoint_industry'], closes: ['regulate_corporation'], now: { inequality: 0.03 }, growthPerYear: 0.005 }),
        ],
        [
            direction('node', 'The Memory of the World', 'Every data center on Earth is filled with your chips. A country that cannot be replaced cannot be abandoned.', 'indispensable_node', ['national_champions', 'robot_republic', 'open_the_gates']),
            direction('frontline', 'The Armistice Line', 'Arm to the teeth and keep the allies close. Seventy years of deterrence, and no reason to stop now.', 'frontline_state', ['own_deterrent', 'robot_republic', 'national_champions']),
            direction('spark', 'The Other Korea', 'Free, rich and loud, within sight of the North. Every drama smuggled across the border is an argument.', 'the_spark', ['break_the_families', 'sunshine_again', 'open_the_gates']),
        ],
        goal('miracle_continues', 'The Miracle Continues', 'Half way to proving the miracle on the Han was not a single generation\'s work.', 'chip')),

    // ═════════════════════════════════════════════════════════════════════════
    SAU: buildTree('sau',
        'A young kingdom on top of the cheapest oil on Earth, ruled by one family and, in practice, one man. '
        + 'The bargain was simple: no taxes, no votes, and the state provides. Oil will not pay for it for ever. '
        + 'You are spending the last great oil fortune on what comes after, and America, your guard for eighty years, is no longer your best customer.',
        [
            problem('after_oil', 'barrel', 'After Oil',
                'Nine tenths of the budget is still petroleum. Every electric car sold in China is a barrel you will not sell.', { now: { powerPoints: 15 } }),
            answer('cities_in_the_sand', 'crane', 'Cities in the Sand',
                'A line of mirrored towers in the desert, resorts on the Red Sea, a new capital for a new economy. Magnificent if it works; the money is spent either way.', 20,
                { unlocks: ['corporate_charter'], everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], growthPerYear: 0.003 }),
            answer('compute_for_crude', 'chip', 'Compute for Crude',
                'Energy is the raw material of the machine age and you have the cheapest. Turn gas and sunlight into data centers and rent them to everyone.', 20,
                { unlocks: ['ai_megaproject'], now: { aiAdoption: 0.03 }, incomeBonus: 0.04 }),

            problem('unwritten_bargain', 'key', 'The Unwritten Bargain',
                'Two thirds of your subjects are under thirty-five. They were promised jobs and concerts in place of a voice, and the clerics were promised nothing would change.', { now: { legitimacy: 2 } }),
            answer('open_the_malls', 'door', 'Cinemas and Stadiums',
                'Women at the wheel, festivals in the desert, the religious police sent home. The young are grateful; the old guard is counting the insults.', 15,
                { closes: ['preserve_culture'], now: { unrest: -5, tradition: -5 }, perSeason: { legitimacy: 0.2 } }),
            answer('custodian', 'columns', 'Custodian of the Two Holy Places',
                'The throne rests on the faith. Keep the clerics close, the cameras closer, and let change come at the pace of the oldest prince.', 10,
                { unlocks: ['sovereign_stack'], steadyActions: ['preserve_culture'], now: { tradition: 4, surveillance: 5 } }),

            problem('whose_umbrella', 'fork', 'Whose Umbrella',
                'America guarded the oil for eighty years and now pumps its own. China buys a quarter of yours and asks to pay in yuan. Iran is an hour away by missile.', { now: { powerPoints: 15 } }),
            answer('american_guarantee', 'shield', 'A Treaty With Washington',
                'A written defence pact, their reactors and their aircraft, in exchange for keeping Beijing out of your networks and your ports.', 15,
                { unlocks: ['call_for_arms'], now: { militaryFactor: 1.1, globalTension: 2 } }),
            answer('eastward', 'compass', 'Sell to the East',
                'Long contracts in yuan, Chinese towers and cameras, a seat in their clubs. The customer is reliable; whether he would fight for you, nobody knows.', 10,
                { unlocks: ['play_patrons'], atOnce: [{ actionId: 'expand_surveillance' }], incomeBonus: 0.06 }),
        ],
        [
            direction('two_patrons', 'Between Washington and Beijing', 'One guards the wells, the other buys the oil. Let both bid, and keep both waiting.', 'two_patrons', ['american_guarantee', 'eastward', 'compute_for_crude']),
            direction('hermit', 'A Bomb If Tehran Has One', 'You have said it aloud: if they get one, you get one. Arms far beyond your size buy a great deal of attention.', 'hermit_bomb', ['custodian', 'american_guarantee']),
            direction('soldiers', 'Chequebook and Sword', 'Money and guards for every friendly throne and general in the region. Those you prop up are yours.', 'soldiers_for_hire', ['cities_in_the_sand', 'open_the_malls', 'eastward']),
        ],
        goal('kingdom_after_oil', 'The Kingdom After Oil', 'Half way to a throne that does not rest on a barrel.', 'barrel')),

    // ═════════════════════════════════════════════════════════════════════════
    AUS: buildTree('aus',
        'A rich, empty continent at the far end of Asia. You grew wealthy selling rocks to China, and you shelter under the navy of China\'s rival. '
        + 'The land is the driest inhabited one on Earth and getting drier. '
        + 'For two centuries a great and powerful friend looked after the hard questions. They are yours now.',
        [
            problem('the_quarry', 'gear', 'The Quarry',
                'Iron ore, coal and gas are most of what you sell. You dig it up, ship it out, and buy it back as steel, solar panels and cars.', { now: { powerPoints: 15 } }),
            answer('refine_at_home', 'factory', 'Refine It Here',
                'Lithium, rare earths and green iron processed where they are mined, so that the West has a supply China does not control. Costly, and slow to pay.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], growthPerYear: 0.005 }),
            answer('dig_and_ship', 'coins', 'Dig and Ship',
                'Do what you are best at with mines that run themselves. The money is excellent until the day the customer finds another quarry.', 10,
                { everyYear: [{ actionId: 'automate_economy', costShare: 0.5 }], incomeBonus: 0.07 }),

            problem('customer_and_ally', 'fork', 'Customer and Ally',
                'A third of your exports go to China. When you asked where a virus came from, they stopped buying your wine, barley and coal.', { now: { powerPoints: 15 } }),
            answer('nuclear_submarines', 'ship', 'The Submarine Pact',
                'Nuclear-powered boats built with America and Britain, and their bombers on your northern airfields. A generation of spending, and a target painted on the north.', 20,
                { atOnce: [{ actionId: 'host_bases' }], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.15, globalTension: 4 } }),
            answer('stabilise', 'bridge', 'Stabilise the Relationship',
                'Say less, sell more, and keep the alliance out of the headlines. Trade returns; so does the question of what you would do in a war.', 10,
                { closes: ['host_bases'], now: { globalTension: -4 }, incomeBonus: 0.04 }),

            problem('fire_and_drought', 'flame', 'Fire and Drought',
                'A summer of fire burned an area the size of England. The reef is bleaching, the rivers run dry, and your coal is part of the reason.', { now: { legitimacy: 2 } }),
            answer('sun_and_wire', 'bolt', 'Sun and Wire',
                'More sunlight than anywhere with a government this stable. Build the panels, the cables and the hydrogen, and sell power instead of coal.', 15,
                { steadyActions: ['invest_infrastructure'], closes: ['restrict_ai'], now: { infrastructure: 4 } }),
            answer('pacific_family', 'island', 'The Pacific Family',
                'The island states are drowning and being courted. Visas, cables, police training and a place to move to, before someone else offers them.', 10,
                { everyYear: [{ actionId: 'foreign_aid', targetId: 'VUT', costShare: 0.5 }], steadyActions: ['foreign_aid'] }),
        ],
        [
            direction('node', 'The Mine the West Depends On', 'Every battery and magnet outside China starts in your ground. Make sure it is refined there too.', 'indispensable_node', ['refine_at_home', 'dig_and_ship', 'sun_and_wire']),
            direction('frontline', 'The Southern Anchor', 'Arm, host the allies, and make any fleet that sails south count the price.', 'frontline_state', ['nuclear_submarines', 'refine_at_home']),
            direction('broker', 'A Good Neighbour', 'A safe harbour for the Pacific\'s people and a quiet room for the powers that court them.', 'sanctuary_state', ['stabilise', 'pacific_family', 'sun_and_wire']),
        ],
        goal('lucky_country', 'The Lucky Country, By Design', 'They called your luck undeserved. Half of it is now earned.', 'island')),

    // ═════════════════════════════════════════════════════════════════════════
    PRK: buildTree('prk',
        'A garrison state of twenty-six million, sealed from the world and ruled by the third generation of one family. '
        + 'You cannot feed your people without help and cannot accept help without risk. '
        + 'You have the one thing that makes great powers pay attention, and two patrons who do not trust each other. Survival is the whole of policy.',
        [
            problem('hungry_garrison', 'wheat', 'The Hungry Garrison',
                'The fields do not feed the country and the factories do not run. What keeps people alive is a market the state forbids and depends on.', { now: { unrest: -2 } }),
            answer('tolerated_markets', 'coins', 'The Tolerated Market',
                'Let the traders trade and tax them. The country eats better; every stall is also a place where people talk.', 10,
                { unlocks: ['corporate_charter'], growthPerYear: 0.008, perSeason: { unrest: 0.2 } }),
            answer('army_first', 'blade', 'The Army First',
                'Whatever there is goes to the soldiers and the rocket men. They are the regime; the rest will endure as they always have.', 10,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], closes: ['raise_welfare'], now: { militaryFactor: 1.12 }, growthPerYear: -0.004 }),

            problem('only_card', 'radiation', 'The Only Card',
                'Without the bomb you are a poor dictatorship of no interest to anyone. With it, presidents fly to meet you. Everything depends on never giving it up.', { now: { powerPoints: 20 } }),
            answer('more_warheads', 'radiation', 'More Warheads, Longer Reach',
                'Solid-fuel missiles, submarines, a satellite to aim them. Each test brings sanctions and a little more respect.', 20,
                { unlocks: ['brinkmanship'], now: { militaryFactor: 1.2, globalTension: 8, legitimacy: 2 } }),
            answer('sell_the_freeze', 'hourglass', 'Sell the Freeze',
                'Promise to stop, be paid to stop, and stop for a while. It has worked on three American presidents. The generals call it humiliation.', 10,
                { unlocks: ['play_patrons'], now: { powerPoints: 45, globalTension: -6, legitimacy: -3 } }),

            problem('leaking_screens', 'walls', 'Sealed Border, Leaking Screens',
                'Memory sticks of southern dramas cross the river every night. The young know how the rest of the peninsula lives.', { now: { researchSeasons: 1 } }),
            answer('keyboard_army', 'network', 'The Keyboard Army',
                'A few thousand of your best, trained from childhood, earning hard currency by theft and contract work abroad. The one export nobody can sanction.', 15,
                { everyYear: [{ actionId: 'espionage', targetId: 'KOR', costShare: 0.5 }], steadyActions: ['cyber_attack'], incomeBonus: 0.08 }),
            answer('tighten_the_seal', 'lens', 'Tighten the Seal',
                'A second fence, machine eyes on every crossing, prison for a foreign song. The leak slows. The fear must be kept fresh.', 10,
                { unlocks: ['sovereign_stack'], closes: ['open_internet'], now: { surveillance: 8, unrest: -4 } }),
        ],
        [
            direction('two_patrons', 'Between Moscow and Beijing', 'Shells for one, a buffer for the other. Let both bid for you, as your grandfather did.', 'two_patrons', ['tolerated_markets', 'sell_the_freeze', 'keyboard_army']),
            direction('hermit', 'The Hermit\'s Bomb', 'Arms far beyond your size, and crises that end with someone paying to calm you down.', 'hermit_bomb', ['more_warheads', 'army_first', 'tighten_the_seal']),
            direction('soldiers', 'Soldiers for Export', 'Infantry for Russia\'s war, engineers and guards for anyone who pays. Each regime you prop up owes you.', 'soldiers_for_hire', ['army_first', 'keyboard_army', 'tolerated_markets']),
        ],
        goal('dynasty_endures', 'The Dynasty Endures', 'Half way to a fourth generation.', 'radiation')),

    // ═════════════════════════════════════════════════════════════════════════
    VNM: buildTree('vnm',
        'A hundred million people, one party, and a talent for outlasting larger powers. You fought France, America and China within living memory and now trade with all three. '
        + 'The factories leaving China are arriving on your coast. '
        + 'You call your foreign policy bamboo: firm roots, flexible branches. The wind is rising.',
        [
            problem('bamboo_in_wind', 'fork', 'Bamboo in the Wind',
                'America is your largest market and your old enemy. China is your largest supplier, your party\'s elder brother, and the navy in your waters.', { now: { powerPoints: 15 } }),
            answer('lean_west', 'chip', 'The Chip Partnership',
                'American firms want a second home for packaging and design. Take their training and their factories, and the suspicion in Beijing that comes with them.', 15,
                { closes: ['nationalize_corporation'], now: { researchSeasons: 2, globalTension: 2 } }),
            answer('comrades_next_door', 'bridge', 'Comrades and Neighbours',
                'Railways to the Chinese border, parts from their factories, a party that understands yours. Cheap and close, and your people have a long memory of the north.', 10,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { legitimacy: -2 }, incomeBonus: 0.05 }),

            problem('assembly_trap', 'factory', 'The Assembly Trap',
                'Half the world\'s phones pass through your factories. The designs, the chips and the profits pass through somebody else\'s.', { now: { researchSeasons: 1 } }),
            answer('engineers_not_hands', 'book', 'Engineers, Not Hands',
                'Fifty thousand chip engineers trained in a decade, your own design houses, your own brands. A decade is a long time to wait.', 15,
                { everyYear: [{ actionId: 'fund_research', costShare: 0.5 }], steadyActions: ['invest_education'], growthPerYear: 0.003 }),
            answer('workshop_of_the_move', 'crane', 'The Workshop of the Great Move',
                'Take every assembly line that leaves China, as fast as the ports can be built. Fast money, thin margins, and robots are coming for the lines.', 10,
                { unlocks: ['corporate_charter'], now: { inequality: 0.02 }, growthPerYear: 0.007 }),

            problem('east_sea', 'ship', 'The East Sea',
                'China claims the sea off your coast almost to the beach, and has built airfields on reefs you call yours. Your fishermen are rammed and your oil rigs warned off.', { now: { legitimacy: 2 } }),
            answer('guard_the_reefs', 'shield', 'Guard the Reefs',
                'Missile boats, coastal batteries, your own dredgers on your own reefs. You will not win a war; you can make one too costly to start.', 20,
                { unlocks: ['call_for_arms'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.4, globalTension: 4 } }),
            answer('shelve_the_dispute', 'hourglass', 'Shelve the Dispute',
                'Joint patrols, shared fishing, the lines left undrawn. Quiet water now; the reefs are not coming back.', 10,
                { closes: ['sanctions'], now: { globalTension: -5, legitimacy: -3 }, growthPerYear: 0.003 }),
        ],
        [
            direction('two_patrons', 'Bamboo Diplomacy', 'Let Washington and Beijing both invest, both court, and both wait.', 'two_patrons', ['lean_west', 'comrades_next_door', 'shelve_the_dispute', 'workshop_of_the_move']),
            direction('hermit', 'The Porcupine of the East Sea', 'Arms far beyond your size. You have taught three great powers what it costs to press you.', 'hermit_bomb', ['guard_the_reefs', 'engineers_not_hands']),
            direction('soldiers', 'Advisers to the Neighbours', 'You have garrisoned Laos and Cambodia before. Friendly regimes on your borders are worth what they cost.', 'soldiers_for_hire', ['guard_the_reefs', 'comrades_next_door', 'workshop_of_the_move']),
        ],
        goal('dragon_ascending', 'The Ascending Dragon', 'Half way to being rich before you are old, and nobody\'s province.', 'ship')),

    // ═════════════════════════════════════════════════════════════════════════
    ISR: buildTree('isr',
        'Ten million people, enemies on every border, and more engineers per head than any country on Earth. '
        + 'You have fought since the day you were founded and since 2023 without pause. '
        + 'The army is the people, the people are divided about what the state is for, and the engineers who pay for it all can work from anywhere.',
        [
            problem('war_on_every_border', 'front', 'War on Every Border',
                'Gaza, Lebanon, the West Bank, and behind them Iran. Reservists have served for hundreds of days. No one can say what victory would look like.', { now: { powerPoints: 15 } }),
            answer('iron_wall', 'walls', 'The Iron Wall',
                'Strength until the enemy gives up hope: more interceptors, more brigades, no withdrawal without a price. It has kept you alive, and at war.', 20,
                { unlocks: ['call_for_arms'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.12, globalTension: 4 } }),
            answer('regional_deal', 'bridge', 'The Regional Deal',
                'Recognition from Riyadh and the Gulf, a common front against Tehran, and in exchange a road toward a Palestinian state. Your coalition may not survive the signing.', 15,
                { atOnce: [{ actionId: 'sanctions', targetId: 'IRN' }], now: { globalTension: -6, legitimacy: -3 }, incomeBonus: 0.05 }),

            problem('court_and_street', 'splitHouse', 'The Court and the Street',
                'There is no constitution. The government tried to take power from the judges and half the country filled the streets for a year. Secular and devout no longer want the same state.', { now: { legitimacy: 2 } }),
            answer('write_constitution', 'book', 'Write the Constitution',
                'Seventy-five years late: settle who serves, who judges and who decides. Every side must lose something, and each believes it will lose most.', 15,
                { steadyActions: ['political_reform'], perSeason: { legitimacy: 0.3, unrest: -0.2 } }),
            answer('majority_decides', 'crowd', 'The Majority Decides',
                'Those who win elections govern, and judges do not. The coalition holds; the pilots and programmers who protested start to look at flights.', 10,
                { closes: ['political_reform'], now: { legitimacy: 3 }, perSeason: { unrest: 0.2 }, growthPerYear: -0.002 }),

            problem('startup_nation_leaving', 'chip', 'Start-Up Nation, Leaving',
                'A tenth of the workforce produces half the exports. They are in the reserves a third of the year, and every one of them has an offer abroad.', { now: { researchSeasons: 1 } }),
            answer('arms_of_the_machine_age', 'drone', 'Arms of the Machine Age',
                'Interceptors, drones and targeting systems proven in your own wars, sold to every government that fears its neighbour. A good business with customers you will not choose.', 15,
                { everyYear: [{ actionId: 'cyber_attack', targetId: 'IRN', costShare: 0.5 }], now: { globalTension: 2 }, incomeBonus: 0.05 }),
            answer('keep_the_engineers', 'flask', 'Keep the Engineers',
                'Spread the burden of service, fund the universities, and make it a country they want to raise children in. That means taking money from those who do not serve.', 15,
                { unlocks: ['shelter_exiles'], steadyActions: ['invest_education'], now: { unrest: 2 }, growthPerYear: 0.004 }),
        ],
        [
            direction('frontline', 'A Nation in Arms', 'Arm to the teeth, bring the allies in, and make every aggressor count the price.', 'frontline_state', ['iron_wall', 'arms_of_the_machine_age', 'majority_decides']),
            direction('node', 'The Laboratory State', 'Cyber, chips and medicine the world cannot easily buy elsewhere. Small, and too useful to lose.', 'indispensable_node', ['arms_of_the_machine_age', 'keep_the_engineers', 'regional_deal']),
            direction('broker', 'A Place Among the Neighbours', 'The talent the region\'s purges expel, and a table where old enemies do business.', 'sanctuary_state', ['regional_deal', 'write_constitution', 'keep_the_engineers']),
        ],
        goal('never_again_secured', 'A Normal Country', 'The founders wanted a state like any other. You are half way.', 'star')),

    // ═════════════════════════════════════════════════════════════════════════
    IRN: buildTree('irn',
        'A revolution in its fifth decade, governing a young, educated country that mostly did not choose it. '
        + 'Sanctions have cut you off from the world\'s banks; your allies abroad have been battered; your scientists are weeks from a bomb you say you do not want. '
        + 'The men who made the revolution are old. What follows them is the question.',
        [
            problem('forty_years_of_sanctions', 'chain', 'Forty Years of Sanctions',
                'Oil sold at a discount to one buyer, a currency that has lost nine tenths of its value, aircraft kept flying with smuggled parts.', { now: { powerPoints: 15 } }),
            answer('resistance_economy', 'factory', 'The Resistance Economy',
                'Make it at home, trade by barter, trust no bank you do not own. It keeps the lights on and the Guards rich.', 10,
                { unlocks: ['sovereign_stack'], steadyActions: ['espionage'], growthPerYear: 0.003 }),
            answer('deal_for_relief', 'door', 'A Deal for Relief',
                'Limits on the centrifuges in return for your own money back. Growth returns at once, and the hardliners say the revolution has been sold.', 15,
                { unlocks: ['play_patrons'], now: { globalTension: -6, legitimacy: -3 }, growthPerYear: 0.009 }),

            problem('young_country_old_revolution', 'crowd', 'A Young Country, an Old Revolution',
                'A young woman died in custody over a headscarf and the country burned for months. Most Iranians were born after 1979 and owe it nothing.', { now: { unrest: -2 } }),
            answer('loosen_the_veil', 'key', 'Look Away',
                'Stop enforcing what cannot be enforced. The streets calm. The clerics ask what the republic is, if not its laws.', 10,
                { atOnce: [{ actionId: 'reduce_surveillance' }], closes: ['crackdown'], now: { unrest: -7, tradition: -5 } }),
            answer('the_guards_hold', 'lens', 'The Guards Hold',
                'Cameras that recognise an uncovered head, courts that work quickly, a network that can be switched off by province. Order, bought on credit.', 15,
                { steadyActions: ['crackdown'], closes: ['reduce_surveillance'], now: { surveillance: 7, unrest: -4, legitimacy: -3 } }),

            problem('the_threshold', 'radiation', 'The Threshold',
                'Enough enriched uranium for several warheads, and a ruling against building one. Your enemies have already bombed the sites once.', { now: { researchSeasons: 1 } }),
            answer('cross_it', 'radiation', 'Cross It',
                'No country with a bomb has been invaded. Build it, test it, and accept that every neighbour will want one too.', 25,
                { unlocks: ['brinkmanship'], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.25, globalTension: 10 } }),
            answer('rebuild_the_axis', 'strings', 'Rebuild the Axis',
                'Militias, missiles and friendly movements from the Gulf to the Mediterranean. They fight so that you do not have to. Most of them were broken in the last war.', 15,
                { unlocks: ['expeditionary_corps'], everyYear: [{ actionId: 'information_warfare', targetId: 'ISR', costShare: 0.5 }] }),
        ],
        [
            direction('two_patrons', 'Neither East Nor West, But Both', 'Moscow wants your drones, Beijing your oil, Europe your signature. Let each bid.', 'two_patrons', ['deal_for_relief', 'resistance_economy', 'loosen_the_veil']),
            direction('hermit', 'The Bomb in the Basement', 'Arms far beyond your size, and crises that end with someone paying to calm you down.', 'hermit_bomb', ['cross_it', 'the_guards_hold', 'resistance_economy']),
            direction('soldiers', 'The Axis of Resistance', 'Advisers and expeditionary corps wherever a friendly regime wobbles. Each one you prop up is yours.', 'soldiers_for_hire', ['rebuild_the_axis', 'the_guards_hold']),
        ],
        goal('republic_outlives_founders', 'The Republic Outlives Its Founders', 'Half way to a succession that is not a collapse.', 'flame')),

    // ═════════════════════════════════════════════════════════════════════════
    MEX: buildTree('mex',
        'A hundred and thirty million people beside the richest market on Earth, which is at once your customer, your employer and your judge. '
        + 'In a third of the country the law is whatever the cartel says it is. '
        + 'The factories leaving Asia want to come to you. Whether they do depends on power, water, and who controls the road.',
        [
            problem('the_other_government', 'blade', 'The Other Government',
                'The cartels field more armed men than some armies, choose mayors, tax avocados and run their own drones. Thirty thousand people are killed in a year.', { now: { legitimacy: 2 } }),
            answer('iron_fist', 'shield', 'The Iron Fist',
                'Soldiers in the streets, mass arrests, prisons the size of towns. A neighbour did it and murders fell by nine tenths. So did the rights of the accused.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], closes: ['reduce_surveillance'], now: { surveillance: 7, unrest: -6, militaryFactor: 1.3 } }),
            answer('jobs_not_bullets', 'heart', 'Jobs, Not Bullets',
                'Scholarships and work for the boys the cartels would recruit. It reaches the cause, in a generation. The killing continues meanwhile.', 15,
                { everyYear: [{ actionId: 'invest_education', costShare: 0.5 }], now: { welfare: 0.06 }, perSeason: { legitimacy: 0.3 } }),

            problem('factory_next_door', 'factory', 'The Factory Next Door',
                'Companies afraid of China want plants within a truck\'s drive of Texas. You lack the electricity, the water and the engineers to take them all.', { now: { powerPoints: 15 } }),
            answer('take_every_plant', 'crane', 'Take Every Plant',
                'Industrial parks, gas pipelines, visas for foreign managers. The north booms. It is still somebody else\'s factory.', 15,
                { unlocks: ['corporate_charter'], now: { inequality: 0.02 }, growthPerYear: 0.007 }),
            answer('made_by_mexico', 'book', 'Made by Mexico',
                'Suppliers, design houses and technical schools of your own, so that the next generation of plants is owned here. Slower, and much harder.', 15,
                { everyYear: [{ actionId: 'fund_research', costShare: 0.5 }], steadyActions: ['invest_education'], growthPerYear: 0.004 }),

            problem('the_northern_judge', 'gate', 'The Northern Judge',
                'Tariffs if the migrants cross, tariffs if the drugs cross, and talk of missiles against the cartels on your soil. Eleven million of your citizens live on the other side.', { now: { powerPoints: 15 } }),
            answer('washingtons_gatekeeper', 'gate', 'Washington\'s Gatekeeper',
                'Your guard on your southern border, their agents in your ports. The tariffs stay off. Your neighbours to the south learn what you are for.', 10,
                { atOnce: [{ actionId: 'host_bases' }], now: { powerPoints: 35, legitimacy: -3 }, incomeBonus: 0.04 }),
            answer('voice_of_latin_america', 'globe', 'The Voice of Latin America',
                'Speak for the hemisphere that is not the United States: asylum for its exiles, mediation in its quarrels, pride at home. The tariffs are always one speech away.', 10,
                { unlocks: ['shelter_exiles'], closes: ['host_bases'], now: { legitimacy: 3 } }),
        ],
        [
            direction('node', 'The Workshop of North America', 'When the continent\'s cars, chips and medicines are assembled on your soil, nobody closes the border.', 'indispensable_node', ['take_every_plant', 'made_by_mexico', 'washingtons_gatekeeper']),
            direction('frontline', 'The State Takes Back the Road', 'Arm, bring the allies in, and make every warlord count the price.', 'frontline_state', ['iron_fist', 'washingtons_gatekeeper']),
            direction('broker', 'The Refuge of the Americas', 'You took in Spain\'s republicans and Chile\'s exiles. Be that home again, and the table where the hemisphere talks.', 'sanctuary_state', ['voice_of_latin_america', 'jobs_not_bullets', 'made_by_mexico']),
        ],
        goal('so_close_to_itself', 'Master of Its Own House', 'So far from God, so close to the United States. Half way to its own.', 'gate')),

    // ═════════════════════════════════════════════════════════════════════════
    IDN: buildTree('idn',
        'The fourth most populous country on Earth, spread across seventeen thousand islands and three time zones, and somehow overlooked. '
        + 'Under your soil is the nickel every battery needs. '
        + 'You are a democracy of a quarter-century\'s standing, with a general in the palace again and a tradition of belonging to nobody\'s camp.',
        [
            problem('the_nickel_card', 'gear', 'The Nickel Card',
                'You hold the largest nickel reserves in the world. For decades you shipped the ore raw and bought back the steel.', { now: { powerPoints: 15 } }),
            answer('ban_the_raw_ore', 'factory', 'Ban the Raw Ore',
                'No ore leaves unprocessed. Smelters and battery plants arrive, mostly Chinese, mostly coal-fired. The trade courts rule against you and you carry on.', 15,
                { unlocks: ['corporate_charter'], now: { globalTension: 2 }, growthPerYear: 0.006 }),
            answer('sell_to_all', 'coins', 'Sell to Every Bidder',
                'Open pits, open tenders, American and Chinese buyers in the same room. Quick money, and the smelting stays abroad.', 10,
                { unlocks: ['play_patrons'], closes: ['sanctions'], incomeBonus: 0.05 }),

            problem('seventeen_thousand_islands', 'island', 'Seventeen Thousand Islands',
                'Half the people live on one island whose capital is sinking into the sea. The other islands have the resources and little else.', { now: { legitimacy: 2 } }),
            answer('new_capital', 'crane', 'A Capital in the Forest',
                'A new city on Borneo, built from nothing, to pull the country\'s centre of gravity east. Half built, half funded, and wholly symbolic.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { legitimacy: 2 } }),
            answer('digital_archipelago', 'network', 'The Digital Archipelago',
                'Cables and satellites to every inhabited island, schools and clinics that arrive by screen. Cheaper than bridges, and it reaches the young first.', 15,
                { everyYear: [{ actionId: 'invest_education', costShare: 0.5 }], now: { aiAdoption: 0.03 } }),

            problem('reform_at_twenty_five', 'columns', 'Reform, Twenty-Five Years On',
                'The dictatorship fell in 1998. Now officers sit in ministries again, the anti-corruption agency has been tamed, and students are back in the streets.', { now: { powerPoints: 15 } }),
            answer('guard_the_reform', 'scales', 'Guard the Reform',
                'Soldiers back to barracks, courts with teeth, elections nobody doubts. The men who would lose by it are the men who run things.', 15,
                { steadyActions: ['political_reform'], closes: ['expand_surveillance'], perSeason: { legitimacy: 0.3 } }),
            answer('guided_democracy', 'handDome', 'Guided Democracy',
                'A strong hand, free lunches for schoolchildren, and few questions. It has a long history here and most people do not mind, until they do.', 10,
                { atOnce: [{ actionId: 'raise_welfare' }], closes: ['political_reform'], now: { legitimacy: 3, unrest: -3 } }),
        ],
        [
            direction('node', 'The Battery of the World', 'One metal every electric machine depends on, and therefore one country nobody can afford to lose.', 'indispensable_node', ['ban_the_raw_ore', 'sell_to_all', 'guided_democracy']),
            direction('broker', 'Free and Active', 'You hosted the first conference of the non-aligned. Host the next, and every quarrel in between.', 'sanctuary_state', ['new_capital', 'digital_archipelago', 'sell_to_all', 'guided_democracy']),
            direction('spark', 'Democracy With a Muslim Majority', 'The largest Muslim country on Earth votes, argues and changes its rulers. Others notice.', 'the_spark', ['guard_the_reform', 'digital_archipelago', 'ban_the_raw_ore']),
        ],
        goal('golden_indonesia', 'Golden Indonesia', 'A rich country by its hundredth birthday was the promise. Half way.', 'island')),

    // ═════════════════════════════════════════════════════════════════════════
    PAK: buildTree('pak',
        'Two hundred and fifty million people, nuclear weapons, and a treasury that has been to the lenders twenty-three times. '
        + 'The army has ruled directly or from behind a curtain for most of the country\'s life. '
        + 'A larger enemy lies to the east and a lawless frontier to the west. China builds your roads; the Gulf pays your bills.',
        [
            problem('twenty_fourth_bailout', 'bill', 'The Twenty-Fourth Bailout',
                'Reserves cover a few weeks of imports. Each rescue comes with conditions that are met until the money arrives.', { now: { powerPoints: 15 } }),
            answer('take_the_medicine', 'scales', 'Take the Medicine',
                'Tax the landlords and the generals\' businesses, end the fuel subsidies, sell the airline. The street will pay first and thank you never.', 15,
                { atOnce: [{ actionId: 'cut_welfare' }], closes: ['share_spoils'], now: { unrest: 4 }, growthPerYear: 0.007 }),
            answer('the_corridor', 'bridge', 'The Corridor',
                'Chinese ports, power plants and railways from the mountains to the sea. The lights come on. The debt is owed to one neighbour.', 10,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], incomeBonus: 0.04 }),

            problem('barracks_rule', 'columns', 'The Barracks Rule',
                'No prime minister has ever finished a term. The most popular politician in the country is in prison, and everyone knows who put him there.', { now: { unrest: -2 } }),
            answer('the_army_decides', 'blade', 'The Army Decides',
                'Say openly what is true: the generals run the state and its economy. Order is kept. Legitimacy is a word for other countries.', 10,
                { steadyActions: ['crackdown'], closes: ['democratic_opening'], now: { militaryFactor: 1.1, legitimacy: -3 } }),
            answer('civilian_face', 'crowd', 'Back to Barracks',
                'A real election and a government allowed to govern. The army keeps its budget and loses its veto, if it keeps its word.', 15,
                { steadyActions: ['political_reform'], closes: ['purge'], now: { militaryFactor: 0.95 }, perSeason: { legitimacy: 0.4 } }),

            problem('kashmir_and_frontier', 'front', 'Kashmir and the Frontier',
                'India grows richer and better armed each year. On the other border, the movement you once sheltered now shelters those who bomb your cities.', { now: { powerPoints: 15 } }),
            answer('full_spectrum_deterrence', 'radiation', 'Full-Spectrum Deterrence',
                'Small warheads for the battlefield, missiles at sea, drones over the line. You cannot match India\'s army, so make every clash a nuclear question.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.2, globalTension: 7 } }),
            answer('quiet_borders', 'door', 'Quiet Borders',
                'Trade across the eastern line, a fence and a bargain on the western one. Peace is cheap. The army needs an enemy to justify its share.', 10,
                { closes: ['information_warfare'], now: { globalTension: -5, legitimacy: -2 }, growthPerYear: 0.004 }),
        ],
        [
            direction('two_patrons', 'Beijing\'s Road, Washington\'s Phone Call', 'One builds, the other still needs you when the region burns. Keep both waiting.', 'two_patrons', ['take_the_medicine', 'the_corridor', 'civilian_face', 'quiet_borders']),
            direction('hermit', 'The Bomb That Keeps the Lenders Patient', 'A nuclear state cannot be allowed to fail. Arms far beyond your size, and crises someone else pays to end.', 'hermit_bomb', ['full_spectrum_deterrence', 'the_army_decides']),
            direction('soldiers', 'Sword of the Gulf', 'Your officers have guarded Gulf thrones for fifty years. Send more, and collect.', 'soldiers_for_hire', ['the_army_decides', 'the_corridor', 'full_spectrum_deterrence']),
        ],
        goal('land_of_the_pure', 'A State That Stands', 'Half way to a country that does not need rescuing.', 'radiation')),

    // ═════════════════════════════════════════════════════════════════════════
    TUR: buildTree('tur',
        'A country on two continents, in one alliance, with friends in the other camp. You hold the straits to the Black Sea, the second-largest army in the alliance, '
        + 'and a currency that has lost most of its value in a decade. '
        + 'One man has ruled for a generation. Your drones changed how small wars are fought.',
        [
            problem('melting_lira', 'coins', 'The Melting Lira',
                'Prices doubled in a year more than once. The savings of the middle class are gone, and the young train as doctors in order to leave.', { now: { unrest: -2 } }),
            answer('orthodox_turn', 'scales', 'The Orthodox Turn',
                'High interest rates, a tight budget, bankers the markets trust. It works slowly, and it is everything you told voters you would never do.', 15,
                { atOnce: [{ actionId: 'cut_welfare' }], closes: ['share_spoils'], now: { unrest: 3 }, growthPerYear: 0.007 }),
            answer('growth_at_any_price', 'crane', 'Growth at Any Price',
                'Cheap credit, concrete and exports. The cranes keep moving and the wages keep melting. There is always another election to win.', 10,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { legitimacy: 3, inequality: 0.03 }, perSeason: { unrest: 0.2 } }),

            problem('keeper_of_the_straits', 'strait', 'Keeper of the Straits',
                'You are in the Western alliance and bought Russian air defences. You arm Ukraine and buy Moscow\'s gas. Each side tolerates it because of where you sit.', { now: { powerPoints: 20 } }),
            answer('anchor_in_the_alliance', 'shield', 'Anchor in the Alliance',
                'Give up the Russian missiles, get the fighter jets, and be the eastern wall again. Your room to manoeuvre shrinks to the width of the treaty.', 15,
                { unlocks: ['call_for_arms'], now: { militaryFactor: 1.08, globalTension: 2 } }),
            answer('eurasian_swing', 'compass', 'The Eurasian Swing',
                'Gas hub for Russia, rail link for China, mediator for everyone. It pays well until the day you are asked which side you are on.', 10,
                { unlocks: ['host_summit'], closes: ['sanctions'], incomeBonus: 0.06 }),

            problem('drone_that_changed_wars', 'drone', 'The Drone That Changed Wars',
                'A cheap armed drone built by one family firm decided wars in the Caucasus and North Africa. Thirty governments have bought it.', { now: { researchSeasons: 1 } }),
            answer('arms_bazaar', 'harbour', 'The Arms Bazaar',
                'Drones, corvettes and armoured cars for any government that can pay, with training and no lectures. Customers become clients.', 15,
                { atOnce: [{ actionId: 'security_pact', targetId: 'ETH' }], steadyActions: ['security_pact'], incomeBonus: 0.05 }),
            answer('a_fighter_of_our_own', 'star', 'A Fighter of Our Own',
                'A whole defence industry at home: engines, jets, carriers, the machine minds that fly them. Nobody will be able to embargo you again.', 20,
                { everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { researchSeasons: 2, militaryFactor: 1.1 } }),
        ],
        [
            direction('two_patrons', 'Between the Alliance and the Steppe', 'Let Washington and Moscow both bid for the straits, and keep both waiting.', 'two_patrons', ['anchor_in_the_alliance', 'eurasian_swing', 'orthodox_turn']),
            direction('hermit', 'Nobody\'s Junior Partner', 'Arms far beyond your size, and a talent for crises that end with someone paying to calm you down.', 'hermit_bomb', ['a_fighter_of_our_own', 'growth_at_any_price', 'eurasian_swing']),
            direction('soldiers', 'The New Ottoman Reach', 'Bases in Libya, Somalia, Qatar and Syria already. Every regime you prop up becomes yours.', 'soldiers_for_hire', ['arms_bazaar', 'a_fighter_of_our_own', 'growth_at_any_price']),
        ],
        goal('century_of_turkiye', 'The Second Century', 'The republic turned a hundred. Half way to deserving the next.', 'strait')),

    // ═════════════════════════════════════════════════════════════════════════
    EGY: buildTree('egy',
        'A hundred and fourteen million people on a strip of green beside one river, in a country that is otherwise desert. '
        + 'You import more wheat than anyone on Earth and pay for it with a canal, tourists and loans. '
        + 'The army runs the state and much of the economy. Upstream, another country has built a dam.',
        [
            problem('river_and_dam', 'wheat', 'The River and the Dam',
                'Nearly all your water arrives from other countries. Ethiopia has dammed the Blue Nile and fills the reservoir as it pleases.', { now: { powerPoints: 15 } }),
            answer('water_is_a_red_line', 'blade', 'Water Is a Red Line',
                'Aircraft that can reach the dam, friends on Ethiopia\'s borders, and the threat left unspoken. A bluff that might one day have to be played.', 15,
                { atOnce: [{ actionId: 'sanctions', targetId: 'ETH' }], everyYear: [{ actionId: 'build_military', costShare: 0.5 }], now: { militaryFactor: 1.5, globalTension: 5 } }),
            answer('sun_and_seawater', 'bolt', 'Sun and Seawater',
                'Desalination plants on two coasts run on desert sunlight, canals lined, every drop counted. It costs a fortune you must borrow.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { infrastructure: 3 } }),

            problem('bread_for_a_hundred_million', 'coins', 'Bread for a Hundred Million',
                'Subsidised bread feeds two thirds of the country. The last time a government touched the price, there were riots within the day.', { now: { unrest: -2 } }),
            answer('keep_the_subsidy', 'heart', 'Keep the Bread Cheap',
                'Whatever else is cut, not this. The street stays quiet and the debt grows.', 10,
                { closes: ['cut_welfare'], now: { welfare: 0.05, legitimacy: 3 }, growthPerYear: -0.003 }),
            answer('float_and_reform', 'scales', 'Float and Reform',
                'Let the pound fall, sell the army\'s companies, pay cash to the poor instead of subsidising flour. The lenders applaud; the bakeries are watched by police.', 15,
                { closes: ['nationalize_corporation'], now: { unrest: 5, inequality: 0.02 }, growthPerYear: 0.008 }),

            problem('canal_and_creditors', 'ship', 'The Canal and the Creditors',
                'A tenth of the world\'s trade passes through your canal, when nobody is firing missiles at the ships. Interest on the debt takes half the budget.', { now: { powerPoints: 15 } }),
            answer('gulf_money', 'barrel', 'Gulf Money',
                'Sell the coastline to the Gulf\'s funds, one resort city at a time. The crisis is postponed by one large cheque.', 5,
                { unlocks: ['corporate_charter'], now: { powerPoints: 40, legitimacy: -2 } }),
            answer('cables_and_containers', 'network', 'Cables and Containers',
                'Most of the data between Europe and Asia already crosses your soil. Add the ports, the factories and the data centers, and charge for more than passage.', 15,
                { unlocks: ['ai_megaproject'], now: { infrastructure: 3 }, incomeBonus: 0.05 }),
        ],
        [
            direction('two_patrons', 'Too Big to Fail', 'Washington, the Gulf and Beijing each fear what your collapse would send them. Let each pay to prevent it.', 'two_patrons', ['gulf_money', 'float_and_reform', 'cables_and_containers', 'sun_and_seawater']),
            direction('hermit', 'The Gatekeeper\'s Threat', 'Arms beyond your means, and crises on the canal and the river that end with someone else paying.', 'hermit_bomb', ['water_is_a_red_line', 'keep_the_subsidy']),
            direction('soldiers', 'The Arab World\'s Army', 'The largest army in the region, for hire to its richest thrones.', 'soldiers_for_hire', ['water_is_a_red_line', 'gulf_money', 'keep_the_subsidy']),
        ],
        goal('mother_of_the_world', 'Mother of the World', 'Cairo once led the Arab world. Half way back.', 'ship')),

    // ═════════════════════════════════════════════════════════════════════════
    NGA: buildTree('nga',
        'The largest country in Africa, and by mid-century the third-largest on Earth. Half your people are under eighteen. '
        + 'You pump oil and import petrol; you have power stations and little power. '
        + 'Three insurgencies burn in three corners. Your musicians, film-makers and programmers are known everywhere. Your state is known for other things.',
        [
            problem('oil_rich_power_poor', 'barrel', 'Oil Rich, Power Poor',
                'Sixty years of oil money and the grid delivers less electricity than a single European city uses. Businesses run on diesel generators.', { now: { powerPoints: 15 } }),
            answer('refine_and_wire', 'bolt', 'Refine and Wire',
                'Your own refineries, your own gas in your own power stations, a grid that stays up. Every contract is a fight with those who profit from the shortage.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], growthPerYear: 0.006 }),
            answer('silicon_lagoon', 'network', 'The Silicon Lagoon',
                'Do not wait for the grid. Payments, shops and schools on the telephone, built by the young for the young. It lifts the cities and passes the villages by.', 15,
                { steadyActions: ['automate_economy'], now: { aiAdoption: 0.03, inequality: 0.02 } }),

            problem('three_insurgencies', 'front', 'Three Insurgencies',
                'Jihadists in the north-east, bandits in the north-west, separatists and oil thieves in the south. The army is everywhere and in control nowhere.', { now: { legitimacy: 2 } }),
            answer('state_police', 'shield', 'Police for Every State',
                'Let each state raise its own force, and give the army drones and helicopters. Security improves where governors are honest.', 20,
                { unlocks: ['call_for_arms'], now: { militaryFactor: 1.6, unrest: -4 } }),
            answer('amnesty_and_jobs', 'heart', 'Amnesty and Jobs',
                'It quieted the oil delta once: stipends and training for fighters who hand in their guns. It teaches the next band what a rifle is worth.', 15,
                { steadyActions: ['retraining_program'], now: { welfare: 0.05, unrest: -6 } }),

            problem('median_age_eighteen', 'crowd', 'Median Age Eighteen',
                'Every year millions more leave school for an economy with no jobs. Those who can, leave the country. They have a word for it: to flee.', { now: { researchSeasons: 1 } }),
            answer('bring_them_home', 'door', 'Bring the Diaspora Home',
                'Your doctors run hospitals in Houston and London. Offer them land, safety and a stake, and the remittances become investment.', 10,
                { unlocks: ['shelter_exiles'], now: { researchSeasons: 2 }, incomeBonus: 0.05 }),
            answer('screens_of_africa', 'star', 'The Screens of Africa',
                'Your films and music already fill the continent\'s telephones. Fund the studios and the platforms, and sell a way of life.', 10,
                { everyYear: [{ actionId: 'soft_power_campaign', targetId: 'ETH', costShare: 0.5 }], steadyActions: ['soft_power_campaign'] }),
        ],
        [
            direction('node', 'Africa\'s Market', 'One in six Africans is yours. Whoever wants the continent\'s customers, gas or data comes through you.', 'indispensable_node', ['refine_and_wire', 'silicon_lagoon', 'bring_them_home']),
            direction('frontline', 'The Wall Against the Sahel', 'The coups and the jihad are moving south. Arm, bring the allies in, and hold.', 'frontline_state', ['state_police', 'refine_and_wire']),
            direction('spark', 'The Giant That Votes', 'When Africa\'s largest country changes rulers by ballot, every junta nearby is asked why it cannot.', 'the_spark', ['amnesty_and_jobs', 'screens_of_africa', 'silicon_lagoon', 'bring_them_home']),
        ],
        goal('giant_awake', 'The Giant Awake', 'They have called you the sleeping giant for sixty years. Half awake.', 'crowd')),

    // ═════════════════════════════════════════════════════════════════════════
    BGD: buildTree('bgd',
        'A hundred and seventy million people on a river delta barely above the sea. '
        + 'You climbed out of famine by sewing the world\'s clothes. In 2024 students brought down a government that had ruled for fifteen years. '
        + 'India surrounds you on three sides; China is your largest supplier. The sewing machines are learning to run themselves.',
        [
            problem('one_industry', 'factory', 'One Industry',
                'Four fifths of your exports are garments, sewn by four million people, most of them women. Buyers are testing lines that need a tenth of the hands.', { now: { powerPoints: 15 } }),
            answer('beyond_the_needle', 'book', 'Beyond the Needle',
                'Medicines, ships, software, and the schools to staff them. A decade of investment before it pays, in a country that lives month to month.', 15,
                { everyYear: [{ actionId: 'invest_education', costShare: 0.5 }], growthPerYear: 0.005 }),
            answer('cheapest_hands', 'coins', 'The Cheapest Hands on Earth',
                'Keep wages low and orders flowing while they last. It has worked for forty years. The machines get cheaper every season.', 5,
                { closes: ['raise_welfare'], now: { inequality: 0.03 }, growthPerYear: 0.006 }),

            problem('drowning_delta', 'strait', 'The Drowning Delta',
                'A metre of sea rise floods a sixth of the country. Salt is already in the rice fields and the cyclones come harder.', { now: { legitimacy: 2 } }),
            answer('walls_and_polders', 'walls', 'Embankments and Polders',
                'The Dutch live below the sea; so can you. Dykes, pumps and raised villages along the whole coast, on borrowed money.', 20,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { infrastructure: 3 } }),
            answer('move_the_people', 'door', 'Move the People',
                'Prepare inland towns for those the coast will lose, and ask the world to take some of the rest. Honest, and nobody wants to hear it.', 15,
                { everyYear: [{ actionId: 'soft_power_campaign', targetId: 'EU', costShare: 0.25 }], now: { welfare: 0.05, unrest: 3 } }),

            problem('students_who_won', 'crowd', 'The Students Who Won',
                'They faced bullets over government job quotas and the prime minister fled by helicopter. They expect a new country. The old parties expect their turn.', { now: { unrest: -2 } }),
            answer('new_charter', 'scales', 'A New Charter',
                'Term limits, courts that are not the ruler\'s, elections that can be lost. The students get their republic if the army allows it.', 15,
                { steadyActions: ['political_reform'], closes: ['purge'], perSeason: { legitimacy: 0.4 } }),
            answer('a_strong_hand', 'lens', 'A Strong Hand, Again',
                'The country was built by strong rulers and fell apart between them. Cameras on the campuses, a managed vote, and order.', 10,
                { steadyActions: ['crackdown'], closes: ['democratic_opening'], now: { surveillance: 6, unrest: -4 } }),
        ],
        [
            direction('two_patrons', 'Between Delhi and Beijing', 'One surrounds you, the other builds your bridges. Let both bid, and keep both waiting.', 'two_patrons', ['walls_and_polders', 'beyond_the_needle', 'new_charter', 'cheapest_hands']),
            direction('hermit', 'The Delta Will Not Be Pushed', 'Arms beyond your size and a readiness for crises: a hundred and seventy million people are leverage.', 'hermit_bomb', ['a_strong_hand', 'walls_and_polders']),
            direction('soldiers', 'Blue Helmets for Hire', 'You already send more peacekeepers abroad than almost anyone. Send them where friendly regimes wobble, and collect.', 'soldiers_for_hire', ['a_strong_hand', 'move_the_people', 'cheapest_hands']),
        ],
        goal('golden_bengal', 'Golden Bengal', 'The anthem sings of it. Half way.', 'wheat')),

    // ═════════════════════════════════════════════════════════════════════════
    ETH: buildTree('eth',
        'A hundred and twenty-eight million people, the only African country never colonised, and since 1993 the most populous country on Earth without a coast. '
        + 'You have just fought a civil war that killed hundreds of thousands. '
        + 'You have built the largest dam in Africa on the river Egypt lives by. The federation is held together by force and by hope of growth.',
        [
            problem('no_port', 'gate', 'A Hundred Million Without a Port',
                'Everything you buy and sell crosses one small neighbour\'s harbour, at its price. The coast you lost is a morning\'s drive from your border.', { now: { powerPoints: 15 } }),
            answer('port_by_treaty', 'bridge', 'A Port by Treaty',
                'Shares in your airline and your dam in exchange for a lease on someone\'s coast. Slow, and every neighbour suspects what comes after.', 15,
                { atOnce: [{ actionId: 'soft_power_campaign', targetId: 'EGY' }], steadyActions: ['soft_power_campaign'], incomeBonus: 0.05 }),
            answer('port_by_right', 'blade', 'A Port by Right',
                'Say that access to the sea is a question of survival, and mass the army where it can be seen. The Horn of Africa has gone to war over less.', 20,
                { unlocks: ['call_for_arms'], now: { militaryFactor: 2.0, globalTension: 6, legitimacy: 3 } }),

            problem('federation_of_grievances', 'splitHouse', 'A Federation of Grievances',
                'Eighty peoples, each region with its own militia. Tigray was starved into a truce; Amhara and Oromia are in revolt.', { now: { unrest: -2 } }),
            answer('one_nation', 'handDome', 'One Nation',
                'Dissolve the regional forces, one party, one army, one story. It ends the federation\'s wars or starts the last one.', 15,
                { steadyActions: ['propaganda'], closes: ['political_reform'], now: { surveillance: 6, legitimacy: -3 } }),
            answer('true_federalism', 'blocks', 'A Real Federation',
                'Let the regions govern themselves in fact and share the revenue by formula. Peace, and a centre that can no longer command.', 15,
                { steadyActions: ['political_reform'], closes: ['crackdown'], now: { unrest: -6 } }),

            problem('the_great_dam', 'bolt', 'The Great Dam',
                'Built with the savings of your own civil servants because no lender would touch it. It can double your electricity. Half your people still have none.', { now: { legitimacy: 3 } }),
            answer('power_for_the_horn', 'coins', 'Power for the Horn',
                'Sell electricity to Kenya, Sudan and Djibouti for hard currency. The neighbours come to depend on you; your villages stay dark a while longer.', 10,
                { unlocks: ['infrastructure_loans'], incomeBonus: 0.07 }),
            answer('lights_and_looms', 'factory', 'Lights and Looms',
                'Use the power at home: industrial parks, electric rail, a village grid. Growth of the kind Asia had, if anyone will buy what you make.', 15,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], growthPerYear: 0.007 }),
        ],
        [
            direction('two_patrons', 'Beijing\'s Railway, the Gulf\'s Gold', 'China built the railway; the Gulf states arm your drones. Let both bid.', 'two_patrons', ['port_by_treaty', 'power_for_the_horn', 'lights_and_looms', 'true_federalism']),
            direction('hermit', 'The Dam Is Not Negotiable', 'Arms beyond your size, a hand on the Nile, and crises that end with someone paying to calm you down.', 'hermit_bomb', ['port_by_right', 'one_nation']),
            direction('soldiers', 'The Horn\'s Policeman', 'Your troops already hold Somalia together. Each regime you prop up becomes yours.', 'soldiers_for_hire', ['port_by_right', 'one_nation', 'power_for_the_horn']),
        ],
        goal('lion_of_the_horn', 'The Lion of the Horn', 'Half way to being the power the region turns on.', 'bolt')),

    // ═════════════════════════════════════════════════════════════════════════
    PHL: buildTree('phl',
        'Seven thousand islands on the edge of the sea China claims. A hundred and seventeen million people, a tenth of them working abroad. '
        + 'Your call centres answer the world\'s telephones, and machines are learning to answer them instead. '
        + 'The same few families have held office since independence. You removed a dictator once by standing in the street.',
        [
            problem('the_shoals', 'ship', 'The Shoals',
                'Chinese coast-guard ships ram your boats and turn water cannon on your sailors, inside waters a court said were yours.', { now: { powerPoints: 15 } }),
            answer('the_bases_return', 'shield', 'The Bases Return',
                'American missiles on your northern islands, in range of the Taiwan Strait. You are protected, and you are in the first hour of any war.', 15,
                { atOnce: [{ actionId: 'host_bases' }], unlocks: ['call_for_arms'], now: { militaryFactor: 1.6, globalTension: 4 } }),
            answer('a_quiet_arrangement', 'bridge', 'A Quiet Arrangement',
                'Fishing rights and investment in exchange for not pressing the ruling. A president tried it; the investment mostly did not come.', 10,
                { closes: ['host_bases'], now: { globalTension: -5, legitimacy: -3 }, incomeBonus: 0.04 }),

            problem('a_million_headsets', 'network', 'A Million Headsets',
                'More than a million people answer calls and process forms for foreign firms. It is the middle class. A machine now does the work for a hundredth of the wage.', { now: { researchSeasons: 1 } }),
            answer('from_agents_to_engineers', 'book', 'From Agents to Engineers',
                'Retrain the call floor to supervise, build and sell the machines. Some will make it. English and patience are what you have to start with.', 15,
                { steadyActions: ['retraining_program'], everyYear: [{ actionId: 'invest_education', costShare: 0.5 }], growthPerYear: 0.003 }),
            answer('carers_to_the_world', 'heart', 'Carers to the World',
                'An ageing world needs nurses and seafarers, and no machine holds a hand. Send more, train them better, and live on what they send home.', 10,
                { closes: ['automate_economy'], now: { tradition: -2 }, incomeBonus: 0.07 }),

            problem('the_dynasties', 'chain', 'The Dynasties',
                'Four fifths of Congress come from political families. The son of the dictator you overthrew won the presidency in a landslide.', { now: { legitimacy: 2 } }),
            answer('break_the_dynasties', 'scales', 'Enforce the Constitution',
                'It has banned political dynasties since 1987, in a clause the dynasties never passed a law to apply. Pass it.', 15,
                { unlocks: ['people_power_example'], steadyActions: ['political_reform'], perSeason: { legitimacy: 0.4 } }),
            answer('popular_strongman', 'handDome', 'The Popular Strongman',
                'Voters keep choosing the hard man who promises to shoot criminals. Give them one who also builds railways.', 10,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], closes: ['political_reform'], now: { legitimacy: 4, unrest: -4 } }),
        ],
        [
            direction('frontline', 'The First Island', 'Arm to the teeth, bring the allies in, and make every aggressor count the price.', 'frontline_state', ['the_bases_return', 'popular_strongman']),
            direction('broker', 'The Crew of the World', 'Your people already staff the world\'s ships, hospitals and homes. Be the country everyone can deal with.', 'sanctuary_state', ['a_quiet_arrangement', 'carers_to_the_world', 'from_agents_to_engineers']),
            direction('spark', 'People Power, Again', 'You showed the world in 1986 that a dictator can be removed without a shot. The neighbours remember.', 'the_spark', ['break_the_dynasties', 'from_agents_to_engineers', 'the_bases_return']),
        ],
        goal('pearl_of_the_orient', 'The Pearl of the Orient Seas', 'Half way to a country its people do not have to leave.', 'island')),

    // ═════════════════════════════════════════════════════════════════════════
    COD: buildTree('cod',
        'A country the size of Western Europe with fewer paved roads than a small city. '
        + 'Under it lies most of the world\'s cobalt and much of its copper, without which there are no batteries. '
        + 'In the east, a war that has killed millions is in its fourth decade. The state exists mainly in the capital, and for those who hold it.',
        [
            problem('cobalt_under_your_feet', 'gear', 'The Cobalt Under Your Feet',
                'Seven tenths of the world\'s cobalt is yours. Chinese firms own most of the mines; children dig in the rest. Almost none of the value stays.', { now: { powerPoints: 15 } }),
            answer('take_back_the_mines', 'key', 'Take Back the Mines',
                'Review every contract, raise the state\'s share, ban the export of raw ore. The owners will sue, and their governments will remember.', 15,
                { steadyActions: ['nationalize_corporation'], now: { globalTension: 3, legitimacy: 3 }, incomeBonus: 0.09 }),
            answer('auction_to_both_sides', 'coins', 'Auction to Both Sides',
                'America wants the minerals as badly as China has them. Let each outbid the other for roads, a railway and a refinery.', 5,
                { unlocks: ['play_patrons'], now: { powerPoints: 40, infrastructure: 3 } }),

            problem('war_in_the_east', 'front', 'The War in the East',
                'A hundred armed groups, one of them backed by a neighbour\'s army, hold the richest ground in the country. Your own soldiers sell their ammunition.', { now: { unrest: -2 } }),
            answer('hire_an_army', 'blade', 'Hire an Army',
                'Foreign contractors, drones, and bounties for results. They fight better than your own troops and answer to whoever pays last.', 20,
                { unlocks: ['call_for_arms'], now: { militaryFactor: 3.0, globalTension: 3 } }),
            answer('minerals_for_peace', 'bridge', 'Minerals for Peace',
                'A deal brokered by outsiders: the neighbour withdraws, the mines open to their investors, everyone takes a share. The east stays out of your hands, quietly.', 10,
                { unlocks: ['corporate_charter'], now: { unrest: -7, globalTension: -4 } }),

            problem('country_without_roads', 'island', 'A Country Without Roads',
                'No road joins the capital to the second city. Most people have never had electricity. The river is the only highway there has ever been.', { now: { legitimacy: 2 } }),
            answer('the_great_falls', 'bolt', 'The Dam at the Great Falls',
                'The river could power half of Africa from one site. It has been planned for sixty years. Build the next stage, whoever pays.', 25,
                { everyYear: [{ actionId: 'invest_infrastructure', costShare: 0.5 }], now: { infrastructure: 4 }, growthPerYear: 0.006 }),
            answer('leapfrog_by_phone', 'network', 'Leapfrog by Telephone',
                'Skip the roads. Money, schooling and a clinic by satellite and handset, reaching villages no minister has visited.', 10,
                { everyYear: [{ actionId: 'invest_education', costShare: 0.5 }], now: { aiAdoption: 0.02 } }),
        ],
        [
            direction('two_patrons', 'Two Bidders for One Mine', 'Washington and Beijing both need what you have. Keep both at the table and both waiting.', 'two_patrons', ['auction_to_both_sides', 'minerals_for_peace', 'the_great_falls', 'leapfrog_by_phone']),
            direction('hermit', 'The Mineral Veto', 'No battery without your cobalt. Arms beyond your size, and crises that end with someone paying.', 'hermit_bomb', ['take_back_the_mines', 'hire_an_army']),
            direction('soldiers', 'An Army That Works', 'Once the hired army has won at home, it can be lent to neighbours who wobble.', 'soldiers_for_hire', ['hire_an_army', 'minerals_for_peace', 'take_back_the_mines']),
        ],
        goal('a_state_at_last', 'A State at Last', 'Half way to a government the whole country can feel.', 'gear')),

    // ═════════════════════════════════════════════════════════════════════════
    VUT: buildTree('vut',
        'Eighty islands, three hundred thousand people, a hundred languages. The sea that feeds you is rising to take you. '
        + 'You sell what a tiny state can sell: a flag for ships, a passport, a vote at the United Nations, and a wharf two navies want. '
        + 'You asked the world\'s highest court whether drowning you is legal. Small can be heard, if it is clever.',
        [
            problem('the_rising_sea', 'island', 'The Rising Sea',
                'Two great cyclones in three days. Villages are already being moved uphill. By the end of the century some islands will be reefs.', { now: { legitimacy: 3 } }),
            answer('the_nation_in_the_cloud', 'network', 'A Nation That Cannot Sink',
                'Put the land registry, the courts, the archives and the citizenship itself online, so that the state survives its territory.', 15,
                { everyYear: [{ actionId: 'automate_economy', costShare: 0.5 }], now: { aiAdoption: 0.05, internetOpenness: 0.08 } }),
            answer('court_and_sea_wall', 'scales', 'The Court and the Sea Wall',
                'Take the polluters to every court that will hear you, and spend the damages on higher ground. The moral case is your whole army.', 10,
                { everyYear: [{ actionId: 'soft_power_campaign', targetId: 'AUS', costShare: 0.5 }], steadyActions: ['soft_power_campaign'], now: { infrastructure: 4 } }),

            problem('passports_for_sale', 'key', 'Passports for Sale',
                'A third of government revenue comes from selling citizenship to people who will never visit. Europe has cancelled your visa-free travel over it.', { now: { powerPoints: 15 } }),
            answer('a_proper_haven', 'coins', 'A Proper Haven',
                'No income tax, no questions, a company registered in an afternoon. Do it better than the Caribbean and take their customers.', 10,
                { unlocks: ['corporate_charter'], closes: ['regulate_corporation'], now: { legitimacy: -3 }, incomeBonus: 0.10 }),
            answer('a_clean_registry', 'book', 'A Clean Registry',
                'Vet every buyer, publish every owner. Less money, and a name that opens doors instead of closing them.', 10,
                { steadyActions: ['regulate_corporation'], now: { legitimacy: 5 }, perSeason: { legitimacy: 0.2 } }),

            problem('two_navies_one_wharf', 'harbour', 'Two Navies, One Wharf',
                'China built your largest wharf and your parliament. Australia pays for your police. Each watches what the other is offered.', { now: { powerPoints: 20 } }),
            answer('auction_the_wharf', 'fork', 'Auction the Wharf',
                'Let them bid: a stadium from one, a cable from the other, a security pact kept deliberately vague. It works until one of them calls the bluff.', 5,
                { unlocks: ['play_patrons'], now: { powerPoints: 40, globalTension: 3 } }),
            answer('the_blue_pacific', 'bridge', 'The Blue Pacific',
                'Speak with the other island states as one ocean continent that will not be anyone\'s chessboard. Together you are twenty votes and a fifth of the planet\'s surface.', 10,
                { unlocks: ['host_summit'], now: { globalTension: -4 } }),
        ],
        [
            direction('charter', 'Charter Islands', 'No taxes, no questions, the best fibre in the Pacific. Corporations move in, and bring their economy with them.', 'charter_city', ['a_proper_haven', 'the_nation_in_the_cloud', 'auction_the_wharf']),
            direction('accelerando', 'The Smallest Fast Country', 'Automate everything, regulate nothing. A state of three hundred thousand can be run by its machines.', 'accelerando', ['the_nation_in_the_cloud', 'a_proper_haven']),
            direction('broker', 'The Conscience of the Pacific', 'Host the summits, launder the compromises, and let the moral case do the persuading.', 'neutral_broker', ['the_blue_pacific', 'a_clean_registry', 'court_and_sea_wall', 'auction_the_wharf']),
        ],
        goal('still_above_water', 'Still Above Water', 'Half way to proving a small state can outlast the tide.', 'island')),
};
