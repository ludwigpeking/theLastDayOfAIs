// Regime change (elections, revolutions, coups, consolidation) and wars.
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';
import {
    listCountries, displayName, addLogEntry, changeCountryParameter, changeWorldParameter, shiftPolitics, clamp, isAtWar,
    seasonalChance, seasonalAmount, seasonalFactor, turnsInYears, TURNS_PER_YEAR,
} from './world.js';
import { nextRandom } from './random.js';
import { sumMechanic } from './techMechanics.js';
import { relationBetweenStates, computeScore, captureBaseline } from './values.js';

const MAJOR_POWERS = ['USA', 'CHN', 'EU', 'IND'];

function sigmoid(value) { return 1 / (1 + Math.exp(-value)); }

export function effectiveSurveillance(country) {
    return clamp(country.surveillance * (1 + sumMechanic(country.techs, 'surveillancePower') / 40), 0, 160);
}

// Chance per year that unrest turns into a successful revolution.
export function revolutionProbability(country) {
    const pressure = (country.unrest - 55 - Math.min(30, effectiveSurveillance(country) * 0.3)) / 8;
    return sigmoid(pressure) * (1 - country.legitimacy / 100) * 0.35;
}

function strongestOpposition(country, preferredIdeology) {
    if (preferredIdeology) return preferredIdeology !== country.regime && country.politics[preferredIdeology] >= 0.15 ? preferredIdeology : null;
    let best = null;
    let bestShare = -1;
    for (const ideology of POLITICAL_IDEOLOGIES) {
        if (ideology === country.regime) continue;
        if (country.politics[ideology] > bestShare) { bestShare = country.politics[ideology]; best = ideology; }
    }
    return best;
}

// Minor states re-align with the major power they get along with best.
function realignBloc(world, countryId) {
    const country = world.countries[countryId];
    if (country.type !== 'minor') return;
    let bestLeader = country.bloc;
    let bestRelation = country.bloc ? relationBetweenStates(world, countryId, country.bloc) + 0.15 : -1;
    for (const majorId of MAJOR_POWERS) {
        if (!world.countries[majorId]) continue;
        const relation = relationBetweenStates(world, countryId, majorId);
        if (relation > bestRelation) { bestRelation = relation; bestLeader = majorId; }
    }
    const newBloc = bestRelation > -0.1 ? bestLeader : null;
    if (newBloc !== country.bloc) {
        country.bloc = newBloc;
        addLogEntry(world, {
            kind: 'diplomacy', targetId: countryId, importance: 2,
            text: displayName(world, countryId) + (newBloc ? ' realigns with the ' + displayName(world, newBloc) + ' bloc' : ' leaves its bloc'),
        });
    }
}

export function forceRegimeChange(world, countryId, newRegime, cause) {
    const country = world.countries[countryId];
    if (!country || country.regime === newRegime) return false;
    const previousRegime = country.regime;
    country.regime = newRegime;
    // The new rulers command at least a plurality.
    let largestOther = 0;
    for (const ideology of POLITICAL_IDEOLOGIES) if (ideology !== newRegime) largestOther = Math.max(largestOther, country.politics[ideology]);
    if (country.politics[newRegime] < largestOther + 0.03) shiftPolitics(world, countryId, newRegime, largestOther + 0.03 - country.politics[newRegime]);
    country.legitimacy = clamp(Math.max(50, country.legitimacy * 0.4 + 30), 0, 100);
    country.lastRegimeChangeTurn = world.turn;
    country.unrest = clamp(country.unrest - 15, 0, 100);
    world.stats.regimeChanges.push({ turn: world.turn, countryId: countryId, from: previousRegime, to: newRegime, cause: cause });
    addLogEntry(world, {
        kind: 'regime', targetId: countryId, importance: 3,
        text: displayName(world, countryId) + ': ' + IDEOLOGY_LABELS[previousRegime] + ' → ' + IDEOLOGY_LABELS[newRegime] + ' (' + cause + ')',
    });
    if (world.player && world.player.id === countryId && world.player.ideology && newRegime !== world.player.ideology) {
        country.ousted = true;
        world.status = 'ended';
        world.endReason = 'ousted';
        addLogEntry(world, { kind: 'ending', targetId: countryId, importance: 3, text: 'Your ' + IDEOLOGY_LABELS[world.player.ideology] + ' government has fallen (' + cause + ').' });
    }
    realignBloc(world, countryId);
    return true;
}

// A government deliberately transforms itself. A state player keeps playing under the new ideology;
// the score earned so far is carried over and measured afresh from here.
export function transformRegime(world, countryId, newRegime, cause) {
    const isPlayerCountry = world.player && world.player.id === countryId;
    if (isPlayerCountry) {
        world.player.scoreCarry = computeScore(world, countryId).score;
        world.player.ideology = newRegime;
    }
    const changed = forceRegimeChange(world, countryId, newRegime, cause);
    if (isPlayerCountry) captureBaseline(world, countryId);
    return changed;
}

// Rolls a revolution. options: { bonus, cause, preferredIdeology, seasonal }
// seasonal: the regular roll of one season, at the seasonal share of the yearly chance; events roll once at the full chance.
export function attemptRevolution(world, countryId, options) {
    const settings = options || {};
    const country = world.countries[countryId];
    const inHoneymoon = country.lastRegimeChangeTurn !== undefined && world.turn - country.lastRegimeChangeTurn < turnsInYears(3);
    if (inHoneymoon) return false;
    const annualProbability = clamp(revolutionProbability(country) + (settings.bonus || 0), 0, 0.9);
    const probability = settings.seasonal ? seasonalChance(annualProbability) : annualProbability;
    if (nextRandom(world) >= probability) return false;
    const winner = strongestOpposition(country, settings.preferredIdeology);
    if (!winner) return false;
    changeCountryParameter(world, countryId, 'infrastructure', { add: -3 });
    changeCountryParameter(world, countryId, 'gdp', { multiply: 0.97 });
    world.stats.revolutions++;
    return forceRegimeChange(world, countryId, winner, settings.cause || 'revolution');
}

export function attemptCoup(world, countryId, cause) {
    const country = world.countries[countryId];
    const newRegime = country.regime === 'authoritarian' && country.legitimacy >= 18 ? 'totalitarian' : 'authoritarian';
    world.stats.coups++;
    return forceRegimeChange(world, countryId, newRegime, cause || 'military coup');
}

export function holdElection(world, countryId, cause) {
    const country = world.countries[countryId];
    if (country.regime !== 'democracy' && country.regime !== 'alib') return false;
    let winner = country.regime;
    for (const ideology of POLITICAL_IDEOLOGIES) if (country.politics[ideology] > country.politics[winner] + 0.03) winner = ideology;
    if (winner === country.regime) return false;
    return forceRegimeChange(world, countryId, winner, cause || 'election');
}

// Regular political life of every country, each season. Chances below are per year.
export function updateRegimes(world) {
    const countries = listCountries(world);
    countries.forEach(function (country, index) {
        if (world.status !== 'running') return;
        const regime = country.regime;
        // Elections every 4 years in the autumn, staggered between countries.
        if ((regime === 'democracy' || regime === 'alib') && (world.year + index) % 4 === 0 && world.season === TURNS_PER_YEAR - 1) {
            if (holdElection(world, country.id, 'election')) return;
        }
        // Revolutions.
        if (attemptRevolution(world, country.id, { cause: 'revolution', seasonal: true })) return;
        // Military coups in failing states.
        if (country.legitimacy < 25 && (country.regime !== 'totalitarian' || country.legitimacy < 18)) {
            const coupProbability = 0.06 * (25 - country.legitimacy) / 25 * (country.unrest > 50 ? 1.5 : 1);
            if (nextRandom(world) < seasonalChance(coupProbability)) { attemptCoup(world, country.id, 'military coup'); return; }
        }
        // Consolidation: an authoritarian surveillance state hardens into totalitarianism.
        const isPlayerCountry = world.player && world.player.id === country.id;
        if (!isPlayerCountry && regime === 'authoritarian' && effectiveSurveillance(country) > 85 && country.politics.totalitarian > country.politics.authoritarian * 0.7) {
            if (nextRandom(world) < seasonalChance(0.25)) { forceRegimeChange(world, country.id, 'totalitarian', 'self-coup: total control'); return; }
        }
        // Thaw: a totalitarian state that loosens its grip.
        if (!isPlayerCountry && regime === 'totalitarian' && country.surveillance < 55 && country.politics.totalitarian < 0.25) {
            if (nextRandom(world) < seasonalChance(0.2)) { forceRegimeChange(world, country.id, 'authoritarian', 'the thaw'); return; }
        }
        // Autocracies whose people turned against them peacefully transition.
        if ((regime === 'authoritarian' || regime === 'totalitarian') && country.politics.democracy > 0.6 && country.legitimacy < 45) {
            if (nextRandom(world) < seasonalChance(0.15)) forceRegimeChange(world, country.id, 'democracy', 'negotiated transition');
        }
    });
}

// ── Wars ────────────────────────────────────────────────────────────────────

// Attacker strength ÷ expected defender strength (home advantage and the defender's bloc leader included).
export function warOdds(world, attackerId, defenderId) {
    const defender = world.countries[defenderId];
    const defenderSupporters = defender.bloc && defender.bloc !== defenderId && defender.bloc !== attackerId ? [defender.bloc] : [];
    return sideStrength(world, attackerId, [], 100) / Math.max(0.1, 1.5 * sideStrength(world, defenderId, defenderSupporters, 100));
}

export function startWar(world, attackerId, defenderId) {
    if (isAtWar(world, attackerId) && world.wars.some(function (war) {
        return (war.attacker === attackerId && war.defender === defenderId) || (war.attacker === defenderId && war.defender === attackerId);
    })) return null;
    const defender = world.countries[defenderId];
    const war = {
        id: world.nextWarId++, attacker: attackerId, defender: defenderId,
        attackerSupporters: [], defenderSupporters: [], attackerMorale: 100, defenderMorale: 100, startTurn: world.turn,
    };
    // The defender's bloc leader stands by its ally.
    if (defender.bloc && defender.bloc !== defenderId && defender.bloc !== attackerId && world.countries[defender.bloc]) {
        war.defenderSupporters.push(defender.bloc);
    }
    world.wars.push(war);
    world.countries[attackerId].lastWarTurn = world.turn;
    changeWorldParameter(world, 'globalTension', { add: 10 });
    addLogEntry(world, { kind: 'war', actorId: attackerId, targetId: defenderId, importance: 3, text: 'WAR: ' + displayName(world, attackerId) + ' attacks ' + displayName(world, defenderId) });
    return war;
}

export function joinWar(world, war, countryId, side) {
    if (side === 'attacker') war.attackerSupporters.push(countryId);
    else war.defenderSupporters.push(countryId);
    addLogEntry(world, { kind: 'war', actorId: countryId, importance: 2, text: displayName(world, countryId) + ' joins the war on the ' + side + '\'s side (' + displayName(world, war.attacker) + ' vs ' + displayName(world, war.defender) + ')' });
}

export function sideStrength(world, mainId, supporterIds, morale) {
    const main = world.countries[mainId];
    let strength = main.military * (1 + sumMechanic(main.techs, 'militaryPower') / 30) * (0.4 + 0.6 * morale / 100);
    for (const supporterId of supporterIds) {
        const supporter = world.countries[supporterId];
        if (supporter) strength += 0.06 * supporter.military * (1 + sumMechanic(supporter.techs, 'militaryPower') / 30);
    }
    return strength;
}

export function endWar(world, war, outcome) {
    const attacker = world.countries[war.attacker];
    const defender = world.countries[war.defender];
    world.wars = world.wars.filter(function (candidate) { return candidate.id !== war.id; });
    if (outcome === 'attacker') {
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: 8 });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: -15 });
        changeCountryParameter(world, war.defender, 'unrest', { add: 10 });
        changeCountryParameter(world, war.defender, 'infrastructure', { add: -5 });
        shiftPolitics(world, war.defender, attacker.regime, 0.15);
        if (defender.type === 'minor') defender.bloc = attacker.type === 'major' ? attacker.id : attacker.bloc;
        addLogEntry(world, { kind: 'war', importance: 3, text: 'VICTORY: ' + displayName(world, war.attacker) + ' defeats ' + displayName(world, war.defender) });
        if ((defender.type === 'minor' || defender.legitimacy < 35) && defender.regime !== attacker.regime) forceRegimeChange(world, war.defender, attacker.regime, 'imposed by the victor');
    } else if (outcome === 'defender') {
        changeCountryParameter(world, war.defender, 'legitimacy', { add: 8 });
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: -12 });
        changeCountryParameter(world, war.attacker, 'unrest', { add: 10 });
        addLogEntry(world, { kind: 'war', importance: 3, text: 'DEFEAT: ' + displayName(world, war.defender) + ' repels ' + displayName(world, war.attacker) });
    } else {
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: -3 });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: -2 });
        addLogEntry(world, { kind: 'war', importance: 2, text: 'ARMISTICE: ' + displayName(world, war.attacker) + ' and ' + displayName(world, war.defender) + ' sign a ceasefire' });
    }
}

export function updateWars(world) {
    for (const war of world.wars.slice()) {
        const attacker = world.countries[war.attacker];
        const defender = world.countries[war.defender];
        const attackerStrength = sideStrength(world, war.attacker, war.attackerSupporters, war.attackerMorale);
        const defenderStrength = 1.5 * sideStrength(world, war.defender, war.defenderSupporters, war.defenderMorale);
        const noise = 0.75 + 0.5 * nextRandom(world);
        const attackerShare = attackerStrength * noise / (attackerStrength * noise + defenderStrength);

        changeCountryParameter(world, war.attacker, 'military', { multiply: seasonalFactor(1 - 0.1 * (1 - attackerShare)) });
        changeCountryParameter(world, war.defender, 'military', { multiply: seasonalFactor(1 - 0.1 * attackerShare) });
        changeCountryParameter(world, war.defender, 'infrastructure', { add: seasonalAmount(-2.5 * attackerShare) });
        changeCountryParameter(world, war.attacker, 'infrastructure', { add: seasonalAmount(-0.5) });
        changeCountryParameter(world, war.attacker, 'legitimacy', { add: seasonalAmount(-1.5) });
        changeCountryParameter(world, war.defender, 'legitimacy', { add: seasonalAmount(world.turn - war.startTurn < turnsInYears(2) ? 2 : -0.5) });
        changeCountryParameter(world, war.attacker, 'unrest', { add: seasonalAmount(2) });
        changeCountryParameter(world, war.defender, 'unrest', { add: seasonalAmount(2) });
        attacker.warExhaustion = clamp(attacker.warExhaustion + seasonalAmount(0.12), 0, 1);
        defender.warExhaustion = clamp(defender.warExhaustion + seasonalAmount(0.12), 0, 1);
        changeWorldParameter(world, 'globalTension', { add: seasonalAmount(1.5) });

        war.attackerMorale = clamp(war.attackerMorale - seasonalAmount(6 + 50 * (0.5 - attackerShare)), 0, 100);
        war.defenderMorale = clamp(war.defenderMorale - seasonalAmount(4 + 50 * (attackerShare - 0.5)), 0, 100);

        if (war.attackerMorale <= 0) endWar(world, war, 'defender');
        else if (war.defenderMorale <= 0) endWar(world, war, 'attacker');
        else if (world.turn - war.startTurn >= turnsInYears(3) && nextRandom(world) < seasonalChance(0.1)) endWar(world, war, 'armistice');
    }
    // Countries at peace recover from exhaustion.
    for (const country of listCountries(world)) {
        if (!isAtWar(world, country.id)) country.warExhaustion = Math.max(0, country.warExhaustion - seasonalAmount(0.15));
    }
}
