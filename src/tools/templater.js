import vinyl from 'vinyl-fs';
import replace from 'gulp-replace';
import rename from 'gulp-rename';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';

import * as config from '../modules/config.js';

import * as modTools from './mod_tools.js';

// Packed into vmb.exe
const EMBEDDED_DIR = path.join(import.meta.dirname, '../../embedded');

// Throws if template folder doesn't exist or doesn't have itemPreview file in it
export async function validateTemplate(templateDir) {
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
    const modDir = modTools.getModDir(modName);
    const templateDir = config.get('templateDir');

    // Check that template is valid
    await validateTemplate(templateDir);

    // RegEx's to replace %%name, %%title and %%description
    const regexName = new RegExp(config.get('templateName'), 'g');
    const regexTitle = new RegExp(config.get('templateTitle'), 'g');
    const regexDescription = new RegExp(config.get('templateDescription'), 'g');

    // Copy folder, renaming files and dirs and replacing contents
    // config already has a blob definition for which files should be copied and modified
    // vinyl-fs reads and writes files as UTF-8 unless encoding is false, which breaks images.
    // gulp-replace skips binary files.
    await new Promise((resolve, reject) => {
        vinyl
            .src(config.get('modSrc'), { base: templateDir, encoding: false })
            .pipe(replace(regexName, modName))
            .pipe(replace(regexTitle, params.title))
            .pipe(replace(regexDescription, params.description))
            .pipe(
                rename(p => {
                    p.dirname = p.dirname.replace(regexName, modName);
                    p.basename = p.basename.replace(regexName, modName);
                })
            )
            .pipe(vinyl.dest(modDir, { encoding: false }))
            .on('error', reject)
            .on('end', resolve);
    });

    // Copy files that shouldn't be modified
    if (config.get('coreSrc').length > 0) {
        await new Promise((resolve, reject) => {
            vinyl
                .src(config.get('coreSrc'), { base: templateDir, encoding: false })
                .pipe(vinyl.dest(modDir, { encoding: false }))
                .on('error', reject)
                .on('end', resolve);
        });
    }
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
        ? path.absolutify(path.fix(bundleBase), modTools.getModDir(modName))
        : modTools.getDefaultBundleDir(modName);

    if (!(await pfs.accessibleDir(bundleDir))) {
        await pfs.mkdir(bundleDir);
    }

    return bundleDir;
}
