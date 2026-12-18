'use strict';

import { BaseIntentBlockModel, CompositionModel, MelodyTechnique, MusicIntent, RhythmTechnique, SectionType, SongBlockModel,
    SongThemes } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { EngineInputError } from "../errors";
import { treatTheme } from "../melody/theme";
import { IntentResult } from "../score/Score";
import { clone, intent, LEAD_ID, makeComposition, PIANO_ID } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");
const BAR = METER.barTicks;

/**
 * A song with a melody in a section of every type, each on its own seed:
 * intro, verse, chorus, a second verse and chorus that are sections of
 * their own, a bridge, a breakdown, the first chorus again, and an outro.
 * The chords go under every section so the melodies have something to
 * sing over.
 */
function themedSong(themes: SongThemes | undefined, melodyOptions: Record<string, string> = {}): CompositionModel {
    const model = makeComposition();
    const progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    const section = (id: string, type: SectionType, seed: number): SongBlockModel => ({
        songBlockId: id,
        songBlockShortName: id,
        sectionType: type,
        progressionIds,
        instrumentTracks: {
            [PIANO_ID]: [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 64, seed + 100, `${id}-chords`)],
            [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, seed, `${id}-melody`, { speed: 6, ...melodyOptions })],
        },
    });
    model.songBlocks = [
        section("intro", SectionType.INTRO, 11),
        section("verse", SectionType.VERSE, 12),
        section("chorus", SectionType.CHORUS, 13),
        section("verse2", SectionType.VERSE, 14),
        section("chorus2", SectionType.CHORUS, 15),
        section("bridge", SectionType.BRIDGE, 16),
        section("breakdown", SectionType.BREAKDOWN, 17),
        section("outro", SectionType.OUTRO, 18),
    ];
    model.songFramework.songBlockIds = ["intro", "verse", "chorus", "verse2", "chorus2", "bridge", "breakdown", "chorus", "outro"];
    if (themes) {
        model.songFramework.songFrameworkMetadata.themes = themes;
    }
    return model;
}

/** Each entry's melody, in song order. */
function melodies(model: CompositionModel): IntentResult[] {
    return buildScore(model).sections.map((section) => section.intents.find((result) => result.instrumentId === LEAD_ID)!);
}

/** The steps a melody starts notes on in a bar of its block. */
function onsetsIn(melody: IntentResult, bar: number): number[] {
    const start = melody.startTick + bar * BAR;
    return [...new Set(melody.events.filter((e) => e.tick >= start && e.tick < start + BAR)
        .map((e) => Math.round((e.tick - start) / METER.stepTicks)))].sort((a, b) => a - b);
}

/** Each note's pitch in a bar of the block, from its first. */
function contourIn(melody: IntentResult, bar: number): number[] {
    const start = melody.startTick + bar * BAR;
    const notes = melody.events.filter((e) => e.tick >= start && e.tick < start + BAR);
    return notes.map((e) => e.pitch - notes[0].pitch);
}

const ENTRY = { intro: 0, verse: 1, chorus: 2, verse2: 3, chorus2: 4, bridge: 5, breakdown: 6, chorusAgain: 7, outro: 8 };

test("independent, and by default, every melody is its own", () => {
    const plain = melodies(themedSong(undefined));
    expect(melodies(themedSong("independent"))).toEqual(plain);
    // Without themes the second chorus does not sing the first chorus's opening.
    expect(onsetsIn(plain[ENTRY.chorus2], 0)).not.toEqual(onsetsIn(plain[ENTRY.chorus], 0));
});

describe("shared", () => {
    const shared = melodies(themedSong("shared"));
    const plain = melodies(themedSong("independent"));
    const hook = onsetsIn(shared[ENTRY.chorus], 0);

    test("the sources play as they would alone", () => {
        expect(shared[ENTRY.chorus]).toEqual(plain[ENTRY.chorus]);
        expect(shared[ENTRY.verse]).toEqual(plain[ENTRY.verse]);
    });

    test("another chorus opens on the hook's rhythm and contour", () => {
        expect(onsetsIn(shared[ENTRY.chorus2], 0)).toEqual(hook);
        const theirs = contourIn(shared[ENTRY.chorus2], 0);
        const ours = contourIn(shared[ENTRY.chorus], 0);
        const matching = ours.filter((offset, i) => Math.abs(offset - theirs[i]) <= 2).length;
        expect(matching / ours.length).toBeGreaterThanOrEqual(0.6);
    });

    test("another verse opens on the verse theme", () => {
        expect(onsetsIn(shared[ENTRY.verse2], 0)).toEqual(onsetsIn(shared[ENTRY.verse], 0));
    });

    test("the intro and outro play the hook at half speed", () => {
        const augmented = treatTheme({ bars: [{ onsets: hook, offsets: hook.map(() => 0) }] }, "augment", METER);
        for (const entry of [ENTRY.intro, ENTRY.outro]) {
            expect(onsetsIn(shared[entry], 0)).toEqual(augmented[0].onsets);
        }
    });

    test("the bridge states the first half of the hook twice", () => {
        const half = hook.filter((step) => step < METER.stepsPerBar / 2);
        expect(onsetsIn(shared[ENTRY.bridge], 0)).toEqual([...half, ...half.map((step) => step + METER.stepsPerBar / 2)]);
    });

    test("the breakdown turns the hook upside down", () => {
        expect(onsetsIn(shared[ENTRY.breakdown], 0)).toEqual(hook);
        const turned = contourIn(shared[ENTRY.breakdown], 0);
        const ours = contourIn(shared[ENTRY.chorus], 0);
        // Where the hook moves by more than a step, the breakdown moves the other way.
        const moves = ours.map((offset, i) => [offset, turned[i]]).filter(([offset]) => Math.abs(offset) > 2);
        expect(moves.filter(([offset, other]) => Math.sign(offset) === -Math.sign(other)).length).toBeGreaterThanOrEqual(moves.length / 2);
    });

    test("a section that comes round again plays the same notes", () => {
        expect(shared[ENTRY.chorusAgain].events.map((e) => e.pitch)).toEqual(shared[ENTRY.chorus].events.map((e) => e.pitch));
    });

    test("a melody set to its own theme keeps its own", () => {
        const own = melodies(themedSong("shared", { theme: "own" }));
        expect(own.map((m) => m.events)).toEqual(plain.map((m) => m.events));
    });

    test("the hook comes from the first melody when the song has no chorus", () => {
        const model = themedSong("shared");
        for (const section of model.songBlocks) {
            if (section.sectionType === SectionType.CHORUS) {
                section.sectionType = SectionType.OTHER;
            }
        }
        const result = melodies(model);
        // The intro is first; the bridge breaks up its opening.
        const opening = onsetsIn(result[ENTRY.intro], 0).filter((step) => step < METER.stepsPerBar / 2);
        expect(onsetsIn(result[ENTRY.bridge], 0)).toEqual([...opening, ...opening.map((step) => step + METER.stepsPerBar / 2)]);
    });
});

describe("developed", () => {
    const developed = melodies(themedSong("developed"));
    const shared = melodies(themedSong("shared"));

    test("the first time through is the shared song", () => {
        for (const entry of [ENTRY.intro, ENTRY.verse, ENTRY.chorus, ENTRY.verse2, ENTRY.bridge, ENTRY.breakdown, ENTRY.outro]) {
            expect(developed[entry].events).toEqual(shared[entry].events);
        }
    });

    test("a section that comes round again is sung differently, on the same opening", () => {
        const first = developed[ENTRY.chorus];
        const again = developed[ENTRY.chorusAgain];
        expect(again.events.map((e) => [e.tick - again.startTick, e.pitch]))
            .not.toEqual(first.events.map((e) => [e.tick - first.startTick, e.pitch]));
        expect(onsetsIn(again, 0)).toEqual(onsetsIn(first, 0));
    });

    test("the last chorus reaches higher than the first", () => {
        const peak = (m: IntentResult) => Math.max(...m.events.map((e) => e.pitch));
        expect(peak(developed[ENTRY.chorusAgain])).toBeGreaterThan(peak(developed[ENTRY.chorus]));
        expect(peak(developed[ENTRY.chorus2])).toBe(peak(shared[ENTRY.chorus2]));
    });

    test("rendering is still a pure function of the song", () => {
        expect(melodies(themedSong("developed"))).toEqual(developed);
    });
});

test("treatments keep a theme's contour and fit its rhythm to the bar", () => {
    const theme = { bars: [{ onsets: [0, 4, 6, 12], offsets: [0, 2, 4, 7] }] };
    expect(treatTheme(theme, "state", METER)).toEqual(theme.bars);
    expect(treatTheme(theme, "invert", METER)).toEqual([{ onsets: [0, 4, 6, 12], offsets: [0, -2, -4, -7] }]);
    expect(treatTheme(theme, "fragment", METER)).toEqual([{ onsets: [0, 4, 6, 8, 12, 14], offsets: [0, 2, 4, 0, 2, 4] }]);
    expect(treatTheme(theme, "augment", METER)).toEqual([
        { onsets: [0, 8, 12], offsets: [0, 2, 4] },
        { onsets: [8], offsets: [7] },
    ]);
});

test("an unknown themes setting is refused", () => {
    const model = clone(themedSong(undefined));
    model.songFramework.songFrameworkMetadata.themes = "everything" as SongThemes;
    expect(() => buildScore(model)).toThrow(EngineInputError);
});

test("a song whose melodies all sit past their chords still renders", () => {
    const model = themedSong("developed");
    for (const section of model.songBlocks) {
        section.instrumentTracks[LEAD_ID] = [{ ...section.instrumentTracks[LEAD_ID][0], startingEightNoteNumber: 64 } as BaseIntentBlockModel];
    }
    expect(melodies(model).every((m) => m.events.length === 0)).toBe(true);
});
