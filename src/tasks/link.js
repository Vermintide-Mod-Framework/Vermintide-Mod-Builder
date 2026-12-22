import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as contentSetup from '../tools/content_setup.js';
import * as modTools from '../tools/mod_tools.js';
import * as links from '../tools/links.js';

// Makes the mods' links in the Content again, and deletes the ones nothing needs. Removes the levels that are gone
// from the Content. Without mod names, links every mod that has levels, sound banks or links in its config.json.
export default async function taskLink() {
    let exitCode = 0;
    const named = cl.getPlainArgs().length > 0;

    const modNames = await modTools.getModNames();

    let mods;
    try {
        mods = await modTools.validateModNames(modNames, false);
        await modTools.getContentDir();

        const done = [];
        links.removeBrokenLinks(done);
        contentSetup.removeGoneLevels(done);
        done.forEach(line => print.log(line));
    } catch (error) {
        print.error(error);
        return 1;
    }

    if (mods.length === 0) {
        print.log(`No mods to link`);
        return exitCode;
    }

    for (const { modName } of mods) {
        try {
            const { hasLinks, done } = links.relink(modName);
            done.forEach(line => print.log(line));

            if (!hasLinks && named) {
                print.log(
                    `${modName} has nothing to link. Add a level with vmb add level ${modName} <level_name>, ` +
                        `a sound bank with vmb add soundbank ${modName} <file_path>, ` +
                        `or a folder with vmb add link ${modName} <folder>.`
                );
            }
        } catch (linkError) {
            print.error(linkError);
            exitCode = 1;
        }
    }

    return exitCode;
}
