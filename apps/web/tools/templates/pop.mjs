import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/** Piano and pad open it, a clean guitar strums under the verse, and the chorus is the hook: bigger, brighter, repeated. */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("pop", { drummer: "played", fillsFrom: "built" });

    const voice = instrument("Lead", "lead_6_voice", "C4", "C6", 60);
    const guitar = instrument("Guitar", "electric_guitar_clean", "E2", "E5", 50);
    const piano = instrument("Piano", "acoustic_grand_piano", "C2", "C7", 55);
    const pad = instrument("Pad", "pad_2_warm", "C3", "C6", 40);
    const bass = instrument("Bass", "electric_bass_finger", "E1", "G3", 65);
    const drums = drumKit();

    const verseChords = progression("Verse", "C", "major", [chord("C", "M"), chord("G", "M"), chord("A", "m"), chord("F", "M")]);
    const chorusChords = progression("Chorus", "C", "major", [chord("F", "M"), chord("G", "M"), chord("C", "M"), chord("A", "m")]);
    const tag = progression("Tag", "C", "major", [chord("F", "M"), chord("G", "M"), chord("C", "M"), chord("C", "M")]);

    const groove = (key, duration, intensity, complexity, fills, start = 0, pattern = "auto") =>
        t.groove(`${key}:drums`, start, duration, { genre: "pop", intensity, complexity, fills, pattern });
    const held = (key, duration) => t.chords(`${key}:pad`, 0, duration, { density: 1, syncopation: 1, legato: 10, dynamics: 2 });
    const rolling = (key, duration, pulse = "eighths") => t.chordArpeggio(`${key}:piano`, 0, duration, { pulse, direction: "up-down", legato: 7 });

    const intro = section("Intro", "intro", [verseChords], {
        [piano]: [rolling("intro", FOUR_BARS)],
        [pad]: [held("intro", FOUR_BARS)],
        [drums]: [groove("intro", 16, 3, 3, "none", 16, "pop rim verse")],
    });

    const verse = section("Verse", "verse", [verseChords, verseChords], {
        [drums]: [groove("verse", EIGHT_BARS, 4, 4, "phrase", 0, "pop basic")],
        [bass]: [t.bass("verse:bass", 0, EIGHT_BARS, { style: "root-fifth", legato: 7 })],
        [piano]: [t.chords("verse:piano", 0, EIGHT_BARS, { density: 3, syncopation: 2, legato: 8 })],
        [guitar]: [t.accompaniment("verse:guitar", 0, EIGHT_BARS, { style: "strum", activity: 5, legato: 5, dynamics: 4 })],
        [pad]: [held("verse", EIGHT_BARS)],
        [voice]: [t.melody("verse:voice", 0, EIGHT_BARS, { bends: "vibrato", idiom: "pentatonic", speed: 5, complexity: 4, repeatability: 8, legato: 7, dynamics: 6 })],
    });

    const chorus = section("Chorus", "chorus", [chorusChords, chorusChords], {
        [drums]: [groove("chorus", EIGHT_BARS, 7, 5, "phrase", 0, "pop lifted")],
        [bass]: [t.bass("chorus:bass", 0, EIGHT_BARS, { style: "driving", legato: 7, dynamics: 6 })],
        [piano]: [t.chords("chorus:piano", 0, EIGHT_BARS, { density: 6, syncopation: 3, legato: 6, dynamics: 7 })],
        [guitar]: [t.chordArpeggio("chorus:guitar", 0, EIGHT_BARS, { pulse: "sixteenths", direction: "up", register: "high", legato: 4 })],
        [pad]: [held("chorus", EIGHT_BARS)],
        [voice]: [t.melody("chorus:voice", 0, EIGHT_BARS, { bends: "vibrato", idiom: "pentatonic", speed: 5, complexity: 4, repeatability: 9, range: 6, legato: 8, dynamics: 8 })],
    });

    const outro = section("Outro", "outro", [tag], {
        [piano]: [rolling("outro", FOUR_BARS)],
        [pad]: [held("outro", FOUR_BARS)],
        [bass]: [t.bass("outro:bass", 0, FOUR_BARS, { style: "roots", lockToKick: "off", legato: 10 })],
    });

    return song({ arrangement: "energy", harmony: "color", themes: "developed", expression: 5, name: "Pop", bpm: 104, tonic: "C", scale: "major", order: [intro, verse, chorus, verse, chorus, outro] });
}
