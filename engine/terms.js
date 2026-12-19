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
        rises: 'Risky technologies in the hands of the ten most reckless actors; every war (a world war most of all); leaked model weights; states that accelerate AI.',
        falls: 'Safety research (the best safety work anywhere protects everyone in part); AI safety treaties; states that restrict AI.',
        matters: 'From 30 upward, once AGI progress has passed 70%, the machines of a country can take over its government. The higher the risk, the likelier. Several objectives need it under a ceiling.',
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
        name: 'AGI progress',
        scale: '0% to 100%, one number for the whole world. It never falls.',
        meaning: 'How far the most capable actor in the world has come on the road to an AI that improves itself.',
        rises: 'Frontier technologies researched by anyone: the leader sets the number for everyone.',
        falls: 'Nothing. What has been invented stays invented.',
        matters: 'At 55% the age of autonomous weapons begins. From 70% machines can take over states (if world AI risk is 30 or more). At 100% the world stands at the Threshold and must decide what to do with it.',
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
