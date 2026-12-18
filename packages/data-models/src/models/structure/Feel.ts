'use strict';

/** How offbeats sit in time: the song's setting, which any section can override for itself. Applies to every part at once. */
export type Feel = "straight" | "swing" | "shuffle";

export const FEEL_OPTIONS : { value : Feel; label : string; description : string }[] = [
    { value: "straight", label: "Straight", description: "Even eighth notes" },
    { value: "swing", label: "Swing", description: "Offbeats pushed late, toward triplets" },
    { value: "shuffle", label: "Shuffle", description: "A heavier swing" },
];

export const DEFAULT_FEEL : Feel = "straight";
