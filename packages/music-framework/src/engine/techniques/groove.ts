'use strict';

import { DrumKitComponent, DrumKitTechnique, IntentOptions, MusicIntent } from "@barscadence/barsdatamodels";
import { Rng } from "../random/Rng";
import { NoteEvent } from "../score/Score";
import { Step } from "../timeline/Timeline";
import { humanize } from "../rhythm/articulate";
import { CRASH, DRUM_PATTERNS, DrumFill, DrumPattern, fillsFor, HIT_VELOCITY, meterOf, patternsFor } from "../rhythm/drumPatterns";
import { Meter } from "../timeline/Meter";
import { clampLevel } from "../rhythm/onsets";
import { applyPocket, Pocket, pocketOf } from "../rhythm/pocket";
import { buildFill, FLAM_TICKS } from "../rhythm/fillBuilder";
import { ENERGY } from "../form/expression";
import { BuildContext, Technique } from "./Technique";

/**
 * A beat from the genre's pattern library, one bar repeated, with a second
 * pattern for the B and C phrases of the section's form (or, in a section
 * of one phrase, every fourth bar on busy settings), a fill in the last bar of a phrase
 * (a light one on plain settings) or section, and a crash where a new phrase lands. The section's type
 * decides whether it opens on a crash, crashes on every phrase, changes
 * beat, or holds the kick back. The song's feel swings it along with every
 * other part. The library has bars of 2/4, 3/4, 4/4, 5/4, 6/8, 7/8 and
 * 12/8; any other meter gets a beat built from its accents.
 *
 * With its fills built rather than taken from the library, each fill is
 * made for its bar from fragments, a pulse each, running down the kit
 * and building as it goes (see buildFill).
 *
 * Played rather than programmed, the drummer sits in the genre's pocket
 * (see pocket.ts) and varies the beat from bar to bar: from complexity 3,
 * ghost notes on the snare beside its hits and a kick pushed onto an
 * offbeat in the second half of a phrase's even bars, more of both the
 * busier it is; at any complexity, the hat opened on the last
 * offbeat of a phrase that has no fill, lifting into the next. Its fill at
 * the end of a section is sized by where the song goes next: bigger and
 * longer into a stronger section, smaller into a quieter one.
 */
export const groove: Technique = {
    id: DrumKitTechnique.GROOVE,
    intentType: MusicIntent.DRUM_KIT,

    build(context: BuildContext, options: IntentOptions, rng: Rng): NoteEvent[] {
        const { timeline } = context;
        const { meter } = timeline;
        const genre = typeof options.genre === "string" ? options.genre : "rock";
        const intensity = clampLevel(options.intensity, 5);
        const complexity = clampLevel(options.complexity, 4);
        const fills = options.fills === "none" || options.fills === "phrase" ? options.fills : "section";
        const shouldHumanize = options.humanize !== "off";
        const played = options.drummer === "played";
        const builtFills = options.fillsFrom === "built";
        const pocket = pocketOf(genre);
        // A played drummer's fill into the next section is as big as the step up (or down) to it.
        const energyStep = played && context.nextSectionType ? ENERGY[context.nextSectionType] - ENERGY[context.sectionType] : 0;
        const sectionFillIntensity = fillIntensityInto(intensity, energyStep);
        const loudness = 0.7 + 0.3 * (intensity / 10);

        const patternRng = rng.child("pattern");
        const candidates = patternsFor(genre, intensity, meter.signature);
        // A named beat is used as asked, from any genre, if it is a bar of this meter; the genre still picks the alternate.
        const named = typeof options.pattern === "string" && options.pattern !== "auto"
            ? DRUM_PATTERNS.find((pattern) => pattern.name === options.pattern && meterOf(pattern) === meter.signature)
            : undefined;
        const { form } = context;
        const main = named ?? pickMain(candidates, form.changesBeat, patternRng);
        const alternate = candidates.length > 1
            ? patternRng.pick(candidates.filter((pattern) => pattern !== main)) : main;
        // B and C phrases of the section's form play the second beat, so the band changes together; a section of
        // one phrase has no B, and on busy settings takes the second beat every fourth bar for variety instead.
        const onePhrase = timeline.phrases.length === 1;
        const fillRng = rng.child("fills");

        const steps = timeline.stepsBetween(context.startTick, context.endTick);
        const bars = groupByBar(steps);
        const events: NoteEvent[] = [];
        const ghosts = new Set<NoteEvent>();
        // Each flam's grace hit, and the accent it leads into.
        const graces = new Map<NoteEvent, NoteEvent>();
        let crashNextBar = context.startTick === 0 && form.opensWithCrash;
        // The kick sits out whole bars at the start of a section that asks it to. A metal
        // breakdown is the heaviest part of the song rather than a stripped one, so it keeps its kick.
        const barCount = Math.ceil(timeline.lengthTicks / meter.barTicks);
        const kickRestsFor = genre === "metal" ? 0 : form.kickRestsFor;
        const kickReturnsTick = Math.round(barCount * kickRestsFor) * meter.barTicks;

        for (const barSteps of bars) {
            const first = barSteps[0];
            const barStartTick = first.tick - first.stepInBar * meter.stepTicks;
            const barEndTick = barStartTick + meter.barTicks;
            const isLastBar = barSteps === bars[bars.length - 1];
            const endsSection = barEndTick >= timeline.lengthTicks;
            const endsPhrase = timeline.phraseEndsAt(barEndTick);
            const wantsFill = fills !== "none" && isLastBar
                && (endsSection || (fills === "phrase" && endsPhrase))
                || (fills === "phrase" && endsPhrase && !isLastBar);
            // Inside the block, a plain groove marks a phrase with the lightest fill; a busier one with any.
            const light = !isLastBar && complexity < 5;

            const building = played && isLastBar && endsSection;
            const fillIntensity = building ? sectionFillIntensity : intensity;
            const long = building && energyStep > 0;
            const fill = !wantsFill ? null
                : builtFills ? buildFill(meter, fillIntensity, complexity, genre, light, long, fillRng.child(`built:${first.bar}`))
                : pickFill(fillRng, meter, fillIntensity, first.bar, light, long);
            const fillStartStep = fill ? meter.stepsPerBar - fill.steps : Number.POSITIVE_INFINITY;
            const contrasting = timeline.phraseAt(first.bar).letter !== "0";
            const pattern = contrasting || (onePhrase && complexity >= 6 && first.bar % 4 === 3) ? alternate : main;
            const phraseLands = form.crashesEachPhrase
                && timeline.phraseStartsAt(barStartTick);
            const crashHere = crashNextBar || phraseLands;
            const variation = played && pattern
                ? varyBar(pattern, barSteps, meter, pocket, complexity, {
                    evenBarOfPhrase: (first.bar - timeline.phraseAt(first.bar).startBar) % 2 === 1,
                    liftsIntoPhrase: endsPhrase && fill === null,
                    before: fillStartStep,
                }, rng.child(`played:${first.bar}`))
                : null;

            for (const step of barSteps) {
                const inFill = step.stepInBar >= fillStartStep;
                const hits = inFill && fill
                    ? hitsAt(fill.voices, step.stepInBar - fillStartStep, complexity)
                    : pattern ? hitsAt(pattern.voices, step.stepInBar, complexity) : genericHits(step);
                for (const hit of variation?.(step.stepInBar, hits) ?? hits) {
                    if (hit.component === DrumKitComponent.KICK && step.tick < kickReturnsTick) {
                        continue;
                    }
                    const event = { tick: step.tick, durationTicks: meter.stepTicks, pitch: hit.component,
                        velocity: Math.min(1, hit.velocity * loudness) };
                    events.push(event);
                    if (hit.ghost) {
                        ghosts.add(event);
                    }
                    // A flam: a soft grace hit on the same drum just before the accent.
                    if (hit.flam && step.tick - FLAM_TICKS >= context.startTick) {
                        const grace = { tick: step.tick - FLAM_TICKS, durationTicks: FLAM_TICKS, pitch: hit.component,
                            velocity: Math.min(1, 0.45 * loudness) };
                        events.push(grace);
                        graces.set(grace, event);
                    }
                }
                if (step.stepInBar === 0 && crashHere) {
                    events.push({ tick: step.tick, durationTicks: meter.beatTicks, pitch: CRASH, velocity: Math.min(1, 0.95 * loudness) });
                }
            }
            crashNextBar = fill !== null;
        }

        const felt = played ? applyPocket(events, ghosts, genre, meter, context.startTick, context.endTick, graces) : events;
        return shouldHumanize ? humanize(felt, meter, rng.child("humanize")) : felt;
    },
};

function groupByBar(steps: Step[]): Step[][] {
    const bars: Step[][] = [];
    for (const step of steps) {
        const last = bars[bars.length - 1];
        if (last && last[0].bar === step.bar) {
            last.push(step);
        } else {
            bars.push([step]);
        }
    }
    return bars;
}

/** The seed's pick from the genre's beats, or, for a section that changes beat, another one. */
function pickMain(candidates: DrumPattern[], changesBeat: boolean, rng: Rng): DrumPattern | null {
    if (candidates.length === 0) {
        return null;
    }
    const pick = rng.pick(candidates);
    return changesBeat && candidates.length > 1 ? rng.pick(candidates.filter((pattern) => pattern !== pick)) : pick;
}

/** Fill intensity per unit of section energy stepped up or down into the next section (see ENERGY). */
const FILL_PER_ENERGY = 25;

/** How likely a candidate step gets a ghost note, per level of complexity past PLAIN. */
const GHOST_CHANCE = 0.07;

/** How likely an even bar of a phrase gets its kick pushed, per level of complexity past PLAIN. */
const PUSH_CHANCE = 0.06;

/** At this complexity and under, a played drummer adds no notes of its own; it still sits in its pocket and lifts. */
const PLAIN = 2;

const GHOST: Hit = { component: DrumKitComponent.SNARE, velocity: 0.35, ghost: true };

/** The intensity of a played drummer's fill into the next section: the groove's, moved by the step up or down in energy. */
export function fillIntensityInto(intensity: number, energyStep: number): number {
    return Math.max(1, Math.min(10, intensity + Math.round(FILL_PER_ENERGY * energyStep)));
}

function pickFill(rng: Rng, meter: Meter, intensity: number, bar: number, light: boolean, long: boolean = false): DrumFill | null {
    const fitting = fillsFor(meter, intensity);
    const shortest = Math.min(...fitting.map((fill) => fill.steps));
    const candidates = light ? fitting.filter((fill) => fill.steps === shortest) : fitting;
    if (candidates.length === 0) {
        return null;
    }
    // Into a stronger section the longer fills are likelier.
    return long ? candidates[rng.child(bar).weighted(candidates.map((fill) => fill.steps))] : rng.child(bar).pick(candidates);
}

/**
 * How a played drummer changes one bar of the pattern: a function from a
 * step's hits to the hits it plays. Only the steps before a fill change.
 */
function varyBar(pattern: DrumPattern, barSteps: Step[], meter: Meter, pocket: Pocket, complexity: number,
    bar: { evenBarOfPhrase: boolean; liftsIntoPhrase: boolean; before: number }, rng: Rng): (stepInBar: number, hits: Hit[]) => Hit[] {
    const plays = (component: DrumKitComponent, stepInBar: number) => {
        const char = pattern.voices[component]?.[stepInBar] ?? ".";
        return char !== "." && (char !== "g" || complexity >= 5);
    };
    const open = (stepInBar: number) => !plays(DrumKitComponent.KICK, stepInBar) && !plays(DrumKitComponent.SNARE, stepInBar);
    const usable = barSteps.filter((step) => step.stepInBar < bar.before);

    // Ghost notes on the sixteenths beside the snare's hits.
    const ghosts = new Set(pocket.ghosts
        ? usable.filter((step) => !step.isEighth && open(step.stepInBar)
            && (plays(DrumKitComponent.SNARE, step.stepInBar - 1) || plays(DrumKitComponent.SNARE, step.stepInBar + 1))
            && rng.child(`ghost:${step.stepInBar}`).next() < GHOST_CHANCE * (complexity - PLAIN))
            .slice(0, 2).map((step) => step.stepInBar)
        : []);

    // A kick pushed onto an offbeat eighth in the second half of an even bar.
    const pushes = usable.filter((step) => step.isEighth && !step.isBeat && step.stepInBar >= meter.stepsPerBar / 2 && open(step.stepInBar));
    const push = pocket.pushesKick && bar.evenBarOfPhrase && pushes.length > 0 && rng.child("push").next() < PUSH_CHANCE * (complexity - PLAIN)
        ? rng.child("push:where").pick(pushes).stepInBar : -1;

    // The hat opened on the bar's last offbeat eighth, the next closed hat choking it.
    const offbeats = usable.filter((step) => step.isEighth && !step.isBeat);
    const lift = pocket.openHats && bar.liftsIntoPhrase && offbeats.length > 0 ? offbeats[offbeats.length - 1].stepInBar : -1;

    return (stepInBar, hits) => {
        let varied = hits;
        if (stepInBar === lift) {
            varied = varied.map((hit) => (hit.component === DrumKitComponent.HI_HAT ? { ...hit, component: DrumKitComponent.OPEN_HI_HAT } : hit));
        }
        if (ghosts.has(stepInBar)) {
            varied = varied.concat(GHOST);
        }
        if (stepInBar === push) {
            varied = varied.concat({ component: DrumKitComponent.KICK, velocity: HIT_VELOCITY.x });
        }
        return varied;
    };
}

interface Hit {
    component: DrumKitComponent;
    velocity: number;
    /** A ghost note, which trails behind in a played drummer's pocket. */
    ghost?: boolean;
    /** An accent with a grace hit just before it. */
    flam?: boolean;
}

/** The hits a pattern or fill has at a step of its voices. Ghost notes only come in with complexity. */
function hitsAt(voices: DrumPattern["voices"], index: number, complexity: number): Hit[] {
    const hits: Hit[] = [];
    for (const [component, voice] of Object.entries(voices) as [string, string][]) {
        const char = voice[index] ?? ".";
        if (char === "." || (char === "g" && complexity < 5)) {
            continue;
        }
        hits.push({ component: Number(component) as DrumKitComponent, velocity: HIT_VELOCITY[char] ?? 0.85,
            ...(char === "g" ? { ghost: true } : {}), ...(char === "f" ? { velocity: 1, flam: true } : {}) });
    }
    return hits;
}

/** For meters without a library: kick on the strongest pulses, snare on the rest, hi-hat on the eighths. */
function genericHits(step: Step): Hit[] {
    const hits: Hit[] = [];
    const offbeatEighth = step.isEighth && !step.isBeat;
    if (step.isBeat) {
        hits.push(step.metricWeight >= 0.75
            ? { component: DrumKitComponent.KICK, velocity: 0.95 }
            : { component: DrumKitComponent.SNARE, velocity: 0.9 });
        hits.push({ component: DrumKitComponent.HI_HAT, velocity: 0.7 });
    } else if (offbeatEighth) {
        hits.push({ component: DrumKitComponent.HI_HAT, velocity: 0.5 });
    }
    return hits;
}
