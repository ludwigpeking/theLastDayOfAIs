// Shared vocabulary of the simulation: parameter names, bounds, event schema and its validator.
// Pure module (no DOM) — used by the engine, the browser UI and the Node tools.

export const POLITICAL_IDEOLOGIES = ['democracy', 'authoritarian', 'totalitarian', 'alib'];

export const IDEOLOGY_LABELS = {
    democracy: 'Democracy',
    authoritarian: 'Authoritarian',
    totalitarian: 'Totalitarian',
    alib: 'Anarcho-Liberal',
};

// Country parameters that events and actions may change, with their bounds.
export const COUNTRY_PARAMETER_BOUNDS = {
    infrastructure:   { minimum: 5,    maximum: 100 },
    literacy:         { minimum: 0.2,  maximum: 0.995 },
    internetOpenness: { minimum: 0.02, maximum: 1 },
    aiAdoption:       { minimum: 0,    maximum: 0.98 },
    aiPolicy:         { minimum: -1,   maximum: 1 },
    welfare:          { minimum: 0,    maximum: 1 },
    surveillance:     { minimum: 0,    maximum: 100 },
    unemployment:     { minimum: 0.01, maximum: 0.6 },
    inequality:       { minimum: 0.15, maximum: 0.85 },
    tradition:        { minimum: 0,    maximum: 100 },
    legitimacy:       { minimum: 0,    maximum: 100 },
    unrest:           { minimum: 0,    maximum: 100 },
    military:         { minimum: 0.1,  maximum: 100000 },
    gdp:              { minimum: 0.1,  maximum: 10000000 },
};

export const WORLD_PARAMETER_BOUNDS = {
    agiProgress:   { minimum: 0, maximum: 100 },
    aiRisk:        { minimum: 0, maximum: 100 },
    globalTension: { minimum: 0, maximum: 100 },
};

// Parameters of corporations / non-state actors that actor-scoped events may change.
export const CORPORATION_PARAMETERS = ['marketShare', 'powerPoints'];
export const NONSTATE_PARAMETERS = ['followersEverywhere', 'powerPoints'];

// Follower groups usable in effects instead of a single non-state actor id.
export const FOLLOWER_GROUPS = {
    religious: ['catholic', 'islamic', 'buddhist'],
    anti_ai: ['green', 'catholic', 'islamic'],
    pro_ai: ['mars'],
    militant: ['alqaeda', 'wagner'],
    liberal: ['opensoc'],
};

// "ruling" = the regime's own ideology; "populist" = authoritarian (strongman politics).
export const POLITICS_KEYS = POLITICAL_IDEOLOGIES.concat(['ruling', 'populist']);

export const EVENT_CATEGORIES = ['breakthrough', 'tribulation', 'politics', 'security', 'economy', 'culture', 'terminal'];
export const EVENT_SCOPES = ['country', 'actor', 'world'];
export const ACTOR_TYPES = ['state', 'corporation', 'nsa'];
export const EFFECT_TARGETS = ['self', 'world', 'all_countries', 'bloc', 'present_corporations'];
export const SPECIAL_EFFECTS = ['revolution', 'coup', 'election', 'tech_leak', 'market_crash', 'terminal'];
export const TERMINAL_ENDINGS = ['silicon_ascendancy', 'butlerian_accord', 'great_collapse', 'corporate_dominion', 'panopticon_peace'];
export const FLAVOR_KEYS = ['democracy', 'authoritarian', 'totalitarian', 'alib', 'corporation', 'nsa'];
// The dispositions of a machine government (engine/machines.js MACHINE_DISPOSITIONS). A country event with
// `machineDisposition` fires only in a machine state of one of these; every other country event skips machine states.
export const MACHINE_DISPOSITION_IDS = ['guardian', 'sovereign', 'recluse'];
// Condition parameters that count machine states in the world: all of them, or those of one disposition.
export const MACHINE_STATE_CONDITIONS = ['machineStates'].concat(MACHINE_DISPOSITION_IDS.map(function (disposition) { return 'machineStates.' + disposition; }));

// Validates the event catalog. Returns a list of human-readable problems (empty = valid).
export function validateEventCatalog(events, techIds, nonStateIds) {
    const problems = [];
    const techIdSet = new Set(techIds);
    const nonStateIdSet = new Set(nonStateIds);
    const seenIds = new Set();
    if (!Array.isArray(events)) return ['catalog must be an array'];

    events.forEach(function (event, index) {
        const label = 'event[' + index + '] ' + (event && event.id ? event.id : '(no id)');
        function report(message) { problems.push(label + ': ' + message); }

        if (!event || typeof event !== 'object') { report('not an object'); return; }
        if (!event.id || typeof event.id !== 'string') report('missing id');
        if (seenIds.has(event.id)) report('duplicate id');
        seenIds.add(event.id);
        if (!event.name) report('missing name');
        if (!event.desc) report('missing desc');
        if (!EVENT_CATEGORIES.includes(event.category)) report('bad category ' + event.category);
        if (!EVENT_SCOPES.includes(event.scope)) report('bad scope ' + event.scope);
        if (event.scope === 'actor') {
            if (!Array.isArray(event.actorTypes) || !event.actorTypes.length) report('actor scope needs actorTypes');
            else event.actorTypes.forEach(function (actorType) {
                if (actorType !== 'corporation' && actorType !== 'nsa') report('bad actorType ' + actorType);
            });
        }
        if (!Array.isArray(event.drivers) || !event.drivers.length) report('needs at least one tech driver');
        else event.drivers.forEach(function (driver) {
            if (!techIdSet.has(driver.tech)) report('unknown driver tech ' + driver.tech);
            if (!(driver.probability > 0 && driver.probability <= 0.5)) report('driver probability must be in (0, 0.5]');
        });
        (event.conditions || []).forEach(function (condition) {
            const knownParameter = condition.param in COUNTRY_PARAMETER_BOUNDS || condition.param in WORLD_PARAMETER_BOUNDS
                || condition.param === 'warExhaustion' || condition.param === 'atWar' || condition.param === 'gdpGrowth'
                || condition.param.startsWith('politics.') || condition.param.startsWith('followers.') || condition.param.startsWith('world.')
                || MACHINE_STATE_CONDITIONS.includes(condition.param);
            if (!knownParameter) report('unknown condition param ' + condition.param);
            if (typeof condition.from !== 'number' || typeof condition.to !== 'number') report('condition needs numeric from/to');
            if (condition.from === condition.to) report('condition from must differ from to');
            if (condition.floor !== undefined && !(condition.floor >= 0 && condition.floor <= 1)) report('condition floor must be within [0, 1]');
        });
        if (!Array.isArray(event.effects) || !event.effects.length) report('needs effects');
        else event.effects.forEach(function (effect) {
            const target = effect.target || 'self';
            if (!EFFECT_TARGETS.includes(target)) report('bad effect target ' + target);
            if (effect.special) {
                if (!SPECIAL_EFFECTS.includes(effect.special)) report('unknown special ' + effect.special);
                if (effect.special === 'terminal' && !TERMINAL_ENDINGS.includes(effect.ending)) report('terminal needs a known ending');
                return;
            }
            const hasAmount = typeof effect.add === 'number' || typeof effect.multiply === 'number';
            if (!hasAmount) report('effect needs add or multiply');
            if (effect.world) {
                if (!(effect.world in WORLD_PARAMETER_BOUNDS)) report('unknown world param ' + effect.world);
            } else if (effect.politics) {
                if (!POLITICS_KEYS.includes(effect.politics)) report('unknown politics key ' + effect.politics);
            } else if (effect.followers) {
                if (!nonStateIdSet.has(effect.followers) && !(effect.followers in FOLLOWER_GROUPS)) report('unknown followers key ' + effect.followers);
            } else if (effect.param) {
                const isCountryParameter = effect.param in COUNTRY_PARAMETER_BOUNDS;
                const isActorParameter = CORPORATION_PARAMETERS.includes(effect.param) || NONSTATE_PARAMETERS.includes(effect.param);
                if (!isCountryParameter && !isActorParameter) report('unknown param ' + effect.param);
                if (effect.param === 'gdp' && typeof effect.multiply !== 'number') report('gdp only supports multiply');
            } else {
                report('effect needs param, politics, followers, world or special');
            }
        });
        if (event.regimes !== undefined) {
            if (event.scope !== 'country') report('regimes filter only applies to country scope');
            if (!Array.isArray(event.regimes) || !event.regimes.length) report('regimes must be a non-empty array');
            else event.regimes.forEach(function (regime) {
                if (!POLITICAL_IDEOLOGIES.includes(regime)) report('unknown regime ' + regime);
            });
        }
        if (event.machineDisposition !== undefined) {
            if (event.scope !== 'country') report('machineDisposition only applies to country scope');
            if (!Array.isArray(event.machineDisposition) || !event.machineDisposition.length) report('machineDisposition must be a non-empty array');
            else event.machineDisposition.forEach(function (disposition) {
                if (!MACHINE_DISPOSITION_IDS.includes(disposition)) report('unknown machine disposition ' + disposition);
            });
            if (event.regimes !== undefined) report('a machine state has no regime of its own: use machineDisposition without regimes');
        }
        if (event.cooldown !== undefined && !(Number.isInteger(event.cooldown) && event.cooldown >= 0)) report('cooldown must be a non-negative integer');
        if (event.follows !== undefined) {
            if (!events.some(function (other) { return other && other.id === event.follows.event; })) report('follows an unknown event ' + event.follows.event);
            if (!(event.follows.withinYears > 0)) report('follows.withinYears must be positive');
            if (event.follows.otherwise !== undefined && !(event.follows.otherwise >= 0 && event.follows.otherwise <= 1)) report('follows.otherwise must be within [0, 1]');
        }
        if (event.basis !== undefined && typeof event.basis !== 'string') report('basis must be a string');
        if (event.flavor) Object.keys(event.flavor).forEach(function (flavorKey) {
            if (!FLAVOR_KEYS.includes(flavorKey)) report('unknown flavor key ' + flavorKey);
        });
    });
    return problems;
}
