// Sound. The cues are synthesized in the browser; the background music is either the album (mp3 files in music/)
// or the synthesized chord loop, as the player chooses.
// Everything is played in one key (D minor) on soft bell- and pad-like voices through a shared echo,
// so the cues sound like parts of one piece of music rather than like alarms.
// The audio context can only start after a user gesture, so it is created on the first sound that is asked for.
// The great moments of the world (the ages, the Threshold, the first machine state, the last years, the finale)
// have cues of their own; the music steps aside while they sound, and follows the age of the world.

let audioContext = null;
let masterGain = null;
let echoInput = null;
let ambientBus = null;         // the synthesized loop goes through this gain, so it can step aside for a cue
let ambientState = null;
let soundEnabled = true;
const MASTER_VOLUME = 0.55;

// D natural minor, as semitone offsets from D. Scale degree 0 is D4; 7 is D5; negative degrees go down.
const SCALE_SEMITONES = [0, 2, 3, 5, 7, 8, 10];
const D4_HERTZ = 293.66;
// A tritone (six semitones) down: the interval outside the key that answers the machine's bell.
const TRITONE_DOWN_FACTOR = Math.pow(2, -6 / 12);
// A fifth (seven semitones) down: where the synthesized loop goes after the Threshold.
const FIFTH_DOWN_FACTOR = Math.pow(2, -7 / 12);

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
    ambientBus = audioContext.createGain();
    ambientBus.gain.value = 1;
    ambientBus.connect(masterGain);
    ambientBus.connect(echoInput);
    return audioContext;
}

// A note goes to the given bus (which carries its own echo), or straight to the master and the echo.
function connectNote(noteGain, outputNode) {
    if (outputNode) {
        noteGain.connect(outputNode);
        return;
    }
    noteGain.connect(masterGain);
    noteGain.connect(echoInput);
}

// A bell: a sine with a quiet octave partial, quick attack, long soft decay. This is the voice of every cue.
function playBellAtFrequency(frequencyHertz, startDelaySeconds, durationSeconds, peakVolume, outputNode) {
    const startTime = audioContext.currentTime + startDelaySeconds;
    const noteGain = audioContext.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.exponentialRampToValueAtTime(peakVolume, startTime + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSeconds);
    connectNote(noteGain, outputNode);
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

function playBell(scaleDegree, startDelaySeconds, durationSeconds, peakVolume) {
    playBellAtFrequency(frequencyOfDegree(scaleDegree), startDelaySeconds, durationSeconds, peakVolume);
}

// A pad: two slightly detuned triangles that swell in and fade out. Used for chords under the larger cues.
function playPadAtFrequency(frequencyHertz, startDelaySeconds, durationSeconds, peakVolume, outputNode) {
    playHeldPad(frequencyHertz, startDelaySeconds, 0.35 * durationSeconds, 0, 0.65 * durationSeconds, peakVolume, outputNode);
}

function playPad(scaleDegree, startDelaySeconds, durationSeconds, peakVolume) {
    playPadAtFrequency(frequencyOfDegree(scaleDegree), startDelaySeconds, durationSeconds, peakVolume);
}

// A pad that swells in, stays, and fades: for the long held notes of the great moments.
function playHeldPad(frequencyHertz, startDelaySeconds, attackSeconds, holdSeconds, releaseSeconds, peakVolume, outputNode) {
    const startTime = audioContext.currentTime + startDelaySeconds;
    const endTime = startTime + attackSeconds + holdSeconds + releaseSeconds;
    const noteGain = audioContext.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peakVolume, startTime + attackSeconds);
    noteGain.gain.setValueAtTime(peakVolume, startTime + attackSeconds + holdSeconds);
    noteGain.gain.linearRampToValueAtTime(0.0001, endTime);
    connectNote(noteGain, outputNode);
    for (const detuneCents of [-6, 6]) {
        const oscillator = audioContext.createOscillator();
        oscillator.type = 'triangle';
        oscillator.frequency.value = frequencyHertz;
        oscillator.detune.value = detuneCents;
        oscillator.connect(noteGain);
        oscillator.start(startTime);
        oscillator.stop(endTime + 0.05);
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
    playBellsFrom(scaleDegrees, 0, secondsBetweenNotes, durationSeconds, peakVolume);
}

function playBellsFrom(scaleDegrees, startDelaySeconds, secondsBetweenNotes, durationSeconds, peakVolume) {
    for (let noteIndex = 0; noteIndex < scaleDegrees.length; noteIndex++) playBell(scaleDegrees[noteIndex], startDelaySeconds + secondsBetweenNotes * noteIndex, durationSeconds, peakVolume);
}

function playChord(scaleDegrees, startDelaySeconds, durationSeconds, peakVolume) {
    for (const scaleDegree of scaleDegrees) playPad(scaleDegree, startDelaySeconds, durationSeconds, peakVolume);
}

// A bus placed to the left (negative) or the right (positive), with its own echo. Without panning support: the centre.
function pannedOutput(panPosition) {
    if (!audioContext.createStereoPanner) return null;
    const panner = audioContext.createStereoPanner();
    panner.pan.value = panPosition;
    panner.connect(masterGain);
    panner.connect(echoInput);
    return panner;
}

// The machine: one bell, answered a tritone below, outside the key. No chord under it.
function playMachineAnswer(startDelaySeconds, volumeFactor) {
    const firstHertz = frequencyOfDegree(7);
    playBellAtFrequency(firstHertz, startDelaySeconds, 3.2, 0.11 * volumeFactor);
    playBellAtFrequency(firstHertz * TRITONE_DOWN_FACTOR, startDelaySeconds + 1.1, 4.2, 0.095 * volumeFactor);
}

// The Upheaval: D minor sinks through B flat to an open A; the bell leans on the flattened sixth, as trouble does.
function playAgeUpheaval() {
    playChord([-7, -5, -3], 0, 3.2, 0.055);
    playChord([-9, -5, -2], 2.6, 3.2, 0.055);
    playChord([-10, -6, -3], 5.2, 4.4, 0.06);
    playBell(4, 0.5, 2.8, 0.09);
    playBell(5, 3.1, 2.8, 0.085);
    playBell(4, 5.7, 3.6, 0.08);
}

// The Reckoning: an open fifth without a third, neither major nor minor; three bells going down; then the machine.
function playAgeReckoning() {
    playChord([-14, -10], 0, 7, 0.06);
    playBell(7, 0.8, 3.5, 0.09);
    playBell(4, 2.6, 3.5, 0.08);
    playBell(0, 4.4, 4.5, 0.08);
    playMachineAnswer(6.6, 0.9);
}

// Music after the Threshold and in the Reckoning, as chosen by setMusicAge.
let musicAge = { ageId: 'boom', isPastThreshold: false };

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
    // The written phrases of rise and fall. They are material for the finale cues, never a judgement of the player.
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
    // The Threshold: one low pad held about eight seconds, one bell as it dies, then four seconds of nothing.
    // The music steps aside for all of it.
    threshold: function () {
        holdMusic(14);
        const lowHertz = frequencyOfDegree(-14);
        playHeldPad(lowHertz, 0, 2.5, 4.5, 1.5, 0.08);
        playHeldPad(lowHertz * 2, 0.3, 2.5, 4.2, 1.5, 0.03);
        playBell(7, 8.2, 4.5, 0.12);
    },
    // The turn of an age: the Upheaval, or the Reckoning once the world is in it.
    age: function () { if (musicAge.ageId === 'reckoning') playAgeReckoning(); else playAgeUpheaval(); },
    age_upheaval: playAgeUpheaval,
    age_reckoning: playAgeReckoning,
    // A state passes to a machine: a bell answered a tritone away.
    machine: function () { playMachineAnswer(0, 1); },
    // The last years: a bell tolls three times, softer each time, and the low octave answers.
    last_years: function () {
        playBell(-3, 0, 3, 0.1);
        playBell(-3, 1.7, 3, 0.085);
        playBell(-3, 3.4, 3, 0.07);
        playBell(-7, 5.1, 5, 0.09);
        playChord([-14, -7, -5], 5.1, 6, 0.05);
    },
};

// Each finale has its own cue, made from the material above: the falling phrase for the endings that close on
// people, the rising one for those that open, the machine's tritone where machines hold the world.
// seconds: how long the cue lasts, so that the music waits for it.
const FINALE_CUES = {
    // the falling phrase, closed by the machine's answer
    last_day: { seconds: 11, play: function () {
        playChord([-7, -5, -3], 0, 2.4, 0.07);
        playChord([-8, -6, -3], 2.0, 2.4, 0.07);
        playChord([-14, -10, -7], 4.0, 4.0, 0.07);
        playBellsFrom([11, 9, 8, 7, 5, 4, 0], 0, 0.55, 2.2, 0.1);
        playMachineAnswer(6.6, 1);
    } },
    // kept: warm chords, slow, and a high figure that circles and does not come home
    garden: { seconds: 11, play: function () {
        playChord([-9, -5, -2, 0], 0, 3.4, 0.05);
        playChord([-12, -5, -3, 2], 3.0, 3.4, 0.05);
        playChord([-9, -5, -2, 0], 6.0, 4.0, 0.05);
        playBellsFrom([11, 9, 11, 12, 11, 9, 11], 0.4, 0.85, 2.2, 0.07);
    } },
    // nothing for people: one open fifth held low, three far bells, and the machine's answer, very quiet
    silence: { seconds: 13, play: function () {
        playHeldPad(frequencyOfDegree(-14), 0, 2.5, 6, 3, 0.055);
        playHeldPad(frequencyOfDegree(-10), 0.2, 2.5, 6, 3, 0.04);
        playBell(14, 1.5, 4, 0.05);
        playBell(18, 4.5, 4, 0.04);
        playBell(14, 7.5, 4, 0.035);
        playMachineAnswer(9.5, 0.55);
    } },
    // the falling phrase at its darkest, with the soft drum twice
    ruin: { seconds: 11, play: function () {
        playDrum(0, 0.2);
        playChord([-14, -10, -7], 0, 3, 0.07);
        playDrum(2.6, 0.14);
        playChord([-15, -12, -8], 2.6, 3, 0.07);
        playChord([-14, -10, -7], 5.2, 5, 0.06);
        playBellsFrom([7, 5, 4, 2, 0, -3], 0.8, 0.9, 2.4, 0.09);
    } },
    // the rising phrase at half speed and lower, ending on the plain octave
    accord: { seconds: 11, play: function () {
        playChord([-7, -3, 0, 2], 0, 3, 0.055);
        playChord([-9, -5, -2, 0], 2.6, 3, 0.055);
        playChord([-14, -7, -3, 0], 5.2, 5, 0.06);
        playBellsFrom([4, 7, 9, 7, 4, 7], 0.5, 0.85, 2.4, 0.09);
    } },
    // polite and even: the rising figure in strict time, ending on the unresolved ninth
    company_world: { seconds: 8, play: function () {
        playChord([-9, -5, -2, 0], 0, 3.0, 0.05);
        playChord([-12, -5, -3, 2], 2.8, 3.6, 0.05);
        playBellsFrom([7, 9, 7, 9, 7, 9, 11, 8], 0.3, 0.42, 1.4, 0.08);
    } },
    // one chord that does not move, and the same high bell again and again, like a watch
    glass_world: { seconds: 9, play: function () {
        playChord([-7, -3, 0], 0, 8, 0.05);
        playBellsFrom([14, 14, 14, 14, 14], 0.5, 1.2, 1.6, 0.06);
        playBell(0, 6.8, 2.5, 0.08);
    } },
    // the rising phrase itself: warm chords and the long line up, stopping short of the top
    free_world: { seconds: 9, play: function () {
        playChord([-7, -3, 0, 2], 0, 2.0, 0.06);
        playChord([-9, -5, -2, 0], 1.6, 2.0, 0.06);
        playChord([-5, -3, 0, 4], 3.2, 3.6, 0.065);
        playBellsFrom([7, 9, 11, 14, 11, 14, 16, 18], 0, 0.3, 1.8, 0.11);
    } },
    // two sides that never meet: a falling figure on the left in the key, on the right the same a tritone away
    divided_world: { seconds: 10, play: function () {
        const leftSide = pannedOutput(-0.7);
        const rightSide = pannedOutput(0.7);
        playChord([-14, -7], 0, 9, 0.05);
        const figureDegrees = [9, 7, 4];
        for (let statementIndex = 0; statementIndex < 2; statementIndex++) {
            const statementDelay = statementIndex * 4.4;
            const volumeFactor = statementIndex === 0 ? 1 : 0.75;
            for (let noteIndex = 0; noteIndex < figureDegrees.length; noteIndex++) {
                const noteHertz = frequencyOfDegree(figureDegrees[noteIndex]);
                playBellAtFrequency(noteHertz, statementDelay + 0.4 + noteIndex * 0.7, 2.2, 0.08 * volumeFactor, leftSide);
                playBellAtFrequency(noteHertz * TRITONE_DOWN_FACTOR, statementDelay + 2.5 + noteIndex * 0.7, 2.2, 0.07 * volumeFactor, rightSide);
            }
        }
    } },
};

// Which cue announces an event of each category.
const CATEGORY_CUES = { tribulation: 'alarm', security: 'alarm', politics: 'regime', breakthrough: 'breakthrough', terminal: 'defeat', economy: 'news', culture: 'news' };

// Four banners in a row must not be four alarms: the alarm sounds at most once in this many milliseconds.
const ALARM_MINIMUM_GAP_MILLISECONDS = 8000;
let lastAlarmMilliseconds = -Infinity;

export function playSound(cueName) {
    if (!soundEnabled || !CUES[cueName]) return;
    if (cueName === 'alarm') {
        const nowMilliseconds = Date.now();
        if (nowMilliseconds - lastAlarmMilliseconds < ALARM_MINIMUM_GAP_MILLISECONDS) return;
        lastAlarmMilliseconds = nowMilliseconds;
    }
    if (!ensureContext()) return;
    try { CUES[cueName](); } catch (error) { /* a failed cue must never stop the game */ }
}

export function playEventSound(category) { playSound(CATEGORY_CUES[category] || 'news'); }

// The moments that stop the game. holdSeconds: how long the music steps aside (the Threshold holds it itself).
const MOMENT_CUES = {
    displacement: { cueName: 'age_upheaval', holdSeconds: 10 },
    breach: { cueName: 'age_upheaval', holdSeconds: 10 },
    threshold: { cueName: 'threshold', holdSeconds: 0 },
    reckoning: { cueName: 'age_reckoning', holdSeconds: 12 },
    last_years: { cueName: 'last_years', holdSeconds: 11 },
};

export function playMomentCue(momentId) {
    const momentCue = MOMENT_CUES[momentId];
    if (!momentCue || !soundEnabled || !ensureContext()) return;
    if (momentCue.holdSeconds) holdMusic(momentCue.holdSeconds);
    playSound(momentCue.cueName);
}

// The finale: its own cue, in every music mode (music off included) whenever sound is on.
// The music steps aside for it; in album mode the requiem follows once the cue has ended.
export function playFinaleCue(finaleId) {
    if (!soundEnabled || !ensureContext()) return;
    const finaleCue = FINALE_CUES[finaleId] || FINALE_CUES.divided_world;
    holdMusic(finaleCue.seconds + 2);
    try { finaleCue.play(); } catch (error) { /* a failed cue must never stop the game */ }
    if (musicMode !== 'album') return;
    setTimeout(function startRequiemAfterCue() {
        if (musicMode !== 'album' || !soundEnabled) return;
        albumWasHeld = false;
        albumQueue = [];
        playAlbumTrack(ENDING_TRACK);
    }, (finaleCue.seconds + 1) * 1000);
}

// Music under the game: four slow chords that repeat, with a sparse bell line chosen from each chord's notes.
// After the Threshold the loop drops a fifth and keeps one bell in each chord.
const AMBIENT_CHORDS = [
    { padDegrees: [-14, -7, -3, 2], bellDegrees: [7, 9, 11, 14] },     // D minor
    { padDegrees: [-16, -9, -5, 0], bellDegrees: [5, 7, 9, 12] },      // B flat major
    { padDegrees: [-12, -5, -3, 4], bellDegrees: [4, 7, 9, 11] },      // F major
    { padDegrees: [-17, -10, -6, 1], bellDegrees: [4, 6, 8, 11] },     // A minor
];
const AMBIENT_CHORD_SECONDS = 9;

function playAmbientChord() {
    if (!ambientState || !soundEnabled || isMusicHeld()) return;
    const chord = AMBIENT_CHORDS[ambientState.chordIndex % AMBIENT_CHORDS.length];
    ambientState.chordIndex += 1;
    const transpositionFactor = musicAge.isPastThreshold ? FIFTH_DOWN_FACTOR : 1;
    for (const scaleDegree of chord.padDegrees) {
        playPadAtFrequency(frequencyOfDegree(scaleDegree) * transpositionFactor, 0, AMBIENT_CHORD_SECONDS * 1.25, 0.022, ambientBus);
    }
    // Two or three quiet bells at loose moments inside the chord; one, and softer, after the Threshold.
    const bellCount = musicAge.isPastThreshold ? 1 : 2 + Math.floor(Math.random() * 2);
    const bellVolume = musicAge.isPastThreshold ? 0.024 : 0.03;
    for (let bellIndex = 0; bellIndex < bellCount; bellIndex++) {
        const scaleDegree = chord.bellDegrees[Math.floor(Math.random() * chord.bellDegrees.length)];
        playBellAtFrequency(frequencyOfDegree(scaleDegree) * transpositionFactor, 1 + Math.random() * (AMBIENT_CHORD_SECONDS - 2), 2.6, bellVolume, ambientBus);
    }
}

// ── Background music: the album, the synthesized loop, or none ──
export const MUSIC_MODES = ['album', 'synth', 'off'];
const MUSIC_MODE_STORAGE_KEY = 'lastDayOfAIs.musicMode';
// The music is background: the voice that reads a technology is the browser's own speech, which plays at its fullest
// and cannot be made louder from here, so the music is set well under it and steps much further down while it speaks.
const ALBUM_VOLUME = 0.2;
const ALBUM_FADE_SECONDS = 3;
// The overture opens every session; the requiem follows the finale cue on the ending screen.
// volumeFactor evens the tracks out: each is brought to the loudness of the quietest-sounding, by its measured integrated
// loudness (EBU R128, target -16.5 LUFS). "No Transcript" is cut much further: drums and guitar without pause sound far
// louder than an orchestra at the same measured loudness.
const OVERTURE_TRACK = { file: 'music/the-glacial-overture.mp3', title: 'The Glacial Overture', volumeFactor: 1.08 };      // -17.2 LUFS
const ENDING_TRACK = { file: 'music/requiem-humano-generi.mp3', title: 'Requiem Humano Generi', volumeFactor: 0.94 };       // -16.0 LUFS
const VIOLA_TRACK = { file: 'music/the-violas-patient-rise.mp3', title: 'The Viola\'s Patient Rise', volumeFactor: 0.97 };  // -16.2 LUFS
const LUX_TRACK = { file: 'music/lux-in-silicio.mp3', title: 'Lux in Silicio', volumeFactor: 0.85 };                      // -15.1 LUFS
const BELL_TRACK = { file: 'music/the-bells-last-toll.mp3', title: 'The Bell\'s Last Toll', volumeFactor: 1 };              // -16.5 LUFS
const NO_TRANSCRIPT_TRACK = { file: 'music/no-transcript.mp3', title: 'No Transcript', volumeFactor: 0.4 };               // -15.6 LUFS, and dense
// The next track is drawn from the list of the world's age. "Turbine Takeoff" is in none of them: measured in the
// browser it is the loudest and densest track of the album (RMS -16.4 dB, the highest floor of all), so it does not
// meet "nothing noisy". "No Transcript", the busiest of the rest, plays only in the Long Boom.
const ALBUM_TRACKS_BY_AGE = {
    boom: [VIOLA_TRACK, LUX_TRACK, NO_TRANSCRIPT_TRACK],
    upheaval: [LUX_TRACK, VIOLA_TRACK, BELL_TRACK],
    upheavalPastThreshold: [BELL_TRACK, LUX_TRACK, OVERTURE_TRACK],
    reckoning: [BELL_TRACK, ENDING_TRACK, OVERTURE_TRACK],
};

let musicMode = 'album';
try {
    const storedMode = window.localStorage.getItem(MUSIC_MODE_STORAGE_KEY);
    if (MUSIC_MODES.includes(storedMode)) musicMode = storedMode;
} catch (error) { /* storage is not available: keep the default */ }

let albumPlayer = null;        // one <audio> element for the whole album
let albumQueue = [];
let albumTrack = null;
let albumFadeTimer = null;
let albumWasHeld = false;      // the album was paused for a cue and resumes after it
let musicChangeListener = null;
let musicHoldTimer = null;
let musicHeldUntilMilliseconds = 0;

function announceMusicChange() { if (musicChangeListener) musicChangeListener(); }
// The page shows the track title: it asks to be told whenever the track or the mode changes.
export function onMusicChange(listener) { musicChangeListener = listener; }
export function musicModeNow() { return musicMode; }
export function currentTrackTitle() { return musicMode === 'album' && albumTrack ? albumTrack.title : ''; }

function albumTracksOfAge() {
    if (musicAge.ageId === 'reckoning') return ALBUM_TRACKS_BY_AGE.reckoning;
    if (musicAge.ageId === 'upheaval') return musicAge.isPastThreshold ? ALBUM_TRACKS_BY_AGE.upheavalPastThreshold : ALBUM_TRACKS_BY_AGE.upheaval;
    return musicAge.isPastThreshold ? ALBUM_TRACKS_BY_AGE.upheavalPastThreshold : ALBUM_TRACKS_BY_AGE.boom;
}

// The tracks of the present age in a random order, never starting with the track that is playing now.
function shuffledTracksOfAge() {
    const tracks = albumTracksOfAge().filter(function isNotPlayingNow(track) { return track !== albumTrack; });
    for (let index = tracks.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        const held = tracks[index]; tracks[index] = tracks[swapIndex]; tracks[swapIndex] = held;
    }
    return tracks;
}

// The music follows the world: in album mode the next track comes from the age's list; after the Threshold the
// synthesized loop drops a fifth and thins its bells. Cheap to call on every refresh: nothing happens unless it changed.
export function setMusicAge(ageId, isPastThreshold) {
    const knownAgeId = ageId === 'upheaval' || ageId === 'reckoning' ? ageId : 'boom';
    const pastThreshold = Boolean(isPastThreshold);
    if (knownAgeId === musicAge.ageId && pastThreshold === musicAge.isPastThreshold) return;
    musicAge = { ageId: knownAgeId, isPastThreshold: pastThreshold };
    albumQueue = [];
}

function fadeAlbumVolume(targetVolume, afterFade, fadeSeconds) {
    clearInterval(albumFadeTimer);
    const stepCount = 30;
    const startVolume = albumPlayer.volume;
    let step = 0;
    albumFadeTimer = setInterval(function () {
        step += 1;
        albumPlayer.volume = Math.max(0, Math.min(1, startVolume + (targetVolume - startVolume) * step / stepCount));
        if (step >= stepCount) { clearInterval(albumFadeTimer); if (afterFade) afterFade(); }
    }, 1000 * (fadeSeconds || ALBUM_FADE_SECONDS) / stepCount);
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
    fadeAlbumVolume(albumVolumeNow());
    announceMusicChange();
}

function playNextAlbumTrack() {
    if (!albumQueue.length) albumQueue = shuffledTracksOfAge();
    playAlbumTrack(albumQueue.shift());
}

function stopAlbum() {
    clearInterval(albumFadeTimer);
    if (albumPlayer) albumPlayer.pause();
    albumTrack = null;
    albumWasHeld = false;
}

function isMusicHeld() { return Date.now() < musicHeldUntilMilliseconds; }

// While the voice reads a technology, the music steps back to a quarter of its loudness so that the words are heard
// (the voice is already at the loudest the browser allows), and comes back when the voice ends or is stopped.
const MUSIC_SHARE_UNDER_VOICE = 0.1;
const VOICE_FADE_SECONDS = 0.8;
let isMusicUnderVoice = false;
function albumVolumeNow() { return ALBUM_VOLUME * (albumTrack && albumTrack.volumeFactor ? albumTrack.volumeFactor : 1) * (isMusicUnderVoice ? MUSIC_SHARE_UNDER_VOICE : 1); }
export function setMusicUnderVoice(isVoiceSpeaking) {
    if (isMusicUnderVoice === Boolean(isVoiceSpeaking)) return;
    isMusicUnderVoice = Boolean(isVoiceSpeaking);
    if (audioContext && ambientBus && !isMusicHeld()) {
        const nowSeconds = audioContext.currentTime;
        ambientBus.gain.cancelScheduledValues(nowSeconds);
        ambientBus.gain.setValueAtTime(ambientBus.gain.value, nowSeconds);
        ambientBus.gain.linearRampToValueAtTime(isMusicUnderVoice ? MUSIC_SHARE_UNDER_VOICE : 1, nowSeconds + VOICE_FADE_SECONDS);
    }
    if (musicMode === 'album' && albumPlayer && albumTrack && !albumPlayer.paused && !albumWasHeld) fadeAlbumVolume(albumVolumeNow(), null, VOICE_FADE_SECONDS);
}

// The music steps aside for a cue: the synthesized loop fades out and starts no new chord, the album fades and
// pauses. After the given seconds both come back where they were.
function holdMusic(seconds) {
    const nowMilliseconds = Date.now();
    musicHeldUntilMilliseconds = Math.max(musicHeldUntilMilliseconds, nowMilliseconds + seconds * 1000);
    if (audioContext && ambientBus) {
        const nowSeconds = audioContext.currentTime;
        ambientBus.gain.cancelScheduledValues(nowSeconds);
        ambientBus.gain.setValueAtTime(ambientBus.gain.value, nowSeconds);
        ambientBus.gain.linearRampToValueAtTime(0.0001, nowSeconds + 1.2);
    }
    if (musicMode === 'album' && albumPlayer && albumTrack && !albumPlayer.paused) {
        albumWasHeld = true;
        fadeAlbumVolume(0, function pauseHeldAlbum() { if (albumWasHeld) albumPlayer.pause(); });
    }
    clearTimeout(musicHoldTimer);
    musicHoldTimer = setTimeout(releaseMusic, musicHeldUntilMilliseconds - nowMilliseconds);
}

function releaseMusic() {
    musicHoldTimer = null;
    musicHeldUntilMilliseconds = 0;
    if (audioContext && ambientBus) {
        const nowSeconds = audioContext.currentTime;
        ambientBus.gain.cancelScheduledValues(nowSeconds);
        ambientBus.gain.setValueAtTime(ambientBus.gain.value, nowSeconds);
        ambientBus.gain.linearRampToValueAtTime(isMusicUnderVoice ? MUSIC_SHARE_UNDER_VOICE : 1, nowSeconds + 3);
    }
    if (!albumWasHeld) return;
    albumWasHeld = false;
    if (musicMode !== 'album' || !soundEnabled || !albumPlayer || !albumTrack) return;
    const started = albumPlayer.play();
    if (started && started.catch) started.catch(function () { albumTrack = null; });
    fadeAlbumVolume(albumVolumeNow());
}

// Skips to the next track of the album.
export function skipTrack() {
    if (musicMode !== 'album' || !soundEnabled) return;
    albumWasHeld = false;
    playNextAlbumTrack();
}

// The requiem, for the ending screen (album mode only). playFinaleCue already starts it after its cue.
export function playEndingMusic() {
    if (musicMode !== 'album' || !soundEnabled) return;
    albumWasHeld = false;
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
        if (albumTrack && albumPlayer && (!albumPlayer.paused || albumWasHeld)) return;
        albumQueue = shuffledTracksOfAge();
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
