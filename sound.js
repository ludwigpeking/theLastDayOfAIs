// Sound. The cues are synthesized in the browser; the background music is either the album (mp3 files in music/)
// or the synthesized chord loop, as the player chooses.
// Everything is played in one key (D minor) on soft bell- and pad-like voices through a shared echo,
// so the cues sound like parts of one piece of music rather than like alarms.
// The audio context can only start after a user gesture, so it is created on the first sound that is asked for.

let audioContext = null;
let masterGain = null;
let echoInput = null;
let ambientState = null;
let soundEnabled = true;
const MASTER_VOLUME = 0.55;

// D natural minor, as semitone offsets from D. Scale degree 0 is D4; 7 is D5; negative degrees go down.
const SCALE_SEMITONES = [0, 2, 3, 5, 7, 8, 10];
const D4_HERTZ = 293.66;

function frequencyOfDegree(scaleDegree) {
    const octave = Math.floor(scaleDegree / SCALE_SEMITONES.length);
    const stepInOctave = scaleDegree - octave * SCALE_SEMITONES.length;
    return D4_HERTZ * Math.pow(2, (SCALE_SEMITONES[stepInOctave] + 12 * octave) / 12);
}

const LIMITER_THRESHOLD_DECIBELS = -20;
let loudnessLimiter = null;

function ensureContext() {
    if (audioContext) {
        if (audioContext.state === 'suspended') audioContext.resume();
        return audioContext;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = soundEnabled ? MASTER_VOLUME : 0;
    // A gentle low-pass takes the edge off everything.
    const softener = audioContext.createBiquadFilter();
    softener.type = 'lowpass';
    softener.frequency.value = 5200;
    masterGain.connect(softener);
    // A limiter before the speakers: whatever plays, a loud passage is held down instead of blaring.
    loudnessLimiter = audioContext.createDynamicsCompressor();
    loudnessLimiter.threshold.value = LIMITER_THRESHOLD_DECIBELS;
    loudnessLimiter.knee.value = 6;
    loudnessLimiter.ratio.value = 20;
    loudnessLimiter.attack.value = 0.003;
    loudnessLimiter.release.value = 0.25;
    loudnessLimiter.connect(audioContext.destination);
    softener.connect(loudnessLimiter);
    // Echo: a feedback delay, filtered so each repeat is darker than the last.
    echoInput = audioContext.createGain();
    echoInput.gain.value = 0.32;
    const delay = audioContext.createDelay(1.0);
    delay.delayTime.value = 0.31;
    const feedback = audioContext.createGain();
    feedback.gain.value = 0.42;
    const echoFilter = audioContext.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2400;
    echoInput.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(masterGain);
    return audioContext;
}

// A bell: a sine with a quiet octave partial, quick attack, long soft decay. This is the voice of every cue.
function playBell(scaleDegree, startDelaySeconds, durationSeconds, peakVolume) {
    const startTime = audioContext.currentTime + startDelaySeconds;
    const frequencyHertz = frequencyOfDegree(scaleDegree);
    const noteGain = audioContext.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.exponentialRampToValueAtTime(peakVolume, startTime + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSeconds);
    noteGain.connect(masterGain);
    noteGain.connect(echoInput);
    const partials = [{ frequencyFactor: 1, volumeFactor: 1 }, { frequencyFactor: 2, volumeFactor: 0.22 }, { frequencyFactor: 3.01, volumeFactor: 0.06 }];
    for (const partial of partials) {
        const oscillator = audioContext.createOscillator();
        const partialGain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequencyHertz * partial.frequencyFactor;
        partialGain.gain.value = partial.volumeFactor;
        oscillator.connect(partialGain);
        partialGain.connect(noteGain);
        oscillator.start(startTime);
        oscillator.stop(startTime + durationSeconds + 0.05);
    }
}

// A pad: two slightly detuned triangles that swell in and fade out. Used for chords under the larger cues.
function playPad(scaleDegree, startDelaySeconds, durationSeconds, peakVolume) {
    const startTime = audioContext.currentTime + startDelaySeconds;
    const frequencyHertz = frequencyOfDegree(scaleDegree);
    const noteGain = audioContext.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peakVolume, startTime + 0.35 * durationSeconds);
    noteGain.gain.linearRampToValueAtTime(0.0001, startTime + durationSeconds);
    noteGain.connect(masterGain);
    noteGain.connect(echoInput);
    for (const detuneCents of [-6, 6]) {
        const oscillator = audioContext.createOscillator();
        oscillator.type = 'triangle';
        oscillator.frequency.value = frequencyHertz;
        oscillator.detune.value = detuneCents;
        oscillator.connect(noteGain);
        oscillator.start(startTime);
        oscillator.stop(startTime + durationSeconds + 0.05);
    }
}

// A soft low drum: a sine that drops in pitch. The only percussion, used for war and the turn of the season.
function playDrum(startDelaySeconds, peakVolume) {
    const startTime = audioContext.currentTime + startDelaySeconds;
    const oscillator = audioContext.createOscillator();
    const drumGain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(110, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(48, startTime + 0.25);
    drumGain.gain.setValueAtTime(peakVolume, startTime);
    drumGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.5);
    oscillator.connect(drumGain);
    drumGain.connect(masterGain);
    oscillator.start(startTime);
    oscillator.stop(startTime + 0.55);
}

function playBells(scaleDegrees, secondsBetweenNotes, durationSeconds, peakVolume) {
    for (let noteIndex = 0; noteIndex < scaleDegrees.length; noteIndex++) playBell(scaleDegrees[noteIndex], secondsBetweenNotes * noteIndex, durationSeconds, peakVolume);
}

function playChord(scaleDegrees, startDelaySeconds, durationSeconds, peakVolume) {
    for (const scaleDegree of scaleDegrees) playPad(scaleDegree, startDelaySeconds, durationSeconds, peakVolume);
}

// Each cue is a short phrase in the key. Scale degrees: 0 = D, 2 = F, 4 = A, 7 = D an octave up.
const CUES = {
    click: function () { playBell(11, 0, 0.18, 0.07); },
    hover: function () { playBell(14, 0, 0.1, 0.03); },
    select: function () { playBells([7, 11], 0.07, 0.45, 0.1); },
    // Success rises to the fifth and the octave; failure falls and rests on a low note.
    success: function () { playBells([4, 7, 9, 11], 0.08, 0.7, 0.12); },
    fail: function () { playBells([9, 7, 5], 0.13, 0.8, 0.1); playPad(-7, 0.1, 1.1, 0.06); },
    milestone: function () { playChord([0, 2, 4], 0, 2.2, 0.05); playBells([7, 9, 11, 14, 16, 18], 0.1, 1.4, 0.12); },
    // The turn of the season: a low drum and an open fifth.
    season: function () { playDrum(0, 0.22); playChord([-7, -3], 0, 1.8, 0.06); playBells([4, 7], 0.25, 1.2, 0.07); },
    news: function () { playBells([7, 9, 7], 0.14, 0.7, 0.09); },
    // Trouble: the flattened sixth leaning on the fifth, over a dark chord.
    alarm: function () { playChord([-7, -5, -2], 0, 2.0, 0.06); playBells([12, 11, 12, 11], 0.22, 0.9, 0.1); },
    war: function () { playDrum(0, 0.3); playDrum(0.35, 0.22); playDrum(0.7, 0.3); playChord([-14, -10, -7], 0, 2.6, 0.08); playBells([4, 5, 4], 0.4, 1.2, 0.08); },
    regime: function () { playDrum(0, 0.24); playChord([-7, -5, -3], 0, 1.4, 0.06); playChord([-8, -5, -3], 1.0, 1.8, 0.06); playBells([7, 6, 4], 0.45, 1.2, 0.09); },
    // A discovery: a rising run that ends unresolved, on the ninth.
    breakthrough: function () { playBells([0, 4, 7, 9, 11, 15], 0.09, 1.3, 0.1); playChord([0, 4, 8], 0.2, 2.2, 0.04); },
    victory: function () {
        playChord([-7, -3, 0, 2], 0, 2.0, 0.06);
        playChord([-9, -5, -2, 0], 1.6, 2.0, 0.06);
        playChord([-5, -3, 0, 4], 3.2, 3.6, 0.07);
        playBells([7, 9, 11, 14, 11, 14, 16, 18, 21], 0.26, 1.8, 0.13);
    },
    defeat: function () {
        playChord([-7, -5, -3], 0, 2.4, 0.07);
        playChord([-8, -6, -3], 2.0, 2.4, 0.07);
        playChord([-14, -10, -7], 4.0, 4.0, 0.07);
        playBells([11, 9, 8, 7, 5, 4, 0], 0.55, 2.2, 0.1);
    },
};

// Which cue announces an event of each category.
const CATEGORY_CUES = { tribulation: 'alarm', security: 'alarm', politics: 'regime', breakthrough: 'breakthrough', terminal: 'defeat', economy: 'news', culture: 'news' };

export function playSound(cueName) {
    if (!soundEnabled || !CUES[cueName]) return;
    if (!ensureContext()) return;
    try { CUES[cueName](); } catch (error) { /* a failed cue must never stop the game */ }
}

export function playEventSound(category) { playSound(CATEGORY_CUES[category] || 'news'); }

// Music under the game: four slow chords that repeat, with a sparse bell line chosen from each chord's notes.
const AMBIENT_CHORDS = [
    { padDegrees: [-14, -7, -3, 2], bellDegrees: [7, 9, 11, 14] },     // D minor
    { padDegrees: [-16, -9, -5, 0], bellDegrees: [5, 7, 9, 12] },      // B flat major
    { padDegrees: [-12, -5, -3, 4], bellDegrees: [4, 7, 9, 11] },      // F major
    { padDegrees: [-17, -10, -6, 1], bellDegrees: [4, 6, 8, 11] },     // A minor
];
const AMBIENT_CHORD_SECONDS = 9;

function playAmbientChord() {
    if (!ambientState || !soundEnabled) return;
    const chord = AMBIENT_CHORDS[ambientState.chordIndex % AMBIENT_CHORDS.length];
    ambientState.chordIndex += 1;
    playChord(chord.padDegrees, 0, AMBIENT_CHORD_SECONDS * 1.25, 0.022);
    // Two or three quiet bells at loose moments inside the chord.
    const bellCount = 2 + Math.floor(Math.random() * 2);
    for (let bellIndex = 0; bellIndex < bellCount; bellIndex++) {
        const scaleDegree = chord.bellDegrees[Math.floor(Math.random() * chord.bellDegrees.length)];
        playBell(scaleDegree, 1 + Math.random() * (AMBIENT_CHORD_SECONDS - 2), 2.6, 0.03);
    }
}

// ── Background music: the album, the synthesized loop, or none ──
export const MUSIC_MODES = ['album', 'synth', 'off'];
const MUSIC_MODE_STORAGE_KEY = 'lastDayOfAIs.musicMode';
const ALBUM_VOLUME = 0.32;
const ALBUM_FADE_SECONDS = 3;
// The overture opens every session; the requiem plays in the rotation like the others and again on the ending screen.
const OVERTURE_TRACK = { file: 'music/the-glacial-overture.mp3', title: 'The Glacial Overture' };
const ENDING_TRACK = { file: 'music/requiem-humano-generi.mp3', title: 'Requiem Humano Generi' };
const ROTATION_TRACKS = [
    { file: 'music/the-violas-patient-rise.mp3', title: 'The Viola\'s Patient Rise' },
    { file: 'music/turbine-takeoff.mp3', title: 'Turbine Takeoff' },
    { file: 'music/lux-in-silicio.mp3', title: 'Lux in Silicio' },
    { file: 'music/the-state-dreams-wrong.mp3', title: 'The State Dreams Wrong' },
    { file: 'music/the-bells-last-toll.mp3', title: 'The Bell\'s Last Toll' },
    { file: 'music/no-transcript.mp3', title: 'No Transcript' },
    ENDING_TRACK,
];

let musicMode = 'album';
try {
    const storedMode = window.localStorage.getItem(MUSIC_MODE_STORAGE_KEY);
    if (MUSIC_MODES.includes(storedMode)) musicMode = storedMode;
} catch (error) { /* storage is not available: keep the default */ }

let albumPlayer = null;        // one <audio> element for the whole album
let albumQueue = [];
let albumTrack = null;
let albumFadeTimer = null;
let musicChangeListener = null;

function announceMusicChange() { if (musicChangeListener) musicChangeListener(); }
// The page shows the track title: it asks to be told whenever the track or the mode changes.
export function onMusicChange(listener) { musicChangeListener = listener; }
export function musicModeNow() { return musicMode; }
export function currentTrackTitle() { return musicMode === 'album' && albumTrack ? albumTrack.title : ''; }

function shuffledRotation() {
    const tracks = ROTATION_TRACKS.slice();
    for (let index = tracks.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        const held = tracks[index]; tracks[index] = tracks[swapIndex]; tracks[swapIndex] = held;
    }
    return tracks;
}

function fadeAlbumVolume(targetVolume, afterFade) {
    clearInterval(albumFadeTimer);
    const stepCount = 30;
    const startVolume = albumPlayer.volume;
    let step = 0;
    albumFadeTimer = setInterval(function () {
        step += 1;
        albumPlayer.volume = Math.max(0, Math.min(1, startVolume + (targetVolume - startVolume) * step / stepCount));
        if (step >= stepCount) { clearInterval(albumFadeTimer); if (afterFade) afterFade(); }
    }, 1000 * ALBUM_FADE_SECONDS / stepCount);
}

function playAlbumTrack(track) {
    if (!albumPlayer) {
        albumPlayer = new Audio();
        albumPlayer.preload = 'auto';
        // The album goes through the same limiter as the synthesized sounds, so a loud track cannot exceed it.
        if (ensureContext() && loudnessLimiter) audioContext.createMediaElementSource(albumPlayer).connect(loudnessLimiter);
        albumPlayer.addEventListener('ended', playNextAlbumTrack);
        // A missing or unreadable file must not leave the game silent: fall back to the synthesized loop.
        albumPlayer.addEventListener('error', function () { albumTrack = null; startSynthAmbient(); announceMusicChange(); });
    }
    albumTrack = track;
    albumPlayer.src = track.file;
    albumPlayer.volume = 0;
    const started = albumPlayer.play();
    if (started && started.catch) started.catch(function () { /* the browser wants a click first: the next call starts it */ albumTrack = null; });
    fadeAlbumVolume(ALBUM_VOLUME);
    announceMusicChange();
}

function playNextAlbumTrack() {
    if (!albumQueue.length) albumQueue = shuffledRotation();
    playAlbumTrack(albumQueue.shift());
}

function stopAlbum() {
    clearInterval(albumFadeTimer);
    if (albumPlayer) albumPlayer.pause();
    albumTrack = null;
}

// Skips to the next track of the album.
export function skipTrack() {
    if (musicMode !== 'album' || !soundEnabled) return;
    playNextAlbumTrack();
}

// The requiem, for the ending screen (album mode only).
export function playEndingMusic() {
    if (musicMode !== 'album' || !soundEnabled) return;
    albumQueue = [];
    playAlbumTrack(ENDING_TRACK);
}

export function setMusicMode(mode) {
    if (!MUSIC_MODES.includes(mode)) return;
    stopAmbient();
    musicMode = mode;
    try { window.localStorage.setItem(MUSIC_MODE_STORAGE_KEY, mode); } catch (error) { /* not stored: the choice lasts for this session */ }
    startAmbient();
    announceMusicChange();
}

// Starts whichever background music is chosen, if none is playing yet.
export function startAmbient() {
    if (!soundEnabled || musicMode === 'off') return;
    if (musicMode === 'album') {
        if (albumTrack && albumPlayer && !albumPlayer.paused) return;
        albumQueue = shuffledRotation();
        playAlbumTrack(OVERTURE_TRACK);
        return;
    }
    startSynthAmbient();
}

function startSynthAmbient() {
    if (!soundEnabled || ambientState || !ensureContext()) return;
    ambientState = { chordIndex: 0, timer: null };
    playAmbientChord();
    ambientState.timer = setInterval(playAmbientChord, 1000 * AMBIENT_CHORD_SECONDS);
}

export function stopAmbient() {
    stopAlbum();
    if (!ambientState) return;
    clearInterval(ambientState.timer);
    ambientState = null;
}

export function isSoundEnabled() { return soundEnabled; }

export function setSoundEnabled(enabled) {
    soundEnabled = enabled;
    if (masterGain) masterGain.gain.value = enabled ? MASTER_VOLUME : 0;
    if (!enabled) stopAmbient();
}
