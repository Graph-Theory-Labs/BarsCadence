import { Midi } from '@tonejs/midi';
import { brightnessForTrack, expressionAt, expressionForTrack, pitchBendForTrack } from '../ScheduledNotes';
import { BaseSynth } from '../synths/BaseSynth';
import { SYNTH_PRESETS, VELOCITY_TONE } from '../synths/SynthPresets';

describe('expression curves', () => {
    /** A file at 120 bpm, so a quarter note is half a second, with a pad that swells and a piano with no curve. */
    function file() : Midi {
        const midi = new Midi();
        midi.header.setTempo(120);
        const pad = midi.addTrack();
        pad.name = 'pad';
        pad.addNote({ midi: 60, ticks: 0, durationTicks: midi.header.ppq * 8, velocity: 0.7 });
        pad.addCC({ number: 11, value: 1, ticks: 0 });
        pad.addCC({ number: 11, value: 0.5, ticks: midi.header.ppq * 2 });
        pad.addCC({ number: 11, value: 0.75, ticks: midi.header.ppq * 4 });
        pad.addCC({ number: 74, value: 0.4, ticks: 0 });
        pad.addCC({ number: 74, value: 1, ticks: midi.header.ppq * 4 });
        const piano = midi.addTrack();
        piano.name = 'piano';
        piano.addNote({ midi: 64, ticks: 0, durationTicks: midi.header.ppq, velocity: 0.7 });
        return new Midi(midi.toArray());
    }

    test('a track reads its Expression moves in seconds, in order', () => {
        const [pad, piano] = file().tracks;
        const curve = expressionForTrack(pad);
        expect(curve.map((point) => point.time)).toEqual([0, 1, 2]);
        // A file stores 0 to 127, so a value comes back within a step of what was written.
        [1, 0.5, 0.75].forEach((value, i) => expect(Math.abs(curve[i].value - value)).toBeLessThanOrEqual(1 / 127));
        expect(expressionForTrack(piano)).toEqual([]);
    });

    test('a synth track reads its brightness moves, and a track without them has none', () => {
        const [pad, piano] = file().tracks;
        const curve = brightnessForTrack(pad);
        expect(curve.map((point) => point.time)).toEqual([0, 2]);
        expect(Math.abs(curve[0].value - 0.4)).toBeLessThanOrEqual(1 / 127);
        expect(curve[1].value).toBe(1);
        expect(brightnessForTrack(piano)).toEqual([]);
        // Expression and brightness are read apart from each other.
        expect(expressionForTrack(pad).length).toBe(3);
    });

    test('the value at a moment is the last point at or before it, full before any', () => {
        const curve = expressionForTrack(file().tracks[0]);
        expect(expressionAt(curve, 0.5)).toBe(1);
        expect(expressionAt(curve, 1)).toBeCloseTo(0.5, 2);
        expect(expressionAt(curve, 1.9)).toBeCloseTo(0.5, 2);
        expect(expressionAt(curve, 30)).toBeCloseTo(0.75, 2);
        expect(expressionAt([], 3)).toBe(1);
    });
});

describe('pitch bend', () => {
    /** A lead scooping up a semitone into a note and back, written as the engine writes it: raw 14-bit values. */
    function file() : Midi {
        const midi = new Midi();
        midi.header.setTempo(120);
        const lead = midi.addTrack();
        lead.addNote({ midi: 67, ticks: 0, durationTicks: midi.header.ppq * 2, velocity: 0.7 });
        lead.addPitchBend({ ticks: 0, value: -4096 });
        lead.addPitchBend({ ticks: midi.header.ppq / 2, value: 0 });
        lead.addPitchBend({ ticks: midi.header.ppq, value: 1024 });
        const piano = midi.addTrack();
        piano.addNote({ midi: 60, ticks: 0, durationTicks: midi.header.ppq, velocity: 0.7 });
        return new Midi(midi.toArray());
    }

    test('a track reads its bends in semitones over the two-semitone range, in seconds', () => {
        const [lead, piano] = file().tracks;
        const curve = pitchBendForTrack(lead);
        expect(curve.map((point) => point.time)).toEqual([0, 0.25, 0.5]);
        expect(curve.map((point) => point.value)).toEqual([-1, 0, 0.25]);
        expect(pitchBendForTrack(piano)).toEqual([]);
    });

    test('before any bend a track is at pitch', () => {
        const curve = pitchBendForTrack(file().tracks[0]);
        expect(expressionAt([], 3, 0)).toBe(0);
        expect(expressionAt(curve, 0.3, 0)).toBe(0);
        expect(expressionAt(curve, 0.1, 0)).toBe(-1);
    });
});

describe('velocity', () => {
    test('loudness follows its square, unchanged at 0.8, so the range in decibels doubles', () => {
        expect(BaseSynth.playedLevel(0.8)).toBeCloseTo(0.8, 10);
        const db = (level : number) => 20 * Math.log10(level);
        // A note at 0.4 was 6 dB under one at 0.8; now it is 12.
        expect(db(BaseSynth.playedLevel(0.8)) - db(BaseSynth.playedLevel(0.4))).toBeCloseTo(12.04, 1);
        expect(BaseSynth.playedLevel(1)).toBeCloseTo(1.25, 10);
    });

    test('the tone of struck, plucked, bowed and blown presets follows it; organs and the harpsichord do not', () => {
        for (const id of Object.keys(VELOCITY_TONE)) {
            expect(SYNTH_PRESETS[id]).toBeDefined();
            expect(SYNTH_PRESETS[id].velocityFilter).toBeUndefined();
        }
        for (const id of ['strings', 'flute', 'guitar_clean', 'harp', 'marimba']) {
            expect(VELOCITY_TONE[id]).toBeDefined();
        }
        for (const id of ['organ', 'rock_organ', 'church_organ', 'harpsichord']) {
            expect(VELOCITY_TONE[id]).toBeUndefined();
            expect(SYNTH_PRESETS[id].velocityFilter).toBeUndefined();
        }
    });
});
