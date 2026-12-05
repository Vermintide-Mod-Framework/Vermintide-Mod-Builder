import help from './tasks/help.js';
import config from './tasks/config.js';
import create from './tasks/create.js';
import publish from './tasks/publish.js';
import upload from './tasks/upload.js';
import open from './tasks/open.js';
import build from './tasks/build.js';
import watch from './tasks/watch.js';
import resolve from './tasks/resolve.js';
import info from './tasks/info.js';
import add from './tasks/add.js';
import remove from './tasks/remove.js';
import sync from './tasks/sync.js';
import refresh from './tasks/refresh.js';

export const tasks = {
    // Prints all existing commands with params
    help,

    // Sets and/or displayes config file values
    // Limited to non-object values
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

    // Finds the files mods use from the Modding Tools Content and lists them in each mod's sources.txt, which build then copies
    resolve,

    // Lists information about mods (folder, last built, published status, cfg file)
    info,

    // Adds something to a mod, such as a level, and sets the Modding Tools Content's level editor up to work on it
    add,

    // Removes something vmb add added to a mod, such as a level, from the mod and the Modding Tools Content
    remove,

    // Sets the Modding Tools Content up again for the levels a mod has
    sync,

    // Makes the Modding Tools Content's compiler pick up changes in a mod's linked folders
    refresh
};
