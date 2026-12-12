// Reads the engine's simplified JSON, the format of .package files.
//
// The top level is a list of key = value pairs without braces. Keys can be quoted or not, and take = or :. Values are
// strings, numbers, true, false, null, lists in [] and objects in {}. Commas are optional. // and /* */ are comments.

const BARE_WORD = /[A-Za-z0-9_.+-]+/y;

// Returns the top level as an object. Throws on text it can't read, with the line.
export function parse(text) {
    let at = 0;

    const fail = message => {
        throw new Error(`${message} on line ${text.slice(0, at).split('\n').length}`);
    };

    // Whitespace, commas and comments
    const skip = () => {
        for (;;) {
            if (/[\s,]/.test(text[at] ?? '')) {
                at++;
            } else if (text.startsWith('//', at)) {
                const end = text.indexOf('\n', at);
                at = end === -1 ? text.length : end;
            } else if (text.startsWith('/*', at)) {
                const end = text.indexOf('*/', at + 2);

                if (end === -1) {
                    fail('A /* comment has no */');
                }

                at = end + 2;
            } else {
                return;
            }
        }
    };

    const string = () => {
        let value = '';
        at++;

        while (text[at] !== '"') {
            if (at >= text.length) {
                fail('A string has no closing "');
            }

            if (text[at] === '\\') {
                const escaped = text[at + 1];
                value += { n: '\n', t: '\t', r: '\r' }[escaped] ?? escaped;
                at += 2;
            } else {
                value += text[at++];
            }
        }

        at++;
        return value;
    };

    const bareWord = () => {
        BARE_WORD.lastIndex = at;
        const match = BARE_WORD.exec(text);

        if (!match) {
            fail(`Unexpected "${text[at]}"`);
        }

        at += match[0].length;
        return match[0];
    };

    const value = () => {
        skip();

        if (text[at] === '"') {
            return string();
        }

        if (text[at] === '[') {
            at++;
            const list = [];

            for (skip(); text[at] !== ']'; skip()) {
                if (at >= text.length) {
                    fail('A list has no closing ]');
                }

                list.push(value());
            }

            at++;
            return list;
        }

        if (text[at] === '{') {
            at++;
            return members('}');
        }

        const word = bareWord();
        const words = { true: true, false: false, null: null };

        if (word in words) {
            return words[word];
        }

        if (Number.isNaN(Number(word))) {
            fail(`"${word}" isn't a value`);
        }

        return Number(word);
    };

    // key = value pairs, up to end, or to the end of the text if end is null
    const members = end => {
        const object = {};

        for (skip(); end ? text[at] !== end : at < text.length; skip()) {
            if (at >= text.length) {
                fail(`An object has no closing ${end}`);
            }

            const key = text[at] === '"' ? string() : bareWord();
            skip();

            if (text[at] !== '=' && text[at] !== ':') {
                fail(`"${key}" has no = after it`);
            }

            at++;
            object[key] = value();
        }

        at++;
        return object;
    };

    return members(null);
}
