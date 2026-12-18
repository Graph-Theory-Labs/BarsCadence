import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/**
 * Intro, verse and chorus in a son feel over the Andalusian cadence (i, VII, VI, V in E minor):
 * percussion and bass first, a guitar melody with a counter, then the trumpet.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("latin", { drummer: "played", fillsFrom: "built" });

    const trumpet = instrument("Trumpet", "trumpet", "E3", "C6", 60);
    const guitar1 = instrument("Guitar 1", "acoustic_guitar_nylon", "E2", "E5", 60);
    const guitar2 = instrument("Guitar 2", "acoustic_guitar_nylon", "E2", "E5", 50);
    const piano = instrument("Piano", "electric_piano_1", "C2", "C6", 55);
    const rhythmGuitar = instrument("Guitar Rhythm", "acoustic_guitar_nylon", "E2", "E5", 50);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 70);
    const drums = drumKit();

    // The major V is what makes it Andalusian; its D sharp comes from the chord, not the key.
    const cadence = progression("Andalusian cadence", "E", "minor", [chord("E", "m"), chord("D", "M"), chord("C", "M"), chord("B", "M")]);
    // The chorus skips the VII and leans on the V for two bars, so each return to E minor lands as an arrival.
    const hold = progression("Andalusian hold", "E", "minor", [chord("E", "m"), chord("C", "M"), chord("B", "M"), chord("B", "M")]);

    const groove = (key, duration, intensity, complexity, fills, pattern = "auto") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "latin", intensity, complexity, fills, pattern });
    const stabs = (key, duration, density) =>
        t.chords(`${key}:guitar-rhythm`, 0, duration, { density, syncopation: 8, legato: 3, dynamics: 6 });
    // The montuno: chord tones in octaves on a two-bar figure, busier and filled in the chorus.
    const montunoPiano = (key, start, duration, activity) =>
        t.accompaniment(`${key}:piano`, start, duration, { style: "montuno", activity, legato: 5, dynamics: 5, register: "mid" });
    const melody = (key, start, duration, name, options) =>
        t.melody(`${key}:${name}`, start, duration, { idiom: "spanish", speed: 6, syncopation: 6, repeatability: 7, legato: 6, dynamics: 6, ...options });
    const counter = (key, start, duration, name) =>
        t.counter(`${key}:${name}`, start, duration, { idiom: "spanish", independence: 8 });

    const intro = section("Intro", "intro", [cadence], {
        [drums]: [groove("intro", FOUR_BARS, 4, 4, "none", "latin cha-cha")],
        [bass]: [t.bass("intro:bass", 0, FOUR_BARS, { style: "root-fifth", complexity: 4, legato: 6 })],
        [rhythmGuitar]: [stabs("intro", FOUR_BARS, 6)],
        [piano]: [montunoPiano("intro", 16, 16, 4)],
    });

    const verse = section("Verse", "verse", [cadence, cadence], {
        [drums]: [groove("verse", EIGHT_BARS, 5, 5, "phrase", "latin tumbao")],
        [bass]: [t.bass("verse:bass", 0, EIGHT_BARS, { style: "root-fifth", complexity: 4, legato: 6 })],
        [rhythmGuitar]: [stabs("verse", EIGHT_BARS, 7)],
        [piano]: [montunoPiano("verse", 0, EIGHT_BARS, 5)],
        [guitar1]: [
            melody("verse", 0, FOUR_BARS, "guitar1-a", {}),
            melody("verse", FOUR_BARS, FOUR_BARS, "guitar1-b", { speed: 7, complexity: 6 }),
        ],
        [guitar2]: [counter("verse", 0, EIGHT_BARS, "guitar2")],
    });

    const chorus = section("Chorus", "chorus", [hold, hold], {
        [drums]: [groove("chorus", EIGHT_BARS, 7, 6, "phrase", "latin mambo")],
        [bass]: [t.bass("chorus:bass", 0, EIGHT_BARS, { style: "driving", complexity: 4, legato: 6 })],
        [rhythmGuitar]: [stabs("chorus", EIGHT_BARS, 8)],
        [piano]: [montunoPiano("chorus", 0, EIGHT_BARS, 7)],
        [guitar1]: [t.chords("chorus:guitar1", 0, EIGHT_BARS, { density: 4, syncopation: 5, legato: 6, register: "high" })],
        // The coro: the second guitar echoes the trumpet's call in the second half of each phrase.
        [guitar2]: [t.response("chorus:guitar2", 0, EIGHT_BARS, { style: "echo", answers: "halves", legato: 6, dynamics: 7 })],
        [trumpet]: [melody("chorus", 0, EIGHT_BARS, "trumpet", { speed: 4, complexity: 4, repeatability: 8, range: 6, legato: 8, dynamics: 8 })],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 6, name: "Latin", bpm: 112, tonic: "E", scale: "minor", order: [intro, verse, chorus, verse, chorus] });
}
