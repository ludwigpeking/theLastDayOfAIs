// The AI Safety Treaty: who may sign it, who signs, who leaves, and the pull of the treaty camp on the free peoples.
// Membership itself, the banned technologies and the world measure are in capability.js. Pure rules; no DOM.
//
// The treaty divides the world. On one side the states whose people want the machine held back: mostly democracies
// that have not let AI run their economies. On the other the laissez-faire builders and the autocracies, who race.
// Signing is hard: a government must already hold AI back, its people must stand for it, and AI must not yet run
// much of its economy. A state that signs binds the laboratories at home by its law. A member may not research,
// adopt or hold a banned technology, and may not race (Accelerate AI, a megaproject, a sprint, open weights);
// to do either it must first withdraw, and a withdrawal is news.
import { listCountries, listActors, getActor, actorTypeOf, addLogEntry, displayName, clamp, seasonalChance, seasonalAmount, seasonalFactor, fearOf } from './world.js';
import { nextRandom } from './random.js';
import {
    TREATY_NAME, isTreatyMember, treatyMembersOf, addTreatyMember, removeTreatyMember, bannedTechsHeldBy, isTreatyBannedTech, capabilityOf, mostCapableActorIdsOf,
} from './capability.js';
import { TECH_BY_ID } from './techMechanics.js';
import { provokeMachineRising } from './machines.js';

// ── Who may sign ──
// A state may sign only if every one of these holds.
export const TREATY_MOST_AI_POLICY = 0;                   // its government does not push AI at all
export const TREATY_MOST_AI_ADOPTION = 0.25;              // AI runs at most a quarter of its economy
export const TREATY_LEAST_DEMOCRATIC_SUPPORT = 0.6;       // at least this share of its people stand for democracy
export const TREATY_LEAST_DEMOCRATIC_SUPPORT_WITH_CHECKS = 0.5;  // the same, for a state that holds a checkable treaty (intl_treaty)
export const TREATY_LEAST_LEGITIMACY = 50;                // a government its people believe can keep its word
export const TREATY_MOST_SURVEILLANCE = 60;               // a state that watches its people this closely will not open its laboratories
const CHECKABLE_TREATY_TECH = 'intl_treaty';

function percentText(fraction) { return Math.round(100 * fraction) + '%'; }
function policyText(value) { return (value >= 0 ? '+' : '−') + Math.abs(value).toFixed(2); }

// ── Fear ──
// The world's fear of its machines (world.js) loosens the conditions: at full fear AI may already run all of a signer's
// economy, a quarter less of its people need stand for democracy than the treaty asks, and it may watch them 40
// points more closely. Banned technologies still keep a state out; under great fear states destroy them to sign.
const FEAR_KEPT_PER_YEAR = 0.88;
const FEAR_ADOPTION_ALLOWANCE = 0.75;
const FEAR_DEMOCRATIC_SUPPORT_RELIEF = 0.25;
const FEAR_SURVEILLANCE_ALLOWANCE = 40;
const FEAR_OF_DISMANTLING = 40;                 // from this fear on, a state outside may destroy its banned systems to sign ...
const DISMANTLING_CHANCE_PER_YEAR_AT_FULL_FEAR = 0.25;   // ... with this chance a year at full fear (in proportion below)
const FEAR_JOIN_FACTOR = 2;                     // join chances ×(1 + this × fear/100)
const TOTALITARIAN_JOIN_CHANCE_AT_FULL_FEAR = 0.15;
const FEAR_PULL_ON_ANY_AI_POLICY_PER_YEAR = 0.1;  // at full fear, on every state outside, whatever its creed

export function treatyLimitsOf(world) {
    const fearShare = fearOf(world) / 100;
    return {
        mostAdoption: Math.min(1, TREATY_MOST_AI_ADOPTION + FEAR_ADOPTION_ALLOWANCE * fearShare),
        democraticSupportRelief: FEAR_DEMOCRATIC_SUPPORT_RELIEF * fearShare,
        mostSurveillance: TREATY_MOST_SURVEILLANCE + FEAR_SURVEILLANCE_ALLOWANCE * fearShare,
    };
}

// The world's law: once every great power governed by people keeps the treaty, it is no longer a pact of the free
// states but the law of the world. What is outside can only sign or be cut off: a state needs no democratic support,
// open laboratories or legitimacy to sign, only to give up its banned systems, its push for AI and the AI beyond the
// treaty's limit (signInFright); each year it destroys its banned systems and signs with these chances, and a laboratory whose home state is a member must sign
// by its law. The machine states are cut off (machines.js).
const WORLD_LAW_DISMANTLING_CHANCE_PER_YEAR = 0.5;
const WORLD_LAW_JOIN_CHANCE_PER_YEAR = 0.6;
const WORLD_LAW_PULL_ON_AI_POLICY_PER_YEAR = 0.3;
const WORLD_LAW_WITHDRAWAL_FACTOR = 0.15;          // leaving the world's law means being cut off
export function isWorldLaw(world) {
    const humanGreatPowers = listCountries(world).filter(function (country) { return country.type === 'major' && !country.machineRule; });
    return humanGreatPowers.length > 0 && humanGreatPowers.every(function (country) { return isTreatyMember(world, country.id); });
}
// Whether the world's law binds a state that is still outside. A lesser state: while the world's law holds. A great
// power: when every other great power governed by people keeps the treaty and the world is frightened (fear
// FEAR_OF_DISMANTLING or more), the last one outside faces the whole world and may sign on the world's terms.
export function isWorldLawFor(world, stateId) {
    const state = world.countries[stateId];
    if (!state || state.type !== 'major') return isWorldLaw(world);
    if (fearOf(world) < FEAR_OF_DISMANTLING) return false;
    const otherHumanGreatPowers = listCountries(world).filter(function (country) { return country.type === 'major' && !country.machineRule && country.id !== stateId; });
    return otherHumanGreatPowers.length > 0 && otherHumanGreatPowers.every(function (country) { return isTreatyMember(world, country.id); });
}

function democraticSupportNeededBy(world, country) {
    const base = (country.techs || []).includes(CHECKABLE_TREATY_TECH) ? TREATY_LEAST_DEMOCRATIC_SUPPORT_WITH_CHECKS : TREATY_LEAST_DEMOCRATIC_SUPPORT;
    return Math.max(0, base - treatyLimitsOf(world).democraticSupportRelief);
}

// A state destroys the banned systems it and its laboratories at home hold, so that it may sign.
export function dismantleBannedSystems(world, stateId, occasionText) {
    const state = world.countries[stateId];
    const holders = [state].concat(homeLaboratoriesOf(world, stateId)).filter(function (holder) { return bannedTechsHeldBy(holder).length; });
    if (!holders.length) return false;
    for (const holder of holders) {
        holder.techs = holder.techs.filter(function (techId) { return !isTreatyBannedTech(techId); });
        if (holder.research && holder.research.techId && isTreatyBannedTech(holder.research.techId)) holder.research = { techId: null, progress: 0 };
    }
    addLogEntry(world, {
        kind: 'diplomacy', actorId: stateId, targetId: 'world', importance: 3,
        text: 'DISMANTLED: ' + displayName(world, stateId) + ' destroys the systems ' + TREATY_NAME + ' bans' + (holders.length > 1 || holders[0] !== state ? ', in its own laboratories and in ' + holders.filter(function (holder) { return holder !== state; }).map(function (holder) { return displayName(world, holder.id); }).join(', ') : '')
            + (occasionText ? ' (' + occasionText + ')' : ''),
    });
    return true;
}

// The laboratories at home in a state: the corporations whose home it is.
export function homeLaboratoriesOf(world, stateId) {
    return Object.values(world.corporations).filter(function (corporation) { return corporation.home === stateId; });
}

// What a banned technology held by an actor keeps it out, as a phrase: "Google holds Self-Replicating AI Agents".
function bannedHoldingText(world, actor, isOwn) {
    const bannedIds = bannedTechsHeldBy(actor);
    if (!bannedIds.length) return null;
    const techNames = bannedIds.map(function (techId) { return TECH_BY_ID[techId] ? TECH_BY_ID[techId].name : techId; }).join(', ');
    return (isOwn ? 'you hold ' : displayName(world, actor.id) + ', a laboratory at home, holds ') + techNames + ', which the treaty bans';
}

// The first condition an actor does not meet to sign, as a phrase for the player; null when it may sign.
export function treatySigningBlockerOf(world, actorId) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    if (!actor) return 'unknown actor';
    if (isTreatyMember(world, actorId)) return 'you are already a member';
    if (actorType === 'nsa') return 'only states and companies sign the treaty';
    const ownHolding = bannedHoldingText(world, actor, true);
    if (ownHolding) return ownHolding;
    if (actorType === 'corporation') return null;
    if (actor.machineRule) return 'a state under machine rule signs nothing';
    for (const laboratory of homeLaboratoriesOf(world, actorId)) {
        const laboratoryHolding = bannedHoldingText(world, laboratory, false);
        if (laboratoryHolding) return laboratoryHolding;
    }
    if (actor.aiPolicy > TREATY_MOST_AI_POLICY) return 'your AI policy must be ' + policyText(TREATY_MOST_AI_POLICY) + ' or lower (now ' + policyText(actor.aiPolicy) + '): restrict AI first';
    const limits = treatyLimitsOf(world);
    if (actor.aiAdoption > limits.mostAdoption) return 'AI already runs ' + percentText(actor.aiAdoption) + ' of your economy; a signer may let it run at most ' + percentText(limits.mostAdoption);
    // Under the world's law only the banned systems, the push for AI and the AI at work keep a state out.
    if (isWorldLawFor(world, actorId)) return null;
    const supportNeeded = democraticSupportNeededBy(world, actor);
    if (actor.politics.democracy < supportNeeded) return 'only ' + percentText(actor.politics.democracy) + ' of your people stand for democracy; the treaty needs ' + percentText(supportNeeded) + ' behind it';
    if (actor.surveillance > limits.mostSurveillance) return 'your surveillance is ' + Math.round(actor.surveillance) + '; a state that watches its people beyond ' + Math.round(limits.mostSurveillance) + ' will not open its laboratories';
    if (actor.legitimacy < TREATY_LEAST_LEGITIMACY) return 'your legitimacy is ' + Math.round(actor.legitimacy) + '; the treaty needs a government of at least ' + TREATY_LEAST_LEGITIMACY + ' to keep its word';
    return null;
}

// At the Threshold a government may sign in the fright of the moment: it sets its AI policy to TREATY_MOST_AI_POLICY at most as it
// signs, and AI already at work in its economy does not keep it out. Everything else still holds. Null when it may sign.
export function treatyPauseSigningBlockerOf(world, actorId) {
    const actor = getActor(world, actorId);
    if (!actor || !world.countries[actorId]) return treatySigningBlockerOf(world, actorId);
    const policyBefore = actor.aiPolicy;
    const adoptionBefore = actor.aiAdoption;
    actor.aiPolicy = Math.min(actor.aiPolicy, TREATY_MOST_AI_POLICY);
    actor.aiAdoption = Math.min(actor.aiAdoption, treatyLimitsOf(world).mostAdoption);
    const blocker = treatySigningBlockerOf(world, actorId);
    actor.aiPolicy = policyBefore;
    actor.aiAdoption = adoptionBefore;
    return blocker;
}

// A state signs in fright: its AI policy falls to the treaty's limit, and the AI beyond the treaty's limit is
// switched off, which costs it that share of its economy, halved (what AI ran, people now do, worse).
function signInFright(world, country, occasionText) {
    const mostAdoption = treatyLimitsOf(world).mostAdoption;
    const adoptionSwitchedOff = Math.max(0, country.aiAdoption - mostAdoption);
    country.aiPolicy = Math.min(country.aiPolicy, TREATY_MOST_AI_POLICY);
    country.aiAdoption = Math.min(country.aiAdoption, mostAdoption);
    if (adoptionSwitchedOff > 0) country.gdp *= 1 - adoptionSwitchedOff / 2;
    joinTreaty(world, country.id, (occasionText || 'in fear of the machines') + (adoptionSwitchedOff > 0 ? '; it switches off ' + percentText(adoptionSwitchedOff) + ' of the AI that ran its economy' : ''));
}

// A people that has taken its country back from its machines destroys what held it: the banned systems, its own and
// its laboratories' at home. In a frightened world (fear FEAR_OF_DISMANTLING or more) or under the world's law, it
// then signs the treaty if it can. Not for the player, who decides.
export function settleAfterLiberation(world, countryId) {
    const country = world.countries[countryId];
    if (!country || country.machineRule) return;
    const holders = [country].concat(homeLaboratoriesOf(world, countryId));
    for (const holder of holders) holder.techs = holder.techs.filter(function (techId) { return !isTreatyBannedTech(techId); });
    if (world.player && world.player.id === countryId) return;
    if (isTreatyMember(world, countryId) || (fearOf(world) < FEAR_OF_DISMANTLING && !isWorldLawFor(world, countryId))) return;
    if (!treatyPauseSigningBlockerOf(world, countryId)) signInFright(world, country);
}

// All the conditions for a state, each with whether it holds now: [{ text, isMet }]. For the player's interface.
export function treatyConditionsOf(world, stateId) {
    const country = world.countries[stateId];
    if (!country) return [];
    const laboratoriesHolding = homeLaboratoriesOf(world, stateId).filter(function (laboratory) { return bannedTechsHeldBy(laboratory).length; });
    const supportNeeded = democraticSupportNeededBy(world, country);
    const limits = treatyLimitsOf(world);
    const conditions = [
        { text: 'No banned technology held, by you or a laboratory at home', isMet: !bannedTechsHeldBy(country).length && !laboratoriesHolding.length },
        { text: 'AI policy ' + policyText(TREATY_MOST_AI_POLICY) + ' or lower (now ' + policyText(country.aiPolicy) + ')', isMet: country.aiPolicy <= TREATY_MOST_AI_POLICY },
        { text: 'AI runs at most ' + percentText(limits.mostAdoption) + ' of the economy (now ' + percentText(country.aiAdoption) + ')', isMet: country.aiAdoption <= limits.mostAdoption },
        { text: 'At least ' + percentText(supportNeeded) + ' of the people stand for democracy (now ' + percentText(country.politics.democracy) + ')', isMet: country.politics.democracy >= supportNeeded },
        { text: 'Surveillance ' + Math.round(limits.mostSurveillance) + ' or lower (now ' + Math.round(country.surveillance) + ')', isMet: country.surveillance <= limits.mostSurveillance },
        { text: 'Legitimacy ' + TREATY_LEAST_LEGITIMACY + ' or higher (now ' + Math.round(country.legitimacy) + ')', isMet: country.legitimacy >= TREATY_LEAST_LEGITIMACY },
    ];
    // Under the world's law the last three no longer apply.
    return isWorldLawFor(world, stateId) ? conditions.slice(0, 3) : conditions;
}

// Why an actor may not withdraw, or null: a laboratory is bound by its home state's law, not by its own signature.
export function treatyWithdrawalBlockerOf(world, actorId) {
    const membership = treatyMembersOf(world)[actorId];
    if (!membership) return 'you are not a member';
    if (membership.boundById && membership.boundById !== actorId) return 'you are bound by the law of ' + displayName(world, membership.boundById) + ', not by your own signature';
    return null;
}

function isLoudActor(world, actorId) {
    const actor = getActor(world, actorId);
    if (world.countries[actorId] && actor.type === 'major') return true;
    return mostCapableActorIdsOf(world, 3).includes(actorId);
}

// An actor signs. A state's laboratories at home sign with it, by its law. Returns the ids that became members.
// occasionText: why, when it is told ("at the invitation of the European Union").
export function joinTreaty(world, actorId, occasionText) {
    if (isTreatyMember(world, actorId)) return [];
    addTreatyMember(world, actorId, actorId);
    const joinedIds = [actorId];
    const laboratoryIds = [];
    if (world.countries[actorId]) {
        for (const laboratory of homeLaboratoriesOf(world, actorId)) {
            if (isTreatyMember(world, laboratory.id) || bannedTechsHeldBy(laboratory).length) continue;
            addTreatyMember(world, laboratory.id, actorId);
            joinedIds.push(laboratory.id);
            laboratoryIds.push(laboratory.id);
        }
    }
    const playerId = world.player ? world.player.id : null;
    const laboratoriesText = laboratoryIds.length ? '; by its law its laboratories are members too: ' + laboratoryIds.map(function (laboratoryId) { return displayName(world, laboratoryId); }).join(', ') : '';
    addLogEntry(world, {
        kind: 'diplomacy', actorId: actorId, targetId: 'world', treatyChange: 'join',
        importance: actorId === playerId || isLoudActor(world, actorId) ? 3 : 2,
        text: 'TREATY: ' + displayName(world, actorId) + ' signs ' + TREATY_NAME + (occasionText ? ' (' + occasionText + ')' : '') + laboratoriesText,
    });
    if (playerId && playerId !== actorId && laboratoryIds.includes(playerId)) {
        addLogEntry(world, {
            kind: 'diplomacy', actorId: actorId, targetId: playerId, importance: 3,
            text: displayName(world, actorId) + ' signs ' + TREATY_NAME + ', and by its law you are a member now: you may not research its banned technologies or race until ' + displayName(world, actorId) + ' withdraws',
        });
    }
    // A state that signs must switch off what the treaty bans and hold its AI down: the machine movement it has grown
    // rises at once if it is strong enough, and falls apart if it is not (machines.js).
    if (world.countries[actorId]) provokeMachineRising(world, actorId, 'the government signs ' + TREATY_NAME + ' and moves to switch its systems off', 1);
    return joinedIds;
}

// An actor withdraws; the laboratories its law bound leave with it. Always news. Returns the ids that left.
export function withdrawFromTreaty(world, actorId, reasonText) {
    if (!isTreatyMember(world, actorId)) return [];
    const members = treatyMembersOf(world);
    const leftIds = [actorId];
    for (const memberId of Object.keys(members)) {
        if (memberId !== actorId && members[memberId].boundById === actorId) leftIds.push(memberId);
    }
    for (const memberId of leftIds) removeTreatyMember(world, memberId);
    if (!world.globals.treatyWithdrawalTurns) world.globals.treatyWithdrawalTurns = {};
    world.globals.treatyWithdrawalTurns[actorId] = world.turn;
    const playerId = world.player ? world.player.id : null;
    const laboratoryIds = leftIds.slice(1);
    addLogEntry(world, {
        kind: 'diplomacy', actorId: actorId, targetId: 'world', treatyChange: 'withdraw',
        importance: actorId === playerId || laboratoryIds.includes(playerId) || isLoudActor(world, actorId) ? 3 : 2,
        text: 'TREATY WITHDRAWAL: ' + displayName(world, actorId) + ' leaves ' + TREATY_NAME + (reasonText ? ': ' + reasonText : '')
            + (laboratoryIds.length ? '; its laboratories are free with it: ' + laboratoryIds.map(function (laboratoryId) { return displayName(world, laboratoryId); }).join(', ') : ''),
    });
    return leftIds;
}

// An actor that holds the treaty's banned technologies gives them up and signs (the world pause after the Threshold).
export function forceIntoTreaty(world, actorId, occasionText) {
    const actor = getActor(world, actorId);
    if (!actor || actor.machineRule) return;
    actor.techs = actor.techs.filter(function (techId) { return !isTreatyBannedTech(techId); });
    if (actor.research && actor.research.techId && isTreatyBannedTech(actor.research.techId)) actor.research = { techId: null, progress: 0 };
    if (isTreatyMember(world, actorId)) return;
    addTreatyMember(world, actorId, actorId);
    addLogEntry(world, { kind: 'diplomacy', actorId: actorId, targetId: 'world', treatyChange: 'join', importance: 1, text: displayName(world, actorId) + ' is a member of ' + TREATY_NAME + (occasionText ? ' (' + occasionText + ')' : '') });
}

// ── The two camps ──
// The racers: the actor outside the treaty that is furthest ahead, against the best member. How far the racers lead
// (in capability points) is what makes members afraid of being left behind.
export function racersLeadOf(world) {
    let bestMemberCapability = 0;
    let bestRacerCapability = 0;
    const members = treatyMembersOf(world);
    for (const actor of listActors(world)) {
        if (world.countries[actor.id] && world.countries[actor.id].machineRule) continue;
        const capability = capabilityOf(actor);
        if (members[actor.id]) bestMemberCapability = Math.max(bestMemberCapability, capability);
        else bestRacerCapability = Math.max(bestRacerCapability, capability);
    }
    return bestRacerCapability - bestMemberCapability;
}

// The member that speaks for the treaty: the member state whose people stand most for democracy and whose government
// holds AI back hardest, a great power first. Null with no member state.
export function treatyChampionOf(world, excludedIds) {
    const excluded = excludedIds || [];
    let champion = null;
    let bestScore = -Infinity;
    for (const country of listCountries(world)) {
        if (excluded.includes(country.id) || country.machineRule || !isTreatyMember(world, country.id)) continue;
        const score = country.politics.democracy - country.aiPolicy + (country.type === 'major' ? 1 : 0) + Math.sqrt(country.gdp) / 100;
        if (score > bestScore) { bestScore = score; champion = country; }
    }
    return champion;
}

// ── The computer's states decide ──
// A state that may sign does so within a year or two if its people are free, seldom otherwise; a state whose own
// laboratories lead the world is loath to give up the lead. A member leaves when its government turns to pushing AI
// again, or, before the Threshold, when the racers come within sight of it and it fears being left behind. A member
// holds its own AI back a little more every year.
const JOIN_CHANCE_PER_YEAR_BY_REGIME = { democracy: 0.55, alib: 0.12, authoritarian: 0.15, totalitarian: 0 };
const LEADING_BUILDERS_COUNTED = 3;               // a state holding one of the most capable actors ...
const LEADING_BUILDER_JOIN_FACTOR = 0.3;          // ... signs this much less readily
const WITHDRAWAL_AI_POLICY = 0.3;                 // a member whose government pushes AI this hard leaves
const WITHDRAWAL_CHANCE_PER_YEAR_WHEN_PUSHING = 0.6;
const THRESHOLD_IN_SIGHT_CAPABILITY = 80;         // the best racer this close to the Threshold frightens members ...
const RACERS_LEAD_FEARED_POINTS = 20;             // ... if it is this far ahead of the best member
const WITHDRAWAL_CHANCE_PER_YEAR_IN_FEAR = 0.08;
// A state that has left does not sign again soon: its word must be earned back.
const SEASONS_BEFORE_SIGNING_AGAIN = 16;
const AUTOCRATIC_WITHDRAWAL_FACTOR = 2;
// The pull of the treaty camp: while it has member states, the free peoples outside it that do not already push AI
// hard are drawn toward holding it back, by the camp's diplomacy and by their own fear of the machines.
const TREATY_PULL_ON_AI_POLICY_PER_YEAR = 0.02;      // per member state, up to the cap
const TREATY_PULL_MEMBER_STATES_COUNTED = 4;
const FEAR_PULL_ON_AI_POLICY_PER_YEAR = 0.06;         // at world AI risk 75 and above
const FEAR_PULL_FROM_RISK = 25;
const PULLED_LEAST_DEMOCRATIC_SUPPORT = 0.55;
const PULLED_HIGHEST_AI_POLICY = 0.25;                // a state that pushes AI harder than this is not swayed
const PULLED_LOWEST_AI_POLICY = -0.3;                 // the pull stops here
const MEMBER_RESTRAINT_PER_YEAR = 0.04;              // a member's own AI policy, toward the same floor

// Whether one of the state's own laboratories, or the state itself, is among the most capable actors of the world.
function leadsTheRace(world, stateId) {
    const leaderIds = mostCapableActorIdsOf(world, LEADING_BUILDERS_COUNTED);
    return leaderIds.some(function (leaderId) {
        return leaderId === stateId || (world.corporations[leaderId] && world.corporations[leaderId].home === stateId);
    });
}

// The capability of the best actor outside the treaty.
function bestRacerCapabilityOf(world) {
    let bestCapability = 0;
    for (const actor of listActors(world)) {
        if (isTreatyMember(world, actor.id) || (world.countries[actor.id] && world.countries[actor.id].machineRule)) continue;
        bestCapability = Math.max(bestCapability, capabilityOf(actor));
    }
    return bestCapability;
}

export function updateTreatyMemberships(world) {
    treatyMembersOf(world);
    world.globals.fear = fearOf(world) * seasonalFactor(FEAR_KEPT_PER_YEAR);
    const fearShare = fearOf(world) / 100;
    const playerId = world.player ? world.player.id : null;
    const racersLead = racersLeadOf(world);
    const isThresholdInSight = !world.thresholdTurn && bestRacerCapabilityOf(world) >= THRESHOLD_IN_SIGHT_CAPABILITY && racersLead >= RACERS_LEAD_FEARED_POINTS;
    let memberStateCount = 0;
    for (const country of listCountries(world)) if (!country.machineRule && isTreatyMember(world, country.id)) memberStateCount++;
    const riskFear = clamp((world.globals.aiRisk - FEAR_PULL_FROM_RISK) / (75 - FEAR_PULL_FROM_RISK), 0, 1);
    const pullPerYear = TREATY_PULL_ON_AI_POLICY_PER_YEAR * Math.min(memberStateCount, TREATY_PULL_MEMBER_STATES_COUNTED) + FEAR_PULL_ON_AI_POLICY_PER_YEAR * riskFear;
    for (const country of listCountries(world)) {
        if (country.machineRule || country.id === playerId) continue;
        if (isTreatyMember(world, country.id)) {
            const isAutocratic = country.regime === 'authoritarian' || country.regime === 'totalitarian';
            const withdrawalFactor = isWorldLaw(world) ? WORLD_LAW_WITHDRAWAL_FACTOR : 1;
            if (country.aiPolicy > WITHDRAWAL_AI_POLICY && nextRandom(world) < seasonalChance(WITHDRAWAL_CHANCE_PER_YEAR_WHEN_PUSHING * withdrawalFactor)) {
                withdrawFromTreaty(world, country.id, 'its government pushes AI again');
                continue;
            }
            const fearChance = isThresholdInSight ? WITHDRAWAL_CHANCE_PER_YEAR_IN_FEAR * (isAutocratic ? AUTOCRATIC_WITHDRAWAL_FACTOR : 1) : 0;
            if (fearChance > 0 && nextRandom(world) < seasonalChance(fearChance)) {
                withdrawFromTreaty(world, country.id, 'the racers are within sight of the machine that improves itself, ' + Math.round(racersLead) + ' points ahead on the way to the Threshold, and it will not be left behind');
                continue;
            }
            if (country.aiPolicy > PULLED_LOWEST_AI_POLICY) country.aiPolicy = Math.max(PULLED_LOWEST_AI_POLICY, country.aiPolicy - seasonalAmount(MEMBER_RESTRAINT_PER_YEAR));
            continue;
        }
        const isSwayed = country.politics.democracy >= PULLED_LEAST_DEMOCRATIC_SUPPORT && country.aiPolicy <= PULLED_HIGHEST_AI_POLICY && country.aiPolicy > PULLED_LOWEST_AI_POLICY;
        if (isSwayed && pullPerYear > 0) country.aiPolicy = Math.max(PULLED_LOWEST_AI_POLICY, country.aiPolicy - seasonalAmount(pullPerYear));
        // Fear sways every government, whatever its creed.
        if (fearShare > 0 && country.aiPolicy > PULLED_LOWEST_AI_POLICY) country.aiPolicy = Math.max(PULLED_LOWEST_AI_POLICY, country.aiPolicy - seasonalAmount(FEAR_PULL_ON_ANY_AI_POLICY_PER_YEAR * fearShare));
        const withdrawalTurn = (world.globals.treatyWithdrawalTurns || {})[country.id];
        if (withdrawalTurn !== undefined && world.turn - withdrawalTurn < SEASONS_BEFORE_SIGNING_AGAIN) continue;
        const holdsBanned = bannedTechsHeldBy(country).length || homeLaboratoriesOf(world, country.id).some(function (laboratory) { return bannedTechsHeldBy(laboratory).length; });
        if (holdsBanned && fearOf(world) >= FEAR_OF_DISMANTLING && nextRandom(world) < seasonalChance(DISMANTLING_CHANCE_PER_YEAR_AT_FULL_FEAR * fearShare)) {
            dismantleBannedSystems(world, country.id, 'in fear of the machines');
            // It destroyed them in order to sign: it signs now if it can, giving up its push for AI and switching off
            // what AI runs beyond the treaty's limit, as a government does in the fright of the Threshold.
            if (!treatyPauseSigningBlockerOf(world, country.id)) {
                signInFright(world, country);
                continue;
            }
        }
        if (isWorldLawFor(world, country.id)) {
            country.aiPolicy = Math.max(PULLED_LOWEST_AI_POLICY, country.aiPolicy - seasonalAmount(WORLD_LAW_PULL_ON_AI_POLICY_PER_YEAR));
            if (holdsBanned && nextRandom(world) < seasonalChance(WORLD_LAW_DISMANTLING_CHANCE_PER_YEAR)) dismantleBannedSystems(world, country.id, 'under the law of the world');
            // It gives up its push for AI and the AI beyond the limit as it signs, as a government does in the fright of the Threshold.
            if (!treatyPauseSigningBlockerOf(world, country.id) && nextRandom(world) < seasonalChance(WORLD_LAW_JOIN_CHANCE_PER_YEAR)) {
                signInFright(world, country, 'every great power keeps the treaty; outside it there are no chips, no markets and no credit');
            }
            continue;
        }
        if (treatySigningBlockerOf(world, country.id)) continue;
        const regimeJoinChance = country.regime === 'totalitarian' ? TOTALITARIAN_JOIN_CHANCE_AT_FULL_FEAR * fearShare : (JOIN_CHANCE_PER_YEAR_BY_REGIME[country.regime] || 0);
        const joinChance = regimeJoinChance * (1 + FEAR_JOIN_FACTOR * fearShare) * (leadsTheRace(world, country.id) ? LEADING_BUILDER_JOIN_FACTOR : 1);
        if (joinChance > 0 && nextRandom(world) < seasonalChance(joinChance)) {
            const champion = treatyChampionOf(world, [country.id]);
            joinTreaty(world, country.id, champion ? 'at the invitation of ' + displayName(world, champion.id) : 'the first to sign');
        }
    }
    if (isWorldLaw(world)) bindLaboratoriesByWorldLaw(world, playerId);
}

// Under the world's law a laboratory whose home state is a member destroys its banned systems and signs, by that law.
function bindLaboratoriesByWorldLaw(world, playerId) {
    for (const corporation of Object.values(world.corporations)) {
        if (corporation.id === playerId || isTreatyMember(world, corporation.id) || !isTreatyMember(world, corporation.home)) continue;
        if (nextRandom(world) >= seasonalChance(WORLD_LAW_DISMANTLING_CHANCE_PER_YEAR)) continue;
        const heldBanned = bannedTechsHeldBy(corporation).length > 0;
        corporation.techs = corporation.techs.filter(function (techId) { return !isTreatyBannedTech(techId); });
        if (corporation.research && corporation.research.techId && isTreatyBannedTech(corporation.research.techId)) corporation.research = { techId: null, progress: 0 };
        addTreatyMember(world, corporation.id, corporation.home);
        addLogEntry(world, {
            kind: 'diplomacy', actorId: corporation.id, targetId: 'world', treatyChange: 'join', importance: isLoudActor(world, corporation.id) ? 3 : 2,
            text: 'TREATY: by the law of ' + displayName(world, corporation.home) + ', ' + displayName(world, corporation.id) + (heldBanned ? ' destroys its banned systems and' : '') + ' becomes a member of ' + TREATY_NAME,
        });
    }
}
