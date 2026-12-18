'use strict';

import { CompositionModel, DrumKitComponent, DrumKitTechnique, MusicIntent, SectionType } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { ENERGY } from "../form/expression";
import { NoteEvent } from "../score/Score";
import { fillIntensityInto } from "../techniques/groove";
import { FLAM_TICKS } from "../rhythm/fillBuilder";
import { DRUMS_ID, intent, makeComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");
const { KICK, SNARE, HI_HAT, OPEN_HI_HAT, RIDE } = DrumKitComponent;

/**
 * Drums alone over two phrases of four bars (the fixture's verse
 * progression twice), humanizing off so timing is the pattern's and the
 * pocket's alone.
 */
function drums(options: Record<string, string | number>, seed = 3, bars = 8): NoteEvent[] {
    const model: CompositionModel = makeComposition();
    const progression = model.chordProgressions[0].chordProgressionId;
    model.songFramework.songBlockIds = ["verse"];
    model.songBlocks = [{
        songBlockId: "verse", songBlockShortName: "Verse", sectionType: SectionType.VERSE,
        progressionIds: Array<string>(bars / 4).fill(progression),
        instrumentTracks: {
            [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, bars * 8, seed, "groove", { humanize: "off", ...options })],
        },
    }];
    return buildScore(model).sections[0].intents[0].events;
}

const at = (events: NoteEvent[], piece: DrumKitComponent) => events.filter((e) => e.pitch === piece);
const offGrid = (tick: number) => tick % METER.stepTicks;

test("programmed, and by default, the drummer plays the pattern as before", () => {
    for (const genre of ["rock", "hip-hop", "jazz"]) {
        expect(drums({ genre, drummer: "programmed" })).toEqual(drums({ genre }));
        expect(drums({ genre }).every((e) => offGrid(e.tick) === 0)).toBe(true);
    }
});

test("a played hip-hop drummer drags the snare and hat and pushes the kick, the bar line held", () => {
    const events = drums({ genre: "hip-hop", drummer: "played", complexity: 1 });
    // Ghost notes aside, which trail by their own amount.
    const snares = at(events, SNARE).filter((e) => e.tick % METER.barTicks !== 0 && e.velocity > 0.3);
    expect(snares.length).toBeGreaterThan(0);
    expect(snares.every((e) => offGrid(e.tick) === 16)).toBe(true);
    expect(at(events, HI_HAT).filter((e) => e.tick % METER.barTicks !== 0).every((e) => offGrid(e.tick) === 10)).toBe(true);
    const kicks = at(events, KICK);
    expect(kicks.filter((e) => e.tick % METER.barTicks === 0).length).toBeGreaterThan(0);
    expect(kicks.filter((e) => e.tick % METER.barTicks !== 0).every((e) => offGrid(e.tick) === METER.stepTicks - 4)).toBe(true);
});

test("a played jazz drummer rides on top of the beat", () => {
    const rides = at(drums({ genre: "jazz", drummer: "played" }), RIDE).filter((e) => e.tick % METER.barTicks !== 0);
    expect(rides.length).toBeGreaterThan(0);
    expect(rides.every((e) => offGrid(e.tick) === METER.stepTicks - 6)).toBe(true);
});

test("a played electronic drummer stays on the grid", () => {
    expect(drums({ genre: "electronic", drummer: "played" }).every((e) => offGrid(e.tick) === 0)).toBe(true);
});

test("a busy played drummer adds ghost notes beside the snare's hits, trailing behind", () => {
    const programmed = drums({ genre: "rock", complexity: 8 }, 3, 16);
    const played = drums({ genre: "rock", complexity: 8, drummer: "played" }, 3, 16);
    const ghosts = at(played, SNARE).filter((e) => offGrid(e.tick) === 4 && e.velocity < 0.4);
    expect(ghosts.length).toBeGreaterThan(0);
    const snareSteps = new Set(at(programmed, SNARE).map((e) => e.tick / METER.stepTicks));
    for (const ghost of ghosts) {
        const step = (ghost.tick - 4) / METER.stepTicks;
        expect(snareSteps.has(step)).toBe(false);
        expect(snareSteps.has(step - 1) || snareSteps.has(step + 1)).toBe(true);
    }
    // A plain drummer plays none of its own.
    expect(at(drums({ genre: "rock", complexity: 2, drummer: "played" }, 3, 16), SNARE)
        .filter((e) => e.velocity < 0.4).length).toBe(0);
});

test("a busy played drummer pushes the kick onto an offbeat in the even bars of a phrase", () => {
    const pushed = [1, 2, 3, 4, 5, 6].flatMap((seed) => {
        const programmed = new Set(at(drums({ genre: "rock", complexity: 10 }, seed, 16), KICK).map((e) => e.tick));
        return at(drums({ genre: "rock", complexity: 10, drummer: "played" }, seed, 16), KICK).filter((e) => !programmed.has(e.tick));
    });
    expect(pushed.length).toBeGreaterThan(0);
    for (const kick of pushed) {
        const bar = Math.floor(kick.tick / METER.barTicks);
        const stepInBar = (kick.tick % METER.barTicks) / METER.stepTicks;
        expect(bar % 2).toBe(1);
        expect(stepInBar).toBeGreaterThanOrEqual(METER.stepsPerBar / 2);
        expect(stepInBar % 2).toBe(0);
        expect(stepInBar % 4).not.toBe(0);
    }
});

test("without a fill, a played drummer opens the hat into the next phrase", () => {
    const events = drums({ genre: "rock", drummer: "played", fills: "none", pattern: "rock standard" });
    const opens = at(events, OPEN_HI_HAT).map((e) => e.tick);
    // The last offbeat eighth of each phrase's last bar: bars four and eight.
    expect(opens).toEqual([3, 7].map((bar) => bar * METER.barTicks + 14 * METER.stepTicks));
    expect(at(drums({ genre: "rock", fills: "none", pattern: "rock standard" }), OPEN_HI_HAT)).toEqual([]);
});

test("a played drummer's fill into a stronger section is bigger, into a quieter one smaller", () => {
    expect(fillIntensityInto(5, ENERGY[SectionType.CHORUS] - ENERGY[SectionType.VERSE])).toBe(8);
    expect(fillIntensityInto(5, ENERGY[SectionType.BREAKDOWN] - ENERGY[SectionType.CHORUS])).toBe(1);
    expect(fillIntensityInto(5, 0)).toBe(5);
    expect(fillIntensityInto(9, 1)).toBe(10);

    // In the song: the verse's last bar, before a chorus, holds more of a fill than a programmed drummer's.
    const lastBarHits = (drummer: string, next: SectionType, seed: number) => {
        const model = makeComposition();
        const verse = model.songBlocks[0];
        verse.sectionType = SectionType.VERSE;
        verse.instrumentTracks = { [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 32, seed, "groove",
            { humanize: "off", drummer, pattern: "rock standard" })] };
        model.songBlocks[1].sectionType = next;
        const events = buildScore(model).sections[0].intents[0].events;
        const pieces = new Set([KICK, SNARE, HI_HAT, DrumKitComponent.OPEN_HI_HAT]);
        // Toms and a snare run are what a fill adds; a steady beat has none of the former.
        return events.filter((e) => e.tick >= 3 * METER.barTicks && !pieces.has(e.pitch)).length
            + at(events, SNARE).filter((e) => e.tick >= 3 * METER.barTicks).length;
    };
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const intoChorus = seeds.map((seed) => lastBarHits("played", SectionType.CHORUS, seed));
    const programmed = seeds.map((seed) => lastBarHits("programmed", SectionType.CHORUS, seed));
    const intoBreakdown = seeds.map((seed) => lastBarHits("played", SectionType.BREAKDOWN, seed));
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(sum(intoChorus)).toBeGreaterThan(sum(programmed));
    expect(sum(intoBreakdown)).toBeLessThanOrEqual(sum(programmed));
});

test("a played funk drummer pushes the open hat with the closed one", () => {
    let open = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        const events = drums({ genre: "funk", drummer: "played", complexity: 6 }, seed);
        for (const hat of at(events, OPEN_HI_HAT).filter((e) => (e.tick + 4) % METER.barTicks !== 0)) {
            expect(offGrid(hat.tick)).toBe(METER.stepTicks - 4);
            open++;
        }
    }
    expect(open).toBeGreaterThan(0);
});

test("a played drummer keeps a flam's grace hit a flam before its accent, whatever the pocket leans", () => {
    let flams = 0;
    for (const genre of ["rock", "pop", "funk", "hip-hop", "latin", "metal"]) {
        for (const seed of [1, 2, 3]) {
            const events = drums({ genre, drummer: "played", fills: "section", fillsFrom: "built", intensity: 9, complexity: 8 }, seed);
            for (const grace of events.filter((e) => e.durationTicks === FLAM_TICKS)) {
                const accent = events.find((e) => e.pitch === grace.pitch && e.tick > grace.tick && e.durationTicks !== FLAM_TICKS);
                expect(accent).toBeDefined();
                expect(accent!.tick - grace.tick).toBe(FLAM_TICKS);
                flams++;
            }
        }
    }
    expect(flams).toBeGreaterThan(5);
});

test("a played drummer renders the same every time", () => {
    expect(drums({ genre: "funk", drummer: "played", complexity: 7 }, 9, 16)).toEqual(drums({ genre: "funk", drummer: "played", complexity: 7 }, 9, 16));
});
