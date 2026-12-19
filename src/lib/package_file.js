// Editing the lists in .package files, like lua = [ ... ]

import fs from 'node:fs';

import * as sjson from './sjson.js';
import { newlineOf } from './str.js';

// Adds an entry to a list, creating the list if needed. Returns false if the entry was already there.
export function addToList(packageFile, listName, entry) {
    const text = fs.readFileSync(packageFile, 'utf8');
    const newline = newlineOf(text);
    const match = new RegExp(`(^|\\n)${listName}\\s*=\\s*\\[[^\\]]*`).exec(text);
    let lists;

    try {
        lists = sjson.parse(text);
    } catch (error) {
        throw new Error(`Can't read "${packageFile}": ${error.message}`, { cause: error });
    }

    if (Array.isArray(lists[listName]) && lists[listName].includes(entry)) {
        return false;
    }

    if (!match) {
        const before = text.trimEnd();
        const gap = before ? newline + newline : '';
        fs.writeFileSync(packageFile, `${before}${gap}${listName} = [${newline}\t"${entry}"${newline}]${newline}`);
        return true;
    }

    const end = match.index + match[0].length;
    const before = text.slice(0, end).trimEnd();

    fs.writeFileSync(packageFile, `${before}${newline}\t"${entry}"${newline}${text.slice(end)}`);
    return true;
}

// Removes the first occurrence of an entry. Returns false if it wasn't there.
export function removeFromList(packageFile, entry) {
    const text = fs.readFileSync(packageFile, 'utf8');
    const line = new RegExp(`^[ \\t]*"${RegExp.escape(entry)}"[ \\t]*,?[ \\t]*\\r?\\n`, 'm');

    if (!line.test(text)) {
        return false;
    }

    fs.writeFileSync(packageFile, text.replace(line, ''));
    return true;
}
