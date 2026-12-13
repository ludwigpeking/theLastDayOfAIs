// Saved games. With the game server (server.mjs) each player signs in and their saves live on the server,
// so they follow the player to any device. Without it (a plain file server) saves stay in this browser.
// Either way the same four slots exist: an autosave written every season, and three the player chooses.

export const SAVE_SLOTS = [
    { id: 'auto', label: 'Autosave' },
    { id: 'slot1', label: 'Slot 1' },
    { id: 'slot2', label: 'Slot 2' },
    { id: 'slot3', label: 'Slot 3' },
];

const TOKEN_KEY = 'lastDayOfAIs.token';
const USER_NAME_KEY = 'lastDayOfAIs.userName';
const DATABASE_NAME = 'lastDayOfAIs';
const STORE_NAME = 'saves';

let serverAvailable = null;

function storedToken() { return localStorage.getItem(TOKEN_KEY) || ''; }

async function requestJson(method, path, body) {
    const headers = {};
    if (storedToken()) headers.authorization = 'Bearer ' + storedToken();
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let answer = null;
    try { answer = await response.json(); } catch (error) { answer = null; }
    if (!response.ok) {
        if (response.status === 401 && path.startsWith('/api/saves')) signOut();
        throw new Error(answer && answer.error ? answer.error : 'The server refused (' + response.status + ').');
    }
    return answer;
}

// Is the game server answering? Asked once; a plain file server answers no.
export async function detectServer() {
    if (serverAvailable !== null) return serverAvailable;
    try {
        const response = await fetch('/api/status', { headers: storedToken() ? { authorization: 'Bearer ' + storedToken() } : {} });
        const answer = response.ok ? await response.json() : null;
        serverAvailable = Boolean(answer && answer.saves);
        if (serverAvailable && !answer.user) signOut();
    } catch (error) { serverAvailable = false; }
    return serverAvailable;
}

export function hasServer() { return serverAvailable === true; }
export function signedInName() { return hasServer() ? (localStorage.getItem(USER_NAME_KEY) || '') : ''; }
// Saves can be written when there is no server (this browser keeps them) or when the player is signed in.
export function canSave() { return serverAvailable === false || Boolean(signedInName()); }

export async function signIn(name, password, isNewAccount) {
    const answer = await requestJson('POST', isNewAccount ? '/api/register' : '/api/login', { name: name, password: password });
    localStorage.setItem(TOKEN_KEY, answer.token);
    localStorage.setItem(USER_NAME_KEY, answer.name);
    return answer.name;
}

export function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_NAME_KEY);
}

// ── This browser's own store, used when there is no server ──
function openDatabase() {
    return new Promise(function (resolve, reject) {
        const request = indexedDB.open(DATABASE_NAME, 1);
        request.onupgradeneeded = function () { request.result.createObjectStore(STORE_NAME); };
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { reject(request.error); };
    });
}

async function localRequest(mode, makeRequest) {
    const database = await openDatabase();
    return new Promise(function (resolve, reject) {
        const transaction = database.transaction(STORE_NAME, mode);
        const request = makeRequest(transaction.objectStore(STORE_NAME));
        transaction.oncomplete = function () { database.close(); resolve(request.result); };
        transaction.onerror = function () { database.close(); reject(transaction.error); };
    });
}

// ── The four operations, the same wherever the saves live ──
// Returns { slotId: summary } for the filled slots.
export async function listSaves() {
    if (hasServer()) return (await requestJson('GET', '/api/saves')).saves;
    const summaries = {};
    for (const slot of SAVE_SLOTS) {
        const savedGame = await localRequest('readonly', function (store) { return store.get(slot.id); });
        if (savedGame) summaries[slot.id] = savedGame.summary;
    }
    return summaries;
}

// savedGame = { summary: { playerName, objectiveTitle, seasonLabel, turn, progress, savedAt }, world, messages }
export async function writeSave(slotId, savedGame) {
    if (hasServer()) return requestJson('PUT', '/api/saves/' + slotId, savedGame);
    return localRequest('readwrite', function (store) { return store.put(savedGame, slotId); });
}

export async function readSave(slotId) {
    if (hasServer()) return requestJson('GET', '/api/saves/' + slotId);
    return localRequest('readonly', function (store) { return store.get(slotId); });
}

export async function deleteSave(slotId) {
    if (hasServer()) return requestJson('DELETE', '/api/saves/' + slotId);
    return localRequest('readwrite', function (store) { return store.delete(slotId); });
}
