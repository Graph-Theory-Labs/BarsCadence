'use strict';

import styles from './BarsSnackbar.module.css';

import React, { Fragment } from 'react';

export interface BarsSnackbarProps {
    /** Shown, or faded out of the way. */
    open : boolean;
    message : string;
    /** What its one button does, as 'Undo'. */
    actionLabel : string;
    onAction : () => void;
    /** Where it sits on the screen it is on, which is up to what shows it. */
    className? : string;
}

/**
 * A brief message near the foot of the screen with one action beside it, as
 * the song list's 'Composition Deleted | Undo'. It comes up a little as it
 * fades in and goes back down as it fades out, or only fades with Reduce
 * Motion. Until it has faded out it takes a tap on it, so one meant for its
 * button never reaches what is under it, though its button no longer acts;
 * once it has, it lets taps through, and its button can be neither tapped
 * nor focused. What shows it says where it sits, how far it comes up
 * (--snackbar-rise), and for how long.
 *
 * A screen reader hears the message as it shows, from a status region that
 * is always in the page and has the words put into it then; the words on
 * screen are kept from it, so it does not read them twice.
 */
export function BarsSnackbar(props : BarsSnackbarProps) {
    return (
    <Fragment>
        <span role='status' className={ styles.announcement }>
            { props.open ? props.message : '' }
        </span>
        <div className={ [styles.snackbar, props.open ? styles.open : '', props.className ?? ''].join(' ') }>
            <span aria-hidden='true' className={ [styles.barsText, styles.snackbarText].join(' ') }>{ props.message }</span>
            <div className={ styles.divider } />
            <button
                type='button'
                className={ [styles.barsText, styles.snackbarText, styles.action].join(' ') }
                disabled={ !props.open }
                onClick={ props.onAction }>
                { props.actionLabel }
            </button>
        </div>
    </Fragment>
    );
}
