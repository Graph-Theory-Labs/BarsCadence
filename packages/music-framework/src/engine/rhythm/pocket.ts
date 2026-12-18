'use strict';

import { DrumKitComponent } from "@barscadence/barsdatamodels";
import { NoteEvent } from "../score/Score";
import { Meter } from "../timeline/Meter";

const { KICK, SNARE, HI_HAT, OPEN_HI_HAT, RIM, RIDE } = DrumKitComponent;

/**
 * Where a played drummer sits against the grid, by genre: ticks (at 480
 * a quarter) each piece of the kit lands early (negative) or late, and
 * how late a ghost note trails. Not random wobble, which humanizing adds
 * on top, but the same lean every time, which is what a groove's feel is:
 * a hip-hop snare dragging behind the beat, a jazz ride riding on top of
 * it, a funk hat pushing while its ghost notes lag. An open hat is the same
 * hand on the same cymbal as the closed one, so it leans with it.
 */
export interface Pocket {
    lean: Partial<Record<DrumKitComponent, number>>;
    ghostLate: number;
    /** Whether the style plays ghost notes on the snare between its hits. */
    ghosts: boolean;
    /** Whether the hat opens on the last offbeat into a new phrase. */
    openHats: boolean;
    /** Whether the kick pushes ahead in the even bars of a phrase. */
    pushesKick: boolean;
}

const POCKETS: Record<string, Pocket> = {
    "rock": { lean: { [SNARE]: 6 }, ghostLate: 4, ghosts: true, openHats: true, pushesKick: true },
    "pop": { lean: { [SNARE]: 3 }, ghostLate: 3, ghosts: true, openHats: true, pushesKick: true },
    "funk": { lean: { [HI_HAT]: -4, [OPEN_HI_HAT]: -4, [SNARE]: 4 }, ghostLate: 8, ghosts: true, openHats: true, pushesKick: true },
    "hip-hop": { lean: { [KICK]: -4, [SNARE]: 16, [HI_HAT]: 10, [OPEN_HI_HAT]: 10 }, ghostLate: 12, ghosts: true, openHats: true, pushesKick: true },
    "jazz": { lean: { [RIDE]: -6, [SNARE]: 6 }, ghostLate: 6, ghosts: true, openHats: false, pushesKick: false },
    "latin": { lean: { [RIM]: -3, [HI_HAT]: -2 }, ghostLate: 2, ghosts: true, openHats: false, pushesKick: false },
    "metal": { lean: { [KICK]: -2 }, ghostLate: 0, ghosts: false, openHats: false, pushesKick: true },
    "electronic": { lean: {}, ghostLate: 0, ghosts: false, openHats: true, pushesKick: false },
};

export function pocketOf(genre: string): Pocket {
    return POCKETS[genre] ?? POCKETS.rock;
}

/**
 * Every hit moved by its piece's lean, a ghost note by the ghost's. The
 * bar line keeps its time, as humanizing keeps it, and no hit leaves the
 * block. A flam's grace hit is no ghost note: it moves with its accent, by
 * whatever the accent moved, so the two stay a flam apart.
 */
export function applyPocket(events: NoteEvent[], ghosts: Set<NoteEvent>, genre: string, meter: Meter,
    startTick: number, endTick: number, graces: Map<NoteEvent, NoteEvent> = new Map()): NoteEvent[] {
    const pocket = pocketOf(genre);
    const inBlock = (tick: number) => tick >= startTick && tick < endTick;
    const placed = (event: NoteEvent): number => {
        if (event.tick % meter.barTicks === 0) {
            return event.tick;
        }
        const lean = ghosts.has(event) ? pocket.ghostLate : pocket.lean[event.pitch as DrumKitComponent] ?? 0;
        return inBlock(event.tick + lean) ? event.tick + lean : event.tick;
    };
    return events.map((event) => {
        const accent = graces.get(event);
        const tick = accent ? event.tick + placed(accent) - accent.tick : placed(event);
        return tick !== event.tick && inBlock(tick) ? { ...event, tick } : event;
    });
}
