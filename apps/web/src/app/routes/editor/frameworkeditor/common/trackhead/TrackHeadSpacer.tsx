'use strict';

import styles from './TrackHeadSpacer.module.css';

import * as React from 'react';

export interface TrackHeadSpacerProps {

}

export function TrackHeadSpacer(props: TrackHeadSpacerProps) {

    return (
    <div className={ styles.trackHeadSpacerContainer }>
        <div className={ styles.trackHeadSpacerFalseHeader } />
    </div>
    );
}