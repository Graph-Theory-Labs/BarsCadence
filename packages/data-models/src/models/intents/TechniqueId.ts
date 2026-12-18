'use strict';

/**
 * The techniques the engine knows, one enum per intent type. The values are
 * stable ids stored in compositions; display names live in the schemas.
 * A value is added here only when the engine implements it.
 */
export enum MelodyTechnique {
    MELODY = "melody",
    ARPEGGIO = "arpeggio",
    COUNTER_MELODY = "counter-melody",
    RIFF = "riff",
    RESPONSE = "response",
}

export enum RhythmTechnique {
    CHORDS = "chords",
    BASS_LINE = "bass-line",
    ARPEGGIO = "chord-arpeggio",
    PEDAL_TONE = "pedal-tone",
    SEQUENCE = "sequence",
    STABS = "stabs",
    ACCOMPANIMENT = "accompaniment",
    VOICES = "voices",
}

export enum DrumKitTechnique {
    GROOVE = "groove",
}

export type TechniqueId = MelodyTechnique | RhythmTechnique | DrumKitTechnique;
