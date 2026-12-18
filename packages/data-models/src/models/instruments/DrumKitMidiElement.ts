'use strict';

export enum DrumKitComponent {
    KICK = 1,
    SNARE = 2,
    CYMBAL_1 = 3,
    CYMBAL_2 = 4,
    CYMBAL_3 = 5,
    CYMBAL_4 = 6,
    CYMBAL_5 = 7,
    RIDE = 8,
    HI_HAT = 9,
    RACK_TOM_1 = 10,
    RACK_TOM_2 = 11,
    RACK_TOM_3 = 12,
    FLOOR_TOM_1 = 13,
    FLOOR_TOM_2 = 14,
    /** Added after the first fourteen; older stored maps may lack these, see completeDrumKitMap. */
    OPEN_HI_HAT = 15,
    RIM = 16,
}

/** Every component in enum order, for code that walks a whole kit. */
export const DRUM_KIT_COMPONENTS : DrumKitComponent[] = Object.values(DrumKitComponent)
    .filter((value) : value is DrumKitComponent => typeof value === 'number');

export interface DrumKitMidiElement {
    kitComponentShortName: string;
    midiNoteNumber: number;
    isEnabled: boolean;
}

export type DrumKitMap = {
    drumKitMapId: string;
    drumKitMapName: string;
} & {
    [key in DrumKitComponent]: DrumKitMidiElement;
};

/** The General MIDI percussion key map (channel 10), so an exported file plays on any GM kit. */
export const GENERAL_MIDI_DRUM_MAP : DrumKitMap = {
    drumKitMapId: 'GENERAL_MIDI',
    drumKitMapName: 'General MIDI',
    [DrumKitComponent.KICK]: {
        kitComponentShortName: 'Kick',
        midiNoteNumber: 36,
        isEnabled: true,
    },
    [DrumKitComponent.SNARE]: {
        kitComponentShortName: 'Snare',
        midiNoteNumber: 38,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_1]: {
        kitComponentShortName: 'Crash 1',
        midiNoteNumber: 49,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_2]: {
        kitComponentShortName: 'Crash 2',
        midiNoteNumber: 57,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_3]: {
        kitComponentShortName: 'Splash',
        midiNoteNumber: 55,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_4]: {
        kitComponentShortName: 'China',
        midiNoteNumber: 52,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_5]: {
        kitComponentShortName: 'Ride Bell',
        midiNoteNumber: 53,
        isEnabled: true,
    },
    [DrumKitComponent.RIDE]: {
        kitComponentShortName: 'Ride',
        midiNoteNumber: 51,
        isEnabled: true,
    },
    [DrumKitComponent.HI_HAT]: {
        kitComponentShortName: 'Hi-Hat',
        midiNoteNumber: 42,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_1]: {
        kitComponentShortName: 'Racktom 1',
        midiNoteNumber: 48,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_2]: {
        kitComponentShortName: 'Racktom 2',
        midiNoteNumber: 47,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_3]: {
        kitComponentShortName: 'Racktom 3',
        midiNoteNumber: 45,
        isEnabled: true,
    },
    [DrumKitComponent.FLOOR_TOM_1]: {
        kitComponentShortName: 'Floortom 1',
        midiNoteNumber: 43,
        isEnabled: true,
    },
    [DrumKitComponent.FLOOR_TOM_2]: {
        kitComponentShortName: 'Floortom 2',
        midiNoteNumber: 41,
        isEnabled: true,
    },
    [DrumKitComponent.OPEN_HI_HAT]: {
        kitComponentShortName: 'Open Hi-Hat',
        midiNoteNumber: 46,
        isEnabled: true,
    },
    [DrumKitComponent.RIM]: {
        kitComponentShortName: 'Rim',
        midiNoteNumber: 37,
        isEnabled: true,
    },
};

export const SUPERIOR_DRUMMER_3_MAP : DrumKitMap = {
    drumKitMapId: 'SUPERIOR_DRUMMER_3',
    drumKitMapName: 'Superior Drummer 3',
    [DrumKitComponent.KICK]: {
        kitComponentShortName: 'Kick',
        midiNoteNumber: 35,
        isEnabled: true,
    },
    [DrumKitComponent.SNARE]: {
        kitComponentShortName: 'Snare',
        midiNoteNumber: 38,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_1]: {
        kitComponentShortName: 'Cymbal 1',
        midiNoteNumber: 86,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_2]: {
        kitComponentShortName: 'Cymbal 2',
        midiNoteNumber: 49,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_3]: {
        kitComponentShortName: 'Cymbal 3',
        midiNoteNumber: 55,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_4]: {
        kitComponentShortName: 'Cymbal 4',
        midiNoteNumber: 57,
        isEnabled: true,
    },
    [DrumKitComponent.CYMBAL_5]: {
        kitComponentShortName: 'Cymbal 5',
        midiNoteNumber: 52,
        isEnabled: true,
    },
    [DrumKitComponent.RIDE]: {
        kitComponentShortName: 'Ride',
        midiNoteNumber: 30,
        isEnabled: true,
    },
    [DrumKitComponent.HI_HAT]: {
        kitComponentShortName: 'Hi-Hat',
        midiNoteNumber: 26,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_1]: {
        kitComponentShortName: 'Racktom 1',
        midiNoteNumber: 47,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_2]: {
        kitComponentShortName: 'Racktom 2',
        midiNoteNumber: 46,
        isEnabled: true,
    },
    [DrumKitComponent.RACK_TOM_3]: {
        kitComponentShortName: 'Racktom 3',
        midiNoteNumber: 45,
        isEnabled: true,
    },
    [DrumKitComponent.FLOOR_TOM_1]: {
        kitComponentShortName: 'Floortom 1',
        midiNoteNumber: 43,
        isEnabled: true,
    },
    [DrumKitComponent.FLOOR_TOM_2]: {
        kitComponentShortName: 'Floortom 2',
        midiNoteNumber: 41,
        isEnabled: true,
    },
    [DrumKitComponent.OPEN_HI_HAT]: {
        kitComponentShortName: 'Open Hi-Hat',
        midiNoteNumber: 46,
        isEnabled: true,
    },
    [DrumKitComponent.RIM]: {
        kitComponentShortName: 'Rim',
        midiNoteNumber: 37,
        isEnabled: true,
    },
};

/**
 * A kit map with every component present. Maps stored in compositions before
 * a component was added lack its entry; the General MIDI element fills the gap.
 */
export function completeDrumKitMap(map : Partial<DrumKitMap> & { drumKitMapId : string; drumKitMapName : string }) : DrumKitMap {
    const complete = { ...map } as DrumKitMap;
    for (const component of DRUM_KIT_COMPONENTS) {
        if (!complete[component]) {
            complete[component] = { ...GENERAL_MIDI_DRUM_MAP[component] };
        }
    }
    return complete;
}