import { createTemplate } from "./lib.mjs";

/**
 * Overgrown's companion, in three. The same body — fingerpicked nylon guitar
 * over a held cello drone, no drums, nothing in a hurry — but it rolls in
 * waltz time, and the tune moves to a lone violin so the steel guitar is
 * free to answer it. E minor, aeolian, and like Overgrown it never takes a
 * dominant: the verse walks the bass down E, D, C and back, the widest
 * section lifts through the minor fourth instead of the fifth, and the
 * last bars land on the tonic without ever being pushed there.
 */
export default function build() {
    const { instrument, chord, progression, section, song, t, bars } = createTemplate("fallow", { timeSignature: "3/4" });

    const nylon = instrument("Nylon Guitar", "acoustic_guitar_nylon", "E2", "E5", 62);
    // Capped below the top string: up there a lone violin turns thin and strained, and this one
    // should sit on the warmer strings, low enough to sound like it is in the room.
    const violin = instrument("Violin", "violin", "G3", "B5", 50);
    // Kept under the violin: the counter places itself near the tune, so the cap is what puts the answer below it.
    const steel = instrument("Steel Guitar", "acoustic_guitar_steel", "G2", "A4", 40);
    const cello = instrument("Cello", "cello", "C2", "G4", 46);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 52);

    // A falling line in the bass, E to D to C and home: the one thing that moves in the verse.
    const furrow = progression("Furrow", "E", "minor", [chord("E", "m"), chord("D", "M"), chord("C", "M"), chord("E", "m")]);
    // The lift goes through the minor fourth, not the dominant, so it opens without pulling anywhere.
    const fallow = progression("Fallow", "E", "minor", [chord("C", "M"), chord("G", "M"), chord("A", "m"), chord("E", "m")]);
    // The fourth and home, rocking, bar by bar.
    const hush = progression("Hush", "E", "minor", [chord("A", "m"), chord("E", "m"), chord("A", "m"), chord("E", "m")]);
    const thaw = progression("Thaw", "E", "minor", [chord("A", "m"), chord("D", "M"), chord("E", "m"), chord("E", "m")]);

    /** Six eighths a bar, up the chord and back: the waltz is in the picking, not in any oom-pah. */
    const picking = (key, duration, options = {}) => t.accompaniment(`${key}:nylon`, 0, duration,
        { style: "fingerpick", activity: 4, legato: 8, dynamics: 3, register: "mid", ...options });
    /** The drone, struck once a bar and left to ring. */
    const drone = (key, duration, options = {}) => t.pedal(`${key}:cello`, 0, duration,
        { source: "tonic", pulse: "held", octave: "fixed", register: "low", legato: 10, dynamics: 2, ...options });
    /** The violin's tune: long bowed notes, few of them, most of them the same ones. */
    const tune = (key, duration, options = {}) => t.melody(`${key}:violin`, 0, duration,
        { bends: "vibrato", ornaments: "folk", speed: 2, syncopation: 1, complexity: 3, repeatability: 8, range: 5, legato: 10, dynamics: 4, ...options });
    const roots = (key, duration, options = {}) => t.bass(`${key}:bass`, 0, duration,
        { style: "roots", lockToKick: "off", complexity: 2, legato: 9, dynamics: 3, ...options });

    const frost = section("Frost", "intro", [furrow], {
        [nylon]: [picking("frost", bars(4), { dynamics: 2 })],
        [cello]: [drone("frost", bars(4))],
    });

    const furrowSection = section("Furrow", "verse", [furrow, furrow], {
        [nylon]: [picking("furrow", bars(8))],
        [cello]: [drone("furrow", bars(8), { dynamics: 3 })],
        [bass]: [roots("furrow", bars(8))],
        [violin]: [tune("furrow", bars(8))],
    });

    const fallowSection = section("Fallow", "chorus", [fallow, fallow], {
        [nylon]: [picking("fallow", bars(8), { dynamics: 5 })],
        [cello]: [t.voices("fallow:cello", 0, bars(8), { voices: "3", motion: 2, legato: 10, dynamics: 4, register: "low" })],
        [bass]: [roots("fallow", bars(8), { dynamics: 5 })],
        [violin]: [tune("fallow", bars(8), { speed: 3, range: 6, dynamics: 6 })],
        // The second guitar only speaks here, and only in the violin's gaps.
        [steel]: [t.counter("fallow:steel", 0, bars(8),
            { speed: 3, independence: 8, complexity: 3, range: 4, legato: 8, dynamics: 4 })],
    });

    const hushSection = section("Hush", "breakdown", [hush], {
        // One chord a bar and the drone: down to the two oldest parts again.
        [nylon]: [t.chords("hush:nylon", 0, bars(4), { density: 1, syncopation: 1, legato: 10, dynamics: 3, register: "mid" })],
        [cello]: [drone("hush", bars(4))],
    });

    const thawSection = section("Thaw", "outro", [thaw], {
        [nylon]: [picking("thaw", bars(4), { dynamics: 2 })],
        [cello]: [drone("thaw", bars(4))],
        [bass]: [roots("thaw", bars(4), { dynamics: 2 })],
        [violin]: [tune("thaw", bars(4), { range: 4, dynamics: 3 })],
    });

    return song({ arrangement: "energy", harmony: "color", themes: "developed",
        expression: 9, name: "Fallow", bpm: 80, tonic: "E", scale: "minor",
        description: "Overgrown's companion in three: fingerpicked guitar over a drone, a lone violin, no drums",
        order: [frost, furrowSection, fallowSection, furrowSection, hushSection, fallowSection, thawSection],
    });
}
