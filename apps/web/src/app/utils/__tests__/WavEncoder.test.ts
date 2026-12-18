import { encodeWav, NORMALIZED_PEAK, PcmSource, peakOf } from '../WavEncoder';

const audio = (channels : number[][], sampleRate = 44100) : PcmSource => ({
    numberOfChannels: channels.length,
    sampleRate,
    length: channels[0].length,
    getChannelData: (channel) => Float32Array.from(channels[channel]),
});

describe('encodeWav', () => {
    test('writes a 16-bit PCM header for the channels and rate', () => {
        const bytes = encodeWav(audio([[0, 0, 0], [0, 0, 0]], 48000));
        const view = new DataView(bytes.buffer);
        const text = (offset : number, length : number) => String.fromCharCode(...Array.from(bytes.slice(offset, offset + length)));
        expect(text(0, 4)).toBe('RIFF');
        expect(text(8, 4)).toBe('WAVE');
        expect(view.getUint16(20, true)).toBe(1);
        expect(view.getUint16(22, true)).toBe(2);
        expect(view.getUint32(24, true)).toBe(48000);
        expect(view.getUint16(34, true)).toBe(16);
        expect(view.getUint32(40, true)).toBe(3 * 2 * 2);
        expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    });

    test('interleaves the channels and scales samples, clipping past full scale', () => {
        const bytes = encodeWav(audio([[1, -1, 2], [0.5, 0, -3]]));
        const view = new DataView(bytes.buffer);
        const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));
        expect(samples).toEqual([32767, 16383, -32768, 0, 32767, -32768]);
    });

    const samplesOf = (bytes : Uint8Array) =>
        Array.from({ length: (bytes.length - 44) / 2 }, (_, i) => new DataView(bytes.buffer).getInt16(44 + i * 2, true));

    test('the loudest sample on any channel is the peak', () => {
        expect(peakOf(audio([[0.1, -0.2], [0.05, 0.15]]))).toBeCloseTo(0.2);
    });

    test('normalizing brings a quiet file up so its peak sits at the level asked for', () => {
        const samples = samplesOf(encodeWav(audio([[0.05, -0.1], [0.025, 0]]), { normalizeTo: 0.5 }));
        expect(samples).toEqual([
            Math.trunc(0.25 * 0x7fff), Math.trunc(0.125 * 0x7fff),
            Math.trunc(-0.5 * 0x8000), 0,
        ]);
    });

    test('normalizing brings a loud file down, so nothing clips', () => {
        const samples = samplesOf(encodeWav(audio([[2, -1]]), { normalizeTo: NORMALIZED_PEAK }));
        expect(samples[0]).toBe(Math.trunc(NORMALIZED_PEAK * 0x7fff));
        expect(samples[1]).toBe(Math.trunc(-NORMALIZED_PEAK / 2 * 0x8000));
    });

    test('silence stays silent when normalized', () => {
        expect(samplesOf(encodeWav(audio([[0, 0]]), { normalizeTo: NORMALIZED_PEAK }))).toEqual([0, 0]);
    });

    test('without normalizing the samples are written as they are', () => {
        expect(samplesOf(encodeWav(audio([[0.5]])))).toEqual([Math.trunc(0.5 * 0x7fff)]);
    });
});
