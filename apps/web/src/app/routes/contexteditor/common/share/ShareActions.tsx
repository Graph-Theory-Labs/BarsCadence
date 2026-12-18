'use strict';

import styles from '../export/ExportActions.module.css';

import React, { useEffect, useState } from 'react';
import { BarsButton } from '../../../../common/components/primitives/button/BarsButton';
import ArrowUpDashedSymbol from '../../../../../assets/icons/ArrowUpDashedSymbol.svg';
import CopyBoxSymbol from '../../../../../assets/icons/CopyBoxSymbol.svg';
import { LocalCompositions } from '../../../../storage/LocalCompositions';
import { compositionToLinkData, shareLink } from '../../../../storage/CompositionFile';
import { saveCompositionFile } from '../../../../storage/SaveCompositionFile';
import { useEditorLayout } from '../../../editor/layout/EditorLayout';

/** How long "Copied" shows on the link button. */
const COPIED_MS = 2000;

/**
 * Keeping and sending the song itself, not its sound: a file to open again
 * later or elsewhere, or a link that opens a copy of it for whoever follows it.
 * With a finger the link goes to the device's own share sheet, where there is
 * one; with a mouse it is copied, as it always has been.
 */
export function ShareActions() {
    const [copied, setCopied] = useState<boolean>(false);
    const sharesLink = useEditorLayout().input === 'coarse' && typeof navigator.share === 'function';

    useEffect(() => {
        if (!copied) {
            return;
        }
        const timeout = setTimeout(() => setCopied(false), COPIED_MS);
        return () => clearTimeout(timeout);
    }, [copied]);

    const saveFile = () => {
        saveCompositionFile(LocalCompositions.getActiveId());
    };

    const copyLink = async () => {
        const composition = LocalCompositions.getActiveCompositionModel();
        if (!composition) {
            return;
        }
        try {
            const data = await compositionToLinkData(composition);
            const url = shareLink(data, window.location.origin, process.env.BASE_PATH || '');
            if (sharesLink) {
                await navigator.share({ title: composition.songFramework.songFrameworkShortName || 'Untitled', url });
            } else {
                await navigator.clipboard.writeText(url);
                setCopied(true);
            }
        } catch (error) {
            // closing the share sheet without sending is not a failure
            if ((error as Error).name !== 'AbortError') {
                console.error(error);
            }
        }
    };

    return (
    <div className={ styles.exportButtons }>
        <BarsButton
            size="small"
            label='File'
            tooltip='Save the song to a file you can open again'
            tooltipPlacement='top'
            level='secondary'
            onClick={ saveFile }
            iconLeft={ <ArrowUpDashedSymbol /> }/>
        <BarsButton
            size="small"
            label={ copied ? 'Copied' : 'Link' }
            tooltip={ sharesLink ? 'Send a link that opens a copy of this song' : 'Copy a link that opens a copy of this song' }
            tooltipPlacement='top'
            level='secondary'
            onClick={ copyLink }
            iconLeft={ <CopyBoxSymbol /> }/>
    </div>
    );
}
