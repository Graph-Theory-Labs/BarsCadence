'use strict';

import { BaseIntentBlockModel, ChordProgressionModel, DurationUtils, SongBlockModel } from "@barscadence/barsdatamodels";

/** A time signature as the editor measures it: in grid columns (one per written beat) and in eighth notes. */
export interface EditorMeter {
    beatsPerBar : number;
    beatUnit : number;
    /** Eighth notes in one grid column: two for a quarter-note beat, one for an eighth. */
    eighthsPerBeat : number;
    eighthsPerBar : number;
}

export function parseMeter(timeSignature : string) : EditorMeter {
    const [beatsPerBar, beatUnit] = timeSignature.split('/').map(Number);
    const eighthsPerBeat = 8 / beatUnit;
    return { beatsPerBar, beatUnit, eighthsPerBeat, eighthsPerBar: eighthsPerBeat * beatsPerBar };
}

/**
 * How long one grid column lasts. The tempo always counts quarter notes, as
 * the player and the engine do, so a column of 6/8 lasts half as long as a
 * column of 3/4 at the same tempo.
 */
export function millisecondsPerBeat(bpm : number, timeSignature : string) : number {
    return (60000 / bpm) * (4 / parseMeter(timeSignature).beatUnit);
}

/** One stretch of the song at one tempo, in grid columns (written beats) and milliseconds. */
interface TempoSegment {
    startBeat : number;
    startMs : number;
    msPerBeat : number;
}

/**
 * Where the song is in time, section by section: each section runs at its
 * own tempo, so a grid column lasts as long as that section's tempo says.
 * Converts between grid beats and milliseconds for the playhead, the bar
 * counter, the ruler and seeking. Past the last section the last tempo
 * carries on.
 */
export class TempoMap {

    private readonly segments : TempoSegment[];

    /** @param sections each section in song order, with its length in grid beats and its tempo */
    public constructor(sections : { beats : number; bpm : number }[], timeSignature : string, songBpm : number) {
        const segments : TempoSegment[] = [];
        let startBeat = 0;
        let startMs = 0;
        for (const section of sections) {
            const msPerBeat = millisecondsPerBeat(section.bpm, timeSignature);
            segments.push({ startBeat, startMs, msPerBeat });
            startBeat += section.beats;
            startMs += section.beats * msPerBeat;
        }
        this.segments = segments.length > 0 ? segments : [{ startBeat: 0, startMs: 0, msPerBeat: millisecondsPerBeat(songBpm, timeSignature) }];
    }

    public msAtBeat(beat : number) : number {
        const segment = this.last(this.segments.filter((candidate) => candidate.startBeat <= beat)) ?? this.segments[0];
        return segment.startMs + (beat - segment.startBeat) * segment.msPerBeat;
    }

    public beatAtMs(ms : number) : number {
        const segment = this.last(this.segments.filter((candidate) => candidate.startMs <= ms)) ?? this.segments[0];
        return segment.startBeat + (ms - segment.startMs) / segment.msPerBeat;
    }

    private last<T>(items : T[]) : T | undefined {
        return items[items.length - 1];
    }
}

export interface RescaledSong {
    chordProgressions : ChordProgressionModel[];
    songBlocks : SongBlockModel[];
}

/**
 * The song moved into another meter bar for bar: whatever sat a third of the
 * way into bar five still does, in bars of the new length. Chord changes and
 * block edges land on the new meter's beats. A chord squeezed to nothing is
 * dropped; a block keeps at least a beat, and starts after the block before it.
 */
export function rescaleSong(song : RescaledSong, fromSignature : string, toSignature : string) : RescaledSong {
    const from = parseMeter(fromSignature);
    const to = parseMeter(toSignature);
    if (from.eighthsPerBar === to.eighthsPerBar && from.eighthsPerBeat === to.eighthsPerBeat) {
        return song;
    }
    const move = (eighths : number) : number => {
        const bar = Math.floor(eighths / from.eighthsPerBar);
        const into = eighths - bar * from.eighthsPerBar;
        const beats = Math.round((into * to.eighthsPerBar / from.eighthsPerBar) / to.eighthsPerBeat);
        return bar * to.eighthsPerBar + beats * to.eighthsPerBeat;
    };

    const chordProgressions = song.chordProgressions.map((progression) => {
        let start = 0;
        const chordSequence = progression.chordSequence.flatMap((chord) => {
            const eighths = Math.round(DurationUtils.divideDurationByBaseDuration(chord.duration, '8', true));
            const end = start + eighths;
            const length = move(end) - move(start);
            start = end;
            return length > 0 ? [{ ...chord, duration: DurationUtils.getDurationFromNoteCount('8', length) }] : [];
        });
        return { ...progression, chordSequence };
    });

    const songBlocks = song.songBlocks.map((songBlock) => {
        const instrumentTracks : SongBlockModel['instrumentTracks'] = {};
        for (const [instrumentId, intents] of Object.entries(songBlock.instrumentTracks)) {
            const placed : BaseIntentBlockModel[] = [];
            const ordered = [...intents].sort((a, b) => a.startingEightNoteNumber - b.startingEightNoteNumber);
            for (const intent of ordered) {
                const previousEnd = placed.length > 0
                    ? placed[placed.length - 1].startingEightNoteNumber + placed[placed.length - 1].durationInEightNotes : 0;
                const start = Math.max(move(intent.startingEightNoteNumber), previousEnd);
                const end = Math.max(move(intent.startingEightNoteNumber + intent.durationInEightNotes), start + to.eighthsPerBeat);
                placed.push({ ...intent, startingEightNoteNumber: start, durationInEightNotes: end - start });
            }
            instrumentTracks[instrumentId] = placed;
        }
        return { ...songBlock, instrumentTracks };
    });

    return { chordProgressions, songBlocks };
}
