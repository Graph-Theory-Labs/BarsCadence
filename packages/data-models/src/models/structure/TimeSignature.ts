'use strict';

/**
 * The meters a song can be in. The engine feels 6/8 and 12/8 in groups of
 * three eighths, 7/8 as 2 + 2 + 3 and 5/4 as 3 + 2, and has a drum pattern
 * library for each of these. The tempo always counts quarter notes.
 */
export const TIME_SIGNATURE_OPTIONS : { value : string; label : string; description : string }[] = [
    { value: "4/4", label: "4/4", description: "Four beats" },
    { value: "3/4", label: "3/4", description: "Three beats, a waltz" },
    { value: "2/4", label: "2/4", description: "Two beats, a march or polka" },
    { value: "5/4", label: "5/4", description: "Five beats, felt 3 + 2" },
    { value: "6/8", label: "6/8", description: "Two beats of three eighths" },
    { value: "12/8", label: "12/8", description: "Four beats of three eighths, a slow blues" },
    { value: "7/8", label: "7/8", description: "Seven eighths, felt 2 + 2 + 3" },
];

export const DEFAULT_TIME_SIGNATURE = "4/4";
