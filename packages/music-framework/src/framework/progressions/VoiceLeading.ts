'use strict';

import { Note } from "@tonaljs/tonal";

/**
 * Given an array of chord types (each has an array of intervals, notes, etc.),
 * pick the chord that has minimal voice-leading distance from 'previousChordNotes'.
 * The simplest approach: compare each chord’s pitch classes to previous chord’s pitch classes,
 * count total semitone distance. 
 * This is a naive example — refine for advanced usage.
 */
export function pickChordWithBestVoiceLeading(
    chordOptions: ChordTypeExtended[], previousChordNotes: string[] | undefined): ChordTypeExtended {
    if (!previousChordNotes || previousChordNotes.length === 0) {
        // If no previous chord, pick randomly
        return chordOptions[Math.floor(Math.random() * chordOptions.length)];
    }

    let bestChord: ChordTypeExtended | null = null;
    let bestScore = Number.MAX_SAFE_INTEGER;

    chordOptions.forEach((chordType) => {
        // chordType.notes might not be directly available. In @tonaljs, you have chordType.intervals,
        // but you can compute the actual notes by applying intervals to a root note. 
        // This can get tricky. For simplicity, let's assume chordType has a known note set 
        // (you might need to generate them or store them yourself).

        // For demonstration, let's pretend we have chordType's intervals applied to "C" or something 
        // to get absolute pitch classes. This won't be perfect. A real approach would generate actual 
        // chord notes in the same octave. 
        // We'll skip the implementation detail for brevity.

        const chordNotes = chordType._dummyNotes || []; // placeholder

        const distance = totalDistance(previousChordNotes, chordNotes);
        if (distance < bestScore) {
            bestScore = distance;
            bestChord = chordType;
        }
    });

    if (!bestChord) {
        // fallback
        return chordOptions[0];
    }

    return bestChord;
}

/**
 * Sums the pairwise minimal distance from each note in arrayA to the nearest note in arrayB.
 * A naive approach: convert notes to semitone values and compute differences.
 */
function totalDistance(notesA: string[], notesB: string[]): number {
    let sum = 0;

    for (const noteA of notesA) {
        const valA = semitoneValue(noteA);
        // find closest note in B
        let minDist = Number.MAX_SAFE_INTEGER;
            for (const noteB of notesB) {
                const valB = semitoneValue(noteB);
                const dist = Math.abs(valA - valB) % 12; // mod 12 for pitch classes
            if (dist < minDist) {
                minDist = dist;
            }
        }
        sum += minDist;
    }

    return sum;
}

function semitoneValue(noteName: string): number {
    // In production, you might use `Note.midi(noteName)` or something similar, 
    // then mod 12. We'll do a naive approach here:
    const midi = Note.midi(noteName);
    return midi !== null ? midi % 12 : 0;
}

/**
 * Example extension so we can store an array of note strings (or something similar).
 * In real usage, you might store intervals only, or rely on chord names. 
 */
export interface ChordTypeExtended {
    name: string;
    aliases: string[];
    intervals: string[];
    // Possibly store or generate actual notes for voice-leading
    _dummyNotes?: string[];
}
