'use strict';

import { DrumKitComponent } from "@barscadence/barsdatamodels";
import { NoteEvent } from "../score/Score";
import { Gamut, pitchesOfClass } from "../pitch/register";
import { CRASH } from "../rhythm/drumPatterns";
import { Timeline } from "../timeline/Timeline";
import { OUTRO_FADE_TO } from "./sectionForm";

export interface EndingPart {
    startTick: number;
    endTick: number;
    /** Null for a drum kit. */
    gamut: Gamut | null;
    /** A lead ends on one note, the last chord's root. */
    isLead: boolean;
}

/** Where the section's last bar starts. */
export function finalBarTick(timeline: Timeline): number {
    const { barTicks } = timeline.meter;
    return Math.max(0, Math.floor((timeline.lengthTicks - 1) / barTicks) * barTicks);
}

/**
 * A part in the section that ends the song. It fades toward the last bar,
 * and if it plays to the end, the last bar is one held hit on its downbeat:
 * kick and crash for a drum kit, the chord for a harmony part, the last
 * chord's root for a lead. Works on the grid, before the feel is applied.
 */
export function shapeEnding(events: NoteEvent[], part: EndingPart, timeline: Timeline): NoteEvent[] {
    const finalBar = finalBarTick(timeline);
    const faded = events.map((event) => event.tick < finalBar
        ? { ...event, velocity: event.velocity * (1 - (1 - OUTRO_FADE_TO) * event.tick / Math.max(1, finalBar)) }
        : event);

    if (part.endTick < timeline.lengthTicks || part.startTick > finalBar) {
        return faded;
    }

    // Humanizing moves a hit a few ticks either way; one that lands near the downbeat is the downbeat's.
    const tolerance = timeline.meter.stepTicks / 2;
    const held = part.endTick - finalBar;
    const before = faded
        .filter((event) => event.tick < finalBar - tolerance)
        .map((event) => ({ ...event, durationTicks: Math.max(1, Math.min(event.durationTicks, finalBar - event.tick)) }));
    const downbeat = faded
        .filter((event) => Math.abs(event.tick - finalBar) <= tolerance)
        .map((event) => ({ ...event, tick: finalBar, durationTicks: held }));

    const ending = part.gamut === null
        ? drumEnding(downbeat, finalBar, held)
        : pitchedEnding(downbeat, before, part, finalBar, held, timeline);
    return [...before, ...ending];
}

function drumEnding(downbeat: NoteEvent[], finalBar: number, held: number): NoteEvent[] {
    const kick = downbeat.find((hit) => hit.pitch === DrumKitComponent.KICK);
    const crash = downbeat.find((hit) => hit.pitch === CRASH);
    return [
        kick ?? { tick: finalBar, durationTicks: held, pitch: DrumKitComponent.KICK, velocity: 0.95 },
        crash ?? { tick: finalBar, durationTicks: held, pitch: CRASH, velocity: 0.95 },
    ];
}

function pitchedEnding(downbeat: NoteEvent[], before: NoteEvent[], part: EndingPart, finalBar: number, held: number,
    timeline: Timeline): NoteEvent[] {
    if (downbeat.length > 0 && !part.isLead) {
        return downbeat;
    }

    // A lead lands on the root nearest where it was; a part with nothing on the downbeat does the same.
    const root = timeline.stepsBetween(finalBar, finalBar + 1)[0].harmony.chord.rootPitchClass;
    const from = downbeat.length > 0
        ? Math.max(...downbeat.map((note) => note.pitch))
        : before.length > 0 ? before[before.length - 1].pitch : (part.gamut!.low + part.gamut!.high) / 2;
    const roots = pitchesOfClass(root, part.gamut!.low, part.gamut!.high);
    if (roots.length === 0) {
        return downbeat;
    }
    const pitch = roots.reduce((best, candidate) => Math.abs(candidate - from) < Math.abs(best - from) ? candidate : best);
    const velocity = downbeat.length > 0
        ? Math.max(...downbeat.map((note) => note.velocity))
        : before.length > 0 ? before[before.length - 1].velocity : 0.7;
    return [{ tick: finalBar, durationTicks: held, pitch, velocity }];
}
