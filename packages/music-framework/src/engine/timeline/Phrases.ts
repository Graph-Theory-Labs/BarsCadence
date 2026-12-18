'use strict';

import { Rng } from "../random/Rng";
import { fixedForm, planForm } from "./Form";
import { Meter } from "./Meter";

/** One time through a progression: where it starts and ends in the section. */
export interface ProgressionPass {
    progressionId: string;
    startTick: number;
    endTick: number;
}

/** A phrase of the section, in bars, and its place in the section's form. */
export interface SectionPhrase {
    startBar: number;
    length: number;
    /** Phrases with the same letter play the same material: "0" is A, "1" is B, and so on. */
    letter: string;
    /** A restatement that ends differently (A'). */
    prime: boolean;
    /** Whether the phrase closes on a cadence: it is two bars or more, in a section of more than one. */
    cadence: boolean;
}

/** How strongly the section's form leans on returning to A, as a melody's default repeatability would. */
const SECTION_REPEATABILITY = 5 / 9;

/**
 * The section's phrases, which every part reads: the melody closes them,
 * the counter melody answers them, the chords and arpeggios mark their
 * ends and change with their letters, and the groove fills and crashes at
 * their edges. The section's form (AA'BA', ABAC and so on) is the one set
 * on the section, or else chosen here, seeded by the section, so every
 * part plays the same one.
 *
 * There is a phrase for each time a progression plays, so a phrase closes
 * where the harmony does. A progression shorter than four
 * bars is taken twice or more in a row (a two-bar loop makes four-bar
 * phrases), and one longer than eight is cut at even bar lines: into
 * fours when it divides by four (a twelve-bar blues goes 4 + 4 + 4),
 * otherwise into halves.
 *
 * When a progression starts or ends inside a bar, as eight chords over
 * five and a half bars do, there are no bar lines to follow, and the
 * section is phrased in fours from its start.
 */
export function sectionPhrases(meter: Meter, passes: ProgressionPass[], lengthTicks: number, rng: Rng,
    pattern?: string): SectionPhrase[] {
    const layout = phraseLayout(meter, passes, lengthTicks);
    const form = pattern ? fixedForm(pattern, layout.length) : planForm(layout.length, SECTION_REPEATABILITY, rng);
    return layout.map((phrase, i) => ({
        ...phrase,
        letter: String(form[i].letter),
        prime: form[i].prime,
        cadence: layout.length > 1 && phrase.length >= 2,
    }));
}

function phraseLayout(meter: Meter, passes: ProgressionPass[], lengthTicks: number): { startBar: number; length: number }[] {
    const { barTicks } = meter;
    const barCount = Math.ceil(lengthTicks / barTicks);
    if (passes.some((pass) => pass.startTick % barTicks !== 0 || pass.endTick % barTicks !== 0)) {
        return inFours(barCount);
    }

    // Consecutive passes of a short progression are grouped until they fill four bars.
    const groups: { progressionId: string; startBar: number; length: number }[] = [];
    for (const pass of passes) {
        const startBar = pass.startTick / barTicks;
        const length = (pass.endTick - pass.startTick) / barTicks;
        const last = groups[groups.length - 1];
        if (last && last.progressionId === pass.progressionId && last.length < 4 && last.startBar + last.length === startBar) {
            last.length += length;
        } else {
            groups.push({ progressionId: pass.progressionId, startBar, length });
        }
    }

    const phrases: { startBar: number; length: number }[] = [];
    for (const group of groups) {
        let at = group.startBar;
        for (const length of splitBars(group.length)) {
            phrases.push({ startBar: at, length });
            at += length;
        }
    }
    return phrases;
}

function inFours(barCount: number): { startBar: number; length: number }[] {
    const phrases: { startBar: number; length: number }[] = [];
    for (let startBar = 0; startBar < barCount; startBar += 4) {
        phrases.push({ startBar, length: Math.min(4, barCount - startBar) });
    }
    return phrases;
}

/** A stretch of bars cut into phrase lengths: whole up to eight, fours when it divides by four, else halves. */
function splitBars(bars: number): number[] {
    if (bars <= 8) {
        return [bars];
    }
    if (bars % 4 === 0) {
        return Array.from({ length: bars / 4 }, () => 4);
    }
    const half = Math.ceil(bars / 2);
    return [...splitBars(half), ...splitBars(bars - half)];
}
