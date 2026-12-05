// Builds a release: writes vmb's version into scripts/version.js, builds vmb.exe with pkg, and zips it with the
// templates, the mods folder and the license into vmb-<version>.zip. pnpm build runs it.

const fs = require('fs');

const { ZipArchive } = require('archiver');
const pkg = require('@yao-pkg/pkg');

// What the release zip has, by path in it, and an empty mods folder for the user's mods
const ZIP_FOLDERS = ['.template', '.template-vmf'];
const ZIP_FILES = ['vmb.exe', 'LICENSE'];

(async () => {
    try {
        let version = applyVersion();
        await pkg.exec(['.']);
        await zipVmb(version);
    }
    catch (error) {
        console.error(error);
        process.exitCode = 1;
    }
})();

// Writes the version in package.json into scripts/version.js, which vmb prints
function applyVersion() {
    let version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;

    fs.writeFileSync('scripts/version.js', `module.exports = '${version}';\n`);
    return version;
}

function zipVmb(version) {
    let zipFile = `vmb-${version}.zip`;
    let archive = new ZipArchive();
    let output = fs.createWriteStream(zipFile);

    return new Promise((resolve, reject) => {
        output.on('close', () => {
            console.log(`Made ${zipFile}`);
            resolve();
        });
        archive.on('error', reject);
        archive.pipe(output);

        for (let folder of ZIP_FOLDERS) {
            archive.directory(folder, folder);
        }

        for (let file of ZIP_FILES) {
            archive.file(file, { name: file });
        }

        archive.append('', { name: 'mods/' });

        archive.finalize();
    });
}
