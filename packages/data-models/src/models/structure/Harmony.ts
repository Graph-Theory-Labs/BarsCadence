'use strict';

/**
 * How the band reads the written chords: the song's setting, which any
 * section can override for itself. Every part hears the same reading, so a
 * melody lands on the chord the bass and piano are playing. The editor
 * shows the chords as written.
 */
export type HarmonyStyle = "written" | "color" | "passing" | "jazz";

export const HARMONY_OPTIONS : { value : HarmonyStyle; label : string; description : string }[] = [
    { value: "written", label: "As written", description: "The chords exactly as they are" },
    { value: "color", label: "Color", description: "Sevenths and added ninths on the chords" },
    { value: "passing", label: "Passing chords", description: "Color, a dominant or diminished chord leading into the next chord, and suspended dominants" },
    { value: "jazz", label: "Jazz", description: "Sevenths and ninths, ii–V's and tritone substitutes leading into the chords" },
];

export const DEFAULT_HARMONY : HarmonyStyle = "written";
