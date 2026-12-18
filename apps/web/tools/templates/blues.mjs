import { createTemplate } from "./lib.mjs";

/**
 * A slow blues in 12/8, the twelve-bar form in A, four big beats a bar of
 * three eighths each. Piano triplets roll under a walking bass and a held
 * organ, the guitar opens on the turnaround, sings a verse, takes a solo
 * over a shuffle, sings again, and it all ends on the tonic.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("blues", { timeSignature: "12/8", drummer: "played" });

    const guitar = instrument("Guitar", "overdriven_guitar", "E3", "E6", 60);
    const organ = instrument("Organ", "drawbar_organ", "C3", "C6", 40);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 50);
    const bass = instrument("Bass", "electric_bass_finger", "E1", "G3", 65);
    const drums = drumKit("Drums", 55);

    // The twelve bars, four at a time: I IV I I, IV IV I I, V IV I V.
    const opening = progression("Opening", "A", "mixolydian", [chord("A", "7"), chord("D", "7"), chord("A", "7"), chord("A", "7")]);
    const middle = progression("Middle", "A", "mixolydian", [chord("D", "7"), chord("D", "7"), chord("A", "7"), chord("A", "7")]);
    const turnaround = progression("Turnaround", "A", "mixolydian", [chord("E", "7"), chord("D", "7"), chord("A", "7"), chord("E", "7")]);
    const ending = progression("Ending", "A", "mixolydian", [chord("D", "7"), chord("D", "7"), chord("E", "7"), chord("A", "7")]);

    const beat = (key, duration, intensity, fills, pattern) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "rock", intensity, complexity: 4, fills, pattern });
    const walk = (key, duration, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style: "walking", lockToKick: "off", complexity: 4, legato: 8, dynamics });
    const triplets = (key, duration, dynamics = 4) =>
        t.chordArpeggio(`${key}:piano`, 0, duration, { pulse: "eighths", direction: "up-down", octaves: "1", legato: 7, dynamics, register: "mid" });
    const held = (key, duration, dynamics = 3) =>
        t.chords(`${key}:organ`, 0, duration, { density: 1, syncopation: 1, legato: 10, dynamics, register: "mid" });
    const sing = (key, duration, options) =>
        t.melody(`${key}:guitar`, 0, duration, { bends: "bends", ornaments: "slides", idiom: "blues", speed: 3, syncopation: 4, complexity: 5, repeatability: 7, range: 6, legato: 8, dynamics: 6, ...options });

    const intro = section("Intro", "intro", [turnaround], {
        [drums]: [beat("intro", bars(4), 2, "section", "twelve eight blues")],
        [bass]: [walk("intro", bars(4), 4)],
        [piano]: [triplets("intro", bars(4), 3)],
        [guitar]: [t.riff("intro:guitar", 0, bars(4), { speed: 4, syncopation: 4, grit: 6, legato: 6, dynamics: 6 })],
    });

    const verse = section("Verse", "verse", [opening, middle, turnaround], {
        [drums]: [beat("verse", bars(12), 3, "phrase", "twelve eight blues")],
        [bass]: [walk("verse", bars(12))],
        [piano]: [triplets("verse", bars(12))],
        // Each line sung for two bars and answered by the organ for two, as a blues trades between voice and band.
        [organ]: [t.response("verse:organ", 0, bars(12), { style: "riff", answers: "halves", legato: 6, dynamics: 5 })],
        [guitar]: [sing("verse", bars(12), {})],
    });

    const solo = section("Solo", "chorus", [opening, middle, turnaround], {
        [drums]: [beat("solo", bars(12), 6, "phrase", "twelve eight shuffle")],
        [bass]: [walk("solo", bars(12), 6)],
        [piano]: [triplets("solo", bars(12), 5)],
        [organ]: [held("solo", bars(12), 4)],
        [guitar]: [sing("solo", bars(12), { speed: 6, syncopation: 6, complexity: 8, repeatability: 3, range: 8, legato: 6, dynamics: 8 })],
    });

    const outro = section("Ending", "outro", [ending], {
        [drums]: [beat("ending", bars(4), 3, "none", "twelve eight blues")],
        [bass]: [walk("ending", bars(4), 4)],
        [piano]: [triplets("ending", bars(4), 3)],
        [organ]: [held("ending", bars(4))],
        [guitar]: [sing("ending", bars(4), { speed: 2, dynamics: 5 })],
    });

    return song({ expression: 6, name: "Blues", bpm: 84, tonic: "A", scale: "mixolydian", order: [intro, verse, solo, verse, outro],
        description: "A slow twelve-bar blues in 12/8: piano triplets, a walking bass, a guitar that sings and solos" });
}
