'use strict';

import { BaseInstrumentModel, InstrumentType } from '../InstrumentModel';
import { instrumentSustains } from '../Sustain';

const withSound = (samplerDeviceId : string, instrumentType = InstrumentType.INSTRUMENT) : BaseInstrumentModel => ({
    instrumentId: samplerDeviceId, instrumentShortName: samplerDeviceId, instrumentType,
    uiData: { samplerDeviceOptions: { samplerDeviceId, volumePercentage: 50 } },
});

test("organs, strings, voices, winds and synth pads sustain; struck and plucked sounds do not", () => {
    for (const sound of ["church_organ", "violin", "choir_aahs", "trumpet", "alto_sax", "flute", "pad_2_warm", "lead_6_voice"]) {
        expect(instrumentSustains(withSound(sound))).toBe(true);
    }
    for (const sound of ["acoustic_grand_piano", "electric_piano_1", "electric_guitar_clean", "electric_bass_finger", "orchestral_harp", "marimba", "timpani"]) {
        expect(instrumentSustains(withSound(sound))).toBe(false);
    }
});

test("a drum kit and an unknown sound do not", () => {
    expect(instrumentSustains(withSound("pad_2_warm", InstrumentType.DRUM_KIT))).toBe(false);
    expect(instrumentSustains(withSound("something_new"))).toBe(false);
    expect(instrumentSustains({ ...withSound(""), uiData: { samplerDeviceOptions: { volumePercentage: 50 } } })).toBe(false);
});
