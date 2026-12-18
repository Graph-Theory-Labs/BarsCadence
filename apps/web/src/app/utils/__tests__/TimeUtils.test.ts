import { TimeUtils } from '../TimeUtils';

describe('TimeUtils.timeUntil', () => {
    const now = new Date('2026-09-19T12:00:00Z');
    const later = (hours : number) => new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();

    test.each([
        [-5, 'today'],
        [0, 'today'],
        [3, 'tomorrow'],
        [24, 'tomorrow'],
        [25, 'in 2 days'],
        [24 * 7, 'in 7 days'],
    ])('%i hours away is %s', (hours, expected) => {
        expect(TimeUtils.timeUntil(later(hours), now)).toBe(expected);
    });
});
