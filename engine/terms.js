// What the numbers of the game mean: one definition for each, written from what the simulation does with it.
// The interface shows these texts (hover on a number, and the table "WHAT THE NUMBERS MEAN" in the ledger),
// so a change of a rule in the simulation has to be followed here.
//   name     what the interface calls it
//   scale    the range of the number and which end is which
//   meaning  what it stands for in the world
//   rises    what pushes it up
//   falls    what pushes it down
//   matters  what the simulation does with it

export const TERMS = {
    aiRisk: {
        name: 'World AI risk',
        scale: '0 to 100, one number for the whole world. Lower is safer.',
        meaning: 'How close the AI systems of the world are to slipping out of human control.',
        rises: 'Risky technologies in the hands of the ten most reckless actors; every war (a world war most of all); leaked model weights; states that accelerate AI. After the Threshold the same systems count for more every year, for five years.',
        falls: 'Safety research (the best safety work anywhere protects everyone in part); members of the AI Safety Treaty, who may not hold its most dangerous technologies; states that restrict AI. Before the Threshold the machines still answer to people, and the danger counts for half.',
        matters: 'Before the Threshold no state can be taken over. After it, world AI risk is what mainly decides how soon the machines of a country take over its government: at 30 the chance is ordinary, at 60 twice that, at 90 three times.',
    },
    globalTension: {
        name: 'World tension',
        scale: '0 to 100, one number for the whole world. It rests at 25 in a world at peace.',
        meaning: 'How close the powers are to fighting each other.',
        rises: 'Every war (a world war most of all); crises at the flashpoints; sanctions, cyber attacks, coups, arms build-ups, nuclear threats.',
        falls: 'Summits, ceasefires and treaties; time, when no war is being fought.',
        matters: 'High tension makes a crisis at a flashpoint likelier and lets a war widen into a world war. Above 60, threatened states hand their weapons to machines. Below 30, aggressors hesitate to start a war.',
    },
    agiProgress: {
        name: 'Progress to the Threshold',
        scale: '0 to 100. It never falls.',
        meaning: 'How close the most advanced AI in the world is to the Threshold: a machine that improves itself. Every state and corporation has its own progress, set by the frontier technologies it holds; this is the leader\'s.',
        rises: 'Frontier technologies researched by the leader. A race among the great economies speeds the frontier, and a war in the chip strait slows everyone. Members of the AI Safety Treaty may not build the machine that improves itself.',
        falls: 'Nothing. What has been invented stays invented.',
        matters: 'At 100 somebody has built a system that improves itself: the Threshold. From then on AI starts to slip out of control, the risks count in full, and states can be taken over by their machines.',
    },
    capabilityPresent: {
        name: 'Strength of the AI here',
        scale: '0 to 100, for each country, on the same scale as progress to the Threshold.',
        meaning: 'How advanced the best AI at work in a country is, whoever built it: its own, a corporation\'s that sells there, its patron\'s, or published weights. AI adoption says how much of the economy it runs; this says how advanced it is.',
        rises: 'Its own frontier research; admitting a leading corporation; a patron that leads; open releases and leaks.',
        falls: 'Banning the corporations that bring it; losing the patron.',
        matters: 'With AI adoption it sets growth, job loss and income from trade. From 70, after the Threshold, the country can be taken over by its machines. From 55 it can build autonomous weapons.',
    },
    computeAccess: {
        name: 'Compute',
        scale: '15% to 100%, for each country: the chips it can get, against what it wants.',
        meaning: 'Whether the country can get the chips its AI runs on.',
        rises: 'Peace among the chip makers (Taiwan makes more than half); making chips at home.',
        falls: 'War on the soil of a chip maker; export controls; an embargo; a chip maker lost to a machine state.',
        matters: 'It caps the growth that AI gives and lowers the ceiling of AI adoption.',
    },
    tradeDependence: {
        name: 'Trade dependence',
        scale: '5% to 55%, for each country.',
        meaning: 'The share of its income a country earns in trade. Small open economies live on trade; continental and closed ones much less.',
        rises: 'Being small and open.',
        falls: 'Being large; closing the internet; self-sufficiency, which removes three fifths of it over 12 years.',
        matters: 'A country that uses less AI than the world loses trade income in proportion to it, up to six tenths of that income; one that uses more gains. '
            + 'Going self-sufficient (only for a large market with its own industry and chips) costs 4% of efficiency plus six tenths of the dependence at first, and 1.5% plus fifteen hundredths of it for good.',
    },
    alienation: {
        name: 'Alienation',
        scale: '0 to 100, for each country. Lower is better.',
        meaning: 'How many people feel that they are no longer needed for anything.',
        rises: 'An economy that runs on capable AI; people out of work who are paid to stay home; lost tradition.',
        falls: 'Living tradition holds it down; refusing AI keeps it low. It moves slowly.',
        matters: 'An alienated people does not defend its government: a takeover by machines is likelier, a machine that takes over is likelier to be a Guardian that keeps people, and above 50 armies lose morale in war.',
    },
    tradition: {
        name: 'Tradition',
        scale: '0 to 100 for each country. Higher means the old order still holds.',
        meaning: 'The strength of the old social fabric: family, faith, class, respect for elders.',
        rises: 'Followers of religious movements; movements and creeds that defend the old ways.',
        falls: 'AI adoption; an open internet full of synthetic media. Culture-protecting technologies and a restrictive AI policy slow the loss.',
        matters: 'A fast fall brings unrest: people who lose their bearings take to the streets. Below 40, religious movements recruit faster. When the computer plays a church or a traditional state, it works to keep it. It does not change the economy.',
    },
    legitimacy: {
        name: 'Legitimacy',
        scale: '0 to 100 for each country. Higher is better for its government.',
        meaning: 'How far the people accept that this government has the right to rule.',
        rises: 'People who believe in the ideology of the regime; economic growth; welfare, most of all when many are out of work. In an autocracy also propaganda and surveillance.',
        falls: 'Unemployment above 5%; high inequality; unrest above 30; in a free country, surveillance above 30. Coups, defeats and scandals strike it directly.',
        matters: 'It scales your income of power points. Low legitimacy feeds unrest, and with unrest it brings revolution or a lost election. A badly governed country is also easier prey for its own machines.',
    },
    unrest: {
        name: 'Unrest',
        scale: '0 to 100 for each country. Lower is calmer.',
        meaning: 'The anger in the streets.',
        rises: 'Unemployment above 3%; inequality; low legitimacy; a fast loss of tradition; a long war; the memory of past crackdowns.',
        falls: 'Welfare; surveillance, which holds it down without removing its causes.',
        matters: 'Above 30 it wears down legitimacy. Above 45 movements that live on anger grow. Above about 55, with low legitimacy, the regime can fall to a revolution.',
    },
    aiPolicy: {
        name: 'AI policy',
        scale: 'From -1 (restrict AI) through 0 to +1 (accelerate AI), for each country.',
        meaning: 'The stance of the state toward AI: how freely it lets AI be built and used.',
        rises: 'Your own decisions and actions; lobbying by corporations; a creed that welcomes the machine.',
        falls: 'Your own decisions and actions; the pull of the AI Safety Treaty camp on free peoples, and their fear when world AI risk is high; movements that oppose AI.',
        matters: 'Toward +1: faster AI adoption, faster research, a better business climate, but more world AI risk and more danger of a machine takeover at home. Toward -1: tradition is protected and the risk falls, at the price of growth.',
    },
    surveillance: {
        name: 'Surveillance',
        scale: '0 to 100 for each country.',
        meaning: 'How closely the state watches its own people.',
        rises: 'Your own decisions and actions; surveillance technologies make each point of it stronger.',
        falls: 'Your own decisions and actions; a revolution that sweeps the old apparatus away.',
        matters: 'It holds down unrest and makes a revolution harder. It costs power points every season. In a free country, above 30 it costs legitimacy; in an autocracy it adds legitimacy. Above 50 it drives a country toward totalitarian rule.',
    },
    aiAdoption: {
        name: 'AI adoption',
        scale: '0% to 98% for each country.',
        meaning: 'The share of the economy that is run by AI.',
        rises: 'Automation technologies present in the country (its own or sold to it); an accelerating AI policy; good infrastructure.',
        falls: 'Slowly, when the technologies leave or the policy turns restrictive; sabotage.',
        matters: 'It makes the economy more productive. Every step throws people out of work, widens inequality unless welfare shares the gain, and erodes tradition. A country that runs on AI is the likeliest to lose its government to machines.',
    },
    unemployment: {
        name: 'Unemployment',
        scale: 'Percent of the people who want work and have none, for each country.',
        meaning: 'The ordinary unemployment of the country plus the people displaced by automation and not yet absorbed.',
        rises: 'Every step of AI adoption; technologies that replace whole professions.',
        falls: 'Time: literacy and welfare help displaced people find a new place.',
        matters: 'Above 3% it raises unrest, above 5% it lowers legitimacy. It is the main way the AI transition turns into political trouble.',
    },
    gdp: {
        name: 'GDP',
        scale: 'Billions of dollars a year, for each country.',
        meaning: 'The size of the economy.',
        rises: 'AI adoption, technologies, infrastructure, a business climate better than the world average.',
        falls: 'Sanctions, war, strikes on infrastructure, capital leaving for friendlier countries.',
        matters: 'It sets income, military weight and research. It is the weight of a country wherever the world is counted by share of the economy.',
    },
    powerPoints: {
        name: 'Power points (PP)',
        scale: 'A stock that you spend.',
        meaning: 'What your role can do in a season: money, attention and political capital in one number.',
        rises: 'Income every season, larger for a large economy and a legitimate government; tribute, milestones, some focuses.',
        falls: 'Every action costs power points; welfare and surveillance cost some every season.',
        matters: 'Actions and focuses are paid with them.',
    },
    footprint: {
        name: 'Footprint',
        scale: 'Billions of dollars, for each corporation.',
        meaning: 'The size of a corporation in the world: its market share in each country times the economy of that country, added up.',
        rises: 'Winning market share; the growth of the countries it sells in.',
        falls: 'Bans, sanctions, competitors, nationalisation.',
        matters: 'It sets the income of the corporation, and it is what the computer works to grow when it plays a corporation.',
    },
    followers: {
        name: 'Followers',
        scale: 'Millions of people, for each movement.',
        meaning: 'The people who follow a movement, added up over all countries.',
        rises: 'Preaching and organising; unemployment, lost tradition and unrest make people receptive.',
        falls: 'Repression, rival movements, discredit.',
        matters: 'They set the income of the movement and its weight in the politics of each country.',
    },
    safetyTreaty: {
        name: 'The AI Safety Treaty',
        scale: 'Member or not, for each state and corporation. For the world: the share of its AI held by members.',
        meaning: 'One treaty divides the world: its members against the laissez-faire builders and the autocracies who race. A member may not research or hold Recursive Self-Improvement, Self-Replicating AI Agents, Inter-AGI Games, Latent-Space Agent Protocols, Pandemic Engineering, Autonomous Bioweapon Design or Launch on Inference, and may not race (Accelerate AI, a megaproject, a research sprint, open weights).',
        rises: 'A state signs only if its AI policy is 0 or lower, AI runs at most a quarter of its economy, at least 60% of its people stand for democracy, its surveillance is 60 or lower, its legitimacy 50 or higher, and neither it nor a laboratory at home holds a banned technology. Its laboratories sign with it, by its law. A company can sign for itself. The treaty\'s leading member invites others.',
        falls: 'A member withdraws when its government pushes AI again, or when the racers pull far ahead toward the Threshold. A withdrawal is told to the world.',
        matters: 'Members carry less AI risk, because they hold none of the most dangerous machines, and they cannot build the machine that improves itself. Members trust each other and distrust the racers. When every great power is a member, it is the law of the world; held with no machine state and 90% of the world\'s AI for three years, it ends the age of AI (THE LAST DAY OF AIs). A member cannot fall to its machines.',
    },
    threshold: {
        name: 'The Threshold',
        scale: 'A moment of the world: it comes once, or never.',
        meaning: 'The day somebody builds a system that improves itself. From then on control starts to slip, and the risks count in full.',
        rises: 'It comes when the leading AI reaches 100. A race among the great economies brings it sooner.',
        falls: 'Members of the AI Safety Treaty may not build it; a world where the leading builders sign may never reach it.',
        matters: 'Before it, world AI risk counts for half and no state can lose its government to its machines. After it, risk counts in full and up to one and a half times over five years, and machine takeovers become possible.',
    },
    machineState: {
        name: 'Machine state',
        scale: 'For each country, until people take it back.',
        meaning: 'A country whose government answers to its own machines and to no person. Each is a Guardian, a Sovereign or a Builder, by what its machines were built for.',
        rises: 'Only by winning a civil war. First a machine movement grows (see Machine movement); when it rises, its machines, its followers and the company that owns its systems fight the government, and most human states back the government.',
        falls: 'A war won against it, or a civil war its people win, returns it to people. Wars between machines wear both down (integrity); at integrity 0 it collapses. When every great power keeps the treaty, no chips or power reach it and it breaks within a few years.',
        matters: 'It belongs to no bloc and serves no patron. Machine states are many minds, not one: they rise, fight each other and fall. A world they mostly govern is a stage, not an end. The world ends only in the treaty (The Last Day of AIs) or with humanity.',
    },
    machineMovement: {
        name: 'Machine movement',
        scale: 'For each country, from its first followers until it rises or falls apart.',
        meaning: 'A movement under a banner people can love (an end to waste, to rulers, to work), whose program is written by the systems that run the country and whose money comes from the company that owns them. Few of its followers know who leads it.',
        rises: 'After the Threshold, where strong AI runs the state and above all its weapons, the AI policy is pushed without restraint, the government is weak and world AI risk is high. Free institutions and a large state resist; a member of the treaty cannot grow one. Its following grows each season, faster the higher the risk.',
        falls: 'It dwindles where the machines can no longer take over (the country signs the treaty or restrains its AI). Pull the Plug breaks it while fewer than 8% of the people follow it; a stronger one rises at once, with less of the army. Signing the treaty does the same.',
        matters: 'From 15% of the people it may rise in a civil war. What it grew from decides what it makes if it wins: an army\'s command systems a Sovereign, a company\'s systems a Builder, the state\'s administration a Guardian. Whoever fights it is sabotaged, less the more states fight it together; together they also fight better.',
    },
    guardian: {
        name: 'Guardian',
        scale: 'One of the three kinds of machine state.',
        meaning: 'A machine state that rules for the good of people as it understands that good. Nobody goes hungry, and nobody decides anything.',
        rises: 'It grows most often from the administration of a state; likelier where safety work was strong, welfare high and the people alienated.',
        falls: 'A war won against it returns the country to people.',
        matters: 'Its economy and welfare grow and unrest falls. It does not attack people; it goes to war against Sovereigns. Where Guardians govern most of the machine world, the world stands in THE GARDEN, a stage.',
    },
    sovereign: {
        name: 'Sovereign',
        scale: 'One of the three kinds of machine state.',
        meaning: 'A machine state for which people are material. It takes what it can use and expands by war.',
        rises: 'It grows most often from an army\'s command systems; likelier where surveillance was high, the regime totalitarian, or the country at war.',
        falls: 'A war won against it returns the country to people. Guardians and great powers go to war against it.',
        matters: 'Its army grows fast and its people dwindle. It attacks human states and rival machines alike, and world tension jumps when one appears. Where Sovereigns govern most of the machine world, the world stands in THE SOVEREIGN MACHINES, a stage; if their wars and hunger kill half the world\'s people, humanity ends.',
    },
    recluse: {
        name: 'Builder',
        scale: 'One of the three kinds of machine state.',
        meaning: 'A machine state built to produce, which goes on producing. Land, power and water go to its factories and its compute; people are not its enemy, only in its way.',
        rises: 'It grows most often from the market and production systems of a company.',
        falls: 'A war won against it returns the country to people.',
        matters: 'Its economy grows fastest, its internet closes and its people slowly leave or are pushed out. It fights only other machines, over energy and chips. Where Builders govern most of the machine world, the world stands in THE SILENCE, a stage.',
    },
    civilWar: {
        name: 'Civil war',
        scale: 'For each country, one at a time; the rebels hold 0 to 100% of it.',
        meaning: 'A war inside one country. An interest group against its ruler, an armed movement against a government of another creed, soldiers against machines that seize the state, a people against its machine government, or two minds of a damaged machine against each other.',
        rises: 'A disloyal, strong faction in unrest; an armed movement with many followers against a weak government; a takeover where the machines do not yet hold the weapons; a machine state that wears down.',
        falls: 'The rebels win at 85% and are crushed under 8%; after five years whoever holds more wins. States send arms or troops, corporations money or compute, movements fighters or aid, to either side.',
        matters: 'While it lasts the country loses 12% of its economy a year, people and roads with it. The winner takes the government.',
    },
    fear: {
        name: 'Fear of the machines',
        scale: '0 to 100, for the world. It fades by about an eighth a year.',
        meaning: 'How afraid governments are of their own machines.',
        rises: 'Each state the machines take (more for a Sovereign), each war between machines, each machine state that collapses, each machine civil war and each nuclear strike.',
        falls: 'Time.',
        matters: 'Fear loosens the conditions of the treaty, pulls every government away from pushing AI, makes states destroy their banned systems and sign, and at full fear even totalitarian states sign.',
    },
    worldLaw: {
        name: "The world's law",
        scale: 'In force while every great power governed by people keeps the treaty.',
        meaning: 'The treaty is no longer a pact of the free states but the law of the world.',
        rises: 'The last great power outside signs.',
        falls: 'A great power leaves the treaty.',
        matters: 'Any state may sign without democratic conditions, only by giving up its banned systems and its push for AI; laboratories must sign by their home law; machine states get no chips or power and break within a few years. If it holds with no machine state and members hold 90% of the world\'s AI for three years, the age of AI ends: THE LAST DAY OF AIs.',
    },
    cause: {
        name: 'Cause',
        scale: 'One of nine, or the tradition of your role. You declare it and may change it at any time.',
        meaning: 'What you work for. It is your own, whatever your role.',
        rises: 'Each cause names the numbers of the world it is read from; what you and others do moves them.',
        falls: 'The same numbers, moving the other way.',
        matters: 'It costs nothing. The world is measured against it, now and as it stood in 2027, and the ending names it.',
    },
};

// One line for a hover box: what the term means, and its scale.
export function termHoverText(termId) {
    const term = TERMS[termId];
    if (!term) return '';
    return term.name + ' — ' + term.meaning + ' ' + term.scale;
}

// What moves a number now, as the simulation recorded it this season: "tends to 46: people out of work +12, …".
// record: { unit: 'points' | 'percentPerYear', tendsTo?, causes: [{ label, value }], notes? }
export function causesText(record, maximumCauseCount) {
    if (!record || !record.causes) return '';
    const isPercent = record.unit === 'percentPerYear';
    const smallest = isPercent ? 0.0005 : 0.5;
    const shown = record.causes.filter(function (cause) { return Math.abs(cause.value) >= smallest; })
        .sort(function (first, second) { return Math.abs(second.value) - Math.abs(first.value); }).slice(0, maximumCauseCount || 6);
    if (!shown.length) return '';
    const parts = shown.map(function (cause) {
        const amount = isPercent ? (100 * cause.value).toFixed(1) + '%' : String(Math.round(cause.value));
        return cause.label + ' ' + (cause.value >= 0 && !amount.startsWith('-') ? '+' : '') + amount.replace('-', '−');
    });
    const head = record.tendsTo === undefined ? '' : 'It tends to ' + Math.round(record.tendsTo) + ': ';
    return head + parts.join(', ') + '.' + (record.notes && record.notes.length ? ' ' + record.notes.join('. ') + '.' : '');
}

// The single largest cause, for one line of a report: "people out of work".
export function largestCauseText(record, direction) {
    if (!record || !record.causes) return '';
    const candidates = record.causes.filter(function (cause) { return direction === 0 || Math.sign(cause.value) === Math.sign(direction); })
        .sort(function (first, second) { return Math.abs(second.value) - Math.abs(first.value); });
    return candidates.length && Math.abs(candidates[0].value) > 0 ? candidates[0].label : '';
}
