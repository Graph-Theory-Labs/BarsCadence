'use strict';

import styles from './ContextEditor.module.css';

import React, { Fragment, useCallback, useContext, useLayoutEffect, useState, useMemo } from 'react';
import { FrameworkContextEditor } from './routes/frameworkcontexteditor/FrameworkContextEditor';
import { InstrumentContextEditor } from './routes/instrumentcontexteditor/InstrumentContextEditor';
import { SongBlockContextEditor } from './routes/songblockcontexteditor/SongBlockContextEditor';
import { IntentContextEditor } from './routes/intentcontexteditor/IntentContextEditor';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import Scrollbar from 'react-scrollbars-custom';
import { contextMenu } from 'react-contexify';
import { FrameworkSelectionContext } from '../editor/frameworkeditor/FrameworkSelectionContext';
import Joyride, { Callback, Step, TooltipRenderProps } from 'react-joyride';
import { BarsProductTooltip } from '../../common/components/producttour/BarsProductTour';
import { PulsingDot } from '../../common/components/pulsingdot/PulsingDot';
import { TutorialContext } from '../../tutorials/TutorialContext';
import { InspectorContext } from '../editor/frameworkeditor/InspectorContext';

export interface ContextEditorGatewayProps {
    /**
     * Held at the foot of the Settings tab, clear of its scrolling: what can be done to what the tab shows. It
     * goes with the tab, so the song's settings are never shown above a block's Delete.
     */
    footer? : React.ReactNode;
}

export function ContextEditorGateway(props : ContextEditorGatewayProps) {
    const { getTutorialStatus, setTutorialStatus } = useContext(TutorialContext);
    const [currentTab, setCurrentTab] = React.useState(0);
    const [showContextEditorTutorial, setShowContextEditorTutorial] = useState(false);
    const [showContexEditorTutorialPulse, setShowContextEditorTutorialPulse] = useState(!getTutorialStatus('compositionTabTutorial'));

    const { selectedIntentIds, selectedInstrumentIds, selectedSongBlockIds } =
        useContext(FrameworkSelectionContext);

    const joyrideState : Step[] = useMemo(() => {
        const steps : Step[] = [
            {
                target: `${'.' + styles.contextPaneBody}`,
                title: 'Context Editor',
                content: `This is the Context Editor. Here you can can see, change, and add things for different aspects of the composition.`,
                disableBeacon: true,
                placement: 'left-start',
            },
            {
                target: `#composition-tab-link`,
                title: 'Composition Settings',
                content: `In the Composition tab, you can edit global settings and details for the entire composition.`,
                disableBeacon: true,
                placement: 'left-start',
            }
        ];

        if (selectedIntentIds.length || selectedInstrumentIds.length || selectedSongBlockIds.length) {
            steps.push({
                target: `#settings-tab-link`,
                title: 'Selected Item Settings',
                content: `In the Settings tab, you can edit settings and details for whatever you have selected.`,
                disableBeacon: true,
                placement: 'left-start',
            });
        }

        return steps;
    }, [selectedIntentIds.length, selectedInstrumentIds.length, selectedSongBlockIds.length]);

    useLayoutEffect(() => {
        if (!selectedIntentIds.length && !selectedInstrumentIds.length && !selectedSongBlockIds.length) {
            setCurrentTab(0);
        } else {
            setCurrentTab(1);
        }
    }, [selectedIntentIds, selectedInstrumentIds, selectedSongBlockIds]);

    // A tab asked for by name, as opening the song's settings does, is shown whatever is selected.
    const { requestedTab } = useContext(InspectorContext);
    useLayoutEffect(() => {
        if (requestedTab) {
            setCurrentTab(requestedTab.tab === 'composition' ? 0 : 1);
        }
    }, [requestedTab]);

    const handleChange = (event: React.SyntheticEvent, newValue: number) => {
        setCurrentTab(newValue);
    }

    const handleTutorialCallback : Callback = useCallback((data) => {
        if (data.action === 'close') {
            setShowContextEditorTutorial(false);
        } else if (data.action === 'next' && data.status === 'finished' && data.lifecycle === 'complete') {
            setShowContextEditorTutorialPulse(false);
            setTutorialStatus('compositionTabTutorial', true);
        }
    }, []);

    return (
        <div className={styles.contextPaneContainer}>
            <div className={ styles.contextPaneBody }>
                <Joyride
                    steps={joyrideState}
                    tooltipComponent={ BarsProductTooltip }
                    floaterProps={{
                        hideArrow: true,
                    }}
                    continuous={ true }
                    run={ showContextEditorTutorial }
                    callback={ handleTutorialCallback }
                    styles={{
                        options: {
                            zIndex: 9999,
                        }
                    }}
                    disableScrollParentFix />
                    { showContexEditorTutorialPulse && (
                        <div className={ styles.tutorialContainer }>
                            <PulsingDot
                                onClick={ () => { setShowContextEditorTutorial(true); } }
                                className={ styles.tutorialDot } />
                        </div>
                    )}
                    
                <Tabs
                    value={currentTab}
                    classes={{
                        root: [styles.contextEditorTabs].join(' '),
                        indicator: [styles.contextEditorTabsIndicator].join(' '),
                        flexContainer: [styles.contextEditorTabsFlexContainer].join(' '),
                    }}
                    onChange={ handleChange }
                    aria-label="Context Editor">
                    <Tab 
                        disableRipple
                        classes={{
                            root: [styles.barsText, styles.contextEditorTabsLabel].join(' '),
                            selected: [styles.contextEditorTabsSelected].join(' '),
                        }}
                        label="Composition"
                        id='composition-tab-link' />
                    { (selectedIntentIds.length || selectedInstrumentIds.length || selectedSongBlockIds.length) && (
                        <Tab
                            classes={{
                                root: [styles.barsText, styles.contextEditorTabsLabel].join(' '),
                                selected: [styles.contextEditorTabsSelected].join(' '),
                            }}
                            disableRipple
                            label="Settings"
                            id='settings-tab-link' />
                    )}
                </Tabs>
                <div className={ styles.contextEditorTabPanelContainer }>
                    <Scrollbar
                        onScroll={() => { contextMenu.hideAll(); }}
                        style={{ width: '100%', height: '100%' }}>
                        <div
                            role="tabpanel"
                            hidden={currentTab !== 0}
                            className={ styles.contextEditorTabPanel }
                            id={`simple-tabpanel-0`}
                            aria-labelledby={`simple-tab-0`}>
                            {(currentTab === 0) && (
                                <FrameworkContextEditor />
                            )}
                        </div>
                        <div
                            role="tabpanel"
                            hidden={currentTab !== 1}
                            className={ styles.contextEditorTabPanel }
                            id={`simple-tabpanel-1`}
                            aria-labelledby={`simple-tab-1`}>
                            {(currentTab === 1) && (
                            <div>
                                { (selectedIntentIds.length === 1 && !selectedInstrumentIds.length) && (
                                    <IntentContextEditor />
                                )}
                                { (selectedInstrumentIds.length === 1 && !selectedIntentIds.length) && (
                                    <InstrumentContextEditor />
                                )}
                                { (selectedSongBlockIds.length === 1 && !selectedInstrumentIds.length && !selectedIntentIds.length) && (
                                    <SongBlockContextEditor />
                                )}
                            </div>
                            )}
                        </div>
                    </Scrollbar>
                </div>
                { currentTab === 1 && props.footer }
            </div>
        </div>
    );
}

/*

                */