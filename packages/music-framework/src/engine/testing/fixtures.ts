'use strict';

import { BaseIntentBlockModel, ChordProgressionModel, CompositionModel, DrumKitTechnique, InstrumentType,
    MelodyTechnique, MusicIntent, RhythmTechnique, BaseInstrumentModel, ChordModel } from "@barscadence/barsdatamodels";

export const PIANO_ID = "piano";
export const LEAD_ID = "lead";
export const DRUMS_ID = "drums";
export const VERSE_ID = "verse";
export const CHORUS_ID = "chorus";

function chord(tonicNote: string, chordType: string, duration: string[] = ["1"]): ChordModel {
    return { tonicNote, chordType, duration: duration as ChordModel["duration"], rootNote: "" };
}

export function progression(id: string, tonic: string, scale: string, chords: ChordModel[]): ChordProgressionModel {
    return { chordProgressionId: id, chordSequence: chords, chordProgressionMetadata: { tonic, scale, shortName: id } };
}

export function intent(type: MusicIntent, technique: string, start: number, duration: number, seed: number,
    id: string = `${type}-${start}-${seed}`, options: Record<string, number | string | boolean> = {}): BaseIntentBlockModel {
    return {
        intentBlockId: id,
        type,
        startingEightNoteNumber: start,
        durationInEightNotes: duration,
        algorithmType: technique as BaseIntentBlockModel["algorithmType"],
        algorithmOptions: { seed, ...options },
    };
}

/** The fixture with one section and only the intents given, for testing a technique on its own. */
export function soloComposition(intents: { instrumentId: string; intent: BaseIntentBlockModel }[],
    timeSignature: string = "4/4"): CompositionModel {
    const model = makeComposition(timeSignature);
    model.songFramework.songBlockIds = [VERSE_ID];
    const tracks: CompositionModel["songBlocks"][number]["instrumentTracks"] = {};
    for (const { instrumentId, intent: block } of intents) {
        tracks[instrumentId] = (tracks[instrumentId] ?? []).concat(block);
    }
    model.songBlocks[0].instrumentTracks = tracks;
    return model;
}

export const instruments: BaseInstrumentModel[] = [
    {
        instrumentId: PIANO_ID, instrumentShortName: "Piano", instrumentType: InstrumentType.INSTRUMENT,
        gamutDefinition: { lowerBound: "A1", upperBound: "C7" },
        uiData: { samplerDeviceOptions: { volumePercentage: 50 } },
    } as BaseInstrumentModel,
    {
        instrumentId: LEAD_ID, instrumentShortName: "Lead", instrumentType: InstrumentType.INSTRUMENT,
        gamutDefinition: { lowerBound: "E3", upperBound: "E6" },
        uiData: { samplerDeviceOptions: { volumePercentage: 50 } },
    } as BaseInstrumentModel,
    {
        instrumentId: DRUMS_ID, instrumentShortName: "Drums", instrumentType: InstrumentType.DRUM_KIT,
        drumKitMapId: "GENERAL_MIDI",
        uiData: { samplerDeviceOptions: { volumePercentage: 50 } },
    } as BaseInstrumentModel,
];

/** Two sections of four bars each in 4/4, one instrument of each kind, one intent per track per section. */
export function makeComposition(timeSignature: string = "4/4"): CompositionModel {
    const verse = progression("p-verse", "C", "major", [chord("C", "M"), chord("A", "m"), chord("F", "M"), chord("G", "M")]);
    const chorus = progression("p-chorus", "C", "major", [chord("F", "M", ["2"]), chord("G", "M", ["2"]), chord("C", "M"), chord("C", "M")]);

    return {
        songFramework: {
            songFrameworkShortName: "fixture",
            songDescription: "",
            instrumentIds: [PIANO_ID, LEAD_ID, DRUMS_ID],
            songBlockIds: [VERSE_ID, CHORUS_ID],
            chordProgressions: [verse.chordProgressionId, chorus.chordProgressionId],
            songFrameworkMetadata: { bpm: 120, timeSignature, tonicNote: "C", scale: "major" },
            drumKitMaps: {},
        },
        instruments,
        chordProgressions: [verse, chorus],
        songBlocks: [
            {
                songBlockId: VERSE_ID, songBlockShortName: "Verse", progressionIds: [verse.chordProgressionId],
                instrumentTracks: {
                    [PIANO_ID]: [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 32, 1, "verse-chords")],
                    [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 8, 24, 2, "verse-melody")],
                    [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 32, 3, "verse-groove")],
                },
            },
            {
                songBlockId: CHORUS_ID, songBlockShortName: "Chorus", progressionIds: [chorus.chordProgressionId],
                instrumentTracks: {
                    [PIANO_ID]: [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 24, 4, "chorus-chords")],
                    [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, 5, "chorus-melody")],
                    [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 32, 6, "chorus-groove")],
                },
            },
        ],
    };
}

export function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}
