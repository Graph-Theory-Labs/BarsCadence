'use strict';

import { BaseDuration, CompositionModel, DrumKitComponent, DrumKitTechnique, MusicIntent, TECHNIQUE_SCHEMAS,
    TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore, renderComposition } from "../Engine";
import { NoteEvent } from "../score/Score";
import { applyFeel } from "../rhythm/articulate";
import { metricWeight, parseTimeSignature } from "../timeline/Meter";
import { DRUMS_ID, intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";
import { durationsToTicks } from "../time/Ticks";

const METERS = TIME_SIGNATURE_OPTIONS.map((option) => option.value);

/** One bar of each meter as the durations a chord would carry. */
const BAR: { [meter: string]: BaseDuration[] } = {
    "2/4": ["2"],
    "3/4": ["2", "4"],
    "4/4": ["1"],
    "5/4": ["1", "4"],
    "6/8": ["2", "4"],
    "7/8": ["2", "4", "8"],
    "12/8": ["1", "2"],
};

const INSTRUMENT_FOR: { [type in MusicIntent]: string } = {
    [MusicIntent.LEAD]: LEAD_ID,
    [MusicIntent.RHYTHM]: PIANO_ID,
    [MusicIntent.DRUM_KIT]: DRUMS_ID,
};

/** Four bars of the meter, one chord a bar, with the intents given filling them. */
function inMeter(meter: string, intents: { type: MusicIntent; technique: string; options?: Record<string, number | string> }[]): CompositionModel {
    const barEighths = durationsToTicks(BAR[meter]) / 240;
    const model = soloComposition(intents.map((spec, i) => ({
        instrumentId: INSTRUMENT_FOR[spec.type],
        intent: intent(spec.type, spec.technique, 0, barEighths * 4, 20 + i, `i${i}`, spec.options ?? {}),
    })), meter);
    const progression = model.chordProgressions.find((p) => p.chordProgressionId === "p-verse")!;
    progression.chordSequence = progression.chordSequence.map((chord) => ({ ...chord, duration: BAR[meter] }));
    model.songBlocks[0].progressionIds = ["p-verse"];
    return model;
}

function eventsOf(model: CompositionModel, intentId: string): NoteEvent[] {
    return buildScore(model).sections[0].intents.find((result) => result.intentId === intentId)!.events;
}

test("every chord bar in the test is one bar of its meter", () => {
    for (const meter of METERS) {
        expect(durationsToTicks(BAR[meter])).toBe(parseTimeSignature(meter).barTicks);
    }
});

test("each meter is felt in its pulses", () => {
    const pulses = (meter: string) => parseTimeSignature(meter).pulses;
    expect(pulses("4/4")).toEqual([0, 4, 8, 12]);
    expect(pulses("3/4")).toEqual([0, 4, 8]);
    expect(pulses("2/4")).toEqual([0, 4]);
    expect(pulses("5/4")).toEqual([0, 4, 8, 12, 16]);
    expect(pulses("6/8")).toEqual([0, 6]);
    expect(pulses("12/8")).toEqual([0, 6, 12, 18]);
    expect(pulses("7/8")).toEqual([0, 4, 8]);
});

test("the second accent halves the bar, and 5/4 is felt 3 + 2", () => {
    const weights = (meter: string) => {
        const parsed = parseTimeSignature(meter);
        return parsed.pulses.map((step) => metricWeight(parsed, step));
    };
    expect(weights("4/4")).toEqual([1, 0.5, 0.75, 0.5]);
    expect(weights("3/4")).toEqual([1, 0.5, 0.5]);
    expect(weights("5/4")).toEqual([1, 0.5, 0.5, 0.75, 0.5]);
    expect(weights("6/8")).toEqual([1, 0.75]);
    expect(weights("12/8")).toEqual([1, 0.5, 0.75, 0.5]);
    expect(weights("7/8")).toEqual([1, 0.5, 0.5]);
    // The eighths inside a group of three are the offbeats of 6/8.
    const six = parseTimeSignature("6/8");
    expect([2, 4, 8, 10].map((step) => metricWeight(six, step))).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(metricWeight(six, 1)).toBe(0.1);
});

describe.each(METERS)("in %s", (meter) => {
    test.each(TECHNIQUE_SCHEMAS.map((schema) => [schema.id, schema.intentType] as const))("%s plays inside its block", (technique, type) => {
        const model = inMeter(meter, [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE },
            ...(type === MusicIntent.DRUM_KIT ? [] : [{ type, technique }])]);
        const results = buildScore(model).sections[0].intents;
        for (const result of results) {
            expect(result.events.length).toBeGreaterThan(0);
            for (const event of result.events) {
                expect(event.tick).toBeGreaterThanOrEqual(result.startTick);
                expect(event.tick + event.durationTicks).toBeLessThanOrEqual(result.endTick);
            }
        }
        expect(renderComposition(model).midi.length).toBeGreaterThan(0);
    });

    test("the groove plays a bar from the library, the same every bar", () => {
        const hits = eventsOf(inMeter(meter, [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE,
            options: { genre: "rock", intensity: 5, complexity: 3, fills: "none", humanize: "off" } }]), "i0");
        const { barTicks } = parseTimeSignature(meter);
        const bar = (n: number) => hits.filter((hit) => hit.tick >= n * barTicks && hit.tick < (n + 1) * barTicks
            && hit.pitch !== DrumKitComponent.CYMBAL_1).map((hit) => `${hit.pitch}@${hit.tick - n * barTicks}`);
        expect(bar(1).length).toBeGreaterThan(0);
        expect(bar(2)).toEqual(bar(1));
        expect(bar(1)).toContain(`${DrumKitComponent.KICK}@0`);
    });
});

test("a named beat plays in its own meter and is passed over in another", () => {
    const waltz = { genre: "rock", pattern: "waltz", fills: "none", humanize: "off" };
    const inThree = eventsOf(inMeter("3/4", [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE, options: waltz }]), "i0");
    const snares = inThree.filter((hit) => hit.pitch === DrumKitComponent.SNARE && hit.tick < 1440).map((hit) => hit.tick);
    expect(snares).toEqual([480, 960]);

    const auto = { genre: "rock", fills: "none", humanize: "off" };
    const inFour = (options: Record<string, string>) =>
        eventsOf(inMeter("4/4", [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE, options }]), "i0");
    expect(inFour(waltz)).toEqual(inFour(auto));
});

test("a fill in 6/8 is phrased in threes over the last group of eighths", () => {
    const hits = eventsOf(inMeter("6/8", [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE,
        options: { genre: "rock", intensity: 5, fills: "section", humanize: "off" } }]), "i0");
    const lastBar = 3 * 1440;
    const normal = eventsOf(inMeter("6/8", [{ type: MusicIntent.DRUM_KIT, technique: DrumKitTechnique.GROOVE,
        options: { genre: "rock", intensity: 5, fills: "none", humanize: "off" } }]), "i0");
    const tail = (events: NoteEvent[]) => JSON.stringify(events.filter((hit) => hit.tick >= lastBar + 720));
    expect(tail(hits)).not.toEqual(tail(normal));
    // Before the fill's group, the bar is the pattern.
    const head = (events: NoteEvent[]) => JSON.stringify(events.filter((hit) => hit.tick >= lastBar && hit.tick < lastBar + 720));
    expect(head(hits)).toEqual(head(normal));
});

test("swing leaves 6/8 alone and moves the offbeats of 3/4", () => {
    const offbeat = [{ tick: 240, durationTicks: 120, pitch: 60, velocity: 0.8 }];
    expect(applyFeel(offbeat, parseTimeSignature("6/8"), "swing")[0].tick).toBe(240);
    expect(applyFeel(offbeat, parseTimeSignature("3/4"), "swing")[0].tick).toBeGreaterThan(240);
});

test("a bass walking in 6/8 steps on the pulses, not every eighth", () => {
    const notes = eventsOf(inMeter("6/8", [{ type: MusicIntent.RHYTHM, technique: "bass-line",
        options: { style: "walking", lockToKick: "off" } }]), "i0");
    expect(notes.map((note) => note.tick % 1440).every((tick) => tick === 0 || tick === 720)).toBe(true);
});
