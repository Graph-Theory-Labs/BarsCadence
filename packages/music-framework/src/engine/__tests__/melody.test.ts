'use strict';

import { InstrumentType, MelodyTechnique, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Note } from "@tonaljs/tonal";
import { buildScore } from "../Engine";
import { EngineInputError } from "../errors";
import { arcTarget } from "../melody/arc";
import { followPhrases, planBars } from "../melody/motif";
import { PitchSpace } from "../pitch/space";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { parseTimeSignature } from "../timeline/Meter";
import { PPQ } from "../time/Ticks";
import { DRUMS_ID, intent, LEAD_ID, PIANO_ID, progression, soloComposition } from "../testing/fixtures";
import { progressionSpans } from "../melody/phrasing";
import { Timeline } from "../timeline/Timeline";
import { ChordModel, DrumKitTechnique, SectionType } from "@barscadence/barsdatamodels";
import { CRASH } from "../rhythm/drumPatterns";

const fourFour = parseTimeSignature("4/4");

function events(model: ReturnType<typeof soloComposition>, intentId: string): NoteEvent[] {
    return buildScore(model).sections[0].intents.find((result) => result.intentId === intentId)!.events;
}

const lead = (options: Record<string, number | string>, seed = 21, id = "m") =>
    ({ instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, seed, id, options) });

const chordTones: Record<number, number[]> = { 0: [0, 4, 7], 1: [9, 0, 4], 2: [5, 9, 0], 3: [7, 11, 2] };

describe("pitch space", () => {
    const cMajorWithG7 = new PitchSpace([0, 2, 4, 5, 7, 9, 11, 7, 11, 2, 5]);

    test("steps move to the next member and between lists what lies inside", () => {
        expect(cMajorWithG7.step(60, 1)).toBe(62);
        expect(cMajorWithG7.step(61, 1)).toBe(62);
        expect(cMajorWithG7.step(60, -1)).toBe(59);
        expect(cMajorWithG7.between(60, 67)).toEqual([62, 64, 65]);
        expect(cMajorWithG7.between(67, 60)).toEqual([65, 64, 62]);
        expect(cMajorWithG7.nearest(61)).toBe(60);
        expect(cMajorWithG7.nearest(61, 62, 80)).toBe(62);
    });

    test("a borrowed chord's tones join the space", () => {
        const withEb = new PitchSpace([0, 2, 4, 5, 7, 9, 11, 3]);
        expect(withEb.has(63)).toBe(true);
        expect(withEb.between(62, 64)).toEqual([63]);
    });
});

describe("arc and motif", () => {
    test("the arc rises to a climax about two thirds through and settles", () => {
        const heights = [0, 0.3, 0.62, 0.8, 1].map((t) => arcTarget(t, 0, 100));
        expect(heights[2]).toBe(100);
        expect(heights[0]).toBeCloseTo(25);
        expect(heights[4]).toBeCloseTo(25);
        expect(heights[1]).toBeGreaterThan(heights[0]);
        expect(heights[3]).toBeLessThan(heights[2]);
    });

    test("full repeatability repeats the motif's rhythm in every bar, with no cadence", () => {
        const plans = planBars(fourFour, 8, { speed: 6, syncopation: 4, complexity: 5, repeatability: 10 }, new Rng(3));
        expect(plans[0].kind).toBe("original");
        for (const plan of plans.slice(1, 4)) {
            expect(plan.kind).toBe("repeat");
            expect(plan.shapeFrom).toBe(0);
        }
        for (const [bar, plan] of plans.slice(4).entries()) {
            expect(plan.kind).toBe("restate");
            expect(plan.shapeFrom).toBe(bar);
        }
        for (const plan of plans) {
            expect(plan.onsets).toEqual(plans[0].onsets);
            expect(plan.closes).toBe(false);
        }
    });

    test("a block of four bars or less is one phrase with no cadence", () => {
        for (let seed = 1; seed <= 10; seed++) {
            const plans = planBars(fourFour, 4, { speed: 6, syncopation: 4, complexity: 6, repeatability: 3 }, new Rng(seed));
            expect(plans.every((plan) => plan.phrase === 0 && !plan.closes)).toBe(true);
        }
    });

    test("a long block is planned in four-bar phrases that close on a long note on beat three", () => {
        for (let seed = 1; seed <= 10; seed++) {
            const plans = planBars(fourFour, 16, { speed: 6, syncopation: 4, complexity: 6, repeatability: 6 }, new Rng(seed));
            expect(plans.map((plan) => plan.phrase)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
            for (let phrase = 0; phrase < 4; phrase++) {
                const closing = plans[phrase * 4 + 3];
                expect(closing.closes).toBe(true);
                expect(closing.onsets[closing.onsets.length - 1]).toBe(fourFour.stepsPerBar / 2);
                expect(plans.slice(phrase * 4, phrase * 4 + 3).every((plan) => !plan.closes)).toBe(true);
            }
        }
    });

    test("a line following another's phrases keeps the whole ones, makes cut ones its own, and phrases the rest", () => {
        const guide = (start: number, length: number, letter: string, prime = false) => ({ start, length, letter, prime, cadence: true });
        expect(followPhrases(12, [guide(-2, 4, "a"), guide(2, 4, "b"), guide(6, 4, "a", true), guide(10, 4, "b")])).toEqual([
            { start: 0, length: 2, letter: "cut:0", prime: false, cadence: true },
            { start: 2, length: 4, letter: "b", prime: false, cadence: true },
            { start: 6, length: 4, letter: "a", prime: true, cadence: true },
            { start: 10, length: 2, letter: "cut:10", prime: false, cadence: false },
        ]);
        expect(followPhrases(12, [guide(0, 4, "a")]).map((slot) => [slot.start, slot.length, slot.letter]))
            .toEqual([[0, 4, "a"], [4, 4, "own:4"], [8, 4, "own:8"]]);
    });

    test("phrases take a form: some restate earlier ones, and new ones bring their own rhythm", () => {
        let restated = 0;
        let contrasting = 0;
        for (let seed = 1; seed <= 20; seed++) {
            const plans = planBars(fourFour, 16, { speed: 5, syncopation: 3, complexity: 5, repeatability: 6 }, new Rng(seed));
            const openings = [0, 4, 8, 12].map((bar) => plans[bar]);
            if (openings.some((plan) => plan.kind === "restate")) {
                restated++;
            }
            if (openings.some((plan) => plan.kind === "original" && plan.onsets.join() !== plans[0].onsets.join())) {
                contrasting++;
            }
        }
        expect(restated).toBeGreaterThanOrEqual(10);
        expect(contrasting).toBeGreaterThanOrEqual(10);
    });

    test("low repeatability varies bars and uses a two-bar motif", () => {
        const plans = planBars(fourFour, 8, { speed: 6, syncopation: 4, complexity: 6, repeatability: 1 }, new Rng(3));
        expect(plans[1].kind).toBe("original");
        expect(plans.slice(2).some((plan) => plan.kind !== "repeat")).toBe(true);
        for (const plan of plans) {
            expect(plan.onsets[0]).toBe(0);
        }
    });
});

describe("phrases from the progression", () => {
    const chord = (tonicNote: string, chordType: string, duration: string[]): ChordModel =>
        ({ tonicNote, chordType, duration: duration as ChordModel["duration"], rootNote: "" });
    // Eight chords over six bars: two of them share a bar twice.
    const sixBars = progression("p-six", "C", "major", [chord("C", "M", ["1"]), chord("A", "m", ["1"]), chord("F", "M", ["2"]),
        chord("G", "M", ["2"]), chord("E", "m", ["1"]), chord("A", "m", ["1"]), chord("D", "m", ["2"]), chord("G", "M", ["2"])]);
    const bars = (count: number, id: string) => progression(id, "C", "major", Array.from({ length: count }, () => chord("C", "M", ["1"])));

    function sectionOf(progressions: ReturnType<typeof progression>[], order: string[]) {
        const model = soloComposition([]);
        model.chordProgressions.push(...progressions);
        model.songBlocks[0].progressionIds = order;
        return model;
    }
    function timelineOf(model: ReturnType<typeof sectionOf>): Timeline {
        return Timeline.forSection(model.songBlocks[0], new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p])),
            model.songFramework.songFrameworkMetadata);
    }
    const layout = (spans: ReturnType<typeof progressionSpans>) => spans.map((span) => [span.start, span.length, span.key]);

    test("a phrase for each time a progression plays, whatever its length", () => {
        const timeline = timelineOf(sectionOf([sixBars], ["p-six", "p-six"]));
        expect(layout(progressionSpans(timeline, 0, 12))).toEqual([[0, 6, "whole"], [6, 6, "whole"]]);
    });

    test("a block starting inside a pass gets a short phrase of its own, and a lone bar leads into the next", () => {
        const timeline = timelineOf(sectionOf([sixBars], ["p-six", "p-six"]));
        expect(layout(progressionSpans(timeline, 2, 10))).toEqual([[0, 4, "cut:0"], [4, 6, "whole"]]);
        expect(layout(progressionSpans(timeline, 5, 7))).toEqual([[0, 7, "cut:0"]]);
        expect(layout(progressionSpans(timeline, 0, 8))).toEqual([[0, 6, "whole"], [6, 2, "whole"]]);
    });

    test("short progressions are taken together to four bars; long ones are cut at even bar lines", () => {
        expect(layout(progressionSpans(timelineOf(sectionOf([bars(2, "two")], ["two", "two", "two", "two"])), 0, 8)))
            .toEqual([[0, 4, "whole"], [4, 4, "whole"]]);
        expect(layout(progressionSpans(timelineOf(sectionOf([bars(1, "one")], Array(8).fill("one"))), 0, 8)))
            .toEqual([[0, 4, "whole"], [4, 4, "whole"]]);
        expect(layout(progressionSpans(timelineOf(sectionOf([bars(12, "blues")], ["blues"])), 0, 12)))
            .toEqual([[0, 4, "whole"], [4, 4, "whole"], [8, 4, "whole"]]);
        expect(layout(progressionSpans(timelineOf(sectionOf([bars(10, "ten")], ["ten"])), 0, 10)))
            .toEqual([[0, 5, "whole"], [5, 5, "whole"]]);
    });

    test("a progression that ends inside a bar leaves no bar lines to follow, so the section goes in fours", () => {
        const offBar = progression("p-off", "C", "major", [chord("C", "M", ["1"]), chord("G", "M", ["2"])]);
        // One and a half bars, then six: seven and a half, held to eight.
        const timeline = timelineOf(sectionOf([offBar, sixBars], ["p-off", "p-six"]));
        expect(timeline.phrases).toMatchObject([{ startBar: 0, length: 4 }, { startBar: 4, length: 4 }]);
        expect(layout(progressionSpans(timeline, 2, 6))).toEqual([[0, 2, "cut:0"], [2, 4, "whole"]]);
    });

    test("over a one-bar vamp the drums and the melody agree: both phrase in fours", () => {
        const bar = 4 * PPQ;
        for (let seed = 1; seed <= 6; seed++) {
            const model = sectionOf([bars(1, "vamp")], Array(8).fill("vamp"));
            // A chorus crashes where every phrase starts.
            model.songBlocks[0].sectionType = SectionType.CHORUS;
            model.songBlocks[0].instrumentTracks = {
                [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, seed, "m")],
                [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 64, seed, "g", { fills: "phrase", humanize: "off" })],
            };
            const crashBars = new Set(events(model, "g").filter((n) => n.pitch === CRASH && n.tick % bar === 0).map((n) => n.tick / bar));
            expect(Array.from(crashBars).sort()).toEqual([0, 4]);

            const notes = events(model, "m");
            const closing = [3, 7].map((index) => notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar).pop()!);
            expect(closing.map((n) => n.tick % bar)).toEqual([2 * PPQ, 2 * PPQ]);
        }
    });

    test("over a six-bar progression played twice, a melody closes at bars six and twelve, not every four", () => {
        const bar = 4 * PPQ;
        let atProgressionEnds = 0;
        let elsewhere = 0;
        for (let seed = 1; seed <= 8; seed++) {
            const model = sectionOf([sixBars], ["p-six", "p-six"]);
            model.songBlocks[0].instrumentTracks = { [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 96, seed, "m")] };
            const notes = events(model, "m");
            // A cadence: the bar's last note starts on beat three and holds to the end of the bar.
            const closes = (index: number) => {
                const inBar = notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar);
                const last = inBar[inBar.length - 1];
                return last !== undefined && last.tick === index * bar + 2 * PPQ && last.tick + last.durationTicks >= (index + 1) * bar - PPQ;
            };
            atProgressionEnds += [5, 11].filter(closes).length;
            elsewhere += [3, 7].filter(closes).length;
        }
        expect(atProgressionEnds).toBe(16);
        expect(elsewhere).toBeLessThanOrEqual(2);
    });
});

describe("the section's form", () => {
    const bar = 4 * PPQ;

    // Sixteen bars of the verse progression, four phrases, under a section id that seeds its form.
    function section(id: string, melodySeed = 3, settings: { form?: string; formSeed?: number } = {}) {
        const model = soloComposition([
            { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 128, melodySeed, "m") },
            { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 128, 3, "c") },
            { instrumentId: "arp", intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ARPEGGIO, 0, 128, 3, "a") },
        ]);
        model.instruments = model.instruments.concat({ ...model.instruments[0], instrumentId: "arp", instrumentShortName: "Arp" });
        model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
        model.songBlocks[0].songBlockId = id;
        model.songFramework.songBlockIds = [id];
        Object.assign(model.songBlocks[0], settings);
        const timeline = Timeline.forSection(model.songBlocks[0], new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p])),
            model.songFramework.songFrameworkMetadata);
        const results = buildScore(model).sections[0].intents;
        return { timeline, notesOf: (id: string) => results.find((r) => r.intentId === id)!.events };
    }
    // Which phrases play the same material, as a pattern like "ABAC": a phrase's first three bars, since A' ends differently.
    function pattern(notes: NoteEvent[], withPitch: boolean): string {
        const seen = new Map<string, string>();
        return [0, 1, 2, 3].map((phrase) => {
            const key = [0, 1, 2].map((k) => {
                const index = phrase * 4 + k;
                return notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar)
                    .map((n) => `${n.tick - index * bar}${withPitch ? `:${n.pitch}` : ""}`).join();
            }).join("/");
            if (!seen.has(key)) {
                seen.set(key, "ABCD"[seen.size]);
            }
            return seen.get(key);
        }).join("");
    }
    const formOf = (timeline: Timeline) => {
        const seen = new Map<string, string>();
        return timeline.phrases.map((phrase) => {
            if (!seen.has(phrase.letter)) {
                seen.set(phrase.letter, "ABCD"[seen.size]);
            }
            return seen.get(phrase.letter);
        }).join("");
    };

    test("the melody, the chords and the arpeggio all play the section's form", () => {
        const forms = new Set<string>();
        for (const id of ["verse", "chorus-1", "bridge", "sec-42", "outro", "pre-chorus"]) {
            const { timeline, notesOf } = section(id);
            const form = formOf(timeline);
            forms.add(form);
            expect(pattern(notesOf("m"), false)).toBe(form);
            expect(pattern(notesOf("c"), false)).toBe(form);
            expect(pattern(notesOf("a"), true)).toBe(form);
        }
        // Sections differ in their forms; not every one is the same.
        expect(forms.size).toBeGreaterThan(1);
    });

    test("the section decides the form, not the melody's seed", () => {
        const forms = new Set([1, 2, 3, 4, 5].map((seed) => pattern(section("verse", seed).notesOf("m"), false)));
        expect(forms.size).toBe(1);
    });

    test("a form set on the section is the one every part plays", () => {
        for (const form of ["AABA", "ABAB", "ABCD", "AAAA"]) {
            const { timeline, notesOf } = section("verse", 3, { form });
            expect(formOf(timeline)).toBe(form.replace(/'/g, ""));
            expect(pattern(notesOf("m"), false)).toBe(form);
            expect(pattern(notesOf("c"), false)).toBe(form);
        }
        const primed = section("verse", 3, { form: "AA'BA'" }).timeline.phrases;
        expect(primed.map((phrase) => [phrase.letter, phrase.prime])).toEqual([["0", false], ["0", true], ["1", false], ["0", true]]);
    });

    test("a set form is laid over the phrases in order and starts again after four", () => {
        const timelineOf = (passes: number, form: string) => {
            const model = soloComposition([]);
            model.songBlocks[0].progressionIds = Array(passes).fill(model.chordProgressions[0].chordProgressionId);
            model.songBlocks[0].form = form;
            return Timeline.forSection(model.songBlocks[0], new Map(model.chordProgressions.map((p) => [p.chordProgressionId, p])),
                model.songFramework.songFrameworkMetadata);
        };
        expect(timelineOf(2, "AABA").phrases.map((phrase) => phrase.letter)).toEqual(["0", "0"]);
        const six = timelineOf(6, "AABA").phrases;
        expect(six.map((phrase) => phrase.letter)).toEqual(["0", "0", "1", "0", "0", "0"]);
        // The second time round, the opening A restates with a new ending.
        expect(six[4].prime).toBe(true);
    });

    test("a form seed draws another Auto form, and the same seed draws the same one", () => {
        const auto = (formSeed?: number) => formOf(section("verse", 3, formSeed === undefined ? {} : { formSeed }).timeline);
        const draws = new Set([undefined, 1, 2, 3, 4, 5, 6, 7].map(auto));
        expect(draws.size).toBeGreaterThan(1);
        expect(auto(4)).toBe(auto(4));
    });

    test("an unknown form or a bad form seed is refused", () => {
        const model = soloComposition([]);
        model.songBlocks[0].form = "AXBA";
        expect(() => buildScore(model)).toThrow(EngineInputError);
        delete model.songBlocks[0].form;
        model.songBlocks[0].formSeed = -1;
        expect(() => buildScore(model)).toThrow(EngineInputError);
    });

    test("a B phrase starts each chord's arpeggio a tone along from where A starts it", () => {
        const { timeline, notesOf } = section("verse");
        const notes = notesOf("a");
        const first = (phrase: number) => notes.find((n) => n.tick === timeline.phrases[phrase].startBar * bar)!.pitch;
        const [a, b] = [0, 1].map((phrase) => Number(timeline.phrases[phrase].letter));
        expect(b).not.toBe(a);
        expect(first(1)).not.toBe(first(0));
    });
});

describe("melody", () => {
    test("every note is in the band, and the notes on beats and chord changes are chord tones", () => {
        const notes = events(soloComposition([lead({})]), "m");
        expect(notes.length).toBeGreaterThan(8);
        const low = Note.midi("E3")!;
        const high = Note.midi("E6")!;
        for (const note of notes) {
            expect(note.pitch).toBeGreaterThanOrEqual(low);
            expect(note.pitch).toBeLessThanOrEqual(high);
            if (note.tick % PPQ === 0) {
                const chord = Math.floor(note.tick / (4 * PPQ));
                expect(chordTones[chord]).toContain(note.pitch % 12);
            }
        }
    });

    test("low complexity moves in steps and repeats; high complexity leaps more", () => {
        const meanInterval = (notes: NoteEvent[]) => {
            let total = 0;
            for (let i = 1; i < notes.length; i++) {
                total += Math.abs(notes[i].pitch - notes[i - 1].pitch);
            }
            return total / (notes.length - 1);
        };
        let simple = 0;
        let busy = 0;
        for (let seed = 1; seed <= 8; seed++) {
            simple += meanInterval(events(soloComposition([lead({ complexity: 1, speed: 7 }, seed)]), "m"));
            busy += meanInterval(events(soloComposition([lead({ complexity: 10, speed: 7 }, seed)]), "m"));
        }
        expect(simple).toBeLessThan(busy);
        expect(simple / 8).toBeLessThan(3.5);
    });

    test("speed adds notes and range widens the line", () => {
        expect(events(soloComposition([lead({ speed: 2 })]), "m").length)
            .toBeLessThan(events(soloComposition([lead({ speed: 9 })]), "m").length);
        const spread = (notes: NoteEvent[]) => Math.max(...notes.map((n) => n.pitch)) - Math.min(...notes.map((n) => n.pitch));
        let narrow = 0;
        let wide = 0;
        for (let seed = 1; seed <= 6; seed++) {
            narrow += spread(events(soloComposition([lead({ range: 1 }, seed)]), "m"));
            wide += spread(events(soloComposition([lead({ range: 10 }, seed)]), "m"));
        }
        expect(narrow).toBeLessThan(wide);
    });

    test("a repeated bar keeps the motif's rhythm", () => {
        const notes = events(soloComposition([lead({ repeatability: 10, speed: 6 })]), "m");
        const bar = (index: number) => notes.filter((n) => n.tick >= index * 4 * PPQ && n.tick < (index + 1) * 4 * PPQ)
            .map((n) => n.tick % (4 * PPQ));
        expect(bar(1)).toEqual(bar(0));
        expect(bar(2)).toEqual(bar(0));
    });

    test("a long melody does not loop one bar: few repeats in a row, several rhythms, and phrases land", () => {
        const bar = 4 * PPQ;
        let rhythms = 0;
        let landings = 0;
        let landedWell = 0;
        for (let seed = 1; seed <= 8; seed++) {
            const model = soloComposition([{ instrumentId: LEAD_ID,
                intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 128, seed, "m", {}) }]);
            model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
            const notes = events(model, "m");
            const bars = Array.from({ length: 16 }, (_, index) => {
                const inBar = notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar);
                return { inBar, key: inBar.map((n) => n.tick - index * bar).join() + "|" + inBar.slice(1).map((n, i) => n.pitch - inBar[i].pitch).join() };
            });

            let run = 1;
            for (let index = 1; index < 16; index++) {
                run = bars[index].key === bars[index - 1].key ? run + 1 : 1;
                expect(run).toBeLessThanOrEqual(3);
            }
            rhythms += new Set(bars.map((b) => b.key.split("|")[0])).size;

            // Each phrase closes in a bar of G, the last chord of the verse's loop: it should land on G or B.
            for (const index of [3, 7, 11, 15]) {
                const last = bars[index].inBar[bars[index].inBar.length - 1];
                landings++;
                if ([7, 11].includes(last.pitch % 12)) {
                    landedWell++;
                }
            }
        }
        expect(rhythms / 8).toBeGreaterThanOrEqual(4);
        expect(landedWell / landings).toBeGreaterThanOrEqual(0.9);
    });

    test("the climax comes in the second half of the block", () => {
        let inSecondHalf = 0;
        for (let seed = 1; seed <= 10; seed++) {
            const notes = events(soloComposition([lead({ complexity: 2, range: 8 }, seed)]), "m");
            const top = notes.reduce((best, note) => (note.pitch > best.pitch ? note : best), notes[0]);
            if (top.tick >= 6 * PPQ && top.tick < 14 * PPQ) {
                inSecondHalf++;
            }
        }
        expect(inSecondHalf).toBeGreaterThanOrEqual(7);
    });

    test("two lines on instruments with the same range sit apart", () => {
        const second = { ...soloComposition([]).instruments[1], instrumentId: "lead2", instrumentShortName: "Lead 2" };
        const model = soloComposition([lead({}, 5, "a"), { instrumentId: "lead2", intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, 6, "b") }]);
        model.instruments = model.instruments.concat(second);
        const score = buildScore(model);
        const mean = (id: string) => {
            const notes = score.sections[0].intents.find((r) => r.intentId === id)!.events;
            return notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length;
        };
        expect(Math.abs(mean("a") - mean("b"))).toBeGreaterThanOrEqual(4);
        expect(second.instrumentType).toBe(InstrumentType.INSTRUMENT);
    });
});

describe("arpeggio and pedal tone", () => {
    const arp = (options: Record<string, number | string>, id = "a") =>
        ({ instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.ARPEGGIO, 0, 32, 4, id, options) });
    const pedal = (options: Record<string, number | string>, id = "p") =>
        ({ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.PEDAL_TONE, 0, 32, 4, id, options) });

    test("an arpeggio runs the chord tones evenly, up, and restarts at each chord", () => {
        const notes = events(soloComposition([arp({ pulse: "eighths", direction: "up" })]), "a");
        expect(notes.length).toBe(32);
        for (let i = 1; i < notes.length; i++) {
            expect(notes[i].tick - notes[i - 1].tick).toBe(PPQ / 2);
        }
        for (const note of notes) {
            expect(chordTones[Math.floor(note.tick / (4 * PPQ))]).toContain(note.pitch % 12);
        }
        expect(notes[1].pitch).toBeGreaterThan(notes[0].pitch);
        expect(notes[2].pitch).toBeGreaterThan(notes[1].pitch);
        expect(notes[8].pitch % 12).toBe(9); // Am starts on its root
    });

    test("triplets fall on thirds of a beat, down runs down, and the rhythm variant works too", () => {
        const triplets = events(soloComposition([arp({ pulse: "triplets" })]), "a");
        expect(triplets[1].tick).toBe(160);
        const down = events(soloComposition([arp({ direction: "down" })]), "a");
        expect(down[1].pitch).toBeLessThan(down[0].pitch);
        const rhythm = events(soloComposition([{ instrumentId: PIANO_ID,
            intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ARPEGGIO, 0, 32, 4, "r", { octaves: "2", pulse: "sixteenths" }) }]), "r");
        expect(rhythm.length).toBe(64);
        expect(Math.max(...rhythm.map((n) => n.pitch)) - Math.min(...rhythm.map((n) => n.pitch))).toBeGreaterThan(12);
    });

    test("a pedal holds one pitch class, follows roots when asked, and alternates octaves", () => {
        const tonic = events(soloComposition([pedal({ source: "tonic", pulse: "eighths" })]), "p");
        expect(new Set(tonic.map((n) => n.pitch % 12))).toEqual(new Set([0]));
        expect(new Set(tonic.map((n) => n.pitch)).size).toBe(1);
        expect(tonic.length).toBe(32);

        const roots = events(soloComposition([pedal({ source: "root", pulse: "held" })]), "p");
        expect(roots.map((n) => n.pitch % 12)).toEqual([0, 9, 5, 7]);

        const alternating = events(soloComposition([pedal({ octave: "alternating", pulse: "quarters" })]), "p");
        expect(alternating[1].pitch - alternating[0].pitch).toBe(12);
        expect(alternating[2].pitch).toBe(alternating[0].pitch);
    });
});
