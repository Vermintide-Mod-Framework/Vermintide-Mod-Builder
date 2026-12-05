// node:fs/promises plus helpers

import { access, copyFile, lstat, mkdir, readdir, rmdir, stat, unlink } from 'node:fs/promises';

import * as path from './path.js';

export {
    access,
    copyFile,
    cp,
    lstat,
    mkdir,
    readdir,
    readFile,
    rmdir,
    stat,
    unlink,
    writeFile
} from 'node:fs/promises';

// Returns the names of the files in dir, except the ones in except
export async function getFileNames(dir, except) {
    return await _entriesOfKind(dir, except, false);
}

// Returns the names of the folders in dir, except the ones in except
export async function getDirs(dir, except) {
    return await _entriesOfKind(dir, except, true);
}

async function _entriesOfKind(dir, except, wantDirs) {
    const names = [];

    for (const name of await readdir(dir)) {
        if (except?.includes(name)) {
            continue;
        }

        const stats = await stat(path.combine(dir, name));

        if (stats.isDirectory() === wantDirs) {
            names.push(name);
        }
    }

    return names;
}

// Returns if file can be accessed
async function accessible(file) {
    try {
        await access(file);
        return true;
    } catch {
        return false;
    }
}

export async function accessibleFile(file) {
    return await accessibleFileOrDir(file, false);
}

export async function accessibleDir(file) {
    return await accessibleFileOrDir(file, true);
}

async function accessibleFileOrDir(file, isDir) {
    try {
        const stats = await stat(file);
        return isDir ? stats.isDirectory() : stats.isFile();
    } catch {
        return false;
    }
}

// Safely deletes file or directory
async function deleteFile(dir, file) {
    const filePath = path.combine(dir, file);
    const stats = await lstat(filePath);

    if (stats.isDirectory()) {
        return await deleteDirectory(filePath);
    }

    try {
        await unlink(filePath);
    } catch {
        // Ignore files we can't delete
    }
}

// Recursively and safely deletes directory
export async function deleteDirectory(dir) {
    await access(dir);
    const files = await readdir(dir);
    await Promise.all(files.map(file => deleteFile(dir, file)));
    await rmdir(dir);
}

// Copy sourceFile to destFile if it doesn't exist
export async function copyIfDoesntExist(sourceFile, destFile) {
    if (await accessible(destFile)) {
        return;
    }

    await mkdir(path.dirname(destFile), { recursive: true });
    await copyFile(sourceFile, destFile);
}
