import fs from 'node:fs';
import nodePath from 'node:path';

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

// Strips the Markdown for printing. Links to other pages say which vmb help shows them.
export function toText(markdown) {
    return markdown
        .replace(/\r\n/g, '\n')
        .split('\n')
        .filter(line => !line.trimStart().startsWith('```'))
        .map(line =>
            line
                .replace(/^#+\s*(.*)$/, (_, title) => title.toUpperCase())
                .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, target) => _linkText(text, target))
                .replace(/\*\*([^*]+)\*\*/g, '$1')
                .replace(/`([^`]+)`/g, '$1')
                .trimEnd()
        )
        .join('\n')
        .trim();
}

function _linkText(text, target) {
    if (/^https?:/.test(target)) {
        return `${text} (${target})`;
    }

    const topic = _topicOf(`${target}.md`);
    return text.toLowerCase() === topic ? text : `${text} (vmb help ${topic})`;
}
