'use strict';

import { metricWeight, parseTimeSignature } from "../timeline/Meter";
import { Timeline } from "../timeline/Timeline";
import { durationToTicks, PPQ } from "../time/Ticks";
import { makeComposition, VERSE_ID } from "../testing/fixtures";
import { EngineInputError } from "../errors";

test("durations are integers at 480 ppq, triplets included", () => {
    expect(durationToTicks("4")).toBe(480);
    expect(durationToTicks("8")).toBe(240);
    expect(durationToTicks("8t")).toBe(160);
    expect(durationToTicks("16t")).toBe(80);
    expect(durationToTicks("d4")).toBe(720);
    expect(durationToTicks("1")).toBe(1920);
    expect(() => durationToTicks("5" as never)).toThrow(EngineInputError);
});

test("4/4 weights the downbeat, then beat three, then the backbeats, then offbeats", () => {
    const meter = parseTimeSignature("4/4");
    expect(meter.stepsPerBar).toBe(16);
    expect(metricWeight(meter, 0)).toBe(1);
    expect(metricWeight(meter, 8)).toBe(0.75);
    expect(metricWeight(meter, 4)).toBe(0.5);
    expect(metricWeight(meter, 12)).toBe(0.5);
    expect(metricWeight(meter, 2)).toBe(0.25);
    expect(metricWeight(meter, 1)).toBe(0.1);
});

test("3/4 and 6/8 have a grid too", () => {
    const three = parseTimeSignature("3/4");
    expect(three.stepsPerBar).toBe(12);
    expect(metricWeight(three, 4)).toBe(0.5);

    const six = parseTimeSignature("6/8");
    expect(six.beatTicks).toBe(PPQ / 2);
    expect(six.stepsPerBeat).toBe(2);
    expect(six.stepsPerBar).toBe(12);
    expect(metricWeight(six, 6)).toBe(0.75);
    expect(() => parseTimeSignature("4/3")).toThrow(EngineInputError);
});

test("a section's timeline knows its chords, phrases, and functions", () => {
    const model = makeComposition();
    const progressions = new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p]));
    const section = model.songBlocks.find((s) => s.songBlockId === VERSE_ID)!;
    const timeline = Timeline.forSection(section, progressions, model.songFramework.songFrameworkMetadata);

    expect(timeline.lengthTicks).toBe(4 * 4 * PPQ);
    expect(timeline.steps.length).toBe(64);
    expect(timeline.harmonies.map((h) => h.chord.symbol)).toEqual(["CM", "Am", "FM", "GM"]);
    expect(timeline.harmonies.map((h) => h.harmonicFunction)).toEqual(["tonic", "tonic", "predominant", "dominant"]);
    expect(timeline.phrases).toMatchObject([{ startBar: 0, length: 4, letter: "0", cadence: false }]);
    expect(timeline.phraseStartsAt(0)).toBe(true);
    expect(timeline.phraseEndsAt(4 * 4 * PPQ)).toBe(true);
    expect(timeline.phraseEndsAt(2 * 4 * PPQ)).toBe(false);
    expect(timeline.harmonyAt(5 * PPQ).chord.symbol).toBe("Am");
    expect(timeline.harmonyAt(99999).chord.symbol).toBe("GM");
    expect(timeline.stepsBetween(0, PPQ * 4).length).toBe(16);
    expect(timeline.steps[16].isChordStart).toBe(true);
    expect(timeline.steps[17].isChordStart).toBe(false);
});

test("a section without chords is refused", () => {
    const model = makeComposition();
    const section = { ...model.songBlocks[0], progressionIds: [] };
    expect(() => Timeline.forSection(section, new Map(), model.songFramework.songFrameworkMetadata))
        .toThrow(EngineInputError);
});
