'use strict';

import styles from './PortalGateway.module.css';

import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { NoCompositions } from './nocompositions/NoCompositions';
import React, { lazy, useContext, useEffect, useState } from 'react';
import { CompositionList } from './compositionlist/CompositionList';
import { BreadcrumbsContext } from '../../common/components/breadcrumbs/BreadcrumbsContext';
import { SelectComposition } from './newcomposition/SelectComposition';
import { OpenSharedSong } from './openfile/OpenSharedSong';
import { LocalCompositions, LocalCompositionView } from '../../storage/LocalCompositions';

// The radio brings the engine and the player with it, so it loads when it is opened.
const Radio = lazy(() => import('../radio/Radio').then((module) => ({ default: module.Radio })));

/** The compositions kept in this browser, the way to start a new one, and the radio. */
export function PortalGateway() {
    const navigate = useNavigate();
    const location = useLocation();

    const { setBackPath, setBackPathLabel, setShowInteractions, setShowBackNavigation, setShowLogo, setCompositionDisplayName } = useContext(BreadcrumbsContext);

    const [listItems, setListItems] = useState<LocalCompositionView[]>(() => LocalCompositions.list());

    useEffect(() => {
        setShowLogo(true);
        setCompositionDisplayName('');
        setShowInteractions(true);
        setShowBackNavigation(true);
    }, []);

    // The portal shows the list, or the welcome screen while there is nothing to list. Each of these redirects
    // takes the place of the address it was sent from, rather than going on top of it, so going back does not
    // land on that address only to be sent on again, and the welcome screen gone back to once a song exists
    // gives way to the list.
    useEffect(() => {
        const path = location.pathname.replace(/\/$/, '');
        // the list is where the portal starts, with nothing to go back to, however it was reached: going back
        // from the picker left the picker's back arrow on it
        if (path === '/app/portal' || path === '/app/portal/compositionlist') {
            setBackPath('');
            setBackPathLabel('');
        }
        if (path === '/app/portal') {
            navigate(listItems.length ? '/app/portal/compositionlist' : '/app/portal/nocompositions', { replace: true });
        } else if (path === '/app/portal/nocompositions' && listItems.length) {
            navigate('/app/portal/compositionlist', { replace: true });
        }
    }, [location.pathname, listItems, setBackPath, setBackPathLabel]);

    return (
    <div className={ styles.portalGatewayContainer }>
        <div className={ styles.portalSectionContainer }>
            <div className={ styles.portalSection }>
                <div className={ styles.routeWrapper }>
                    <Routes>
                        <Route path='/nocompositions' element={ <NoCompositions /> } />
                        <Route index path='/compositionlist' element={
                            <CompositionList compositionList={ listItems } setCompositionList={ setListItems } />
                        } />
                        <Route path='/selectnewcomposition' element={ <SelectComposition /> } />
                        <Route path='/open' element={ <OpenSharedSong /> } />
                        <Route path='/radio' element={ <Radio /> } />
                    </Routes>
                </div>
                <div className={ styles.ellipses }></div>
            </div>
        </div>
    </div>);
}
