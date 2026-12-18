'use strict';

import styles from './CompositionList.module.css';

import React, { Fragment, useCallback, useEffect, useState } from 'react';
import { BarsButton } from '../../../common/components/primitives/button/BarsButton';
import PlusSymbol from '../../../../assets/icons/PlusSymbol.svg';
import Scrollbar from 'react-scrollbars-custom';
import TextField from '@mui/material/TextField';
import DeleteTrashCanSymbol from '../../../../assets/icons/DeleteTrashCanSymbol.svg';
import WarningTriangleSymbol from '../../../../assets/icons/WarningTriangleSymbol.svg';
import { IconButton } from '../../../common/components/primitives/IconButton/IconButton';
import { TimeUtils } from '../../../utils/TimeUtils';
import { useNavigate } from 'react-router-dom';
import { EXPIRY_WARNING_DAYS, LocalCompositions, LocalCompositionView } from '../../../storage/LocalCompositions';
import { saveCompositionFile } from '../../../storage/SaveCompositionFile';
import ArrowUpDashedSymbol from '../../../../assets/icons/ArrowUpDashedSymbol.svg';
import { BarsTooltip } from '../../../common/components/primitives/tooltip/BarsTooltip';
import { BarsSnackbar } from '../../../common/components/primitives/snackbar/BarsSnackbar';
import Typography from '@mui/material/Typography';
import Modal from '@mui/material/Modal';
import Box from '@mui/material/Box';
import { OpenFileButton } from '../openfile/OpenFileButton';
import RadioMusicSymbol from '../../../../assets/icons/RadioMusicSymbol.svg';
import { useLatestRef } from '../../contexteditor/common/UseLatestRef';

const DELETE_TOOLTIP_TIMEOUT = 5000;

interface DeletionState {
    timeoutId: NodeJS.Timeout | null;
    itemToDelete: any | null;
    itemIndex: number;
}
export interface CompositionListProps {
    compositionList : LocalCompositionView[];
    setCompositionList : (compositionList : LocalCompositionView[]) => void;
}

export function CompositionList(props: CompositionListProps) {
    const navigate = useNavigate();

    const [isOpen, setIsOpen] = useState(false);
    const [deleteTooltipTimeoutFunction, setDeleteTooltipTimeoutFunction] = useState<NodeJS.Timeout | null>(null);
    const [deleteCandidateIndex, setDeleteCandidateIndex] = useState<number>(Number.MAX_SAFE_INTEGER);
    const [stashedListItem, setStashedListItem] = useState<any>(null);
    const [searchQueryText, setSearchQueryText] = useState<string>('');

    const [deletionState, setDeletionState] = useState<DeletionState>({
        timeoutId: null,
        itemToDelete: null, 
        itemIndex: Number.MAX_SAFE_INTEGER
    });

    // With nothing left to list, the welcome screen takes the list's place; but not while the last song's
    // deletion can still be undone, so deleting it has the same Undo as deleting any other.
    useEffect(() => {
        if (props.compositionList.length === 0 && deletionState.timeoutId === null) {
            navigate('/app/portal/nocompositions', { replace: true });
        }
    }, [props.compositionList, deletionState.timeoutId, navigate]);

    // A deletion still waiting when the list is left is carried out then: its Undo goes with the list, and a
    // list opened again before the time is up must not show the song.
    const deletionStateRef = useLatestRef(deletionState);
    useEffect(() => () => {
        const pending = deletionStateRef.current;
        if (pending.timeoutId) {
            clearTimeout(pending.timeoutId);
            LocalCompositions.remove(pending.itemToDelete.compositionId);
        }
    }, []);

    const clearPendingDeletion = useCallback(() => {
        if (deletionState.timeoutId) {
            clearTimeout(deletionState.timeoutId);
            // Execute the pending deletion immediately
            LocalCompositions.remove(deletionState.itemToDelete.compositionId);
        }
        setDeletionState({
            timeoutId: null,
            itemToDelete: null,
            itemIndex: Number.MAX_SAFE_INTEGER
        });
    }, [deletionState]);

    /**
     * Method to execute the delete operation on the bars client.
     */
    const executeDelete = useCallback(async () => {
        if (deleteTooltipTimeoutFunction !== null) {
            clearTimeout(deleteTooltipTimeoutFunction);
            setDeleteTooltipTimeoutFunction(null);
        }

        LocalCompositions.remove(stashedListItem.compositionId);

        setDeleteCandidateIndex(Number.MAX_SAFE_INTEGER);
        setStashedListItem(null);
    }, [stashedListItem, setDeleteCandidateIndex, deleteTooltipTimeoutFunction,
        deleteCandidateIndex, props.compositionList, setDeleteTooltipTimeoutFunction]);

    /**
     * Method to update state for opening the delete modal.
     */
    const openDeleteModal = useCallback((event: React.MouseEvent, compositionIndex: number) => {
        event.stopPropagation();
      
        // Clear any pending deletion first 
        clearPendingDeletion();
      
        setDeleteCandidateIndex(compositionIndex);
        setStashedListItem(props.compositionList[compositionIndex]);
        setIsOpen(true);
    }, [clearPendingDeletion, props.compositionList]);

    /**
     * Method to update state for closing the delete modal.
     */
    const onCloseButtonClick = useCallback((event : React.MouseEvent) => {
        setIsOpen(false);
    }, [setIsOpen]);

    /**
     * Method to handle the delete event on the delete modal.
     */
    const onDeleteButtonClick = useCallback(async () => {
        setIsOpen(false);
        
        // Clear any pending deletion first
        clearPendingDeletion();
      
        const newList = [...props.compositionList];
        newList.splice(deleteCandidateIndex, 1);
        props.setCompositionList(newList);
      
        // Set up new deletion timeout
        const timeoutId = setTimeout(() => {
            LocalCompositions.remove(stashedListItem.compositionId);
          setDeletionState({
                timeoutId: null,
                itemToDelete: null,
                itemIndex: Number.MAX_SAFE_INTEGER
          });
        }, DELETE_TOOLTIP_TIMEOUT);
      
        setDeletionState({
            timeoutId,
            itemToDelete: stashedListItem,
            itemIndex: deleteCandidateIndex
        });
    }, [clearPendingDeletion, deleteCandidateIndex, stashedListItem, props.compositionList, props.setCompositionList]);
      

    /**
     * Method to handle the click event on a composition list item.
     */
    const handleCompositionClick = useCallback(async (event : React.MouseEvent, composition : any) => {
        if (deleteTooltipTimeoutFunction !== null) {
            executeDelete();
        }

        // Start the audio engine while the click still counts as the user's gesture. The player comes
        // with the editor, so the portal imports it here rather than loading it up front.
        const { default: TonejsPlayer } = await import('../../../mediaplayer/TonejsPlayer');
        await TonejsPlayer.initialize();
        navigate("/app/editor/" + composition.compositionId);
    }, [executeDelete, deleteTooltipTimeoutFunction, navigate]);

    /**
     * Method to handle the click event on the add new composition button.
     */
    const handleAddNewCompositionClick = useCallback(() => {
        if (deleteTooltipTimeoutFunction !== null) {
            executeDelete();
        }

        navigate("/app/portal/selectnewcomposition");
    }, [executeDelete, deleteTooltipTimeoutFunction, navigate]);

    /** Downloads a song as a file from the list, which also quiets its expiry warning. */
    const saveToFile = useCallback((event : React.MouseEvent, compositionId : string) => {
        event.stopPropagation();
        saveCompositionFile(compositionId);
        props.setCompositionList(props.compositionList.map((item) =>
            item.compositionId === compositionId ? { ...item, savedSinceEdited: true } : item));
    }, [props.compositionList, props.setCompositionList]);

    const updateSearchQueryText = useCallback((value : string) => {
        if (!value) {
            setSearchQueryText('');
            return;
        }

        setSearchQueryText(value.toLowerCase());
    }, [setSearchQueryText]);

    /**
     * Method to undo the delete operation.
     */
    const undoDelete = useCallback(() => {
        if (deletionState.itemToDelete) {
          if (deletionState.timeoutId) {
            clearTimeout(deletionState.timeoutId);
          }
      
          const newList = [...props.compositionList];
          newList.splice(deletionState.itemIndex, 0, deletionState.itemToDelete);
          props.setCompositionList(newList);
          
          setDeletionState({
            timeoutId: null,
            itemToDelete: null,
            itemIndex: Number.MAX_SAFE_INTEGER  
          });
        }
      }, [deletionState, props.compositionList, props.setCompositionList]);

    return (
    <Fragment>
    <div className={ styles.compositionListContainer }>
        <div className={ styles.searchInputSection }>
            <TextField
                placeholder='Search...'
                fullWidth
                spellCheck={ false }
                autoCorrect='off'
                autoCapitalize='off'
                onChange={ (event) => { updateSearchQueryText(event.target.value) }}
                className={ styles.searchInputField }
                InputProps={ {
                    disableUnderline: true
                }}
                variant="filled" />
        </div>
        <div className={ styles.compositionListSection }>
            <div className={ styles.upsidedownGradientBg } />
            <Scrollbar>
                <div className={ styles.compositionList }>
                    { props.compositionList.map((composition : LocalCompositionView, index : number) => {
                        const expiring = !composition.savedSinceEdited && TimeUtils.daysUntil(composition.expiresAt) <= EXPIRY_WARNING_DAYS;
                        return (
                    <Fragment key={ 'compositionListItem_' + composition.compositionId + '_' + index }>
                        {composition.compositionName.toLowerCase().includes(searchQueryText) && (
                            <button
                                className={ styles.compositionListItem }
                                onClick={ (event) => handleCompositionClick(event, composition) }
                                tabIndex={ 0 }>
                                <Typography 
                                    className={ [styles.barsText, styles.compositionListItemHeading].join(' ') }>
                                    { composition.compositionName }
                                    <span className={ styles.compositionListItemActions }>
                                        <BarsTooltip title='Save to a file' placement='top'>
                                            <ArrowUpDashedSymbol
                                                className={ [styles.compositionListItemSave, expiring ? styles.visible : ''].join(' ') }
                                                aria-label='Save to a file'
                                                onClick={ (event : React.MouseEvent) => saveToFile(event, composition.compositionId) } />
                                        </BarsTooltip>
                                        <DeleteTrashCanSymbol
                                            className={ styles.compositionListItemDelete }
                                            onClick={(event) => openDeleteModal(event, index)} />
                                    </span>
                                </Typography>
                                <div
                                    className={ [styles.barsText, styles.compositionListItemDetails, styles.regularText, styles.regularWeightText].join(' ') }>
                                    { (composition.compositionDescription.length !== 0) && (
                                    <Fragment>
                                        <span className={ styles.compositionDescriptionDisplay }>{ composition.compositionDescription }</span>
                                        <span>∙</span>
                                    </Fragment>
                                    )}
                                    <span className={ styles.lastEditedDisplay }>Edited { TimeUtils.timeElapsed(composition.dateLastEdited) }</span>
                                </div>
                                { expiring && (
                                    <div className={ [styles.barsText, styles.regularText, styles.regularWeightText, styles.expiryWarning].join(' ') }>
                                        Expires { TimeUtils.timeUntil(composition.expiresAt) } unless edited. Save it to a file to keep it.
                                    </div>
                                )}
                            </button>
                        )}
                    </Fragment>) }) }
                    
                </div>
            </Scrollbar>
            <div className={ styles.gradientBg }></div>
        </div>
        <div className={ styles.listActions }>
            <BarsButton
                level='primary'
                iconLeft={ <PlusSymbol /> }
                size='medium'
                style={ { width: '100%' } }
                onClick={ () => { handleAddNewCompositionClick() }}
                label='Add Composition' />
            <OpenFileButton style={ { width: '100%' } } />
            <BarsButton
                level='secondary'
                iconLeft={ <RadioMusicSymbol /> }
                size='medium'
                className={ styles.radioButton }
                onClick={ () => { navigate('/app/portal/radio') }}
                label='Listen to the Radio' />
        </div>
        <Modal
            open={isOpen}
            aria-labelledby="modal-modal-title"
            aria-describedby="modal-modal-description">
            <Box className={ styles.deleteCompositionModal }>
                <div className={ styles.deleteCompositionModalContents }>
                    <div className={ styles.deleteModalInfoSection }>
                        <IconButton level='danger' icon={ <WarningTriangleSymbol /> } className={ styles.deleteModalIcon } />
                        <Typography id="modal-modal-title" className={[styles.barsText, styles.deleteTextHeader].join(' ')}>
                            Delete Composition
                        </Typography>
                        <Typography id="modal-modal-description" className={[styles.barsText, styles.deleteTextMessage].join(' ')}>
                            This will permanently delete <span className={ styles.deleteTextCompositionName }>
                                { props.compositionList[deleteCandidateIndex]?.compositionName }
                            </span> composition from this browser.
                        </Typography>
                    </div>
                    <div className={ styles.deleteModalButtonSeperator }></div>
                    <div className={ styles.deleteModalButtonRow }>
                        <BarsButton level='secondary' label='Cancel' className={ styles.deleteModalButton } onClick={ onCloseButtonClick } />
                        <BarsButton level='danger' label='Delete' className={ styles.deleteModalButton } onClick={ onDeleteButtonClick } />
                    </div>
                </div>
            </Box>
        </Modal>
    </div>
    <BarsSnackbar
        open={ !!deletionState.timeoutId }
        message='Composition Deleted'
        actionLabel='Undo'
        onAction={ undoDelete }
        className={ styles.undoDeleteTooltip } />
    </Fragment>);

}
