import help from './tasks/help.js';
import config from './tasks/config.js';
import create from './tasks/create.js';
import publish from './tasks/publish.js';
import upload from './tasks/upload.js';
import open from './tasks/open.js';
import build from './tasks/build.js';
import watch from './tasks/watch.js';
import info from './tasks/info.js';
import add from './tasks/add.js';
import remove from './tasks/remove.js';
import update from './tasks/update.js';
import generate from './tasks/generate.js';
import link from './tasks/link.js';
import selfUpdate from './tasks/self_update.js';

export const tasks = {
    // Prints all existing commands with params
    help,

    // Sets .vmbrc values that are text or true/false, then prints them all
    config,

    // Creates a copy of the template mod and renames it to the provided name
    // Uploads an empty mod file to the workshop to create an id
    create,

    // Builds the mod then uploads it to workshop as a new item
    publish,

    // Uploads the last built version of the mod to the workshop
    upload,

    // Opens mod's workshop page
    open,

    // Builds specified mods and copies the bundles to the game workshop folder
    build,

    // Watches for changes in specified mods and runs its actions whenever they occur
    watch,

    // Lists information about mods (folder, last built, published status, cfg file)
    info,

    // Adds a level to a mod and sets it up in the Content
    add,

    // Undoes vmb add
    remove,

    // Exports a mod's sound banks again from their files in config.json
    update,

    // Writes each mod's sources.txt, levels.lua and levels.package, and sets up its levels in the Content
    generate,

    // Makes the mods' links in the Content again, so Toolcenter compiles their levels
    link,

    // Replaces vmb with the newest release from GitHub
    'self-update': selfUpdate
};
