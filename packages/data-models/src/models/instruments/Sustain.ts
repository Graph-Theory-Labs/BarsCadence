'use strict';

import { BaseInstrumentModel, InstrumentType } from './InstrumentModel';

/**
 * The sounds, by their General MIDI names, that hold a note at the level it
 * is played for as long as it is held, and so can swell or fade within one:
 * organs, bowed strings, voices, brass, reeds, pipes, accordions and the
 * synth leads, pads, strings and brass. Everything else is struck or
 * plucked and decays from the moment it sounds: pianos and keys, guitars,
 * basses, harps, mallets, plucked folk instruments and percussion.
 */
const SUSTAINING_SOUNDS : ReadonlySet<string> = new Set([
    // Organs and accordions
    "drawbar_organ", "percussive_organ", "rock_organ", "church_organ", "reed_organ", "accordion", "harmonica", "tango_accordion",
    // Bowed strings and ensembles
    "violin", "viola", "cello", "synth_strings_1", "synth_strings_2",
    // Voices
    "choir_aahs", "voice_oohs", "synth_choir",
    // Brass
    "trumpet", "trombone", "tuba", "french_horn", "brass_section", "synth_brass_1", "synth_brass_2",
    // Reeds
    "soprano_sax", "alto_sax", "oboe", "english_horn", "bassoon", "bagpipe", "shanai",
    // Pipes
    "piccolo", "flute", "recorder", "pan_flute", "blown_bottle", "shakuhachi", "ocarina",
    // Synth leads and pads
    "lead_1_square", "lead_2_sawtooth", "lead_3_calliope", "lead_4_chiff", "lead_5_charang", "lead_6_voice", "lead_7_fifths",
    "lead_8_bass__lead",
    "pad_1_new_age", "pad_2_warm", "pad_3_polysynth", "pad_4_choir", "pad_5_bowed", "pad_6_metallic", "pad_7_halo", "pad_8_sweep",
]);

/**
 * The sounds made by a filter and an oscillator rather than by a body and
 * air: the synth leads, pads, effects, and the synth bass, strings, brass
 * and choir. Opening and closing their filter is how an electronic track
 * moves, and it is what MIDI's brightness (CC 74) asks for. An acoustic
 * instrument's sound has no such control, so it is left alone.
 */
const SYNTH_SOUNDS : ReadonlySet<string> = new Set([
    "lead_1_square", "lead_2_sawtooth", "lead_3_calliope", "lead_4_chiff", "lead_5_charang", "lead_6_voice", "lead_7_fifths",
    "lead_8_bass__lead",
    "pad_1_new_age", "pad_2_warm", "pad_3_polysynth", "pad_4_choir", "pad_5_bowed", "pad_6_metallic", "pad_7_halo", "pad_8_sweep",
    "synth_bass_1", "synth_bass_2", "synth_strings_1", "synth_strings_2", "synth_brass_1", "synth_brass_2", "synth_choir",
    "fx_8_scifi",
]);

/** The sound an instrument plays on, whatever it was set through. */
function soundOf(instrument : BaseInstrumentModel) : string | undefined {
    const options = instrument.uiData?.samplerDeviceOptions;
    return options?.samplerDeviceId || options?.synthDeviceId;
}

/** Whether an instrument's sound is a synth's, and so has a filter to open and close. */
export function instrumentIsSynth(instrument : BaseInstrumentModel) : boolean {
    if (instrument.instrumentType === InstrumentType.DRUM_KIT) {
        return false;
    }
    const sound = soundOf(instrument);
    return sound !== undefined && SYNTH_SOUNDS.has(sound);
}

/** Whether an instrument's sound can swell or fade within a held note. A drum kit and an unknown sound cannot. */
export function instrumentSustains(instrument : BaseInstrumentModel) : boolean {
    if (instrument.instrumentType === InstrumentType.DRUM_KIT) {
        return false;
    }
    const sound = soundOf(instrument);
    return sound !== undefined && SUSTAINING_SOUNDS.has(sound);
}
