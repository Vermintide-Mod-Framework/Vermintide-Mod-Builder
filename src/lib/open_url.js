import childProcess from 'node:child_process';

// Opens a URL, a web page or a steam:// link, with the program Windows has for it. url.dll's handler takes the URL as
// it is, so it needs no quoting for a shell. Resolves once the handler has started.
export default function openUrl(url) {
    return new Promise((resolve, reject) => {
        const handler = childProcess.spawn('rundll32', ['url.dll,FileProtocolHandler', url], {
            detached: true,
            stdio: 'ignore'
        });

        handler.on('error', reject);
        handler.on('spawn', () => {
            handler.unref();
            resolve();
        });
    });
}
