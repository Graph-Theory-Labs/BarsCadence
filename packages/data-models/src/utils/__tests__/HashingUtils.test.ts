'use strict';

import { CompositionModel } from "../../models";
import { HashingUtils } from "../HashingUtils";
import * as Template1 from "./template1.json";

test('test basic hash while ignoring ordering', () => {
    const hash1 = HashingUtils.generateHashFromComposition({ "a": "b", "c": "d" }, []);
    const hash2 = HashingUtils.generateHashFromComposition({ "c": "d", "a": "b" }, []);
    expect(hash1).toEqual(hash2);
});

test('test hash with exclusion', () => {
    const hash1 = HashingUtils.generateHashFromComposition({ "a": "b", "c": "d" }, ["c"]);
    const hash2 = HashingUtils.generateHashFromComposition({ "a": "b" }, []);
    expect(hash1).toEqual(hash2);
});

test('test hash with exclusion of array', () => {
    const hash1 = HashingUtils.generateHashFromComposition({ "a": "b", "c": [{ "d": "e" }] }, ["c"]);
    const hash2 = HashingUtils.generateHashFromComposition({ "a": "b" }, []);
    expect(hash1).toEqual(hash2);
});

test('test hash with exclusion of array item', () => {
    const hash1 = HashingUtils.generateHashFromComposition({ "a": "b", "c": [{ "d": "e", "f": "g" }] }, ["c.d"]);
    const hash2 = HashingUtils.generateHashFromComposition({ "a": "b", "c": [{"f": "g"}] }, []);
    expect(hash1).toEqual(hash2);
});

test("test has with nested exclusion", () => {
    const hash1 = HashingUtils.generateHashFromComposition({ "a": "b", "c": [{ "d": {"e": [{"f": "g", "h": "i"}]} }] }, ["c.d.e.f"]);
    const hash2 = HashingUtils.generateHashFromComposition({ "a": "b", "c": [{"d": {"e": [{ "h": "i" }]}}] }, []);
    expect(hash1).toEqual(hash2);
});

test("test heavy exclusion", () => {
    const clonedTemplate1 : any = JSON.parse(JSON.stringify(Template1));
    clonedTemplate1.compositionModel.instruments[0].instrumentShortName = "test";
    clonedTemplate1.compositionModel.instruments[1].instrumentShortName = "test222222";

    const path = "compositionModel.instruments.instrumentShortName";
    const templateHash1 = HashingUtils.generateHashFromComposition(Template1, [path]);
    const templateHash2 = HashingUtils.generateHashFromComposition(clonedTemplate1, [path]);

    expect(templateHash1).toEqual(templateHash2);
});