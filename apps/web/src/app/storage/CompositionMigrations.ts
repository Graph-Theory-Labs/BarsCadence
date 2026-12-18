'use strict';

import { CompositionModel } from "@barscadence/barsdatamodels";

/**
 * The shape of a stored composition, and how an older one is brought up to
 * it. Songs outlive the code that wrote them, in files and links as well as
 * in this browser, so a change to the composition model never strands them:
 * it bumps MODEL_VERSION and adds the step from the old version to the new
 * one to MIGRATIONS. A step takes the composition as the old version left it
 * and returns it as the next version expects; steps run in order, each on
 * the output of the one before, so none needs to know about the others.
 */

/** Bumped when the composition model changes shape, with a step in MIGRATIONS for the change. */
export const MODEL_VERSION = 1;

/** A composition as some version of Bars wrote it: typed loosely, since its shape is what is in question. */
export type StoredShape = Record<string, unknown>;

/** From each version to the next: MIGRATIONS[n] turns a version n composition into a version n + 1 one. */
export type Migrations = Record<number, (composition: StoredShape) => StoredShape>;

export const MIGRATIONS: Migrations = {
};

/** Why a composition cannot be brought up to date. */
export type UpgradeRefusal = "NEWER" | "UNKNOWN";

export type UpgradeResult =
    | { composition: CompositionModel }
    | { refused: UpgradeRefusal };

/**
 * A composition written at `fromVersion`, brought up to `toVersion`. One
 * from a newer version of Bars is refused as NEWER, since this code cannot
 * know its shape; a version with no way forward, or a step that fails, is
 * refused as UNKNOWN. The composition passed in is never changed.
 */
export function upgradeComposition(composition: unknown, fromVersion: unknown,
    toVersion: number = MODEL_VERSION, migrations: Migrations = MIGRATIONS): UpgradeResult {
    if (typeof fromVersion !== "number" || !Number.isInteger(fromVersion) || fromVersion < 1
        || !composition || typeof composition !== "object") {
        return { refused: "UNKNOWN" };
    }
    if (fromVersion > toVersion) {
        return { refused: "NEWER" };
    }
    let upgraded = composition as StoredShape;
    try {
        for (let version = fromVersion; version < toVersion; version++) {
            const step = migrations[version];
            if (!step) {
                return { refused: "UNKNOWN" };
            }
            upgraded = step(structuredClone(upgraded));
        }
    } catch (error) {
        console.error(`could not upgrade a composition from model version ${fromVersion}`, error);
        return { refused: "UNKNOWN" };
    }
    return { composition: upgraded as unknown as CompositionModel };
}
