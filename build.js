// pnpm build: writes src/version.js, builds vmb.exe and packs the release into vmb-<version>.zip

import fs from 'node:fs';

import { ZipArchive } from 'archiver';
import pkg from '@yao-pkg/pkg';

// Plus an empty mods folder. resources has files that help modders make a level's pictures.
const ZIP_FOLDERS = ['.template', '.template-vmf', 'resources'];
const ZIP_FILES = ['vmb.exe', 'LICENSE'];

try {
    const version = applyVersion();
    await pkg.exec(['.']);
    await zipVmb(version);
} catch (error) {
    console.error(error);
    process.exitCode = 1;
}

// Copies package.json's version to src/version.js for vmb --version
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
