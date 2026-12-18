'use strict';

import type { Track } from '@tonejs/midi';
import { BaseInstrumentModel, completeDrumKitMap, CompositionModel, DRUM_KIT_COMPONENTS, DrumKitComponent,
    DrumKitInstrumentModel, DrumKitMap, GENERAL_MIDI_DRUM_MAP, InstrumentType, SUPERIOR_DRUMMER_3_MAP } from '@barscadence/barsdatamodels';
import { DrumKitNotes } from './DrumKitNotes';

/** A note as a synth plays it: when, for how long and how hard, in seconds from the start of the song. */
export interface ScheduledNote {
    /** A pitch like "C#4", or for a drum kit the component's note name (see DrumKitNotes). */
    name : string;
    time : number;
    duration : number;
    velocity : number;
    /** Seconds from this note's start to the next one on the track; a mono synth glides when they touch. */
    secondsToNextNote? : number;
}

/**
 * The notes of one track, ready for its synth. Times come from the file's
 * own tempo map, so a song whose sections change tempo plays each at its
 * own speed. A drum kit's notes go back through its kit map to the
 * components the drum synth knows.
 */
export function notesForTrack(track : Track, instrument : BaseInstrumentModel | undefined,
    composition : CompositionModel | null) : ScheduledNote[] {
    const isDrumKit = instrument?.instrumentType === InstrumentType.DRUM_KIT;
    const componentOf = isDrumKit ? drumKitReverseMap(instrument as DrumKitInstrumentModel, composition) : null;

    return track.notes.map((note, index) => {
        const next = track.notes[index + 1];
        return {
            name: componentOf ? DrumKitNotes.get(componentOf.get(note.midi) as DrumKitComponent) as string : note.name,
            time: note.time,
            duration: note.duration,
            velocity: note.velocity,
            secondsToNextNote: next ? next.time - note.time : undefined,
        };
    });
}

/**
 * The most notes a track has sounding at once, counting a note as sounding
 * until `tailSeconds` after it ends. A synth builds a voice per note it plays
 * at the same time and only takes that voice back once the note has died
 * away, so this is the size of the pool it needs.
 */
export function peakPolyphony(notes : ScheduledNote[], tailSeconds : number = 0) : number {
    // Each note is an attack and a release on one timeline; the peak is the deepest the count gets.
    const edges : { time : number; delta : number }[] = [];
    for (const note of notes) {
        edges.push({ time: note.time, delta: 1 });
        edges.push({ time: note.time + note.duration + tailSeconds, delta: -1 });
    }
    // A release at the same moment as an attack comes first: one voice covers both notes.
    edges.sort((first, second) => first.time - second.time || first.delta - second.delta);

    let sounding = 0;
    let peak = 0;
    for (const edge of edges) {
        sounding += edge.delta;
        peak = Math.max(peak, sounding);
    }
    return peak;
}

/** A point on a track's curve: from `time` (seconds from the start of the song) on, the track plays at `value`. */
export interface ExpressionPoint {
    time : number;
    value : number;
}

/** MIDI's Expression controller, and its brightness controller: a synth's filter. */
const EXPRESSION_CC = 11;
const BRIGHTNESS_CC = 74;

/**
 * The track's Expression (CC 11) moves, which the engine writes where a
 * sustaining part's held notes swell or fade. Empty for a track without
 * them, which plays at full expression throughout.
 */
export function expressionForTrack(track : Track) : ExpressionPoint[] {
    return curveOf(track, EXPRESSION_CC);
}

/**
 * The track's brightness (CC 74) moves, which the engine writes for a synth
 * part: its filter opens with the section's energy and closes as the music
 * pulls back. Empty for anything that is not a synth, which plays wide open.
 */
export function brightnessForTrack(track : Track) : ExpressionPoint[] {
    return curveOf(track, BRIGHTNESS_CC);
}

function curveOf(track : Track, controller : number) : ExpressionPoint[] {
    return (track.controlChanges[controller] ?? [])
        .map((control) => ({ time: control.time, value: control.value }))
        .sort((a, b) => a.time - b.time);
}

/** Semitones a full pitch bend moves, either way: the General MIDI default, which the engine writes for. */
const BEND_RANGE_SEMITONES = 2;

/**
 * The track's pitch bend, in semitones from its notes' pitch, which the
 * engine writes for a line that scoops into notes or wavers on long ones.
 * Empty for a track that plays every note at its pitch.
 */
export function pitchBendForTrack(track : Track) : ExpressionPoint[] {
    return track.pitchBends
        .map((bend) => ({ time: bend.time, value: bend.value * BEND_RANGE_SEMITONES }))
        .sort((a, b) => a.time - b.time);
}

/** The value a curve has reached at a moment: its last point at or before it, or `initial` before the first (full by default). */
export function expressionAt(curve : ExpressionPoint[], seconds : number, initial : number = 1) : number {
    let value = initial;
    for (const point of curve) {
        if (point.time > seconds) {
            break;
        }
        value = point.value;
    }
    return value;
}

/** The kit's MIDI note numbers back to the components they stand for. */
function drumKitReverseMap(instrument : DrumKitInstrumentModel, composition : CompositionModel | null) : Map<number, DrumKitComponent> {
    const drumKitMapId = instrument.drumKitMapId;
    let profile : DrumKitMap = GENERAL_MIDI_DRUM_MAP;
    if (drumKitMapId === 'SUPERIOR_DRUMMER_3') {
        profile = SUPERIOR_DRUMMER_3_MAP;
    } else if (drumKitMapId && drumKitMapId !== 'GENERAL_MIDI' && composition?.songFramework.drumKitMaps?.[drumKitMapId]) {
        profile = composition.songFramework.drumKitMaps[drumKitMapId];
    }

    const kit = completeDrumKitMap(profile);
    const reverse = new Map<number, DrumKitComponent>();
    for (const component of DRUM_KIT_COMPONENTS) {
        reverse.set(kit[component].midiNoteNumber, component);
    }
    return reverse;
}
