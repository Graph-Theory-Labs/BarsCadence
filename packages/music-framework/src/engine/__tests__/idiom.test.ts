'use strict';

import { ChordModel, MelodyTechnique, MusicIntent, RhythmTechnique, TIME_SIGNATURE_OPTIONS } from "@barscadence/barsdatamodels";
import { buildScore } from "../Engine";
import { Idiom, IDIOMS } from "../melody/idiom";
import { NoteEvent } from "../score/Score";
import { intent, LEAD_ID, PIANO_ID, progression, soloComposition } from "../testing/fixtures";
import { parseTimeSignature } from "../timeline/Meter";

const METER = parseTimeSignature("4/4");
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

function chord(tonicNote: string, chordType: string): ChordModel {
    return { tonicNote, chordType, duration: ["1"], rootNote: "" };
}

/** A melody over piano chords, two phrases of four bars: C, Am, F, G in C major unless other chords are given. */
function line(options: Record<string, string | number>, seed: number, chords?: { tonic: string; scale: string; chords: ChordModel[] },
    timeSignature = "4/4"): NoteEvent[] {
    const model = soloComposition([
        { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 64, 5, "chords") },
        { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, seed, "melody", { speed: 7, complexity: 6, ...options }) },
    ], timeSignature);
    if (chords) {
        model.chordProgressions = [progression("p-verse", chords.tonic, chords.scale, chords.chords)];
    }
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    return buildScore(model).sections[0].intents.find((result) => result.instrumentId === LEAD_ID)!.events;
}

const lines = (idiom: Idiom, chords?: Parameters<typeof line>[2]) => SEEDS.map((seed) => line({ idiom }, seed, chords));
const classes = (events: NoteEvent[]) => events.map((e) => e.pitch % 12);
const onBeat = (e: NoteEvent) => e.tick % METER.beatTicks === 0;
/** Which fixture chord a tick is under: C, Am, F, G, a bar each. */
const chordTones = (tick: number) => [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]][Math.floor(tick / METER.barTicks) % 4];

test("the key's own scale is the default, and the same line as before", () => {
    for (const seed of SEEDS) {
        expect(line({ idiom: "diatonic" }, seed)).toEqual(line({}, seed));
    }
    const all = lines("diatonic").flat();
    expect(all.every((e) => [0, 2, 4, 5, 7, 9, 11].includes(e.pitch % 12))).toBe(true);
});

test("a pentatonic line passes only through the five-note scale, and leans on it on the beats too", () => {
    const pentatonic = [0, 2, 4, 7, 9];
    const all = lines("pentatonic").flat();
    for (const e of all.filter((note) => !onBeat(note))) {
        expect(pentatonic.includes(e.pitch % 12) || chordTones(e.tick).includes(e.pitch % 12)).toBe(true);
    }
    const share = (events: NoteEvent[]) => events.filter((e) => pentatonic.includes(e.pitch % 12)).length / events.length;
    expect(share(all)).toBeGreaterThan(share(lines("diatonic").flat()) + 0.1);
});

test("a blues line uses the blue third and seventh, bends the third up into the major third, and leaves out the flat fifth", () => {
    const all = lines("blues");
    const flat = all.flat();
    expect(flat.some((e) => e.pitch % 12 === 3)).toBe(true);
    expect(flat.some((e) => e.pitch % 12 === 10)).toBe(true);
    expect(flat.some((e) => e.pitch % 12 === 6)).toBe(false);
    // A note a semitone under a chord's major third, straight into it: E after E flat over C, A after A flat over F.
    const slides = all.flatMap((events) => events.slice(1).filter((e, i) => {
        const third = [4, -1, 9, 11][Math.floor(e.tick / METER.barTicks) % 4];
        return e.pitch % 12 === third && events[i].pitch === e.pitch - 1;
    }));
    expect(slides.length).toBeGreaterThan(0);
});

test("a bebop line encloses its targets and passes through the bebop scale's chromatic tone", () => {
    const all = lines("bebop");
    expect(all.flat().some((e) => e.pitch % 12 === 8)).toBe(true);
    // An enclosure: a step above the target, the semitone below, then the target on a beat.
    const enclosures = all.flatMap((events) => events.slice(2).filter((e, i) =>
        onBeat(e) && events[i + 1].pitch === e.pitch - 1 && events[i].pitch > e.pitch && events[i].pitch - e.pitch <= 2));
    expect(enclosures.length).toBeGreaterThan(SEEDS.length / 2);
});

test("a Spanish line takes the major third over the home chord, and turns into its landings from above", () => {
    const andalusian = { tonic: "E", scale: "phrygian", chords: [chord("A", "m"), chord("G", "M"), chord("F", "M"), chord("E", "M")] };
    const all = lines("spanish", andalusian);
    const underE = all.flat().filter((e) => Math.floor(e.tick / METER.barTicks) % 4 === 3);
    // G sharp, never G, over E major; F, the flat second, runs to it.
    expect(underE.some((e) => e.pitch % 12 === 8)).toBe(true);
    expect(underE.some((e) => e.pitch % 12 === 7)).toBe(false);
    const diatonicUnderE = lines("diatonic", andalusian).flat().filter((e) => Math.floor(e.tick / METER.barTicks) % 4 === 3);
    expect(diatonicUnderE.some((e) => e.pitch % 12 === 7 && !onBeat(e))).toBe(true);
    // Somewhere a phrase lands from the semitone above.
    const landings = all.flatMap((events) => events.slice(1).filter((e, i) => events[i].pitch === e.pitch + 1 && e.durationTicks >= METER.beatTicks));
    expect(landings.length).toBeGreaterThan(0);
});

describe.each(IDIOMS)("%s", (idiom) => {
    test.each(TIME_SIGNATURE_OPTIONS.map((option) => option.value))("sings in %s, the same every time", (timeSignature) => {
        const events = line({ idiom }, 3, undefined, timeSignature);
        expect(events.length).toBeGreaterThan(0);
        expect(line({ idiom }, 3, undefined, timeSignature)).toEqual(events);
    });
});

test("a counter melody takes an idiom too", () => {
    const model = soloComposition([
        { instrumentId: PIANO_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, 4, "melody") },
        { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.COUNTER_MELODY, 0, 64, 5, "counter", { idiom: "blues", speed: 7, complexity: 7 }) },
    ]);
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    const counter = buildScore(model).sections[0].intents.find((result) => result.instrumentId === LEAD_ID)!.events;
    expect(classes(counter).some((pitchClass) => pitchClass === 3 || pitchClass === 10)).toBe(true);
});
