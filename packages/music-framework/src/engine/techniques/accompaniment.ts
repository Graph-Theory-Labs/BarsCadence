'use strict';

import { IntentOptions, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { centerOf, Gamut, pitchesOfClass } from "../pitch/register";
import { voiceChord } from "../pitch/voicing";
import { guitarVoicing, HIGHEST_SHAPE_NOTE } from "../pitch/guitar";
import { legatoFactor, velocityFor } from "../rhythm/articulate";
import { clampLevel } from "../rhythm/onsets";
import { closingBars } from "../melody/phrasing";
import { HarmonicContext } from "../timeline/Harmony";
import { landingStep, Meter } from "../timeline/Meter";
import { Step } from "../timeline/Timeline";
import { EIGHTH_TICKS, PPQ } from "../time/Ticks";
import { BuildContext, Technique } from "./Technique";

export type AccompanimentStyle = "strum" | "fingerpick" | "jazz" | "montuno" | "skank" | "stride" | "alberti";

const STYLES: AccompanimentStyle[] = ["strum", "fingerpick", "jazz", "montuno", "skank", "stride", "alberti"];

const REGISTER_OFFSET: Record<string, number> = { low: -9, mid: 0, high: 9 };

/** Ticks between strings in a strum: a downstroke sweeps low to high, an upstroke, lighter, high to low. */
const DOWN_SPREAD = 6;
const UP_SPREAD = 5;

/** Ticks between the notes of a fingerpicked chord rolled at a phrase's close. */
const ROLL_SPREAD = 30;

/**
 * One thing the player does: the pitches it sounds, when, how hard, and
 * how the notes are spread (ticks between them, low to high when
 * positive, high to low when negative). A lane is a hand: a note rings
 * until the next hit in its own lane or in both.
 */
interface Hit {
    tick: number;
    pitches: number[];
    weight: number;
    scale: number;
    spread: number;
    lane: "bass" | "upper" | "both";
    /** Rings at most this long, for the short chops of a skank or a montuno. */
    maxTicks?: number;
}

interface BarContext {
    meter: Meter;
    steps: Step[];
    activity: number;
    rng: Rng;
    /** The chord the bar after this one opens on, for a hit that anticipates it; null at the block's end. */
    nextHarmony: HarmonicContext | null;
    barInPhrase: number;
}

interface Player {
    bar(bar: BarContext): Hit[];
    /** The chord as the style holds it at a phrase's close. */
    hold(harmony: HarmonicContext): { pitches: number[]; spread: number };
}

/**
 * Chords played the way an instrument plays them in a style, where the
 * chords technique only chooses when to hit a close voicing.
 *
 * - Strummed: guitar shapes (see guitarVoicing), downstrokes on the
 *   pulses and upstrokes on the offbeats, a sweep across the strings,
 *   more upstrokes and the odd missed downstroke the busier it is.
 * - Fingerpicked: the thumb alternating bass notes on the pulses, the
 *   fingers picking the upper strings between them, a pinch on the
 *   downbeat.
 * - Jazz comping: rootless voicings (third, seventh and the colors above,
 *   the bass player having the root) on a few syncopated hits a bar, the
 *   last offbeat anticipating the next bar's chord.
 * - Montuno: the Latin piano figure, chord tones in octaves on a
 *   syncopated two-bar pattern of eighths.
 * - Skank: short chops on the backbeats, or on every offbeat eighth, or
 *   doubled, the busier the more.
 * - Stride / oom-pah: a bass note on the first and strong pulses,
 *   alternating root and fifth, and the chord on the others, which in
 *   3/4 is a waltz's oom-pah-pah.
 * - Alberti bass: the chord broken low, high, middle, high in eighths or
 *   sixteenths, the figure starting again at each bar and chord change.
 *
 * Activity sets how busy each style is. A B or C phrase of the section's
 * form plays a step or two busier, and bars are varied by their place in
 * the phrase and its letter, so a restated phrase is played the same way.
 * A phrase's closing bar plays up to its landing beat and then holds the
 * chord there, as the style would: strummed, rolled, or struck.
 */
export const accompaniment: Technique = {
    id: RhythmTechnique.ACCOMPANIMENT,
    intentType: MusicIntent.RHYTHM,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const gamut = context.gamut!;
        const style = STYLES.includes(options.style as AccompanimentStyle) ? options.style as AccompanimentStyle : "strum";
        const activity = clampLevel(options.activity, 5);
        const offset = REGISTER_OFFSET[String(options.register)] ?? 0;
        const player = playerFor(style, gamut, offset, meter);

        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        if (steps.length === 0) {
            return [];
        }
        const firstBar = steps[0].bar;
        const closing = closingBars(timeline, firstBar, steps[steps.length - 1].bar - firstBar + 1);
        const landing = landingStep(meter);

        const hits: Hit[] = [];
        for (const barSteps of byBar(steps)) {
            const bar = barSteps[0].bar;
            const phrase = timeline.phraseAt(bar);
            const letter = Number(phrase.letter);
            // A contrasting phrase plays a step busier, a third letter two.
            const busier = Math.min(10, activity + (Number.isFinite(letter) ? Math.min(letter, 2) : 1));
            const nextTick = (bar + 1) * meter.barTicks;
            const barHits = player.bar({
                meter,
                steps: barSteps,
                activity: busier,
                rng: rng.child(`${phrase.letter}:${bar - phrase.startBar}`),
                nextHarmony: nextTick < context.endTick ? timeline.harmonyAt(nextTick) : null,
                barInPhrase: bar - phrase.startBar,
            });

            if (!closing.has(bar)) {
                hits.push(...barHits);
                continue;
            }
            // A phrase's close: the bar up to the landing beat, then the chord held.
            const barStart = bar * meter.barTicks;
            const landingTick = barStart + landing * meter.stepTicks;
            hits.push(...barHits.filter((hit) => hit.tick < landingTick));
            if (landingTick >= context.startTick && landingTick < context.endTick) {
                const held = player.hold(timeline.harmonyAt(landingTick));
                hits.push({ tick: landingTick, pitches: held.pitches, weight: 0.75, scale: 1, spread: held.spread, lane: "both" });
            }
        }

        return render(hits.sort((a, b) => a.tick - b.tick), context.endTick, options);
    },
};

function byBar(steps: Step[]): Step[][] {
    const bars: Step[][] = [];
    for (const step of steps) {
        const last = bars[bars.length - 1];
        if (last && last[0].bar === step.bar) {
            last.push(step);
        } else {
            bars.push([step]);
        }
    }
    return bars;
}

/** Hits into notes: each note rings until the next hit in its hand, scaled by legato, and a spread chord's notes follow one another. */
function render(hits: Hit[], endTick: number, options: IntentOptions): NoteEvent[] {
    const factor = legatoFactor(options.legato);
    const events: NoteEvent[] = [];
    hits.forEach((hit, i) => {
        const next = hits.slice(i + 1).find((later) => later.tick > hit.tick
            && (later.lane === hit.lane || later.lane === "both" || hit.lane === "both"));
        const until = Math.min(next?.tick ?? endTick, endTick, hit.maxTicks !== undefined ? hit.tick + hit.maxTicks : Number.POSITIVE_INFINITY);
        const length = Math.max(1, Math.round((until - hit.tick) * factor));
        const velocity = velocityFor(hit.weight, options.dynamics, hit.scale);
        const ordered = hit.spread >= 0 ? hit.pitches : [...hit.pitches].reverse();
        ordered.forEach((pitch, k) => {
            const tick = hit.tick + k * Math.abs(hit.spread);
            if (tick < endTick) {
                events.push({ tick, durationTicks: Math.max(1, Math.min(length - k * Math.abs(hit.spread), endTick - tick)), pitch, velocity });
            }
        });
    });
    return events;
}

function playerFor(style: AccompanimentStyle, gamut: Gamut, offset: number, meter: Meter): Player {
    const center = Math.min(gamut.high - 7, Math.max(gamut.low + 7, centerOf(gamut) + offset));
    const band = { low: Math.max(gamut.low, center - 9), high: Math.min(gamut.high, center + 9) };
    switch (style) {
        case "strum": return strummer(gamut, offset);
        case "fingerpick": return fingerpicker(gamut, offset);
        case "jazz": return comper(band);
        case "montuno": return montuno(band, gamut);
        case "skank": return skanker({ low: Math.max(gamut.low, center - 2), high: Math.min(gamut.high, center + 12) });
        case "stride": return stride(gamut, band, meter);
        case "alberti": return alberti({ low: Math.max(gamut.low, center - 12), high: Math.min(gamut.high, center + 4) });
    }
}

/**
 * A guitar's shapes for each chord, each led from the shape before it as the neck has it. A high register plays
 * every shape an octave up, on an instrument with room for any shape an octave up. On one without that room, such
 * as a guitar's own range, the shapes stay where the neck puts them, rather than some chords going up an octave
 * and others not.
 */
function shapes(gamut: Gamut, offset: number) {
    const raise = offset > 0 && HIGHEST_SHAPE_NOTE + 12 <= gamut.high ? 12 : 0;
    let previous: number[] | null = null;
    const cache = new Map<number, number[]>();
    return (harmony: HarmonicContext): number[] => {
        let shape = cache.get(harmony.index);
        if (!shape) {
            const fretted = guitarVoicing(harmony.chord.pitchClasses, harmony.chord.bassPitchClass, previous, gamut);
            previous = fretted;
            shape = raise ? fretted.map((pitch) => pitch + raise) : fretted;
            cache.set(harmony.index, shape);
        }
        return shape;
    };
}

function strummer(gamut: Gamut, offset: number): Player {
    const shapeOf = shapes(gamut, offset);
    return {
        bar({ steps, activity, rng }) {
            const hits: Hit[] = [];
            for (const step of steps) {
                const shape = shapeOf(step.harmony);
                const strong = step.metricWeight === 0.75;
                const down = step.isBeat
                    // At the plainest, only the downbeat, then only the strong pulses; in the middle the strong pulse is
                    // sometimes let go by, the hand still moving, which is what gives a strum its lilt.
                    && (activity >= 3 || step.stepInBar === 0 || (activity === 2 && strong))
                    && !(strong && activity >= 4 && activity <= 7 && rng.child(`miss:${step.stepInBar}`).next() < 0.5);
                const offbeat = step.isEighth && !step.isBeat;
                const up = (offbeat && activity >= 4 && rng.child(`up:${step.stepInBar}`).next() < (activity - 2) / 6)
                    || (!step.isEighth && activity >= 8 && rng.child(`sixteenth:${step.stepInBar}`).next() < (activity - 7) / 4);
                if (down || (step.isChordStart && !up)) {
                    hits.push({ tick: step.tick, pitches: shape, weight: step.metricWeight, scale: 1, spread: DOWN_SPREAD, lane: "both" });
                } else if (up) {
                    // An upstroke catches the top strings.
                    hits.push({ tick: step.tick, pitches: shape.slice(-4), weight: step.metricWeight, scale: 0.78, spread: -UP_SPREAD, lane: "both" });
                }
            }
            return hits;
        },
        hold: (harmony) => ({ pitches: shapeOf(harmony), spread: DOWN_SPREAD * 2 }),
    };
}

function fingerpicker(gamut: Gamut, offset: number): Player {
    const shapeOf = shapes(gamut, offset);
    return {
        bar({ steps, activity, rng }) {
            const hits: Hit[] = [];
            let pulse = 0;
            let finger = 0;
            for (const step of steps) {
                const shape = shapeOf(step.harmony);
                if (shape.length < 3) {
                    continue;
                }
                const upper = shape.slice(-3);
                if (step.isBeat) {
                    // The thumb alternates between the bass and the next string up, as Travis picking does.
                    const thumb = pulse % 2 === 0 || shape.length < 4 ? shape[0] : shape[1];
                    hits.push({ tick: step.tick, pitches: [thumb], weight: step.metricWeight, scale: 1, spread: 0, lane: "bass" });
                    if (step.stepInBar === 0) {
                        hits.push({ tick: step.tick, pitches: [upper[2]], weight: 0.6, scale: 0.85, spread: 0, lane: "upper" });
                    }
                    pulse++;
                    continue;
                }
                const pick = step.isEighth
                    ? activity >= 4 || finger % 2 === 0
                    : activity >= 7 && rng.child(`pick:${step.stepInBar}`).next() < (activity - 6) / 4;
                if (pick) {
                    // The fingers work down and back up the top strings.
                    const order = [2, 1, 2, 0];
                    hits.push({ tick: step.tick, pitches: [upper[order[finger % order.length]]], weight: step.metricWeight, scale: 0.8, spread: 0, lane: "upper" });
                    finger++;
                }
            }
            return hits;
        },
        hold: (harmony) => ({ pitches: shapeOf(harmony), spread: ROLL_SPREAD }),
    };
}

/** A rootless voicing: the chord without its root, the bass player's; a triad keeps it, having too little else. */
function rootless(harmony: HarmonicContext): number[] {
    const { pitchClasses, rootPitchClass } = harmony.chord;
    if (pitchClasses.length < 4) {
        return pitchClasses;
    }
    const upper = pitchClasses.filter((pitchClass) => pitchClass !== rootPitchClass);
    return upper.length > 4 ? upper.filter((pitchClass) => pitchClass !== (rootPitchClass + 7) % 12) : upper;
}

function comper(band: Gamut): Player {
    const comp = { low: band.low, high: Math.min(band.high, band.low + 16) };
    let previous: number[] | null = null;
    const voice = (harmony: HarmonicContext) => {
        previous = voiceChord(rootless(harmony), previous, comp, band);
        return previous;
    };
    return {
        bar({ steps, activity, rng, nextHarmony }) {
            const candidates = steps.filter((step) => step.isBeat || (step.isEighth && !step.isBeat));
            if (candidates.length === 0) {
                return [];
            }
            // A few hits a bar, leaning on the offbeats; the busier, the more.
            const count = Math.min(candidates.length, 1 + Math.floor(activity / 4));
            const weights: number[] = candidates.map((step) => (step.stepInBar === 0 ? 1.2 : step.isBeat ? 0.7 : 1.5));
            const chosen = new Set<Step>();
            const pick = rng.child("comp");
            while (chosen.size < count) {
                const index = pick.weighted(weights);
                chosen.add(candidates[index]);
                weights[index] = 0;
            }
            const lastOffbeat = candidates.filter((step) => !step.isBeat).pop();
            return [...chosen].sort((a, b) => a.tick - b.tick).map((step): Hit => {
                // The bar's last offbeat anticipates the next chord, as a comper pushes into the change.
                const anticipates = step === lastOffbeat && nextHarmony !== null && nextHarmony.index !== step.harmony.index;
                return { tick: step.tick, pitches: voice(anticipates ? nextHarmony! : step.harmony), weight: Math.max(0.5, step.metricWeight),
                    scale: 0.95, spread: 0, lane: "both", maxTicks: Math.round(1.5 * PPQ) };
            });
        },
        hold: (harmony) => ({ pitches: voice(harmony), spread: 0 }),
    };
}

function montuno(band: Gamut, gamut: Gamut): Player {
    let previous: number | null = null;
    const high = { low: band.low + 3, high: Math.min(band.high + 3, gamut.high - 12) };
    const toneAt = (harmony: HarmonicContext, index: number): number[] => {
        const triad = harmony.chord.pitchClasses.slice(0, 3);
        const order = [0, 1, 2, 1, 0, 2, 1, 2];
        const pitchClass = triad[order[index % order.length] % triad.length];
        const options = pitchesOfClass(pitchClass, high.low, Math.max(high.low, high.high));
        const pitch = options.length === 0 ? high.low : options.reduce((best, candidate) =>
            (previous === null ? Math.abs(candidate - (high.low + high.high) / 2) : Math.abs(candidate - previous))
                < (previous === null ? Math.abs(best - (high.low + high.high) / 2) : Math.abs(best - previous)) ? candidate : best);
        previous = pitch;
        return pitch + 12 <= gamut.high ? [pitch, pitch + 12] : [pitch];
    };
    return {
        bar({ meter, steps, activity, barInPhrase }) {
            const eighths = steps.filter((step) => step.isEighth);
            const hits: Hit[] = [];
            let count = 0;
            eighths.forEach((step) => {
                const eighth = Math.round((step.stepInBar * meter.stepTicks) / EIGHTH_TICKS);
                // A two-bar figure, the second bar answering the first off the beat.
                const onFigure = barInPhrase % 2 === 0 ? eighth % 3 !== 1 : eighth % 3 !== 0;
                if (!onFigure || (activity <= 3 && count % 2 === 1)) {
                    count += onFigure ? 1 : 0;
                    return;
                }
                const pitches = toneAt(step.harmony, count++);
                // Busier, the octave is filled with the chord's third or fifth.
                if (activity >= 6 && pitches.length === 2) {
                    const inner = pitchesOfClass(step.harmony.chord.pitchClasses[count % 2 === 0 ? 1 : 2] ?? step.harmony.chord.pitchClasses[0],
                        pitches[0] + 1, pitches[1] - 1)[0];
                    if (inner !== undefined) {
                        pitches.splice(1, 0, inner);
                    }
                }
                hits.push({ tick: step.tick, pitches, weight: step.metricWeight, scale: 1, spread: 0, lane: "both", maxTicks: Math.round(0.45 * PPQ) });
            });
            return hits;
        },
        hold: (harmony) => ({ pitches: toneAt(harmony, 0), spread: 0 }),
    };
}

function skanker(band: Gamut): Player {
    let previous: number[] | null = null;
    const voice = (harmony: HarmonicContext) => {
        previous = voiceChord(harmony.chord.pitchClasses.slice(0, 3), previous, band, band);
        return previous;
    };
    return {
        bar({ meter, steps, activity }) {
            const chop = (step: Step, scale: number): Hit => ({ tick: step.tick, pitches: voice(step.harmony), weight: 0.75, scale, spread: 0,
                lane: "both", maxTicks: Math.round(1.5 * meter.stepTicks) });
            if (activity <= 4) {
                // The backbeats: the pulses that are neither the downbeat nor the bar's second accent.
                return steps.filter((step) => step.isBeat && step.stepInBar !== 0 && step.metricWeight < 0.75).map((step) => chop(step, 1));
            }
            const hits = steps.filter((step) => step.isEighth && !step.isBeat).map((step) => chop(step, 1));
            if (activity >= 8) {
                // A doubled chop: the sixteenth after each offbeat, lighter.
                const doubles = steps.filter((step) => hits.some((hit) => hit.tick === step.tick - meter.stepTicks) && !step.isEighth);
                hits.push(...doubles.map((step) => chop(step, 0.75)));
            }
            return hits;
        },
        hold: (harmony) => ({ pitches: voice(harmony), spread: 0 }),
    };
}

function stride(gamut: Gamut, band: Gamut, meter: Meter): Player {
    const bassBand = { low: gamut.low, high: Math.max(gamut.low + 11, Math.min(band.low - 1, gamut.low + 19)) };
    const chordBand = { low: Math.max(band.low, bassBand.high - 2), high: band.high };
    let previous: number[] | null = null;
    let lastBass: number | null = null;
    let fifthNext = false;
    let lastHarmony = -1;
    const bassNote = (harmony: HarmonicContext, activity: number): number[] => {
        if (harmony.index !== lastHarmony) {
            fifthNext = false;
            lastHarmony = harmony.index;
        }
        // The root (or a slash chord's bass) first, then the fifth, taking turns until the chord changes.
        const pitchClass = fifthNext ? (harmony.chord.rootPitchClass + 7) % 12 : harmony.chord.bassPitchClass;
        fifthNext = !fifthNext;
        const options = pitchesOfClass(pitchClass, bassBand.low, bassBand.high);
        const target = lastBass ?? (bassBand.low + bassBand.high) / 2;
        const pitch = options.length > 0 ? options.reduce((best, candidate) => (Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best))
            : bassBand.low;
        lastBass = pitch;
        return activity >= 7 && pitch - 12 >= gamut.low ? [pitch - 12, pitch] : [pitch];
    };
    const chord = (harmony: HarmonicContext) => {
        previous = voiceChord(harmony.chord.pitchClasses, previous, chordBand, gamut);
        return previous;
    };
    const bassPulses = new Set([meter.pulses[0], ...(meter.pulses.length >= 4 ? meter.pulses.filter((pulse) => pulse > 0 && pulse * 2 === meter.stepsPerBar) : [])]);
    return {
        bar({ steps, activity }) {
            const hits: Hit[] = [];
            for (const step of steps.filter((candidate) => candidate.isBeat)) {
                if (bassPulses.has(step.stepInBar)) {
                    hits.push({ tick: step.tick, pitches: bassNote(step.harmony, activity), weight: step.metricWeight, scale: 1, spread: 0, lane: "bass" });
                } else {
                    hits.push({ tick: step.tick, pitches: chord(step.harmony), weight: step.metricWeight, scale: 0.85, spread: 0, lane: "upper",
                        maxTicks: Math.round(0.8 * meter.beatTicks) });
                }
            }
            return hits;
        },
        hold: (harmony) => ({ pitches: [...bassNote(harmony, 0), ...chord(harmony)], spread: 0 }),
    };
}

function alberti(band: Gamut): Player {
    let previous: number[] | null = null;
    const voice = (harmony: HarmonicContext) => {
        previous = voiceChord(harmony.chord.pitchClasses.slice(0, 3), previous, band, band);
        return previous;
    };
    return {
        bar({ steps, activity }) {
            const notes = steps.filter((step) => (activity >= 5 ? true : step.isEighth));
            // Low, high, middle, high, over and over, starting again at the bar line and wherever the chord changes.
            const figure = [0, 2, 1, 2];
            let at = 0;
            return notes.map((step): Hit => {
                if (step.isBarStart || step.isChordStart) {
                    at = 0;
                }
                const chord = voice(step.harmony);
                const index = figure[at++ % figure.length];
                const pitch = chord[Math.round(index * (chord.length - 1) / 2)];
                return { tick: step.tick, pitches: [pitch], weight: step.isBeat ? step.metricWeight : 0.25, scale: 0.9, spread: 0, lane: "both" };
            });
        },
        hold: (harmony) => ({ pitches: voice(harmony), spread: 0 }),
    };
}
