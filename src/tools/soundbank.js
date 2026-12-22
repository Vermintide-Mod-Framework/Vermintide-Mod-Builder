import childProcess from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

import * as print from '../print.js';

import * as path from '../lib/path.js';
import * as packageFile from '../lib/package_file.js';

import * as config from '../modules/config.js';

import * as contentSetup from './content_setup.js';
import * as links from './links.js';
import * as modConfig from './mod_config.js';
import * as modPaths from './mod_paths.js';
import * as modTools from './mod_tools.js';

// vmb add soundbank, update soundbank and remove soundbank.
//
// The bank is made in Wwise 2018.1, the version the game uses. vmb runs the Modding Tools' exporter on it, which turns
// it into the game's files, and fixes what the game can't load. The files go in the mod's wwise/<mod>, and the bank is
// listed in config.json. A new bank is listed in include_with_levels in a mod with levels, and in the mod's own package
// in a mod without.
//
// The Content folder comes from config. Adding a bank works without it: call modTools.findContentDir() first. Removing
// one needs it: call modTools.getContentDir() first.

// The Wwise exporter, in the Modding Tools' folder
const EXPORTER = 'sdk/tools/wwise/wwise_exporter.exe';

// Wwise writes this next to the banks. The exporter reads each bank's events from it.
const BANKS_INFO = 'SoundbanksInfo.xml';

// The exporter always writes the metadata under this name. Each bank gets its own instead, so banks from
// different Wwise projects don't overwrite each other's.
const EXPORTED_METADATA = 'project';

// The version in the game's own banks' headers. The game checks it, and Wwise 2018.1 writes another one.
const GAME_BANK_VERSION = Buffer.from('28bc1192', 'hex');

// Where the version is in a .wwise_bank: after the file's own header (a version, the platform's name in 32 bytes and
// the bank's length) and the bank's BKHD tag and length.
const FILE_HEADER = 44;
const VERSION_OFFSET = FILE_HEADER + 8;

// The files of each kind of resource a .wwise_dep lists
const BANK_EXTENSIONS = ['.wwise_bank', '.wwise_bank_metadata'];
const METADATA_EXTENSION = '.wwise_metadata';
const STREAM_EXTENSION = '.wwise_stream';
const DEP_EXTENSION = '.wwise_dep';

function _checkBankName(bankName) {
    if (!/^[a-z][a-z0-9_]*$/.test(bankName)) {
        throw new Error(`Bank name "${bankName}" must be lower case letters, digits and _, starting with a letter`);
    }
}

// The file's name without .bnk
function _nameFromFile(bankFile) {
    return path.basename(bankFile, path.extname(bankFile));
}

// Returns the bank in the .bnk file, as { bankName, bankFile }. The bank is named after the file.
export function bankFromFile(file) {
    const bankFile = path.absolutify(file);
    return { bankName: _nameFromFile(bankFile), bankFile };
}

// Returns the banks to export again from their files in config.json, as [{ bankName, bankFile }]. Without a bank name,
// that's every bank of the mod that has a file. A bank without one wasn't exported by vmb, so it can't be again.
export function banksToUpdate(modName, bankName) {
    const soundbanks = modConfig.read(modName).soundbanks;

    if (bankName && !soundbanks[bankName]) {
        throw new Error(`${modName} has no bank "${bankName}" in its ${modConfig.CONFIG_FILE}`);
    }

    if (bankName && !soundbanks[bankName].file) {
        throw new Error(
            `The bank "${bankName}" has no .bnk file in ${modName}'s ${modConfig.CONFIG_FILE}, so vmb can't export it again. ` +
                `Add it from Wwise with vmb add soundbank.`
        );
    }

    const bankNames = bankName ? [bankName] : Object.keys(soundbanks).filter(name => soundbanks[name].file);

    if (bankNames.length === 0) {
        throw new Error(
            `${modName} has no banks with a .bnk file in its ${modConfig.CONFIG_FILE}. Add one with vmb add soundbank.`
        );
    }

    return bankNames.map(name => ({
        bankName: name,
        bankFile: path.fix(path.resolve(config.modDir(modName), soundbanks[name].file))
    }));
}

// Exports the banks into the mod with the Modding Tools' exporter, and prints what was done
export async function exportBanks(modName, banks) {
    const toolsDir = await modTools.getModToolsDir();

    await modTools.findContentDir();

    for (const { bankName, bankFile } of banks) {
        for (const line of addSoundbank(toolsDir, modName, bankName, bankFile)) {
            print.log(line);
        }
    }
}

// Exports bankFile into the mod as bankName with the exporter in the Modding Tools in toolsDir. Replaces the bank's
// files if it's already there, and deletes the ones the new bank no longer uses. Returns a list of messages.
export function addSoundbank(toolsDir, modName, bankName, bankFile) {
    const done = [];

    _checkBankName(bankName);
    _checkBankFile(bankFile);

    const wwiseName = _nameFromFile(bankFile);
    const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmb-soundbank-'));

    try {
        const exported = _export(toolsDir, modName, bankFile, wwiseName, exportDir);
        const files = _fix(modName, bankName, wwiseName, exported);
        _replace(modName, bankName, files, done);
    } finally {
        fs.rmSync(exportDir, { recursive: true, force: true });
    }

    // The file is kept relative to the mod's folder, so the mod can move with its Wwise project
    const settings = modConfig.read(modName);
    const isNew = !settings.soundbanks[bankName];
    const file = path.fix(path.relative(config.modDir(modName), bankFile));

    if (settings.soundbanks[bankName]?.file !== file) {
        settings.soundbanks[bankName] = { ...settings.soundbanks[bankName], file };
        modConfig.write(modName, settings);
        done.push(`Listed the bank and its file in "${modConfig.filePath(modName)}"`);
    }

    const resource = _resource(modName, bankName);
    const modPackage = modPaths.modPackage(modName);

    // A new bank loads with the levels in a mod that has them, and when the game starts in a mod that doesn't. A bank
    // that's added again stays where the modder put it.
    if (isNew) {
        if (Object.keys(settings.levels).length > 0) {
            settings.dependencies.include_with_levels = [...modConfig.includeWithLevels(modName), resource];
            modConfig.write(modName, settings);
            done.push(`Listed the bank in include_with_levels in "${modConfig.filePath(modName)}"`);
            done.push(`To load the bank when the game starts instead, move it to wwise_dep in "${modPackage}".`);
        } else if (!fs.existsSync(modPackage)) {
            done.push(`Left out the mod's package: there is no "${modPackage}"`);
        } else if (packageFile.addToList(modPackage, 'wwise_dep', resource)) {
            done.push(`Listed the bank in "${modPackage}"`);
        }
    }

    // Without the Content, the bank is only exported into the mod
    if (config.has('contentDir')) {
        links.linkSoundbanks(modName, done);
        contentSetup.writeLevelFiles(modName, done);
    }

    return done;
}

// Deletes the bank's files, apart from ones another bank uses, and takes it out of the packages. Returns a list of
// messages.
export function removeSoundbank(modName, bankName) {
    const done = [];
    const settings = modConfig.read(modName);

    if (!settings.soundbanks[bankName]) {
        throw new Error(`${modName} has no bank "${bankName}" in its ${modConfig.CONFIG_FILE}`);
    }

    const depFile = modPaths.modPath(modName, `${_resource(modName, bankName)}${DEP_EXTENSION}`);

    if (fs.existsSync(depFile)) {
        const files = _depFiles(modName, depFile);
        const otherBanks = Object.keys(settings.soundbanks).filter(name => name !== bankName);
        fs.rmSync(depFile);
        done.push(`Deleted "${depFile}"`);
        _deleteUnused(modName, files, otherBanks, done);
    }

    const resource = _resource(modName, bankName);
    const modPackage = modPaths.modPackage(modName);

    if (fs.existsSync(modPackage) && packageFile.removeFromList(modPackage, resource)) {
        done.push(`Removed the bank from "${modPackage}"`);
    }

    // Last, so a failure above can be retried with vmb remove soundbank
    const includeWithLevels = modConfig.includeWithLevels(modName);

    if (includeWithLevels.includes(resource)) {
        settings.dependencies.include_with_levels = includeWithLevels.filter(entry => entry !== resource);
        done.push(`Removed the bank from include_with_levels in "${modConfig.filePath(modName)}"`);
    }

    delete settings.soundbanks[bankName];
    modConfig.write(modName, settings);
    done.push(`Removed the bank from "${modConfig.filePath(modName)}"`);

    contentSetup.writeLevelFiles(modName, done);

    links.unlinkUnused(modName, done);

    return done;
}

function _checkBankFile(bankFile) {
    if (path.extname(bankFile).toLowerCase() !== '.bnk') {
        throw new Error(`"${bankFile}" isn't a .bnk file. Give the bank that Wwise generated.`);
    }

    if (!fs.existsSync(bankFile)) {
        throw new Error(`There is no "${bankFile}"`);
    }

    const banksInfo = path.combine(path.dirname(bankFile), BANKS_INFO);

    if (!fs.existsSync(banksInfo)) {
        throw new Error(
            `There is no "${banksInfo}". Give the bank in the folder Wwise generated it in, with the files Wwise wrote next to it.`
        );
    }
}

// Runs the exporter into exportDir/wwise/<mod>. Returns the folder and the names of the files it wrote.
function _export(toolsDir, modName, bankFile, wwiseName, exportDir) {
    const wwiseDir = `wwise/${modName}`;
    const outDir = path.combine(exportDir, wwiseDir);
    const bankList = path.combine(exportDir, 'banks.txt');

    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(bankList, wwiseName + '\n');

    // No input: the exporter waits for a key when it finds files it didn't make
    const result = childProcess.spawnSync(
        path.combine(toolsDir, EXPORTER),
        ['Windows', path.dirname(path.resolve(bankFile)), exportDir, wwiseDir, bankList],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );

    if (result.error) {
        throw result.error;
    }

    const output = result.stdout + result.stderr;

    // It exits with 0 even when it fails
    const expected = [
        `${wwiseName}.wwise_bank`,
        `${wwiseName}${DEP_EXTENSION}`,
        `${EXPORTED_METADATA}${METADATA_EXTENSION}`
    ];
    const missing = expected.filter(name => !fs.existsSync(path.combine(outDir, name)));

    if (missing.length > 0) {
        throw new Error(`The Modding Tools' Wwise exporter didn't write ${missing.join(', ')}. It printed:\n${output}`);
    }

    return { outDir, names: fs.readdirSync(outDir) };
}

// Renames the bank's files to bankName and fixes what the game can't load. Returns { name: path } of the files to
// put in the mod.
function _fix(modName, bankName, wwiseName, { outDir, names }) {
    const files = {};

    for (const name of names) {
        let newName = name;

        if (name === `${EXPORTED_METADATA}${METADATA_EXTENSION}`) {
            newName = `${bankName}${METADATA_EXTENSION}`;
        } else if (name.startsWith(wwiseName + '.')) {
            newName = bankName + name.slice(wwiseName.length);
        }

        files[newName] = path.combine(outDir, name);
    }

    const wwiseDir = `wwise/${modName}`;
    const depFile = files[`${bankName}${DEP_EXTENSION}`];
    let dep = fs.readFileSync(depFile, 'utf8');
    dep = dep
        .replaceAll(`"${wwiseDir}/${wwiseName}"`, `"${wwiseDir}/${bankName}"`)
        .replaceAll(`"${wwiseDir}/${EXPORTED_METADATA}"`, `"${wwiseDir}/${bankName}"`);
    fs.writeFileSync(depFile, dep);

    // The game's compiler needs a duration type, and the exporter leaves it empty. "Unknown" is what the game's own
    // example mod events have.
    const metadataFile = files[`${bankName}${METADATA_EXTENSION}`];
    let metadata = fs.readFileSync(metadataFile, 'utf8');
    metadata = metadata.replaceAll('duration_type = null', 'duration_type = "Unknown"');

    if (bankName !== wwiseName) {
        metadata = metadata.replace(new RegExp(`^(\\s*)${wwiseName}(\\s*=\\s*\\{)`, 'm'), `$1${bankName}$2`);
    }

    fs.writeFileSync(metadataFile, metadata);

    const bankFile = files[`${bankName}.wwise_bank`];
    const bank = fs.readFileSync(bankFile);

    if (bank.toString('latin1', FILE_HEADER, FILE_HEADER + 4) !== 'BKHD') {
        throw new Error(`"${bankFile}" has no bank header where it should be`);
    }

    GAME_BANK_VERSION.copy(bank, VERSION_OFFSET);
    fs.writeFileSync(bankFile, bank);

    return files;
}

// Copies the files into the mod's wwise/<mod>, then deletes the files the bank used before that no bank uses now
function _replace(modName, bankName, files, done) {
    const wwiseDir = modPaths.modPath(modName, `wwise/${modName}`);
    const depFile = path.combine(wwiseDir, `${bankName}${DEP_EXTENSION}`);
    const oldFiles = fs.existsSync(depFile) ? _depFiles(modName, depFile) : [];

    fs.mkdirSync(wwiseDir, { recursive: true });

    for (const [name, file] of Object.entries(files)) {
        fs.copyFileSync(file, path.combine(wwiseDir, name));
    }

    done.push(
        `${oldFiles.length > 0 ? 'Replaced' : 'Wrote'} the bank "${bankName}" in "${wwiseDir}": ${Object.keys(files).join(', ')}`
    );

    const banks = Object.keys(modConfig.read(modName).soundbanks);
    _deleteUnused(modName, oldFiles, [...banks, bankName], done);
}

// Deletes the files that none of these banks' .wwise_dep files list
function _deleteUnused(modName, files, banks, done) {
    const used = new Set();

    for (const bankName of banks) {
        const depFile = modPaths.modPath(modName, `${_resource(modName, bankName)}${DEP_EXTENSION}`);

        if (fs.existsSync(depFile)) {
            _depFiles(modName, depFile).forEach(file => used.add(file.toLowerCase()));
        }
    }

    for (const file of files) {
        if (!used.has(file.toLowerCase()) && fs.existsSync(file)) {
            fs.rmSync(file);
            done.push(`Deleted "${file}", which no bank uses now`);
        }
    }
}

// The files a .wwise_dep lists: its banks, its metadata and its streams
function _depFiles(modName, depFile) {
    const text = fs.readFileSync(depFile, 'utf8');
    const files = [];

    for (const resource of _listEntries(text, 'banks')) {
        BANK_EXTENSIONS.forEach(extension => files.push(modPaths.modPath(modName, resource + extension)));
    }

    for (const resource of _listEntries(text, 'streams')) {
        files.push(modPaths.modPath(modName, resource + STREAM_EXTENSION));
    }

    for (const match of text.matchAll(/^\s*metadata\s*=\s*"([^"]*)"/gm)) {
        files.push(modPaths.modPath(modName, match[1] + METADATA_EXTENSION));
    }

    return [...new Set(files)];
}

// The quoted entries of every list with that name
function _listEntries(text, listName) {
    const entries = [];

    for (const list of text.matchAll(new RegExp(`(^|\\s)${listName}\\s*=\\s*\\[([^\\]]*)\\]`, 'g'))) {
        for (const entry of list[2].matchAll(/"([^"]*)"/g)) {
            entries.push(entry[1]);
        }
    }

    return entries;
}

function _resource(modName, bankName) {
    return `wwise/${modName}/${bankName}`;
}
