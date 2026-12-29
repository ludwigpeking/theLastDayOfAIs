// Focus trees of the movements that are not in focusTrees.js. Each is written for that movement as it stands in 2027.
// They are a reading of the world, not a forecast, and take no side. The form is explained in focusTreeParts.js.
import { buildTree, problem, answer, direction, goal } from './focusTreeParts.js';

export const MOVEMENT_FOCUS_TREES = {
    // ═════════════════════════════════════════════════════════════════════════
    islamic: buildTree('isl',
        'Fifty-seven states and nearly two billion believers, from Morocco to Indonesia, joined in one organisation that seldom agrees on anything. '
        + 'The faithful are the youngest population on Earth. '
        + 'The machine arrives in societies where scripture, family and community still order life, and asks what a person is for.',
        [
            problem('fifty_seven_states', 'splitHouse', 'Fifty-Seven States, One Voice?',
                'Riyadh, Tehran and Ankara each claim to lead. Sunni and Shia, monarchy and republic, rich Gulf and poor Sahel: the Ummah is one in prayer and divided in everything else.', { now: { powerPoints: 15 } }),
            answer('reconcile_the_houses', 'bridge', 'Reconcile the Houses',
                'Patient mediation between the rival capitals, a common position on a few things only. Slow, and the only unity that would be real.', 15,
                { closes: ['sabotage'], steadyActions: ['lobby'], now: { globalTension: -4 } }),
            answer('follow_the_strongest', 'star', 'Follow the Strongest',
                'One capital pays the bills and sets the line; the rest follow or stay silent. A clear voice, and it is one government\'s.', 10,
                { atOnce: [{ actionId: 'seek_sanctuary', targetId: 'SAU' }], now: { followersFactor: 0.97 }, incomeBonus: 0.09, chanceBonuses: { convert_ruler: 0.06 } }),

            problem('is_the_machine_permitted', 'robot', 'Is the Machine Permitted?',
                'May a machine lead a prayer, issue a ruling, replace a teacher, comfort the dying? The scholars are asked daily and answer differently.', { now: { researchSeasons: 1 } }),
            answer('a_permitted_machine', 'chip', 'A Permitted Machine',
                'Models trained under the eye of the scholars, in Arabic, Urdu and Malay, that know what they may not say. The faithful need not borrow the minds of others.', 20,
                { atOnce: [{ actionId: 'acquire_tech' }], steadyActions: ['media_outreach'], now: { researchSeasons: 2 } }),
            answer('guard_the_tradition', 'book', 'Guard the Tradition',
                'What a human being owes to God cannot be delegated. Keep the machine out of the mosque, the court and the school.', 10,
                { closes: ['acquire_tech'], steadyActions: ['protest'], now: { followersFactor: 1.03 }, lastingFactors: { riskCarried: 0.95 } }),

            problem('the_youngest_faithful', 'crowd', 'The Youngest Faithful',
                'Half the believers are under twenty-five, and where they live there is little work. The machines are taking the jobs they were promised.', { now: { followersFactor: 1.02 } }),
            answer('the_alms_net', 'heart', 'The Alms Net',
                'The obligatory alms of a quarter of humanity, collected and spent across borders on the jobless and the displaced. Governments will ask who controls it.', 15,
                { everyYear: [{ actionId: 'charity', targetId: 'PAK', costShare: 0.5 }], steadyActions: ['charity'] }),
            answer('school_and_laboratory', 'flask', 'School and Laboratory',
                'The civilisation that kept the sciences alive for Europe builds universities again. A generation before it shows.', 15,
                { everyYear: [{ actionId: 'acquire_tech', costShare: 0.5 }], now: { researchSeasons: 1 }, costFactors: { recruit: 0.8 } }),
        ],
        [
            direction('multitude', 'The Ummah as One Body', 'Recruit, feed, gather. Every one of the faithful is income, protection and a voice.', 'mass_movement', ['the_alms_net', 'school_and_laboratory', 'guard_the_tradition']),
            direction('corridors', 'The Council of States', 'Fifty-seven governments are fifty-seven doors. Lobbying reaches further when the rulers share the faith.', 'corridors_of_power', ['reconcile_the_houses', 'follow_the_strongest', 'a_permitted_machine']),
            direction('street', 'The Friday Street', 'When the prayer ends and the crowd does not go home, governments listen.', 'direct_action', ['guard_the_tradition', 'follow_the_strongest', 'the_alms_net']),
        ],
        goal('ummah_endures', 'The Ummah Endures', 'The lands of the faithful are half way through the storm, and still themselves.', 'book')),

    // ═════════════════════════════════════════════════════════════════════════
    buddhist: buildTree('bud',
        'Half a billion followers and no pope, no council, no single book: monasteries in Sri Lanka, temples in Japan, exiles from Tibet, meditation halls in California. '
        + 'The teaching says that craving is the root of suffering. '
        + 'The age has built a machine to manufacture craving, and another that speaks gently and may or may not be anyone.',
        [
            problem('no_centre', 'network', 'No Centre',
                'Three great traditions and a thousand lineages that rarely meet. Nobody can speak for Buddhism, which is a strength until something needs saying.', { now: { powerPoints: 15 } }),
            answer('a_common_council', 'columns', 'A Common Council',
                'The elders of every school in one hall, for the first time in centuries, with one statement on the machine. Whatever they agree will be little, and heard.', 15,
                { unlocks: ['great_gathering'], steadyActions: ['lobby'] }),
            answer('a_thousand_sanghas', 'crowd', 'A Thousand Communities',
                'No centre is needed. Every temple and sitting group teaches where it stands. Nothing to capture, nothing to ban, nothing to command.', 10,
                { closes: ['seek_sanctuary'], steadyActions: ['recruit'], now: { followersFactor: 1.04 } }),

            problem('mindfulness_without_the_teaching', 'lens', 'Mindfulness Without the Teaching',
                'The practice is sold as an app for productivity, with a machine as teacher. Millions sit. Few know there was ever more to it than calm.', { now: { researchSeasons: 1 } }),
            answer('the_digital_sangha', 'robot', 'The Digital Community',
                'Meet people where they are: teachers on every screen, a machine that has read every sutra and knows it is not a teacher. Some elders call it a counterfeit.', 15,
                { atOnce: [{ actionId: 'acquire_tech' }], steadyActions: ['media_outreach'], now: { followersFactor: 1.05 } }),
            answer('the_forest_tradition', 'handDome', 'The Forest Tradition',
                'Places with no signal, where people come for a week or a lifetime. A refuge from the attention machine is worth more each year.', 10,
                { closes: ['acquire_tech'], steadyActions: ['recruit'], now: { followersFactor: 0.98 }, incomeBonus: 0.08 }),

            problem('monks_and_generals', 'blade', 'Monks and Generals',
                'In some countries monks have blessed armies and preached against minorities. In Tibet the monasteries are watched and the succession of the highest lama is contested by a government.', { now: { powerPoints: 15 } }),
            answer('engaged_buddhism', 'heart', 'Engaged Buddhism',
                'Monks who walk into the conflict unarmed: feeding the displaced, standing between crowds and soldiers. The robe is not always respected.', 15,
                { steadyActions: ['protest', 'charity'], effectFactors: { protest: 1.25 } }),
            answer('out_of_the_palace', 'door', 'Out of the Palace',
                'The teaching has always been corrupted by nearness to kings. Take no state\'s money and bless no state\'s wars.', 10,
                { closes: ['convert_ruler'], now: { globalTension: -3, followersFactor: 1.02 } }),
        ],
        [
            direction('multitude', 'The Great Vehicle', 'Recruit, feed, gather. A path wide enough for everyone who is tired of wanting.', 'mass_movement', ['the_digital_sangha', 'a_thousand_sanghas', 'out_of_the_palace']),
            direction('corridors', 'Counsel to Rulers', 'Emperors once asked monks how to rule without cruelty. Some ministers still will.', 'corridors_of_power', ['a_common_council', 'the_forest_tradition', 'out_of_the_palace']),
            direction('street', 'The Saffron Witness', 'Robed and unarmed in the road. Regimes have fallen to marchers who would not strike back.', 'direct_action', ['engaged_buddhism', 'the_forest_tradition', 'a_thousand_sanghas']),
        ],
        goal('the_middle_way', 'The Middle Way', 'Half way to a world a little more at ease with itself.', 'handDome')),

    // ═════════════════════════════════════════════════════════════════════════
    opensoc: buildTree('ops',
        'A foundation built on one fortune and one idea: that no one has a monopoly on the truth, and that societies should be free to correct their rulers. '
        + 'For forty years it has paid for scholarships, courts, newspapers and dissidents. '
        + 'The founder has handed over to his son. Autocrats and democrats alike have learned to run against its name.',
        [
            problem('after_the_founder', 'hourglass', 'After the Founder',
                'The man who survived two tyrannies and broke a central bank is past ninety. The foundation has cut staff and closed offices, and nobody is sure what it is for now.', { now: { powerPoints: 20 } }),
            answer('spend_it_down', 'flame', 'Spend It Down',
                'The crisis is now. Spend the endowment in fifteen years on the places where freedom is being decided, and close the doors.', 10,
                { everyYear: [{ actionId: 'charity', targetId: 'UKR', costShare: 0.5 }], now: { powerPoints: 50 }, incomeBonus: -0.05 }),
            answer('an_endowment_for_a_century', 'coins', 'An Endowment for a Century',
                'Open societies are never finished. Spend only the income, choose a few causes, and be there when today\'s victories are reversed.', 10,
                { steadyActions: ['lobby'], incomeBonus: 0.1 }),

            problem('named_a_foreign_agent', 'gate', 'Named a Foreign Agent',
                'Russia expelled you, Hungary drove out your university, and a dozen states now register anyone who takes your money. Your grant is the mark by which activists are arrested.', { now: { followersFactor: 1.02 } }),
            answer('local_hands', 'crowd', 'Local Hands',
                'No offices, no logo. Money to groups that raise most of their own and would exist without you. Less control, and nothing for a prosecutor to point at.', 15,
                { closes: ['seek_sanctuary'], steadyActions: ['recruit'], costFactors: { charity: 0.8 } }),
            answer('networks_in_exile', 'network', 'Networks in Exile',
                'The journalists and lawyers driven out keep working from abroad: broadcasts, archives, cases in foreign courts. They lose touch with home a little each year.', 15,
                { atOnce: [{ actionId: 'seek_sanctuary', targetId: 'EU' }], steadyActions: ['media_outreach'] }),

            problem('open_society_and_its_machines', 'lens', 'The Open Society and Its Machines',
                'A camera that knows every face, a feed that tells each citizen a different story, a model that writes a million letters to a legislator. The tools of the closed society are cheap now.', { now: { researchSeasons: 1 } }),
            answer('tools_for_dissidents', 'key', 'Tools for Dissidents',
                'Ways around the firewall, safe messaging, models that run on a telephone with no connection. Give those who are watched what the watchers have.', 20,
                { atOnce: [{ actionId: 'acquire_tech' }], now: { researchSeasons: 2 }, chanceBonuses: { cyber_operation: 0.06 } }),
            answer('watch_the_watchers', 'scales', 'Watch the Watchers',
                'Audits of every state surveillance contract, lawsuits against every unlawful use, a public register of who sold what to whom.', 15,
                { closes: ['cyber_operation'], lastingFactors: { riskCarried: 0.95 }, effectFactors: { lobby: 1.3 } }),
        ],
        [
            direction('multitude', 'A Thousand Local Causes', 'Recruit, feed, gather. Open societies are made of citizens, not of grants.', 'mass_movement', ['local_hands', 'spend_it_down']),
            direction('corridors', 'The Long Game in the Institutions', 'Courts, universities, parliaments. Change the rules and the rulers follow.', 'corridors_of_power', ['an_endowment_for_a_century', 'watch_the_watchers', 'networks_in_exile']),
            direction('street', 'The Colour of the Square', 'When a stolen election fills the square, be sure the people in it are not alone.', 'direct_action', ['tools_for_dissidents', 'networks_in_exile', 'spend_it_down', 'local_hands']),
        ],
        goal('the_open_world', 'The Open World', 'Half way to a world where rulers can be corrected.', 'door')),

    // ═════════════════════════════════════════════════════════════════════════
    mars: buildTree('mrs',
        'A society of engineers, enthusiasts and dreamers who believe that a species confined to one planet is one accident from the end. '
        + 'For decades it was a hobby with a newsletter. Now the rockets exist, built by a man who shares the dream and answers to nobody. '
        + 'On Earth, most people ask why anyone would leave a house that needs repair.',
        [
            problem('a_dream_with_one_patron', 'chair', 'A Dream With One Patron',
                'One company can reach Mars and one man decides whether it tries. If he loses interest, or his fortune, the dream waits another fifty years.', { now: { powerPoints: 15 } }),
            answer('a_million_small_donors', 'crowd', 'A Million Small Donors',
                'A membership in every country, chapters in every university, a programme that belongs to those who pay for it. Slower money, and nobody can cancel it.', 15,
                { steadyActions: ['recruit'], now: { followersFactor: 1.05 }, effectFactors: { recruit: 1.2 } }),
            answer('court_the_patron', 'star', 'Court the Patron',
                'Be the patron\'s conscience and his cheering section. His rockets, your plans. It is the fastest road and it has one owner.', 10,
                { atOnce: [{ actionId: 'lobby', targetId: 'USA' }], steadyActions: ['lobby'], now: { powerPoints: 30 }, incomeBonus: 0.06 }),

            problem('why_leave_a_burning_house', 'flame', 'Why Leave a Burning House?',
                'The money for one Mars ship would feed a country. Every disaster on Earth is an argument against you, and there will be many.', { now: { followersFactor: 1.02 } }),
            answer('life_insurance_for_the_species', 'shield', 'Life Insurance for the Species',
                'Say it plainly: the machines may go wrong, the climate may, a war may. A second home is what a prudent species buys.', 10,
                { steadyActions: ['media_outreach'], effectFactors: { media_outreach: 1.3 } }),
            answer('what_mars_gives_earth', 'heart', 'What Mars Gives Earth',
                'Closed farms, recycled water, power for the desert: everything built for Mars is tested first where people need it. The dream pays rent.', 15,
                { everyYear: [{ actionId: 'charity', targetId: 'IND', costShare: 0.5 }], effectFactors: { charity: 1.3 } }),

            problem('robots_first_or_people', 'robot', 'Robots First, or People?',
                'Machines could build the base before anyone arrives, or instead of anyone arriving. Some members say that would be exploration without explorers.', { now: { researchSeasons: 1 } }),
            answer('machines_prepare_the_way', 'drone', 'Machines Prepare the Way',
                'A decade of autonomous builders making fuel, air and shelter, and then the people. Cheaper and safer, and you are handing a planet to machines first.', 20,
                { atOnce: [{ actionId: 'acquire_tech' }], now: { researchSeasons: 2, aiRisk: 1 }, costFactors: { mars_program: 0.8 } }),
            answer('boots_on_the_ground', 'compass', 'Boots on the Ground',
                'People go, soon, and some of them will die there. Nothing else has ever moved a nation to pay for a frontier.', 15,
                { unlocks: ['great_gathering'], now: { followersFactor: 1.06 }, effectFactors: { recruit: 1.2 } }),
        ],
        [
            direction('multitude', 'A Movement of Millions', 'Recruit, feed, gather. A programme a million people pay for is a programme no government can end.', 'mass_movement', ['a_million_small_donors', 'boots_on_the_ground', 'what_mars_gives_earth']),
            direction('corridors', 'The Space Lobby', 'Budgets are written in committee rooms. Be in them, with the patron\'s name and the voters\' letters.', 'corridors_of_power', ['court_the_patron', 'life_insurance_for_the_species', 'machines_prepare_the_way']),
            direction('street', 'Build It Ourselves', 'Stop asking permission. Volunteers, test sites, hardware: the frontier is made by those who turn up.', 'direct_action', ['machines_prepare_the_way', 'a_million_small_donors', 'life_insurance_for_the_species']),
        ],
        goal('leave_the_cradle', 'Leave the Cradle', 'Half the stages are built. The rest are a matter of will.', 'orbits')),

    // ═════════════════════════════════════════════════════════════════════════
    green: buildTree('grn',
        'Fifty years of small boats in front of large ships: whales, nuclear tests, oil rigs. A name every schoolchild knows and a way of protest the world copied. '
        + 'Now the data centers drink the rivers and burn the gas, and the thing being built in them may be more dangerous than any pipeline. '
        + 'A court verdict in America has put your survival there in doubt.',
        [
            problem('from_whales_to_data_centers', 'fork', 'From Whales to Data Centers',
                'Your supporters joined to save forests and seas. Some now say the machine is the greater threat to life; others that it is a distraction from a planet on fire.', { now: { followersFactor: 1.02 } }),
            answer('the_machine_is_the_issue', 'robot', 'The Machine Is the Issue',
                'A technology that could end human control of the world is an environmental question, the largest there has ever been. Campaign to stop it while it can be stopped.', 15,
                { closes: ['acquire_tech'], steadyActions: ['protest'], now: { followersFactor: 0.97 }, lastingFactors: { riskCarried: 0.9 } }),
            answer('the_climate_comes_first', 'globe', 'The Climate Comes First',
                'Fight the machine where it touches what you know: the power it burns, the water it drinks, the mines it needs. Keep the movement whole.', 10,
                { closes: ['sabotage'], steadyActions: ['recruit'], now: { followersFactor: 1.05 } }),

            problem('the_lawsuit', 'bill', 'The Lawsuit That Could End You',
                'A pipeline company won damages against you large enough to close your American branch. Others are studying how it was done.', { now: { powerPoints: 15 } }),
            answer('the_courtroom', 'scales', 'Into the Courtroom',
                'Appeal, countersue under laws against suits meant to silence, and bring cases of your own against governments that miss their targets. Lawyers are not cheap.', 20,
                { atOnce: [{ actionId: 'lobby', targetId: 'EU' }], steadyActions: ['lobby'] }),
            answer('no_office_to_seize', 'network', 'No Office to Seize',
                'Dissolve what can be sued. Independent national groups, small crews, shared name. Hard to bankrupt, and hard to steer.', 10,
                { closes: ['lobby'], steadyActions: ['sabotage'], now: { followersFactor: 1.03 }, incomeBonus: -0.03 }),

            problem('banner_and_blockade', 'fist', 'The Banner and the Blockade',
                'A banner on a cooling tower once made the evening news in forty countries. Now it competes with everything else on a telephone, and younger groups glue themselves to roads.', { now: { powerPoints: 15 } }),
            answer('the_spectacle', 'star', 'The Spectacle',
                'Bigger, bolder, filmed from every angle: boats in front of the cable ships, climbers on the server halls. It is what you invented.', 15,
                { unlocks: ['great_gathering'], steadyActions: ['media_outreach'], effectFactors: { protest: 1.3 } }),
            answer('unions_and_farmers', 'wheat', 'Unions and Farmers',
                'The people the machine puts out of work and the villages whose water it takes are your allies, if you go and ask. Less drama, more numbers.', 15,
                { unlocks: ['general_strike'], now: { followersFactor: 1.06 }, costFactors: { charity: 0.8 } }),
        ],
        [
            direction('multitude', 'A Movement, Not a Brand', 'Recruit, feed, gather. Numbers are the one thing a lawsuit cannot take.', 'mass_movement', ['the_climate_comes_first', 'unions_and_farmers', 'no_office_to_seize']),
            direction('corridors', 'The Treaty Makers', 'You helped write the ban on whaling and on dumping at sea. Write the next one, on the machine.', 'corridors_of_power', ['the_courtroom', 'the_machine_is_the_issue', 'unions_and_farmers']),
            direction('street', 'Bearing Witness', 'Go where the harm is done and stand in front of it. The street, the strike, the blockade.', 'direct_action', ['the_spectacle', 'no_office_to_seize', 'the_machine_is_the_issue']),
        ],
        goal('the_great_pause', 'The Great Pause', 'Half the world has slowed. The rest must be persuaded.', 'hourglass')),

    // ═════════════════════════════════════════════════════════════════════════
    wagner: buildTree('wgn',
        'A private army that fought Russia\'s deniable wars from Syria to the Sahel, and in 2023 marched on Moscow and stopped two hours short. '
        + 'Its founders died in an aircraft two months later. The state took the contracts and renamed the corps. '
        + 'The trade remains: weak rulers with minerals, and men who will keep them in power for a share.',
        [
            problem('after_the_march', 'chair', 'After the March on Moscow',
                'The mutiny failed and the leaders are dead. The ministry of defence now owns the name, and the veterans must decide whom they work for.', { now: { powerPoints: 20 } }),
            answer('under_the_ministry', 'columns', 'Under the Ministry',
                'Take the state\'s pay, its aircraft and its protection, and its orders. A contractor with a flag is safe and is no longer a company.', 10,
                { closes: ['terror_attack'], incomeBonus: 0.08, costFactors: { seek_sanctuary: 0.5, mercenary_contract: 0.85 } }),
            answer('a_free_company', 'blade', 'A Free Company',
                'Keep the networks and the clients and answer to whoever pays. Free to choose your wars, and with no country to retreat to.', 15,
                { closes: ['seek_sanctuary'], now: { followersFactor: 1.05, globalTension: 2 }, effectFactors: { mercenary_contract: 1.25 } }),

            problem('gold_for_guns', 'coins', 'Gold for Guns',
                'A junta cannot pay in money, so it pays in mines: gold, diamonds, timber. The business works as long as the junta lasts and the mine is held.', { now: { powerPoints: 15 } }),
            answer('mines_for_muscle', 'gear', 'Mines for Muscle',
                'Take concessions instead of fees and run them yourself. A treasury of your own that no sanction can freeze.', 15,
                { steadyActions: ['mercenary_contract'], incomeBonus: 0.1 }),
            answer('the_palace_guard', 'shield', 'The Palace Guard',
                'Guard the ruler himself, train his bodyguard, read his mail. A president who owes you his life signs what you put in front of him.', 15,
                { closes: ['incite_revolution'], steadyActions: ['lobby'], chanceBonuses: { convert_ruler: 0.1 } }),

            problem('a_war_of_machines', 'drone', 'A War of Machines',
                'In Ukraine a cheap drone kills a trained soldier from ten miles away. The clients have noticed that the Turks sell drones without the soldiers.', { now: { researchSeasons: 1 } }),
            answer('buy_the_drones', 'drone', 'Buy the Drones',
                'Operators instead of infantry, swarms instead of columns. Fewer men, fewer coffins, and the skills are ones your rivals can buy too.', 20,
                { atOnce: [{ actionId: 'acquire_tech' }], now: { researchSeasons: 2 }, effectFactors: { mercenary_contract: 1.15 } }),
            answer('men_are_cheaper', 'crowd', 'Men Are Cheaper',
                'Prisons, poor villages and lost wars supply recruits without end. A machine costs money; a man costs a promise.', 10,
                { closes: ['acquire_tech'], steadyActions: ['recruit'], now: { followersFactor: 1.06 } }),
        ],
        [
            direction('multitude', 'The Brotherhood', 'Recruit, feed, gather. Every veteran is income, protection and a voice.', 'mass_movement', ['men_are_cheaper', 'a_free_company']),
            direction('corridors', 'Kingmakers', 'The men who keep the president alive are consulted on who the ministers will be.', 'corridors_of_power', ['under_the_ministry', 'the_palace_guard', 'mines_for_muscle']),
            direction('street', 'The Sharp End', 'Coups, sieges and wars for hire. What you take by force counts as yours.', 'direct_action', ['buy_the_drones', 'a_free_company', 'mines_for_muscle', 'men_are_cheaper']),
        ],
        goal('kingmakers', 'A World That Needs You', 'Half the fragile thrones already pay. The rest will.', 'blade')),

    // ═════════════════════════════════════════════════════════════════════════
    alqaeda: buildTree('alq',
        'The organisation that carried out the attacks of 2001, a quarter-century on: its founders killed, its name overtaken by a more brutal offshoot, '
        + 'its branches in the Sahel, Somalia and Yemen stronger than its centre. '
        + 'It has always thought in decades. It asks whether a movement built on patience can survive an age of screens and machines.',
        [
            problem('eclipsed', 'hourglass', 'Eclipsed',
                'The leaders are dead or in hiding, and a rival that declared a caliphate took the young recruits and the headlines. The centre commands very little.', { now: { powerPoints: 15 } }),
            answer('the_branches', 'network', 'The Branches',
                'Let each affiliate fight its own local war under the name and send what it can. The name lives. The centre becomes an idea.', 10,
                { closes: ['seek_sanctuary'], now: { followersFactor: 1.05 }, incomeBonus: 0.05 }),
            answer('rebuild_the_centre', 'star', 'Rebuild the Centre',
                'A leadership that directs, funds and disciplines the branches again. That is what made it feared, and what the drones are looking for.', 20,
                { atOnce: [{ actionId: 'seek_sanctuary', targetId: 'PAK' }], now: { globalTension: 3 }, effectFactors: { recruit: 1.2, sabotage: 1.15 } }),

            problem('the_emirate_next_door', 'gate', 'The Emirate Next Door',
                'Old allies now govern a country and want recognition, trade and quiet. They shelter you on condition that nothing is launched from their soil.', { now: { powerPoints: 15 } }),
            answer('the_quiet_guest', 'door', 'The Quiet Guest',
                'Accept the host\'s terms: teach, write, wait. Safety now, and a generation that has never seen the organisation act.', 10,
                { atOnce: [{ actionId: 'seek_sanctuary', targetId: 'IRN' }], closes: ['terror_attack'], now: { globalTension: -3 }, incomeBonus: 0.04 }),
            answer('ground_of_our_own', 'front', 'Ground of Our Own',
                'Where a state has collapsed, govern: courts, taxes, roads. The branch in the Sahel already does. A territory can be bombed; so could the camps.', 15,
                { everyYear: [{ actionId: 'charity', targetId: 'NGA', costShare: 0.5 }], now: { followersFactor: 1.04, globalTension: 3 }, chanceBonuses: { incite_revolution: 0.06 } }),

            problem('a_generation_on_screens', 'lens', 'A Generation on Screens',
                'The young meet the cause in short videos now, if at all, and the rival is better at it. Machines can write a sermon or a forgery in any language.', { now: { researchSeasons: 1 } }),
            answer('the_call_online', 'flame', 'The Call Online',
                'Translate, generate and flood. Reach those who are angry and alone, wherever they are. Most who watch will do nothing; the platforms and the police are watching too.', 15,
                { steadyActions: ['media_outreach'], now: { followersFactor: 1.05 }, effectFactors: { media_outreach: 1.25 } }),
            answer('mosque_and_kin', 'crowd', 'Kin and Congregation',
                'Trust only those vouched for by family, tribe and teacher. Slow, small, and almost impossible to penetrate.', 10,
                { steadyActions: ['recruit'], now: { followersFactor: 0.97 } }),
        ],
        [
            direction('multitude', 'The Base', 'Recruit, feed, gather. The name itself means the base: a foundation of people, before anything else.', 'mass_movement', ['the_branches', 'the_call_online', 'mosque_and_kin']),
            direction('corridors', 'Guests of the Powerful', 'Patrons, hosts and sympathetic officials. A movement that is tolerated can wait for ever.', 'corridors_of_power', ['the_quiet_guest', 'mosque_and_kin']),
            direction('street', 'The Long War', 'The street, the strike and the fire. What is taken by uprising counts as yours.', 'direct_action', ['rebuild_the_centre', 'ground_of_our_own', 'the_branches']),
        ],
        goal('the_long_war', 'The Long War', 'Half way, by its own grim reckoning.', 'hourglass')),
};
