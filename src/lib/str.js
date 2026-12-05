// Removes trailing \n
export function rmn(str) {
    str = String(str);
    return str.endsWith('\n') ? str.slice(0, -1) : str;
}
