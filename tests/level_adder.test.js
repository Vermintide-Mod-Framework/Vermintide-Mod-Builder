import fs from 'node:fs';
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as contentSetup from '../src/tools/content_setup.js';
import * as levelAdder from '../src/tools/level_adder.js';
import * as modConfig from '../src/tools/mod_config.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const LEVEL = 'my_level';
const LEVEL_DIR = `levels/${MOD}/${LEVEL}`;
const LOADING_SCREEN = `materials/ui/loading_screens/loading_screen_${MOD}_${LEVEL}`;
const LEVEL_SETTINGS = 'scripts/settings/dlcs/mod_tools/level_settings_mod_tools.lua';
const MOD_TOOLS_PACKAGE = 'resource_packages/dlcs/mod_tools.package';
const VMB_LEVELS = 'scripts/settings/dlcs/vmb/vmb_levels.lua';
const VMB_PACKAGE = 'resource_packages/dlcs/vmb.package';
const VMB_LEVEL_SETTINGS = 'scripts/settings/dlcs/vmb/vmb_level_settings.lua';
const VMB_STATISTICS = 'scripts/settings/dlcs/vmb/vmb_statistics.lua';
const VMB_LEVEL_DATA = 'scripts/settings/dlcs/vmb/vmb_level_data.lua';

let dir, content, modDir;

beforeEach(() => {
    dir = makeTempDir();
    content = dir + '/content';
    modDir = dir + '/mods/' + MOD;
    makeContent(content);
    makeMod(modDir, MOD);
    config.set('modsDir', dir + '/mods', 'contentDir', content);
});

afterEach(() => removeTempDir(dir));

// existsSync follows a link, so a link to a folder that's gone looks missing
const isLinkThere = link => fs.lstatSync(link, { throwIfNoEntry: false }) !== undefined;

function addLevel(levelName = LEVEL) {
    return levelAdder.addLevel(MOD, levelName);
}

function linkTarget(relative) {
    return fs
        .readlinkSync(content + '/' + relative)
        .replace(/\\/g, '/')
        .replace(/\/$/, '')
        .toLowerCase();
}

test("add level makes the level's files and lists it in config.json", () => {
    addLevel();

    for (const file of [
        'world.level',
        'level.lua',
        'level_settings.lua',
        'missions.lua',
        'terror_events.lua',
        'conflict_settings.lua',
        'game_tables.lua',
        'dialogue.lua',
        'mission_templates.lua',
        'achievements.lua'
    ]) {
        assert.ok(exists(modDir, `${LEVEL_DIR}/${file}`), file);
    }
    assert.match(read(modDir, `${LEVEL_DIR}/world.level`), /^editor_metadata = \{/);
    // The level's LevelSettings fields are all in level_settings.lua, none in level.lua
    const levelSettings = read(modDir, `${LEVEL_DIR}/level_settings.lua`);
    assert.match(levelSettings, /\tlevel_name = "levels\/test_mod\/my_level\/world",\n/);
    assert.match(levelSettings, /\tdisplay_name = "level_my_level",\n/);
    assert.match(levelSettings, /\tdescription_text = "level_my_level_description",\n/);
    assert.doesNotMatch(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /display_name|description_text|level_name|\tlevel_image =/
    );
    assert.match(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /conflict_settings = mod:dofile\("levels\/test_mod\/my_level\/conflict_settings"\)/
    );
    // An empty table: the level adds nothing to the game's conflict tables
    assert.match(read(modDir, `${LEVEL_DIR}/conflict_settings.lua`), /\nreturn \{\n(\t--[^\n]*\n)*\}\n$/);
    // The same for the game's other tables
    assert.match(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /game_tables = mod:dofile\("levels\/test_mod\/my_level\/game_tables"\)/
    );
    assert.match(read(modDir, `${LEVEL_DIR}/game_tables.lua`), /\nreturn \{\n(\t--[^\n]*\n)*\}\n$/);
    assert.match(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /dialogue = mod:dofile\("levels\/test_mod\/my_level\/dialogue"\)/
    );
    const dialogue = read(modDir, `${LEVEL_DIR}/dialogue.lua`);
    assert.match(dialogue, /\tfiles = \{\},\n/);
    assert.match(dialogue, /\tblock_auto_load_files = false,\n/);
    assert.match(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /mission_templates = mod:dofile\("levels\/test_mod\/my_level\/mission_templates"\)/
    );
    assert.match(read(modDir, `${LEVEL_DIR}/mission_templates.lua`), /\nreturn \{\n(\t--[^\n]*\n)*\}\n$/);
    // An empty list: the level has no achievements
    assert.match(
        read(modDir, `${LEVEL_DIR}/level.lua`),
        /achievements = mod:dofile\("levels\/test_mod\/my_level\/achievements"\)/
    );
    assert.match(read(modDir, `${LEVEL_DIR}/achievements.lua`), /\nreturn \{\n(\t--[^\n]*\n)*\}\n$/);
    assert.deepEqual(modConfig.read(MOD).levels, { [LEVEL]: {} });
    assert.equal(modConfig.read(MOD).dependencies.bundle, true);
});

test("add level writes levels.lua and adds the level's Lua files, script and localization to the mod", () => {
    addLevel();

    const levels = read(modDir, `scripts/mods/${MOD}/levels.lua`);
    assert.match(levels, /`Test Mod` mod must be lower than Custom Missions Support/);
    assert.match(levels, /definition\.package = "resource_packages\/test_mod\/levels"/);
    assert.match(
        levels,
        /\["my_level"\] = mod\.levels:add\("my_level", with_packages\(mod:dofile\("levels\/test_mod\/my_level\/level"\)\)\)/
    );

    assert.equal(
        read(modDir, `scripts/mods/${MOD}/${MOD}.lua`),
        'local mod = get_mod("test_mod")\n\n' +
            "-- Adds the mod's levels\n" +
            'local levels = mod:dofile("scripts/mods/test_mod/levels")\n\n' +
            'if not levels then\n\treturn\nend\n'
    );

    // The level itself goes in levels.package, which generate writes
    const modPackage = read(modDir, `resource_packages/${MOD}/${MOD}.package`);
    assert.doesNotMatch(modPackage, /level = \[/);
    assert.match(modPackage, /"levels\/test_mod\/my_level\/\*"/);

    const localization = read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`);
    assert.match(localization, /\tlevel_my_level = \{\n\t\ten = "My Level",\n\t\},/);
    assert.match(localization, /\tlevel_my_level_description = \{\n\t\ten = "",\n\t\},\n\}\n$/);
});

test('add level gives the level default pictures, wired into level.lua and the package', () => {
    addLevel();

    const sizes = { level_image: [168, 168], small_level_image: [97, 58], loading_screen: [1920, 1080] };
    for (const [name, size] of Object.entries(sizes)) {
        const png = fs.readFileSync(`${modDir}/${LEVEL_DIR}/${name}.png`);
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], size, name);
        assert.match(
            read(modDir, `${LEVEL_DIR}/${name}.texture`),
            new RegExp(`filename = "levels/test_mod/my_level/${name}"\\n[^]*category = "texture_categories/gui"`)
        );
    }

    assert.match(
        read(modDir, `${LEVEL_DIR}/level_image.material`),
        /^level_image_test_mod_my_level = \{\n[^]*shader = "gui:DIFFUSE_MAP"\n[^]*diffuse_map = "levels\/test_mod\/my_level\/level_image"\n/
    );
    assert.match(
        read(modDir, `${LEVEL_DIR}/level_image.material`),
        /\nlevel_image_test_mod_my_level_masked = \{\n[^]*shader = "gui_gradient:DIFFUSE_MAP:MASKED"\n/
    );
    assert.match(
        read(modDir, `${LEVEL_DIR}/small_level_image.material`),
        /^level_image_test_mod_my_level_small = \{\n/
    );

    const loadingScreen = read(modDir, `${LOADING_SCREEN}.material`);
    assert.match(loadingScreen, /^loading_screen = \{\n[^]*\nloading_screen_point_sample = \{\n/);
    assert.match(loadingScreen, /shader = "gui:DIFFUSE_MAP:POINT_SAMPLE"/);
    assert.equal(loadingScreen.match(/diffuse_map = "levels\/test_mod\/my_level\/loading_screen"/g).length, 2);

    const levelSettings = read(modDir, `${LEVEL_DIR}/level_settings.lua`);
    assert.match(levelSettings, /\tlevel_image = "level_image_test_mod_my_level",\n/);
    assert.match(levelSettings, /\tsmall_level_image = "level_image_test_mod_my_level_small",\n/);

    const level = read(modDir, `${LEVEL_DIR}/level.lua`);
    assert.match(level, /\tlevel_image_material = "levels\/test_mod\/my_level\/level_image",\n/);
    assert.match(level, /\tsmall_level_image_material = "levels\/test_mod\/my_level\/small_level_image",\n/);
    assert.match(level, /\tloading_screen = "loading_screen_test_mod_my_level",\n/);

    assert.match(
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        /material = \[\n\t"levels\/test_mod\/my_level\/level_image"\n\t"levels\/test_mod\/my_level\/small_level_image"\n\t"materials\/ui\/loading_screens\/loading_screen_test_mod_my_level"\n\]/
    );
});

test("add level writes the level's settings with their default values", () => {
    addLevel();

    const settings = read(modDir, `${LEVEL_DIR}/level_settings.lua`);
    for (const line of [
        '\tconflict_settings = "default",',
        '\tclimate_type = "default",',
        '\tdefault_surface_material = "stone",',
        '\tuse_mini_patrols = false,',
        '\tboss_spawning_method = "hand_placed",',
        '\tknocked_down_setting = "knocked_down",',
        '\tambient_sound_event = "silent_default_world_sound",',
        '\tlocations = {},'
    ]) {
        assert.ok(settings.includes(`\n${line}\n`), line);
    }
    assert.match(settings, /\tboss_events = \{\n\t\trecurring_distance = 300,\n\t\tsafe_dist = 150,\n\t\},/);
    assert.match(
        settings,
        /\tpickup_settings = \{\n\t\tdefault = \{\n\t\t\t-- [^\n]*\n\t\t\tprimary = \{\n\t\t\t\tammo = 4,/
    );
    assert.ok(settings.includes('\n\tpackages = {},\n'));

    // packages goes in level_settings.lua, which test runs read too
    const level = read(modDir, `${LEVEL_DIR}/level.lua`);
    assert.match(level, /\thidden = false,\n/);
    assert.match(level, /\t-- group = "my_group",\n/);
    assert.match(level, /\tgroup_order = 0,\n\}\n$/);
    assert.doesNotMatch(level, /packages/);
});

test("test runs add level_settings.lua's packages to the level's package in the Content", () => {
    addLevel();

    assert.match(
        read(content, VMB_LEVEL_SETTINGS),
        /if key == "packages" then\n\t\t\tfor _, package in ipairs\(value\) do\n\t\t\t\ttable\.insert\(LevelSettings\[level\.name\]\.packages, package\)/
    );
});

test("test runs show the game's pictures in place of the level's own", () => {
    addLevel();

    const text = read(content, VMB_LEVEL_SETTINGS);
    const afterSettings = text.slice(text.indexOf('require(level_dir .. "/level_settings")'));
    assert.match(afterSettings, /LevelSettings\[level\.name\]\.level_image = "level_image_any"\n/);
    assert.match(afterSettings, /LevelSettings\[level\.name\]\.small_level_image = nil\n/);
});

test("add level keeps the modder's own pictures", () => {
    writeFiles(modDir, { [`${LEVEL_DIR}/level_image.png`]: 'mine', [`${LOADING_SCREEN}.material`]: 'mine' });
    addLevel();

    assert.equal(read(modDir, `${LEVEL_DIR}/level_image.png`), 'mine');
    assert.equal(read(modDir, `${LOADING_SCREEN}.material`), 'mine');
});

test("add level sets the Content up in vmb's own files, and only adds DLCSettings.vmb to the game's", () => {
    const stock = [read(content, MOD_TOOLS_PACKAGE), read(content, LEVEL_SETTINGS)];
    addLevel();

    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
    assert.match(
        read(content, `resource_packages/levels/${MOD}/${LEVEL}.package`),
        /lua = \[\n\t"levels\/test_mod\/my_level\/\*"\n\]/
    );
    const terrorEvents = read(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`);
    // The game skips this file for a level with no_terror_events, so the missions are added elsewhere
    assert.match(terrorEvents, /local_require\("levels\/test_mod\/my_level\/terror_events"\)/);
    assert.doesNotMatch(terrorEvents, /missions/);
    assert.match(terrorEvents, /Application\.can_get\("lua", "levels\/test_mod\/my_level\/toolcenter"\) and require/);
    assert.match(terrorEvents, /\ttoolcenter\.terror_events\(events\)\n/);
    // A time challenge names the level's achievement, and test runs put the mod's and level's names in front
    assert.match(terrorEvents, /require\("levels\/test_mod\/my_level\/achievements"\)/);
    assert.match(terrorEvents, /element\.time_challenge_name = "test_mod_my_level_" \.\. element\.time_challenge_name/);

    assert.ok(
        read(content, VMB_LEVELS).includes(
            `\n\t{ name = "my_level", mod = "test_mod", mods_dir = "${dir}/mods", packages = {} },\n`
        )
    );

    const vmbPackage = read(content, VMB_PACKAGE);
    assert.match(vmbPackage, /"scripts\/settings\/dlcs\/vmb\/\*"/);
    assert.match(vmbPackage, /"scripts\/settings\/terror_events\/terror_events_my_level"/);
    assert.match(vmbPackage, /"levels\/test_mod\/my_level\/\*"/);
    assert.match(vmbPackage, /package = \[\n\t"resource_packages\/levels\/test_mod\/my_level"\n\]/);

    for (const [file, step] of [
        [VMB_LEVEL_SETTINGS, /toolcenter\.level_settings\(LevelSettings\[level\.name\]\)/],
        [VMB_STATISTICS, /toolcenter\.statistics\(\)/]
    ]) {
        assert.match(read(content, file), /require\("scripts\/settings\/dlcs\/vmb\/vmb_levels"\)/, file);
        assert.match(read(content, file), step, file);
        // A level without a toolcenter.lua is fine
        assert.match(read(content, file), /Application\.can_get\("lua", /, file);
    }

    // Achievement statistics go into the network lookup, and each player gets them at 0
    const statistics = read(content, VMB_STATISTICS);
    assert.ok(statistics.includes('DLCSettings.vmb.statistics_lookup = achievement_statistics'));
    assert.match(
        read(content, 'scripts/settings/dlc_settings.lua'),
        /\tstatistics_database = \{\n\t\t"scripts\/settings\/dlcs\/vmb\/vmb_statistics_database",\n\t\},/
    );
    assert.ok(
        read(content, 'scripts/settings/dlcs/vmb/vmb_statistics_database.lua').includes(
            'self:_get_or_create_stat(id, 0, statistic)'
        )
    );

    // The entries in a level's conflict_settings.lua and game_tables.lua are added to the known tables by their names,
    // replacing any of the same name. Only the hordes are set up here. vmb doesn't pick the level's director.
    const levelData = read(content, VMB_LEVEL_DATA);
    assert.doesNotMatch(levelData, /rawget\(game_table, name\)/);
    for (const line of [
        'local file = "levels/" .. level.mod .. "/" .. level.name .. "/" .. file_name',
        'local entries = Application.can_get("lua", file) and require(file)',
        'for name, setting in pairs(entries[key] or {}) do',
        'game_table[name] = setting',
        'add_entries(level, "conflict_settings", CONFLICT_TABLES)',
        'add_entries(level, "game_tables", GAME_TABLES)',
        'variants.loaded_probs = {'
    ]) {
        assert.ok(levelData.includes(line), line);
    }
    // Each table's key is the game table's name in snake_case
    for (const [key, table] of [
        ['conflict_directors', 'ConflictDirectors'],
        ['horde_compositions', 'HordeCompositions'],
        ['patrol_formations', 'PatrolFormationSettings'],
        ['area_damage_templates', 'AreaDamageTemplates.templates'],
        ['explosion_templates', 'ExplosionTemplates'],
        ['buff_templates', 'BuffTemplates'],
        ['group_buff_templates', 'GroupBuffTemplates']
    ]) {
        assert.ok(levelData.includes(`\t{ "${key}", "${table}" },\n`), table);
    }
    // A director's parts aren't tables of their own: the game never looks them up by name. The director's own horde
    // and pack spawning settings are set up with it.
    for (const key of ['horde_settings', 'pack_spawning_settings', 'pack_distributions', 'pacing_settings']) {
        assert.ok(!levelData.includes(`\t{ "${key}", `), key);
    }
    assert.ok(levelData.includes('roaming_set.breed_packs_override_loaded_dice = {'));
    // A level's explosion template gets its name, as the game's do
    assert.ok(
        levelData.includes(
            'if table_name == "ExplosionTemplates" then\n\t\t-- As explosion_templates.lua names the game\'s\n\t\tsetting.name = name'
        )
    );
    // A level's area damage template can use the game's
    assert.ok(levelData.includes('require("scripts/unit_extensions/weapons/area_damage/area_damage_templates")'));
    // The level's missions go in Missions, its mission templates in MissionTemplates, and its dialogue.lua in
    // DialogueSettings by the level's name
    for (const line of [
        'local missions_file = "levels/" .. level.mod .. "/" .. level.name .. "/missions"',
        'mission.name = name',
        'Missions[name] = mission',
        'MissionTemplates[name] = template',
        'DialogueSettings.level_specific_load_files[level.name] = dialogue.files',
        'DialogueSettings.blocked_auto_load_files[level.name] = dialogue.block_auto_load_files or nil'
    ]) {
        assert.ok(levelData.includes(line), line);
    }
    assert.doesNotMatch(levelData, /LevelSettings|BreedPacks|contained_breeds/);
    // The last file at boot calls each level's settings_loaded, after the conflict entries
    assert.ok(levelData.indexOf('toolcenter.settings_loaded()') > levelData.indexOf('game_table[name] = setting'));
    assert.match(
        read(content, 'scripts/settings/dlc_settings.lua'),
        /\nDLCSettings\.vmb = \{\n\tpackage_name = "resource_packages\/dlcs\/vmb",[\s\S]*\tconflict_settings_files = \{\n\t\t"scripts\/settings\/dlcs\/vmb\/vmb_level_data",\n\t\},/
    );

    assert.match(
        read(content, 'resource_packages/boot_assets.package'),
        /package = \[\n\t"resource_packages\/dlcs\/mod_tools"\n\t"resource_packages\/dlcs\/bogenhafen"\n\t"resource_packages\/dlcs\/vmb"\n\]\n\nunit = \[/
    );
    assert.deepEqual([read(content, MOD_TOOLS_PACKAGE), read(content, LEVEL_SETTINGS)], stock);
});

test('add level and generate add editor_requires.lua to the Content, but keep one that is already there', () => {
    addLevel();
    assert.match(read(content, 'editor_requires.lua'), /\nrequire "scripts\/helpers\/dlc_utils"\n/);

    fs.unlinkSync(content + '/editor_requires.lua');
    levelAdder.generateLevels(MOD, true);
    assert.ok(exists(content, 'editor_requires.lua'));

    writeFiles(content, { 'editor_requires.lua': '-- mine\n' });
    addLevel('other_level');
    levelAdder.generateLevels(MOD, true);
    assert.equal(read(content, 'editor_requires.lua'), '-- mine\n');
});

test('adding a level again changes nothing', () => {
    addLevel();
    const files = () => [
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, VMB_LEVELS),
        read(content, VMB_PACKAGE),
        read(content, 'scripts/settings/dlc_settings.lua')
    ];
    const before = files();

    const done = addLevel();

    assert.deepEqual(done, [`Kept the level that is already in "${modDir}/${LEVEL_DIR}/world.level"`]);
    assert.deepEqual(files(), before);
});

test("a level's files that are already there are kept", () => {
    writeFiles(modDir, { [`${LEVEL_DIR}/missions.lua`]: 'return { mine = {} }\n' });
    addLevel();

    assert.equal(read(modDir, `${LEVEL_DIR}/missions.lua`), 'return { mine = {} }\n');
});

test('a name a level of the game already has is refused', () => {
    writeFiles(content, { 'scripts/settings/level_settings.lua': 'LevelSettings.military = {}\n' });

    assert.throws(() => addLevel('military'), /The game already has a level named "military"/);
    assert.ok(!exists(modDir, 'config.json'));
});

test("a DLC level's name is refused, wherever the DLC defines it", () => {
    const dlcSettings = read(content, 'scripts/settings/dlc_settings.lua');
    writeFiles(content, {
        'scripts/settings/dlc_settings.lua': dlcSettings.replace(
            /\}\n$/,
            '\tcarousel = {\n\t\tlevel_settings = "levels/dlcs/carousel/level_settings_carousel",\n\t},\n' +
                '\tbogenhafen = {\n\t\tadditional_settings = {\n' +
                '\t\t\tlevel = "scripts/settings/dlcs/bogenhafen/bogenhafen_level_settings",\n\t\t},\n\t},\n}\n'
        ),
        'levels/dlcs/carousel/level_settings_carousel.lua': 'LevelSettings.carousel_hub = {\n}\n',
        'scripts/settings/dlcs/bogenhafen/bogenhafen_level_settings.lua':
            'local settings = DLCSettings.bogenhafen\n\n' +
            'settings.level_settings = "levels/dlcs/bogenhafen/level_settings_bogenhafen"\n',
        'levels/dlcs/bogenhafen/level_settings_bogenhafen.lua': 'LevelSettings.dlc_bogenhafen_slum = {\n}\n'
    });

    assert.throws(() => addLevel('carousel_hub'), /The game already has a level named "carousel_hub"/);
    assert.throws(() => addLevel('dlc_bogenhafen_slum'), /The game already has a level named "dlc_bogenhafen_slum"/);
});

test("a level can't take the name of the game's terror events that no level key names", () => {
    assert.throws(() => addLevel('generic'), /The game already has terror events named "generic"/);
    assert.throws(() => addLevel('dlc_morris_arena_cave'), /The game already has terror events named/);
});

test('a level name only compared with == somewhere is free', () => {
    writeFiles(content, { 'scripts/settings/level_settings.lua': 'if LevelSettings.my_level == nil then end\n' });

    addLevel();
});

test("generate lists the tome in the Content's level package once there is one, and not in the mod's package", () => {
    addLevel();
    assert.doesNotMatch(read(content, `resource_packages/levels/${MOD}/${LEVEL}.package`), /tome = /);

    writeFiles(modDir, { [`${LEVEL_DIR}/world.tome`]: 'tome' });
    levelAdder.generateLevels(MOD, true);

    assert.match(read(content, `resource_packages/levels/${MOD}/${LEVEL}.package`), /tome = \[/);
    assert.doesNotMatch(read(modDir, `resource_packages/${MOD}/${MOD}.package`), /tome = /);
});

test("generate rewrites a level's Content files that differ from vmb's, and leaves the same ones alone", () => {
    addLevel();
    const terrorEvents = `scripts/settings/terror_events/terror_events_${LEVEL}.lua`;
    const levelPackage = `resource_packages/levels/${MOD}/${LEVEL}.package`;
    const written = read(content, terrorEvents);
    writeFiles(content, { [terrorEvents]: 'old' });

    const { done } = levelAdder.generateLevels(MOD, true);

    assert.equal(read(content, terrorEvents), written);
    assert.ok(done.some(line => line.includes(terrorEvents)));
    assert.ok(!done.some(line => line.includes(levelPackage)));
});

test("generate replaces vmb's entry in dlc_settings.lua when it differs, and keeps the rest of the file", () => {
    addLevel();
    const file = 'scripts/settings/dlc_settings.lua';
    const written = read(content, file);
    const changed = written.replace(
        /(-- Added by vmb\.[^\n]*\n)DLCSettings\.vmb = \{[\s\S]*?\n\}/,
        '$1DLCSettings.vmb = {\n}'
    );
    writeFiles(content, { [file]: changed + '\nDLCSettings.after = {}\n' });

    levelAdder.generateLevels(MOD, true);

    assert.equal(read(content, file), written + '\nDLCSettings.after = {}\n');
});

test('without the Content, generate only writes levels.lua', () => {
    modConfig.write(MOD, { levels: { [LEVEL]: {} } });

    const { done } = levelAdder.generateLevels(MOD, false);

    assert.ok(exists(modDir, `scripts/mods/${MOD}/levels.lua`));
    assert.ok(!exists(content, `levels/${MOD}`));
    assert.equal(done.length, 1);
});

test('generate makes again what the Content lost, apart from the links', () => {
    addLevel();
    fs.unlinkSync(content + `/scripts/settings/terror_events/terror_events_${LEVEL}.lua`);
    fs.rmdirSync(content + `/levels/${MOD}`);

    const { done } = levelAdder.generateLevels(MOD, true);

    assert.ok(exists(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`));
    assert.ok(!exists(content, `levels/${MOD}`));
    assert.equal(done.length, 1);
});

test("generate links the mod's own sound banks too", () => {
    writeFiles(modDir, { [`wwise/${MOD}/bank.bnk`]: 'bank' });
    fs.mkdirSync(content + '/wwise');
    addLevel();

    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
    assert.ok(exists(content, `wwise/${MOD}/bank.bnk`));
});

test('a real folder where a link goes is an error', () => {
    fs.mkdirSync(content + `/levels/${MOD}`);

    assert.throws(() => addLevel(), /is a folder, not a link/);
});

test("remove level undoes add level, but keeps the level's folder", () => {
    const files = () => [
        read(modDir, `resource_packages/${MOD}/${MOD}.package`),
        read(modDir, `scripts/mods/${MOD}/${MOD}_localization.lua`),
        read(content, VMB_LEVELS),
        read(content, VMB_PACKAGE)
    ];
    addLevel('other_level');
    const withOther = files();
    addLevel();

    levelAdder.removeLevel(MOD, LEVEL);

    assert.deepEqual(files(), withOther);
    assert.deepEqual(modConfig.read(MOD).levels, { other_level: {} });
    assert.doesNotMatch(read(modDir, `scripts/mods/${MOD}/levels.lua`), /my_level/);
    assert.ok(!exists(content, `resource_packages/levels/${MOD}/${LEVEL}.package`));
    assert.ok(!exists(content, `scripts/settings/terror_events/terror_events_${LEVEL}.lua`));
    assert.match(read(content, VMB_LEVELS), /"other_level"/);
    assert.ok(exists(modDir, `${LEVEL_DIR}/world.level`));
    assert.ok(exists(modDir, `${LOADING_SCREEN}.material`));
});

test('remove level says the level stays in levels.package while its folder is there and other levels are left', () => {
    const STAYS = 'The level stays in levels.package until you delete its folder.';

    addLevel('other_level');
    addLevel();
    assert.ok(levelAdder.removeLevel(MOD, LEVEL).includes(STAYS));

    // With no levels left, generate deletes levels.package
    assert.ok(!levelAdder.removeLevel(MOD, 'other_level').includes(STAYS));
});

test('remove level only names the kept files that are there', () => {
    addLevel();
    const kept = done => done.filter(line => line.startsWith('Kept'));

    assert.deepEqual(kept(levelAdder.removeLevel(MOD, LEVEL)), [
        `Kept the level's folder "${modDir}/${LEVEL_DIR}" and the level's loading screen material ` +
            `"${modDir}/${LOADING_SCREEN}.material". Delete them if you don't need them.`
    ]);

    addLevel();
    fs.rmSync(`${modDir}/${LOADING_SCREEN}.material`);
    assert.deepEqual(kept(levelAdder.removeLevel(MOD, LEVEL)), [
        `Kept the level's folder "${modDir}/${LEVEL_DIR}". Delete it if you don't need it.`
    ]);

    addLevel();
    fs.rmSync(`${modDir}/${LOADING_SCREEN}.material`);
    fs.rmSync(`${modDir}/${LEVEL_DIR}`, { recursive: true });
    assert.deepEqual(kept(levelAdder.removeLevel(MOD, LEVEL)), []);
});

test("removing a level the mod doesn't have is an error", () => {
    assert.throws(() => levelAdder.removeLevel(MOD, LEVEL), /test_mod has no level "my_level" in its config\.json/);
});

test('a level named after a Lua keyword gets a quoted key in levels.lua', () => {
    addLevel('end');

    assert.match(read(modDir, `scripts/mods/${MOD}/levels.lua`), /\t\["end"\] = mod\.levels:add\("end", /);
});

test('relinkLevels makes the links again, so Toolcenter notices changes', () => {
    addLevel();
    const linkId = () => fs.lstatSync(`${content}/levels/${MOD}`, { bigint: true }).ino;
    const before = linkId();

    assert.deepEqual(levelAdder.relinkLevels(MOD), { hasLevels: true, done: [`Linked ${MOD}`] });
    assert.notEqual(linkId(), before);
    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
});

test('relinkLevels deletes the links of a mod without levels', () => {
    writeFiles(modDir, { [`wwise/${MOD}/beeps.bnk`]: '' });
    fs.mkdirSync(`${content}/wwise`);
    addLevel();
    assert.ok(exists(content, `wwise/${MOD}`));

    modConfig.write(MOD, { levels: {} });
    assert.deepEqual(levelAdder.relinkLevels(MOD), {
        hasLevels: false,
        done: [`Deleted the link "${content}/levels/${MOD}"`, `Deleted the link "${content}/wwise/${MOD}"`]
    });
    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.ok(!fs.existsSync(`${content}/wwise/${MOD}`));
    assert.ok(exists(modDir, `levels/${MOD}/${LEVEL}/world.level`));

    assert.deepEqual(levelAdder.relinkLevels(MOD), { hasLevels: false, done: [] });
});

test('relinkLevels keeps the sound bank link of a mod with banks and no levels', () => {
    writeFiles(modDir, { [`wwise/${MOD}/beeps.bnk`]: '' });
    fs.mkdirSync(`${content}/wwise`);
    addLevel();

    modConfig.write(MOD, { levels: {}, soundbanks: { beeps: { file: 'beeps.bnk' } } });
    levelAdder.relinkLevels(MOD);

    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.equal(linkTarget(`wwise/${MOD}`), `${modDir}/wwise/${MOD}`.toLowerCase());
});

test('removing the last level deletes the link and the empty folder of level packages', () => {
    addLevel();

    const done = levelAdder.removeLevel(MOD, LEVEL);

    assert.ok(done.includes(`Deleted the link "${content}/levels/${MOD}"`));
    assert.ok(!fs.existsSync(`${content}/levels/${MOD}`));
    assert.ok(!fs.existsSync(`${content}/resource_packages/levels/${MOD}`));
});

test("removeBrokenLinks deletes vmb's links to mods that are gone from the mods folder", () => {
    addLevel();
    fs.mkdirSync(`${dir}/mods/gone/levels/gone`, { recursive: true });
    fs.symlinkSync(`${dir}/mods/gone/levels/gone`, `${content}/levels/gone`, 'junction');
    fs.rmSync(`${dir}/mods/gone`, { recursive: true });

    const done = [];
    levelAdder.removeBrokenLinks(done);

    assert.deepEqual(done, [
        `Deleted the link "${content}/levels/gone" to "${dir}/mods/gone/levels/gone", which is gone`
    ]);
    assert.ok(!isLinkThere(`${content}/levels/gone`));
    assert.equal(linkTarget(`levels/${MOD}`), `${modDir}/levels/${MOD}`.toLowerCase());
});

test('removeBrokenLinks leaves links to anywhere else alone, even when their folder is gone', () => {
    // A link from another tool, and a link to a mod in another mods folder
    fs.mkdirSync(`${dir}/elsewhere/stuff`, { recursive: true });
    fs.mkdirSync(`${dir}/other_mods/other/levels/other`, { recursive: true });
    fs.symlinkSync(`${dir}/elsewhere/stuff`, `${content}/levels/stuff`, 'junction');
    fs.symlinkSync(`${dir}/other_mods/other/levels/other`, `${content}/levels/other`, 'junction');
    fs.rmSync(`${dir}/elsewhere`, { recursive: true });
    fs.rmSync(`${dir}/other_mods`, { recursive: true });

    const done = [];
    levelAdder.removeBrokenLinks(done);

    assert.deepEqual(done, []);
    assert.ok(isLinkThere(`${content}/levels/stuff`));
    assert.ok(isLinkThere(`${content}/levels/other`));
});

test('missingSetup is empty after add level, and names what link and generate would add back', () => {
    addLevel();
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), []);

    fs.rmdirSync(`${content}/levels/${MOD}`);
    fs.unlinkSync(`${content}/resource_packages/levels/${MOD}/${LEVEL}.package`);
    fs.unlinkSync(`${content}/editor_requires.lua`);

    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'editor_requires.lua'
    ]);

    levelAdder.relinkLevels(MOD);
    levelAdder.generateLevels(MOD, true);
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), []);
});

test('missingSetup names everything for a level that was never added', () => {
    assert.deepEqual(levelAdder.missingSetup(MOD, LEVEL), [
        `link to levels/${MOD}`,
        'level package',
        'terror events file',
        'entry in vmb_levels.lua',
        'DLCSettings.vmb entry',
        'entry in boot_assets.package',
        'editor_requires.lua'
    ]);
});

test("relinkLevels makes no link to a levels folder that isn't there, and deletes the old one", () => {
    addLevel();
    fs.rmSync(`${modDir}/levels`, { recursive: true });

    assert.deepEqual(levelAdder.relinkLevels(MOD), {
        hasLevels: true,
        done: [
            `Deleted the link "${content}/levels/${MOD}"`,
            `Left out the link to "${modDir}/levels/${MOD}": the folder isn't there`
        ]
    });
    assert.throws(() => fs.lstatSync(`${content}/levels/${MOD}`), { code: 'ENOENT' });
});

test('relinkLevels links the Content to the mod again after the mod moves', () => {
    addLevel();
    const movedDir = dir + '/moved/' + MOD;
    fs.mkdirSync(dir + '/moved');
    fs.renameSync(modDir, movedDir);
    config.set('modsDir', dir + '/moved');

    levelAdder.relinkLevels(MOD);

    assert.equal(linkTarget(`levels/${MOD}`), `${movedDir}/levels/${MOD}`.toLowerCase());
});

test("relinkLevels won't replace a link to another folder that exists", () => {
    addLevel();
    const otherDir = dir + '/other/' + MOD;
    fs.mkdirSync(`${otherDir}/levels/${MOD}`, { recursive: true });
    config.set('modsDir', dir + '/other');
    modConfig.write(MOD, { levels: { [LEVEL]: {} } });

    assert.throws(() => levelAdder.relinkLevels(MOD), /already exists and links to/);
});

test('remove level can be retried after it fails in the Content', () => {
    addLevel();

    // A folder where vmb.package goes makes writing it fail
    fs.unlinkSync(`${content}/${VMB_PACKAGE}`);
    fs.mkdirSync(`${content}/${VMB_PACKAGE}`);

    assert.throws(() => levelAdder.removeLevel(MOD, LEVEL));
    assert.ok(modConfig.read(MOD).levels[LEVEL]);

    fs.rmdirSync(`${content}/${VMB_PACKAGE}`);
    levelAdder.removeLevel(MOD, LEVEL);

    assert.ok(!modConfig.read(MOD).levels[LEVEL]);
    assert.doesNotMatch(read(content, VMB_LEVELS), /my_level/);
});

test("the mod's levels are loaded under its get_mod line, so the code below can use them, and only once", () => {
    writeFiles(modDir, {
        [`scripts/mods/${MOD}/${MOD}.lua`]:
            'local mod = get_mod("test_mod")\r\n\r\nmod:command("go", "", function() end)\r\n'
    });
    addLevel();
    addLevel('second_level');

    const script = read(modDir, `scripts/mods/${MOD}/${MOD}.lua`);
    assert.ok(script.indexOf('local levels = mod:dofile') < script.indexOf('mod:command'));
    assert.equal(script.split('local levels = mod:dofile').length, 2);
    assert.ok(!/[^\r]\n/.test(script), 'the script keeps its line endings');
});

test('a script without a get_mod line for the mod is left as it is, and the modder is told what to add', () => {
    writeFiles(modDir, { [`scripts/mods/${MOD}/${MOD}.lua`]: 'local mod = get_mod("other_mod")\n' });

    const message = addLevel().find(line => line.startsWith("Couldn't add the levels"));
    assert.match(message, /Add these lines under the line that gets the mod yourself:\n\n-- Adds the mod's levels\n/);
    assert.equal(read(modDir, `scripts/mods/${MOD}/${MOD}.lua`), 'local mod = get_mod("other_mod")\n');
});

test("a localization file vmb can't add to is left as it is, and the modder is told what to add", () => {
    const localization = `scripts/mods/${MOD}/${MOD}_localization.lua`;
    const text = 'local texts = {\n\tmod_description = {\n\t\ten = "Mine",\n\t},\n}\n\nreturn texts\n';
    writeFiles(modDir, { [localization]: text });

    const message = addLevel().find(line => line.startsWith("Couldn't add the level's texts"));
    assert.match(message, /Add them yourself:\n\tlevel_my_level = \{\n\t\ten = "My Level",/);
    assert.equal(read(modDir, localization), text);
});

test('a commented out text is added again', () => {
    const localization = `scripts/mods/${MOD}/${MOD}_localization.lua`;
    writeFiles(modDir, { [localization]: 'return {\n\t-- level_my_level = { en = "Old" },\n}\n' });

    addLevel();
    assert.match(read(modDir, localization), /\n\tlevel_my_level = \{\n\t\ten = "My Level",/);
});

test("remove level tells the modder to remove the texts it can't cut out", () => {
    const localization = `scripts/mods/${MOD}/${MOD}_localization.lua`;
    addLevel();
    const text = read(modDir, localization).replace('en = "My Level",', 'en = "My Level",\n\t\tother = { "x" },');
    writeFiles(modDir, { [localization]: text });

    const done = levelAdder.removeLevel(MOD, LEVEL);
    assert.ok(done.includes(`Removed the texts level_my_level_description from "${modDir}/${localization}"`));
    assert.ok(
        done.includes(
            `Couldn't remove the texts level_my_level from "${modDir}/${localization}". Remove them yourself.`
        )
    );
    assert.match(read(modDir, localization), /level_my_level = \{/);
});

test("add level and generate don't make a toolcenter.lua, and keep the modder's", () => {
    addLevel();
    levelAdder.generateLevels(MOD, true);
    assert.ok(!exists(modDir, `${LEVEL_DIR}/toolcenter.lua`));

    writeFiles(modDir, { [`${LEVEL_DIR}/toolcenter.lua`]: 'return {}\n' });
    levelAdder.generateLevels(MOD, true);
    assert.equal(read(modDir, `${LEVEL_DIR}/toolcenter.lua`), 'return {}\n');
});

test("generate writes vmb_levels.lua once for all the mod's levels", () => {
    addLevel('other_level');
    addLevel();
    const settings = modConfig.read(MOD);
    settings.dependencies.packages = ['resource_packages/x'];
    modConfig.write(MOD, settings);

    const { done } = levelAdder.generateLevels(MOD, true);

    assert.equal(done.filter(line => line.includes('vmb_levels.lua')).length, 1);
    assert.equal(read(content, VMB_LEVELS).match(/packages = \{ "resource_packages\/x" \}/g).length, 2);
});

const isInContent = levelName =>
    read(content, VMB_LEVELS).includes(`name = "${levelName}"`) ||
    exists(content, `resource_packages/levels/${MOD}/${levelName}.package`) ||
    exists(content, `scripts/settings/terror_events/terror_events_${levelName}.lua`) ||
    read(content, VMB_PACKAGE).includes(`levels/${MOD}/${levelName}`);

test('generate removes a level that config.json no longer lists from the Content', () => {
    addLevel('other_level');
    addLevel();
    const settings = modConfig.read(MOD);
    delete settings.levels.other_level;
    modConfig.write(MOD, settings);

    const { done } = levelAdder.generateLevels(MOD, true);

    assert.ok(!isInContent('other_level'));
    assert.ok(isInContent(LEVEL));
    assert.ok(
        done.includes(`Removed ${MOD}'s level "other_level" from the Content, since config.json doesn't list it`)
    );
});

test("generate removes the levels of a mod whose folder was deleted, and frees the level's name", () => {
    addLevel();
    fs.rmSync(modDir, { recursive: true });
    makeMod(`${dir}/mods/other_mod`, 'other_mod');

    const { done } = levelAdder.generateLevels('other_mod', true);

    assert.ok(!isInContent(LEVEL));
    assert.ok(!exists(content, `resource_packages/levels/${MOD}`));
    assert.ok(done.includes(`Removed ${MOD}'s level "${LEVEL}" from the Content, since the mod's folder is gone`));
    assert.doesNotThrow(() => levelAdder.addLevel('other_mod', LEVEL));
});

test('the levels of another mods folder are kept, even when that folder is gone', () => {
    addLevel();
    fs.rmSync(modDir, { recursive: true });
    config.set('modsDir', `${dir}/other_mods`);

    const done = [];
    contentSetup.removeGoneLevels(done);

    assert.deepEqual(done, []);
    assert.ok(isInContent(LEVEL));
});
