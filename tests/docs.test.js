import { test } from 'node:test';
import assert from 'node:assert/strict';

import { tasks } from '../src/tasks.js';
import * as docs from '../src/tools/docs.js';

test('every command has a page', () => {
    const missing = Object.keys(tasks).filter(name => name !== 'help' && docs.readPage(name) === null);

    assert.deepEqual(missing, []);
});

test('links between pages point to pages that exist', () => {
    const broken = [];

    for (const topic of docs.topics()) {
        for (const [, target] of docs.readPage(topic).matchAll(/\]\(([^)]+)\)/g)) {
            if (!/^https?:/.test(target) && !docs.topics().includes(target.toLowerCase().replace(/^command-/, ''))) {
                broken.push(`${topic} -> ${target}`);
            }
        }
    }

    assert.deepEqual(broken, []);
});

test('topics are found whatever their case', () => {
    assert.ok(docs.readPage('Build').startsWith('Build all'));
    assert.ok(docs.readPage('mod-templates'));
    assert.equal(docs.readPage('nope'), null);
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
