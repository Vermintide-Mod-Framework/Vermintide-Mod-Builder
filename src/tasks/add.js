import childProcess from 'node:child_process';

import * as print from '../print.js';

import * as path from '../lib/path.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as levelAdder from '../tools/level_adder.js';
import * as soundbank from '../tools/soundbank.js';
import * as sources from '../tools/sources.js';

// Each kind takes the plain arguments after the mod's name
const KINDS = {
    level: addLevel,
    soundbank: addSoundbank
};

// vmb add <kind> <mod_name> <arguments>
export default async function taskAdd() {
    const [kind, modName, ...args] = cl.getPlainArgs();

    let error;
    if (!kind || !modName || args.length === 0) {
        error = 'Missing arguments. Run vmb help add.';
    } else if (!KINDS[kind]) {
        error = `vmb add can't add "${kind}". Run vmb help add.`;
    } else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return { exitCode: 1, finished: true };
    }

    try {
        await KINDS[kind](modName, args);
    } catch (addError) {
        print.error(addError);
        return { exitCode: 1, finished: true };
    }

    return { exitCode: 0, finished: true };
}

// vmb add level <mod_name> <level_name>
async function addLevel(modName, args) {
    if (args.length !== 1) {
        throw new Error('vmb add level takes a mod name and a level name. Run vmb help add.');
    }

    const [levelName] = args;

    if (!/^[a-z][a-z0-9_]*$/.test(levelName)) {
        throw new Error(`Level name "${levelName}" must be lower case letters, digits and _, starting with a letter`);
    }

    await modTools.getContentDir();

    for (const line of levelAdder.addLevel(modName, levelName)) {
        console.log(line);
    }

    // The new level uses the game's skydome and environment, so it won't build without sources.txt
    const { listFile, count, changed } = await sources.resolve(modName);

    if (changed) {
        console.log(`Listed ${count} files from the game's sources in "${listFile}"`);
    }

    console.log(
        `\nIn Toolcenter, open Level Editor and then open levels/${modName}/${levelName}/world. ` +
            `To run the level from Toolcenter, add -auto-host-level ${levelName} -disable-tutorial-at-start to run parameters, then Compile and Run.\n` +
            `Run vmb watch ${modName} to build the mod and sync it with the Toolcenter.\n` +
            `To play it in game, pick it through Custom Missions on the map. ` +
            `Make sure the Custom Missions Support mod appears before your mod in the list.`
    );
}

// vmb add soundbank <mod_name> [<bank_name>] <file_path>
async function addSoundbank(modName, args) {
    if (args.length > 2) {
        throw new Error(
            'vmb add soundbank takes a mod name, a bank name if you want one, and a file. Run vmb help add.'
        );
    }

    const bankFile = path.absolutify(args.at(-1));
    const bankName = args.length === 2 ? args[0] : soundbank.nameFromFile(bankFile);

    try {
        soundbank.checkBankName(bankName);
    } catch (nameError) {
        if (args.length === 2) {
            throw nameError;
        }

        throw new Error(`${nameError.message}. Give the bank a name before the file.`, { cause: nameError });
    }

    const exporter = path.combine(await modTools.getModToolsDir(), soundbank.EXPORTER);

    await modTools.getContentDir();

    const runExporter = exporterArgs => {
        // No input: the exporter waits for a key when it finds files it didn't make
        const result = childProcess.spawnSync(exporter, exporterArgs, {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe']
        });

        if (result.error) {
            throw result.error;
        }

        return result.stdout + result.stderr;
    };

    for (const line of soundbank.addSoundbank(modName, bankName, bankFile, runExporter)) {
        console.log(line);
    }
}
