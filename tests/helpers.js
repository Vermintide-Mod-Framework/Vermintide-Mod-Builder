import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';

// Folders and files for the tests, in a temporary folder that is deleted after each test

// Makes a temporary folder and returns its path, with forward slashes as vmb uses
export function makeTempDir() {
    return fs.mkdtempSync(nodePath.join(os.tmpdir(), 'vmb-test-')).split(nodePath.sep).join('/');
}

// Writes files under root: { "relative/path": "text" }
export function writeFiles(root, files) {
    for (const [relative, text] of Object.entries(files)) {
        const file = nodePath.join(root, relative);
        fs.mkdirSync(nodePath.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
    }
}

export function read(root, relative) {
    return fs.readFileSync(nodePath.join(root, relative), 'utf8');
}

export function exists(root, relative) {
    return fs.existsSync(nodePath.join(root, relative));
}

// Deletes a temporary folder. Junctions in it are removed first, so nothing they point to is deleted.
export function removeTempDir(dir) {
    _removeLinks(dir);
    fs.rmSync(dir, { recursive: true, force: true });
}

function _removeLinks(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = nodePath.join(dir, entry.name);

        if (entry.isSymbolicLink()) {
            fs.rmdirSync(entryPath);
        }
        else if (entry.isDirectory()) {
            _removeLinks(entryPath);
        }
    }
}

// A stand-in for the Modding Tools Content: the mod_tools DLC's files that vmb changes, as the Content has them
export function makeContent(root) {
    writeFiles(root, {
        'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua': 'LevelSettings.whitebox_empty = {\n}\n',
        'scripts/settings/dlc_settings.lua':
            'DLCSettings = DLCSettings or {\n' +
            '\tmod_tools = {\n' +
            '\t\tpackage_name = "resource_packages/dlcs/mod_tools",\n' +
            '\t\tlevel_settings = "scripts/settings/dlcs/mod_tools/level_settings_mod_tools",\n' +
            '\t},\n' +
            '}\n',
        'resource_packages/dlcs/mod_tools.package':
            'lua = [\n\t"scripts/settings/dlcs/mod_tools/level_settings_mod_tools"\n]\npackage = [\n]\n'
    });
    fs.mkdirSync(nodePath.join(root, 'levels'), { recursive: true });
}

// A stand-in for a mod made by vmb create, named modName
export function makeMod(modDir, modName) {
    writeFiles(modDir, {
        [`scripts/mods/${modName}/${modName}.lua`]: `local mod = get_mod("${modName}")\n`,
        [`scripts/mods/${modName}/${modName}_data.lua`]: 'return {\n\tname = "Test Mod",\n}\n',
        [`scripts/mods/${modName}/${modName}_localization.lua`]:
            'return {\n\tmod_description = {\n\t\ten = "Test Mod description",\n\t},\n}\n',
        [`resource_packages/${modName}/${modName}.package`]:
            `mod = [\n\t"${modName}"\n]\n\nlua = [\n\t"scripts/mods/${modName}/*"\n]\n`
    });
}
