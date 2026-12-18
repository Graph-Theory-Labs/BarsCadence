'use strict';

import { ChordProgressionModel } from "@barscadence/barsdatamodels";
import { Interval, Note } from "@tonaljs/tonal";

/** A note name moved by semitones, spelled simply: C up 1 is C#, E up 1 is F. */
export function transposeNote(note: string, semitones: number): string {
    if (semitones === 0 || !note) {
        return note;
    }
    return Note.simplify(Note.transpose(note, Interval.fromSemitones(semitones)));
}

/** A progression as heard moved by semitones: its key, every chord's root and every slash bass. */
export function transposeProgression(progression: ChordProgressionModel, semitones: number): ChordProgressionModel {
    if (semitones === 0) {
        return progression;
    }
    return {
        ...progression,
        chordProgressionMetadata: {
            ...progression.chordProgressionMetadata,
            tonic: transposeNote(progression.chordProgressionMetadata.tonic, semitones),
        },
        chordSequence: progression.chordSequence.map((chord) => ({
            ...chord,
            tonicNote: transposeNote(chord.tonicNote, semitones),
            rootNote: chord.rootNote ? transposeNote(chord.rootNote, semitones) : chord.rootNote,
        })),
    };
}
