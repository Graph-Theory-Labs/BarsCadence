import { arrangeAnnouncements, rowIndex } from '../ArrangeAnnouncements';

// rows as the list knows them: a section's id, then its place
const row = (id : string, index : number) => ({ id: `${id}_${index}` }) as any;

describe('arrangeAnnouncements', () => {
    const names = ['Intro', 'Verse', 'Chorus', 'Verse', 'Chorus', 'Bridge', 'Chorus'];
    const announce = arrangeAnnouncements(names);
    const intro = row('0f4d031f-2e6e-4654-a0e4-656cda9e2c88', 0);

    it('names the section picked up and its place', () => {
        expect(announce.onDragStart({ active: intro })).toBe('Picked up Intro, at position 1 of 7.');
    });

    it('says which place it is over as it moves, once for each', () => {
        announce.onDragStart({ active: intro });
        // its own place, as it is picked up, is said by the words for that
        expect(announce.onDragOver({ active: intro, over: intro })).toBeUndefined();
        expect(announce.onDragOver({ active: intro, over: row('0c3427ac', 2) })).toBe('Intro is over position 3 of 7.');
        expect(announce.onDragOver({ active: intro, over: row('0c3427ac', 2) })).toBeUndefined();
        expect(announce.onDragOver({ active: intro, over: intro })).toBe('Intro is over position 1 of 7.');
        expect(announce.onDragOver({ active: intro, over: null })).toBe('Intro is no longer over the list.');
    });

    it('says where it was put', () => {
        expect(announce.onDragEnd({ active: intro, over: row('0c3427ac', 2) })).toBe('Moved Intro to position 3 of 7.');
        expect(announce.onDragEnd({ active: intro, over: intro })).toBe('Put Intro down where it was, at position 1 of 7.');
        expect(announce.onDragCancel({ active: intro, over: null })).toBe('Put Intro back at position 1 of 7.');
    });

    it('never reads out an id', () => {
        const said = [announce.onDragStart({ active: intro }), announce.onDragEnd({ active: intro, over: row('0c3427ac', 6) })].join(' ');
        expect(said).not.toMatch(/0f4d031f|0c3427ac|_/);
    });
});

describe('rowIndex', () => {
    it('reads a row\'s place from its id', () => {
        expect(rowIndex('0f4d031f-2e6e-4654-a0e4-656cda9e2c88_4')).toBe(4);
    });
});
