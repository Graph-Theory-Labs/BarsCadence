'use strict';

import { DrumKitMap, DrumKitMidiElement } from "./instruments/DrumKitMidiElement";
import { Feel } from "./structure/Feel";
import { HarmonyStyle } from "./structure/Harmony";
import { SongThemes } from "./structure/Themes";
import { SongArrangement } from "./structure/Arrangement";

export interface SongFrameworkModel {

    songFrameworkShortName : string;

    songDescription : string;

    instrumentIds : string[];

    songBlockIds : string[];

    chordProgressions : string[];

    songFrameworkMetadata : SongFrameworkMetadataModel;

    drumKitMaps : { [key : string] : DrumKitMap }; // each key here is a drum kit map id

}

export interface SongFrameworkMetadataModel {

    bpm : number;

    timeSignature : string;

    tonicNote : string;

    scale : string;

    /** Missing on songs made before feel existed; treated as straight. */
    feel? : Feel;

    /**
     * How the band reads the written chords: as written, with color, with
     * passing chords, or as a jazz band would. Missing means DEFAULT_HARMONY.
     */
    harmony? : HarmonyStyle;

    /** Whether the melodies share the song's hook and verse theme, and develop them. Missing means DEFAULT_THEMES. */
    themes? : SongThemes;

    /** Whether the song's energy shapes how busy, how high and how wide its sections play. Missing means DEFAULT_ARRANGEMENT. */
    arrangement? : SongArrangement;

    /**
     * How much the band shapes its loudness, 0 to 10: sections rising to the
     * chorus and building into it, phrases swelling and settling, the
     * accompaniment easing under the melody. 0 plays every section and phrase
     * at one level. Missing means DEFAULT_EXPRESSION.
     */
    expression? : number;
}

/** The expression a song has when it sets none. */
export const DEFAULT_EXPRESSION = 5;