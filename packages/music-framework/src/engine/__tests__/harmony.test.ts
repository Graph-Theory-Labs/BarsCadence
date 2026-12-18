'use strict';

import { ChordModel, ChordProgressionModel, HarmonyStyle, MelodyTechnique, MusicIntent, RhythmTechnique, SongBlockModel } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { EngineInputError } from "../errors";
import { clone, intent, LEAD_ID, makeComposition, PIANO_ID, progression, soloComposition, VERSE_ID } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";
import { Timeline } from "../timeline/Timeline";

function chord(tonicNote: string, chordType: string, duration: string[] = ["1"]): ChordModel {
    return { tonicNote, chordType, duration: duration as ChordModel["duration"], rootNote: "" };
}

function timelineOf(progressions: ChordProgressionModel[], style: HarmonyStyle | undefined, timeSignature = "4/4",
    songStyle?: HarmonyStyle): Timeline {
    const model = makeComposition(timeSignature);
    const section: SongBlockModel = {
        ...model.songBlocks[0],
        progressionIds: progressions.map((p) => p.chordProgressionId),
        ...(style ? { harmony: style } : {}),
    };
    return Timeline.forSection(section, new Map(progressions.map((p) => [p.chordProgressionId, p])),
        { ...model.songFramework.songFrameworkMetadata, timeSignature, ...(songStyle ? { harmony: songStyle } : {}) });
}

const POP = progression("pop", "C", "major", [chord("C", "M"), chord("G", "M"), chord("A", "m"), chord("F", "M")]);
const WALTZ = progression("waltz", "G", "major", [chord("G", "M", ["2", "4"]), chord("E", "m", ["2", "4"]),
    chord("A", "m7", ["2", "4"]), chord("D", "7", ["2", "4"])]);
const LONG = progression("long", "F", "major", [chord("G", "m7", ["1", "1"]), chord("C", "7", ["1", "1"]),
    chord("F", "maj7", ["1", "1"]), chord("D", "m", ["1", "1"])]);
const MINOR = progression("minor", "A", "minor", [chord("A", "m"), chord("D", "m"), chord("E", "M"), chord("A", "m")]);

const STYLES: HarmonyStyle[] = ["written", "color", "passing", "jazz"];

test("as written, and by default, the chords are the ones written", () => {
    for (const style of [undefined, "written" as const]) {
        expect(timelineOf([POP], style).harmonies.map((h) => h.chord.symbol)).toEqual(["CM", "GM", "Am", "FM"]);
    }
});

test("color extends the triads and leaves the rhythm of the changes alone", () => {
    const written = timelineOf([POP], "written");
    const colored = timelineOf([POP], "color");
    expect(colored.harmonies.map((h) => h.startTick)).toEqual(written.harmonies.map((h) => h.startTick));
    // The dominant always takes its seventh; every chord keeps its root.
    expect(colored.harmonies[1].chord.symbol).toBe("G7");
    expect(colored.harmonies.map((h) => h.chord.rootPitchClass)).toEqual(written.harmonies.map((h) => h.chord.rootPitchClass));
    expect(colored.harmonies.filter((h) => h.chord.pitchClasses.length > 3).length).toBeGreaterThanOrEqual(3);
});

test("a chord already extended as written keeps its type", () => {
    for (const style of ["color", "passing"] as const) {
        const harmonies = timelineOf([LONG], style).harmonies;
        expect(harmonies.find((h) => h.startTick === 0)!.chord.symbol).toBe("Gm7");
        expect(harmonies.some((h) => h.chord.symbol === "Fmaj7")).toBe(true);
    }
});

test("the section's harmony overrides the song's", () => {
    expect(timelineOf([POP], undefined, "4/4", "color").harmonies[1].chord.symbol).toBe("G7");
    expect(timelineOf([POP], "written", "4/4", "color").harmonies[1].chord.symbol).toBe("GM");
});

describe.each(STYLES)("%s", (style) => {
    const cases: [string, ChordProgressionModel[], string][] = [
        ["pop in 4/4", [POP, POP], "4/4"],
        ["long chords", [LONG], "4/4"],
        ["a minor key", [MINOR, MINOR], "4/4"],
        ["a waltz", [WALTZ, WALTZ], "3/4"],
        ["6/8", [POP], "6/8"],
    ];

    test.each(cases)("%s: the chords still fill the section end to end, the phrases unchanged", (_, progressions, meterText) => {
        const written = timelineOf(progressions, "written", meterText);
        const read = timelineOf(progressions, style, meterText);
        expect(read.lengthTicks).toBe(written.lengthTicks);
        expect(read.phrases).toEqual(written.phrases);
        expect(read.harmonies[0].startTick).toBe(0);
        read.harmonies.forEach((h, i) => {
            expect(h.index).toBe(i);
            expect(h.endTick).toBeGreaterThan(h.startTick);
            if (i > 0) {
                expect(h.startTick).toBe(read.harmonies[i - 1].endTick);
            }
        });
        expect(read.harmonies[read.harmonies.length - 1].endTick).toBe(read.lengthTicks);
    });

    test.each(cases)("%s: every chord change is where one was written or on a strong pulse", (_, progressions, meterText) => {
        const meter = parseTimeSignature(meterText);
        const writtenStarts = new Set(timelineOf(progressions, "written", meterText).harmonies.map((h) => h.startTick));
        const strong = new Set([meter.pulses.find((pulse) => pulse === meter.stepsPerBar / 2) ?? meter.pulses[meter.pulses.length - 1], 0]
            .map((step) => step * meter.stepTicks));
        for (const h of timelineOf(progressions, style, meterText).harmonies) {
            if (!writtenStarts.has(h.startTick)) {
                expect(strong.has(h.startTick % meter.barTicks)).toBe(true);
            }
        }
    });

    test("a progression is read the same way each time it comes round", () => {
        const read = timelineOf([POP, POP, POP], style);
        const pass = (index: number) => read.harmonies
            .filter((h) => h.startTick >= index * 4 * read.meter.barTicks && h.startTick < (index + 1) * 4 * read.meter.barTicks)
            .map((h) => `${h.chord.symbol}@${h.startTick % (4 * read.meter.barTicks)}`);
        // The last pass leads nowhere, so only the first two, which both lead into the progression again, must match.
        expect(pass(1)).toEqual(pass(0));
    });
});

test("each chord added leads into the chord after it", () => {
    for (const style of ["passing", "jazz"] as const) {
        for (const progressions of [[POP, POP], [LONG, LONG], [MINOR, MINOR], [WALTZ, WALTZ]]) {
            const meterText = progressions[0] === WALTZ ? "3/4" : "4/4";
            const writtenStarts = new Set(timelineOf(progressions, "written", meterText).harmonies.map((h) => h.startTick));
            const read = timelineOf(progressions, style, meterText).harmonies;
            read.forEach((h, i) => {
                if (writtenStarts.has(h.startTick)) {
                    return;
                }
                // A suspended dominant resolves on its own root, and that is the chord the resolution carves.
                const previous = read[i - 1];
                if (previous.chord.rootPitchClass === h.chord.rootPitchClass && /sus/.test(previous.chord.symbol)) {
                    return;
                }
                const next = read[i + 1];
                const interval = (h.chord.rootPitchClass - next.chord.rootPitchClass + 12) % 12;
                // A dominant a fifth above (V), a substitute a semitone above, a diminished seventh a semitone below,
                // or the ii of a ii–V, which is followed by its V.
                if (interval === 2) {
                    expect((next.chord.rootPitchClass - read[i + 2].chord.rootPitchClass + 12) % 12).toBe(7);
                } else {
                    expect([7, 1, 11]).toContain(interval);
                }
            });
        }
    }
});

test("passing chords and jazz add chords somewhere in a long enough song", () => {
    for (const style of ["passing", "jazz"] as const) {
        const count = timelineOf([POP, POP, LONG, MINOR, MINOR], style).harmonies.length;
        expect(count).toBeGreaterThan(timelineOf([POP, POP, LONG, MINOR, MINOR], "written").harmonies.length);
    }
});

test("a suspended dominant resolves on its own root within its bar", () => {
    const read = timelineOf([WALTZ, WALTZ, WALTZ, WALTZ], "passing", "3/4").harmonies;
    const suspended = read.filter((h) => /sus/.test(h.chord.symbol));
    expect(suspended.length).toBeGreaterThan(0);
    for (const h of suspended) {
        const next = read[h.index + 1];
        expect(next.chord.rootPitchClass).toBe(h.chord.rootPitchClass);
        expect(next.chord.symbol).not.toMatch(/sus/);
    }
});

test("the bass plays the roots of the chords the band reads", () => {
    const model = soloComposition([{ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.BASS_LINE, 0, 32, 7) }]);
    model.chordProgressions = [clone(POP)];
    model.songBlocks[0].progressionIds = [POP.chordProgressionId];
    model.songBlocks[0].harmony = "passing";
    const progressions = new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p]));
    const timeline = Timeline.forSection(model.songBlocks[0], progressions, model.songFramework.songFrameworkMetadata);
    const events = buildScore(model).sections[0].intents[0].events;
    for (const h of timeline.harmonies) {
        const first = events.find((event) => event.tick === h.startTick);
        expect(first).toBeDefined();
        expect(first!.pitch % 12).toBe(h.chord.bassPitchClass);
    }
});

test("an unknown harmony is refused", () => {
    const model = makeComposition();
    model.songBlocks.find((s) => s.songBlockId === VERSE_ID)!.harmony = "baroque" as HarmonyStyle;
    expect(() => buildScore(model)).toThrow(EngineInputError);
    const song = makeComposition();
    song.songFramework.songFrameworkMetadata.harmony = "baroque" as HarmonyStyle;
    expect(() => buildScore(song)).toThrow(EngineInputError);
});

test("a melody over colored chords keeps its beats out of a semitone's clash with them", () => {
    const model = soloComposition([
        { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 64, 5, "chords", { density: 6 }) },
        { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, 6, "melody", { speed: 6 }) },
    ]);
    model.chordProgressions = [clone(POP)];
    model.songBlocks[0].progressionIds = [POP.chordProgressionId, POP.chordProgressionId];
    model.songFramework.songFrameworkMetadata.harmony = "color";
    const section = buildScore(model).sections[0];
    const chords = section.intents.find((result) => result.instrumentId === PIANO_ID)!.events;
    const melody = section.intents.find((result) => result.instrumentId === LEAD_ID)!.events;
    const beat = parseTimeSignature("4/4").beatTicks;
    const clashes = melody.filter((note) => note.tick % beat === 0 && chords.some((other) =>
        other.tick <= note.tick && note.tick < other.tick + other.durationTicks && [1, 11].includes(((note.pitch - other.pitch) % 12 + 12) % 12)));
    expect(clashes).toEqual([]);
});
