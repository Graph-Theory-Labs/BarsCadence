import { isAsTakeLeftIt, playsOnAfterReseed, songPartsOf, SongParts } from '../NewTake';

/**
 * The song's parts as the editor's store holds them: a change makes a new object of the part it changes and keeps
 * the others, as immer does.
 */
function song() : SongParts {
    return {
        songFramework: { songFrameworkShortName: 'Rock' },
        songBlocks: [{ songBlockId: 'intro' }],
        chordProgressions: [{ chordProgressionId: 'one' }],
        instruments: [{ instrumentId: 'bass' }],
    } as unknown as SongParts;
}

describe('playsOnAfterReseed', () => {
    it('plays a New take on where the song was playing', () => {
        expect(playsOnAfterReseed('newTake', true)).toBe(true);
    });

    it('leaves a stopped song stopped, and Generate New Song stops one that was playing', () => {
        expect(playsOnAfterReseed('newTake', false)).toBe(false);
        expect(playsOnAfterReseed('generate', true)).toBe(false);
        expect(playsOnAfterReseed('generate', false)).toBe(false);
    });
});

describe('isAsTakeLeftIt', () => {
    it('holds while nothing has changed the song since the take', () => {
        const take = song();
        expect(isAsTakeLeftIt(take, { ...take })).toBe(true);
    });

    it('reads only the song\'s parts from the whole store', () => {
        const take = song();
        const state = { ...take, reseedAllIntents: () => {}, getSongBlockById: () => null };
        expect(songPartsOf(state)).toEqual(take);
        expect(isAsTakeLeftIt(take, songPartsOf(state))).toBe(true);
    });

    it('fails once any part of the song is changed after the take, or put back by an undo', () => {
        const take = song();
        expect(isAsTakeLeftIt(take, { ...take, songBlocks: [...take.songBlocks] })).toBe(false);
        expect(isAsTakeLeftIt(take, { ...take, songFramework: { ...take.songFramework } })).toBe(false);
        expect(isAsTakeLeftIt(take, { ...take, chordProgressions: [...take.chordProgressions] })).toBe(false);
        expect(isAsTakeLeftIt(take, { ...take, instruments: [...take.instruments] })).toBe(false);
    });
});
