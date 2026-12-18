import { createTemplate } from "./lib.mjs";

/**
 * A ballad in 6/8, felt in two big beats of three eighths. The piano rolls
 * the chords alone at first, the flute takes the verse over a bass on the
 * big beats, strings swell under the chorus as the drums open up, and a tag
 * cadences home.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("ballad", { timeSignature: "6/8", drummer: "played", fillsFrom: "built" });

    const flute = instrument("Flute", "flute", "C4", "C7", 55);
    const strings = instrument("Strings", "synth_strings_1", "C3", "C6", 40);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 50);
    const bass = instrument("Bass", "electric_bass_finger", "E1", "G3", 60);
    const drums = drumKit("Drums", 50);

    const verseChords = progression("Verse", "D", "major", [chord("D", "M"), chord("B", "m"), chord("G", "M"), chord("A", "M")]);
    const chorusChords = progression("Chorus", "D", "major", [chord("G", "M"), chord("D", "M"), chord("A", "M"), chord("B", "m")]);
    const tag = progression("Tag", "D", "major", [chord("G", "M"), chord("A", "M"), chord("D", "M"), chord("D", "M")]);

    const rolling = (key, duration, dynamics = 4) =>
        t.chordArpeggio(`${key}:piano`, 0, duration, { pulse: "eighths", direction: "up-down", octaves: "2", legato: 8, dynamics, register: "mid" });
    const roots = (key, duration, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style: "roots", lockToKick: "off", legato: 9, dynamics });
    const swell = (key, duration, dynamics = 4) =>
        t.voices(`${key}:strings`, 0, duration, { voices: "4", motion: 3, legato: 10, dynamics, register: "mid" });
    const beat = (key, duration, intensity, fills, pattern) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "pop", intensity, complexity: 3, fills, pattern });
    const tune = (key, duration, options) =>
        t.melody(`${key}:flute`, 0, duration, { bends: "vibrato", speed: 3, syncopation: 2, complexity: 4, repeatability: 7, range: 6, legato: 9, dynamics: 5, ...options });

    const intro = section("Intro", "intro", [verseChords], {
        [piano]: [rolling("intro", bars(4), 3)],
        [strings]: [swell("intro", bars(4), 2)],
    });

    const verse = section("Verse", "verse", [verseChords, verseChords], {
        [piano]: [rolling("verse", bars(8))],
        [bass]: [roots("verse", bars(8))],
        [drums]: [beat("verse", bars(8), 3, "phrase", "six eight ballad")],
        [flute]: [tune("verse", bars(8), {})],
    });

    const chorus = section("Chorus", "chorus", [chorusChords, chorusChords], {
        [piano]: [rolling("chorus", bars(8), 5)],
        [strings]: [swell("chorus", bars(8), 5)],
        [bass]: [roots("chorus", bars(8), 6)],
        [drums]: [beat("chorus", bars(8), 5, "phrase", "six eight rock")],
        [flute]: [tune("chorus", bars(8), { speed: 4, range: 7, dynamics: 7 })],
    });

    const outro = section("Tag", "outro", [tag], {
        [piano]: [rolling("tag", bars(4), 3)],
        [strings]: [swell("tag", bars(4), 3)],
        [bass]: [roots("tag", bars(4), 4)],
        [flute]: [tune("tag", bars(4), { speed: 2, dynamics: 4 })],
    });

    return song({ arrangement: "energy", harmony: "passing", themes: "developed", expression: 8, name: "Ballad", bpm: 105, tonic: "D", scale: "major", order: [intro, verse, chorus, verse, chorus, outro],
        description: "A ballad in 6/8: rolling piano, a flute tune, strings that swell into the chorus" });
}
