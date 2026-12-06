// Removes trailing \n
export function rmn(str) {
    str = String(str);
    return str.endsWith('\n') ? str.slice(0, -1) : str;
}

// The line ending a text already uses, so additions match it
export function newlineOf(text) {
    return text.includes('\r\n') ? '\r\n' : '\n';
}
