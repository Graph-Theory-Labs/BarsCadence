'use strict';

import { getTechniqueSchema, IntentOptions, OptionFieldType, SectionType, SongArrangement, TechniqueId } from "@barscadence/barsdatamodels";

/**
 * How a section's place in the song's energy shapes it, when the song's
 * arrangement follows its energy (see SongArrangement).
 */
export interface SectionArrangement {
    /** Steps the busyness sliders move: up in a chorus, down in the quiet sections. */
    shift: number;
    /** Semitones melodic lines sit above (or below) where they otherwise would. */
    lift: number;
    /** The song's last chorus, its peak: a single melody is doubled an octave, up or down, wherever more of it fits. */
    climax: boolean;
    /** Chord voicings reach down to the root an octave below. */
    widen: boolean;
}

export const AS_SET: SectionArrangement = { shift: 0, lift: 0, climax: false, widen: false };

/** Busyness steps by the kind of section: the chorus up, the quiet sections down, the rest as set. */
const SHIFT: Partial<Record<SectionType, number>> = {
    [SectionType.CHORUS]: 1,
    [SectionType.INTRO]: -1,
    [SectionType.BREAKDOWN]: -1,
    [SectionType.OUTRO]: -1,
};

/** Semitones a quiet section's lines sit lower, keeping the height for the choruses. */
const QUIET_DROP = 4;

/** Semitones the last chorus's lines sit higher than the other choruses'. */
const CLIMAX_LIFT = 2;

/** The sliders that say how busy a part is, which the section's energy moves. */
const BUSYNESS = new Set(["density", "activity", "intensity", "complexity"]);

/**
 * Each entry of the song order's arrangement. A chorus is a step busier
 * than a verse and an intro, breakdown or outro a step sparer, as
 * Expression plays them louder and softer; a verse, a bridge and a
 * section without a type are as set. The last chorus of a song with more than one is the
 * peak: a step busier again, its lines higher, its melodies doubled.
 */
export function arrangeSong(sectionTypes: SectionType[], mode: SongArrangement): SectionArrangement[] {
    if (mode !== "energy") {
        return sectionTypes.map(() => AS_SET);
    }
    const choruses = sectionTypes.map((type, i) => (type === SectionType.CHORUS ? i : -1)).filter((i) => i >= 0);
    const peak = choruses.length > 1 ? choruses[choruses.length - 1] : -1;
    return sectionTypes.map((type, i) => {
        const climax = i === peak;
        const shift = (SHIFT[type] ?? 0) + (climax ? 1 : 0);
        return {
            shift,
            lift: shift < 0 ? -QUIET_DROP : climax ? CLIMAX_LIFT : 0,
            climax,
            widen: type === SectionType.CHORUS,
        };
    });
}

/** A block's options as its section's energy plays them: each busyness slider moved by the section's shift, kept in its range. */
export function arrangeOptions(technique: TechniqueId, options: IntentOptions, arrangement: SectionArrangement): IntentOptions {
    if (arrangement.shift === 0) {
        return options;
    }
    const schema = getTechniqueSchema(technique);
    const arranged: IntentOptions = { ...options };
    for (const field of schema?.options ?? []) {
        if (field.type === OptionFieldType.SLIDER && BUSYNESS.has(field.key) && typeof arranged[field.key] === "number") {
            arranged[field.key] = Math.max(field.min, Math.min(field.max, (arranged[field.key] as number) + arrangement.shift));
        }
    }
    return arranged;
}
