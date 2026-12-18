'use strict';

import { BaseDuration, ChordModel, InstrumentModel, NoteComparator, Pitch } from '@barscadence/barsdatamodels';
import { Chord, ChordType } from '@tonaljs/tonal';
import { Note as NoteUtils } from '@tonaljs/tonal';
import * as MidiWriter from 'midi-writer-js';

export class ProgressionMidiUtils {

    private constructor() {

    }

    public static appendOctave(notes : string[], startingOctave : number) {
        let currentOctave = startingOctave;
        let previousNoteValue = 0; // Assuming 'C' as the initial previous note for comparison.
      
        const octaves : number[] = [];
        let countGreaterThanStartingOctave = 0;
        for (let i = 0; i < notes.length; i++) {
            // Check if current note is 'C' and previous note is 'B' to increment the octave
            const noteValue = NoteComparator.getNoteValue(notes[i]);
            if (noteValue < previousNoteValue) {
                currentOctave++;
            }

            if (currentOctave > startingOctave) {
                countGreaterThanStartingOctave++;
            }
    
            octaves.push(currentOctave);
            previousNoteValue = noteValue;
        }

        if (countGreaterThanStartingOctave / notes.length > 0.5) {
            for (let i = 0; i < octaves.length; i++) {
                octaves[i]--;
            }
        }

        return notes.map((note, index) => {
            return note + octaves[index];
        });
    }

    public static getChordAsLocalMidiFile(instrumentModel : InstrumentModel, chords : ChordModel[],
        durations : BaseDuration[] | BaseDuration[][]) : Uint8Array {
        const track = new MidiWriter.default.Track();

        const lowestNote = NoteUtils.get(instrumentModel.gamutDefinition.lowerBound);
        const highestNote = NoteUtils.get(instrumentModel.gamutDefinition.upperBound);
        const lowestOctave = lowestNote.oct as number;
        const highestOctave = highestNote.oct as number;

        let targetOctave = 4;
        if (!isNaN(lowestOctave) && !isNaN(highestOctave)) {
            targetOctave = Math.ceil((lowestOctave + highestOctave) / 2);
        }

        for (let i = 0; i < chords.length; i++) {
            const fetchedChord = Chord.getChord(chords[i].chordType, chords[i].tonicNote, '');

            if (fetchedChord.empty) {
                throw new Error(`Could not find chord ${chords[i].tonicNote} ${chords[i].chordType}`);
            }

            const chordNotes : Pitch[] = ProgressionMidiUtils.appendOctave(fetchedChord.notes, targetOctave) as any[];
            const event = new MidiWriter.default.NoteEvent({
                pitch: chordNotes,
                duration: durations[i],
            });

            track.addEvent(event);
            track.addTrackName(instrumentModel.instrumentId);
        }

        const midiWriter = new MidiWriter.default.Writer(track);
        const file = midiWriter.buildFile();
        return file;
    }

}