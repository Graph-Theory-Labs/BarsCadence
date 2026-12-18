import { markerShiftInPixels, toDevicePixels } from '../PlayheadPosition';

describe('markerShiftInPixels', () => {
    it('stands the marker beside a line at the lanes\' very edge, clear of the track heads', () => {
        expect(markerShiftInPixels(0)).toBe(3.5);
    });

    it('brings it back over the line as the line moves on', () => {
        expect(markerShiftInPixels(1)).toBe(2.5);
        expect(markerShiftInPixels(3)).toBe(0.5);
    });

    it('centres it on a line far enough in for the whole of it to show', () => {
        expect(markerShiftInPixels(3.5)).toBe(0);
        expect(markerShiftInPixels(120)).toBe(0);
    });

    it('keeps it at the edge for a line a few pixels short of it, under the track heads', () => {
        expect(markerShiftInPixels(-2)).toBe(5.5);
    });
});

describe('toDevicePixels', () => {
    it('moves by thirds of a CSS pixel on a screen with three to each', () => {
        expect(toDevicePixels(10.2, 3)).toBeCloseTo(10);
        expect(toDevicePixels(10.4, 3)).toBeCloseTo(10 + 1 / 3);
        expect(toDevicePixels(10.9, 3)).toBeCloseTo(10 + 2 / 3);
    });

    it('moves by whole CSS pixels on a screen with one to each, as before', () => {
        expect(toDevicePixels(10.9, 1)).toBe(10);
    });

    it('takes a ratio it cannot use as one', () => {
        expect(toDevicePixels(10.9, 0)).toBe(10);
    });
});
