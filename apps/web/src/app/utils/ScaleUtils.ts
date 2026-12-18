'use strict';

import { Scale as TonalScaleUtils } from '@tonaljs/tonal';

export interface BarsScaleItem {
    value : string;
    label : string;
}

export interface BarsScaleItemGroup {
    label : string;
    items : BarsScaleItem[];
}


const TONIC_NOTES = [
    {
        value: 'C',
        label: 'C',
    },
    {
        value: 'D',
        label: 'D',
    },
    {
        value: 'E',
        label: 'E',
    },
    {
        value: 'F',
        label: 'F',
    },
    {
        value: 'G',
        label: 'G',
    },
    {
        value: 'A',
        label: 'A',
    },
    {
        value: 'B',
        label: 'B',
    },
];

const scaleNames = TonalScaleUtils.names().map(scaleName => ({
    value: scaleName,
    label: scaleName,
}));

const majorScales = [];
const minorScales = [];
const bluesScales = [];
const miscScales = [];
const modesScale = [];

for (const scaleName of scaleNames) {
    const scale = TonalScaleUtils.get(scaleName.value);

    const isMajorScale = scale.name.includes('major');
    const isMinorScale = scale.name.includes('minor');
    const isBluesScale = scale.name.includes('blues') || scale.name.includes('bebop');
    const isModesScale = scale.name.includes('ionian') || scale.name.includes('dorian') || scale.name.includes('phrygian')
        || scale.name.includes('lydian') || scale.name.includes('mixolydian')
        || scale.name.includes('aeolian') || scale.name.includes('locrian');
    
    if (isMajorScale && !isMinorScale && !isBluesScale) {
        majorScales.push(scale);
    } else if (isMinorScale && !isMajorScale && !isBluesScale) {
        minorScales.push(scale);
    } else if (isBluesScale) {
        bluesScales.push(scale);
    } else if (isModesScale) {
        modesScale.push(scale);
    }
    
    else {
        miscScales.push(scale);
    }
}

const scaleItems = [
    {
        label: 'Major',
        items: majorScales.map(scale => ({
            value: scale.name,
            label: scale.name,
        })),
    },
    {
        label: 'Minor',
        items: minorScales.map(scale => ({
            value: scale.name,
            label: scale.name,
        })),
    },
    {
        label: 'Modes',
        items: modesScale.map(scale => ({
            value: scale.name,
            label: scale.name,
        })),
    },
    {
        label: 'Blues',
        items: bluesScales.map(scale => ({
            value: scale.name,
            label: scale.name,
        })),
    },
    {
        label: 'Miscellaneous',
        items: miscScales.map(scale => ({
            value: scale.name,
            label: scale.name,
        })),
    },
];

export class ScaleUtils {

    private constructor() {
    }

    public static getTonicNotes() : BarsScaleItem[] {
        return TONIC_NOTES;
    }

    public static getScaleItems() : BarsScaleItemGroup[] {
        return scaleItems;
    }
}