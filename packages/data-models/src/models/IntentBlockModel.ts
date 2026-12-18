'use strict';

import { MusicIntent } from "./structure/MusicIntent";
import { DrumKitTechnique, MelodyTechnique, RhythmTechnique, TechniqueId } from "./intents/TechniqueId";
import { getTechniqueSchema, OptionFieldType } from "./intents/TechniqueSchema";

export type IntentOptionValue = number | string | boolean;

/**
 * Everything a technique needs beyond the block's position. The seed is
 * what makes two otherwise identical intents differ, and it is what makes
 * rendering the same composition twice give the same music.
 */
export interface IntentOptions {
    seed: number;
    [option: string]: IntentOptionValue;
}

/** One block on an instrument track: a span of a section and what to play in it. */
export interface BaseIntentBlockModel {

    intentBlockId : string;

    type : MusicIntent;

    startingEightNoteNumber : number;

    durationInEightNotes : number;

    algorithmType : TechniqueId;

    algorithmOptions : IntentOptions;
}

export interface MelodicIntentBlockModel extends BaseIntentBlockModel {
    type : MusicIntent.LEAD;
    algorithmType : MelodyTechnique;
}

export interface RhythmicIntentBlockModel extends BaseIntentBlockModel {
    type : MusicIntent.RHYTHM;
    algorithmType : RhythmTechnique;
}

export interface DrumKitIntentBlockModel extends BaseIntentBlockModel {
    type : MusicIntent.DRUM_KIT;
    algorithmType : DrumKitTechnique;
}

export type IntentBlockModel = MelodicIntentBlockModel | RhythmicIntentBlockModel | DrumKitIntentBlockModel;

/** A seed for a new intent: any 31-bit integer. */
export function newIntentSeed() : number {
    return Math.floor(Math.random() * 0x7fffffff);
}

/**
 * The options a technique starts with: the seed given, and every option in
 * the schema at its default. Options a technique gained after an intent was
 * saved come back as defaults from here too, so old intents keep rendering.
 */
export function defaultIntentOptions(techniqueId : TechniqueId, seed : number,
    existing? : Partial<IntentOptions>) : IntentOptions {
    const schema = getTechniqueSchema(techniqueId);
    if (!schema) {
        throw new Error(`unknown technique ${techniqueId}`);
    }

    const options : IntentOptions = { seed };
    for (const field of schema.options) {
        const given = existing?.[field.key];
        if (field.type === OptionFieldType.SLIDER && typeof given === "number") {
            options[field.key] = given;
        } else if (field.type === OptionFieldType.SELECT && typeof given === "string"
            && field.options.some((option) => option.value === given)) {
            options[field.key] = given;
        } else {
            options[field.key] = field.defaultValue;
        }
    }

    return options;
}
