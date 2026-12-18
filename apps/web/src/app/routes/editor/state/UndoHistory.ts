'use strict';

import throttle from 'lodash/throttle';
import type { ZundoOptions } from 'zundo';

/** At most one step of the editor's undo history every half second. */
export const UNDO_STEP_MILLISECONDS = 500;

/**
 * How the editor's undo history records changes, for zundo: at most one
 * step every so often, so a slider dragged or a field typed into is not a
 * step a frame. The first change in a while is recorded at once, as the
 * state before it; any made over the next moments wait, and the state
 * before the last of them is recorded at the end.
 *
 * Undo and redo first record a step still waiting, so they always take the
 * song back from the last change made. Without that, an undo within the
 * moment after two quick changes, as a New take a moment after an edit
 * and then its Undo, went back past both of them, and the step that had
 * been waiting was recorded after it, on top of the undo, which cleared
 * what it could redo.
 */
export function throttledHistory<TState>(milliseconds : number) : Pick<ZundoOptions<TState>, 'handleSet' | 'wrapTemporal'> {
    let recordWaiting = () => {};
    return {
        handleSet: (handleSet) => {
            const record = throttle<typeof handleSet>((state) => {
                handleSet(state);
            }, milliseconds);
            recordWaiting = () => {
                record.flush();
            };
            return record;
        },
        wrapTemporal: (storeInitializer) => (set, get, api) => {
            const history = storeInitializer(set, get, api);
            return {
                ...history,
                undo: (steps? : number) => {
                    recordWaiting();
                    history.undo(steps);
                },
                redo: (steps? : number) => {
                    recordWaiting();
                    history.redo(steps);
                },
            };
        },
    };
}
