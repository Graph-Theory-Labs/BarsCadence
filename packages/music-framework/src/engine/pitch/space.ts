'use strict';

/**
 * The pitches a line may move through under one chord: the key's scale
 * plus the chord's own tones, so a borrowed chord still has its notes. A
 * "step" is the next pitch in this set, which is what a melody means by
 * moving stepwise.
 */
export class PitchSpace {

    public readonly classes: number[];

    public constructor(pitchClasses: number[]) {
        this.classes = Array.from(new Set(pitchClasses.map((pitchClass) => ((pitchClass % 12) + 12) % 12)))
            .sort((a, b) => a - b);
        if (this.classes.length === 0) {
            throw new Error("a pitch space needs at least one pitch class");
        }
    }

    public has(pitch: number): boolean {
        return this.classes.includes(((pitch % 12) + 12) % 12);
    }

    /** The next member above (1) or below (-1) a pitch, whether or not the pitch is a member. */
    public step(pitch: number, direction: 1 | -1): number {
        let next = pitch + direction;
        while (!this.has(next)) {
            next += direction;
        }
        return next;
    }

    /**
     * The member nearest a pitch, ties going down, inside [low, high]. A
     * pitch outside the range is first brought to its nearest edge, so the
     * answer is always in range when the range holds any member at all.
     */
    public nearest(pitch: number, low: number = -Infinity, high: number = Infinity): number {
        const start = Math.min(high, Math.max(low, pitch));
        for (let distance = 0; distance < 12; distance++) {
            const below = start - distance;
            const above = start + distance;
            if (this.has(below) && below >= low && below <= high) {
                return below;
            }
            if (this.has(above) && above >= low && above <= high) {
                return above;
            }
        }
        return this.has(start) ? start : this.step(start, 1);
    }

    /** Members strictly between two pitches, in order from the first to the second. */
    public between(from: number, to: number): number[] {
        if (from === to) {
            return [];
        }
        const direction: 1 | -1 = to > from ? 1 : -1;
        const members: number[] = [];
        let pitch = this.step(from, direction);
        while (direction === 1 ? pitch < to : pitch > to) {
            members.push(pitch);
            pitch = this.step(pitch, direction);
        }
        return members;
    }
}
