'use strict';

import { CompositionModel, MusicIntent, SectionType, SongBlockModel } from '@barscadence/barsdatamodels';
import { Interval, Note } from '@tonaljs/tonal';
import { randomFrom, songSeed, takeName } from './RadioStation';

/** A stretch of an endless song: a few sections that rise to a peak of their own, played on from the stretch before. */
export interface Cycle {
    /** Which of the song's cycles this is, counting from zero. */
    index : number;
    /** The cycle as a song of its own, to show and to keep. */
    composition : CompositionModel;
    /**
     * The cycle with the first section of the next one after it, which is what is rendered: the engine plays a
     * section into the one that follows (a fill, a build), so the cycle's last needs to see what is coming.
     */
    rendering : CompositionModel;
    /** How many sections of `rendering`, from the first, are the cycle's own. */
    sectionCount : number;
    /** The key the cycle is in, for showing. */
    tonic : string;
    bpm : number;
}

/**
 * The shapes a cycle takes: V a verse, C a chorus, M a bridge or a breakdown. Each ends on a chorus where it has
 * one, so the cycle's last chorus, which the engine plays as a song's peak, is where the cycle arrives.
 */
const SHAPES = ['VCVC', 'VCMC', 'VVCC', 'MVCC', 'VCVCMC', 'VCC', 'MVC'];

/** Semitones a cycle's key may move from the one before it, and how far from home the song may wander. */
const KEY_STEPS = [0, 0, 2, -2, 3, -3, 5, -5];
const KEY_REACH = 5;

/** How far a cycle's tempo may move from the one before it, and how far from the template's the song may drift. */
const TEMPO_STEP = 0.03;
const TEMPO_REACH = 0.1;

/**
 * A song with no end, made from a template. It plays in cycles: each is a
 * short song form (verses, choruses, a bridge or breakdown) that builds to
 * its own last chorus, and the next begins where it leaves off. Across
 * cycles the song keeps what makes it one song and changes the rest:
 *
 * - The chorus's melodies keep their seeds for the whole song, so its hook
 *   comes round again in every cycle, where the engine develops it as it
 *   does a chorus that repeats. Its drums and accompaniment are new takes.
 * - Verses, bridges and breakdowns are new takes in every cycle.
 * - The key wanders by steps, thirds and fourths around the template's,
 *   and the tempo drifts a little, each cycle from where the last one was.
 * - The template's intro opens the song, once. Its outro is never played.
 *
 * Every cycle is a function of the template, the song's seed and the
 * cycle's number, so cycle 40 is the same music whenever it is made, and
 * making it needs nothing from the 39 before it but their keys and tempos.
 */
export class EndlessSong {

    private readonly intro : SongBlockModel | null;

    private readonly verses : SongBlockModel[];

    private readonly choruses : SongBlockModel[];

    private readonly middles : SongBlockModel[];

    /** Each cycle's key, in semitones from the template's, and tempo, as a share of the template's; filled as far as asked. */
    private readonly keys : number[] = [0];

    private readonly tempos : number[] = [1];

    public constructor(private readonly template : CompositionModel, private readonly name : string, private readonly seed : number) {
        // Only sections with chords have anything to play.
        const playable = template.songBlocks.filter((section) => section.progressionIds.length > 0);
        const ofType = (...types : SectionType[]) => playable.filter((section) => types.includes(section.sectionType ?? SectionType.OTHER));
        this.intro = ofType(SectionType.INTRO)[0] ?? null;
        this.choruses = ofType(SectionType.CHORUS);
        this.middles = ofType(SectionType.BRIDGE, SectionType.BREAKDOWN);
        const verses = ofType(SectionType.VERSE, SectionType.OTHER);
        // A template with no verse plays whatever it has that is not a beginning or an ending.
        const body = playable.filter((section) => section.sectionType !== SectionType.INTRO && section.sectionType !== SectionType.OUTRO);
        this.verses = verses.length > 0 ? verses : body.length > 0 ? body : playable;
        if (this.verses.length === 0) {
            throw new Error(`The ${name} template has no section with chords to play`);
        }
    }

    /** What the song is called: its template and a short name for its seed. */
    public get title() : string {
        return `${this.name} ${takeName(this.seed)}`;
    }

    /**
     * The song's cycle at `index`. `attempt` asks for another take of the same cycle, for when the engine refuses
     * one: the first keeps the cycle's shape, key and tempo and draws its blocks again, and those after it play
     * the cycle in the template's own key as well.
     */
    public cycle(index : number, attempt : number = 0) : Cycle {
        const sections = this.sectionsOf(index, attempt);
        // The next cycle's first section, under a name of its own so it is no repeat of one of this cycle's.
        const ahead = this.sectionsOf(index + 1, 0)[0];
        const next : SongBlockModel = { ...ahead, songBlockId: `${ahead.songBlockId}~next` };

        const bpm = Math.round(this.template.songFramework.songFrameworkMetadata.bpm * this.tempoAt(index));
        const songOf = (order : SongBlockModel[], title : string) : CompositionModel => {
            const unique = order.filter((section, at) => order.findIndex((other) => other.songBlockId === section.songBlockId) === at);
            return {
                ...structuredClone({ ...this.template, songBlocks: [] }),
                songBlocks: structuredClone(unique),
                songFramework: {
                    ...structuredClone(this.template.songFramework),
                    songFrameworkShortName: title,
                    songDescription: 'Kept from the radio',
                    songBlockIds: order.map((section) => section.songBlockId),
                    songFrameworkMetadata: { ...structuredClone(this.template.songFramework.songFrameworkMetadata), bpm },
                },
            };
        };

        const key = attempt > 1 ? 0 : this.keyAt(index);
        const home = this.template.songFramework.songFrameworkMetadata.tonicNote;
        return {
            index,
            composition: songOf(sections, `${this.title}, part ${index + 1}`),
            rendering: songOf([...sections, next], this.title),
            sectionCount: sections.length,
            tonic: Note.pitchClass(Note.simplify(Note.transpose(home, Interval.fromSemitones(key)))) || home,
            bpm,
        };
    }

    /** The cycle's key, in semitones from the template's: the one before it moved by a step, kept within reach of home. */
    private keyAt(index : number) : number {
        while (this.keys.length <= index) {
            const at = this.keys.length;
            const random = randomFrom(songSeed(this.seed ^ 0x2545f491, at));
            const before = this.keys[at - 1];
            const step = KEY_STEPS[Math.floor(random() * KEY_STEPS.length)];
            this.keys.push(Math.abs(before + step) <= KEY_REACH ? before + step : before - step);
        }
        return this.keys[index];
    }

    private tempoAt(index : number) : number {
        while (this.tempos.length <= index) {
            const at = this.tempos.length;
            const random = randomFrom(songSeed(this.seed ^ 0x61c88647, at));
            const moved = this.tempos[at - 1] + (random() * 2 - 1) * TEMPO_STEP;
            this.tempos.push(Math.min(1 + TEMPO_REACH, Math.max(1 - TEMPO_REACH, moved)));
        }
        return this.tempos[index];
    }

    /** The cycle's sections in the order they play; a section that comes round again is the same object twice. */
    private sectionsOf(index : number, attempt : number) : SongBlockModel[] {
        const random = randomFrom(songSeed(this.seed ^ 0x3c6ef372, index));
        const pick = <T>(from : T[]) : T => from[Math.floor(random() * from.length)];

        // A shape the template has the sections for: its letters without one are left out.
        const has : Record<string, boolean> = { V: true, C: this.choruses.length > 0, M: this.middles.length > 0 };
        const shape = pick(SHAPES).split('').filter((letter) => has[letter]);
        const chosen : Record<string, SongBlockModel> = { V: pick(this.verses), C: pick(this.choruses), M: pick(this.middles) };

        const key = attempt > 1 ? 0 : this.keyAt(index);
        const tempo = this.tempoAt(index);
        const made = new Map<string, SongBlockModel>();
        const make = (letter : string, source : SongBlockModel) : SongBlockModel => {
            const known = made.get(letter);
            if (known) {
                return known;
            }
            const section = this.take(source, letter, index, attempt, key, tempo);
            made.set(letter, section);
            return section;
        };

        const sections = shape.map((letter) => make(letter, chosen[letter]));
        // The song opens with the template's intro, and never comes back to it.
        return index === 0 && this.intro ? [make('I', this.intro), ...sections] : sections;
    }

    /**
     * A template's section as one cycle plays it: in the cycle's key and tempo, under a name of the cycle's own,
     * its blocks given new takes. A chorus's melodic lines are the exception: theirs are the song's, the same in
     * every cycle, which is what keeps the hook.
     */
    private take(source : SongBlockModel, letter : string, index : number, attempt : number, key : number, tempo : number) : SongBlockModel {
        const section = structuredClone(source);
        const base = this.template.songFramework.songFrameworkMetadata.bpm;
        const isChorus = letter === 'C';
        // A chorus keeps its name through the song; the rest are sections of their cycle alone.
        const mark = isChorus ? '' : `~${index}`;
        section.songBlockId = `${source.songBlockId}${mark}`;
        section.transpose = Math.max(-12, Math.min(12, (source.transpose ?? 0) + key));
        section.bpm = Math.round((source.bpm ?? base) * tempo);
        if (source.bpmEnd !== undefined) {
            section.bpmEnd = Math.round(source.bpmEnd * tempo);
        }

        for (const blocks of Object.values(section.instrumentTracks)) {
            for (const block of blocks) {
                const kept = isChorus && block.type === MusicIntent.LEAD && attempt < 2;
                // A block's seed comes from its own name, so adding a block to a template moves no other block's music.
                const from = `${block.intentBlockId}:${kept ? 'song' : `${index}:${attempt}`}`;
                block.algorithmOptions = { ...block.algorithmOptions, seed: songSeed(this.seed ^ hashOf(from), 0) };
                block.intentBlockId = `${block.intentBlockId}${mark}`;
            }
        }
        return section;
    }
}

/** A number from a name (FNV-1a), to seed by. */
function hashOf(text : string) : number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    }
    return hash >>> 0;
}
