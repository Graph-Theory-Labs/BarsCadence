'use strict';

/**
 * Keeps standardized-audio-context from wiring every Tone signal to the
 * speakers. Tone builds its audio contexts through standardized-audio-context,
 * whose workaround for its "Bug #175" (Safari fires no ended event for a
 * ConstantSourceNode that is not connected) connects every ConstantSourceNode
 * it makes to the destination through a silent GainNode (gain 0, one channel,
 * explicit, discrete), and takes that connection down only when the source
 * ends. Every Tone Signal is a ConstantSourceNode, started when it is built
 * and never ended, so all of a song's signals, some 1,100 of them counting
 * those of idle pooled voices, are pulled every render quantum, along with
 * whatever feeds them, only to be multiplied by nothing. Tone never listens
 * for a ConstantSourceNode's native ended event (its sources stop on its own
 * timeouts), so nothing misses it.
 *
 * Without those connections WebKit renders a song sample for sample the
 * same, and 24-30% faster: about 30% of the app's render time went to them,
 * measured on a render thread whose busiest stretches of a song take up to
 * 80% of real time on an M2 Max. Chromium renders faster without them too,
 * though there the drums come out slightly different, in phase rather than
 * in level (a kick's cycles land up to a few milliseconds apart after its
 * pitch sweep); a pitched synth compared the same way rendered identically.
 * So it is only done where WebKit renders the audio: Safari, and every
 * browser on an iPhone, which is where the time was short. Chromium keeps
 * the connections and sounds as it did.
 *
 * This patches AudioNode's connect and disconnect so that connection is
 * never made, for ConstantSourceNodes only: the one to the silent gain is
 * skipped and the gain remembered, so the chained connection from it to the
 * destination is skipped too, and the disconnects that would take them down
 * do nothing. Oscillators and buffer sources keep theirs, and every other
 * connection goes through untouched. It has to be in place before tone is
 * first imported, since Tone builds its default context, and that context's
 * signals, as the module loads; the app's entry module imports this first.
 */

/** The Web Audio classes the patch works with: the browser's own, or stand-ins in a test. */
export interface AudioNodeClasses {
    AudioNode? : { prototype : AudioNode };
    ConstantSourceNode? : abstract new (...args : never[]) => ConstantSourceNode;
    GainNode? : abstract new (...args : never[]) => GainNode;
    AudioDestinationNode? : abstract new (...args : never[]) => AudioDestinationNode;
}

/** Marks a prototype already patched, so installing twice patches once. */
const INSTALLED = Symbol.for('bars.silentConnections');

/**
 * Stops standardized-audio-context's silent connections being made. Does
 * nothing where there is no Web Audio, and nothing the second time.
 * @returns whether the patch is in place
 */
export function installSilentConnections(classes : AudioNodeClasses = globalThis as unknown as AudioNodeClasses) : boolean {
    const nodeClass = classes.AudioNode;
    const constantSourceClass = classes.ConstantSourceNode;
    const gainClass = classes.GainNode;
    const destinationClass = classes.AudioDestinationNode;
    if (!nodeClass || !constantSourceClass || !gainClass || !destinationClass) {
        return false;
    }

    const prototype = nodeClass.prototype as AudioNode & { [INSTALLED]? : boolean };
    if (prototype[INSTALLED]) {
        return true;
    }

    const connect = prototype.connect as (this : AudioNode, ...args : unknown[]) => unknown;
    const disconnect = prototype.disconnect as (this : AudioNode, ...args : unknown[]) => unknown;
    // The silent gains skipped so far, so what the workaround does with them next is skipped too.
    const silentGains = new WeakSet<object>();

    /** standardized-audio-context's silent gain: nothing else builds a gain of nothing, mono, explicit and discrete. */
    const isSilentGain = (node : unknown) : node is GainNode => node instanceof gainClass
        && node.gain.value === 0
        && node.channelCount === 1
        && node.channelCountMode === 'explicit'
        && node.channelInterpretation === 'discrete';

    const skippingConnect = function (this : AudioNode, ...args : unknown[]) : unknown {
        const [destination] = args;
        if (args.length === 1 && this instanceof constantSourceClass && isSilentGain(destination)) {
            silentGains.add(destination);
            return destination;
        }
        if (args.length === 1 && silentGains.has(this) && destination instanceof destinationClass) {
            return destination;
        }
        return connect.apply(this, args);
    };

    const skippingDisconnect = function (this : AudioNode, ...args : unknown[]) : unknown {
        // The workaround's own clean-up once a source ends: nothing was connected, so there is nothing to take down.
        const [target] = args;
        if (silentGains.has(this) || (typeof target === 'object' && target !== null && silentGains.has(target))) {
            return undefined;
        }
        return disconnect.apply(this, args);
    };

    prototype.connect = skippingConnect as AudioNode['connect'];
    prototype.disconnect = skippingDisconnect as AudioNode['disconnect'];
    prototype[INSTALLED] = true;
    return true;
}

/**
 * Whether a browser renders Web Audio with WebKit, from its user agent:
 * Safari and every browser on an iPhone (Chrome there is CriOS, on WebKit),
 * not Chromium, which says AppleWebKit too but also Chrome.
 */
export function rendersWithWebKit(userAgent : string) : boolean {
    return /AppleWebKit\//.test(userAgent) && !/(Chrome|Chromium)\//.test(userAgent);
}

if (typeof navigator !== 'undefined' && rendersWithWebKit(navigator.userAgent)) {
    installSilentConnections();
}
