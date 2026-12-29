// What a technology leads to: the rules of the simulation that name it, said in words.
// Every line here repeats a rule of the engine; a rule that changes there has to be followed here.
import { TECH_MECHANICS } from './techMechanics.js';

// What a technology's strengths do, as modifiers in the manner of a strategy game: a name and a signed value, each value
// the measure the simulation gives that strength (the formula is named beside each). isGood: true good for the holder,
// false bad, null both (more AI is more growth and more work lost). Each row repeats a rule of the engine; a rule that
// changes there has to be followed here.
// AI_ADOPTION_CEILING_POINTS_PER_AUTOMATION: points by which the highest AI adoption an economy reaches rises for each unit
// of automation, at a neutral AI policy (simulation.js: 0.0068 a unit).
const AI_ADOPTION_CEILING_POINTS_PER_AUTOMATION = 0.68;
// The divisors by which a strength multiplies what it works on (politics.js, actions.js, simulation.js).
const MILITARY_POWER_PER_STRENGTH_DIVISOR = 30;
const SURVEILLANCE_EFFECT_PER_STRENGTH_DIVISOR = 40;
const PROPAGANDA_PER_MEDIA_STRENGTH_DIVISOR = 20;
const UNFREE_LEGITIMACY_PER_MEDIA_STRENGTH_DIVISOR = 3;
// simulation.js: a holder's own safety lowers the AI risk it carries by 0.6 a point; machines.js: each point of safety
// divides the chance of a machine takeover by (1 + 0.05).
const OWN_RISK_LOWERED_PER_SAFETY = 0.6;
const TAKEOVER_PROTECTION_PER_SAFETY = 0.05;
// A row is shown only when it matters: a change of at least one point or one percent.
const LEAST_SHOWN_AMOUNT = 0.01;
const LEAST_SHOWN_POINTS = 1;
function signedPercentText(share) {
    const percentAmount = 100 * Math.abs(share);
    return (share < 0 ? '−' : '+') + (percentAmount < 9.5 ? percentAmount.toFixed(1) : Math.round(percentAmount)) + '%';
}
function signedPointsText(amount) { return (amount < 0 ? '−' : '+') + Math.round(Math.abs(amount)) + (Math.round(Math.abs(amount)) === 1 ? ' point' : ' points'); }
// World AI risk (0 to 100) grows with the risk the riskiest actors carry, not in proportion to it: a technology's share
// of it is said by its size among technologies, not as a number that would mislead.
function riskSizeText(weight) { return weight < 0.5 ? 'small' : weight < 1.5 ? 'medium' : 'large'; }
function shareRow(label, share, isGood) { return Math.abs(share) >= LEAST_SHOWN_AMOUNT ? [{ label: label, valueText: signedPercentText(share), isGood: isGood }] : []; }
function pointsRow(label, amount, isGood) { return Math.abs(amount) >= LEAST_SHOWN_POINTS ? [{ label: label, valueText: signedPointsText(amount), isGood: isGood }] : []; }
// The rows of each strength, named as the gauges of the game are named.
const MODIFIERS_OF_STRENGTH = {
    automation: function (weight) { return pointsRow('Max AI adoption', AI_ADOPTION_CEILING_POINTS_PER_AUTOMATION * weight, null); },
    displacementBoost: function (weight) { return shareRow('Jobs lost to automation', weight, false); },
    surveillancePower: function (weight) { return shareRow('Surveillance strength', weight / SURVEILLANCE_EFFECT_PER_STRENGTH_DIVISOR, true); },
    mediaPower: function (weight) {
        return shareRow('Propaganda strength', weight / PROPAGANDA_PER_MEDIA_STRENGTH_DIVISOR, true)
            .concat(pointsRow('Legitimacy, if your government is unfree', weight / UNFREE_LEGITIMACY_PER_MEDIA_STRENGTH_DIVISOR, true));
    },
    safety: function (weight) { return shareRow('Chance your machines take over your country', 1 / (1 + TAKEOVER_PROTECTION_PER_SAFETY * weight) - 1, true); },
    militaryPower: function (weight) { return shareRow('Army strength in war', weight / MILITARY_POWER_PER_STRENGTH_DIVISOR, true); },
    welfareEfficiency: function (weight) { return shareRow('Welfare cost', -weight, true); },
    cultureProtection: function (weight) { return shareRow('Tradition lost to AI and media', -weight, true); },
};

// → [{ label, valueText, isGood }]: what a technology's strengths do, the rows that matter only. Its risk and its safety
// are one row, World AI risk, by what is left of the risk after the safety. Its weight toward frontier AI is said as the AI
// capability it brings (main.js), not here.
export function techModifiersOf(techId) {
    const mechanics = TECH_MECHANICS[techId] || {};
    const rows = [];
    const netRisk = (mechanics.risk || 0) - OWN_RISK_LOWERED_PER_SAFETY * (mechanics.safety || 0);
    if (Math.abs(netRisk) >= 0.05) rows.push({ label: 'World AI risk', valueText: (netRisk > 0 ? 'up, ' : 'down, ') + riskSizeText(Math.abs(netRisk)), isGood: netRisk < 0 });
    for (const mechanicName of Object.keys(MODIFIERS_OF_STRENGTH)) {
        if (mechanics[mechanicName] > 0) rows.push.apply(rows, MODIFIERS_OF_STRENGTH[mechanicName](mechanics[mechanicName]));
    }
    return rows;
}

// Rules that name one technology.
const NAMED_CONSEQUENCES = {
    recursive_si: ['THE THRESHOLD: a system that improves itself. Your progress to the Threshold becomes 100. From here AI starts to slip out of control: states can be taken over by their machines, and AI risk counts for more every year.'],
    cyberweapons: ['A government\'s Cyber Attack succeeds more often (+20 points).', 'Opens Cyber Operation to a movement.'],
    mesh_net: ['Opens Cyber Operation to a movement.'],
    darkweb_cults: ['Opens Cyber Operation to a movement.'],
    intl_treaty: ['A treaty that can be checked: you may sign the AI Safety Treaty with half your people standing for democracy, not 60%.'],
    advanced_semiconductor: ['Opens Chip Export Controls to a government with a large economy.'],
    generative_ai: ['Opens Launch AI Companions to a corporation.'],
    autonomous_drone: ['Opens Raise a Private Army to a corporation.', 'In a war, drones are the weapon of the weaker side.'],
    drone_swarms: ['Opens Raise a Private Army to a corporation.', 'In a war, drones are the weapon of the weaker side.'],
    robotic_foundation: ['Opens Raise a Private Army to a corporation.'],
    asym_warfare: ['In a war, drones are the weapon of the weaker side.'],
    open_src_weapons: ['Weapon designs become public: a drone insurgency can break out in any country with unrest of 60 or more.', 'In a war, drones are the weapon of the weaker side.'],
    garage_arsenal: ['Weapon designs become public: a drone insurgency can break out in any country with unrest of 60 or more.', 'In a war, drones are the weapon of the weaker side.'],
    swarm_shield: ['Your country is safe from drone insurgencies.'],
    transparent_oceans: ['A nuclear power that is losing a war is 1.6 times as likely to strike first, if either side holds this.'],
    launch_on_inference: ['If you hold nuclear weapons and are losing a war, a nuclear strike is 1.5 times as likely.'],
    weapons_design_agi: ['A state on the nuclear threshold that holds this builds the bomb four times as fast.'],
    offswitch_grid: ['Cuts the risk of a machine takeover of your country to less than a third.'],
    machine_diplomacy: ['Guardian and Recluse machine states do not attack you.'],
};

// → [text]: the rules of the game that name this technology (what it opens, what it changes in war and politics).
export function techConsequencesOf(techId) {
    return (NAMED_CONSEQUENCES[techId] || []).slice();
}
