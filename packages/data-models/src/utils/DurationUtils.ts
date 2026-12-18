'use strict';

import { BaseDuration, Duration } from "../models/Duration";
import MidiWriter from "midi-writer-js";

const MidiUtils = MidiWriter.Utils;

export class DurationUtils {

    constructor() {
    }

    public static getDurationInTicks(durations : Duration[] | Duration) : number {
        let totalTickCount: number = 0;

        if (durations instanceof Array) {
            for (let i = 0; i < durations.length; i++) {
                const duration = durations[i];
        
                // Check if the current duration is a triplet
                if (duration.endsWith("t")) {
                    if (i + 2 < durations.length) {
                        const nextOne = durations[i + 1];
                        const nextTwo = durations[i + 2];
            
                        // Check if all three durations are triplets of the same type
                        const areNextTwoTriplets = nextOne.endsWith("t") && nextTwo.endsWith("t");
                        // we only need to check the first position because the double digits
                        // are unique up to 64 (16t, 32t, etc) and we dont support beyond 64
                        const areNextTwoSameType = duration[0] === nextOne[0] && duration[0] === nextTwo[0];
                        if (areNextTwoTriplets && areNextTwoSameType) {
                            // Correct triplet set, add their tick counts
                            totalTickCount += MidiUtils.getTickDuration(duration);
                            totalTickCount += MidiUtils.getTickDuration(nextOne);
                            totalTickCount += MidiUtils.getTickDuration(nextTwo);
                            i += 2; // Skip the next two elements as they are part of this triplet set
                        } else {
                            throw new Error("Invalid triplet set. Triplets must be used in sets of 3 of the same type.");
                        }
                    } else {
                        throw new Error("Incomplete triplet set at the end of durations array.");
                    }
                } else {
                    totalTickCount += MidiUtils.getTickDuration(duration);
                }
            }
        } else {
            if (durations.endsWith("t")) {
                throw new Error("Triplets are not supported as non-array inputs");
            }

            totalTickCount += MidiUtils.getTickDuration(durations);
        }
    
        return Math.round(totalTickCount);
    }

    public static divideDurationByBaseDuration(durations : Duration[] | Duration,
        divisor : Duration | Duration[], allowDecimals? : boolean) : number {
        let totalTickCount : number = 0;
        let doesDivisorContainTriplets : boolean = false;

        if (divisor instanceof Array) {
            for (let duration of divisor) {
                if (duration.includes('t')) {
                    doesDivisorContainTriplets = true;
                    break;
                }
            }
        } else {
            doesDivisorContainTriplets = divisor.includes('t');
        }

        if (durations instanceof Array) {
            for (let duration of durations) {
                totalTickCount += MidiUtils.getTickDuration(duration);
            }
        } else {
            if (durations.includes('t')) {
                throw new Error("Triplets are not supported as non-array inputs");
            }

            totalTickCount += MidiUtils.getTickDuration(durations);
        }

        let divisorTickCount : number = MidiUtils.getTickDuration(divisor);
        let value = totalTickCount / divisorTickCount;

        if (allowDecimals) {
            // For decimal divisions, return the actual float value
            return value;
        }

        // For non-decimal divisions, check if it divides evenly
        let remainder = totalTickCount % divisorTickCount;
        if (remainder) {
            throw new Error("value is not divisible by " + divisor);
        }

        return Math.floor(value);  // Use floor to ensure integer division
    }

    public static subtractDurations(aDuration : Duration[] | Duration, bDuration : Duration[] | Duration) : Duration[] {
        let aDurationInTicks : number = DurationUtils.getDurationInTicks(aDuration);
        let bDurationInTicks : number = DurationUtils.getDurationInTicks(bDuration);

        let diffDurationInTicks : number = Math.abs(aDurationInTicks - bDurationInTicks);

        return DurationUtils.getDurationFromTicks(diffDurationInTicks);
    }

    public static addDurations(aDuration : Duration[] | Duration, bDuration : Duration[] | Duration) : Duration[] {
        let aDurationInTicks : number = DurationUtils.getDurationInTicks(aDuration);
        let bDurationInTicks : number = DurationUtils.getDurationInTicks(bDuration);

        let diffDurationInTicks : number = Math.abs(aDurationInTicks + bDurationInTicks);

        return DurationUtils.getDurationFromTicks(diffDurationInTicks);
    }

    public static isEqual(aDuration : Duration[], bDuration : Duration[]) : boolean {
        if (aDuration === bDuration) {
            return true;
        }

        if (aDuration == null || bDuration == null) {
            return false;
        }

        if (aDuration.length !== bDuration.length) {
            return false;
        }

        let aClone : Duration[] = [...aDuration].sort();
        let bClone : Duration[] = [...bDuration].sort();

        for (var i = 0; i < aClone.length; i++) {
            if (aClone[i] !== bClone[i]) {
                return false;
            }
        }

        return true;
    }

    public static isGreaterThan(aDuration : Duration[], bDuration : Duration[]) : boolean {
        let aDurationInTicks = this.getDurationInTicks(aDuration);
        let bDurationInTicks = this.getDurationInTicks(bDuration);

        return aDurationInTicks > bDurationInTicks;
    }

    public static isGreaterThanOrEqual(aDuration : Duration[], bDuration : Duration[]) : boolean {
        let aDurationInTicks = this.getDurationInTicks(aDuration);
        let bDurationInTicks = this.getDurationInTicks(bDuration);

        return aDurationInTicks >= bDurationInTicks;
    }

    public static isLessThan(aDuration : Duration[], bDuration : Duration[]) : boolean {
        let aDurationInTicks = this.getDurationInTicks(aDuration);
        let bDurationInTicks = this.getDurationInTicks(bDuration);

        return aDurationInTicks < bDurationInTicks;
    }

    public static isLessThanOrEqual(aDuration : Duration[], bDuration : Duration[]) : boolean {
        let aDurationInTicks = this.getDurationInTicks(aDuration);
        let bDurationInTicks = this.getDurationInTicks(bDuration);

        return aDurationInTicks <= bDurationInTicks;
    }

    public static isDurationEqual(aDuration : Duration[], bDuration : Duration[]) : boolean {
        let aDurationInTicks = this.getDurationInTicks(aDuration);
        let bDurationInTicks = this.getDurationInTicks(bDuration);

        return aDurationInTicks == bDurationInTicks;
    }

    public static simplify(duration : Duration[]) {
        return DurationUtils.getDurationFromTicks(DurationUtils.getDurationInTicks(duration));
    }

    public static getDurationFromNoteCount(noteType : Duration, noteCount : number) : BaseDuration[] {
        let notes: Duration[] = [];
        for (let i = 0; i < noteCount; i++) {
            notes.push(noteType);
        }

        return this.simplify(notes);
    }

    public static getDurationFromTicks(durationInTicks : number) : BaseDuration[] {
        const durations : BaseDuration[] = [];

        const smallestNoteInTicks : number = DurationUtils.getDurationInTicks(['64']);
        let availableSixtyForths : number = durationInTicks / smallestNoteInTicks;

        while (availableSixtyForths) {
            if (availableSixtyForths - 64 >= 0) {
                durations.push('1');
                availableSixtyForths -= 64;
            } else if (availableSixtyForths - 32 >= 0) {
                durations.push('2');
                availableSixtyForths -= 32;
            } else if (availableSixtyForths - 16 >= 0) {
                durations.push('4');
                availableSixtyForths -= 16;
            } else if (availableSixtyForths - 8 >= 0) {
                durations.push('8');
                availableSixtyForths -= 8;
            } else if (availableSixtyForths - 4 >= 0) {
                durations.push('16');
                availableSixtyForths -= 4;
            } else if (availableSixtyForths - 2 >= 0) {
                durations.push('32');
                availableSixtyForths -= 2;
            } else {
                durations.push('64');
                availableSixtyForths -= 1;
            }
        }
        
        if (durationInTicks % smallestNoteInTicks > 0 || availableSixtyForths < 0) {
            throw new Error(`Critical math failure when computing durations from ticks=${durationInTicks}`);
        }

        durations.sort();

        return durations;
    }
}
