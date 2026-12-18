'use strict';

import { NoteEvent } from "../score/Score";
import { EIGHTH_TICKS } from "../time/Ticks";

const HEIGHT = 50;
const PIXELS_PER_EIGHTH_NOTE = 20;
const NOTE_HEIGHT = 8;
const HORIZONTAL_PADDING = 2;

/**
 * The block preview: one rounded bar per note, left to right in time and
 * low to high in pitch, stretched by the block to its own size.
 */
export function eventsToSvg(events: NoteEvent[], startTick: number, endTick: number): string {
    const width = Math.max(1, (endTick - startTick) / EIGHTH_TICKS * PIXELS_PER_EIGHTH_NOTE);
    const pixelsPerTick = PIXELS_PER_EIGHTH_NOTE / EIGHTH_TICKS;

    let minPitch = Number.POSITIVE_INFINITY;
    let maxPitch = Number.NEGATIVE_INFINITY;
    for (const event of events) {
        minPitch = Math.min(minPitch, event.pitch);
        maxPitch = Math.max(maxPitch, event.pitch);
    }
    const verticalSpace = HEIGHT - 15;
    const pixelsPerPitch = verticalSpace / Math.max(1, maxPitch - minPitch);

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" style="width: 100%; height: 100%;" `
        + `preserveAspectRatio="none" viewBox="0 0 ${width} ${HEIGHT}">`;
    for (const event of events) {
        const x = (event.tick - startTick) * pixelsPerTick + HORIZONTAL_PADDING / 2;
        const noteWidth = Math.max(1, event.durationTicks * pixelsPerTick - HORIZONTAL_PADDING);
        const y = verticalSpace - (event.pitch - minPitch) * pixelsPerPitch;
        svg += `<rect x="${round(x)}" y="${round(y)}" width="${round(noteWidth)}" height="${NOTE_HEIGHT}" rx="2" />`;
    }
    svg += "</svg>";
    return svg;
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}
