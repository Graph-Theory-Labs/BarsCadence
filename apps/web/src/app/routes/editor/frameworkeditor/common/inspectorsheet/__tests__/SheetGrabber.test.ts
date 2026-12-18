import { GRABBER_COMMIT_IN_PIXELS, GRABBER_DRAG_THRESHOLD_IN_PIXELS, GRABBER_FLICK_SPEED, grabberRelease,
    releaseVelocity } from '../SheetGrabber';

// a half sheet on a phone held upright
const HALF = 341;
const FULL = 552;

describe('grabberRelease', () => {
    it('takes the sheet up to full when dragged up far enough, from either height', () => {
        expect(grabberRelease(-150, 0, 'half', HALF)).toBe('full');
        expect(grabberRelease(-150, 0, 'full', FULL)).toBe('full');
    });

    it('takes the sheet down a step when dragged down far enough: full to half, half away', () => {
        expect(grabberRelease(150, 0, 'full', FULL)).toBe('half');
        expect(grabberRelease(150, 0, 'half', HALF)).toBe('closed');
    });

    it('leaves a finger that moves no further than the threshold to tap, as before', () => {
        expect(grabberRelease(0, 0, 'half', HALF)).toBeNull();
        expect(grabberRelease(GRABBER_DRAG_THRESHOLD_IN_PIXELS, 2, 'half', HALF)).toBeNull();
        expect(grabberRelease(-GRABBER_DRAG_THRESHOLD_IN_PIXELS, -2, 'full', FULL)).toBeNull();
    });

    it('puts the sheet back where it was after a short, slow drag, so a slipped tap does not close it', () => {
        expect(grabberRelease(14, 0.1, 'half', HALF)).toBe('half');
        expect(grabberRelease(GRABBER_COMMIT_IN_PIXELS, 0, 'half', HALF)).toBe('half');
        expect(grabberRelease(-40, -0.2, 'half', HALF)).toBe('half');
        expect(grabberRelease(40, 0, 'full', FULL)).toBe('full');
    });

    it('counts a drag just past 60 px', () => {
        expect(grabberRelease(GRABBER_COMMIT_IN_PIXELS + 1, 0, 'half', HALF)).toBe('closed');
        expect(grabberRelease(-GRABBER_COMMIT_IN_PIXELS - 1, 0, 'half', HALF)).toBe('full');
    });

    it('counts a drag past a quarter of a sheet shorter than four times 60 px', () => {
        expect(grabberRelease(51, 0, 'half', 200)).toBe('closed');
        expect(grabberRelease(49, 0, 'half', 200)).toBe('half');
    });

    it('takes a flick on however short the drag, the way it is flicked', () => {
        expect(grabberRelease(20, GRABBER_FLICK_SPEED, 'half', HALF)).toBe('closed');
        expect(grabberRelease(20, GRABBER_FLICK_SPEED, 'full', FULL)).toBe('half');
        expect(grabberRelease(-20, -GRABBER_FLICK_SPEED, 'half', HALF)).toBe('full');
        // pulled down a long way, then flicked back up
        expect(grabberRelease(120, -1, 'half', HALF)).toBe('full');
    });
});

describe('releaseVelocity', () => {
    it('is how fast the finger went over its last 100 ms', () => {
        const samples = [{ at: 0, time: 0 }, { at: 10, time: 100 }, { at: 30, time: 150 }, { at: 70, time: 200 }];
        expect(releaseVelocity(samples)).toBe(0.6);
    });

    it('is nothing for a finger that stopped before it let go', () => {
        expect(releaseVelocity([{ at: 0, time: 0 }, { at: 80, time: 60 }, { at: 80, time: 400 }])).toBe(0);
    });

    it('is nothing for a press with no move', () => {
        expect(releaseVelocity([{ at: 10, time: 0 }])).toBe(0);
        expect(releaseVelocity([])).toBe(0);
    });
});
