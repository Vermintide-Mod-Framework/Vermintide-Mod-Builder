// Reads and writes libconfig text, the format of the .cfg files the Modding Tools' uploader reads with libconfig.dll.
//
// A file is a list of settings, each `name = value;`. `:` can stand for `=`, and the `;` can be a `,` or left out.
// A value is one of:
//   a string, "text", with \" \\ \n \r \t \f and \xHH escapes. Strings next to each other are joined.
//   a whole number, like 12, -3 or 0x1F, with an optional L or LL for 64 bits. Read as a BigInt, so IDs stay exact.
//   a decimal number, like 1.5, .5 or 2e3. Read as a Number.
//   true or false, in any case.
//   an array [ ... ] or a list ( ... ), read as a JS array.
//   a group { ... } of settings, read as an object.
// Comments start with #, // or /* and are skipped. @include isn't supported.

const NAME = /[A-Za-z*][-A-Za-z0-9_*]*/y;
const BOOLEAN = /(true|false)(?![-A-Za-z0-9_*])/iy;
const FLOAT = /[-+]?((\d+\.\d*|\.\d+)([eE][-+]?\d+)?|\d+[eE][-+]?\d+)(?![-A-Za-z0-9_.*])/y;
const INTEGER = /([-+])?(0[xX][0-9A-Fa-f]+|\d+)(L{0,2})(?![-A-Za-z0-9_.*])/y;
const ESCAPES = { '\\': '\\', '"': '"', n: '\n', r: '\r', t: '\t', f: '\f' };

// Returns the file's settings as an object. Throws with the line number if the text isn't valid.
export function parse(text) {
    const reader = new Reader(text);
    const settings = reader.settings(null);

    reader.skipBlank();
    if (!reader.atEnd()) {
        reader.fail('Expected a setting name');
    }

    return settings;
}

// Returns settings as libconfig text, one `name = value;` per line. Takes what parse returns: strings, BigInts for
// whole numbers, Numbers for decimal ones, booleans, arrays and objects for groups. An array of values of one simple
// type is written as an array [ ... ], any other as a list ( ... ).
export function stringify(settings, indent = '') {
    return Object.entries(settings)
        .map(([name, value]) => {
            NAME.lastIndex = 0;
            if (NAME.exec(name)?.[0] !== name) {
                throw new Error(`"${name}" can't be a setting name`);
            }

            return `${indent}${name} = ${_valueText(value, indent)};\n`;
        })
        .join('');
}

function _valueText(value, indent) {
    switch (typeof value) {
        case 'string':
            return quote(value);

        case 'boolean':
            return String(value);

        // Numbers past 32 bits need the L
        case 'bigint':
            return value >= -(2n ** 31n) && value < 2n ** 31n ? String(value) : `${value}L`;

        // Written with a . or an exponent, so it's read back as a decimal number
        case 'number': {
            if (!Number.isFinite(value)) {
                throw new Error(`${value} can't be written to libconfig`);
            }

            const text = String(value);
            return /[.e]/.test(text) ? text : `${text}.0`;
        }
    }

    if (Array.isArray(value)) {
        if (value.length === 0) {
            return '[ ]';
        }

        const items = value.map(item => _valueText(item, indent));
        const isArray = value.every(item => typeof item !== 'object' && typeof item === typeof value[0]);
        return isArray ? `[ ${items.join(', ')} ]` : `( ${items.join(', ')} )`;
    }

    if (value && typeof value === 'object') {
        return `{\n${stringify(value, indent + '\t')}${indent}}`;
    }

    throw new Error(`${value} can't be written to libconfig`);
}

// The string in libconfig's quotes, with what needs it escaped
export function quote(value) {
    const escaped = Array.from(String(value), char => {
        const name = Object.keys(ESCAPES).find(key => ESCAPES[key] === char);
        const code = char.charCodeAt(0);

        if (name) {
            return `\\${name}`;
        }

        // Other control characters
        return code < 0x20 || code === 0x7f ? `\\x${code.toString(16).padStart(2, '0')}` : char;
    });

    return `"${escaped.join('')}"`;
}

class Reader {
    constructor(text) {
        this.text = text;
        this.index = 0;
    }

    atEnd() {
        return this.index >= this.text.length;
    }

    fail(message) {
        const line = this.text.slice(0, this.index).split('\n').length;
        throw new Error(`${message} on line ${line}`);
    }

    // Skips spaces, line breaks and comments
    skipBlank() {
        for (;;) {
            const rest = this.text.slice(this.index);
            const blank = /^(\s+|#[^\n]*|\/\/[^\n]*)/.exec(rest);

            if (blank) {
                this.index += blank[0].length;
                continue;
            }

            if (rest.startsWith('/*')) {
                const end = this.text.indexOf('*/', this.index + 2);

                if (end === -1) {
                    this.fail('Unclosed /* comment');
                }

                this.index = end + 2;
                continue;
            }

            return;
        }
    }

    // Reads the next character if it's one of chars
    take(chars) {
        this.skipBlank();
        const char = this.text[this.index];

        if (char !== undefined && chars.includes(char)) {
            this.index++;
            return char;
        }

        return null;
    }

    match(regExp) {
        regExp.lastIndex = this.index;
        const found = regExp.exec(this.text);

        if (found) {
            this.index = regExp.lastIndex;
        }

        return found;
    }

    // Settings until the closing character, or the end of the text when it's null
    settings(closing) {
        const settings = {};

        for (;;) {
            this.skipBlank();

            if (this.atEnd() || (closing && this.text[this.index] === closing)) {
                return settings;
            }

            if (this.text[this.index] === '@') {
                this.fail("@include isn't supported");
            }

            const name = this.match(NAME)?.[0];
            if (!name) {
                return settings;
            }

            if (Object.hasOwn(settings, name)) {
                this.fail(`"${name}" is set twice`);
            }

            if (!this.take('=:')) {
                this.fail(`Expected = after "${name}"`);
            }

            settings[name] = this.value();
            this.take(';,');
        }
    }

    value() {
        this.skipBlank();

        if (this.take('{')) {
            const group = this.settings('}');
            this.close('}');
            return group;
        }

        const opening = this.take('[(');
        if (opening) {
            return this.values(opening === '[' ? ']' : ')');
        }

        if (this.text[this.index] === '"') {
            return this.string();
        }

        const boolean = this.match(BOOLEAN);
        if (boolean) {
            return boolean[1].toLowerCase() === 'true';
        }

        const float = this.match(FLOAT);
        if (float) {
            return Number(float[0]);
        }

        const integer = this.match(INTEGER);
        if (integer) {
            const number = BigInt(integer[2]);
            return integer[1] === '-' ? -number : number;
        }

        this.fail('Expected a value');
    }

    // The values of an array or list, separated by commas
    values(closing) {
        const values = [];

        if (this.take(closing)) {
            return values;
        }

        for (;;) {
            values.push(this.value());

            if (this.take(closing)) {
                return values;
            }

            if (!this.take(',')) {
                this.fail(`Expected , or ${closing}`);
            }
        }
    }

    close(closing) {
        if (!this.take(closing)) {
            this.fail(`Expected ${closing}`);
        }
    }

    // One or more quoted strings in a row, joined
    string() {
        let result = '';

        while (this.take('"')) {
            const start = this.index - 1;

            for (;;) {
                const char = this.text[this.index++];

                if (char === undefined) {
                    this.index = start;
                    this.fail('Unclosed string');
                }

                if (char === '"') {
                    break;
                }

                if (char !== '\\') {
                    result += char;
                    continue;
                }

                const escape = this.text[this.index++];

                if (Object.hasOwn(ESCAPES, escape)) {
                    result += ESCAPES[escape];
                } else if (escape === 'x' && /^[0-9A-Fa-f]{2}$/.test(this.text.slice(this.index, this.index + 2))) {
                    result += String.fromCharCode(parseInt(this.text.slice(this.index, this.index + 2), 16));
                    this.index += 2;
                } else {
                    this.fail(`Unknown escape \\${escape} in a string`);
                }
            }
        }

        return result;
    }
}
