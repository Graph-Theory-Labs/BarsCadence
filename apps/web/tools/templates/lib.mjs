/**
 * The pieces every template is built from. Ids and seeds are derived from
 * names, so a template is the same file every time it is generated and a
 * change to one block leaves every other block's music alone.
 */
import * as crypto from "node:crypto";

/** Block lengths in eighth notes, in 4/4. A template in another meter uses the `bars` it is given. */
export const FOUR_BARS = 32;
export const EIGHT_BARS = 64;

/** One bar of a meter as the note values a chord carries, largest first: 3/4 is a half and a quarter. */
function barDuration(timeSignature) {
    const [beats, unit] = timeSignature.split("/").map(Number);
    let eighths = beats * 8 / unit;
    const duration = [];
    for (const [value, length] of [["1", 8], ["2", 4], ["4", 2], ["8", 1]]) {
        while (eighths >= length) {
            duration.push(value);
            eighths -= length;
        }
    }
    return duration;
}

/**
 * `timeSignature` sets the song's meter; a chord lasts a bar of it unless it says otherwise. `drummer` is every
 * groove's drummer, "played" or "programmed", and `fillsFrom` where its fills come from, "built" or "library";
 * each is the engine's default when left out.
 */
export function createTemplate(templateName, { timeSignature = "4/4", drummer, fillsFrom } = {}) {
    const [beats, unit] = timeSignature.split("/").map(Number);
    /** A length of whole bars, in the eighth notes blocks are measured in. */
    const bars = (count) => count * beats * 8 / unit;

    // Ids and seeds come from names, so two things given one name would share an id and a seed; a script that
    // does that stops here rather than writing a template where they do.
    const named = new Set();
    const uuidFor = (name) => {
        if (named.has(name)) {
            throw new Error(`the ${templateName} template names two things "${name}": ids and seeds come from names, so each needs its own`);
        }
        named.add(name);
        const h = crypto.createHash("sha256").update(`${templateName}:${name}`).digest("hex");
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    };
    const seedFor = (id) => crypto.createHash("sha256").update(id).digest().readUInt32BE(0) & 0x7fffffff;

    const instruments = [];
    const progressions = [];
    const sections = [];

    const instrument = (name, samplerDeviceId, low, high, volume = 55) => {
        const model = {
            uiData: { samplerDeviceOptions: { samplerDeviceId, volumePercentage: volume, deviceName: "", synthDeviceId: "" } },
            instrumentType: "INSTRUMENT",
            gamutDefinition: { lowerBound: low, upperBound: high },
            instrumentShortName: name,
            instrumentId: uuidFor("instrument:" + name),
        };
        instruments.push(model);
        return model.instrumentId;
    };
    const drumKit = (name = "Drums", volume = 65) => {
        const model = {
            uiData: { samplerDeviceOptions: { samplerDeviceId: "drumkit_v6", volumePercentage: volume, deviceName: "", synthDeviceId: "" } },
            instrumentType: "DRUM_KIT",
            drumKitMapId: "GENERAL_MIDI",
            instrumentShortName: name,
            instrumentId: uuidFor("instrument:" + name),
        };
        instruments.push(model);
        return model.instrumentId;
    };

    const chord = (tonicNote, chordType, duration = barDuration(timeSignature)) => ({ tonicNote, chordType, duration, rootNote: "" });
    const progression = (name, tonic, scale, chords) => {
        const model = {
            chordProgressionId: uuidFor("progression:" + name),
            chordProgressionMetadata: { tonic, scale, shortName: name },
            chordSequence: chords,
        };
        progressions.push(model);
        return model.chordProgressionId;
    };

    const block = (type, technique, start, duration, name, options) => {
        const intentBlockId = uuidFor("intent:" + name);
        return { intentBlockId, type, startingEightNoteNumber: start, durationInEightNotes: duration,
            algorithmType: technique, algorithmOptions: { seed: seedFor(intentBlockId), ...options } };
    };

    // One helper per technique; `name` must be unique within the template.
    const t = {
        groove: (name, start, duration, options) => block("DRUM_KIT", "groove", start, duration, name,
            { genre: "rock", intensity: 5, complexity: 4, fills: "section", humanize: "on", ...(drummer ? { drummer } : {}), ...(fillsFrom ? { fillsFrom } : {}), ...options }),
        bass: (name, start, duration, options) => block("RHYTHM", "bass-line", start, duration, name,
            { style: "roots", lockToKick: "on", complexity: 3, legato: 7, dynamics: 5, ...options }),
        chords: (name, start, duration, options) => block("RHYTHM", "chords", start, duration, name,
            { density: 5, syncopation: 3, legato: 7, dynamics: 5, register: "mid", ...options }),
        chordArpeggio: (name, start, duration, options) => block("RHYTHM", "chord-arpeggio", start, duration, name,
            { pulse: "eighths", direction: "up", octaves: "1", legato: 5, dynamics: 5, register: "mid", ...options }),
        pedal: (name, start, duration, options) => block("RHYTHM", "pedal-tone", start, duration, name,
            { source: "tonic", pulse: "eighths", octave: "fixed", register: "low", legato: 6, dynamics: 5, ...options }),
        melody: (name, start, duration, options) => block("LEAD", "melody", start, duration, name,
            { speed: 5, syncopation: 3, complexity: 5, repeatability: 6, range: 5, legato: 7, dynamics: 5, ...options }),
        counter: (name, start, duration, options) => block("LEAD", "counter-melody", start, duration, name,
            { speed: 4, independence: 7, complexity: 4, range: 4, legato: 8, dynamics: 5, ...options }),
        response: (name, start, duration, options) => block("LEAD", "response", start, duration, name,
            { style: "riff", answers: "halves", legato: 5, dynamics: 5, double: "off", register: "mid", ...options }),
        riff: (name, start, duration, options) => block("LEAD", "riff", start, duration, name,
            { speed: 7, syncopation: 6, grit: 5, legato: 4, dynamics: 5, ...options }),
        stabs: (name, start, duration, options) => block("RHYTHM", "stabs", start, duration, name,
            { density: 4, syncopation: 7, voicing: "chord", lock: "on", legato: 2, dynamics: 5, register: "mid", double: "off", ...options }),
        sequence: (name, start, duration, options) => block("RHYTHM", "sequence", start, duration, name,
            { pulse: "sixteenths", shape: "octaves", octaves: "2", rests: 2, legato: 4, dynamics: 5, register: "mid", double: "off", ...options }),
        accompaniment: (name, start, duration, options) => block("RHYTHM", "accompaniment", start, duration, name,
            { style: "strum", activity: 5, legato: 6, dynamics: 5, register: "mid", ...options }),
        voices: (name, start, duration, options) => block("RHYTHM", "voices", start, duration, name,
            { voices: "4", motion: 3, legato: 9, dynamics: 5, register: "mid", ...options }),
        arpeggio: (name, start, duration, options) => block("LEAD", "arpeggio", start, duration, name,
            { pulse: "eighths", direction: "up", octaves: "1", legato: 5, dynamics: 5, ...options }),
    };

    /** `feel` overrides the song's feel for this section alone. */
    const section = (name, sectionType, progressionIds, tracks, { feel } = {}) => {
        const model = { songBlockId: uuidFor("section:" + name), songBlockShortName: name, sectionType, progressionIds,
            instrumentTracks: tracks, ...(feel ? { feel } : {}) };
        sections.push(model);
        return model.songBlockId;
    };

    /**
     * The finished composition model. `order` lists section ids; a repeated id is a repeated section.
     * `expression` is how much the band shapes its loudness, 0 to 10, by the genre's habits. `harmony` is how
     * the band reads the chords, `themes` whether the melodies share and develop the song's hook, and `arrangement`
     * whether its energy shapes how busy and wide each section plays; each is the engine's default when left out.
     */
    const song = ({ name, bpm, tonic, scale, order, feel = "straight", expression, harmony, themes, arrangement, description = "" }) => ({
        songFramework: {
            songFrameworkShortName: name,
            songDescription: description,
            instrumentIds: instruments.map((i) => i.instrumentId),
            songBlockIds: order,
            chordProgressions: progressions.map((p) => p.chordProgressionId),
            songFrameworkMetadata: { bpm, timeSignature, tonicNote: tonic, scale, feel, ...(expression !== undefined ? { expression } : {}),
                ...(harmony ? { harmony } : {}), ...(themes ? { themes } : {}), ...(arrangement ? { arrangement } : {}) },
            drumKitMaps: {},
        },
        instruments,
        chordProgressions: progressions,
        songBlocks: sections,
    });

    return { instrument, drumKit, chord, progression, section, song, t, bars };
}
