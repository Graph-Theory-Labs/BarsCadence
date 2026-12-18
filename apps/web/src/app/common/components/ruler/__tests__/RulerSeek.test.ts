'use strict';

import { rulerSeekBeat, RulerSeekInput } from '../RulerSeek';

// A four-bar section of 4/4 that starts on the song's third bar, drawn at 10 px a beat.
const SECTION : RulerSeekInput = {
    xInPixels: 0,
    beatWidthInPixels: 10,
    startingMeasureNumber: 2,
    numberOfMeasures: 4,
    beatsPerMeasure: 4,
    snap: 'none',
};

describe('rulerSeekBeat', () => {
    test('a press is the beat under it, counted from the start of the song', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 0 })).toBe(8);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 25 })).toBe(10.5);
    });

    test('a press on a bar line is that bar, not the beat before it', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 80 })).toBe(16);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 80, snap: 'bar' })).toBe(16);
    });

    test('snapping to bars, a press goes to the nearest bar line', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 77, snap: 'bar' })).toBe(16);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 59, snap: 'bar' })).toBe(12);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 61, snap: 'bar' })).toBe(16);
    });

    test('snapping to bars, a press near the end stays on the section\'s last bar', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 158, snap: 'bar' })).toBe(20);
    });

    test('snapping to beats, a press goes to the nearest beat line', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 24, snap: 'beat' })).toBe(10);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 26, snap: 'beat' })).toBe(11);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 0, snap: 'beat' })).toBe(8);
    });

    test('snapping to beats, a press near the end stays on the section\'s last beat', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 158, snap: 'beat' })).toBe(23);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 400, snap: 'beat' })).toBe(23);
    });

    test('a press outside the ruler is held to the section', () => {
        expect(rulerSeekBeat({ ...SECTION, xInPixels: -6 })).toBe(8);
        expect(rulerSeekBeat({ ...SECTION, xInPixels: 400 })).toBe(24);
    });
});
