'use strict';

import { SectionType } from "@barscadence/barsdatamodels";

/**
 * What a section's type does to the music. The sliders already say how busy
 * and loud a block is, and templates set them per section; the type says
 * what no slider can: where the section opens, lifts, strips back and ends.
 */
export interface SectionForm {
    /** The groove opens the section on a crash. */
    opensWithCrash: boolean;
    /** The groove crashes at the start of every phrase, not only after a fill. */
    crashesEachPhrase: boolean;
    /** The share of the section's bars, from its start, that the kick sits out. */
    kickRestsFor: number;
    /** The groove plays another of its genre's beats than the seed would pick. */
    changesBeat: boolean;
    /** Semitones melodic lines sit above where they otherwise would. */
    lineLift: number;
    /** The section ends the song: it fades, and its last bar is one held chord. */
    endsSong: boolean;
}

const PLAIN: SectionForm = {
    opensWithCrash: true,
    crashesEachPhrase: false,
    kickRestsFor: 0,
    changesBeat: false,
    lineLift: 0,
    endsSong: false,
};

const FORMS: { [type in SectionType]: SectionForm } = {
    // The song begins quietly: no crash before anything has happened.
    [SectionType.INTRO]: { ...PLAIN, opensWithCrash: false },
    [SectionType.VERSE]: PLAIN,
    // The chorus lands on every phrase and the lines rise above the verse's.
    [SectionType.CHORUS]: { ...PLAIN, crashesEachPhrase: true, lineLift: 3 },
    // The bridge is somewhere else: the drums change beat.
    [SectionType.BRIDGE]: { ...PLAIN, changesBeat: true },
    // The breakdown strips back to hats and snare, and the kick comes back halfway to build.
    // Metal's breakdown is its heaviest part instead; the groove keeps the kick there.
    [SectionType.BREAKDOWN]: { ...PLAIN, opensWithCrash: false, kickRestsFor: 0.5 },
    [SectionType.OUTRO]: { ...PLAIN, endsSong: true },
    [SectionType.OTHER]: PLAIN,
};

export function formOf(sectionType: SectionType): SectionForm {
    return FORMS[sectionType] ?? PLAIN;
}

/** How far an ending section has faded by its last bar. */
export const OUTRO_FADE_TO = 0.75;
