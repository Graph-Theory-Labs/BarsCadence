'use strict';

import { DRUM_PATTERN_OPTIONS, DrumKitComponent, DrumKitTechnique, MelodyTechnique, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { Note } from "@tonaljs/tonal";
import { buildScore } from "../Engine";
import { PPQ } from "../time/Ticks";
import { DRUMS_ID, intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";
import { NoteEvent } from "../score/Score";
import { DRUM_PATTERNS, meterOf, patternsFor } from "../rhythm/drumPatterns";

const GENRES = Array.from(new Set(DRUM_PATTERNS.map((pattern) => pattern.genre)));

function events(model: ReturnType<typeof soloComposition>, intentId: string): NoteEvent[] {
    return buildScore(model).sections[0].intents.find((result) => result.intentId === intentId)!.events;
}

const groove = (options: Record<string, number | string>, id = "g") =>
    ({ instrumentId: DRUMS_ID, intent: intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 32, 7, id, options) });
const bass = (options: Record<string, number | string>, id = "b") =>
    ({ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.BASS_LINE, 0, 32, 8, id, options) });
const chordsIntent = (options: Record<string, number | string>, id = "c") =>
    ({ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 32, 9, id, options) });

describe("groove", () => {
    test("the tumbao plays its backbeat on the rim and house lifts on an open hat", () => {
        const latin = events(soloComposition([groove({ genre: "latin", intensity: 3, humanize: "off" })]), "g");
        expect(latin.some((hit) => hit.pitch === DrumKitComponent.RIM)).toBe(true);
        const house = events(soloComposition([groove({ genre: "electronic", intensity: 3, humanize: "off" })]), "g");
        expect(house.some((hit) => hit.pitch === DrumKitComponent.OPEN_HI_HAT)).toBe(true);
    });

    test("a named pattern is used as asked", () => {
        const hits = events(soloComposition([groove({ genre: "jazz", intensity: 5, pattern: "jazz bossa", fills: "none", humanize: "off" })]), "g");
        expect(hits.some((hit) => hit.pitch === DrumKitComponent.RIM)).toBe(true);
        expect(hits.some((hit) => hit.pitch === DrumKitComponent.SNARE)).toBe(false);
        expect(hits.some((hit) => hit.pitch === DrumKitComponent.RIDE)).toBe(false);
    });

    test("the schema's pattern list and the library agree, meter by meter", () => {
        const listed = DRUM_PATTERN_OPTIONS.filter((option) => option.value !== "auto")
            .map((option) => `${option.value} in ${option.meter}`).sort();
        const library = DRUM_PATTERNS.map((pattern) => `${pattern.name} in ${meterOf(pattern)}`).sort();
        expect(listed).toEqual(library);
    });

    test("every genre has a pattern that fits every intensity", () => {
        for (const genre of GENRES) {
            for (let intensity = 1; intensity <= 10; intensity++) {
                const fitting = patternsFor(genre, intensity).filter((pattern) =>
                    pattern.genre === genre && intensity >= pattern.intensity[0] && intensity <= pattern.intensity[1]);
                expect({ genre, intensity, fitting: fitting.length > 0 }).toEqual({ genre, intensity, fitting: true });
            }
        }
    });

    test("no pattern hits the closed and open hat on the same step", () => {
        for (const genre of GENRES) {
            for (const intensity of [1, 3, 5, 7, 9]) {
                const hits = events(soloComposition([groove({ genre, intensity, humanize: "off" })]), "g");
                const openTicks = new Set(hits.filter((hit) => hit.pitch === DrumKitComponent.OPEN_HI_HAT).map((hit) => hit.tick));
                const clash = hits.filter((hit) => hit.pitch === DrumKitComponent.HI_HAT && openTicks.has(hit.tick));
                expect(clash).toEqual([]);
            }
        }
    });

    test("a rock groove has the kick on every bar line and a crash on the section's first downbeat", () => {
        const hits = events(soloComposition([groove({ genre: "rock", humanize: "off" })]), "g");
        for (let bar = 0; bar < 4; bar++) {
            expect(hits.some((hit) => hit.tick === bar * 4 * PPQ && hit.pitch === DrumKitComponent.KICK)).toBe(true);
        }
        expect(hits.filter((hit) => hit.pitch === DrumKitComponent.CYMBAL_1).map((hit) => hit.tick)).toEqual([0]);
        expect(hits.some((hit) => hit.pitch === DrumKitComponent.SNARE)).toBe(true);
        expect(hits.some((hit) => hit.pitch === DrumKitComponent.HI_HAT)).toBe(true);
    });

    test("a fill arrives in the last bar at a section end, and not when fills are off", () => {
        const withFill = events(soloComposition([groove({ genre: "rock", intensity: 9, fills: "section", humanize: "off" })]), "g");
        const without = events(soloComposition([groove({ genre: "rock", intensity: 9, fills: "none", humanize: "off" })]), "g");
        const lastBar = (hits: NoteEvent[]) => hits.filter((hit) => hit.tick >= 12 * PPQ);
        expect(lastBar(withFill)).not.toEqual(lastBar(without));
        expect(lastBar(withFill).some((hit) => hit.pitch === DrumKitComponent.SNARE && hit.tick % PPQ !== 0)).toBe(true);
        expect(without.some((hit) => [DrumKitComponent.RACK_TOM_1, DrumKitComponent.FLOOR_TOM_1].includes(hit.pitch))).toBe(false);
        // Bars before the fill are the same either way.
        const early = (hits: NoteEvent[]) => hits.filter((hit) => hit.tick < 8 * PPQ);
        expect(early(withFill)).toEqual(early(without));
    });

    test("phrase fills mark every phrase end at any complexity, lightest on plain settings", () => {
        const bar = 4 * PPQ;
        // Sixteen bars: the four-bar verse progression four times, so a phrase ends every four bars.
        const sixteen = (options: Record<string, number | string>, seed = 7) => {
            const model = soloComposition([{ instrumentId: DRUMS_ID,
                intent: intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 128, seed, "g", { genre: "rock", humanize: "off", ...options }) }]);
            model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
            return events(model, "g");
        };
        const inBar = (hits: NoteEvent[], index: number) => hits.filter((hit) => hit.tick >= index * bar && hit.tick < (index + 1) * bar)
            .map((hit) => `${hit.tick - index * bar}:${hit.pitch}`).join();
        const fillLength = (hits: NoteEvent[], plain: NoteEvent[], index: number) => {
            const differing = hits.filter((hit) => hit.tick >= index * bar && hit.tick < (index + 1) * bar
                && !plain.some((other) => other.tick === hit.tick && other.pitch === hit.pitch));
            return differing.length === 0 ? 0 : (index + 1) * bar - Math.min(...differing.map((hit) => hit.tick));
        };
        for (const complexity of [2, 4, 7]) {
            const phrase = sixteen({ fills: "phrase", complexity, intensity: 9 });
            const none = sixteen({ fills: "none", complexity, intensity: 9 });
            for (const index of [3, 7, 11, 15]) {
                expect(inBar(phrase, index)).not.toEqual(inBar(none, index));
            }
            for (const index of [1, 2, 5, 6]) {
                expect(inBar(phrase, index)).toEqual(inBar(none, index));
            }
        }
        // Inside the block a plain groove's fill is the lightest there is: a beat, where the intensity allows a whole bar.
        for (let seed = 1; seed <= 6; seed++) {
            const phrase = sixteen({ fills: "phrase", complexity: 4, intensity: 9 }, seed);
            const none = sixteen({ fills: "none", complexity: 4, intensity: 9 }, seed);
            for (const index of [3, 7, 11]) {
                expect(fillLength(phrase, none, index)).toBeLessThanOrEqual(PPQ);
            }
        }
    });

    test("the song's swing moves the offbeat hats late, humanized or not", () => {
        const straight = events(soloComposition([groove({ genre: "rock", humanize: "off" })]), "g");
        const swungModel = soloComposition([groove({ genre: "rock", humanize: "on" })]);
        swungModel.songFramework.songFrameworkMetadata.feel = "swing";
        const swung = events(swungModel, "g");
        const hatTicks = (hits: NoteEvent[]) => hits.filter((hit) => hit.pitch === DrumKitComponent.HI_HAT).map((hit) => hit.tick % PPQ);
        expect(hatTicks(straight)).toContain(240);
        expect(hatTicks(swung).some((tick) => Math.abs(tick - 240) <= 6)).toBe(false);
        expect(hatTicks(swung).some((tick) => Math.abs(tick - 320) <= 6)).toBe(true);
    });

    test("every genre plays, in 4/4 and in 7/8, and intensity makes it louder", () => {
        for (const genre of ["rock", "pop", "funk", "hip-hop", "jazz", "latin", "metal", "electronic"]) {
            expect(events(soloComposition([groove({ genre })]), "g").length).toBeGreaterThan(16);
            expect(events(soloComposition([groove({ genre })], "7/8"), "g").length).toBeGreaterThan(8);
        }
        const mean = (hits: NoteEvent[]) => hits.reduce((sum, hit) => sum + hit.velocity, 0) / hits.length;
        expect(mean(events(soloComposition([groove({ intensity: 9, humanize: "off" })]), "g")))
            .toBeGreaterThan(mean(events(soloComposition([groove({ intensity: 2, humanize: "off" })]), "g")));
    });
});

describe("song feel", () => {
    test("swing moves every part's offbeats together, and a bass locked to the kick stays with it", () => {
        const model = soloComposition([
            groove({ genre: "funk", humanize: "on" }),
            bass({ style: "driving", lockToKick: "on" }),
            chordsIntent({ density: 8, syncopation: 6 }),
        ]);
        model.songFramework.songFrameworkMetadata.feel = "swing";
        const score = buildScore(model);
        const of = (id: string) => score.sections[0].intents.find((r) => r.intentId === id)!.events;
        const offbeatPositions = (notes: NoteEvent[]) => notes.map((n) => n.tick % PPQ).filter((p) => p > 200 && p < 360);
        // Nothing sits on the straight offbeat any more; what was there is at the swung position.
        for (const id of ["g", "b", "c"]) {
            const positions = offbeatPositions(of(id));
            expect(positions.some((p) => Math.abs(p - 240) <= 6)).toBe(false);
        }
        expect(offbeatPositions(of("c")).some((p) => Math.abs(p - 320) <= 6)).toBe(true);
        const kicks = new Set(of("g").filter((n) => n.pitch === DrumKitComponent.KICK).map((n) => n.tick));
        const chordStarts = new Set([0, 4 * PPQ, 8 * PPQ, 12 * PPQ]);
        for (const note of of("b")) {
            const nearKick = [...kicks].some((k) => Math.abs(k - note.tick) <= 6);
            expect(nearKick || chordStarts.has(note.tick)).toBe(true);
        }
    });
});

describe("bass line", () => {
    const low = Note.midi("A1")!;

    test("roots land on every chord change, at the bottom of the instrument", () => {
        const notes = events(soloComposition([bass({ style: "roots", lockToKick: "off" })]), "b");
        const roots = [0, 9, 5, 7]; // C, A, F, G
        [0, 4, 8, 12].forEach((beat, i) => {
            const note = notes.find((event) => event.tick === beat * PPQ);
            expect(note).toBeDefined();
            expect(note!.pitch % 12).toBe(roots[i]);
        });
        for (const note of notes) {
            expect(note.pitch).toBeGreaterThanOrEqual(low);
            expect(note.pitch).toBeLessThanOrEqual(low + 19);
        }
    });

    test("root and fifth alternate, walking hits every beat and approaches the next root", () => {
        const rootFifth = events(soloComposition([bass({ style: "root-fifth", lockToKick: "off", complexity: 1 })]), "b");
        expect(rootFifth.find((event) => event.tick === PPQ)!.pitch % 12).toBe(7);

        const walking = events(soloComposition([bass({ style: "walking", lockToKick: "off", complexity: 1 })]), "b");
        expect(walking.length).toBe(16);
        const beforeAm = walking.find((event) => event.tick === 3 * PPQ)!;
        const distanceToA = Math.min(((beforeAm.pitch % 12) - 9 + 12) % 12, (9 - (beforeAm.pitch % 12) + 12) % 12);
        expect(distanceToA).toBeLessThanOrEqual(1);
    });

    test("with drums present the hits follow the kick", () => {
        const model = soloComposition([groove({ genre: "funk", humanize: "off" }), bass({ style: "driving", lockToKick: "on" })]);
        const score = buildScore(model);
        const kicks = new Set(score.sections[0].intents.find((r) => r.intentId === "g")!.events
            .filter((hit) => hit.pitch === DrumKitComponent.KICK).map((hit) => hit.tick));
        const bassNotes = score.sections[0].intents.find((r) => r.intentId === "b")!.events;
        const chordStarts = new Set([0, 4 * PPQ, 8 * PPQ, 12 * PPQ]);
        for (const note of bassNotes) {
            expect(kicks.has(note.tick) || chordStarts.has(note.tick)).toBe(true);
        }
        expect(bassNotes.length).toBeGreaterThan(4);
    });
});

describe("bass and drums in the section's form", () => {
    const bar = 4 * PPQ;
    // Sixteen bars of the verse progression (C, Am, F, G) set to ABAC: phrases start at bars 0, 4, 8 and 12.
    function band(bassOptions: Record<string, number | string>, form = "ABAC", withDrums = true, drumSeed = 7, genre = "rock") {
        const parts = [{ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.BASS_LINE, 0, 128, 8, "b", bassOptions) }];
        if (withDrums) {
            parts.push({ instrumentId: DRUMS_ID, intent: intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, 128, drumSeed, "g", { genre, humanize: "off" }) });
        }
        const model = soloComposition(parts);
        model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
        model.songBlocks[0].form = form;
        return { bass: events(model, "b"), drums: withDrums ? events(model, "g") : [] };
    }
    const inBar = (notes: NoteEvent[], index: number) => notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar)
        .map((n) => ({ ...n, tick: n.tick - index * bar }));
    const hits = (notes: NoteEvent[], index: number) => inBar(notes, index).map((n) => `${n.tick}:${n.pitch}`).sort().join();

    test("the bass leads into each following phrase's root by a semitone, and walks in by two, whatever the kick does", () => {
        const kits = [1, 2, 3, 4, 5, 6].flatMap((drumSeed) => ["rock", "funk", "latin"].map((genre) => ({ drumSeed, genre })));
        for (const { drumSeed, genre } of kits) for (const style of ["roots", "root-fifth", "walking", "driving"]) {
            const { bass } = band({ style, complexity: 3 }, "ABAC", true, drumSeed, genre);
            for (const index of [3, 7, 11]) {
                const lastBeat = inBar(bass, index).find((n) => n.tick === 3 * PPQ)!;
                const nextRoot = bass.find((n) => n.tick === (index + 1) * bar)!;
                expect(nextRoot.pitch % 12).toBe(0);
                expect(Math.abs(lastBeat.pitch - nextRoot.pitch)).toBe(1);
                if (style === "walking") {
                    const run = inBar(bass, index).find((n) => n.tick === 3 * PPQ - PPQ / 2)!;
                    expect(Math.abs(run.pitch - nextRoot.pitch)).toBe(2);
                    expect(Math.sign(run.pitch - nextRoot.pitch)).toBe(Math.sign(lastBeat.pitch - nextRoot.pitch));
                }
            }
            // The block's last phrase has nothing to lead into: its last beat stays on the G chord.
            expect(inBar(bass, 15).filter((n) => n.tick === 3 * PPQ).every((n) => [7, 11, 2].includes(n.pitch % 12))).toBe(true);
        }
    });

    test("a B phrase plays the bass one style busier", () => {
        const { bass } = band({ style: "roots", lockToKick: "off" }, "ABAC", false);
        const roots = [0, 9, 5, 7];
        // The first half of each bar, before any approach into the next chord.
        const offRoot = (index: number) => inBar(bass, index).filter((n) => n.tick < 2 * PPQ && n.pitch % 12 !== roots[index % 4]).length;
        // A (bars 0 to 2): roots only. B (bars 4 to 6): a fifth on beat 2.
        expect([0, 1, 2].map(offRoot)).toEqual([0, 0, 0]);
        expect([4, 5, 6].map(offRoot).every((count) => count > 0)).toBe(true);
    });

    test("the drums play their second beat in B and C phrases and their first in A", () => {
        const { drums } = band({ style: "roots" });
        expect(hits(drums, 5)).not.toEqual(hits(drums, 1));
        expect(hits(drums, 9)).toEqual(hits(drums, 1));
        expect(hits(drums, 13)).toEqual(hits(drums, 5));
        const same = band({ style: "roots" }, "AAAA").drums;
        expect(hits(same, 5)).toEqual(hits(same, 1));
    });
});

describe("sequence", () => {
    const BAR = 4 * PPQ;
    const roots = [0, 9, 5, 7]; // The fixture's verse: C, Am, F, G, a chord a bar.
    const sequenceIntent = (options: Record<string, number | string>, id = "s") =>
        ({ instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.SEQUENCE, 0, 32, 5, id, options) });

    test("the octaves shape is root, fifth, root, octave, moved onto each chord", () => {
        const notes = events(soloComposition([sequenceIntent({ shape: "octaves", pulse: "sixteenths", rests: 1, octaves: "2" })]), "s");
        for (const bar of [0, 1, 2, 3]) {
            const cell = notes.filter((note) => note.tick >= bar * BAR && note.tick < bar * BAR + PPQ);
            const root = roots[bar];
            expect(cell.map((note) => note.pitch % 12)).toEqual([root, (root + 7) % 12, root, root]);
            // The fourth step is the octave above the first.
            expect(cell[3].pitch).toBe(cell[0].pitch + 12);
        }
    });

    test("the cell runs on through a chord change, where an arpeggio starts again from the root", () => {
        // Triplets put twelve steps in a bar, so a cell of eight is halfway through when the chord changes.
        const options = { pulse: "triplets", rests: 1, octaves: "2" };
        const sequenced = events(soloComposition([sequenceIntent({ ...options, shape: "zigzag" })]), "s");
        const arpeggiated = events(soloComposition([{ instrumentId: PIANO_ID,
            intent: intent(MusicIntent.RHYTHM, RhythmTechnique.ARPEGGIO, 0, 32, 5, "a", { ...options, direction: "up" }) }]), "a");

        for (const bar of [1, 2, 3]) {
            const root = roots[bar];
            expect(arpeggiated.find((note) => note.tick >= bar * BAR)!.pitch % 12).toBe(root);
        }
        const restarts = [1, 2, 3].filter((bar) => sequenced.find((note) => note.tick >= bar * BAR)!.pitch % 12 === roots[bar]);
        expect(restarts.length).toBeLessThan(3);
    });

    test("rests silence the same steps of every cell, never its first", () => {
        const sparse = events(soloComposition([sequenceIntent({ shape: "up", pulse: "sixteenths", rests: 8, octaves: "1" })]), "s");
        const dense = events(soloComposition([sequenceIntent({ shape: "up", pulse: "sixteenths", rests: 1, octaves: "1" }, "d")]), "d");
        expect(sparse.length).toBeLessThan(dense.length);

        const step = PPQ / 4;
        const positions = sparse.map((note) => (note.tick / step) % 4);
        const sounding = new Set(positions);
        expect(sounding.has(0)).toBe(true);
        expect(sounding.size).toBe(2);
        // Whatever sounds in one cell sounds in every cell: four steps a cell, sixteen cells in four bars.
        expect(sparse.length).toBe(sounding.size * 16);
        for (const place of sounding) {
            expect(positions.filter((other) => other === place).length).toBe(16);
        }
    });

    test("a cell's first step is accented", () => {
        const notes = events(soloComposition([sequenceIntent({ shape: "up", pulse: "sixteenths", rests: 1, octaves: "1", dynamics: 5 })]), "s");
        const step = PPQ / 4;
        const opens = notes.filter((note) => (note.tick / step) % 4 === 0);
        const rest = notes.filter((note) => (note.tick / step) % 4 === 1);
        const mean = (list: NoteEvent[]) => list.reduce((sum, note) => sum + note.velocity, 0) / list.length;
        expect(mean(opens)).toBeGreaterThan(mean(rest));
    });
});

describe("stabs", () => {
    const BAR = 4 * PPQ;
    const SECOND = "piano2";
    const stab = (instrumentId: string, options: Record<string, number | string>, id: string) =>
        ({ instrumentId, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.STABS, 0, 32, 5, id, options) });

    /** Two instruments, so a section can have more than one stabs part. */
    function band(parts: ReturnType<typeof stab>[]) {
        const model = soloComposition(parts);
        model.instruments = model.instruments.concat({ ...model.instruments[0], instrumentId: SECOND, instrumentShortName: "Piano 2" });
        return model;
    }
    const ticksOf = (notes: NoteEvent[]) => Array.from(new Set(notes.map((note) => note.tick))).sort((a, b) => a - b);

    test("every stabs part in the section hits the same ticks, whatever its own settings say", () => {
        const model = band([
            stab(PIANO_ID, { density: 4, syncopation: 7, voicing: "chord" }, "a"),
            stab(SECOND, { density: 9, syncopation: 2, voicing: "root" }, "b"),
        ]);
        expect(ticksOf(events(model, "b"))).toEqual(ticksOf(events(model, "a")));
    });

    test("a part set to its own figure keeps out of it", () => {
        const model = band([
            stab(PIANO_ID, { density: 4, syncopation: 7 }, "a"),
            stab(SECOND, { density: 9, syncopation: 2, lock: "off" }, "b"),
        ]);
        expect(ticksOf(events(model, "b"))).not.toEqual(ticksOf(events(model, "a")));
    });

    test("a hit is the chord, its root and octave, or its root alone", () => {
        const model = band([
            stab(PIANO_ID, { voicing: "chord" }, "a"),
            stab(SECOND, { voicing: "root" }, "b"),
        ]);
        const first = (id: string) => { const notes = events(model, id); return notes.filter((note) => note.tick === notes[0].tick); };
        expect(first("a").length).toBeGreaterThanOrEqual(3);
        expect(first("b").length).toBe(1);

        const octaves = events(band([stab(PIANO_ID, { voicing: "octaves" }, "o")]), "o");
        const opening = octaves.filter((note) => note.tick === octaves[0].tick);
        expect(opening.length).toBe(2);
        expect(opening[1].pitch - opening[0].pitch).toBe(12);
        expect(opening[0].pitch % 12).toBe(first("b")[0].pitch % 12);
    });

    test("the hit that closes a phrase rings to the end of its bar", () => {
        // Sixteen bars of the verse progression: phrases close in bars 3, 7, 11 and 15.
        const model = band([stab(PIANO_ID, { density: 5, syncopation: 7, legato: 2 }, "a")]);
        model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
        model.songBlocks[0].instrumentTracks[PIANO_ID] = [intent(MusicIntent.RHYTHM, RhythmTechnique.STABS, 0, 128, 5, "a",
            { density: 5, syncopation: 7, legato: 2 })];
        const notes = events(model, "a");

        const lastIn = (bar: number) => notes.filter((note) => note.tick >= bar * BAR && note.tick < (bar + 1) * BAR).pop();
        for (const bar of [3, 7, 11]) {
            const closing = lastIn(bar)!;
            const plain = lastIn(bar - 1)!;
            if (closing.tick % BAR >= 2 * PPQ) {
                expect(closing.tick + closing.durationTicks).toBe((bar + 1) * BAR);
                expect(closing.durationTicks).toBeGreaterThan(plain.durationTicks);
            }
        }
    });

    test("the figure changes with the section's form", () => {
        const model = band([stab(PIANO_ID, { density: 5, syncopation: 7 }, "a")]);
        model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
        model.songBlocks[0].form = "ABAC";
        model.songBlocks[0].instrumentTracks[PIANO_ID] = [intent(MusicIntent.RHYTHM, RhythmTechnique.STABS, 0, 128, 5, "a",
            { density: 5, syncopation: 7 })];
        const inBar = (bar: number) => ticksOf(events(model, "a").filter((note) => note.tick >= bar * BAR && note.tick < (bar + 1) * BAR))
            .map((tick) => tick % BAR).join();
        // Bars 0 and 8 are A phrases; bars 4 and 12 are B and C.
        expect(inBar(8)).toBe(inBar(0));
        expect(inBar(4)).not.toBe(inBar(0));
    });
});

describe("octave doubling", () => {
    const melodyIntent = (options: Record<string, number | string>, id = "m") =>
        ({ instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 32, 6, id, options) });

    test("every note is doubled an octave away, a little softer, and the line itself is unchanged", () => {
        const single = events(soloComposition([melodyIntent({})]), "m");
        const up = events(soloComposition([melodyIntent({ double: "up" })]), "m");
        const both = events(soloComposition([melodyIntent({ double: "both" })]), "m");

        const lead = { low: Note.midi("E3")!, high: Note.midi("E6")! };
        const fits = (notes: NoteEvent[], shift: number) => notes.filter((note) => note.pitch + shift >= lead.low && note.pitch + shift <= lead.high).length;
        expect(up.length).toBe(single.length + fits(single, 12));
        expect(both.length).toBe(single.length + fits(single, 12) + fits(single, -12));

        // The original notes are still there, untouched, and each doubling is softer than what it doubles.
        for (const note of single) {
            expect(up).toContainEqual(note);
            const octave = up.find((other) => other.tick === note.tick && other.pitch === note.pitch + 12);
            if (octave) {
                expect(octave.velocity).toBeLessThan(note.velocity);
            }
        }
        expect(up.every((note) => note.pitch >= lead.low && note.pitch <= lead.high)).toBe(true);
    });

    test("it is off unless asked for", () => {
        const single = events(soloComposition([melodyIntent({})]), "m");
        expect(events(soloComposition([melodyIntent({ double: "off" })]), "m")).toEqual(single);
    });
});

describe("chords", () => {
    test("density adds hits, every chord change is sounded, and register moves the voicing", () => {
        const sparse = events(soloComposition([chordsIntent({ density: 1 })]), "c");
        const dense = events(soloComposition([chordsIntent({ density: 9 })]), "c");
        const onsets = (notes: NoteEvent[]) => new Set(notes.map((note) => note.tick));
        expect(onsets(sparse).size).toBeLessThan(onsets(dense).size);
        for (const tick of [0, 4 * PPQ, 8 * PPQ, 12 * PPQ]) {
            expect(onsets(sparse).has(tick)).toBe(true);
        }

        const mean = (notes: NoteEvent[]) => notes.reduce((sum, note) => sum + note.pitch, 0) / notes.length;
        expect(mean(events(soloComposition([chordsIntent({ register: "low" })]), "c")))
            .toBeLessThan(mean(events(soloComposition([chordsIntent({ register: "high" })]), "c")));
    });

    describe("at the end of a phrase", () => {
        const bar = 4 * PPQ;
        const eighth = PPQ / 2;
        // Sixteen bars of the four-bar verse progression: phrases close in bars 3, 7, 11 and 15.
        const sixteen = (technique: string, options: Record<string, number | string>, seed = 9) => {
            const model = soloComposition([{ instrumentId: PIANO_ID,
                intent: intent(MusicIntent.RHYTHM, technique, 0, 128, seed, "c", options) }]);
            model.songBlocks[0].progressionIds = Array(4).fill(model.chordProgressions[0].chordProgressionId);
            return events(model, "c");
        };
        const onsetsIn = (notes: NoteEvent[], index: number) =>
            Array.from(new Set(notes.filter((n) => n.tick >= index * bar && n.tick < (index + 1) * bar).map((n) => n.tick - index * bar)));

        test("chords play to beat three and hold, where other bars go on", () => {
            for (let seed = 1; seed <= 6; seed++) {
                const notes = sixteen(RhythmTechnique.CHORDS, { density: 7 }, seed);
                for (const index of [3, 7, 11, 15]) {
                    const onsets = onsetsIn(notes, index);
                    expect(Math.max(...onsets)).toBe(2 * PPQ);
                    const held = notes.filter((n) => n.tick === index * bar + 2 * PPQ);
                    expect(Math.min(...held.map((n) => n.durationTicks))).toBeGreaterThanOrEqual(PPQ);
                }
                expect(Math.max(...onsetsIn(notes, 2))).toBeGreaterThan(2 * PPQ);
            }
        });

        test("syncopated chords push the next phrase's chord an eighth early, tied over the bar line", () => {
            const notes = sixteen(RhythmTechnique.CHORDS, { density: 7, syncopation: 7 });
            const cMajor = [0, 4, 7];
            for (const index of [3, 7, 11]) {
                const pushed = notes.filter((n) => n.tick === (index + 1) * bar - eighth);
                expect(pushed.map((n) => n.pitch % 12).sort((a, b) => a - b)).toEqual(cMajor);
                expect(Math.min(...pushed.map((n) => n.durationTicks))).toBeGreaterThan(eighth);
                expect(onsetsIn(notes, index + 1)).not.toContain(0);
            }
            // The block's last phrase has nothing to push into, so it holds.
            expect(Math.max(...onsetsIn(notes, 15))).toBe(2 * PPQ);
        });

        test("a chord arpeggio runs to beat three and holds", () => {
            const notes = sixteen(RhythmTechnique.ARPEGGIO, {});
            for (const index of [3, 7, 11, 15]) {
                expect(onsetsIn(notes, index)).toEqual([0, 1, 2, 3, 4].map((k) => k * eighth));
            }
            expect(onsetsIn(notes, 2).length).toBe(8);
        });

        test("a block of one phrase closes nothing", () => {
            const model = soloComposition([chordsIntent({ density: 7 })]);
            expect(Math.max(...onsetsIn(events(model, "c"), 3))).toBeGreaterThan(2 * PPQ);
        });
    });

    test("legato and dynamics change length and loudness", () => {
        const short = events(soloComposition([chordsIntent({ legato: 1 })]), "c");
        const long = events(soloComposition([chordsIntent({ legato: 10 })]), "c");
        expect(short[0].durationTicks).toBeLessThan(long[0].durationTicks);
        const spread = (notes: NoteEvent[]) => Math.max(...notes.map((n) => n.velocity)) - Math.min(...notes.map((n) => n.velocity));
        expect(spread(events(soloComposition([chordsIntent({ dynamics: 10, density: 8 })]), "c")))
            .toBeGreaterThan(spread(events(soloComposition([chordsIntent({ dynamics: 1, density: 8 })]), "c")));
    });
});
