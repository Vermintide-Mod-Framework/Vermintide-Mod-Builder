import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import util from 'node:util';

import { unzipSync } from 'fflate';

import * as path from '../lib/path.js';

// vmb update and the once-a-day notice that a new version is out. They only run from vmb.exe.

export const REPOSITORY = 'Vermintide-Mod-Framework/Vermintide-Mod-Builder';
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases`;

// What an update replaces in vmb's folder. The release zip's mods folder is empty, so the modder's mods stay.
export const REPLACED = ['vmb.exe', '.template', '.template-vmf', 'resources', 'LICENSE'];

// The day of the last check for the notice, in the user's folder
const CHECK_FILE = '.vmb-update-check';

// ms the check waits for GitHub at most, when a command waits for it
const CHECK_TIME_LIMIT = 10000;

// "2.0.0-alpha6" or "2.0.0-alpha.6" -> { numbers: [2, 0, 0], pre: ['alpha', 6] }. Null if it isn't a version.
export function parseVersion(version) {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.]+))?$/.exec(version);

    if (!match) {
        return null;
    }

    // Each word and number is its own part, so alpha10 comes after alpha6
    const pre = (match[4] ?? '')
        .split('.')
        .filter(part => part)
        .flatMap(part => part.match(/\d+|\D+/g).map(token => (/^\d+$/.test(token) ? Number(token) : token)));

    return { numbers: match.slice(1, 4).map(Number), pre };
}

// Below 0 if a is lower than b, 0 if they're the same, above 0 if a is higher
export function compareVersions(a, b) {
    for (let i = 0; i < 3; i++) {
        if (a.numbers[i] !== b.numbers[i]) {
            return a.numbers[i] - b.numbers[i];
        }
    }

    // 2.0.0 is higher than 2.0.0-alpha6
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

        // Numbers come before words, as in semver
        if (typeof partA === 'number' || typeof partB === 'number') {
            return typeof partA === 'number' ? -1 : 1;
        }

        return partA < partB ? -1 : 1;
    }

    return a.pre.length - b.pre.length;
}

// The newest release higher than currentVersion, or null. Pre-releases only count with includePre.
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

// The release's zip and its SHA-256. A release without either can't be installed.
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

// Writes the zip's files into stagingDir, and checks it has vmb.exe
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

// Moves each of REPLACED from stagingDir into exeDir. What it replaces is renamed aside first, and renamed back if a
// step fails, so a failed update leaves vmb as it was.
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

    // The running vmb.exe can't be deleted. The next start does it.
    for (const { aside } of steps) {
        if (aside) {
            _removeQuietly(aside);
        }
    }
}

// Deletes what earlier updates set aside. One still in use, like the exe of a running vmb watch, is left for later.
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

// Updates vmb in exeDir to the newest release. log gets what it does.
export async function update(exeDir, currentVersion, includePre, log, fetchFn = fetch) {
    checkWritable(exeDir);

    const releases = await fetchReleases(fetchFn);
    const release = newestRelease(releases, currentVersion, includePre);

    if (!release) {
        const preRelease = includePre ? null : newestRelease(releases, currentVersion, true);

        log(`vmb ${currentVersion} is up to date`);

        if (preRelease) {
            log(`A newer pre-release is out, ${preRelease.tag_name}. To get it, run vmb update --pre.`);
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
    // Every change between the two, however many releases apart they are
    log(`Changelog: https://github.com/${REPOSITORY}/compare/${currentVersion}...${release.tag_name}`);
    return release.tag_name;
}

// Starts the once-a-day check for the notice, alongside a command. Null when today's check is done.
// A pre-release hears about pre-releases too, a full release only about full releases.
export function startCheck(currentVersion, { homeDir = os.homedir(), today = _today(), fetchFn = fetch } = {}) {
    const checkFile = path.combine(homeDir, CHECK_FILE);
    let lastDay = null;

    try {
        lastDay = fs.readFileSync(checkFile, 'utf8').trim();
    } catch {
        // Never checked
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
            // Only once a check worked, so a day offline doesn't silence the notice
            fs.writeFileSync(checkFile, today + '\n');
            check.release = newestRelease(releases, currentVersion, includePre);
        })
        .catch(() => {
            // No notice
        });

    return check;
}

// Stops the check so it can't keep vmb running, and prints the notice if its answer came in time
export function finishCheck(check, log) {
    if (!check) {
        return;
    }

    check.controller.abort();
    _notify(check, log);
}

// For help and vmb watch: prints the notice whenever the answer comes, within the time limit
export function finishCheckLater(check, log) {
    check?.done.then(() => _notify(check, log));
}

// Bold yellow, so it stands out from the command's output. Plain when the output isn't a terminal or NO_COLOR is set.
function _notify(check, log) {
    if (check.release) {
        const command = check.release.prerelease ? 'vmb update --pre' : 'vmb update';
        log(
            '\n' +
                util.styleText(['bold', 'yellow'], `vmb ${check.release.tag_name} is out. To get it, run ${command}.`)
        );
    }
}

// Where target is renamed aside: target.old, or target.old2 and up while older ones can't be deleted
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
        // Still in use. A later start deletes it.
    }
}

function _escape(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The local date, like 2026-12-06
function _today() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}
