// Loads the game data files from disk for Node tools (the browser uses fetch instead).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildGameData, DATA_FILES } from '../engine/index.js';

export const PROJECT_DIRECTORY = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadGameData(overrides) {
    const settings = overrides || {};
    const rawFiles = {};
    for (const key of Object.keys(DATA_FILES)) {
        const filePath = settings[key] || join(PROJECT_DIRECTORY, 'data', DATA_FILES[key]);
        if (!existsSync(filePath)) {
            if (key === 'events') { rawFiles.events = []; continue; }
            throw new Error('missing data file ' + filePath);
        }
        rawFiles[key] = JSON.parse(readFileSync(filePath, 'utf8'));
    }
    return buildGameData(rawFiles);
}
