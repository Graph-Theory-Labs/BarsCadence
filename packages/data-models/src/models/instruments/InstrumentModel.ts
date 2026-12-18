'use strict';

import { GamutDefinition } from "./InstrumentProfileStructures";

export enum InstrumentType {
    DRUM_KIT = "DRUM_KIT",
    INSTRUMENT = "INSTRUMENT"
}
export interface BaseInstrumentModel {
    instrumentId : string;

    instrumentShortName : string;

    instrumentType : InstrumentType;

    uiData : InstrumentUiData;
}

export interface VirtualDeviceOptions {
    samplerDeviceId? : string;
    synthDeviceId? : string;
    deviceName? : string;
    volumePercentage : number;
}

export interface InstrumentUiData {
    samplerDeviceOptions : VirtualDeviceOptions;
}

export interface InstrumentModel extends BaseInstrumentModel {

    gamutDefinition : GamutDefinition;

    instrumentType : InstrumentType.INSTRUMENT;

}

export interface DrumKitInstrumentModel extends BaseInstrumentModel {

    instrumentType : InstrumentType.DRUM_KIT;

    drumKitMapId : string;
}