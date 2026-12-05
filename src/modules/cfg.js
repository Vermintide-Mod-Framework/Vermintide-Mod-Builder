import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as config from './config.js';
import * as cl from './cl.js';

import * as modTools from '../tools/mod_tools.js';

let base = '';
let relativeDir = '';

// Name of key in vmb source code - name and type of key in .cfg files
const mappedKeys = {
    bundleDir: { key: 'content', type: 'string' },
    itemPreview: { key: 'preview', type: 'string' }
};

// Sets up paths based on cl and config
export function init() {
    // Get custom .cfg file path from cl args
    const cfgArg = cl.get('cfg');

    // Set paths to custom cfg path, or use default one
    if (cfgArg) {
        const cfgPath = path.parse(String(cfgArg) + '.cfg');
        setBase(cfgPath.base);
        setRelativeDir(cfgPath.dir);
    } else {
        setBase('itemV2.cfg');
        setRelativeDir('');
    }
}

// Sets the name of .cfg file
export function setBase(newBase) {
    base = newBase;
}

// Returns name of .cfg file
export function getBase() {
    return base;
}

// Sets dir path of .cfg file
export function setRelativeDir(newDir) {
    relativeDir = newDir;
}

// Gets full path of .cfg file
export function getPath(modName) {
    return path.combine(getDir(modName), base);
}

// Gets dir path of .cfg file
export function getDir(modName) {
    const modDir = modTools.getModDir(modName);
    return path.absolutify(relativeDir, modDir);
}

// Creates item.cfg file
export async function writeFile(params) {
    // Construct tags string
    const tags = String(params.tags)
        .split(/;\s*/)
        .filter(tag => tag.length > 0)
        .map(tag => `"${tag}"`)
        .join(', ');

    // Construct .cfg file content
    const configText =
        `title = "${params.title}";\n` +
        `description = "${params.description}";\n` +
        `preview = "${config.get('itemPreview')}";\n` +
        `content = "${params.content || config.get('defaultBundleDir')}";\n` +
        `language = "${params.language}";\n` +
        `visibility = "${params.visibility}";\n` +
        `tags = [${tags}]`;

    console.log(`${base}:`);
    console.log(`  ${str.rmn(configText).replace(/\n/g, '\n  ')}`);

    return await pfs.writeFile(params.filePath, configText);
}

// Returns .cfg file's data
export async function readFile(filePath) {
    return await pfs.readFile(filePath, 'utf8');
}

// Gets key value from .cfg file data
export function getValue(data, key, type) {
    let pattern;

    switch (type) {
        case 'number':
            pattern = `(?:^|;)\\s*${key}\\s*=\\s*(\\d+)\\D?\\s*;`;
            break;

        case 'string':
            pattern = `(?:^|;)\\s*${key}\\s*=\\s*"([^"]*)"\\s*;`;
            break;

        default:
            throw new Error(`Unsupported cfg value type "${type}"`);
    }

    const match = data.match(new RegExp(pattern));

    return match?.[1] ?? null;
}

// Gets value of a keys from mappedKeys array, throws if value isn't found
export function getMappedValue(filePath, data, mappedKey) {
    const { key, type } = mappedKeys[mappedKey];
    const value = getValue(data, key, type);

    if (typeof value !== type) {
        throw new Error(`No '${key}' value specified` + (filePath ? ` in "${filePath}"` : ''));
    }

    return value;
}
