import fs from 'node:fs';
import nodePath from 'node:path';
import util from 'node:util';

// The wiki pages. Packed into vmb.exe and published by .github/workflows/wiki.yml.
const DOCS_DIR = nodePath.join(import.meta.dirname, '../../docs');

const COMMAND_PREFIX = 'command-';

// The wiki's front page. vmb help prints the usage instead.
const HOME_PAGE = 'Home.md';

// The widest a line of a printed page gets
const MAX_WIDTH = 100;

// Stands for a space that a line can't break at, until the page is printed
const KEPT_SPACE = ' ';

function _pageNames() {
    return fs.readdirSync(DOCS_DIR).filter(name => name.endsWith('.md') && name !== HOME_PAGE);
}

// Page name -> help topic: Command-Build.md -> build, Mod-Templates.md -> mod-templates
function _topicOf(pageName) {
    const topic = pageName.slice(0, -'.md'.length).toLowerCase();
    return topic.startsWith(COMMAND_PREFIX) ? topic.slice(COMMAND_PREFIX.length) : topic;
}

export function topics() {
    return _pageNames().map(_topicOf);
}

// Returns the page's Markdown, or null if there's no page for the topic
export function readPage(topic) {
    const pageName = _pageNames().find(name => _topicOf(name) === topic.toLowerCase());
    return pageName ? fs.readFileSync(nodePath.join(DOCS_DIR, pageName), 'utf8') : null;
}

// Turns the Markdown into text for the terminal. Headings and bold text are bold, code is cyan and links are
// underlined. Links to other pages say which vmb help shows them. The text is plain when the output isn't a terminal
// or NO_COLOR is set.
//
// Text is wrapped at MAX_WIDTH, or at the terminal's width if it's narrower. Lines break between words, and a list
// item's next lines are indented under its text. Code lines are never wrapped.
export function toText(markdown) {
    const width = Math.min(process.stdout.columns || MAX_WIDTH, MAX_WIDTH);
    const lines = [];
    let inCodeBlock = false;

    for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
        if (line.trimStart().startsWith('```')) {
            inCodeBlock = !inCodeBlock;
        } else {
            lines.push(_lineText(line.trimEnd(), inCodeBlock, width));
        }
    }

    return lines.join('\n').replaceAll(KEPT_SPACE, ' ').trim();
}

function _lineText(line, inCodeBlock, width) {
    if (line === '') {
        return line;
    }

    // Code is in a ``` block or indented by four spaces
    if (inCodeBlock || line.startsWith('    ')) {
        return util.styleText('cyan', line);
    }

    const heading = /^#+\s*(.*)$/.exec(line);

    if (heading) {
        return util.styleText('bold', _inlineText(heading[1].toUpperCase(), width));
    }

    // A list item's marker, such as "- " or "1. ", with the spaces before it
    const [, marker, text] = /^(\s*(?:[-*]|\d+\.)\s+)?(.*)$/.exec(line);
    const indent = ' '.repeat(marker?.length ?? 0);
    const wrapped = [];
    let current = '';

    for (const word of _inlineText(text, width - indent.length).split(' ')) {
        if (current !== '' && _visibleLength(`${indent}${current} ${word}`) > width) {
            wrapped.push(current);
            current = word;
        } else {
            current = current === '' ? word : `${current} ${word}`;
        }
    }

    wrapped.push(current);

    return (marker ?? '') + wrapped.join('\n' + indent);
}

// Styles the links, code and bold text in a line. Code that fits in the width keeps its spaces, so it isn't split
// between lines.
function _inlineText(text, width) {
    const keepTogether = code => (code.length <= width ? code.replaceAll(' ', KEPT_SPACE) : code);

    return text
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, linkText, target) => _linkText(linkText, target, keepTogether))
        .replace(/`([^`]+)`/g, (_, code) => util.styleText('cyan', keepTogether(code)))
        .replace(/\*\*([^*]+)\*\*/g, (_, bold) => util.styleText('bold', bold));
}

function _linkText(text, target, keepTogether) {
    if (/^https?:/.test(target)) {
        return `${text} (${util.styleText('underline', target)})`;
    }

    const topic = _topicOf(`${target}.md`);
    const help = util.styleText('cyan', keepTogether(`vmb help ${topic}`));

    return text.toLowerCase() === topic ? util.styleText('underline', text) : `${text} (${help})`;
}

// The text's length on screen, without the codes that style it
function _visibleLength(text) {
    return util.stripVTControlCharacters(text).length;
}
