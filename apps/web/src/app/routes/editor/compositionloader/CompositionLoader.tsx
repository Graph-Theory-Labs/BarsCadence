'use strict';

import styles from './CompositionLoader.module.css';

import React, { Fragment, useContext, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FrameworkEditor } from '../frameworkeditor/FrameworkEditor';
import { EditorStateProvider } from '../EditorStateProvider';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import { LinearProgress, Typography } from '@mui/material';
import TonejsPlayer from '../../../mediaplayer/TonejsPlayer';
import { IntentStateContext } from '../frameworkeditor/IntentStateContext';
import { LocalCompositions, StoredComposition } from '../../../storage/LocalCompositions';

/** Opens a composition from this browser's store, warming the synth first. */
export const CompositionLoader = React.memo(function CompositionLoader() {
    const navigate = useNavigate();
    const { compositionId } : any = useParams();

    const { setShowInteractions, setShowBackNavigation, setShowLogo } = useContext(BreadcrumbsContext);

    const [compositionData, setCompositionData] = useState<StoredComposition | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadingProgress, setLoadingProgress] = useState(0);
    const [renderedSvgs, setRenderedSvgs] = useState<{ [intentId: string]: string }>({});
    const [engineVersion, setEngineVersion] = useState<string>('');

    useEffect(() => {
        setShowInteractions(true);
        setShowBackNavigation(true);

        const load = async () => {
            const stored = LocalCompositions.get(compositionId);
            if (!stored) {
                navigate('/app/portal/', { replace: true });
                return;
            }

            setLoadingProgress(10);
            await TonejsPlayer.initialize();

            setCompositionData(stored);
            setLoadingProgress(100);
            setIsLoading(false);
            setShowLogo(false);
        };

        load();
    }, []);

    return (
    <Fragment>
        {(isLoading) && (
            <div className={ styles.loadingWrapper }>
                <div className={ styles.loadingContainer }>
                    <Typography className={ [styles.barsText, styles.loadingText].join(' ')}>Rolling the Drums...</Typography>
                    <LinearProgress className={ styles.loadingBar } variant="determinate" value={ loadingProgress } />
                </div>
                <div className={ styles.ellipses }></div>
            </div>
        )}
        {(!isLoading && compositionData) && (
            <EditorStateProvider compositionData={ compositionData }>
                <IntentStateContext.Provider value={{
                    renderedSvgs,
                    setRenderedSvgs,
                    engineVersion,
                    setEngineVersion
                }} >
                    <FrameworkEditor />
                </IntentStateContext.Provider>
            </EditorStateProvider>
        )}
    </Fragment>);
});
