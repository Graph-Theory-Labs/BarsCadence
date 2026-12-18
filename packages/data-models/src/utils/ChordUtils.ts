'use strict';

import { NoteComparator } from "./NoteComparator";
import { Interval, Note } from '@tonaljs/tonal';
import { Chord, ChordType } from '@tonaljs/tonal';

export type ChordType = ReturnType<typeof ChordType.get>;

export class ChordUtils {

    /**
     * This map contains most enharmonic equivalents for intervals.
     * There are probably more, but these are the most common ones.
     * Also, this might belong in a better place somewhere else.
     */
    public static ENHARMONIC_EQUIVALENTS = {
        '2m': '1A',  // Minor 2nd is equivalent to Augmented Unison
        '3m': '2A',  // Minor 3rd is equivalent to Augmented 2nd
        '4P': '3A',  // Perfect 4th is equivalent to Augmented 3rd
        '5d': '4A',  // Diminished 5th is equivalent to Augmented 4th (Tritone)
        '5P': '4A',  // Perfect 5th is equivalent to Augmented 4th (Tritone in some contexts)
        '6m': '5A',  // Minor 6th is equivalent to Augmented 5th
        '7m': '6A',  // Minor 7th is equivalent to Augmented 6th
        '8P': '7A',  // Perfect Octave is equivalent to Augmented 7th
        '9m': '8A',  // Minor 9th is equivalent to Augmented Octave
        '10m': '9A', // Minor 10th is equivalent to Augmented 9th
        '11P': '10A', // Perfect 11th is equivalent to Augmented 10th
        '12d': '11A', // Diminished 12th is equivalent to Augmented 11th
        '12P': '11A', // Perfect 12th is equivalent to Augmented 11th (Tritone in some contexts)
        '13m': '12A', // Minor 13th is equivalent to Augmented 12th
        '14m': '13A', // Minor 14th is equivalent to Augmented 13th
        '15P': '14A', // Perfect 15th is equivalent to Augmented 14th
        '16m': '15A', // Minor 16th is equivalent to Augmented 15th
    };

    /**
     * This map contains the reverse of the ENHARMONIC_EQUIVALENTS map.
     */
    public static REVERSE_ENHARMONIC_EQUIVALENTS = Object.fromEntries(
        Object.entries(this.ENHARMONIC_EQUIVALENTS).map(([key, value]) => [value, key])
    );

    private constructor() {
    }

    /**
     * Given a string or notes, this function will invert that scale up to the provided root value.
     * @param scale an array of notes in a scale. This array of strings should be complaint with a single scale octave (12 tones, no repeats)
     * @param root the root that the rotation is happening up to (c major inverted to E);
     * @returns rotated scale
     */
    public static rotateScale(scale : string[], root : string) {
        if (!root.length) {
            return [];
        }

        let localScaleNotes = scale;
        const selectedNoteIndex = localScaleNotes.indexOf(root);
        const rotatedScaleNotes = localScaleNotes.slice(selectedNoteIndex).concat(localScaleNotes.slice(0, selectedNoteIndex));

        return rotatedScaleNotes;
    }

    /**
     * This function will append an octave value to the end of each entry of the provided notes array.
     * The octave value will automatically increment as needed.
     * @param notes 
     * @param startingOctave 
     * @returns 
     */
    public static appendOctave(notes : string[], startingOctave : number) {
        let currentOctave = startingOctave;
        let previousNoteValue = 0; // Assuming 'C' as the initial previous note for comparison.
      
        return notes.map(note => {
            // Check if current note is 'C' and previous note is 'B' to increment the octave
            if (NoteComparator.getNoteValue(note) < previousNoteValue) {
                currentOctave++;
            }
    
            previousNoteValue = NoteComparator.getNoteValue(note); // Update the previous note for next iteration
        
            return `${note}${currentOctave}`;
        });
    }
    
    /**
     * This function will convert notes to intervals whose distances are calculated
     * relative to the zeroeth index of the provided array.
     * @param notes an array of notes that need to be converted to intervals
     * @returns 
     */
    public static notesToIntervals(notes : string[]) {
        if (!notes || notes.length === 0) {
            return [];
        }
    
        const duplicatedNotes : string[] = [...notes, ...notes];
        const extendedNotes : string[] = this.appendOctave(duplicatedNotes, 4);
        // console.log(extendedNotes);
    
        const root = extendedNotes[0];
        return extendedNotes.map(note => Interval.distance(root, note));
    }

    /**
     * This function will attempt to identify all possible chords that are available
     * within a particular scale. This function does not take into account inversions,
     * and only calculates from the zero position of the provided scale.
     * @param notePool pool of notes to check for available chords
     * @returns 
     */
    public static getAvailableChordsFromScale(notePool : string[]) {
        if (!notePool.length) {
            return [];
        }

        const allChords = ChordType.all(); // Get all chord types
        let matchingChords : ReturnType<typeof ChordType.all> = [];

        const localChordNotesPoolIntervals = ChordUtils.notesToIntervals(notePool);

        allChords.forEach(chordType => {
            const chordIntervals = chordType.intervals;
            const isSubset = chordIntervals.every((interval : string) => {
                const enharmonicValue : string | undefined = (ChordUtils.REVERSE_ENHARMONIC_EQUIVALENTS as any)[interval];

                let hasInteval = localChordNotesPoolIntervals.includes(interval);
                if (enharmonicValue) {
                    hasInteval = hasInteval || localChordNotesPoolIntervals.includes(enharmonicValue);
                }
                return hasInteval;
            });

            if (isSubset) {
                matchingChords.push(chordType);
            }
        });

        return matchingChords;
    }
    
}
