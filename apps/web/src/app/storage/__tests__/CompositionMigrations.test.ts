import { Migrations, MIGRATIONS, MODEL_VERSION, upgradeComposition } from '../CompositionMigrations';

/** Three versions of a toy shape: v1 has `bpm`, v2 renames it `tempo`, v3 adds `meter`. */
const steps : Migrations = {
    1: ({ bpm, ...rest }) => ({ ...rest, tempo: bpm }),
    2: (composition) => ({ ...composition, meter: '4/4' }),
};

describe('upgradeComposition', () => {
    test('every version before the current one has a step forward', () => {
        for (let version = 1; version < MODEL_VERSION; version++) {
            expect(MIGRATIONS[version]).toBeInstanceOf(Function);
        }
    });

    test('a composition at the current version comes back as it is', () => {
        const composition = { songFramework: {} };
        expect(upgradeComposition(composition, 3, 3, steps)).toEqual({ composition });
    });

    test('an old composition runs through every step in order', () => {
        expect(upgradeComposition({ bpm: 120 }, 1, 3, steps)).toEqual({ composition: { tempo: 120, meter: '4/4' } });
        expect(upgradeComposition({ tempo: 90 }, 2, 3, steps)).toEqual({ composition: { tempo: 90, meter: '4/4' } });
    });

    test('the composition passed in is left as it was', () => {
        const original = { bpm: 120, nested: { a: 1 } };
        const mutating : Migrations = { 1: (composition) => { (composition.nested as { a : number }).a = 2; return composition; } };
        upgradeComposition(original, 1, 2, mutating);
        expect(original).toEqual({ bpm: 120, nested: { a: 1 } });
    });

    test('a composition from a newer version is refused as newer', () => {
        expect(upgradeComposition({}, 4, 3, steps)).toEqual({ refused: 'NEWER' });
    });

    test('a version with no way forward, or no version at all, is refused', () => {
        expect(upgradeComposition({}, 1, 3, { 2: steps[2] })).toEqual({ refused: 'UNKNOWN' });
        expect(upgradeComposition({}, undefined, 3, steps)).toEqual({ refused: 'UNKNOWN' });
        expect(upgradeComposition({}, 1.5, 3, steps)).toEqual({ refused: 'UNKNOWN' });
        expect(upgradeComposition(null, 1, 3, steps)).toEqual({ refused: 'UNKNOWN' });
    });

    test('a step that fails refuses the composition rather than half-upgrading it', () => {
        const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const failing : Migrations = { ...steps, 2: () => { throw new Error('no'); } };
        expect(upgradeComposition({ bpm: 1 }, 1, 3, failing)).toEqual({ refused: 'UNKNOWN' });
        spy.mockRestore();
    });
});
