const fs = require('fs');
const nodePath = require('path');

const ejs = require('ejs');

// The EJS templates of the files and text vmb generates, in embedded/templates, which the packaged vmb.exe includes.
// They write Lua and SJSON, not HTML, so they put values in with <%- %>, which doesn't escape them.
const TEMPLATES_DIR = nodePath.join(__dirname, '../../embedded/templates');

// Renders the template name, such as "level/level.lua", with data. Its lines end with newline, "\n" by default, so
// text added to a file can match the file's.
function render(name, data, newline) {

    // The template's own line ends don't matter: a checkout can make them \r\n
    let template = fs.readFileSync(nodePath.join(TEMPLATES_DIR, name + '.ejs'), 'utf8').replace(/\r\n/g, '\n');
    let text = ejs.render(template, data || {});

    return newline && newline !== '\n' ? text.replace(/\n/g, newline) : text;
}

module.exports = { render };
