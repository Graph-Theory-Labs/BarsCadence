'use strict';

import styles from './InstrumentSidebar.module.css';

import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BaseInstrumentModel, InstrumentType } from '@barscadence/barsdatamodels';
import { FrameworkSelectionContext } from '../../../routes/editor/frameworkeditor/FrameworkSelectionContext';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import { useContextMenu } from 'react-contexify';
import { ActionContextMenu } from '../actions/ActionContextMenu';
import { useInstrumentActions } from '../../../routes/editor/actions/UseInstrumentActions';
import { MidiUtils } from '../../../utils/MidiUtils';
import { useSortable } from '@dnd-kit/sortable';
import Typography from '@mui/material/Typography';
import DrumsSymbol from '../../../../assets/icons/DrumsSymbol.svg';
import JazzSymbol from '../../../../assets/icons/JazzSymbol.svg';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { InstrumentVolumeController } from './InstrumentVolumeController';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';
import { InspectorContext } from '../../../routes/editor/frameworkeditor/InspectorContext';

export interface InstrumentSidebarElementProps {
    id : string;
    instrumentModelId: string;
    index : number;
    appendToInstrumentMuteList : (instrumentId : string) => void;
    removeFromInstrumentMuteList : (instrumentId : string) => void;
}

export const InstrumentSidebarElement = (props : InstrumentSidebarElementProps) => {
    const MENU_ID = 'menu_' + props.instrumentModelId;
    const instrumentModel = useEditorStore(state => state.getInstrumentById(props.instrumentModelId)) as BaseInstrumentModel;

    const layout = useEditorLayout();
    const { reveal } = useContext(InspectorContext);

    // Tracks are dragged into a new order only with a mouse, and only where the grid can be edited.
    const {attributes, listeners, setNodeRef, transform, transition, isDragging, isSorting} = useSortable({
        id: props.instrumentModelId,
        disabled: !layout.gridEditing || layout.input === 'coarse',
    });

    const { show, hideAll } = useContextMenu({
        id: MENU_ID,
    });

    const { setSelectedInstrumentIds, setSelectedIntentIds, isShiftPressed, selectedInstrumentIds, selectedIntentIds } = useContext(FrameworkSelectionContext);
    // A compact head is the instrument's name and nothing else.
    const isCompact = layout.trackHeads === 'compact';

    const [isMuted, setIsMuted] = useState<boolean>(false);

    useEffect(() => {
        if (isDragging || isSorting) {
            hideAll();
        }
    }, [isDragging, isSorting]);

    useEffect(() => {
        const onInstrumentMuteChange = (event : string, playerId : string, instrumentId : string, newMuteValue : boolean) => {
            if (instrumentId === props.instrumentModelId) {
                if (newMuteValue) {
                    props.appendToInstrumentMuteList(instrumentId);
                } else {
                    props.removeFromInstrumentMuteList(instrumentId);
                }

                setIsMuted(newMuteValue);
            }
        }

        const muteChangeListener = BarsMediaPlayer.onInstrumentMuteChange(onInstrumentMuteChange);

        return () => {
            muteChangeListener();
        }
    }, [props.instrumentModelId]);

    // This is a double tap operation to attempt to ensure that a virtual instrument has been created
    // for this instrument. Virtual instruments are first created when the zustand store is initialized.
    // after that they are created every time an instrument is added, and they are deleted every time an
    // instrument is deleted from the composition model. There is an edge case where the user could delete
    // an instrument, then undo the delete, and the virtual instrument would not be recreated. This is
    // an attempt to ensure that the virtual instrument is created.
    useEffect(() => {
        const ensureInstrumentLoaded = async () => {
            const hasVirtualInstrument : boolean = await MidiUtils.hasVirtualInstrument(instrumentModel);

            if (!hasVirtualInstrument) {
                await MidiUtils.createVirtualInstrument(instrumentModel);
            }
        }

        ensureInstrumentLoaded();
    }, [instrumentModel]);

    const selectInstrument = useCallback(() => {
        if (isShiftPressed && !selectedInstrumentIds.includes(props.instrumentModelId)) {
            setSelectedInstrumentIds([...selectedInstrumentIds, props.instrumentModelId]);
        } else if (selectedInstrumentIds.includes(props.instrumentModelId) && isShiftPressed) {
            setSelectedInstrumentIds(selectedInstrumentIds.filter((id) => id !== props.instrumentModelId));
        } else {
            setSelectedInstrumentIds([props.instrumentModelId]);
        }

        if (selectedIntentIds && selectedIntentIds.length > 0) {
            setSelectedIntentIds([]);
        }
    }, [props.index, props.instrumentModelId, isShiftPressed, selectedInstrumentIds, selectedIntentIds]);

    const instrumentActions = useInstrumentActions(props.instrumentModelId, isMuted, selectInstrument);

    const displayMenu = useCallback((event : React.MouseEvent) => {
        if (!selectedInstrumentIds.includes(props.instrumentModelId)) {
            selectInstrument();
        }

        show({
            event,
        });
    }, [show, props.instrumentModelId, props.index, selectedInstrumentIds, selectInstrument]);

    let className = styles.instrumentContainer;
    if (selectedInstrumentIds.includes(props.instrumentModelId)) {
        className += ' ' + styles.instrumentContainerSelected;
    }

    const style : React.CSSProperties = useMemo(() => {
        if (isDragging || isSorting) {
            return transform ? {
                transform: `translate3d(0px, ${transform.y}px, 0)`,
                zIndex: 1,
                transition,
            } : {};
        }

        return {};
    }, [isDragging, isSorting, transform, transition]);

    return (
    <div
        id={ props.id }
        className={ className }
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        style={style}
        data-selectable
        onContextMenu={displayMenu}
        onClick={(event) => { selectInstrument(); reveal(); } }>
        { !isCompact && (
            <div className={ styles.instrumentNumberContainer }>
                <span className={ [styles.barsText, styles.instrumentNumber].join(' ') }>{ props.index + 1 }</span>
            </div>
        )}
        <div className={ isCompact ? [styles.instrumentNameContainer, styles.compact].join(' ') : styles.instrumentNameContainer }>
            <div className={ styles.instrumentIconContainer }>
                { !isCompact && (
                    <span className={ styles.instrumentIconWrapper }>
                        { instrumentModel.instrumentType === InstrumentType.DRUM_KIT && (
                            <DrumsSymbol />
                        )}
                        { instrumentModel.instrumentType === InstrumentType.INSTRUMENT && (
                            <JazzSymbol />
                        )}
                    </span>
                )}
                <Typography noWrap={ !isCompact } className={ [styles.barsText, styles.instrumentName].join(' ') }>
                    { instrumentModel.instrumentShortName }
                </Typography>
            </div>
            { !isCompact && (
                <InstrumentVolumeController
                    id={ props.id + '_volume' }
                    isMuted={ isMuted }
                    isDragging={ isDragging }
                    toggleMute={ instrumentActions.toggleMute.run }
                    instrumentModel={ instrumentModel }  />
            )}
        </div>
        <ActionContextMenu
            id={ MENU_ID }
            actions={ [instrumentActions.edit, instrumentActions.toggleMute, instrumentActions.remove] } />
    </div>
    );
}
