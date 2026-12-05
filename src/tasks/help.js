import openUrl from '../lib/open_url.js';

import * as cl from '../modules/cl.js';

import version from '../version.js';

// The commands with a page in the wiki
const help = ['build', 'config', 'create', 'info', 'open', 'publish', 'upload', 'watch'];

const wikiLink = 'https://github.com/Vermintide-Mod-Framework/Vermintide-Mod-Builder/wiki';

export default async function taskHelp(taskName) {
    if (taskName === 'help') {
        taskName = cl.getPlainArgs()[0] || taskName;
    }

    if (!taskName) {
        console.log(
            `Usage:\n` +
                `  vmb <command> [command-specific params] [-f <mods_folder>] [--cfg <path_to_item_cfg>] [--dot]\n` +
                `                                          [--rc <config_folder>] [--reset] [--use-fallback] [--cwd] [--debug]\n\n` +
                `Commands:\n` +
                '  vmb config  [--<key1>=<value1> --<key2>=<value2>...]\n\n' +
                '  vmb create  <mod_name> [-d <description>] [-t <title>] [-l <language>] [-v {private|public|friends|keep_as_is}]\n' +
                '                         [-c <content_folder>] [--tags "<tag1>; <tag2>;..."] [--template <template_folder>]\n\n' +
                '  vmb publish <mod_name> [-d <description>] [-t <title>] [-l <language>] [-v {private|public|friends|keep_as_is}]\n' +
                '                         [-c <content_folder>] [--tags "<tag1>; <tag2>;..."]\n' +
                '                         [--ignore-errors] [--verbose] [--clean] [--source]\n\n' +
                '  vmb upload  {<mod_name1> <mod_name2>... | --all}  [-n <changenote>] [--open] [--skip]\n\n' +
                '  vmb open    {<mod_name> | --id <item_id>}\n\n' +
                '  vmb build   [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]\n' +
                '                                           [--no-workshop] [--source]\n\n' +
                '  vmb watch   [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]\n' +
                '                                           [--no-workshop] [--source]\n' +
                '                                           [--no-sync] [--no-resolve] [--no-build] [--no-refresh]\n\n' +
                '  vmb resolve [<mod_name1> <mod_name2>...]\n\n' +
                '  vmb info    [<mod_name1> <mod_name2>...] [--show-cfg]\n\n' +
                '  vmb add     level <mod_name> <level_name>\n\n' +
                '  vmb remove  level <mod_name> <level_name>\n\n' +
                '  vmb sync    <mod_name>\n\n' +
                '  vmb refresh <mod_name>\n\n' +
                'For more information on specific commands:\n' +
                '  vmb help <command>\n' +
                '  vmb      <command> --help \n\n' +
                'For information about command-agnostic parameters:\n' +
                '  vmb help\n\n' +
                `Vermintide Mod Builder v${version}`
        );
    } else if (taskName === 'help') {
        await openUrl(wikiLink);
    } else if (help.includes(taskName)) {
        await openUrl(`${wikiLink}/command-:-${taskName}`);
    } else {
        console.log(`Unknown command '${taskName}'`);
        console.log(`Try one of these: ${help.join(', ')}`);
    }

    return { exitCode: 0, finished: false };
}
