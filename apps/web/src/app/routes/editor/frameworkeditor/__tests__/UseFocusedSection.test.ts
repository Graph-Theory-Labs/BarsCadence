import { isSameArrangement, refocusAfterArranging, sectionAtBeat, sectionStartTimestamp } from '../UseFocusedSection';
import { TempoMap } from '../../../../utils/MeterUtils';

jest.mock('../../../../mediaplayer/BarsMediaPlayer', () => ({}));
jest.mock('../../state/UseTempoMap', () => ({}));

describe('sectionAtBeat', () => {
    // an intro of 16 beats, a verse of 32, a chorus of 32
    const sectionBeats = [16, 32, 32];

    it('finds the section a beat falls in', () => {
        expect(sectionAtBeat(sectionBeats, 0)).toBe(0);
        expect(sectionAtBeat(sectionBeats, 15.9)).toBe(0);
        expect(sectionAtBeat(sectionBeats, 40)).toBe(1);
        expect(sectionAtBeat(sectionBeats, 79)).toBe(2);
    });

    it('puts a section boundary in the section that starts there', () => {
        expect(sectionAtBeat(sectionBeats, 16)).toBe(1);
        expect(sectionAtBeat(sectionBeats, 48)).toBe(2);
    });

    it('finds nothing past the end of the song', () => {
        expect(sectionAtBeat(sectionBeats, 80)).toBeNull();
        expect(sectionAtBeat([], 0)).toBeNull();
    });

    it('counts a beat a hair short of a boundary, as a moment turned into beats and back can be, in the section that starts there', () => {
        expect(sectionAtBeat(sectionBeats, 16 - 1e-9)).toBe(1);
        expect(sectionAtBeat(sectionBeats, 15.999)).toBe(0);
    });
});

describe('sectionStartTimestamp', () => {
    // Rock's arrangement, at its 124 bpm, where no section after the first starts on a whole millisecond:
    // intro, verse, chorus, verse, chorus, bridge, chorus
    const sectionBeats = [16, 32, 32, 32, 32, 16, 32];
    const tempoMap = new TempoMap(sectionBeats.map((beats) => ({ beats, bpm: 124 })), '4/4', 124);

    it('puts the playhead in the section chosen, not on the last moment of the one before', () => {
        sectionBeats.forEach((beats, index) => {
            const beat = tempoMap.beatAtMs(sectionStartTimestamp(tempoMap, sectionBeats, index));
            expect(sectionAtBeat(sectionBeats, beat)).toBe(index);
        });
    });

    it('lands on the first beat of the section\'s first bar, as the counter reads it', () => {
        // the chorus after a 4-bar intro and an 8-bar verse starts on bar 13, beat 1
        const beat = Math.floor(tempoMap.beatAtMs(sectionStartTimestamp(tempoMap, sectionBeats, 2)) + 1e-6);
        expect(Math.floor(beat / 4) + 1).toBe(13);
        expect(beat % 4 + 1).toBe(1);
    });

    it('stays within a millisecond of the section\'s start, where the sections run at tempos of their own', () => {
        const tempos = [124, 97, 141];
        const mixed = new TempoMap([16, 32, 32].map((beats, index) => ({ beats, bpm: tempos[index] })), '4/4', 124);
        [16, 32, 32].forEach((beats, index) => {
            const timestamp = sectionStartTimestamp(mixed, [16, 32, 32], index);
            const exact = mixed.msAtBeat([0, 16, 48][index]);
            expect(timestamp).toBeGreaterThanOrEqual(exact);
            expect(timestamp - exact).toBeLessThan(1);
            expect(sectionAtBeat([16, 32, 32], mixed.beatAtMs(timestamp))).toBe(index);
        });
    });
});

describe('refocusAfterArranging', () => {
    // Rock's arrangement: intro, verse, chorus, verse, chorus, bridge, chorus
    const rock = {
        ids: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus'],
        beats: [8, 32, 32, 32, 32, 16, 32],
    };

    it('follows the section in focus to where it was moved, and the playhead with it', () => {
        // the intro dragged below the first chorus, with that chorus in focus
        const moved = { ids: ['verse', 'chorus', 'intro', 'verse', 'chorus', 'bridge', 'chorus'], beats: [32, 32, 8, 32, 32, 16, 32] };
        expect(refocusAfterArranging(rock, moved, 2)).toBe(1);
        // and the intro, in focus, dragged there itself
        expect(refocusAfterArranging(rock, moved, 0)).toBe(2);
    });

    it('keeps to the same play of a section played more than once', () => {
        // the bridge taken out, with the last chorus in focus: still the third chorus, now one earlier
        const noBridge = { ids: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'chorus'], beats: [8, 32, 32, 32, 32, 32] };
        expect(refocusAfterArranging(rock, noBridge, 6)).toBe(5);
        expect(refocusAfterArranging(rock, noBridge, 4)).toBeNull();
    });

    it('follows the section in focus up or down a place as one before it is taken out or put back', () => {
        // the first verse taken out, with the second in focus: that verse, now one earlier
        const oneVerse = { ids: ['intro', 'chorus', 'verse', 'chorus', 'bridge', 'chorus'], beats: [8, 32, 32, 32, 16, 32] };
        expect(refocusAfterArranging(rock, oneVerse, 3)).toBe(2);
        // put back, as an undo does, with that verse in focus: now one later again
        expect(refocusAfterArranging(oneVerse, rock, 2)).toBe(3);
        // and a section before it, with nothing moved
        expect(refocusAfterArranging(rock, oneVerse, 0)).toBeNull();
    });

    it('moves nothing where the section in focus is where it was and starts on the same beat', () => {
        // a section added at the end
        const added = { ids: [...rock.ids, 'verse'], beats: [...rock.beats, 32] };
        expect(refocusAfterArranging(rock, added, 2)).toBeNull();
        // a later section made longer
        expect(refocusAfterArranging(rock, { ids: rock.ids, beats: [8, 32, 32, 32, 32, 32, 32] }, 2)).toBeNull();
    });

    it('chooses the section in focus again where an earlier one changed length, so the playhead is at its start', () => {
        expect(refocusAfterArranging(rock, { ids: rock.ids, beats: [16, 32, 32, 32, 32, 16, 32] }, 2)).toBe(2);
    });

    it('goes to the section now at its place, or the last, where the play in focus has gone', () => {
        // the added verse undone while in focus
        const added = { ids: [...rock.ids, 'verse'], beats: [...rock.beats, 32] };
        expect(refocusAfterArranging(added, rock, 7)).toBe(6);
        // the first verse removed while in focus: the chorus after it, not the other verse
        const oneVerse = { ids: ['intro', 'chorus', 'verse', 'chorus', 'bridge', 'chorus'], beats: [8, 32, 32, 32, 16, 32] };
        expect(refocusAfterArranging(rock, oneVerse, 1)).toBe(1);
        // the bridge removed while in focus: the chorus after it moves up into its place
        const noBridge = { ids: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'chorus'], beats: [8, 32, 32, 32, 32, 32] };
        expect(refocusAfterArranging(rock, noBridge, 5)).toBe(5);
        // the last section removed while in focus: the one before it
        expect(refocusAfterArranging(rock, { ids: rock.ids.slice(0, 6), beats: rock.beats.slice(0, 6) }, 6)).toBe(5);
    });

    it('has nowhere to go in an arrangement with no sections, and nowhere to come from', () => {
        expect(refocusAfterArranging(rock, { ids: [], beats: [] }, 3)).toBeNull();
        // the first section put into an empty song: the focus stays at the first
        expect(refocusAfterArranging({ ids: [], beats: [] }, { ids: ['verse'], beats: [32] }, 0)).toBeNull();
    });
});

describe('isSameArrangement', () => {
    it('compares the sections and their lengths, not the arrays that hold them', () => {
        expect(isSameArrangement({ ids: ['a', 'b'], beats: [8, 16] }, { ids: ['a', 'b'], beats: [8, 16] })).toBe(true);
        expect(isSameArrangement({ ids: ['a', 'b'], beats: [8, 16] }, { ids: ['b', 'a'], beats: [8, 16] })).toBe(false);
        expect(isSameArrangement({ ids: ['a', 'b'], beats: [8, 16] }, { ids: ['a', 'b'], beats: [8, 24] })).toBe(false);
        expect(isSameArrangement({ ids: ['a'], beats: [8] }, { ids: ['a', 'a'], beats: [8, 8] })).toBe(false);
    });
});
