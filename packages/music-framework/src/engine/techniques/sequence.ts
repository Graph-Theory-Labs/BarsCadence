'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { doubleOctaves } from "../pitch/double";
import { centerOf, planBand } from "../pitch/register";
import { Rng } from "../random/Rng";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { clampLevel } from "../rhythm/onsets";
import { NoteEvent } from "../score/Score";
import { PPQ } from "../time/Ticks";
import { HarmonicContext } from "../timeline/Harmony";
import { BuildContext, Technique } from "./Technique";
import { chordTonesIn } from "./arpeggio";

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/** The cells, as places in the chord's tones: 0 is the root, 1 the next tone up, and past the top the octave above. */
const SHAPES: Record<string, number[]> = {
    up: [0, 1, 2, 3],
    down: [3, 2, 1, 0],
    octaves: [0, 2, 0, 3],
    zigzag: [0, 2, 1, 3, 2, 4, 3, 5],
};

/** The accent a cell's first step gets, which is what makes the cell audible as one. */
const CELL_ACCENT = 1.08;

/**
 * A sequencer's line: one cell of chord tones repeated for the whole block,
 * moved onto each chord as it passes. It is not an arpeggio, and the
 * difference is the point: an arpeggio starts again from the root at every
 * chord change, while a cell runs straight on through the change and simply
 * finds its places in the new chord, which is what makes a sequence drive.
 *
 * The shape is one of the cells above or a seeded one, over one or two
 * octaves. Rests silence steps of the cell, the same steps every time
 * round, since a sequence is as much its gaps as its notes; the cell's
 * first step always sounds. Its first step is accented, and the line can be
 * doubled in octaves.
 */
export const sequence: Technique = {
    id: RhythmTechnique.SEQUENCE,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const gamut = context.gamut!;
        const octaves = options.octaves === "1" ? 1 : 2;
        const offset = REGISTER_OFFSET[String(options.register)] ?? 0;
        const { band } = planBand(gamut, centerOf(gamut) + offset, 6 * octaves + 2, context.occupancy,
            context.instrument.instrumentId, context.startTick, context.endTick);

        // Note values, whatever the meter: an eighth is an eighth in 6/8 too.
        const pulseTicks = options.pulse === "eighths" ? PPQ / 2
            : options.pulse === "triplets" ? PPQ / 3
            : PPQ / 4;

        const cell = cellFor(String(options.shape), octaves, rng.child("shape"));
        const silent = restingSteps(cell, clampLevel(options.rests, 2), rng.child("rests"));

        const onsets: { tick: number; step: number; harmony: HarmonicContext }[] = [];
        let step = 0;
        for (let tick = context.startTick; tick < context.endTick; tick += pulseTicks) {
            const at = Math.round(tick);
            if (!silent.has(step % cell.length)) {
                onsets.push({ tick: at, step, harmony: timeline.harmonyAt(at) });
            }
            step++;
        }
        if (onsets.length === 0) {
            return [];
        }

        const durations = gapDurations(
            onsets.map((onset) => onset.tick),
            onsets.map((onset) => Math.min(onset.tick + pulseTicks, context.endTick)),
            options.legato);

        const events: NoteEvent[] = [];
        onsets.forEach((onset, i) => {
            const tones = chordTonesIn(onset.harmony, band, octaves);
            if (tones.length === 0) {
                return;
            }
            const place = cell[onset.step % cell.length];
            // A place above the band comes back an octave: a cell keeps its rhythm, which matters more than its octave.
            let pitch = tones[place % tones.length] + 12 * Math.floor(place / tones.length);
            while (pitch > band.high) {
                pitch -= 12;
            }
            const metricWeight = timeline.stepAt(onset.tick)?.metricWeight ?? 0.25;
            const opensCell = onset.step % cell.length === 0;
            events.push({
                tick: onset.tick,
                durationTicks: durations[i],
                pitch,
                velocity: Math.min(1, velocityFor(metricWeight, options.dynamics) * (opensCell ? CELL_ACCENT : 1)),
            });
        });

        return doubleOctaves(events, options.double, gamut);
    },
};

/** The cell the block repeats: one of the shapes, or a seeded walk through the tones for "seeded". */
function cellFor(shape: string, octaves: number, rng: Rng): number[] {
    const reach = 3 + (octaves - 1) * 3;
    if (SHAPES[shape]) {
        return SHAPES[shape].map((place) => Math.min(place, reach));
    }

    // A seeded cell: it starts on the root and steps about, so it is a shape rather than a shuffle.
    const length = 4 + 2 * rng.int(3);
    const cell = [0];
    let place = 0;
    for (let i = 1; i < length; i++) {
        const move = rng.pick([-2, -1, 1, 1, 2, 3]);
        place = Math.max(0, Math.min(reach, place + move));
        cell.push(place);
    }
    return cell;
}

/**
 * Which steps of the cell fall silent: the same ones every time round, and
 * never its first. A step that plays a tone the cell has elsewhere goes
 * first, so the gaps come out of the cell's repetitions and it keeps its
 * shape; only once those are gone does a tone leave the cell altogether.
 */
function restingSteps(cell: number[], rests: number, rng: Rng): Set<number> {
    const count = Math.min(cell.length - 1, Math.round(((rests - 1) / 9) * (cell.length - 1)));
    const spare: number[] = [];
    const distinct: number[] = [];
    const seen = new Set<number>([cell[0]]);
    cell.forEach((place, step) => {
        if (step === 0) {
            return;
        }
        (seen.has(place) ? spare : distinct).push(step);
        seen.add(place);
    });

    const silent = new Set<number>();
    for (const places of [spare, distinct]) {
        while (silent.size < count && places.length > 0) {
            silent.add(places.splice(rng.int(places.length), 1)[0]);
        }
    }
    return silent;
}
