'use strict';

import React from 'react';

/**
 * One thing a person can do to part of a song: delete a block, mute a track,
 * remove a section from the arrangement. An action says what it is and does
 * it; how it is offered is up to whoever lists it, whether a right-click menu,
 * a button or a row in a sheet. The hooks that make them sit in
 * routes/editor/actions, so every place that offers one runs the same code.
 */
export interface EditorAction {
    /** Unique among the actions it is listed with, for keys. */
    id : string;
    label : string;
    icon? : React.ReactNode;
    /** It deletes or removes something. */
    destructive? : boolean;
    /** Left out wherever it is listed, when it does not apply to what is selected. */
    hidden? : boolean;
    run : () => void;
}
