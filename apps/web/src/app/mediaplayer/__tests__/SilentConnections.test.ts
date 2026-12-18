import { AudioNodeClasses, installSilentConnections, rendersWithWebKit } from '../SilentConnections';

/**
 * Web Audio's nodes, down to their connections: each keeps what it is
 * connected to, returns the destination from connect, and throws on a
 * disconnect from something it is not connected to, as the browser does.
 */
class FakeAudioNode {
    public outputs : unknown[] = [];
    public channelCount = 2;
    public channelCountMode = 'max';
    public channelInterpretation = 'speakers';

    public connect(destination : unknown) : unknown {
        this.outputs.push(destination);
        return destination;
    }

    public disconnect(destination? : unknown) : void {
        if (destination === undefined) {
            this.outputs = [];
            return;
        }
        const index = this.outputs.indexOf(destination);
        if (index < 0) {
            throw new Error('InvalidAccessError: the node is not connected to that destination');
        }
        this.outputs.splice(index, 1);
    }
}

class FakeConstantSourceNode extends FakeAudioNode {}

class FakeOscillatorNode extends FakeAudioNode {}

class FakeGainNode extends FakeAudioNode {
    public gain = { value: 1 };
}

class FakeAudioDestinationNode extends FakeAudioNode {}

const CLASSES = {
    AudioNode: FakeAudioNode,
    ConstantSourceNode: FakeConstantSourceNode,
    GainNode: FakeGainNode,
    AudioDestinationNode: FakeAudioDestinationNode,
} as unknown as AudioNodeClasses;

/** The gain standardized-audio-context connects a source to the destination through: nothing, mono, explicit, discrete. */
function silentGain() : FakeGainNode {
    const gain = new FakeGainNode();
    gain.gain.value = 0;
    gain.channelCount = 1;
    gain.channelCountMode = 'explicit';
    gain.channelInterpretation = 'discrete';
    return gain;
}

describe('silent connections', () => {
    beforeAll(() => {
        expect(installSilentConnections(CLASSES)).toBe(true);
    });

    test('a constant source is not wired to the speakers through a silent gain', () => {
        const source = new FakeConstantSourceNode();
        const destination = new FakeAudioDestinationNode();
        const gain = silentGain();

        // standardized-audio-context's own chained call, which has to reach the destination's connect.
        const connected = (source.connect(gain) as FakeGainNode).connect(destination);

        expect(connected).toBe(destination);
        expect(source.outputs).toEqual([]);
        expect(gain.outputs).toEqual([]);
    });

    test('taking the silent connection down when the source ends does nothing, and does not throw', () => {
        const source = new FakeConstantSourceNode();
        const destination = new FakeAudioDestinationNode();
        const gain = silentGain();
        (source.connect(gain) as FakeGainNode).connect(destination);

        expect(() => {
            source.disconnect(gain);
            gain.disconnect();
        }).not.toThrow();
    });

    test('a constant source still reaches what it drives', () => {
        const source = new FakeConstantSourceNode();
        const target = new FakeGainNode();
        const quiet = new FakeGainNode();
        quiet.gain.value = 0;
        const silentOnOutput = silentGain();

        source.connect(target);
        // A gain of nothing is not the workaround's unless it is mono, explicit and discrete, connected with no output.
        source.connect(quiet);
        (source.connect as (destination : unknown, output : number) => unknown)(silentOnOutput, 0);

        expect(source.outputs).toEqual([target, quiet, silentOnOutput]);
    });

    test('oscillators and buffer sources keep their silent connection', () => {
        const oscillator = new FakeOscillatorNode();
        const destination = new FakeAudioDestinationNode();
        const gain = silentGain();

        (oscillator.connect(gain) as FakeGainNode).connect(destination);

        expect(oscillator.outputs).toEqual([gain]);
        expect(gain.outputs).toEqual([destination]);
    });

    test('everything else goes through as it was, what it returns and what it throws', () => {
        const gain = new FakeGainNode();
        const destination = new FakeAudioDestinationNode();

        expect(gain.connect(destination)).toBe(destination);
        expect(gain.outputs).toEqual([destination]);
        gain.disconnect(destination);
        expect(gain.outputs).toEqual([]);
        expect(() => gain.disconnect(destination)).toThrow('InvalidAccessError');
    });

    test('installing again patches nothing twice', () => {
        const connect = FakeAudioNode.prototype.connect;
        const disconnect = FakeAudioNode.prototype.disconnect;

        expect(installSilentConnections(CLASSES)).toBe(true);

        expect(FakeAudioNode.prototype.connect).toBe(connect);
        expect(FakeAudioNode.prototype.disconnect).toBe(disconnect);
    });

    test('without Web Audio there is nothing to patch', () => {
        expect(installSilentConnections({})).toBe(false);
    });
});

describe('where the silent connections are dropped', () => {
    test('Safari and every browser on an iPhone render with WebKit', () => {
        expect(rendersWithWebKit('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 '
            + '(KHTML, like Gecko) Version/26.0 Safari/605.1.15')).toBe(true);
        expect(rendersWithWebKit('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 '
            + '(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1')).toBe(true);
        expect(rendersWithWebKit('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 '
            + '(KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1')).toBe(true);
    });

    test('Chromium, Edge, Android and Firefox do not', () => {
        expect(rendersWithWebKit('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
            + '(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36')).toBe(false);
        expect(rendersWithWebKit('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
            + '(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0')).toBe(false);
        expect(rendersWithWebKit('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 '
            + '(KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toBe(false);
        expect(rendersWithWebKit('Mozilla/5.0 (Macintosh; Intel Mac OS X 15.0; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe(false);
    });
});
