'use strict';

/**
 * The groups the picker lists under, in this order. Blank is the song with
 * nothing in it: it leads the list and is left out of the filters, since
 * picking a kind of music should not offer it.
 */
export enum TemplateCategory {
    BLANK = 'Blank',
    BAND = 'Band',
    JAZZ = 'Jazz',
    ELECTRONIC = 'Electronic',
    CINEMATIC = 'Cinematic',
    TRADITIONAL = 'Traditional',
}

export interface TemplateEntry {
    /** What LocalCompositions.create is given; "new" is the empty song. */
    id : string;
    name : string;
    /** One line, in the picker under the name and searched along with it. */
    description : string;
    category : TemplateCategory;
    /** Words worth finding it by that its name and description do not say. */
    tags : string[];
    bpm : number;
    timeSignature : string;
}

/**
 * Every song the picker can start from. A template is one entry here, its
 * generator in tools/templates, and its file in storage/templates; a test
 * keeps the three in step, so a template cannot be half added. The empty
 * song leads, and the rest read in the order they are written.
 */
export const TEMPLATE_CATALOGUE : TemplateEntry[] = [
    {
        id: 'new', name: 'Empty', description: 'Four silent bars to build on', category: TemplateCategory.BLANK,
        tags: ['blank', 'scratch', 'start'], bpm: 120, timeSignature: '4/4',
    },
    {
        id: 'rock', name: 'Rock', description: 'Guitars, a chorus that lifts, a bridge that changes beat',
        category: TemplateCategory.BAND, tags: ['guitar', 'band', 'drums'], bpm: 124, timeSignature: '4/4',
    },
    {
        id: 'pop', name: 'Pop', description: 'A bright verse and chorus with a hook on top',
        category: TemplateCategory.BAND, tags: ['radio', 'major', 'song'], bpm: 104, timeSignature: '4/4',
    },
    {
        id: 'metal', name: 'Metal', description: 'Low riffs, a heavy breakdown, no let up',
        category: TemplateCategory.BAND, tags: ['heavy', 'guitar', 'riff', 'minor'], bpm: 150, timeSignature: '4/4',
    },
    {
        id: 'funk', name: 'Funk', description: 'A tight groove, a walking bass and stabs',
        category: TemplateCategory.BAND, tags: ['groove', 'syncopation', 'bass'], bpm: 104, timeSignature: '4/4',
    },
    {
        id: 'blues', name: 'Blues', description: 'Twelve bars in twelve eight, shuffling',
        category: TemplateCategory.TRADITIONAL, tags: ['shuffle', 'twelve bar', 'guitar', 'swing'], bpm: 84, timeSignature: '12/8',
    },
    {
        id: 'prog', name: 'Prog', description: 'Seven eight, and a song that keeps moving',
        category: TemplateCategory.BAND, tags: ['odd meter', 'seven', 'complex'], bpm: 138, timeSignature: '7/8',
    },
    {
        id: 'jazz', name: 'Jazz', description: 'A swung head, walking bass and comped chords',
        category: TemplateCategory.JAZZ, tags: ['swing', 'walking', 'standard'], bpm: 132, timeSignature: '4/4',
    },
    {
        id: 'cooljazz', name: 'Cool Jazz', description: 'Five four, brushed and unhurried',
        category: TemplateCategory.JAZZ, tags: ['five four', 'odd meter', 'swing', 'minor'], bpm: 168, timeSignature: '5/4',
    },
    {
        id: 'electronic', name: 'Electronic', description: 'A club track: pad, build, drop, breakbeat',
        category: TemplateCategory.ELECTRONIC, tags: ['dance', 'synth', 'drop', 'four on the floor'], bpm: 124, timeSignature: '4/4',
    },
    {
        id: 'thegrid', name: 'The Grid', description: 'A light-cycle chase: one ostinato, brass stabs, filter sweeps',
        category: TemplateCategory.CINEMATIC, tags: ['cinematic', 'sequence', 'stabs', 'minor', 'score', 'synth', 'electronic'],
        bpm: 120, timeSignature: '4/4',
    },
    {
        id: 'rap', name: 'Rap', description: 'A sparse beat with room for a voice',
        category: TemplateCategory.ELECTRONIC, tags: ['hip hop', 'beat', 'sparse'], bpm: 88, timeSignature: '4/4',
    },
    {
        id: 'classical', name: 'Classical', description: 'A theme with episodes between its returns',
        category: TemplateCategory.TRADITIONAL, tags: ['piano', 'strings', 'rondo', 'orchestral'], bpm: 92, timeSignature: '4/4',
    },
    {
        id: 'ballad', name: 'Ballad', description: 'Slow six eight, piano and strings',
        category: TemplateCategory.TRADITIONAL, tags: ['slow', 'six eight', 'piano', 'quiet'], bpm: 105, timeSignature: '6/8',
    },
    {
        id: 'waltz', name: 'Waltz', description: 'Three four, turning',
        category: TemplateCategory.TRADITIONAL, tags: ['three four', 'dance', 'strings'], bpm: 156, timeSignature: '3/4',
    },
    {
        id: 'polka', name: 'Polka', description: 'Two four, an oompah and a trio',
        category: TemplateCategory.TRADITIONAL, tags: ['two four', 'dance', 'oompah', 'trio'], bpm: 132, timeSignature: '2/4',
    },
    {
        id: 'overgrown', name: 'Overgrown', description: 'A quiet score: fingerpicked guitar over a drone, no drums',
        category: TemplateCategory.CINEMATIC,
        tags: ['cinematic', 'score', 'guitar', 'acoustic', 'folk', 'minor', 'slow', 'sparse', 'ambient', 'soundtrack'],
        bpm: 72, timeSignature: '4/4',
    },
    {
        id: 'fallow', name: 'Fallow', description: "Overgrown's companion in three: fingerpicked guitar, a lone violin",
        category: TemplateCategory.CINEMATIC,
        tags: ['cinematic', 'score', 'guitar', 'violin', 'acoustic', 'folk', 'minor', 'slow', 'sparse', 'three four', 'waltz'],
        bpm: 80, timeSignature: '3/4',
    },
    {
        id: 'latin', name: 'Latin', description: 'Clave, congas and a montuno',
        category: TemplateCategory.TRADITIONAL, tags: ['clave', 'percussion', 'montuno', 'salsa'], bpm: 112, timeSignature: '4/4',
    },
    {
        id: 'flamenco', name: 'Flamenco', description: 'Bulería: a falseta, rasgueado, cajón and palmas on the compás',
        category: TemplateCategory.TRADITIONAL,
        tags: ['spanish', 'andalusian', 'phrygian', 'guitar', 'flute', 'twelve eight', 'compas', 'buleria', 'palmas', 'cajon', 'percussion'],
        bpm: 108, timeSignature: '12/8',
    },
];

/**
 * The templates a search finds: those in the chosen category, if any, whose
 * name, description, tags, tempo or meter contain every word typed. Words
 * rather than the whole string, so "slow six" finds the ballad however the
 * two are ordered, and every part of an entry is searched, so "5/4" and
 * "odd meter" both find Cool Jazz.
 */
export function findTemplates(query : string, category : TemplateCategory | null) : TemplateEntry[] {
    const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 0);
    return TEMPLATE_CATALOGUE.filter((entry) => {
        if (category !== null && entry.category !== category) {
            return false;
        }
        const haystack = [entry.name, entry.description, entry.category, ...entry.tags, `${entry.bpm} bpm`, entry.timeSignature]
            .join(' ').toLowerCase();
        return words.every((word) => haystack.includes(word));
    });
}

export interface TemplateGroup {
    category : TemplateCategory;
    entries : TemplateEntry[];
}

/**
 * The templates given, under the category each belongs to, in the order the
 * categories are written. A category nothing was found in is left out
 * rather than shown empty.
 */
export function groupTemplates(entries : TemplateEntry[]) : TemplateGroup[] {
    return Object.values(TemplateCategory)
        .map((category) => ({ category, entries: entries.filter((entry) => entry.category === category) }))
        .filter((group) => group.entries.length > 0);
}
