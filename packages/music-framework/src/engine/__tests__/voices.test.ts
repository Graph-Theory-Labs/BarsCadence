'use strict';

import { ChordModel, ChordProgressionModel, MusicIntent, RhythmTechnique, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { candidateVoicings, ChoraleSlot, voiceChorale, voiceRanges, Voicing } from "../pitch/counterpoint";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { intent, makeComposition, PIANO_ID, progression, soloComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";
import { Timeline } from "../timeline/Timeline";

const METER = parseTimeSignature("4/4");
const WIDE = { low: 36, high: 84 };

function chord(tonicNote: string, chordType: string, duration: string[] = ["1"]): ChordModel {
    return { tonicNote, chordType, duration: duration as ChordModel["duration"], rootNote: "" };
}

const PROGRESSIONS: ChordProgressionModel[] = [
    progression("cadential", "C", "major", [chord("C", "M"), chord("A", "m"), chord("D", "m"), chord("G", "7"), chord("C", "M"),
        chord("F", "M"), chord("G", "M"), chord("C", "M")]),
    progression("minor", "A", "minor", [chord("A", "m"), chord("D", "m"), chord("E", "7"), chord("A", "m"), chord("F", "M"),
        chord("D", "m"), chord("E", "M"), chord("A", "m")]),
    progression("circle", "C", "major", [chord("C", "maj7"), chord("F", "maj7"), chord("B", "m7b5"), chord("E", "7"), chord("A", "m7"),
        chord("D", "m7"), chord("G", "7"), chord("C", "M")]),
];

function slotsOf(chords: ChordProgressionModel): ChoraleSlot[] {
    const model = makeComposition();
    const timeline = Timeline.forSection({ ...model.songBlocks[0], progressionIds: [chords.chordProgressionId] },
        new Map([[chords.chordProgressionId, chords]]), model.songFramework.songFrameworkMetadata);
    return timeline.harmonies.map((harmony, i) => ({ harmony, cadence: i === timeline.harmonies.length - 1, continues: false }));
}

function parallelPerfects(voicings: Voicing[]): number {
    let count = 0;
    for (let s = 1; s < voicings.length; s++) {
        const [from, to] = [voicings[s - 1], voicings[s]];
        for (let a = 0; a < to.length; a++) {
            for (let b = a + 1; b < to.length; b++) {
                const before = ((from[b] - from[a]) % 12 + 12) % 12;
                const after = ((to[b] - to[a]) % 12 + 12) % 12;
                if (to[a] !== from[a] && to[b] !== from[b] && Math.sign(to[a] - from[a]) === Math.sign(to[b] - from[b])
                    && before === after && (after === 0 || after === 7)) {
                    count++;
                }
            }
        }
    }
    return count;
}

describe("voicings", () => {
    test("every candidate has the bass at the bottom, voices in order and in range, and the root, third and seventh", () => {
        const ranges = voiceRanges(4, 60, WIDE);
        for (const slot of slotsOf(PROGRESSIONS[2])) {
            const candidates = candidateVoicings(slot.harmony, ranges);
            expect(candidates.length).toBeGreaterThan(0);
            for (const voicing of candidates) {
                expect(voicing[0] % 12).toBe(slot.harmony.chord.bassPitchClass);
                voicing.forEach((pitch, voice) => {
                    expect(pitch).toBeGreaterThanOrEqual(ranges[voice].low);
                    expect(pitch).toBeLessThanOrEqual(ranges[voice].high);
                    if (voice > 0) {
                        expect(pitch).toBeGreaterThan(voicing[voice - 1]);
                    }
                });
                const classes = new Set(voicing.map((pitch) => pitch % 12));
                const root = slot.harmony.chord.rootPitchClass;
                for (const pitchClass of slot.harmony.chord.pitchClasses) {
                    if ([0, 3, 4, 10, 11].includes((pitchClass - root + 12) % 12)) {
                        expect(classes.has(pitchClass)).toBe(true);
                    }
                }
            }
        }
    });

    test.each(PROGRESSIONS.map((chords) => [chords.chordProgressionId, chords] as const))(
        "%s: no parallel fifths or octaves, whatever the seed", (_, chords) => {
            const ranges = voiceRanges(4, 60, WIDE);
            for (const seed of [1, 2, 3, 4, 5]) {
                expect(parallelPerfects(voiceChorale(slotsOf(chords), ranges, WIDE, new Rng(seed)))).toBe(0);
            }
        });

    test("the leading tone rises and the seventh falls when a dominant seventh goes home", () => {
        const slots = slotsOf(PROGRESSIONS[0]);
        const chorale = voiceChorale(slots, voiceRanges(4, 60, WIDE), WIDE, new Rng(1));
        // G7 (the fourth chord) to C: B goes up to C, F down to E or D.
        const [from, to] = [chorale[3], chorale[4]];
        from.forEach((pitch, voice) => {
            if (pitch % 12 === 11 && voice === from.length - 1) {
                expect(to[voice]).toBe(pitch + 1);
            }
            if (pitch % 12 === 5) {
                expect([1, 2]).toContain(pitch - to[voice]);
            }
        });
    });
});

/** A Voices block on the piano over the fixture's verse chords (C, Am, F, G) played twice. */
function sing(options: Record<string, string | number>, seed = 3, timeSignature = "4/4"): NoteEvent[] {
    const model = soloComposition([{ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.VOICES, 0, 64, seed, "voices", options) }],
        timeSignature);
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    return buildScore(model).sections[0].intents[0].events;
}

describe("the technique", () => {
    test("stays inside a narrow low instrument, as a cello's, even where a chord needs its ranges widened", () => {
        const model = soloComposition([{ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.VOICES, 0, 64, 3, "voices",
            { voices: "3", register: "low" }) }]);
        model.instruments = model.instruments.map((instrument) => (instrument.instrumentId === PIANO_ID
            ? { ...instrument, gamutDefinition: { lowerBound: "C2", upperBound: "G4" } } as typeof instrument : instrument));
        for (const chords of PROGRESSIONS) {
            model.chordProgressions = [chords];
            model.songBlocks[0].progressionIds = [chords.chordProgressionId];
            const events = buildScore(model).sections[0].intents[0].events;
            expect(events.every((e) => e.pitch >= 36 && e.pitch <= 67)).toBe(true);
        }
    });

    test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("sings in %s, the same every time", (timeSignature) => {
        const events = sing({}, 3, timeSignature);
        expect(events.length).toBeGreaterThan(0);
        expect(sing({}, 3, timeSignature)).toEqual(events);
    });

    test("a chorale: every voice sings from the first chord, and a common tone is held rather than struck again", () => {
        for (const count of ["3", "4"]) {
            const events = sing({ voices: count, motion: 1 });
            expect(events.filter((e) => e.tick === 0).length).toBe(Number(count));
            // Every later chord change strikes at most as many notes as there are voices, and fewer where a tone is held.
            const struck = [1, 2, 3, 4, 5, 6, 7].map((bar) => events.filter((e) => e.tick === bar * METER.barTicks).length);
            expect(struck.every((n) => n <= Number(count))).toBe(true);
            expect(struck.some((n) => n < Number(count))).toBe(true);
        }
    });

    test("more motion moves more: passing tones on the last eighth before a change, and suspensions resolving half way", () => {
        const plain = sing({ motion: 1 });
        const busy = [1, 2, 3, 4, 5].map((seed) => sing({ motion: 10 }, seed));
        expect(busy[0].length).toBeGreaterThan(plain.length);
        const offChange = busy.flat().filter((e) => e.tick % METER.barTicks === METER.barTicks - 240);
        expect(offChange.length).toBeGreaterThan(0);
        // A suspension resolves on the bar's middle, or a quarter into a half bar: somewhere not a change.
        const midBar = busy.flat().filter((e) => e.tick % (METER.barTicks / 2) !== 0 && e.tick % 240 === 0);
        expect(midBar.length).toBeGreaterThan(0);
    });
});
