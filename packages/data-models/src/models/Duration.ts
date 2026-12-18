/*
 * copying this here since it was removed from midi-writer-js
 * https://github.com/grimmdude/MidiWriterJS/commit/b0dd83711f9f886142f9a9ba9a61f89409898269
 */
export type BaseDuration = "1" | "2" | "4" | "8" | "16" | "32" | "64";
export type TickDuration = `T${number}`;
export type DottedDuration = `d${BaseDuration}`;
export type DoubleDottedDuration = `dd${BaseDuration}`;
export type TripletDuration = `${BaseDuration}t`;
export type Duration =
    | BaseDuration
    | TickDuration
    | DottedDuration
    | DoubleDottedDuration
    | TripletDuration;