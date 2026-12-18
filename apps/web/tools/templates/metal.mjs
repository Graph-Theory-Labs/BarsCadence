import { createTemplate, EIGHT_BARS, FOUR_BARS } from "./lib.mjs";

/** Two guitars: one riffs, one chugs. The chorus opens up under a lead, and a breakdown drops to one chord. */
export default function build() {
    const { instrument, drumKit, chord, progression, section, song, t } = createTemplate("metal", { fillsFrom: "built" });

    const lead = instrument("Lead Guitar", "overdriven_guitar", "E3", "E6", 60);
    const guitarLeft = instrument("Guitar L", "distortion_guitar", "E2", "E5", 60);
    const guitarRight = instrument("Guitar R", "distortion_guitar", "E2", "E5", 60);
    const bass = instrument("Bass", "electric_bass_pick", "E1", "G3", 70);
    const drums = drumKit();

    const grind = progression("Grind", "E", "minor", [chord("E", "m"), chord("E", "m"), chord("C", "M"), chord("D", "M")]);
    const storm = progression("Storm", "E", "minor", [chord("E", "m"), chord("G", "M"), chord("D", "M"), chord("C", "M")]);
    const drop = progression("Drop", "E", "minor", [chord("E", "m"), chord("E", "m"), chord("E", "m"), chord("E", "m")]);

    const groove = (key, duration, intensity, complexity, fills, pattern = "auto") =>
        t.groove(`${key}:drums`, 0, duration, { genre: "metal", intensity, complexity, fills, pattern });
    const driving = (key, duration) => t.bass(`${key}:bass`, 0, duration, { style: "driving", legato: 8, dynamics: 7 });
    const riff = (key, duration, options) => t.riff(`${key}:riff`, 0, duration, { speed: 7, syncopation: 5, grit: 7, legato: 3, dynamics: 8, ...options });
    const chug = (key, duration, density) => t.chords(`${key}:chug`, 0, duration, { density, syncopation: 5, legato: 8, dynamics: 7, register: "low" });

    const intro = section("Intro", "intro", [grind], {
        [drums]: [groove("intro", FOUR_BARS, 6, 5, "none", "metal eighths")],
        [bass]: [driving("intro", FOUR_BARS)],
        [guitarLeft]: [riff("intro", FOUR_BARS, {})],
        [guitarRight]: [chug("intro", FOUR_BARS, 6)],
    });

    const verse = section("Verse", "verse", [grind, grind], {
        [drums]: [groove("verse", EIGHT_BARS, 7, 6, "phrase", "metal gallop")],
        [bass]: [driving("verse", EIGHT_BARS)],
        [guitarLeft]: [riff("verse", EIGHT_BARS, {})],
        [guitarRight]: [chug("verse", EIGHT_BARS, 4)],
    });

    const chorus = section("Chorus", "chorus", [storm, storm], {
        [drums]: [groove("chorus", EIGHT_BARS, 9, 7, "phrase", "metal double")],
        [bass]: [driving("chorus", EIGHT_BARS)],
        [guitarLeft]: [t.chords("chorus:left", 0, EIGHT_BARS, { density: 7, syncopation: 4, legato: 8, dynamics: 8, register: "low" })],
        [guitarRight]: [t.chords("chorus:right", 0, EIGHT_BARS, { density: 7, syncopation: 4, legato: 8, dynamics: 8, register: "mid" })],
        [lead]: [t.melody("chorus:lead", 0, EIGHT_BARS, { bends: "bends", speed: 5, complexity: 6, repeatability: 8, range: 7, legato: 7, dynamics: 9 })],
    });

    const breakdown = section("Breakdown", "breakdown", [drop], {
        [drums]: [groove("breakdown", FOUR_BARS, 4, 3, "section", "metal halftime")],
        [bass]: [t.pedal("breakdown:bass", 0, FOUR_BARS, { source: "root", pulse: "quarters", legato: 5, dynamics: 8 })],
        [guitarLeft]: [riff("breakdown", FOUR_BARS, { speed: 4, syncopation: 3, grit: 9, legato: 6, dynamics: 9 })],
    });

    return song({ arrangement: "energy", themes: "developed", expression: 4, name: "Metal", bpm: 150, tonic: "E", scale: "minor", order: [intro, verse, chorus, verse, chorus, breakdown, chorus] });
}
