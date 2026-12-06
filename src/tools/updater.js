import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import util from 'node:util';

import { unzipSync } from 'fflate';

import * as path from '../lib/path.js';

// Implements vmb self-update and the daily check for a new release. Both only run from vmb.exe.

export const REPOSITORY = 'Vermintide-Mod-Framework/Vermintide-Mod-Builder';
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases`;

// Files and folders that an update replaces in the vmb folder. The mods folder is not listed, so the user's mods stay.
export const REPLACED = ['vmb.exe', '.template', '.template-vmf', 'resources', 'LICENSE'];

// File in the user's home folder that stores the date of the last update check
const CHECK_FILE = '.vmb-update-check';

// How long the update check waits for GitHub, in milliseconds
const CHECK_TIME_LIMIT = 10000;

// Parses "2.0.0-alpha6" or "2.0.0-alpha.6" into { numbers: [2, 0, 0], pre: ['alpha', 6] }. Returns null if the text
// isn't a version.
export function parseVersion(version) {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.]+))?$/.exec(version);

    if (!match) {
        return null;
    }

    // Splits the pre-release tag into words and numbers, so alpha10 sorts after alpha6
    const pre = (match[4] ?? '')
        .split('.')
        .filter(part => part)
        .flatMap(part => part.match(/\d+|\D+/g).map(token => (/^\d+$/.test(token) ? Number(token) : token)));

    return { numbers: match.slice(1, 4).map(Number), pre };
}

// Returns a negative number if a is lower than b, 0 if they are equal, and a positive number if a is higher
export function compareVersions(a, b) {
    for (let i = 0; i < 3; i++) {
        if (a.numbers[i] !== b.numbers[i]) {
            return a.numbers[i] - b.numbers[i];
        }
    }

    // A version without a pre-release tag is higher, so 2.0.0 is higher than 2.0.0-alpha6
    if (a.pre.length === 0 || b.pre.length === 0) {
        return b.pre.length - a.pre.length;
    }

    for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
        const partA = a.pre[i];
        const partB = b.pre[i];

        if (partA === partB) {
            continue;
        }

        if (typeof partA === 'number' && typeof partB === 'number') {
            return partA - partB;
        }

        // Numbers sort before words, as in semver
        if (typeof partA === 'number' || typeof partB === 'number') {
            return typeof partA === 'number' ? -1 : 1;
        }

        return partA < partB ? -1 : 1;
    }

    return a.pre.length - b.pre.length;
}

// Returns the newest release that is higher than currentVersion, or null. Pre-releases count only when includePre is
// set.
export function newestRelease(releases, currentVersion, includePre) {
    const current = parseVersion(currentVersion);
    let newest = null;

    for (const release of releases) {
        if (release.draft || (release.prerelease && !includePre)) {
            continue;
        }

        const version = parseVersion(release.tag_name);

        if (!version || compareVersions(version, current) <= 0) {
            continue;
        }

        if (!newest || compareVersions(version, newest.version) > 0) {
            newest = { release, version };
        }
    }

    return newest?.release ?? null;
}

export async function fetchReleases(fetchFn = fetch, signal = undefined) {
    const response = await fetchFn(RELEASES_URL, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'vmb' },
        signal
    });

    if (!response.ok) {
        throw new Error(`GitHub answered ${response.status} for "${RELEASES_URL}"`);
    }

    return response.json();
}

// Returns the name, URL and SHA-256 of the release zip. Throws if the zip or its SHA-256 is missing.
export function releaseZip(release) {
    const name = `vmb-${release.tag_name}.zip`;
    const asset = release.assets?.find(file => file.name === name);

    if (!asset) {
        throw new Error(`Release ${release.tag_name} has no ${name}`);
    }

    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1];

    if (!sha256) {
        throw new Error(`GitHub lists no SHA-256 for ${name}, so vmb can't check the download`);
    }

    return { name, url: asset.browser_download_url, sha256 };
}

export async function download(zip, fetchFn = fetch) {
    const response = await fetchFn(zip.url, { headers: { 'User-Agent': 'vmb' } });

    if (!response.ok) {
        throw new Error(`GitHub answered ${response.status} for "${zip.url}"`);
    }

    const data = Buffer.from(await response.arrayBuffer());
    const sha256 = crypto.createHash('sha256').update(data).digest('hex');

    if (sha256 !== zip.sha256) {
        throw new Error(`${zip.name} doesn't match its SHA-256 on GitHub. Nothing was changed.`);
    }

    return data;
}

// Unpacks the zip into stagingDir and checks that it contains vmb.exe
export function extract(zipData, stagingDir) {
    let files;

    try {
        files = unzipSync(new Uint8Array(zipData));
    } catch (error) {
        throw new Error(`The release zip can't be read: ${error.message}`, { cause: error });
    }

    for (const [name, data] of Object.entries(files)) {
        const target = path.combine(stagingDir, name);

        if (!target.startsWith(`${stagingDir}/`)) {
            throw new Error(`The release zip has a file outside its folder: "${name}"`);
        }

        if (name.endsWith('/')) {
            fs.mkdirSync(target, { recursive: true });
        } else {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
        }
    }

    if (!fs.existsSync(path.combine(stagingDir, 'vmb.exe'))) {
        throw new Error('The release zip has no vmb.exe');
    }
}

export function checkWritable(exeDir) {
    const probe = path.combine(exeDir, `.vmb-write-check-${process.pid}`);

    try {
        fs.writeFileSync(probe, '');
        fs.rmSync(probe);
    } catch (error) {
        throw new Error(
            `vmb can't write in its folder "${exeDir}", so it can't update itself. ` +
                `Move vmb to a folder you can write to, or update it by hand.`,
            { cause: error }
        );
    }
}

// Moves each name in REPLACED from stagingDir into exeDir. Existing files are renamed aside first and restored if any
// step fails, so a failed update leaves vmb unchanged.
export function replace(exeDir, stagingDir) {
    const steps = [];

    try {
        for (const name of REPLACED) {
            const source = path.combine(stagingDir, name);

            if (!fs.existsSync(source)) {
                continue;
            }

            const target = path.combine(exeDir, name);
            const step = { target, aside: null, movedIn: false };
            steps.push(step);

            if (fs.existsSync(target)) {
                step.aside = _freeAsideName(target);
                fs.renameSync(target, step.aside);
            }

            fs.renameSync(source, target);
            step.movedIn = true;
        }
    } catch (error) {
        for (const { target, aside, movedIn } of steps.reverse()) {
            if (movedIn) {
                fs.rmSync(target, { recursive: true, force: true });
            }

            if (aside) {
                fs.renameSync(aside, target);
            }
        }

        throw error;
    }

    // The running vmb.exe can't be deleted now. The next start deletes it.
    for (const { aside } of steps) {
        if (aside) {
            _removeQuietly(aside);
        }
    }
}

// Deletes files that earlier updates renamed aside. Files still in use, like the exe of a running vmb watch, are left
// for a later run.
export function removeAsideFiles(exeDir) {
    let names;

    try {
        names = fs.readdirSync(exeDir);
    } catch {
        return;
    }

    for (const name of names) {
        if (REPLACED.some(replaced => new RegExp(`^${_escape(replaced)}\\.old\\d*$`).test(name))) {
            _removeQuietly(path.combine(exeDir, name));
        }
    }
}

// Updates vmb in exeDir to the newest release and reports progress through log
export async function update(exeDir, currentVersion, includePre, log, fetchFn = fetch) {
    checkWritable(exeDir);

    const releases = await fetchReleases(fetchFn);
    const release = newestRelease(releases, currentVersion, includePre);

    if (!release) {
        const preRelease = includePre ? null : newestRelease(releases, currentVersion, true);

        log(`vmb ${currentVersion} is up to date`);

        if (preRelease) {
            log(`A newer pre-release is out, ${preRelease.tag_name}. To get it, run vmb self-update --pre.`);
        }

        return null;
    }

    const zip = releaseZip(release);
    log(`Downloading vmb ${release.tag_name}`);
    const zipData = await download(zip, fetchFn);

    const stagingDir = path.fix(fs.mkdtempSync(path.combine(exeDir, '.vmb-update-')));

    try {
        extract(zipData, stagingDir);
        replace(exeDir, stagingDir);
    } finally {
        _removeQuietly(stagingDir);
    }

    log(`Updated vmb from ${currentVersion} to ${release.tag_name}`);
    log(`Changelog: ${release.html_url}`);
    return release.tag_name;
}

// Starts the daily update check while a command runs, or returns null if today's check is done.
// A pre-release version also looks for newer pre-releases.
export function startCheck(currentVersion, { homeDir = os.homedir(), today = _today(), fetchFn = fetch } = {}) {
    const checkFile = path.combine(homeDir, CHECK_FILE);
    let lastDay = null;

    try {
        lastDay = fs.readFileSync(checkFile, 'utf8').trim();
    } catch {
        // The check file doesn't exist yet
    }

    if (lastDay === today) {
        return null;
    }

    const controller = new AbortController();
    const check = { controller, release: null };
    const includePre = (parseVersion(currentVersion)?.pre.length ?? 0) > 0;

    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(CHECK_TIME_LIMIT)]);

    check.done = fetchReleases(fetchFn, signal)
        .then(releases => {
            // Saves the date only after a successful check, so a day offline doesn't skip the notice
            fs.writeFileSync(checkFile, today + '\n');
            check.release = newestRelease(releases, currentVersion, includePre);
        })
        .catch(() => {
            // Shows no notice if the check fails or times out
        });

    return check;
}

// Cancels the check so it doesn't keep vmb running, then prints the notice if the check already finished
export function finishCheck(check, log) {
    if (!check) {
        return;
    }

    check.controller.abort();
    _notify(check, log);
}

// Prints the notice when the check finishes, without cancelling it. Used by help and vmb watch.
export function finishCheckLater(check, log) {
    check?.done.then(() => _notify(check, log));
}

// Prints the new release notice in bold yellow. The text is plain when the output isn't a terminal or NO_COLOR is set.
function _notify(check, log) {
    if (check.release) {
        const command = check.release.prerelease ? 'vmb self-update --pre' : 'vmb self-update';
        log(
            '\n' +
                util.styleText(['bold', 'yellow'], `vmb ${check.release.tag_name} is out. To get it, run ${command}.`)
        );
    }
}

// Returns the first unused name out of target.old, target.old2, target.old3 and so on
function _freeAsideName(target) {
    _removeQuietly(`${target}.old`);

    for (let number = 1; ; number++) {
        const aside = number === 1 ? `${target}.old` : `${target}.old${number}`;

        if (!fs.existsSync(aside)) {
            return aside;
        }
    }
}

function _removeQuietly(file) {
    try {
        fs.rmSync(file, { recursive: true, force: true });
    } catch {
        // Ignores errors, such as a file that is still in use
    }
}

function _escape(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Returns today's local date, like 2026-12-06
function _today() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}
