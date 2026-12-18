'use strict';

/**
 * Browser file helpers. A download is triggered by clicking a temporary anchor
 * that points at an object URL for the data.
 */
class BrowserFileClient {

    /** Saves data under the name given, as a .mid file unless said otherwise. */
    public saveFile(fileName: string, data: Uint8Array, format: { extension: string; type: string } = { extension: '.mid', type: 'audio/midi' }): void {
        const blob = new Blob([data], { type: format.type });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');

        anchor.href = url;
        anchor.download = fileName + format.extension;

        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        // Safari reads the object URL after the click returns, so revoking it here
        // would cancel the download; it is released a minute later instead.
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    }
}

const FileClient = new BrowserFileClient();

export default FileClient;
