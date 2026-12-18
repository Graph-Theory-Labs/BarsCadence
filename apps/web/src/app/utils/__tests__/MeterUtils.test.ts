import { BaseIntentBlockModel, ChordProgressionModel, DurationUtils, SongBlockModel } from '@barscadence/barsdatamodels';
import { millisecondsPerBeat, parseMeter, rescaleSong, TempoMap } from '../MeterUtils';

const chord = (duration : string[]) => ({ tonicNote: 'C', chordType: 'M', rootNote: '', duration }) as ChordProgressionModel['chordSequence'][number];
const progression = (durations : string[][]) : ChordProgressionModel => ({
    chordProgressionId: 'p',
    chordProgressionMetadata: { tonic: 'C', scale: 'major', shortName: 'p' },
    chordSequence: durations.map(chord),
});
const intent = (id : string, start : number, duration : number) => ({
    intentBlockId: id, startingEightNoteNumber: start, durationInEightNotes: duration,
}) as BaseIntentBlockModel;
const section = (intents : BaseIntentBlockModel[]) => ({
    songBlockId: 's', songBlockShortName: 's', progressionIds: ['p'], instrumentTracks: { piano: intents },
}) as unknown as SongBlockModel;

const eighths = (progression : ChordProgressionModel) =>
    progression.chordSequence.map((c) => DurationUtils.divideDurationByBaseDuration(c.duration, '8'));

describe('MeterUtils', () => {
    test('a grid column is a written beat, measured in eighths', () => {
        expect(parseMeter('4/4')).toEqual({ beatsPerBar: 4, beatUnit: 4, eighthsPerBeat: 2, eighthsPerBar: 8 });
        expect(parseMeter('6/8')).toEqual({ beatsPerBar: 6, beatUnit: 8, eighthsPerBeat: 1, eighthsPerBar: 6 });
        expect(parseMeter('7/8').eighthsPerBar).toBe(7);
    });

    test('the tempo counts quarters, so an eighth-note column is half as long', () => {
        expect(millisecondsPerBeat(120, '4/4')).toBe(500);
        expect(millisecondsPerBeat(120, '3/4')).toBe(500);
        expect(millisecondsPerBeat(120, '6/8')).toBe(250);
    });

    test('a bar a chord stays a bar a chord', () => {
        const song = { chordProgressions: [progression([['1'], ['1'], ['1'], ['1']])], songBlocks: [] };
        expect(eighths(rescaleSong(song, '4/4', '3/4').chordProgressions[0])).toEqual([6, 6, 6, 6]);
        expect(eighths(rescaleSong(song, '4/4', '7/8').chordProgressions[0])).toEqual([7, 7, 7, 7]);
        expect(rescaleSong(song, '4/4', '6/8').chordProgressions[0].chordSequence[0].duration).toEqual(['2', '4']);
    });

    test('half-bar chords land on the new meter\'s beats', () => {
        const song = { chordProgressions: [progression([['2'], ['2']])], songBlocks: [] };
        // Half of a 3/4 bar is a beat and a half; the change rounds to a beat.
        const three = eighths(rescaleSong(song, '4/4', '3/4').chordProgressions[0]);
        expect(three.reduce((a, b) => a + b)).toBe(6);
        expect(three.every((length) => length % 2 === 0)).toBe(true);
        expect(eighths(rescaleSong(song, '4/4', '6/8').chordProgressions[0])).toEqual([3, 3]);
    });

    test('a chord squeezed to nothing is dropped, and the bar keeps its length', () => {
        const song = { chordProgressions: [progression([['2', '4', '8'], ['8']])], songBlocks: [] };
        const rescaled = eighths(rescaleSong(song, '4/4', '3/4').chordProgressions[0]);
        expect(rescaled).toEqual([6]);
    });

    test('blocks keep their bars, land on beats, keep at least a beat, and never overlap', () => {
        const song = { chordProgressions: [], songBlocks: [section([intent('a', 0, 8), intent('b', 8, 16), intent('c', 24, 1)])] };
        const [a, b, c] = rescaleSong(song, '4/4', '3/4').songBlocks[0].instrumentTracks.piano;
        expect([a.startingEightNoteNumber, a.durationInEightNotes]).toEqual([0, 6]);
        expect([b.startingEightNoteNumber, b.durationInEightNotes]).toEqual([6, 12]);
        expect([c.startingEightNoteNumber, c.durationInEightNotes]).toEqual([18, 2]);
    });

    test('going there and back gives the song back when nothing had to round', () => {
        const song = {
            chordProgressions: [progression([['1'], ['2'], ['2']])],
            songBlocks: [section([intent('a', 0, 8), intent('b', 8, 8)])],
        };
        const round = rescaleSong(rescaleSong(song, '4/4', '2/4'), '2/4', '4/4');
        expect(eighths(round.chordProgressions[0])).toEqual([8, 4, 4]);
        expect(round.songBlocks[0].instrumentTracks.piano.map((i) => [i.startingEightNoteNumber, i.durationInEightNotes]))
            .toEqual([[0, 8], [8, 8]]);
    });

    test('the same bar length and beat changes nothing', () => {
        const song = { chordProgressions: [progression([['1']])], songBlocks: [] };
        expect(rescaleSong(song, '4/4', '4/4')).toBe(song);
    });
});

describe('TempoMap', () => {
    test('one tempo is a straight line', () => {
        const map = new TempoMap([{ beats: 16, bpm: 120 }], '4/4', 120);
        expect(map.msAtBeat(4)).toBe(2000);
        expect(map.beatAtMs(2000)).toBe(4);
    });

    test('each section runs at its own tempo', () => {
        // Four bars of 4/4 at 120, then four at 60.
        const map = new TempoMap([{ beats: 16, bpm: 120 }, { beats: 16, bpm: 60 }], '4/4', 120);
        expect(map.msAtBeat(16)).toBe(8000);
        expect(map.msAtBeat(20)).toBe(12000);
        expect(map.beatAtMs(12000)).toBe(20);
        expect(map.beatAtMs(8000)).toBe(16);
    });

    test('an eighth-note column lasts an eighth of the section\'s quarter-note tempo', () => {
        const map = new TempoMap([{ beats: 12, bpm: 120 }, { beats: 12, bpm: 90 }], '6/8', 120);
        expect(map.msAtBeat(12)).toBe(3000);
        expect(map.msAtBeat(18)).toBeCloseTo(3000 + 6 * (60000 / 90 / 2));
    });

    test('past the end the last tempo carries on, and an empty song uses the song\'s tempo', () => {
        const map = new TempoMap([{ beats: 4, bpm: 60 }], '4/4', 120);
        expect(map.msAtBeat(8)).toBe(8000);
        expect(new TempoMap([], '4/4', 120).msAtBeat(4)).toBe(2000);
    });

    test('beats and milliseconds convert back and forth', () => {
        const map = new TempoMap([{ beats: 12, bpm: 100 }, { beats: 8, bpm: 140 }, { beats: 20, bpm: 72 }], '4/4', 100);
        for (const beat of [0, 3.5, 12, 15, 20, 31.25, 45]) {
            expect(map.beatAtMs(map.msAtBeat(beat))).toBeCloseTo(beat);
        }
    });
});
