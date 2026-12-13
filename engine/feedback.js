// Feedback: what an action or a season actually changed. The state the player cares about is captured before and
// after, and the difference is turned into readable lines ("Legitimacy 52 → 55 (+3)") with a tone (good / bad / neutral)
// from the player's point of view. Used by the browser interface and the text interface alike.
import { listCountries, getActor, displayName } from './world.js';
import { POLITICAL_IDEOLOGIES, IDEOLOGY_LABELS } from './schema.js';

// scale: multiplier for display; unit: suffix; goodDirection: +1 when more is better for the country's own government.
export const PARAMETER_DISPLAY = {
    gdp:              { label: 'GDP',               kind: 'money',    goodDirection: 1 },
    legitimacy:       { label: 'Legitimacy',        kind: 'index',    goodDirection: 1 },
    unrest:           { label: 'Unrest',            kind: 'index',    goodDirection: -1 },
    unemployment:     { label: 'Unemployment',      kind: 'percent',  goodDirection: -1 },
    inequality:       { label: 'Inequality',        kind: 'fraction', goodDirection: -1 },
    aiAdoption:       { label: 'AI adoption',       kind: 'percent',  goodDirection: 1 },
    aiPolicy:         { label: 'AI policy',         kind: 'fraction', goodDirection: 0 },
    welfare:          { label: 'Welfare',           kind: 'fraction', goodDirection: 0 },
    surveillance:     { label: 'Surveillance',      kind: 'index',    goodDirection: 0 },
    internetOpenness: { label: 'Internet openness', kind: 'fraction', goodDirection: 0 },
    tradition:        { label: 'Tradition',         kind: 'index',    goodDirection: 0 },
    infrastructure:   { label: 'Infrastructure',    kind: 'index',    goodDirection: 1 },
    literacy:         { label: 'Literacy',          kind: 'percent',  goodDirection: 1 },
    military:         { label: 'Military',          kind: 'amount',   goodDirection: 1 },
};
const COUNTRY_PARAMETERS = Object.keys(PARAMETER_DISPLAY);

const WORLD_DISPLAY = {
    aiRisk:        { label: 'World AI risk',   goodDirection: -1 },
    globalTension: { label: 'Global tension',  goodDirection: -1 },
    agiProgress:   { label: 'AGI progress',    goodDirection: 0 },
};

// ── Capture ─────────────────────────────────────────────────────────────────

// A flat { key: value } picture of everything the player can affect or be affected by.
export function captureState(world) {
    const state = {};
    const playerId = world.player ? world.player.id : null;
    const playerType = world.player ? world.player.type : null;
    const playerActor = playerId ? getActor(world, playerId) : null;
    for (const worldKey of Object.keys(WORLD_DISPLAY)) state['world|' + worldKey] = world.globals[worldKey];
    state['world|wars'] = world.wars.length;
    for (const country of listCountries(world)) {
        const prefix = 'country|' + country.id + '|';
        for (const parameterName of COUNTRY_PARAMETERS) state[prefix + 'param|' + parameterName] = country[parameterName];
        for (const ideology of POLITICAL_IDEOLOGIES) state[prefix + 'politics|' + ideology] = country.politics[ideology];
        for (const nonStateId of Object.keys(country.followers)) state[prefix + 'followers|' + nonStateId] = country.followers[nonStateId];
        state[prefix + 'regime'] = country.regime;
        state[prefix + 'bloc'] = country.bloc || '';
        state[prefix + 'patron'] = country.patron || '';
        if (playerType === 'state') {
            state[prefix + 'dependence'] = (country.dependence || {})[playerId] || 0;
            state[prefix + 'sanctioned'] = country.sanctions[playerId] ? 1 : 0;
            state[prefix + 'softPower'] = (world.softPower[playerId] || {})[country.id] || 0;
        }
        if (playerType === 'corporation') {
            state[prefix + 'share'] = playerActor.shares[country.id] || 0;
            state[prefix + 'influence'] = (playerActor.influence || {})[country.id] || 0;
            state[prefix + 'banned'] = playerActor.bannedIn[country.id] ? 1 : 0;
        }
        if (playerType === 'nsa') state[prefix + 'banned'] = playerActor.bannedIn[country.id] ? 1 : 0;
    }
    if (playerActor) {
        state['actor|powerPoints'] = playerActor.powerPoints;
        state['actor|researchProgress'] = playerActor.research.progress;
        state['actor|researchTech'] = playerActor.research.techId || '';
        state['actor|techCount'] = playerActor.techs.length;
        if (playerType === 'corporation') state['actor|privateArmy'] = playerActor.privateArmy;
        if (playerType === 'nsa') state['actor|programStage'] = playerActor.programStage || 0;
    }
    return state;
}

// ── Formatting ──────────────────────────────────────────────────────────────

function signedText(value, digits) {
    const text = Math.abs(value).toFixed(digits);
    return (value >= 0 ? '+' : '−') + text;
}

function formatByKind(kind, before, after) {
    const delta = after - before;
    if (kind === 'money') {
        return '$' + Math.round(before).toLocaleString('en-US') + 'B → $' + Math.round(after).toLocaleString('en-US') + 'B (' + signedText(100 * delta / Math.max(1, before), 1) + '%)';
    }
    if (kind === 'percent') return (100 * before).toFixed(1) + '% → ' + (100 * after).toFixed(1) + '% (' + signedText(100 * delta, 1) + ')';
    if (kind === 'fraction') return before.toFixed(2) + ' → ' + after.toFixed(2) + ' (' + signedText(delta, 2) + ')';
    if (kind === 'amount') return before.toFixed(1) + ' → ' + after.toFixed(1) + ' (' + signedText(100 * delta / Math.max(0.1, before), 0) + '%)';
    const digits = Math.abs(delta) >= 1 ? 0 : 1;
    return before.toFixed(digits) + ' → ' + after.toFixed(digits) + ' (' + signedText(delta, digits) + ')';
}

function isNoticeable(kind, before, after) {
    const delta = Math.abs(after - before);
    if (kind === 'money') return delta / Math.max(1, before) >= 0.002;
    if (kind === 'percent') return delta >= 0.0005;
    if (kind === 'fraction') return delta >= 0.005;
    if (kind === 'amount') return delta / Math.max(0.1, before) >= 0.01;
    return delta >= 0.15;
}

function toneFor(goodDirection, delta) {
    if (!goodDirection || delta === 0) return 'neutral';
    return goodDirection * delta > 0 ? 'good' : 'bad';
}

function actorLabel(world, actorId) {
    return actorId ? displayName(world, actorId) : 'nobody';
}

// ── Difference ──────────────────────────────────────────────────────────────

// Returns [{ subjectId, subject, name, text, tone, weight }], most important first.
// subjectId: a country id, 'world' or 'self'. tone is from the player's point of view.
export function diffStates(world, before, after) {
    const changes = [];
    const playerId = world.player ? world.player.id : null;
    const playerType = world.player ? world.player.type : null;
    const playerActor = playerId ? getActor(world, playerId) : null;
    const playerIdeology = playerType === 'state' ? (world.player.ideology || playerActor.regime) : null;
    const homeId = playerType === 'state' ? playerId : null;

    function push(subjectId, name, text, tone, weight) {
        const subject = subjectId === 'world' ? '🌐 World' : subjectId === 'self' ? actorLabel(world, playerId) : displayName(world, subjectId);
        changes.push({ subjectId: subjectId, subject: subject, name: name, text: text, tone: tone, weight: weight });
    }

    for (const worldKey of Object.keys(WORLD_DISPLAY)) {
        const beforeValue = before['world|' + worldKey];
        const afterValue = after['world|' + worldKey];
        if (Math.abs(afterValue - beforeValue) < 0.3) continue;
        let goodDirection = WORLD_DISPLAY[worldKey].goodDirection;
        if (worldKey === 'globalTension' && playerActor && (playerActor.militancy || 0) >= 0.8) goodDirection = 1;
        push('world', WORLD_DISPLAY[worldKey].label, formatByKind('index', beforeValue, afterValue), toneFor(goodDirection, afterValue - beforeValue), 3);
    }

    for (const country of listCountries(world)) {
        const prefix = 'country|' + country.id + '|';
        const isHome = country.id === homeId;
        for (const parameterName of COUNTRY_PARAMETERS) {
            const display = PARAMETER_DISPLAY[parameterName];
            const beforeValue = before[prefix + 'param|' + parameterName];
            const afterValue = after[prefix + 'param|' + parameterName];
            if (beforeValue === undefined || !isNoticeable(display.kind, beforeValue, afterValue)) continue;
            push(country.id, display.label, formatByKind(display.kind, beforeValue, afterValue),
                isHome ? toneFor(display.goodDirection, afterValue - beforeValue) : 'neutral', isHome ? 5 : 2);
        }
        for (const ideology of POLITICAL_IDEOLOGIES) {
            const beforeValue = before[prefix + 'politics|' + ideology];
            const afterValue = after[prefix + 'politics|' + ideology];
            if (Math.abs(afterValue - beforeValue) < 0.004) continue;
            const tone = playerIdeology ? toneFor(ideology === playerIdeology ? 1 : 0, afterValue - beforeValue) : 'neutral';
            push(country.id, IDEOLOGY_LABELS[ideology] + ' support', formatByKind('percent', beforeValue, afterValue), tone, ideology === playerIdeology ? 4 : 1.5);
        }
        for (const nonStateId of Object.keys(country.followers)) {
            const beforeValue = before[prefix + 'followers|' + nonStateId] || 0;
            const afterValue = after[prefix + 'followers|' + nonStateId] || 0;
            if (Math.abs(afterValue - beforeValue) < 0.0015) continue;
            const isOwnMovement = nonStateId === playerId;
            push(country.id, world.nonStateActors[nonStateId].name + ' followers', formatByKind('percent', beforeValue, afterValue),
                isOwnMovement ? toneFor(1, afterValue - beforeValue) : 'neutral', isOwnMovement ? 5 : 1);
        }
        if (before[prefix + 'regime'] !== after[prefix + 'regime']) {
            push(country.id, 'Regime', IDEOLOGY_LABELS[before[prefix + 'regime']] + ' → ' + IDEOLOGY_LABELS[after[prefix + 'regime']],
                isHome ? 'bad' : playerIdeology ? (after[prefix + 'regime'] === playerIdeology ? 'good' : 'neutral') : 'neutral', 9);
        }
        if (before[prefix + 'bloc'] !== after[prefix + 'bloc']) {
            push(country.id, 'Bloc', actorLabel(world, before[prefix + 'bloc']) + ' → ' + actorLabel(world, after[prefix + 'bloc']),
                after[prefix + 'bloc'] === playerId ? 'good' : before[prefix + 'bloc'] === playerId ? 'bad' : 'neutral', 6);
        }
        if (before[prefix + 'patron'] !== after[prefix + 'patron']) {
            push(country.id, 'Patron', actorLabel(world, before[prefix + 'patron']) + ' → ' + actorLabel(world, after[prefix + 'patron']),
                after[prefix + 'patron'] === playerId ? 'good' : before[prefix + 'patron'] === playerId ? 'bad' : 'neutral', 8);
        }
        const playerKeys = [
            ['dependence', 'Dependence on you', 'index', 1, 4], ['softPower', 'Your soft power', 'index', 1, 2],
            ['share', 'Your market share', 'share', 1, 5], ['influence', 'Your influence on the government', 'index', 1, 5],
        ];
        for (const [keyName, label, kind, goodDirection, weight] of playerKeys) {
            const beforeValue = before[prefix + keyName];
            const afterValue = after[prefix + keyName];
            if (beforeValue === undefined || afterValue === undefined) continue;
            if (kind === 'share') {
                if (Math.abs(afterValue - beforeValue) < 0.05) continue;
                push(country.id, label, beforeValue.toFixed(1) + '% → ' + afterValue.toFixed(1) + '% (' + signedText(afterValue - beforeValue, 1) + ')', toneFor(goodDirection, afterValue - beforeValue), weight);
            } else {
                if (Math.abs(afterValue - beforeValue) < 0.5) continue;
                push(country.id, label, formatByKind('index', beforeValue, afterValue), toneFor(goodDirection, afterValue - beforeValue), weight);
            }
        }
        if (before[prefix + 'sanctioned'] !== undefined && before[prefix + 'sanctioned'] !== after[prefix + 'sanctioned']) {
            push(country.id, 'Your sanctions', after[prefix + 'sanctioned'] ? 'now in force' : 'expired', 'neutral', 3);
        }
        if (before[prefix + 'banned'] !== undefined && before[prefix + 'banned'] !== after[prefix + 'banned']) {
            push(country.id, 'Ban', after[prefix + 'banned'] ? 'you are banned here' : 'the ban is lifted', after[prefix + 'banned'] ? 'bad' : 'good', 8);
        }
    }

    if (before['actor|techCount'] !== undefined) {
        if (after['actor|techCount'] !== before['actor|techCount']) {
            push('self', 'Technologies', before['actor|techCount'] + ' → ' + after['actor|techCount'], 'good', 7);
        }
        if (after['actor|researchTech'] === before['actor|researchTech'] && after['actor|researchProgress'] - before['actor|researchProgress'] >= 1) {
            push('self', 'Research progress', Math.round(before['actor|researchProgress']) + ' → ' + Math.round(after['actor|researchProgress'])
                + ' (' + signedText(after['actor|researchProgress'] - before['actor|researchProgress'], 0) + ')', 'good', 4);
        }
        if (before['actor|privateArmy'] !== undefined && before['actor|privateArmy'] !== after['actor|privateArmy']) {
            push('self', 'Private army', before['actor|privateArmy'] + ' → ' + after['actor|privateArmy'], 'good', 6);
        }
        if (before['actor|programStage'] !== undefined && before['actor|programStage'] !== after['actor|programStage']) {
            push('self', 'Mars Program', 'stage ' + before['actor|programStage'] + ' → ' + after['actor|programStage'], 'good', 9);
        }
    }
    if (before['world|wars'] !== after['world|wars']) {
        push('world', 'Wars', before['world|wars'] + ' → ' + after['world|wars'], 'neutral', 4);
    }
    changes.sort(function (first, second) { return second.weight - first.weight; });
    return changes;
}

// The changes of a season that are about the player: the player's own entity, home and the world.
export function changesAboutPlayer(world, changes) {
    const playerId = world.player ? world.player.id : null;
    const playerType = world.player ? world.player.type : null;
    const homeId = playerType === 'state' ? playerId : playerType === 'corporation' ? getActor(world, playerId).home : null;
    return changes.filter(function (change) {
        if (change.subjectId === 'self' || change.subjectId === 'world') return true;
        if (change.subjectId === playerId) return true;
        if (change.tone !== 'neutral') return true;
        if (change.subjectId === homeId && change.weight >= 2 && ['GDP', 'AI policy', 'Unrest', 'Legitimacy', 'Regime'].includes(change.name)) return true;
        return change.name === 'Regime' || change.name === 'Patron' || change.name === 'Bloc';
    });
}

// One line per change, grouped by subject: "🇺🇸 United States — Legitimacy 52 → 55 (+3); Unrest 30 → 27 (−3)".
export function changesAsLines(changes, maximumLines) {
    const bySubject = new Map();
    for (const change of changes) {
        if (!bySubject.has(change.subject)) bySubject.set(change.subject, []);
        bySubject.get(change.subject).push(change.name + ' ' + change.text);
    }
    const lines = [];
    for (const [subject, parts] of bySubject) lines.push(subject + ' — ' + parts.join('; '));
    return maximumLines ? lines.slice(0, maximumLines) : lines;
}
