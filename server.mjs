// Game server: serves the game's files and keeps every player's saved games.
// No dependencies. Run:  node server.mjs            (http://127.0.0.1:8787, this machine only)
//                        HOST=0.0.0.0 PORT=8787 node server.mjs   (reachable from other machines)
//
// Accounts are a name and a password. Passwords are stored only as salted scrypt hashes.
// A signed-in browser holds a signed token; no session state is kept on the server.
// Everything the server writes goes under ./saves (kept out of git).

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir, rm, rename } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';

const PROJECT_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const SAVES_DIRECTORY = join(PROJECT_DIRECTORY, 'saves');
const USERS_FILE = join(SAVES_DIRECTORY, 'users.json');
const SECRET_FILE = join(SAVES_DIRECTORY, 'secret.key');
const GAMES_DIRECTORY = join(SAVES_DIRECTORY, 'games');

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const SLOT_IDS = ['auto', 'slot1', 'slot2', 'slot3'];
const MAXIMUM_SAVE_BYTES = 12 * 1024 * 1024;
const MAXIMUM_ACCOUNT_BODY_BYTES = 4 * 1024;
const TOKEN_LIFETIME_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;
const FAILED_LOGIN_LIMIT = 10;
const FAILED_LOGIN_WINDOW_MILLISECONDS = 15 * 60 * 1000;
const NAME_PATTERN = /^[a-z0-9_-]{3,20}$/;
const MINIMUM_PASSWORD_LENGTH = 6;
const MAXIMUM_PASSWORD_LENGTH = 200;

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.geojson': 'application/json; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
    '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};
// Top-level folders that are never served.
const PRIVATE_FOLDERS = ['saves', 'node_modules', 'playtests', 'tools'];

mkdirSync(GAMES_DIRECTORY, { recursive: true });
if (!existsSync(SECRET_FILE)) writeFileSync(SECRET_FILE, randomBytes(48).toString('hex'), { mode: 0o600 });
const tokenSecret = readFileSync(SECRET_FILE, 'utf8').trim();
let users = existsSync(USERS_FILE) ? JSON.parse(readFileSync(USERS_FILE, 'utf8')) : {};
const failedLogins = new Map();

// ── Accounts ──
function hashPassword(password, saltHex) {
    return scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

async function storeUsers() {
    const temporaryFile = USERS_FILE + '.tmp';
    await writeFile(temporaryFile, JSON.stringify(users, null, 1));
    await rename(temporaryFile, USERS_FILE);
}

function signToken(userName) {
    const payload = Buffer.from(JSON.stringify({ userName: userName, expiresAt: Date.now() + TOKEN_LIFETIME_MILLISECONDS })).toString('base64url');
    const signature = createHmac('sha256', tokenSecret).update(payload).digest('base64url');
    return payload + '.' + signature;
}

// The name of the signed-in user of a request, or null.
function userOfRequest(request) {
    const header = request.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const expectedSignature = createHmac('sha256', tokenSecret).update(parts[0]).digest();
    const givenSignature = Buffer.from(parts[1], 'base64url');
    if (givenSignature.length !== expectedSignature.length || !timingSafeEqual(givenSignature, expectedSignature)) return null;
    try {
        const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        if (payload.expiresAt < Date.now() || !users[payload.userName]) return null;
        return payload.userName;
    } catch (error) { return null; }
}

function tooManyFailures(attemptKey) {
    const record = failedLogins.get(attemptKey);
    if (!record) return false;
    if (Date.now() - record.firstFailureAt > FAILED_LOGIN_WINDOW_MILLISECONDS) { failedLogins.delete(attemptKey); return false; }
    return record.failureCount >= FAILED_LOGIN_LIMIT;
}

function recordFailure(attemptKey) {
    const record = failedLogins.get(attemptKey);
    if (record) record.failureCount += 1;
    else failedLogins.set(attemptKey, { firstFailureAt: Date.now(), failureCount: 1 });
}

// ── Requests and responses ──
function sendJson(response, statusCode, body) {
    response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify(body));
}

function readBody(request, maximumBytes) {
    return new Promise(function (resolve, reject) {
        const chunks = [];
        let receivedBytes = 0;
        request.on('data', function (chunk) {
            receivedBytes += chunk.length;
            if (receivedBytes > maximumBytes) { reject(new Error('too large')); request.destroy(); return; }
            chunks.push(chunk);
        });
        request.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
        request.on('error', reject);
    });
}

async function handleAccount(request, response, isRegistration) {
    let credentials;
    try { credentials = JSON.parse(await readBody(request, MAXIMUM_ACCOUNT_BODY_BYTES)); } catch (error) { return sendJson(response, 400, { error: 'Bad request.' }); }
    const userName = String(credentials.name || '').trim().toLowerCase();
    const password = String(credentials.password || '');
    if (!NAME_PATTERN.test(userName)) return sendJson(response, 400, { error: 'Name: 3 to 20 letters, digits, "-" or "_".' });
    if (password.length < MINIMUM_PASSWORD_LENGTH || password.length > MAXIMUM_PASSWORD_LENGTH) return sendJson(response, 400, { error: 'Password: at least ' + MINIMUM_PASSWORD_LENGTH + ' characters.' });

    const attemptKey = request.socket.remoteAddress + '|' + userName;
    if (tooManyFailures(attemptKey)) return sendJson(response, 429, { error: 'Too many attempts. Try again in a quarter of an hour.' });

    if (isRegistration) {
        if (users[userName]) return sendJson(response, 409, { error: 'That name is taken.' });
        const saltHex = randomBytes(16).toString('hex');
        users[userName] = { saltHex: saltHex, passwordHashHex: hashPassword(password, saltHex), createdAt: new Date().toISOString() };
        await storeUsers();
        return sendJson(response, 200, { name: userName, token: signToken(userName) });
    }
    const user = users[userName];
    // A hash is computed even for an unknown name, so the answer takes the same time either way.
    const computedHash = Buffer.from(hashPassword(password, user ? user.saltHex : '00'.repeat(16)), 'hex');
    const storedHash = user ? Buffer.from(user.passwordHashHex, 'hex') : Buffer.alloc(64);
    if (!user || !timingSafeEqual(computedHash, storedHash)) {
        recordFailure(attemptKey);
        return sendJson(response, 401, { error: 'Wrong name or password.' });
    }
    failedLogins.delete(attemptKey);
    return sendJson(response, 200, { name: userName, token: signToken(userName) });
}

// ── Saves: saves/games/<user>/<slot>.json holds the game, <slot>.meta.json its one-line summary ──
async function handleSaves(request, response, slotId) {
    const userName = userOfRequest(request);
    if (!userName) return sendJson(response, 401, { error: 'Sign in first.' });
    const userDirectory = join(GAMES_DIRECTORY, userName);

    if (!slotId) {
        if (request.method !== 'GET') return sendJson(response, 405, { error: 'Method not allowed.' });
        const summaries = {};
        const fileNames = existsSync(userDirectory) ? await readdir(userDirectory) : [];
        for (const listedSlotId of SLOT_IDS) {
            if (!fileNames.includes(listedSlotId + '.meta.json')) continue;
            try { summaries[listedSlotId] = JSON.parse(await readFile(join(userDirectory, listedSlotId + '.meta.json'), 'utf8')); } catch (error) { /* a broken summary is skipped */ }
        }
        return sendJson(response, 200, { saves: summaries });
    }

    if (!SLOT_IDS.includes(slotId)) return sendJson(response, 404, { error: 'No such slot.' });
    const gameFile = join(userDirectory, slotId + '.json');
    const summaryFile = join(userDirectory, slotId + '.meta.json');

    if (request.method === 'GET') {
        if (!existsSync(gameFile)) return sendJson(response, 404, { error: 'Empty slot.' });
        response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        return response.end(await readFile(gameFile));
    }
    if (request.method === 'PUT') {
        let bodyText;
        let savedGame;
        try { bodyText = await readBody(request, MAXIMUM_SAVE_BYTES); savedGame = JSON.parse(bodyText); } catch (error) { return sendJson(response, 400, { error: 'The save could not be read (or is too large).' }); }
        if (!savedGame || typeof savedGame !== 'object' || !savedGame.world || typeof savedGame.summary !== 'object') return sendJson(response, 400, { error: 'Not a saved game.' });
        // Only short text and numbers are kept in the summary.
        const summary = {};
        for (const key of ['playerName', 'causeName', 'objectiveTitle', 'seasonLabel', 'savedAt']) summary[key] = String(savedGame.summary[key] || '').slice(0, 80);
        summary.turn = Number(savedGame.summary.turn) || 0;
        summary.progress = Number(savedGame.summary.progress) || 0;
        await mkdir(userDirectory, { recursive: true });
        await writeFile(gameFile + '.tmp', bodyText);
        await rename(gameFile + '.tmp', gameFile);
        await writeFile(summaryFile, JSON.stringify(summary));
        return sendJson(response, 200, { saved: true, summary: summary });
    }
    if (request.method === 'DELETE') {
        await rm(gameFile, { force: true });
        await rm(summaryFile, { force: true });
        return sendJson(response, 200, { deleted: true });
    }
    return sendJson(response, 405, { error: 'Method not allowed.' });
}

// ── Static files ──
async function serveFile(request, response, urlPath) {
    let relativePath;
    try { relativePath = normalize(decodeURIComponent(urlPath)).replace(/^[\\/]+/, ''); } catch (error) { response.writeHead(400); return response.end('bad request'); }
    if (!relativePath) relativePath = 'index.html';
    const pathParts = relativePath.split(sep);
    const isPrivate = pathParts.some(function (part) { return part.startsWith('.') || part === '..'; }) || PRIVATE_FOLDERS.includes(pathParts[0]) || relativePath === 'server.mjs';
    const filePath = join(PROJECT_DIRECTORY, relativePath);
    if (isPrivate || !filePath.startsWith(PROJECT_DIRECTORY + sep)) { response.writeHead(404); return response.end('not found'); }
    try {
        const body = await readFile(filePath);
        response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
        response.end(body);
    } catch (error) { response.writeHead(404); response.end('not found'); }
}

createServer(async function (request, response) {
    const urlPath = request.url.split('?')[0];
    try {
        if (urlPath === '/api/status') return sendJson(response, 200, { saves: true, user: userOfRequest(request) });
        if (urlPath === '/api/register' && request.method === 'POST') return await handleAccount(request, response, true);
        if (urlPath === '/api/login' && request.method === 'POST') return await handleAccount(request, response, false);
        if (urlPath === '/api/saves') return await handleSaves(request, response, null);
        if (urlPath.startsWith('/api/saves/')) return await handleSaves(request, response, urlPath.slice('/api/saves/'.length));
        if (urlPath.startsWith('/api/')) return sendJson(response, 404, { error: 'Unknown request.' });
        if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405); return response.end(); }
        return await serveFile(request, response, urlPath);
    } catch (error) {
        console.error(error);
        if (!response.headersSent) sendJson(response, 500, { error: 'Server error.' });
    }
}).listen(PORT, HOST, function () {
    console.log('The Last Day of AIs — http://' + (HOST === '0.0.0.0' ? 'localhost' : HOST) + ':' + PORT + '  (saves in ' + SAVES_DIRECTORY + ')');
});
