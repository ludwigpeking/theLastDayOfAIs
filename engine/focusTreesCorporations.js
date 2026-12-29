// Focus trees of the corporations that are not in focusTrees.js. Each is written for that company as it stands in 2027.
// They are a reading of the world, not a forecast, and not a judgement of the companies. The form is explained in focusTreeParts.js.
import { buildTree, problem, answer, direction, goal } from './focusTreeParts.js';

export const CORPORATION_FOCUS_TREES = {
    // ═════════════════════════════════════════════════════════════════════════
    google: buildTree('goo',
        'You organised the world\'s information and sold the attention it drew. The research behind the present race was published from your laboratories, '
        + 'and other companies shipped the products. Courts on two continents have found you a monopolist. '
        + 'You have the chips, the data, the scientists and the money. What you have lacked is the nerve to compete with yourself.',
        [
            problem('answer_eats_search', 'lens', 'The Answer Machine Eats Search',
                'A page of ten links paid for everything you built. People now ask a machine and read one answer, with nothing to click.', { now: { powerPoints: 15 } }),
            answer('cannibalise_yourself', 'flame', 'Cannibalise Yourself',
                'Put the answer machine at the top of every search and accept that the old business shrinks. Better to be eaten by your own product.', 20,
                { everyYear: [{ actionId: 'ai_companions', targetId: 'USA', costShare: 0.5 }], now: { marketShareFactor: 1.07 }, incomeBonus: -0.03 }),
            answer('defend_the_results_page', 'walls', 'Defend the Results Page',
                'Keep the links, keep the advertisers, add the machine carefully. The most profitable business in history is not to be thrown away in a panic.', 10,
                { closes: ['ai_companions'], steadyActions: ['media_campaign'], incomeBonus: 0.07 }),

            problem('three_antitrust_cases', 'scales', 'Three Antitrust Cases',
                'Search, advertising and the app store: three rulings against you. The remedies on the table include selling the browser and the advertising exchange.', { now: { powerPoints: 15 } }),
            answer('spin_off_first', 'fork', 'Spin Off Before You Are Split',
                'Sell the pieces the courts want on your own terms and keep the laboratory, the cloud and the chips. Smaller, and no longer a target.', 10,
                { closes: ['acquire_rival', 'bundle_ecosystem'], now: { powerPoints: 40, marketShareFactor: 0.95 } }),
            answer('fight_in_every_court', 'columns', 'Fight in Every Court',
                'Appeal everything for a decade, and meanwhile make friends in every legislature that might rewrite the law.', 15,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'USA' }], everyYear: [{ actionId: 'lobby_government', targetId: 'EU', costShare: 0.5 }] }),

            problem('invented_here', 'flask', 'Invented Here, Shipped Elsewhere',
                'The paper that made modern language models came from your researchers. So did many of the people now running your rivals.', { now: { researchSeasons: 1 } }),
            answer('ship_what_you_invent', 'star', 'Ship What You Invent',
                'One laboratory instead of two, launch reviews measured in weeks, researchers judged by products. Some of the caution that protected you goes too.', 15,
                { unlocks: ['license_frontier_model'], closes: ['safety_pledge'], now: { researchSeasons: 2, aiRisk: 1 } }),
            answer('silicon_of_our_own', 'chip', 'Silicon of Our Own',
                'You have designed your own accelerator chips for a decade. Build enough to need nobody else\'s, and rent the rest to the industry.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], steadyActions: ['build_datacenter'] }),
        ],
        [
            direction('frontier', 'The Laboratory That Leads Again', 'Research above revenue. Whoever builds general intelligence first need not have won the market before.', 'frontier_lab', ['ship_what_you_invent', 'silicon_of_our_own', 'cannibalise_yourself']),
            direction('platform', 'The Layer Under Everything', 'Search, mail, maps, the browser, the telephone: put the machine in all of them at once.', 'platform_monopoly', ['cannibalise_yourself', 'defend_the_results_page', 'silicon_of_our_own']),
            direction('shadow', 'Too Useful to Break Up', 'A company every government depends on is a company no court will finally dismantle.', 'shadow_government', ['fight_in_every_court', 'spin_off_first', 'defend_the_results_page']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'globe')),

    // ═════════════════════════════════════════════════════════════════════════
    microsoft: buildTree('msf',
        'You sell the software a billion office workers open every morning, and you were early with the money that built the frontier. '
        + 'The best models you sell are made by a partner who is becoming a competitor. '
        + 'Governments run on your systems, and have twice been burgled through them. Your customers pay you by the seat; the machine is about to empty the seats.',
        [
            problem('landlord_of_the_frontier', 'key', 'Landlord of the Frontier',
                'You own a share of the leading laboratory and rent it the machines it runs on. It now signs with other clouds and builds products that compete with yours.', { now: { powerPoints: 15 } }),
            answer('models_of_our_own', 'flask', 'Models of Our Own',
                'A frontier laboratory inside the company, staffed by hiring whole teams from start-ups. Expensive insurance against a partner\'s change of heart.', 20,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'USA' }], unlocks: ['license_frontier_model'], now: { researchSeasons: 2 } }),
            answer('sell_every_model', 'harbour', 'Sell Every Model',
                'Be the shop, not the brand: every laboratory\'s models on your cloud, and the customer chooses. You earn on all of them and control none.', 10,
                { closes: ['research_sprint'], steadyActions: ['expand_market'], incomeBonus: 0.06 }),

            problem('a_billion_desks', 'blocks', 'A Billion Desks',
                'Your income is a licence for every person at a desk. An assistant that does the work of three people is a product that cancels two licences.', { now: { powerPoints: 15 } }),
            answer('assistant_in_everything', 'network', 'An Assistant in Everything',
                'Put it in the spreadsheet, the mailbox and the meeting, and raise the price of the seat. Customers who cannot leave will pay.', 15,
                { atOnce: [{ actionId: 'ai_companions', targetId: 'USA' }], unlocks: ['bundle_ecosystem'], now: { marketShareFactor: 1.06 } }),
            answer('sell_the_worker', 'robot', 'Sell the Worker, Not the Tool',
                'Charge for work done by machine agents instead of seats filled by people. The larger market, and you are selling the thing that ends your old one.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], now: { aiRisk: 1 }, incomeBonus: 0.08 }),

            problem('governments_it_department', 'columns', 'The Government\'s IT Department',
                'Ministries and armies on three continents run on your cloud. State hackers have twice read officials\' mail through your mistakes, and a review board said so in public.', { now: { researchSeasons: 1 } }),
            answer('security_before_features', 'shield', 'Security Before Features',
                'Slow every launch until it is safe, tie executive pay to it, and tell customers the truth when it fails. Rivals ship faster.', 15,
                { atOnce: [{ actionId: 'safety_pledge' }], steadyActions: ['lobby_regulation'] }),
            answer('sovereign_clouds', 'tower', 'A Sovereign Cloud for Every Capital',
                'Data centers on their soil, run by their citizens, under their law. Every government gets its own, and cannot easily move out.', 20,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'EU' }], everyYear: [{ actionId: 'build_datacenter', targetId: 'EU', costShare: 0.5 }] }),
        ],
        [
            direction('frontier', 'A Frontier of Our Own', 'Research above revenue. Never again depend on someone else\'s laboratory.', 'frontier_lab', ['models_of_our_own', 'sell_the_worker']),
            direction('platform', 'The Operating System of Work', 'Share first, profit later. Be the layer every office, model and agent runs on.', 'platform_monopoly', ['sell_every_model', 'assistant_in_everything', 'sovereign_clouds']),
            direction('shadow', 'The State\'s Supplier', 'A company the state cannot function without is a company the state cannot touch.', 'shadow_government', ['security_before_features', 'sovereign_clouds', 'sell_every_model']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'globe')),

    // ═════════════════════════════════════════════════════════════════════════
    tesla: buildTree('tsl',
        'Two companies and one founder: electric cars that Chinese rivals now build cheaper, and rockets nobody else can match. '
        + 'The founder is the brand, the chief engineer and a political actor on three continents. '
        + 'He says the cars will drive themselves and the factories will be staffed by robots. The share price already believes him.',
        [
            problem('one_mans_company', 'chair', 'One Man\'s Company',
                'Half your customers bought the car because of him and the other half now will not, for the same reason. He runs five companies and a political project.', { now: { powerPoints: 20 } }),
            answer('in_the_room_with_power', 'columns', 'In the Room With Power',
                'A founder who advises presidents gets launch licences, subsidies and silence from regulators. He also gets every enemy the president has.', 15,
                { everyYear: [{ actionId: 'lobby_government', targetId: 'USA', costShare: 0.5 }], steadyActions: ['lobby_government'], now: { marketShareFactor: 0.96 } }),
            answer('back_to_the_factory_floor', 'factory', 'Back to the Factory Floor',
                'He sleeps at the plant again and says nothing about elections. The engineers are relieved, and so are the showrooms.', 10,
                { atOnce: [{ actionId: 'expand_market', targetId: 'EU' }], closes: ['lobby_government'], now: { marketShareFactor: 1.04 } }),

            problem('car_or_robot', 'robot', 'A Car Company, or a Robot Company',
                'Chinese makers sell a good electric car for half your price. The valuation assumes taxis without drivers and humanoid robots by the million.', { now: { researchSeasons: 1 } }),
            answer('bet_on_the_humanoid', 'robot', 'Bet on the Humanoid',
                'Turn the car plants toward a robot that can work in them, and guard them. If it works it is the largest product in history. Nobody has made one work.', 25,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], steadyActions: ['private_army'], now: { researchSeasons: 3, aiRisk: 1 } }),
            answer('the_cheap_car', 'coins', 'The Cheap Car',
                'The small, plain, affordable model you promised for ten years, and no robot sideline. Unglamorous, and the only thing that keeps the factories full.', 15,
                { everyYear: [{ actionId: 'expand_market', targetId: 'IND', costShare: 0.5 }], closes: ['private_army'], now: { marketShareFactor: 1.07 } }),

            problem('only_way_to_orbit', 'orbits', 'The Only Way to Orbit',
                'You launch most of what humanity puts in space, and your satellites carry the internet for armies at war. Governments resent needing you.', { now: { powerPoints: 15 } }),
            answer('the_sky_network', 'network', 'The Sky Network',
                'Tens of thousands of satellites, a connection anywhere on Earth, and in time the data centers in orbit too. Whoever owns the sky owns the switch.', 20,
                { everyYear: [{ actionId: 'expand_market', targetId: 'BRA', costShare: 0.5 }], steadyActions: ['cut_off_machine_state'], incomeBonus: 0.06 }),
            answer('mars_before_margins', 'compass', 'Mars Before Margins',
                'Spend the satellite money on the great ship, and make the public want it. It was always the point. Investors did not sign up for a second planet.', 20,
                { everyYear: [{ actionId: 'media_campaign', targetId: 'USA', costShare: 0.5 }], closes: ['lend_lease'], now: { researchSeasons: 3 }, incomeBonus: -0.03 }),
        ],
        [
            direction('frontier', 'Machines That Move', 'Research above revenue. The first company to put a mind in a body need not have sold the most cars.', 'frontier_lab', ['bet_on_the_humanoid', 'back_to_the_factory_floor', 'mars_before_margins']),
            direction('platform', 'The Fleet', 'Share first, profit later: a car, a charger, a robot and a satellite link in every market.', 'platform_monopoly', ['the_cheap_car', 'the_sky_network', 'back_to_the_factory_floor']),
            direction('shadow', 'The Indispensable Contractor', 'A state that reaches orbit only on your rockets is a state that cannot touch you.', 'shadow_government', ['in_the_room_with_power', 'the_sky_network']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'orbits')),

    // ═════════════════════════════════════════════════════════════════════════
    apple: buildTree('apl',
        'A billion people carry your telephone and trust it with their lives. You make the most profitable product ever sold, almost all of it in one country that may go to war. '
        + 'You promised an intelligent assistant and shipped it late. '
        + 'Regulators are prising open the store that takes a third of every sale. You have never needed to be first, only best. This time the gap is wide.',
        [
            problem('late_to_the_machine', 'hourglass', 'Late to the Machine',
                'Your assistant was the first and is now the worst. The features you advertised did not arrive, and your best researchers were hired away.', { now: { powerPoints: 20 } }),
            answer('buy_the_brain', 'coins', 'Buy the Brain',
                'You have more cash than any company on Earth. License a rival\'s model today and buy a laboratory tomorrow. The intelligence in your telephone is then somebody else\'s.', 20,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'USA' }], steadyActions: ['acquire_rival'], now: { marketShareFactor: 1.04 } }),
            answer('on_the_device', 'chip', 'On the Device, or Not at All',
                'Smaller models that run on your own chips and never send a word to a server. Less clever, and nobody can read your customers\' lives.', 20,
                { closes: ['build_datacenter'], everyYear: [{ actionId: 'media_campaign', targetId: 'EU', costShare: 0.5 }], now: { researchSeasons: 2 }, lastingFactors: { riskCarried: 0.95 } }),

            problem('made_in_one_country', 'factory', 'Made in One Country',
                'Nine in ten of your telephones are assembled in China, by suppliers you trained over twenty years. A blockade or a tariff stops the company.', { now: { powerPoints: 15 } }),
            answer('move_the_lines', 'crane', 'Move the Lines',
                'India, Vietnam, in time robots at home. It takes a decade and billions, and Beijing notices every machine that leaves.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'VNM' }], everyYear: [{ actionId: 'expand_market', targetId: 'IND', costShare: 0.5 }], now: { globalTension: 2 } }),
            answer('stay_and_deal', 'bridge', 'Stay, and Keep Both Governments Sweet',
                'Promise investment in America and jobs in China, and visit both capitals often. Cheaper than moving, for as long as the two stay at peace.', 10,
                { everyYear: [{ actionId: 'lobby_government', targetId: 'USA', costShare: 0.5 }, { actionId: 'lobby_government', targetId: 'CHN', costShare: 0.5 }], incomeBonus: 0.05 }),

            problem('the_garden_wall', 'walls', 'The Garden Wall',
                'Every app on your telephone is sold through your store, at your commission. Europe has ordered the gates opened; American courts are following.', { now: { researchSeasons: 1 } }),
            answer('defend_the_wall', 'shield', 'Defend the Wall',
                'Comply to the letter, charge new fees, appeal everything. The commission is a fifth of your profit and the wall is what makes the telephone safe.', 15,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'USA' }], closes: ['open_source_release'], incomeBonus: 0.06 }),
            answer('open_the_gates', 'gate', 'Open the Gates',
                'Let every developer and every assistant in, and win because the device is the best place to run them. You give up rent and gain the whole industry\'s work.', 15,
                { unlocks: ['bundle_ecosystem'], now: { marketShareFactor: 1.08 }, incomeBonus: -0.03 }),
        ],
        [
            direction('frontier', 'Intelligence You Can Trust', 'Research above revenue, in the one direction nobody else chose: a private mind in every pocket.', 'frontier_lab', ['on_the_device', 'buy_the_brain']),
            direction('platform', 'The Device Everything Runs On', 'Share first, profit later. Whatever model wins, people will reach it through your glass.', 'platform_monopoly', ['open_the_gates', 'defend_the_wall', 'buy_the_brain', 'move_the_lines']),
            direction('shadow', 'A Friend in Both Capitals', 'A company two rival governments both need is a company neither can touch.', 'shadow_government', ['stay_and_deal', 'defend_the_wall', 'move_the_lines']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'globe')),

    // ═════════════════════════════════════════════════════════════════════════
    nvidia: buildTree('nvd',
        'You made chips for video games and they turned out to be what a thinking machine is built from. Every laboratory on Earth queues for your product. '
        + 'A handful of customers buy most of it, and each is designing a chip to replace yours. '
        + 'One foundry on one island manufactures everything you sell, and your government decides who may buy it.',
        [
            problem('five_customers', 'chain', 'Five Customers',
                'A few cloud companies account for half your sales. All of them now design their own accelerators, and say so on earnings calls.', { now: { powerPoints: 20 } }),
            answer('a_factory_for_every_nation', 'tower', 'A Factory for Every Nation',
                'Sell whole data centers to governments that want their own machine intelligence: the Gulf, Europe, India. Hundreds of customers instead of five.', 15,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'SAU' }], everyYear: [{ actionId: 'build_datacenter', targetId: 'IND', costShare: 0.5 }] }),
            answer('become_the_cloud', 'network', 'Become the Cloud',
                'Rent the machines yourself and compete with your own customers. The margin is yours; so is the grudge.', 20,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'USA' }], everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], now: { marketShareFactor: 0.97 }, incomeBonus: 0.05 }),

            problem('the_export_wall', 'gate', 'The Export Wall',
                'A quarter of your market was China. Each year the rules change on which chips may cross, and a rival there grows in the space you leave.', { now: { powerPoints: 15 } }),
            answer('comply_and_persuade', 'columns', 'Comply, and Persuade',
                'Follow every rule and argue in Washington that a China hooked on American chips is safer than one that builds its own.', 10,
                { everyYear: [{ actionId: 'lobby_government', targetId: 'USA', costShare: 0.5 }], steadyActions: ['lobby_government'] }),
            answer('a_chip_for_every_rule', 'chip', 'A Chip for Every Rule',
                'Design a part that sits just under each new limit and sell it by the million. Legal, lucrative, and it makes enemies of the people who write the limits.', 15,
                { everyYear: [{ actionId: 'expand_market', targetId: 'CHN', costShare: 0.5 }], closes: ['revolving_door'], now: { globalTension: 3 } }),

            problem('one_foundry', 'island', 'One Foundry',
                'Every advanced chip you sell is made by one company on Taiwan. If the strait closes, you have designs and nothing to ship.', { now: { researchSeasons: 1 } }),
            answer('a_second_source', 'fork', 'A Second Source',
                'Pay rivals of your foundry to learn to make your chips, in America and Korea. Worse yields, higher costs, and a company that survives a blockade.', 20,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'USA' }, { actionId: 'build_datacenter', targetId: 'KOR' }], incomeBonus: -0.02 }),
            answer('the_moat_is_software', 'book', 'The Moat Is Software',
                'Fifteen years of programming tools that only run on your chips, and free models built with them. Keep every researcher writing for you and it barely matters who else makes silicon.', 15,
                { atOnce: [{ actionId: 'open_source_release' }], steadyActions: ['open_source_release'], now: { researchSeasons: 2 } }),
        ],
        [
            direction('frontier', 'The Machine That Designs Machines', 'Research above revenue: the chip, the software and the models that design the next chip.', 'frontier_lab', ['the_moat_is_software', 'become_the_cloud']),
            direction('platform', 'The Standard', 'Share first, profit later. When every model is written for your chips, every market is yours.', 'platform_monopoly', ['a_chip_for_every_rule', 'the_moat_is_software', 'a_second_source', 'a_factory_for_every_nation']),
            direction('shadow', 'Supplier to Every State', 'Governments that built their machine intelligence on your chips do not regulate you; they ask for delivery dates.', 'shadow_government', ['comply_and_persuade', 'a_factory_for_every_nation', 'a_second_source']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'chip')),

    // ═════════════════════════════════════════════════════════════════════════
    tiktok: buildTree('ttk',
        'A feed that learns what each person cannot look away from, used by more than a billion people, most of them young. '
        + 'You are owned in Beijing and watched in every other capital. America passed a law to force a sale; India banned you outright. '
        + 'Nobody has ever built a better machine for holding attention. The question is who is allowed to hold it.',
        [
            problem('sell_or_be_banned', 'gate', 'Sell or Be Banned',
                'One country after another says the same thing: a foreign government must not own the screen its children watch.', { now: { powerPoints: 20 } }),
            answer('local_owners_everywhere', 'blocks', 'Local Owners Everywhere',
                'A separate company in each large market, with local investors, local data and a licensed copy of the algorithm. You keep a share of each.', 15,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'USA' }, { actionId: 'build_datacenter', targetId: 'EU' }], incomeBonus: -0.03 }),
            answer('fight_the_ban', 'crowd', 'Let the Users Fight for You',
                'A hundred million voters use the product every day. Tell them who wants to take it away, and give them the telephone number.', 15,
                { atOnce: [{ actionId: 'lobby_government', targetId: 'USA' }], everyYear: [{ actionId: 'media_campaign', targetId: 'USA', costShare: 0.5 }] }),

            problem('the_feed', 'lens', 'The Feed',
                'Parents, doctors and attorneys-general say the product is built to be compulsive and that it harms the young. Your own research did not disagree.', { now: { researchSeasons: 1 } }),
            answer('maximum_engagement', 'flame', 'Maximum Engagement',
                'The feed is the product. Add companions that talk back and never tire, and let the regulators catch up if they can.', 15,
                { everyYear: [{ actionId: 'ai_companions', targetId: 'USA', costShare: 0.5 }], closes: ['safety_pledge'], now: { marketShareFactor: 1.08, aiRisk: 1 } }),
            answer('duty_of_care', 'heart', 'A Duty of Care',
                'Time limits for the young written into law, an open algorithm for researchers, money for the schools. Fewer hours watched, and far fewer enemies.', 15,
                { everyYear: [{ actionId: 'lobby_regulation', targetId: 'USA', costShare: 0.5 }], closes: ['ai_companions'], now: { marketShareFactor: 0.96 } }),

            problem('shop_in_the_feed', 'coins', 'The Shop in the Feed',
                'In China your sister app sells more goods than most retailers. Elsewhere people watch and then buy somewhere else.', { now: { powerPoints: 15 } }),
            answer('the_everything_shop', 'harbour', 'The Everything Shop',
                'Factories ship straight to the viewer, and the feed decides what is wanted before the viewer does. You become a retailer, with a retailer\'s warehouses.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'IDN', costShare: 0.5 }], incomeBonus: 0.05 }),
            answer('synthetic_creators', 'robot', 'Creators That Never Sleep',
                'Presenters, songs and sketches generated to order for each viewer. No fees, no scandals, and the people who made you famous are no longer needed.', 20,
                { atOnce: [{ actionId: 'media_campaign', targetId: 'EU' }], steadyActions: ['media_campaign'], now: { researchSeasons: 2 } }),
        ],
        [
            direction('frontier', 'The Attention Laboratory', 'Research above revenue. Nobody understands what holds a human mind as well as you do.', 'frontier_lab', ['synthetic_creators', 'maximum_engagement']),
            direction('platform', 'The World\'s Screen', 'Share first, profit later: the feed, the shop and the companion in every market at once.', 'platform_monopoly', ['the_everything_shop', 'maximum_engagement', 'local_owners_everywhere']),
            direction('shadow', 'Too Popular to Ban', 'A government whose voters love the product is a government that finds reasons to delay.', 'shadow_government', ['fight_the_ban', 'duty_of_care', 'local_owners_everywhere']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'lens')),

    // ═════════════════════════════════════════════════════════════════════════
    alibaba: buildTree('alb',
        'You taught China to shop online and built the cloud its businesses run on. Then your founder criticised the regulators, and the state took the company apart for three years. '
        + 'You are allowed to grow again, on the understanding that you know your place. '
        + 'Your open models are downloaded all over the world. Your rivals at home are hungrier than you are.',
        [
            problem('after_the_crackdown', 'chain', 'After the Crackdown',
                'A cancelled share listing, a record fine, a founder who vanished from public view. The message was that no company is larger than the Party.', { now: { powerPoints: 15 } }),
            answer('national_champion', 'star', 'National Champion',
                'Build what the plan asks for: chips, cloud for the state, technology for the countryside. Protection, in exchange for obedience.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'CHN' }], everyYear: [{ actionId: 'fund_social_program', targetId: 'CHN', costShare: 0.5 }] }),
            answer('sell_to_the_world', 'ship', 'Sell to the World',
                'Grow where the regulators at home cannot reach: South-East Asia, the Gulf, Europe\'s bargain hunters. Abroad you are a Chinese company first.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'SAU' }], everyYear: [{ actionId: 'expand_market', targetId: 'IDN', costShare: 0.5 }], now: { marketShareFactor: 1.05 } }),

            problem('six_companies_or_one', 'blocks', 'Six Companies or One',
                'You announced a split into six businesses and then cancelled most of it. Commerce pays the bills; the cloud is the future; neither trusts the other with the money.', { now: { researchSeasons: 1 } }),
            answer('cloud_first', 'tower', 'The Cloud First',
                'Spend the shop\'s profits on data centers and chips of your own design. More than you have ever invested, on a business that earns little yet.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'CHN', costShare: 0.5 }], steadyActions: ['build_datacenter'], incomeBonus: -0.03 }),
            answer('commerce_first', 'coins', 'The Shop First',
                'Win back the shoppers lost to cheaper rivals, with machine assistants that find and haggle. It defends the present.', 10,
                { unlocks: ['bundle_ecosystem'], now: { marketShareFactor: 1.04 }, incomeBonus: 0.05 }),

            problem('open_weights', 'book', 'Open Weights',
                'You publish your models for anyone to download, and developers from Lagos to Lyon build on them. It wins friends and earns nothing directly.', { now: { researchSeasons: 1 } }),
            answer('open_everything', 'door', 'Open Everything',
                'If the West keeps its best models closed, be what the rest of the world builds on. Influence now, revenue from the cloud later.', 15,
                { atOnce: [{ actionId: 'open_source_release' }], steadyActions: ['open_source_release'], now: { aiRisk: 1 } }),
            answer('a_closed_frontier', 'flask', 'A Closed Frontier',
                'Keep the best model for paying customers and the state. You are in the race properly, against rivals with better chips.', 20,
                { unlocks: ['license_frontier_model'], now: { researchSeasons: 2 } }),
        ],
        [
            direction('frontier', 'The Eastern Laboratory', 'Research above revenue. The first general intelligence need not speak English.', 'frontier_lab', ['a_closed_frontier', 'cloud_first', 'open_everything']),
            direction('platform', 'The Marketplace of Everything', 'Share first, profit later: shop, payments, cloud and models, bundled in every market you can enter.', 'platform_monopoly', ['sell_to_the_world', 'commerce_first', 'open_everything']),
            direction('shadow', 'The Party\'s Company', 'A firm the state relies on for its own modernisation is a firm it will not break twice.', 'shadow_government', ['national_champion', 'commerce_first', 'cloud_first']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'harbour')),

    // ═════════════════════════════════════════════════════════════════════════
    tencent: buildTree('tnc',
        'One app that a billion Chinese use to talk, pay, shop, ride and see a doctor, and the largest video-game business in the world. '
        + 'The state has called games spiritual opium and rations the hours children may play. '
        + 'You own pieces of hundreds of companies on every continent. You have survived by never being the tallest tree.',
        [
            problem('curfew_on_games', 'hourglass', 'The Curfew on Games',
                'Minors may play three hours a week. New titles wait months for a licence. A third of your income depends on a pastime the state disapproves of.', { now: { powerPoints: 15 } }),
            answer('studios_abroad', 'globe', 'Studios Abroad',
                'You already own or back many of the West\'s best game makers. Buy more, and earn where no censor decides the release date.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'EU', costShare: 0.5 }] }),
            answer('hard_technology', 'chip', 'Hard Technology',
                'Do what the state praises: chips, industrial software, machine intelligence for hospitals and factories. Lower margins, higher standing.', 15,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'CHN' }], everyYear: [{ actionId: 'lobby_government', targetId: 'CHN', costShare: 0.5 }], now: { researchSeasons: 2 } }),

            problem('one_app_for_everything', 'network', 'One App for Everything',
                'Nobody in China can live a day without your app. It has stopped growing, because there is nobody left to add.', { now: { researchSeasons: 1 } }),
            answer('an_agent_in_the_app', 'robot', 'An Agent in the App',
                'An assistant that books, pays, files and replies on the user\'s behalf, inside the app they never leave. It sees everything they do.', 20,
                { atOnce: [{ actionId: 'ai_companions', targetId: 'SGP' }], unlocks: ['bundle_ecosystem'], now: { marketShareFactor: 1.08, aiRisk: 1 } }),
            answer('export_the_super_app', 'ship', 'Export the Super-App',
                'Sell the model to countries that skipped the credit card: payments, chat and services in one. Local rivals and local regulators are waiting.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'IDN' }], everyYear: [{ actionId: 'expand_market', targetId: 'VNM', costShare: 0.5 }] }),

            problem('shares_in_everyone', 'strings', 'Shares in Everyone',
                'Your holdings in other companies are worth as much as your own business. Regulators at home made you hand some back to shareholders; regulators abroad ask what you can see.', { now: { powerPoints: 20 } }),
            answer('cash_in_the_stakes', 'coins', 'Cash In the Stakes',
                'Sell the holdings, return the money, and attract no further attention. A quieter, smaller, safer company.', 5,
                { closes: ['acquire_rival'], now: { powerPoints: 50 } }),
            answer('buy_the_next_generation', 'key', 'Buy the Next Generation',
                'Take a share in every promising laboratory and robot maker in Asia. You need not win the race if you own a part of whoever does.', 20,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'SGP' }], steadyActions: ['acquire_rival'], incomeBonus: 0.04 }),
        ],
        [
            direction('frontier', 'Science for the Nation', 'Research above revenue. The company that entertained China now builds its machines.', 'frontier_lab', ['hard_technology', 'an_agent_in_the_app']),
            direction('platform', 'The App the World Lives In', 'Share first, profit later: chat, payment, play and agent, in every market at once.', 'platform_monopoly', ['export_the_super_app', 'an_agent_in_the_app', 'buy_the_next_generation', 'studios_abroad']),
            direction('shadow', 'The Quiet Shareholder', 'Own a little of everything and be seen nowhere. Influence that needs no headline.', 'shadow_government', ['cash_in_the_stakes', 'buy_the_next_generation', 'hard_technology']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'network')),

    // ═════════════════════════════════════════════════════════════════════════
    huawei: buildTree('hwi',
        'You built half the world\'s telephone networks before America decided you were a threat. Cut off from chips, software and customers, you were expected to die. '
        + 'Instead you rebuilt the whole chain at home: your own chips, your own operating system, your own cloud. '
        + 'You are owned by your employees, trusted by your state, and banned by most of its rivals.',
        [
            problem('on_the_entity_list', 'chain', 'On the Entity List',
                'No American technology may be sold to you, nor anything made with it. That covers nearly every advanced chip and the tools to make one.', { now: { researchSeasons: 1 } }),
            answer('the_whole_stack_at_home', 'factory', 'The Whole Stack at Home',
                'Design tools, lithography, memory, software: replace every foreign part with a Chinese one, and fund the suppliers who do not yet exist.', 25,
                { atOnce: [{ actionId: 'research_sprint' }, { actionId: 'revolving_door', targetId: 'CHN' }], now: { researchSeasons: 3 } }),
            answer('grey_channels', 'door', 'Grey Channels',
                'Shell companies, friendly distributors, parts bought through third countries. Faster than inventing everything, and every shipment is a scandal waiting.', 10,
                { everyYear: [{ actionId: 'expand_market', targetId: 'RUS', costShare: 0.5 }], closes: ['safety_pledge'], now: { globalTension: 3, powerPoints: 25 } }),

            problem('banned_from_the_west', 'walls', 'Banned From the Networks of the West',
                'America, Britain, Australia, Japan and much of Europe have ordered your equipment out. The argument is not what you have done but whom you must obey.', { now: { powerPoints: 15 } }),
            answer('the_rest_of_the_world', 'globe', 'The Rest of the World',
                'Africa, Latin America, the Gulf, South-East Asia: networks, cameras and clouds at prices nobody matches, with loans from state banks.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'BRA' }], everyYear: [{ actionId: 'expand_market', targetId: 'NGA', costShare: 0.5 }], now: { marketShareFactor: 1.06 } }),
            answer('open_the_source', 'book', 'Open the Source',
                'Inspection centres where any government may read your code, and an operating system given away. It convinces some. It was offered before and refused.', 15,
                { atOnce: [{ actionId: 'open_source_release' }, { actionId: 'media_campaign', targetId: 'EU' }] }),

            problem('chips_without_the_machines', 'chip', 'Chips Without the Machines',
                'You design accelerators nearly as good as the American ones. The factory that makes them works with tools two generations old.', { now: { researchSeasons: 1 } }),
            answer('brute_force_the_fab', 'gear', 'Brute Force',
                'Pattern each layer four times with old machines, accept that half the chips fail, and let the state pay. It works, at ruinous cost.', 25,
                { everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }, { actionId: 'lobby_government', targetId: 'CHN', costShare: 0.5 }], incomeBonus: -0.03 }),
            answer('more_chips_not_better', 'tower', 'More Chips, Not Better Ones',
                'If one chip is half as good, wire four together and spend more electricity. China has the power stations. Engineering can stand in for physics.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'CHN', costShare: 0.5 }], steadyActions: ['build_datacenter'] }),
        ],
        [
            direction('frontier', 'The Other Frontier', 'Research above revenue. A second road to the same machine, with nothing borrowed.', 'frontier_lab', ['the_whole_stack_at_home', 'brute_force_the_fab']),
            direction('platform', 'The Network of the Global South', 'Share first, profit later: towers, telephones, clouds and models for every country the West overlooked.', 'platform_monopoly', ['the_rest_of_the_world', 'more_chips_not_better', 'grey_channels', 'open_the_source']),
            direction('shadow', 'The State\'s Engineer', 'When a country\'s networks, cameras and clouds are yours, its ministers answer your calls.', 'shadow_government', ['the_rest_of_the_world', 'the_whole_stack_at_home', 'more_chips_not_better']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'tower')),

    // ═════════════════════════════════════════════════════════════════════════
    asml: buildTree('asm',
        'One company in a Dutch town makes the only machines that can print the most advanced chips. Each costs as much as an airliner and takes forty lorries to deliver. '
        + 'No competitor exists and none is close. '
        + 'That makes you the narrowest chokepoint in the world economy, and two governments decide who may be your customer.',
        [
            problem('the_only_maker', 'lens', 'The Only Maker',
                'Thirty years and the work of a continent\'s suppliers went into the machine. Your customers have no alternative, and resent it.', { now: { powerPoints: 20 } }),
            answer('the_next_machine', 'flask', 'The Next Machine',
                'Sharper optics, smaller features, a decade more of shrinking transistors, and the suppliers who make them bought outright. It costs twice as much, and it keeps everyone else a generation behind.', 25,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'USA' }], now: { researchSeasons: 3 } }),
            answer('price_like_a_monopoly', 'coins', 'Price Like a Monopoly',
                'There is one seller. Charge what the machine is worth to the buyer. It funds everything, and gives every customer a reason to pay for a rival.', 10,
                { steadyActions: ['lobby_government'], now: { marketShareFactor: 0.97 }, incomeBonus: 0.09 }),

            problem('two_capitals_decide', 'fork', 'Two Capitals Decide Your Customers',
                'Washington asks The Hague, and The Hague tells you: no advanced machines for China, then no servicing either. China was a third of your sales.', { now: { powerPoints: 15 } }),
            answer('follow_the_alliance', 'shield', 'Follow the Alliance',
                'Accept that you are a strategic asset, obey every sanction, and ask to be paid for it: subsidies, protection, a voice in the rules.', 10,
                { atOnce: [{ actionId: 'lobby_government', targetId: 'USA' }], steadyActions: ['lobby_government'], now: { marketShareFactor: 0.95 } }),
            answer('service_every_machine', 'gear', 'Service Every Machine Ever Sold',
                'Keep the older machines in China running and sell everything the rules still allow. It delays the day they build their own, or pays for it.', 15,
                { atOnce: [{ actionId: 'lobby_government', targetId: 'CHN' }], everyYear: [{ actionId: 'expand_market', targetId: 'CHN', costShare: 0.5 }], now: { globalTension: 3 } }),

            problem('one_town_five_thousand_suppliers', 'network', 'One Town, Five Thousand Suppliers',
                'The mirrors come from one German firm, the light source from one in California. Your home town cannot house the engineers and the grid is full.', { now: { researchSeasons: 1 } }),
            answer('stay_rooted', 'tower', 'Stay Rooted',
                'Persuade the Dutch state to build the houses, the roads and the power. A machine this hard is made by people who can cycle to each other.', 15,
                { atOnce: [{ actionId: 'fund_social_program', targetId: 'EU' }], everyYear: [{ actionId: 'lobby_government', targetId: 'EU', costShare: 0.5 }] }),
            answer('spread_the_factories', 'globe', 'Spread the Factories',
                'Training centres and assembly halls beside every customer: Taiwan, Korea, Arizona, Japan. Harder to embargo, easier to copy.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'JPN', costShare: 0.5 }] }),
        ],
        [
            direction('frontier', 'The Edge of Physics', 'Research above revenue. As long as the next machine is yours, so is every chip made with it.', 'frontier_lab', ['the_next_machine', 'stay_rooted']),
            direction('platform', 'A Machine in Every Fab', 'Share first, profit later: installed everywhere, serviced for decades, impossible to replace.', 'platform_monopoly', ['service_every_machine', 'spread_the_factories', 'price_like_a_monopoly']),
            direction('shadow', 'The Chokepoint', 'Governments that need your machine for their own security write the rules with you in the room.', 'shadow_government', ['follow_the_alliance', 'price_like_a_monopoly', 'stay_rooted']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'lens')),

    // ═════════════════════════════════════════════════════════════════════════
    tsmc: buildTree('tsm',
        'You manufacture nine in ten of the world\'s most advanced chips, for companies that compete with each other and all depend on you. '
        + 'Your factories stand on an island a great power claims and may one day blockade. '
        + 'They call you the silicon shield: too valuable to bomb. Your customers\' governments would rather the shield were on their soil.',
        [
            problem('the_silicon_shield', 'island', 'The Silicon Shield',
                'While the best chips are made only on Taiwan, the world has a reason to defend it. Every factory you build abroad is a little less reason.', { now: { powerPoints: 20 } }),
            answer('fabs_on_three_continents', 'globe', 'Fabs on Three Continents',
                'Arizona, Japan, Germany. Costs are higher, workers scarcer, and your customers\' governments are grateful. The island\'s government is not.', 20,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'USA' }, { actionId: 'build_datacenter', targetId: 'JPN' }], now: { globalTension: -2 } }),
            answer('the_best_stays_home', 'shield', 'The Best Stays Home',
                'Build abroad, but one generation behind. The newest process and the people who invent it never leave the island.', 15,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'TWN' }], everyYear: [{ actionId: 'build_datacenter', targetId: 'TWN', costShare: 0.5 }], now: { globalTension: 2 } }),

            problem('power_and_water', 'bolt', 'Power and Water',
                'Your factories use a tenth of the island\'s electricity and need rivers of pure water. Taiwan imports nearly all its fuel by sea, and has had droughts.', { now: { researchSeasons: 1 } }),
            answer('power_of_our_own', 'tower', 'Power of Our Own',
                'Your own generation, storage and water recycling, enough to run for months cut off. A utility\'s worth of capital that makes no chips.', 20,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'TWN' }], steadyActions: ['build_datacenter'] }),
            answer('do_more_with_less', 'gear', 'Do More With Less',
                'Machine minds tuning every tool and every recipe: more chips from the same wafers, the same power, the same engineers.', 15,
                { everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }], incomeBonus: 0.05 }),

            problem('whoever_has_the_wafers', 'scales', 'Whoever Has the Wafers',
                'Demand for the newest chips exceeds what you can make. You decide which laboratory gets them this year and which waits.', { now: { powerPoints: 15 } }),
            answer('the_highest_bidder', 'coins', 'The Highest Bidder',
                'Raise prices until the queue clears, and ask no government for favours. Fair, simple, and it tells every customer exactly what dependence costs.', 10,
                { closes: ['lobby_government'], now: { marketShareFactor: 0.97 }, incomeBonus: 0.09 }),
            answer('choose_the_winners', 'key', 'Choose the Winners',
                'Allocate capacity to the customers, and the countries, whose goodwill you will need in a crisis. A favour that large is remembered.', 15,
                { everyYear: [{ actionId: 'lobby_government', targetId: 'USA', costShare: 0.5 }], steadyActions: ['lobby_government'] }),
        ],
        [
            direction('frontier', 'The Next Node', 'Research above revenue. Stay two years ahead and everything else follows.', 'frontier_lab', ['the_best_stays_home', 'do_more_with_less']),
            direction('platform', 'Everyone\'s Foundry', 'Share first, profit later: every designer on Earth builds for your process, in your factories, wherever they stand.', 'platform_monopoly', ['fabs_on_three_continents', 'the_highest_bidder', 'power_of_our_own', 'do_more_with_less']),
            direction('shadow', 'The Kingmaker', 'You decide who gets the chips. Governments and companies alike learn to ask politely.', 'shadow_government', ['choose_the_winners', 'fabs_on_three_continents', 'power_of_our_own']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'chip')),

    // ═════════════════════════════════════════════════════════════════════════
    samsung: buildTree('sms',
        'Telephones, televisions, ships, insurance, and the memory chips in most of the world\'s machines: a fifth of a country\'s exports under one family. '
        + 'You led memory for thirty years and missed the kind the thinking machines need. A smaller rival at home took that market. '
        + 'The heir has been to prison and back. The unions have struck for the first time.',
        [
            problem('second_in_memory', 'chip', 'Second in Memory',
                'The stacked memory that feeds every accelerator chip is made best by your neighbour, and the largest buyer took a year to approve yours.', { now: { researchSeasons: 1 } }),
            answer('bet_the_fab', 'flame', 'Bet the Fab',
                'Skip a generation: put everything into the memory after next and the process to make it. If it fails, you are third.', 25,
                { everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }], now: { researchSeasons: 3 } }),
            answer('good_enough_and_plentiful', 'coins', 'Good Enough, and Plentiful',
                'Be the second source every buyer wants so as not to depend on one supplier. Volume and price, the way you have always won.', 10,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'IND', costShare: 0.5 }], now: { marketShareFactor: 1.06 } }),

            problem('phones_ships_insurance', 'blocks', 'Telephones, Ships, Insurance',
                'You make your own chips and also make chips for rivals of your own telephones. Customers of the foundry wonder what the telephone division sees.', { now: { powerPoints: 15 } }),
            answer('spin_off_the_foundry', 'fork', 'Spin Off the Foundry',
                'An independent chip factory that competes with nobody it serves. It can win customers at last, and loses the parent\'s deep pockets.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], closes: ['revolving_door'], now: { powerPoints: 25 } }),
            answer('one_samsung', 'handDome', 'One Samsung',
                'A chip, a screen, a telephone and a home robot designed together under one roof. Nobody else on Earth can do that.', 15,
                { atOnce: [{ actionId: 'ai_companions', targetId: 'KOR' }], unlocks: ['bundle_ecosystem'], incomeBonus: 0.04 }),

            problem('the_republic_of_samsung', 'chair', 'The Republic of Samsung',
                'Presidents have been bribed and heirs pardoned because the country cannot afford your failure. A generation of Koreans is tired of the arrangement.', { now: { powerPoints: 15 } }),
            answer('clean_hands', 'scales', 'Clean Hands',
                'An independent board, a union at the table, no more favours asked. Slower decisions, and a company the country can be proud of.', 15,
                { everyYear: [{ actionId: 'fund_social_program', targetId: 'KOR', costShare: 0.5 }], closes: ['revolving_door'] }),
            answer('a_friend_in_the_palace', 'columns', 'A Friend in the Presidential Palace',
                'Subsidies, power lines, a pardon when needed. It has always worked. Each time it costs a little more.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'KOR' }], everyYear: [{ actionId: 'lobby_government', targetId: 'KOR', costShare: 0.5 }] }),
        ],
        [
            direction('frontier', 'First Again', 'Research above revenue. The company that out-engineered Japan can out-engineer anyone.', 'frontier_lab', ['bet_the_fab', 'spin_off_the_foundry', 'clean_hands']),
            direction('platform', 'A Samsung in Every Hand', 'Share first, profit later: the chip, the screen and the device, in every market.', 'platform_monopoly', ['one_samsung', 'good_enough_and_plentiful', 'spin_off_the_foundry']),
            direction('shadow', 'The Company That Is a Country', 'A state that cannot afford your failure cannot afford to regulate you either.', 'shadow_government', ['a_friend_in_the_palace', 'one_samsung', 'good_enough_and_plentiful']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'blocks')),

    // ═════════════════════════════════════════════════════════════════════════
    schneider: buildTree('sch',
        'A French company founded in the age of steam, which makes the switchgear, breakers and control systems that every building and factory depends on. '
        + 'Nobody outside the trade knows your name. '
        + 'The machine age turns out to be limited by electricity, and you make the equipment that delivers it. Orders exceed what you can build for years ahead.',
        [
            problem('the_grid_is_the_bottleneck', 'bolt', 'The Grid Is the Bottleneck',
                'A new data center waits years for a transformer and a connection. The chips exist; the electricity to run them does not arrive.', { now: { powerPoints: 20 } }),
            answer('power_the_data_centers', 'tower', 'Power the Data Centers',
                'Give the laboratories whatever they ask: prefabricated power halls, cooling, micro-grids, delivered in months. The best customers in the world, and few of them.', 15,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'USA' }], everyYear: [{ actionId: 'build_datacenter', targetId: 'EU', costShare: 0.5 }] }),
            answer('electrify_everything', 'network', 'Electrify Everything',
                'Heat pumps, car chargers, factories, whole city grids. A million small customers, and the slow business of making the world run on electricity.', 15,
                { everyYear: [{ actionId: 'expand_market', targetId: 'EU', costShare: 0.5 }], steadyActions: ['expand_market'], now: { marketShareFactor: 1.06 } }),

            problem('a_company_from_1836', 'hourglass', 'A Company From 1836',
                'You sell metal boxes that last forty years. Software firms want to be the brain of the building and leave you the box.', { now: { researchSeasons: 1 } }),
            answer('sell_the_software', 'book', 'Sell the Software',
                'A machine mind that runs the plant and the grid, sold by subscription, with your hardware as its hands. You compete with companies that have never bent metal.', 20,
                { steadyActions: ['build_datacenter'], now: { researchSeasons: 2 }, incomeBonus: 0.04 }),
            answer('copper_and_steel', 'gear', 'Copper and Steel',
                'Build more factories at home for the things only you and three others can make. No software firm can conjure a transformer.', 15,
                { atOnce: [{ actionId: 'fund_social_program', targetId: 'EU' }], incomeBonus: 0.06 }),

            problem('europe_builds_slowly', 'crane', 'Europe Builds Slowly',
                'A grid connection at home takes seven years of permits. The building is happening in Texas, the Gulf and India.', { now: { powerPoints: 15 } }),
            answer('go_where_they_build', 'ship', 'Go Where They Build',
                'Move the factories and the engineers to where the orders are. More American than French in a decade; Paris will mind, and Brussels will stop listening.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'IND' }], everyYear: [{ actionId: 'expand_market', targetId: 'USA', costShare: 0.5 }], closes: ['lobby_regulation'] }),
            answer('write_the_green_rules', 'columns', 'Write the Green Rules',
                'Efficiency standards, building codes, grid plans: help Brussels write them, and be ready with the only products that comply.', 10,
                { everyYear: [{ actionId: 'lobby_regulation', targetId: 'EU', costShare: 0.5 }], steadyActions: ['lobby_regulation'] }),
        ],
        [
            direction('frontier', 'The Self-Running Grid', 'Research above revenue. The first machine mind to run a power system safely is worth more than the hardware.', 'frontier_lab', ['sell_the_software', 'power_the_data_centers']),
            direction('platform', 'In Every Wall', 'Share first, profit later. Be the equipment behind every socket, charger and server hall.', 'platform_monopoly', ['electrify_everything', 'go_where_they_build', 'copper_and_steel']),
            direction('shadow', 'Standards Are Power', 'Whoever writes the building code has no need to win the tender.', 'shadow_government', ['write_the_green_rules', 'electrify_everything', 'copper_and_steel']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'bolt')),

    // ═════════════════════════════════════════════════════════════════════════
    arm: buildTree('arm',
        'You design the processor inside nearly every telephone on Earth and make none of them. You sell blueprints and collect a few pennies per chip. '
        + 'Designed in Cambridge, owned in Tokyo, listed in New York, used by everyone: you have been the industry\'s neutral ground for thirty years. '
        + 'The owner wants more than pennies. A free alternative is improving.',
        [
            problem('pennies_per_chip', 'coins', 'Pennies per Chip',
                'Three hundred billion chips carry your design. Your income is a rounding error in the accounts of the companies that sell them.', { now: { powerPoints: 15 } }),
            answer('raise_the_royalty', 'bill', 'Raise the Royalty',
                'Charge by the value of the device, not the chip. You are owed it. Your customers have lawyers and long memories.', 10,
                { closes: ['acquire_rival'], now: { marketShareFactor: 0.96 }, incomeBonus: 0.09 }),
            answer('make_the_chip_itself', 'chip', 'Make the Chip Itself',
                'Sell finished processors for data centers under your own name. Real money at last, in direct competition with the customers who made you.', 25,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], now: { researchSeasons: 2 }, incomeBonus: 0.05 }),

            problem('the_free_alternative', 'door', 'The Free Alternative',
                'An open design that anyone may use without paying. It is behind you today, and China has made it a national project because nobody can embargo it.', { now: { researchSeasons: 1 } }),
            answer('open_some_of_it', 'book', 'Open Some of It',
                'Give away the simple cores and the tools, and keep the fast ones. Developers stay in your world because leaving gains them nothing.', 15,
                { atOnce: [{ actionId: 'open_source_release' }], steadyActions: ['open_source_release'] }),
            answer('lock_the_ecosystem', 'chain', 'Lock the Ecosystem',
                'Thirty years of software runs only on your design. Tighten the licences so that moving away means rewriting everything.', 15,
                { closes: ['open_source_release'], now: { marketShareFactor: 1.05 } }),

            problem('three_flags', 'fork', 'Designed in Cambridge, Owned in Tokyo',
                'Britain calls you a national champion, America reviews your exports, your Japanese owner has plans of his own, and a fifth of your sales are in China.', { now: { powerPoints: 15 } }),
            answer('the_switzerland_of_chips', 'bridge', 'The Switzerland of Chips',
                'Sell the same blueprints to every bloc on the same terms. Neutrality is the product. It lasts until someone orders you to choose.', 10,
                { everyYear: [{ actionId: 'expand_market', targetId: 'CHN', costShare: 0.5 }], closes: ['war_embargo'], now: { globalTension: -2 } }),
            answer('pick_a_bloc', 'shield', 'Pick a Bloc',
                'Be the West\'s processor: subsidies, defence contracts, and a market in China written off. Safer, and half the size.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'GBR' }], everyYear: [{ actionId: 'lobby_government', targetId: 'USA', costShare: 0.5 }], now: { marketShareFactor: 0.94, globalTension: 2 } }),
        ],
        [
            direction('frontier', 'The Architecture of the Machine Age', 'Research above revenue. Design the processor the thinking machines will run on.', 'frontier_lab', ['make_the_chip_itself', 'open_some_of_it']),
            direction('platform', 'In Every Device', 'Share first, profit later. If every chip is yours, the price can come afterwards.', 'platform_monopoly', ['the_switzerland_of_chips', 'lock_the_ecosystem', 'open_some_of_it']),
            direction('shadow', 'The Licence Is the Law', 'Whoever may revoke the blueprint is consulted before any chip law is written.', 'shadow_government', ['pick_a_bloc', 'raise_the_royalty', 'lock_the_ecosystem']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'chip')),

    // ═════════════════════════════════════════════════════════════════════════
    sony: buildTree('sny',
        'You taught the world to carry its music, then lost the device to others. What remains is stranger and stronger: the eyes in most of the world\'s telephone cameras, '
        + 'one of the three great music catalogues, a film studio and a games console. '
        + 'The machines can now write a song, draw a film and build a game. You own what they learned from.',
        [
            problem('the_walkman_is_a_memory', 'hourglass', 'The Walkman Is a Memory',
                'Televisions, telephones, computers: you led each and were undersold in each. Electronics is a third of sales and little of the profit.', { now: { powerPoints: 15 } }),
            answer('eyes_for_every_machine', 'lens', 'Eyes for Every Machine',
                'You make half the world\'s image sensors. Every car, robot and drone needs to see. Put a small mind on the sensor itself.', 20,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'CHN', costShare: 0.5 }], now: { researchSeasons: 2 } }),
            answer('stories_not_devices', 'star', 'Stories, Not Devices',
                'Sell the factories and keep the songs, the films, the games and the animation. People forget who made the screen and remember what was on it.', 15,
                { steadyActions: ['media_campaign'], now: { powerPoints: 30 } }),

            problem('songs_written_by_no_one', 'book', 'Songs Written by No One',
                'Machines trained on your catalogue produce a passable song in seconds. The streaming services are filling with them.', { now: { researchSeasons: 1 } }),
            answer('license_the_catalogue', 'coins', 'License the Catalogue',
                'Sell the laboratories the right to learn from your music and films, at a price. Income now, and you have trained your replacement.', 10,
                { closes: ['lobby_regulation'], now: { aiRisk: 1 }, incomeBonus: 0.08 }),
            answer('defend_the_artists', 'scales', 'Defend the Artists',
                'Sue every laboratory that learned from your work unpaid, and lobby for a law that a voice and a style belong to a person.', 15,
                { atOnce: [{ actionId: 'lobby_regulation', targetId: 'USA' }], everyYear: [{ actionId: 'lobby_regulation', targetId: 'JPN', costShare: 0.5 }] }),

            problem('the_last_console', 'blocks', 'The Last Console',
                'A hundred million living rooms have your box under the television. The next generation of players may not want a box at all.', { now: { powerPoints: 15 } }),
            answer('play_anywhere', 'network', 'Play Anywhere',
                'The games streamed to any screen, the console optional. You reach billions, and rent your servers from a competitor.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'IND' }], everyYear: [{ actionId: 'expand_market', targetId: 'USA', costShare: 0.5 }], now: { marketShareFactor: 1.07 } }),
            answer('worlds_that_write_themselves', 'robot', 'Worlds That Write Themselves',
                'Games whose characters talk back and whose stories are generated for each player. Your studios are the best placed to make them, and the most afraid.', 20,
                { everyYear: [{ actionId: 'ai_companions', targetId: 'JPN', costShare: 0.5 }], steadyActions: ['ai_companions'], now: { researchSeasons: 2 } }),
        ],
        [
            direction('frontier', 'The Seeing Machine', 'Research above revenue. Sight is half of intelligence, and you make the eye.', 'frontier_lab', ['eyes_for_every_machine', 'worlds_that_write_themselves']),
            direction('platform', 'The House of Stories', 'Share first, profit later: music, film and play on every screen in every market.', 'platform_monopoly', ['stories_not_devices', 'play_anywhere', 'license_the_catalogue', 'worlds_that_write_themselves']),
            direction('shadow', 'The Authors\' Lobby', 'Whoever writes the copyright law for the machine age decides who is paid for the last century of culture.', 'shadow_government', ['defend_the_artists', 'license_the_catalogue', 'stories_not_devices']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'lens')),

    // ═════════════════════════════════════════════════════════════════════════
    aramco: buildTree('arc',
        'The most profitable company in history, owned by a kingdom, sitting on the cheapest oil on Earth. '
        + 'You can pump a barrel for a few dollars when others need fifty. The world says it will stop buying, and has not yet. '
        + 'Your profits pay for the state and its ambitions. Energy turns out to be what a thinking machine is made of.',
        [
            problem('the_last_barrel', 'barrel', 'The Last Barrel',
                'Demand for oil will peak; the argument is only about the decade. When it does, the cheapest producer is the one still standing.', { now: { powerPoints: 20 } }),
            answer('sell_it_while_they_buy', 'coins', 'Sell It While They Buy',
                'Pump at capacity, take the cash, and let the price fall on everyone else. Oil left in the ground in 2060 is worth nothing.', 10,
                { atOnce: [{ actionId: 'expand_market', targetId: 'CHN' }], everyYear: [{ actionId: 'expand_market', targetId: 'IND', costShare: 0.5 }], now: { globalTension: 2 }, incomeBonus: 0.07 }),
            answer('the_last_producer_standing', 'hourglass', 'The Last Producer Standing',
                'Hold back, keep the price high with the cartel, and spend on plastics and chemicals: the uses of oil that do not burn it.', 15,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'CHN' }], steadyActions: ['acquire_rival'], incomeBonus: 0.04 }),

            problem('energy_is_compute', 'bolt', 'Energy Is Compute',
                'A large data center draws as much power as a city. You have gas, sunlight, land and capital, and no particular skill in machines.', { now: { researchSeasons: 1 } }),
            answer('the_data_center_kingdom', 'tower', 'Data Centers in the Desert',
                'Build the halls and the power and invite every laboratory to move in. You sell electrons instead of barrels, to tenants who can leave.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'SAU', costShare: 0.5 }], steadyActions: ['build_datacenter'] }),
            answer('gas_and_hydrogen', 'factory', 'Gas and Hydrogen',
                'Stay an energy company: gas for the world\'s power stations now, clean hydrogen later. It is what you know, and others are ahead.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'JPN' }], incomeBonus: 0.05 }),

            problem('the_crowns_purse', 'chair', 'The Crown\'s Purse',
                'Your dividend pays for the kingdom\'s budget, its new cities and its football clubs. The more the state needs, the less you can invest.', { now: { powerPoints: 15 } }),
            answer('serve_the_vision', 'columns', 'Serve the Vision',
                'You are the state\'s instrument. Pay what is asked, build what is asked, and be given whatever you need in return.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'SAU' }], everyYear: [{ actionId: 'fund_social_program', targetId: 'SAU', costShare: 0.5 }], incomeBonus: -0.03 }),
            answer('run_it_as_a_company', 'scales', 'Run It as a Company',
                'A board that can say no to the palace, shares sold abroad, capital spent where it earns. More efficient, and less protected.', 15,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'IND' }], closes: ['revolving_door'], incomeBonus: 0.05 }),
        ],
        [
            direction('frontier', 'From Crude to Compute', 'Research above revenue. The oil fortune buys a place at the frontier before the oil runs out.', 'frontier_lab', ['the_data_center_kingdom', 'run_it_as_a_company']),
            direction('platform', 'The World\'s Energy Counter', 'Share first, profit later: oil, gas, chemicals and electrons, in every market at once.', 'platform_monopoly', ['the_last_producer_standing', 'gas_and_hydrogen', 'sell_it_while_they_buy', 'the_data_center_kingdom']),
            direction('shadow', 'The State Within the State', 'You already pay for one government. Others can be made to depend on you too.', 'shadow_government', ['serve_the_vision', 'sell_it_while_they_buy', 'gas_and_hydrogen']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'barrel')),

    // ═════════════════════════════════════════════════════════════════════════
    skhynix: buildTree('skh',
        'For thirty years you were the second memory maker of a small country, living through booms and gluts. '
        + 'Then the thinking machines needed a kind of stacked memory that you had quietly perfected, and the leading chip designer chose yours. '
        + 'You are first, for the first time, by the grace of one customer.',
        [
            problem('one_customers_memory', 'chain', 'One Customer\'s Memory',
                'Most of your best product goes to a single buyer. He is loyal for now, and is helping your two rivals to qualify.', { now: { powerPoints: 20 } }),
            answer('deepen_the_marriage', 'bridge', 'Deepen the Marriage',
                'Design the next generation together, build it beside his foundry, and stay a year ahead of anyone he could switch to.', 15,
                { everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }], now: { researchSeasons: 2 } }),
            answer('sell_to_every_designer', 'harbour', 'Sell to Every Designer',
                'Every cloud company is designing its own accelerator and each needs memory. Smaller orders, harder work, and no single telephone call can end you.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'CHN' }], everyYear: [{ actionId: 'expand_market', targetId: 'USA', costShare: 0.5 }], now: { marketShareFactor: 1.06 } }),

            problem('boom_and_glut', 'hourglass', 'Boom and Glut',
                'Memory has always been feast and famine: everyone builds at the top and everyone loses money at the bottom. You nearly went under twice.', { now: { researchSeasons: 1 } }),
            answer('build_through_the_cycle', 'crane', 'Build Through the Cycle',
                'This time the demand is real. Build the largest chip complex in the world and let the timid rivals fall behind.', 25,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'KOR', costShare: 0.5 }], steadyActions: ['build_datacenter'], incomeBonus: -0.02 }),
            answer('ration_and_profit', 'coins', 'Ration and Profit',
                'Build only what is already sold, keep supply tight and prices high. Profitable and safe, and an invitation to anyone with capital.', 10,
                { closes: ['build_datacenter'], incomeBonus: 0.09 }),

            problem('the_fabs_in_china', 'gate', 'The Fabs in China',
                'Two fifths of your ordinary memory is made in factories on Chinese soil. Washington lets you keep them running on a licence it can withdraw.', { now: { powerPoints: 15 } }),
            answer('keep_them_running', 'factory', 'Keep Them Running',
                'Lobby for the waiver each year and sell to Chinese customers while you can. Cash from a plant you may one day lose.', 10,
                { atOnce: [{ actionId: 'lobby_government', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'CHN', costShare: 0.5 }], now: { globalTension: 2 } }),
            answer('bring_it_home', 'shield', 'Bring It Home',
                'Write the plants down and rebuild the capacity in Korea and America, with subsidies. Costly, and nobody\'s hostage.', 20,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'KOR' }], everyYear: [{ actionId: 'lobby_government', targetId: 'KOR', costShare: 0.5 }], now: { globalTension: -1 } }),
        ],
        [
            direction('frontier', 'Memory That Thinks', 'Research above revenue. The line between memory and processor is where the next machine is built.', 'frontier_lab', ['deepen_the_marriage', 'build_through_the_cycle']),
            direction('platform', 'In Every Server', 'Share first, profit later. Every accelerator, whoever designs it, filled with your memory.', 'platform_monopoly', ['sell_to_every_designer', 'keep_them_running', 'build_through_the_cycle']),
            direction('shadow', 'A Strategic Asset', 'A company two governments subsidise for their own security is a company neither will let fall.', 'shadow_government', ['bring_it_home', 'ration_and_profit', 'keep_them_running']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'chip')),

    // ═════════════════════════════════════════════════════════════════════════
    tata: buildTree('tat',
        'India\'s oldest great house: salt, steel, tea, cars, an airline, and the software firm that writes the world\'s back-office code. '
        + 'Two thirds of the holding company is owned by charitable trusts. '
        + 'You are building India\'s first chip factory and assembling the world\'s telephones, while the machines learn to write the code your six hundred thousand programmers are paid for.',
        [
            problem('salt_to_software', 'blocks', 'Salt to Software',
                'A hundred companies under one name. The state looks to you whenever it wants something hard built in India for the first time.', { now: { powerPoints: 15 } }),
            answer('a_fab_in_gujarat', 'chip', 'A Fab in Gujarat',
                'India\'s first real chip factory, a generation behind the leaders and half paid for by the state. A beginning, forty years after the others began.', 25,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'IND' }], steadyActions: ['build_datacenter'], now: { researchSeasons: 2 } }),
            answer('assemble_for_the_world', 'factory', 'Assemble for the World',
                'Telephones for the company leaving China, and after telephones everything else. Thin margins, a million jobs, and a skill India never had.', 15,
                { atOnce: [{ actionId: 'expand_market', targetId: 'USA' }], everyYear: [{ actionId: 'expand_market', targetId: 'EU', costShare: 0.5 }], now: { marketShareFactor: 1.07 } }),

            problem('the_outsourcing_model_ends', 'network', 'The Outsourcing Model Ends',
                'You sell programmers by the hour. A machine now writes the routine code they were hired for, and the clients have noticed.', { now: { researchSeasons: 1 } }),
            answer('agents_for_hire', 'robot', 'Agents for Hire',
                'Sell the outcome instead of the hours: fleets of machine agents supervised by a tenth of the staff. You survive. The staff do the arithmetic.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'GBR', costShare: 0.5 }], closes: ['fund_social_program'], now: { aiRisk: 1 }, incomeBonus: 0.08 }),
            answer('retrain_six_hundred_thousand', 'book', 'Retrain Six Hundred Thousand',
                'Nobody is let go; everyone is taught to work with the machine. The founder would have done it. The margin suffers for years.', 20,
                { everyYear: [{ actionId: 'fund_social_program', targetId: 'IND', costShare: 0.5 }], steadyActions: ['fund_social_program'], incomeBonus: -0.02 }),

            problem('owned_by_charities', 'heart', 'Owned by Charities',
                'The trusts built India\'s first steel town, cancer hospital and science institute. The trustees have fallen out over who decides.', { now: { powerPoints: 15 } }),
            answer('nation_builder', 'columns', 'Nation-Builder',
                'What is good for India is good for the house. Take the projects the state needs, and be trusted with the ones that follow.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'IND' }], everyYear: [{ actionId: 'lobby_government', targetId: 'IND', costShare: 0.5 }] }),
            answer('the_shareholders_turn', 'coins', 'The Shareholders\' Turn',
                'List the holding company, sell what does not earn, and run what remains for profit. Richer, and one more conglomerate.', 10,
                { atOnce: [{ actionId: 'acquire_rival', targetId: 'IND' }], closes: ['revolving_door'], now: { powerPoints: 35 } }),
        ],
        [
            direction('frontier', 'Made and Designed in India', 'Research above revenue. A country of engineers should not only assemble what others invent.', 'frontier_lab', ['a_fab_in_gujarat', 'agents_for_hire']),
            direction('platform', 'The House in Every Home', 'Share first, profit later: the car, the telephone, the tea and the software, across the whole of the South.', 'platform_monopoly', ['assemble_for_the_world', 'agents_for_hire', 'the_shareholders_turn']),
            direction('shadow', 'The Trusted House', 'A century of building what the nation needed. Governments do not regulate their oldest partner.', 'shadow_government', ['nation_builder', 'retrain_six_hundred_thousand', 'a_fab_in_gujarat']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'blocks')),

    // ═════════════════════════════════════════════════════════════════════════
    reliance: buildTree('rel',
        'The richest family in Asia, and a company that goes from crude oil to the telephone in half a billion Indian pockets. '
        + 'You gave the country nearly free mobile data, bankrupted most of your rivals, and then raised the price. '
        + 'The founder\'s sons once split the empire in a feud. The present chairman has three children and has given each a division.',
        [
            problem('one_family_one_succession', 'chair', 'One Family, One Succession',
                'When the founder died without a will, his sons fought for years and the group was cut in two. One half thrived; the other went bankrupt.', { now: { powerPoints: 15 } }),
            answer('three_heirs_three_companies', 'fork', 'Three Heirs, Three Companies',
                'Telecoms to one, retail to another, energy to the third, each listed separately. No war of succession, and no empire either.', 10,
                { steadyActions: ['expand_market'], now: { powerPoints: 40 } }),
            answer('one_empire', 'handDome', 'One Empire',
                'Keep it whole under a family council. The telephone sells the shop, the shop sells the fuel. It depends on three siblings agreeing for forty years.', 15,
                { unlocks: ['bundle_ecosystem'], now: { marketShareFactor: 1.05 } }),

            problem('half_a_billion_subscribers', 'network', 'Half a Billion Subscribers',
                'More people use your network than live in North America. Most pay a few dollars a month, and that is all they can pay.', { now: { researchSeasons: 1 } }),
            answer('intelligence_at_the_price_of_tea', 'crowd', 'Intelligence at the Price of a Cup of Tea',
                'A machine assistant in every Indian language, bundled into the cheapest plan. You did it with data. Nobody else can afford to follow.', 20,
                { everyYear: [{ actionId: 'expand_market', targetId: 'IND', costShare: 0.5 }], steadyActions: ['expand_market'], now: { marketShareFactor: 1.08 }, incomeBonus: -0.03 }),
            answer('climb_the_ladder', 'coins', 'Climb the Ladder',
                'Stop subsidising. Sell banking, shopping and entertainment to the hundred million who can pay, and let the rest keep their cheap calls.', 10,
                { steadyActions: ['media_campaign'], incomeBonus: 0.08 }),

            problem('refinery_money', 'barrel', 'Refinery Money',
                'The world\'s largest refinery still earns half the profit. It is what pays for everything new, and its product has a limited future.', { now: { powerPoints: 15 } }),
            answer('the_green_giga_complex', 'bolt', 'The Green Giga-Complex',
                'Solar panels, batteries, hydrogen and the factories to make them, on five thousand acres. India\'s energy made in India, by you.', 20,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'IND' }], everyYear: [{ actionId: 'lobby_government', targetId: 'IND', costShare: 0.5 }] }),
            answer('the_largest_data_center', 'tower', 'The Largest Data Center on Earth',
                'Beside the refinery, powered by your own energy, filled with the best chips money can buy. A country of a billion users needs its own machines.', 25,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'IND' }], steadyActions: ['build_datacenter'], now: { researchSeasons: 2 } }),
        ],
        [
            direction('frontier', 'India\'s Own Machine', 'Research above revenue. The models a billion Indians use should be trained in India.', 'frontier_lab', ['the_largest_data_center', 'intelligence_at_the_price_of_tea']),
            direction('platform', 'Everything a Billion People Buy', 'Share first, profit later: the network, the shop, the screen and the assistant, bundled.', 'platform_monopoly', ['intelligence_at_the_price_of_tea', 'one_empire', 'climb_the_ladder', 'three_heirs_three_companies']),
            direction('shadow', 'The House Beside the Government', 'A company that builds what the state promises its voters is a company the state protects.', 'shadow_government', ['the_green_giga_complex', 'one_empire', 'climb_the_ladder']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'network')),

    // ═════════════════════════════════════════════════════════════════════════
    bhp: buildTree('bhp',
        'The largest mining company in the world. For twenty years you grew rich shipping iron ore to build China\'s cities, and China has finished building. '
        + 'Every data center, electric car and power line needs copper, and the world has not found enough. '
        + 'Your trucks drive themselves. The governments on whose land you dig all want a larger share.',
        [
            problem('after_the_building_boom', 'skyline', 'After China\'s Building Boom',
                'One country bought two thirds of the world\'s traded iron ore. Its property market has collapsed and its population is shrinking.', { now: { powerPoints: 20 } }),
            answer('the_copper_pivot', 'bolt', 'The Copper Pivot',
                'Buy every good copper deposit that can be bought, at prices that look mad today. The machine age runs on wire.', 25,
                { everyYear: [{ actionId: 'expand_market', targetId: 'BRA', costShare: 0.5 }], steadyActions: ['expand_market'] }),
            answer('milk_the_iron', 'coins', 'Milk the Iron',
                'Your ore is the cheapest to dig. Others will close first. Take the cash and return it to shareholders.', 5,
                { closes: ['research_sprint'], incomeBonus: 0.09 }),

            problem('the_mine_with_no_miners', 'robot', 'The Mine With No Miners',
                'Trucks, drills and trains already run from a control room a thousand miles away. The towns that grew around the pits are emptying.', { now: { researchSeasons: 1 } }),
            answer('full_autonomy', 'drone', 'Full Autonomy',
                'Machines that prospect, plan, dig and ship with a handful of supervisors. Safer and cheaper, and you no longer bring jobs anywhere.', 20,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'AUS', costShare: 0.5 }], closes: ['fund_social_program'], now: { aiRisk: 1 }, incomeBonus: 0.05 }),
            answer('keep_the_towns_alive', 'heart', 'Keep the Towns Alive',
                'Automate the dangerous work and keep the people: training, local suppliers, a share for the peoples whose land it is. Your licence to operate is the town\'s goodwill.', 15,
                { everyYear: [{ actionId: 'fund_social_program', targetId: 'AUS', costShare: 0.5 }], steadyActions: ['fund_social_program'] }),

            problem('every_government_wants_the_ore', 'gate', 'Every Government Wants the Ore',
                'Chile, Indonesia, Congo, Australia itself: higher royalties, export bans, demands to refine at home. The minerals are critical, so they are political.', { now: { powerPoints: 15 } }),
            answer('partner_with_the_state', 'bridge', 'Partner With the State',
                'Offer governments a share and a smelter before they take them. Less profit per tonne, and mines that are still yours in twenty years.', 15,
                { atOnce: [{ actionId: 'build_datacenter', targetId: 'BRA' }], steadyActions: ['lobby_government'] }),
            answer('send_the_lawyers', 'scales', 'Send the Lawyers',
                'Investment treaties, arbitration courts, friends in the finance ministry. A contract is a contract.', 10,
                { atOnce: [{ actionId: 'revolving_door', targetId: 'AUS' }], steadyActions: ['revolving_door'], now: { globalTension: 1 } }),
        ],
        [
            direction('frontier', 'The Self-Running Mine', 'Research above revenue. The first company to mine without people can mine where nobody else can.', 'frontier_lab', ['full_autonomy', 'the_copper_pivot']),
            direction('platform', 'The Metal Under Everything', 'Share first, profit later. Every wire, magnet and battery starts in one of your pits.', 'platform_monopoly', ['the_copper_pivot', 'milk_the_iron', 'partner_with_the_state']),
            direction('shadow', 'The Treasury\'s Best Friend', 'A government that lives on your royalties thinks twice before it changes your contract.', 'shadow_government', ['send_the_lawyers', 'partner_with_the_state', 'keep_the_towns_alive', 'milk_the_iron']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'gear')),

    // ═════════════════════════════════════════════════════════════════════════
    anthropic: buildTree('ant',
        'A laboratory founded by people who believed the technology might be dangerous and that it was better to be at the frontier than to watch from outside. '
        + 'You publish commitments about when you would stop. You are also in the race, on machines rented from two of the largest companies in it. '
        + 'Businesses and programmers pay for your models. Critics on one side say you slow things down, and on the other that you speed them up.',
        [
            problem('safety_at_the_frontier', 'scales', 'Safety at the Frontier',
                'To study the most capable systems you have to build them. Each new model you release moves the frontier you say worries you.', { now: { researchSeasons: 1 } }),
            answer('hold_the_commitments', 'shield', 'Hold the Commitments',
                'When a test says a model is not safe to ship, do not ship it, whatever a rival does that week. It costs customers. It is the reason you exist.', 15,
                { atOnce: [{ actionId: 'safety_pledge' }], lastingFactors: { riskCarried: 0.85 } }),
            answer('keep_pace', 'flame', 'Keep Pace',
                'A laboratory that falls behind has no influence on anything. Match every release, and trust your own care to be enough.', 15,
                { everyYear: [{ actionId: 'research_sprint', costShare: 0.5 }], closes: ['safety_pledge'], now: { aiRisk: 1 } }),

            problem('two_landlords', 'key', 'Two Landlords',
                'Your models are trained on chips and in data centers owned by two much larger companies, both of which have invested in you and both of which sell rival products.', { now: { powerPoints: 15 } }),
            answer('on_every_cloud', 'harbour', 'On Every Cloud',
                'Be available wherever a customer already is, and let the landlords compete to host you. No capital tied up, and no machine that is truly yours.', 10,
                { everyYear: [{ actionId: 'expand_market', targetId: 'EU', costShare: 0.5 }], incomeBonus: 0.04 }),
            answer('capacity_of_our_own', 'tower', 'Capacity of Our Own',
                'Raise the money and build: your own halls, your own power contracts. Debt on the scale of a small country, and nobody can turn you off.', 25,
                { everyYear: [{ actionId: 'build_datacenter', targetId: 'USA', costShare: 0.5 }], steadyActions: ['build_datacenter'] }),

            problem('the_coders_tool', 'book', 'The Programmers\' Tool',
                'Most of your income comes from businesses, and above all from people who write software with your models. It is honest revenue and a narrow base.', { now: { powerPoints: 15 } }),
            answer('agents_at_work', 'robot', 'Agents at Work',
                'From a tool that helps a programmer to an agent that does the job for a day unattended. The market is the whole of office work.', 20,
                { everyYear: [{ actionId: 'expand_market', targetId: 'USA', costShare: 0.5 }], now: { aiRisk: 1 }, incomeBonus: 0.08 }),
            answer('research_in_the_open', 'lens', 'Research in the Open',
                'Publish how to look inside a model and what you find there, for every laboratory and every legislature to use. Rivals benefit. So does everyone else.', 15,
                { atOnce: [{ actionId: 'lobby_regulation', targetId: 'USA' }], steadyActions: ['lobby_regulation'], lastingFactors: { riskCarried: 0.9 } }),
        ],
        [
            direction('frontier', 'The Careful Frontier', 'Research above revenue. Whoever builds general intelligence first decides how carefully it is done.', 'frontier_lab', ['hold_the_commitments', 'keep_pace', 'capacity_of_our_own', 'research_in_the_open']),
            direction('platform', 'The Model Businesses Run On', 'Share first, profit later. Be the system every company trusts with its own work.', 'platform_monopoly', ['agents_at_work', 'on_every_cloud', 'keep_pace']),
            direction('shadow', 'The Adviser Governments Call', 'When the rules for the machine are written, be the laboratory whose evidence is believed.', 'shadow_government', ['hold_the_commitments', 'research_in_the_open', 'on_every_cloud']),
        ],
        goal('dominion', 'The Long Game', 'The easy years are over, and the company has chosen its course. Put what it has earned behind that course: money at once, and more every season, for good.', 'scales')),
};
