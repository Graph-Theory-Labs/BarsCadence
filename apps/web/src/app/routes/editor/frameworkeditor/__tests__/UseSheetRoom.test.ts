import { scrollToClearSheet, sheetPlacement } from '../UseSheetRoom';

describe('scrollToClearSheet', () => {
    // a portrait phone: the lanes start at 180 under the sticky header, the half sheet's top edge is at 276,
    // and a row is 72 px tall
    const lanesTop = 180;
    const sheetTop = 276;

    it('leaves a row alone that is in view above the sheet', () => {
        expect(scrollToClearSheet({ top: 182, bottom: 254 }, lanesTop, sheetTop)).toBeNull();
    });

    it('scrolls a row under the sheet up until it ends 12 px above the sheet', () => {
        expect(scrollToClearSheet({ top: 470, bottom: 542 }, lanesTop, sheetTop)).toBe(542 - (276 - 12));
        // only partly under it
        expect(scrollToClearSheet({ top: 230, bottom: 302 }, lanesTop, sheetTop)).toBe(302 - 264);
    });

    it('scrolls a row partly under the sticky header down into view', () => {
        expect(scrollToClearSheet({ top: 150, bottom: 222 }, lanesTop, sheetTop)).toBe(-30);
    });

    it('shows a row taller than the space above the sheet from its top', () => {
        expect(scrollToClearSheet({ top: 300, bottom: 420 }, lanesTop, sheetTop)).toBe(120);
    });

    it('leaves the grid alone where the sheet covers all the lanes, as at its full height', () => {
        expect(scrollToClearSheet({ top: 300, bottom: 352 }, 182, 64)).toBeNull();
    });

    it('scrolls a row below the bottom of the grid up into it, where the sheet is beside the grid', () => {
        // a phone on its side: the lanes start at 182, and the grid ends at the screen's bottom, 352
        expect(scrollToClearSheet({ top: 182, bottom: 234 }, 182, 352)).toBeNull();
        expect(scrollToClearSheet({ top: 338, bottom: 390 }, 182, 352)).toBe(390 - (352 - 12));
    });
});

describe('sheetPlacement', () => {
    it('gives the grid room as tall as a sheet over its bottom, and keeps what it shows above the sheet', () => {
        // a phone upright: the half sheet spans the screen above the transport
        expect(sheetPlacement({ top: 276, left: 0, height: 511 }, { right: 393, bottom: 787 }))
            .toEqual({ room: 511, keepAbove: 276 });
    });

    it('gives the grid no room for a panel beside it, and keeps what it shows above the grid\'s bottom', () => {
        // a phone on its side: the panel stands right of the grid, which ends where the panel begins
        expect(sheetPlacement({ top: 64, left: 312, height: 288 }, { right: 312, bottom: 352 }))
            .toEqual({ room: 0, keepAbove: 352 });
        // and where the two edges meet at a fraction of a pixel
        expect(sheetPlacement({ top: 64, left: 311.5, height: 288 }, { right: 312.25, bottom: 352 }))
            .toEqual({ room: 0, keepAbove: 352 });
    });

    it('takes a panel over part of the grid for a sheet over it', () => {
        expect(sheetPlacement({ top: 64, left: 312, height: 288 }, { right: 672, bottom: 352 }))
            .toEqual({ room: 288, keepAbove: 64 });
    });
});
