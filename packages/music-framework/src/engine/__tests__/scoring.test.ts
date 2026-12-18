'use strict';

import { MelodyTechnique, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { pickBest, scoreLine } from "../score/scorer";
import { NoteEvent } from "../score/Score";
import { Occupancy } from "../timeline/Occupancy";
import { Timeline } from "../timeline/Timeline";
import { PPQ } from "../time/Ticks";
import { intent, LEAD_ID, makeComposition, PIANO_ID, soloComposition, VERSE_ID } from "../testing/fixtures";

function verseTimeline(): Timeline {
    const model = makeComposition();
    const progressions = new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p]));
    return Timeline.forSection(model.songBlocks.find((s) => s.songBlockId === VERSE_ID)!, progressions,
        model.songFramework.songFrameworkMetadata);
}

const note = (tick: number, pitch: number): NoteEvent => ({ tick, durationTicks: PPQ, pitch, velocity: 0.8 });

describe("scorer", () => {
    test("a semitone against another part on a strong beat costs more than a third", () => {
        const timeline = verseTimeline();
        const occupancy = new Occupancy();
        occupancy.add("other", MusicIntent.RHYTHM, [note(0, 64)]); // an E under the first beat
        const params = { timeline, occupancy, instrumentId: "me", meanIntervalTarget: 3 };
        const clashing = scoreLine([note(0, 65), note(PPQ, 67), note(2 * PPQ, 64)], params);   // F over E
        const consonant = scoreLine([note(0, 67), note(PPQ, 69), note(2 * PPQ, 67)], params);  // G over E
        expect(clashing.clashes).toBe(1);
        expect(consonant.clashes).toBe(0);
        expect(clashing.total).toBeGreaterThan(consonant.total);
    });

    test("a static line costs", () => {
        const timeline = verseTimeline();
        const params = { timeline, occupancy: new Occupancy(), instrumentId: "me", meanIntervalTarget: 3 };
        const moving = scoreLine([note(0, 60), note(PPQ, 64), note(2 * PPQ, 67), note(3 * PPQ, 64), note(4 * PPQ, 69)], params);
        const stuck = scoreLine([0, 1, 2, 3, 4, 5].map((beat) => note(beat * PPQ, 60)), params);
        expect(stuck.total).toBeGreaterThan(moving.total);
    });

    describe("as a phrase", () => {
        // Notes on the offbeat eighths of the verse's one four-bar phrase, where neither chord tones nor clashes are judged.
        const offbeats = (pitches: number[]) => pitches.map((pitch, k) => note(k * 2 * PPQ + PPQ / 2, pitch));
        const score = (pitches: number[], meanIntervalTarget: number, against?: (tick: number) => number | null) =>
            scoreLine(offbeats(pitches), { timeline: verseTimeline(), occupancy: new Occupancy(), instrumentId: "me",
                meanIntervalTarget, against }).total;
        const onBeats = (pitches: number[], meanIntervalTarget: number) =>
            scoreLine(pitches.map((pitch, k) => note(k * PPQ, pitch)), { timeline: verseTimeline(), occupancy: new Occupancy(),
                instrumentId: "me", meanIntervalTarget }).total;

        test("a leap that turns back by step costs less than one that runs on", () => {
            // Over C: C, G, then E (back) or C above (on); both chord tones, the same distance from the mean asked for.
            expect(onBeats([60, 67, 64], 5.5)).toBeLessThan(onBeats([60, 67, 72], 5.5));
        });

        test("a phrase peaking three fifths through costs less than one peaking at its start", () => {
            expect(score([60, 62, 64, 65, 67, 69, 67, 65], 1.8)).toBeLessThan(score([72, 71, 69, 67, 65, 64, 62, 60], 1.8) - 1);
        });

        test("a peak struck over and over costs more", () => {
            expect(score([60, 64, 69, 67, 69, 67, 69, 64], 2.85)).toBeGreaterThan(score([60, 64, 67, 65, 69, 67, 65, 64], 2.85));
        });

        test("a counter melody moving with its melody on the beats costs more than one moving against it", () => {
            // The melody climbs a step each beat.
            const melody = (tick: number) => 60 + Math.floor(tick / PPQ);
            const withIt = onBeatsAgainst([72, 74, 76, 77], melody);
            const againstIt = onBeatsAgainst([77, 76, 74, 72], melody);
            expect(againstIt).toBeLessThan(withIt);
        });

        function onBeatsAgainst(pitches: number[], against: (tick: number) => number | null): number {
            return scoreLine(pitches.map((pitch, k) => note(k * PPQ, pitch)), { timeline: verseTimeline(), occupancy: new Occupancy(),
                instrumentId: "me", meanIntervalTarget: 2, against }).total;
        }
    });

    test("pickBest takes the lowest score, first on ties", () => {
        expect(pickBest(["b", "a", "c"], (s) => s.charCodeAt(0))).toBe("a");
        expect(pickBest([3, 1, 1], (n) => n)).toBe(1);
    });
});

function events(model: ReturnType<typeof soloComposition>, intentId: string): NoteEvent[] {
    return buildScore(model).sections[0].intents.find((result) => result.intentId === intentId)!.events;
}

describe("melody with scoring", () => {
    test("over a chords part, strong-beat semitone clashes are rare", () => {
        let clashes = 0;
        let strong = 0;
        for (let seed = 1; seed <= 10; seed++) {
            const model = soloComposition([
                { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 32, 1, "c", { density: 8, legato: 10 }) },
                { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, seed, "m", { speed: 7, complexity: 6 }) },
            ]);
            const score = buildScore(model);
            const chordNotes = score.sections[0].intents.find((r) => r.intentId === "c")!.events;
            for (const note of score.sections[0].intents.find((r) => r.intentId === "m")!.events) {
                if (note.tick % PPQ !== 0) {
                    continue;
                }
                strong++;
                const under = chordNotes.filter((c) => c.tick <= note.tick && note.tick < c.tick + c.durationTicks);
                if (under.some((c) => [1, 11].includes(((note.pitch - c.pitch) % 12 + 12) % 12))) {
                    clashes++;
                }
            }
        }
        expect(strong).toBeGreaterThan(100);
        expect(clashes / strong).toBeLessThan(0.08);
    });
});

describe("chord tones on the beats", () => {
    // The scorer doesn't judge whether a line's notes on strong beats are chord tones: realizing a line takes every one
    // of them from the chord there, and nothing before the pick moves one. This holds that up for each scored technique.
    test("every note a melody, counter melody or riff picks on a strong beat is a tone of the chord there", () => {
        let checked = 0;
        for (const idiom of ["diatonic", "pentatonic", "blues", "bebop", "spanish"]) {
            for (let seed = 1; seed <= 4; seed++) {
                const model = soloComposition([
                    { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, seed, "melody", { idiom, complexity: 9, speed: 8 }) },
                    { instrumentId: "lead2", intent: intent(MusicIntent.LEAD, MelodyTechnique.COUNTER_MELODY, 0, 32, seed + 50, "counter", { idiom, complexity: 9, speed: 8 }) },
                    { instrumentId: "lead3", intent: intent(MusicIntent.LEAD, MelodyTechnique.RIFF, 0, 32, seed + 90, "riff", { grit: 10 }) },
                ]);
                model.instruments = model.instruments.concat(
                    { ...model.instruments[1], instrumentId: "lead2", instrumentShortName: "Lead 2" },
                    { ...model.instruments[1], instrumentId: "lead3", instrumentShortName: "Lead 3" });
                const timeline = Timeline.forSection(model.songBlocks[0],
                    new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p])), model.songFramework.songFrameworkMetadata);
                for (const result of buildScore(model).sections[0].intents) {
                    for (const event of result.events) {
                        const step = timeline.stepAt(event.tick);
                        if (step && step.metricWeight >= 0.5) {
                            expect(step.harmony.chord.pitchClasses).toContain(event.pitch % 12);
                            checked++;
                        }
                    }
                }
            }
        }
        expect(checked).toBeGreaterThan(500);
    });
});

describe("counter melody", () => {
    const lead = (seed: number) => ({ instrumentId: LEAD_ID,
        intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, seed, "lead", { speed: 5, repeatability: 8 }) });
    const counter = (seed: number, options: Record<string, number | string> = {}) => ({ instrumentId: "lead2",
        intent: intent(MusicIntent.LEAD, MelodyTechnique.COUNTER_MELODY, 0, 32, seed, "counter", options) });

    function withSecondLead(intents: Parameters<typeof soloComposition>[0]) {
        const model = soloComposition(intents);
        model.instruments = model.instruments.concat({ ...model.instruments[1], instrumentId: "lead2", instrumentShortName: "Lead 2" });
        return model;
    }

    test("it is built after the melody it answers, whatever the ids say", () => {
        // "counter" sorts before "lead", and both start at 0; the counter must still see the lead.
        const model = withSecondLead([counter(2), lead(1)]);
        const score = buildScore(model);
        const order = score.sections[0].intents.map((r) => r.intentId);
        expect(order.indexOf("lead")).toBeLessThan(order.indexOf("counter"));
    });

    test("it moves against the melody and keeps to its gaps", () => {
        let contrary = 0;
        let parallel = 0;
        let shared = 0;
        let counterOnsets = 0;
        let consonant = 0;
        let sounding = 0;
        for (let seed = 1; seed <= 8; seed++) {
            const score = buildScore(withSecondLead([lead(seed), counter(seed + 100, { independence: 10 })]));
            const leadNotes = score.sections[0].intents.find((r) => r.intentId === "lead")!.events;
            const counterNotes = score.sections[0].intents.find((r) => r.intentId === "counter")!.events;
            const leadTicks = new Set(leadNotes.map((n) => n.tick));
            const leadPitchAt = (tick: number) => leadNotes.find((n) => n.tick <= tick && tick < n.tick + n.durationTicks)?.pitch;

            let previousCounter: number | null = null;
            let previousLead: number | undefined;
            for (const note of counterNotes) {
                counterOnsets++;
                if (leadTicks.has(note.tick)) {
                    shared++;
                }
                const under = leadPitchAt(note.tick);
                if (note.tick % PPQ === 0 && under !== undefined) {
                    sounding++;
                    if ([3, 4, 8, 9, 7].includes(((note.pitch - under) % 12 + 12) % 12)) {
                        consonant++;
                    }
                    if (previousCounter !== null && previousLead !== undefined && under !== previousLead) {
                        const leadDirection = Math.sign(under - previousLead);
                        const counterDirection = Math.sign(note.pitch - previousCounter);
                        if (counterDirection === -leadDirection) {
                            contrary++;
                        } else if (counterDirection === leadDirection) {
                            parallel++;
                        }
                    }
                    previousCounter = note.pitch;
                    previousLead = under;
                }
            }
        }
        expect(shared / counterOnsets).toBeLessThan(0.6);
        expect(contrary).toBeGreaterThan(parallel);
        expect(consonant / sounding).toBeGreaterThan(0.5);
    });

    describe("over a sixteen-bar melody", () => {
        const bar = 4 * PPQ;
        const beatThree = 2 * PPQ;

        function build(seed: number, counterStart: number, counterBars: number, options: Record<string, number> = {}) {
            const model = withSecondLead([
                { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 128, seed, "lead") },
                { instrumentId: "lead2", intent: intent(MusicIntent.LEAD, MelodyTechnique.COUNTER_MELODY,
                    counterStart * 8, counterBars * 8, seed + 50, "counter", options) },
            ]);
            model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
            const results = buildScore(model).sections[0].intents;
            const notesOf = (id: string) => results.find((r) => r.intentId === id)!.events;
            const inBar = (notes: NoteEvent[], index: number) => notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar);
            return { lead: notesOf("lead"), counter: notesOf("counter"), inBar };
        }

        test("it restates where the melody restates", () => {
            let restatements = 0;
            for (let seed = 1; seed <= 10; seed++) {
                const { lead, counter, inBar } = build(seed, 0, 16);
                // A phrase's first three bars of rhythm; the fourth may be a new cadence. New phrases differ in speed, so
                // two phrases with the same rhythm are a restatement.
                const phrase = (notes: NoteEvent[], index: number) => [0, 1, 2]
                    .map((k) => inBar(notes, index * 4 + k).map((n) => n.tick % bar).join()).join(" / ");
                for (let later = 1; later < 4; later++) {
                    for (let earlier = 0; earlier < later; earlier++) {
                        if (phrase(lead, later) === phrase(lead, earlier)) {
                            restatements++;
                            expect(phrase(counter, later)).toBe(phrase(counter, earlier));
                        }
                    }
                }
            }
            expect(restatements).toBeGreaterThanOrEqual(5);
        });

        test("an independent counter moves while the melody holds its cadence; a dependent one lands with it", () => {
            let answered = 0;
            let landed = 0;
            let closings = 0;
            for (let seed = 1; seed <= 8; seed++) {
                const independent = build(seed, 0, 16, { independence: 8 });
                const dependent = build(seed, 0, 16, { independence: 1 });
                for (const index of [3, 7, 11, 15]) {
                    closings++;
                    expect(independent.inBar(independent.lead, index).every((n) => n.tick % bar <= beatThree)).toBe(true);
                    if (independent.inBar(independent.counter, index).some((n) => n.tick % bar > beatThree)) {
                        answered++;
                    }
                    const own = dependent.inBar(dependent.counter, index);
                    if (own.length > 0 && own[own.length - 1].tick % bar === beatThree) {
                        landed++;
                    }
                }
            }
            expect(answered / closings).toBeGreaterThanOrEqual(0.8);
            expect(landed / closings).toBeGreaterThanOrEqual(0.8);
        });

        test("a counter that starts inside a phrase closes where the melody's phrases close", () => {
            let aligned = 0;
            let checked = 0;
            for (let seed = 1; seed <= 8; seed++) {
                // Bars 2 to 13: on its own it would close at bars 5, 9 and 13.
                const { counter, inBar } = build(seed, 2, 12, { independence: 1 });
                for (const index of [3, 7, 11]) {
                    checked++;
                    const own = inBar(counter, index);
                    if (own.length > 0 && own[own.length - 1].tick % bar === beatThree) {
                        aligned++;
                    }
                }
            }
            expect(aligned / checked).toBeGreaterThanOrEqual(0.8);
        });
    });

    test("with nothing to answer it still plays a line", () => {
        const notes = events(soloComposition([{ instrumentId: LEAD_ID,
            intent: intent(MusicIntent.LEAD, MelodyTechnique.COUNTER_MELODY, 0, 32, 3, "solo") }]), "solo");
        expect(notes.length).toBeGreaterThan(8);
    });
});

describe("riff", () => {
    test("it repeats its rhythm every bar, sits low, and leans on the root and fifth", () => {
        const notes = events(soloComposition([{ instrumentId: LEAD_ID,
            intent: intent(MusicIntent.LEAD, MelodyTechnique.RIFF, 0, 32, 5, "r") }]), "r");
        const bar = (index: number) => notes.filter((n) => n.tick >= index * 4 * PPQ && n.tick < (index + 1) * 4 * PPQ)
            .map((n) => n.tick % (4 * PPQ));
        expect(bar(1)).toEqual(bar(0));
        expect(bar(2)).toEqual(bar(0));

        const roots: Record<number, number[]> = { 0: [0, 7], 1: [9, 4], 2: [5, 0], 3: [7, 2] };
        const strong = notes.filter((n) => n.tick % PPQ === 0);
        const onRootOrFifth = strong.filter((n) => roots[Math.floor(n.tick / (4 * PPQ))].includes(n.pitch % 12)).length;
        expect(onRootOrFifth / strong.length).toBeGreaterThanOrEqual(0.6);

        const melodyNotes = events(soloComposition([{ instrumentId: LEAD_ID,
            intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, 5, "m") }]), "m");
        const mean = (list: NoteEvent[]) => list.reduce((sum, n) => sum + n.pitch, 0) / list.length;
        expect(mean(notes)).toBeLessThan(mean(melodyNotes));
    });
});
