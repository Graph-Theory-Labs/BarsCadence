'use strict';

import styles from './BarsProductTour.module.css';

import React, { useMemo } from 'react';
import { TooltipRenderProps } from 'react-joyride';
import FloaterArrowSymbol from './FloaterArrowSymbol.svg';
import XSymbol from '../../../../assets/icons/XSymbol.svg';
import RightArrowSymbol from '../../../../assets/icons/RightArrowSymbol.svg';


export function BarsProductTooltip(props : TooltipRenderProps) {

    const pageTrackers = useMemo(() => {
        const pageBulbs = [];
        for (let i = 0; i < props.size; i++) {
            if (i === props.index) {
                pageBulbs.push((
                    <span key={ 'product_tour_tooltip_' + i } className={ styles.activeTourPageItem }></span>
                ));

                continue;
            }

            pageBulbs.push((
                <span key={ 'product_tour_tooltip_' + i } className={ styles.tourPageItem }></span>
            ));
        }

        return pageBulbs;
    }, [props.size, props.index]);

    const floaterWrapperClass = useMemo(() => {
        const floaterWrapperClasses = [styles.floaterWrapper];
        if (props.step.placement === 'right-start') {
            floaterWrapperClasses.push(styles.floaterRightStart);
        } else if (props.step.placement === 'left-start') {
            floaterWrapperClasses.push(styles.floaterLeftStart);
        } else if (props.step.placement === 'top') {
            floaterWrapperClasses.push(styles.floaterTop);
        } else if (props.step.placement === 'bottom') {
            floaterWrapperClasses.push(styles.floaterBottom);
        }

        return floaterWrapperClasses.join(' ');
    }, [props.step.placement]);

    return (
    <div className={ floaterWrapperClass }>
        { (props.step.placement === 'right-start') && (
            <div className={ [styles.arrowContainer, styles.arrowRightStart].join(' ') }>
                <FloaterArrowSymbol />
            </div>
        )}
        { (props.step.placement === 'top') && (
            <div className={ [styles.arrowContainer, styles.arrowBottom].join(' ') }>
                <FloaterArrowSymbol />
            </div>
        )}
        { (props.step.placement === 'bottom') && (
            <div className={ [styles.arrowContainer, styles.arrowTop].join(' ') }>
                <FloaterArrowSymbol />
            </div>
        )}
        <div className={ styles.productTooltipContainer }>
            <div className={ styles.tourHeader }>
                <span className={ styles.tourTitle }>
                    { props.step.title }
                </span>
                <span className={ styles.closeTour } onClick={ props.closeProps.onClick }>
                    <XSymbol />
                </span>
            </div>
            <div className={ styles.tourContent }>
                { props.step.content }
            </div>
            { (props.continuous) && (
                <div className={ styles.tourFooter }>
                    <div className={ styles.tourPagination }>
                        { pageTrackers }
                    </div>
                    <div className={ styles.tourActions }>
                        { props.isLastStep && (
                            <span className={ styles.tourAction } onClick={ props.primaryProps.onClick }>Finish</span>
                        )}
                        { !props.isLastStep && (
                            <span className={ styles.tourAction } onClick={ props.primaryProps.onClick }>Next <RightArrowSymbol /></span>
                        )}
                    </div>
                </div>
            )}
        </div>
        { (props.step.placement === 'left-start') && (
            <div className={ [styles.arrowContainer, styles.arrowLeftStart].join(' ') }>
                <FloaterArrowSymbol />
            </div>
        )}
    </div>
    );
}