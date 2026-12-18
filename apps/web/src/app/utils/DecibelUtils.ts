'use strict';

export class DecibelUtils {

    public static MINIMUM_DECIBEL : number = -80;

    public static MAXIMUM_DECIBEL : number = 6;

    private static LOG_DB_STEPS : number[] = [
        -80, -60, -48, -30, -24, -15, -9, -3, 0, 3, 6
    ];

    private constructor() {
    }
    
    public static linearScalePercentageToDecibel(volumePercentage: number): number {
        if (volumePercentage < 0 || volumePercentage > 100) {
            throw new Error('volumePercentage value must be between 0 and 100.');
        }

        const minMaxDelta = DecibelUtils.MAXIMUM_DECIBEL - DecibelUtils.MINIMUM_DECIBEL;
    
        return Math.round(((Math.abs(DecibelUtils.MINIMUM_DECIBEL) * (volumePercentage / 100) * -1) + minMaxDelta) * -1);
    }

    public static linearScaleDecibelToPercentage(dbValue: number): number {
        if (dbValue < DecibelUtils.MINIMUM_DECIBEL || dbValue > DecibelUtils.MAXIMUM_DECIBEL) {
            throw new Error(`Decibel value must be between ${DecibelUtils.MINIMUM_DECIBEL} and ${DecibelUtils.MAXIMUM_DECIBEL}.`);
        }

        const minMaxDelta = DecibelUtils.MAXIMUM_DECIBEL - DecibelUtils.MINIMUM_DECIBEL;
        return 100 - Math.round((1 - ((dbValue + Math.abs(DecibelUtils.MINIMUM_DECIBEL)) / minMaxDelta)) * 100);
    }

    public static logScalePercentageToDecibel(volumePercentage: number): number {
        if (volumePercentage < 0 || volumePercentage > 100) {
            throw new Error('volumePercentage value must be between 0 and 100.');
        }

        const volumePercentageStep = Math.floor(volumePercentage / 10);

        const volumePercentageLog = DecibelUtils.LOG_DB_STEPS[volumePercentageStep];
        const remainder = volumePercentage % 10;

        if (volumePercentageLog === DecibelUtils.MAXIMUM_DECIBEL && remainder === 0) {
            return DecibelUtils.MAXIMUM_DECIBEL;
        }

        const result = volumePercentageLog + (remainder * (DecibelUtils.LOG_DB_STEPS[volumePercentageStep + 1] - volumePercentageLog) / 10);
        return result;
    }

    public static logScaleDecibelToPercentage(dbValue: number): number {
        if (dbValue < DecibelUtils.MINIMUM_DECIBEL || dbValue > DecibelUtils.MAXIMUM_DECIBEL) {
            throw new Error(`Decibel value must be between ${DecibelUtils.MINIMUM_DECIBEL} and ${DecibelUtils.MAXIMUM_DECIBEL}.`);
        }

        let volumePercentageStep = 0;
        let volumePercentageLog = DecibelUtils.LOG_DB_STEPS[volumePercentageStep];
        let remainder = 0;

        while (dbValue > volumePercentageLog) {
            volumePercentageStep++;
            volumePercentageLog = DecibelUtils.LOG_DB_STEPS[volumePercentageStep];
        }

        if (volumePercentageLog === DecibelUtils.MAXIMUM_DECIBEL) {
            return 100;
        }

        remainder = Math.round((dbValue - volumePercentageLog) / ((DecibelUtils.LOG_DB_STEPS[volumePercentageStep + 1] - volumePercentageLog) / 10));
        return (volumePercentageStep * 10) + remainder;
    
    }

}