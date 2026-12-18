'use strict';

import { Timeline } from "../timeline/Timeline";

/**
 * Where a phrase may go in a block, from the section's phrases: its bars
 * within the block, and a key; a phrase may only restate one with the
 * same key. Whole spans share one, whatever their progression, since a
 * restated phrase is moved onto the chords under it (a blues sings its
 * first line again over the IV chord). A span cut by the block's start has
 * a key of its own: it is missing the opening it would restate.
 */
export interface PhraseSpan {
    start: number;
    length: number;
    key: string;
}

/**
 * The section's phrases (see sectionPhrases) as they fall in a block. A
 * phrase cut by the block's start is material of its own, and a single
 * bar left at the start leads into the next phrase as its pickup.
 */
export function progressionSpans(timeline: Timeline, firstBar: number, barCount: number): PhraseSpan[] {
    const spans: PhraseSpan[] = [];
    for (const phrase of timeline.phrases) {
        const start = Math.max(phrase.startBar, firstBar);
        const end = Math.min(phrase.startBar + phrase.length, firstBar + barCount);
        if (end > start) {
            const key = start === phrase.startBar ? "whole" : `cut:${start - firstBar}`;
            spans.push({ start: start - firstBar, length: end - start, key });
        }
    }

    if (spans.length > 1 && spans[0].length === 1) {
        const [pickup, next] = spans.splice(0, 2);
        spans.unshift({ start: pickup.start, length: pickup.length + next.length, key: `cut:${pickup.start}` });
    }
    return spans;
}

/**
 * The section bars a call leaves to its answer, where a Response trades
 * halves with the melody: the second half of every phrase of two bars or
 * more (the last bar of a phrase of three), inside the given spans of
 * ticks, the Response blocks' own.
 */
export function answerBars(timeline: Timeline, spans: { startTick: number; endTick: number }[]): Set<number> {
    const { barTicks } = timeline.meter;
    const bars = new Set<number>();
    for (const phrase of timeline.phrases) {
        if (phrase.length < 2) {
            continue;
        }
        for (let bar = phrase.startBar + Math.ceil(phrase.length / 2); bar < phrase.startBar + phrase.length; bar++) {
            if (spans.some((span) => bar * barTicks >= span.startTick && (bar + 1) * barTicks <= span.endTick)) {
                bars.add(bar);
            }
        }
    }
    return bars;
}

/**
 * The section bars inside a block in which a phrase closes on a cadence,
 * where every part marks the end (see SectionPhrase.cadence).
 */
export function closingBars(timeline: Timeline, firstBar: number, barCount: number): Set<number> {
    return new Set(timeline.phrases
        .filter((phrase) => phrase.cadence)
        .map((phrase) => phrase.startBar + phrase.length - 1)
        .filter((bar) => bar >= firstBar && bar < firstBar + barCount));
}
