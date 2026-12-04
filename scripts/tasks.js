let tasks = {
    // Prints all existing commands with params
    help: require('./tasks/help'),

    // Sets and/or displayes config file values
    // Limited to non-object values
    config: require('./tasks/config'),

    // Creates a copy of the template mod and renames it to the provided name
    // Uploads an empty mod file to the workshop to create an id
    create: require('./tasks/create'),

    // Builds the mod then uploads it to workshop as a new item
    publish: require('./tasks/publish'),

    // Uploads the last built version of the mod to the workshop
    upload: require('./tasks/upload'),

    // Opens mod's workshop page
    open: require('./tasks/open'),

    // Builds specified mods and copies the bundles to the game workshop folder
    build: require('./tasks/build'),

    // Watches for changes in specified mods and builds them whenever they occur
    watch: require('./tasks/watch'),

    // Finds the files mods use from the Modding Tools Content and lists them in each mod's sources.txt, which build then copies
    'resolve-sources': require('./tasks/resolve_sources'),

    // Lists information about mods (folder, last built, published status, cfg file)
    info: require('./tasks/info'),

    // Adds something to a mod, such as a level, and sets the Modding Tools Content's level editor up to work on it
    add: require('./tasks/add'),

    // Removes something vmb add added to a mod, such as a level, from the mod and the Modding Tools Content
    remove: require('./tasks/remove'),

    // Sets the Modding Tools Content up again for the levels a mod has
    sync: require('./tasks/sync'),

    // Makes the Modding Tools Content's compiler pick up changes in a mod's linked folders
    refresh: require('./tasks/refresh')
};

module.exports = tasks;