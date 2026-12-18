import { CompositionModel } from '@barscadence/barsdatamodels';
import { compositionFromFile, compositionFromLinkData, CompositionFileError, compositionToFile,
    compositionToLinkData, shareLink } from '../CompositionFile';
import JazzTemplate from '../templates/JazzTemplate.json';

const song = JazzTemplate as unknown as CompositionModel;

describe('song files', () => {
    test('a saved song opens as it was', () => {
        expect(compositionFromFile(compositionToFile(song, 1), 1)).toEqual(song);
    });

    test.each([
        ['text that is not JSON', 'hello', 'not a Bars song'],
        ['JSON that is not a song', '{"name":"x"}', 'not a Bars song'],
        ['a song from a newer version', JSON.stringify({ format: 'bars-composition', modelVersion: 2, composition: {} }), 'newer version of Bars'],
        ['a song with no version', JSON.stringify({ format: 'bars-composition', composition: {} }), 'damaged'],
        ['a song with no framework', JSON.stringify({ format: 'bars-composition', modelVersion: 1, composition: { instruments: [] } }), 'damaged'],
    ])('%s is refused with a reason', (_, text, reason) => {
        expect(() => compositionFromFile(text, 1)).toThrow(CompositionFileError);
        expect(() => compositionFromFile(text, 1)).toThrow(reason);
    });
});

test('a song saved by an older version is upgraded as it opens', () => {
    const text = JSON.stringify({ format: 'bars-composition', modelVersion: 1, composition: { songFramework: { songFrameworkShortName: 'Old' }, instruments: [] } });
    const upgraded = compositionFromFile(text, 2, { 1: (composition) => ({ ...composition, upgraded: true }) });
    expect(upgraded).toEqual({ songFramework: { songFrameworkShortName: 'Old' }, instruments: [], upgraded: true });
});

describe('share links', () => {
    test('a song packed into a link opens as it was', async () => {
        const data = await compositionToLinkData(song, 1);
        expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(await compositionFromLinkData(data, 1)).toEqual(song);
    });

    test('a template packs into a few kilobytes', async () => {
        expect((await compositionToLinkData(song, 1)).length).toBeLessThan(6000);
    });

    test('a cut-off link is refused', async () => {
        const data = await compositionToLinkData(song, 1);
        await expect(compositionFromLinkData(data.slice(0, data.length / 2), 1)).rejects.toThrow('incomplete or damaged');
    });

    test('a link that is not base64 is refused', async () => {
        await expect(compositionFromLinkData('not a song!', 1)).rejects.toThrow(CompositionFileError);
    });

    test('a link that swells past the limit is refused', async () => {
        const huge = { format: 'bars-composition', modelVersion: 1, composition: { songFramework: {}, instruments: [], padding: 'x'.repeat(6 * 1024 * 1024) } };
        const data = await compositionToLinkData(huge as unknown as CompositionModel, 1);
        expect(data.length).toBeLessThan(50000);
        await expect(compositionFromLinkData(data, 1)).rejects.toThrow('too large');
    });

    test('the link points at the open route under the base path', () => {
        expect(shareLink('abc', 'https://mattduran.dev', '/bars')).toBe('https://mattduran.dev/bars/app/portal/open#abc');
        expect(shareLink('abc', 'http://localhost:9002', '/')).toBe('http://localhost:9002/app/portal/open#abc');
    });
});
