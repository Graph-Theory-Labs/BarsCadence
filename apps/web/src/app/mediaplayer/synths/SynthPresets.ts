'use strict';

import type * as Tone from 'tone';

/** Tone's RecursivePartial is not exported from its index; this is the same shape. */
export type DeepPartial<T> = {
    [P in keyof T]? : T[P] extends Array<infer U> ? Array<DeepPartial<U>> : T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/** The Tone voice a preset is built on, with that voice's options. */
export type PresetVoice =
    | { kind : 'synth'; options : DeepPartial<Tone.SynthOptions> }
    | { kind : 'fm'; options : DeepPartial<Tone.FMSynthOptions> }
    | { kind : 'am'; options : DeepPartial<Tone.AMSynthOptions> }
    | { kind : 'mono'; options : DeepPartial<Tone.MonoSynthOptions> }
    | { kind : 'membrane'; options : DeepPartial<Tone.MembraneSynthOptions> }
    /** Karplus-Strong string. Not a Monophonic voice, so it runs in its own pool rather than a PolySynth. */
    | { kind : 'pluck'; options : Partial<Tone.PluckSynthOptions> };

/** One effect in a preset's chain, in order after the voice. */
export type EffectSpec =
    | { type : 'chorus'; frequency? : number; delayTime? : number; depth? : number; wet? : number }
    /** Oversample '4x' unless the aliasing is wanted: unoversampled clipping folds harmonics back as digital fizz. */
    | { type : 'distortion'; amount : number; wet? : number; oversample? : 'none' | '2x' | '4x' }
    | { type : 'vibrato'; frequency : number; depth : number }
    | { type : 'tremolo'; frequency : number; depth : number }
    | { type : 'phaser'; frequency : number; octaves : number; baseFrequency : number; wet? : number }
    | { type : 'lowpass'; frequency : number; Q? : number }
    | { type : 'highpass'; frequency : number; Q? : number }
    /** A resonant bump, for formants and instrument bodies. Gain in dB. */
    | { type : 'peak'; frequency : number; Q : number; gain : number }
    | { type : 'delay'; delayTime : number; feedback : number; wet : number };

export interface SynthPreset {
    id : string;
    voice : PresetVoice;
    /** Effects after the voice and kill gain, before the instrument volume. */
    effects? : EffectSpec[];
    /** Level sent to the shared reverb bus, 0..1. */
    reverbSend? : number;
    /**
     * A lowpass whose cutoff follows note velocity: cutoff = base * 2^(octaves * velocity).
     * Soft notes come out darker, hard notes brighter, which is most of what
     * makes a synth feel played rather than sequenced.
     */
    velocityFilter? : { base : number; octaves : number; Q? : number };
    /**
     * Each note plays up to this many cents sharp or flat, at random. Real
     * players and real strings are never exactly on pitch, and chords with
     * perfectly locked partials are much of what makes a synth sound like a
     * sound chip.
     */
    drift? : number;
    /** Level trim in dB so presets sit at a similar loudness. */
    trimDb? : number;
    maxPolyphony? : number;
    /**
     * One voice instead of a PolySynth. Overlapping notes glide into each
     * other over `glide` seconds without retriggering the envelope, which is
     * what makes a synth lead sound played rather than sequenced. Notes that
     * do not overlap attack cleanly with no glide.
     */
    mono? : { glide : number };
}

const ENV = (attack : number, decay : number, sustain : number, release : number) => ({ attack, decay, sustain, release });

/** A filter envelope: the cutoff sweeps up from `baseFrequency` by `octaves` and settles back. */
const FENV = (attack : number, decay : number, sustain : number, release : number, baseFrequency : number, octaves : number) =>
    ({ attack, decay, sustain, release, baseFrequency, octaves });

/**
 * Every preset, keyed by id. Instruments map onto these by General MIDI family below.
 *
 * Most pitched presets run on MonoSynth voices, even when they are polyphonic,
 * because a MonoSynth has its own filter with its own envelope for every note.
 * A note that starts bright and darkens as it decays is the main thing a real
 * instrument has that a plain oscillator does not. Square and narrow pulse
 * waves are kept to the presets that name them; elsewhere they read as a
 * sound chip.
 */
export const SYNTH_PRESETS : { [id : string] : SynthPreset } = {

    // ---- keyboards ----
    piano: {
        id: 'piano',
        voice: { kind: 'fm', options: {
            harmonicity: 2, modulationIndex: 6,
            oscillator: { type: 'sine' }, envelope: ENV(0.004, 1.6, 0.15, 0.7),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.002, 0.45, 0.05, 0.3)
        } },
        velocityFilter: { base: 500, octaves: 4 },
        drift: 2, reverbSend: 0.15, trimDb: -4
    },
    honkytonk: {
        id: 'honkytonk',
        voice: { kind: 'fm', options: {
            harmonicity: 2, modulationIndex: 7,
            oscillator: { type: 'sine' }, envelope: ENV(0.004, 1.4, 0.15, 0.6),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.002, 0.4, 0.05, 0.3)
        } },
        effects: [{ type: 'chorus', frequency: 2.5, delayTime: 3, depth: 0.6, wet: 0.5 }],
        velocityFilter: { base: 600, octaves: 4 },
        drift: 10, reverbSend: 0.15, trimDb: -4
    },
    epiano: {
        id: 'epiano',
        voice: { kind: 'fm', options: {
            harmonicity: 1, modulationIndex: 3,
            oscillator: { type: 'sine' }, envelope: ENV(0.004, 2.2, 0.1, 0.9),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.002, 0.35, 0.1, 0.4)
        } },
        effects: [{ type: 'tremolo', frequency: 4.5, depth: 0.25 }],
        velocityFilter: { base: 700, octaves: 3.5 },
        drift: 2, reverbSend: 0.2, trimDb: -2
    },
    epiano_chorus: {
        id: 'epiano_chorus',
        voice: { kind: 'fm', options: {
            harmonicity: 1, modulationIndex: 2.5,
            oscillator: { type: 'sine' }, envelope: ENV(0.004, 2.5, 0.15, 1),
            modulation: { type: 'triangle' }, modulationEnvelope: ENV(0.002, 0.5, 0.15, 0.4)
        } },
        effects: [{ type: 'chorus', frequency: 1.2, delayTime: 4, depth: 0.5, wet: 0.5 }],
        velocityFilter: { base: 800, octaves: 3 },
        drift: 2, reverbSend: 0.25, trimDb: -2
    },
    clav: {
        id: 'clav',
        // A bright saw with a fast resonant snap: the quack of a clavinet pickup.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.001, 0.5, 0.1, 0.08),
            filter: { type: 'lowpass', Q: 4, rolloff: -12 },
            filterEnvelope: FENV(0.001, 0.22, 0.15, 0.08, 450, 4)
        } },
        effects: [{ type: 'highpass', frequency: 180 }],
        velocityFilter: { base: 900, octaves: 3.5 },
        drift: 2, reverbSend: 0.1, trimDb: -4
    },
    harpsichord: {
        id: 'harpsichord',
        // Two slightly detuned choirs of strings, plucked bright and fading dark.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 6 }, envelope: ENV(0.001, 1.1, 0, 0.15),
            filter: { type: 'lowpass', Q: 1, rolloff: -12 },
            filterEnvelope: FENV(0.001, 0.7, 0.1, 0.15, 900, 3)
        } },
        effects: [{ type: 'highpass', frequency: 220 }],
        drift: 2, reverbSend: 0.25, trimDb: -3
    },

    // ---- organs and reeds ----
    organ: {
        id: 'organ',
        // Organs really are static tones; what they have is key click and a scanner chorus.
        // The filter envelope opens for a few milliseconds on every note to make the click.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 0.8, 0.6, 0, 0.4, 0, 0.2, 0.15] },
            envelope: ENV(0.004, 0.05, 1, 0.06),
            filter: { type: 'lowpass', Q: 0.7, rolloff: -12 },
            filterEnvelope: FENV(0.001, 0.03, 0.4, 0.06, 2500, 2)
        } },
        effects: [{ type: 'chorus', frequency: 6.5, delayTime: 2, depth: 0.25, wet: 0.35 }],
        drift: 1, reverbSend: 0.2, trimDb: -8
    },
    rock_organ: {
        id: 'rock_organ',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 1, 0.7, 0.5, 0.3, 0.2, 0.1, 0.1] },
            envelope: ENV(0.003, 0.05, 1, 0.05),
            filter: { type: 'lowpass', Q: 0.7, rolloff: -12 },
            filterEnvelope: FENV(0.001, 0.03, 0.45, 0.05, 3000, 2)
        } },
        effects: [
            { type: 'distortion', amount: 0.25, wet: 0.5, oversample: '4x' },
            { type: 'tremolo', frequency: 6.5, depth: 0.45 },
            { type: 'lowpass', frequency: 5000 }
        ],
        drift: 1, reverbSend: 0.15, trimDb: -6
    },
    church_organ: {
        id: 'church_organ',
        // Several ranks that are never quite in tune with each other.
        voice: { kind: 'synth', options: {
            oscillator: { type: 'custom', partials: [1, 0.6, 0.9, 0.3, 0.5, 0.2, 0.3, 0.1, 0.2] },
            envelope: ENV(0.06, 0.1, 1, 0.3)
        } },
        effects: [{ type: 'chorus', frequency: 0.3, delayTime: 6, depth: 0.3, wet: 0.35 }],
        drift: 3, reverbSend: 0.5, trimDb: -9
    },
    reed: {
        id: 'reed',
        // Accordion and harmonica reeds: two detuned reeds beating against each other, not vibrato.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 14 }, envelope: ENV(0.04, 0.1, 0.9, 0.1),
            filter: { type: 'lowpass', Q: 1, rolloff: -12 },
            filterEnvelope: FENV(0.03, 0.2, 0.7, 0.1, 700, 2)
        } },
        effects: [{ type: 'peak', frequency: 1400, Q: 2, gain: 4 }],
        drift: 2, reverbSend: 0.2, trimDb: -4
    },

    // ---- plucked strings ----
    nylon: {
        id: 'nylon',
        voice: { kind: 'pluck', options: { attackNoise: 1, dampening: 3200, resonance: 0.95 } },
        effects: [{ type: 'peak', frequency: 220, Q: 1.5, gain: 3 }],
        drift: 3, reverbSend: 0.2, trimDb: 3
    },
    steel: {
        id: 'steel',
        voice: { kind: 'pluck', options: { attackNoise: 1.3, dampening: 5200, resonance: 0.965 } },
        effects: [{ type: 'peak', frequency: 180, Q: 1.5, gain: 3 }],
        drift: 3, reverbSend: 0.2, trimDb: 2
    },
    twang: {
        id: 'twang',
        voice: { kind: 'pluck', options: { attackNoise: 2.5, dampening: 6500, resonance: 0.9 } },
        drift: 4, reverbSend: 0.15, trimDb: 3
    },
    harp: {
        id: 'harp',
        voice: { kind: 'pluck', options: { attackNoise: 0.6, dampening: 4000, resonance: 0.975 } },
        drift: 2, reverbSend: 0.4, trimDb: 4
    },
    guitar_clean: {
        id: 'guitar_clean',
        voice: { kind: 'pluck', options: { attackNoise: 0.8, dampening: 2600, resonance: 0.975 } },
        effects: [{ type: 'chorus', frequency: 1.5, delayTime: 3.5, depth: 0.3, wet: 0.3 }],
        drift: 3, reverbSend: 0.25, trimDb: 4
    },
    guitar_jazz: {
        id: 'guitar_jazz',
        voice: { kind: 'pluck', options: { attackNoise: 0.5, dampening: 1700, resonance: 0.97 } },
        drift: 2, reverbSend: 0.2, trimDb: 5
    },
    guitar_overdrive: {
        id: 'guitar_overdrive',
        // Pick attack shaped before the amp, then a cabinet: highpass and a lowpass around 3 kHz.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 10 }, envelope: ENV(0.003, 0.8, 0.5, 0.15),
            filter: { type: 'lowpass', Q: 1, rolloff: -12 },
            filterEnvelope: FENV(0.002, 0.3, 0.5, 0.15, 900, 2.5)
        } },
        effects: [
            { type: 'distortion', amount: 0.45, oversample: '4x' },
            { type: 'highpass', frequency: 90 },
            { type: 'peak', frequency: 1800, Q: 1.2, gain: 3 },
            { type: 'lowpass', frequency: 3200, Q: 0.7 }
        ],
        drift: 4, reverbSend: 0.15, trimDb: -13
    },
    guitar_distortion: {
        id: 'guitar_distortion',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 12 }, envelope: ENV(0.003, 1, 0.6, 0.15),
            filter: { type: 'lowpass', Q: 1, rolloff: -12 },
            filterEnvelope: FENV(0.002, 0.4, 0.6, 0.15, 1000, 2.5)
        } },
        effects: [
            { type: 'distortion', amount: 0.85, oversample: '4x' },
            { type: 'highpass', frequency: 90 },
            { type: 'peak', frequency: 1600, Q: 1.2, gain: 3 },
            { type: 'lowpass', frequency: 2800, Q: 0.8 }
        ],
        drift: 4, reverbSend: 0.12, trimDb: -15
    },

    // ---- basses ----
    bass_finger: {
        id: 'bass_finger',
        // A saw under a low filter is round like a finger on a string; a triangle is the NES bass channel.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.005, 0.6, 0.5, 0.2),
            filter: { type: 'lowpass', Q: 1, rolloff: -24 },
            filterEnvelope: FENV(0.004, 0.35, 0.2, 0.2, 90, 3)
        } },
        velocityFilter: { base: 350, octaves: 3 },
        drift: 2, reverbSend: 0.05, trimDb: 2
    },
    bass_pick: {
        id: 'bass_pick',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.003, 0.4, 0.5, 0.15),
            filter: { type: 'lowpass', Q: 2, rolloff: -24 },
            filterEnvelope: FENV(0.003, 0.3, 0.15, 0.2, 140, 3.5)
        } },
        velocityFilter: { base: 500, octaves: 3 },
        drift: 2, reverbSend: 0.05, trimDb: -4
    },
    bass_upright: {
        id: 'bass_upright',
        // A thump that settles to a nearly pure tone, with the body's resonance under it.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 0.45, 0.25, 0.12, 0.08, 0.05] }, envelope: ENV(0.008, 0.9, 0.1, 0.25),
            filter: { type: 'lowpass', Q: 1, rolloff: -24 },
            filterEnvelope: FENV(0.004, 0.25, 0.1, 0.2, 110, 3)
        } },
        effects: [{ type: 'peak', frequency: 110, Q: 1.2, gain: 3 }],
        drift: 3, reverbSend: 0.1, trimDb: -1
    },
    bass_slap: {
        id: 'bass_slap',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.001, 0.35, 0.3, 0.1),
            filter: { type: 'lowpass', Q: 5, rolloff: -24 },
            filterEnvelope: FENV(0.001, 0.1, 0.1, 0.1, 150, 5.5)
        } },
        velocityFilter: { base: 500, octaves: 3.5 },
        drift: 2, reverbSend: 0.05, trimDb: -3
    },
    bass_synth: {
        id: 'bass_synth',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 8 }, envelope: ENV(0.005, 0.3, 0.6, 0.15),
            filter: { type: 'lowpass', Q: 4, rolloff: -24 },
            filterEnvelope: FENV(0.005, 0.25, 0.2, 0.15, 100, 4)
        } },
        mono: { glide: 0.04 },
        drift: 2, reverbSend: 0.05, trimDb: -6
    },

    // ---- bowed strings, pads, voices ----
    strings: {
        id: 'strings',
        // A section swells brighter as the bows dig in. The section's detune is its movement; no vibrato.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 20 }, envelope: ENV(0.3, 0.3, 0.9, 0.6),
            filter: { type: 'lowpass', Q: 0.5, rolloff: -12 },
            filterEnvelope: FENV(0.45, 0.6, 0.65, 0.6, 600, 2.5)
        } },
        effects: [
            { type: 'highpass', frequency: 110 },
            { type: 'chorus', frequency: 0.8, delayTime: 5, depth: 0.5, wet: 0.4 }
        ],
        drift: 4, reverbSend: 0.35, trimDb: -13
    },
    strings_solo: {
        id: 'strings_solo',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.12, 0.2, 0.85, 0.3),
            filter: { type: 'lowpass', Q: 1.2, rolloff: -12 },
            filterEnvelope: FENV(0.15, 0.4, 0.7, 0.3, 700, 2.4)
        } },
        effects: [
            // The body: a low wood resonance and the bright bridge hill around 3 kHz.
            { type: 'peak', frequency: 280, Q: 1.5, gain: 3 },
            { type: 'peak', frequency: 2800, Q: 1.5, gain: 3 },
            { type: 'vibrato', frequency: 5.5, depth: 0.06 }
        ],
        drift: 3, reverbSend: 0.3, trimDb: -10
    },
    pad_warm: {
        id: 'pad_warm',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 28 }, envelope: ENV(0.6, 0.5, 0.9, 1.2),
            filter: { type: 'lowpass', Q: 0.6, rolloff: -24 },
            filterEnvelope: FENV(0.9, 1, 0.6, 1.2, 300, 2)
        } },
        effects: [{ type: 'chorus', frequency: 0.5, delayTime: 6, depth: 0.6, wet: 0.5 }],
        drift: 4, reverbSend: 0.4, trimDb: -8
    },
    pad_poly: {
        id: 'pad_poly',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 30 }, envelope: ENV(0.04, 0.4, 0.7, 0.5),
            filter: { type: 'lowpass', Q: 2, rolloff: -24 },
            filterEnvelope: FENV(0.01, 0.6, 0.45, 0.5, 450, 3)
        } },
        effects: [{ type: 'chorus', frequency: 1.5, delayTime: 4, depth: 0.5, wet: 0.4 }],
        velocityFilter: { base: 800, octaves: 3 },
        drift: 4, reverbSend: 0.3, trimDb: -13
    },
    pad_bell: {
        id: 'pad_bell',
        voice: { kind: 'fm', options: {
            harmonicity: 2.5, modulationIndex: 4,
            oscillator: { type: 'sine' }, envelope: ENV(0.4, 1, 0.7, 1.5),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.5, 1, 0.5, 1)
        } },
        effects: [{ type: 'chorus', frequency: 0.6, delayTime: 5, depth: 0.5, wet: 0.4 }],
        drift: 3, reverbSend: 0.45, trimDb: -6
    },
    pad_metallic: {
        id: 'pad_metallic',
        voice: { kind: 'fm', options: {
            harmonicity: 3.5, modulationIndex: 10,
            oscillator: { type: 'sine' }, envelope: ENV(0.5, 1, 0.6, 1.5),
            modulation: { type: 'triangle' }, modulationEnvelope: ENV(0.8, 1, 0.4, 1)
        } },
        effects: [{ type: 'lowpass', frequency: 3000 }, { type: 'chorus', frequency: 0.4, delayTime: 6, depth: 0.6, wet: 0.4 }],
        drift: 3, reverbSend: 0.45, trimDb: -8
    },
    pad_sweep: {
        id: 'pad_sweep',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 30 }, envelope: ENV(0.5, 0.5, 0.8, 1.5),
            filter: { type: 'lowpass', Q: 3, rolloff: -24 },
            filterEnvelope: FENV(1.8, 1.5, 0.4, 1.5, 150, 4.5)
        } },
        effects: [{ type: 'chorus', frequency: 0.7, delayTime: 5, depth: 0.5, wet: 0.4 }],
        drift: 4, reverbSend: 0.4, trimDb: -10
    },
    choir: {
        id: 'choir',
        // An "aah": a detuned ensemble through the first two vowel formants.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 22 }, envelope: ENV(0.35, 0.3, 0.85, 0.7),
            filter: { type: 'lowpass', Q: 0.5, rolloff: -24 },
            filterEnvelope: FENV(0.3, 0.5, 0.8, 0.7, 1400, 1)
        } },
        effects: [
            { type: 'peak', frequency: 750, Q: 2.5, gain: 9 },
            { type: 'peak', frequency: 1150, Q: 3, gain: 7 },
            { type: 'highpass', frequency: 200 },
            { type: 'chorus', frequency: 0.9, delayTime: 5, depth: 0.7, wet: 0.5 },
            { type: 'vibrato', frequency: 5, depth: 0.03 }
        ],
        drift: 5, reverbSend: 0.45, trimDb: -22
    },
    lead_voice: {
        id: 'lead_voice',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 8 }, envelope: ENV(0.08, 0.2, 0.85, 0.3),
            filter: { type: 'lowpass', Q: 0.5, rolloff: -24 },
            filterEnvelope: FENV(0.08, 0.3, 0.8, 0.3, 1500, 1)
        } },
        effects: [
            { type: 'peak', frequency: 650, Q: 3, gain: 9 },
            { type: 'peak', frequency: 1100, Q: 3, gain: 7 },
            { type: 'highpass', frequency: 180 },
            { type: 'vibrato', frequency: 5.5, depth: 0.08 }
        ],
        mono: { glide: 0.06 },
        drift: 3, reverbSend: 0.3, trimDb: -21
    },

    // ---- brass and winds ----
    brass: {
        id: 'brass',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.05, 0.2, 0.8, 0.15),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -24 },
            filterEnvelope: FENV(0.07, 0.3, 0.6, 0.2, 300, 3.2)
        } },
        effects: [{ type: 'vibrato', frequency: 5, depth: 0.04 }],
        velocityFilter: { base: 600, octaves: 3 },
        drift: 3, reverbSend: 0.25, trimDb: -9
    },
    brass_low: {
        id: 'brass_low',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.08, 0.2, 0.8, 0.2),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -24 },
            filterEnvelope: FENV(0.1, 0.3, 0.5, 0.2, 150, 2.8)
        } },
        velocityFilter: { base: 400, octaves: 3 },
        drift: 3, reverbSend: 0.25, trimDb: -7
    },
    brass_section: {
        id: 'brass_section',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 3, spread: 18 }, envelope: ENV(0.05, 0.2, 0.8, 0.2),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -24 },
            filterEnvelope: FENV(0.06, 0.3, 0.6, 0.2, 350, 3)
        } },
        effects: [{ type: 'chorus', frequency: 1, delayTime: 4, depth: 0.4, wet: 0.35 }],
        velocityFilter: { base: 700, octaves: 3 },
        drift: 4, reverbSend: 0.3, trimDb: -13
    },
    sax: {
        id: 'sax',
        // A conical bore gives every harmonic, like a saw; the reed's honk is a formant near 1.5 kHz.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.05, 0.2, 0.85, 0.15),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -12 },
            filterEnvelope: FENV(0.04, 0.3, 0.55, 0.2, 400, 2.5)
        } },
        effects: [
            { type: 'peak', frequency: 1500, Q: 2, gain: 5 },
            { type: 'highpass', frequency: 150 },
            { type: 'vibrato', frequency: 5.5, depth: 0.06 }
        ],
        velocityFilter: { base: 700, octaves: 2.5 },
        drift: 3, reverbSend: 0.25, trimDb: -2
    },
    double_reed: {
        id: 'double_reed',
        // Oboe and bassoon: thin in the lows, a nasal formant around 1.4 kHz.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.07, 0.2, 0.85, 0.15),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -12 },
            filterEnvelope: FENV(0.05, 0.3, 0.6, 0.2, 700, 2)
        } },
        effects: [
            { type: 'highpass', frequency: 350, Q: 0.7 },
            { type: 'peak', frequency: 1400, Q: 3, gain: 7 },
            { type: 'vibrato', frequency: 5.5, depth: 0.05 }
        ],
        drift: 3, reverbSend: 0.3, trimDb: -3
    },
    flute: {
        id: 'flute',
        // Nearly a sine, with a little second and third harmonic that grow in as the note is blown.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 0.3, 0.12, 0.05, 0.02] }, envelope: ENV(0.08, 0.15, 0.85, 0.2),
            filter: { type: 'lowpass', Q: 0.7, rolloff: -12 },
            filterEnvelope: FENV(0.1, 0.3, 0.7, 0.2, 900, 2)
        } },
        effects: [{ type: 'vibrato', frequency: 5.2, depth: 0.07 }],
        drift: 3, reverbSend: 0.35, trimDb: -5
    },
    whistle: {
        id: 'whistle',
        voice: { kind: 'synth', options: {
            oscillator: { type: 'sine' }, envelope: ENV(0.04, 0.1, 0.9, 0.15)
        } },
        effects: [{ type: 'vibrato', frequency: 6, depth: 0.08 }],
        drift: 4, reverbSend: 0.35, trimDb: 0
    },
    breathy: {
        id: 'breathy',
        voice: { kind: 'am', options: {
            harmonicity: 2,
            oscillator: { type: 'triangle' }, envelope: ENV(0.18, 0.2, 0.8, 0.3),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.05, 0.3, 0.6, 0.3)
        } },
        effects: [{ type: 'lowpass', frequency: 2500 }, { type: 'vibrato', frequency: 4.5, depth: 0.1 }],
        drift: 4, reverbSend: 0.4, trimDb: -3
    },

    // ---- leads ----
    lead_square: {
        id: 'lead_square',
        // General MIDI names this one square, so it stays square, but two of them, detuned, under a smooth filter.
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsquare', count: 2, spread: 12 }, envelope: ENV(0.01, 0.2, 0.8, 0.15),
            filter: { type: 'lowpass', Q: 2, rolloff: -24 },
            filterEnvelope: FENV(0.01, 0.3, 0.5, 0.2, 400, 3)
        } },
        effects: [{ type: 'chorus', frequency: 1.2, delayTime: 3, depth: 0.3, wet: 0.3 }],
        mono: { glide: 0.06 },
        drift: 3, reverbSend: 0.2, trimDb: -4
    },
    lead_saw: {
        id: 'lead_saw',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 10 }, envelope: ENV(0.01, 0.2, 0.8, 0.15),
            filter: { type: 'lowpass', Q: 3, rolloff: -24 },
            filterEnvelope: FENV(0.01, 0.4, 0.4, 0.2, 300, 3.5)
        } },
        mono: { glide: 0.08 },
        drift: 3, reverbSend: 0.2, trimDb: -12
    },
    lead_chiff: {
        id: 'lead_chiff',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'sawtooth' }, envelope: ENV(0.005, 0.3, 0.6, 0.15),
            filter: { type: 'lowpass', Q: 5, rolloff: -24 },
            filterEnvelope: FENV(0.003, 0.1, 0.2, 0.1, 250, 5)
        } },
        mono: { glide: 0.03 },
        drift: 3, reverbSend: 0.2, trimDb: -8
    },
    lead_charang: {
        id: 'lead_charang',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 10 }, envelope: ENV(0.005, 0.3, 0.7, 0.15),
            filter: { type: 'lowpass', Q: 2, rolloff: -12 },
            filterEnvelope: FENV(0.01, 0.3, 0.6, 0.2, 500, 3)
        } },
        effects: [{ type: 'distortion', amount: 0.5, wet: 0.7, oversample: '4x' }, { type: 'lowpass', frequency: 3500 }],
        mono: { glide: 0.05 },
        drift: 3, reverbSend: 0.2, trimDb: -6
    },
    lead_fifths: {
        id: 'lead_fifths',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'fatsawtooth', count: 2, spread: 702 }, envelope: ENV(0.01, 0.2, 0.8, 0.15),
            filter: { type: 'lowpass', Q: 1.5, rolloff: -24 },
            filterEnvelope: FENV(0.01, 0.4, 0.5, 0.2, 500, 2.5)
        } },
        mono: { glide: 0.08 },
        drift: 3, reverbSend: 0.25, trimDb: -11
    },
    lead_calliope: {
        id: 'lead_calliope',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 0, 0.5, 0, 0.25] }, envelope: ENV(0.03, 0.1, 0.9, 0.1),
            filter: { type: 'lowpass', Q: 0.7, rolloff: -12 },
            filterEnvelope: FENV(0.02, 0.2, 0.7, 0.1, 1200, 1.5)
        } },
        effects: [{ type: 'vibrato', frequency: 5, depth: 0.06 }],
        mono: { glide: 0.04 },
        drift: 4, reverbSend: 0.3, trimDb: -6
    },

    // ---- mallets, bells, tuned percussion ----
    kalimba: {
        id: 'kalimba',
        voice: { kind: 'fm', options: {
            harmonicity: 12, modulationIndex: 2,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 2, 0.1, 0.1),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.002, 0.2, 0, 0.1)
        } },
        drift: 3, reverbSend: 0.25, trimDb: -2
    },
    marimba: {
        id: 'marimba',
        voice: { kind: 'fm', options: {
            harmonicity: 4, modulationIndex: 1.2,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 0.7, 0, 0.2),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.001, 0.1, 0, 0.1)
        } },
        drift: 2, reverbSend: 0.25, trimDb: 0
    },
    xylophone: {
        id: 'xylophone',
        voice: { kind: 'fm', options: {
            harmonicity: 3, modulationIndex: 2.5,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 0.3, 0, 0.1),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.001, 0.08, 0, 0.1)
        } },
        drift: 2, reverbSend: 0.25, trimDb: -2
    },
    vibraphone: {
        id: 'vibraphone',
        voice: { kind: 'fm', options: {
            harmonicity: 4, modulationIndex: 0.8,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 2.5, 0.05, 0.5),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.001, 0.5, 0, 0.1)
        } },
        effects: [{ type: 'tremolo', frequency: 4, depth: 0.6 }],
        drift: 2, reverbSend: 0.3, trimDb: 0
    },
    bell: {
        id: 'bell',
        voice: { kind: 'fm', options: {
            harmonicity: 5.5, modulationIndex: 3,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 1.8, 0, 0.3),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.001, 0.6, 0, 0.1)
        } },
        drift: 2, reverbSend: 0.4, trimDb: -2
    },
    steel_drum: {
        id: 'steel_drum',
        voice: { kind: 'fm', options: {
            harmonicity: 2, modulationIndex: 3.5,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 1, 0.05, 0.3),
            modulation: { type: 'sine' }, modulationEnvelope: ENV(0.001, 0.3, 0.1, 0.2)
        } },
        effects: [{ type: 'chorus', frequency: 2, delayTime: 3, depth: 0.5, wet: 0.4 }],
        drift: 4, reverbSend: 0.3, trimDb: -2
    },
    woodblock: {
        id: 'woodblock',
        // A knock that drops in pitch as it dies, rather than a beep.
        voice: { kind: 'membrane', options: {
            pitchDecay: 0.012, octaves: 2,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 0.08, 0, 0.03)
        } },
        effects: [{ type: 'highpass', frequency: 300 }],
        reverbSend: 0.2, trimDb: 0
    },
    timpani: {
        id: 'timpani',
        voice: { kind: 'membrane', options: {
            pitchDecay: 0.08, octaves: 1.5,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 1.6, 0.02, 0.6)
        } },
        drift: 3, reverbSend: 0.4, trimDb: 0
    },
    tom: {
        id: 'tom',
        voice: { kind: 'membrane', options: {
            pitchDecay: 0.04, octaves: 3,
            oscillator: { type: 'sine' }, envelope: ENV(0.001, 0.5, 0.01, 0.3)
        } },
        drift: 3, reverbSend: 0.25, trimDb: 0
    },
    scifi: {
        id: 'scifi',
        voice: { kind: 'fm', options: {
            harmonicity: 0.5, modulationIndex: 20,
            oscillator: { type: 'sine' }, envelope: ENV(0.3, 1, 0.6, 1.5),
            modulation: { type: 'sawtooth' }, modulationEnvelope: ENV(1.5, 1, 0.3, 1)
        } },
        effects: [{ type: 'phaser', frequency: 0.4, octaves: 3, baseFrequency: 400, wet: 0.6 }, { type: 'delay', delayTime: 0.375, feedback: 0.35, wet: 0.3 }],
        drift: 5, reverbSend: 0.4, trimDb: -8
    },

    /** The original Basic Synthesizer: odd partials with a plucky envelope, now darkening as it decays. */
    basic: {
        id: 'basic',
        voice: { kind: 'mono', options: {
            oscillator: { type: 'custom', partials: [1, 0, 2, 0, 3] }, envelope: ENV(0.001, 1.2, 0.4, 0.1),
            filter: { type: 'lowpass', Q: 1, rolloff: -12 },
            filterEnvelope: FENV(0.001, 0.6, 0.3, 0.1, 700, 3)
        } },
        drift: 3, reverbSend: 0.2, trimDb: -6
    }
};

/**
 * Instrument sound id (what an instrument's device options store) or legacy
 * `local:` synth id to preset id. Names not listed play the basic preset.
 */
const DEVICE_PRESETS : { [deviceId : string] : string } = {
    // pianos and keys
    acoustic_grand_piano: 'piano', bright_acoustic_piano: 'piano', electric_grand_piano: 'piano',
    honkytonk_piano: 'honkytonk', electric_piano_1: 'epiano', electric_piano_2: 'epiano_chorus',
    clavinet: 'clav', harpsichord: 'harpsichord',
    // organs and reeds
    drawbar_organ: 'organ', percussive_organ: 'organ', rock_organ: 'rock_organ', church_organ: 'church_organ',
    reed_organ: 'reed', accordion: 'reed', tango_accordion: 'reed', harmonica: 'reed', bagpipe: 'reed',
    // plucked strings
    acoustic_guitar_nylon: 'nylon', acoustic_guitar_steel: 'steel', electric_guitar_clean: 'guitar_clean',
    electric_guitar_jazz: 'guitar_jazz', overdriven_guitar: 'guitar_overdrive', distortion_guitar: 'guitar_distortion',
    banjo: 'twang', koto: 'twang', shamisen: 'twang', sitar: 'twang', dulcimer: 'harp', orchestral_harp: 'harp',
    // basses
    acoustic_bass: 'bass_upright', electric_bass_finger: 'bass_finger', electric_bass_pick: 'bass_pick',
    slap_bass_1: 'bass_slap', slap_bass_2: 'bass_slap', synth_bass_1: 'bass_synth', synth_bass_2: 'bass_synth',
    lead_8_bass__lead: 'bass_synth',
    // bowed strings, pads, voices
    violin: 'strings_solo', viola: 'strings_solo', cello: 'strings_solo',
    synth_strings_1: 'strings', synth_strings_2: 'strings', pad_5_bowed: 'strings',
    pad_1_new_age: 'pad_bell', pad_2_warm: 'pad_warm', pad_3_polysynth: 'pad_poly', pad_4_choir: 'choir',
    pad_6_metallic: 'pad_metallic', pad_7_halo: 'pad_bell', pad_8_sweep: 'pad_sweep', fx_8_scifi: 'scifi',
    choir_aahs: 'choir', voice_oohs: 'choir', synth_choir: 'choir', lead_6_voice: 'lead_voice',
    // brass and winds
    trumpet: 'brass', trombone: 'brass', french_horn: 'brass_low', tuba: 'brass_low',
    brass_section: 'brass_section', synth_brass_1: 'brass_section', synth_brass_2: 'brass_section',
    alto_sax: 'sax', soprano_sax: 'sax', oboe: 'double_reed', bassoon: 'double_reed', english_horn: 'double_reed',
    shanai: 'double_reed', flute: 'flute', piccolo: 'flute', recorder: 'flute', pan_flute: 'breathy',
    shakuhachi: 'breathy', blown_bottle: 'breathy', ocarina: 'whistle',
    // leads
    lead_1_square: 'lead_square', lead_2_sawtooth: 'lead_saw', lead_3_calliope: 'lead_calliope',
    lead_4_chiff: 'lead_chiff', lead_5_charang: 'lead_charang', lead_7_fifths: 'lead_fifths',
    // mallets and tuned percussion
    kalimba: 'kalimba', marimba: 'marimba', xylophone: 'xylophone', vibraphone: 'vibraphone',
    glockenspiel: 'bell', music_box: 'bell', steel_drums: 'steel_drum', woodblock: 'woodblock',
    timpani: 'timpani', taiko_drum: 'timpani', melodic_tom: 'tom', synth_drum: 'tom',
    // ids stored by older compositions
    'local:BasicSynth': 'basic', 'local:CelloSynth': 'strings_solo', 'local:KalimbaSynth': 'kalimba'
};

/**
 * How the tone follows velocity for presets without a velocityFilter of
 * their own, by what the instrument is. Struck, plucked, bowed and blown
 * instruments all come out brighter the harder they are played, so each
 * family opens near full brightness at the top of velocity and darkens
 * below it: plucked strings most, since a soft pluck is mostly the note's
 * body; bowed strings, voices and winds a little less; mallets and drums
 * least, since their attack stays bright. Organs and the harpsichord are
 * left out on purpose: neither answers to touch, so an organ's loudness
 * moves with its swell pedal, which is Expression (CC 11), and never its
 * tone. The synth leads, pads and distorted guitars keep the sound they
 * were designed with.
 */
const PLUCKED_TONE = { base: 700, octaves: 4 };
const BOWED_AND_BLOWN_TONE = { base: 900, octaves: 3.5 };
const STRUCK_TONE = { base: 1200, octaves: 3.5 };
export const VELOCITY_TONE : { [presetId : string] : SynthPreset['velocityFilter'] } = {
    nylon: PLUCKED_TONE, steel: PLUCKED_TONE, twang: PLUCKED_TONE, harp: PLUCKED_TONE, guitar_clean: PLUCKED_TONE,
    guitar_jazz: PLUCKED_TONE, bass_upright: PLUCKED_TONE, kalimba: PLUCKED_TONE,
    strings: BOWED_AND_BLOWN_TONE, strings_solo: BOWED_AND_BLOWN_TONE, choir: BOWED_AND_BLOWN_TONE, lead_voice: BOWED_AND_BLOWN_TONE,
    double_reed: BOWED_AND_BLOWN_TONE, flute: BOWED_AND_BLOWN_TONE, whistle: BOWED_AND_BLOWN_TONE, breathy: BOWED_AND_BLOWN_TONE,
    marimba: STRUCK_TONE, xylophone: STRUCK_TONE, vibraphone: STRUCK_TONE, bell: STRUCK_TONE, steel_drum: STRUCK_TONE,
    timpani: STRUCK_TONE, tom: STRUCK_TONE, woodblock: STRUCK_TONE,
};

/** The label a sound id is shown under: `synth_bass_2` is "Synth Bass 2". */
function soundLabel(soundId : string) : string {
    return soundId.split('_').filter((word) => word.length > 0)
        .map((word) => word === 'fx' ? 'FX' : word[0].toUpperCase() + word.slice(1)).join(' ');
}

export interface SoundOption {
    value : string;
    label : string;
}

/** The sounds an instrument can be given, grouped by family as the preset map lists them. */
export const INSTRUMENT_SOUNDS : SoundOption[] = Object.keys(DEVICE_PRESETS)
    .filter((soundId) => !soundId.startsWith('local:'))
    .map((soundId) => ({ value: soundId, label: soundLabel(soundId) }));

/** The sounds a drum kit can be given; each plays on the drum synth. */
export const DRUM_KIT_SOUNDS : SoundOption[] = [
    { value: 'drumkit_v6', label: 'Acoustic' }
];

export function presetForDevice(deviceId : string | undefined) : SynthPreset {
    const presetId = deviceId ? DEVICE_PRESETS[deviceId] : undefined;
    return SYNTH_PRESETS[presetId ?? 'basic'];
}
