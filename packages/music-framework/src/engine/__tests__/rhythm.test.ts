'use strict';

import { Rng } from "../random/Rng";
import { applyFeel, gapDurations, humanize, legatoFactor, velocityFor } from "../rhythm/articulate";
import { pickBarOnsets } from "../rhythm/onsets";
import { metricWeight, parseTimeSignature } from "../timeline/Meter";

const fourFour = parseTimeSignature("4/4");

function averageCount(density: number, syncopation: number): number {
    let total = 0;
    for (let seed = 0; seed < 40; seed++) {
        total += pickBarOnsets(fourFour, { density, syncopation, anchorDownbeat: true }, new Rng(seed)).length;
    }
    return total / 40;
}

function weakShare(density: number, syncopation: number): number {
    let weak = 0;
    let all = 0;
    for (let seed = 0; seed < 40; seed++) {
        for (const step of pickBarOnsets(fourFour, { density, syncopation, anchorDownbeat: true }, new Rng(seed))) {
            all++;
            if (metricWeight(fourFour, step) < 0.5) {
                weak++;
            }
        }
    }
    return weak / all;
}

test("more density means more onsets, and the downbeat is always among them", () => {
    expect(averageCount(1, 3)).toBeLessThan(averageCount(5, 3));
    expect(averageCount(5, 3)).toBeLessThan(averageCount(10, 3));
    expect(averageCount(1, 3)).toBeCloseTo(1, 0);
    for (let seed = 0; seed < 10; seed++) {
        expect(pickBarOnsets(fourFour, { density: 5, syncopation: 5, anchorDownbeat: true }, new Rng(seed))[0]).toBe(0);
    }
});

test("more syncopation puts more onsets on weak positions", () => {
    expect(weakShare(5, 1)).toBeLessThan(weakShare(5, 10));
    // Three hits a bar fit on the beats, so with no syncopation that is where they go.
    expect(weakShare(3, 1)).toBeLessThan(0.15);
});

test("onsets are sorted, unique, and the same for the same seed", () => {
    const a = pickBarOnsets(fourFour, { density: 7, syncopation: 6, anchorDownbeat: true }, new Rng(11));
    const b = pickBarOnsets(fourFour, { density: 7, syncopation: 6, anchorDownbeat: true }, new Rng(11));
    expect(a).toEqual(b);
    expect(a).toEqual([...new Set(a)].sort((x, y) => x - y));
    expect(pickBarOnsets(parseTimeSignature("7/8"), { density: 5, syncopation: 3, anchorDownbeat: true }, new Rng(1)).length)
        .toBeGreaterThan(1);
});

test("durations fill the gap to the next onset, scaled by legato and capped by the limit", () => {
    expect(legatoFactor(10)).toBe(1);
    expect(legatoFactor(1)).toBe(0.25);
    expect(gapDurations([0, 480, 960], [1920, 1920, 1920], 10)).toEqual([480, 480, 960]);
    expect(gapDurations([0, 480], [1920, 600], 10)).toEqual([480, 120]);
    expect(gapDurations([0, 480], [1920, 1920], 1)).toEqual([120, 360]);
});

test("velocity rises with metric weight and dynamics widens the spread", () => {
    expect(velocityFor(1, 5)).toBeGreaterThan(velocityFor(0.1, 5));
    expect(velocityFor(1, 10) - velocityFor(0.1, 10)).toBeGreaterThan(velocityFor(1, 1) - velocityFor(0.1, 1));
    expect(velocityFor(1, 10)).toBeLessThanOrEqual(1);
});

test("swing pushes only the offbeat eighths late and shortens them to end on time", () => {
    const events = [0, 120, 240, 360].map((tick) => ({ tick, durationTicks: 120, pitch: 60, velocity: 1 }));
    const swung = applyFeel(events, fourFour, "swing");
    expect(swung.map((event) => event.tick)).toEqual([0, 120, 320, 360]);
    expect(swung[2].durationTicks).toBe(40);
    expect(applyFeel(events, fourFour, "straight")).toEqual(events);
    expect(applyFeel(events, fourFour, "shuffle")[2].tick).toBe(336);
});

test("humanize keeps bar lines exact and is seeded", () => {
    const events = [0, 240, 1920, 2160].map((tick) => ({ tick, durationTicks: 120, pitch: 60, velocity: 0.8 }));
    const a = humanize(events, fourFour, new Rng(5));
    const b = humanize(events, fourFour, new Rng(5));
    expect(a).toEqual(b);
    expect(a[0].tick).toBe(0);
    expect(a[2].tick).toBe(1920);
    expect(a[1].tick).not.toBe(240);
});
