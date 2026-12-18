'use strict';

import styles from './ScreenErrorBoundary.module.css';

import React, { ErrorInfo, ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarsButton } from '../primitives/button/BarsButton';
import WebErrorSymbol from '../../../../assets/icons/WebErrorSymbol.svg';

interface BoundaryProps {
    children : ReactNode;
    /** A new key clears the error, so moving to another screen gives it a fresh start. */
    resetKey : string;
    onGoToPortal : () => void;
}

interface BoundaryState {
    error : Error | null;
    resetKey : string;
}

/**
 * Catches a screen that throws while rendering, so one broken screen shows
 * a way out instead of blanking the whole app. The header sits outside it
 * and keeps working. Every change to a composition is saved as it happens,
 * so nothing is lost by leaving.
 */
class Boundary extends React.Component<BoundaryProps, BoundaryState> {

    public state : BoundaryState = { error: null, resetKey: this.props.resetKey };

    public static getDerivedStateFromError(error : Error) : Partial<BoundaryState> {
        return { error };
    }

    public static getDerivedStateFromProps(props : BoundaryProps, state : BoundaryState) : Partial<BoundaryState> | null {
        return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
    }

    public componentDidCatch(error : Error, info : ErrorInfo) : void {
        console.error('A screen failed to render', error, info.componentStack);
        // Nothing on screen can stop the music any more, so stop it here. The player comes with the
        // editor, so it is imported rather than loaded with every screen.
        import('../../../mediaplayer/BarsMediaPlayer').then((module) => module.default.stopPlaybackOfMidiContent());
    }

    private readonly tryAgain = () : void => {
        this.setState({ error: null });
    };

    public render() : ReactNode {
        if (!this.state.error) {
            return this.props.children;
        }

        return (
        <div className={ styles.screenErrorPage }>
            <div className={ styles.screenErrorContainer } role='alert'>
                <div className={ styles.topSection }>
                    <WebErrorSymbol />
                    <div className={ styles.textSection }>
                        <div className={ [styles.barsText, styles.largeText, styles.mediumWeightText].join(' ') }>
                            Something went wrong
                        </div>
                        <div className={ [styles.barsText, styles.regularText, styles.regularWeightText, styles.subText].join(' ') }>
                            This screen hit an error. Your compositions are saved in this browser, so nothing is lost.
                        </div>
                    </div>
                </div>
                <div className={ styles.actions }>
                    <BarsButton level='secondary' size='medium' label='Try Again' onClick={ this.tryAgain } />
                    <BarsButton level='primary' size='medium' label='Back to Portal' onClick={ this.props.onGoToPortal } />
                </div>
            </div>
        </div>
        );
    }
}

export function ScreenErrorBoundary(props : { children : ReactNode }) {
    const location = useLocation();
    const navigate = useNavigate();

    return (
    <Boundary resetKey={ location.pathname } onGoToPortal={ () => navigate('/app/portal/') }>
        { props.children }
    </Boundary>
    );
}
