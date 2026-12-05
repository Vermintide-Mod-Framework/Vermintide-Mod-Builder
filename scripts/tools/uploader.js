const child_process = require('child_process');

const pfs = require('../lib/pfs');
const path = require('../lib/path');
const str = require('../lib/str');

const config = require('../modules/config');
const cfg = require('../modules/cfg');

// The visibility values for a mod's .cfg. The uploader sets the first three. It ignores any other value and leaves the
// item's visibility as it is on the Workshop, so keep_as_is is how to keep one it can't set, like Unlisted.
const VISIBILITIES = ['public', 'friends', 'private', 'keep_as_is'];

// Throws if visibility isn't one of VISIBILITIES
function checkVisibility(visibility, source) {

    if (!VISIBILITIES.includes(visibility)) {
        throw new Error(`Visibility "${visibility}" in ${source} must be one of: ${VISIBILITIES.join(', ')}`);
    }
}

// Uploads mod to the workshop
async function uploadMod(toolsDir, modName, changenote, skip) {

    let cfgPath = cfg.getPath(modName);

    // Checked only if the .cfg has one
    let visibility = cfg.getValue(await cfg.readFile(cfgPath), 'visibility', 'string');
    if (visibility !== null) {
        checkVisibility(visibility, `"${cfgPath}"`);
    }

    // Path to .cfg
    let uploaderParams = [
        '-c', '"' + cfgPath + '"',
        '-x'
    ];

    // Changenote
    if (changenote) {
        uploaderParams.push('-n');
        uploaderParams.push('"' + changenote + '"');
    }

    // Whether to only update info from .cfg file
    if (skip) {
        uploaderParams.push('-s');
    }

    console.log(`Running uploader with steam app id ${config.get('gameId')}`);

    return await _runUploader(toolsDir, uploaderParams);
}

async function _runUploader(toolsDir, uploaderParams) {

    // Set uploader game id
    await pfs.writeFile(path.combine(toolsDir, config.get('uploaderDir'), config.get('uploaderGameConfig')), config.get('gameId'));

    // Spawn process, by its full path: Node doesn't look for a program in the folder cwd sets
    let uploaderDir = path.combine(toolsDir, config.get('uploaderDir'));
    let ugc_tool = child_process.spawn(
        path.combine(uploaderDir, config.get('uploaderExe')),
        uploaderParams,
        {
            // Working from uploader's folder
            cwd: uploaderDir,
            windowsVerbatimArguments: true
        }
    );

    let modId = '';
    ugc_tool.stdout.on('data', data => {
        data = String(data);

        // Print uploader's output
        console.log(str.rmn(data));

        // Check if uploader has printed item id
        if (data.includes('publisher_id')) {
            try {
                modId = data.match(/publisher_id: (-?\d*)/)[1];
                
                // The tool prints the mod id as a signed integer (-731833689), interpret it as unsigned (3563133607)
                modId = modId >>> 0;
            }
            catch (err) { }
        }
        else if (data.includes('Vermintide 2 End User License Agreement')) {

            ugc_tool.stdin.write('y');
        }
    });

    ugc_tool.stderr.on('data', data => {
        console.error(str.rmn(data));
    });

    return await new Promise((resolve, reject) => {
        ugc_tool.on('error', error => reject(error));

        ugc_tool.on('close', code => {
            if (code) {

                // Print uploader error
                reject(new Error(
                    'Uploader exited with error code: ' + code +
                    (code == 3221225477 ? `\nCheck if Steam is running` : '')
                ));
            }
            else {

                // Return modId
                resolve(modId);
            }
        });
    });
}

// Returns steam workshop url for mod
function formSteamUrl(modId) {
    return 'steam://url/CommunityFilePage/' + modId;
}

function formUrl(modId) {
    return 'http://steamcommunity.com/sharedfiles/filedetails/?id=' + modId;
}

exports.checkVisibility = checkVisibility;
exports.uploadMod = uploadMod;
exports.formSteamUrl = formSteamUrl;
exports.formUrl = formUrl;
