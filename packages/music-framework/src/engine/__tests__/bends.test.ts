'use strict';

import { Midi } from "@tonejs/midi";
import { MelodyTechnique, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { buildScore, exportMidi, renderComposition } from "../Engine";
import { IntentResult } from "../score/Score";
import { intent, LEAD_ID, PIANO_ID, soloComposition } from "../testing/fixtures";

/** A slow melody over chords, two phrases of four bars at 120 bpm: a quarter note is half a second. */
function song(bends: string | undefined, seed = 3, feel?: "swing") {
    const model = soloComposition([
        { instrumentId: PIANO_ID, intent: intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 64, 5, "chords") },
        { instrumentId: LEAD_ID, intent: intent(MusicIntent.LEAD, MelodyTechnique.MELODY, 0, 64, seed, "melody",
            { speed: 3, ...(bends ? { bends } : {}) }) },
    ]);
    model.songBlocks[0].progressionIds = [model.chordProgressions[0].chordProgressionId, model.chordProgressions[0].chordProgressionId];
    if (feel) {
        model.songFramework.songFrameworkMetadata.feel = feel;
    }
    return model;
}

const melody = (model: ReturnType<typeof song>): IntentResult =>
    buildScore(model).sections[0].intents.find((result) => result.instrumentId === LEAD_ID)!;

test("no bends is the default: nothing bends, and the file is as before", () => {
    expect(melody(song(undefined)).bends).toBeUndefined();
    expect(melody(song("none")).bends).toBeUndefined();
    expect(renderComposition(song("none")).midi).toEqual(renderComposition(song(undefined)).midi);
    // Parts that have no bends option never bend.
    expect(buildScore(song("vibrato")).sections[0].intents.find((result) => result.instrumentId === PIANO_ID)!.bends).toBeUndefined();
});

test("vibrato wavers on the long notes only, easing in, a quarter semitone either way, and is back at pitch by each note's end", () => {
    const line = melody(song("vibrato"));
    const bends = line.bends!;
    expect(bends.length).toBeGreaterThan(0);
    expect(bends.every((bend) => Math.abs(bend.semitones) <= 0.25)).toBe(true);
    const notes = line.events;
    for (const note of notes) {
        const within = bends.filter((bend) => bend.tick >= note.tick && bend.tick < note.tick + note.durationTicks);
        // Under four tenths of a second (0.8 of a beat at 120), a note is left alone.
        if (note.durationTicks < 0.8 * 480) {
            expect(within).toEqual([]);
            continue;
        }
        expect(within.length).toBeGreaterThan(4);
        // Nothing before a third of the note has sounded, it swings both ways, and it ends at pitch.
        expect(within[0].tick - note.tick).toBeGreaterThanOrEqual(0.35 * note.durationTicks - 1);
        expect(within.some((bend) => bend.semitones > 0.05) && within.some((bend) => bend.semitones < -0.05)).toBe(true);
        expect(within[within.length - 1].semitones).toBe(0);
        // It eases in: the first swing is smaller than the widest.
        const widest = Math.max(...within.map((bend) => Math.abs(bend.semitones)));
        expect(Math.abs(within[1].semitones)).toBeLessThan(widest);
    }
});

test("bends scoop up a semitone into beat notes reached from below", () => {
    let scoops = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        const line = melody(song("bends", seed));
        const bends = line.bends ?? [];
        for (const [i, note] of line.events.entries()) {
            const start = bends.find((bend) => bend.tick === note.tick && bend.semitones === -1);
            if (!start) {
                continue;
            }
            scoops++;
            expect(note.tick % 480).toBe(0);
            expect(line.events[i - 1].pitch).toBeLessThan(note.pitch);
            // It rises to the note's pitch within a tenth of a second.
            const rise = bends.filter((bend) => bend.tick > note.tick && bend.tick <= note.tick + 0.1 * 960);
            expect(rise[rise.length - 1].semitones).toBeCloseTo(0, 5);
            expect(rise.every((bend, k) => k === 0 || bend.semitones >= rise[k - 1].semitones)).toBe(true);
        }
    }
    expect(scoops).toBeGreaterThan(0);
});

test("a bend follows its note when the feel swings it", () => {
    const line = melody(song("bends", 3, "swing"));
    for (const bend of line.bends ?? []) {
        expect(line.events.some((note) => note.tick <= bend.tick && bend.tick < note.tick + note.durationTicks)).toBe(true);
    }
});

test("the file carries the bends as MIDI pitch bend over two semitones, centered at the start", () => {
    const model = song("bends");
    const line = melody(model);
    const file = new Midi(renderComposition(model).midi);
    const track = file.tracks.find((candidate) => candidate.name === LEAD_ID)!;
    expect(track.pitchBends[0].ticks).toBe(0);
    expect(track.pitchBends[0].value).toBe(0);
    const written = track.pitchBends.filter((bend) => bend.ticks > 0);
    expect(written.length).toBe(line.bends!.filter((bend) => bend.tick > 0).length);
    for (const bend of line.bends!.filter((candidate) => candidate.tick > 0)) {
        const found = written.find((candidate) => candidate.ticks === bend.tick);
        expect(found).toBeDefined();
        expect(found!.value * 2).toBeCloseTo(bend.semitones, 3);
    }
    // The piano, which bends nothing, has no pitch bend at all.
    expect(file.tracks.find((candidate) => candidate.name === PIANO_ID)!.pitchBends).toEqual([]);
});

test("an exported block carries its bends from its own start", () => {
    const model = song("vibrato");
    const file = new Midi(exportMidi(model, { kind: "INTENT", intentId: "melody" }));
    expect(file.tracks[0].pitchBends.length).toBeGreaterThan(1);
});
