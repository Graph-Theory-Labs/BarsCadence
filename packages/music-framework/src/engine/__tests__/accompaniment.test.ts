'use strict';

import { ChordModel, MusicIntent, RhythmTechnique, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { guitarVoicing } from "../pitch/guitar";
import { NoteEvent } from "../score/Score";
import { AccompanimentStyle } from "../techniques/accompaniment";
import { clone, intent, PIANO_ID, progression, soloComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const STYLES: AccompanimentStyle[] = ["strum", "fingerpick", "jazz", "montuno", "skank", "stride", "alberti"];
const ANY = { low: 21, high: 108 };

/**
 * One accompaniment block over the fixture's verse chords (C, Am, F, G,
 * a bar each) played twice: two phrases of four bars.
 */
function play(options: Record<string, string | number>, timeSignature = "4/4", chords?: ChordModel[]): NoteEvent[] {
    const model = soloComposition([{ instrumentId: PIANO_ID,
        intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ACCOMPANIMENT, 0, 64, 7, "accompaniment", options) }], timeSignature);
    if (chords) {
        model.chordProgressions = [progression("p-verse", "C", "major", chords)];
    }
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    return buildScore(model).sections[0].intents[0].events;
}

const steps = (events: NoteEvent[], meter = parseTimeSignature("4/4")) =>
    [...new Set(events.filter((e) => e.tick < meter.barTicks).map((e) => Math.round(e.tick / meter.stepTicks)))].sort((a, b) => a - b);
const at = (events: NoteEvent[], tick: number, slack = 0) => events.filter((e) => e.tick >= tick && e.tick <= tick + slack);

describe("guitar shapes", () => {
    const name = (pitches: number[]) => pitches.join(" ");
    test("common chords fret as a guitarist frets them", () => {
        expect(name(guitarVoicing([0, 4, 7], 0, null, ANY))).toBe("48 52 55 60 64"); // C: x32010
        expect(name(guitarVoicing([7, 11, 2], 7, null, ANY))).toBe("43 47 50 55 59 67"); // G: 320003
        expect(name(guitarVoicing([2, 6, 9], 2, null, ANY))).toBe("50 57 62 66"); // D: xx0232
        expect(name(guitarVoicing([9, 0, 4], 9, null, ANY))).toBe("45 52 57 60 64"); // Am: x02210
        expect(name(guitarVoicing([4, 8, 11, 2], 4, null, ANY))).toBe("40 47 50 56 59 64"); // E7: 020100
    });

    test("a slash chord puts its bass at the bottom, and every shape has the third and any seventh", () => {
        expect(guitarVoicing([0, 4, 7], 4, null, ANY)[0] % 12).toBe(4);
        for (const chord of [[0, 4, 7, 10], [9, 0, 4, 7], [2, 5, 9, 0], [11, 2, 5, 9]]) {
            const shape = guitarVoicing(chord, chord[0], null, ANY).map((pitch) => pitch % 12);
            expect(shape).toContain(chord[1]);
            expect(shape).toContain(chord[3]);
        }
    });

    test("a shape stays inside a narrow gamut", () => {
        const gamut = { low: 52, high: 76 };
        for (const chord of [[0, 4, 7], [7, 11, 2], [5, 9, 0]]) {
            expect(guitarVoicing(chord, chord[0], null, gamut).every((pitch) => pitch >= gamut.low && pitch <= gamut.high)).toBe(true);
        }
    });
});

describe.each(STYLES)("%s", (style) => {
    test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("plays in %s, inside its block and its gamut", (timeSignature) => {
        const events = play({ style }, timeSignature);
        expect(events.length).toBeGreaterThan(0);
        // The block is 64 eighths long, whatever the meter.
        expect(events.every((e) => e.tick >= 0 && e.tick + e.durationTicks <= 64 * 240)).toBe(true);
    });

    test("more activity plays more", () => {
        expect(play({ style, activity: 9 }).length).toBeGreaterThan(play({ style, activity: 2 }).length);
    });

    test("closes each phrase by holding the chord from its landing beat", () => {
        const meter = parseTimeSignature("4/4");
        const events = play({ style });
        const landing = 3 * meter.barTicks + 8 * meter.stepTicks;
        // Nothing starts between the landing and the next phrase, save the notes of a spread chord.
        expect(events.filter((e) => e.tick > landing + 5 * 30 && e.tick < 4 * meter.barTicks)).toEqual([]);
        expect(at(events, landing, 5 * 30).length).toBeGreaterThanOrEqual(1);
    });

    test("renders the same every time", () => {
        expect(play({ style, activity: 6 })).toEqual(play({ style, activity: 6 }));
    });
});

describe("a guitar style in a high register", () => {
    // Pop's verse chords, as its colour harmony reads them; and the same block on an instrument with a guitar's range.
    const chords = [{ tonicNote: "C", chordType: "add9", duration: ["1"], rootNote: "" }, { tonicNote: "G", chordType: "7", duration: ["1"], rootNote: "" },
        { tonicNote: "A", chordType: "madd9", duration: ["1"], rootNote: "" }, { tonicNote: "F", chordType: "maj7", duration: ["1"], rootNote: "" }] as ChordModel[];
    function played(style: string, register: string, gamut?: { lowerBound: string; upperBound: string }): NoteEvent[] {
        const model = soloComposition([{ instrumentId: PIANO_ID,
            intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ACCOMPANIMENT, 0, 64, 7, "accompaniment", { style, register }) }]);
        model.chordProgressions = [progression("p-verse", "C", "major", chords)];
        model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
        if (gamut) {
            model.instruments = model.instruments.map((instrument) =>
                instrument.instrumentId === PIANO_ID ? { ...instrument, gamutDefinition: gamut } as typeof instrument : instrument);
        }
        return buildScore(model).sections[0].intents[0].events;
    }

    test.each(["strum", "fingerpick"])("%s plays the mid register's shapes an octave up, each led from the last as the neck has it", (style) => {
        const mid = played(style, "mid");
        expect(played(style, "high")).toEqual(mid.map((event) => ({ ...event, pitch: event.pitch + 12 })));
    });

    test.each(["strum", "fingerpick"])("%s stays where the neck puts it on an instrument with no octave above every shape", (style) => {
        const guitar = { lowerBound: "E2", upperBound: "E5" };
        expect(played(style, "high", guitar)).toEqual(played(style, "mid", guitar));
    });
});

test("a strum sweeps the strings: down low to high, up high to low over the top strings", () => {
    const events = play({ style: "strum", activity: 6 });
    const downbeat = at(events, 0, 40).sort((a, b) => a.tick - b.tick);
    expect(downbeat.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < downbeat.length; i++) {
        expect(downbeat[i].tick).toBeGreaterThan(downbeat[i - 1].tick);
        expect(downbeat[i].pitch).toBeGreaterThan(downbeat[i - 1].pitch);
    }
    const meter = parseTimeSignature("4/4");
    const upTick = [2, 6, 10, 14].map((step) => step * meter.stepTicks).find((tick) => at(events, tick, 20).length > 0);
    expect(upTick).toBeDefined();
    const up = at(events, upTick!, 20).sort((a, b) => a.tick - b.tick);
    expect(up.length).toBeLessThanOrEqual(4);
    expect(up[0].pitch).toBeGreaterThan(up[up.length - 1].pitch);
    expect(Math.max(...up.map((e) => e.velocity))).toBeLessThan(Math.max(...downbeat.map((e) => e.velocity)));
});

test("fingerpicking puts the thumb on the pulses, alternating, and the fingers above between them", () => {
    const events = play({ style: "fingerpick", activity: 5 });
    const meter = parseTimeSignature("4/4");
    const thumbs = [0, 4, 8, 12].map((step) => Math.min(...at(events, step * meter.stepTicks).map((e) => e.pitch)));
    expect(thumbs[0]).not.toBe(thumbs[1]);
    const fingers = [2, 6, 10, 14].flatMap((step) => at(events, step * meter.stepTicks));
    expect(fingers.length).toBe(4);
    expect(Math.min(...fingers.map((e) => e.pitch))).toBeGreaterThan(Math.max(thumbs[0], thumbs[1]));
});

test("jazz comping leaves the root to the bass on a seventh chord, and pushes into the next bar's chord", () => {
    const sevenths = [["D", "m7"], ["G", "7"], ["C", "maj7"], ["A", "7"]].map(([root, type]) =>
        ({ tonicNote: root, chordType: type, duration: ["1"], rootNote: "" }) as ChordModel);
    const events = play({ style: "jazz", activity: 9 }, "4/4", sevenths);
    const meter = parseTimeSignature("4/4");
    const roots = [2, 7, 0, 9];
    for (let bar = 0; bar < 3; bar++) {
        const inBar = events.filter((e) => Math.floor(e.tick / meter.barTicks) === bar);
        const own = inBar.filter((e) => e.tick < bar * meter.barTicks + 14 * meter.stepTicks);
        expect(own.some((e) => e.pitch % 12 === roots[bar])).toBe(false);
    }
    // Wherever the bar's last offbeat is played, it is the next bar's chord, rootless.
    const rootless = [[5, 9, 0], [11, 2, 5], [4, 7, 11], [1, 4, 7]];
    let pushes = 0;
    for (let bar = 0; bar < 3; bar++) {
        const push = at(events, bar * meter.barTicks + 14 * meter.stepTicks);
        pushes += push.length > 0 ? 1 : 0;
        expect(push.every((e) => rootless[bar + 1].includes(e.pitch % 12))).toBe(true);
    }
    expect(pushes).toBeGreaterThan(0);
});

test("a montuno plays chord tones in octaves on a two-bar figure", () => {
    const events = play({ style: "montuno", activity: 4 });
    const meter = parseTimeSignature("4/4");
    const bar = (index: number) => steps(events.filter((e) => Math.floor(e.tick / meter.barTicks) === index)
        .map((e) => ({ ...e, tick: e.tick - index * meter.barTicks })));
    expect(bar(0)).not.toEqual(bar(1));
    for (const tick of [...new Set(events.filter((e) => e.tick < 2 * meter.barTicks).map((e) => e.tick))]) {
        const pitches = at(events, tick).map((e) => e.pitch).sort((a, b) => a - b);
        expect(pitches[pitches.length - 1] - pitches[0]).toBe(12);
    }
});

test("a skank chops the backbeats, then every offbeat, short", () => {
    const meter = parseTimeSignature("4/4");
    expect(steps(play({ style: "skank", activity: 3 }))).toEqual([4, 12]);
    const offbeats = play({ style: "skank", activity: 6 });
    expect(steps(offbeats)).toEqual([2, 6, 10, 14]);
    expect(offbeats.filter((e) => e.tick < meter.barTicks).every((e) => e.durationTicks <= 1.5 * meter.stepTicks)).toBe(true);
});

test("stride and oom-pah put the bass on the strong pulses and the chord on the others", () => {
    const four = play({ style: "stride" });
    const meter = parseTimeSignature("4/4");
    const low = (step: number, events: NoteEvent[], m = meter) => Math.min(...at(events, step * m.stepTicks).map((e) => e.pitch));
    expect(steps(four)).toEqual([0, 4, 8, 12]);
    expect(at(four, 0).length).toBe(1);
    expect(at(four, 4 * meter.stepTicks).length).toBeGreaterThanOrEqual(3);
    expect(low(0, four)).toBeLessThan(low(4, four));
    // The bass takes turns between the root and the fifth.
    expect(low(0, four) % 12).toBe(0);
    expect(low(8, four) % 12).toBe(7);

    const waltz = play({ style: "stride" }, "3/4");
    const three = parseTimeSignature("3/4");
    expect(steps(waltz, three)).toEqual([0, 4, 8]);
    expect(at(waltz, 0).length).toBe(1);
    expect(at(waltz, 4 * three.stepTicks).length).toBeGreaterThanOrEqual(3);
});

test("an Alberti bass breaks the chord low, high, middle, high", () => {
    const events = play({ style: "alberti", activity: 3 });
    const meter = parseTimeSignature("4/4");
    const figure = [0, 2, 4, 6].map((step) => at(events, step * meter.stepTicks)[0].pitch);
    expect(figure[0]).toBeLessThan(figure[2]);
    expect(figure[2]).toBeLessThan(figure[1]);
    expect(figure[1]).toBe(figure[3]);
});

test("a contrasting phrase plays busier", () => {
    const model = soloComposition([{ instrumentId: PIANO_ID,
        intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ACCOMPANIMENT, 0, 64, 7, "accompaniment", { style: "skank", activity: 4 }) }]);
    model.chordProgressions = [...model.chordProgressions, clone({ ...model.chordProgressions[0], chordProgressionId: "p-other" })];
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, "p-other"];
    model.songBlocks[0].form = "ABAB";
    const events = buildScore(model).sections[0].intents[0].events;
    const meter = parseTimeSignature("4/4");
    const inBar = (bar: number) => events.filter((e) => Math.floor(e.tick / meter.barTicks) === bar).length;
    // At activity 4 an A phrase chops the backbeats; the B phrase, a step busier, every offbeat.
    expect(inBar(5)).toBeGreaterThan(inBar(1));
});
