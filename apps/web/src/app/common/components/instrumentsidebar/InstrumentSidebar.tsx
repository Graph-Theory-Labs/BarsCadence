'use strict';

import styles from './InstrumentSidebar.module.css';

import React, { Fragment, RefObject, useCallback, useContext, useMemo, useState } from 'react';
import * as UUID from 'uuid';
import { BaseInstrumentModel, DrumKitInstrumentModel, InstrumentModel, InstrumentType } from '@barscadence/barsdatamodels';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import { NameUtils } from '../../../utils/NameUtils';
import { InstrumentSidebarElement } from './InstrumentSidebarElement';
import { BarsButton } from '../primitives/button/BarsButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import PlusSymbol from '../../../../assets/icons/PlusSymbol.svg';
import { DndContext, DragEndEvent, MouseSensor, TouchSensor, closestCenter, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { SortableContext, arrayMove, rectSortingStrategy } from '@dnd-kit/sortable';
import Typography from '@mui/material/Typography';
import Scrollbar from 'react-scrollbars-custom';
import DrumsSymbol from '../../../../assets/icons/DrumsSymbol.svg';
import JazzSymbol from '../../../../assets/icons/JazzSymbol.svg';
import MuteActionSymbol from '../../../../assets/icons/MuteActionSymbol.svg';
import DeleteTrashCanSymbol from '../../../../assets/icons/DeleteTrashCanSymbol.svg';
import EllipsisSymbol from '../../../../assets/icons/EllipsisSymbol.svg';
import DrumKitSymbol from '../../../../assets/icons/DrumKitSymbol.svg';
import { BatchSelectionContext } from './BatchSelectionContext';
import { BarsButtonGroup } from '../primitives/buttongroup/BarsButtonGroup';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { FrameworkSelectionContext } from '../../../routes/editor/frameworkeditor/FrameworkSelectionContext';
import { InstrumentTrackContext } from '../../../routes/editor/blockeditor/BlockEditorContext';
import { PulsingDot } from '../pulsingdot/PulsingDot';
import Joyride, { Callback, Step, TooltipRenderProps } from 'react-joyride';
import { InstrumentVolumeControllerContext } from './InstrumentVolumeControllerContext';
import { BaseSynth } from '../../../mediaplayer/synths/BaseSynth';
import { BarsProductTooltip } from '../producttour/BarsProductTour';
import { TutorialContext } from '../../../tutorials/TutorialContext';
import { useEditorLayout } from '../../../routes/editor/layout/EditorLayout';

export interface InstrumentSidebarProps {
    instrumentModelIds: string[];
    scrollbarRef?: RefObject<Scrollbar>;
}

export const InstrumentSidebar = React.memo((props : InstrumentSidebarProps) => {
    const { mutedInstrumentIds, setMutedInstrumentIds } = useContext(InstrumentTrackContext);
    const { getTutorialStatus, setTutorialStatus } = useContext(TutorialContext);

    const dropdownMenuId = 'instrumentSidebarDropdownMenu';
    const addInstrumentButtonId = 'addInstrumentButton';

    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const isDropdownOpen = Boolean(anchorEl);

    const addInstrument = useEditorStore(state => state.addInstrument);
    const setInstrumentIds = useEditorStore(state => state.setInstrumentIds);
    const deleteInstrumentById = useEditorStore(state => state.deleteInstrumentById);
    const deleteInstrumentsById = useEditorStore(state => state.deleteInstrumentsById);

    const [activeInstrumentControllerId, setActiveInstrumentControllerId] = useState<string>('');
    const [shouldShowInstrumentTutorial, setShouldShowInstrumentTutorial] = useState<boolean>(!getTutorialStatus('instrumentSidebarTutorial'));
    const [showTutorial, setShowTutorial] = useState(false);
    const { selectedInstrumentIds, setSelectedInstrumentIds } = useContext(FrameworkSelectionContext);
    const layout = useEditorLayout();

    // The editor's one list of muted tracks, which the lanes and the phone's sheet read too; a track deleted
    // while muted is not playing, but it is not one of these either.
    const playingCount = props.instrumentModelIds.filter((instrumentId) => !mutedInstrumentIds.includes(instrumentId)).length;

    const mouseSensor = useSensor(MouseSensor, {
        // Require the mouse to move by 10 pixels before activating
        activationConstraint: {
            distance: 10,
        },
    });
    const touchSensor = useSensor(TouchSensor, {
        // Press delay of 250ms, with tolerance of 5px of movement
        activationConstraint: {
            delay: 250,
            tolerance: 5,
        },
    });

    const sensors = useSensors(mouseSensor, touchSensor);

    const joyrideState : Step[] = useMemo(() => {
        if (props.instrumentModelIds.length === 0) {
            return [];
        }

        return [
            {
                target: `${'.' + styles.instrumentList}`,
                title: 'Instrument Control Sidebar',
                content: 'Here you can add and remove instruments, as well as control the volume of each instrument.',
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#' + 'instrument_sidebar_' + props.instrumentModelIds[0]}`,
                title: 'About Instruments',
                content: 'An instrument is something that can play notes and create sound. There are two different types: Instruments and Drum Kits.',
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#' + addInstrumentButtonId}`,
                title: 'Adding an Instrument',
                content: 'Click here to add an instrument to your song.',
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#' + 'instrument_sidebar_' + props.instrumentModelIds[0] + '_volume'}`,
                title: 'Controlling Instrument Volume',
                content: 'Click here to control the volume of this instrument. You can also right click on the instrument to mute it.',
                disableBeacon: true,
                placement: 'right-start',
            },
            {
                target: `${'#' + 'instrument_sidebar_' + props.instrumentModelIds[0]}`,
                title: 'Editing an Instrument',
                content: 'Clicking an instrument will select it, allowing you to edit the instrument in the Context Editor. You can also drag and drop instruments to re-order them.',
                disableBeacon: true,
                placement: 'right-start',
            },
        ];
    }, [props.instrumentModelIds]);

    /**
     * add an instrument model to the editor
     */
    const addInstrumentModel = useCallback((isDrumKit : boolean) => {
        let instrumentModel : BaseInstrumentModel;

        if (!isDrumKit) {
            instrumentModel = {
                instrumentShortName: NameUtils.getUniqueName("Instrument"),
                instrumentId: UUID.v4(),
                instrumentType: InstrumentType.INSTRUMENT,
                gamutDefinition: {
                    lowerBound: 'E2',
                    upperBound: 'E6'
                },
                uiData: {
                    samplerDeviceOptions: {
                        samplerDeviceId: 'acoustic_guitar_nylon',
                        synthDeviceId:  '',
                        deviceName: '',
                        volumePercentage: BaseSynth.INITIAL_VOLUME_PERCENTAGE
                    },
                    
                }
            } as InstrumentModel;
        } else {
            instrumentModel = {
                instrumentShortName: NameUtils.getUniqueName("Drum Kit"),
                instrumentType: InstrumentType.DRUM_KIT,
                instrumentId: UUID.v4(),
                drumKitMapId: 'GENERAL_MIDI',
                uiData: {
                    samplerDeviceOptions: {
                        samplerDeviceId: 'drumkit_v6',
                        synthDeviceId:  '',
                        deviceName: '',
                        volumePercentage: BaseSynth.INITIAL_VOLUME_PERCENTAGE
                    },
                }
            } as DrumKitInstrumentModel;
        }

        addInstrument(instrumentModel);
    }, [addInstrument]);

    /**
     * handle the click event for the add instrument button
     * @param event 
     */
    const handleDropdownClick = useCallback((event : React.MouseEvent) => {
        setAnchorEl(event.currentTarget as HTMLElement);
    }, []);

    /**
     * handle the close event for the add instrument button
     */
    const handleDropdownClose = useCallback(() => {
        setAnchorEl(null);
    }, []);

    /**
     * handle the drag end event for the instrument list, which triggers
     * re-ordering of instruments in the editor
     */
    const handleDragEnd = useCallback((event : DragEndEvent) => {
        const {active, over} = event;

        if (!over || active.id === over.id) {
            return;
        }

        const oldIndex = props.instrumentModelIds.indexOf(active.id as string);
        const newIndex = props.instrumentModelIds.indexOf(over.id as string);
        
        setInstrumentIds(arrayMove(props.instrumentModelIds, oldIndex, newIndex));
    }, [props.instrumentModelIds]);

    /**
     * handle the click event for the batch mute button
     */
    const batchMute = useCallback((event : React.MouseEvent) => {
        if (selectedInstrumentIds.length === 0) {
            return;
        }

        for (let i = 0; i < selectedInstrumentIds.length; i++) {
            const batchedInstrumentId = selectedInstrumentIds[i];
            BarsMediaPlayer.toggleMute(batchedInstrumentId);
        }
    }, [selectedInstrumentIds]);

    /**
     * handle the click event for the batch delete button
     */
    const batchDelete = useCallback((event : React.MouseEvent) => {
        if (selectedInstrumentIds.length === 0) {
            return;
        }

        setSelectedInstrumentIds([]);

        BarsMediaPlayer.stopPlaybackOfMidiContent();

        deleteInstrumentsById(selectedInstrumentIds);
        setSelectedInstrumentIds([]);
    }, [selectedInstrumentIds, deleteInstrumentById, setSelectedInstrumentIds]);

    /**
     * add an instrument ID to the instrument mute list
     */
    const appendToInstrumentMuteList = useCallback((instrumentId : string) => {
        setMutedInstrumentIds(prevList => {
            if (prevList.includes(instrumentId)) {
                return prevList;
            }

            return [...prevList, instrumentId];
        });
    }, [setMutedInstrumentIds]);

    /**
     * remove an instrument ID from the instrument mute list
     */
    const removeFromInstrumentMuteList = useCallback((instrumentId : string) => {
        setMutedInstrumentIds(prevList => {
            const index = prevList.indexOf(instrumentId);

            if (index !== -1) {
                return [...prevList.slice(0, index), ...prevList.slice(index + 1)];
            }

            return prevList;
        });
    }, [setMutedInstrumentIds]);

    const handleTutorialCallback : Callback = useCallback((data) => {
        if (data.action === 'close') {
            setShowTutorial(false);
        } else if (data.action === 'next' && data.status === 'finished' && data.lifecycle === 'complete') {
            setShouldShowInstrumentTutorial(false);
            setTutorialStatus('instrumentSidebarTutorial', true);
        }
    }, [shouldShowInstrumentTutorial]);

    return (
    <InstrumentVolumeControllerContext.Provider value={{
        activeInstrumentControllerId,
        setActiveInstrumentControllerId
    }}>
    <div className={styles.instrumentList}>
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
        <div className={ layout.trackHeads === 'compact' ? [styles.instrumentListOptionsContainer, styles.compact].join(' ') : styles.instrumentListOptionsContainer }>
            <div className={ styles.instrumentListOptionsMetaContainer }>
                {(selectedInstrumentIds.length === 0) && (
                <Fragment>
                    <Typography noWrap className={ [styles.barsText, styles.instrumentListOptionsTitle].join(' ') }>
                        Instruments
                    </Typography>
                    <Typography noWrap className={ [styles.barsText, styles.instrumentListOptionsSubtitle].join(' ') }>
                        { playingCount } playing
                    </Typography>
                </Fragment>)}
                {(selectedInstrumentIds.length > 0) && (
                <Fragment>
                    <Typography noWrap className={ [styles.barsText, styles.instrumentListOptionsSubtitle].join(' ') }>
                        { selectedInstrumentIds.length } selected
                    </Typography>
                </Fragment>)}
            </div>
            {(selectedInstrumentIds.length === 0 && props.instrumentModelIds.length > 0 && shouldShowInstrumentTutorial) && (
                <div className={ styles.tutorialContainer }>
                    <PulsingDot
                        onClick={ () => { setShowTutorial(true); } }
                        className={ styles.tutorialDot } />
                </div>
            )}
            { (selectedInstrumentIds.length > 0) && (
            <div className={ styles.batchContainer }>
                <span
                    tabIndex={0}
                    onClick={() => {
                        setSelectedInstrumentIds([]);
                    }}
                    className={ [styles.barsText, styles.instrumentListOptionsTitle, styles.textLink].join(' ') }>
                    Unselect
                </span>
                { layout.trackHeads === 'full' && (
                <BarsButtonGroup>
                    <BarsButton
                        iconLeft={ <MuteActionSymbol /> }
                        onClick={ batchMute }
                        size='small'
                        level='secondary' />
                    <BarsButton
                        iconLeft={ <DeleteTrashCanSymbol /> }
                        size='small'
                        onClick={ batchDelete }
                        level='secondary' />
                    <BarsButton
                        id={addInstrumentButtonId}
                        iconLeft={ <EllipsisSymbol /> }
                        size='small'
                        onClick={handleDropdownClick}
                        ariaControls={isDropdownOpen ? dropdownMenuId: undefined}
                        ariaHasPopup={true}
                        ariaExpanded={isDropdownOpen ? true : false}
                        level='secondary' />
                </BarsButtonGroup>
                )}
            </div>
            )}
            { layout.gridEditing && layout.trackHeads === 'full' && (!selectedInstrumentIds || selectedInstrumentIds.length === 0) && (
                <BarsButton
                    id={addInstrumentButtonId}
                    iconLeft={ <PlusSymbol /> }
                    size='small'
                    onClick={handleDropdownClick}
                    ariaControls={isDropdownOpen ? dropdownMenuId: undefined}
                    ariaHasPopup={true}
                    tooltip='Add Instrument'
                    ariaExpanded={isDropdownOpen ? true : false}
                    level='secondary' />
            )}
            <Menu
                id={dropdownMenuId}
                anchorEl={anchorEl}
                open={isDropdownOpen}
                onClose={handleDropdownClose}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                }}
                MenuListProps={{
                'aria-labelledby': addInstrumentButtonId,
                }}>
                <MenuItem
                    disableRipple={true}
                    onClick={() => {
                        addInstrumentModel(false);
                        handleDropdownClose();
                    }}><JazzSymbol /> Add Instrument</MenuItem>
                <MenuItem
                    disableRipple={true}
                    onClick={() => {
                        addInstrumentModel(true);
                        handleDropdownClose();
                    }}><DrumsSymbol /> Add Drum Kit</MenuItem>
            </Menu>
        </div>
        <DndContext
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            sensors={sensors}
            onDragEnd={handleDragEnd}>
            <div
                id={ 'instrumentsWrapper' }
                style={{ minHeight: 0 }}
                className={styles.instrumentsWrapper}>
                <SortableContext items={ props.instrumentModelIds } strategy={rectSortingStrategy}>
                    { props.instrumentModelIds.map((instrumentModelId, index) => {
                        return (
                        <InstrumentSidebarElement
                            id={ 'instrument_sidebar_' + instrumentModelId }
                            key={ 'instrument_sidebar_' + instrumentModelId }
                            index={ index }
                            appendToInstrumentMuteList={ appendToInstrumentMuteList }
                            removeFromInstrumentMuteList={ removeFromInstrumentMuteList }
                            instrumentModelId={ instrumentModelId } />
                        );
                    }) }
                </SortableContext>
                {(props.instrumentModelIds.length === 0) && (
                    <div className={ styles.noInstrumentsContainer }>
                        <div className={ styles.noInstrumentIcon }>
                            <DrumKitSymbol />
                        </div>
                        <div className={ styles.noInstrumentInformation }>
                            <Typography className={ [styles.barsText, styles.noInstrumentsTitle].join(' ') }>
                                Create your first Instrument
                            </Typography>
                            <Typography className={ [styles.barsText, styles.noInstrumentsSubtitle].join(' ') }>
                                Create an instrument to get started
                            </Typography>
                        </div>
                        <BarsButton
                            id={addInstrumentButtonId}
                            iconLeft={ <PlusSymbol /> }
                            size='small'
                            label='Add Instrument'
                            onClick={handleDropdownClick}
                            ariaControls={isDropdownOpen ? dropdownMenuId: undefined}
                            ariaHasPopup={true}
                            ariaExpanded={isDropdownOpen ? true : false}
                            level='secondary' />
                    </div>
                )}
            </div>
        </DndContext>
    </div>
    </InstrumentVolumeControllerContext.Provider>
    );
});
