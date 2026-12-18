'use strict';

import { SectionType } from "@barscadence/barsdatamodels";
import { NoteEvent } from "../score/Score";
import { Meter } from "../timeline/Meter";

/**
 * A melodic idea the song carries from section to section: the bars of a
 * melody's opening motif as it was played, each with its onsets (steps
 * from the bar line) and every onset's pitch as semitones from the
 * theme's first note. A theme is a rhythm and a contour, never pitches:
 * wherever it is taken up it is moved onto the chords under it, as a
 * repeated bar is.
 */
export interface Theme {
    bars: ThemeBar[];
}

export interface ThemeBar {
    onsets: number[];
    offsets: number[];
}

/**
 * How a section takes up a theme. state: as it was. augment: at half speed,
 * each bar spread over two. fragment: the first half of its first bar,
 * stated twice. invert: the contour upside down.
 */
export type ThemeTreatment = "state" | "augment" | "fragment" | "invert";

/** Which of the song's themes a section of each type takes up, and how. Sections not listed keep their own material. */
export const THEME_USE: Partial<Record<SectionType, { theme: "hook" | "verse"; treatment: ThemeTreatment }>> = {
    [SectionType.CHORUS]: { theme: "hook", treatment: "state" },
    [SectionType.VERSE]: { theme: "verse", treatment: "state" },
    [SectionType.INTRO]: { theme: "hook", treatment: "augment" },
    [SectionType.OUTRO]: { theme: "hook", treatment: "augment" },
    [SectionType.BRIDGE]: { theme: "hook", treatment: "fragment" },
    [SectionType.BREAKDOWN]: { theme: "hook", treatment: "invert" },
};

/**
 * What a melody block does with the song's themes. It may be where a theme
 * comes from (record, called with what it played), take one up (use), or
 * neither. take counts the times its section has come round before, for a
 * developed song to sing it differently; soar lifts the last chorus.
 */
export interface ThemeRole {
    record?: (theme: Theme) => void;
    /** The theme's bars, treated as the section asks. */
    use?: ThemeBar[];
    take: number;
    soar: boolean;
}

/** A theme as a section takes it up. A phrase states as many of its bars as it has room for before its cadence. */
export function treatTheme(theme: Theme, treatment: ThemeTreatment, meter: Meter): ThemeBar[] {
    switch (treatment) {
        case "state":
            return theme.bars;
        case "invert":
            return theme.bars.map((bar) => ({ onsets: bar.onsets, offsets: bar.offsets.map((offset) => 0 - offset) }));
        case "fragment": {
            const half = meter.stepsPerBar / 2;
            const first = theme.bars[0];
            const head = first.onsets.map((onset, i) => ({ onset, offset: first.offsets[i] })).filter(({ onset }) => onset < half);
            if (head.length === 0 || !Number.isInteger(half)) {
                return [first];
            }
            const again = head.map(({ onset, offset }) => ({ onset: onset + half, offset })).filter(({ onset }) => onset < meter.stepsPerBar);
            const both = head.concat(again);
            return [{ onsets: both.map(({ onset }) => onset), offsets: both.map(({ offset }) => offset) }];
        }
        case "augment": {
            // Each onset twice as far from the theme's start: a bar of the theme becomes two.
            const out: ThemeBar[] = Array.from({ length: theme.bars.length * 2 }, () => ({ onsets: [], offsets: [] }));
            theme.bars.forEach((bar, b) => bar.onsets.forEach((onset, i) => {
                const step = (b * meter.stepsPerBar + onset) * 2;
                const target = out[Math.floor(step / meter.stepsPerBar)];
                target.onsets.push(step % meter.stepsPerBar);
                target.offsets.push(bar.offsets[i]);
            }));
            // A bar left empty by the stretch (a theme with nothing in its second half) is dropped from the end.
            while (out.length > 1 && out[out.length - 1].onsets.length === 0) {
                out.pop();
            }
            return out.map((bar) => (bar.onsets.length > 0 ? bar : { onsets: [0], offsets: [0] }));
        }
    }
}

/**
 * The theme a melody played in the given bars of the section: the notes
 * starting in each, one per onset, the lowest where two start together,
 * as semitones from the first. Null when the bars are silent.
 */
export function harvestTheme(events: NoteEvent[], meter: Meter, sectionBars: number[]): Theme | null {
    const bars: ThemeBar[] = [];
    let first: number | null = null;
    for (const bar of sectionBars) {
        const start = bar * meter.barTicks;
        const byStep = new Map<number, number>();
        for (const event of events) {
            if (event.tick < start || event.tick >= start + meter.barTicks) {
                continue;
            }
            const step = Math.round((event.tick - start) / meter.stepTicks);
            if (step >= meter.stepsPerBar) {
                continue;
            }
            byStep.set(step, Math.min(byStep.get(step) ?? event.pitch, event.pitch));
        }
        const onsets = [...byStep.keys()].sort((a, b) => a - b);
        if (onsets.length > 0 && first === null) {
            first = byStep.get(onsets[0])!;
        }
        bars.push({ onsets, offsets: onsets.map((step) => byStep.get(step)! - (first ?? 0)) });
    }
    if (first === null) {
        return null;
    }
    // Leading silent bars would state the theme as a rest.
    while (bars.length > 0 && bars[0].onsets.length === 0) {
        bars.shift();
    }
    return { bars };
}
