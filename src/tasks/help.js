import * as print from '../print.js';

import * as cl from '../modules/cl.js';

import * as docs from '../tools/docs.js';

import packageJson from '../../package.json' with { type: 'json' };

// vmb and vmb help print the usage, vmb help <topic> and vmb <command> --help a page
export default function taskHelp(taskName) {
    if (taskName === 'help') {
        taskName = cl.getPlainArgs()[0];
    }

    if (!taskName) {
        print.log(
            `Usage:\n` +
                `  vmb <command> [command-specific params] [-f <mods_folder>] [--cfg <path_to_item_cfg>] [--dot]\n` +
                `                                          [--rc <config_folder>] [--reset] [--use-fallback] [--cwd] [--debug]\n\n` +
                `Commands:\n` +
                '  vmb create  <mod_name> [-d <description>] [-t <title>] [-l <language>] [-v {private|public|friends|keep_as_is}]\n' +
                '                         [-c <content_folder>] [--tags "<tag1>; <tag2>;..."] [--template <template_folder>]\n\n' +
                '  vmb add     level <mod_name> <level_name>\n' +
                '  vmb add     soundbank <mod_name> <file_path>\n' +
                '  vmb add     link <mod_name> <folder>\n\n' +
                '  vmb update  soundbank <mod_name> [<bank_name>]\n\n' +
                '  vmb remove  {level|soundbank|link} <mod_name> <asset_name>\n\n' +
                '  vmb generate [<mod_name1> <mod_name2>...] [--externalize] [--no-externalize]\n\n' +
                '  vmb link    [<mod_name1> <mod_name2>...]\n\n' +
                '  vmb build   [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]\n' +
                '                                           [--no-workshop] [--source] [--core]\n\n' +
                '  vmb watch   [<mod_name1> <mod_name2>...] [--ignore-errors] [--verbose] [--clean] [--id <item_id>]\n' +
                '                                           [--no-workshop] [--source] [--core]\n' +
                '                                           [--externalize] [--no-externalize] [--no-generate] [--no-build]\n' +
                '                                           [--no-initial-generate] [--no-initial-build]\n\n' +
                '  vmb info    [<mod_name1> <mod_name2>...] [--show-cfg]\n\n' +
                '  vmb publish <mod_name> [-d <description>] [-t <title>] [-l <language>] [-v {private|public|friends|keep_as_is}]\n' +
                '                         [-c <content_folder>] [--tags "<tag1>; <tag2>;..."]\n' +
                '                         [--ignore-errors] [--verbose] [--clean] [--source]\n\n' +
                '  vmb upload  {<mod_name1> <mod_name2>... | --all}  [-n <changenote>] [--open] [--skip]\n\n' +
                '  vmb open    {<mod_name> | --id <item_id>}\n\n' +
                '  vmb config  [--<key1>=<value1> --<key2>=<value2>...]\n\n' +
                '  vmb self-update [--pre]\n\n' +
                'For more information on specific commands:\n' +
                '  vmb help <command>\n' +
                '  vmb      <command> --help\n\n' +
                `Vermintide Mod Builder v${packageJson.version}`
        );
        return 0;
    }

    const page = docs.readPage(taskName);

    if (page === null) {
        print.error(`No help for "${taskName}". Topics: ${docs.topics().join(', ')}`);
        return 1;
    }

    print.log(docs.toText(page));
    return 0;
}
