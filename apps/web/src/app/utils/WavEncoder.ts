'use strict';

/** The parts of an AudioBuffer the encoder reads, so it can be tested without an audio context. */
export interface PcmSource {
    numberOfChannels : number;
    sampleRate : number;
    length : number;
    getChannelData(channel : number) : Float32Array;
}

export interface WavOptions {
    /**
     * Scales the audio so its loudest sample sits at this level, full scale
     * being 1, up or down. Left out, the audio is written as it is.
     */
    normalizeTo? : number;
}

/** Full scale less a decibel: loud, with room for a player's resampling. */
export const NORMALIZED_PEAK = Math.pow(10, -1 / 20);

/** The loudest sample on any channel, full scale being 1. */
export function peakOf(audio : PcmSource) : number {
    let peak = 0;
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
        const data = audio.getChannelData(channel);
        for (let i = 0; i < audio.length; i++) {
            peak = Math.max(peak, Math.abs(data[i]));
        }
    }
    return peak;
}

/**
 * Audio as a .wav file: 16-bit PCM, channels interleaved, samples clipped
 * to the range a 16-bit sample can hold. Silence stays silent when asked to
 * normalize.
 */
export function encodeWav(audio : PcmSource, options : WavOptions = {}) : Uint8Array {
    const channels = audio.numberOfChannels;
    const peak = options.normalizeTo === undefined ? 0 : peakOf(audio);
    const gain = peak > 0 ? (options.normalizeTo as number) / peak : 1;
    const bytesPerSample = 2;
    const dataBytes = audio.length * channels * bytesPerSample;
    const bytes = new Uint8Array(44 + dataBytes);
    const view = new DataView(bytes.buffer);

    const text = (offset : number, value : string) => {
        for (let i = 0; i < value.length; i++) {
            view.setUint8(offset + i, value.charCodeAt(i));
        }
    };
    text(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, audio.sampleRate, true);
    view.setUint32(28, audio.sampleRate * channels * bytesPerSample, true);
    view.setUint16(32, channels * bytesPerSample, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, dataBytes, true);

    const data = Array.from({ length: channels }, (_, channel) => audio.getChannelData(channel));
    let offset = 44;
    for (let i = 0; i < audio.length; i++) {
        for (let channel = 0; channel < channels; channel++) {
            const sample = Math.max(-1, Math.min(1, data[channel][i] * gain));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
            offset += bytesPerSample;
        }
    }
    return bytes;
}
