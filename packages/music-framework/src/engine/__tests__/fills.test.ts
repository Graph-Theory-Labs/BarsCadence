'use strict';

import { DrumKitComponent, DrumKitTechnique, MusicIntent, SectionType, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { buildFill, FLAM_TICKS } from "../rhythm/fillBuilder";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { DRUMS_ID, intent, makeComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const { KICK, SNARE, HI_HAT, RACK_TOM_1, RACK_TOM_2, FLOOR_TOM_1 } = DrumKitComponent;
const DOWN_THE_KIT = [SNARE, RACK_TOM_1, RACK_TOM_2, FLOOR_TOM_1];

/** A four-bar verse of drums alone, humanizing off, filling at the section's end. */
function drums(options: Record<string, string | number>, seed = 3, timeSignature = "4/4"): NoteEvent[] {
    const model = makeComposition(timeSignature);
    model.songFramework.songBlockIds = ["verse"];
    model.songBlocks = [{ ...model.songBlocks[0], sectionType: SectionType.VERSE, instrumentTracks: {
        [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 32, seed, "groove",
            { humanize: "off", fills: "section", pattern: "auto", ...options })],
    } }];
    return buildScore(model).sections[0].intents[0].events;
}

test("fills come from the library by default, as before", () => {
    for (const seed of [1, 2, 3]) {
        expect(drums({ fillsFrom: "library" }, seed)).toEqual(drums({}, seed));
    }
});

test("a built fill starts on a pulse, holds the groove off, and runs down the kit", () => {
    const meter = parseTimeSignature("4/4");
    const lastBar = 3 * meter.barTicks;
    for (const seed of [1, 2, 3, 4]) {
        const events = drums({ fillsFrom: "built", intensity: 9, complexity: 4 }, seed);
        const fill = events.filter((e) => e.tick >= lastBar && DOWN_THE_KIT.includes(e.pitch));
        expect(fill.length).toBeGreaterThan(0);
        // A whole-bar fill at intensity 9: no hi-hat in the bar, the drums in order down the kit.
        expect(events.filter((e) => e.tick >= lastBar && e.pitch === HI_HAT)).toEqual([]);
        const order = fill.map((e) => DOWN_THE_KIT.indexOf(e.pitch));
        expect(order.every((index, i) => i === 0 || index >= order[i - 1])).toBe(true);
        expect(new Set(order).size).toBe(4);
        // It opens with the kick, on a pulse.
        expect(events.some((e) => e.tick === lastBar && e.pitch === KICK)).toBe(true);
    }
});

test("a built fill grows louder and ends on an accent", () => {
    const fill = buildFill(parseTimeSignature("4/4"), 9, 4, "rock", false, false, new Rng(1));
    const hitsIn = (from: number, to: number) => Object.entries(fill.voices)
        .filter(([component]) => Number(component) !== KICK)
        .flatMap(([, voice]) => [...voice!.slice(from, to)].filter((char) => char !== "."));
    expect(hitsIn(0, 4).every((char) => char === "o")).toBe(true);
    expect(hitsIn(12, 16).every((char) => char === "X")).toBe(true);
});

test("its length follows intensity: the last pulse, half the bar, the whole bar, a pulse more building up", () => {
    const meter = parseTimeSignature("4/4");
    const length = (intensity: number, light = false, long = false) => buildFill(meter, intensity, 4, "rock", light, long, new Rng(1)).steps;
    expect(length(2)).toBe(4);
    expect(length(5)).toBe(8);
    expect(length(9)).toBe(16);
    expect(length(5, false, true)).toBe(12);
    expect(length(9, true)).toBe(4);
});

test("a busy built fill flams into its last pulse: a soft grace hit just before the accent, on the same drum", () => {
    const events = drums({ fillsFrom: "built", intensity: 9, complexity: 8 });
    const graces = events.filter((e) => e.durationTicks === FLAM_TICKS);
    expect(graces.length).toBeGreaterThan(0);
    for (const grace of graces) {
        const accent = events.find((e) => e.tick === grace.tick + FLAM_TICKS && e.pitch === grace.pitch);
        expect(accent).toBeDefined();
        expect(accent!.velocity).toBeGreaterThan(grace.velocity);
    }
});

test("a jazz fill stays on the snare, and a busy metal one runs the kick under it", () => {
    const meter = parseTimeSignature("4/4");
    const jazz = buildFill(meter, 9, 4, "jazz", false, false, new Rng(1));
    expect(Object.keys(jazz.voices).map(Number).sort()).toEqual([KICK, SNARE].sort());
    const metal = buildFill(meter, 5, 7, "metal", false, false, new Rng(1));
    expect([...metal.voices[KICK]!].filter((char) => char !== ".").length).toBe(metal.steps);
});

test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("builds fills in %s, starting on a pulse, the same every time", (timeSignature) => {
    const meter = parseTimeSignature(timeSignature);
    for (const intensity of [2, 5, 9]) {
        const fill = buildFill(meter, intensity, 7, "rock", false, false, new Rng(2));
        expect(meter.pulses).toContain(meter.stepsPerBar - fill.steps);
        expect(buildFill(meter, intensity, 7, "rock", false, false, new Rng(2))).toEqual(fill);
    }
    expect(drums({ fillsFrom: "built" }, 3, timeSignature).length).toBeGreaterThan(0);
});
