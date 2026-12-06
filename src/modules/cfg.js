import * as print from '../print.js';

import * as libconfig from '../lib/libconfig.js';
import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as config from './config.js';
import * as cl from './cl.js';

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
function setBase(newBase) {
    base = newBase;
}

// Returns name of .cfg file
export function getBase() {
    return base;
}

// Sets dir path of .cfg file
function setRelativeDir(newDir) {
    relativeDir = newDir;
}

// Gets full path of .cfg file
export function getPath(modName) {
    return path.combine(getDir(modName), base);
}

// Gets dir path of .cfg file
export function getDir(modName) {
    return path.absolutify(relativeDir, config.modDir(modName));
}

// Creates item.cfg file
export async function writeFile(params) {
    // Construct tags string
    const tags = String(params.tags)
        .split(/;\s*/)
        .filter(tag => tag.length > 0)
        .map(libconfig.quote)
        .join(', ');

    // Construct .cfg file content
    const configText =
        `title = ${libconfig.quote(params.title)};\n` +
        `description = ${libconfig.quote(params.description)};\n` +
        `preview = ${libconfig.quote(config.get('itemPreview'))};\n` +
        `content = ${libconfig.quote(params.content || config.get('defaultBundleDir'))};\n` +
        `language = ${libconfig.quote(params.language)};\n` +
        `visibility = ${libconfig.quote(params.visibility)};\n` +
        `tags = [${tags}]`;

    print.log(`${base}:`);
    print.log(`  ${str.rmn(configText).replace(/\n/g, '\n  ')}`);

    return await pfs.writeFile(params.filePath, configText);
}

// Returns the .cfg file's settings. Throws if the file can't be read or isn't valid.
export async function readFile(filePath) {
    const text = await pfs.readFile(filePath, 'utf8');

    try {
        return libconfig.parse(text);
    } catch (error) {
        throw new Error(`Can't read "${filePath}": ${error.message}`, { cause: error });
    }
}

// Returns a top-level value from the settings readFile returned, or null if it's missing or of another type.
// Whole numbers are returned as text, so 64-bit IDs stay exact.
export function getValue(settings, key, type) {
    const value = Object.hasOwn(settings, key) ? settings[key] : undefined;

    switch (type) {
        case 'number':
            return typeof value === 'bigint' ? String(value) : null;

        case 'string':
            return typeof value === 'string' ? value : null;

        default:
            throw new Error(`Unsupported cfg value type "${type}"`);
    }
}

// Gets value of a keys from mappedKeys array, throws if value isn't found
export function getMappedValue(filePath, settings, mappedKey) {
    const { key, type } = mappedKeys[mappedKey];
    const value = getValue(settings, key, type);

    if (typeof value !== type) {
        throw new Error(`No '${key}' value specified` + (filePath ? ` in "${filePath}"` : ''));
    }

    return value;
}
