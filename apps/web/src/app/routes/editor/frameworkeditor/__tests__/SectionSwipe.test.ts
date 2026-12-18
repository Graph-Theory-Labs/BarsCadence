import { SWIPE_COMMIT_IN_PIXELS, SWIPE_FLICK_IN_PIXELS, SWIPE_FLICK_SPEED, SWIPE_LOCK_IN_PIXELS, swipeDirection,
    swipeFollow, swipeStep, swipeTarget } from '../SectionSwipe';

describe('swipeDirection', () => {
    it('settles nothing while the finger is within a tap\'s slip', () => {
        expect(swipeDirection(0, 0)).toBeNull();
        expect(swipeDirection(SWIPE_LOCK_IN_PIXELS, 0)).toBeNull();
        expect(swipeDirection(-6, 6)).toBeNull();
    });

    it('calls a finger going more across than up or down a swipe, either way', () => {
        expect(swipeDirection(SWIPE_LOCK_IN_PIXELS + 1, 0)).toBe('sideways');
        expect(swipeDirection(-12, 8)).toBe('sideways');
        expect(swipeDirection(9, -7)).toBe('sideways');
    });

    it('leaves a finger going up or down, or as much up as across, to scroll the grid', () => {
        expect(swipeDirection(0, 11)).toBe('vertical');
        expect(swipeDirection(4, -12)).toBe('vertical');
        expect(swipeDirection(8, 8)).toBe('vertical');
    });
});

describe('swipeStep', () => {
    it('goes on to the next section for a swipe to the left, and back for one to the right', () => {
        expect(swipeStep(-120, 0, 0)).toBe(1);
        expect(swipeStep(120, 0, 0)).toBe(-1);
    });

    it('counts a slow swipe from 60 px', () => {
        expect(swipeStep(-SWIPE_COMMIT_IN_PIXELS, 0, -0.1)).toBe(1);
        expect(swipeStep(-SWIPE_COMMIT_IN_PIXELS + 1, 0, -0.1)).toBeNull();
        expect(swipeStep(SWIPE_COMMIT_IN_PIXELS - 1, 0, 0)).toBeNull();
    });

    it('counts a flick from 30 px, the way the swipe goes', () => {
        expect(swipeStep(-SWIPE_FLICK_IN_PIXELS, 0, -SWIPE_FLICK_SPEED)).toBe(1);
        expect(swipeStep(SWIPE_FLICK_IN_PIXELS, 0, SWIPE_FLICK_SPEED)).toBe(-1);
        expect(swipeStep(-SWIPE_FLICK_IN_PIXELS + 1, 0, -1)).toBeNull();
        expect(swipeStep(-40, 0, -SWIPE_FLICK_SPEED + 0.01)).toBeNull();
    });

    it('counts only a swipe within 45° of level, as the lanes follow one', () => {
        expect(swipeStep(-100, 60, 0)).toBe(1);
        expect(swipeStep(-100, 99, 0)).toBe(1);
        expect(swipeStep(-40, 25, -1)).toBe(1);
        expect(swipeStep(-100, 100, 0)).toBeNull();
        expect(swipeStep(100, -120, 0)).toBeNull();
        expect(swipeStep(-40, 45, -1)).toBeNull();
    });

    it('counts any swipe the lanes were left following as it let go, however it began', () => {
        // locked sideways at 40° (12 across, 10 down), and let go there, 72 across and 60 down
        expect(swipeDirection(-12, 10)).toBe('sideways');
        expect(swipeStep(-72, 60, 0)).toBe(1);
        // but not one that went on to wander more up or down than across
        expect(swipeStep(-72, 80, 0)).toBeNull();
    });

    it('takes a swipe flicked back against the drag nowhere, however far it went', () => {
        expect(swipeStep(-150, 0, 0.6)).toBeNull();
        expect(swipeStep(150, 0, -0.6)).toBeNull();
    });

    it('takes a press that went nowhere across nowhere', () => {
        expect(swipeStep(0, 0, 0)).toBeNull();
    });
});

describe('swipeTarget', () => {
    it('is the next section or the one before', () => {
        expect(swipeTarget(2, 1, 7)).toBe(3);
        expect(swipeTarget(2, -1, 7)).toBe(1);
    });

    it('is nothing past the first section or the last', () => {
        expect(swipeTarget(0, -1, 7)).toBeNull();
        expect(swipeTarget(6, 1, 7)).toBeNull();
        expect(swipeTarget(0, 1, 1)).toBeNull();
    });
});

describe('swipeFollow', () => {
    it('follows the finger all the way where a section is coming in that way', () => {
        expect(swipeFollow(-140, 2, 7)).toBe(-140);
        expect(swipeFollow(90, 2, 7)).toBe(90);
        expect(swipeFollow(-140, 0, 7)).toBe(-140);
        expect(swipeFollow(140, 6, 7)).toBe(140);
    });

    it('gives only a little past either end, and less the further the finger goes', () => {
        const first = swipeFollow(60, 0, 7);
        const further = swipeFollow(200, 0, 7);
        expect(first).toBeGreaterThan(0);
        expect(first).toBeLessThan(30);
        expect(further).toBeGreaterThan(first);
        expect(further - first).toBeLessThan(200 - 60);
        expect(swipeFollow(10000, 0, 7)).toBeLessThanOrEqual(48);
        expect(swipeFollow(-60, 6, 7)).toBeCloseTo(-first);
    });

    it('leaves the lanes where they are for a finger back where it started', () => {
        expect(swipeFollow(0, 0, 1)).toBe(0);
    });
});
