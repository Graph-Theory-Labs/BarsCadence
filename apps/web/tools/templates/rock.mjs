import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/** A riff opens it, the verse sits back, the chorus lifts to the relative minor, and a bridge clears the air. */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("rock", { drummer: "played", fillsFrom: "built" });

    const lead = instrument("Lead Guitar", "distortion_guitar", "E3", "E6", 60);
    const rhythm = instrument("Rhythm Guitar", "overdriven_guitar", "E2", "E5", 55);
    const keys = instrument("Keys", "electric_piano_1", "C3", "C6", 45);
    const bass = instrument("Bass", "electric_bass_pick", "E1", "G3", 70);
    const drums = drumKit();

    const drive = progression("Drive", "G", "major", [chord("G", "M"), chord("C", "M"), chord("D", "M"), chord("C", "M")]);
    const anthem = progression("Anthem", "G", "major", [chord("E", "m"), chord("C", "M"), chord("G", "M"), chord("D", "M")]);
    const turn = progression("Turn", "G", "major", [chord("C", "M"), chord("D", "M"), chord("C", "M"), chord("D", "M")]);

    const groove = (key, duration, intensity, complexity, fills, pattern = "auto") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "rock", intensity, complexity, fills, pattern });
    const driving = (key, duration) => t.bass(`${key}:bass`, 0, duration, { style: "driving", legato: 8, dynamics: 6 });

    const intro = section("Intro", "intro", [drive], {
        [drums]: [groove("intro", FOUR_BARS, 5, 4, "none", "rock standard")],
        [bass]: [driving("intro", FOUR_BARS)],
        [lead]: [t.riff("intro:riff", 0, FOUR_BARS, { speed: 6, syncopation: 5, grit: 6, legato: 4, dynamics: 7 })],
    });

    const verse = section("Verse", "verse", [drive, drive], {
        [drums]: [groove("verse", EIGHT_BARS, 5, 4, "phrase", "rock pushed")],
        [bass]: [driving("verse", EIGHT_BARS)],
        [rhythm]: [t.chords("verse:rhythm", 0, EIGHT_BARS, { density: 4, syncopation: 2, legato: 9, register: "low" })],
        [keys]: [t.chords("verse:keys", 0, EIGHT_BARS, { density: 2, syncopation: 1, legato: 10, dynamics: 3, register: "high" })],
        [lead]: [t.melody("verse:lead", 0, EIGHT_BARS, { bends: "bends", ornaments: "slides", idiom: "pentatonic", speed: 5, repeatability: 7, legato: 7, dynamics: 6 })],
    });

    const chorus = section("Chorus", "chorus", [anthem, anthem], {
        [drums]: [groove("chorus", EIGHT_BARS, 8, 6, "phrase", "rock driving")],
        [bass]: [driving("chorus", EIGHT_BARS)],
        [rhythm]: [t.chords("chorus:rhythm", 0, EIGHT_BARS, { density: 6, syncopation: 4, legato: 8, dynamics: 7, register: "low" })],
        [keys]: [t.chordArpeggio("chorus:keys", 0, EIGHT_BARS, { pulse: "eighths", direction: "up", register: "high" })],
        [lead]: [t.melody("chorus:lead", 0, EIGHT_BARS, { bends: "bends", ornaments: "slides", idiom: "pentatonic", speed: 6, repeatability: 8, range: 7, legato: 8, dynamics: 9 })],
    });

    const bridge = section("Bridge", "bridge", [turn], {
        [drums]: [groove("bridge", FOUR_BARS, 3, 3, "section", "rock halftime")],
        [bass]: [t.bass("bridge:bass", 0, FOUR_BARS, { style: "roots", legato: 9 })],
        [keys]: [t.pedal("bridge:keys", 0, FOUR_BARS, { source: "tonic", pulse: "eighths", legato: 8 })],
        [lead]: [t.arpeggio("bridge:lead", 0, FOUR_BARS, { pulse: "eighths", direction: "up-down", legato: 6, dynamics: 6 })],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 5, name: "Rock", bpm: 124, tonic: "G", scale: "major", order: [intro, verse, chorus, verse, chorus, bridge, chorus] });
}
