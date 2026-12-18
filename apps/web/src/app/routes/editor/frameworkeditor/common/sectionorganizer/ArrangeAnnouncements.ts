'use strict';

import type { Announcements, ScreenReaderInstructions, UniqueIdentifier } from '@dnd-kit/core';

/** Where a row of the arrangement is, from the id the list knows it by: its section's id, then its place. */
export function rowIndex(id : UniqueIdentifier) : number {
    return parseInt(String(id).split('_')[1]);
}

/** What a screen reader is told a row's grip does, which the keyboard does as it says. */
export const ARRANGE_INSTRUCTIONS : ScreenReaderInstructions = {
    draggable: 'To move a section, press space or enter on its grip, choose its place with the up and down arrow '
        + 'keys, and press space or enter to put it there, or escape to put it back.',
};

/**
 * What a screen reader hears as a row of Arrange's list is moved, by a
 * finger on its grip or by the keyboard: each section by its name and its
 * place in an arrangement of these names, as 'Moved Intro to position 3 of
 * 7', rather than by the ids the list knows the rows by. Each new place it
 * is over is said once; the row's own, as it is picked up, is left to the
 * words that say it was picked up.
 */
export function arrangeAnnouncements(names : string[]) : Announcements {
    const name = (id : UniqueIdentifier) => names[rowIndex(id)] || 'Section';
    const position = (id : UniqueIdentifier) => `position ${rowIndex(id) + 1} of ${names.length}`;
    let lastOver : UniqueIdentifier | null = null;
    return {
        onDragStart: ({ active }) => {
            lastOver = active.id;
            return `Picked up ${name(active.id)}, at ${position(active.id)}.`;
        },
        onDragOver: ({ active, over }) => {
            if ((over?.id ?? null) === lastOver) {
                return undefined;
            }
            lastOver = over?.id ?? null;
            return over ? `${name(active.id)} is over ${position(over.id)}.` : `${name(active.id)} is no longer over the list.`;
        },
        onDragEnd: ({ active, over }) => {
            if (!over || over.id === active.id) {
                return `Put ${name(active.id)} down where it was, at ${position(active.id)}.`;
            }
            return `Moved ${name(active.id)} to ${position(over.id)}.`;
        },
        onDragCancel: ({ active }) => `Put ${name(active.id)} back at ${position(active.id)}.`,
    };
}
