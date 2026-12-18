'use strict';

import { hashString, Rng } from "../random/Rng";

test("the same seed gives the same sequence", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) {
        expect(a.next()).toBe(b.next());
    }
});

test("different seeds give different sequences", () => {
    const a = new Rng(1);
    const b = new Rng(2);
    expect(Array.from({ length: 5 }, () => a.next())).not.toEqual(Array.from({ length: 5 }, () => b.next()));
});

test("values stay in [0, 1) and ints in range", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
        const value = rng.next();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
        const int = rng.int(4);
        expect(int).toBeGreaterThanOrEqual(0);
        expect(int).toBeLessThan(4);
    }
});

test("a child depends on the parent's seed and label, not on how much the parent has drawn", () => {
    const parent = new Rng(99);
    const before = parent.child("rhythm").next();
    parent.next();
    parent.next();
    const after = parent.child("rhythm").next();
    expect(after).toBe(before);
    expect(new Rng(99).child("pitch").next()).not.toBe(before);
});

test("weighted picks follow the weights", () => {
    const rng = new Rng(3);
    const counts = [0, 0, 0];
    for (let i = 0; i < 3000; i++) {
        counts[rng.weighted([0, 1, 3])]++;
    }
    expect(counts[0]).toBe(0);
    expect(counts[2]).toBeGreaterThan(counts[1] * 2);
});

test("hashString is stable", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
});
