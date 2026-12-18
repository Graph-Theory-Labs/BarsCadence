'use strict';

import { ChordModel, ChordProgressionModel } from "@barscadence/barsdatamodels";
import { Chord, Note, Scale } from "@tonaljs/tonal";
import { EngineInputError } from "../errors";

export type HarmonicFunction = "tonic" | "predominant" | "dominant" | "other";

/** One chord of the section as the engine sees it: pitch classes, role, and where it sits. */
export interface HarmonicContext {
    index: number;
    startTick: number;
    endTick: number;
    progressionId: string;
    chordIndex: number;
    key: {
        tonic: string;
        scale: string;
        /** Pitch classes of the scale, tonic first. */
        pitchClasses: number[];
    };
    chord: {
        symbol: string;
        rootPitchClass: number;
        /** The bass for a slash chord, else the root. */
        bassPitchClass: number;
        /** Pitch classes of the chord in stacking order from the root. */
        pitchClasses: number[];
        notes: string[];
    };
    harmonicFunction: HarmonicFunction;
}

export function pitchClassOf(note: string): number {
    const chroma = Note.chroma(note);
    if (chroma === undefined) {
        throw new EngineInputError(`unknown note ${note}`);
    }
    return chroma;
}

export function buildHarmonicContext(chord: ChordModel, progression: ChordProgressionModel,
    chordIndex: number, index: number, startTick: number, endTick: number): HarmonicContext {
    const { tonic, scale } = progression.chordProgressionMetadata;
    const scaleInfo = Scale.get(`${tonic} ${scale}`);
    if (scaleInfo.empty || scaleInfo.notes.length === 0) {
        throw new EngineInputError(`unknown scale ${tonic} ${scale} in progression ${progression.chordProgressionId}`);
    }

    const bass = chord.rootNote && chord.rootNote.length > 0 ? chord.rootNote : undefined;
    const chordInfo = Chord.getChord(chord.chordType, chord.tonicNote, bass);
    if (chordInfo.empty || chordInfo.notes.length === 0) {
        throw new EngineInputError(`unknown chord ${chord.tonicNote}${chord.chordType} in progression ${progression.chordProgressionId}`);
    }

    const keyPitchClasses = scaleInfo.notes.map(pitchClassOf);
    const rootPitchClass = pitchClassOf(chord.tonicNote);
    const chordPitchClasses = chordInfo.notes.map(pitchClassOf);

    return {
        index,
        startTick,
        endTick,
        progressionId: progression.chordProgressionId,
        chordIndex,
        key: { tonic, scale, pitchClasses: keyPitchClasses },
        chord: {
            symbol: chordInfo.symbol,
            rootPitchClass,
            bassPitchClass: bass ? pitchClassOf(bass) : rootPitchClass,
            pitchClasses: chordPitchClasses,
            notes: chordInfo.notes,
        },
        harmonicFunction: functionOf(rootPitchClass, keyPitchClasses),
    };
}

/** The chord's role from its root's degree in the key; a root outside the key is "other". */
function functionOf(rootPitchClass: number, keyPitchClasses: number[]): HarmonicFunction {
    const degree = keyPitchClasses.indexOf(rootPitchClass) + 1;
    switch (degree) {
        case 1: case 3: case 6: return "tonic";
        case 2: case 4: return "predominant";
        case 5: case 7: return "dominant";
        default: return "other";
    }
}
