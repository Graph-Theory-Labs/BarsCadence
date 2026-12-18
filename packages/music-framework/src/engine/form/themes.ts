'use strict';

import { BaseIntentBlockModel, defaultIntentOptions, MelodyTechnique, SectionType, SongBlockModel, SongThemes } from "@barscadence/barsdatamodels";
import { Meter } from "../timeline/Meter";
import { Theme, THEME_USE, ThemeRole, treatTheme } from "../melody/theme";

/** One entry of the song order: the section, and whether it has chords to play over. */
export interface SongEntry {
    section: SongBlockModel;
    hasChords: boolean;
}

interface Source {
    entry: number;
    intentId: string;
}

/**
 * The song's themes: where each comes from, the order the sections must
 * be built in so a theme is played before it is taken up, and what each
 * melody block does with them.
 *
 * The hook is the opening motif of the first chorus's melody (the one
 * that starts first), or, in a song with no chorus melody, of the first
 * melody in the song. The verse theme is the first verse melody's, or, when
 * that verse is where the hook comes from, the hook. A melody set to its
 * own theme neither gives nor takes one.
 *
 * Developed, a section that comes round again is sung differently: the
 * notes between its chord tones are drawn afresh each time round, and the
 * last chorus of a song with more than one sings higher and busier.
 */
export class SongThemePlan {

    private readonly hookSource: Source | null;

    private readonly verseSource: Source | null;

    private hook: Theme | null = null;

    private verse: Theme | null = null;

    private readonly lastChorus: number;

    private readonly chorusCount: number;

    public constructor(private readonly entries: SongEntry[], private readonly mode: SongThemes, private readonly meter: Meter) {
        const shares = mode !== "independent";
        const firstThemeMelody = (predicate: (section: SongBlockModel) => boolean): Source | null => {
            for (let entry = 0; entry < entries.length; entry++) {
                const { section, hasChords } = entries[entry];
                if (!hasChords || !predicate(section)) {
                    continue;
                }
                const melodies = Object.values(section.instrumentTracks).flat().filter(takesSongTheme).sort(byStart);
                if (melodies.length > 0) {
                    return { entry, intentId: melodies[0].intentBlockId };
                }
            }
            return null;
        };
        this.hookSource = shares
            ? firstThemeMelody((section) => section.sectionType === SectionType.CHORUS) ?? firstThemeMelody(() => true)
            : null;
        const verse = shares ? firstThemeMelody((section) => section.sectionType === SectionType.VERSE) : null;
        this.verseSource = verse && verse.intentId !== this.hookSource?.intentId ? verse : null;

        const choruses = entries.map((entry, i) => (entry.section.sectionType === SectionType.CHORUS ? i : -1)).filter((i) => i >= 0);
        this.chorusCount = choruses.length;
        this.lastChorus = choruses[choruses.length - 1] ?? -1;
    }

    /** The song order's indices in the order to build them: the themes' sources first, then the rest in order. */
    public buildOrder(): number[] {
        const first = [this.hookSource?.entry, this.verseSource?.entry].filter((entry): entry is number => entry !== undefined);
        const unique = [...new Set(first)];
        return unique.concat(this.entries.map((_, i) => i).filter((i) => !unique.includes(i)));
    }

    /** What a block in an entry of the song order does with the themes, or null when it has nothing to do with them. */
    public roleFor(entry: number, intent: BaseIntentBlockModel): ThemeRole | null {
        if (this.mode === "independent") {
            return null;
        }
        const { section } = this.entries[entry];
        const developed = this.mode === "developed";
        const take = developed ? this.entries.slice(0, entry).filter((earlier) => earlier.section.songBlockId === section.songBlockId).length : 0;
        const soar = developed && entry === this.lastChorus && this.chorusCount > 1;

        if (intent.algorithmType === MelodyTechnique.COUNTER_MELODY || (intent.algorithmType === MelodyTechnique.MELODY && !takesSongTheme(intent))) {
            return { take, soar };
        }
        if (intent.algorithmType !== MelodyTechnique.MELODY) {
            return null;
        }

        // A source gives its theme the first time it plays and is itself again every time after, its own seed keeping its
        // chord tones and shape. A last chorus sung higher states its hook outright, or the lift would lose it.
        for (const [source, keep, played] of [[this.hookSource, (theme: Theme) => { this.hook = theme; }, this.hook],
            [this.verseSource, (theme: Theme) => { this.verse = theme; }, this.verse]] as const) {
            if (source?.intentId !== intent.intentBlockId) {
                continue;
            }
            if (source.entry === entry) {
                return { take, soar, record: keep };
            }
            return { take, soar, ...(developed && played ? { use: treatTheme(played, "state", this.meter) } : {}) };
        }

        const use = THEME_USE[section.sectionType ?? SectionType.OTHER];
        const hookIsVerse = this.hookSource !== null && this.entries[this.hookSource.entry].section.sectionType === SectionType.VERSE;
        const theme = use?.theme === "verse" ? this.verse ?? (hookIsVerse ? this.hook : null) : use ? this.hook : null;
        return { take, soar, ...(use && theme ? { use: treatTheme(theme, use.treatment, this.meter) } : {}) };
    }
}

function takesSongTheme(intent: BaseIntentBlockModel): boolean {
    return intent.algorithmType === MelodyTechnique.MELODY
        && defaultIntentOptions(intent.algorithmType, intent.algorithmOptions.seed, intent.algorithmOptions).theme !== "own";
}

function byStart(a: BaseIntentBlockModel, b: BaseIntentBlockModel): number {
    return a.startingEightNoteNumber - b.startingEightNoteNumber || (a.intentBlockId < b.intentBlockId ? -1 : a.intentBlockId > b.intentBlockId ? 1 : 0);
}
