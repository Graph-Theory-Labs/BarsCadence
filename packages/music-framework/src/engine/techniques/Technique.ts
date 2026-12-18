'use strict';

import { BaseInstrumentModel, BaseIntentBlockModel, IntentOptions, MusicIntent, SectionType, TechniqueId } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { Occupancy } from "../timeline/Occupancy";
import { Timeline } from "../timeline/Timeline";
import { Gamut } from "../pitch/register";
import { SectionForm } from "../form/sectionForm";
import { ThemeRole } from "../melody/theme";
import { SectionArrangement } from "../form/arrangement";

/** What a technique is handed: the section, the block, the instrument, and what is already playing. */
export interface BuildContext {
    timeline: Timeline;
    intent: BaseIntentBlockModel;
    instrument: BaseInstrumentModel;
    /** Null for a drum kit. */
    gamut: Gamut | null;
    /** The block's span in section ticks, clipped to the section. */
    startTick: number;
    endTick: number;
    occupancy: Occupancy;
    /** What the section is for; "other" when the section says nothing. */
    sectionType: SectionType;
    /** What that type asks of the music. */
    form: SectionForm;
    /** The type of the section after this one in the song, or null at the end of the song. */
    nextSectionType?: SectionType | null;
    /** What the block does with the song's themes, when the song shares them. */
    theme?: ThemeRole | null;
    /** The spans of the section's Response blocks that trade halves with the melody, which leaves them the second half of each phrase. */
    answeredBy?: { startTick: number; endTick: number }[];
    /** How the section's place in the song's energy shapes it, when the song's arrangement follows its energy. */
    arrangement?: SectionArrangement;
}

export interface Technique {
    id: TechniqueId;
    intentType: MusicIntent;
    /** Build order among intents of the same type; a technique that listens to others comes later. Default 0. */
    order?: number;
    /** Events in section ticks, all inside [startTick, endTick). */
    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[];
}
