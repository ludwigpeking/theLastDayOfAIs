// Victory conditions. Every playable role has its own objective: a short list of conditions, each with a
// progress between 0 and 1. The game is won the moment all of them hold at the end of a season.
// When the game ends another way (time, a terminal world event, the fall of the player's regime),
// judgeOutcome() turns the progress into a verdict.
import {
    listCountries, corporationFootprint, globalFollowers, getActor, actorTypeOf, clamp, addLogEntry, calendarDate, START_YEAR, TURNS_PER_YEAR,
} from './world.js';
import { sumMechanic } from './techMechanics.js';
import { blocStandingOf, creedSeasonsOf } from './factions.js';
import { rivalsOf } from './rivalry.js';
import { machineSharesOf } from './machines.js';

const RIVAL_VICTORY_GRACE_YEARS = 3;
// The reckoning: nobody has won until the world has faced what it built.
const RECKONING_YEARS_WITH_MACHINES = 4;       // years the third pole must have existed
const RECKONING_LATEST_YEAR = START_YEAR + 18; // if no machine state has appeared by this year, the question is closed
const HOSTILE_MACHINE_SHARE_LIMIT = 0.1;       // share of the world economy a Sovereign machine may hold in a won world
export const FREE_WORLD_POPULATION_SHARE = 0.7;
export const FREE_WORLD_POPULATION_SHARE_FOR_ALLIES = 0.62;

export const MARS_PROGRAM_STAGES = 5;
export const CAPTURE_INFLUENCE = 60;
export const CLIENT_DEPENDENCE = 100;

// ── World measures ──────────────────────────────────────────────────────────

export function worldGdpOf(world) {
    let total = 0;
    for (const country of listCountries(world)) total += country.gdp;
    return total;
}

export function worldPopulationOf(world) {
    let total = 0;
    for (const country of listCountries(world)) total += country.population;
    return total;
}

// Rule without consent: human autocracies, and machines that prey on people. A Guardian or Recluse machine is neither free nor an autocracy.
export function isAutocracy(country) {
    if (country.machineRule) return country.machineRule.disposition === 'sovereign';
    return country.regime === 'authoritarian' || country.regime === 'totalitarian';
}
export function isFree(country) {
    return !country.machineRule && (country.regime === 'democracy' || country.regime === 'alib');
}

// Share of the world's people who live under a government they can remove.
export function freePopulationShareOf(world) {
    let freePopulation = 0;
    for (const country of listCountries(world)) if (isFree(country)) freePopulation += country.population;
    return freePopulation / worldPopulationOf(world);
}

// { faced, status } — whether the last question of the game has been put to the world yet, and how it stands.
export function reckoningOf(world) {
    const machinesSince = world.machines && world.machines.firstTurn ? world.machines.firstTurn : 0;
    const yearsWithMachines = machinesSince ? (world.turn - machinesSince) / TURNS_PER_YEAR : 0;
    const sovereignShare = machineSharesOf(world).sovereign;
    const sovereignContained = sovereignShare < HOSTILE_MACHINE_SHARE_LIMIT;
    let faced = false;
    let status = '';
    if (machinesSince) {
        faced = yearsWithMachines >= RECKONING_YEARS_WITH_MACHINES;
        status = faced ? 'the machine states have been faced' : 'machine states have existed for ' + yearsWithMachines.toFixed(1) + ' of ' + RECKONING_YEARS_WITH_MACHINES + ' years';
    } else if (calendarDate(world) >= RECKONING_LATEST_YEAR) {
        faced = true;
        status = 'the machines never took a state';
    } else {
        status = 'not yet: no machine state so far (the question closes in ' + RECKONING_LATEST_YEAR + ' if none appears)';
    }
    if (!sovereignContained) status += ' — Sovereign machines hold ' + Math.round(100 * sovereignShare) + '% of the world economy (must be under ' + Math.round(100 * HOSTILE_MACHINE_SHARE_LIMIT) + '%)';
    const progress = faced ? 1 : machinesSince ? clamp(yearsWithMachines / RECKONING_YEARS_WITH_MACHINES, 0, 1)
        : clamp((calendarDate(world) - START_YEAR) / (RECKONING_LATEST_YEAR - START_YEAR), 0, 0.95);
    return {
        id: 'reckoning', label: 'The reckoning: the world has faced its machines, and no Sovereign machine holds a tenth of it',
        faced: faced, met: faced && sovereignContained, progress: faced && !sovereignContained ? 0.5 : progress, status: status,
    };
}

export function autocraciesOf(world) {
    return listCountries(world).filter(isAutocracy);
}

// How close a regime is to falling, 0 (solid) … 1 (about to go): its people's belief in democracy,
// its lack of legitimacy, and the anger in its streets.
export function regimeFragility(country) {
    return clamp(
        0.45 * Math.min(1, country.politics.democracy / 0.5)
        + 0.35 * clamp((65 - country.legitimacy) / 40, 0, 1)
        + 0.20 * clamp((country.unrest - 30) / 40, 0, 1), 0, 1);
}

// Progress toward a world with at most `allowedCount` autocracies: every regime fallen counts in full,
// every regime still standing counts for part of its fragility — so the work of undermining one shows.
function autocracyRollbackProgress(world, allowedCount) {
    const startCount = world.victoryBaseline.autocracyCount;
    const remaining = autocraciesOf(world);
    if (remaining.length <= allowedCount) return 1;
    let fragilitySum = 0;
    for (const autocracy of remaining) fragilitySum += regimeFragility(autocracy);
    const fallen = startCount - remaining.length;
    return clamp((fallen + 0.5 * fragilitySum) / Math.max(1, startCount - allowedCount), 0, 0.97);
}

function gdpWeightedMeanOf(world, parameterName) {
    let weightedSum = 0;
    let gdpSum = 0;
    for (const country of listCountries(world)) { weightedSum += country[parameterName] * country.gdp; gdpSum += country.gdp; }
    return weightedSum / gdpSum;
}

function populationWeightedMeanOf(world, parameterName) {
    let weightedSum = 0;
    let populationSum = 0;
    for (const country of listCountries(world)) { weightedSum += country[parameterName] * country.population; populationSum += country.population; }
    return weightedSum / populationSum;
}

export function followerShareOfWorld(world, nonStateId) {
    return globalFollowers(world, nonStateId) / worldPopulationOf(world);
}

// ── Spheres: the client states of an autocracy ─────────────────────────────

// Countries a state rules through others: its bloc and the client regimes it installed or bought.
export function sphereMembersOf(world, stateId) {
    return listCountries(world).filter(function (country) {
        return country.id !== stateId && (country.patron === stateId || country.bloc === stateId);
    });
}

export function clientStatesOf(world, stateId) {
    return listCountries(world).filter(function (country) { return country.patron === stateId; });
}

// Share of the world economy inside a state's sphere (itself included).
export function sphereShareOf(world, stateId) {
    const state = world.countries[stateId];
    if (!state) return 0;
    let sphereGdp = state.gdp;
    for (const member of sphereMembersOf(world, stateId)) sphereGdp += member.gdp;
    return sphereGdp / worldGdpOf(world);
}

// ── Corporate power ────────────────────────────────────────────────────────

export function capturedCountriesOf(world, corporation) {
    return listCountries(world).filter(function (country) {
        return ((corporation.influence || {})[country.id] || 0) >= CAPTURE_INFLUENCE && !corporation.bannedIn[country.id];
    });
}

// For the objective, no single government counts for more than this share of the world economy:
// owning one capital, however great, is not owning the world.
const CAPTURED_SHARE_CAP_PER_GOVERNMENT = 0.15;
export function capturedReachOf(world, corporation) {
    const worldGdp = worldGdpOf(world);
    let reach = 0;
    for (const country of capturedCountriesOf(world, corporation)) reach += Math.min(CAPTURED_SHARE_CAP_PER_GOVERNMENT, country.gdp / worldGdp);
    return reach;
}

export function capturedGdpShareOf(world, corporation) {
    let capturedGdp = 0;
    for (const country of capturedCountriesOf(world, corporation)) capturedGdp += country.gdp;
    return capturedGdp / worldGdpOf(world);
}

export function footprintShareOf(world, corporation) {
    return corporationFootprint(world, corporation) / worldGdpOf(world);
}

function largestRivalFootprint(world, corporation) {
    let largest = 0;
    for (const rival of Object.values(world.corporations)) {
        if (rival.id !== corporation.id) largest = Math.max(largest, corporationFootprint(world, rival));
    }
    return largest;
}

// ── Baseline (captured once, when the game starts) ─────────────────────────

export function captureVictoryBaseline(world) {
    const followerShares = {};
    for (const nonStateId of Object.keys(world.nonStateActors)) followerShares[nonStateId] = followerShareOfWorld(world, nonStateId);
    const gdpByCountry = {};
    const militaryByCountry = {};
    for (const country of listCountries(world)) { gdpByCountry[country.id] = country.gdp; militaryByCountry[country.id] = country.military; }
    const weightByCountry = {};
    for (const country of listCountries(world)) weightByCountry[country.id] = blocStandingOf(world, country.id).ownWeight;
    const footprintByCorporation = {};
    for (const corporation of Object.values(world.corporations)) footprintByCorporation[corporation.id] = corporationFootprint(world, corporation);
    world.victoryBaseline = {
        autocracyCount: autocraciesOf(world).length,
        freePopulationShare: freePopulationShareOf(world),
        autocracyGdpShare: autocraciesOf(world).reduce(function (sum, country) { return sum + country.gdp; }, 0) / worldGdpOf(world),
        freeStateCount: listCountries(world).length - autocraciesOf(world).length,
        meanTradition: populationWeightedMeanOf(world, 'tradition'),
        meanAiPolicy: gdpWeightedMeanOf(world, 'aiPolicy'),
        meanOpenness: populationWeightedMeanOf(world, 'internetOpenness'),
        worldGdp: worldGdpOf(world),
        followerShares: followerShares,
        gdpByCountry: gdpByCountry,
        militaryByCountry: militaryByCountry,
        weightByCountry: weightByCountry,
        footprintByCorporation: footprintByCorporation,
    };
}

// ── Condition helpers ───────────────────────────────────────────────────────

function percentText(fraction, digits) {
    return (100 * fraction).toFixed(digits === undefined ? 0 : digits) + '%';
}

// A quantity that must rise from where it started to a target.
function risingCondition(conditionId, label, current, start, target, statusText) {
    const span = target - start;
    const progress = span <= 0 ? (current >= target ? 1 : 0) : clamp((current - start) / span, 0, 1);
    return { id: conditionId, label: label, progress: current >= target ? 1 : progress, met: current >= target, status: statusText };
}

// A quantity that must fall from where it started to a target.
function fallingCondition(conditionId, label, current, start, target, statusText) {
    const span = start - target;
    const progress = span <= 0 ? (current <= target ? 1 : 0) : clamp((start - current) / span, 0, 1);
    return { id: conditionId, label: label, progress: current <= target ? 1 : progress, met: current <= target, status: statusText };
}

function flagCondition(conditionId, label, isMet, statusText) {
    return { id: conditionId, label: label, progress: isMet ? 1 : 0, met: isMet, status: statusText };
}

function survivalCondition(world, country, ideologyLabel) {
    const holds = !country.ousted;
    return flagCondition('survive', 'Your ' + ideologyLabel + ' government stays in power', holds,
        holds ? 'legitimacy ' + Math.round(country.legitimacy) + ', unrest ' + Math.round(country.unrest) : 'fallen');
}

function aiControlCondition(world, riskCeiling) {
    const risk = world.globals.aiRisk;
    return {
        id: 'ai_control', label: 'AI under control: world AI risk at or below ' + riskCeiling,
        progress: risk <= riskCeiling ? 1 : clamp(1 - (risk - riskCeiling) / (100 - riskCeiling), 0, 1), met: risk <= riskCeiling,
        status: 'AI risk ' + (risk > riskCeiling && risk < riskCeiling + 1 ? risk.toFixed(1) : Math.round(risk)),
    };
}

// The shared objective of the democracies: a share of humanity living under governments it can remove.
function freePeoplesCondition(world, targetShare) {
    const share = freePopulationShareOf(world);
    const startShare = world.victoryBaseline.freePopulationShare === undefined ? Math.min(share, 0.5) : world.victoryBaseline.freePopulationShare;
    return risingCondition('free_peoples', percentText(targetShare) + ' of humanity lives under elected government (' + percentText(startShare) + ' at the start)',
        share, Math.min(startShare, targetShare - 0.1), targetShare, percentText(share, 1) + ' now');
}

function sphereTargetFor(country, majorTarget, minorTarget) {
    return country.type === 'major' ? majorTarget : minorTarget;
}


export const CREED_VICTORY_SEASONS = 20;
const CREED_VICTORY_OWN_PROGRESS = 0.5;

// ── Objectives of states ────────────────────────────────────────────────────

const STATE_OBJECTIVES = {
    democracy: {
        title: 'THE FREE WORLD',
        summary: 'You do not fight for yourself. Most of humanity lives under governments it can remove, and artificial intelligence stays under human command. Every democracy shares this objective and wins with you.',
        hint: 'Regimes fall to revolution (unrest above ~55 with low legitimacy), to a negotiated transition (half the people for democracy and legitimacy under 50), to a color revolution, or to a lost war. Every regime that falls sends a wave through the others; the fall of a great power dissolves its bloc and shakes them all, and so does its defeat in war. Autocracies rot from inside — sanctions stall their research and drive out their talent, slow growth costs them legitimacy, and their factions turn on a weak ruler. Sanctions and export controls starve them; soft power and dissidents turn their people. Safety technologies and treaties keep AI risk down.',
        conditions: function (world, country) {
            return [
                survivalCondition(world, country, 'democratic'),
                freePeoplesCondition(world, FREE_WORLD_POPULATION_SHARE),
                aiControlCondition(world, 45),
            ];
        },
    },
    authoritarian: {
        title: 'THE SOVEREIGN ORDER',
        summary: 'Your regime endures, commands a sphere of client states, and is accepted at home.',
        hint: 'Your sphere is your bloc plus your clients. States become clients when their dependence on you reaches 100: security pacts, loans, sponsored coups and won wars build it. At home, growth, welfare and propaganda carry legitimacy; crackdowns buy calm on credit.',
        conditions: function (world, country) {
            const sphereTarget = sphereTargetFor(country, 0.24, 0.08);
            const sphereShare = sphereShareOf(world, country.id);
            const startShare = world.victoryBaseline.gdpByCountry[country.id] / world.victoryBaseline.worldGdp;
            const orderHolds = country.legitimacy >= 60 && country.unrest <= 30;
            return [
                survivalCondition(world, country, 'authoritarian'),
                risingCondition('sphere', 'Your sphere holds ' + percentText(sphereTarget) + ' of the world economy', sphereShare, Math.min(startShare, sphereTarget * 0.6), sphereTarget,
                    percentText(sphereShare, 1) + ' — ' + clientStatesOf(world, country.id).length + ' client state(s)'),
                {
                    id: 'order', label: 'Order at home: legitimacy 60 or more, unrest 30 or less',
                    progress: orderHolds ? 1 : 0.5 * clamp(country.legitimacy / 60, 0, 1) + 0.5 * clamp((100 - country.unrest) / 70, 0, 1) * 0.9,
                    met: orderHolds, status: 'legitimacy ' + Math.round(country.legitimacy) + ', unrest ' + Math.round(country.unrest),
                },
            ];
        },
    },
    totalitarian: {
        title: 'THE PUPPET THRONE',
        summary: 'Survive — and rule the world economy through puppets.',
        hint: 'Clients are made, not persuaded: sponsor coups in weak states, export your surveillance stack to nervous autocrats, win wars. Each client pays tribute in power points every season. A client is lost when its regime falls.',
        conditions: function (world, country) {
            const sphereTarget = sphereTargetFor(country, 0.32, 0.12);
            const sphereShare = sphereShareOf(world, country.id);
            const startShare = world.victoryBaseline.gdpByCountry[country.id] / world.victoryBaseline.worldGdp;
            return [
                survivalCondition(world, country, 'totalitarian'),
                risingCondition('sphere', 'Your puppets and you hold ' + percentText(sphereTarget) + ' of the world economy', sphereShare, Math.min(startShare, sphereTarget * 0.5), sphereTarget,
                    percentText(sphereShare, 1) + ' — ' + clientStatesOf(world, country.id).length + ' puppet state(s)'),
            ];
        },
    },
    minor_democracy: {
        title: 'THE INDISPENSABLE ALLY',
        summary: 'You cannot free the world alone. Be the ally the free world could not have won without — and grow rich in its shelter. The cause is shared: you win when free peoples are the clear majority and you did your part.',
        hint: 'Contribution comes from what you do for the cause: sanctions, sheltering exiles, hosting bases, helping dissidents, joining your bloc’s wars (and being at the table when they are won). Stay out of quarrels for two years and your economy compounds faster (low profile). Join a war late, on the winning side, and collect the spoils.',
        conditions: function (world, country) {
            const growth = country.gdp / world.victoryBaseline.gdpByCountry[country.id];
            const contribution = country.contribution || 0;
            return [
                survivalCondition(world, country, 'democratic'),
                freePeoplesCondition(world, FREE_WORLD_POPULATION_SHARE_FOR_ALLIES),
                risingCondition('contribution', 'Sixty points of contribution to the cause', contribution, 0, 60, Math.round(contribution) + ' points'),
                risingCondition('wealth', 'Your economy has grown by 30%', growth, 1, 1.3, '×' + growth.toFixed(2)),
            ];
        },
    },
    minor_autocracy: {
        title: 'THE SECOND CHAIR',
        summary: 'You will never be the great power. Become the one it cannot do without — second in its order, and its heir if it falls.',
        hint: 'Your weight is your army, your economy and everything your clients bring. Stay out of quarrels and grow (low profile), extract aid from rival patrons, or prop up shaky regimes until they are yours. Watch your own factions: every action feeds one of them, and a strong, disloyal faction moves against you. If your patron falls or is beaten, its clients are free — and looking for a new master.',
        conditions: function (world, country) {
            const standing = blocStandingOf(world, country.id);
            const ideologyLabel = (world.player && world.player.id === country.id && world.player.ideology) || country.regime;
            const weightGrowth = standing.ownWeight / Math.max(1, (world.victoryBaseline.weightByCountry || {})[country.id] || standing.ownWeight);
            return [
                survivalCondition(world, country, ideologyLabel),
                {
                    id: 'standing', label: 'Second place, or first, among the states of your bloc',
                    progress: standing.rank <= 2 ? 1 : clamp(standing.ownWeight / Math.max(1, standing.secondWeight), 0, 0.95), met: standing.rank <= 2,
                    status: 'rank ' + standing.rank + ' of ' + standing.groupSize + ' — weight ' + Math.round(standing.ownWeight) + ' against ' + Math.round(standing.secondWeight),
                },
                risingCondition('order', 'Legitimacy of 55 or more at home', country.legitimacy, 30, 55, 'legitimacy ' + Math.round(country.legitimacy)),
                risingCondition('rise', 'Your weight is one and a half times what it was at the start', weightGrowth, 1, 1.5, '×' + weightGrowth.toFixed(2)),
            ];
        },
    },
    alib: {
        title: 'THE OPEN HAVEN',
        summary: 'Stay free of any master, grow rich on the machine age, and see your model copied.',
        hint: 'Charters and open networks draw corporations and growth; automation drives the economy but empties the old trades. Other states turn anarcho-liberal when their people believe in it — soft power and example do that.',
        conditions: function (world, country) {
            const growth = country.gdp / world.victoryBaseline.gdpByCountry[country.id];
            const havenCount = listCountries(world).filter(function (candidate) { return candidate.regime === 'alib'; }).length;
            return [
                survivalCondition(world, country, 'anarcho-liberal'),
                risingCondition('wealth', 'Your economy doubles', growth, 1, 2, '×' + growth.toFixed(2)),
                risingCondition('adoption', 'AI runs 45% of your economy', country.aiAdoption, 0.05, 0.45, percentText(country.aiAdoption)),
                risingCondition('model', 'Three states live by the anarcho-liberal model', havenCount, 1, 3, havenCount + ' state(s)'),
            ];
        },
    },
};

// ── Objective of corporations ───────────────────────────────────────────────

const CORPORATION_OBJECTIVE = {
    title: 'DOMINION',
    summary: 'Own the world economy and the governments that are supposed to regulate it.',
    hint: 'Footprint = your market share × GDP in every country. A government is captured when your influence there reaches ' + CAPTURE_INFLUENCE + ': lobbying, social programs, media and the revolving door build it, each adding less the more you already hold and the larger the economy; it fades without upkeep, fastest in the largest states. Captured governments cannot ban or break you up, and pay you rent.',
    conditions: function (world, corporation) {
        const footprintShare = footprintShareOf(world, corporation);
        const startShare = world.victoryBaseline.footprintByCorporation[corporation.id] / world.victoryBaseline.worldGdp;
        const rivalFootprint = largestRivalFootprint(world, corporation);
        const leadRatio = corporationFootprint(world, corporation) / Math.max(1, rivalFootprint);
        const capturedShare = capturedReachOf(world, corporation);
        return [
            risingCondition('economy', 'Your footprint is 12% of the world economy', footprintShare, Math.min(startShare, 0.02), 0.12, percentText(footprintShare, 1)),
            risingCondition('supremacy', 'You are 1.3 times the size of your largest rival', leadRatio, 0.3, 1.3, '×' + leadRatio.toFixed(2)),
            risingCondition('politics', 'Captured governments rule 16% of the world economy (no single one counts for more than 15%)', capturedShare, 0, 0.16,
                percentText(capturedShare, 1) + ' — ' + (capturedCountriesOf(world, corporation).map(function (country) { return country.flag; }).join(' ') || 'no government yet at ' + CAPTURE_INFLUENCE + ' influence')),
        ];
    },
};

// ── Objectives of non-state actors: each its own ───────────────────────────

function enemyRegimesToppled(world, nonStateActor) {
    const enemies = nonStateActor.enemies || [];
    return world.stats.regimeChanges.filter(function (change) { return enemies.includes(change.countryId); }).length;
}

function regimesInstalledBy(world, actorId) {
    return world.stats.regimeChanges.filter(function (change) { return change.instigatorId === actorId; }).length;
}

function islamicHeartland(world) {
    return listCountries(world).filter(function (country) { return (country.followers.islamic || 0) >= 0.4; });
}

const NONSTATE_OBJECTIVES = {
    catholic: {
        title: 'DIGNITAS HUMANA',
        summary: 'The human person stays sacred: the faithful grow, the old bonds hold, and the machine is restrained.',
        hint: 'Anomie fills churches: recruit and serve where tradition is crumbling and work is gone. Charity and lobbying rebuild tradition; lobbying pulls AI policy toward restraint.',
        conditions: function (world) {
            const baseline = world.victoryBaseline;
            const share = followerShareOfWorld(world, 'catholic');
            const tradition = populationWeightedMeanOf(world, 'tradition');
            const aiPolicy = gdpWeightedMeanOf(world, 'aiPolicy');
            const traditionFloor = 0.8 * baseline.meanTradition;
            return [
                risingCondition('faithful', 'A quarter of humanity keeps the faith', share, baseline.followerShares.catholic, 0.25, percentText(share, 1)),
                {
                    id: 'tradition', label: 'World tradition holds above ' + Math.round(traditionFloor) + ' (it starts at ' + Math.round(baseline.meanTradition) + ')',
                    progress: tradition >= traditionFloor ? 1 : clamp(tradition / traditionFloor, 0, 1) * 0.9, met: tradition >= traditionFloor, status: 'tradition ' + tradition.toFixed(1),
                },
                fallingCondition('restraint', 'The world restrains AI: mean AI policy at or below 0.30', aiPolicy, baseline.meanAiPolicy, 0.30, 'AI policy ' + aiPolicy.toFixed(2)),
            ];
        },
    },
    islamic: {
        title: 'THE UMMAH ENDURES',
        summary: 'The lands of the faithful stay governed by tradition while the machine age breaks over them.',
        hint: 'Your heartland is where you hold 40% or more. Keep tradition there at 50 or higher and AI policy at or below 0.3: lobby, serve, preach. Then carry the faith outward.',
        conditions: function (world) {
            const baseline = world.victoryBaseline;
            const heartland = islamicHeartland(world);
            const guarded = heartland.filter(function (country) { return country.tradition >= 50 && country.aiPolicy <= 0.3; });
            const share = followerShareOfWorld(world, 'islamic');
            return [
                risingCondition('guarded', 'Three lands of the faithful are guarded: tradition 50+, AI policy 0.3 or less', guarded.length, 0, 3,
                    guarded.length + ' of ' + heartland.length + ' heartland states'),
                risingCondition('faithful', 'The ummah is 23% of humanity', share, baseline.followerShares.islamic, 0.23, percentText(share, 1)),
            ];
        },
    },
    buddhist: {
        title: 'THE MIDDLE WAY',
        summary: 'A world that has put down its worst weapons, at ease with itself — and more people on the path.',
        hint: 'You cannot stop every quarrel, but the great violence can end: no world war, no nuclear weapon used. Wars end when a belligerent tires or the world calms. Charity lowers unrest, and a regime that is not in trouble at home does not reach for its old quarrels. You cannot fight, so you must be everywhere.',
        conditions: function (world) {
            const baseline = world.victoryBaseline;
            // Years since the last world war or nuclear strike (counted from the start of the game if there was none).
            const lastCatastropheTurn = world.worldWar ? world.turn : (world.stats.lastCatastropheTurn || 0);
            const quietYears = (world.turn - lastCatastropheTurn) / TURNS_PER_YEAR;
            const peaceHolds = quietYears >= 3 && world.wars.length <= 1;
            const tension = world.globals.globalTension;
            const share = followerShareOfWorld(world, 'buddhist');
            return [
                {
                    id: 'peace', label: 'Three years without a world war or a nuclear strike, and at most one war raging',
                    progress: peaceHolds ? 1 : 0.6 * clamp(quietYears / 3, 0, 1) + 0.3 * clamp(1 - (world.wars.length - 1) / 3, 0, 1), met: peaceHolds,
                    status: (world.worldWar ? 'a world war is being fought' : quietYears.toFixed(1) + ' quiet year(s)') + ', ' + world.wars.length + ' war(s) raging',
                },
                fallingCondition('calm', 'Global tension at or below 40', tension, 60, 40, 'tension ' + Math.round(tension)),
                risingCondition('sangha', 'Seven percent of humanity on the path', share, baseline.followerShares.buddhist, 0.07, percentText(share, 1)),
            ];
        },
    },
    opensoc: {
        title: 'THE OPEN WORLD',
        summary: 'Autocracy becomes the exception, total states vanish, and the networks open.',
        hint: 'You hold no army: you turn peoples. Media outreach shifts opinion toward democracy; protests and incitement topple regimes where unrest is high and you have followers; the networks open as free governments multiply.',
        conditions: function (world) {
            const baseline = world.victoryBaseline;
            const remaining = autocraciesOf(world).length;
            const totalStates = listCountries(world).filter(function (country) { return country.regime === 'totalitarian'; }).length;
            const openness = populationWeightedMeanOf(world, 'internetOpenness');
            const totalMajor = listCountries(world).some(function (country) { return country.regime === 'totalitarian' && country.type === 'major'; });
            return [
                {
                    id: 'autocracies', label: 'No more than six autocracies remain (started with ' + baseline.autocracyCount + ')',
                    progress: autocracyRollbackProgress(world, 6), met: remaining <= 6, status: remaining + ' left',
                },
                flagCondition('no_total', 'No great power is totalitarian, and at most one total state is left', totalStates <= 1 && !totalMajor, totalStates + ' left' + (totalMajor ? ', a great power among them' : '')),
                risingCondition('open', 'The world’s internet is open: mean openness 0.68', openness, baseline.meanOpenness, 0.68, openness.toFixed(2)),
            ];
        },
    },
    mars: {
        title: 'LEAVE THE CRADLE',
        summary: 'Build the Mars Program stage by stage, in a world that has chosen acceleration.',
        hint: 'The Mars Program is five stages, each a large payment that needs followers, technologies and a world AGI level. Media campaigns and lobbying push governments to accelerate; your followers grow where AI adoption is high.',
        conditions: function (world, nonStateActor) {
            const baseline = world.victoryBaseline;
            const stage = nonStateActor.programStage || 0;
            const aiPolicy = gdpWeightedMeanOf(world, 'aiPolicy');
            const share = followerShareOfWorld(world, 'mars');
            return [
                risingCondition('program', 'The Mars Program is complete (five stages)', stage, 0, MARS_PROGRAM_STAGES, 'stage ' + stage + ' of ' + MARS_PROGRAM_STAGES),
                risingCondition('acceleration', 'The world accelerates: mean AI policy 0.5 or more', aiPolicy, baseline.meanAiPolicy, 0.5, 'AI policy ' + aiPolicy.toFixed(2)),
                risingCondition('believers', 'Four percent of humanity believes in the frontier', share, baseline.followerShares.mars, 0.04, percentText(share, 1)),
            ];
        },
    },
    green: {
        title: 'THE GREAT PAUSE',
        summary: 'Humanity stops the machine in time: AI is restricted worldwide and the risk recedes.',
        hint: 'Your movement grows with every layoff. Protests and lobbying pull AI policy down; sabotage slows adoption but brings bans. If the world signs the Butlerian Accord, you have won outright.',
        conditions: function (world) {
            const baseline = world.victoryBaseline;
            const aiPolicy = gdpWeightedMeanOf(world, 'aiPolicy');
            const share = followerShareOfWorld(world, 'green');
            return [
                fallingCondition('pause', 'The world restricts AI: mean AI policy at or below 0.30', aiPolicy, baseline.meanAiPolicy, 0.30, 'AI policy ' + aiPolicy.toFixed(2)),
                aiControlCondition(world, 50),
                risingCondition('movement', 'Seven percent of humanity marches with you', share, baseline.followerShares.green, 0.07, percentText(share, 1)),
            ];
        },
    },
    wagner: {
        title: 'KINGMAKERS',
        summary: 'A world that cannot keep order without you: contracts everywhere, and regimes that owe you their chairs.',
        hint: 'Mercenary contracts give footholds in states at war or in unrest. Incite uprisings where you hold 4% and unrest is high: every regime you install counts. Tension is your market.',
        conditions: function (world, nonStateActor) {
            const footholds = listCountries(world).filter(function (country) { return (country.followers.wagner || 0) >= 0.04; }).length;
            const installed = regimesInstalledBy(world, nonStateActor.id);
            const tension = world.globals.globalTension;
            return [
                risingCondition('footholds', 'Footholds (4% or more) in ten states', footholds, 5, 10, footholds + ' state(s)'),
                risingCondition('installed', 'Three regimes installed by your uprisings', installed, 0, 3, installed + ' regime(s)'),
                risingCondition('market', 'A frightened world: global tension 50 or more', tension, 30, 50, 'tension ' + Math.round(tension)),
            ];
        },
    },
    alqaeda: {
        title: 'THE LONG WAR',
        summary: 'Break the legitimacy of the West, bring down one of its governments, and swell the ranks.',
        hint: 'Terror and sabotage wound legitimacy and provoke surveillance; recruits come from the unemployed and uprooted. Surveillance states are hard targets — strike where the watchers are weak.',
        conditions: function (world, nonStateActor) {
            const baseline = world.victoryBaseline;
            const enemies = (nonStateActor.enemies || []).map(function (enemyId) { return world.countries[enemyId]; }).filter(Boolean);
            const meanLegitimacy = enemies.reduce(function (sum, country) { return sum + country.legitimacy; }, 0) / Math.max(1, enemies.length);
            const toppled = enemyRegimesToppled(world, nonStateActor);
            const share = followerShareOfWorld(world, 'alqaeda');
            return [
                fallingCondition('legitimacy', 'The enemy governments are hollow: mean legitimacy 40 or less', meanLegitimacy, 55, 40,
                    'mean legitimacy ' + Math.round(meanLegitimacy) + ' (' + enemies.map(function (country) { return country.flag; }).join(' ') + ')'),
                risingCondition('toppled', 'One enemy government has fallen', toppled, 0, 1, toppled + ' fallen'),
                risingCondition('ranks', 'Five percent of humanity in the ranks', share, baseline.followerShares.alqaeda, 0.05, percentText(share, 1)),
            ];
        },
    },
};

// ── Public API ──────────────────────────────────────────────────────────────

export function objectiveDefinitionFor(world, actorId) {
    const actorType = actorTypeOf(world, actorId);
    if (actorType === 'state') {
        const isPlayerState = world.player && world.player.id === actorId && world.player.ideology;
        const ideology = isPlayerState ? world.player.ideology : world.countries[actorId].regime;
        const isMinor = world.countries[actorId].type === 'minor';
        if (isMinor && ideology === 'democracy') return STATE_OBJECTIVES.minor_democracy;
        if (isMinor && (ideology === 'authoritarian' || ideology === 'totalitarian')) return STATE_OBJECTIVES.minor_autocracy;
        return STATE_OBJECTIVES[ideology];
    }
    if (actorType === 'corporation') return CORPORATION_OBJECTIVE;
    return NONSTATE_OBJECTIVES[actorId] || null;
}

// { title, summary, hint, conditions: [{ id, label, progress, met, status }], progress, achieved }
export function evaluateObjective(world, actorId) {
    const definition = objectiveDefinitionFor(world, actorId);
    if (!definition) return null;
    if (!world.victoryBaseline) captureVictoryBaseline(world);
    const conditions = definition.conditions(world, getActor(world, actorId));
    let progressSum = 0;
    let allMet = true;
    for (const condition of conditions) { progressSum += condition.progress; if (!condition.met) allMet = false; }
    // Every movement has a second road: a great power that takes its creed and keeps it for three years.
    let alternative = null;
    let creedHeld = false;
    if (actorTypeOf(world, actorId) === 'nsa') {
        const creedSeasons = creedSeasonsOf(world, actorId);
        const ownProgress = progressSum / conditions.length;
        creedHeld = creedSeasons >= CREED_VICTORY_SEASONS && ownProgress >= CREED_VICTORY_OWN_PROGRESS;
        alternative = {
            id: 'creed', label: 'Or: a great power holds your creed for five years while your own objective is at least half done (Convert the Ruler)',
            progress: clamp(creedSeasons / CREED_VICTORY_SEASONS, 0, 1), met: creedHeld,
            status: creedSeasons ? creedSeasons + ' of ' + CREED_VICTORY_SEASONS + ' seasons, objective ' + percentText(ownProgress) : 'no great power converted',
        };
    }
    // Holding the objective is not yet winning: the reckoning must have come, and the Sovereign machines must be contained.
    const reckoning = reckoningOf(world);
    return {
        title: definition.title, summary: definition.summary, hint: definition.hint,
        conditions: conditions, progress: creedHeld ? 1 : progressSum / conditions.length,
        objectiveHeld: allMet || creedHeld, reckoning: reckoning, achieved: (allMet || creedHeld) && reckoning.met, alternative: alternative,
    };
}

// What each terminal ending of the world means for each kind of player.
// 'victory' | 'defeat' | 'judged' (the verdict follows the progress on the objective)
function terminalOutcomeFor(world, ending) {
    const player = world.player;
    const actor = getActor(world, player.id);
    const ideology = player.type === 'state' ? player.ideology : null;
    switch (ending) {
        case 'silicon_ascendancy':
            return 'defeat';
        case 'butlerian_accord':
            if (player.id === 'green') return 'victory';
            if (player.type === 'corporation' || player.id === 'mars') return 'defeat';
            return 'judged';
        case 'great_collapse':
            if (player.id === 'wagner' || player.id === 'alqaeda') return 'judged';
            return 'defeat';
        case 'corporate_dominion':
            if (player.type === 'corporation') {
                return corporationFootprint(world, actor) >= largestRivalFootprint(world, actor) ? 'victory' : 'defeat';
            }
            if (ideology === 'alib') return 'judged';
            return 'defeat';
        case 'panopticon_peace':
            if (ideology === 'totalitarian') return 'judged';
            if (ideology === 'authoritarian') return 'judged';
            if (player.id === 'buddhist') return 'judged';
            return 'defeat';
        default:
            return 'judged';
    }
}

const VERDICT_TITLES = {
    victory: 'VICTORY', major: 'WITHIN REACH', minor: 'A PARTIAL SUCCESS', stalemate: 'STALEMATE', defeat: 'DEFEAT',
};

// The verdict on a finished game: { verdict, title, reason, evaluation }
export function judgeOutcome(world) {
    const evaluation = world.player ? evaluateObjective(world, world.player.id) : null;
    let verdict;
    let reason;
    if (!world.player || !evaluation) return { verdict: 'stalemate', title: VERDICT_TITLES.stalemate, reason: 'No player.', evaluation: evaluation };
    const byProgress = evaluation.progress >= 0.8 ? 'major' : evaluation.progress >= 0.6 ? 'minor' : evaluation.progress >= 0.4 ? 'stalemate' : 'defeat';
    if (world.endReason === 'victory') {
        verdict = 'victory';
        reason = 'Every condition of ' + evaluation.title + ' is fulfilled.';
    } else if (world.endReason === 'ousted') {
        verdict = 'defeat';
        reason = 'Your government fell before its work was done.';
    } else if (world.endReason === 'machine_takeover') {
        verdict = 'defeat';
        reason = 'Your state passed to machine rule. Nobody governs it in your name any more.';
    } else if (world.endReason === 'machine_dominion') {
        const isMachineFriend = world.player.id === 'mars' || world.player.type === 'corporation';
        if (world.ending === 'dominion_sovereign') { verdict = 'defeat'; reason = 'Machines that have no use for people hold most of the world. Whatever you built, it was built for them.'; }
        else if (world.ending === 'dominion_guardian') {
            verdict = isMachineFriend ? (byProgress === 'defeat' ? 'stalemate' : byProgress) : byProgress === 'major' ? 'minor' : byProgress === 'minor' ? 'stalemate' : 'defeat';
            reason = 'Most of the world is kept by Guardian machines. Nobody starves, nobody is free to choose otherwise. Whether that is the kindest ending or the last defeat is yours to decide; the verdict follows how much of your own work stands (' + Math.round(100 * evaluation.progress) + '%).';
        } else { verdict = 'defeat'; reason = 'Most of the world has been given over to machines that build for purposes of their own. People live at the edges of it.'; }
    } else if (world.endReason === 'rival_victory') {
        verdict = 'defeat';
        reason = getActor(world, world.rivalWinner).name + ' completed its objective before you completed yours (' + Math.round(100 * evaluation.progress) + '%).';
    } else if (world.endReason === 'dispersed') {
        verdict = 'defeat';
        reason = world.player.type === 'corporation' ? 'The company was broken: its markets are gone.' : 'The movement scattered: too few remain to carry it.';
    } else if (world.endReason === 'terminal') {
        const outcome = terminalOutcomeFor(world, world.ending);
        verdict = outcome === 'judged' ? byProgress : outcome;
        reason = outcome === 'victory' ? 'The game ended through a world event, not through your own conditions, which stood at ' + Math.round(100 * evaluation.progress) + '%. That ending is the world you were working for, so it counts as your victory.'
            : outcome === 'defeat' ? 'The world ended in a way that leaves no room for what you stood for.'
            : 'The world as it was has ended; your work is judged by how far it had come.';
    } else {
        verdict = byProgress;
        reason = 'Time ran out with ' + Math.round(100 * evaluation.progress) + '% of the objective reached.';
    }
    return { verdict: verdict, title: VERDICT_TITLES[verdict], reason: reason, evaluation: evaluation };
}

// Called at the end of every season and after every action of the player. Ends the game on victory or ruin.
export function checkVictory(world) {
    if (!world.player || world.status !== 'running') return null;
    const playerId = world.player.id;
    const actor = getActor(world, playerId);
    const evaluation = evaluateObjective(world, playerId);
    if (evaluation && evaluation.achieved) {
        world.status = 'ended';
        world.endReason = 'victory';
        addLogEntry(world, { kind: 'ending', actorId: playerId, importance: 3, text: 'VICTORY — ' + evaluation.title + ': ' + evaluation.summary });
        return evaluation;
    }
    // The race: a rival that completes its own objective first has won the world the player wanted.
    if (calendarDate(world) >= START_YEAR + RIVAL_VICTORY_GRACE_YEARS) {
        for (const rivalId of rivalsOf(world, playerId)) {
            const rivalEvaluation = evaluateObjective(world, rivalId);
            if (!rivalEvaluation || !rivalEvaluation.achieved) continue;
            world.status = 'ended';
            world.endReason = 'rival_victory';
            world.rivalWinner = rivalId;
            addLogEntry(world, { kind: 'ending', actorId: rivalId, importance: 3, text: 'DEFEAT — ' + getActor(world, rivalId).name + ' reaches ' + rivalEvaluation.title + ' before you: ' + rivalEvaluation.summary });
            return evaluation;
        }
    }
    // Ruin: a corporation with no markets left, a movement with no followers left. Only after the first three years.
    if (calendarDate(world) >= START_YEAR + 3) {
        if (world.player.type === 'corporation'
            && corporationFootprint(world, actor) < 0.15 * world.victoryBaseline.footprintByCorporation[playerId]) {
            world.status = 'ended';
            world.endReason = 'dispersed';
            addLogEntry(world, { kind: 'ending', actorId: playerId, importance: 3, text: actor.name + ' has lost its markets and is broken up.' });
        }
        if (world.player.type === 'nsa'
            && followerShareOfWorld(world, playerId) < 0.2 * world.victoryBaseline.followerShares[playerId]) {
            world.status = 'ended';
            world.endReason = 'dispersed';
            addLogEntry(world, { kind: 'ending', actorId: playerId, importance: 3, text: actor.name + ' has scattered; too few remain.' });
        }
    }
    return evaluation;
}

// Number of safety technologies an actor holds.
export function safetyTechCountOf(actor) {
    return actor.techs.filter(function (techId) { return sumMechanic([techId], 'safety') > 0; }).length;
}
