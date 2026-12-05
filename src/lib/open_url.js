import childProcess from 'node:child_process';

// Opens a web or steam:// URL with its default handler. No shell, so no quoting needed.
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
