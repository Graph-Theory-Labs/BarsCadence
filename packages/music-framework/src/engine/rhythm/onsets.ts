'use strict';

import { Rng } from "../random/Rng";
import { Meter, metricWeight } from "../timeline/Meter";

export interface OnsetPickParams {
    /** 1 to 10: from one hit a bar to a hit on most sixteenths. */
    density: number;
    /** 1 to 10: how willing the picker is to land on weak positions. */
    syncopation: number;
    /** Whether the first step of the bar is always chosen. */
    anchorDownbeat: boolean;
    /** An extra factor per step in the bar, for a rhythm that leans toward or away from another part's. */
    weightFor?: (stepInBar: number) => number;
}

export function clampLevel(value: unknown, fallback: number): number {
    const level = typeof value === "number" && Number.isFinite(value) ? value : fallback;
    return Math.min(10, Math.max(1, Math.round(level)));
}

/**
 * Picks the steps of one bar that get a hit. Each step is weighted by its
 * metric strength raised to a power that syncopation lowers, so at low
 * syncopation hits sit on the beats and at high syncopation they spread to
 * the offbeats. Density sets how many. Hits keep a minimum gap so a busy
 * pattern is still a pattern and not a smear. Returns step indices in the
 * bar, ascending.
 */
export function pickBarOnsets(meter: Meter, params: OnsetPickParams, rng: Rng): number[] {
    const stepCount = meter.stepsPerBar;
    const density = (clampLevel(params.density, 5) - 1) / 9;
    const syncopation = (clampLevel(params.syncopation, 3) - 1) / 9;

    const target = Math.max(1, Math.round(1 + density * (stepCount * 0.75 - 1)));
    const exponent = 2.5 - 2.2 * syncopation;
    const minGap = target > stepCount / 2 ? 1 : 2;

    const weights: number[] = [];
    for (let step = 0; step < stepCount; step++) {
        const weight = metricWeight(meter, step);
        // Lone sixteenths only come in once the pattern is dense or syncopated, or when another part leaves them free.
        const factor = params.weightFor ? Math.max(0, params.weightFor(step)) : 1;
        const allowed = weight > 0.1 || density > 0.6 || syncopation > 0.6 || factor > 1;
        weights.push(allowed ? Math.pow(weight, exponent) * factor : 0);
    }

    const chosen = new Set<number>();
    if (params.anchorDownbeat) {
        chosen.add(0);
    }

    const available = (): number[] => weights.map((weight, step) => {
        for (const taken of chosen) {
            if (Math.abs(taken - step) < minGap) {
                return 0;
            }
        }
        return weight;
    });

    while (chosen.size < target) {
        const masked = available();
        if (masked.every((weight) => weight === 0)) {
            break;
        }
        chosen.add(rng.weighted(masked));
    }

    return Array.from(chosen).sort((a, b) => a - b);
}
