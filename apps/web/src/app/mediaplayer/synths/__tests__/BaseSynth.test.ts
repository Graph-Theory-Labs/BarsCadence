import type * as Tone from 'tone';
import { BaseSynth } from '../BaseSynth';
import { FakeNode, FakeParam, fakeTone } from './FakeTone';

/** The least of an instrument: a source to cut, and nothing to release. */
class PlainSynth extends BaseSynth<Tone.Gain> {
    public createSourceNode() : Tone.Gain {
        return new this.toneModule.Gain(1);
    }

    public triggerAttackRelease() : void {
    }

    protected releaseVoices() : void {
    }

    public killGainParam() : FakeParam {
        return (this.killGain as unknown as FakeNode).gain;
    }

    public volumeParam() : FakeParam {
        return (this.volumeNode as unknown as FakeNode).volume;
    }
}

function plainSynth() {
    const { tone, clock } = fakeTone({ clock: { currentTime: 10 } });
    const output = new tone.Gain(1);
    const synth = new PlainSynth(tone, output, output, 'lead');
    synth.create();
    return { synth, clock };
}

describe('the kill gain', () => {
    test('a stop closes it at the audio clock, from where it is', () => {
        const { synth } = plainSynth();

        synth.stopAll();

        expect(synth.killGainParam().events).toEqual([
            { type: 'set', value: 1, time: 10 },
            { type: 'ramp', value: 0, time: expect.closeTo(10.01, 9) },
        ]);
    });

    test('arming opens it just as the transport restarts, not before', () => {
        const { synth } = plainSynth();
        synth.stopAll();

        // The transport restarts a lookahead from now; notes for where the song was play until then.
        synth.arm(10.25);

        const events = synth.killGainParam().events;
        expect(events.slice(2)).toEqual([
            { type: 'set', value: 0, time: expect.closeTo(10.23, 9) },
            { type: 'ramp', value: 1, time: 10.25 },
        ]);
    });

    test('arming never starts to open before a kill still closing has closed', () => {
        const { synth } = plainSynth();
        synth.stopAll();

        synth.arm(10.005);

        const events = synth.killGainParam().events;
        // The kill's own ramp to nothing is left alone, and the gain opens only after it.
        expect(events[1]).toEqual({ type: 'ramp', value: 0, time: expect.closeTo(10.01, 9) });
        expect(events[2].time).toBeGreaterThan(10.01);
        expect(events[3]).toEqual({ type: 'ramp', value: 1, time: expect.closeTo(10.04, 9) });
    });
});

describe('volume and mute', () => {
    test('a volume change takes effect at the audio clock, over a few milliseconds', () => {
        const { synth } = plainSynth();
        const param = synth.volumeParam();
        param.events = [];

        synth.setVolume(-6);

        expect(param.events).toEqual([
            { type: 'set', value: expect.any(Number), time: 10 },
            { type: 'ramp', value: -6, time: expect.closeTo(10.005, 9) },
        ]);
    });

    test('a mute takes effect at the audio clock, and is reported at once', () => {
        const { synth } = plainSynth();
        synth.setVolume(-6);

        synth.setMute(true);

        expect(synth.getMute()).toBe(true);
        expect(synth.volumeParam().events.slice(-1)).toEqual([{ type: 'ramp', value: -Infinity, time: expect.closeTo(10.005, 9) }]);
    });

    test('a muted instrument stays muted when its volume changes, and unmutes to the new volume', () => {
        const { synth, clock } = plainSynth();
        synth.setMute(true);
        const param = synth.volumeParam();
        const scheduled = param.events.length;

        synth.setVolume(-12);
        expect(param.events.length).toBe(scheduled);
        expect(synth.getMute()).toBe(true);

        clock.currentTime = 11;
        synth.setMute(false);
        expect(synth.getMute()).toBe(false);
        expect(param.events.slice(-1)).toEqual([{ type: 'ramp', value: -12, time: expect.closeTo(11.005, 9) }]);
    });
});
