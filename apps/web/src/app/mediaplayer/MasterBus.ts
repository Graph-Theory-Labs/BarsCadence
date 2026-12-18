'use strict';

import type * as Tone from 'tone';

/**
 * Where every instrument ends up. Instruments and the shared reverb sum into
 * `input`; the sum runs through the mix processing, then the player volume,
 * then the speakers. The volume sits last so turning the player down does
 * not change how hard the compressor works.
 */
export interface MasterBus {
    /** What instruments connect to. */
    input : Tone.Gain;
    /** The shared reverb; instruments send into it and it returns into `input`. */
    reverb : Tone.Reverb;
    /** The player volume, last before the speakers. */
    volume : Tone.Volume;
    dispose() : void;
}

export function createMasterBus(Tone : typeof import('tone')) : MasterBus {
    const input = new Tone.Gain(1);
    const reverb = new Tone.Reverb({ decay: 2.8, preDelay: 0.02, wet: 1 });
    const volume = new Tone.Volume(0).toDestination();
    reverb.connect(input);

    const nodes : Tone.ToneAudioNode[] = [
        // Rumble below the lowest bass note only eats compressor headroom.
        new Tone.Filter({ type: 'highpass', frequency: 28, rolloff: -12 }),
        // Glue: slow enough to let attacks through, gentle enough not to pump.
        new Tone.Compressor({ threshold: -16, ratio: 2, knee: 12, attack: 0.025, release: 0.25 }),
        // A little soft clipping for the low-order harmonics a console or tape adds.
        // Oversampled, or the clipping aliases into exactly the digital fizz this is meant to hide.
        new Tone.Distortion({ distortion: 0.08, oversample: '4x', wet: 0.25 }),
        // Raw oscillators carry more top end than recorded instruments; shave it.
        new Tone.EQ3({ low: 0.5, mid: 0, high: -2, lowFrequency: 180, highFrequency: 6000 }),
        new Tone.Limiter(-1)
    ];
    input.chain(...nodes, volume);

    return {
        input, reverb, volume,
        dispose: () => [input, reverb, ...nodes, volume].forEach((node) => node.dispose())
    };
}
