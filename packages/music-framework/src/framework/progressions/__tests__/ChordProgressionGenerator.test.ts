'use strict';

import { SynthesizeChordProgressionParams } from "../ChordProgressionGenerator";
import { ChordProgressionGenerator, ChordProgressionGeneratorParams } from "../ChordProgressionGenerator";

function getChordProgressionGenerator() : ChordProgressionGenerator {
    const ChordProgressionGeneratorParams : ChordProgressionGeneratorParams = {
        scale: "C major"
    };
    const chordProgressionGenerator : ChordProgressionGenerator = new ChordProgressionGenerator(ChordProgressionGeneratorParams);
    return chordProgressionGenerator;
}

test('basic four chords in C major', () => {
    const CHORD_QUANTITY : number = 4;
    const SCALE_USED = "diminished";
    const TONIC_NOTE_USED = "C";

    const chordProgressionGenerator : ChordProgressionGenerator = getChordProgressionGenerator();

    const synthesizeChordProgresionParams : SynthesizeChordProgressionParams = {
        chordQuantity: CHORD_QUANTITY,
        scale: SCALE_USED,
        tonic: TONIC_NOTE_USED,
        barCount: 4,
        timeSignature: "4/4",
        durationSpread: [['1'],['1'],['1'],['1']]
    };
    const chordProgressionModel = chordProgressionGenerator.synthesizeChordProgression(synthesizeChordProgresionParams);

    expect(chordProgressionModel.chordProgressionMetadata.scale).toBe(SCALE_USED);
    expect(chordProgressionModel.chordProgressionMetadata.tonic).toBe(TONIC_NOTE_USED);

    expect(chordProgressionModel.chordSequence.length).toBe(CHORD_QUANTITY);

    for (let chordModel of chordProgressionModel.chordSequence) {
        expect(chordModel.tonicNote).not.toBe(null);
        expect(chordModel.chordType).not.toBe(null);
    }
});

test('basic four chords in conplex scale', () => {
    const CHORD_QUANTITY : number = 7;
    const SCALE_USED = "iwato";
    const TONIC_NOTE_USED = "F";

    const chordProgressionGenerator : ChordProgressionGenerator = getChordProgressionGenerator();

    const synthesizeChordProgresionParams : SynthesizeChordProgressionParams = {
        chordQuantity: CHORD_QUANTITY,
        scale: SCALE_USED,
        tonic: TONIC_NOTE_USED,
        barCount: 4,
        timeSignature: "4/4",
        durationSpread: [['1'],['2'],['4'],['4'],['2'],['2'],['1']]
    };
    const chordProgressionModel = chordProgressionGenerator.synthesizeChordProgression(synthesizeChordProgresionParams);

    expect(chordProgressionModel.chordProgressionMetadata.scale).toBe(SCALE_USED);
    expect(chordProgressionModel.chordProgressionMetadata.tonic).toBe(TONIC_NOTE_USED);

    expect(chordProgressionModel.chordSequence.length).toBe(CHORD_QUANTITY);

    for (let chordModel of chordProgressionModel.chordSequence) {
        expect(chordModel.tonicNote).not.toBe(null);
        expect(chordModel.chordType).not.toBe(null);
    }
});

describe('the song\'s meter', () => {
    const synthesize = (params : Partial<SynthesizeChordProgressionParams>) => getChordProgressionGenerator().synthesizeChordProgression({
        chordQuantity: 4, scale: "major", tonic: "C", barCount: 4, timeSignature: "4/4", ...params,
    });
    const lengths = (model : ReturnType<typeof synthesize>) => model.chordSequence.map((chord) => chord.duration.join('+'));

    test('chord lengths that fill the bars of 6/8 are kept, simplified', () => {
        const model = synthesize({ timeSignature: "6/8", barCount: 2, chordQuantity: 2,
            durationSpread: [['8', '8', '8', '8', '8', '8'], ['2', '4']] });
        expect(lengths(model)).toEqual(['2+4', '2+4']);
    });

    test('chord lengths that do not fill the bars of the meter are refused', () => {
        // Six quarters is two bars of 6/8, not one.
        expect(() => synthesize({ timeSignature: "6/8", barCount: 1, chordQuantity: 1, durationSpread: [['2', '2', '2']] })).toThrow(/bars of 6\/8/);
        expect(() => synthesize({ timeSignature: "3/4", barCount: 1, chordQuantity: 1, durationSpread: [['1']] })).toThrow(/bars of 3\/4/);
        expect(() => synthesize({ chordQuantity: 4, durationSpread: [['1'], ['1']] })).toThrow(/2 chords, not 4/);
    });

    test('without lengths the chords share the bars evenly, in the meter\'s beat', () => {
        expect(lengths(synthesize({ timeSignature: "12/8", barCount: 2, chordQuantity: 4 }))).toEqual(['2+4', '2+4', '2+4', '2+4']);
        expect(lengths(synthesize({ timeSignature: "3/4", barCount: 2, chordQuantity: 4 }))).toEqual(['2', '4', '2', '4']);
        // Seven eighths of 7/8 over two chords: the first takes the eighth left over.
        expect(lengths(synthesize({ timeSignature: "7/8", barCount: 1, chordQuantity: 2 }))).toEqual(['2', '4+8']);
        // Fewer chords than bars take whole bars: two chords over four bars of 6/8.
        expect(lengths(synthesize({ timeSignature: "6/8", barCount: 4, chordQuantity: 2 }))).toEqual(['1+2', '1+2']);
    });

    test('an unusual scale still gets every chord asked for', () => {
        // Some degrees of iwato have no chord that fits; the generator used to skip them now and then.
        for (let run = 0; run < 200; run++) {
            const model = getChordProgressionGenerator().synthesizeChordProgression({
                chordQuantity: 7, scale: "iwato", tonic: "F", barCount: 4, timeSignature: "4/4" });
            expect(model.chordSequence).toHaveLength(7);
        }
    });

    test('asking for more chords than beats gives one a beat', () => {
        expect(lengths(synthesize({ timeSignature: "3/4", barCount: 1, chordQuantity: 4 }))).toEqual(['4', '4', '4']);
        expect(lengths(synthesize({ timeSignature: "6/8", barCount: 1, chordQuantity: 9 }))).toEqual(['8', '8', '8', '8', '8', '8']);
    });
});
