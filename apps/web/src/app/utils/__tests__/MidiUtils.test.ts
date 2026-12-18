import { MidiUtils } from '../MidiUtils';

// the note-name helpers do not touch the player, which needs a browser to load
jest.mock('../../mediaplayer/BarsMediaPlayer', () => ({}));

describe('MidiUtils', () => {
    test('names a note number with sharps and its octave', () => {
        expect(MidiUtils.getNoteName(0)).toBe('C-1');
        expect(MidiUtils.getNoteName(60)).toBe('C4');
        expect(MidiUtils.getNoteName(61)).toBe('C#4');
        expect(MidiUtils.getNoteName(127)).toBe('G9');
    });

    test('reads a note name back to its number, sharp or flat', () => {
        expect(MidiUtils.getMidiNoteNumber('C-1')).toBe(0);
        expect(MidiUtils.getMidiNoteNumber('C#4')).toBe(61);
        expect(MidiUtils.getMidiNoteNumber('Db4')).toBe(61);
        expect(MidiUtils.getMidiNoteNumber('Bb3')).toBe(58);
    });

    test('every note number survives the round trip', () => {
        for (let n = 0; n <= 127; n++) {
            expect(MidiUtils.getMidiNoteNumber(MidiUtils.getNoteName(n))).toBe(n);
        }
    });

    test('a half-typed or empty name is NaN, which the range slider ignores', () => {
        expect(MidiUtils.getMidiNoteNumber('')).toBeNaN();
        expect(MidiUtils.getMidiNoteNumber('C#')).toBeNaN();
        expect(MidiUtils.getMidiNoteNumber('H4')).toBeNaN();
    });
});
