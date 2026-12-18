import * as fs from 'node:fs';
import * as path from 'node:path';
import { findTemplates, groupTemplates, TEMPLATE_CATALOGUE, TemplateCategory } from '../TemplateCatalogue';

const TEMPLATE_DIR = path.join(__dirname, '..', '..', '..', '..', 'storage', 'templates');
/** The picker's own entry for a song with no template; everything else is a file on disk. */
const EMPTY_ID = 'new';

/** What the store imports, as the generated files are named: TheGrid becomes thegrid. */
function fileFor(id : string) : string {
    const files = fs.readdirSync(TEMPLATE_DIR).filter((name) => name.endsWith('Template.json'));
    return files.find((name) => name.replace('Template.json', '').toLowerCase() === id)!;
}

describe('the template catalogue', () => {
    test('every generated template is in it, and every entry has a template', () => {
        const generated = fs.readdirSync(TEMPLATE_DIR)
            .filter((name) => name.endsWith('Template.json') && name !== 'EmptyTemplate.json')
            .map((name) => name.replace('Template.json', '').toLowerCase())
            .sort();
        const listed = TEMPLATE_CATALOGUE.map((entry) => entry.id).filter((id) => id !== EMPTY_ID).sort();
        expect(listed).toEqual(generated);
    });

    test('the store can load every one of them', () => {
        // LocalCompositions imports each template by name; a missing entry there would only show at runtime.
        const store = fs.readFileSync(path.join(TEMPLATE_DIR, '..', 'LocalCompositions.ts'), 'utf8');
        for (const entry of TEMPLATE_CATALOGUE) {
            if (entry.id === EMPTY_ID) {
                continue;
            }
            expect(store).toContain(`${entry.id}: () => import("./templates/${fileFor(entry.id)}")`);
        }
    });

    test('what it says about a template is what the template is', () => {
        for (const entry of TEMPLATE_CATALOGUE) {
            if (entry.id === EMPTY_ID) {
                continue;
            }
            const model = JSON.parse(fs.readFileSync(path.join(TEMPLATE_DIR, fileFor(entry.id)), 'utf8'));
            const metadata = model.songFramework.songFrameworkMetadata;
            expect({ id: entry.id, bpm: entry.bpm, timeSignature: entry.timeSignature })
                .toEqual({ id: entry.id, bpm: metadata.bpm, timeSignature: metadata.timeSignature });
        }
    });

    test('every entry reads as one, and no two share an id', () => {
        for (const entry of TEMPLATE_CATALOGUE) {
            expect(entry.name.length).toBeGreaterThan(0);
            expect(entry.description.length).toBeGreaterThan(0);
            expect(entry.tags.length).toBeGreaterThan(0);
            expect(Object.values(TemplateCategory)).toContain(entry.category);
        }
        const ids = TEMPLATE_CATALOGUE.map((entry) => entry.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

describe('grouping the catalogue', () => {
    test('the groups read in the order the categories are written, the blank song first', () => {
        const groups = groupTemplates(TEMPLATE_CATALOGUE);
        expect(groups.map((group) => group.category)).toEqual([
            TemplateCategory.BLANK, TemplateCategory.BAND, TemplateCategory.JAZZ,
            TemplateCategory.ELECTRONIC, TemplateCategory.CINEMATIC, TemplateCategory.TRADITIONAL,
        ]);
        expect(groups[0].entries.map((entry) => entry.id)).toEqual(['new']);
        expect(groups[3].entries.map((entry) => entry.id)).toEqual(['electronic', 'rap']);
        expect(groups[4].entries.map((entry) => entry.id)).toEqual(['thegrid', 'overgrown', 'fallow']);
    });

    test('every template lands in exactly one group, in the order written', () => {
        const grouped = groupTemplates(TEMPLATE_CATALOGUE).flatMap((group) => group.entries.map((entry) => entry.id));
        expect(grouped.sort()).toEqual(TEMPLATE_CATALOGUE.map((entry) => entry.id).sort());
        expect(grouped.length).toBe(TEMPLATE_CATALOGUE.length);
    });

    test('a category nothing was found in is left out', () => {
        const groups = groupTemplates(findTemplates('swing', null));
        expect(groups.map((group) => group.category)).toEqual([TemplateCategory.JAZZ, TemplateCategory.TRADITIONAL]);
    });

    test('nothing found is no groups at all', () => {
        expect(groupTemplates(findTemplates('sousaphone', null))).toEqual([]);
    });
});

describe('searching the catalogue', () => {
    const idsFor = (query : string, category : TemplateCategory | null = null) =>
        findTemplates(query, category).map((entry) => entry.id);

    test('an empty search is everything, in the order written', () => {
        expect(idsFor('')).toEqual(TEMPLATE_CATALOGUE.map((entry) => entry.id));
    });

    test('it searches names, descriptions, tags, meters and tempos', () => {
        expect(idsFor('grid')).toEqual(['thegrid']);
        // Funk's description says stabs too, and should be found by it.
        expect(idsFor('stabs').sort()).toEqual(['funk', 'thegrid']);
        expect(idsFor('7/8')).toEqual(['prog']);
        expect(idsFor('swing')).toEqual(expect.arrayContaining(['blues', 'jazz', 'cooljazz']));
        expect(idsFor('84 bpm')).toEqual(['blues']);
        // Two songs share twelve eight; the compás is flamenco's alone.
        expect(idsFor('12/8')).toEqual(['blues', 'flamenco']);
        expect(idsFor('palmas')).toEqual(['flamenco']);
    });

    test('every word has to match, in any order', () => {
        expect(idsFor('cool jazz')).toEqual(['cooljazz']);
        expect(idsFor('jazz cool')).toEqual(['cooljazz']);
        expect(idsFor('jazz polka')).toEqual([]);
    });

    test('a category narrows it, and the two work together', () => {
        expect(idsFor('', TemplateCategory.ELECTRONIC)).toEqual(['electronic', 'rap']);
        expect(idsFor('', TemplateCategory.CINEMATIC)).toEqual(['thegrid', 'overgrown', 'fallow']);
        // A word the acoustic scores share finds both and leaves the synth one out; a meter or a lead tells the pair apart.
        expect(idsFor('guitar', TemplateCategory.CINEMATIC)).toEqual(['overgrown', 'fallow']);
        expect(idsFor('synth', TemplateCategory.CINEMATIC)).toEqual(['thegrid']);
        expect(idsFor('violin', TemplateCategory.CINEMATIC)).toEqual(['fallow']);
        expect(idsFor('3/4', TemplateCategory.CINEMATIC)).toEqual(['fallow']);
        expect(idsFor('waltz', TemplateCategory.ELECTRONIC)).toEqual([]);
    });

    test('case and stray spaces do not matter', () => {
        expect(idsFor('  THE   Grid ')).toEqual(['thegrid']);
    });
});
