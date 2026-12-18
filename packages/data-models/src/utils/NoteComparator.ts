'use strict';

export class NoteComparator {

    private static NOTE_VALUES : { [note: string]: number } = {
        'C': 0,
        'D': 2,
        'E': 4,
        'F': 5,
        'G': 7,
        'A': 9,
        'B': 11
    };

    private constructor() {
    }

    public static isEquals(note1 : string, note2 : string) : boolean {    
        return this.getNoteValue(note1) === this.getNoteValue(note2);
    }

    public static isArrayEquals(notesArr1 : string[], notesArr2 : string[]) : boolean {
        if (notesArr1.length !== notesArr2.length) {
            return false;
        }

        notesArr1.sort((note1, note2) => this.getNoteValue(note1) - this.getNoteValue(note2));
        notesArr2.sort((note1, note2) => this.getNoteValue(note1) - this.getNoteValue(note2));

        for (let i = 0; i < notesArr1.length; i++) {
            if (this.getNoteValue(notesArr1[i]) !== this.getNoteValue(notesArr2[i])) {
                return false;
            }
        }
        
        return true;
    }

    public static isSubset(superset : string[], subset : string[]) : boolean {
        // Convert the second array to a set for quick lookup
        const arr2Set = new Set(subset.map(note => this.getNoteValue(note)));

        // Check each note in the first array to see if it appears in the second array
        for (let note of superset) {
            if (!arr2Set.has(this.getNoteValue(note))) {
            return false;
            }
        }

        return true;
    }

    public static getNoteValue(note : string) : number {
        let value = NoteComparator.NOTE_VALUES[note[0]];

        for (let i = 1; i < note.length; i++) {
            if (note[i] === '#') {
                value++;
            } else if (note[i] === 'b') {
                value--;
            }
        }

        // Ensure the value is within the 0-11 range
        return (value + 12) % 12;
    }

    public static getRelativeNoteName(note : string, scaleNotes : string[]) : string {
        const noteValue = this.getNoteValue(note);
        for (const scaleNote of scaleNotes) {
            if (this.getNoteValue(scaleNote) === noteValue) {
                return scaleNote;
            }
        }

        return note; // or however you wish to handle the case where there is no match
    }
}