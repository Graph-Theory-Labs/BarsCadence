'use strict';

import { DrumKitComponent } from "@barscadence/barsdatamodels";
import { Meter } from "../timeline/Meter";

/**
 * One character per sixteenth: a bar of 4/4 reads 1 e & a 2 e & a 3 e & a
 * 4 e & a, a bar of 6/8 1 e 2 e 3 e 4 e 5 e 6 e. `X` is an accent, `x` a
 * normal hit, `o` a soft one, `g` a ghost note, `f` an accent with a flam
 * (a soft grace hit just before it), `.` a rest.
 */
export type VoiceString = string;

export interface DrumPattern {
    name: string;
    genre: string;
    /** The meter the pattern is a bar of; 4/4 unless it says otherwise. */
    meter?: string;
    /** Inclusive intensity range, 1 to 10, the pattern suits. */
    intensity: [number, number];
    voices: Partial<Record<DrumKitComponent, VoiceString>>;
}

/** The end of a bar: its voices cover the last `steps` sixteenths, whatever the meter. */
export interface DrumFill {
    name: string;
    steps: number;
    /** Phrased in threes, for the eighth-note meters; the rest are phrased in twos and fours. */
    inThrees?: boolean;
    /** Inclusive intensity range the fill suits. */
    intensity: [number, number];
    voices: Partial<Record<DrumKitComponent, VoiceString>>;
}

export const DEFAULT_PATTERN_METER = "4/4";

export const HIT_VELOCITY: Record<string, number> = { X: 1, x: 0.85, o: 0.65, g: 0.4 };

const { KICK, SNARE, HI_HAT, OPEN_HI_HAT, RIM, RIDE, CYMBAL_1, RACK_TOM_1, RACK_TOM_2, FLOOR_TOM_1 } = DrumKitComponent;

/*
 * An open hat rings until the next closed hat chokes it, so a pattern rests
 * the closed hat on the open hat's step and lets the following closed hit
 * shut it. The rim is the cross-stick: the backbeat's quiet cousin.
 */

export const DRUM_PATTERNS: DrumPattern[] = [
    // rock
    { name: "rock basic", genre: "rock", intensity: [1, 4], voices: {
        [KICK]:   "x.......x.......",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "x.o.x.o.x.o.x.o.",
    } },
    { name: "rock standard", genre: "rock", intensity: [4, 7], voices: {
        [KICK]:   "x.......x.x.....",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "X.x.X.x.X.x.X.x.",
    } },
    { name: "rock driving", genre: "rock", intensity: [7, 10], voices: {
        [KICK]:        "x.x.....x.x...x.",
        [SNARE]:       "....X.......X...",
        [HI_HAT]:      "xoxoxoxoxoxoxo..",
        [OPEN_HI_HAT]: "..............x.",
    } },
    { name: "rock halftime", genre: "rock", intensity: [3, 7], voices: {
        [KICK]:   "x.......x..x....",
        [SNARE]:  "........X.......",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "rock pushed", genre: "rock", intensity: [5, 8], voices: {
        [KICK]:        "x..x....x..x..x.",
        [SNARE]:       "....x.......x...",
        [HI_HAT]:      "xoxoxoxoxoxoxo..",
        [OPEN_HI_HAT]: "..............x.",
    } },
    { name: "rock ride", genre: "rock", intensity: [6, 10], voices: {
        [KICK]:   "x...x...x.x.x...",
        [SNARE]:  "....X.......X...",
        [RIDE]:   "x.x.x.x.x.x.x.x.",
    } },
    // pop
    { name: "pop basic", genre: "pop", intensity: [1, 5], voices: {
        [KICK]:   "x.......x.......",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "pop lifted", genre: "pop", intensity: [5, 10], voices: {
        [KICK]:        "x......xx.......",
        [SNARE]:       "....x.......x...",
        [HI_HAT]:      "xoxoxo..xoxoxo..",
        [OPEN_HI_HAT]: "......x.......x.",
    } },
    { name: "pop rim verse", genre: "pop", intensity: [1, 4], voices: {
        [KICK]:   "x.......x.x.....",
        [RIM]:    "....x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "pop halftime", genre: "pop", intensity: [1, 5], voices: {
        [KICK]:   "x.......x.x.....",
        [SNARE]:  "........x.......",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "pop four", genre: "pop", intensity: [4, 8], voices: {
        [KICK]:   "x...x...x...x...",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "x.o.x.o.x.o.x.o.",
    } },
    // funk
    { name: "funk one", genre: "funk", intensity: [1, 6], voices: {
        [KICK]:        "x..x..x...x.x...",
        [SNARE]:       "....x..g..g.x..g",
        [HI_HAT]:      "xoxoXo..xoxoXoxo",
        [OPEN_HI_HAT]: "......x.........",
    } },
    { name: "funk tight", genre: "funk", intensity: [6, 10], voices: {
        [KICK]:        "x..x..x.x.x..x..",
        [SNARE]:       "g...x..g.g..x.g.",
        [HI_HAT]:      "xoxoXoxoxoxoXo..",
        [OPEN_HI_HAT]: "..............x.",
    } },
    { name: "funk sixteenths", genre: "funk", intensity: [4, 8], voices: {
        [KICK]:        "x..x....x.x.....",
        [SNARE]:       "....x..g....x.g.",
        [HI_HAT]:      "xoxoxoxoxoxoxo..",
        [OPEN_HI_HAT]: "..............o.",
    } },
    { name: "funk broken", genre: "funk", intensity: [6, 10], voices: {
        [KICK]:   "x.x...x..x..x...",
        [SNARE]:  "....x.g...g.x...",
        [HI_HAT]: "x.xox.xox.xox.x.",
    } },
    // hip-hop
    { name: "hip-hop laid back", genre: "hip-hop", intensity: [1, 5], voices: {
        [KICK]:   "x.....x...x.....",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "hip-hop bounce", genre: "hip-hop", intensity: [5, 10], voices: {
        [KICK]:        "x......x..x.....",
        [SNARE]:       "....x.......x..o",
        [HI_HAT]:      "xoxoxoxoxoxoxox.",
        [OPEN_HI_HAT]: "...............o",
    } },
    { name: "hip-hop rim", genre: "hip-hop", intensity: [1, 4], voices: {
        [KICK]:   "x.....x...x.....",
        [RIM]:    "....x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "hip-hop boom bap", genre: "hip-hop", intensity: [3, 7], voices: {
        [KICK]:   "x..x..x...x.x...",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "x.o.x.o.x.o.x.o.",
    } },
    { name: "hip-hop rolling hats", genre: "hip-hop", intensity: [6, 10], voices: {
        [KICK]:   "x......x..x.....",
        [SNARE]:  "....x.......x...",
        [HI_HAT]: "xoxoxoxoxoxoxxxx",
    } },
    // jazz (meant to be swung)
    { name: "jazz ride", genre: "jazz", intensity: [1, 6], voices: {
        [RIDE]:   "x...x.x.x...x.x.",
        [HI_HAT]: "....x.......x...",
        [KICK]:   "o.......o.......",
        [SNARE]:  "..g.....g...g...",
    } },
    { name: "jazz driving", genre: "jazz", intensity: [6, 10], voices: {
        [RIDE]:   "X...x.x.X...x.x.",
        [HI_HAT]: "....x.......x...",
        [KICK]:   "o.....o.o.......",
        [SNARE]:  "..g...x.g...g.x.",
    } },
    { name: "jazz brushes", genre: "jazz", intensity: [1, 4], voices: {
        [SNARE]:  "o.o.o.o.o.o.o.o.",
        [HI_HAT]: "....x.......x...",
        [KICK]:   "o.......o.......",
    } },
    { name: "jazz two feel", genre: "jazz", intensity: [3, 7], voices: {
        [RIDE]:   "x...x.x.x...x.x.",
        [HI_HAT]: "....x.......x...",
        [KICK]:   "o.......o.......",
        [RIM]:    "......x.......x.",
    } },
    { name: "jazz bossa", genre: "jazz", intensity: [2, 6], voices: {
        [KICK]:   "x...x...x...x...",
        [RIM]:    "x..x..x...x..x..",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    // latin
    { name: "latin tumbao", genre: "latin", intensity: [1, 6], voices: {
        [KICK]:   "x..x..x.x..x..x.",
        [RIM]:    "..x..x....x..x..",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "latin songo", genre: "latin", intensity: [6, 10], voices: {
        [KICK]:   "x..x..x.x..x..x.",
        [SNARE]:  "..x..x.x..x..x.x",
        [RIDE]:   "xoxoxoxoxoxoxoxo",
    } },
    { name: "latin bossa", genre: "latin", intensity: [1, 5], voices: {
        [KICK]:   "x...x...x...x...",
        [RIM]:    "x..x..x...x..x..",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "latin cha-cha", genre: "latin", intensity: [2, 6], voices: {
        [KICK]:   "x...x...x...x...",
        [RIM]:    "....x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "latin mambo", genre: "latin", intensity: [5, 9], voices: {
        [KICK]:   "x..x..x.x..x..x.",
        [SNARE]:  "....x.......x...",
        [RIM]:    "..x..x....x..x..",
        [RIDE]:   "x.x.x.x.x.x.x.x.",
    } },
    // metal
    { name: "metal eighths", genre: "metal", intensity: [1, 6], voices: {
        [KICK]:   "x.x.x.x.x.x.x.x.",
        [SNARE]:  "....X.......X...",
        [HI_HAT]: "X.x.X.x.X.x.X.x.",
    } },
    { name: "metal double", genre: "metal", intensity: [6, 10], voices: {
        [KICK]:   "xxxxxxxxxxxxxxxx",
        [SNARE]:  "....X.......X...",
        [RIDE]:   "X.x.X.x.X.x.X.x.",
    } },
    { name: "metal halftime", genre: "metal", intensity: [3, 7], voices: {
        [KICK]:   "x.x.....x.x.x...",
        [SNARE]:  "........X.......",
        [HI_HAT]: "X.x.X.x.X.x.X.x.",
    } },
    { name: "metal gallop", genre: "metal", intensity: [5, 9], voices: {
        [KICK]:   "x.xxx.xxx.xxx.xx",
        [SNARE]:  "....X.......X...",
        [RIDE]:   "X.x.X.x.X.x.X.x.",
    } },
    { name: "metal blast", genre: "metal", intensity: [9, 10], voices: {
        [KICK]:   "x.x.x.x.x.x.x.x.",
        [SNARE]:  ".x.x.x.x.x.x.x.x",
        [RIDE]:   "x.x.x.x.x.x.x.x.",
    } },
    // electronic
    { name: "four on the floor", genre: "electronic", intensity: [1, 6], voices: {
        [KICK]:        "x...x...x...x...",
        [SNARE]:       "....x.......x...",
        [HI_HAT]:      "x...x...x...x...",
        [OPEN_HI_HAT]: "..o...o...o...o.",
    } },
    { name: "four on the floor busy", genre: "electronic", intensity: [6, 10], voices: {
        [KICK]:        "x...x...x...x...",
        [SNARE]:       "....x.......x...",
        [HI_HAT]:      "xo.oxo.oxo.oxo.o",
        [OPEN_HI_HAT]: "..x...x...x...x.",
    } },
    { name: "downtempo", genre: "electronic", intensity: [1, 4], voices: {
        [KICK]:        "x.....x...x.....",
        [SNARE]:       "....x.......x...",
        [HI_HAT]:      "x...x...x...x...",
        [OPEN_HI_HAT]: "......o.........",
    } },
    { name: "breakbeat", genre: "electronic", intensity: [4, 8], voices: {
        [KICK]:   "x..x..x...x.x...",
        [SNARE]:  "....x.......x..o",
        [HI_HAT]: "x.x.x.x.x.x.x.x.",
    } },
    { name: "techno", genre: "electronic", intensity: [6, 10], voices: {
        [KICK]:   "x...x...x...x...",
        [RIM]:    "....x.......x...",
        [HI_HAT]: "xoxoxoxoxoxoxoxo",
    } },
    // 2/4: 1 e & a 2 e & a
    { name: "two basic", genre: "rock", meter: "2/4", intensity: [1, 5], voices: {
        [KICK]:   "x.......",
        [SNARE]:  "....x...",
        [HI_HAT]: "x.x.x.x.",
    } },
    { name: "two driving", genre: "rock", meter: "2/4", intensity: [5, 10], voices: {
        [KICK]:   "x.x...x.",
        [SNARE]:  "....X...",
        [HI_HAT]: "xoxoxoxo",
    } },
    { name: "polka", genre: "pop", meter: "2/4", intensity: [3, 9], voices: {
        [KICK]:  "x...x...",
        [SNARE]: "..x...x.",
    } },
    { name: "samba", genre: "latin", meter: "2/4", intensity: [4, 10], voices: {
        [KICK]:   "o..xx..x",
        [RIM]:    "..x..x.x",
        [HI_HAT]: "xoxoxoxo",
    } },
    // 3/4: 1 e & a 2 e & a 3 e & a
    { name: "waltz", genre: "pop", meter: "3/4", intensity: [1, 5], voices: {
        [KICK]:   "x...........",
        [SNARE]:  "....x...x...",
        [HI_HAT]: "x.o.x.o.x.o.",
    } },
    { name: "rock three", genre: "rock", meter: "3/4", intensity: [3, 7], voices: {
        [KICK]:   "x.......x...",
        [SNARE]:  "....X.......",
        [HI_HAT]: "x.x.x.x.x.x.",
    } },
    { name: "rock three driving", genre: "rock", meter: "3/4", intensity: [6, 10], voices: {
        [KICK]:   "x.x.....x.x.",
        [SNARE]:  "....X...X...",
        [HI_HAT]: "xoxoxoxoxoxo",
    } },
    { name: "jazz waltz", genre: "jazz", meter: "3/4", intensity: [1, 8], voices: {
        [RIDE]:   "x...x.x.x...",
        [HI_HAT]: "....x.......",
        [KICK]:   "o...........",
        [SNARE]:  "..........g.",
    } },
    { name: "metal three", genre: "metal", meter: "3/4", intensity: [5, 10], voices: {
        [KICK]:   "x.x.x.x.x.x.",
        [SNARE]:  "....X.......",
        [HI_HAT]: "x...x...x...",
    } },
    { name: "electronic three", genre: "electronic", meter: "3/4", intensity: [3, 9], voices: {
        [KICK]:   "x...x...x...",
        [RIM]:    "....x.......",
        [HI_HAT]: "..x...x...x.",
    } },
    // 5/4, felt 3 + 2: 1 e & a 2 e & a 3 e & a | 4 e & a 5 e & a
    { name: "five basic", genre: "rock", meter: "5/4", intensity: [1, 6], voices: {
        [KICK]:   "x...........x.......",
        [SNARE]:  "........x.......x...",
        [HI_HAT]: "x.x.x.x.x.x.x.x.x.x.",
    } },
    { name: "five driving", genre: "rock", meter: "5/4", intensity: [6, 10], voices: {
        [KICK]:   "x.....x.....x.x.....",
        [SNARE]:  "........X.......X...",
        [HI_HAT]: "xoxoxoxoxoxoxoxoxoxo",
    } },
    { name: "five jazz", genre: "jazz", meter: "5/4", intensity: [1, 8], voices: {
        [RIDE]:   "x...x.x.x...x.x.x...",
        [HI_HAT]: "....x.......x.......",
        [KICK]:   "o...................",
        [SNARE]:  "..........g.......g.",
    } },
    { name: "five metal", genre: "metal", meter: "5/4", intensity: [5, 10], voices: {
        [KICK]:   "x.x.x.x.x.x.x.x.x.x.",
        [SNARE]:  "........X.......X...",
        [HI_HAT]: "x...x...x...x...x...",
    } },
    // 6/8, felt in two: 1 e 2 e 3 e | 4 e 5 e 6 e
    { name: "six eight ballad", genre: "pop", meter: "6/8", intensity: [1, 5], voices: {
        [KICK]:   "x...........",
        [SNARE]:  "......x.....",
        [HI_HAT]: "x.x.x.x.x.x.",
    } },
    { name: "six eight rock", genre: "rock", meter: "6/8", intensity: [3, 8], voices: {
        [KICK]:   "x...x.......",
        [SNARE]:  "......X.....",
        [HI_HAT]: "X.x.x.X.x.x.",
    } },
    { name: "six eight heavy", genre: "metal", meter: "6/8", intensity: [6, 10], voices: {
        [KICK]:   "x.x.x.x.x.x.",
        [SNARE]:  "......X.....",
        [HI_HAT]: "X...x.X...x.",
    } },
    { name: "six eight jazz", genre: "jazz", meter: "6/8", intensity: [1, 7], voices: {
        [RIDE]:   "x.x.x.x.x.x.",
        [HI_HAT]: "......x.....",
        [KICK]:   "o...........",
        [SNARE]:  "..........g.",
    } },
    { name: "six eight bell", genre: "latin", meter: "6/8", intensity: [3, 9], voices: {
        [RIDE]:  "x...x...x.x.",
        [KICK]:  "x.....x.....",
        [RIM]:   "....x.....x.",
    } },
    // 7/8, felt 2 + 2 + 3: 1 e 2 e | 3 e 4 e | 5 e 6 e 7 e
    { name: "seven basic", genre: "rock", meter: "7/8", intensity: [1, 6], voices: {
        [KICK]:   "x.......x.....",
        [SNARE]:  "....x.......x.",
        [HI_HAT]: "x.x.x.x.x.x.x.",
    } },
    { name: "seven driving", genre: "metal", meter: "7/8", intensity: [6, 10], voices: {
        [KICK]:   "x.x.....x.x...",
        [SNARE]:  "....X.......X.",
        [HI_HAT]: "xoxoxoxoxoxoxo",
    } },
    { name: "seven groove", genre: "funk", meter: "7/8", intensity: [3, 9], voices: {
        [KICK]:   "x.....x.x.....",
        [SNARE]:  "....x..g....x.",
        [HI_HAT]: "x.x.x.x.x.x.x.",
    } },
    // 12/8, felt in four: 1 e 2 e 3 e | 4 e 5 e 6 e | 7 e 8 e 9 e | 10 e 11 e 12 e
    { name: "twelve eight blues", genre: "rock", meter: "12/8", intensity: [1, 6], voices: {
        [KICK]:   "x...........x...........",
        [SNARE]:  "......x...........x.....",
        [HI_HAT]: "X.x.x.X.x.x.X.x.x.X.x.x.",
    } },
    { name: "twelve eight shuffle", genre: "rock", meter: "12/8", intensity: [5, 10], voices: {
        [KICK]:   "x...x.......x...x.......",
        [SNARE]:  "......X...........X.....",
        [HI_HAT]: "X...x.X...x.X...x.X...x.",
    } },
    { name: "twelve eight ballad", genre: "pop", meter: "12/8", intensity: [1, 6], voices: {
        [KICK]:   "x.........x.x...........",
        [SNARE]:  "......x...........x.....",
        [HI_HAT]: "x.o.o.x.o.o.x.o.o.x.o.o.",
    } },
    { name: "twelve eight jazz", genre: "jazz", meter: "12/8", intensity: [2, 8], voices: {
        [RIDE]:   "x.x.x.x.x.x.x.x.x.x.x.x.",
        [HI_HAT]: "......x...........x.....",
        [KICK]:   "o...........o...........",
        [SNARE]:  "..........g...........g.",
    } },
    { name: "twelve eight afro", genre: "latin", meter: "12/8", intensity: [3, 10], voices: {
        [RIDE]:  "x...x...x.x...x...x...x.",
        [KICK]:  "x.....x.....x.....x.....",
        [RIM]:   "......x...........x.....",
    } },
    { name: "twelve eight heavy", genre: "metal", meter: "12/8", intensity: [6, 10], voices: {
        [KICK]:   "x.x.x.x.x.x.x.x.x.x.x.x.",
        [SNARE]:  "......X...........X.....",
        [HI_HAT]: "X.....X.....X.....X.....",
    } },
    // The flamenco compás, twelve counted as one: accents on 3, 6, 8, 10 and 12, the rim standing in for palmas.
    { name: "twelve eight palmas", genre: "latin", meter: "12/8", intensity: [1, 5], voices: {
        [RIM]:    "o.o.X.o.o.X.o.X.o.X.o.X.",
    } },
    // The same accents with a cajón under them: its bass on 1 and 10, its slap with the palmas.
    { name: "twelve eight compas", genre: "latin", meter: "12/8", intensity: [4, 10], voices: {
        [RIM]:    "o.o.X.o.o.X.o.X.o.X.o.X.",
        [KICK]:   "x.................x.....",
        [SNARE]:  "....X....gX...X...X..gX.",
    } },
];

export const DRUM_FILLS: DrumFill[] = [
    { name: "snare pickup", steps: 4, intensity: [1, 10], voices: {
        [SNARE]: "xxxx",
    } },
    { name: "rim build", steps: 8, intensity: [2, 10], voices: {
        [RIM]:   "x.x.x...",
        [SNARE]: ".....xxx",
    } },
    { name: "around the kit", steps: 8, intensity: [3, 10], voices: {
        [SNARE]:       "x.x.....",
        [RACK_TOM_1]:  "..x.x...",
        [FLOOR_TOM_1]: "....x.x.",
    } },
    { name: "snare then toms", steps: 8, intensity: [4, 10], voices: {
        [SNARE]:       "xxxx....",
        [RACK_TOM_1]:  "....xx..",
        [FLOOR_TOM_1]: "......xx",
    } },
    { name: "kick stutter", steps: 4, intensity: [2, 10], voices: {
        [KICK]:  "x.xx",
        [SNARE]: "...X",
    } },
    { name: "hat lift", steps: 4, intensity: [3, 10], voices: {
        [OPEN_HI_HAT]: "o...",
        [SNARE]:       "..xx",
    } },
    { name: "ghost run", steps: 4, intensity: [6, 10], voices: {
        [SNARE]: "gxgX",
    } },
    { name: "tom roll", steps: 8, intensity: [5, 10], voices: {
        [RACK_TOM_1]:  "xx......",
        [RACK_TOM_2]:  "..xx....",
        [FLOOR_TOM_1]: "....xx..",
        [SNARE]:       "......xx",
    } },
    { name: "long roll", steps: 16, intensity: [6, 10], voices: {
        [SNARE]:       "x.x.x.x.xx.xx...",
        [RACK_TOM_1]:  ".........x......",
        [RACK_TOM_2]:  "............x...",
        [FLOOR_TOM_1]: ".............xxx",
    } },
    // In threes, for 6/8, 7/8 and 12/8: the last group of three eighths, or the last two.
    { name: "triplet pickup", steps: 6, inThrees: true, intensity: [1, 10], voices: {
        [SNARE]: "x.x.x.",
    } },
    { name: "triplet kick", steps: 6, inThrees: true, intensity: [2, 10], voices: {
        [KICK]:  "x.x...",
        [SNARE]: "....X.",
    } },
    { name: "triplet toms", steps: 6, inThrees: true, intensity: [3, 10], voices: {
        [RACK_TOM_1]:  "x.....",
        [RACK_TOM_2]:  "..x...",
        [FLOOR_TOM_1]: "....x.",
    } },
    { name: "triplet run", steps: 6, inThrees: true, intensity: [5, 10], voices: {
        [SNARE]: "xxxxxX",
    } },
    { name: "six roll", steps: 12, inThrees: true, intensity: [6, 10], voices: {
        [SNARE]:       "x.x.x.......",
        [RACK_TOM_1]:  "......x.x...",
        [FLOOR_TOM_1]: "..........xx",
    } },
];

export const CRASH = CYMBAL_1;

/**
 * Patterns in a meter, of a genre, that suit an intensity. A genre the
 * meter has no patterns for borrows the meter's rock, or any of its
 * patterns; if none fits the intensity, the nearest. Empty for a meter the
 * library does not cover.
 */
export function patternsFor(genre: string, intensity: number, meter: string = DEFAULT_PATTERN_METER): DrumPattern[] {
    const inMeter = DRUM_PATTERNS.filter((pattern) => meterOf(pattern) === meter);
    if (inMeter.length === 0) {
        return [];
    }
    const inGenre = inMeter.filter((pattern) => pattern.genre === genre);
    const rock = inMeter.filter((pattern) => pattern.genre === "rock");
    const pool = inGenre.length > 0 ? inGenre : rock.length > 0 ? rock : inMeter;
    const fitting = pool.filter((pattern) => intensity >= pattern.intensity[0] && intensity <= pattern.intensity[1]);
    if (fitting.length > 0) {
        return fitting;
    }
    const distance = (pattern: DrumPattern) => Math.min(Math.abs(intensity - pattern.intensity[0]), Math.abs(intensity - pattern.intensity[1]));
    const best = Math.min(...pool.map(distance));
    return pool.filter((pattern) => distance(pattern) === best);
}

export function meterOf(pattern: DrumPattern): string {
    return pattern.meter ?? DEFAULT_PATTERN_METER;
}

/**
 * Fills that fit the end of a bar of this meter and suit an intensity. A
 * fill starts on a pulse, so a bar's last beat or last group of eighths is
 * where it can go; the phrased-in-threes fills only go in the eighth-note
 * meters. Louder settings allow longer fills: a quarter of the bar, half,
 * or all of it. If nothing fits the intensity, the shortest fill that fits
 * the bar.
 */
export function fillsFor(meter: Meter, intensity: number): DrumFill[] {
    const usable = DRUM_FILLS.filter((fill) => fill.steps <= meter.stepsPerBar
        && meter.pulses.includes(meter.stepsPerBar - fill.steps)
        && (fill.inThrees ?? false) === (meter.beatUnit === 8));
    if (usable.length === 0) {
        return [];
    }
    const maxSteps = meter.stepsPerBar * (intensity >= 8 ? 1 : intensity >= 4 ? 0.5 : 0.25);
    const fitting = usable.filter((fill) => fill.steps <= maxSteps
        && intensity >= fill.intensity[0] && intensity <= fill.intensity[1]);
    if (fitting.length > 0) {
        return fitting;
    }
    const shortest = Math.min(...usable.map((fill) => fill.steps));
    return usable.filter((fill) => fill.steps === shortest).slice(0, 1);
}
