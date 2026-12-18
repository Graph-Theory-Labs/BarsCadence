'use strict';

/**
 * Whether the song's melodies share material. Independent: every block
 * plays its own. Shared: the chorus melody's opening motif is the song's
 * hook and the first verse's is its verse theme, and the other sections'
 * melodies take them up, each as its type asks: a verse or chorus states
 * its theme, an intro and an outro play the hook at half speed, a bridge
 * breaks it into fragments, a breakdown turns it upside down. Developed:
 * shared, and a section that comes round again is sung differently each
 * time, the last chorus higher and busier.
 */
export type SongThemes = "independent" | "shared" | "developed";

export const THEMES_OPTIONS : { value : SongThemes; label : string; description : string }[] = [
    { value: "independent", label: "Independent", description: "Every melody plays its own material" },
    { value: "shared", label: "Shared", description: "The chorus hook and the verse theme return across the sections" },
    { value: "developed", label: "Shared and developed", description: "Shared, with repeats sung differently and the last chorus lifted" },
];

export const DEFAULT_THEMES : SongThemes = "independent";
