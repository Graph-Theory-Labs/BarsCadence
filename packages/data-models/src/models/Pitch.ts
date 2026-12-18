export type PitchModifier = "#" | "b" | "";
export type BasePitch = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type Pitch = `${BasePitch}${PitchModifier}${number}`;