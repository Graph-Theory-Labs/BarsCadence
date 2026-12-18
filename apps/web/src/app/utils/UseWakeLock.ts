'use strict';

import { useEffect } from 'react';

/**
 * Keeps the screen on while `active`. A browser lets go of the lock whenever
 * the page is hidden, so it is asked for again when the page comes back, if it
 * is still wanted. Where there is no wake lock to ask for, or it is refused,
 * nothing happens: the screen dims as it would have.
 */
export function useWakeLock(active : boolean) : void {
    useEffect(() => {
        if (!active || !('wakeLock' in navigator)) {
            return;
        }

        let sentinel : WakeLockSentinel | null = null;
        let released = false;

        const request = async () => {
            try {
                const lock = await navigator.wakeLock.request('screen');
                if (released) {
                    lock.release();
                    return;
                }
                sentinel = lock;
            } catch {
                // refused, as in a low-battery mode: the screen may dim
            }
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                request();
            }
        };

        request();
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            released = true;
            document.removeEventListener('visibilitychange', onVisibilityChange);
            sentinel?.release();
            sentinel = null;
        };
    }, [active]);
}
