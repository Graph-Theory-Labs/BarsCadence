'use strict';

import { CompositionModel, MelodyTechnique, MusicIntent, RhythmTechnique, SectionType, SongArrangement, SongBlockModel } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { EngineInputError } from "../errors";
import { arrangeOptions, arrangeSong, AS_SET } from "../form/arrangement";
import { IntentResult } from "../score/Score";
import { intent, LEAD_ID, makeComposition, PIANO_ID } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");

/**
 * Intro, verse, chorus, verse, chorus, outro, each four bars over the
 * fixture's verse chords, with a melody over a piano playing either a
 * skank (activity 4 chops the backbeats, 5 every offbeat) or chords.
 */
function song(arrangement: SongArrangement | undefined, piano: "skank" | "chords" = "skank", melodySeed = 6): CompositionModel {
    const model = makeComposition();
    const progressionIds = [model.chordProgressions[0].chordProgressionId];
    const section = (id: string, type: SectionType): SongBlockModel => ({
        songBlockId: id, songBlockShortName: id, sectionType: type, progressionIds,
        instrumentTracks: {
            [PIANO_ID]: [piano === "skank"
                ? intent(MusicIntent.RHYTHM, RhythmTechnique.ACCOMPANIMENT, 0, 32, 5, `${id}-piano`, { style: "skank", activity: 4 })
                : intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 32, 5, `${id}-piano`, { density: 4 })],
            [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, melodySeed, `${id}-melody`)],
        },
    });
    model.songBlocks = [section("intro", SectionType.INTRO), section("verse", SectionType.VERSE),
        section("chorus", SectionType.CHORUS), section("outro", SectionType.OUTRO)];
    model.songFramework.songBlockIds = ["intro", "verse", "chorus", "verse", "chorus", "outro"];
    if (arrangement) {
        model.songFramework.songFrameworkMetadata.arrangement = arrangement;
    }
    return model;
}

const part = (model: CompositionModel, instrumentId: string): IntentResult[] =>
    buildScore(model).sections.map((section) => section.intents.find((result) => result.instrumentId === instrumentId)!);
const mean = (result: IntentResult) => result.events.reduce((sum, e) => sum + e.pitch, 0) / result.events.length;

test("as set, and by default, every block plays as its settings say", () => {
    expect(buildScore(song("as-set"))).toEqual(buildScore(song(undefined)));
    expect(arrangeSong([SectionType.CHORUS, SectionType.INTRO], "as-set")).toEqual([AS_SET, AS_SET]);
});

test("a chorus is a step busier, the quiet sections a step sparer, and the last of several choruses the peak", () => {
    const plan = arrangeSong([SectionType.INTRO, SectionType.VERSE, SectionType.CHORUS, SectionType.BRIDGE, SectionType.CHORUS,
        SectionType.BREAKDOWN, SectionType.OUTRO, SectionType.OTHER], "energy");
    expect(plan.map((section) => section.shift)).toEqual([-1, 0, 1, 0, 2, -1, -1, 0]);
    expect(plan.map((section) => section.climax)).toEqual([false, false, false, false, true, false, false, false]);
    expect(plan.filter((section) => section.widen).length).toBe(2);
    expect(plan[0].lift).toBeLessThan(0);
    expect(plan[4].lift).toBeGreaterThan(0);
    // A song with one chorus has no peak above it.
    expect(arrangeSong([SectionType.VERSE, SectionType.CHORUS], "energy")[1].climax).toBe(false);
});

test("the section moves the busyness sliders, within their range, and nothing else", () => {
    const up = { ...AS_SET, shift: 2 };
    expect(arrangeOptions(RhythmTechnique.CHORDS, { seed: 1, density: 5, syncopation: 5, legato: 7 }, up))
        .toEqual({ seed: 1, density: 7, syncopation: 5, legato: 7 });
    expect(arrangeOptions(RhythmTechnique.CHORDS, { seed: 1, density: 10 }, up)).toEqual({ seed: 1, density: 10 });
    expect(arrangeOptions(RhythmTechnique.CHORDS, { seed: 1, density: 1 }, { ...AS_SET, shift: -1 })).toEqual({ seed: 1, density: 1 });
});

test("the choruses play busier and the last one busiest", () => {
    const skank = part(song("energy"), PIANO_ID);
    const plain = part(song("as-set"), PIANO_ID);
    const perBar = (result: IntentResult) => new Set(result.events.map((e) => e.tick)).size / 4;
    // As set, every section chops the backbeats: two a bar (the outro, which ends the song on one held chord, aside).
    expect(plain.slice(0, 5).map(perBar)).toEqual([2, 2, 2, 2, 2]);
    // Following the energy, the choruses chop every offbeat.
    expect(perBar(skank[2])).toBe(4);
    expect(perBar(skank[1])).toBe(2);
    // Two steps busier than a verse at activity 6, the last chorus doubles its chops, where the first does not.
    const busy = song("energy");
    for (const section of busy.songBlocks) {
        section.instrumentTracks[PIANO_ID][0].algorithmOptions.activity = 6;
    }
    const busier = part(busy, PIANO_ID);
    expect(perBar(busier[2])).toBe(4);
    expect(perBar(busier[4])).toBeGreaterThan(4);
});

test("a chorus's chords reach down to the root below them", () => {
    const chords = part(song("energy", "chords"), PIANO_ID)[2];
    const plain = part(song("as-set", "chords"), PIANO_ID)[2];
    const roots = [0, 9, 5, 7];
    for (let bar = 0; bar < 4; bar++) {
        const at = (result: IntentResult) => result.events.filter((e) => e.tick === result.startTick + bar * METER.barTicks)
            .map((e) => e.pitch).sort((a, b) => a - b);
        const wide = at(chords);
        expect(wide[0] % 12).toBe(roots[bar]);
        expect(wide[1] - wide[0]).toBeGreaterThanOrEqual(5);
        expect(wide.length).toBe(at(plain).length + 1);
    }
});

test("the quiet sections' melodies sit lower, and the last chorus's is doubled", () => {
    // Two semitones lower is less than one line differs from another, so the intro is compared over several.
    const seeds = [1, 2, 3, 4, 5, 6];
    const intro = (arrangement: SongArrangement) => seeds.reduce((sum, seed) => sum + mean(part(song(arrangement, "skank", seed), LEAD_ID)[0]), 0);
    expect(intro("energy")).toBeLessThan(intro("as-set"));
    const last = part(song("energy"), LEAD_ID)[4];
    // Near the top of its instrument the line is doubled below, where more of it fits; every note in the gamut has its double.
    const pitches = new Set(last.events.map((e) => `${e.tick}:${e.pitch}`));
    const doubled = last.events.filter((e) => pitches.has(`${e.tick}:${e.pitch + 12}`));
    expect(doubled.length).toBeGreaterThanOrEqual(last.events.length / 3);
    // The other choruses stay single.
    const first = part(song("energy"), LEAD_ID)[2];
    const own = new Set(first.events.map((e) => `${e.tick}:${e.pitch}`));
    expect(first.events.some((e) => own.has(`${e.tick}:${e.pitch + 12}`))).toBe(false);
});

test("an unknown arrangement is refused", () => {
    const model = song(undefined);
    model.songFramework.songFrameworkMetadata.arrangement = "loud" as SongArrangement;
    expect(() => buildScore(model)).toThrow(EngineInputError);
});
