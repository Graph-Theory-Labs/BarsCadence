import { createTemplate } from "./lib.mjs";

/**
 * A riff in 7/8, counted 2 + 2 + 3. The guitar states it over the drums,
 * the bass drives it and an electric piano fills in the verse, and the
 * chorus lifts onto heavier drums with a sawtooth lead over the top.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("prog", { timeSignature: "7/8", drummer: "played", fillsFrom: "built" });

    const lead = instrument("Lead", "lead_2_sawtooth", "E3", "E6", 45);
    const guitar = instrument("Guitar", "overdriven_guitar", "E2", "E5", 55);
    const keys = instrument("Keys", "electric_piano_1", "C3", "C6", 45);
    const bass = instrument("Bass", "electric_bass_pick", "E1", "G3", 65);
    const drums = drumKit("Drums", 60);

    const riffChords = progression("Riff", "E", "minor", [chord("E", "m"), chord("E", "m"), chord("C", "M"), chord("D", "M")]);
    const lift = progression("Lift", "E", "minor", [chord("C", "M"), chord("D", "M"), chord("E", "m"), chord("E", "m")]);

    const beat = (key, duration, genre, intensity, fills, pattern) =>
        t.groove(`${key}:drums`, 0, duration, { genre, intensity, complexity: 5, fills, pattern });
    const riff = (key, duration, options = {}) =>
        t.riff(`${key}:guitar`, 0, duration, { speed: 6, syncopation: 5, grit: 7, legato: 4, dynamics: 7, ...options });
    const drive = (key, duration, dynamics = 6) =>
        t.bass(`${key}:bass`, 0, duration, { style: "driving", lockToKick: "on", complexity: 4, legato: 7, dynamics });
    const comp = (key, duration, density, dynamics = 5) =>
        t.chords(`${key}:keys`, 0, duration, { density, syncopation: 5, legato: 6, dynamics, register: "mid" });

    const intro = section("Intro", "intro", [riffChords], {
        [drums]: [beat("intro", bars(4), "rock", 4, "section", "seven basic")],
        [guitar]: [riff("intro", bars(4))],
    });

    const verse = section("Verse", "verse", [riffChords, riffChords], {
        [drums]: [beat("verse", bars(8), "funk", 5, "phrase", "seven groove")],
        [guitar]: [riff("verse", bars(8), { dynamics: 6 })],
        [bass]: [drive("verse", bars(8))],
        [keys]: [comp("verse", bars(8), 3)],
    });

    const chorus = section("Chorus", "chorus", [lift, lift], {
        [drums]: [beat("chorus", bars(8), "metal", 8, "phrase", "seven driving")],
        [guitar]: [t.chords("chorus:guitar", 0, bars(8), { density: 6, syncopation: 4, legato: 7, dynamics: 8, register: "low" })],
        [bass]: [drive("chorus", bars(8), 7)],
        [keys]: [comp("chorus", bars(8), 5, 6)],
        [lead]: [t.melody("chorus:lead", 0, bars(8), { speed: 5, syncopation: 5, complexity: 6, repeatability: 6, range: 7, legato: 7, dynamics: 7 })],
    });

    const outro = section("Outro", "outro", [riffChords], {
        [drums]: [beat("outro", bars(4), "rock", 5, "none", "seven basic")],
        [guitar]: [riff("outro", bars(4))],
        [bass]: [drive("outro", bars(4), 5)],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 6, name: "Prog", bpm: 138, tonic: "E", scale: "minor", order: [intro, verse, chorus, verse, chorus, outro],
        description: "A riff in 7/8, counted 2 + 2 + 3, with a heavier chorus and a sawtooth lead" });
}
