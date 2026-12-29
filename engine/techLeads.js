// What a technology leads to: the rules of the simulation that name it, said in words.
// Every line here repeats a rule of the engine; a rule that changes there has to be followed here.
import { TECH_MECHANICS } from './techMechanics.js';

// What each kind of strength a technology carries does in the simulation.
export const MECHANIC_MEANINGS = {
    frontier: 'Raises your AI capability, and with it the capability at work wherever you are present.',
    automation: 'Raises how far AI adoption can go where this technology is present: more growth from AI, and more work lost.',
    displacementBoost: 'Each step of automation puts more people out of work.',
    surveillancePower: 'The same surveillance holds down more unrest.',
    mediaPower: 'Media and propaganda actions work better; an unfree government gains legitimacy; tradition erodes faster where it is present.',
    safety: 'Lowers world AI risk, protects your country against a machine takeover, and makes restoring control more likely to succeed.',
    risk: 'Raises world AI risk for everybody.',
    militaryPower: 'Your forces are stronger in war.',
    welfareEfficiency: 'Welfare costs fewer power points.',
    cultureProtection: 'Tradition is lost more slowly.',
};

// Rules that name one technology.
const NAMED_CONSEQUENCES = {
    recursive_si: ['THE THRESHOLD: a system that improves itself. Your AI capability becomes 100. From here AI starts to slip out of control: states can be taken over by their machines, and AI risk counts for more every year.'],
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

// → [text]: the named rules first, then what its strengths do.
export function techConsequencesOf(techId) {
    const lines = (NAMED_CONSEQUENCES[techId] || []).slice();
    const mechanics = TECH_MECHANICS[techId] || {};
    for (const mechanicName of Object.keys(MECHANIC_MEANINGS)) {
        if (mechanics[mechanicName] > 0 && !(techId === 'recursive_si' && mechanicName === 'frontier')) lines.push(MECHANIC_MEANINGS[mechanicName]);
    }
    return lines;
}
