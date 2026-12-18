'use strict';

import { DrumKitComponent, MusicIntent } from "@barscadence/barsdatamodels";
import { NoteEvent } from "../score/Score";

/** A phrase a melody was planned in, in bars of the section, for a counter melody to follow. */
export interface PhraseRecord {
    instrumentId: string;
    firstBar: number;
    length: number;
    /** Unique to the intent: phrases with the same letter play the same material. */
    letter: string;
    prime: boolean;
    cadence: boolean;
}

interface Layer {
    instrumentId: string;
    intentType: MusicIntent;
    events: NoteEvent[];
}

/**
 * What the intents generated so far are playing, in section ticks. Later
 * techniques read it to keep out of a register another part is using, to
 * avoid clashes on strong beats, and to lock onto the drums.
 */
export class Occupancy {

    private layers: Layer[] = [];

    private phrases: PhraseRecord[] = [];

    private stabs: number[] = [];

    public add(instrumentId: string, intentType: MusicIntent, events: NoteEvent[]): void {
        this.layers.push({ instrumentId, intentType, events });
    }

    /** Pitches sounding at a tick on melodic instruments other than the one asking. */
    public soundingAt(tick: number, excludeInstrumentId?: string): number[] {
        const pitches: number[] = [];
        for (const layer of this.layers) {
            if (layer.instrumentId === excludeInstrumentId || layer.intentType === MusicIntent.DRUM_KIT) {
                continue;
            }
            for (const event of layer.events) {
                if (event.tick <= tick && tick < event.tick + event.durationTicks) {
                    pitches.push(event.pitch);
                }
            }
        }
        return pitches;
    }

    /** Ticks at which any drum kit plays its kick inside [startTick, endTick), ascending, no repeats. */
    public kickOnsets(startTick: number, endTick: number): number[] {
        const ticks = new Set<number>();
        for (const layer of this.layers) {
            if (layer.intentType !== MusicIntent.DRUM_KIT) {
                continue;
            }
            for (const event of layer.events) {
                if (event.pitch === DrumKitComponent.KICK && event.tick >= startTick && event.tick < endTick) {
                    ticks.add(event.tick);
                }
            }
        }
        return Array.from(ticks).sort((a, b) => a - b);
    }

    /** The mean pitch of each melodic layer that sounds inside [startTick, endTick), other instruments only. */
    public melodicCenters(startTick: number, endTick: number, excludeInstrumentId?: string): number[] {
        const centers: number[] = [];
        for (const layer of this.layers) {
            if (layer.instrumentId === excludeInstrumentId || layer.intentType === MusicIntent.DRUM_KIT) {
                continue;
            }
            const inside = layer.events.filter((event) => event.tick < endTick && event.tick + event.durationTicks > startTick);
            if (inside.length > 0) {
                centers.push(inside.reduce((sum, event) => sum + event.pitch, 0) / inside.length);
            }
        }
        return centers;
    }

    /** Every note of every melody intent sounding inside [startTick, endTick) on other instruments. */
    public leadNotes(startTick: number, endTick: number, excludeInstrumentId?: string): NoteEvent[] {
        const notes: NoteEvent[] = [];
        for (const layer of this.layers) {
            if (layer.instrumentId === excludeInstrumentId || layer.intentType !== MusicIntent.LEAD) {
                continue;
            }
            for (const event of layer.events) {
                if (event.tick < endTick && event.tick + event.durationTicks > startTick) {
                    notes.push(event);
                }
            }
        }
        return notes.sort((a, b) => a.tick - b.tick);
    }

    /**
     * The ticks the section's stabs hit at, published by the first stabs part
     * so the ones after it hit with it rather than near it.
     */
    public addStabs(ticks: number[]): void {
        if (this.stabs.length === 0) {
            this.stabs = [...ticks];
        }
    }

    /** The section's stab figure inside [startTick, endTick), or none when nothing has published one. */
    public stabTicks(startTick: number, endTick: number): number[] {
        return this.stabs.filter((tick) => tick >= startTick && tick < endTick);
    }

    public addPhrases(phrases: PhraseRecord[]): void {
        this.phrases.push(...phrases);
    }

    /** The phrases of melodies on other instruments that overlap bars [firstBar, lastBar], by first bar. */
    public leadPhrases(firstBar: number, lastBar: number, excludeInstrumentId?: string): PhraseRecord[] {
        return this.phrases
            .filter((phrase) => phrase.instrumentId !== excludeInstrumentId
                && phrase.firstBar <= lastBar && phrase.firstBar + phrase.length > firstBar)
            .sort((a, b) => a.firstBar - b.firstBar);
    }

    public hasDrums(): boolean {
        return this.layers.some((layer) => layer.intentType === MusicIntent.DRUM_KIT && layer.events.length > 0);
    }
}
