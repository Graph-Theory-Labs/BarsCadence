'use strict';

import { CompositionModel, DrumKitComponent, DrumKitTechnique, MelodyTechnique, MusicIntent, RhythmTechnique,
    SectionType } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { CRASH } from "../rhythm/drumPatterns";
import { NoteEvent } from "../score/Score";
import { DRUMS_ID, intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";
import { PPQ } from "../time/Ticks";

const BAR = PPQ * 4;
const EIGHT_BARS = 64;

const groove = (options: Record<string, number | string> = {}, duration = 32) => ({
    instrumentId: DRUMS_ID,
    intent: intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, duration, 11, "g",
        { genre: "rock", intensity: 5, complexity: 4, fills: "none", humanize: "off", ...options }),
});
const chords = (duration = 32) => ({
    instrumentId: PIANO_ID,
    intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, duration, 12, "c", { density: 5 }),
});
const lead = (duration = 32) => ({
    instrumentId: LEAD_ID,
    intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, duration, 13, "m", { speed: 6 }),
});

/**
 * One section of the given type; eight bars plays the fixture's verse progression twice. Expression is off, so
 * the section's type shows only in what it does to the arrangement, not in how loud it is.
 */
function section(type: SectionType | undefined, parts: ReturnType<typeof groove>[], bars: 4 | 8 = 4): CompositionModel {
    const model = soloComposition(parts);
    model.songFramework.songFrameworkMetadata.expression = 0;
    model.songBlocks[0].sectionType = type;
    if (bars === 8) {
        model.songBlocks[0].progressionIds = ["p-verse", "p-verse"];
    }
    return model;
}

function eventsOf(model: CompositionModel, intentId: string): NoteEvent[] {
    return buildScore(model).sections[0].intents.find((result) => result.intentId === intentId)!.events;
}

const crashTicks = (hits: NoteEvent[]) => hits.filter((hit) => hit.pitch === CRASH).map((hit) => hit.tick);

describe("section form", () => {
    test("a section without a type renders as a verse", () => {
        const parts = [groove(), chords(), lead()];
        expect(buildScore(section(undefined, parts))).toEqual(buildScore(section(SectionType.VERSE, parts)));
        expect(buildScore(section(SectionType.OTHER, parts))).toEqual(buildScore(section(SectionType.VERSE, parts)));
    });

    test("a verse opens on a crash; an intro and a breakdown do not", () => {
        expect(crashTicks(eventsOf(section(SectionType.VERSE, [groove()]), "g"))).toContain(0);
        expect(crashTicks(eventsOf(section(SectionType.INTRO, [groove()]), "g"))).not.toContain(0);
        expect(crashTicks(eventsOf(section(SectionType.BREAKDOWN, [groove()]), "g"))).not.toContain(0);
    });

    test("a chorus crashes where each phrase starts", () => {
        const chorus = crashTicks(eventsOf(section(SectionType.CHORUS, [groove({}, EIGHT_BARS)], 8), "g"));
        expect(chorus).toEqual([0, 4 * BAR]);
        const verse = crashTicks(eventsOf(section(SectionType.VERSE, [groove({}, EIGHT_BARS)], 8), "g"));
        expect(verse).toEqual([0]);
    });

    test("a breakdown's kick sits out the first half and comes back for the second", () => {
        const kicks = eventsOf(section(SectionType.BREAKDOWN, [groove({}, EIGHT_BARS)], 8), "g")
            .filter((hit) => hit.pitch === DrumKitComponent.KICK);
        expect(kicks.some((hit) => hit.tick < 4 * BAR)).toBe(false);
        expect(kicks.some((hit) => hit.tick >= 4 * BAR)).toBe(true);
    });

    test("a metal breakdown keeps its kick", () => {
        const kicks = eventsOf(section(SectionType.BREAKDOWN, [groove({ genre: "metal" }, EIGHT_BARS)], 8), "g")
            .filter((hit) => hit.pitch === DrumKitComponent.KICK);
        expect(kicks.some((hit) => hit.tick < BAR)).toBe(true);
    });

    test("a bridge changes beat, unless the beat is named", () => {
        const beat = (type: SectionType, options = {}) =>
            JSON.stringify(eventsOf(section(type, [groove(options)]), "g").filter((hit) => hit.pitch !== CRASH));
        expect(beat(SectionType.BRIDGE)).not.toEqual(beat(SectionType.VERSE));
        expect(beat(SectionType.BRIDGE, { pattern: "rock halftime" })).toEqual(beat(SectionType.VERSE, { pattern: "rock halftime" }));
    });

    test("a chorus lifts the melody above the verse's", () => {
        const mean = (type: SectionType) => {
            const notes = eventsOf(section(type, [lead()]), "m");
            return notes.reduce((sum, note) => sum + note.pitch, 0) / notes.length;
        };
        expect(mean(SectionType.CHORUS)).toBeGreaterThan(mean(SectionType.VERSE) + 1);
    });

    describe("an outro", () => {
        const model = section(SectionType.OUTRO, [groove(), chords(), lead()]);
        const finalBar = 3 * BAR;
        const end = 4 * BAR;

        test("ends every part on one held hit at the last bar's downbeat", () => {
            for (const id of ["g", "c", "m"]) {
                const inLastBar = eventsOf(model, id).filter((event) => event.tick >= finalBar);
                expect(inLastBar.length).toBeGreaterThan(0);
                for (const event of inLastBar) {
                    expect(event.tick).toBe(finalBar);
                    expect(event.tick + event.durationTicks).toBe(end);
                }
            }
        });

        test("nothing before the last bar rings into it", () => {
            for (const id of ["g", "c", "m"]) {
                for (const event of eventsOf(model, id).filter((event) => event.tick < finalBar)) {
                    expect(event.tick + event.durationTicks).toBeLessThanOrEqual(finalBar);
                }
            }
        });

        test("the drums end on kick and crash, the lead on the last chord's root", () => {
            const lastDrums = eventsOf(model, "g").filter((hit) => hit.tick === finalBar).map((hit) => hit.pitch).sort();
            expect(lastDrums).toEqual([DrumKitComponent.KICK, CRASH].sort());
            const lastLead = eventsOf(model, "m").filter((note) => note.tick === finalBar);
            expect(lastLead.length).toBe(1);
            // The fixture's verse progression ends on G.
            expect(lastLead[0].pitch % 12).toBe(7);
        });

        test("fades toward the last bar", () => {
            const verse = eventsOf(section(SectionType.VERSE, [chords()]), "c");
            const outro = eventsOf(section(SectionType.OUTRO, [chords()]), "c");
            const inThirdBar = (events: NoteEvent[]) => events.filter((event) => event.tick >= 2 * BAR && event.tick < finalBar);
            const loudness = (events: NoteEvent[]) => events.reduce((sum, event) => sum + event.velocity, 0) / events.length;
            expect(loudness(inThirdBar(outro))).toBeLessThan(loudness(inThirdBar(verse)) * 0.9);
            // The fade starts from where the verse would be.
            expect(outro[0].velocity).toBeCloseTo(verse[0].velocity);
        });

        test("a humanized, swung groove still ends clean", () => {
            const swung = section(SectionType.OUTRO, [groove({ humanize: "on", fills: "section", intensity: 8 })]);
            swung.songFramework.songFrameworkMetadata.feel = "swing";
            const inLastBar = eventsOf(swung, "g").filter((hit) => hit.tick >= finalBar - PPQ / 8);
            expect(inLastBar.map((hit) => hit.pitch).sort()).toEqual([DrumKitComponent.KICK, CRASH].sort());
            expect(inLastBar.every((hit) => hit.tick === finalBar && hit.tick + hit.durationTicks === end)).toBe(true);
        });

        test("a block that stops before the end only fades", () => {
            const verse = eventsOf(section(SectionType.VERSE, [chords(16)]), "c");
            const outro = eventsOf(section(SectionType.OUTRO, [chords(16)]), "c");
            const shape = (events: NoteEvent[]) => events.map(({ tick, durationTicks, pitch }) => ({ tick, durationTicks, pitch }));
            expect(shape(outro)).toEqual(shape(verse));
            expect(outro[outro.length - 1].velocity).toBeLessThan(verse[verse.length - 1].velocity);
        });
    });
});
