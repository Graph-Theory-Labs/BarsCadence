import { CompositionModel, RenderCompositionResponse } from '@barscadence/barsdatamodels';
import { SongRenderer } from '../SongRenderer';

/** A composition standing in for the real one: only its version matters to the fake hash. */
function fakeModel(version : string) : CompositionModel {
    return { version } as unknown as CompositionModel;
}

/** A render the test finishes by hand, so it can decide the order renders land in. */
interface PendingRender {
    version : string;
    resolve : () => void;
    reject : (error : Error) => void;
}

function setup() {
    let current : CompositionModel | null = fakeModel('a');
    const pending : PendingRender[] = [];
    const rendered : string[] = [];

    const renderer = new SongRenderer({
        currentModel: () => current,
        hashOf: (model) => (model as unknown as { version : string }).version,
        render: (model) => new Promise<RenderCompositionResponse>((resolve, reject) => {
            const version = (model as unknown as { version : string }).version;
            pending.push({
                version,
                resolve: () => resolve({ midiData: version, instrumentTracks: { piano: 0 }, renderedSvgs: { [version]: '<svg/>' }, engineVersion: '2.5.1' }),
                reject,
            });
        }),
        decodeMidi: (midiData) => new TextEncoder().encode(midiData),
        onRendered: (response) => rendered.push(Object.keys(response.renderedSvgs)[0]),
    });

    return {
        renderer,
        pending,
        rendered,
        setVersion: (version : string | null) => { current = version === null ? null : fakeModel(version); },
    };
}

/** Lets the promise callbacks queued so far run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SongRenderer', () => {
    test('renders the composition as it stands and reports it', async () => {
        const { renderer, pending, rendered } = setup();
        const request = renderer.request();
        expect(pending.map((p) => p.version)).toEqual(['a']);

        pending[0].resolve();
        const song = await request;
        expect(song?.hash).toBe('a');
        expect(new TextDecoder().decode(song!.midi)).toBe('a');
        expect(renderer.rendered).toBe(song);
        expect(rendered).toEqual(['a']);
    });

    test('a song already rendered is not asked for again', async () => {
        const { renderer, pending } = setup();
        const first = renderer.request();
        pending[0].resolve();
        await first;

        const again = await renderer.request();
        expect(again).toBe(await first);
        expect(pending).toHaveLength(1);
    });

    test('a render under way is shared, whoever asks second', async () => {
        const { renderer, pending } = setup();
        const background = renderer.request();
        const play = renderer.request();
        expect(pending).toHaveLength(1);

        pending[0].resolve();
        expect(await play).toBe(await background);
    });

    test('a changed song is rendered anew', async () => {
        const { renderer, pending, setVersion } = setup();
        const first = renderer.request();
        pending[0].resolve();
        await first;

        setVersion('b');
        const second = renderer.request();
        expect(pending.map((p) => p.version)).toEqual(['a', 'b']);
        pending[1].resolve();
        expect((await second)?.hash).toBe('b');
    });

    test('an older render that lands after a newer one leaves the newer song in place', async () => {
        const { renderer, pending, rendered, setVersion } = setup();
        const older = renderer.request();
        setVersion('b');
        const newer = renderer.request();

        pending[1].resolve();
        await newer;
        pending[0].resolve();
        const late = await older;

        expect(late?.hash).toBe('a');
        expect(renderer.rendered?.hash).toBe('b');
        expect(rendered).toEqual(['b']);
    });

    test('an older render that lands first still shows until the newer one arrives', async () => {
        const { renderer, pending, rendered, setVersion } = setup();
        const older = renderer.request();
        setVersion('b');
        const newer = renderer.request();

        pending[0].resolve();
        await older;
        expect(renderer.rendered?.hash).toBe('a');

        pending[1].resolve();
        await newer;
        expect(renderer.rendered?.hash).toBe('b');
        expect(rendered).toEqual(['a', 'b']);
    });

    test('a failed render resolves to nothing, and the next request tries again', async () => {
        const { renderer, pending } = setup();
        const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const failed = renderer.request();
        pending[0].reject(new Error('throttled'));
        expect(await failed).toBeNull();
        expect(renderer.rendered).toBeNull();

        await settle();
        const retry = renderer.request();
        expect(pending).toHaveLength(2);
        pending[1].resolve();
        expect((await retry)?.hash).toBe('a');
        spy.mockRestore();
    });

    test('with no composition open there is nothing to render', async () => {
        const { renderer, pending, setVersion } = setup();
        setVersion(null);
        expect(await renderer.request()).toBeNull();
        expect(pending).toHaveLength(0);
        expect(renderer.currentHash()).toBe('');
    });

    test('a pause resumes only while the loaded song is still the one on screen', async () => {
        const { renderer, pending, setVersion } = setup();
        expect(renderer.isLoadedCurrent()).toBe(false);

        const request = renderer.request();
        pending[0].resolve();
        renderer.markLoaded((await request)!);
        expect(renderer.isLoadedCurrent()).toBe(true);

        // An edit, then a background render of it: the player still holds the old song.
        setVersion('b');
        const background = renderer.request();
        pending[1].resolve();
        await background;
        expect(renderer.rendered?.hash).toBe('b');
        expect(renderer.isLoadedCurrent()).toBe(false);

        // Undoing the edit makes the loaded song current again.
        setVersion('a');
        expect(renderer.isLoadedCurrent()).toBe(true);
    });
});
