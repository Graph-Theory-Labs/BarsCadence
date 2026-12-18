'use strict';

import { IntentOptions, MelodyTechnique, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { doubleOctaves } from "../pitch/double";
import { centerOf, planBand } from "../pitch/register";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { closingBars } from "../melody/phrasing";
import { HarmonicContext } from "../timeline/Harmony";
import { landingStep } from "../timeline/Meter";
import { PPQ } from "../time/Ticks";
import { BuildContext, Technique } from "./Technique";

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/**
 * The chord tones one after another in a steady pulse: up, down, up and
 * down, or in a seeded shuffle, over one or two octaves. The run restarts
 * from its first tone at every chord change, so the harmony is always
 * heard where it changes. In a B or C phrase of the section's form the
 * run starts a tone or two further along, so the figure changes with the
 * tune without changing direction. In the last bar of a phrase it runs
 * to the landing beat and holds that tone, as the melody's cadence does.
 */
function arpeggioTechnique(id: MelodyTechnique.ARPEGGIO | RhythmTechnique.ARPEGGIO, intentType: MusicIntent): Technique {
    return {
        id,
        intentType,

        build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
            const { meter } = context.timeline;
            const gamut = context.gamut!;
            const octaves = options.octaves === "2" ? 2 : 1;
            const halfRange = 6 * octaves + 2;
            const offset = intentType === MusicIntent.LEAD ? 5 : (REGISTER_OFFSET[String(options.register)] ?? 0);
            const { band } = planBand(gamut, centerOf(gamut) + offset, halfRange, context.occupancy,
                context.instrument.instrumentId, context.startTick, context.endTick);

            // Note values, whatever the meter: an eighth is an eighth in 6/8 too.
            const pulseTicks = options.pulse === "sixteenths" ? PPQ / 4
                : options.pulse === "triplets" ? PPQ / 3
                : PPQ / 2;
            const direction = String(options.direction);
            const orderRng = rng.child("order");

            // A phrase's closing bar runs to the landing beat and holds it, until the chord changes.
            const { timeline } = context;
            const firstStep = timeline.stepAt(context.startTick);
            const lastStep = timeline.stepAt(context.endTick - 1);
            const closing = firstStep && lastStep ? closingBars(timeline, firstStep.bar, lastStep.bar - firstStep.bar + 1) : new Set<number>();
            const landingTick = landingStep(meter) * meter.stepTicks;
            const holds = (tick: number): boolean => {
                const bar = Math.floor(tick / meter.barTicks);
                const landing = bar * meter.barTicks + landingTick;
                return closing.has(bar) && landingTick > 0 && tick > landing
                    && timeline.harmonyAt(tick).index === timeline.harmonyAt(landing).index;
            };

            const onsetTicks: number[] = [];
            for (let tick = context.startTick; tick < context.endTick; tick += pulseTicks) {
                if (!holds(Math.round(tick))) {
                    onsetTicks.push(Math.round(tick));
                }
            }
            const limits = onsetTicks.map((tick) => Math.min(context.timeline.harmonyAt(tick).endTick, context.endTick));
            const durations = gapDurations(onsetTicks, limits, options.legato);

            const events: NoteEvent[] = [];
            let harmonyIndex = -1;
            let sequence: number[] = [];
            let cursor = 0;

            onsetTicks.forEach((tick, i) => {
                const harmony = context.timeline.harmonyAt(tick);
                if (harmony.index !== harmonyIndex) {
                    sequence = orderTones(chordTonesIn(harmony, band, octaves), direction, orderRng.child(harmony.index));
                    harmonyIndex = harmony.index;
                    // A starts each chord's run on its first tone; a B one tone along, a C two, in the same direction.
                    const letter = Number(timeline.phraseAt(Math.floor(tick / meter.barTicks)).letter);
                    cursor = Number.isFinite(letter) ? letter : 0;
                }
                if (sequence.length === 0) {
                    return;
                }
                const step = context.timeline.stepAt(tick);
                events.push({
                    tick,
                    durationTicks: durations[i],
                    pitch: sequence[cursor % sequence.length],
                    velocity: velocityFor(step ? step.metricWeight : 0.25, options.dynamics),
                });
                cursor++;
            });

            return doubleOctaves(events, options.double, gamut);
        },
    };
}

/** The chord's tones inside the band, ascending, over the octaves asked for from the lowest root. */
export function chordTonesIn(harmony: HarmonicContext, band: { low: number; high: number }, octaves: number): number[] {
    const classes = harmony.chord.pitchClasses;
    let root = band.low + ((harmony.chord.rootPitchClass - band.low) % 12 + 12) % 12;
    if (root + 12 * octaves > band.high + 1 && root - 12 >= band.low) {
        root -= 12;
    }
    const tones: number[] = [];
    for (let pitch = root; pitch < root + 12 * octaves && pitch <= band.high; pitch++) {
        if (classes.includes(((pitch % 12) + 12) % 12)) {
            tones.push(pitch);
        }
    }
    return tones;
}

function orderTones(tones: number[], direction: string, rng: Rng): number[] {
    switch (direction) {
        case "down":
            return [...tones].reverse();
        case "up-down":
            return tones.length > 2 ? tones.concat([...tones].reverse().slice(1, -1)) : tones;
        case "random": {
            const shuffled = [...tones];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = rng.int(i + 1);
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            return shuffled;
        }
        default:
            return tones;
    }
}

export const arpeggio = arpeggioTechnique(MelodyTechnique.ARPEGGIO, MusicIntent.LEAD);
export const chordArpeggio = arpeggioTechnique(RhythmTechnique.ARPEGGIO, MusicIntent.RHYTHM);
