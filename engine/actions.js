// Action catalog. Every action is data plus small functions:
//   cost(world, actor)                  PP cost before the repetition surcharge
//   targets                             'self' | 'foreign_country' | 'any_country' | 'own_corporation' | 'own_movement' | 'war'
//   isAvailable(world, actor, targetId) extra availability conditions
//   successChance(world, actor, targetId)
//   changes(world, actor, targetId)     expected parameter changes on success (used by the AI and applied as-is)
//   onSuccess / onFailure               special logic (wars, coups, tech theft, bans …), returns a short text
// Repeating an action in the same turn costs 75% more each time — a busy turn is a varied turn.
import {
    listCountries, isAtWar, corporationsPresentIn, displayName, addLogEntry, changeCountryParameter,
    changeWorldParameter, shiftPolitics, changeFollowers, clamp, actorTypeOf, getActor, corporationFootprint,
    TURNS_PER_YEAR, turnsInYears,
} from './world.js';
import { nextRandom, randomPick } from './random.js';
import { sumMechanic, TECH_BY_ID } from './techMechanics.js';
import { annualResearchOutputOf, techIsAvailableTo, grantTech, leakTech } from './research.js';
import { relationBetweenStates } from './values.js';
import { startWar, joinWar, forceRegimeChange, attemptRevolution, transformRegime, warOdds, endWar, effectiveSurveillance } from './politics.js';

const OPEN_REGIME_FACTOR = { alib: 1.5, democracy: 1.0, authoritarian: 0.6, totalitarian: 0.3 };
export const MAXIMUM_MARKET_SHARE = 25;

function mediaPowerOf(actor) { return sumMechanic(actor.techs, 'mediaPower'); }
function surveillancePowerOf(actor) { return sumMechanic(actor.techs, 'surveillancePower'); }
function militaryTechOf(actor) { return sumMechanic(actor.techs, 'militaryPower'); }

function param(countryId, key, delta) { return { countryId: countryId, kind: 'param', key: key, delta: delta }; }
function politics(countryId, key, delta) { return { countryId: countryId, kind: 'politics', key: key, delta: delta }; }
function followers(countryId, key, delta) { return { countryId: countryId, kind: 'followers', key: key, delta: delta }; }
function worldChange(key, delta) { return { kind: 'world', key: key, delta: delta }; }

function regimeIs(actor, regimes) { return regimes.includes(actor.regime); }

// Top ideology a non-state actor pushes.
function favouriteIdeology(nonStateActor) {
    let best = 'democracy';
    let bestAffinity = -1;
    for (const ideology of Object.keys(nonStateActor.ideologyAffinity || {})) {
        if (nonStateActor.ideologyAffinity[ideology] > bestAffinity) {
            bestAffinity = nonStateActor.ideologyAffinity[ideology];
            best = ideology;
        }
    }
    return best;
}

// How receptive a country is to a non-state actor's recruitment (0.3 … 3).
export function recruitmentReceptiveness(world, nonStateActor, country) {
    let receptiveness = 1;
    const erosion = Math.max(0, -country.traditionChange);
    if (nonStateActor.religious) receptiveness += 0.25 * erosion + 0.6 * country.unemployment * 5 * 0.2 + (country.tradition < 40 ? 0.3 : 0);
    if (nonStateActor.id === 'mars') receptiveness += 1.5 * country.aiAdoption + (country.literacy - 0.8);
    if (nonStateActor.id === 'green') receptiveness += 1.2 * country.aiAdoption + 3 * country.unemployment;
    if (nonStateActor.id === 'opensoc') receptiveness += (country.regime === 'authoritarian' || country.regime === 'totalitarian' ? 0.8 : 0) + country.internetOpenness * 0.5;
    if ((nonStateActor.militancy || 0) > 0.5) receptiveness += country.unrest / 60 + country.unemployment * 4 - country.surveillance / 200;
    if (nonStateActor.bannedIn[country.id]) receptiveness *= 0.3;
    receptiveness *= 1 - Math.min(0.7, effectiveSurveillance(country) / 200);
    return clamp(receptiveness, 0.15, 3);
}

// ── State actions ───────────────────────────────────────────────────────────

const STATE_ACTIONS = [
    {
        id: 'invest_infrastructure', label: 'Invest in Infrastructure', category: 'economy', targets: 'self',
        description: 'Roads, grids, fibre, data centers. Raises productivity.',
        cost: function () { return 35; },
        changes: function (world, actor) { return [param(actor.id, 'infrastructure', 4 * (1.1 - actor.infrastructure / 100))]; },
    },
    {
        id: 'invest_education', label: 'Invest in Education', category: 'economy', targets: 'self',
        description: 'Schools and universities. Literacy drives research and re-employment of displaced workers.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'literacy', 0.025 * (1.03 - actor.literacy) / 0.3 + 0.002)]; },
    },
    {
        id: 'fund_research', label: 'Fund AI Research', category: 'technology', targets: 'self',
        description: 'Crash program: +60% of a year’s research output.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return Boolean(actor.research.techId); },
        changes: function (world, actor) { return [{ kind: 'research', actorId: actor.id, delta: 0.6 * annualResearchOutputOf(world, actor.id) }]; },
    },
    {
        id: 'automate_economy', label: 'Subsidize Automation', category: 'technology', targets: 'self',
        description: 'Tax credits for deploying AI. Output rises — and so does displacement.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'aiAdoption', 0.03), param(actor.id, 'tradition', -1)]; },
    },
    {
        id: 'retraining_program', label: 'Retraining Program', category: 'society', targets: 'self',
        description: 'Re-skill displaced workers.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return actor.unemployment > actor.naturalUnemployment + 0.01; },
        changes: function (world, actor) {
            return [param(actor.id, 'unemployment', -Math.min(0.025, actor.displacedPool * 0.35 + 0.004)), param(actor.id, 'legitimacy', 1)];
        },
    },
    {
        id: 'raise_welfare', label: 'Raise Welfare / UBI', category: 'policy', policy: 'welfare', targets: 'self',
        description: 'Standing policy: +0.10 welfare. Calms unrest; costs PP every season.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.welfare < 0.95; },
        changes: function (world, actor) { return [param(actor.id, 'welfare', 0.1), param(actor.id, 'unrest', -3), param(actor.id, 'legitimacy', 1)]; },
    },
    {
        id: 'cut_welfare', label: 'Cut Welfare', category: 'policy', policy: 'welfare', targets: 'self',
        description: 'Standing policy: −0.10 welfare. Frees PP every season; angers the street.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.welfare > 0.05; },
        changes: function (world, actor) { return [param(actor.id, 'welfare', -0.1), param(actor.id, 'unrest', 3), param(actor.id, 'legitimacy', -2)]; },
    },
    {
        id: 'expand_surveillance', label: 'Expand Surveillance', category: 'policy', policy: 'surveillance', targets: 'self',
        description: 'Standing policy: +10 surveillance. Suppresses revolt; democracies pay in legitimacy.',
        cost: function () { return 25; },
        isAvailable: function (world, actor) { return actor.surveillance < 98; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'surveillance', 10), param(actor.id, 'unrest', -2)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -3), politics(actor.id, 'democracy', -0.01));
            else changes.push(politics(actor.id, 'totalitarian', 0.01));
            return changes;
        },
    },
    {
        id: 'reduce_surveillance', label: 'Reduce Surveillance', category: 'policy', policy: 'surveillance', targets: 'self',
        description: 'Standing policy: −10 surveillance.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.surveillance > 5; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'surveillance', -10), politics(actor.id, 'democracy', 0.01)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', 2));
            else changes.push(param(actor.id, 'unrest', 2));
            return changes;
        },
    },
    {
        id: 'open_internet', label: 'Open the Internet', category: 'policy', policy: 'internetOpenness', targets: 'self',
        description: 'Standing policy: +0.08 openness. Growth and foreign ideas flow in.',
        cost: function () { return 15; },
        isAvailable: function (world, actor) { return actor.internetOpenness < 0.98; },
        changes: function (world, actor) { return [param(actor.id, 'internetOpenness', 0.08)]; },
    },
    {
        id: 'restrict_internet', label: 'Restrict the Internet', category: 'policy', policy: 'internetOpenness', targets: 'self',
        description: 'Standing policy: −0.08 openness. Blocks foreign influence; costs growth.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.internetOpenness > 0.05; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'internetOpenness', -0.08)];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -3));
            return changes;
        },
    },
    {
        id: 'accelerate_ai', label: 'Accelerate AI', category: 'policy', policy: 'aiPolicy', targets: 'self',
        description: 'Standing policy: deregulate AI (+0.25). Faster adoption and research, faster erosion.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.aiPolicy < 0.95; },
        changes: function (world, actor) { return [param(actor.id, 'aiPolicy', 0.25)]; },
    },
    {
        id: 'restrict_ai', label: 'Restrict AI', category: 'policy', policy: 'aiPolicy', targets: 'self',
        description: 'Standing policy: regulate AI (−0.25). Slower adoption, protects jobs and tradition.',
        cost: function () { return 20; },
        isAvailable: function (world, actor) { return actor.aiPolicy > -0.95; },
        changes: function (world, actor) { return [param(actor.id, 'aiPolicy', -0.25), param(actor.id, 'tradition', 0.5)]; },
    },
    {
        id: 'preserve_culture', label: 'Preserve Culture & Tradition', category: 'society', targets: 'self',
        description: 'Heritage, faith and family programs. Slows the erosion of the social fabric.',
        cost: function () { return 30; },
        changes: function (world, actor) { return [param(actor.id, 'tradition', 3), param(actor.id, 'unrest', -1)]; },
    },
    {
        id: 'national_address', label: 'Public Campaign', category: 'society', targets: 'self', regimes: ['democracy', 'alib'],
        description: 'Speeches, town halls, coalition building.',
        cost: function () { return 25; },
        changes: function (world, actor) { return [param(actor.id, 'legitimacy', 3), politics(actor.id, 'ruling', 0.02)]; },
    },
    {
        id: 'propaganda', label: 'State Propaganda', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Saturate media with the regime\'s story. Stronger with media technologies.',
        cost: function () { return 25; },
        changes: function (world, actor) {
            const mediaBoost = 1 + Math.min(1, mediaPowerOf(actor) / 20);
            return [param(actor.id, 'legitimacy', 4 * mediaBoost), politics(actor.id, 'ruling', 0.02 * mediaBoost)];
        },
    },
    {
        id: 'crackdown', label: 'Crackdown', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Arrests and curfews. Unrest falls now; resentment stays.',
        cost: function () { return 30; },
        changes: function (world, actor) {
            const control = 1 + Math.min(1, (actor.surveillance / 100) * (1 + surveillancePowerOf(actor) / 30));
            return [param(actor.id, 'unrest', -8 * control), param(actor.id, 'legitimacy', -2), politics(actor.id, 'democracy', -0.015), { kind: 'repressionDebt', countryId: actor.id, delta: 5 }];
        },
    },
    {
        id: 'political_reform', label: 'Political Reform', category: 'society', targets: 'self', regimes: ['democracy', 'authoritarian', 'alib'],
        description: 'Concessions to the street. Calms unrest, but loosens an authoritarian grip.',
        cost: function () { return 35; },
        changes: function (world, actor) {
            const changes = [param(actor.id, 'unrest', -6), param(actor.id, 'legitimacy', 4)];
            changes.push(actor.regime === 'authoritarian' ? politics(actor.id, 'democracy', 0.025) : politics(actor.id, 'ruling', 0.015));
            return changes;
        },
    },
    {
        id: 'purge', label: 'Purge the Disloyal', category: 'society', targets: 'self', regimes: ['authoritarian', 'totalitarian'],
        description: 'Ideological purity through fear.',
        cost: function () { return 35; },
        changes: function (world, actor) {
            return [politics(actor.id, 'ruling', 0.04), param(actor.id, 'legitimacy', -3), param(actor.id, 'unrest', 2), param(actor.id, 'surveillance', 3)];
        },
    },
    {
        id: 'seize_total_control', label: 'Seize Total Control', category: 'regime', targets: 'self', regimes: ['authoritarian'],
        description: 'Abolish the last limits on power: the state becomes totalitarian. Your values change with it.',
        cost: function () { return 60; },
        isAvailable: function (world, actor) { return actor.surveillance >= 70 && actor.legitimacy >= 35; },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'totalitarian', delta: 1 }, param(actor.id, 'surveillance', 10), param(actor.id, 'legitimacy', -5)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: 10 });
            transformRegime(world, actor.id, 'totalitarian', 'self-coup: total control');
            return '';
        },
    },
    {
        id: 'democratic_opening', label: 'Democratic Opening', category: 'regime', targets: 'self', regimes: ['authoritarian'],
        description: 'Hold free elections and hand power to the people. Your values change with it.',
        cost: function () { return 60; },
        isAvailable: function (world, actor) { return actor.politics.democracy >= 0.3; },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'democracy', delta: 1 }, param(actor.id, 'surveillance', -20), param(actor.id, 'unrest', -10)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: -20 });
            transformRegime(world, actor.id, 'democracy', 'democratic opening');
            return '';
        },
    },
    {
        id: 'controlled_thaw', label: 'Controlled Thaw', category: 'regime', targets: 'self', regimes: ['totalitarian'],
        description: 'Loosen the grip before it breaks: the state becomes merely authoritarian.',
        cost: function () { return 50; },
        changes: function (world, actor) { return [{ kind: 'regime', countryId: actor.id, key: 'authoritarian', delta: 1 }, param(actor.id, 'unrest', -8), param(actor.id, 'surveillance', -10)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            changeCountryParameter(world, actor.id, 'surveillance', { add: -10 });
            transformRegime(world, actor.id, 'authoritarian', 'controlled thaw');
            return '';
        },
    },
    {
        id: 'build_military', label: 'Build Military', category: 'military', targets: 'self',
        description: '+7% military strength.',
        cost: function () { return 35; },
        changes: function (world, actor) { return [param(actor.id, 'military', actor.military * 0.07)]; },
    },
    {
        id: 'regulate_corporation', label: 'Break Up / Regulate Corporation', category: 'economy', targets: 'own_corporation', regimes: ['democracy', 'alib'],
        description: 'Antitrust: halves a corporation\'s share in your market; voters approve.',
        cost: function () { return 35; },
        changes: function (world, actor, corporationId) {
            const share = world.corporations[corporationId].shares[actor.id] || 0;
            return [
                { countryId: actor.id, kind: 'share', key: corporationId, delta: -share / 2 },
                param(actor.id, 'inequality', -0.01), param(actor.id, 'legitimacy', 2),
            ];
        },
    },
    {
        id: 'nationalize_corporation', label: 'Ban / Nationalize Corporation', category: 'economy', targets: 'own_corporation', regimes: ['authoritarian', 'totalitarian'],
        description: 'Expel a foreign corporation and seize one of its technologies.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, corporationId) { return world.corporations[corporationId].home !== actor.id; },
        changes: function (world, actor, corporationId) {
            return [
                { countryId: actor.id, kind: 'bannedCorporation', key: corporationId, delta: 1 },
                param(actor.id, 'gdp', -0.01), { kind: 'research', actorId: actor.id, delta: 0.4 * annualResearchOutputOf(world, actor.id) },
            ];
        },
        onSuccess: function (world, actor, corporationId) {
            const corporation = world.corporations[corporationId];
            const seizable = corporation.techs.filter(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
            if (seizable.length) grantTech(world, actor.id, randomPick(world, seizable), 'seizes');
            return '';
        },
    },
    {
        id: 'ban_movement', label: 'Ban Movement', category: 'society', targets: 'own_movement',
        description: 'Outlaw a non-state actor: halves its followers here, angers them.',
        cost: function () { return 30; },
        changes: function (world, actor, nonStateId) {
            const share = actor.followers[nonStateId] || 0;
            const changes = [
                { countryId: actor.id, kind: 'bannedNonState', key: nonStateId, delta: 1 },
                followers(actor.id, nonStateId, -share / 2), param(actor.id, 'unrest', share * 30),
            ];
            if (regimeIs(actor, ['democracy', 'alib'])) changes.push(param(actor.id, 'legitimacy', -2));
            return changes;
        },
    },
    {
        id: 'soft_power_campaign', label: 'Soft Power Campaign', category: 'diplomacy', targets: 'foreign_country',
        description: 'Culture, media, scholarships. Pulls the target toward your ideology over time.',
        cost: function () { return 25; },
        changes: function (world, actor, targetId) {
            const boost = actor.regime === 'democracy' || actor.regime === 'alib' ? 1.3 : 1;
            return [
                { kind: 'softPower', fromId: actor.id, toId: targetId, delta: 6 * boost },
                politics(targetId, actor.regime, 0.008 * boost * (0.5 + world.countries[targetId].internetOpenness)),
            ];
        },
    },
    {
        id: 'information_warfare', label: 'Information Warfare', category: 'covert', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Disinformation and bot armies. Weakens the target regime.',
        cost: function () { return 30; },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.55 + (mediaPowerOf(actor) - surveillancePowerOf(target)) / 60 + target.internetOpenness * 0.2, 0.15, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'legitimacy', -4), param(targetId, 'unrest', 4), politics(targetId, actor.regime, 0.012), worldChange('globalTension', 1)];
        },
        onFailure: function (world, actor, targetId) {
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -1 });
            return 'exposed';
        },
    },
    {
        id: 'cyber_attack', label: 'Cyber Attack', category: 'covert', targets: 'foreign_country',
        description: 'Strike the target\'s grids and networks.',
        cost: function () { return 35; },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.5 + (militaryTechOf(actor) - militaryTechOf(target)) / 40 + (actor.techs.includes('cyberweapons') ? 0.2 : 0), 0.15, 0.9);
        },
        changes: function (world, actor, targetId) {
            return [param(targetId, 'infrastructure', -3), param(targetId, 'gdp', -0.01), worldChange('globalTension', 2)];
        },
        onFailure: function (world) { changeWorldParameter(world, 'globalTension', { add: 1 }); return 'traced'; },
    },
    {
        id: 'espionage', label: 'Espionage', category: 'covert', targets: 'foreign_country',
        description: 'Steal a technology the target has and you lack.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) {
            return world.countries[targetId].techs.some(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.55 - target.surveillance / 250 - surveillancePowerOf(target) / 80 + surveillancePowerOf(actor) / 80, 0.1, 0.85);
        },
        changes: function (world, actor) { return [{ kind: 'stolenTech', actorId: actor.id, delta: 1 }, worldChange('globalTension', 1)]; },
        onSuccess: function (world, actor, targetId) {
            const stealable = world.countries[targetId].techs.filter(function (techId) { return techIsAvailableTo(world, actor.id, techId); });
            stealable.sort(function (first, second) { return TECH_BY_ID[second].tier - TECH_BY_ID[first].tier; });
            const stolen = stealable[Math.floor(nextRandom(world) * Math.min(3, stealable.length))];
            if (stolen) grantTech(world, actor.id, stolen, 'steals');
            return stolen ? TECH_BY_ID[stolen].name : '';
        },
    },
    {
        id: 'sanctions', label: 'Impose Sanctions', category: 'diplomacy', targets: 'foreign_country',
        description: 'Target loses ~3% GDP for 3 years; you lose a little trade.',
        cost: function () { return 25; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return !(actor.bloc && actor.bloc === target.bloc) && !target.sanctions[actor.id];
        },
        changes: function (world, actor, targetId) {
            return [{ kind: 'sanction', fromId: actor.id, toId: targetId, delta: turnsInYears(3) }, param(targetId, 'gdp', -0.03 * Math.min(1, actor.gdp / world.countries[targetId].gdp)), param(actor.id, 'gdp', -0.003), worldChange('globalTension', 2)];
        },
    },
    {
        id: 'foreign_aid', label: 'Foreign Aid & Alliance', category: 'diplomacy', targets: 'foreign_country',
        description: 'Aid that buys loyalty. Can pull a minor state into your bloc.',
        cost: function () { return 30; },
        changes: function (world, actor, targetId) {
            const changes = [param(targetId, 'legitimacy', 3), param(targetId, 'infrastructure', 1), { kind: 'softPower', fromId: actor.id, toId: targetId, delta: 4 }];
            if (actor.type === 'major' && world.countries[targetId].type === 'minor' && world.countries[targetId].bloc !== actor.id) {
                changes.push({ kind: 'blocPull', fromId: actor.id, toId: targetId, delta: 1 });
            }
            return changes;
        },
    },
    {
        id: 'declare_war', label: 'Declare War', category: 'military', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Open war. Victory imposes your ideology and bloc; defeat can topple you.',
        cost: function () { return 90; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const restedFromLastWar = actor.lastWarTurn === undefined || world.turn - actor.lastWarTurn >= turnsInYears(5);
            return world.wars.length < 3 && !isAtWar(world, actor.id) && !isAtWar(world, targetId) && restedFromLastWar && target.type !== 'haven' && target.bloc !== actor.id
                && relationBetweenStates(world, actor.id, targetId) < -0.3 && warOdds(world, actor.id, targetId) > 1.2;
        },
        changes: function (world, actor, targetId) {
            const target = world.countries[targetId];
            const advantage = clamp(warOdds(world, actor.id, targetId) - 1, -0.5, 1);
            return [
                politics(targetId, actor.regime, 0.12 * advantage), param(targetId, 'infrastructure', -6),
                param(actor.id, 'legitimacy', -6 + 6 * advantage), param(actor.id, 'military', -actor.military * 0.25), param(actor.id, 'unrest', 6), worldChange('globalTension', 10),
                { kind: 'conquest', countryId: targetId, delta: Math.max(0, advantage) },
            ];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) { startWar(world, actor.id, targetId); return ''; },
    },
    {
        id: 'join_war', label: 'Join a War', category: 'military', targets: 'war',
        description: 'Commit forces to a side of an ongoing war.',
        cost: function () { return 45; },
        changes: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (!war) return [];
            const side = chooseWarSide(world, actor.id, war);
            const enemyId = side === 'attacker' ? war.defender : war.attacker;
            return [param(enemyId, 'military', -world.countries[enemyId].military * 0.06), param(actor.id, 'military', -actor.military * 0.03), worldChange('globalTension', 3)];
        },
        isAvailable: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (!war) return false;
            const involved = [war.attacker, war.defender].concat(war.attackerSupporters, war.defenderSupporters);
            return !involved.includes(actor.id) && chooseWarSide(world, actor.id, war) !== null;
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (war) joinWar(world, war, actor.id, chooseWarSide(world, actor.id, war));
            return '';
        },
    },
    {
        id: 'sue_for_peace', label: 'Sue for Peace', category: 'military', targets: 'war',
        description: 'Negotiate a ceasefire in a war you are fighting. Both sides lose some face; the killing stops.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            return Boolean(war) && (war.attacker === actor.id || war.defender === actor.id) && world.turn - war.startTurn >= turnsInYears(2);
        },
        changes: function (world, actor) { return [param(actor.id, 'unrest', -4), param(actor.id, 'legitimacy', -3), worldChange('globalTension', -4)]; },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, warId) {
            const war = world.wars.find(function (candidate) { return candidate.id === warId; });
            if (war) endWar(world, war, 'armistice');
            return '';
        },
    },
    {
        id: 'sponsor_coup', label: 'Sponsor a Coup', category: 'covert', targets: 'foreign_country', regimes: ['authoritarian', 'totalitarian'],
        description: 'Arm the generals of a weak regime. Success: an authoritarian ally.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return target.type === 'minor' && target.legitimacy < 45 && target.regime !== 'authoritarian' && target.bloc !== actor.bloc;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.12 + (45 - target.legitimacy) / 80 + target.unrest / 300 - target.surveillance / 400, 0.05, 0.6);
        },
        changes: function (world, actor, targetId) {
            return [politics(targetId, 'authoritarian', 0.3), { kind: 'regime', countryId: targetId, key: 'authoritarian', delta: 1 }, worldChange('globalTension', 4)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            forceRegimeChange(world, targetId, 'authoritarian', 'coup sponsored by ' + displayName(world, actor.id));
            if (actor.type === 'major') world.countries[targetId].bloc = actor.id;
            world.stats.coups++;
            return '';
        },
        onFailure: function (world, actor) {
            changeWorldParameter(world, 'globalTension', { add: 3 });
            changeCountryParameter(world, actor.id, 'legitimacy', { add: -2 });
            return 'plot exposed';
        },
    },
    {
        id: 'color_revolution', label: 'Back a Color Revolution', category: 'covert', targets: 'foreign_country', regimes: ['democracy'],
        description: 'Fund the opposition of an unstable autocracy.',
        cost: function () { return 55; },
        isAvailable: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return (target.regime === 'authoritarian' || target.regime === 'totalitarian') && target.unrest > 45;
        },
        successChance: function (world, actor, targetId) {
            const target = world.countries[targetId];
            return clamp(0.08 + (target.unrest - 35) / 120 + (target.politics.democracy - 0.2) * 0.5 - target.surveillance / 350, 0.03, 0.5);
        },
        changes: function (world, actor, targetId) {
            return [politics(targetId, 'democracy', 0.25), { kind: 'regime', countryId: targetId, key: 'democracy', delta: 1 }, worldChange('globalTension', 4)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, targetId) {
            shiftPolitics(world, targetId, 'democracy', 0.1);
            attemptRevolution(world, targetId, { bonus: 0.25, cause: 'color revolution backed by ' + displayName(world, actor.id), preferredIdeology: 'democracy' });
            return '';
        },
        onFailure: function (world, actor, targetId) {
            changeCountryParameter(world, targetId, 'surveillance', { add: 5 });
            changeWorldParameter(world, 'globalTension', { add: 2 });
            return 'crushed';
        },
    },
    {
        id: 'ai_safety_treaty', label: 'Champion an AI Safety Treaty', category: 'diplomacy', targets: 'self', regimes: ['democracy', 'alib', 'authoritarian'],
        description: 'Global AI risk falls; you bind yourself to slower AI.',
        cost: function () { return 45; },
        changes: function (world, actor) {
            const treatyStrength = 1 + (actor.techs.includes('intl_treaty') ? 1 : 0) + sumMechanic(actor.techs, 'safety') / 40;
            return [worldChange('aiRisk', -4 * treatyStrength), param(actor.id, 'aiPolicy', -0.1), { kind: 'softPower', fromId: actor.id, toId: 'all', delta: 1.5 }];
        },
    },
    {
        id: 'export_controls', label: 'Chip Export Controls', category: 'technology', targets: 'foreign_country',
        description: 'Starve a rival of compute: −25% of its research for a year (all controls together cap at −60%).',
        cost: function () { return 30; },
        isAvailable: function (world, actor, targetId) {
            return actor.techs.includes('advanced_semiconductor') && actor.gdp > 1000
                && relationBetweenStates(world, actor.id, targetId) < -0.25 && (world.countries[targetId].researchPenalty || 0) < 0.6;
        },
        changes: function (world, actor, targetId) {
            return [{ kind: 'researchPenalty', actorId: targetId, delta: 0.25 }, param(actor.id, 'gdp', -0.002), worldChange('globalTension', 2)];
        },
    },
];

function chooseWarSide(world, actorId, war) {
    const attackerRelation = relationBetweenStates(world, actorId, war.attacker);
    const defenderRelation = relationBetweenStates(world, actorId, war.defender);
    if (defenderRelation > 0.2 && defenderRelation > attackerRelation) return 'defender';
    if (attackerRelation > 0.2 && attackerRelation > defenderRelation) {
        const actor = world.countries[actorId];
        if (actor && (actor.regime === 'authoritarian' || actor.regime === 'totalitarian')) return 'attacker';
    }
    return null;
}

// ── Corporation actions ─────────────────────────────────────────────────────

const CORPORATION_ACTIONS = [
    {
        id: 'expand_market', label: 'Expand Market', category: 'economy', targets: 'any_country',
        description: 'Win market share in a country. Easier in open economies.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const share = actor.shares[countryId] || 0;
            const gain = (0.6 + actor.aggression) * OPEN_REGIME_FACTOR[country.regime] * Math.max(0, 1 - share / MAXIMUM_MARKET_SHARE) * (0.6 + 0.6 * country.internetOpenness);
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: Math.max(0.1, gain) }];
        },
    },
    {
        id: 'build_datacenter', label: 'Build Data Center', category: 'technology', targets: 'any_country',
        description: 'Automation arrives: AI adoption, infrastructure and share rise; jobs and tradition erode.',
        cost: function () { return 40; },
        isAvailable: function (world, actor, countryId) { return !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [
                param(countryId, 'aiAdoption', 0.015), param(countryId, 'infrastructure', 1),
                { countryId: countryId, kind: 'share', key: actor.id, delta: 0.5 }, param(countryId, 'tradition', -1),
            ];
        },
    },
    {
        id: 'research_sprint', label: 'Research Sprint', category: 'technology', targets: 'self',
        description: '+60% of a year’s research output.',
        cost: function () { return 30; },
        isAvailable: function (world, actor) { return Boolean(actor.research.techId); },
        changes: function (world, actor) { return [{ kind: 'research', actorId: actor.id, delta: 0.6 * annualResearchOutputOf(world, actor.id) }]; },
    },
    {
        id: 'lobby_government', label: 'Lobby Government', category: 'politics', targets: 'any_country',
        description: 'Push a government toward AI deregulation and lower social spending.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return (actor.shares[countryId] || 0) >= 0.5 && !actor.bannedIn[countryId]; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const regimeFactor = { alib: 0.9, democracy: 0.7, authoritarian: 0.45, totalitarian: 0.2 }[country.regime];
            return clamp(regimeFactor + (actor.shares[countryId] || 0) / 40, 0.1, 0.95);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'aiPolicy', 0.15), param(countryId, 'welfare', -0.03)];
        },
    },
    {
        id: 'media_campaign', label: 'Media Campaign', category: 'politics', targets: 'any_country',
        description: 'Shape opinion: free markets, techno-optimism.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return world.countries[countryId].internetOpenness > 0.3 && !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [politics(countryId, 'alib', 0.012), followers(countryId, 'mars', 0.004), param(countryId, 'aiPolicy', 0.04)];
        },
    },
    {
        id: 'fund_social_program', label: 'Fund Social Program', category: 'society', targets: 'any_country',
        description: 'Corporate UBI pilots and job guarantees. Goodwill and stability — and dependence.',
        cost: function () { return 35; },
        isAvailable: function (world, actor, countryId) { return (actor.shares[countryId] || 0) >= 0.5 && !actor.bannedIn[countryId]; },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'unrest', -4), param(countryId, 'legitimacy', 2), param(countryId, 'unemployment', -0.006), { countryId: countryId, kind: 'share', key: actor.id, delta: 0.4 }];
        },
    },
    {
        id: 'acquire_rival', label: 'Acquire Rival Business', category: 'economy', targets: 'any_country',
        description: 'Buy out a weaker rival\'s local operations.',
        cost: function () { return 60; },
        isAvailable: function (world, actor, countryId) {
            return (actor.shares[countryId] || 0) >= 1 && (actor.shares[countryId] || 0) < MAXIMUM_MARKET_SHARE - 1 && corporationsPresentIn(world, countryId).some(function (rival) {
                return rival.id !== actor.id && corporationFootprint(world, rival) < corporationFootprint(world, actor);
            });
        },
        changes: function (world, actor, countryId) {
            const rivals = corporationsPresentIn(world, countryId).filter(function (rival) {
                return rival.id !== actor.id && corporationFootprint(world, rival) < corporationFootprint(world, actor);
            });
            rivals.sort(function (first, second) { return second.shares[countryId] - first.shares[countryId]; });
            const rival = rivals[0];
            const taken = rival.shares[countryId] * 0.25 * Math.max(0, 1 - (actor.shares[countryId] || 0) / MAXIMUM_MARKET_SHARE);
            return [
                { countryId: countryId, kind: 'share', key: actor.id, delta: taken },
                { countryId: countryId, kind: 'share', key: rival.id, delta: -taken },
                param(countryId, 'inequality', 0.005),
            ];
        },
    },
    {
        id: 'open_source_release', label: 'Open-Source a Model', category: 'technology', targets: 'self',
        description: 'Release a technology to the world: goodwill and adoption everywhere, rising AI risk.',
        cost: function () { return 40; },
        changes: function (world) {
            return [{ kind: 'leak', delta: 4 }, worldChange('aiRisk', 2), { kind: 'allCountries', key: 'aiAdoption', delta: 0.004 }];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor) {
            leakTech(world, actor.id, 4);
            changeWorldParameter(world, 'aiRisk', { add: 1.5 });
            for (const country of listCountries(world)) changeCountryParameter(world, country.id, 'aiAdoption', { add: 0.004 });
            return '';
        },
    },
    {
        id: 'ai_companions', label: 'Launch AI Companions', category: 'culture', targets: 'any_country',
        description: 'Synthetic friends and lovers. Users flock in; families and faith erode.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return actor.techs.includes('generative_ai') && !actor.bannedIn[countryId] && world.countries[countryId].internetOpenness > 0.3; },
        changes: function (world, actor, countryId) {
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: 0.4 }, param(countryId, 'aiAdoption', 0.006), param(countryId, 'tradition', -1.5), followers(countryId, 'religious', 0.002)];
        },
    },
    {
        id: 'private_army', label: 'Raise a Private Army', category: 'military', targets: 'self',
        description: 'Autonomous security forces. Enables corporate takeovers of weak states.',
        cost: function () { return 70; },
        isAvailable: function (world, actor) {
            return ['autonomous_drone', 'drone_swarms', 'robotic_foundation'].some(function (techId) { return actor.techs.includes(techId); });
        },
        changes: function () { return [{ kind: 'privateArmy', delta: 10 }, worldChange('globalTension', 3)]; },
    },
    {
        id: 'corporate_takeover', label: 'Corporate Takeover of a State', category: 'military', targets: 'any_country',
        description: 'With a private army and a failing government, rule the country as a company town.',
        cost: function () { return 90; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return actor.privateArmy >= 10 && country.type !== 'major' && country.legitimacy < 35 && (actor.shares[countryId] || 0) >= 2;
        },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.15 + (35 - country.legitimacy) / 60 + actor.privateArmy / Math.max(5, country.military * 4), 0.05, 0.7);
        },
        changes: function (world, actor, countryId) {
            return [{ countryId: countryId, kind: 'share', key: actor.id, delta: 10 }, param(countryId, 'aiPolicy', 0.5), worldChange('globalTension', 6)];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            // A company town ruled by a private army is unelected rule by force: authoritarian, not the open,
            // minimal, elected anarcho-liberal state.
            forceRegimeChange(world, countryId, 'authoritarian', 'corporate takeover by ' + displayName(world, actor.id));
            actor.shares[countryId] = (actor.shares[countryId] || 0) + 10;
            changeCountryParameter(world, countryId, 'aiPolicy', { add: 0.5 });
            changeWorldParameter(world, 'globalTension', { add: 6 });
            return '';
        },
        onFailure: function (world, actor, countryId) {
            actor.bannedIn[countryId] = true;
            actor.privateArmy = Math.max(0, actor.privateArmy - 5);
            return 'expelled';
        },
    },
];

// ── Non-state actor actions ─────────────────────────────────────────────────

const NONSTATE_ACTIONS = [
    {
        id: 'recruit', label: 'Recruit Followers', category: 'movement', targets: 'any_country',
        description: 'Preach, organize, recruit. Works best where the old order is crumbling.',
        cost: function () { return 25; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const gain = 0.007 * recruitmentReceptiveness(world, actor, country) * (1 - (country.followers[actor.id] || 0));
            return [followers(countryId, actor.id, gain)];
        },
    },
    {
        id: 'media_outreach', label: 'Media Outreach', category: 'movement', targets: 'any_country',
        description: 'Spread your worldview: shifts politics toward the ideology you favour.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return world.countries[countryId].internetOpenness > 0.2; },
        changes: function (world, actor, countryId) {
            const mediaBoost = 1 + Math.min(1, mediaPowerOf(actor) / 15);
            return [politics(countryId, favouriteIdeology(actor), 0.012 * mediaBoost), followers(countryId, actor.id, 0.003 * mediaBoost)];
        },
    },
    {
        id: 'protest', label: 'Organize Protests', category: 'movement', targets: 'any_country',
        description: 'Fill the streets. Pressure the government toward your AI stance.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) { return (world.countries[countryId].followers[actor.id] || 0) >= 0.02; },
        changes: function (world, actor, countryId) {
            const country = world.countries[countryId];
            const strength = (0.5 + 10 * (country.followers[actor.id] || 0)) * (1 - Math.min(0.8, effectiveSurveillance(country) / 150));
            const changes = [param(countryId, 'unrest', 5 * strength), param(countryId, 'aiPolicy', 0.08 * Math.sign(actor.aiStance || 0.01) * Math.min(2, strength))];
            if (!((actor.ideologyAffinity || {})[country.regime] > 0.4)) changes.push(param(countryId, 'legitimacy', -2 * strength));
            return changes;
        },
    },
    {
        id: 'lobby', label: 'Lobby for the Cause', category: 'politics', targets: 'any_country',
        description: 'Work the corridors of power: AI policy and welfare move your way.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return (country.followers[actor.id] || 0) >= 0.03 || country.regime === 'democracy';
        },
        changes: function (world, actor, countryId) {
            const openness = 1 - Math.min(0.85, effectiveSurveillance(world.countries[countryId]) / 130);
            const changes = [param(countryId, 'aiPolicy', 0.12 * (actor.aiStance || 0) * openness)];
            if (actor.religious) changes.push(param(countryId, 'welfare', 0.03 * openness), param(countryId, 'tradition', 0.4));
            return changes;
        },
    },
    {
        id: 'charity', label: 'Charity & Social Services', category: 'movement', targets: 'any_country',
        description: 'Feed the displaced, house the lost. Followers grow, unrest falls.',
        cost: function () { return 30; },
        changes: function (world, actor, countryId) {
            const changes = [param(countryId, 'unrest', -3), followers(countryId, actor.id, 0.006), param(countryId, 'unemployment', -0.003)];
            if (actor.religious) changes.push(param(countryId, 'tradition', 0.6));
            return changes;
        },
    },
    {
        id: 'sabotage', label: 'Sabotage', category: 'violence', targets: 'any_country',
        description: 'Burn data centers, cut cables.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return (actor.militancy || 0) >= 0.1; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.7 - country.surveillance / 200 - surveillancePowerOf(country) / 60, 0.15, 0.85);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'infrastructure', -3), param(countryId, 'aiAdoption', -0.01), param(countryId, 'unrest', 4), param(countryId, 'legitimacy', -2), worldChange('globalTension', 2)];
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.005);
            return 'cell arrested';
        },
    },
    {
        id: 'terror_attack', label: 'Terror Attack', category: 'violence', targets: 'any_country',
        description: 'Spectacular violence. Radicalizes the dispossessed, provokes the state.',
        cost: function () { return 50; },
        isAvailable: function (world, actor) { return (actor.militancy || 0) >= 0.8; },
        successChance: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return clamp(0.6 - country.surveillance / 180 - surveillancePowerOf(country) / 50 + mediaPowerOf(actor) / 60, 0.1, 0.8);
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'legitimacy', -5), param(countryId, 'unrest', 7), param(countryId, 'surveillance', 5), followers(countryId, actor.id, 0.004), worldChange('globalTension', 5)];
        },
        onFailure: function (world, actor, countryId) {
            changeFollowers(world, countryId, actor.id, -0.008);
            return 'plot foiled';
        },
    },
    {
        id: 'incite_revolution', label: 'Incite Revolution', category: 'violence', targets: 'any_country',
        description: 'Turn unrest into uprising.',
        cost: function () { return 55; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return country.unrest >= 55 && (country.followers[actor.id] || 0) >= 0.04;
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'unrest', 8), politics(countryId, favouriteIdeology(actor), 0.15), { kind: 'regime', countryId: countryId, key: favouriteIdeology(actor), delta: 0.3 }];
        },
        applyExpectedChanges: false,
        onSuccess: function (world, actor, countryId) {
            changeCountryParameter(world, countryId, 'unrest', { add: 8 });
            attemptRevolution(world, countryId, { bonus: 0.3 * clamp((world.countries[countryId].unrest - 45) / 40, 0, 1) * (1 - world.countries[countryId].legitimacy / 100), cause: 'uprising incited by ' + displayName(world, actor.id), preferredIdeology: favouriteIdeology(actor) });
            return '';
        },
    },
    {
        id: 'cyber_operation', label: 'Cyber Operation', category: 'violence', targets: 'any_country',
        description: 'Hack the state: networks, research labs.',
        cost: function () { return 40; },
        isAvailable: function (world, actor) { return ['cyberweapons', 'mesh_net', 'darkweb_cults'].some(function (techId) { return actor.techs.includes(techId); }); },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'infrastructure', -2), { kind: 'researchPenalty', actorId: countryId, delta: 0.15 }, param(countryId, 'legitimacy', -1)];
        },
    },
    {
        id: 'acquire_tech', label: 'Acquire Technology (Dark Web)', category: 'technology', targets: 'self',
        description: 'Buy leaked models and weights from the shadows.',
        cost: function () { return 35; },
        changes: function (world, actor) { return [{ kind: 'stolenTech', actorId: actor.id, delta: 1 }]; },
        onSuccess: function (world, actor) {
            const holderCount = {};
            for (const country of listCountries(world)) for (const techId of country.techs) holderCount[techId] = (holderCount[techId] || 0) + 1;
            const candidates = Object.keys(holderCount).filter(function (techId) {
                return holderCount[techId] >= 2 && techIsAvailableTo(world, actor.id, techId);
            });
            const techId = randomPick(world, candidates);
            if (techId) grantTech(world, actor.id, techId, 'buys');
            return techId ? TECH_BY_ID[techId].name : 'nothing for sale';
        },
    },
    {
        id: 'mercenary_contract', label: 'Mercenary Contract', category: 'violence', targets: 'any_country',
        description: 'Sell guns to a regime at war or in trouble: it gains strength, you gain a foothold.',
        cost: function () { return 30; },
        isAvailable: function (world, actor, countryId) {
            const country = world.countries[countryId];
            return actor.id === 'wagner' && (isAtWar(world, countryId) || country.unrest > 40) && country.regime !== 'democracy';
        },
        changes: function (world, actor, countryId) {
            return [param(countryId, 'military', world.countries[countryId].military * 0.06), param(countryId, 'unrest', -4), followers(countryId, actor.id, 0.006), worldChange('globalTension', 2)];
        },
    },
];

export const ACTIONS = { state: STATE_ACTIONS, corporation: CORPORATION_ACTIONS, nsa: NONSTATE_ACTIONS };

// Human-readable requirements, shown to the player when an action is locked.
const REQUIREMENTS = {
    fund_research: 'an active research project',
    research_sprint: 'an active research project',
    retraining_program: 'unemployment above its natural rate',
    seize_total_control: 'surveillance ≥ 70 and legitimacy ≥ 35',
    democratic_opening: 'at least 30% of the people supporting democracy',
    regulate_corporation: 'a corporation operating in your country',
    nationalize_corporation: 'a foreign corporation operating in your country',
    ban_movement: 'a movement with ≥ 2% followers in your country',
    espionage: 'a target holding a technology you can use',
    sanctions: 'a target outside your bloc that you are not already sanctioning',
    declare_war: 'peace for 5 years, a hostile target not at war, forces ≥ 1.2× its defence (incl. its bloc leader), fewer than 3 wars in the world',
    join_war: 'a war in which you clearly favour one side',
    sue_for_peace: 'a war you are fighting, at least 2 years old',
    sponsor_coup: 'a minor state outside your bloc with legitimacy < 45',
    color_revolution: 'an autocracy with unrest > 45',
    export_controls: 'Advanced Semiconductor Design, an economy over $1T, and a rival target (relation < −0.25)',
    lobby_government: '≥ 0.5% market share in the country',
    fund_social_program: '≥ 0.5% market share in the country',
    media_campaign: 'internet openness > 0.3',
    acquire_rival: 'a smaller rival in a market where you hold ≥ 1%',
    ai_companions: 'Generative AI, and internet openness > 0.3',
    private_army: 'Autonomous Drones, Drone Swarms or Robotic Foundation Models',
    corporate_takeover: 'a private army, ≥ 2% market share, and a non-major state with legitimacy < 35',
    protest: '≥ 2% followers in the country',
    lobby: '≥ 3% followers in the country, or a democracy',
    media_outreach: 'internet openness > 0.2',
    sabotage: 'a militant movement',
    terror_attack: 'a movement with militancy ≥ 0.8',
    incite_revolution: 'unrest ≥ 55 and ≥ 4% followers in the country',
    cyber_operation: 'Cyberweapons, Mesh Network AGI or Dark Web AGI Cults',
    mercenary_contract: 'a mercenary group, and a non-democracy at war or in unrest',
};
for (const actorType of Object.keys(ACTIONS)) {
    for (const action of ACTIONS[actorType]) action.requirement = REQUIREMENTS[action.id] || null;
}

export const ACTION_BY_ID = {};
for (const actorType of Object.keys(ACTIONS)) {
    for (const action of ACTIONS[actorType]) ACTION_BY_ID[actorType + ':' + action.id] = action;
}

export function findAction(actorType, actionId) {
    return ACTION_BY_ID[actorType + ':' + actionId] || null;
}

// ── Targets, costs, availability ───────────────────────────────────────────

export function targetsFor(world, actorId, action) {
    const actor = getActor(world, actorId);
    switch (action.targets) {
        case 'self': return [actorId];
        case 'foreign_country': return listCountries(world).filter(function (country) { return country.id !== actorId; }).map(function (country) { return country.id; });
        case 'any_country': return listCountries(world).map(function (country) { return country.id; });
        case 'own_corporation': return corporationsPresentIn(world, actorId).map(function (corporation) { return corporation.id; });
        case 'own_movement': return Object.keys(actor.followers).filter(function (nonStateId) {
            return (actor.followers[nonStateId] || 0) >= 0.02 && !world.nonStateActors[nonStateId].bannedIn[actorId];
        });
        case 'war': return world.wars.map(function (war) { return war.id; });
        default: return [];
    }
}

export function actionCost(world, actorId, action) {
    const actor = getActor(world, actorId);
    const usedThisTurn = (actor.actionsThisTurn && actor.actionsThisTurn[action.id]) || 0;
    return Math.round(action.cost(world, actor) * (1 + 0.75 * usedThisTurn));
}

export function isActionAvailable(world, actorId, action, targetId) {
    const actor = getActor(world, actorId);
    const actorType = actorTypeOf(world, actorId);
    if (world.status !== 'running') return false;
    if (actorType === 'state' && actor.ousted) return false;
    if (action.regimes && !action.regimes.includes(actor.regime)) return false;
    if (action.policy && actor.policyChangesThisTurn && actor.policyChangesThisTurn[action.policy]) return false;
    if (action.isAvailable && !action.isAvailable(world, actor, targetId)) return false;
    return true;
}

export function listAvailableActions(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const options = [];
    for (const action of ACTIONS[actorType]) {
        for (const targetId of targetsFor(world, actorId, action)) {
            if (!isActionAvailable(world, actorId, action, targetId)) continue;
            options.push({ action: action, targetId: targetId, cost: actionCost(world, actorId, action) });
        }
    }
    return options;
}

// Actions the actor cannot take right now, with the reason (for the player's interface).
export function listLockedActions(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    const actor = getActor(world, actorId);
    const locked = [];
    for (const action of ACTIONS[actorType]) {
        const anyTarget = targetsFor(world, actorId, action).some(function (targetId) { return isActionAvailable(world, actorId, action, targetId); });
        if (anyTarget) continue;
        let reason = action.requirement || 'not possible right now';
        if (action.regimes && !action.regimes.includes(actor.regime)) reason = 'only for ' + action.regimes.join(' / ') + ' governments';
        else if (action.policy && actor.policyChangesThisTurn && actor.policyChangesThisTurn[action.policy]) reason = 'this policy already changed this season';
        locked.push({ action: action, reason: reason });
    }
    return locked;
}

// ── Applying changes ────────────────────────────────────────────────────────

export function applyChanges(world, actorId, changes) {
    for (const change of changes) {
        switch (change.kind) {
            case 'param': changeCountryParameter(world, change.countryId, change.key, change.key === 'gdp' ? { multiply: 1 + change.delta } : { add: change.delta }); break;
            case 'politics': shiftPolitics(world, change.countryId, change.key, change.delta); break;
            case 'followers': changeFollowers(world, change.countryId, change.key, change.delta); break;
            case 'world': changeWorldParameter(world, change.key, { add: change.delta }); break;
            case 'share': {
                const corporation = world.corporations[change.key];
                corporation.shares[change.countryId] = clamp((corporation.shares[change.countryId] || 0) + change.delta, 0, MAXIMUM_MARKET_SHARE);
                break;
            }
            case 'bannedCorporation': world.corporations[change.key].bannedIn[change.countryId] = true; break;
            case 'bannedNonState': world.nonStateActors[change.key].bannedIn[change.countryId] = true; break;
            case 'softPower': {
                const recipients = change.toId === 'all' ? listCountries(world).map(function (country) { return country.id; }) : [change.toId];
                for (const recipientId of recipients) {
                    if (recipientId === change.fromId || !world.softPower[change.fromId]) continue;
                    world.softPower[change.fromId][recipientId] = clamp((world.softPower[change.fromId][recipientId] || 0) + change.delta, 0, 100);
                }
                break;
            }
            case 'research': {
                const researcher = getActor(world, change.actorId);
                if (researcher && researcher.research) researcher.research.progress = Math.max(0, researcher.research.progress + change.delta);
                break;
            }
            case 'sanction': world.countries[change.toId].sanctions[change.fromId] = change.delta; break;
            case 'researchPenalty': {
                const penalized = getActor(world, change.actorId);
                // A research penalty lasts a year.
                if (penalized) {
                    penalized.researchPenalty = Math.min(0.6, (penalized.researchPenalty || 0) + change.delta);
                    penalized.researchPenaltyEndTurn = world.turn + TURNS_PER_YEAR;
                }
                break;
            }
            case 'blocPull': {
                const target = world.countries[change.toId];
                const pull = (world.softPower[change.fromId][change.toId] || 0) / 100 + relationBetweenStates(world, change.fromId, change.toId) * 0.3;
                if (relationBetweenStates(world, change.fromId, change.toId) > -0.1 && nextRandom(world) < clamp(pull * 0.35, 0, 0.4)) {
                    target.bloc = change.fromId;
                    addLogEntry(world, { kind: 'diplomacy', actorId: change.fromId, targetId: change.toId, importance: 2, text: displayName(world, change.toId) + ' joins the ' + displayName(world, change.fromId) + ' bloc' });
                }
                break;
            }
            case 'privateArmy': world.corporations[actorId].privateArmy += change.delta; break;
            case 'repressionDebt': world.countries[change.countryId].repressionDebt = (world.countries[change.countryId].repressionDebt || 0) + change.delta; break;
            case 'allCountries':
                for (const country of listCountries(world)) changeCountryParameter(world, country.id, change.key, { add: change.delta });
                break;
            default: break;
        }
    }
}

// A market saturates: every further corporation acting on the same country this turn moves it less.
export function corporateSaturation(world, countryId) {
    const country = world.countries[countryId];
    return country ? 1 / (1 + 0.4 * (country.corporateActionsThisTurn || 0)) : 1;
}

function saturateCorporateChanges(world, actorType, targetId, changes) {
    const country = world.countries[targetId];
    if (actorType !== 'corporation' || !country) return changes;
    const factor = corporateSaturation(world, targetId);
    country.corporateActionsThisTurn = (country.corporateActionsThisTurn || 0) + 1;
    return changes.map(function (change) {
        return change.kind === 'param' && change.countryId === targetId ? Object.assign({}, change, { delta: change.delta * factor }) : change;
    });
}

// Executes an action for an actor. Returns { ok, success, text } — ok=false when not allowed.
export function performAction(world, actorId, actionId, targetId) {
    const actorType = actorTypeOf(world, actorId);
    const action = findAction(actorType, actionId);
    const actor = getActor(world, actorId);
    if (!action) return { ok: false, text: 'unknown action ' + actionId };
    const resolvedTarget = action.targets === 'self' ? actorId : targetId;
    if (!targetsFor(world, actorId, action).some(function (candidate) { return String(candidate) === String(resolvedTarget); })) {
        return { ok: false, text: 'invalid target' };
    }
    const typedTarget = action.targets === 'war' ? Number(resolvedTarget) : resolvedTarget;
    if (!isActionAvailable(world, actorId, action, typedTarget)) return { ok: false, text: 'not available' };
    const cost = actionCost(world, actorId, action);
    if (actor.powerPoints < cost) return { ok: false, text: 'not enough power points' };

    actor.powerPoints -= cost;
    actor.actionsThisTurn = actor.actionsThisTurn || {};
    actor.actionsThisTurn[action.id] = (actor.actionsThisTurn[action.id] || 0) + 1;
    if (action.policy) {
        actor.policyChangesThisTurn = actor.policyChangesThisTurn || {};
        actor.policyChangesThisTurn[action.policy] = true;
    }

    const chance = action.successChance ? action.successChance(world, actor, typedTarget) : 1;
    const success = nextRandom(world) < chance;
    let detail = '';
    if (success) {
        if (action.applyExpectedChanges !== false) applyChanges(world, actorId, saturateCorporateChanges(world, actorType, typedTarget, action.changes(world, actor, typedTarget)));
        if (action.onSuccess) detail = action.onSuccess(world, actor, typedTarget) || '';
    } else if (action.onFailure) {
        detail = action.onFailure(world, actor, typedTarget) || '';
    }

    const targetLabel = action.targets === 'self' ? '' : action.targets === 'war' ? ' (war #' + typedTarget + ')' : ' → ' + displayName(world, String(typedTarget));
    const text = displayName(world, actorId) + ': ' + action.label + targetLabel + (success ? '' : ' — failed') + (detail ? ' (' + detail + ')' : '');
    world.stats.actions.push({ turn: world.turn, actorId: actorId, actionId: action.id, targetId: typedTarget, success: success, cost: cost });
    addLogEntry(world, { kind: 'action', actorId: actorId, targetId: typedTarget, actionId: action.id, success: success, importance: 0, text: text });
    return { ok: true, success: success, text: text, cost: cost };
}
