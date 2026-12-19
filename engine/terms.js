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
        falls: 'Safety research (the best safety work anywhere protects everyone in part); AI safety treaties; states that restrict AI. Before the Threshold the machines still answer to people, and the danger counts for half.',
        matters: 'Before the Threshold no state can be taken over. After it, world AI risk is what mainly decides how soon the machines of a country take over its government: at 20 the chance is ordinary, at 60 it is three times that.',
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
        name: 'Leading capability',
        scale: '0 to 100, for the most capable actor in the world. It never falls.',
        meaning: 'How capable the best AI in the world is. Capability belongs to whoever built it: every state and corporation has its own, and a country has the AI that is at work there — its own, a corporation\'s, its patron\'s, or what has been published.',
        rises: 'Frontier technologies researched by the leader. A race among the great economies speeds the frontier; treaties and a war in the chip strait slow it.',
        falls: 'Nothing. What has been invented stays invented.',
        matters: 'At 100 somebody has built a system that improves itself: the Threshold. From then on AI starts to slip out of control, and states can be taken over by their machines.',
    },
    capabilityPresent: {
        name: 'AI capability present',
        scale: '0 to 100, for each country.',
        meaning: 'How capable the AI at work in a country is, whoever built it: its own, that of a corporation with a market there, what its patron or bloc leader exports, or published weights.',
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
        falls: 'Being large; closing the internet; self-sufficiency, which removes four fifths of it over 12 years.',
        matters: 'A country that uses less AI than the world loses trade income in proportion to it, up to six tenths of that income; one that uses more gains. Going self-sufficient costs half of it in efficiency at first, a tenth for good.',
    },
    alienation: {
        name: 'Alienation',
        scale: '0 to 100, for each country. Lower is better.',
        meaning: 'How many people are no longer needed for anything, in a country that its machines run.',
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
        matters: 'A fast fall brings unrest: people who lose their bearings take to the streets. Below 40, religious movements recruit faster. Churches and traditional states count it in their objectives. It does not change the economy.',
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
        falls: 'Your own decisions and actions; AI safety treaties; movements that oppose AI.',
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
        matters: 'It sets the income of the corporation and is what most corporate objectives count.',
    },
    followers: {
        name: 'Followers',
        scale: 'Millions of people, for each movement.',
        meaning: 'The people who follow a movement, added up over all countries.',
        rises: 'Preaching and organising; unemployment, lost tradition and unrest make people receptive.',
        falls: 'Repression, rival movements, discredit.',
        matters: 'They set the income of the movement and its weight in the politics of each country.',
    },
};

// One line for a hover box: the meaning, the scale and what it does.
export function termHoverText(termId) {
    const term = TERMS[termId];
    if (!term) return '';
    return term.name + ' — ' + term.meaning + ' ' + term.scale + ' ' + term.matters;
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
