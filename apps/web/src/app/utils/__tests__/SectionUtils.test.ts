import { BaseIntentBlockModel, ChordProgressionModel, SongBlockModel } from '@barscadence/barsdatamodels';
import { fitIntentsToSection, sectionLengthInEighths } from '../SectionUtils';

const progression = (id : string, durations : string[][]) => ({
    chordProgressionId: id,
    chordProgressionMetadata: { tonic: 'C', scale: 'major', shortName: id },
    chordSequence: durations.map((duration) => ({ tonicNote: 'C', chordType: 'M', rootNote: '', duration })),
}) as ChordProgressionModel;
const intent = (id : string, start : number, duration : number) =>
    ({ intentBlockId: id, startingEightNoteNumber: start, durationInEightNotes: duration }) as BaseIntentBlockModel;
const section = (progressionIds : string[]) =>
    ({ songBlockId: 's', songBlockShortName: 's', progressionIds, instrumentTracks: {} }) as unknown as SongBlockModel;

describe('SectionUtils', () => {
    const fourBars = progression('four', [['1'], ['1'], ['1'], ['1']]);
    const twoBarsOfThree = progression('three', [['2', '4'], ['2', '4']]);

    test('a section lasts as long as its chords, repeats included', () => {
        expect(sectionLengthInEighths(section(['four']), [fourBars])).toBe(32);
        expect(sectionLengthInEighths(section(['four', 'four']), [fourBars])).toBe(64);
        expect(sectionLengthInEighths(section(['three']), [twoBarsOfThree])).toBe(12);
        expect(sectionLengthInEighths(section([]), [fourBars])).toBe(0);
        expect(sectionLengthInEighths(section(['missing']), [fourBars])).toBe(0);
    });

    test('blocks past the end are dropped and blocks across it end there', () => {
        const fitted = fitIntentsToSection({ piano: [intent('a', 0, 16), intent('b', 16, 32), intent('c', 40, 8)] }, 32);
        expect(fitted.piano.map((i) => [i.intentBlockId, i.startingEightNoteNumber, i.durationInEightNotes]))
            .toEqual([['a', 0, 16], ['b', 16, 16]]);
    });

    test('blocks that fit are left as they are', () => {
        const tracks = { piano: [intent('a', 0, 32)] };
        expect(fitIntentsToSection(tracks, 32).piano[0]).toBe(tracks.piano[0]);
    });

    test('a section with no chords keeps its blocks', () => {
        const tracks = { piano: [intent('a', 0, 32)] };
        expect(fitIntentsToSection(tracks, 0)).toBe(tracks);
    });
});
