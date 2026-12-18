'use strict';

import type * as Tone from 'tone';
import { VirtualDeviceOptions } from '@barscadence/barsdatamodels';
import { DecibelUtils } from '../../utils/DecibelUtils';
import { BaseSynth, LocalSynth } from './BaseSynth';
import { DrumSynth } from './DrumSynth';
import { PresetSynth } from './PresetSynth';
import { DRUM_KIT_SOUNDS, presetForDevice } from './SynthPresets';

/**
 * The synth an instrument plays on, built and set to its volume, connected
 * into a bus. The player and the audio export both build instruments here,
 * so an exported file sounds like playback. A kit plays on the drum synth
 * and an instrument on the preset for its name. Null when the device names
 * nothing.
 */
export function createLocalSynth(toneModule : typeof import('tone'), input : Tone.ToneAudioNode, reverb : Tone.ToneAudioNode,
    instrumentId : string, deviceOptions : VirtualDeviceOptions) : LocalSynth | null {
    let localSynth : BaseSynth<Tone.ToneAudioNode>;
    const samplerDeviceId = deviceOptions.samplerDeviceId;
    if (samplerDeviceId && samplerDeviceId.length > 0) {
        if (DRUM_KIT_SOUNDS.some((sound) => sound.value === samplerDeviceId)) {
            localSynth = new DrumSynth(toneModule, input as Tone.Volume, reverb, instrumentId);
        } else {
            localSynth = new PresetSynth(toneModule, input as Tone.Volume, reverb, instrumentId, presetForDevice(samplerDeviceId));
        }
    } else if (deviceOptions.synthDeviceId && deviceOptions.synthDeviceId.length > 0) {
        localSynth = new PresetSynth(toneModule, input as Tone.Volume, reverb, instrumentId, presetForDevice(deviceOptions.synthDeviceId));
    } else {
        return null;
    }

    localSynth.create();
    localSynth.setVolume(DecibelUtils.logScalePercentageToDecibel(deviceOptions.volumePercentage));
    return localSynth;
}
