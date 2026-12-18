import * as fs from 'node:fs';
import * as path from 'node:path';
import { CompositionModel } from '@barscadence/barsdatamodels';
import { renderComposition } from '@barscadence/barsmusicframework';
import { TEMPLATE_CATALOGUE } from '../../portal/newcomposition/TemplateCatalogue';
import { EVERY_STATION, songFrom, songSeed, templateFor } from '../RadioStation';

const TEMPLATE_DIR = path.join(__dirname, '..', '..', '..', 'storage', 'templates');

/** The templates as the radio loads them, by the name each file is saved under. */
function template(name : string) : CompositionModel {
    return JSON.parse(fs.readFileSync(path.join(TEMPLATE_DIR, `${name.replace(/ /g, '')}Template.json`), 'utf8'));
}

const STATIONS = TEMPLATE_CATALOGUE.filter((entry) => entry.id !== 'new');
const IDS = STATIONS.map((entry) => entry.id);

function seedsOf(song : CompositionModel) : number[] {
    return song.songBlocks.flatMap((section) => Object.values(section.instrumentTracks).flat())
        .map((block) => block.algorithmOptions.seed as number);
}

describe('songFrom', () => {
    it('makes the same song from the same seed, and another from another', () => {
        const jazz = template('Jazz');
        expect(songFrom(jazz, 'Jazz', 7)).toEqual(songFrom(jazz, 'Jazz', 7));
        expect(seedsOf(songFrom(jazz, 'Jazz', 7))).not.toEqual(seedsOf(songFrom(jazz, 'Jazz', 8)));
    });

    it('leaves the template as it was', () => {
        const jazz = template('Jazz');
        const before = JSON.stringify(jazz);
        songFrom(jazz, 'Jazz', 7);
        expect(JSON.stringify(jazz)).toBe(before);
    });

    it('gives every block a new take and keeps the tempo near the template\'s', () => {
        const rock = template('Rock');
        const song = songFrom(rock, 'Rock', 11);
        const fresh = seedsOf(song);
        const original = seedsOf(rock);
        expect(fresh).toHaveLength(original.length);
        expect(fresh.filter((seed, index) => seed === original[index])).toHaveLength(0);

        const ratio = song.songFramework.songFrameworkMetadata.bpm / rock.songFramework.songFrameworkMetadata.bpm;
        expect(ratio).toBeGreaterThan(0.9);
        expect(ratio).toBeLessThan(1.1);
    });

    it('moves the song\'s key, its progressions\' keys and every chord together', () => {
        const pop = template('Pop');
        const tonicOf = (song : CompositionModel) => song.songFramework.songFrameworkMetadata.tonicNote;
        // Some seed moves the key; the song's own key is among the moves, so not every one does.
        const seed = Array.from({ length: 40 }, (_, index) => index).find((candidate) => tonicOf(songFrom(pop, 'Pop', candidate)) !== tonicOf(pop));
        expect(seed).toBeDefined();
        const song = songFrom(pop, 'Pop', seed as number);
        song.chordProgressions.forEach((progression, index) => {
            const from = pop.chordProgressions[index];
            expect(progression.chordProgressionMetadata.tonic !== from.chordProgressionMetadata.tonic)
                .toBe(tonicOf(song) !== tonicOf(pop));
            expect(progression.chordSequence.map((chord) => chord.chordType)).toEqual(from.chordSequence.map((chord) => chord.chordType));
            progression.chordSequence.forEach((chord, at) => {
                expect(chord.tonicNote).not.toBe(from.chordSequence[at].tonicNote);
            });
        });
    });

    it.each(STATIONS.map((entry) => [entry.name]))('writes %s songs the engine renders, with no double sharps or flats', (name) => {
        const from = template(name);
        for (let take = 0; take < 8; take++) {
            const song = songFrom(from, name, songSeed(1234, take));
            const notes = song.chordProgressions.flatMap((progression) => [progression.chordProgressionMetadata.tonic,
                ...progression.chordSequence.flatMap((chord) => [chord.tonicNote, chord.rootNote ?? ''])]);
            expect(notes.filter((note) => /##|bb|x/.test(note))).toEqual([]);
            // The template's own key, or one the editor's picker offers.
            const tonic = song.songFramework.songFrameworkMetadata.tonicNote;
            expect(tonic === from.songFramework.songFrameworkMetadata.tonicNote || /^[A-G]$/.test(tonic)).toBe(true);

            const rendered = renderComposition(song);
            expect(rendered.midi.length).toBeGreaterThan(0);
            expect(Object.keys(rendered.instrumentTracks).sort()).toEqual(song.instruments.map((instrument) => instrument.instrumentId).sort());
        }
    });
});

describe('templateFor', () => {
    it('keeps a template\'s station to that template', () => {
        expect([0, 1, 2].map((index) => templateFor('jazz', IDS, 99, index))).toEqual(['jazz', 'jazz', 'jazz']);
    });

    it('plays every template once before any comes round again', () => {
        const round = IDS.map((_, index) => templateFor(EVERY_STATION, IDS, 99, index));
        expect([...round].sort()).toEqual([...IDS].sort());
        const next = IDS.map((_, index) => templateFor(EVERY_STATION, IDS, 99, IDS.length + index));
        expect(next).not.toEqual(round);
    });

    it('is the same order for the same session', () => {
        expect(templateFor(EVERY_STATION, IDS, 5, 3)).toBe(templateFor(EVERY_STATION, IDS, 5, 3));
    });
});
