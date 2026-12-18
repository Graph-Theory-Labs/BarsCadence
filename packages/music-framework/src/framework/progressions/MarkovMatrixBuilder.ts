'use strict';

import { Scale } from '@tonaljs/scale';
import { MarkovChain } from "./MarkovChain";

/**
 * A simplistic Markov matrix builder that tries to push from consonant -> dissonant or dissonant -> consonant.
 * Customize this to your taste or create multiple styled configurations.
 */
export function buildMarkovChainForScale(scale: Scale): MarkovChain {
  const chain = new MarkovChain(scale.notes.length);

  // Example approach: for each degree, 
  // if it's consonant, give higher weight to moving to dissonant degrees, 
  // if it's dissonant, give higher weight to moving to consonant degrees.
  // "Consonance" is a naive check based on intervals array.

  const intervals = scale.intervals; // e.g. ["1P", "2M", "3M", ...]

  for (let from = 0; from < intervals.length; from++) {
    for (let to = 0; to < intervals.length; to++) {
      if (from === to) {
        // small weight to stay on the same degree
        chain.setTransition(from, to, 0.1);
      } else {
        const fromIsConsonant = isConsonantInterval(intervals[from]);
        const toIsConsonant = isConsonantInterval(intervals[to]);
        // If fromIsConsonant != toIsConsonant, we assign higher weight, else lower
        chain.setTransition(from, to, fromIsConsonant !== toIsConsonant ? 0.4 : 0.2);
      }
    }
  }

  // Now normalize so each row sums to 1
  chain.normalize();

  return chain;
}

/** 
 * Example consonance check. 
 * Adjust or expand as needed for your harmonic taste or scale type.
 */
function isConsonantInterval(interval: string): boolean {
  const CONSONANT_INTERVALS = ["1P", "3M", "3m", "4P", "5P", "6M", "6m", "8P"];
  return CONSONANT_INTERVALS.includes(interval);
}