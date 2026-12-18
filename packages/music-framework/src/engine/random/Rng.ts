'use strict';

/**
 * A small, fast, seeded generator (mulberry32). Everything random in the
 * engine draws from one of these, seeded from the intent, so the same
 * composition always renders to the same music.
 */
export class Rng {

    private state: number;

    public constructor(public readonly seed: number) {
        this.state = (seed >>> 0) || 0x9e3779b9;
    }

    /** A float in [0, 1). */
    public next(): number {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let t = this.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    /** An integer in [0, maxExclusive). */
    public int(maxExclusive: number): number {
        return Math.floor(this.next() * maxExclusive);
    }

    /** A float in [min, max). */
    public range(min: number, max: number): number {
        return min + this.next() * (max - min);
    }

    public pick<T>(items: readonly T[]): T {
        if (items.length === 0) {
            throw new Error("cannot pick from an empty list");
        }
        return items[this.int(items.length)];
    }

    /** Picks an index with probability proportional to its weight. */
    public weighted(weights: readonly number[]): number {
        let total = 0;
        for (const weight of weights) {
            total += Math.max(weight, 0);
        }
        if (total <= 0) {
            return this.int(weights.length);
        }
        let roll = this.next() * total;
        for (let i = 0; i < weights.length; i++) {
            roll -= Math.max(weights[i], 0);
            if (roll < 0) {
                return i;
            }
        }
        return weights.length - 1;
    }

    /**
     * An independent generator for a sub-task, derived from this one's seed
     * and a label rather than its position, so how much one part of a
     * technique draws never changes what another part gets.
     */
    public child(label: string | number): Rng {
        return new Rng(hashString(`${this.seed}:${label}`));
    }
}

/** A 32-bit hash of a string (MurmurHash3's finalizer over the characters). */
export function hashString(text: string): number {
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
}
