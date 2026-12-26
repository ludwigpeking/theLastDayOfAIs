// The parts every focus tree is made of, and a short way to write a tree of the usual shape:
// three problems, two answers under each, three directions, one long goal.

export const PROBLEM_SEASONS = 3;
export const ANSWER_SEASONS = 5;
export const DIRECTION_SEASONS = 6;
export const GOAL_SEASONS = 8;
export const DIRECTION_COST = 20;
export const GOAL_COST = 30;
export const GOAL_OBJECTIVE_PROGRESS = 0.5;

const PROBLEM_COLUMNS = [0.5, 2.5, 4.5];
const DIRECTION_COLUMNS = [1, 2.5, 4];

// The long goal is the same kind of thing in every tree: a reward for being half way, down whichever course was taken.
export function longGoal(id, name, problem, directionIds, icon) {
    return {
        id: id, icon: icon || 'laurel', name: name, row: 3, column: 2.5, seasons: GOAL_SEASONS, cost: GOAL_COST, problem: problem,
        requiresAny: directionIds, objectiveProgress: GOAL_OBJECTIVE_PROGRESS,
        now: { powerPoints: 80 }, incomeBonus: 0.10,
    };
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
