// Reads the list of resources in a bundle file, for the game's bundles and for the mod bundles the compiler writes.
//
// A bundle file starts with a 12-byte header. Then come chunks: a 4-byte size, then the data. A chunk of exactly 64 KB
// isn't compressed. Other chunks are compressed: with zstd in the game's bundles, using the game's
// compression.dictionary, and with zlib in mod bundles.
//
// Uncompressed, a bundle starts with the number of resources. The list of resources starts at byte 0x104. Each entry has
// the resource's type, name and size. Types and names are stored as 64-bit hashes.

import fs from 'node:fs';
import zlib from 'node:zlib';

const ZSTD_VERSION = 0xf0000007;
const STORED_CHUNK_SIZE = 0x10000;
const TABLE_OFFSET = 0x104;
const ENTRY_SIZE = 24;

const MULTIPLIER = 0xc6a4a7935bd1e995n;
const MASK = (1n << 64n) - 1n;
const SHIFT = 47n;

// The hash the engine uses for resource names and types, as 16 hex digits
export function nameHash(name) {
    const data = Buffer.from(name, 'utf8');
    const blocks = Math.floor(data.length / 8);
    let hash = (BigInt(data.length) * MULTIPLIER) & MASK;

    for (let i = 0; i < blocks; i++) {
        let k = (data.readBigUInt64LE(i * 8) * MULTIPLIER) & MASK;
        k ^= k >> SHIFT;
        k = (k * MULTIPLIER) & MASK;
        hash ^= k;
        hash = (hash * MULTIPLIER) & MASK;
    }

    const tail = data.subarray(blocks * 8);

    if (tail.length > 0) {
        for (let i = tail.length - 1; i >= 0; i--) {
            hash ^= BigInt(tail[i]) << BigInt(8 * i);
        }

        hash = (hash * MULTIPLIER) & MASK;
    }

    hash ^= hash >> SHIFT;
    hash = (hash * MULTIPLIER) & MASK;
    hash ^= hash >> SHIFT;

    return hash.toString(16).padStart(16, '0');
}

// Returns the resources in a bundle file as { type, name, size }, with type and name as hashes. Only reads the start of
// the file. Pass the game's compression.dictionary for the game's bundles.
export function readTable(file, dictionary = null) {
    const fd = fs.openSync(file, 'r');

    try {
        const header = Buffer.alloc(12);
        fs.readSync(fd, header, 0, 12, 0);

        const version = header.readUInt32LE(0);
        const sizeData = Buffer.alloc(4);
        let position = 12;
        let data = Buffer.alloc(0);

        while (fs.readSync(fd, sizeData, 0, 4, position) === 4) {
            const size = sizeData.readUInt32LE(0);
            position += 4;

            if (size === 0) {
                break;
            }

            const chunk = Buffer.alloc(size);
            fs.readSync(fd, chunk, 0, size, position);
            position += size;

            data = Buffer.concat([data, _decompress(chunk, version, dictionary)]);

            if (data.length >= 4 && data.length >= TABLE_OFFSET + ENTRY_SIZE * data.readUInt32LE(0)) {
                return _table(data);
            }
        }

        throw new Error(`"${file}" ends before its table of resources`);
    } finally {
        fs.closeSync(fd);
    }
}

function _decompress(chunk, version, dictionary) {
    if (chunk.length === STORED_CHUNK_SIZE) {
        return chunk;
    }

    if (version === ZSTD_VERSION) {
        return zlib.zstdDecompressSync(chunk, dictionary ? { dictionary } : {});
    }

    return zlib.inflateSync(chunk);
}

function _table(data) {
    const count = data.readUInt32LE(0);
    const resources = [];

    for (let i = 0; i < count; i++) {
        const offset = TABLE_OFFSET + ENTRY_SIZE * i;

        resources.push({
            type: data.readBigUInt64LE(offset).toString(16).padStart(16, '0'),
            name: data
                .readBigUInt64LE(offset + 8)
                .toString(16)
                .padStart(16, '0'),
            size: data.readUInt32LE(offset + 20)
        });
    }

    return resources;
}
