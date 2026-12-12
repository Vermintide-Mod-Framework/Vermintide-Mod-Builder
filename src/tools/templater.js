import fs from 'node:fs';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

import * as modTools from './mod_tools.js';

// Packed into vmb.exe
const EMBEDDED_DIR = path.join(import.meta.dirname, '../../embedded');

// Throws if template folder doesn't exist or doesn't have itemPreview file in it
export async function validateTemplate() {
    const templateDir = config.get('templateDir');

    if (!(await pfs.accessibleDir(templateDir))) {
        throw new Error(`Template folder "${templateDir}" doesn't exist.`);
    }

    if (!(await pfs.accessibleFile(path.combine(templateDir, config.get('itemPreview'))))) {
        throw new Error(`Template folder "${templateDir}" doesn't have "${config.get('itemPreview')}" in it.`);
    }
}

// Copies and renames mod template folder and its contents
export async function copyTemplate(params) {
    const modName = params.name;
    const modDir = config.modDir(modName);
    const templateDir = config.get('templateDir');

    // Check that template is valid
    await validateTemplate();

    const regexName = new RegExp(config.get('templateName'), 'g');
    const replacements = [
        [regexName, modName],
        [new RegExp(config.get('templateTitle'), 'g'), params.title],
        [new RegExp(config.get('templateDescription'), 'g'), params.description]
    ];
    const coreFiles = config.get('templateCoreFiles');

    for (const relative of _templateFiles(templateDir)) {
        const source = path.combine(templateDir, relative);

        // Core files are copied as they are, everything else gets the mod's name in its path and text
        if (coreFiles.some(pattern => path.matchesGlob(relative, pattern))) {
            await _copyFile(source, path.combine(modDir, relative));
            continue;
        }

        const target = path.combine(modDir, relative.replace(regexName, modName));
        const contents = await pfs.readFile(source);

        if (contents.includes(0)) {
            await _copyFile(source, target);
            continue;
        }

        let text = contents.toString('utf8');
        for (const [regex, value] of replacements) {
            text = text.replace(regex, () => value);
        }

        await pfs.mkdir(path.dirname(target), { recursive: true });
        await pfs.writeFile(target, text);
    }
}

// Files in the template, relative to it, with forward slashes. Skips names starting with a dot.
function _templateFiles(templateDir) {
    return fs
        .readdirSync(templateDir, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.relative(templateDir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
        .filter(relative => !relative.split('/').some(name => name.startsWith('.')));
}

async function _copyFile(source, target) {
    await pfs.mkdir(path.dirname(target), { recursive: true });
    await pfs.copyFile(source, target);
}

// Copies contents of placeholder.mod file to modsDir/modName/bundleDir/modName.mod
export async function createPlaceholderModFile(modName, bundleBase) {
    const bundleDir = await _setUpBundleDir(modName, bundleBase);

    const modFileExtension = config.get('modFileExtension');
    const placeholderModFilePath = path.join(EMBEDDED_DIR, `placeholder${modFileExtension}`);
    const modFilePath = path.combine(bundleDir, modName + modFileExtension);

    await pfs.copyFile(placeholderModFilePath, modFilePath);
}

// Creates bundle dir if it doesn't exist, return its path
async function _setUpBundleDir(modName, bundleBase) {
    const bundleDir = bundleBase
        ? path.absolutify(path.fix(bundleBase), config.modDir(modName))
        : modTools.getDefaultBundleDir(modName);

    if (!(await pfs.accessibleDir(bundleDir))) {
        await pfs.mkdir(bundleDir);
    }

    return bundleDir;
}
