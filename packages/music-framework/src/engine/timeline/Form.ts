'use strict';

import { Rng } from "../random/Rng";

/**
 * Forms for groups of phrases, as letters with a prime marking a
 * restatement that ends differently. The weight is how likely a form is at
 * full repeatability and at none; forms that return to A lean on the
 * first.
 */
const FORMS: { form: string; repeating: number; free: number }[][] = [
    [],
    [{ form: "A", repeating: 1, free: 1 }],
    [{ form: "AA'", repeating: 3, free: 1 }, { form: "AB", repeating: 1, free: 3 }],
    [{ form: "AA'B", repeating: 2, free: 1 }, { form: "ABA'", repeating: 2, free: 2 }, { form: "ABC", repeating: 0, free: 2 }],
    [
        { form: "AA'BA'", repeating: 3, free: 1 },
        { form: "AABA", repeating: 3, free: 1 },
        { form: "ABAC", repeating: 1, free: 3 },
        { form: "ABAB'", repeating: 2, free: 2 },
    ],
];

/**
 * The phrases' letters. Up to four phrases take one of the forms above;
 * a longer block is cut into groups of four that each take a form, with A
 * shared across the groups as the block's hook and the other letters new
 * in each. Given keys, a phrase may only restate one with the same key
 * (see PhraseSpan): forms that break that are passed over, and when every
 * form breaks it, the phrase that would restate gets new material
 * instead.
 */
export function planForm(phraseCount: number, repeatability: number, rng: Rng, keys?: string[]): { letter: number; prime: boolean }[] {
    const slots: { letter: number; prime: boolean }[] = [];
    const keyOfLetter = new Map<number, string>();
    let nextLetter = 1;

    const lettersOf = (form: string, groupStart: number, from: number): { letter: number; prime: boolean }[] => {
        const names = new Map<string, number>([["A", 0]]);
        let next = from;
        return form.match(/[A-Z]'?/g)!.map((token, i) => {
            if (!names.has(token[0])) {
                names.set(token[0], next++);
            }
            // A later group's opening A is a restatement of the hook with a new ending.
            return { letter: names.get(token[0])!, prime: token.endsWith("'") || (groupStart > 0 && i === 0) };
        });
    };
    const fits = (letters: { letter: number }[], groupStart: number): boolean => {
        if (!keys) {
            return true;
        }
        const seen = new Map(keyOfLetter);
        return letters.every(({ letter }, i) => {
            const key = keys[groupStart + i];
            const known = seen.get(letter);
            seen.set(letter, known ?? key);
            return known === undefined || known === key;
        });
    };

    for (let group = 0; group * 4 < phraseCount; group++) {
        const groupStart = group * 4;
        const size = Math.min(4, phraseCount - groupStart);
        const fitting = FORMS[size].filter((option) => fits(lettersOf(option.form, groupStart, nextLetter), groupStart));
        const options = fitting.length > 0 ? fitting : FORMS[size];
        const pick = options[rng.weighted(options.map((option) => repeatability * option.repeating + (1 - repeatability) * option.free))];
        const letters = lettersOf(pick.form, groupStart, nextLetter);
        nextLetter = Math.max(nextLetter, ...letters.map(({ letter }) => letter + 1));

        letters.forEach((slot, i) => {
            const key = keys?.[groupStart + i];
            const known = keyOfLetter.get(slot.letter);
            if (key !== undefined && known !== undefined && known !== key) {
                slots.push({ letter: nextLetter++, prime: false });
                return;
            }
            if (key !== undefined && known === undefined) {
                keyOfLetter.set(slot.letter, key);
            }
            slots.push(slot);
        });
    }
    return slots;
}

/**
 * A form set on the section, such as AABA, laid over its phrases in order
 * and started again after four. As with a chosen form, a later group's
 * opening A restates the first with a new ending.
 */
export function fixedForm(pattern: string, phraseCount: number): { letter: number; prime: boolean }[] {
    const tokens = pattern.match(/[A-Z]'?/g) ?? ["A"];
    return Array.from({ length: phraseCount }, (_, i) => {
        const token = tokens[i % tokens.length];
        const letter = token.charCodeAt(0) - "A".charCodeAt(0);
        return { letter, prime: token.endsWith("'") || (i >= tokens.length && i % tokens.length === 0 && letter === 0) };
    });
}
