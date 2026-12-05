import fs from 'node:fs';
import nodePath from 'node:path';

import ejs from 'ejs';

// EJS templates for generated files. They output Lua and SJSON, not HTML, so they use <%- %> (unescaped).
const TEMPLATES_DIR = nodePath.join(import.meta.dirname, '../../embedded/templates');

// Copies a file from the templates as it is, such as a picture. name: e.g. "level/level_image.png"
export function copy(name, destination) {
    fs.copyFileSync(nodePath.join(TEMPLATES_DIR, name), destination);
}

// name: e.g. "level/level.lua". Pass newline to match the line endings of the file the text goes into.
export function render(name, data = {}, newline = '\n') {
    // git may check templates out with \r\n
    const template = fs.readFileSync(nodePath.join(TEMPLATES_DIR, `${name}.ejs`), 'utf8').replace(/\r\n/g, '\n');
    const text = ejs.render(template, data);

    return newline === '\n' ? text : text.replace(/\n/g, newline);
}
