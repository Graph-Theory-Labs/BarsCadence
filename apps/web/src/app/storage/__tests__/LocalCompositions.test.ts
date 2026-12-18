// The store at model version 2, with a step from version 1 that renames the song.
jest.mock('../CompositionMigrations', () => {
    const actual = jest.requireActual('../CompositionMigrations');
    const migrations = {
        1: (composition : any) => ({ ...composition, songFramework: { ...composition.songFramework, songFrameworkShortName: composition.songFramework.songFrameworkShortName + ' (upgraded)' } }),
    };
    return {
        ...actual,
        MODEL_VERSION: 2,
        MIGRATIONS: migrations,
        upgradeComposition: (composition : unknown, fromVersion : unknown) => actual.upgradeComposition(composition, fromVersion, 2, migrations),
    };
});

import { LocalCompositionStore } from '../LocalCompositions';

const KEY = 'bars.compositions.v1';
const DAY = 24 * 60 * 60 * 1000;

function fakeLocalStorage(initial : Record<string, unknown>) {
    const items = new Map<string, string>([[KEY, JSON.stringify(initial)]]);
    (globalThis as any).localStorage = {
        getItem: (key : string) => items.get(key) ?? null,
        setItem: (key : string, value : string) => { items.set(key, value); },
        removeItem: (key : string) => { items.delete(key); },
    };
    return { stored: () => JSON.parse(items.get(KEY) as string) };
}

const daysAgo = (days : number) => new Date(Date.now() - days * DAY).toISOString();

function entry(id : string, modelVersion : number, editedDaysAgo = 1, name = id) {
    return {
        compositionId: id,
        dateCreated: daysAgo(40),
        dateLastEdited: daysAgo(editedDaysAgo),
        modelVersion,
        composition: { songFramework: { songFrameworkShortName: name, songDescription: '' }, instruments: [] },
    };
}

describe('LocalCompositionStore', () => {
    test('a song stored by an older version is upgraded and written back at the current one', () => {
        const storage = fakeLocalStorage({ old: entry('old', 1, 1, 'Waltz') });
        const store = new LocalCompositionStore();
        expect(store.list().map((item) => item.compositionName)).toEqual(['Waltz (upgraded)']);
        expect(storage.stored().old.modelVersion).toBe(2);
        expect(storage.stored().old.composition.songFramework.songFrameworkShortName).toBe('Waltz (upgraded)');
        expect(storage.stored().old.dateLastEdited).toBe(store.get('old')?.dateLastEdited);
    });

    test('a song from a newer version is kept as it is but not listed, even after other writes', () => {
        const future = entry('future', 3);
        const storage = fakeLocalStorage({ future, current: entry('current', 2) });
        const store = new LocalCompositionStore();
        expect(store.list().map((item) => item.compositionId)).toEqual(['current']);
        expect(store.get('future')).toBeNull();

        store.remove('current');
        expect(storage.stored()).toEqual({ future });
    });

    test('a song left unedited for 30 days is dropped, whatever its version', () => {
        const storage = fakeLocalStorage({ stale: entry('stale', 2, 31), staleFuture: entry('staleFuture', 3, 31), fresh: entry('fresh', 2, 29) });
        const store = new LocalCompositionStore();
        expect(store.list().map((item) => item.compositionId)).toEqual(['fresh']);
        expect(Object.keys(storage.stored())).toEqual(['fresh']);
    });

    test('the list says when each song expires and whether a file keeps it', () => {
        fakeLocalStorage({ song: entry('song', 2, 25) });
        const store = new LocalCompositionStore();
        const [item] = store.list();
        expect(Date.parse(item.expiresAt) - Date.parse(item.dateLastEdited)).toBe(30 * DAY);
        expect(item.savedSinceEdited).toBe(false);

        store.markSavedToFile('song');
        expect(store.list()[0].savedSinceEdited).toBe(true);
    });

    test('an edit after the file was saved needs saving again, and keeps when it was saved', () => {
        fakeLocalStorage({ song: entry('song', 2, 25) });
        const store = new LocalCompositionStore();
        store.markSavedToFile('song');
        const savedAt = store.get('song')?.dateSavedToFile;

        jest.useFakeTimers({ now: Date.now() + 1000 });
        store.save('song', store.get('song')!.composition);
        jest.useRealTimers();
        expect(store.get('song')?.dateSavedToFile).toBe(savedAt);
        expect(store.list()[0].savedSinceEdited).toBe(false);
    });
});
