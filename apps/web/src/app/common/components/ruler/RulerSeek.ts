'use strict';

export interface RulerSeekInput {
    /** How far along the section's ruler the press landed, from its left edge. */
    xInPixels : number;
    beatWidthInPixels : number;
    /** The bar the section starts on, counted from the start of the song. */
    startingMeasureNumber : number;
    /** How many bars the section has. */
    numberOfMeasures : number;
    beatsPerMeasure : number;
    /** What a press means: the exact moment under it, or the beat line or the bar line nearest it. */
    snap : 'none' | 'beat' | 'bar';
}

/**
 * The beat of the song a press on a section's ruler asks for. It is counted
 * from the ruler's own left edge, so it is the beat under the pointer however
 * the grid is scrolled or laid out. Snapped to bars, a press means the
 * nearest of the bar lines the ruler numbers, and snapped to beats the
 * nearest of its beat lines; never the line that ends the section, which is
 * the next section's first bar.
 */
export function rulerSeekBeat(input : RulerSeekInput) : number {
    const sectionStartBeat = input.startingMeasureNumber * input.beatsPerMeasure;
    const sectionBeats = input.numberOfMeasures * input.beatsPerMeasure;
    const beatInSection = Math.min(Math.max(input.xInPixels / input.beatWidthInPixels, 0), sectionBeats);

    if (input.snap === 'none') {
        return sectionStartBeat + beatInSection;
    }

    if (input.snap === 'beat') {
        return sectionStartBeat + Math.min(Math.round(beatInSection), Math.max(sectionBeats - 1, 0));
    }

    const bar = Math.min(Math.round(beatInSection / input.beatsPerMeasure), Math.max(input.numberOfMeasures - 1, 0));
    return sectionStartBeat + bar * input.beatsPerMeasure;
}
