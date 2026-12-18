'use strict';

import { GENRE_OPTIONS, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { DRUM_FILLS, DRUM_PATTERNS, fillsFor, meterOf, patternsFor } from "../rhythm/drumPatterns";
import { parseTimeSignature } from "../timeline/Meter";

const METERS = TIME_SIGNATURE_OPTIONS.map((option) => option.value);

test("every pattern is one bar of its meter in known characters", () => {
    for (const pattern of DRUM_PATTERNS) {
        const { stepsPerBar } = parseTimeSignature(meterOf(pattern));
        for (const voice of Object.values(pattern.voices)) {
            expect(`${pattern.name}: ${voice}`).toBe(`${pattern.name}: ${voice.slice(0, stepsPerBar).padEnd(stepsPerBar, "?")}`);
            expect(voice).toMatch(/^[Xxog.]+$/);
        }
    }
});

test("every fill's voices cover exactly its steps", () => {
    for (const fill of DRUM_FILLS) {
        for (const voice of Object.values(fill.voices)) {
            expect(voice).toHaveLength(fill.steps);
            expect(voice).toMatch(/^[Xxog.]+$/);
        }
    }
});

test("pattern names are unique", () => {
    const names = DRUM_PATTERNS.map((pattern) => pattern.name);
    expect(new Set(names).size).toBe(names.length);
});

test("every genre the client offers has 4/4 patterns of its own across the whole intensity range", () => {
    for (const genre of GENRE_OPTIONS) {
        for (let intensity = 1; intensity <= 10; intensity++) {
            const fitting = patternsFor(genre.value, intensity, "4/4");
            expect(fitting.length).toBeGreaterThan(0);
            expect(fitting.every((pattern) => pattern.genre === genre.value)).toBe(true);
        }
    }
});

test("every meter the client offers has a pattern for every genre and intensity, all in that meter", () => {
    for (const meter of METERS) {
        for (const genre of GENRE_OPTIONS) {
            for (let intensity = 1; intensity <= 10; intensity++) {
                const fitting = patternsFor(genre.value, intensity, meter);
                expect(fitting.length).toBeGreaterThan(0);
                expect(fitting.every((pattern) => meterOf(pattern) === meter)).toBe(true);
            }
        }
    }
});

test("a genre a meter has no patterns for borrows the meter's rock", () => {
    expect(patternsFor("hip-hop", 5, "7/8").every((pattern) => pattern.genre === "rock")).toBe(true);
    expect(patternsFor("polka", 5).every((pattern) => pattern.genre === "rock")).toBe(true);
    expect(patternsFor("rock", 5, "9/8")).toEqual([]);
});

test("every meter the client offers has a fill at every intensity, starting on a pulse", () => {
    for (const signature of METERS) {
        const meter = parseTimeSignature(signature);
        for (let intensity = 1; intensity <= 10; intensity++) {
            const fills = fillsFor(meter, intensity);
            expect(fills.length).toBeGreaterThan(0);
            for (const fill of fills) {
                expect(meter.pulses).toContain(meter.stepsPerBar - fill.steps);
            }
        }
    }
});

test("fills grow with intensity, and the eighth-note meters phrase theirs in threes", () => {
    const four = parseTimeSignature("4/4");
    expect(fillsFor(four, 2).every((fill) => fill.steps <= 4)).toBe(true);
    expect(fillsFor(four, 9).some((fill) => fill.steps === 16)).toBe(true);
    expect(fillsFor(four, 9).some((fill) => fill.inThrees)).toBe(false);
    expect(fillsFor(parseTimeSignature("6/8"), 9).every((fill) => fill.inThrees)).toBe(true);
    expect(fillsFor(parseTimeSignature("12/8"), 9).some((fill) => fill.steps === 12)).toBe(true);
});
