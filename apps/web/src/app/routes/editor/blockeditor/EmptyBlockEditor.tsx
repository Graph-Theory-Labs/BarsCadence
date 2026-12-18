'use strict';

import { GridRuler } from '../../../common/components/ruler/GridRuler';
import { GridSizeContext } from '../frameworkeditor/GridSizeContext';
import styles from './BlockEditor.module.css';

import React, { Fragment, useContext } from 'react';

export interface EmptyBlockEditorProps {
    startingMeasureNumber : number;
    numberOfMeasures : number;
    totalBeats : number;
    beatsPerMeasure : number;
    beatNoteType : string;
}

export function EmptyBlockEditor(props : EmptyBlockEditorProps) {
    const { beatWidthInPixels } = useContext(GridSizeContext);

    const backgroundDividers : JSX.Element[] = [];
    for (let i = 0; i < props.numberOfMeasures; i++) {
        backgroundDividers.push(<div key={ i } className={ styles.backgroundDivider }></div>);
    }

    return (
    <div className={ styles.sectionContainer }>
        <div
            className={ styles.emptyBlockGridViewWidthSetter }
            style={{ width: props.totalBeats * beatWidthInPixels }}>
            <div className={ styles.utilityFloatingBar }>
                    <div className={ styles.utilityFloatingBarWrapper }>
                        <div className={ styles.emptyHolder }></div>
                    </div>
                    <GridRuler
                        noDragging
                        empty
                        numberOfMeasures={props.numberOfMeasures}
                        startingMeasureNumber={ props.startingMeasureNumber} />
                </div>
            <div className={ styles.emptyBlockGridView }>
                <div className={ styles.blockGridTracks }>
                    <div
                        className={ styles.backgroundDividerContainer }
                        style={{ width: beatWidthInPixels * props.beatsPerMeasure * props.numberOfMeasures }}>
                        { backgroundDividers }
                    </div>
                    <div className={ styles.emptyGrid }></div>
                </div>
            </div>
        </div>
    </div>
    );
}