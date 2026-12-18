'use strict';

import { MelodyTechnique, MusicIntent, RhythmTechnique, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { Ornaments, ORNAMENTS } from "../melody/ornaments";
import { NoteEvent } from "../score/Score";
import { intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");
const SEEDS = [1, 2, 3, 4, 5, 6];

/** A melody over piano chords, two phrases of four bars, slow enough to have long notes to decorate. */
function line(options: Record<string, string | number>, seed: number, timeSignature = "4/4",
    technique: string = MelodyTechnique.MELODY): NoteEvent[] {
    const model = soloComposition([
        { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 64, 5, "chords") },
        { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, technique, 0, 64, seed, "line", { speed: 3, ...options }) },
    ], timeSignature);
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    return buildScore(model).sections[0].intents.find((result) => result.instrumentId === LEAD_ID)!.events;
}

const lines = (ornaments: Ornaments, options: Record<string, string | number> = {}) =>
    SEEDS.map((seed) => ({ plain: line({ ...options }, seed), ornamented: line({ ...options, ornaments }, seed) }));

/** The notes the ornamented line added: those not starting where a plain note starts. */
const added = (plain: NoteEvent[], ornamented: NoteEvent[]) => {
    const starts = new Set(plain.map((e) => `${e.tick}:${e.pitch}`));
    return ornamented.filter((e) => !starts.has(`${e.tick}:${e.pitch}`));
};

test("no ornaments is the default, and the line as before", () => {
    for (const seed of SEEDS) {
        expect(line({ ornaments: "none" }, seed)).toEqual(line({}, seed));
    }
});

describe.each(ORNAMENTS.filter((style) => style !== "none"))("%s", (style) => {
    test("decorates the line, and every note of it still starts where a plain one ends or a figure divides it", () => {
        let figures = 0;
        for (const { plain, ornamented } of lines(style)) {
            figures += added(plain, ornamented).length;
            expect(ornamented.every((e) => e.durationTicks > 0)).toBe(true);
            // Every plain note's onset is still sounded, by the note or the figure that begins it.
            const onsets = new Set(ornamented.map((e) => e.tick));
            expect(plain.every((e) => onsets.has(e.tick))).toBe(true);
        }
        expect(figures).toBeGreaterThan(0);
    });

    test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("plays in %s, the same every time", (timeSignature) => {
        expect(line({ ornaments: style }, 2, timeSignature)).toEqual(line({ ornaments: style }, 2, timeSignature));
    });
});

test("a classical line trills its long notes, turns and mordents others", () => {
    const slow = lines("classical", { speed: 1 }).concat(lines("classical"));
    const all = slow.map(({ ornamented }) => ornamented);
    // A trill: the note and the one above, alternating in sixty-tick notes, at least four of them.
    const trills = all.filter((events) => events.some((e, i) => i + 3 < events.length && [0, 1, 2, 3].every((k) =>
        events[i + k].durationTicks === 60 && events[i + k].tick === e.tick + 60 * k
        && events[i + k].pitch === (k % 2 === 0 ? e.pitch : events[i + 1].pitch)) && events[i + 1].pitch > e.pitch));
    expect(trills.length).toBeGreaterThan(0);
    // A turn: above, the note, below, then the note held.
    const turns = all.flatMap((events) => events.filter((e, i) => i + 3 < events.length && e.durationTicks === 60
        && events[i + 1].pitch < e.pitch && events[i + 2].pitch < events[i + 1].pitch && events[i + 3].pitch === events[i + 1].pitch
        && events[i + 3].durationTicks > 60));
    expect(turns.length).toBeGreaterThan(0);
    // A mordent: the note, the one below, the note, the first two forty ticks each.
    const mordents = all.flatMap((events) => events.filter((e, i) => i + 2 < events.length && e.durationTicks === 40
        && events[i + 1].durationTicks === 40 && events[i + 1].pitch < e.pitch && events[i + 2].pitch === e.pitch));
    expect(mordents.length).toBeGreaterThan(0);
});

test("a folk line flicks into its notes from above and cuts its repeated ones, taking the time from the note before", () => {
    for (const { plain, ornamented } of lines("folk")) {
        for (const grace of added(plain, ornamented)) {
            const next = ornamented.find((e) => e.tick === grace.tick + 40)!;
            expect(grace.durationTicks).toBe(40);
            expect(next).toBeDefined();
            expect(grace.pitch).toBeGreaterThan(next.pitch);
            expect(grace.pitch - next.pitch).toBeLessThanOrEqual(2);
        }
        // Nothing overlaps: a note before a grace was shortened to make room.
        const single = ornamented.filter((e) => ornamented.filter((other) => other.tick === e.tick).length === 1);
        single.forEach((e, i) => {
            if (i + 1 < single.length) {
                expect(e.tick + e.durationTicks).toBeLessThanOrEqual(single[i + 1].tick);
            }
        });
    }
});

test("a line with slides slides up a semitone into notes after a rest, and falls off the long notes that end phrases", () => {
    let slides = 0;
    let falls = 0;
    for (const { plain, ornamented } of lines("slides", { speed: 1 }).concat(lines("slides"))) {
        for (const note of added(plain, ornamented)) {
            const next = ornamented.find((e) => e.tick === note.tick + note.durationTicks);
            if (note.durationTicks === 40 && next && next.pitch === note.pitch + 1) {
                slides++;
            }
        }
        // A fall: three notes a semitone apart going down, sixty ticks each, straight after a held note.
        falls += ornamented.filter((e, i) => i + 2 < ornamented.length && e.durationTicks === 60
            && ornamented[i + 1].pitch === e.pitch - 1 && ornamented[i + 2].pitch === e.pitch - 2
            && ornamented[i - 1]?.pitch === e.pitch + 1 && ornamented[i - 1].tick + ornamented[i - 1].durationTicks === e.tick).length;
    }
    expect(slides).toBeGreaterThan(0);
    expect(falls).toBeGreaterThan(0);
});

test("a counter melody takes ornaments too", () => {
    const plain = line({}, 3, "4/4", MelodyTechnique.COUNTER_MELODY);
    const folk = line({ ornaments: "folk" }, 3, "4/4", MelodyTechnique.COUNTER_MELODY);
    expect(folk.length).toBeGreaterThan(plain.length);
});

test("an ornamented line's figures stay short of the beat they lead into", () => {
    for (const { ornamented } of lines("folk").concat(lines("slides"))) {
        for (const e of ornamented.filter((note) => note.durationTicks === 40)) {
            expect((e.tick + e.durationTicks) % METER.stepTicks).toBe(0);
        }
    }
});
