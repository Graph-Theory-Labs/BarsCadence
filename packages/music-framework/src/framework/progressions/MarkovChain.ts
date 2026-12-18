'use strict';

/**
 * A simple MarkovChain that works with degrees (0, 1, 2, ... up to scale.length - 1).
 * If you want more elaborate "functional" transitions, adapt the keys to "T", "PD", "D", etc.
 */

export class MarkovChain {
    private transitions: number[][];
  
    /**
     * @param size The number of distinct states (e.g. scale degrees).
     */
    constructor(private size: number) {
      // Initialize an NxN matrix with zeros
      this.transitions = Array.from({ length: size }, () => 
        Array.from({ length: size }, () => 0)
      );
    }
  
    /**
     * Set the probability (or weight) of going from 'fromState' to 'toState'.
     */
    public setTransition(fromState: number, toState: number, probability: number) {
      if (fromState < 0 || fromState >= this.size) return;
      if (toState < 0 || toState >= this.size) return;
      this.transitions[fromState][toState] = probability;
    }
  
    /**
     * Normalize each row so they sum to 1. 
     * (Useful if you input raw weights. Must call before usage.)
     */
    public normalize() {
      for (let i = 0; i < this.size; i++) {
        const row = this.transitions[i];
        const sum = row.reduce((a, b) => a + b, 0);
        if (sum > 0) {
          for (let j = 0; j < this.size; j++) {
            row[j] = row[j] / sum;
          }
        }
      }
    }
  
    /**
     * Given the current state, pick the next state using the row's probability distribution.
     */
    public pickNextState(currentState: number): number {
      if (currentState < 0 || currentState >= this.size) {
        // fallback to random
        return Math.floor(Math.random() * this.size);
      }
  
      const row = this.transitions[currentState];
      const r = Math.random();
      let cumulative = 0;
      for (let j = 0; j < this.size; j++) {
        cumulative += row[j];
        if (r <= cumulative) {
          return j;
        }
      }
  
      // Fallback: if probabilities are malformed, return random
      return Math.floor(Math.random() * this.size);
    }
  }
  