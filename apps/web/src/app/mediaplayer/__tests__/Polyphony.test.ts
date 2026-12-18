import { peakPolyphony, ScheduledNote } from '../ScheduledNotes';

describe('peak polyphony', () => {
    /** A note at `time` lasting `duration`, in seconds; the pitch does not matter to the count. */
    function note(time : number, duration : number) : ScheduledNote {
        return { name: 'C4', time, duration, velocity: 0.7 };
    }

    test('a line playing one note at a time needs one voice', () => {
        expect(peakPolyphony([note(0, 0.5), note(0.5, 0.5), note(1, 0.5)])).toBe(1);
    });

    test('a chord needs a voice per note', () => {
        expect(peakPolyphony([note(0, 1), note(0, 1), note(0, 1)])).toBe(3);
    });

    test('the count is the widest moment, not the whole track', () => {
        // A held bass note under a three note chord, then the chord again on its own.
        expect(peakPolyphony([note(0, 4), note(1, 1), note(1, 1), note(1, 1), note(3, 1)])).toBe(4);
    });

    test('a note that ends as the next begins hands its voice on', () => {
        expect(peakPolyphony([note(0, 1), note(1, 1)])).toBe(1);
    });

    test('a release still ringing holds its voice', () => {
        // The same two notes, with a release that outlasts the first note by half a second.
        expect(peakPolyphony([note(0, 1), note(1, 1)], 0.5)).toBe(2);
    });

    test('a track with no notes needs no voices', () => {
        expect(peakPolyphony([])).toBe(0);
    });
});
