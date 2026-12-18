'use strict';

import { TECHNIQUE_SCHEMAS } from "@barscadence/barsdatamodels";
import { TECHNIQUES } from "../techniques";

test("the engine implements exactly the techniques the client can show", () => {
    const implemented = TECHNIQUES.map((technique) => `${technique.intentType}:${technique.id}`).sort();
    const declared = TECHNIQUE_SCHEMAS.map((schema) => `${schema.intentType}:${schema.id}`).sort();
    expect(implemented).toEqual(declared);
});

test("technique ids are unique", () => {
    const ids = TECHNIQUES.map((technique) => technique.id);
    expect(new Set(ids).size).toBe(ids.length);
});
