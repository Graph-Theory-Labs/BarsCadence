import { INSTRUMENT_SOUNDS, presetForDevice, SYNTH_PRESETS } from '../SynthPresets';

const SOUND_IDS = INSTRUMENT_SOUNDS.map((sound) => sound.value);

describe('SynthPresets', () => {
    test('every preset is keyed by its own id', () => {
        for (const [key, preset] of Object.entries(SYNTH_PRESETS)) {
            expect(preset.id).toBe(key);
        }
    });

    test('every instrument sound has a preset of its own, not the basic fallback', () => {
        const fallbacks = SOUND_IDS.filter((id) => presetForDevice(id).id === 'basic');
        expect(fallbacks).toEqual([]);
    });

    test('every instrument sound resolves to a preset that exists', () => {
        // A typo in the device map would resolve to undefined rather than throw.
        for (const id of SOUND_IDS) {
            expect(presetForDevice(id)).toBeDefined();
        }
    });

    test('ids stored by older compositions still resolve', () => {
        expect(presetForDevice('local:BasicSynth').id).toBe('basic');
        expect(presetForDevice('local:CelloSynth').id).toBe('strings_solo');
        expect(presetForDevice('local:KalimbaSynth').id).toBe('kalimba');
    });

    test('an unknown or missing device plays the basic preset', () => {
        expect(presetForDevice('no_such_instrument').id).toBe('basic');
        expect(presetForDevice(undefined).id).toBe('basic');
        expect(presetForDevice('').id).toBe('basic');
    });
});
