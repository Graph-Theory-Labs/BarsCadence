import type { ScheduledNote } from '../../ScheduledNotes';
import { PresetSynth } from '../PresetSynth';
import { recordingsOf, ringSeconds, TAKES } from '../PluckedStrings';
import { SynthPreset } from '../SynthPresets';
import { fakeTone } from './FakeTone';

/**
 * A plucked preset of its own. Recordings are kept for the page by preset,
 * so each test plucks a preset no other test has, and starts with none.
 */
let presets = 0;
function pluckPreset() : SynthPreset {
    presets++;
    return { id: `test_pluck_${presets}`, voice: { kind: 'pluck', options: { attackNoise: 1, dampening: 3000, resonance: 0.95 } } };
}

/** A plucked part on a fake Tone, built and forgotten, so `built` holds only what comes after. */
function pluckedPart(preset : SynthPreset, sampleRate : number = 48000) {
    const fake = fakeTone({ sampleRate });
    const output = new fake.tone.Gain(1);
    const synth = new PresetSynth(fake.tone, output, output, 'guitar', preset);
    synth.create();
    fake.built.length = 0;
    return { synth, ...fake };
}

/** A note of this pitch, a quarter second long. */
function note(name : string, time : number) : ScheduledNote {
    return { name, time, duration: 0.25, velocity: 0.8 };
}

describe('recording plucked strings', () => {
    test('a string rings until it has died away by 60 dB: a fixed number of periods, longer for a low string', () => {
        // 0.975 of the sound is left after each period, so 60 dB takes 273 periods: 3.3 s at a low E, 0.8 s two octaves up.
        expect(ringSeconds(82.41, 0.975)).toBeCloseTo(3.31, 2);
        expect(ringSeconds(329.63, 0.975)).toBeCloseTo(0.83, 2);
        // A string that would ring for ever is cut off.
        expect(ringSeconds(30, 0.999)).toBe(8);
    });

    test('building a plucked part plays no string of its own', () => {
        const { built } = fakeTone();
        const fake = fakeTone();
        const output = new fake.tone.Gain(1);
        new PresetSynth(fake.tone, output, output, 'guitar', pluckPreset()).create();

        expect(fake.built).not.toContain('PluckSynth');
        expect(built).toEqual([]);
    });

    test('preparing a part records every pitch it plucks, a few takes of each, in one offline render', async () => {
        const preset = pluckPreset();
        const { synth, built, strings } = pluckedPart(preset);

        await synth.prepareVoices([note('C4', 0), note('E4', 0.5), note('C4', 1)]);

        expect(built).toEqual(['OfflineContext', 'PluckSynth']);
        expect(strings[0].plucks.map((pluck) => Math.round(pluck.frequency))).toEqual([...Array(TAKES).fill(262), ...Array(TAKES).fill(330)]);
        expect(recordingsOf(preset.id, 48000, 60)).toHaveLength(TAKES);
        expect(recordingsOf(preset.id, 48000, 64)).toHaveLength(TAKES);
        // Each recording runs until its string has died away, at the rate it will be played at, and in stereo:
        // Tone's noise plucks the left and right of its string differently.
        const recording = recordingsOf(preset.id, 48000, 60)![0];
        expect(recording.length).toBe(Math.round(ringSeconds(261.63, 0.95) * 48000));
        expect(recording.sampleRate).toBe(48000);
        expect(recording.numberOfChannels).toBe(2);
    });

    test('another part on the same preset, or the same song again, records nothing new', async () => {
        const preset = pluckPreset();
        const first = pluckedPart(preset);
        const second = pluckedPart(preset);

        await Promise.all([first.synth.prepareVoices([note('C4', 0)]), second.synth.prepareVoices([note('C4', 0)])]);
        await first.synth.prepareVoices([note('C4', 0)]);

        expect([...first.built, ...second.built].filter((name) => name === 'OfflineContext')).toHaveLength(1);
    });

    test('recordings are kept by sample rate, so a WAV export at its own rate records its own', async () => {
        const preset = pluckPreset();
        await pluckedPart(preset, 48000).synth.prepareVoices([note('A3', 0)]);
        const exported = pluckedPart(preset, 44100);
        await exported.synth.prepareVoices([note('A3', 0)]);

        expect(exported.built).toContain('OfflineContext');
        expect(recordingsOf(preset.id, 44100, 57)![0].sampleRate).toBe(44100);
    });
});

describe('playing plucked strings', () => {
    test('a note plays a recording of its string at its level, whatever its length', async () => {
        const { synth, sources } = pluckedPart(pluckPreset());
        await synth.prepareVoices([note('G3', 0)]);

        synth.triggerAttackRelease('G3', 0.1, 11, 0.8);

        expect(sources).toHaveLength(1);
        expect(sources[0].started).toEqual({ time: 11, offset: 0, duration: undefined, gain: PresetSynth.playedLevel(0.8) });
        expect(sources[0].stoppedAt).toBeUndefined();
    });

    test('the takes of a pitch play in turn', async () => {
        const preset = pluckPreset();
        const { synth, sources } = pluckedPart(preset);
        await synth.prepareVoices([note('G3', 0)]);

        for (let pluck = 0; pluck < TAKES + 1; pluck++) {
            synth.triggerAttackRelease('G3', 0.1, 11 + pluck, 0.8);
        }

        const takes = recordingsOf(preset.id, 48000, 55)!;
        const played = sources.map((source) => (source.options as { url : unknown }).url);
        expect(played).toEqual([...takes, takes[0]]);
    });

    test('eight notes ring at once: the ninth damps the first as it is plucked', async () => {
        const { synth, sources } = pluckedPart(pluckPreset());
        await synth.prepareVoices([note('C4', 0)]);

        for (let pluck = 0; pluck < 9; pluck++) {
            synth.triggerAttackRelease('C4', 0.1, 11 + pluck * 0.1, 0.8);
        }

        expect(sources[0].stoppedAt).toBeCloseTo(11.8);
        expect(sources.slice(1).every((source) => source.stoppedAt === undefined)).toBe(true);
    });

    test('a stop damps every string still ringing, and those dispatched to be plucked after it, under the kill gain', async () => {
        const { synth, sources, clock } = pluckedPart(pluckPreset());
        await synth.prepareVoices([note('C4', 0)]);
        clock.currentTime = 10;
        synth.triggerAttackRelease('C4', 0.1, 9.5, 0.8);
        synth.triggerAttackRelease('C4', 0.1, 10.2, 0.8);

        synth.stopAll();

        // One already ringing is damped now; one due a moment from now is damped where it would start.
        expect(sources.map((source) => source.stoppedAt)).toEqual([10, 10.2]);
    });

    test('a pitch the song did not have when it was loaded is recorded for next time, not played', async () => {
        const preset = pluckPreset();
        const { synth, sources, built } = pluckedPart(preset);
        await synth.prepareVoices([note('C4', 0)]);
        built.length = 0;

        synth.triggerAttackRelease('D4', 0.1, 11, 0.8);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(sources).toHaveLength(0);
        expect(built).toContain('OfflineContext');
        expect(recordingsOf(preset.id, 48000, 62)).toHaveLength(TAKES);
    });
});
