'use strict';

import { Feel } from './structure/Feel';
import { HarmonyStyle } from './structure/Harmony';

import { BaseIntentBlockModel } from "./IntentBlockModel";

/** What a section is for in the song. The engine reads it for the song's form: where a section opens, lifts, strips back and ends. */
export enum SectionType {
    INTRO = "intro",
    VERSE = "verse",
    CHORUS = "chorus",
    BRIDGE = "bridge",
    BREAKDOWN = "breakdown",
    OUTRO = "outro",
    OTHER = "other",
}

export const SECTION_TYPE_LABELS : { [type in SectionType] : string } = {
    [SectionType.INTRO]: "Intro",
    [SectionType.VERSE]: "Verse",
    [SectionType.CHORUS]: "Chorus",
    [SectionType.BRIDGE]: "Bridge",
    [SectionType.BREAKDOWN]: "Breakdown",
    [SectionType.OUTRO]: "Outro",
    [SectionType.OTHER]: "Other",
};

/**
 * The forms a section can be set to: which of its phrases play the same
 * material. The letters are laid over the section's phrases in order and
 * start again after four, so a section of two phrases set to AABA plays
 * AA. A prime (A') restates A with a different ending. A section left on
 * Auto has its form chosen for it (see SongBlockModel.formSeed).
 */
export const SECTION_FORMS : { value : string; label : string; description : string }[] = [
    { value: "AABA", label: "AABA", description: "A tune, again, a contrast, and back" },
    { value: "AA'BA'", label: "AA'BA'", description: "As AABA, with the repeats ending differently" },
    { value: "ABAB", label: "ABAB", description: "Two ideas taking turns" },
    { value: "ABAC", label: "ABAC", description: "A tune that returns between two different contrasts" },
    { value: "AAAA", label: "AAAA", description: "One idea throughout" },
    { value: "ABCD", label: "ABCD", description: "Something new in every phrase" },
];

/**
 * A section with no chords yet is four bars of silence: the editor draws it
 * that wide and counts its bars, and the engine renders it that long, so
 * everything after it stays in time while it waits for a progression.
 */
export const EMPTY_SECTION_BARS = 4;

export interface SongBlockModel {

    songBlockId : string;

    songBlockShortName : string;

    /** Missing on sections made before types existed; treated as "other". */
    sectionType? : SectionType;

    /** This section's own feel. Missing means the song's feel. */
    feel? : Feel;

    /** How this section reads its chords. Missing means the song's harmony. */
    harmony? : HarmonyStyle;

    /** This section's own tempo in quarter notes a minute. Missing means the song's. */
    bpm? : number;

    /**
     * The tempo this section glides to by its last beat: lower slows it down (a ritardando), higher
     * speeds it up. Missing means the tempo holds. See sectionBeatTempos for how it steps.
     */
    bpmEnd? : number;

    /** Semitones this section's chords and key move by: 2 takes a last chorus up a whole step. Missing means 0. */
    transpose? : number;

    /** Which phrases play the same material: one of SECTION_FORMS. Missing means Auto, chosen by the engine. */
    form? : string;

    /** Draws a different Auto form: each value gives the section another. Missing is the section's first draw. */
    formSeed? : number;

    progressionIds : string[];

    instrumentTracks : { [instrumentId : string] : BaseIntentBlockModel[] };

}

/**
 * The tempo of each written beat of a section, as the engine writes it into
 * the file and the editor keeps time by it: steady at `bpm`, or, with a
 * `bpmEnd`, stepping evenly from one to the other so the first beat is at
 * `bpm` and the last at `bpmEnd`. A file can only change tempo in steps; a
 * beat is small enough that a glide sounds like one.
 */
export function sectionBeatTempos(bpm : number, bpmEnd : number | undefined, beats : number) : number[] {
    const count = Math.max(0, Math.round(beats));
    if (bpmEnd === undefined || bpmEnd === bpm || count <= 1) {
        return Array<number>(count).fill(bpm);
    }
    return Array.from({ length: count }, (_, beat) => bpm + (bpmEnd - bpm) * beat / (count - 1));
}
