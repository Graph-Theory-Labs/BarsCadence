import type { ScheduledNote } from '../../ScheduledNotes';
import { DrumSynth } from '../DrumSynth';
import { fakeTone } from './FakeTone';

/** A kit on a fake Tone, with the nodes its own chain needs already built and forgotten. */
function drumKit() {
    const { tone, built } = fakeTone();
    const output = new tone.Gain(1);
    const kit = new DrumSynth(tone, output, output, 'drums');
    kit.create();
    built.length = 0;
    return { kit, built };
}

/** A hit on the drum a kit note name stands for (see DrumKitNotes). */
function hit(name : string, time : number) : ScheduledNote {
    return { name, time, duration: 0.1, velocity: 0.8 };
}

describe('the drum kit', () => {
    test('preparing a song builds the voice of every drum it hits, once each', () => {
        const { kit, built } = drumKit();

        // Kick, snare, the kick again, a crash on the downbeat of the next section, and a hat.
        kit.prepareVoices([hit('A1', 0), hit('B1', 0.5), hit('A1', 1), hit('E1', 2), hit('D1', 2.25)]);

        expect(built).toEqual([
            'MembraneSynth',
            'NoiseSynth', 'Filter', 'MembraneSynth',
            'MetalSynth',
            'NoiseSynth', 'Filter',
        ]);
    });

    test('a prepared kit builds nothing while the song plays', () => {
        const { kit, built } = drumKit();
        const song = [hit('A1', 0), hit('B1', 0.5), hit('E1', 2), hit('C1', 2.5), hit('D2', 3)];
        kit.prepareVoices(song);
        built.length = 0;

        for (const note of song) {
            kit.triggerAttackRelease(note.name, note.duration, note.time, note.velocity);
        }

        expect(built).toEqual([]);
    });
});
