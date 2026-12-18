'use strict';

import styles from './OpenSharedSong.module.css';

import React, { useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarsButton } from '../../../common/components/primitives/button/BarsButton';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import { LocalCompositions, StoredComposition } from '../../../storage/LocalCompositions';
import { compositionFromLinkData, CompositionFileError } from '../../../storage/CompositionFile';

/** The link being opened, so a second mount (React's strict mode, say) does not save a second copy. */
let opening : { data : string; stored : Promise<StoredComposition> } | null = null;

function openOnce(data : string) : Promise<StoredComposition> {
    if (opening?.data !== data) {
        opening = { data, stored: compositionFromLinkData(data).then((composition) => LocalCompositions.add(composition)) };
    }
    return opening.stored;
}

/**
 * Where a share link lands. The song in its fragment is saved as a new
 * composition in this browser, a copy the sender never sees change, and
 * opens in the editor. The link is replaced in history, so going back does
 * not save it again.
 */
export function OpenSharedSong() {
    const navigate = useNavigate();
    const location = useLocation();
    const { setShowBackNavigation } = useContext(BreadcrumbsContext);
    const [error, setError] = useState<string>('');

    useEffect(() => {
        setShowBackNavigation(false);
        const data = location.hash.replace(/^#/, '');
        if (!data) {
            setError('This link has no song in it.');
            return;
        }
        openOnce(data)
            .then((stored) => navigate('/app/editor/' + stored.compositionId, { replace: true }))
            .catch((caught) => {
                setError(caught instanceof CompositionFileError ? caught.message : 'This song could not be opened.');
            });
    }, []);

    return (
    <div className={ styles.openSharedContainer }>
        <div className={ [styles.barsText, styles.largeText, styles.mediumWeightText].join(' ') }>
            { error ? 'Could Not Open Song' : 'Opening Shared Song…' }
        </div>
        { error && (
            <>
                <div className={ [styles.barsText, styles.regularText, styles.regularWeightText, styles.subText].join(' ') }>{ error }</div>
                <BarsButton
                    level='primary'
                    size='medium'
                    style={ { width: '100%' } }
                    onClick={ () => navigate('/app/portal/', { replace: true }) }
                    label='Go to Your Songs' />
            </>
        )}
    </div>
    );
}
