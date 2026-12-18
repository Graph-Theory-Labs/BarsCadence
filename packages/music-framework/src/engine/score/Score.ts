'use strict';

import { MusicIntent } from "@barscadence/barsdatamodels";

/**
 * One note. For a melodic instrument the pitch is a MIDI note number. For a
 * drum kit it is the DrumKitComponent, which the kit map turns into a note
 * when the file is written.
 */
export interface NoteEvent {
    tick: number;
    durationTicks: number;
    pitch: number;
    /** 0 to 1. */
    velocity: number;
}

/**
 * A MIDI controller moving during a part: 11 (Expression) for a held
 * note's swell or fade, which a note's velocity cannot do once it sounds.
 */
export interface ControlEvent {
    tick: number;
    controller: number;
    /** 0 to 1. */
    value: number;
}

/** A line's pitch bend from a tick on, in semitones from the notes' own pitch: MIDI pitch bend, the whole track together. */
export interface BendEvent {
    tick: number;
    semitones: number;
}

export interface IntentResult {
    intentId: string;
    instrumentId: string;
    sectionId: string;
    intentType: MusicIntent;
    /** Composition ticks. */
    startTick: number;
    endTick: number;
    /** Composition ticks, sorted by tick. */
    events: NoteEvent[];
    /** Controller moves in composition ticks, sorted by tick; missing when the part has none. */
    controls?: ControlEvent[];
    /** Pitch bend in composition ticks, sorted by tick; missing when the part bends nothing. */
    bends?: BendEvent[];
}

export interface SectionResult {
    sectionId: string;
    startTick: number;
    endTick: number;
    /** The section's tempo, quarter notes a minute: its own, or the song's. */
    bpm: number;
    /** The tempo it glides to by its last beat, if it changes tempo; see sectionBeatTempos. */
    bpmEnd?: number;
    intents: IntentResult[];
}

/** Everything the engine decided for a composition. Internal to the engine; never sent to a client. */
export interface Score {
    ppq: number;
    bpm: number;
    timeSignature: string;
    sections: SectionResult[];
}
