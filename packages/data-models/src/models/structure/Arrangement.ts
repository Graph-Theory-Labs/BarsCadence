'use strict';

/**
 * Whether the song's energy shapes its arrangement. As set: every block
 * plays as its sliders say. Energy: the busyness sliders (density,
 * activity, a groove's intensity, complexity) move up a step in a chorus
 * and down a step in an intro, breakdown or outro, the last chorus a step
 * further; melodies sit lower in the quiet sections so the last chorus is
 * the song's peak; and the last chorus doubles its melodies an octave up
 * while the choruses' chords reach down to the root an octave below.
 */
export type SongArrangement = "as-set" | "energy";

export const ARRANGEMENT_OPTIONS : { value : SongArrangement; label : string; description : string }[] = [
    { value: "as-set", label: "As set", description: "Every block plays as its settings say" },
    { value: "energy", label: "Follows the song's energy", description: "Busier and wider in the choruses, sparer in the quiet sections, the last chorus the peak" },
];

export const DEFAULT_ARRANGEMENT : SongArrangement = "as-set";
