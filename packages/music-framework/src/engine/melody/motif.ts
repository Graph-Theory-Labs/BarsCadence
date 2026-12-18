'use strict';

import { Rng } from "../random/Rng";
import { clampLevel, OnsetPickParams, pickBarOnsets } from "../rhythm/onsets";
import { landingStep, Meter } from "../timeline/Meter";
import { planForm } from "../timeline/Form";
import { PhraseSpan } from "./phrasing";
import { ThemeBar } from "./theme";

/**
 * original: a bar of a phrase's motif as first stated. repeat: the motif
 * again. vary, invert, fragment: variations of it. cadence: the bar that
 * closes a phrase. restate: a bar copied from an earlier phrase.
 */
export type BarKind = "original" | "repeat" | "vary" | "invert" | "fragment" | "cadence" | "restate";

/** What one bar of the block plays rhythmically, and whose shape its pitches follow. */
export interface BarPlan {
    kind: BarKind;
    /** Step indices in the bar that get a note. */
    onsets: number[];
    /** The bar whose realized shape this bar reproduces, or null for a free bar. */
    shapeFrom: number | null;
    /** Whether the shape is reproduced upside down. */
    mirror: boolean;
    /** Index of the phrase the bar belongs to. */
    phrase: number;
    /** The phrase's form letter; phrases with the same letter play the same material. */
    letter: string;
    /** Whether the bar ends its phrase with a cadence, so its last note should land. */
    closes: boolean;
    /**
     * For a bar stating a song theme: the block bar the theme starts in, and
     * each onset's pitch as semitones from the theme's first note.
     */
    theme?: { start: number; offsets: number[] };
}

export interface MotifParams {
    speed: number;
    syncopation: number;
    complexity: number;
    repeatability: number;
    /** An extra factor per step of a bar of the block, for a rhythm that leans away from another part's. */
    weightFor?: (stepInBar: number, bar: number) => number;
    /** Whether every bar starts with a note. Default true. */
    anchorDownbeat?: boolean;
    /** Phrases to follow, such as the melody's for a counter melody; by default the block plans its own. */
    phrases?: PhraseSlot[];
    /** Where the block's own phrases go, from its progressions; by default fours. */
    spans?: PhraseSpan[] | null;
    /**
     * How a phrase closes. land: a long note on the strong beat. answer:
     * hold while the other line leads in to its landing, then move while it
     * holds. Default land.
     */
    cadence?: "land" | "answer";
    /** A song theme, already treated, for the block's opening material to state in place of a motif of its own. */
    theme?: ThemeBar[];
    /**
     * Which time round the section is, in a song that develops its repeats.
     * After the first, the bars between a motif's statement and its cadence
     * are drawn afresh, a little less literally.
     */
    take?: number;
}

/** One phrase of the block: its bars, which material it plays, and how it ends. */
export interface PhraseSlot {
    /** First bar, within the block. */
    start: number;
    length: number;
    letter: string;
    /** A restatement with a new cadence (A'), rather than a literal one. */
    prime: boolean;
    /** Whether its last bar is a cadence. */
    cadence: boolean;
}

/** How much less literally a bar repeats its motif each time a developing section comes round, up to the third time. */
const DEVELOPMENT = 0.15;

/** Repeatability at or above this plays one phrase over and over, with no cadences: a riff, a loop. */
const LOOP_REPEATABILITY = 0.85;

/**
 * Plans the block in phrases, then bars. The block is cut into phrases of
 * four bars (two in a block of five to seven, one phrase in a block of four
 * or less), and the phrases get a form such as AA'BA', where each letter is
 * its own motif and a primed letter restates an earlier phrase with a new
 * ending. Inside a phrase the bars repeat its motif, literally with
 * probability set by repeatability or as a variation (new rhythm, the shape
 * inverted, the first half stated twice), and the last bar is a cadence:
 * the motif's first half and then one long note on a strong beat. At very
 * high repeatability there is one phrase, repeated, and no cadence.
 */
export function planBars(meter: Meter, barCount: number, params: MotifParams, rng: Rng): BarPlan[] {
    const repeatability = (clampLevel(params.repeatability, 6) - 1) / 9;
    const loop = repeatability >= LOOP_REPEATABILITY;
    const own = () => ownSlots(barCount, repeatability, rng, params.spans ?? null);
    const slots = loop ? loopSlots(params.phrases ?? own()) : params.phrases ?? own();

    const plans: BarPlan[] = [];
    const firstSlotOf = new Map<string, PhraseSlot>();
    // The block's opening material plays at the settings as given; the other letters contrast with it.
    const home = slots[0]?.letter;
    slots.forEach((slot, phrase) => {
        const { start, length, letter, prime, cadence } = slot;
        const earlier = firstSlotOf.get(letter);

        if (earlier === undefined || earlier.length < length) {
            firstSlotOf.set(letter, slot);
            const isHome = letter === home && earlier === undefined;
            const phraseRng = isHome ? rng : rng.child(earlier === undefined ? `phrase:${letter}` : `phrase:${letter}:${phrase}`);
            // Only the opening material states the song's theme; the letters after it contrast with it.
            plans.push(...planPhrase(meter, start, length, phrase, letter, cadence,
                isHome ? params : contrasting({ ...params, theme: undefined }, phraseRng.child("contrast")), repeatability, phraseRng));
            return;
        }

        // A restatement copies the earlier phrase bar for bar; a primed one closes on a new cadence.
        for (let k = 0; k < length; k++) {
            const from = earlier.start + k;
            if (k === length - 1 && cadence && (prime || plans[from].kind !== "cadence")) {
                const onsets = cadenceOnsets(meter, plans[earlier.start].onsets, prime ? rng.child(`cadence:${phrase}`) : null, params, start + k);
                plans.push({ kind: "cadence", onsets, shapeFrom: null, mirror: false, phrase, letter, closes: true });
                continue;
            }
            plans.push({ kind: "restate", onsets: plans[from].onsets, shapeFrom: from, mirror: false, phrase, letter, closes: plans[from].closes });
        }
    });

    return plans;
}

/**
 * The block's own phrases, lettered by a form. They go where the
 * progressions put them, or, without spans, in fours (twos in a block of
 * five to seven bars, one phrase in a block of four or less).
 */
function ownSlots(barCount: number, repeatability: number, rng: Rng, spans: PhraseSpan[] | null): PhraseSlot[] {
    const layout = spans ?? fixedSpans(0, barCount);
    const form = planForm(layout.length, repeatability, rng.child("form"), spans?.map((span) => span.key));
    return form.map(({ letter, prime }, phrase) => ({
        start: layout[phrase].start,
        length: layout[phrase].length,
        letter: String(letter),
        prime,
        cadence: layout.length > 1 && layout[phrase].length >= 2,
    }));
}

/** Bars from start cut into phrases of four, or two when there are five to seven, or one phrase of four or less. */
function fixedSpans(start: number, bars: number): { start: number; length: number }[] {
    const phraseLength = bars >= 8 ? 4 : bars >= 5 ? 2 : Math.max(1, bars);
    const spans: { start: number; length: number }[] = [];
    for (let at = 0; at < bars; at += phraseLength) {
        spans.push({ start: start + at, length: Math.min(phraseLength, bars - at) });
    }
    return spans;
}

/** The same phrases, all playing the first one's material, with no cadences. */
function loopSlots(slots: PhraseSlot[]): PhraseSlot[] {
    return slots.map((slot) => ({ ...slot, letter: "0", prime: false, cadence: false }));
}

/**
 * Phrases for a block that follows another line's: each of that line's
 * phrases, given in bars of the block (a start below zero began before
 * the block), keeps its letter while it lies whole inside the block, so
 * the block restates where the other line does. A phrase cut by either
 * end of the block becomes material of its own, and bars no phrase covers
 * are phrased as the block would phrase them alone.
 */
export function followPhrases(barCount: number, guides: PhraseSlot[], spans: PhraseSpan[] | null = null): PhraseSlot[] {
    const slots: PhraseSlot[] = [];
    let cursor = 0;
    const fillTo = (end: number) => {
        if (end <= cursor) {
            return;
        }
        const pieces = spans
            ? spans.map((span) => ({ start: Math.max(span.start, cursor), end: Math.min(span.start + span.length, end) }))
                .filter((piece) => piece.end > piece.start)
                .map((piece) => ({ start: piece.start, length: piece.end - piece.start }))
            : fixedSpans(cursor, end - cursor);
        for (const { start, length } of pieces) {
            slots.push({ start, length, letter: `own:${start}`, prime: false, cadence: length >= 2 });
        }
        cursor = end;
    };

    for (const guide of [...guides].sort((a, b) => a.start - b.start)) {
        const start = Math.max(guide.start, cursor);
        const end = Math.min(guide.start + guide.length, barCount);
        if (end <= start) {
            continue;
        }
        fillTo(start);
        const whole = start === guide.start && end === guide.start + guide.length;
        slots.push({
            start,
            length: end - start,
            letter: whole ? guide.letter : `cut:${start}`,
            prime: whole && guide.prime,
            cadence: end === guide.start + guide.length && guide.cadence,
        });
        cursor = end;
    }
    fillTo(barCount);
    return slots;
}

/** Bars for the first statement of a phrase's material. */
function planPhrase(meter: Meter, start: number, length: number, phrase: number, letter: string, cadence: boolean,
    params: MotifParams, repeatability: number, rng: Rng): BarPlan[] {
    const complexity = clampLevel(params.complexity, 5);
    // A theme is stated in the bars it takes, leaving the phrase its cadence.
    const theme = params.theme?.slice(0, Math.max(1, cadence ? length - 1 : length));
    const motifBars = theme ? theme.length : repeatability < 0.4 && length >= 4 ? 2 : 1;
    const motifs: number[][] = [];
    for (let i = 0; i < motifBars; i++) {
        motifs.push(theme ? theme[i].onsets : pickBarOnsets(meter, onsetParamsOf(params, start + i), rng.child(`motif:${i}`)));
    }

    const plans: BarPlan[] = [];
    for (let k = 0; k < length; k++) {
        const bar = start + k;
        const base = k % motifBars;
        if (k < motifBars) {
            plans.push({ kind: "original", onsets: motifs[base], shapeFrom: null, mirror: false, phrase, letter, closes: false,
                ...(theme ? { theme: { start, offsets: theme[base].offsets } } : {}) });
            continue;
        }
        if (cadence && k === length - 1) {
            plans.push({ kind: "cadence", onsets: cadenceOnsets(meter, motifs[0], null, params, bar), shapeFrom: null, mirror: false, phrase, letter, closes: true });
            continue;
        }

        const take = params.take ?? 0;
        const roll = rng.child(take > 0 ? `bar:${bar}:take:${take}` : `bar:${bar}`);
        if (roll.next() < 0.3 + 0.7 * repeatability - DEVELOPMENT * Math.min(take, 2)) {
            plans.push({ kind: "repeat", onsets: motifs[base], shapeFrom: start + base, mirror: false, phrase, letter, closes: false });
            continue;
        }

        const kinds: BarKind[] = complexity >= 4 ? ["vary", "invert", "fragment"] : ["vary"];
        const weights = complexity >= 4 ? [0.5, 0.25, 0.25] : [1];
        const kind = kinds[roll.weighted(weights)];
        if (kind === "invert") {
            plans.push({ kind, onsets: motifs[base], shapeFrom: start + base, mirror: true, phrase, letter, closes: false });
        } else if (kind === "fragment") {
            plans.push({ kind, onsets: fragment(motifs[base], meter), shapeFrom: null, mirror: false, phrase, letter, closes: false });
        } else {
            // A new rhythm moves a step in speed too; at the same settings the picker mostly lands on the motif again.
            const onsetParams = onsetParamsOf(params, bar);
            const nudged = { ...onsetParams, density: onsetParams.density + (roll.next() < 0.5 ? -1 : 1) };
            plans.push({ kind, onsets: pickBarOnsets(meter, nudged, roll.child("onsets")), shapeFrom: null, mirror: false, phrase, letter, closes: false });
        }
    }
    return plans;
}

/**
 * A phrase's closing bar: the notes the motif has before the landing, then
 * one long note on the bar's strongest beat after the downbeat, and
 * nothing after it. Given an rng, the notes before the landing are drawn
 * afresh, for a restatement that ends differently. An answering cadence
 * turns that around: the downbeat is held through the other line's
 * lead-in, and the notes come after its landing, while it holds.
 */
function cadenceOnsets(meter: Meter, motif: number[], rng: Rng | null, params: MotifParams, bar: number): number[] {
    const landing = landingStep(meter);
    if (landing === 0) {
        return motif.slice(0, 1);
    }
    const lead = rng ? pickBarOnsets(meter, onsetParamsOf(params, bar), rng) : motif;
    if (params.cadence === "answer") {
        const after = lead.filter((step) => step > landing);
        if (after.length > 0) {
            return (params.anchorDownbeat ?? true) ? [0, ...after] : after;
        }
    }
    const head = lead.filter((step) => step < landing);
    return head.concat(landing);
}



/**
 * The settings for a contrasting phrase (B, C): a step or two faster or
 * slower, and a little more syncopated, so its motif is not the first
 * phrase's rhythm drawn again.
 */
function contrasting(params: MotifParams, rng: Rng): MotifParams {
    const speed = clampLevel(params.speed, 5);
    const shifts = [-2, -1, 1, 2].filter((shift) => speed + shift >= 1 && speed + shift <= 10);
    return {
        ...params,
        speed: speed + rng.pick(shifts),
        syncopation: clampLevel(params.syncopation, 3) + 1 + rng.int(2),
    };
}

/** The onset picker's settings for one bar of the block. */
function onsetParamsOf(params: MotifParams, bar: number): OnsetPickParams {
    const { weightFor } = params;
    return { density: params.speed, syncopation: params.syncopation,
        anchorDownbeat: params.anchorDownbeat ?? true, weightFor: weightFor ? (step) => weightFor(step, bar) : undefined };
}

/**
 * The phrases a block's plan ended up with, for another line to follow:
 * where each starts, its letter, whether it closes on a cadence, and
 * whether it restates an earlier phrase with a new one.
 */
export function phrasesOf(plans: BarPlan[]): PhraseSlot[] {
    const slots: PhraseSlot[] = [];
    plans.forEach((plan, bar) => {
        const current = slots[slots.length - 1];
        if (current && plans[bar - 1].phrase === plan.phrase) {
            current.length++;
        } else {
            slots.push({ start: bar, length: 1, letter: plan.letter, prime: false, cadence: false });
        }
    });
    for (const slot of slots) {
        const first = plans[slot.start];
        const last = plans[slot.start + slot.length - 1];
        slot.cadence = last.closes;
        slot.prime = first.kind === "restate" && last.kind === "cadence";
    }
    return slots;
}

/** The first half of the bar's onsets, stated in both halves. */
function fragment(onsets: number[], meter: Meter): number[] {
    const half = meter.stepsPerBar / 2;
    const head = onsets.filter((step) => step < half);
    if (head.length === 0) {
        return onsets;
    }
    return head.concat(head.map((step) => step + half).filter((step) => step < meter.stepsPerBar));
}
