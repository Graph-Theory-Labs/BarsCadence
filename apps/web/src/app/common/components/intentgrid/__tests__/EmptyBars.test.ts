import { emptyBars } from '../EmptyBars';

/** 4/4 counted in eighths: eight to a bar. */
const BAR = 8;

describe('emptyBars', () => {
    it('is every bar of a lane with no blocks', () => {
        expect(emptyBars([], BAR, 4)).toEqual([0, 1, 2, 3]);
    });

    it('is none of a lane that one block fills', () => {
        expect(emptyBars([[0, 32]], BAR, 4)).toEqual([]);
    });

    it('leaves out the bars a block covers', () => {
        expect(emptyBars([[8, 16]], BAR, 4)).toEqual([0, 2, 3]);
        expect(emptyBars([[0, 8], [24, 32]], BAR, 4)).toEqual([1, 2]);
    });

    it('leaves out a bar a block only reaches into', () => {
        // from the last beat of the first bar to the first beat of the third
        expect(emptyBars([[6, 18]], BAR, 4)).toEqual([3]);
        // an eighth into the second bar
        expect(emptyBars([[0, 9]], BAR, 4)).toEqual([2, 3]);
    });

    it('keeps a bar that a block ends at or starts at the edge of', () => {
        expect(emptyBars([[0, 8]], BAR, 2)).toEqual([1]);
        expect(emptyBars([[8, 16]], BAR, 2)).toEqual([0]);
    });

    it('counts bars in the meter given', () => {
        // 3/4, six eighths a bar, with a block over the second bar
        expect(emptyBars([[6, 12]], 6, 3)).toEqual([0, 2]);
    });

    it('is none for a section without bars, or bars without length', () => {
        expect(emptyBars([], BAR, 0)).toEqual([]);
        expect(emptyBars([], 0, 4)).toEqual([]);
    });
});
