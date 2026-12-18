'use strict';

import { DrumKitComponent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { Meter } from "../timeline/Meter";
import { DrumFill } from "./drumPatterns";

const { KICK, SNARE, RACK_TOM_1, RACK_TOM_2, FLOOR_TOM_1 } = DrumKitComponent;

/** The drums a fill travels over, high to low, by genre: down the toms, or staying on the snare. */
const ROUTES: Record<string, DrumKitComponent[]> = {
    jazz: [SNARE],
    electronic: [SNARE],
    default: [SNARE, RACK_TOM_1, RACK_TOM_2, FLOOR_TOM_1],
};

/** A flam: a soft grace hit this many ticks before its accent. */
export const FLAM_TICKS = 25;

/**
 * A fill made for its bar, not taken from the library: one fragment per
 * pulse of its end, travelling down the kit from the snare to the floor
 * tom, spread evenly over the fragments (a single fragment on the snare or
 * the floor tom, by the seed; a jazz or electronic fill stays on the
 * snare), each
 * busier than the one before it, eighths to sixteenths, and louder, soft
 * to accented, ending on an accent.
 *
 * It is as long as a library fill would be: the bar's last pulse on plain
 * settings, its second half from intensity 4, the whole bar from 8, a pulse
 * longer when it builds into a stronger section; a light fill is the last
 * pulse. A busy fill (complexity 6 and up) flams the first hit of its
 * last pulse, and a metal one runs the kick in sixteenths under it. Every
 * fill starts on a pulse and opens with the kick.
 */
export function buildFill(meter: Meter, intensity: number, complexity: number, genre: string, light: boolean, long: boolean, rng: Rng): DrumFill {
    const pulses = meter.pulses;
    const share = light ? 0 : intensity >= 8 ? 1 : intensity >= 4 ? 0.5 : 0;
    const opening = pulses.findIndex((pulse) => pulse >= meter.stepsPerBar * (1 - share));
    const first = Math.max(0, (opening < 0 ? pulses.length - 1 : opening) - (long && !light ? 1 : 0));
    const start = pulses[first];
    const steps = meter.stepsPerBar - start;
    const count = pulses.length - first;

    const route = ROUTES[genre] ?? ROUTES.default;
    const voices = new Map<DrumKitComponent, string[]>();
    const lane = (component: DrumKitComponent) => {
        let chars = voices.get(component);
        if (!chars) {
            chars = Array<string>(steps).fill(".");
            voices.set(component, chars);
        }
        return chars;
    };

    let lastHit: { component: DrumKitComponent; at: number } | null = null;
    for (let k = 0; k < count; k++) {
        const from = pulses[first + k] - start;
        const to = (pulses[first + k + 1] ?? meter.stepsPerBar) - start;
        const progress = (k + 1) / count;
        // One drum a pulse, further down the kit as the fill goes on.
        const drum = route[count === 1 ? (rng.next() < 0.5 ? 0 : route.length - 1) : Math.round(k * (route.length - 1) / (count - 1))];
        // Eighths early in a long plain fill, sixteenths as it goes on and wherever it is busy.
        const sixteenths = progress > 0.5 || intensity >= 7 || count === 1;
        const touch = progress < 0.34 ? "o" : progress < 0.67 ? "x" : "X";
        for (let step = from; step < to; step++) {
            if (!sixteenths && (step - from) % 2 === 1) {
                continue;
            }
            lane(drum)[step] = touch;
            lastHit = { component: drum, at: step };
        }
        if (complexity >= 6 && k === count - 1) {
            lane(drum)[from] = "f";
        }
    }
    if (lastHit) {
        lane(lastHit.component)[lastHit.at] = "X";
    }
    lane(KICK)[0] = "x";
    if (genre === "metal" && complexity >= 6) {
        for (let step = 1; step < steps; step++) {
            lane(KICK)[step] = "o";
        }
    }

    return {
        name: "built",
        steps,
        intensity: [1, 10],
        voices: Object.fromEntries([...voices.entries()].map(([component, chars]) => [component, chars.join("")])),
    };
}
