import childProcess from 'node:child_process';
import fs from 'node:fs';
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';

import * as config from '../src/modules/config.js';
import * as levelAdder from '../src/tools/level_adder.js';
import * as modConfig from '../src/tools/mod_config.js';
import * as soundbank from '../src/tools/soundbank.js';
import { makeTempDir, writeFiles, read, exists, removeTempDir, makeContent, makeMod } from './helpers.js';

const MOD = 'test_mod';
const LEVEL = 'my_level';
const WWISE = `wwise/${MOD}`;
const MOD_PACKAGE = `resource_packages/${MOD}/${MOD}.package`;
const LEVEL_PACKAGE = `resource_packages/levels/${MOD}/${LEVEL}.package`;
const WWISE_VERSION = Buffer.from('84000000', 'hex');

// The Modding Tools' folder. The exporter in it is faked.
const TOOLS = 'C:/sdk';

let dir, content, modDir, generated;

beforeEach(() => {
    dir = makeTempDir();
    content = dir + '/content';
    modDir = dir + '/mods/' + MOD;
    generated = dir + '/wwise_project/GeneratedSoundBanks/Windows';
    makeContent(content);
    makeMod(modDir, MOD);
    fs.mkdirSync(content + '/wwise');
    config.set('modsDir', dir + '/mods', 'contentDir', content);
});

afterEach(() => {
    mock.restoreAll();
    removeTempDir(dir);
});

// A bank as Wwise generates it: the .bnk and SoundbanksInfo.xml next to it
function generate(wwiseName) {
    writeFiles(generated, { [`${wwiseName}.bnk`]: 'bnk', 'SoundbanksInfo.xml': '<SoundBanksInfo/>' });
    return `${generated}/${wwiseName}.bnk`;
}

// Makes the Modding Tools' exporter write what it writes for one bank, with these streams
function fakeExporter(streams = []) {
    mock.method(childProcess, 'spawnSync', (exe, [platform, , gameDir, wwiseDir, bankList]) => {
        assert.equal(exe, `${TOOLS}/sdk/tools/wwise/wwise_exporter.exe`);
        assert.equal(platform, 'Windows');
        const wwiseName = fs.readFileSync(bankList, 'utf8').trim();
        const out = `${gameDir}/${wwiseDir}`;
        const header = Buffer.alloc(44);
        const bank = Buffer.concat([header, Buffer.from('BKHD'), Buffer.alloc(4), WWISE_VERSION, Buffer.from('rest')]);

        fs.writeFileSync(`${out}/${wwiseName}.wwise_bank`, bank);
        writeFiles(out, {
            [`${wwiseName}.wwise_bank_metadata`]: 'events = [\n\t"play_beep"\n]',
            [`${wwiseName}.wwise_dep`]:
                `\nwin32 = {\n\tbanks = [\n\t\t"${wwiseDir}/${wwiseName}"\n\t]\n\tmetadata = "${wwiseDir}/project"\n` +
                `\tstreams = [\n${streams.map(id => `\t\t"${wwiseDir}/${id}"\n`).join('')}\t]\n}`,
            'project.wwise_metadata':
                `banks = {\n\tInit = {\n\t\tevents = [\n\t\t]\n\t}\n\t${wwiseName} = {\n\t\tevents = [\n\t\t\t"play_beep"\n\t\t]\n\t}\n}\n` +
                'events = {\n\tplay_beep = {\n\t\tduration_type = null\n\t}\n}\n'
        });

        for (const id of streams) {
            writeFiles(out, { [`${id}.wwise_stream`]: `stream ${id}` });
        }

        return { stdout: 'exported', stderr: '' };
    });
}

function add(bankName, wwiseName = bankName, streams = []) {
    fakeExporter(streams);
    return soundbank.addSoundbank(TOOLS, MOD, bankName, generate(wwiseName));
}

function wwiseFiles() {
    return fs.readdirSync(`${modDir}/${WWISE}`).sort();
}

test('add soundbank writes the bank to the mod, fixed for the game', () => {
    add('beeps');

    assert.deepEqual(wwiseFiles(), [
        'beeps.wwise_bank',
        'beeps.wwise_bank_metadata',
        'beeps.wwise_dep',
        'beeps.wwise_metadata'
    ]);

    const bank = fs.readFileSync(`${modDir}/${WWISE}/beeps.wwise_bank`);
    assert.equal(bank.toString('hex', 52, 56), '28bc1192');
    assert.equal(bank.toString('latin1', 56), 'rest');

    const dep = read(modDir, `${WWISE}/beeps.wwise_dep`);
    assert.match(dep, /"wwise\/test_mod\/beeps"/);
    assert.match(dep, /metadata = "wwise\/test_mod\/beeps"/);

    assert.match(read(modDir, `${WWISE}/beeps.wwise_metadata`), /duration_type = "Unknown"/);
});

test('add soundbank lists the bank in config.json and the packages, and links it into the Content', () => {
    levelAdder.addLevel(MOD, LEVEL);
    add('beeps');

    assert.deepEqual(modConfig.read(MOD).soundbanks, {
        beeps: { file: '../../wwise_project/GeneratedSoundBanks/Windows/beeps.bnk' }
    });
    assert.match(read(content, LEVEL_PACKAGE), /wwise_dep = \[\n\t"wwise\/test_mod\/beeps"\n\]/);
    assert.ok(exists(content, `${WWISE}/beeps.wwise_bank`));

    // A mod with levels loads a new bank with the levels
    assert.deepEqual(modConfig.includeWithLevels(MOD), [`${WWISE}/beeps`]);
    assert.doesNotMatch(read(modDir, MOD_PACKAGE), /wwise_dep/);
});

test('adding a bank again leaves it where the modder put it', () => {
    levelAdder.addLevel(MOD, LEVEL);
    add('beeps');

    // The modder moves it to load when the game starts
    const settings = modConfig.read(MOD);
    settings.dependencies.include_with_levels = [];
    modConfig.write(MOD, settings);

    add('beeps');

    assert.deepEqual(modConfig.includeWithLevels(MOD), []);
});

test('add soundbank works without the Content, and only leaves out the link', () => {
    config.set('contentDir', undefined);
    add('beeps');

    assert.ok(exists(modDir, `${WWISE}/beeps.wwise_bank`));
    assert.deepEqual(Object.keys(modConfig.read(MOD).soundbanks), ['beeps']);
    assert.match(read(modDir, MOD_PACKAGE), /wwise_dep = \[\n\t"wwise\/test_mod\/beeps"\n\]/);
    assert.ok(!fs.existsSync(`${content}/${WWISE}`));
});

test('add soundbank lists the bank in the package of a mod without levels', () => {
    add('beeps');

    assert.match(read(modDir, MOD_PACKAGE), /wwise_dep = \[\n\t"wwise\/test_mod\/beeps"\n\]/);
});

test('add soundbank names the bank as asked, not after the file', () => {
    add('beeps', 'Wwise_Beeps');

    assert.deepEqual(wwiseFiles(), [
        'beeps.wwise_bank',
        'beeps.wwise_bank_metadata',
        'beeps.wwise_dep',
        'beeps.wwise_metadata'
    ]);
    assert.doesNotMatch(read(modDir, `${WWISE}/beeps.wwise_dep`), /Wwise_Beeps|project/);
    assert.match(read(modDir, `${WWISE}/beeps.wwise_metadata`), /^\tbeeps = \{/m);
});

test('adding a bank again replaces its files and deletes the streams it no longer uses', () => {
    add('beeps', 'beeps', ['111', '222']);
    fs.writeFileSync(`${modDir}/${WWISE}/beeps.wwise_metadata`, 'old');
    const done = add('beeps', 'beeps', ['222', '333']);

    assert.deepEqual(wwiseFiles(), [
        '222.wwise_stream',
        '333.wwise_stream',
        'beeps.wwise_bank',
        'beeps.wwise_bank_metadata',
        'beeps.wwise_dep',
        'beeps.wwise_metadata'
    ]);
    assert.match(read(modDir, `${WWISE}/beeps.wwise_metadata`), /duration_type = "Unknown"/);
    assert.ok(done.some(line => line.startsWith('Replaced the bank "beeps"')));
    assert.equal(read(modDir, MOD_PACKAGE).match(/wwise\/test_mod\/beeps/g).length, 1);
});

test('replacing a bank keeps the files another bank uses, and deletes metadata nothing names', () => {
    add('beeps', 'beeps', ['111']);
    add('boops', 'boops', ['111']);
    // A bank exported by hand before, with the exporter's shared metadata name
    writeFiles(modDir, {
        [`${WWISE}/old.wwise_dep`]: `win32 = {\n\tbanks = [\n\t\t"${WWISE}/old"\n\t]\n\tmetadata = "${WWISE}/project"\n}`,
        [`${WWISE}/old.wwise_bank`]: 'old',
        [`${WWISE}/project.wwise_metadata`]: 'old'
    });
    add('old', 'old', []);
    add('beeps', 'beeps', []);

    assert.ok(exists(modDir, `${WWISE}/111.wwise_stream`));
    assert.ok(!exists(modDir, `${WWISE}/project.wwise_metadata`));
    assert.ok(exists(modDir, `${WWISE}/old.wwise_metadata`));
});

test('add soundbank leaves the mod alone when the export fails', () => {
    add('beeps', 'beeps', ['111']);
    const before = wwiseFiles();

    mock.method(childProcess, 'spawnSync', () => ({ stdout: 'Bank beeps not found', stderr: '' }));
    assert.throws(
        () => soundbank.addSoundbank(TOOLS, MOD, 'beeps', generate('beeps')),
        /didn't write .*Bank beeps not found/s
    );
    assert.deepEqual(wwiseFiles(), before);
});

test('add soundbank needs the files Wwise writes next to the bank, and a valid name', () => {
    writeFiles(dir, { 'loose/beeps.bnk': 'bnk' });

    fakeExporter();
    assert.throws(() => soundbank.addSoundbank(TOOLS, MOD, 'beeps', `${dir}/loose/beeps.bnk`), /SoundbanksInfo\.xml/);
    assert.throws(() => soundbank.addSoundbank(TOOLS, MOD, 'beeps', `${dir}/loose/beeps.wav`), /isn't a \.bnk/);
    assert.throws(() => add('Beeps'), /lower case/);
    assert.ok(!exists(modDir, WWISE));
    assert.deepEqual(modConfig.read(MOD).soundbanks, {});
});

test('generate and add level list the banks from config.json in the level packages', () => {
    add('beeps');
    // A bank that isn't in config.json
    writeFiles(modDir, { [`${WWISE}/other.wwise_dep`]: '' });
    levelAdder.addLevel(MOD, LEVEL);
    assert.match(read(content, LEVEL_PACKAGE), /"wwise\/test_mod\/beeps"/);

    fs.writeFileSync(content + '/' + LEVEL_PACKAGE, read(content, LEVEL_PACKAGE).replace(/wwise_dep = \[[^\]]*\]/, ''));
    levelAdder.generateLevels(MOD, true);
    assert.match(read(content, LEVEL_PACKAGE), /"wwise\/test_mod\/beeps"/);
    assert.doesNotMatch(read(content, LEVEL_PACKAGE), /other/);
});

test('remove soundbank deletes its files and takes it out of config.json and the packages', () => {
    levelAdder.addLevel(MOD, LEVEL);
    add('beeps', 'beeps', ['111', '222']);
    add('boops', 'boops', ['222']);
    soundbank.removeSoundbank(MOD, 'beeps');

    assert.deepEqual(wwiseFiles(), [
        '222.wwise_stream',
        'boops.wwise_bank',
        'boops.wwise_bank_metadata',
        'boops.wwise_dep',
        'boops.wwise_metadata'
    ]);
    assert.doesNotMatch(read(modDir, MOD_PACKAGE), /beeps/);
    assert.doesNotMatch(read(content, LEVEL_PACKAGE), /beeps/);
    assert.match(read(content, LEVEL_PACKAGE), /boops/);
    assert.deepEqual(Object.keys(modConfig.read(MOD).soundbanks), ['boops']);
    assert.deepEqual(modConfig.includeWithLevels(MOD), [`${WWISE}/boops`]);

    assert.throws(() => soundbank.removeSoundbank(MOD, 'beeps'), /has no bank "beeps" in its config\.json/);
});

test('removing the last bank of a mod without levels deletes its link in the Content', () => {
    add('beeps');
    add('boops');

    soundbank.removeSoundbank(MOD, 'beeps');
    assert.ok(exists(content, `${WWISE}/boops.wwise_bank`));

    const done = soundbank.removeSoundbank(MOD, 'boops');
    assert.ok(done.includes(`Deleted the link "${content}/${WWISE}"`));
    assert.ok(!fs.existsSync(`${content}/${WWISE}`));
});

test("remove soundbank goes by config.json, not by the mod's files", () => {
    writeFiles(modDir, { [`${WWISE}/other.wwise_dep`]: '', [`${WWISE}/other.wwise_bank`]: 'bank' });

    assert.throws(() => soundbank.removeSoundbank(MOD, 'other'), /has no bank "other" in its config\.json/);
    assert.ok(exists(modDir, `${WWISE}/other.wwise_bank`));
});

test('add soundbank names the bank after its file', () => {
    const bnk = generate('beeps');

    assert.deepEqual(soundbank.bankFromFile(bnk), { bankName: 'beeps', bankFile: bnk });
});

test('update soundbank exports one bank or every bank again from config.json', () => {
    const bnk = generate('beeps');

    assert.throws(() => soundbank.banksToUpdate(MOD), /has no banks with a \.bnk file in its config\.json/);
    assert.throws(() => soundbank.banksToUpdate(MOD, 'beeps'), /has no bank "beeps" in its config\.json/);

    add('beeps');
    add('boops', 'beeps');
    writeFiles(modDir, { 'config.json': read(modDir, 'config.json').replace('"boops": {', '"boops": {"kept": 1,') });
    add('boops', 'beeps');
    assert.equal(modConfig.read(MOD).soundbanks.boops.kept, 1);

    assert.deepEqual(soundbank.banksToUpdate(MOD, 'boops'), [{ bankName: 'boops', bankFile: bnk }]);
    assert.deepEqual(soundbank.banksToUpdate(MOD), [
        { bankName: 'beeps', bankFile: bnk },
        { bankName: 'boops', bankFile: bnk }
    ]);

    // A bank listed by hand, without a file, isn't exported again
    writeFiles(modDir, {
        'config.json': read(modDir, 'config.json').replace('"soundbanks": {', '"soundbanks": {\n"made": {},')
    });
    assert.deepEqual(soundbank.banksToUpdate(MOD), [
        { bankName: 'beeps', bankFile: bnk },
        { bankName: 'boops', bankFile: bnk }
    ]);
    assert.throws(() => soundbank.banksToUpdate(MOD, 'made'), /"made" has no \.bnk file/);

    writeFiles(modDir, { 'config.json': '{ "soundbanks": { "made": {} } }' });
    assert.throws(() => soundbank.banksToUpdate(MOD), /has no banks with a \.bnk file/);
});

test('a bank listed without a file is in the level packages, and remove soundbank deletes it', () => {
    levelAdder.addLevel(MOD, LEVEL);
    writeFiles(modDir, {
        'config.json': read(modDir, 'config.json').replace('"soundbanks": {}', '"soundbanks": { "made": {} }'),
        [`${WWISE}/made.wwise_dep`]: `win32 = {\n\tbanks = [\n\t\t"${WWISE}/made"\n\t]\n\tmetadata = "${WWISE}/made"\n}`,
        [`${WWISE}/made.wwise_bank`]: 'bank',
        [`${WWISE}/made.wwise_metadata`]: 'events = {\n}'
    });

    levelAdder.generateLevels(MOD, true);
    assert.match(read(content, LEVEL_PACKAGE), /"wwise\/test_mod\/made"/);

    soundbank.removeSoundbank(MOD, 'made');
    assert.deepEqual(wwiseFiles(), []);
    assert.doesNotMatch(read(content, LEVEL_PACKAGE), /made/);
    assert.deepEqual(Object.keys(modConfig.read(MOD).soundbanks), []);
});
