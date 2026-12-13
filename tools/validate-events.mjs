// Validates data/world_events.json against the event schema in engine/schema.js.
// Usage: node tools/validate-events.mjs [path/to/world_events.json]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TECHS } from '../engine/techData.js';
import { validateEventCatalog } from '../engine/schema.js';

const projectDirectory = join(dirname(fileURLToPath(import.meta.url)), '..');
// With no argument, the whole catalog the game loads: world_events.json plus future_history.json.
const eventPaths = process.argv[2] ? [process.argv[2]] : [join(projectDirectory, 'data', 'world_events.json'), join(projectDirectory, 'data', 'future_history.json')];
let events = [];
for (const eventsPath of eventPaths) events = events.concat(JSON.parse(readFileSync(eventsPath, 'utf8')));
const ideologyData = JSON.parse(readFileSync(join(projectDirectory, 'data', 'ideo.json'), 'utf8'));
const nonStateIds = ideologyData.columns
    .filter(function (column) { return column.group === 'nsa'; })
    .map(function (column) { return column.id; });

const problems = validateEventCatalog(events, TECHS.map(function (tech) { return tech.id; }), nonStateIds);
if (problems.length) {
    console.log(problems.length + ' problem(s):');
    for (const problem of problems) console.log('  - ' + problem);
    process.exit(1);
}

const countsByCategory = {};
const countsByScope = {};
for (const event of events) {
    countsByCategory[event.category] = (countsByCategory[event.category] || 0) + 1;
    countsByScope[event.scope] = (countsByScope[event.scope] || 0) + 1;
}
console.log('OK — ' + events.length + ' events');
console.log('by category:', countsByCategory);
console.log('by scope:', countsByScope);
