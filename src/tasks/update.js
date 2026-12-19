import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as modTools from '../tools/mod_tools.js';
import * as soundbank from '../tools/soundbank.js';

// Each kind takes the plain arguments after the mod's name
const KINDS = {
    soundbank: updateSoundbank
};

// Exports a mod's sound banks again from their files in config.json
export default async function taskUpdate() {
    const [kind, modName, ...args] = cl.getPlainArgs();

    let error;
    if (!kind || !modName) {
        error = 'Missing arguments. Run vmb help update.';
    } else if (!KINDS[kind]) {
        error = `vmb update can't update "${kind}". Run vmb help update.`;
    } else {
        error = await modTools.modFolderError(modName);
    }

    if (error) {
        print.error(error);
        return 1;
    }

    try {
        await KINDS[kind](modName, args);
    } catch (updateError) {
        print.error(updateError);
        return 1;
    }

    return 0;
}

async function updateSoundbank(modName, args) {
    if (args.length > 1) {
        throw new Error('vmb update soundbank takes a mod name and a bank name. Run vmb help update.');
    }

    await soundbank.exportBanks(modName, soundbank.banksToUpdate(modName, args[0]));
}
