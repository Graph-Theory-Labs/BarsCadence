'use strict';

import { Interval, Note } from '@tonaljs/tonal';

/**
 * A note name moved by semitones, spelled simply: C up 1 is C#, E up 1 is F.
 * The same spelling the engine gives a transposed section's chords.
 */
export function transposeNote(note : string, semitones : number) : string {
    if (semitones === 0 || !note) {
        return note;
    }
    return Note.simplify(Note.transpose(note, Interval.fromSemitones(semitones)));
}
