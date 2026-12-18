'use strict';

import { BaseInstrumentModel } from '@barscadence/barsdatamodels';
import styles from './InstrumentVolumeController.module.css';

import React, { useCallback, useContext, useEffect, useState } from 'react';
import { BarsSlider } from '../primitives/slider/BarsSlider';
import MuteActionSymbol from '../../../../assets/icons/MuteActionSymbol.svg';
import UnmuteActionSymbol from '../../../../assets/icons/UnmuteActionSymbol.svg';
import { MediaPlayerContext } from '../../../mediaplayer/MediaPlayerContext';
import BarsMediaPlayer from '../../../mediaplayer/BarsMediaPlayer';
import { BaseSynth } from '../../../mediaplayer/synths/BaseSynth';
import { InstrumentVolumeControllerContext } from './InstrumentVolumeControllerContext';
import { useEditorStore } from '../../../routes/editor/state/EditorState';
import { ObjectUtils } from '../../../utils/ObjectUtils';

export interface InstrumentVolumeControllerProps {
    id : string;
    instrumentModel : BaseInstrumentModel;
    isMuted : boolean;
    isDragging : boolean;
    toggleMute : () => void;
}

export function InstrumentVolumeController(props : InstrumentVolumeControllerProps) {

    const { activeInstrumentControllerId, setActiveInstrumentControllerId } = useContext(InstrumentVolumeControllerContext);

    const updateInstrumentById = useEditorStore(state => state.updateInstrumentById);

    const [volumeLevel, setVolumeLevel] = useState<number>(props.instrumentModel.uiData.samplerDeviceOptions.volumePercentage || BaseSynth.INITIAL_VOLUME_PERCENTAGE);
    const [isVolumeControllerOpen, setIsVolumeControllerOpen] = useState<boolean>(false);
    const volumeControllerRef = React.useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (activeInstrumentControllerId !== props.instrumentModel.instrumentId) {
            setIsVolumeControllerOpen(false);
        }
    }, [activeInstrumentControllerId]);

    useEffect(() => {
        if (props.isDragging) {
            setIsVolumeControllerOpen(false);
            setActiveInstrumentControllerId('');
        }
    }, [props.isDragging]);
    
    const volumeLevelChanged = (event : any, newValue : number | number[]) => {
        setVolumeLevel(newValue as number);
        BarsMediaPlayer.setInstrumentVolume(props.instrumentModel.instrumentId, newValue as number);
    }

    const onVolumeLevelChangeCommitted = (event : any, newValue : number | number[]) => {
        const instrumentModelUpdate : BaseInstrumentModel = ObjectUtils.deepCopy(props.instrumentModel);
        if (!instrumentModelUpdate.uiData) {
            instrumentModelUpdate.uiData = {
                samplerDeviceOptions: {
                    samplerDeviceId: '',
                    synthDeviceId:  '',
                    deviceName: '',
                    volumePercentage: newValue as number
                },
                
            }
        } else {
            instrumentModelUpdate.uiData.samplerDeviceOptions.volumePercentage = newValue as number;
        }

        updateInstrumentById(instrumentModelUpdate);
    }

    const getVolumeNodeClass = useCallback((volumeLevel : number, index : number, isMuted : boolean) => {
        const classes = [styles.volumeControllerMarker];
        if (volumeLevel / 10 < index) {
            classes.push(styles.unlit);
        }
    
        if (isMuted && !classes.includes(styles.unlit)) {
            classes.push(styles.unlit);
        }
        
        return classes.join(' ');
    }, []);

    const onDocumentInteractionEvent = useCallback((event : MouseEvent | TouchEvent) => {
        event.stopPropagation();

        if (volumeControllerRef.current && !volumeControllerRef.current.contains(event.target as Node)) {
            setIsVolumeControllerOpen(false);
            setActiveInstrumentControllerId('');
            document.removeEventListener('click', onDocumentInteractionEvent);
            document.removeEventListener('touchstart', onDocumentInteractionEvent);
        }
    }, []);

    const onVolumeLevelClick = useCallback((event : React.MouseEvent<HTMLDivElement, MouseEvent>) => {
        event.stopPropagation();

        if ((isVolumeControllerOpen && volumeControllerRef.current)) {
            return;
        }

        setIsVolumeControllerOpen(true);
        setActiveInstrumentControllerId(props.instrumentModel.instrumentId);
        document.addEventListener('click', onDocumentInteractionEvent);
        document.addEventListener('touchstart', onDocumentInteractionEvent);
    }, [isVolumeControllerOpen, props.instrumentModel.instrumentId]);

    return (
    <div className={ styles.volumeControllerPaddingWrapper } onClick={ onVolumeLevelClick } id={ props.id }>
        <div className={ styles.volumeControllerContainer }>
            <div className={ (!props.isMuted && volumeLevel > 0) ? styles.instrumentMuteSymbol : [styles.instrumentMuteSymbol, styles.instrumentMuted].join(' ') } />
            <div
                className={ getVolumeNodeClass(volumeLevel, 1, props.isMuted) }
                style={{
                    left: '-100%',
                    top: '50%'
                }} />
            <div
                className={ getVolumeNodeClass(volumeLevel, 2, props.isMuted) }
                style={{
                    left: '-88.5819%',
                    top: '-7.40251%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 3, props.isMuted)}
                style={{
                    left: '-56.066%',
                    top: '-56.066%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 4, props.isMuted)}
                style={{
                    left: '-7.40251%',
                    top: '-88.5819%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 5, props.isMuted)}
                style={{
                    left: '50%',
                    top: '-100%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 6, props.isMuted)}
                style={{
                    left: '107.403%',
                    top: '-88.5819%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 7, props.isMuted)}
                style={{
                    left: '156.066%',
                    top: '-56.066%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 8, props.isMuted)}
                style={{
                    left: '188.582%',
                    top: '-7.40251%'
                }} />
            <div
                className={getVolumeNodeClass(volumeLevel, 9, props.isMuted)}
                style={{
                    left: '200%',
                    top: '50%'
                }} />
            { (isVolumeControllerOpen) && (
                <div className={ styles.volumeControlContainer } ref={ volumeControllerRef }>
                    <span
                        onClick={ props.toggleMute }
                        className={styles.volumeMuteButton}>
                        {(!props.isMuted) ? <MuteActionSymbol /> : <UnmuteActionSymbol />}
                    </span>
                    <BarsSlider
                        formClassName={ styles.volumeSlider }
                        value={volumeLevel}
                        valueLabelDisplay='off'
                        min={0}
                        max={100}
                        onChangeCommitted={ onVolumeLevelChangeCommitted }
                        onChange={ volumeLevelChanged } />
                        <span className={ styles.volumePercentage }>
                            { Math.round(volumeLevel).toString() }%
                        </span>
                </div>
            )}
        </div>
    </div>
    );
}
