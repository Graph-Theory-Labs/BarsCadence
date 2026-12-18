'use strict';

import { BaseInstrumentModel, DrumKitInstrumentModel, DrumKitMap, GENERAL_MIDI_DRUM_MAP, InstrumentType, SUPERIOR_DRUMMER_3_MAP, completeDrumKitMap } from "@barscadence/barsdatamodels";
import { Midi } from "@tonejs/midi";
import { BendEvent, ControlEvent, NoteEvent, Score } from "../score/Score";

/** Semitones a full pitch bend moves, either way: the General MIDI default, which the player assumes too. */
export const BEND_RANGE_SEMITONES = 2;
import { PPQ } from "../time/Ticks";
import { sectionBeatTempos } from "@barscadence/barsdatamodels";
import { parseTimeSignature } from "../timeline/Meter";

export interface MidiRenderOptions {
    instruments: BaseInstrumentModel[];
    drumKitMaps: { [drumKitMapId: string]: DrumKitMap };
    /** Track names: instrument ids for the player, short names for a DAW. */
    trackNames: "ID" | "SHORT_NAME";
    /** Whether instruments with nothing to play still get a track. */
    includeEmptyTracks: boolean;
}

export interface MidiRenderResult {
    bytes: Uint8Array;
    instrumentTracks: { [instrumentId: string]: number };
}

/** One track per instrument, every note at its tick. Nothing is rounded: the file is written at the engine's resolution. */
export function scoreToMidi(score: Score, options: MidiRenderOptions): MidiRenderResult {
    const midi = new Midi();
    if (midi.header.ppq !== PPQ) {
        throw new Error(`the MIDI writer uses ${midi.header.ppq} ticks per quarter, the engine ${PPQ}`);
    }
    // A tempo wherever it changes: at a section whose tempo differs from the one before, and on each beat
    // of a section that glides from one tempo to another. The first section's opens the file.
    midi.header.tempos = [];
    const { beatTicks } = parseTimeSignature(score.timeSignature);
    let lastBpm: number | null = null;
    for (const section of score.sections) {
        const beats = (section.endTick - section.startTick) / beatTicks;
        sectionBeatTempos(section.bpm, section.bpmEnd, beats).forEach((bpm, beat) => {
            if (bpm !== lastBpm) {
                midi.header.tempos.push({ ticks: section.startTick + beat * beatTicks, bpm });
                lastBpm = bpm;
            }
        });
    }
    if (midi.header.tempos.length === 0 || midi.header.tempos[0].ticks !== 0) {
        midi.header.tempos.unshift({ ticks: 0, bpm: score.sections[0]?.bpm ?? score.bpm });
    }
    midi.header.update();
    const [numerator, denominator] = score.timeSignature.split("/").map(Number);
    midi.header.timeSignatures.push({ ticks: 0, timeSignature: [numerator, denominator] });

    const eventsByInstrument = new Map<string, NoteEvent[]>();
    const controlsByInstrument = new Map<string, ControlEvent[]>();
    const bendsByInstrument = new Map<string, BendEvent[]>();
    for (const section of score.sections) {
        for (const intent of section.intents) {
            const list = eventsByInstrument.get(intent.instrumentId) ?? [];
            list.push(...intent.events);
            eventsByInstrument.set(intent.instrumentId, list);
            if (intent.bends && intent.bends.length > 0) {
                bendsByInstrument.set(intent.instrumentId, (bendsByInstrument.get(intent.instrumentId) ?? []).concat(intent.bends));
            }
            if (intent.controls && intent.controls.length > 0) {
                controlsByInstrument.set(intent.instrumentId, (controlsByInstrument.get(intent.instrumentId) ?? []).concat(intent.controls));
            }
        }
    }

    const instrumentTracks: { [instrumentId: string]: number } = {};
    for (const instrument of options.instruments) {
        const events = eventsByInstrument.get(instrument.instrumentId) ?? [];
        if (events.length === 0 && !options.includeEmptyTracks) {
            continue;
        }

        const track = midi.addTrack();
        track.name = options.trackNames === "ID" ? instrument.instrumentId : instrument.instrumentShortName;
        instrumentTracks[instrument.instrumentId] = midi.tracks.length - 1;

        const toMidiNote = noteMapper(instrument, options.drumKitMaps);
        for (const event of [...events].sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)) {
            const note = toMidiNote(event.pitch);
            if (note === null) {
                continue;
            }
            track.addNote({
                midi: note,
                ticks: event.tick,
                durationTicks: event.durationTicks,
                velocity: Math.max(0.01, Math.min(1, event.velocity)),
            });
        }

        // A track that swells or fades starts at full expression, so a DAW that remembers a lower value does not
        // play the start quietly; each curve returns there when it is done.
        const controls = controlsByInstrument.get(instrument.instrumentId) ?? [];
        if (controls.length > 0) {
            const numbers = new Set(controls.map((control) => control.controller));
            for (const number of numbers) {
                if (!controls.some((control) => control.controller === number && control.tick === 0)) {
                    track.addCC({ number, value: 1, ticks: 0 });
                }
            }
            for (const control of [...controls].sort((a, b) => a.tick - b.tick)) {
                track.addCC({ number: control.controller, value: Math.max(0, Math.min(1, control.value)), ticks: control.tick });
            }
        }

        // Pitch bend over the standard range of two semitones either way, starting centered for a DAW that remembers a bend.
        const bends = bendsByInstrument.get(instrument.instrumentId) ?? [];
        if (bends.length > 0) {
            if (!bends.some((bend) => bend.tick === 0)) {
                track.addPitchBend({ ticks: 0, value: 0 });
            }
            for (const bend of [...bends].sort((a, b) => a.tick - b.tick)) {
                // @tonejs/midi reads a bend as -1 to 1 but writes the value it is given as the raw 14-bit number.
                const bent = Math.max(-1, Math.min(1, bend.semitones / BEND_RANGE_SEMITONES));
                track.addPitchBend({ ticks: bend.tick, value: Math.max(-8192, Math.min(8191, Math.round(bent * 8192))) });
            }
        }
    }

    return { bytes: midi.toArray(), instrumentTracks };
}

/** Pitches pass through for a melodic instrument; a drum kit's components go through its map. */
function noteMapper(instrument: BaseInstrumentModel, drumKitMaps: { [id: string]: DrumKitMap }): (pitch: number) => number | null {
    if (instrument.instrumentType !== InstrumentType.DRUM_KIT) {
        return (pitch) => pitch;
    }

    const map = completeDrumKitMap(drumKitMapFor((instrument as DrumKitInstrumentModel).drumKitMapId, drumKitMaps));
    return (component) => {
        const element = map[component as keyof DrumKitMap];
        if (!element || typeof element !== "object" || !element.isEnabled) {
            return null;
        }
        return element.midiNoteNumber;
    };
}

export function drumKitMapFor(drumKitMapId: string, drumKitMaps: { [id: string]: DrumKitMap }): DrumKitMap {
    if (drumKitMapId === SUPERIOR_DRUMMER_3_MAP.drumKitMapId) {
        return SUPERIOR_DRUMMER_3_MAP;
    }
    if (drumKitMapId && drumKitMaps[drumKitMapId]) {
        return drumKitMaps[drumKitMapId];
    }
    return GENERAL_MIDI_DRUM_MAP;
}
