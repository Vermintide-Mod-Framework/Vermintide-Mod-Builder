import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';

// Stands in for a process from child_process.spawn. finish gets the process once it has started.
export function fakeProcess(finish) {
    const fake = new EventEmitter();
    fake.stdout = new EventEmitter();
    fake.stderr = new EventEmitter();
    fake.stdin = { write() {}, end() {} };
    fake.unref = () => {};

    setImmediate(() => finish(fake));
    return fake;
}

// Forward slashes, like vmb
export function makeTempDir() {
    return fs.mkdtempSync(nodePath.join(os.tmpdir(), 'vmb-test-')).split(nodePath.sep).join('/');
}

// files: { "relative/path": "text" }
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

// Removes junctions first so rmSync doesn't delete what they point to
export function removeTempDir(dir) {
    _removeLinks(dir);
    fs.rmSync(dir, { recursive: true, force: true });
}

function _removeLinks(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = nodePath.join(dir, entry.name);

        if (entry.isSymbolicLink()) {
            fs.rmdirSync(entryPath);
        } else if (entry.isDirectory()) {
            _removeLinks(entryPath);
        }
    }
}

// Fake Modding Tools Content with only the game files vmb reads or edits
export function makeContent(root) {
    writeFiles(root, {
        'resource_packages/boot_assets.package':
            'material = [\n\t"core/stingray_renderer/shader_import/standard"\n]\n\n' +
            'package = [\n\t"resource_packages/dlcs/mod_tools"\n\t"resource_packages/dlcs/bogenhafen"\n]\n\n' +
            'unit = [\n\t"units/hub_elements/empty"\n]\n',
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

// Fake mod, like one from vmb create
export function makeMod(modDir, modName) {
    writeFiles(modDir, {
        [`scripts/mods/${modName}/${modName}.lua`]: `local mod = get_mod("${modName}")\n`,
        [`scripts/mods/${modName}/${modName}_data.lua`]: 'return {\n\tname = "Test Mod",\n}\n',
        [`scripts/mods/${modName}/${modName}_localization.lua`]:
            'return {\n\tmod_description = {\n\t\ten = "Test Mod description",\n\t},\n}\n',
        [`resource_packages/${modName}/${modName}.package`]: `mod = [\n\t"${modName}"\n]\n\nlua = [\n\t"scripts/mods/${modName}/*"\n]\n`
    });
}
