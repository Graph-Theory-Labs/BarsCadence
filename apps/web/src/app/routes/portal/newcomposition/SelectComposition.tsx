'use strict';


import styles from './SelectComposition.module.css';

import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import Typography from '@mui/material/Typography';
import { useLocation, useNavigate } from 'react-router-dom';
import { BarsButton } from '../../../common/components/primitives/button/BarsButton';
import { BarsTextInput } from '../../../common/components/primitives/textInput/BarsTextInput';
import { BreadcrumbsContext } from '../../../common/components/breadcrumbs/BreadcrumbsContext';
import { LocalCompositions } from '../../../storage/LocalCompositions';
import { findTemplates, groupTemplates, TemplateCategory, TemplateEntry } from './TemplateCatalogue';
import { iconFor } from './TemplateIcons';

const CATEGORIES : TemplateCategory[] = [
    TemplateCategory.BAND, TemplateCategory.JAZZ, TemplateCategory.ELECTRONIC, TemplateCategory.CINEMATIC,
    TemplateCategory.TRADITIONAL,
];

export interface SelectCompositionProps {

}

export function SelectComposition(props: SelectCompositionProps) {
    const navigate = useNavigate();
    const location = useLocation();

    const { setBackPath, setBackPathLabel, setShowBackNavigation } = useContext(BreadcrumbsContext);
    /** The template being opened, while its file loads and its composition is made. */
    const [opening, setOpening] = useState<string | null>(null);
    /** The template that last failed to open, so its row can say so. */
    const [failed, setFailed] = useState<string | null>(null);
    const [search, setSearch] = useState<string>('');
    const [category, setCategory] = useState<TemplateCategory | null>(null);

    const found = useMemo(() => findTemplates(search, category), [search, category]);
    // Under headers while every category is on show; one category needs no heading of its own.
    const groups = useMemo(() => (category === null ? groupTemplates(found) : [{ category, entries: found }]), [found, category]);

    useEffect(() => {
        const isFromNoComposition = location.state?.isFromNoComposition || LocalCompositions.list().length === 0;

        if (isFromNoComposition) {
            setShowBackNavigation(true);
            setBackPath('/app/portal/nocompositions');
            setBackPathLabel('Back to Welcome');
        } else {
            setBackPath('/app/portal');
            setBackPathLabel('Back to Portal');
        }
    }, []);

    /**
     * Makes a composition from a template and opens it: choosing a template is the whole action, as a
     * tap on it. There was a selection and a separate Launch button, but a selection says nothing more
     * about a template than its row does, and on a phone the button was a scroll away from the rows:
     * a tap that only stopped the list scrolling left the first row selected out of sight, and Launch
     * opened that instead. One template at a time; a second tap while the first opens does nothing.
     * The new song takes the picker's place in the history, so going back from it returns to the list
     * rather than to the picker, where one tap more would make a second copy.
     */
    const open = useCallback(async (templateId : string) => {
        if (opening !== null) {
            return;
        }
        setOpening(templateId);
        setFailed(null);
        try {
            const created = await LocalCompositions.create(templateId);
            setBackPath('');
            setBackPathLabel('');
            navigate("/app/editor/" + created.compositionId, { replace: true });
        } catch (error) {
            // Its file did not load, most likely the connection; the row says so and can be tapped again.
            console.error(`could not open the ${templateId} template`, error);
            setOpening(null);
            setFailed(templateId);
        }
    }, [opening]);

    /** Enter opens the first template the search lists, so a song can be started without reaching for the mouse. */
    const onSearchKeyDown = useCallback((event : React.KeyboardEvent) => {
        const first = groups[0]?.entries[0];
        if (event.key === 'Enter' && first) {
            open(first.id);
        }
    }, [groups, open]);

    return (
    <div className={ styles.selectCompositionContainer }>
        <div className={ styles.selectCompositionInnerContainer }>
            <Typography className={ [styles.barsText, styles.selectCompositionHeading].join(' ') }>
                Create Composition From Template
            </Typography>
            <BarsTextInput
                label='Search'
                placeholder='A style, a meter, a word: swing, 7/8, sparse'
                value={ search }
                hideSecondaryLabel={ true }
                style={{ width: '100%' }}
                onChange={ (event) => setSearch(event.target.value) }
                onKeyDown={ onSearchKeyDown } />
            <div className={ styles.categories }>
                <BarsButton
                    level={ category === null ? 'primary' : 'secondary' }
                    size='small'
                    className={ styles.categoryButton }
                    onClick={ () => setCategory(null) }
                    label='All' />
                { CATEGORIES.map((option) => (
                    <BarsButton
                        key={ option }
                        level={ category === option ? 'primary' : 'secondary' }
                        size='small'
                        className={ styles.categoryButton }
                        onClick={ () => setCategory(category === option ? null : option) }
                        label={ option } />
                )) }
            </div>
            <div className={ styles.templateList } role='group' aria-label='Templates' aria-busy={ opening !== null }>
                { groups.map((group) => (
                    <div key={ group.category } className={ styles.templateGroup } role='group' aria-label={ group.category }>
                        { category === null && (
                            <Typography className={ [styles.barsText, styles.templateGroupHeading].join(' ') }>
                                { group.category }
                            </Typography>
                        ) }
                        { group.entries.map((entry) => (
                            <TemplateRow
                                key={ entry.id }
                                entry={ entry }
                                opening={ opening === entry.id }
                                failed={ failed === entry.id }
                                disabled={ opening !== null }
                                onOpen={ open } />
                        )) }
                    </div>
                )) }
                { found.length === 0 && (
                    <Typography className={ [styles.barsText, styles.noTemplates].join(' ') }>
                        No template matches that. Try a style, an instrument or a meter.
                    </Typography>
                ) }
            </div>
        </div>
    </div>
    );
}

interface TemplateRowProps {
    entry : TemplateEntry;
    /** Whether this template is being opened now. */
    opening : boolean;
    /** Whether this template last failed to open. */
    failed : boolean;
    /** Whether another template is being opened, which this one waits for. */
    disabled : boolean;
    onOpen : (id : string) => void;
}

/**
 * One template in the list, as a button that opens it: its icon, what it is, and how fast and in what
 * meter it goes. The description is shown whole, since a row is all there is to read before tapping.
 */
function TemplateRow(props : TemplateRowProps) {
    const { entry, opening, failed, disabled } = props;
    const className = [styles.templateRow, opening ? styles.templateRowOpening : ''].join(' ');

    return (
        <button
            type='button'
            className={ className }
            disabled={ disabled }
            onClick={ () => props.onOpen(entry.id) }>
            <span className={ styles.templateIcon }>{ iconFor(entry.id) }</span>
            <span className={ styles.templateText }>
                <Typography component='span' className={ [styles.barsText, styles.templateName].join(' ') }>{ entry.name }</Typography>
                <Typography component='span' className={ [styles.barsText, styles.templateDescription].join(' ') }>
                    { failed ? 'Could not open this template. Check the connection and tap to try again.' : entry.description }
                </Typography>
            </span>
            <span className={ styles.templateMeta }>
                <Typography component='span' className={ [styles.barsText, styles.templateMetaText].join(' ') }>
                    { opening ? 'Opening…' : entry.timeSignature }
                </Typography>
                <Typography component='span' className={ [styles.barsText, styles.templateMetaText].join(' ') }>{ entry.bpm } bpm</Typography>
            </span>
        </button>
    );
}
