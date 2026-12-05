// Builds a release: writes vmb's version into src/version.js, builds vmb.exe with pkg, and zips it with the
// templates, the mods folder and the license into vmb-<version>.zip. pnpm build runs it.

import fs from 'node:fs';

import { ZipArchive } from 'archiver';
import pkg from '@yao-pkg/pkg';

// What the release zip has, by path in it, and an empty mods folder for the user's mods
const ZIP_FOLDERS = ['.template', '.template-vmf'];
const ZIP_FILES = ['vmb.exe', 'LICENSE'];

try {
    const version = applyVersion();
    await pkg.exec(['.']);
    await zipVmb(version);
}
catch (error) {
    console.error(error);
    process.exitCode = 1;
}

// Writes the version in package.json into src/version.js, which vmb prints
function applyVersion() {
    const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));

    fs.writeFileSync('src/version.js', `export default '${version}';\n`);
    return version;
}

function zipVmb(version) {
    const zipFile = `vmb-${version}.zip`;
    const archive = new ZipArchive();
    const output = fs.createWriteStream(zipFile);

    return new Promise((resolve, reject) => {
        output.on('close', () => {
            console.log(`Made ${zipFile}`);
            resolve();
        });
        archive.on('error', reject);
        archive.pipe(output);

        for (const folder of ZIP_FOLDERS) {
            archive.directory(folder, folder);
        }

        for (const file of ZIP_FILES) {
            archive.file(file, { name: file });
        }

        archive.append('', { name: 'mods/' });
        archive.finalize();
    });
}
