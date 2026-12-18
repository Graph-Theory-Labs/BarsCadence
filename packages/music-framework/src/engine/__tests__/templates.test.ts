'use strict';

import * as fs from "fs";
import * as path from "path";
import { ARRANGEMENT_OPTIONS, CompositionModel, HARMONY_OPTIONS, THEMES_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore, renderComposition } from "../Engine";
import { parseTimeSignature } from "../timeline/Meter";

/**
 * The portal's templates are hand-shaped and generated into the web app.
 * Each one must render whole: a section for every entry in the song order,
 * notes from every intent, and a MIDI track for every instrument. A broken
 * generator or an engine change that silently empties a part fails here
 * before it reaches a deploy.
 */
const TEMPLATE_DIR = path.join(__dirname, "..", "..", "..", "..", "..", "apps", "web", "src", "app", "storage", "templates");

const templateFiles = fs.readdirSync(TEMPLATE_DIR).filter((file) => file.endsWith("Template.json")).sort();

function loadTemplate(file: string): CompositionModel {
    return JSON.parse(fs.readFileSync(path.join(TEMPLATE_DIR, file), "utf8")) as CompositionModel;
}

test("the template directory is where this test thinks it is", () => {
    expect(templateFiles.length).toBeGreaterThanOrEqual(9);
    expect(templateFiles).toContain("EmptyTemplate.json");
});

describe.each(templateFiles.filter((file) => file !== "EmptyTemplate.json"))("%s", (file) => {
    const model = loadTemplate(file);

    test("has a section for every entry in the song order and notes from every intent", () => {
        const score = buildScore(model);
        expect(score.sections.length).toBe(model.songFramework.songBlockIds.length);
        const silent = score.sections.flatMap((section) => section.intents
            .filter((intent) => intent.events.length === 0)
            .map((intent) => `${section.sectionId}/${intent.intentId}`));
        expect(silent).toEqual([]);
    });

    test("every section starts on a bar line", () => {
        const { barTicks } = parseTimeSignature(model.songFramework.songFrameworkMetadata.timeSignature);
        for (const section of buildScore(model).sections) {
            expect(section.startTick % barTicks).toBe(0);
        }
    });

    test.each(HARMONY_OPTIONS.map((option) => option.value))("renders whole with the harmony read as %s", (harmony) => {
        const read: CompositionModel = { ...model, songFramework: { ...model.songFramework,
            songFrameworkMetadata: { ...model.songFramework.songFrameworkMetadata, harmony } } };
        const score = buildScore(read);
        expect(score.sections.flatMap((section) => section.intents.filter((intent) => intent.events.length === 0))).toEqual([]);
    });

    test.each(THEMES_OPTIONS.map((option) => option.value))("renders whole with themes %s", (themes) => {
        const read: CompositionModel = { ...model, songFramework: { ...model.songFramework,
            songFrameworkMetadata: { ...model.songFramework.songFrameworkMetadata, themes } } };
        const score = buildScore(read);
        expect(score.sections.flatMap((section) => section.intents.filter((intent) => intent.events.length === 0))).toEqual([]);
    });

    test.each(ARRANGEMENT_OPTIONS.map((option) => option.value))("renders whole with its arrangement %s", (arrangement) => {
        const read: CompositionModel = { ...model, songFramework: { ...model.songFramework,
            songFrameworkMetadata: { ...model.songFramework.songFrameworkMetadata, arrangement } } };
        const score = buildScore(read);
        expect(score.sections.flatMap((section) => section.intents.filter((intent) => intent.events.length === 0))).toEqual([]);
    });

    test("renders whole with every drummer played", () => {
        const read: CompositionModel = JSON.parse(JSON.stringify(model));
        for (const section of read.songBlocks) {
            for (const intents of Object.values(section.instrumentTracks)) {
                for (const intent of intents.filter((candidate) => candidate.algorithmType === "groove")) {
                    intent.algorithmOptions.drummer = "played";
                }
            }
        }
        const score = buildScore(read);
        expect(score.sections.flatMap((section) => section.intents.filter((intent) => intent.events.length === 0))).toEqual([]);
    });

    test("renders a MIDI track for every instrument", () => {
        const rendered = renderComposition(model);
        expect(rendered.midi.length).toBeGreaterThan(0);
        expect(Object.keys(rendered.instrumentTracks).sort())
            .toEqual(model.instruments.map((instrument) => instrument.instrumentId).sort());
    });
});

test("the empty template renders without throwing", () => {
    const rendered = renderComposition(loadTemplate("EmptyTemplate.json"));
    expect(rendered.midi.length).toBeGreaterThan(0);
});
