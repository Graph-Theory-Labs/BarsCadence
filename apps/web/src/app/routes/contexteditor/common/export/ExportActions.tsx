'use strict';

import styles from './ExportActions.module.css';

import React, { useContext, useState } from 'react';
import { CompositionModel, ExportTarget } from '@barscadence/barsdatamodels';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import ArrowUpDashedSymbol from '../../../../../assets/icons/ArrowUpDashedSymbol.svg';
import { LocalCompositions } from '../../../../storage/LocalCompositions';
import { IntentStateContext } from '../../../editor/frameworkeditor/IntentStateContext';
import { exportMidiToFile } from '../../../../clients/engine/MidiExport';
import { BarsEngine, midiBytes } from '../../../../clients/engine/BarsEngine';
import FileClient from '../../../../clients/browser/FileClient';
import BarsMediaPlayer from '../../../../mediaplayer/BarsMediaPlayer';
import TonejsPlayer from '../../../../mediaplayer/TonejsPlayer';
import { renderSongToWav } from '../../../../mediaplayer/AudioExport';
import { useEditorLayout } from '../../../editor/layout/EditorLayout';
import { useWakeLock } from '../../../../utils/UseWakeLock';

export interface ExportActionsProps {
    /** What to export: the whole song, a section, or one block. */
    target : ExportTarget;
    /** The file name, without its extension. */
    fileName : string;
}

/**
 * The MIDI and WAV buttons of an Export section. MIDI comes from the engine
 * with tracks named for a DAW. WAV asks the engine for the same part with
 * tracks named by instrument, then plays it through the player's synths and
 * master bus offline, leaving out the instruments muted in the player. A
 * block's WAV is brought to full level, since on its own it would be as
 * quiet as its instrument sits in the mix; a section or the song keeps its
 * mix as it is.
 */
export function ExportActions(props : ExportActionsProps) {
    const { engineVersion } = useContext(IntentStateContext);
    const [isExportingMidi, setIsExportingMidi] = useState<boolean>(false);
    const [isRenderingAudio, setIsRenderingAudio] = useState<boolean>(false);
    const busy = isExportingMidi || isRenderingAudio;
    // Audio renders on the device; where playback is kept to the foreground, the screen stays on until it is done.
    useWakeLock(useEditorLayout().playback === 'foreground' && isRenderingAudio);

    const exportMidiFile = async () => {
        const compositionModel : CompositionModel | null = LocalCompositions.getActiveCompositionModel();
        if (!compositionModel) {
            return;
        }
        setIsExportingMidi(true);
        try {
            await exportMidiToFile(compositionModel, props.target, props.fileName, engineVersion);
        } finally {
            setIsExportingMidi(false);
        }
    };

    const exportWavFile = async () => {
        const compositionModel : CompositionModel | null = LocalCompositions.getActiveCompositionModel();
        if (!compositionModel) {
            return;
        }
        setIsRenderingAudio(true);
        try {
            // The offline render borrows the audio engine; playback pauses first.
            if (TonejsPlayer.getIsInitialized()) {
                await BarsMediaPlayer.pause();
            }
            const response = await BarsEngine.exportMidiFile({ compositionModel, target: props.target, trackNames: 'ID' });
            const muted = TonejsPlayer.getIsInitialized() ? TonejsPlayer.getMutedInstrumentIds() : [];
            const wav = await renderSongToWav(midiBytes(response.midiData), compositionModel, muted, props.target.kind === 'INTENT');
            FileClient.saveFile(props.fileName, wav, { extension: '.wav', type: 'audio/wav' });
        } catch (error) {
            console.error(error);
        } finally {
            setIsRenderingAudio(false);
        }
    };

    return (
    <div className={ styles.exportButtons }>
        <BarsButton
            size="small"
            label='MIDI'
            tooltip='Download the notes as a MIDI file'
            tooltipPlacement='top'
            level='secondary'
            disabled={ busy }
            onClick={ exportMidiFile }
            iconLeft={ <ArrowUpDashedSymbol /> }/>
        <BarsButton
            size="small"
            label={ isRenderingAudio ? 'Rendering…' : 'WAV' }
            tooltip='Download as audio, as the player plays it'
            tooltipPlacement='top'
            level='secondary'
            disabled={ busy }
            onClick={ exportWavFile }
            iconLeft={ <ArrowUpDashedSymbol /> }/>
    </div>
    );
}
