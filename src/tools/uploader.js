import childProcess from 'node:child_process';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';

// The uploader ignores values other than the first three and leaves the Workshop visibility as is. keep_as_is is
// how you keep a mod Unlisted, which the uploader can't set.
const VISIBILITIES = ['public', 'friends', 'private', 'keep_as_is'];

export function checkVisibility(visibility, source) {
    if (!VISIBILITIES.includes(visibility)) {
        throw new Error(`Visibility "${visibility}" in ${source} must be one of: ${VISIBILITIES.join(', ')}`);
    }
}

// Uploads mod to the workshop
export async function uploadMod(toolsDir, modName, changenote, skip) {
    const cfgPath = cfg.getPath(modName);

    // visibility is optional
    const visibility = cfg.getValue(await cfg.readFile(cfgPath), 'visibility', 'string');
    if (visibility !== null) {
        checkVisibility(visibility, `"${cfgPath}"`);
    }

    // Path to .cfg
    const uploaderParams = ['-c', cfgPath, '-x'];

    // Changenote
    if (changenote) {
        uploaderParams.push('-n', changenote);
    }

    // Whether to only update info from .cfg file
    if (skip) {
        uploaderParams.push('-s');
    }

    print.log(`Running uploader with steam app id ${config.get('gameId')}`);

    return await _runUploader(toolsDir, uploaderParams);
}

async function _runUploader(toolsDir, uploaderParams) {
    const uploaderDir = path.combine(toolsDir, config.get('uploaderDir'));

    // Set uploader game id
    await pfs.writeFile(path.combine(uploaderDir, config.get('uploaderGameConfig')), config.get('gameId'));

    // Needs the full path: spawn doesn't look for the exe in cwd
    const ugcTool = childProcess.spawn(path.combine(uploaderDir, config.get('uploaderExe')), uploaderParams, {
        // Working from uploader's folder
        cwd: uploaderDir
    });

    ugcTool.stdout.on('data', data => {
        data = String(data);

        // Print uploader's output
        print.log(str.rmn(data));

        if (data.includes('Vermintide 2 End User License Agreement')) {
            ugcTool.stdin.write('y');
        }
    });

    ugcTool.stderr.on('data', data => {
        print.error(str.rmn(data));
    });

    return await new Promise((resolve, reject) => {
        ugcTool.on('error', reject);

        ugcTool.on('close', code => {
            if (code) {
                // Print uploader error
                reject(
                    new Error(
                        `Uploader exited with error code: ${code}` +
                            (code === 3221225477 ? `\nCheck if Steam is running` : '')
                    )
                );
            } else {
                resolve();
            }
        });
    });
}

// Returns steam workshop url for mod
export function formSteamUrl(modId) {
    return `steam://url/CommunityFilePage/${modId}`;
}

export function formUrl(modId) {
    return `http://steamcommunity.com/sharedfiles/filedetails/?id=${modId}`;
}
