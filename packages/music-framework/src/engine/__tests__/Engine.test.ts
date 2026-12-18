'use strict';

import { Midi } from "@tonejs/midi";
import { CompositionModel, DrumKitComponent, InstrumentModel, MusicIntent, RhythmTechnique } from "@barscadence/barsdatamodels";
import { buildScore, exportMidi, renderComposition, renderOpening } from "../Engine";
import { EngineInputError } from "../errors";
import { eighthNotesToTicks, PPQ } from "../time/Ticks";
import { parseTimeSignature } from "../timeline/Meter";
import { Note } from "@tonaljs/tonal";
import { CHORUS_ID, clone, DRUMS_ID, intent, LEAD_ID, makeComposition, PIANO_ID, VERSE_ID } from "../testing/fixtures";

function allIntents(model = makeComposition()) {
    return buildScore(model).sections.flatMap((section) => section.intents);
}

test("a section can override the song's feel", () => {
    const model = makeComposition();
    model.songFramework.songFrameworkMetadata.feel = "swing";
    model.songBlocks[1].feel = "straight";
    for (const section of model.songBlocks) {
        section.instrumentTracks[DRUMS_ID][0].algorithmOptions.humanize = "off";
    }
    const sections = buildScore(model).sections;
    const hatOffbeats = (index: number) => sections[index].intents
        .filter((result) => result.intentType === MusicIntent.DRUM_KIT)
        .flatMap((result) => result.events)
        .filter((event) => event.pitch === DrumKitComponent.HI_HAT)
        .map((event) => (event.tick - sections[index].startTick) % PPQ)
        .filter((position) => position === PPQ / 2 || position === PPQ / 2 + PPQ / 6);
    const swung = hatOffbeats(0);
    const straight = hatOffbeats(1);
    expect(swung.length).toBeGreaterThan(0);
    expect(swung.every((position) => position === PPQ / 2 + PPQ / 6)).toBe(true);
    expect(straight.length).toBeGreaterThan(0);
    expect(straight.every((position) => position === PPQ / 2)).toBe(true);
});

test("rendering the same model twice gives the same bytes and previews", () => {
    const first = renderComposition(makeComposition());
    const second = renderComposition(makeComposition());
    expect(Buffer.from(first.midi).equals(Buffer.from(second.midi))).toBe(true);
    expect(first.svgs).toEqual(second.svgs);
    expect(first.instrumentTracks).toEqual({ [PIANO_ID]: 0, [LEAD_ID]: 1, [DRUMS_ID]: 2 });
});

test("every intent plays only inside its span, in its gamut, and something", () => {
    const model = makeComposition();
    for (const result of allIntents(model)) {
        expect(result.events.length).toBeGreaterThan(0);
        const instrument = model.instruments.find((candidate) => candidate.instrumentId === result.instrumentId)!;
        for (const event of result.events) {
            expect(event.tick).toBeGreaterThanOrEqual(result.startTick);
            expect(event.tick).toBeLessThan(result.endTick);
            expect(event.tick + event.durationTicks).toBeLessThanOrEqual(result.endTick);
            expect(event.velocity).toBeGreaterThan(0);
            expect(event.velocity).toBeLessThanOrEqual(1);
            if (result.intentType !== MusicIntent.DRUM_KIT) {
                const gamut = (instrument as InstrumentModel).gamutDefinition;
                expect(event.pitch).toBeGreaterThanOrEqual(Note.midi(gamut.lowerBound)!);
                expect(event.pitch).toBeLessThanOrEqual(Note.midi(gamut.upperBound)!);
            }
        }
    }
});

test("sections follow each other in time", () => {
    const score = buildScore(makeComposition());
    expect(score.sections[0].startTick).toBe(0);
    expect(score.sections[0].endTick).toBe(16 * PPQ);
    expect(score.sections[1].startTick).toBe(16 * PPQ);
    const chorusMelody = score.sections[1].intents.find((result) => result.intentId === "chorus-melody")!;
    expect(chorusMelody.events[0].tick).toBeGreaterThanOrEqual(16 * PPQ);
});

test("chords land on the chord tones and lead from one chord to the next", () => {
    const verseChords = allIntents().find((result) => result.intentId === "verse-chords")!;
    const byOnset = new Map<number, number[]>();
    for (const event of verseChords.events) {
        byOnset.set(event.tick, (byOnset.get(event.tick) ?? []).concat(event.pitch));
    }
    // Every chord change is sounded, whatever the pattern.
    for (const tick of [0, 4 * PPQ, 8 * PPQ, 12 * PPQ]) {
        expect(byOnset.has(tick)).toBe(true);
    }
    const firstChord = byOnset.get(0)!.sort((a, b) => a - b);
    expect(firstChord.map((pitch) => pitch % 12).sort()).toEqual([0, 4, 7]);
    const secondChord = byOnset.get(4 * PPQ)!.sort((a, b) => a - b);
    expect(secondChord.map((pitch) => pitch % 12).sort()).toEqual([0, 4, 9]);
    // Voice leading: no voice moves more than a fourth between C and Am.
    for (let i = 0; i < 3; i++) {
        expect(Math.abs(secondChord[i] - firstChord[i])).toBeLessThanOrEqual(5);
    }
});

test("a melody moves mostly in steps and small leaps, never more than an octave", () => {
    const verseMelody = allIntents().find((result) => result.intentId === "verse-melody")!;
    let previous: number | null = null;
    let total = 0;
    for (const event of verseMelody.events) {
        if (previous !== null) {
            expect(Math.abs(event.pitch - previous)).toBeLessThanOrEqual(12);
            total += Math.abs(event.pitch - previous);
        }
        previous = event.pitch;
    }
    expect(total / (verseMelody.events.length - 1)).toBeLessThan(4);
    expect(new Set(verseMelody.events.map((event) => event.pitch)).size).toBeGreaterThan(1);
});

test("changing one intent's seed changes only that intent", () => {
    const before = allIntents(makeComposition());
    const model = makeComposition();
    model.songBlocks[0].instrumentTracks[LEAD_ID][0].algorithmOptions.seed = 12345;
    const after = allIntents(model);

    for (let i = 0; i < before.length; i++) {
        if (before[i].intentId === "verse-melody") {
            expect(after[i].events).not.toEqual(before[i].events);
        } else {
            expect(after[i].events).toEqual(before[i].events);
        }
    }
});

test("export of one intent is that intent's music starting at zero, named for the DAW", () => {
    const model = makeComposition();
    const bytes = exportMidi(model, { kind: "INTENT", intentId: "verse-melody" });
    const midi = new Midi(bytes);
    expect(midi.tracks.map((track) => track.name)).toEqual(["Lead"]);

    const rendered = allIntents(model).find((result) => result.intentId === "verse-melody")!;
    const exported = midi.tracks[0].notes.map((note) => ({ tick: note.ticks, pitch: note.midi }));
    expect(exported).toEqual(rendered.events.map((event) => ({ tick: event.tick - rendered.startTick, pitch: event.pitch })));
});

test("export of a section starts at zero and keeps every instrument that plays", () => {
    const model = makeComposition();
    const midi = new Midi(exportMidi(model, { kind: "SECTION", sectionIds: ["chorus"] }));
    expect(midi.tracks.map((track) => track.name).sort()).toEqual(["Drums", "Lead", "Piano"]);
    const earliest = Math.min(...midi.tracks.flatMap((track) => track.notes.map((note) => note.ticks)));
    expect(earliest).toBe(0);
    expect(midi.header.ppq).toBe(PPQ);
    expect(midi.header.tempos[0].bpm).toBe(120);
});

test("the rendered file names tracks by instrument id and maps drums through the kit", () => {
    const midi = new Midi(renderComposition(makeComposition()).midi);
    expect(midi.tracks.map((track) => track.name)).toEqual([PIANO_ID, LEAD_ID, DRUMS_ID]);
    const drumNotes = new Set(midi.tracks[2].notes.map((note) => note.midi));
    expect(drumNotes.has(36)).toBe(true); // GM kick
    expect(drumNotes.has(38)).toBe(true); // GM snare
    expect(drumNotes.has(42)).toBe(true); // GM closed hi-hat
});

test("a block past the section's chords plays nothing rather than failing", () => {
    const model = makeComposition();
    model.songBlocks[0].instrumentTracks[LEAD_ID].push(intent(MusicIntent.LEAD, "melody", 40, 8, 9, "late"));
    const late = allIntents(model).find((result) => result.intentId === "late")!;
    expect(late.events).toEqual([]);
});

test("a section with no chords yet is four silent bars, and the song after it keeps time", () => {
    const model = clone(makeComposition("3/4"));
    model.songBlocks.push({ songBlockId: "empty", songBlockShortName: "Empty", progressionIds: [], instrumentTracks: {
        [PIANO_ID]: [intent(MusicIntent.RHYTHM, RhythmTechnique.CHORDS, 0, 48, 9, "waiting")],
    } });
    model.songFramework.songBlockIds = ["empty", ...model.songFramework.songBlockIds];

    const score = buildScore(model);
    const [empty, verse] = score.sections;
    expect(empty.endTick - empty.startTick).toBe(4 * 3 * PPQ);
    expect(empty.intents.map((result) => [result.intentId, result.events.length, result.endTick])).toEqual([["waiting", 0, 4 * 3 * PPQ]]);
    expect(verse.startTick).toBe(4 * 3 * PPQ);
    expect(verse.intents.every((result) => result.events.length > 0)).toBe(true);
    expect(renderComposition(model).svgs.waiting).toBeDefined();
});

test("a section whose chords stop short of the bar line holds its last chord to it", () => {
    const model = clone(makeComposition());
    const verse = model.chordProgressions.find((progression) => progression.chordProgressionId === "p-verse")!;
    // Seven eighths of chords in 4/4: a half, then a quarter and an eighth.
    verse.chordSequence = [
        { tonicNote: "C", chordType: "M", rootNote: "", duration: ["2"] },
        { tonicNote: "G", chordType: "M", rootNote: "", duration: ["4", "8"] },
    ];

    const [first, second] = buildScore(model).sections;
    const bar = 4 * PPQ;
    expect(first.endTick - first.startTick).toBe(bar);
    expect(second.startTick).toBe(bar);

    // In the file a DAW opens, under its one 4/4, the chorus starts on bar two.
    const midi = new Midi(exportMidi(model, { kind: "COMPOSITION" }));
    const chorus = buildScore(model).sections[1];
    const firstChorusNote = Math.min(...chorus.intents.flatMap((intent) => intent.events.map((event) => event.tick)));
    expect(firstChorusNote % bar).toBe(0);
    const piano = midi.tracks.find((track) => track.name === "Piano")!;
    expect(piano.notes.some((note) => note.ticks === bar)).toBe(true);
});

test.each(["4/4", "3/4", "6/8", "7/8", "12/8"])("an exported file in %s carries the meter and a quarter-note tempo", (meter) => {
    const model = makeComposition(meter);
    const midi = new Midi(exportMidi(model, { kind: "COMPOSITION" }));
    expect(midi.header.timeSignatures.map((signature) => signature.timeSignature)).toEqual([meter.split("/").map(Number)]);
    expect(Math.round(midi.header.tempos[0].bpm)).toBe(model.songFramework.songFrameworkMetadata.bpm);
    const bar = parseTimeSignature(meter).barTicks;
    for (const section of buildScore(model).sections) {
        expect(section.startTick % bar).toBe(0);
    }
});

test("a section can take its own tempo, and the file carries a tempo change where it starts", () => {
    const model = clone(makeComposition());
    model.songBlocks.find((section) => section.songBlockId === CHORUS_ID)!.bpm = 90;

    const [verse, chorus] = buildScore(model).sections;
    expect([verse.bpm, chorus.bpm]).toEqual([120, 90]);

    const midi = new Midi(renderComposition(model).midi);
    expect(midi.header.tempos.map((tempo) => [tempo.ticks, Math.round(tempo.bpm)])).toEqual([[0, 120], [chorus.startTick, 90]]);
    // The chorus starts after four bars at 120: eight seconds in, whatever its own tempo.
    expect(midi.header.ticksToSeconds(chorus.startTick)).toBeCloseTo(8);
    // Its own beats go at 90 a minute.
    const quarters = (chorus.endTick - chorus.startTick) / PPQ;
    expect(midi.header.ticksToSeconds(chorus.endTick) - midi.header.ticksToSeconds(chorus.startTick)).toBeCloseTo(quarters * 60 / 90);
});

test("a section that slows down steps its tempo beat by beat to where it ends", () => {
    const model = clone(makeComposition());
    const verse = model.songBlocks.find((section) => section.songBlockId === VERSE_ID)!;
    verse.bpmEnd = 60;

    const [first, second] = buildScore(model).sections;
    expect([first.bpm, first.bpmEnd]).toEqual([120, 60]);

    const midi = new Midi(renderComposition(model).midi);
    const tempos = midi.header.tempos.map((tempo) => [tempo.ticks, Math.round(tempo.bpm * 100) / 100]);
    // Four bars of 4/4 is sixteen beats, from 120 down to 60 in fifteen even steps of 4; then the chorus is back at 120.
    const beats = (first.endTick - first.startTick) / PPQ;
    expect(beats).toBe(16);
    expect(tempos.slice(0, beats)).toEqual(Array.from({ length: beats }, (_, beat) => [beat * PPQ, 120 - 4 * beat]));
    expect(tempos[beats]).toEqual([second.startTick, 120]);

    // The verse lasts as long as its beats at their tempos.
    const seconds = Array.from({ length: beats }, (_, beat) => 60 / (120 - 4 * beat)).reduce((a, b) => a + b);
    expect(midi.header.ticksToSeconds(second.startTick)).toBeCloseTo(seconds);
});

test("a section can speed up as well", () => {
    const model = clone(makeComposition());
    model.songBlocks.find((section) => section.songBlockId === CHORUS_ID)!.bpm = 100;
    model.songBlocks.find((section) => section.songBlockId === CHORUS_ID)!.bpmEnd = 140;
    const chorus = buildScore(model).sections[1];
    const midi = new Midi(renderComposition(model).midi);
    const inChorus = midi.header.tempos.filter((tempo) => tempo.ticks >= chorus.startTick).map((tempo) => Math.round(tempo.bpm));
    expect(inChorus[0]).toBe(100);
    expect(inChorus[inChorus.length - 1]).toBe(140);
    expect(inChorus).toEqual([...inChorus].sort((a, b) => a - b));
});

test("an export can name its tracks by instrument id, for the client to play", () => {
    const model = makeComposition();
    const byName = new Midi(exportMidi(model, { kind: "SECTION", sectionIds: [VERSE_ID] }));
    const byId = new Midi(exportMidi(model, { kind: "SECTION", sectionIds: [VERSE_ID] }, "ID"));
    expect(byName.tracks.map((track) => track.name).sort()).toEqual(["Drums", "Lead", "Piano"]);
    expect(byId.tracks.map((track) => track.name).sort()).toEqual([DRUMS_ID, LEAD_ID, PIANO_ID].sort());
    expect(byId.tracks.map((track) => track.notes.length)).toEqual(byName.tracks.map((track) => track.notes.length));
});

test("an intent exported from a gliding section keeps the tempos it has in the song", () => {
    const model = clone(makeComposition());
    model.songBlocks.find((section) => section.songBlockId === VERSE_ID)!.bpmEnd = 60;
    // The verse melody starts at eighth 8 (bar two) and runs to the end of the verse's four bars.
    const song = new Midi(renderComposition(model).midi);
    const alone = new Midi(exportMidi(model, { kind: "INTENT", intentId: "verse-melody" }));

    const start = eighthNotesToTicks(8);
    const songTempos = song.header.tempos.filter((tempo) => tempo.ticks >= start && tempo.ticks < 16 * PPQ)
        .map((tempo) => [tempo.ticks - start, Math.round(tempo.bpm * 100) / 100]);
    const aloneTempos = alone.header.tempos.map((tempo) => [tempo.ticks, Math.round(tempo.bpm * 100) / 100]);
    expect(aloneTempos).toEqual(songTempos);
    expect(aloneTempos[0]).toEqual([0, 104]);
});

test("a song with one tempo has one tempo in its file", () => {
    const midi = new Midi(renderComposition(makeComposition()).midi);
    expect(midi.header.tempos.map((tempo) => [tempo.ticks, Math.round(tempo.bpm)])).toEqual([[0, 120]]);
});

test("a section can move to another key: its chords and key are heard transposed", () => {
    const pitchClassesOf = (model: ReturnType<typeof makeComposition>) => {
        const chords = buildScore(model).sections[0].intents.find((intent) => intent.intentId === "verse-chords")!;
        return new Set(chords.events.filter((event) => event.tick < 4 * PPQ).map((event) => event.pitch % 12));
    };
    const plain = makeComposition();
    const upAStep = clone(makeComposition());
    upAStep.songBlocks.find((section) => section.songBlockId === VERSE_ID)!.transpose = 2;

    // The first bar is C major; up a whole step it is D major.
    expect([...pitchClassesOf(plain)].sort((a, b) => a - b)).toEqual([0, 4, 7]);
    expect([...pitchClassesOf(upAStep)].sort((a, b) => a - b)).toEqual([2, 6, 9]);
    // The chorus, not transposed, is the same either way.
    const chorusOf = (model: ReturnType<typeof makeComposition>) => JSON.stringify(buildScore(model).sections[1].intents);
    expect(chorusOf(upAStep)).toEqual(chorusOf(plain));
});

test.each([
    ["a tempo of zero", (section: CompositionModel["songBlocks"][number]) => { section.bpm = 0; }],
    ["an ending tempo below zero", (section: CompositionModel["songBlocks"][number]) => { section.bpmEnd = -10; }],
    ["a transposition past an octave", (section: CompositionModel["songBlocks"][number]) => { section.transpose = 13; }],
    ["a fractional transposition", (section: CompositionModel["songBlocks"][number]) => { section.transpose = 1.5; }],
])("a section with %s is refused", (_name, mutate) => {
    const model = clone(makeComposition());
    mutate(model.songBlocks[0]);
    expect(() => renderComposition(model)).toThrow(EngineInputError);
});

test("odd meters render", () => {
    for (const timeSignature of ["3/4", "6/8", "7/8", "5/4"]) {
        const model = makeComposition(timeSignature);
        expect(() => renderComposition(model)).not.toThrow();
    }
});

test.each([
    ["an unknown technique", (m: ReturnType<typeof makeComposition>) => { (m.songBlocks[0].instrumentTracks[PIANO_ID][0] as { algorithmType: string }).algorithmType = "nope"; }],
    ["a technique of the wrong type", (m: ReturnType<typeof makeComposition>) => { (m.songBlocks[0].instrumentTracks[LEAD_ID][0] as { algorithmType: string }).algorithmType = RhythmTechnique.CHORDS; }],
    ["a missing seed", (m: ReturnType<typeof makeComposition>) => { delete (m.songBlocks[0].instrumentTracks[PIANO_ID][0].algorithmOptions as { seed?: number }).seed; }],
    ["a zero duration", (m: ReturnType<typeof makeComposition>) => { m.songBlocks[0].instrumentTracks[PIANO_ID][0].durationInEightNotes = 0; }],
    ["an unknown section", (m: ReturnType<typeof makeComposition>) => { m.songFramework.songBlockIds.push("ghost"); }],
    ["an unknown chord", (m: ReturnType<typeof makeComposition>) => { m.chordProgressions[0].chordSequence[0].chordType = "zzz"; }],
    ["a drum intent on a piano", (m: ReturnType<typeof makeComposition>) => { m.songBlocks[0].instrumentTracks[PIANO_ID].push(intent(MusicIntent.DRUM_KIT, "groove", 0, 8, 1, "wrong")); }],
])("%s is refused as bad input", (_name, mutate) => {
    const model = clone(makeComposition());
    mutate(model);
    expect(() => renderComposition(model)).toThrow(EngineInputError);
});

test("export of an unknown intent is refused", () => {
    expect(() => exportMidi(makeComposition(), { kind: "INTENT", intentId: "ghost" })).toThrow(EngineInputError);
    expect(() => exportMidi(makeComposition(), { kind: "SECTION", sectionIds: ["ghost"] })).toThrow(EngineInputError);
    expect(VERSE_ID).toBe("verse");
});

describe("renderOpening", () => {
    const notesOf = (bytes: Uint8Array) => new Midi(bytes).tracks.map((track) => [track.name, track.notes.map((note) => [note.ticks, note.midi, note.durationTicks, note.velocity])]);

    test("the whole song is the song", () => {
        const model = makeComposition();
        const whole = renderOpening(model, model.songFramework.songBlockIds.length);
        expect(whole.midi).toEqual(renderComposition(model).midi);
        expect(whole.ppq).toBe(PPQ);
    });

    test("an opening plays as it does in the song, and ends where the next section starts", () => {
        const model = makeComposition();
        const sections = buildScore(model).sections;
        const opening = renderOpening(model, 1);
        expect(opening.lengthTicks).toBe(sections[0].endTick);
        expect(Object.keys(opening.instrumentTracks).sort()).toEqual(model.instruments.map((instrument) => instrument.instrumentId).sort());

        const inSong = notesOf(renderComposition(model).midi).map(([name, notes]) => [name, (notes as number[][]).filter((note) => note[0] < sections[0].endTick)]);
        expect(notesOf(opening.midi)).toEqual(inSong);
    });

    test("refuses a count the song does not have", () => {
        const model = makeComposition();
        for (const count of [0, -1, 1.5, model.songFramework.songBlockIds.length + 1]) {
            expect(() => renderOpening(model, count)).toThrow(EngineInputError);
        }
    });
});
