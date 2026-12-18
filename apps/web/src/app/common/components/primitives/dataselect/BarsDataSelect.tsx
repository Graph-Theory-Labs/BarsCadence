'use strict';

import styles from './BarsDataSelect.module.css';

import React, { ReactNode, useCallback, useEffect } from 'react';
import FormControl from '@mui/material/FormControl';
import Typography from '@mui/material/Typography';
import Select, { SelectChangeEvent } from '@mui/material/Select';
import DownChevronSymbol from '../../../../../assets/icons/DownChevronSymbol.svg';
import SvgIcon from '@mui/material/SvgIcon';
import ListSubheader from '@mui/material/ListSubheader';
import MenuItem from '@mui/material/MenuItem';
import MagnifyingGlassSymbol from '../../../../../assets/icons/MagnifyingGlassSymbol.svg';
import { ScaleUtils } from '../../../../utils/ScaleUtils';
import { BarsTooltip } from '../tooltip/BarsTooltip';
import InfoCircleSymbol from '../../../../../assets/icons/InfoCircleSymbol.svg';

export interface BarsDataSelectItem {
    value : string;
    label : string;
    disabled? : boolean;
    action?: ReactNode;
}

export interface BarsDataSelectGroup {
    label : string;
    items : BarsDataSelectItem[];
}

export interface BarsDataSelectProps {
    style? : React.CSSProperties;
    label : string;
    secondaryLabel? : string;
    hideSecondaryLabel? : boolean;
    placeholder? : string;
    value? : string;
    error? : boolean;
    tooltip? : string;
    disabled? : boolean;
    helperText? : string;
    onChange? : ((event: SelectChangeEvent<string>, child: ReactNode) => void) | undefined;
    items : BarsDataSelectGroup[];
    primaryActionIcon? : React.ReactNode;
    classes?: {
        select?: string;
        icon?: string;
    };
    onPrimaryActionClick?: (event : React.MouseEvent) => void;
}

function DownwardChevronIcon(props : any) {
    return (
        <SvgIcon {...props}>
            <DownChevronSymbol />
        </SvgIcon>
    );
}

export function BarsDataSelect(props: BarsDataSelectProps) {
    const searchBoxRef = React.useRef<HTMLInputElement>(null);

    const [renderableItems, setRenderableItems] = React.useState<BarsDataSelectGroup[]>(props.items);
    const [selectedValue, setSelectedValue] = React.useState<string>(props.value || '');
    const [isOpen, setIsOpen] = React.useState<boolean>(false);
    ScaleUtils.getTonicNotes();

    useEffect(() => {
        setRenderableItems(props.items);
    }, [props.items]);

    useEffect(() => {
        setSelectedValue(props.value || '');
    }, [props.value]);

    const overrideKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.stopPropagation();
    }, []);

    const handleSearchChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const inputValue = event.target.value;

        const newRenderableItems = [];
        let valueFound = false;
        for (let i = 0; i < props.items.length; i++) {
            const group = props.items[i];
            const newGroup = {
                label: group.label,
                items: [] as BarsDataSelectItem[],
            };

            for (let j = 0; j < group.items.length; j++) {
                const item = group.items[j];

                if (item.label.toLowerCase().includes(inputValue.toLowerCase())) {
                    newGroup.items.push(item);

                    if (item.value === props.value) {
                        valueFound = true;
                    }
                }
            }

            if (newGroup.items.length > 0) {
                newRenderableItems.push(newGroup);
            }
        }

        if (!valueFound) {
            setSelectedValue('');
        } else {
            setSelectedValue(props.value || '');
        }

        setRenderableItems(newRenderableItems);
    }, [renderableItems, setRenderableItems]);

    const onOpen = useCallback(() => {
        setSelectedValue(props.value || '');
        setRenderableItems(props.items);
        setIsOpen(true);
    }, [props.value, props.items]);

    const onClose = useCallback(() => {
        setIsOpen(false);

        setRenderableItems(props.items);
        if (!selectedValue.length) {
            setSelectedValue(props.value || '');
        }

        searchBoxRef.current!.value = '';
    }, [selectedValue, props.value, props.items]);

    return (
    <FormControl className={ styles.selectFieldBlock } style={ props.style }>
        <Typography
            className={ [styles.barsText, styles.selectLabel].join(' ') }>
            {props.label}
            { props.secondaryLabel && (
                <span className={ styles.secondaryText }>({props.secondaryLabel})</span>
            )}
            { props.tooltip && (
                <BarsTooltip
                    placement='top'
                    classes={{
                        popper: styles.infoCirclePopper,
                    }}
                    title={ props.tooltip }>
                    <span className={ styles.infoCircleContainer }>
                        <InfoCircleSymbol />
                    </span>
                </BarsTooltip>
            )}
        </Typography>
        <Select
            className={ styles.barsSelectInput }
            value={ selectedValue }
            fullWidth
            open={ isOpen }
            spellCheck={ false }
            disabled={ props.disabled }
            autoCorrect='off'
            autoCapitalize='off'
            inputProps={{
                placeholder: props.placeholder
            }}
            disableUnderline
            variant="filled"
            slotProps={{
                root: {
                    onKeyDown: overrideKeyDown,
                }
            }}
            onOpen={ onOpen }
            onClose={ onClose }
            classes={{
                select: [styles.barsSelectInputSelector, props.classes?.select].join(' '),
                icon: [styles.barsSelectInputIcon, props.classes?.icon].join(' '),
            }}
            IconComponent={ DownwardChevronIcon }
            onChange={props.onChange}>
            <div className={ styles.searchBox }>
                <span className={ styles.magnifyingGlass }>
                    <MagnifyingGlassSymbol />
                </span>
                <input
                    type="text"
                    ref={ searchBoxRef }
                    placeholder="Search"
                    onChange={ handleSearchChange }
                    onKeyDown={ (e) => e.stopPropagation() }
                    className={ [styles.barsText, styles.searchInput].join(' ') } />
                { props.primaryActionIcon && (
                <span className={ styles.createNewProfileButton } onClick={ props.onPrimaryActionClick }>
                    { props.primaryActionIcon }
                </span>
                )}
            </div>
            { renderableItems.map((group, groupIndex) => {
                const elements = [];
                if (group.label) {
                    elements.push(<ListSubheader classes={{
                        root: [styles.barsText, styles.listSubheader].join(' ')
                    }}>
                        { group.label }
                    </ListSubheader>);
                }

                for (let i = 0; i < group.items.length; i++) {
                    const item = group.items[i];
                    elements.push(
                        <MenuItem
                            disableRipple={true}
                            key={item.value}
                            value={item.value}
                            className={ styles.dropdownItem }
                            disabled={item.disabled}>
                            {item.label}
                            {item.action}
                        </MenuItem>
                    );
                }

                return elements;
            })}
        </Select>
        { !props.hideSecondaryLabel && (
            <Typography
                className={ (props.error) ?
                    [styles.barsText, styles.errorHelperText].join(' ') :
                    [styles.barsText, styles.helperText].join(' ') }>
                {props.helperText }
            </Typography>
        )}
    </FormControl>
    );
}