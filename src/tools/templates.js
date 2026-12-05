import fs from 'node:fs';
import nodePath from 'node:path';

import ejs from 'ejs';

// The EJS templates of the files and text vmb generates, in embedded/templates, which the packaged vmb.exe includes.
// They write Lua and SJSON, not HTML, so they put values in with <%- %>, which doesn't escape them.
const TEMPLATES_DIR = nodePath.join(import.meta.dirname, '../../embedded/templates');

// Renders the template name, such as "level/level.lua", with data. Its lines end with newline, "\n" by default, so
// text added to a file can match the file's.
export function render(name, data = {}, newline = '\n') {

    // The template's own line ends don't matter: a checkout can make them \r\n
    const template = fs.readFileSync(nodePath.join(TEMPLATES_DIR, `${name}.ejs`), 'utf8').replace(/\r\n/g, '\n');
    const text = ejs.render(template, data);

    return newline === '\n' ? text : text.replace(/\n/g, newline);
}
