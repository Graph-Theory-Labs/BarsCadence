'use strict';

import { InstrumentModel, MelodyTechnique, MusicIntent, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { Midi } from "@tonaljs/tonal";
import { buildScore } from "../Engine";
import { IntentResult } from "../score/Score";
import { intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");
const bar = (tick: number) => Math.floor(tick / METER.barTicks);

/** A melody on the lead and a Response on the piano, over two phrases of four bars. */
function trade(response: Record<string, string | number> | null, melodySeed = 4, withMelody = true, timeSignature = "4/4") {
    const intents = [
        ...(withMelody ? [{ instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, melodySeed, "melody", { speed: 5 }) }] : []),
        ...(response ? [{ instrumentId: PIANO_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.RESPONSE, 0, 64, 5, "response", response) }] : []),
    ];
    const model = soloComposition(intents, timeSignature);
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    const results = buildScore(model).sections[0].intents;
    const of = (id: string): IntentResult | undefined => results.find((result) => result.intentId === id);
    return { melody: of("melody"), response: of("response") };
}

describe("trading halves, the default", () => {
    test("the melody sings the first half of each phrase and the answer the second", () => {
        for (const style of ["riff", "echo"]) {
            for (const seed of [1, 2, 3, 4]) {
                const { melody, response } = trade({ style }, seed);
                expect(new Set(melody!.events.map((e) => bar(e.tick)))).toEqual(new Set([0, 1, 4, 5]));
                expect(new Set(response!.events.map((e) => bar(e.tick)))).toEqual(new Set([2, 3, 6, 7]));
            }
        }
    });

    test("an echo sings the call's rhythm again two bars on, with its contour", () => {
        const { melody, response } = trade({ style: "echo" });
        const call = melody!.events.filter((e) => bar(e.tick) < 2);
        const echo = response!.events.filter((e) => bar(e.tick) < 4);
        expect(echo.map((e) => e.tick)).toEqual(call.map((e) => e.tick + 2 * METER.barTicks));
        const direction = (notes: typeof call) => notes.slice(1).map((e, i) => Math.sign(e.pitch - notes[i].pitch));
        const same = direction(call).filter((d, i) => d === direction(echo)[i]).length;
        expect(same / direction(call).length).toBeGreaterThanOrEqual(0.6);
    });

    test("a riff repeats its rhythm every bar it answers", () => {
        const { response } = trade({ style: "riff" });
        const rhythm = (index: number) => response!.events.filter((e) => bar(e.tick) === index).map((e) => e.tick % METER.barTicks);
        expect(rhythm(2).length).toBeGreaterThan(0);
        for (const index of [3, 6, 7]) {
            expect(rhythm(index)).toEqual(rhythm(2));
        }
    });

    test("without a Response the melody sings every bar, as before", () => {
        const { melody } = trade(null);
        expect(new Set(melody!.events.map((e) => bar(e.tick))).size).toBe(8);
        // A Response answering only the gaps the melody leaves changes nothing of the melody.
        expect(trade({ answers: "gaps" }).melody!.events).toEqual(melody!.events);
        expect(trade({ answers: "phrases" }).melody!.events).toEqual(melody!.events);
    });
});

test("answering the melody's own gaps, it never starts with it, and only where a beat or more is free", () => {
    for (const answers of ["gaps", "phrases"]) {
        for (const seed of [1, 2, 3]) {
            const { melody, response } = trade({ answers, style: "riff" }, seed);
            const callOnsets = melody!.events.map((e) => e.tick).sort((a, b) => a - b);
            for (const note of response!.events) {
                expect(callOnsets).not.toContain(note.tick);
                const before = callOnsets.filter((tick) => tick < note.tick).pop() ?? -Infinity;
                const after = callOnsets.find((tick) => tick > note.tick) ?? Infinity;
                expect(after - before).toBeGreaterThan(METER.beatTicks);
            }
        }
    }
});

test("with nothing to answer, it answers an implied call in the second half of every other bar", () => {
    const { response } = trade({ style: "riff" }, 4, false);
    expect(response!.events.length).toBeGreaterThan(0);
    for (const note of response!.events) {
        expect(bar(note.tick) % 2).toBe(1);
        expect(note.tick % METER.barTicks).toBeGreaterThanOrEqual(METER.barTicks / 2);
    }
});

test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("answers in %s, the same every time", (timeSignature) => {
    for (const style of ["riff", "echo"]) {
        const first = trade({ style }, 4, true, timeSignature).response!.events;
        expect(first.length).toBeGreaterThan(0);
        expect(trade({ style }, 4, true, timeSignature).response!.events).toEqual(first);
    }
});

describe("an echo at the top of its instrument", () => {
    /**
     * The Latin template's second guitar echoes a melody that sings near the guitar's highest note. The echo is
     * placed in the call's register, cut to the instrument; cut to a few semitones, that held no tone of some
     * chords, and the nearest one was above the instrument, which the engine refuses.
     */
    test("stays on the instrument when the call sings at its edge and above", () => {
        for (const melodySeed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
            const callPitches = trade({ style: "echo" }, melodySeed).melody!.events.map((e) => e.pitch);
            // The instrument ends from two semitones under the call's lowest note to three over it.
            for (const over of [-2, -1, 0, 1, 2, 3]) {
                const top = Math.min(...callPitches) + over;
                const intents = [
                    { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, melodySeed, "melody", { speed: 5 }) },
                    { instrumentId: PIANO_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.RESPONSE, 0, 64, 5, "response", { style: "echo" }) },
                ];
                const model = soloComposition(intents);
                model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
                const piano = model.instruments.find((instrument) => instrument.instrumentId === PIANO_ID) as InstrumentModel;
                piano.gamutDefinition = { lowerBound: Midi.midiToNoteName(top - 36), upperBound: Midi.midiToNoteName(top) };

                const echo = buildScore(model).sections[0].intents.find((result) => result.intentId === "response")!;
                for (const event of echo.events) {
                    expect(event.pitch).toBeLessThanOrEqual(top);
                    expect(event.pitch).toBeGreaterThanOrEqual(top - 36);
                }
            }
        }
    });
});
