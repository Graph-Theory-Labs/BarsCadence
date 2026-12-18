import * as fs from 'node:fs';
import * as path from 'node:path';
import { CompositionModel, MusicIntent, SectionType } from '@barscadence/barsdatamodels';
import { renderOpening } from '@barscadence/barsmusicframework';
import { TEMPLATE_CATALOGUE } from '../../portal/newcomposition/TemplateCatalogue';
import { EndlessSong } from '../EndlessSong';

const TEMPLATE_DIR = path.join(__dirname, '..', '..', '..', 'storage', 'templates');

function template(name : string) : CompositionModel {
    return JSON.parse(fs.readFileSync(path.join(TEMPLATE_DIR, `${name.replace(/ /g, '')}Template.json`), 'utf8'));
}

const STATIONS = TEMPLATE_CATALOGUE.filter((entry) => entry.id !== 'new');

/** The sections a cycle plays, in order. */
function order(song : CompositionModel) {
    return song.songFramework.songBlockIds.map((id) => song.songBlocks.find((section) => section.songBlockId === id)!);
}

function leadSeeds(song : CompositionModel, type : SectionType) : number[] {
    return song.songBlocks.filter((section) => section.sectionType === type)
        .flatMap((section) => Object.values(section.instrumentTracks).flat())
        .filter((block) => block.type === MusicIntent.LEAD)
        .map((block) => block.algorithmOptions.seed as number);
}

describe('EndlessSong', () => {
    it('makes the same cycle whenever it is asked, whatever was asked before', () => {
        const straight = new EndlessSong(template('Rock'), 'Rock', 42).cycle(9);
        const after = new EndlessSong(template('Rock'), 'Rock', 42);
        [3, 0, 12].forEach((index) => after.cycle(index));
        expect(after.cycle(9)).toEqual(straight);
        expect(new EndlessSong(template('Rock'), 'Rock', 43).cycle(9)).not.toEqual(straight);
    });

    it('opens with the intro once, and never plays an outro', () => {
        const song = new EndlessSong(template('Pop'), 'Pop', 7);
        expect(order(song.cycle(0).composition)[0].sectionType).toBe(SectionType.INTRO);
        for (let index = 0; index < 30; index++) {
            const types = order(song.cycle(index).composition).map((section) => section.sectionType);
            expect(types).not.toContain(SectionType.OUTRO);
            if (index > 0) {
                expect(types).not.toContain(SectionType.INTRO);
            }
        }
    });

    it('keeps the chorus\'s melodies through the song and gives its verses new takes', () => {
        const song = new EndlessSong(template('Pop'), 'Pop', 7);
        const cycles = Array.from({ length: 12 }, (_, index) => song.cycle(index).composition);
        const hooks = cycles.map((cycle) => leadSeeds(cycle, SectionType.CHORUS)).filter((seeds) => seeds.length > 0);
        expect(hooks.length).toBeGreaterThan(1);
        hooks.forEach((seeds) => expect(seeds).toEqual(hooks[0]));

        const verses = cycles.map((cycle) => JSON.stringify(leadSeeds(cycle, SectionType.VERSE))).filter((seeds) => seeds !== '[]');
        expect(new Set(verses).size).toBe(verses.length);
    });

    it('wanders in key and tempo, and stays within reach of the template\'s', () => {
        const from = template('Funk');
        const song = new EndlessSong(from, 'Funk', 3);
        const cycles = Array.from({ length: 60 }, (_, index) => song.cycle(index));
        const keys = cycles.map((cycle) => order(cycle.composition)[0].transpose ?? 0);
        expect(new Set(keys).size).toBeGreaterThan(2);
        keys.forEach((key) => expect(Math.abs(key)).toBeLessThanOrEqual(5));
        // Every section of a cycle is in the cycle's key.
        cycles.forEach((cycle, index) => order(cycle.composition).forEach((section) => expect(section.transpose).toBe(keys[index])));

        const base = from.songFramework.songFrameworkMetadata.bpm;
        expect(new Set(cycles.map((cycle) => cycle.bpm)).size).toBeGreaterThan(2);
        cycles.forEach((cycle) => expect(Math.abs(cycle.bpm / base - 1)).toBeLessThanOrEqual(0.11));
    });

    it('renders a cycle with the next one\'s first section after it, which is not the cycle\'s', () => {
        const song = new EndlessSong(template('Jazz'), 'Jazz', 5);
        const cycle = song.cycle(4);
        const ids = cycle.rendering.songFramework.songBlockIds;
        expect(ids.slice(0, cycle.sectionCount)).toEqual(cycle.composition.songFramework.songBlockIds);
        expect(ids).toHaveLength(cycle.sectionCount + 1);
        expect(cycle.composition.songFramework.songBlockIds).not.toContain(ids[ids.length - 1]);
        const next = order(cycle.rendering)[cycle.sectionCount];
        expect(next.sectionType).toBe(order(song.cycle(5).composition)[0].sectionType);
    });

    it.each(STATIONS.map((entry) => [entry.name]))('plays %s on for cycle after cycle', (name) => {
        const song = new EndlessSong(template(name), name, 2026);
        for (let index = 0; index < 10; index++) {
            const cycle = song.cycle(index);
            expect(cycle.sectionCount).toBeGreaterThan(0);
            const opening = renderOpening(cycle.rendering, cycle.sectionCount);
            expect(opening.lengthTicks).toBeGreaterThan(0);
            expect(opening.midi.length).toBeGreaterThan(0);
        }
    });
});
