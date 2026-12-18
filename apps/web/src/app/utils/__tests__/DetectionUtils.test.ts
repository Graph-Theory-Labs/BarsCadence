import { DetectionUtils } from '../DetectionUtils';

/** A window with just what the check reads: whether the pointer is coarse, and the screen's size. */
function onScreen(coarse : boolean, width : number, height : number) {
    (globalThis as any).window = {
        matchMedia: (query : string) => ({ matches: query === '(pointer: coarse)' && coarse }),
        screen: { width, height },
    };
}

afterEach(() => {
    delete (globalThis as any).window;
});

describe('isPhone', () => {
    it('is a phone held upright', () => {
        onScreen(true, 390, 844);
        expect(DetectionUtils.isPhone()).toBe(true);
    });

    it('is a phone held on its side', () => {
        onScreen(true, 844, 390);
        expect(DetectionUtils.isPhone()).toBe(true);
    });

    it('is not a tablet, even the smallest', () => {
        onScreen(true, 744, 1133);
        expect(DetectionUtils.isPhone()).toBe(false);
    });

    it('is not a desktop window, however narrow', () => {
        onScreen(false, 1728, 1117);
        expect(DetectionUtils.isPhone()).toBe(false);
    });

    it('is not a small laptop screen with a mouse', () => {
        onScreen(false, 390, 844);
        expect(DetectionUtils.isPhone()).toBe(false);
    });
});
