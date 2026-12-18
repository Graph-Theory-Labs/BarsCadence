'use strict';

import { BaseDuration } from "../../models/Duration";
import { DurationUtils } from "../DurationUtils";

const QUARTER_NOTE_TICKS = 128;

test('test basic getDurationInTicks happy case', () => {
    const durationInTicks = DurationUtils.getDurationInTicks('4');
    expect(durationInTicks).toEqual(QUARTER_NOTE_TICKS);
});

test('test getDurationInTicks triplets with basic triplets', () => {
    const durationInTicks = DurationUtils.getDurationInTicks(['4t', '4t', '4t']);
    expect(durationInTicks).toEqual(QUARTER_NOTE_TICKS * 2);
});

test('test getDurationInTicks triplets with complex triplets', () => {
    const durationInTicks = DurationUtils.getDurationInTicks(['4', '4t', '4t', '4t', '4', '8t', '8t', '8t']);
    expect(durationInTicks).toEqual(QUARTER_NOTE_TICKS * 5);
});

test('test getDurationInTicks triplets with double digit triplets', () => {
    const durationInTicks = DurationUtils.getDurationInTicks(['4', '16t', '16t', '16t', '4']);
    expect(durationInTicks).toEqual((QUARTER_NOTE_TICKS * 2) + (QUARTER_NOTE_TICKS * 0.5));
});

test('test division with basic non-triplet', () => {
    const division = DurationUtils.divideDurationByBaseDuration('4', '4');
    expect(division).toEqual(1);
});

test('test division with triplet', () => {
    const division = DurationUtils.divideDurationByBaseDuration(['4t', '4t', '4t', '4', '4'], ['2']);
    expect(division).toEqual(2);
});

test('test simplify with triplet', () => {
    const simplified = DurationUtils.simplify(['4t', '4t', '4t']);
    expect(simplified).toEqual(['2']);
});

test('test simplify with triplet 2', () => {
    const tickCount = DurationUtils.getDurationInTicks(['2t', '2t', '2t']);
    expect(tickCount).toEqual(DurationUtils.getDurationInTicks('1'));
});