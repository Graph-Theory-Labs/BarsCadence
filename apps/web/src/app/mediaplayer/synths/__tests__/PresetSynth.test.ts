import type { ScheduledNote } from '../../ScheduledNotes';
import { PresetSynth } from '../PresetSynth';
import { SynthPreset } from '../SynthPresets';
import { FakePolySynth, fakeTone } from './FakeTone';

/** A plain polyphonic preset whose notes ring 0.2 s after they end. */
const PRESET : SynthPreset = { id: 'test_pad', voice: { kind: 'synth', options: { envelope: { release: 0.2 } } } };

/** A preset synth on a fake Tone whose context has this lookahead and tick, and the pool it plays from. */
function presetSynth(options : { lookAhead? : number; updateInterval? : number; privatePool? : boolean } = {}) {
    const { tone } = fakeTone(options);
    const output = new tone.Gain(1);
    const synth = new PresetSynth(tone, output, output, 'pad', PRESET);
    synth.create();
    const pool = (synth as unknown as { poly : FakePolySynth }).poly;
    return { synth, pool };
}

/** Half-second notes at these times. */
function notesAt(...times : number[]) : ScheduledNote[] {
    return times.map((time) => ({ name: 'C4', time, duration: 0.5, velocity: 0.7 }));
}

describe('preparing a preset synth\'s voices', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('a note holds its voice from a lookahead before it until a tick after its release', () => {
        const { synth, pool } = presetSynth({ lookAhead: 0.25, updateInterval: 0.05 });

        // The first note rings until 0.7 s; Tone frees its voice up to a tick after that, and takes the second
        // note's voice a lookahead and up to a tick before 0.97 s. Both are held at once, so the pool is two
        // voices and the spare ones.
        synth.prepareVoices(notesAt(0, 0.97));

        expect(pool._voices?.length).toBe(4);
        expect(pool._availableVoices?.length).toBe(4);
    });

    test('the lead is read from the context, so a shorter lookahead needs fewer voices', () => {
        const { synth, pool } = presetSynth({ lookAhead: 0.1, updateInterval: 0.05 });

        synth.prepareVoices(notesAt(0, 0.97));

        expect(pool._voices?.length).toBe(3);
    });

    test('a Tone that keeps its pool differently is warned about once, not once an instrument', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        const first = presetSynth({ privatePool: false });
        const second = presetSynth({ privatePool: false });
        first.synth.prepareVoices(notesAt(0, 1));
        second.synth.prepareVoices(notesAt(0, 1));

        // Once for the pool it cannot keep, once for the voices it cannot build ahead.
        expect(warn).toHaveBeenCalledTimes(2);
        expect(warn.mock.calls.map(([message]) => message).join('\n')).toMatch(/dropped and built again[\s\S]*built while songs play/);
    });
});
