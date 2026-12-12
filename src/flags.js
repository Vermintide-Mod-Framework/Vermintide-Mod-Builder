// Every command-line flag vmb reads. Code asks for a flag by the name it's listed under; aliases give the same value.
// Flags without `value: true` take no value: `vmb build --clean my_mod` doesn't read my_mod as the value of --clean.

// Taken by every command
const GLOBAL_FLAGS = {
    folder: { aliases: ['f'], value: true },
    cfg: { value: true },
    dot: { aliases: ['include-dot-files'] },
    rc: { value: true },
    reset: {},
    'use-fallback': {},
    cwd: {},
    debug: {},
    version: {},
    help: { aliases: ['h'] },
    // vmb 1 picked the game with it. vmb 2 only makes Vermintide 2 mods, so it's deprecated.
    game: { aliases: ['g'], value: true }
};

const UPLOAD_FLAGS = {
    description: { aliases: ['d', 'desc'], value: true },
    title: { aliases: ['t'], value: true },
    language: { aliases: ['l'], value: true },
    visibility: { aliases: ['v'], value: true },
    content: { aliases: ['c'], value: true },
    tags: { value: true }
};

const BUILD_FLAGS = {
    verbose: {},
    'ignore-errors': { aliases: ['e', 'ignore-build-errors'] },
    clean: {},
    source: { aliases: ['copy-source-code'] },
    core: {}
};

const GENERATE_FLAGS = {
    externalize: {},
    'no-externalize': {}
};

// null: any flag, for vmb config's .vmbrc keys
const COMMAND_FLAGS = {
    help: {},
    config: null,
    create: { ...UPLOAD_FLAGS, template: { value: true } },
    publish: { ...UPLOAD_FLAGS, ...BUILD_FLAGS },
    upload: {
        all: {},
        changenote: { aliases: ['n', 'note'], value: true },
        open: { aliases: ['o'] },
        skip: { aliases: ['s'] }
    },
    open: { id: { value: true } },
    build: { ...BUILD_FLAGS, id: { value: true }, 'no-workshop': {} },
    watch: {
        ...BUILD_FLAGS,
        id: { value: true },
        'no-workshop': {},
        ...GENERATE_FLAGS,
        'no-generate': {},
        'no-build': {},
        'no-initial-generate': {},
        'no-initial-build': {}
    },
    info: { 'show-cfg': {} },
    add: {},
    remove: {},
    update: {},
    generate: GENERATE_FLAGS,
    link: {},
    'self-update': { pre: {} }
};

function _allFlags() {
    return Object.assign({}, GLOBAL_FLAGS, ...Object.values(COMMAND_FLAGS).filter(Boolean));
}

// Options for minimist: flags that take no value, and aliases
export function parserOptions() {
    const flags = _allFlags();
    const names = Object.keys(flags);

    return {
        boolean: names.filter(name => !flags[name].value).flatMap(name => [name, ...(flags[name].aliases ?? [])]),
        string: ['_'],
        alias: Object.fromEntries(names.filter(name => flags[name].aliases).map(name => [name, flags[name].aliases]))
    };
}

// The flags in args that the command doesn't take, as typed: ['--clen', '-x']
export function unknownFlags(args, command) {
    const commandFlags = COMMAND_FLAGS[command];

    if (commandFlags === null) {
        return [];
    }

    const known = new Set(
        Object.entries({ ...GLOBAL_FLAGS, ...commandFlags }).flatMap(([name, flag]) => [name, ...(flag.aliases ?? [])])
    );
    const end = args.indexOf('--');

    return _typedFlags(end === -1 ? args : args.slice(0, end)).filter(flag => !known.has(flag.replace(/^--?/, '')));
}

// --name=value -> --name, -ab -> -a, -b
function _typedFlags(args) {
    return args.flatMap(arg => {
        if (arg.startsWith('--')) {
            return [arg.split('=')[0]];
        }

        if (/^-[A-Za-z]/.test(arg)) {
            return [...arg.slice(1).split('=')[0]]
                .filter(letter => /[A-Za-z]/.test(letter))
                .map(letter => `-${letter}`);
        }

        return [];
    });
}
