import { createTemplate } from "./lib.mjs";

/**
 * A waltz in 3/4, one chord a bar. The bass takes the downbeat and the piano
 * the two beats after it, so the band goes oom-pah-pah under brushes. The
 * violin sings the verse over a held accordion, the accordion answers it in
 * the refrain, and a tag cadences home to a held chord.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("waltz", { timeSignature: "3/4", drummer: "played" });

    const violin = instrument("Violin", "violin", "G3", "E6", 60);
    const accordion = instrument("Accordion", "accordion", "F3", "A5", 45);
    const piano = instrument("Piano", "acoustic_grand_piano", "C3", "C6", 50);
    const bass = instrument("Bass", "acoustic_bass", "E1", "G3", 65);
    const drums = drumKit("Drums", 45);

    const valse = progression("Valse", "G", "major", [chord("G", "M"), chord("E", "m"), chord("A", "m7"), chord("D", "7")]);
    const refrain = progression("Refrain", "G", "major", [chord("C", "M"), chord("G", "M"), chord("A", "7"), chord("D", "7")]);
    const tag = progression("Tag", "G", "major", [chord("C", "M"), chord("D", "7"), chord("G", "M"), chord("G", "M")]);

    const brushes = (key, duration, intensity, fills, pattern = "waltz") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "pop", intensity, complexity: 3, fills, pattern });
    // The root on the downbeat of every bar: the oom.
    const oom = (key, duration, dynamics = 5) =>
        t.bass(`${key}:bass`, 0, duration, { style: "roots", lockToKick: "off", legato: 6, dynamics });
    // Short chords on the beats, the downbeat anchored and two more on the quarters: the pah-pah.
    // The piano's oom-pah-pah: a bass note on one, alternating root and fifth, and the chord on two and three.
    const pahPah = (key, duration, dynamics = 4) =>
        t.accompaniment(`${key}:piano`, 0, duration, { style: "stride", activity: 4, legato: 4, dynamics, register: "mid" });
    const held = (key, duration, dynamics = 3) =>
        t.voices(`${key}:accordion`, 0, duration, { voices: "3", motion: 2, legato: 10, dynamics, register: "mid" });
    const tune = (key, duration, options) =>
        t.melody(`${key}:violin`, 0, duration, { bends: "vibrato", ornaments: "classical", speed: 3, syncopation: 2, complexity: 4, repeatability: 7, range: 6, legato: 9, dynamics: 6, ...options });

    const intro = section("Intro", "intro", [valse], {
        [drums]: [brushes("intro", bars(4), 2, "none")],
        [bass]: [oom("intro", bars(4), 4)],
        [piano]: [pahPah("intro", bars(4), 3)],
    });

    const verse = section("Verse", "verse", [valse, valse], {
        [drums]: [brushes("verse", bars(8), 3, "phrase")],
        [bass]: [oom("verse", bars(8))],
        [piano]: [pahPah("verse", bars(8))],
        [accordion]: [held("verse", bars(8))],
        [violin]: [tune("verse", bars(8), {})],
    });

    const chorus = section("Refrain", "chorus", [refrain, refrain], {
        [drums]: [brushes("refrain", bars(8), 5, "phrase", "jazz waltz")],
        [bass]: [oom("refrain", bars(8), 6)],
        // Named for its seed, which lands the refrain's chords on the beats like the verse's.
        [piano]: [pahPah("refrain-oompah", bars(8), 5)],
        [accordion]: [t.counter("refrain:accordion", 0, bars(8), { speed: 3, independence: 7, complexity: 4, range: 4, legato: 8, dynamics: 5 })],
        [violin]: [tune("refrain", bars(8), { speed: 4, range: 7, dynamics: 7 })],
    });

    const outro = section("Tag", "outro", [tag], {
        [drums]: [brushes("tag", bars(4), 2, "none")],
        [bass]: [oom("tag", bars(4), 4)],
        // Named for its seed too; the last bar is the song's held chord.
        [piano]: [pahPah("tag-close", bars(4), 3)],
        [accordion]: [held("tag", bars(4))],
        [violin]: [tune("tag", bars(4), { speed: 2, dynamics: 5 })],
    });

    return song({ arrangement: "energy", harmony: "passing", themes: "developed", expression: 7, name: "Waltz", bpm: 156, tonic: "G", scale: "major", order: [intro, verse, chorus, verse, chorus, outro],
        description: "A waltz in 3/4: bass on one, piano on two and three, a violin tune and an accordion answer" });
}
