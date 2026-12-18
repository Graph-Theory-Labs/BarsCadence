'use strict';

import styles from './MeasureElement.module.css';

import React, { useMemo } from 'react';

export interface EmptyMeasureElementProps {
    subdivisions : number;
    index : number;
}

export function EmptyMeasureElement(props : EmptyMeasureElementProps) {
    const beatMarkers = useMemo(() => {
        const tempBeatMarkers : JSX.Element[] = [];
        for (let i = 0; i < props.subdivisions; i++) {
            if (i == 0) {
                const style : React.CSSProperties = {
                    height: '100%',
                }

                tempBeatMarkers.push(
                    <div key={ `beat_marker_${i}` }
                        className={ styles.beatMarker } 
                        style={ style }>
                    </div>
                );
            } else {
                tempBeatMarkers.push(
                    <div key={ `beat_marker_${i}` } className={ styles.smallBeatMarker } />
                );
            }
        }

        return tempBeatMarkers;
    }, [props.subdivisions]);

    let measureGridStart = ((props.index) * props.subdivisions) + 1;
    let measureGridEnd = measureGridStart + props.subdivisions;

    const style = Object.assign({}, { gridColumnStart: measureGridStart, gridColumnEnd: measureGridEnd });
    
    return (
        <div className={ styles.measureElement } style={ style }>
            { beatMarkers }
        </div>
    );
}