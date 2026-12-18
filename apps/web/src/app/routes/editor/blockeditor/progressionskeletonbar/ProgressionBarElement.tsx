'use strict';

import styles from './ProgressionSkeletonBar.module.css';

import React, { Fragment, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { ChordModel, ChordProgressionModel, DurationUtils, SongBlockModel } from '@barscadence/barsdatamodels';
import { BaseDuration } from '@barscadence/barsdatamodels';
import { GridSizeContext } from '../../frameworkeditor/GridSizeContext';
import { useEditorStore } from '../../state/EditorState';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../../../../common/components/actions/ActionContextMenu';
import { useSectionProgressionActions } from '../../actions/UseProgressionActions';
import { useEditorLayout } from '../../layout/EditorLayout';
import { FrameworkSelectionContext } from '../../frameworkeditor/FrameworkSelectionContext';
import { BarsTooltip } from '../../../../common/components/primitives/tooltip/BarsTooltip';
import { TutorialContext } from '../../../../tutorials/TutorialContext';
import * as UUID from 'uuid';
import Joyride, { Callback, Step, TooltipRenderProps } from 'react-joyride';
import { BarsProductTooltip } from '../../../../common/components/producttour/BarsProductTour';
import { PulsingDot } from '../../../../common/components/pulsingdot/PulsingDot';
import { transposeNote } from '../../../../utils/NoteUtils';

export interface ProgressionBarElementProps {
    chordProgressionModel : ChordProgressionModel;
    songBlockModel : SongBlockModel;
    definedWidth? : boolean;
    showHoverRemove? : boolean;
    isTutorialEligible : boolean;
    index? : number;
    backgroundRef : React.RefObject<HTMLDivElement>;
}

function getTotalBeatCount(chordProgressionModel : ChordProgressionModel, beatType : BaseDuration) : number {
    let accumulatedBeats : number = 0;
    for (let i = 0; i < chordProgressionModel.chordSequence.length; i++) {
        const proportion = DurationUtils.divideDurationByBaseDuration(
            chordProgressionModel.chordSequence[i].duration, beatType, true);
        accumulatedBeats += proportion;
    }

    return accumulatedBeats;
}

function getBeatCountForChord(chordModel : ChordModel, beatsType : BaseDuration) : number {
    return DurationUtils.divideDurationByBaseDuration(chordModel.duration, beatsType, true);
}

const PROGRESSION_ELEMENT_TUTORIAL_STATUS = 'progressionBarTutorial';

export function ProgressionBarElement(props : ProgressionBarElementProps) {
    const MENU_ID = 'menu_progressionBar_' + props.songBlockModel.songBlockId + '_' + props.chordProgressionModel.chordProgressionId + '_' + props.index;
    const progressionElementId = useMemo(() => {
        return UUID.v4();
    }, []);

    const { getTutorialStatus, setTutorialStatus } = useContext(TutorialContext);

    const { selectedSongBlockIds, setSelectedSongBlockIds, setSelectedIntentIds, setSelectedInstrumentIds } = useContext(FrameworkSelectionContext);

    const { show, hideAll } = useContextMenu({
        id: MENU_ID,
    });

    const { beatWidthInPixels } = useContext(GridSizeContext);
    const getChordProgressionById = useEditorStore(state => state.getChordProgressionById);
    const chordProgressions = useEditorStore(state => state.chordProgressions);
    const [isActive, setIsActive] = useState<boolean>(false);

    const timeSignature : string = useEditorStore(state => state.songFramework.songFrameworkMetadata.timeSignature);
    const beatsPerMeasure = parseInt(timeSignature.split('/')[0]);
    const beatsType = timeSignature.split('/')[1] as BaseDuration;

    // A section in another key shows its chords where they are heard.
    const chordLabel = (chordModel : ChordModel | undefined) : string =>
        chordModel ? transposeNote(chordModel.tonicNote, props.songBlockModel.transpose ?? 0) + ' ' + chordModel.chordType : '';

    // A progression is dragged along the chord bar with a mouse; a finger assigns progressions from the sheet.
    const { input } = useEditorLayout();
    const {attributes, listeners, setNodeRef, transform, transition, isDragging, isSorting} = useSortable({
        id: props.chordProgressionModel.chordProgressionId + '_' + props.index,
        disabled: input === 'coarse',
    });

    const endMarkerRef = React.useRef<HTMLDivElement | null>(null);

    const [shouldShowProgressionBarTutorial, setShouldShowProgressionBarTutorial] = useState<boolean>(
        !getTutorialStatus(PROGRESSION_ELEMENT_TUTORIAL_STATUS) && props.isTutorialEligible);
    const [showTutorial, setShowTutorial] = useState(false);

    useEffect(() => {    
        if (!props.isTutorialEligible) {
            setShouldShowProgressionBarTutorial(false);
        } else {
            setShouldShowProgressionBarTutorial(!getTutorialStatus(PROGRESSION_ELEMENT_TUTORIAL_STATUS));
        }
    
    }, [props.isTutorialEligible]);

    useEffect(() => {
        if (isDragging || isSorting) {
            hideAll();
        }
    }, [isDragging, isSorting]);

    /**
     * Create the end marker for the progression bar element.
     * Also provides clean up. I'm using refs here because recomputing the end of each
     * progression element is fucking expensive, and I dont want to be passing this data around
     * with a context when I can just short circuit the process here
     */
    useEffect(() => {
        endMarkerRef.current = document.createElement('div');
        endMarkerRef.current.className = styles.progressionMarker;
        props.backgroundRef.current?.appendChild(endMarkerRef.current);

        return () => {
            props.backgroundRef.current?.removeChild(endMarkerRef.current as Node);
            endMarkerRef.current?.remove();
            endMarkerRef.current = null;
        }
    }, []);

    const joyrideState : Step[] = useMemo(() => {
        return [
            {
                target: `${'#progression_' + progressionElementId}`,
                title: 'Progressions',
                content: `This is a Progression. Progressions represent groupings of chords that play in a sequence.
                          Multiple progressions can exist in the same Section, and will play in the order in which
                          they are placed.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#progression_' + progressionElementId}`,
                title: 'Timing Chords',
                content: `Chords in Progressions line up with the track grid. Each column represents a beat in the song.
                          A chord can span multiple beats. Intents will perform using the chords in the Progression
                          that they are aligned with.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#progression_' + progressionElementId}`,
                title: 'Arranging Progressions',
                content: `You can rearrange the order of Progressions by dragging and dropping them.`,
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#progression_' + progressionElementId}`,
                title: 'Removing Progressions',
                content: `You can remove a Progression by right clicking on it and selecting 'Remove'.
                          This will remove the Progression from the Section, and it wont delete the Progression.`,
                disableBeacon: true,
                placement: 'right-start',
            }
        ];
    }, [props.chordProgressionModel, progressionElementId]);

    /**
     * The total beats that exist within this progression. These are used for grid columns
     */
    const totalBeats = useMemo(() => {
        return getTotalBeatCount(props.chordProgressionModel, beatsType);
    }, [props.chordProgressionModel, beatsPerMeasure, beatsType]);

    /**
     * Computed column ranges for each chord
     */
    const chordBeatRanges : number[][] = useMemo(() => {
        const tempChordBeatRanges : number[][] = [];
        let accumulatedBeatsForChord : number = 0;

        for (let i = 0; i < props.chordProgressionModel.chordSequence.length; i++) {
            const chordModel = props.chordProgressionModel.chordSequence[i];
            const chordBeatCount = getBeatCountForChord(chordModel, beatsType);
            tempChordBeatRanges.push([accumulatedBeatsForChord, accumulatedBeatsForChord + chordBeatCount]);
            accumulatedBeatsForChord += chordBeatCount;
        }

        return tempChordBeatRanges;
    }, [props.chordProgressionModel.chordSequence, beatsPerMeasure,  beatsType, getBeatCountForChord]);

    /**
     * Computed aggregation of beats for all previous progressions up to this one.
     */
    const accumulatedBeats = useMemo(() => {
        let tempAccumulatedBeats = 0;

        for (let i = 0; i < props.songBlockModel.progressionIds.length; i++) {
            let chordProgressionId = props.songBlockModel.progressionIds[i];
            if (i === props.index) {
                break;
            }
    
            const chordProgressionModel = getChordProgressionById(chordProgressionId);
            if (!chordProgressionModel) {
                continue;
            }
    
            const totalBeats = getTotalBeatCount(chordProgressionModel, beatsType);
            tempAccumulatedBeats += totalBeats;
        }
    
        return tempAccumulatedBeats;
    }, [props.songBlockModel.progressionIds, props.index, beatsPerMeasure, beatsType, chordProgressions]);

    /**
     * This is to update the end marker ref to ensure that it matches the current
     * accumulated beats
     */
    useEffect(() => {
        if (!endMarkerRef.current) {
            return;
        }

        endMarkerRef.current.style.gridColumnStart = `${accumulatedBeats + 1}`;
        endMarkerRef.current.style.gridColumnEnd = `${accumulatedBeats + 2}`;

        if (props.index === 0) {
            endMarkerRef.current.style.borderLeft = 'none';
        } else {
            endMarkerRef.current.style.borderLeft = '1px solid var(--color-neutral-675)';
        }
    }, [accumulatedBeats]);

    /**
     * Show the context menu when the user right clicks on the progression bar element
     */
    const displayMenu = useCallback((event : React.MouseEvent) => {
        if (!selectedSongBlockIds.includes(props.songBlockModel.songBlockId)) {
            setSelectedSongBlockIds([props.songBlockModel.songBlockId]);
            setSelectedIntentIds([]);
            setSelectedInstrumentIds([]);
        }

        show({
            event,
        });
    }, [show, props.songBlockModel.songBlockId, selectedSongBlockIds,setSelectedSongBlockIds,
        setSelectedIntentIds, setSelectedInstrumentIds]);

    const { removeFromSection } = useSectionProgressionActions(props.songBlockModel.songBlockId,
        props.chordProgressionModel.chordProgressionId, props.index as number);

    let measureGridStart = accumulatedBeats + 1;
    let measureGridEnd = measureGridStart + totalBeats;

    const style = Object.assign({}, {
        gridColumnStart: measureGridStart,
        gridTemplateColumns: `repeat(${totalBeats}, ${beatWidthInPixels}px)`,
        gridColumnEnd: measureGridEnd
    });

    let draggingStyle : React.CSSProperties = {};
    if (isDragging || isSorting) {
        draggingStyle = transform ? {
            transform: `translate3d(${transform.x}px, 0px, 0)`,
            zIndex: 1,
            transition,
        } : {};
    }

    const handleTutorialCallback : Callback = useCallback((data) => {
        if (data.action === 'close') {
            setShowTutorial(false);
        } else if (data.action === 'next' && data.status === 'finished' && data.lifecycle === 'complete') {
            setShouldShowProgressionBarTutorial(false);
            setTutorialStatus(PROGRESSION_ELEMENT_TUTORIAL_STATUS, true);
        }
    }, []);

    return (
    <div
        className={ (isActive) ? [styles.progressionBarElementContainer, styles.active].join(' ') : styles.progressionBarElementContainer }
        ref={setNodeRef}
        id={ 'progression_' + progressionElementId }
        onContextMenu={displayMenu}
        {...attributes}
        {...listeners}
        style={Object.assign({}, style, draggingStyle)}>
        <Joyride
            steps={joyrideState}
            tooltipComponent={ BarsProductTooltip }
            floaterProps={{
                hideArrow: true,
            }}
            continuous={ true }
            run={ showTutorial }
            callback={ handleTutorialCallback }
            styles={{
                options: {
                    zIndex: 9999,
                }
            }}
            disableScrollParentFix />
        { (shouldShowProgressionBarTutorial && !showTutorial) && (
            <PulsingDot
                onClick={ () => { setShowTutorial(true); } }
                className={ styles.tutorialDot } />
        )}
        { props.chordProgressionModel.chordSequence.map((chordModel, index) => {
            return (
            <Fragment key={ 'progressionBarElementChord_' + index }>
                { (chordBeatRanges[index][1] - chordBeatRanges[index][0] <= 2) && ( 
                <BarsTooltip
                    placement='top'
                    title={<Fragment>
                        { chordLabel(chordModel) }
                        { chordModel?.rootNote && chordModel?.rootNote !== '' && `/${chordModel?.rootNote}`}
                    </Fragment>}>
                    <div
                    className={ [styles.progressionBarElementChord].join(' ') }
                    style={{
                            gridColumnStart: chordBeatRanges[index][0] + 1,
                            gridColumnEnd: chordBeatRanges[index][1] + 1,
                        }}>
                        <Fragment>
                                { (chordBeatRanges[index][1] - chordBeatRanges[index][0] === 1) && (
                                    <span className={ [styles.barsText, styles.chordName].join(' ') }></span>
                                )}
                                {(chordBeatRanges[index][1] - chordBeatRanges[index][0] > 1) && (
                                    <span className={ [styles.barsText, styles.chordName, styles.ellipses].join(' ') }>
                                        { chordLabel(chordModel) }
                                        { chordModel?.rootNote && chordModel?.rootNote !== '' && `/${chordModel?.rootNote}`}
                                    </span>
                                )}
                        </Fragment>
                    </div>
                </BarsTooltip>
                )}
                { (chordBeatRanges[index][1] - chordBeatRanges[index][0] > 2) && ( 
                <div
                    className={ [styles.progressionBarElementChord].join(' ') }
                    style={{
                            gridColumnStart: chordBeatRanges[index][0] + 1,
                            gridColumnEnd: chordBeatRanges[index][1] + 1,
                        }}>
                        {(chordBeatRanges[index][1] - chordBeatRanges[index][0] > 1) && (
                            <span className={ [styles.barsText, styles.chordName, styles.ellipses].join(' ') }>
                                { chordLabel(chordModel) }
                                { chordModel?.rootNote && chordModel?.rootNote !== '' && `/${chordModel?.rootNote}`}
                            </span>
                        )}
                    </div>
                )}
            </Fragment>
            )
        })}
        <ActionContextMenu id={ MENU_ID } onVisibilityChange={ setIsActive } actions={ [removeFromSection] } />
    </div>);
}

/*
    <Item onClick={() => {
        hideAll();
    }}>
        <PencilSymbol /> Resize
    </Item>
*/