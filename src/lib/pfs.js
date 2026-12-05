// node:fs/promises plus helpers

import fs from 'node:fs';
import { access, lstat, readdir, rmdir, stat, unlink } from 'node:fs/promises';

import vinyl from 'vinyl-fs';
import rename from 'gulp-rename';

import * as path from './path.js';

export { access, appendFile, lstat, mkdir, readdir, readFile, rmdir, stat, unlink, writeFile } from 'node:fs/promises';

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
export async function accessible(file) {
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

export async function accessibleFileOrDir(file, isDir) {
    try {
        const stats = await stat(file);
        return isDir ? stats.isDirectory() : stats.isFile();
    } catch {
        return false;
    }
}

// Safely deletes file or directory
export async function deleteFile(dir, file) {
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
    const sourcePath = path.parse(sourceFile);
    const destPath = path.parse(destFile);

    if (await accessible(destFile)) {
        return;
    }

    return await new Promise((resolve, reject) => {
        vinyl
            .src(sourceFile, { base: sourcePath.dir, encoding: false })
            .pipe(
                rename(p => {
                    p.basename = destPath.name;
                    p.extname = destPath.ext;
                })
            )
            .pipe(vinyl.dest(destPath.dir, { encoding: false }))
            .on('error', reject)
            .on('end', resolve);
    });
}

export async function copyFile(sourceFile, destFile) {
    return await new Promise((resolve, reject) => {
        fs.createReadStream(sourceFile)
            .on('error', reject)
            .pipe(fs.createWriteStream(destFile))
            .on('error', reject)
            .on('close', resolve);
    });
}
