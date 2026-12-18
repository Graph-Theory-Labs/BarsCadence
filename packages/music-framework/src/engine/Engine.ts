'use strict';

import { BaseInstrumentModel, BaseIntentBlockModel, ChordProgressionModel, CompositionModel, defaultIntentOptions,
    ExportTarget, getTechniqueSchema, MelodyTechnique, InstrumentModel, InstrumentType, MusicIntent, SectionType, SongBlockModel,
    DEFAULT_EXPRESSION, DEFAULT_FEEL, instrumentIsSynth, instrumentSustains, EMPTY_SECTION_BARS, Feel, HARMONY_OPTIONS, DEFAULT_THEMES, THEMES_OPTIONS, ARRANGEMENT_OPTIONS, DEFAULT_ARRANGEMENT, SECTION_FORMS, sectionBeatTempos } from "@barscadence/barsdatamodels";
import { applyFeel } from "./rhythm/articulate";
import { EngineInputError } from "./errors";
import { Rng } from "./random/Rng";
import { scoreToMidi } from "./render/toMidi";
import { eventsToSvg } from "./render/toSvg";
import { IntentResult, NoteEvent, Score, SectionResult } from "./score/Score";
import { getTechnique } from "./techniques";
import { eighthNotesToTicks, PPQ } from "./time/Ticks";
import { Occupancy } from "./timeline/Occupancy";
import { Timeline } from "./timeline/Timeline";
import { parseTimeSignature } from "./timeline/Meter";
import { Gamut, gamutOf } from "./pitch/register";
import { formOf } from "./form/sectionForm";
import { shapeEnding } from "./form/ending";
import { shapeExpression, ShapedSection } from "./form/expression";
import { SongThemePlan } from "./form/themes";
import { arrangeOptions, arrangeSong, SectionArrangement } from "./form/arrangement";
import { Bends, BENDS, bendsFor } from "./pitch/bends";
import { ThemeRole } from "./melody/theme";

export interface RenderResult {
    midi: Uint8Array;
    instrumentTracks: { [instrumentId: string]: number };
    svgs: { [intentId: string]: string };
}

/** Generation order within a section: the foundation first, then what sits on it. */
const LAYER_ORDER: { [type in MusicIntent]: number } = {
    [MusicIntent.DRUM_KIT]: 0,
    [MusicIntent.RHYTHM]: 1,
    [MusicIntent.LEAD]: 2,
};

/**
 * The whole composition as the player wants it: one MIDI file with tracks
 * named by instrument id, and a preview per intent. A pure function of the
 * model: the same model gives the same bytes.
 */
export function renderComposition(model: CompositionModel): RenderResult {
    const score = buildScore(model);

    const svgs: { [intentId: string]: string } = {};
    for (const section of score.sections) {
        for (const intent of section.intents) {
            svgs[intent.intentId] = eventsToSvg(intent.events, intent.startTick, intent.endTick);
        }
    }

    const { bytes, instrumentTracks } = scoreToMidi(score, {
        instruments: model.instruments,
        drumKitMaps: model.songFramework.drumKitMaps ?? {},
        trackNames: "ID",
        includeEmptyTracks: true,
    });

    return { midi: bytes, instrumentTracks, svgs };
}

/** The opening of a song as the player wants it, and how long it is. */
export interface OpeningResult {
    midi: Uint8Array;
    instrumentTracks: { [instrumentId: string]: number };
    /** The opening's length, to the end of its last section: where what follows it begins. */
    lengthTicks: number;
    /** The file's ticks to a quarter note, to turn the length into time by the file's tempos. */
    ppq: number;
}

/**
 * The first `sectionCount` entries of the song order, as renderComposition
 * renders them, without the rest. The whole song is built, so each of them
 * plays as it does in the song: a groove fills into the section after it
 * and a build climbs to it, though that section is not in the file. A
 * player that plays a song on without end renders it a stretch at a time
 * this way, each stretch with the section after it, and joins them at
 * `lengthTicks`.
 */
export function renderOpening(model: CompositionModel, sectionCount: number): OpeningResult {
    const score = buildScore(model);
    if (!Number.isInteger(sectionCount) || sectionCount < 1 || sectionCount > score.sections.length) {
        throw new EngineInputError(`the song has ${score.sections.length} sections to open with, not ${sectionCount}`);
    }
    const sections = score.sections.slice(0, sectionCount);
    const { bytes, instrumentTracks } = scoreToMidi({ ...score, sections }, {
        instruments: model.instruments,
        drumKitMaps: model.songFramework.drumKitMaps ?? {},
        trackNames: "ID",
        includeEmptyTracks: true,
    });
    return { midi: bytes, instrumentTracks, lengthTicks: sections[sections.length - 1].endTick, ppq: score.ppq };
}

/**
 * Part of the composition as a file for a DAW: tracks named by instrument
 * short name, starting at tick zero, only instruments that play. Rendered
 * afresh from the model, which gives the same music the player got.
 */
export function exportMidi(model: CompositionModel, target: ExportTarget, trackNames: "SHORT_NAME" | "ID" = "SHORT_NAME"): Uint8Array {
    const score = selectTarget(buildScore(model), target);
    return scoreToMidi(score, {
        instruments: model.instruments,
        drumKitMaps: model.songFramework.drumKitMaps ?? {},
        trackNames,
        includeEmptyTracks: false,
    }).bytes;
}

export function buildScore(model: CompositionModel): Score {
    validateComposition(model);
    const metadata = model.songFramework.songFrameworkMetadata;
    const progressions = new Map<string, ChordProgressionModel>(
        model.chordProgressions.map((progression) => [progression.chordProgressionId, progression]));
    const instruments = new Map<string, BaseInstrumentModel>(
        model.instruments.map((instrument) => [instrument.instrumentId, instrument]));
    const sections = new Map<string, SongBlockModel>(
        model.songBlocks.map((section) => [section.songBlockId, section]));

    const score: Score = { ppq: PPQ, bpm: metadata.bpm, timeSignature: metadata.timeSignature, sections: [] };
    const meter = parseTimeSignature(metadata.timeSignature);

    // Every entry of the song order laid out first, so sections can be built in any order and still land in time.
    const entries = model.songFramework.songBlockIds.map((sectionId) => {
        const section = sections.get(sectionId);
        if (!section) {
            throw new EngineInputError(`the song lists unknown section ${sectionId}`);
        }
        const timeline = section.progressionIds.length > 0 ? Timeline.forSection(section, progressions, metadata) : null;
        return { section, timeline, hasChords: timeline !== null };
    });
    const startTicks: number[] = [];
    let tick = 0;
    for (const entry of entries) {
        startTicks.push(tick);
        tick += entry.timeline?.lengthTicks ?? EMPTY_SECTION_BARS * meter.barTicks;
    }

    // A theme is played where it comes from before any section takes it up.
    const themes = new SongThemePlan(entries, metadata.themes ?? DEFAULT_THEMES, meter);
    const arrangements = arrangeSong(entries.map((entry) => entry.section.sectionType ?? SectionType.OTHER),
        metadata.arrangement ?? DEFAULT_ARRANGEMENT);
    const built: SectionResult[] = [];
    for (const i of themes.buildOrder()) {
        const { section, timeline } = entries[i];
        const bpm = section.bpm ?? metadata.bpm;
        const glide = section.bpmEnd !== undefined ? { bpmEnd: section.bpmEnd } : {};
        if (!timeline) {
            built[i] = { ...emptySection(section, metadata.timeSignature, startTicks[i]), bpm, ...glide };
            continue;
        }
        const feel = section.feel ?? metadata.feel ?? DEFAULT_FEEL;
        const next = entries[i + 1]?.section.sectionType ?? (i + 1 < entries.length ? SectionType.OTHER : null);
        built[i] = { ...buildSection(section, timeline, instruments, startTicks[i], feel, bpm, next, arrangements[i],
            (intent) => themes.roleFor(i, intent)), bpm, ...glide };
    }
    score.sections = built;
    const timelines = entries.map((entry) => entry.timeline);
    const types = entries.map((entry) => entry.section.sectionType ?? SectionType.OTHER);

    // Loudness across the song, once every section is built and each can see the one after it.
    const shaped = shapeExpression(score.sections.map((section, i): ShapedSection => ({
        sectionType: types[i], startTick: section.startTick, endTick: section.endTick, timeline: timelines[i], intents: section.intents,
    })), metadata.expression ?? DEFAULT_EXPRESSION, (instrumentId) => {
        const instrument = instruments.get(instrumentId);
        return instrument !== undefined && instrumentSustains(instrument);
    }, (instrumentId) => {
        const instrument = instruments.get(instrumentId);
        return instrument !== undefined && instrumentIsSynth(instrument);
    });
    score.sections = score.sections.map((section, i) => ({ ...section, intents: shaped[i].intents }));

    return score;
}

function buildSection(section: SongBlockModel, timeline: Timeline, instruments: Map<string, BaseInstrumentModel>,
    sectionStartTick: number, feel: Feel, bpm: number, nextSectionType: SectionType | null, arrangement: SectionArrangement,
    themeRole: (intent: BaseIntentBlockModel) => ThemeRole | null): Omit<SectionResult, "bpm"> {
    const occupancy = new Occupancy();
    const placed: { intent: BaseIntentBlockModel; instrument: BaseInstrumentModel }[] = [];

    for (const [instrumentId, intents] of Object.entries(section.instrumentTracks)) {
        const instrument = instruments.get(instrumentId);
        if (!instrument) {
            throw new EngineInputError(`section ${section.songBlockId} has a track for unknown instrument ${instrumentId}`);
        }
        for (const intent of intents) {
            placed.push({ intent, instrument });
        }
    }

    const orderOf = (intent: BaseIntentBlockModel) => getTechnique(intent.algorithmType, intent.type)?.order ?? 0;
    placed.sort((a, b) =>
        LAYER_ORDER[a.intent.type] - LAYER_ORDER[b.intent.type]
        || orderOf(a.intent) - orderOf(b.intent)
        || a.intent.startingEightNoteNumber - b.intent.startingEightNoteNumber
        || (a.intent.intentBlockId < b.intent.intentBlockId ? -1 : a.intent.intentBlockId > b.intent.intentBlockId ? 1 : 0));

    // Responses that trade halves with the melody: the melody leaves them the second half of each phrase.
    const answeredBy = placed
        .filter(({ intent }) => intent.algorithmType === MelodyTechnique.RESPONSE
            && defaultIntentOptions(intent.algorithmType, intent.algorithmOptions.seed, intent.algorithmOptions).answers === "halves")
        .map(({ intent }) => ({ startTick: eighthNotesToTicks(intent.startingEightNoteNumber),
            endTick: eighthNotesToTicks(intent.startingEightNoteNumber + intent.durationInEightNotes) }));

    const results: IntentResult[] = [];
    for (const { intent, instrument } of placed) {
        // Techniques work on the grid and see each other on the grid; the section's feel is applied to what they made.
        const onGrid = buildIntent(intent, instrument, timeline, occupancy, section.sectionType ?? SectionType.OTHER, nextSectionType,
            arrangement, themeRole(intent), answeredBy);
        occupancy.add(instrument.instrumentId, intent.type, onGrid);
        const events = applyFeel(onGrid, timeline.meter, feel);
        // A line bends where its notes landed after the feel moved them, so a bend follows its note.
        const bendStyle = defaultIntentOptions(intent.algorithmType, intent.algorithmOptions.seed, intent.algorithmOptions).bends;
        const bends = BENDS.includes(bendStyle as Bends)
            ? bendsFor(events, bendStyle as Bends, timeline.meter, bpm, new Rng(intent.algorithmOptions.seed).child("bends"))
            : [];

        const startTick = Math.min(eighthNotesToTicks(intent.startingEightNoteNumber), timeline.lengthTicks);
        const endTick = Math.min(startTick + eighthNotesToTicks(intent.durationInEightNotes), timeline.lengthTicks);
        results.push({
            intentId: intent.intentBlockId,
            instrumentId: instrument.instrumentId,
            sectionId: section.songBlockId,
            intentType: intent.type,
            startTick: sectionStartTick + startTick,
            endTick: sectionStartTick + endTick,
            events: events.map((event) => ({ ...event, tick: event.tick + sectionStartTick })),
            ...(bends.length > 0 ? { bends: bends.map((bend) => ({ ...bend, tick: bend.tick + sectionStartTick })) } : {}),
        });
    }

    return {
        sectionId: section.songBlockId,
        startTick: sectionStartTick,
        endTick: sectionStartTick + timeline.lengthTicks,
        intents: results,
    };
}

/**
 * A section with no chords yet: silent bars as long as the editor draws it,
 * so the sections after it stay in time. Its blocks play nothing, as a block
 * past a section's chords plays nothing.
 */
function emptySection(section: SongBlockModel, timeSignature: string, sectionStartTick: number): Omit<SectionResult, "bpm"> {
    const lengthTicks = EMPTY_SECTION_BARS * parseTimeSignature(timeSignature).barTicks;
    const intents: IntentResult[] = Object.entries(section.instrumentTracks).flatMap(([instrumentId, intents]) =>
        intents.map((intent) => {
            const startTick = Math.min(eighthNotesToTicks(intent.startingEightNoteNumber), lengthTicks);
            const endTick = Math.min(startTick + eighthNotesToTicks(intent.durationInEightNotes), lengthTicks);
            return {
                intentId: intent.intentBlockId,
                instrumentId,
                sectionId: section.songBlockId,
                intentType: intent.type,
                startTick: sectionStartTick + startTick,
                endTick: sectionStartTick + endTick,
                events: [],
            };
        }));
    return { sectionId: section.songBlockId, startTick: sectionStartTick, endTick: sectionStartTick + lengthTicks, intents };
}

function buildIntent(intent: BaseIntentBlockModel, instrument: BaseInstrumentModel, timeline: Timeline,
    occupancy: Occupancy, sectionType: SectionType, nextSectionType: SectionType | null, arrangement: SectionArrangement,
    theme: ThemeRole | null, answeredBy: { startTick: number; endTick: number }[]): NoteEvent[] {
    const technique = getTechnique(intent.algorithmType, intent.type);
    if (!technique) {
        throw new EngineInputError(`intent ${intent.intentBlockId} asks for unknown ${intent.type} technique ${intent.algorithmType}`);
    }

    const isDrumKit = instrument.instrumentType === InstrumentType.DRUM_KIT;
    if (isDrumKit !== (intent.type === MusicIntent.DRUM_KIT)) {
        throw new EngineInputError(`intent ${intent.intentBlockId} is a ${intent.type} intent on a ${instrument.instrumentType} instrument`);
    }
    const gamut: Gamut | null = isDrumKit ? null : gamutOf(instrument as InstrumentModel);

    const startTick = eighthNotesToTicks(intent.startingEightNoteNumber);
    const endTick = Math.min(startTick + eighthNotesToTicks(intent.durationInEightNotes), timeline.lengthTicks);
    if (startTick >= endTick) {
        // The block lies past the section's chords; there is nothing to play it over.
        return [];
    }

    // The section's place in the song's energy moves how busy the block plays, when the song asks it to.
    const options = arrangeOptions(intent.algorithmType,
        defaultIntentOptions(intent.algorithmType, intent.algorithmOptions.seed, intent.algorithmOptions), arrangement);
    const form = formOf(sectionType);
    const events = technique.build({ timeline, intent, instrument, gamut, startTick, endTick, occupancy, sectionType, nextSectionType, form, theme, arrangement, answeredBy },
        options, new Rng(options.seed));

    for (const event of events) {
        if (event.tick < startTick || event.tick >= endTick || event.durationTicks <= 0) {
            throw new Error(`technique ${technique.id} placed a note outside intent ${intent.intentBlockId}`);
        }
        // Humanizing can nudge a hit on the last step a few ticks late; it ends at the span, not past it.
        if (event.tick + event.durationTicks > endTick) {
            event.durationTicks = endTick - event.tick;
        }
        if (gamut && (event.pitch < gamut.low || event.pitch > gamut.high)) {
            throw new Error(`technique ${technique.id} placed pitch ${event.pitch} outside the gamut of ${instrument.instrumentId}`);
        }
    }

    // An ending is shaped before later layers listen, so a bass locked to the kick ends with it.
    const shaped = form.endsSong
        ? shapeEnding(events, { startTick, endTick, gamut, isLead: intent.type === MusicIntent.LEAD }, timeline)
        : events;
    return shaped.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
}

/** The part of the score asked for, re-based so it starts at tick zero. */
function selectTarget(score: Score, target: ExportTarget): Score {
    if (target.kind === "COMPOSITION") {
        return score;
    }

    if (target.kind === "INTENT") {
        for (const section of score.sections) {
            const intent = section.intents.find((candidate) => candidate.intentId === target.intentId);
            if (intent) {
                return {
                    ...score,
                    sections: [{
                        ...section,
                        ...glideWithin(section, intent, score.timeSignature),
                        startTick: 0,
                        endTick: intent.endTick - intent.startTick,
                        intents: [shiftIntent(intent, -intent.startTick)],
                    }],
                };
            }
        }
        throw new EngineInputError(`no intent ${target.intentId} in the composition`);
    }

    const wanted = new Set(target.sectionIds);
    const sections: SectionResult[] = [];
    let nextStart = 0;
    for (const section of score.sections) {
        if (!wanted.has(section.sectionId)) {
            continue;
        }
        const shift = nextStart - section.startTick;
        sections.push({
            ...section,
            startTick: nextStart,
            endTick: section.endTick + shift,
            intents: section.intents.map((intent) => shiftIntent(intent, shift)),
        });
        nextStart = section.endTick + shift;
    }
    if (sections.length === 0) {
        throw new EngineInputError(`none of the sections ${target.sectionIds.join(", ")} are in the composition`);
    }
    return { ...score, sections };
}

/**
 * The stretch of a gliding section's tempo that falls under one intent. The
 * glide is even, so its beats under the intent are an even glide of their
 * own, from the tempo at the intent's first beat to the tempo at its last:
 * exported alone, the intent keeps the tempos it had in the song.
 */
function glideWithin(section: SectionResult, intent: IntentResult, timeSignature: string): Pick<SectionResult, "bpm" | "bpmEnd"> {
    if (section.bpmEnd === undefined) {
        return { bpm: section.bpm };
    }
    const { beatTicks } = parseTimeSignature(timeSignature);
    const tempos = sectionBeatTempos(section.bpm, section.bpmEnd, (section.endTick - section.startTick) / beatTicks);
    const first = Math.floor((intent.startTick - section.startTick) / beatTicks);
    const last = Math.max(first, Math.ceil((intent.endTick - section.startTick) / beatTicks) - 1);
    return { bpm: tempos[first] ?? section.bpm, bpmEnd: tempos[Math.min(last, tempos.length - 1)] ?? section.bpmEnd };
}

function shiftIntent(intent: IntentResult, shift: number): IntentResult {
    return {
        ...intent,
        startTick: intent.startTick + shift,
        endTick: intent.endTick + shift,
        events: intent.events.map((event) => ({ ...event, tick: event.tick + shift })),
        ...(intent.controls ? { controls: intent.controls.map((control) => ({ ...control, tick: control.tick + shift })) } : {}),
        ...(intent.bends ? { bends: intent.bends.map((bend) => ({ ...bend, tick: bend.tick + shift })) } : {}),
    };
}

/** Everything the engine needs must be present and well formed, or the request is refused before any music is made. */
function validateComposition(model: CompositionModel): void {
    if (!model?.songFramework?.songFrameworkMetadata) {
        throw new EngineInputError("compositionModel with a songFramework is required");
    }
    const metadata = model.songFramework.songFrameworkMetadata;
    if (!Number.isFinite(metadata.bpm) || metadata.bpm <= 0) {
        throw new EngineInputError(`bpm must be a positive number, not ${metadata.bpm}`);
    }
    if (metadata.expression !== undefined && (!Number.isFinite(metadata.expression) || metadata.expression < 0 || metadata.expression > 10)) {
        throw new EngineInputError(`expression must be from 0 to 10, not ${metadata.expression}`);
    }
    if (metadata.harmony !== undefined && !HARMONY_OPTIONS.some((option) => option.value === metadata.harmony)) {
        throw new EngineInputError(`unknown harmony ${metadata.harmony}`);
    }
    if (metadata.themes !== undefined && !THEMES_OPTIONS.some((option) => option.value === metadata.themes)) {
        throw new EngineInputError(`unknown themes ${metadata.themes}`);
    }
    if (metadata.arrangement !== undefined && !ARRANGEMENT_OPTIONS.some((option) => option.value === metadata.arrangement)) {
        throw new EngineInputError(`unknown arrangement ${metadata.arrangement}`);
    }
    if (!Array.isArray(model.instruments) || !Array.isArray(model.songBlocks)
        || !Array.isArray(model.chordProgressions) || !Array.isArray(model.songFramework.songBlockIds)) {
        throw new EngineInputError("instruments, songBlocks, chordProgressions and songBlockIds are required");
    }

    for (const section of model.songBlocks) {
        if (section.bpm !== undefined && (!Number.isFinite(section.bpm) || section.bpm <= 0)) {
            throw new EngineInputError(`section ${section.songBlockId} has a tempo of ${section.bpm}`);
        }
        if (section.bpmEnd !== undefined && (!Number.isFinite(section.bpmEnd) || section.bpmEnd <= 0)) {
            throw new EngineInputError(`section ${section.songBlockId} ends at a tempo of ${section.bpmEnd}`);
        }
        if (section.transpose !== undefined && (!Number.isInteger(section.transpose) || Math.abs(section.transpose) > 12)) {
            throw new EngineInputError(`section ${section.songBlockId} transposes by ${section.transpose} semitones`);
        }
        if (section.form !== undefined && !SECTION_FORMS.some((option) => option.value === section.form)) {
            throw new EngineInputError(`section ${section.songBlockId} has unknown form ${section.form}`);
        }
        if (section.harmony !== undefined && !HARMONY_OPTIONS.some((option) => option.value === section.harmony)) {
            throw new EngineInputError(`section ${section.songBlockId} has unknown harmony ${section.harmony}`);
        }
        if (section.formSeed !== undefined && (!Number.isSafeInteger(section.formSeed) || section.formSeed < 0)) {
            throw new EngineInputError(`section ${section.songBlockId} has form seed ${section.formSeed}`);
        }
        for (const intents of Object.values(section.instrumentTracks ?? {})) {
            for (const intent of intents) {
                validateIntent(intent);
            }
        }
    }
}

function validateIntent(intent: BaseIntentBlockModel): void {
    const where = `intent ${intent?.intentBlockId}`;
    if (!intent?.intentBlockId) {
        throw new EngineInputError("every intent needs an intentBlockId");
    }
    if (!(intent.type in LAYER_ORDER)) {
        throw new EngineInputError(`${where} has unknown type ${intent.type}`);
    }
    const schema = getTechniqueSchema(intent.algorithmType);
    if (!schema || schema.intentType !== intent.type) {
        throw new EngineInputError(`${where} asks for unknown ${intent.type} technique ${intent.algorithmType}`);
    }
    if (!Number.isFinite(intent.algorithmOptions?.seed)) {
        throw new EngineInputError(`${where} has no seed`);
    }
    if (!Number.isInteger(intent.startingEightNoteNumber) || intent.startingEightNoteNumber < 0) {
        throw new EngineInputError(`${where} starts at ${intent.startingEightNoteNumber}`);
    }
    if (!Number.isInteger(intent.durationInEightNotes) || intent.durationInEightNotes <= 0) {
        throw new EngineInputError(`${where} lasts ${intent.durationInEightNotes} eighth notes`);
    }
}
