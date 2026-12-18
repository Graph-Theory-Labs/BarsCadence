'use strict';

import { CompositionModel, DrumKitTechnique, MelodyTechnique, MusicIntent, RhythmTechnique, SectionType } from "@barscadence/barsdatamodels";
import { Midi } from "@tonejs/midi";
import { buildScore, exportMidi } from "../Engine";
import { EngineInputError } from "../errors";
import { NoteEvent } from "../score/Score";
import { CHORUS_ID, DRUMS_ID, intent, LEAD_ID, makeComposition, PIANO_ID, VERSE_ID } from "../testing/fixtures";
import { PPQ } from "../time/Ticks";

const BAR = 4 * PPQ;
const EIGHT_BARS = 64;

/**
 * A verse and then a chorus, eight bars each over the same progression, both
 * with the same chords and drums on one form, and a melody where asked, so any difference
 * in how loud they are is the song's expression.
 */
function song(expression: number | undefined, { melody = false } = {}): CompositionModel {
    const model = makeComposition();
    model.songFramework.songFrameworkMetadata.expression = expression;
    for (const section of model.songBlocks) {
        section.progressionIds = ["p-verse", "p-verse"];
        section.sectionType = section.songBlockId === CHORUS_ID ? SectionType.CHORUS : SectionType.VERSE;
        // One material throughout, so the parts play the same bar everywhere and only their loudness differs.
        section.form = "AAAA";
        section.instrumentTracks = {
            [PIANO_ID]: [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, EIGHT_BARS, 1, `${section.songBlockId}-c`, { density: 6 })],
            [DRUMS_ID]: [intent(MusicIntent.DRUM_KIT, DrumKitTechnique.GROOVE, 0, EIGHT_BARS, 2, `${section.songBlockId}-g`,
                { genre: "rock", fills: "none", humanize: "off" })],
            ...(melody ? { [LEAD_ID]: [intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, EIGHT_BARS, 3, `${section.songBlockId}-m`)] } : {}),
        };
    }
    model.songFramework.songBlockIds = [VERSE_ID, CHORUS_ID];
    return model;
}

function eventsOf(model: CompositionModel, intentId: string): NoteEvent[] {
    return buildScore(model).sections.flatMap((section) => section.intents).find((result) => result.intentId === intentId)!.events;
}
const mean = (notes: NoteEvent[]) => notes.reduce((sum, note) => sum + note.velocity, 0) / notes.length;
const inBar = (notes: NoteEvent[], bar: number) => notes.filter((note) => note.tick >= bar * BAR && note.tick < (bar + 1) * BAR);

describe("expression", () => {
    test("at 0 every section and phrase plays at one level", () => {
        const verse = eventsOf(song(0), `${VERSE_ID}-c`);
        const chorus = eventsOf(song(0), `${CHORUS_ID}-c`);
        expect(chorus.map((note) => note.velocity)).toEqual(verse.map((note) => note.velocity));
        // The same bar pattern in every bar of the phrase, at the same loudness.
        expect(inBar(verse, 2).map((note) => note.velocity)).toEqual(inBar(verse, 0).map((note) => note.velocity));
    });

    test("a chorus is played harder than a verse, and more so with more expression", () => {
        const lift = (expression: number) => mean(eventsOf(song(expression), `${CHORUS_ID}-c`)) / mean(eventsOf(song(expression), `${VERSE_ID}-c`));
        expect(lift(5)).toBeGreaterThan(1.08);
        expect(lift(10)).toBeGreaterThan(lift(5));
        // Missing means the default, 5.
        expect(lift(5)).toBeCloseTo(mean(eventsOf(song(undefined), `${CHORUS_ID}-c`)) / mean(eventsOf(song(undefined), `${VERSE_ID}-c`)), 6);
    });

    test("the verse's last bars build into the chorus", () => {
        const drums = eventsOf(song(5), `${VERSE_ID}-g`);
        const bars = [3, 4, 5, 6, 7].map((bar) => mean(inBar(drums, bar)));
        // Bar 4 opens the last phrase (its downbeat is lifted), so compare the build from bar 5 on against bar 3.
        expect(bars[2]).toBeGreaterThan(bars[0]);
        expect(bars[3]).toBeGreaterThan(bars[2]);
        expect(bars[4]).toBeGreaterThan(bars[3]);
    });

    test("a phrase swells toward three fifths through and settles into its cadence", () => {
        const chords = eventsOf(song(5), `${CHORUS_ID}-c`).map((note) => ({ ...note, tick: note.tick - 8 * BAR }));
        // The chorus's first phrase, bars 0 to 3; the same pattern each bar, so only the shape differs.
        const offDownbeat = (bar: number) => mean(inBar(chords, bar).filter((note) => note.tick % BAR !== 0));
        expect(offDownbeat(2)).toBeGreaterThan(offDownbeat(0));
        expect(offDownbeat(2)).toBeGreaterThan(offDownbeat(3));
        // Its first downbeat is lifted above the next bar's.
        const downbeat = (bar: number) => chords.find((note) => note.tick === bar * BAR)!.velocity;
        expect(downbeat(0)).toBeGreaterThan(downbeat(1));
    });

    test("the accompaniment eases while the melody sounds", () => {
        const alone = eventsOf(song(5), `${VERSE_ID}-c`);
        const under = eventsOf(song(5, { melody: true }), `${VERSE_ID}-c`);
        const melody = eventsOf(song(5, { melody: true }), `${VERSE_ID}-m`);
        const sounding = (tick: number) => melody.some((note) => note.tick <= tick && tick < note.tick + note.durationTicks);
        let eased = 0;
        under.forEach((note, i) => {
            expect(note.tick).toBe(alone[i].tick);
            if (sounding(note.tick)) {
                expect(note.velocity).toBeLessThan(alone[i].velocity);
                eased++;
            } else {
                expect(note.velocity).toBeCloseTo(alone[i].velocity, 9);
            }
        });
        expect(eased).toBeGreaterThan(10);
    });

    test("it is in the exported MIDI file", () => {
        const midi = new Midi(exportMidi(song(5), { kind: "COMPOSITION" }));
        const piano = midi.tracks.find((track) => track.notes.length > 0 && track.name === "Piano")!;
        const verse = piano.notes.filter((note) => note.ticks < 8 * BAR);
        const chorus = piano.notes.filter((note) => note.ticks >= 8 * BAR);
        const meanOf = (notes: { velocity: number }[]) => notes.reduce((sum, note) => sum + note.velocity, 0) / notes.length;
        expect(meanOf(chorus)).toBeGreaterThan(meanOf(verse) * 1.08);
        expect(new Set(piano.notes.map((note) => note.velocity)).size).toBeGreaterThan(5);
    });

    describe("in held notes, as MIDI Expression (CC 11)", () => {
        const PAD_ID = "pad";

        /** The song above with a pad holding its chords; `outro` adds a last section that ends the song. */
        function withPad(expression: number, { outro = false } = {}): CompositionModel {
            const model = song(expression);
            model.instruments.push({ ...model.instruments[0], instrumentId: PAD_ID, instrumentShortName: "Pad",
                uiData: { samplerDeviceOptions: { samplerDeviceId: "pad_2_warm", volumePercentage: 50 } } });
            model.songFramework.instrumentIds.push(PAD_ID);
            if (outro) {
                model.songBlocks.push({ ...JSON.parse(JSON.stringify(model.songBlocks[0])), songBlockId: "outro", sectionType: SectionType.OUTRO });
                model.songFramework.songBlockIds.push("outro");
            }
            for (const section of model.songBlocks) {
                section.instrumentTracks[PAD_ID] = [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, EIGHT_BARS, 4,
                    `${section.songBlockId}-pad`, { density: 1, legato: 10 })];
            }
            return model;
        }
        const expressionOf = (midi: Midi, name: string) => (midi.tracks.find((track) => track.name === name)!.controlChanges[11] ?? [])
            .map((control) => ({ tick: control.ticks, value: control.value }));
        const at = (curve: { tick: number; value: number }[], tick: number) =>
            curve.filter((point) => point.tick <= tick).pop()?.value ?? 1;

        test("a sustaining part gets it; a piano and the drums do not", () => {
            const midi = new Midi(exportMidi(withPad(5), { kind: "COMPOSITION" }));
            expect(expressionOf(midi, "Pad").length).toBeGreaterThan(10);
            expect(expressionOf(midi, "Piano")).toEqual([]);
            expect(expressionOf(midi, "Drums")).toEqual([]);
        });

        test("a held part swells through the build into the chorus", () => {
            const curve = expressionOf(new Midi(exportMidi(withPad(5), { kind: "COMPOSITION" })), "Pad");
            // The verse's last four bars, 4 to 7, climb from under full to full where the chorus starts.
            expect(at(curve, 4 * BAR)).toBeLessThan(0.85);
            expect(at(curve, 6 * BAR)).toBeGreaterThan(at(curve, 4 * BAR));
            expect(at(curve, 8 * BAR - 1)).toBeGreaterThan(at(curve, 6 * BAR));
            expect(at(curve, 8 * BAR)).toBe(1);
        });

        test("a cadence's held chord eases until the next phrase, then comes back to full", () => {
            const curve = expressionOf(new Midi(exportMidi(withPad(5), { kind: "COMPOSITION" })), "Pad");
            // The chorus's first phrase closes in bar 11; its chord lands on beat three.
            const landing = 11 * BAR + 2 * PPQ;
            expect(at(curve, landing)).toBe(1);
            expect(at(curve, 12 * BAR - 1)).toBeLessThan(0.9);
            expect(at(curve, 12 * BAR)).toBe(1);
        });

        test("the song's last chord fades away", () => {
            const curve = expressionOf(new Midi(exportMidi(withPad(5, { outro: true }), { kind: "COMPOSITION" })), "Pad");
            const lastBar = 23 * BAR;
            expect(at(curve, lastBar)).toBe(1);
            expect(at(curve, 24 * BAR - 1)).toBeLessThan(0.3);
        });

        test("at expression 0 the file has none", () => {
            const midi = new Midi(exportMidi(withPad(0, { outro: true }), { kind: "COMPOSITION" }));
            expect(midi.tracks.every((track) => (track.controlChanges[11] ?? []).length === 0)).toBe(true);
        });

        test("a section exported alone keeps its curves where its notes are", () => {
            const whole = expressionOf(new Midi(exportMidi(withPad(5), { kind: "COMPOSITION" })), "Pad");
            const chorus = expressionOf(new Midi(exportMidi(withPad(5), { kind: "SECTION", sectionIds: [CHORUS_ID] })), "Pad");
            const inChorus = whole.filter((point) => point.tick > 8 * BAR).map((point) => ({ ...point, tick: point.tick - 8 * BAR }));
            expect(chorus.filter((point) => point.tick > 0)).toEqual(inChorus);
        });
    });

    describe("in a synth's filter, as MIDI brightness (CC 74)", () => {
        const PAD_ID = "pad";
        const FLUTE_ID = "flute";

        /** The verse and chorus above, with a synth pad and a flute holding the same chords. */
        function withSynth(expression: number): CompositionModel {
            const model = song(expression);
            for (const [id, name, sound] of [[PAD_ID, "Pad", "pad_2_warm"], [FLUTE_ID, "Flute", "flute"]] as const) {
                model.instruments.push({ ...model.instruments[0], instrumentId: id, instrumentShortName: name,
                    uiData: { samplerDeviceOptions: { samplerDeviceId: sound, volumePercentage: 50 } } });
                model.songFramework.instrumentIds.push(id);
                for (const section of model.songBlocks) {
                    section.instrumentTracks[id] = [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, EIGHT_BARS, 4,
                        `${section.songBlockId}-${id}`, { density: 2, legato: 9 })];
                }
            }
            return model;
        }
        const brightnessOf = (midi: Midi, name: string) => (midi.tracks.find((track) => track.name === name)!.controlChanges[74] ?? [])
            .map((control) => ({ tick: control.ticks, value: control.value }));
        const at = (curve: { tick: number; value: number }[], tick: number) =>
            curve.filter((point) => point.tick <= tick).pop()?.value ?? 1;

        test("a synth gets it; a flute, a piano and the drums do not", () => {
            const midi = new Midi(exportMidi(withSynth(5), { kind: "COMPOSITION" }));
            expect(brightnessOf(midi, "Pad").length).toBeGreaterThan(2);
            expect(brightnessOf(midi, "Flute")).toEqual([]);
            expect(brightnessOf(midi, "Piano")).toEqual([]);
            expect(brightnessOf(midi, "Drums")).toEqual([]);
        });

        test("a chorus is wide open and a verse is not, and the build opens into it", () => {
            const curve = brightnessOf(new Midi(exportMidi(withSynth(5), { kind: "COMPOSITION" })), "Pad");
            expect(at(curve, 0)).toBeLessThan(0.9);
            expect(at(curve, 8 * BAR)).toBeCloseTo(1, 1);
            // The verse's last four bars climb from its own level to the chorus's.
            expect(at(curve, 5 * BAR)).toBeGreaterThan(at(curve, 4 * BAR));
            expect(at(curve, 7 * BAR)).toBeGreaterThan(at(curve, 5 * BAR));
        });

        test("more expression closes the quiet sections further", () => {
            const gentle = brightnessOf(new Midi(exportMidi(withSynth(3), { kind: "COMPOSITION" })), "Pad");
            const strong = brightnessOf(new Midi(exportMidi(withSynth(9), { kind: "COMPOSITION" })), "Pad");
            expect(at(strong, 0)).toBeLessThan(at(gentle, 0));
            expect(at(strong, 8 * BAR)).toBeCloseTo(at(gentle, 8 * BAR), 5);
        });

        test("at expression 0 the file has none", () => {
            const midi = new Midi(exportMidi(withSynth(0), { kind: "COMPOSITION" }));
            expect(midi.tracks.every((track) => (track.controlChanges[74] ?? []).length === 0)).toBe(true);
        });
    });

    test("an expression outside 0 to 10 is refused", () => {
        expect(() => buildScore(song(11))).toThrow(EngineInputError);
        expect(() => buildScore(song(-1))).toThrow(EngineInputError);
    });
});
