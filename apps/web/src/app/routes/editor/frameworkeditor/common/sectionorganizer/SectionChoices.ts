'use strict';

/** A section the song has, as Arrange's Add section menu offers it. */
export interface SectionChoice {
    songBlockId : string;
    name : string;
    /** How many times the arrangement plays it already. */
    uses : number;
}

/**
 * The sections Arrange's Add section menu offers: every section the song
 * has, in the order the Composition tab lists them, whether the arrangement
 * plays it yet or not, each with how many times it already does. A section
 * can be played any number of times, so none is left out for being in use.
 */
export function sectionChoices(songBlocks : { songBlockId : string, songBlockShortName : string }[],
    arrangement : string[]) : SectionChoice[] {
    return songBlocks.map((songBlock) => ({
        songBlockId: songBlock.songBlockId,
        name: songBlock.songBlockShortName,
        uses: arrangement.filter((songBlockId) => songBlockId === songBlock.songBlockId).length,
    }));
}

/** What a choice says under its name: where the song plays it already, so one made but not yet placed stands out. */
export function usesLabel(uses : number) : string {
    if (uses <= 0) {
        return 'Not in the song yet';
    }
    if (uses === 1) {
        return 'In the song once';
    }
    if (uses === 2) {
        return 'In the song twice';
    }
    return `In the song ${uses} times`;
}
