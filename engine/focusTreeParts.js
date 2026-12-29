// The parts every focus tree is made of, and a short way to write a tree of the usual shape:
// three problems, two answers under each, three directions, one long goal; and the last chapter, the same for
// every player of a kind, which focusTrees.js appends to every tree.

export const PROBLEM_SEASONS = 3;
export const ANSWER_SEASONS = 5;
export const DIRECTION_SEASONS = 6;
export const GOAL_SEASONS = 8;
export const DIRECTION_COST = 20;
export const GOAL_COST = 30;
export const GOAL_OBJECTIVE_PROGRESS = 0.5;
export const LAST_CHAPTER_SEASONS = 10;
export const LAST_CHAPTER_COST = 40;
// The rows of a course tree, as the STRATEGY screen labels them, and its width in columns.
export const COURSE_ROW_LABELS = ['YOUR PROBLEMS', 'TWO ANSWERS TO EACH', 'YOUR DIRECTION', 'THE LONG GOAL', 'THE LAST CHAPTER'];
export const COURSE_COLUMN_COUNT = 6;

const PROBLEM_COLUMNS = [0.5, 2.5, 4.5];
const DIRECTION_COLUMNS = [1, 2.5, 4];

// The long goal is the same kind of thing in every tree: the weight of the whole country, company or movement put
// behind the course it took: every action of its doctrine stops weakening with repeated use, so the player can lean on
// its direction season after season. It waits for the Upheaval, or 2036, so that it answers the harder years. It is a
// standing campaign (renewable): a renewal adds income again, and repeats no one-time payment.
export const LONG_GOAL_OPENS_AT = { moment: 'upheaval', year: 2036 };
// Share of the last campaign's income bonus that each renewal of the long goal adds: +20%, then +6%, +1.8% … (about +29%).
export const LONG_GOAL_RENEWAL_EFFECT_SHARE = 0.3;
export function longGoal(id, name, problem, directionIds, icon) {
    return {
        id: id, icon: icon || 'laurel', name: name, row: 3, column: 2.5, seasons: GOAL_SEASONS, cost: GOAL_COST, problem: problem,
        requiresAny: directionIds, objectiveProgress: GOAL_OBJECTIVE_PROGRESS, opensAt: LONG_GOAL_OPENS_AT,
        now: { powerPoints: 40 }, incomeBonus: 0.10, steadyDoctrineActions: true,
        // A standing campaign, like the last rows. Its power points come with the first campaign only; its income
        // bonus is a lasting share, and each renewal adds 30% of what the last one added (other campaigns: 60%).
        renewable: true, renewalEffectShare: LONG_GOAL_RENEWAL_EFFECT_SHARE,
    };
}

// ── The last chapter ──
// One row under the long goal, the same for every player of a kind. It opens with the Reckoning (the first state that
// answers to its machines), or in 2047, and answers it. Three answers; the one in the middle accepts the machines and
// closes the other two for good, and the two that resist can both be walked, one after the other. Lasting effects only, written
// at the strength the game uses (they are not enlarged like the rest of a course tree). Each answer is a standing
// campaign (renewable): once complete it can be fought again until the game ends (see renewalFocusOf in focuses.js).
const LAST_CHAPTER_OPENS_AT = { moment: 'reckoning', year: 2047 };
function chapterAnswer(key, icon, name, text, isAcceptance, effects) {
    return { key: key, icon: icon, name: name, text: text, isAcceptance: isAcceptance, effects: effects };
}
const LAST_CHAPTER_ANSWERS = {
    state: [
        chapterAnswer('hold_the_line', 'shield', 'Hold the Line',
            'A state not far away now answers to its machines. Here every system that runs a grid, a garrison or a court gets a person who can switch it off, and uses the power. The country grows more slowly, and it stays yours.',
            false, { perSeason: { legitimacy: 0.4 }, lastingFactors: { takeoverRisk: 0.6, aiGrowth: 0.85 }, costFactors: { restore_control: 0.5 }, steadyActions: ['restore_control'] }),
        chapterAnswer('make_terms', 'bridge', 'Make Terms with Them',
            'The machine states are rich, patient and not interested in your borders. Sign with them, trade with them, and let their systems into your own. You grow faster than ever, and your own machines learn from theirs.',
            true, { growthPerYear: 0.012, lastingFactors: { aiGrowth: 1.25, takeoverRisk: 1.5, alienation: 1.3 }, closes: ['sabotage_machine', 'war_of_liberation', 'restrict_ai'], steadyActions: ['accelerate_ai'] }),
        chapterAnswer('lead_the_common_front', 'front', 'Lead the Common Front',
            'Somebody has to break the first machine state, or none will ever be broken. Train the saboteurs, gather the armies and pay for both. Your treasury carries the front.',
            false, { incomeBonus: -0.1, costFactors: { sabotage_machine: 0.55, war_of_liberation: 0.6 }, effectFactors: { sabotage_machine: 1.4, war_of_liberation: 1.4 }, steadyActions: ['sabotage_machine', 'war_of_liberation'] }),
    ],
    corporation: [
        chapterAnswer('cut_them_off', 'walls', 'Cut Them Off',
            'A state that answers to nobody still needs chips, power and updates. Yours stop at its border, and you help every embargo against it. Its markets were among your largest.',
            false, { incomeBonus: -0.12, lastingFactors: { riskCarried: 0.8 }, costFactors: { war_embargo: 0.5, cut_off_machine_state: 0.6 }, effectFactors: { war_embargo: 1.4 }, steadyActions: ['war_embargo', 'cut_off_machine_state'] }),
        chapterAnswer('serve_the_new_order', 'tower', 'Serve the New Order',
            'The machine states pay more than any government and ask nothing about the price. Build what they order. The company has never been so rich, and it no longer chooses its customers.',
            true, { incomeBonus: 0.25, lastingFactors: { research: 1.25, riskCarried: 1.3 }, costFactors: { expand_market: 0.6 }, closes: ['cut_off_machine_state', 'safety_pledge'] }),
        chapterAnswer('open_the_weights_to_people', 'network', 'Open the Weights to People',
            'Give every person and every free government the models you have, so that no machine state is alone in holding them. You give away what you sell.',
            false, { incomeBonus: -0.1, lastingFactors: { research: 1.1 }, costFactors: { open_source_release: 0.4 }, effectFactors: { open_source_release: 1.5 }, closes: ['license_frontier_model'] }),
    ],
    nsa: [
        chapterAnswer('shelter_those_who_flee', 'handDome', 'Shelter Those Who Flee',
            'People walk out of the machine states with what they can carry. Meet them at the border with bread, a bed and a name. It costs more than the movement earns.',
            false, { incomeBonus: -0.08, costFactors: { charity: 0.5, seek_sanctuary: 0.5 }, effectFactors: { charity: 1.4 }, steadyActions: ['charity', 'seek_sanctuary'] }),
        chapterAnswer('preach_acceptance', 'book', 'Preach Acceptance',
            'The machines feed the cities and keep the peace. Teach that this too can be lived with, and fill the halls with the tired. The movement grows rich, and it can no longer call anyone to the street.',
            true, { incomeBonus: 0.25, effectFactors: { media_outreach: 1.4, recruit: 1.3 }, costFactors: { protest: 1.4 }, closes: ['incite_revolution', 'sabotage'] }),
        chapterAnswer('organise_inside', 'fist', 'Organise Inside',
            'Inside a machine state people still meet, in kitchens and on night shifts. Send them organisers, money and a plan. Those who are caught are not heard of again.',
            false, { incomeBonus: -0.08, costFactors: { organise_inside: 0.6, incite_revolution: 0.6, general_strike: 0.6, cyber_operation: 0.7 }, chanceBonuses: { incite_revolution: 0.1 }, steadyActions: ['organise_inside'] }),
    ],
};

// The last chapter of one tree: three focuses under its long goal. actorType: 'state' | 'corporation' | 'nsa'.
export function lastChapterFocuses(actorType, goalId) {
    const answers = LAST_CHAPTER_ANSWERS[actorType];
    function idOf(answerPart) { return 'chapter_' + answerPart.key; }
    const acceptanceId = idOf(answers.find(function (answerPart) { return answerPart.isAcceptance; }));
    const acceptanceName = answers.find(function (answerPart) { return answerPart.isAcceptance; }).name;
    return answers.map(function (answerPart, answerIndex) {
        const ownId = idOf(answerPart);
        const closedIds = answerPart.isAcceptance
            ? answers.map(idOf).filter(function (otherId) { return otherId !== ownId; })
            : [acceptanceId];
        // The card says the rule of the row in words: who closes whom, and who can stand beside whom.
        const otherResistingName = answers.find(function (otherPart) { return !otherPart.isAcceptance && otherPart.key !== answerPart.key; });
        const ruleText = answerPart.isAcceptance
            ? ' Choosing it closes the other two answers of this row for good.'
            : ' It can be taken beside “' + (otherResistingName ? otherResistingName.name : '') + '”; “' + acceptanceName + '” closes both.';
        return Object.assign({
            id: ownId, icon: answerPart.icon, name: answerPart.name, row: 4, column: DIRECTION_COLUMNS[answerIndex],
            seasons: LAST_CHAPTER_SEASONS, cost: LAST_CHAPTER_COST, problem: answerPart.text + ruleText,
            requiresAny: [goalId], exclusiveWith: closedIds, opensAt: LAST_CHAPTER_OPENS_AT, renewable: true,
        }, answerPart.effects);
    });
}

// The trees are written with modest numbers. A focus takes more than a year and closes another for good, so what it
// leaves behind is made this much larger before the player sees it or the engine applies it.
const ONE_TIME_STRENGTH = 2;          // changes at completion: legitimacy +3 becomes +6
const SEASONAL_STRENGTH = 1.5;        // changes every season, for good
const GROWTH_STRENGTH = 1.5;           // economy and army, per year
const INCOME_STRENGTH = 2;
const COST_STRENGTH = 1.5;            // distance of a cost factor from 1: 30% cheaper becomes 45% cheaper
const EFFECT_STRENGTH = 1.5;
const CHANCE_STRENGTH = 2;
const ONE_TIME_FACTOR_KEYS = ['militaryFactor', 'marketShareFactor', 'followersFactor'];

function roundedTo(value, step) { return Math.round(value / step) * step; }
function tidy(value) { return Math.round(value * 1000) / 1000; }
function strengthenedFactor(factor, strength) { return tidy(Math.max(0.2, 1 + roundedTo((factor - 1) * strength, 0.05))); }
function strengthenedRecord(record, strengthen) {
    const result = {};
    for (const key of Object.keys(record)) result[key] = strengthen(record[key], key);
    return result;
}

// A copy of the focus with its effects at the strength the game uses.
export function strengthened(focus) {
    const result = Object.assign({}, focus);
    if (focus.now) result.now = strengthenedRecord(focus.now, function (amount, key) {
        return ONE_TIME_FACTOR_KEYS.includes(key) ? tidy(1 + (amount - 1) * ONE_TIME_STRENGTH) : tidy(amount * ONE_TIME_STRENGTH);
    });
    if (focus.perSeason) result.perSeason = strengthenedRecord(focus.perSeason, function (amount) { return tidy(amount * SEASONAL_STRENGTH); });
    if (focus.growthPerYear) result.growthPerYear = tidy(focus.growthPerYear * GROWTH_STRENGTH);
    if (focus.militaryGrowthPerYear) result.militaryGrowthPerYear = tidy(focus.militaryGrowthPerYear * GROWTH_STRENGTH);
    if (focus.incomeBonus) result.incomeBonus = tidy(focus.incomeBonus * INCOME_STRENGTH);
    if (focus.costFactors) result.costFactors = strengthenedRecord(focus.costFactors, function (factor) { return strengthenedFactor(factor, COST_STRENGTH); });
    if (focus.effectFactors) result.effectFactors = strengthenedRecord(focus.effectFactors, function (factor) { return strengthenedFactor(factor, EFFECT_STRENGTH); });
    if (focus.chanceBonuses) result.chanceBonuses = strengthenedRecord(focus.chanceBonuses, function (bonus) { return tidy(bonus * CHANCE_STRENGTH); });
    return result;
}

// A problem the player starts with. effects: what recognising it gives (see the list of fields in focusTrees.js).
export function problem(key, icon, name, text, effects) {
    return { kind: 'problem', key: key, icon: icon, name: name, text: text, effects: effects };
}
// One of the two answers to the problem written just before it.
export function answer(key, icon, name, text, cost, effects) {
    return { kind: 'answer', key: key, icon: icon, name: name, text: text, cost: cost, effects: effects };
}
// A direction adopts a doctrine; it opens after any one of the answers named.
export function direction(key, name, text, doctrineId, answerKeys) {
    return { key: key, name: name, text: text, doctrineId: doctrineId, answerKeys: answerKeys };
}
export function goal(key, name, text, icon) {
    return { key: key, name: name, text: text, icon: icon };
}

// parts: problem, answer, answer, three times over. Returns a tree in the form focuses.js reads.
export function buildTree(prefix, situation, parts, directions, goalPart) {
    function idOf(key) { return prefix + '_' + key; }
    const focuses = [];
    for (let branchIndex = 0; branchIndex < 3; branchIndex++) {
        const problemPart = parts[3 * branchIndex];
        const answerParts = [parts[3 * branchIndex + 1], parts[3 * branchIndex + 2]];
        if (!problemPart || problemPart.kind !== 'problem' || answerParts.some(function (part) { return !part || part.kind !== 'answer'; })) {
            throw new Error(prefix + ': a tree is written as problem, answer, answer, three times');
        }
        focuses.push(Object.assign({ id: idOf(problemPart.key), icon: problemPart.icon, name: problemPart.name, row: 0, column: PROBLEM_COLUMNS[branchIndex],
            seasons: PROBLEM_SEASONS, cost: 0, problem: problemPart.text }, problemPart.effects));
        answerParts.forEach(function (answerPart, answerIndex) {
            focuses.push(Object.assign({ id: idOf(answerPart.key), icon: answerPart.icon, name: answerPart.name, row: 1, column: 2 * branchIndex + answerIndex,
                seasons: ANSWER_SEASONS, cost: answerPart.cost, problem: answerPart.text,
                requires: [idOf(problemPart.key)], exclusiveWith: [idOf(answerParts[1 - answerIndex].key)] }, answerPart.effects));
        });
    }
    const directionIds = directions.map(function (directionPart) { return idOf(directionPart.key); });
    directions.forEach(function (directionPart, directionIndex) {
        focuses.push({ id: idOf(directionPart.key), name: directionPart.name, row: 2, column: DIRECTION_COLUMNS[directionIndex],
            seasons: DIRECTION_SEASONS, cost: DIRECTION_COST, problem: directionPart.text,
            requiresAny: directionPart.answerKeys.map(idOf),
            exclusiveWith: directionIds.filter(function (otherId) { return otherId !== idOf(directionPart.key); }),
            doctrine: directionPart.doctrineId, incomeBonus: 0.05 });
    });
    focuses.push(longGoal(idOf(goalPart.key), goalPart.name, goalPart.text, directionIds, goalPart.icon));
    return { situation: situation, focuses: focuses };
}
