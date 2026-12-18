import { sectionChoices, usesLabel } from '../SectionChoices';

const section = (songBlockId : string, songBlockShortName : string) => ({ songBlockId, songBlockShortName });

/** Rock's sections, and its arrangement of them. */
const ROCK = [section('intro', 'Intro'), section('verse', 'Verse'), section('chorus', 'Chorus'), section('bridge', 'Bridge')];
const ROCK_ARRANGEMENT = ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus'];

describe('sectionChoices', () => {
    it('offers every section, in the order the song lists them', () => {
        expect(sectionChoices(ROCK, ROCK_ARRANGEMENT).map((choice) => choice.name)).toEqual(['Intro', 'Verse', 'Chorus', 'Bridge']);
    });

    it('counts how many times the arrangement plays each', () => {
        expect(sectionChoices(ROCK, ROCK_ARRANGEMENT).map((choice) => choice.uses)).toEqual([1, 2, 3, 1]);
    });

    it('offers a section the arrangement does not play yet', () => {
        const choices = sectionChoices([...ROCK, section('new', 'Unnamed Section')], ROCK_ARRANGEMENT);

        expect(choices[4]).toEqual({ songBlockId: 'new', name: 'Unnamed Section', uses: 0 });
    });

    it('tells apart two sections with the same name by their ids', () => {
        const choices = sectionChoices([section('a', 'Verse'), section('b', 'Verse')], ['b', 'b']);

        expect(choices).toEqual([
            { songBlockId: 'a', name: 'Verse', uses: 0 },
            { songBlockId: 'b', name: 'Verse', uses: 2 },
        ]);
    });

    it('is empty for a song without sections', () => {
        expect(sectionChoices([], [])).toEqual([]);
    });
});

describe('usesLabel', () => {
    it('says a section is not in the song yet', () => {
        expect(usesLabel(0)).toBe('Not in the song yet');
    });

    it('says how many times the song plays one', () => {
        expect(usesLabel(1)).toBe('In the song once');
        expect(usesLabel(2)).toBe('In the song twice');
        expect(usesLabel(3)).toBe('In the song 3 times');
        expect(usesLabel(12)).toBe('In the song 12 times');
    });
});
