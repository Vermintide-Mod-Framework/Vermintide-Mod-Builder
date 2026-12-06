import fs from 'node:fs';
import nodePath from 'node:path';
import util from 'node:util';

// The wiki pages. Packed into vmb.exe and published by .github/workflows/wiki.yml.
const DOCS_DIR = nodePath.join(import.meta.dirname, '../../docs');

const COMMAND_PREFIX = 'command-';

// The wiki's front page. vmb help prints the usage instead.
const HOME_PAGE = 'Home.md';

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
export function toText(markdown) {
    const lines = [];
    let inCodeBlock = false;

    for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
        if (line.trimStart().startsWith('```')) {
            inCodeBlock = !inCodeBlock;
        } else {
            lines.push(_lineText(line.trimEnd(), inCodeBlock));
        }
    }

    return lines.join('\n').trim();
}

function _lineText(line, inCodeBlock) {
    if (line === '') {
        return line;
    }

    // Code is in a ``` block or indented by four spaces
    if (inCodeBlock || line.startsWith('    ')) {
        return util.styleText('cyan', line);
    }

    const heading = /^#+\s*(.*)$/.exec(line);
    const text = (heading ? heading[1].toUpperCase() : line)
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, linkText, target) => _linkText(linkText, target))
        .replace(/`([^`]+)`/g, (_, code) => util.styleText('cyan', code))
        .replace(/\*\*([^*]+)\*\*/g, (_, bold) => util.styleText('bold', bold));

    return heading ? util.styleText('bold', text) : text;
}

function _linkText(text, target) {
    if (/^https?:/.test(target)) {
        return `${text} (${util.styleText('underline', target)})`;
    }

    const topic = _topicOf(`${target}.md`);
    const help = util.styleText('cyan', `vmb help ${topic}`);

    return text.toLowerCase() === topic ? util.styleText('underline', text) : `${text} (${help})`;
}
