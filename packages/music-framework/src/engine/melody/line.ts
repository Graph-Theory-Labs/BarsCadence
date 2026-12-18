'use strict';

import { IntentOptions } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { pickBest, scoreLine } from "../score/scorer";
import { centerOf, planBand } from "../pitch/register";
import { gapDurations, velocityFor } from "../rhythm/articulate";
import { clampLevel } from "../rhythm/onsets";
import { BuildContext } from "../techniques/Technique";
import { followPhrases, MotifParams, phrasesOf, planBars } from "./motif";
import { answerBars, progressionSpans } from "./phrasing";
import { MelodyOnset, RealizeParams, realizePitches } from "./realize";
import { harvestTheme, ThemeRole } from "./theme";
import { Idiom, IDIOMS } from "./idiom";
import { Ornaments, ORNAMENTS } from "./ornaments";

/**
 * How a developed song's last chorus soars: its lines sit higher by
 * SOAR_LIFT semitones where the instrument has room, move a step busier,
 * and of the candidate lines the one reaching highest is favored, by
 * SOAR_REACH of a point per semitone of its top note.
 */
const SOAR_LIFT = 2;
const SOAR_COMPLEXITY = 1;
const SOAR_REACH = 0.35;

export interface LineConfig {
    /** Where the line sits relative to the instrument's center, in semitones. */
    centerOffset: number;
    halfRange: number;
    motif: MotifParams;
    complexity: number;
    legato: unknown;
    dynamics: unknown;
    structuralBias?: RealizeParams["structuralBias"];
    against?: RealizeParams["against"];
    chromaticChance?: number;
    chordToneTarget: number;
    /** How many realizations to try; the best by score is kept. */
    candidates: number;
    /** Whether a note always sounds where the chord changes. Default true. */
    includeChordStarts?: boolean;
    /** Record the line's phrases in the occupancy, for a counter melody to follow. */
    publishPhrases?: boolean;
    /** Follow the phrases of the melodies already on other instruments, where there are any. */
    followPhrases?: boolean;
    /** What the line does with the song's themes; see ThemeRole. */
    theme?: ThemeRole | null;
    /** The language the line speaks; see Idiom. */
    idiom?: Idiom;
    /** Leave the second half of each phrase to the Response blocks at these spans (see answerBars). */
    leaveToAnswer?: { startTick: number; endTick: number }[];
}

/**
 * What melody, counter melody and riff share: a band for the line, a
 * bar-by-bar plan from a motif, onsets from that plan plus every chord
 * change, and then several realizations of the pitches, of which the one
 * that scores best is kept. The rhythm is the seed's and does not change
 * between candidates; only the pitches do.
 */
export function buildLine(context: BuildContext, rng: Rng, config: LineConfig): NoteEvent[] {
    const { timeline } = context;
    const { meter } = timeline;
    const gamut = context.gamut!;
    const role = config.theme ?? null;
    // A last chorus sits higher, by the themes' soar or the arrangement's peak, not both.
    const arranged = context.arrangement?.lift ?? 0;
    const lift = context.form.lineLift + Math.max(role?.soar ? SOAR_LIFT : 0, arranged, 0);
    const complexity = Math.min(10, clampLevel(config.complexity, 5) + (role?.soar ? SOAR_COMPLEXITY : 0));
    const planned = planBand(gamut, centerOf(gamut) + config.centerOffset + lift, config.halfRange, context.occupancy,
        context.instrument.instrumentId, context.startTick, context.endTick).band;
    // A quiet section's line sits lower. It drops after the band is planned, so the room made for other lines is not
    // undone by asking for a lower one, which would only be moved up out of their way.
    const drop = Math.max(Math.min(arranged, 0), gamut.low - planned.low);
    const band = { low: planned.low + drop, high: planned.high + drop };

    const steps = timeline.stepsBetween(context.startTick, context.endTick);
    if (steps.length === 0) {
        return [];
    }
    const firstBar = steps[0].bar;
    const barCount = steps[steps.length - 1].bar - firstBar + 1;
    const lastBar = firstBar + barCount - 1;
    // A counter melody follows the melody it answers; every line follows the section's phrases and form.
    const leads = config.followPhrases
        ? context.occupancy.leadPhrases(firstBar, lastBar, context.instrument.instrumentId).map((phrase) => ({
            start: phrase.firstBar - firstBar, length: phrase.length, letter: phrase.letter, prime: phrase.prime, cadence: phrase.cadence,
        }))
        : [];
    const guides = leads.length > 0 ? leads : timeline.phrases.map((phrase) => ({
        start: phrase.startBar - firstBar, length: phrase.length, letter: phrase.letter, prime: phrase.prime, cadence: phrase.cadence,
    }));
    const spans = progressionSpans(timeline, firstBar, barCount);
    const motif = { ...config.motif, spans, phrases: followPhrases(barCount, guides, spans), take: role?.take ?? 0,
        ...(role?.use ? { theme: role.use } : {}) };
    const plans = planBars(meter, barCount, motif, rng.child("motif"));
    if (config.publishPhrases) {
        context.occupancy.addPhrases(phrasesOf(plans).map((phrase) => ({
            instrumentId: context.instrument.instrumentId,
            firstBar: firstBar + phrase.start,
            length: phrase.length,
            letter: `${context.intent.intentBlockId}:${phrase.letter}`,
            prime: phrase.prime,
            cadence: phrase.cadence,
        })));
    }

    const span = context.endTick - context.startTick;
    const phraseBars = new Map<number, number[]>();
    plans.forEach((plan, bar) => phraseBars.set(plan.phrase, (phraseBars.get(plan.phrase) ?? []).concat(bar)));
    // A melody answered by a Response sings only the call: the second half of each phrase is the answer's.
    const answered = config.leaveToAnswer && config.leaveToAnswer.length > 0 ? answerBars(timeline, config.leaveToAnswer) : new Set<number>();
    const onsets: MelodyOnset[] = steps
        .filter((step) => !answered.has(step.bar))
        .filter((step) => plans[step.bar - firstBar].onsets.includes(step.stepInBar)
            || (step.isChordStart && config.includeChordStarts !== false))
        .map((step) => {
            const bar = step.bar - firstBar;
            const barsOfPhrase = phraseBars.get(plans[bar].phrase)!;
            return {
                step,
                bar,
                position: (step.tick - context.startTick) / span,
                phrasePosition: (barsOfPhrase.indexOf(bar) + step.stepInBar / meter.stepsPerBar) / barsOfPhrase.length,
                structural: step.isChordStart || step.metricWeight >= 0.5,
                landing: false,
            };
        });
    if (onsets.length === 0) {
        return [];
    }
    // The last note of a phrase's closing bar is where the phrase lands.
    onsets.forEach((onset, i) => {
        if (plans[onset.bar].closes && onsets[i + 1]?.bar !== onset.bar) {
            onset.landing = true;
            onset.structural = true;
        }
    });

    const durations = gapDurations(
        onsets.map((onset) => onset.step.tick),
        onsets.map((onset) => Math.min(onset.step.harmony.endTick + meter.beatTicks, context.endTick)),
        config.legato);
    const realizeParams: RealizeParams = {
        band,
        complexity,
        take: role?.take ?? 0,
        plans,
        structuralBias: config.structuralBias,
        against: config.against,
        chromaticChance: config.chromaticChance,
        soundingAt: (tick) => context.occupancy.soundingAt(tick, context.instrument.instrumentId),
        idiom: config.idiom,
    };

    const candidates: NoteEvent[][] = [];
    for (let i = 0; i < Math.max(1, config.candidates); i++) {
        const pitches = realizePitches(onsets, realizeParams, rng.child(`candidate:${i}`));
        candidates.push(onsets.map((onset, k) => ({
            tick: onset.step.tick,
            durationTicks: durations[k],
            pitch: pitches[k],
            velocity: velocityFor(onset.step.metricWeight, config.dynamics),
        })));
    }

    // A soaring line is the candidate that does its job and reaches highest.
    const reach = (events: NoteEvent[]) => (role?.soar ? SOAR_REACH * Math.max(...events.map((event) => event.pitch)) : 0);
    const best = pickBest(candidates, (events) => scoreLine(events, {
        timeline,
        occupancy: context.occupancy,
        instrumentId: context.instrument.instrumentId,
        chordToneTarget: config.chordToneTarget,
        meanIntervalTarget: 1.5 + 0.3 * complexity,
        against: config.against?.pitchAt,
    }).total - reach(events));

    // A line the song takes its theme from gives up its opening motif as it was played.
    if (role?.record) {
        const motifBars = plans.map((plan, bar) => (plan.phrase === 0 && plan.kind === "original" ? firstBar + bar : -1)).filter((bar) => bar >= 0);
        const theme = harvestTheme(best, meter, motifBars);
        if (theme) {
            role.record(theme);
        }
    }
    return best;
}

/** A line's ornaments from its options; none unless it names a style. */
export function ornamentsFromOptions(options: IntentOptions): Ornaments {
    return ORNAMENTS.includes(options.ornaments as Ornaments) ? options.ornaments as Ornaments : "none";
}

/** A line's idiom from its options; the key's scale unless it names another. */
export function idiomFromOptions(options: IntentOptions): Idiom {
    return IDIOMS.includes(options.idiom as Idiom) ? options.idiom as Idiom : "diatonic";
}

/** The motif parameters every melodic technique reads the same way. */
export function motifFromOptions(options: IntentOptions, defaults: Partial<MotifParams> = {}): MotifParams {
    return {
        speed: (options.speed as number) ?? defaults.speed ?? 5,
        syncopation: (options.syncopation as number) ?? defaults.syncopation ?? 3,
        complexity: (options.complexity as number) ?? defaults.complexity ?? 5,
        repeatability: (options.repeatability as number) ?? defaults.repeatability ?? 6,
    };
}

export function halfRangeFrom(range: unknown): number {
    return 5 + Math.round(9 * ((clampLevel(range, 5) - 1) / 9));
}
