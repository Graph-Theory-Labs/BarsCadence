import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * A chamber piece with no drums. The piano opens alone over a held cello,
 * the violin states the theme, a minor episode brings in the flute, a
 * development leans on the dominant with everyone at full voice, the theme
 * returns, and a cadence closes it down.
 */
export default function build() {
    const { instrument, chord, progression, section, song, t } = createTemplate("classical");

    const violin = instrument("Violin", "violin", "G3", "E6", 60);
    const flute = instrument("Flute", "flute", "C4", "C7", 50);
    const viola = instrument("Viola", "viola", "C3", "A5", 45);
    const cello = instrument("Cello", "cello", "C2", "G4", 55);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 50);

    const andante = progression("Andante", "D", "major", [chord("D", "M"), chord("G", "M"), chord("A", "7"), chord("D", "M")]);
    const minore = progression("Minore", "D", "major", [chord("B", "m"), chord("G", "M"), chord("A", "7"), chord("D", "M")]);
    // Leans on the dominant: A as a key of its own for a phrase, then back.
    const dominant = progression("Dominant", "D", "major", [chord("A", "M"), chord("E", "7"), chord("A", "M"), chord("A", "7")]);
    const cadence = progression("Cadence", "D", "major", [chord("G", "M"), chord("A", "7"), chord("D", "M"), chord("D", "M")]);

    // The viola's chords sung as three voices in counterpoint, moving more as the piece does.
    const held = (key, duration, density = 1, dynamics = 3) =>
        t.voices(`${key}:viola`, 0, duration, { voices: "3", motion: { 1: 2, 2: 4, 4: 7 }[density], legato: 10, dynamics });
    const line = (key, duration, options) =>
        t.melody(`${key}:violin`, 0, duration, { bends: "vibrato", ornaments: "classical", speed: 4, syncopation: 1, repeatability: 6, range: 6, legato: 9, dynamics: 6, ...options });
    const answer = (key, duration, options) =>
        t.counter(`${key}:flute`, 0, duration, { ornaments: "classical", speed: 4, independence: 7, legato: 9, dynamics: 5, ...options });

    const intro = section("Intro", "intro", [andante], {
        [piano]: [t.chordArpeggio("intro:piano", 0, FOUR_BARS, { pulse: "eighths", direction: "up-down", octaves: "2", legato: 8, dynamics: 3 })],
        [cello]: [t.pedal("intro:cello", 0, FOUR_BARS, { source: "root", pulse: "held", legato: 10, dynamics: 3 })],
    });

    const theme = section("Theme", "verse", [andante, andante], {
        [piano]: [t.accompaniment("theme:piano", 0, EIGHT_BARS, { style: "alberti", activity: 5, legato: 7, dynamics: 4, register: "low" })],
        [cello]: [t.bass("theme:cello", 0, EIGHT_BARS, { style: "roots", lockToKick: "off", legato: 10, dynamics: 4 })],
        [viola]: [held("theme", EIGHT_BARS)],
        [violin]: [line("theme", EIGHT_BARS, {})],
    });

    const episode = section("Episode", "chorus", [minore, minore], {
        [piano]: [t.chordArpeggio("episode:piano", 0, EIGHT_BARS, { pulse: "sixteenths", direction: "up", octaves: "2", legato: 8, dynamics: 5 })],
        [cello]: [t.bass("episode:cello", 0, EIGHT_BARS, { style: "walking", lockToKick: "off", legato: 9, dynamics: 5 })],
        [viola]: [held("episode", EIGHT_BARS, 2, 4)],
        [violin]: [line("episode", EIGHT_BARS, { speed: 5, complexity: 6, range: 7, dynamics: 7 })],
        [flute]: [answer("episode", EIGHT_BARS, {})],
    });

    const development = section("Development", "bridge", [dominant, dominant], {
        [piano]: [t.chordArpeggio("development:piano", 0, EIGHT_BARS, { pulse: "sixteenths", direction: "up-down", octaves: "2", legato: 7, dynamics: 7 })],
        [cello]: [t.bass("development:cello", 0, EIGHT_BARS, { style: "root-fifth", lockToKick: "off", legato: 8, dynamics: 6 })],
        [viola]: [held("development", EIGHT_BARS, 4, 6)],
        [violin]: [line("development", EIGHT_BARS, { speed: 6, syncopation: 3, complexity: 7, repeatability: 4, range: 8, dynamics: 8 })],
        [flute]: [answer("development", EIGHT_BARS, { speed: 5, independence: 8, complexity: 6, dynamics: 7 })],
    });

    const coda = section("Coda", "outro", [cadence], {
        [piano]: [t.chords("coda:piano", 0, FOUR_BARS, { density: 1, syncopation: 1, legato: 10, dynamics: 4 })],
        [cello]: [t.pedal("coda:cello", 0, FOUR_BARS, { source: "tonic", pulse: "held", legato: 10, dynamics: 4 })],
        [viola]: [held("coda", FOUR_BARS)],
        [violin]: [line("coda", FOUR_BARS, { speed: 3, repeatability: 9, range: 5, legato: 10, dynamics: 5 })],
        [flute]: [answer("coda", FOUR_BARS, { speed: 3, independence: 6, legato: 10, dynamics: 4 })],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 8, name: "Classical", bpm: 92, tonic: "D", scale: "major", order: [intro, theme, episode, theme, development, theme, coda] });
}
