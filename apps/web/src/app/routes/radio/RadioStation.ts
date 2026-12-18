'use strict';

import { CompositionModel } from '@barscadence/barsdatamodels';
import { Note } from '@tonaljs/tonal';

/** What the radio plays from: one template's kind of music, or all of them in turn. */
export const EVERY_STATION = 'all';

/** A song the radio made, and what it says about it while it plays. */
export interface RadioSong {
    /** Which of the station's songs this is, counting from zero. */
    index : number;
    templateId : string;
    composition : CompositionModel;
}

/**
 * The keys a song may move to from its template's, as intervals: its own, and those a step, a third or a fourth
 * to either side. Named intervals rather than semitones, so every chord keeps its spelling in the new key.
 */
const KEY_MOVES = ['1P', '2M', '-2M', '3m', '-3m', '4P', '-4P'];

/** The keys the editor's picker offers (see ScaleUtils); a song kept from the radio opens in one of them. */
const EDITOR_TONICS = /^[A-G]$/;

/** How far a song's tempo may sit from its template's, either way. */
const TEMPO_SPREAD = 0.08;

/** A seeded generator (mulberry32): the same seed gives the same numbers, each in [0, 1). */
export function randomFrom(seed : number) : () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The seed of a station's nth song: a function of the session's seed and the count, and nothing else. */
export function songSeed(sessionSeed : number, index : number) : number {
    const random = randomFrom((sessionSeed ^ Math.imul(index + 1, 0x9E3779B1)) >>> 0);
    return Math.floor(random() * 0x80000000);
}

/**
 * Which template the station's nth song comes from. One template's station always plays that template; the
 * station of them all goes through every template in a shuffled order before any comes round again, so the
 * same kind of music does not play twice running except by the turn of a round.
 */
export function templateFor(station : string, templateIds : string[], sessionSeed : number, index : number) : string {
    if (station !== EVERY_STATION) {
        return station;
    }
    const round = Math.floor(index / templateIds.length);
    const random = randomFrom(songSeed(sessionSeed ^ 0x5bd1e995, round));
    const order = [...templateIds];
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    return order[index % templateIds.length];
}

/** A note moved by an interval, or null where the move has no plain spelling (a double sharp or flat). */
function moved(note : string, interval : string) : string | null {
    const result = Note.transpose(note, interval);
    return result && !/##|bb|x/.test(result) ? result : null;
}

/**
 * The template's song in another key, or null where some note in it would need a double accidental there.
 * Every chord, every progression's key and the song's own move together.
 */
function inKey(template : CompositionModel, interval : string) : CompositionModel | null {
    const song = structuredClone(template);
    let spelled = true;
    const move = (note : string) : string => {
        if (!note) {
            return note;
        }
        const result = moved(note, interval);
        spelled = spelled && result !== null;
        return result ?? note;
    };

    const metadata = song.songFramework.songFrameworkMetadata;
    metadata.tonicNote = move(metadata.tonicNote);
    for (const progression of song.chordProgressions) {
        progression.chordProgressionMetadata.tonic = move(progression.chordProgressionMetadata.tonic);
        for (const chord of progression.chordSequence) {
            chord.tonicNote = move(chord.tonicNote);
            if (chord.rootNote) {
                chord.rootNote = move(chord.rootNote);
            }
        }
    }
    return spelled ? song : null;
}

/**
 * A new song from a template: the same sections, instruments and chords, with every block given a new take, the
 * whole of it moved to a nearby key, and the tempo nudged. It is a function of the template and the seed, so a
 * station's nth song is the same song whenever it is made, and the engine renders it the same way each time.
 */
export function songFrom(template : CompositionModel, name : string, seed : number) : CompositionModel {
    const random = randomFrom(seed);

    // Among the keys nearby, those every chord can be spelled in and the editor can show; the template's own is
    // always one of them.
    const keys = KEY_MOVES.map((interval) => inKey(template, interval)).filter((moved, index) : moved is CompositionModel =>
        moved !== null && (index === 0 || EDITOR_TONICS.test(moved.songFramework.songFrameworkMetadata.tonicNote)));
    const song = keys[Math.floor(random() * keys.length)];

    // Every tempo in the song moves by the one factor, so a section that slows still slows by as much.
    const tempo = 1 + (random() * 2 - 1) * TEMPO_SPREAD;
    const metadata = song.songFramework.songFrameworkMetadata;
    metadata.bpm = Math.round(metadata.bpm * tempo);
    for (const section of song.songBlocks) {
        if (section.bpm !== undefined) {
            section.bpm = Math.round(section.bpm * tempo);
        }
        if (section.bpmEnd !== undefined) {
            section.bpmEnd = Math.round(section.bpmEnd * tempo);
        }
        for (const blocks of Object.values(section.instrumentTracks)) {
            for (const block of blocks) {
                block.algorithmOptions = { ...block.algorithmOptions, seed: Math.floor(random() * 0x80000000) };
            }
        }
    }

    song.songFramework.songFrameworkShortName = `${name} ${takeName(seed)}`;
    song.songFramework.songDescription = 'Kept from the radio';
    return song;
}

/** A short name for a take, to tell one of a station's songs from the next: four letters and digits of its seed. */
export function takeName(seed : number) : string {
    return (seed >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
}
