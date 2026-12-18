import { moreChips } from '../MoreChips';

describe('moreChips', () => {
    // Rock's seven chips on a portrait phone: a row 274 px wide holding 525 px of them
    const row = { clientWidth: 274, scrollWidth: 525 };

    it('has none out of sight where every chip fits', () => {
        expect(moreChips({ scrollLeft: 0, clientWidth: 274, scrollWidth: 274 })).toBeUndefined();
    });

    it('has more after the row scrolled to its start', () => {
        expect(moreChips({ ...row, scrollLeft: 0 })).toBe('after');
    });

    it('has more before the row scrolled to its end', () => {
        expect(moreChips({ ...row, scrollLeft: 525 - 274 })).toBe('before');
    });

    it('has more on both sides of the row scrolled part way', () => {
        expect(moreChips({ ...row, scrollLeft: 120 })).toBe('both');
    });

    it('allows a scroll position a fraction of a pixel short of either end', () => {
        expect(moreChips({ ...row, scrollLeft: 0.5 })).toBe('after');
        expect(moreChips({ ...row, scrollLeft: 525 - 274 - 0.5 })).toBe('before');
    });
});
