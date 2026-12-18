'use strict';

import { MusicIntent } from "../structure/MusicIntent";
import { DrumKitTechnique, MelodyTechnique, RhythmTechnique, TechniqueId } from "./TechniqueId";

/**
 * What the intent editor shows for a technique: its name, its blurb, and the
 * controls for its options. This is presentation only. How an option changes
 * the music is the engine's business and stays in the music framework, which
 * checks at test time that it implements exactly the techniques listed here.
 */

export enum OptionFieldType {
    SLIDER = "SLIDER",
    SELECT = "SELECT",
}

export interface SliderOptionField {
    type: OptionFieldType.SLIDER;
    key: string;
    label: string;
    tooltip: string;
    min: number;
    max: number;
    step: number;
    defaultValue: number;
}

export interface SelectOption {
    value: string;
    label: string;
    description?: string;
    /** Offered only in a song in this meter, e.g. a drum pattern that is a bar of 3/4. */
    meter?: string;
}

export interface SelectOptionField {
    type: OptionFieldType.SELECT;
    key: string;
    label: string;
    tooltip: string;
    options: SelectOption[];
    defaultValue: string;
}

export type OptionField = SliderOptionField | SelectOptionField;

export interface TechniqueSchema {
    id: TechniqueId;
    intentType: MusicIntent;
    displayName: string;
    description: string;
    options: OptionField[];
}

function slider(key: string, label: string, tooltip: string, defaultValue: number): SliderOptionField {
    return { type: OptionFieldType.SLIDER, key, label, tooltip, min: 1, max: 10, step: 1, defaultValue };
}

function select(key: string, label: string, tooltip: string, options: SelectOption[], defaultValue: string): SelectOptionField {
    return { type: OptionFieldType.SELECT, key, label, tooltip, options, defaultValue };
}

export const GENRE_OPTIONS: SelectOption[] = [
    { value: "rock", label: "Rock" },
    { value: "pop", label: "Pop" },
    { value: "funk", label: "Funk" },
    { value: "hip-hop", label: "Hip-Hop" },
    { value: "jazz", label: "Jazz" },
    { value: "latin", label: "Latin" },
    { value: "metal", label: "Metal" },
    { value: "electronic", label: "Electronic" },
];

const ON_OFF: SelectOption[] = [
    { value: "on", label: "On" },
    { value: "off", label: "Off" },
];

const DYNAMICS = slider("dynamics", "Dynamics",
    "How much louder the strong beats are than the weak ones.", 5);

/** Doubling a line in octaves is how a section is made to sound bigger without another part writing its own notes. */
const DOUBLE = select("double", "Octaves", "Doubles every note an octave away, a little softer, where the instrument has the room.", [
    { value: "off", label: "Single" },
    { value: "up", label: "With the octave above" },
    { value: "down", label: "With the octave below" },
    { value: "both", label: "With both octaves" },
], "off");

const IDIOM = select("idiom", "Idiom", "The language the line speaks: which notes it passes through between the chord tones, and the figures it reaches for.", [
    { value: "diatonic", label: "The key", description: "The key's scale and the chord's tones" },
    { value: "pentatonic", label: "Pentatonic", description: "The five-note scale that makes a pop or rock hook singable" },
    { value: "blues", label: "Blues", description: "Blue notes, a flat third bent up into the major third, the seventh leaned on" },
    { value: "bebop", label: "Bebop", description: "Chromatic passing tones, targets enclosed from above and below" },
    { value: "spanish", label: "Spanish", description: "The Phrygian dominant's flat second and sixth, landings turned from above" },
], "diatonic");

const ORNAMENTS = select("ornaments", "Ornaments", "How the line decorates its notes, written as notes so an exported file carries them.", [
    { value: "none", label: "None", description: "The notes as the line chose them" },
    { value: "classical", label: "Classical", description: "Trills on long notes, turns, mordents on the strong beats" },
    { value: "folk", label: "Folk", description: "Grace-note flicks into the beats, cuts between repeated notes" },
    { value: "slides", label: "Slides", description: "Slides up into notes after a rest, falls off the long notes that end phrases" },
], "none");

const BENDS = select("bends", "Bends", "How the line bends its notes as a string or a voice does, written as MIDI pitch bend.", [
    { value: "none", label: "None", description: "Every note at its pitch" },
    { value: "vibrato", label: "Vibrato", description: "Long notes waver once they have sounded a while" },
    { value: "bends", label: "Bends and vibrato", description: "Notes on the beat reached from below are scooped up into, and long notes waver" },
], "none");

const REGISTER: OptionField[] = [
    select("register", "Register", "Where in the instrument's range the notes sit.", [
        { value: "low", label: "Low" },
        { value: "mid", label: "Middle" },
        { value: "high", label: "High" },
    ], "mid"),
];

const ARPEGGIO_OPTIONS: OptionField[] = [
    select("pulse", "Pulse", "How fast the arpeggio runs.", [
        { value: "eighths", label: "Eighth notes" },
        { value: "sixteenths", label: "Sixteenth notes" },
        { value: "triplets", label: "Triplets" },
    ], "eighths"),
    select("direction", "Direction", "The order the chord tones come in.", [
        { value: "up", label: "Up" },
        { value: "down", label: "Down" },
        { value: "up-down", label: "Up and down" },
        { value: "random", label: "Random", description: "A seeded shuffle, the same every time" },
    ], "up"),
    select("octaves", "Span", "How many octaves the arpeggio covers.", [
        { value: "1", label: "One octave" },
        { value: "2", label: "Two octaves" },
    ], "1"),
    slider("legato", "Legato", "How long each note rings.", 5),
    DYNAMICS,
    DOUBLE,
];

/**
 * A sequencer's cell: a shape the line keeps whatever the chord is, rather
 * than the chord's tones in order. It is what drives an electronic track,
 * and what an arpeggio is not: the shape runs on through a chord change
 * instead of starting again from the new chord's root.
 */
const SEQUENCE_OPTIONS: OptionField[] = [
    select("pulse", "Pulse", "How fast the cell runs.", [
        { value: "eighths", label: "Eighth notes" },
        { value: "sixteenths", label: "Sixteenth notes" },
        { value: "triplets", label: "Triplets" },
    ], "sixteenths"),
    select("shape", "Shape", "The cell the line repeats, in the chord's tones.", [
        { value: "up", label: "Climbing", description: "Root, third, fifth, octave" },
        { value: "down", label: "Falling", description: "The same, from the top" },
        { value: "octaves", label: "Root and octave", description: "Root, fifth, root, octave: the driving one" },
        { value: "zigzag", label: "Zigzag", description: "Up two, back one, and on up" },
        { value: "seeded", label: "Seeded", description: "A cell of its own, the same every time" },
    ], "octaves"),
    select("octaves", "Span", "How many octaves the cell covers.", [
        { value: "1", label: "One octave" },
        { value: "2", label: "Two octaves" },
    ], "2"),
    slider("rests", "Rests", "How many steps of the cell fall silent, which is what gives a sequence its gaps.", 2),
    slider("legato", "Legato", "How long each note rings.", 4),
    DYNAMICS,
    DOUBLE,
];

/**
 * Every beat in the engine's pattern library, by name. The engine tests keep
 * this list and the library the same, so a template or a user can ask for a
 * beat by name and get exactly that one. A beat is a bar of one meter and
 * is only offered, and only played, in a song in that meter; elsewhere the
 * genre and intensity choose.
 */
export const DRUM_PATTERN_OPTIONS : SelectOption[] = [
    { value: "auto", label: "Auto", description: "Chosen by genre and intensity" },
    { value: "rock basic", label: "Rock: basic", meter: "4/4" },
    { value: "rock standard", label: "Rock: standard", meter: "4/4" },
    { value: "rock driving", label: "Rock: driving", meter: "4/4" },
    { value: "rock halftime", label: "Rock: halftime", meter: "4/4" },
    { value: "rock pushed", label: "Rock: pushed", meter: "4/4" },
    { value: "rock ride", label: "Rock: ride", meter: "4/4" },
    { value: "pop basic", label: "Pop: basic", meter: "4/4" },
    { value: "pop lifted", label: "Pop: lifted", meter: "4/4" },
    { value: "pop rim verse", label: "Pop: rim verse", meter: "4/4" },
    { value: "pop halftime", label: "Pop: halftime", meter: "4/4" },
    { value: "pop four", label: "Pop: four", meter: "4/4" },
    { value: "funk one", label: "Funk: one", meter: "4/4" },
    { value: "funk tight", label: "Funk: tight", meter: "4/4" },
    { value: "funk sixteenths", label: "Funk: sixteenths", meter: "4/4" },
    { value: "funk broken", label: "Funk: broken", meter: "4/4" },
    { value: "hip-hop laid back", label: "Hip-hop: laid back", meter: "4/4" },
    { value: "hip-hop bounce", label: "Hip-hop: bounce", meter: "4/4" },
    { value: "hip-hop rim", label: "Hip-hop: rim", meter: "4/4" },
    { value: "hip-hop boom bap", label: "Hip-hop: boom bap", meter: "4/4" },
    { value: "hip-hop rolling hats", label: "Hip-hop: rolling hats", meter: "4/4" },
    { value: "jazz ride", label: "Jazz: ride", meter: "4/4" },
    { value: "jazz driving", label: "Jazz: driving", meter: "4/4" },
    { value: "jazz brushes", label: "Jazz: brushes", meter: "4/4" },
    { value: "jazz two feel", label: "Jazz: two feel", meter: "4/4" },
    { value: "jazz bossa", label: "Jazz: bossa", meter: "4/4" },
    { value: "latin tumbao", label: "Latin: tumbao", meter: "4/4" },
    { value: "latin songo", label: "Latin: songo", meter: "4/4" },
    { value: "latin bossa", label: "Latin: bossa", meter: "4/4" },
    { value: "latin cha-cha", label: "Latin: cha-cha", meter: "4/4" },
    { value: "latin mambo", label: "Latin: mambo", meter: "4/4" },
    { value: "metal eighths", label: "Metal: eighths", meter: "4/4" },
    { value: "metal double", label: "Metal: double", meter: "4/4" },
    { value: "metal halftime", label: "Metal: halftime", meter: "4/4" },
    { value: "metal gallop", label: "Metal: gallop", meter: "4/4" },
    { value: "metal blast", label: "Metal: blast", meter: "4/4" },
    { value: "four on the floor", label: "Electronic: four on the floor", meter: "4/4" },
    { value: "four on the floor busy", label: "Electronic: four on the floor busy", meter: "4/4" },
    { value: "downtempo", label: "Electronic: downtempo", meter: "4/4" },
    { value: "breakbeat", label: "Electronic: breakbeat", meter: "4/4" },
    { value: "techno", label: "Electronic: techno", meter: "4/4" },
    { value: "two basic", label: "Rock: basic", meter: "2/4" },
    { value: "two driving", label: "Rock: driving", meter: "2/4" },
    { value: "polka", label: "Pop: polka", meter: "2/4" },
    { value: "samba", label: "Latin: samba", meter: "2/4" },
    { value: "waltz", label: "Pop: waltz", meter: "3/4" },
    { value: "rock three", label: "Rock: three", meter: "3/4" },
    { value: "rock three driving", label: "Rock: three driving", meter: "3/4" },
    { value: "jazz waltz", label: "Jazz: waltz", meter: "3/4" },
    { value: "metal three", label: "Metal: three", meter: "3/4" },
    { value: "electronic three", label: "Electronic: three", meter: "3/4" },
    { value: "five basic", label: "Rock: basic", meter: "5/4" },
    { value: "five driving", label: "Rock: driving", meter: "5/4" },
    { value: "five jazz", label: "Jazz: ride", meter: "5/4" },
    { value: "five metal", label: "Metal: eighths", meter: "5/4" },
    { value: "six eight ballad", label: "Pop: ballad", meter: "6/8" },
    { value: "six eight rock", label: "Rock: standard", meter: "6/8" },
    { value: "six eight heavy", label: "Metal: heavy", meter: "6/8" },
    { value: "six eight jazz", label: "Jazz: ride", meter: "6/8" },
    { value: "six eight bell", label: "Latin: bell", meter: "6/8" },
    { value: "seven basic", label: "Rock: basic", meter: "7/8" },
    { value: "seven driving", label: "Metal: driving", meter: "7/8" },
    { value: "seven groove", label: "Funk: groove", meter: "7/8" },
    { value: "twelve eight blues", label: "Rock: slow blues", meter: "12/8" },
    { value: "twelve eight shuffle", label: "Rock: shuffle", meter: "12/8" },
    { value: "twelve eight ballad", label: "Pop: ballad", meter: "12/8" },
    { value: "twelve eight jazz", label: "Jazz: ride", meter: "12/8" },
    { value: "twelve eight afro", label: "Latin: afro bell", meter: "12/8" },
    { value: "twelve eight heavy", label: "Metal: heavy", meter: "12/8" },
    { value: "twelve eight palmas", label: "Latin: palmas", meter: "12/8" },
    { value: "twelve eight compas", label: "Latin: compás", meter: "12/8" },
];

export const TECHNIQUE_SCHEMAS: TechniqueSchema[] = [
    {
        id: MelodyTechnique.MELODY,
        intentType: MusicIntent.LEAD,
        displayName: "Melody",
        description: "A line built from a motif, shaped over the block, that lands on the chords",
        options: [
            slider("speed", "Speed", "How many notes per bar.", 5),
            slider("syncopation", "Syncopation", "How often notes land off the beat.", 3),
            slider("complexity", "Complexity", "How the notes between the chord tones move: repeats and chord tones at the low end, passing tones, chromatic steps and leaps at the high end.", 5),
            slider("repeatability", "Repeatability", "How literally the motif repeats from bar to bar.", 6),
            slider("range", "Range", "How far the line rises and falls.", 5),
            slider("legato", "Legato", "How long each note rings.", 7),
            DYNAMICS,
            DOUBLE,
            IDIOM,
            ORNAMENTS,
            BENDS,
            select("theme", "Theme", "Whether this melody takes up the song's hook or verse theme when the song's themes are shared, as its section's type asks. The first chorus melody is where the hook comes from, the first verse melody the verse theme.", [
                { value: "song", label: "The song's" },
                { value: "own", label: "Its own" },
            ], "song"),
        ],
    },
    {
        id: MelodyTechnique.COUNTER_MELODY,
        intentType: MusicIntent.LEAD,
        displayName: "Counter Melody",
        description: "A second line against a melody playing at the same time: moving the other way, in its gaps",
        options: [
            slider("speed", "Speed", "How many notes per bar.", 4),
            slider("independence", "Independence", "How much the line avoids the other melody's rhythm and direction.", 7),
            slider("complexity", "Complexity", "How the notes between the chord tones move.", 4),
            slider("range", "Range", "How far the line rises and falls.", 4),
            slider("legato", "Legato", "How long each note rings.", 8),
            DYNAMICS,
            IDIOM,
            ORNAMENTS,
            BENDS,
        ],
    },
    {
        id: MelodyTechnique.RESPONSE,
        intentType: MusicIntent.LEAD,
        displayName: "Response",
        description: "Answers the melody in its gaps: echoing what it just sang, or punching a riff of its own",
        options: [
            select("style", "Style", "What the answer is.", [
                { value: "riff", label: "Riff", description: "One short figure of its own in every gap, as a horn section punches between a singer's lines" },
                { value: "echo", label: "Echo", description: "What the melody just sang, sung again on the chord under the answer, as a choir answers a leader" },
            ], "riff"),
            select("answers", "Answers", "Where it answers. Trading halves, the melody sings the first half of each phrase and leaves the second to the answer. Otherwise it answers the gaps the melody leaves on its own: a beat or more where no line starts a note.", [
                { value: "halves", label: "Trade halves", description: "The melody calls for half of each phrase; the answer takes the rest" },
                { value: "phrases", label: "Phrase ends", description: "Only the melody's own gaps where a phrase closes" },
                { value: "gaps", label: "Every gap", description: "Wherever the melody leaves room" },
            ], "halves"),
            slider("legato", "Legato", "How long each note rings.", 5),
            DYNAMICS,
            DOUBLE,
        ].concat(REGISTER),
    },
    {
        id: MelodyTechnique.RIFF,
        intentType: MusicIntent.LEAD,
        displayName: "Riff",
        description: "A short, driving figure on the root and fifth, repeated bar after bar",
        options: [
            slider("speed", "Speed", "How many notes per bar.", 7),
            slider("syncopation", "Syncopation", "How often notes land off the beat.", 6),
            slider("grit", "Grit", "How many chromatic approaches and slides the riff gets.", 5),
            slider("legato", "Legato", "How long each note rings.", 4),
            DYNAMICS,
            DOUBLE,
        ],
    },
    {
        id: MelodyTechnique.ARPEGGIO,
        intentType: MusicIntent.LEAD,
        displayName: "Arpeggio",
        description: "The chord tones one after another, in a steady pulse",
        options: ARPEGGIO_OPTIONS,
    },
    {
        id: RhythmTechnique.CHORDS,
        intentType: MusicIntent.RHYTHM,
        displayName: "Chords",
        description: "The chord progression, voiced and played in a rhythm",
        options: [
            slider("density", "Density", "How many hits per bar, from one held chord to a busy strum.", 5),
            slider("syncopation", "Syncopation", "How often hits land off the beat.", 3),
            slider("legato", "Legato", "How long each chord rings: short stabs to fully held.", 7),
            DYNAMICS,
            ...REGISTER,
        ],
    },
    {
        id: RhythmTechnique.BASS_LINE,
        intentType: MusicIntent.RHYTHM,
        displayName: "Bass Line",
        description: "Roots and chord tones at the bottom of the instrument",
        options: [
            select("style", "Style", "What the bass plays between chord changes.", [
                { value: "roots", label: "Roots", description: "The root on the strong beats" },
                { value: "root-fifth", label: "Root and Fifth", description: "Alternating root and fifth on every beat" },
                { value: "walking", label: "Walking", description: "Chord tones on every beat, stepping into the next chord" },
                { value: "driving", label: "Driving", description: "The root on every eighth note" },
            ], "roots"),
            select("lockToKick", "Lock to Kick", "Land the notes on the drum kit's kick hits when there are drums.", ON_OFF, "on"),
            slider("complexity", "Complexity", "How often the line adds passing tones and octave jumps.", 3),
            slider("legato", "Legato", "How long each note rings.", 7),
            DYNAMICS,
        ],
    },
    {
        id: RhythmTechnique.ARPEGGIO,
        intentType: MusicIntent.RHYTHM,
        displayName: "Arpeggio",
        description: "The chord tones one after another, in a steady pulse",
        options: ARPEGGIO_OPTIONS.concat(REGISTER),
    },
    {
        id: RhythmTechnique.SEQUENCE,
        intentType: MusicIntent.RHYTHM,
        displayName: "Sequence",
        description: "A cell of chord tones repeated over and over, moved onto each chord as it passes",
        options: SEQUENCE_OPTIONS.concat(REGISTER),
    },
    {
        id: RhythmTechnique.STABS,
        intentType: MusicIntent.RHYTHM,
        displayName: "Stabs",
        description: "Short hits on one figure, which every other stabs part in the section hits with",
        options: [
            slider("density", "Density", "How many hits a bar the figure has.", 4),
            slider("syncopation", "Syncopation", "How far off the beat the hits land.", 7),
            select("voicing", "Voicing", "What each hit plays.", [
                { value: "chord", label: "The chord" },
                { value: "octaves", label: "Root and octave" },
                { value: "root", label: "The root", description: "For a bass or a low brass hitting with the rest" },
            ], "chord"),
            select("lock", "Lock", "Whether this part hits with the stabs already in the section, or plays a figure of its own.", [
                { value: "on", label: "With the others" },
                { value: "off", label: "Its own figure" },
            ], "on"),
            slider("legato", "Legato", "How short each hit is cut.", 2),
            DYNAMICS,
            DOUBLE,
        ].concat(REGISTER),
    },
    {
        id: RhythmTechnique.ACCOMPANIMENT,
        intentType: MusicIntent.RHYTHM,
        displayName: "Accompaniment",
        description: "The chords played in a style: strummed, fingerpicked, comped, a montuno, a skank, stride or an Alberti bass",
        options: [
            select("style", "Style", "How the chords are played.", [
                { value: "strum", label: "Strummed", description: "Guitar shapes, down and up strokes across the strings" },
                { value: "fingerpick", label: "Fingerpicked", description: "An alternating bass under the fingers picking the top strings" },
                { value: "jazz", label: "Jazz comping", description: "Rootless voicings on syncopated hits, pushing into the changes" },
                { value: "montuno", label: "Montuno", description: "The Latin piano figure: chord tones in octaves on a two-bar pattern" },
                { value: "skank", label: "Skank", description: "Short offbeat chops, as reggae and ska play them" },
                { value: "stride", label: "Stride / oom-pah", description: "Bass on the strong beats, the chord on the others" },
                { value: "alberti", label: "Alberti bass", description: "The chord broken low, high, middle, high" },
            ], "strum"),
            slider("activity", "Activity", "How busy the pattern is: more strokes, picks, hits or notes the higher it goes.", 5),
            slider("legato", "Legato", "How long each note rings.", 6),
            DYNAMICS,
        ].concat(REGISTER),
    },
    {
        id: RhythmTechnique.VOICES,
        intentType: MusicIntent.RHYTHM,
        displayName: "Voices",
        description: "Three or four independent voices led by the rules of counterpoint: a chorale, or lines moving between the chords",
        options: [
            select("voices", "Voices", "How many voices sing.", [
                { value: "4", label: "Four", description: "Bass, tenor, alto and soprano" },
                { value: "3", label: "Three", description: "Bass, alto and soprano" },
            ], "4"),
            slider("motion", "Motion", "How much the voices move between the chords: a chorale at the low end, re-voicing within long chords and passing tones in the middle, suspensions at the top.", 3),
            slider("legato", "Legato", "How long each note rings.", 9),
            DYNAMICS,
        ].concat(REGISTER),
    },
    {
        id: RhythmTechnique.PEDAL_TONE,
        intentType: MusicIntent.RHYTHM,
        displayName: "Pedal Tone",
        description: "One note held or repeated under the changing chords",
        options: [
            select("source", "Source", "Which note the pedal is.", [
                { value: "tonic", label: "Tonic", description: "The key's tonic, whatever the chord" },
                { value: "root", label: "Chord Root", description: "Follows the root of each chord" },
                { value: "fifth", label: "Fifth", description: "The key's fifth, whatever the chord" },
            ], "tonic"),
            select("pulse", "Pulse", "How often the pedal is struck.", [
                { value: "held", label: "Held", description: "Once per chord" },
                { value: "quarters", label: "Quarter notes" },
                { value: "eighths", label: "Eighth notes" },
                { value: "sixteenths", label: "Sixteenth notes" },
            ], "eighths"),
            select("octave", "Octave", "Whether the pedal stays put or alternates octaves.", [
                { value: "fixed", label: "Fixed" },
                { value: "alternating", label: "Alternating" },
            ], "fixed"),
            select("register", "Register", "Where in the instrument's range the pedal sits.", [
                { value: "low", label: "Low" },
                { value: "mid", label: "Middle" },
            ], "low"),
            slider("legato", "Legato", "How long each note rings.", 6),
            DYNAMICS,
        ],
    },
    {
        id: DrumKitTechnique.GROOVE,
        intentType: MusicIntent.DRUM_KIT,
        displayName: "Groove",
        description: "A beat in a genre, with fills at the ends of phrases",
        options: [
            select("genre", "Genre", "The style of beat.", GENRE_OPTIONS, "rock"),
            slider("intensity", "Intensity", "How hard and how busy the kit plays.", 5),
            slider("complexity", "Complexity", "How many ghost notes and variations the pattern gets.", 4),
            select("fills", "Fills", "Where the kit plays a fill.", [
                { value: "none", label: "None" },
                { value: "section", label: "Section ends" },
                { value: "phrase", label: "Every phrase end" },
            ], "section"),
            select("fillsFrom", "Fills from", "Where the fills come from: the pattern library, or built for each bar from fragments that run down the kit, busier and louder as they go.", [
                { value: "library", label: "The library", description: "A fill from the pattern library" },
                { value: "built", label: "Built from fragments", description: "A fragment a beat, down the toms, eighths to sixteenths, ending on an accent" },
            ], "library"),
            select("humanize", "Humanize", "Small, seeded variations in timing and loudness.", ON_OFF, "on"),
            select("drummer", "Drummer", "Programmed plays the beat exactly, bar after bar. Played sits in the genre's pocket (a laid-back snare in hip-hop, a ride on top of the beat in jazz), varies from bar to bar with ghost notes, a kick pushed ahead and an open hat lifting into the next phrase, and plays a bigger fill into a bigger section and a smaller one into a quieter one.", [
                { value: "programmed", label: "Programmed", description: "The beat exactly, bar after bar" },
                { value: "played", label: "Played", description: "In the genre's pocket, varying from bar to bar" },
            ], "programmed"),
            select("pattern", "Pattern", "A particular beat, or let the genre and intensity choose.", DRUM_PATTERN_OPTIONS, "auto"),
        ],
    },
];

const SCHEMAS_BY_ID: Map<string, TechniqueSchema> = new Map(
    TECHNIQUE_SCHEMAS.map((schema) => [schema.id, schema]));

export function getTechniqueSchema(id: string): TechniqueSchema | undefined {
    return SCHEMAS_BY_ID.get(id);
}

/** The techniques an intent of this type may use, in menu order. */
export function techniquesFor(intentType: MusicIntent): TechniqueSchema[] {
    return TECHNIQUE_SCHEMAS.filter((schema) => schema.intentType === intentType);
}

/** The first technique listed for an intent type: what a new intent gets. */
export function defaultTechniqueFor(intentType: MusicIntent): TechniqueSchema {
    const schema = techniquesFor(intentType)[0];
    if (!schema) {
        throw new Error(`no technique is defined for intent type ${intentType}`);
    }
    return schema;
}
