import { createTemplate } from "./lib.mjs";

/**
 * A polka in 2/4. The tuba takes both beats and the snare the offbeats, so
 * it goes oom-pah; the accordion plays the tune, a trumpet answers it in the
 * trio, which moves to the subdominant, and a tag closes it.
 */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t, bars } = createTemplate("polka", { timeSignature: "2/4" });

    const accordion = instrument("Accordion", "accordion", "F3", "A5", 55);
    const trumpet = instrument("Trumpet", "trumpet", "E3", "C6", 45);
    const tuba = instrument("Tuba", "tuba", "D1", "F3", 65);
    const drums = drumKit("Drums", 55);

    // One chord a bar; a phrase is eight short bars.
    const tune = progression("Tune", "F", "major", [chord("F", "M"), chord("F", "M"), chord("C", "7"), chord("C", "7"),
        chord("C", "7"), chord("C", "7"), chord("F", "M"), chord("F", "M")]);
    const trio = progression("Trio", "F", "major", [chord("Bb", "M"), chord("Bb", "M"), chord("F", "M"), chord("F", "M"),
        chord("C", "7"), chord("C", "7"), chord("F", "M"), chord("F", "M")]);
    const tag = progression("Tag", "F", "major", [chord("C", "7"), chord("C", "7"), chord("F", "M"), chord("F", "M")]);

    const oomPah = (key, duration, intensity, fills) =>
        t.groove(`${key}:drums`, 0, duration, { genre: "pop", intensity, complexity: 3, fills, pattern: "polka" });
    // The root on both beats: the oom.
    const oom = (key, duration, dynamics = 6) =>
        t.bass(`${key}:tuba`, 0, duration, { style: "roots", lockToKick: "off", legato: 4, dynamics });
    const melody = (key, duration, options) =>
        t.melody(`${key}:accordion`, 0, duration, { ornaments: "folk", speed: 6, syncopation: 2, complexity: 5, repeatability: 7, range: 6, legato: 5, dynamics: 6, ...options });

    const intro = section("Intro", "intro", [tag], {
        [drums]: [oomPah("intro", bars(4), 4, "section")],
        [tuba]: [oom("intro", bars(4))],
    });

    const verse = section("Tune", "verse", [tune, tune], {
        [drums]: [oomPah("tune", bars(16), 5, "phrase")],
        [tuba]: [oom("tune", bars(16))],
        [accordion]: [melody("tune", bars(16), {})],
    });

    const trioSection = section("Trio", "chorus", [trio, trio], {
        [drums]: [oomPah("trio", bars(16), 7, "phrase")],
        [tuba]: [oom("trio", bars(16), 7)],
        [accordion]: [melody("trio", bars(16), { dynamics: 7 })],
        [trumpet]: [t.counter("trio:trumpet", 0, bars(16), { speed: 4, independence: 7, complexity: 4, range: 5, legato: 5, dynamics: 6 })],
    });

    const outro = section("Tag", "outro", [tag], {
        [drums]: [oomPah("tag", bars(4), 5, "none")],
        [tuba]: [oom("tag", bars(4))],
        [accordion]: [melody("tag", bars(4), { speed: 4 })],
        [trumpet]: [t.counter("tag:trumpet", 0, bars(4), { speed: 2, independence: 6, legato: 7, dynamics: 6 })],
    });

    return song({ themes: "shared", expression: 5, name: "Polka", bpm: 132, tonic: "F", scale: "major", order: [intro, verse, trioSection, verse, outro],
        description: "A polka in 2/4: tuba on the beats, snare on the offbeats, an accordion tune and a trumpet in the trio" });
}
