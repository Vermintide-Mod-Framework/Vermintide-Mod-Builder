import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { tasks } from '../src/tasks.js';
import * as docs from '../src/tools/docs.js';

const DOCS_DIR = new URL('../docs/', import.meta.url);

test('every command has a page', () => {
    const missing = Object.keys(tasks).filter(name => name !== 'help' && docs.readPage(name) === null);

    assert.deepEqual(missing, []);
});

test('links between pages point to pages that exist', () => {
    const pages = fs.readdirSync(DOCS_DIR);
    const broken = [];

    for (const page of pages) {
        for (const [, target] of fs.readFileSync(new URL(page, DOCS_DIR), 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
            if (!/^https?:/.test(target) && !pages.includes(`${target}.md`)) {
                broken.push(`${page} -> ${target}`);
            }
        }
    }

    assert.deepEqual(broken, []);
});

test('topics are found whatever their case, and the wiki front page is not one', () => {
    assert.ok(docs.readPage('Build').startsWith('Build all'));
    assert.ok(docs.readPage('mod-templates'));
    assert.equal(docs.readPage('nope'), null);
    assert.equal(docs.readPage('home'), null);
});

test('pages are printed without Markdown, with links to other pages as vmb help', () => {
    const markdown =
        '### Parameters\n' +
        '**`--id`** - see [build](Command-Build), [Mod Templates](Mod-Templates) and [vmb 1.8](https://example.com).\n' +
        '```sh\n' +
        '    vmb build\n' +
        '```\n';

    assert.equal(
        docs.toText(markdown),
        'PARAMETERS\n' +
            '--id - see build, Mod Templates (vmb help mod-templates) and vmb 1.8 (https://example.com).\n' +
            '    vmb build'
    );
});

test('in a terminal, headings and bold text are bold, code is cyan and links are underlined', t => {
    const bold = text => `\x1b[1m${text}\x1b[22m`;
    const cyan = text => `\x1b[36m${text}\x1b[39m`;
    const underline = text => `\x1b[4m${text}\x1b[24m`;

    process.env.FORCE_COLOR = '1';
    t.after(() => delete process.env.FORCE_COLOR);

    assert.equal(
        docs.toText(
            '### Notes\n\n' +
                '**Run** `vmb sync` after [build](Command-Build). See [Mod Templates](Mod-Templates) and [the wiki](https://example.com).\n\n' +
                '    vmb build\n'
        ),
        `${bold('NOTES')}\n\n` +
            `${bold('Run')} ${cyan('vmb sync')} after ${underline('build')}. ` +
            `See Mod Templates (${cyan('vmb help mod-templates')}) and the wiki (${underline('https://example.com')}).\n\n` +
            cyan('    vmb build')
    );
});
