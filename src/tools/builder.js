import childProcess from 'node:child_process';

import vinyl from 'vinyl-fs';

import * as print from '../print.js';

import * as pfs from '../lib/pfs.js';
import * as path from '../lib/path.js';
import * as str from '../lib/str.js';

import * as config from '../modules/config.js';
import * as cfg from '../modules/cfg.js';

import * as modTools from './mod_tools.js';
import * as sources from './sources.js';

// Builds modName, optionally deleting its temp folder, and copies it to the bundle and workshop dirs
export async function buildMod(toolsDir, modName, params) {
    console.log(`\nPreparing to build ${modName}`);

    const { shouldRemoveTemp, makeWorkshopCopy, verbose, ignoreBuildErrors, modId, copySource, useModCore } = params;

    // Check that modName.mod file exists in the mod folder
    const modFilePath = modTools.getModFilePath(modName);
    if (!await pfs.accessibleFile(modFilePath)) {
        throw new Error(`File "${modFilePath}" not found`);
    }

    // Print if temp folder exists, optionally remove it
    const modTempDir = await _getTempDir(modName, shouldRemoveTemp);

    // Folders where stingray output will be placed
    const dataDir = path.combine(modTempDir, 'compile');
    const buildDir = path.combine(modTempDir, 'bundle');

    // Since this method, if used in publish task, doesn't use modTools.validateModNames,
    // we need to check that .cfg file exists here
    // --id=<item_id> and --no-workshop allow .cfg to be absent
    const cfgPath = cfg.getPath(modName);
    const cfgExists = await pfs.accessibleFile(cfgPath);
    const cfgData = cfgExists && await cfg.readFile(cfgPath);
    if (!modId && makeWorkshopCopy && !cfgExists) {
        throw new Error(`${cfg.getBase()} not found in "${cfg.getDir(modName)}"`);
    }

    // Only read bundle folder from .cfg file if it exists, otherwise use default folder
    const cfgParams = cfgExists ? _getParamsFromCfgData(modName, cfgPath, cfgData) : {};
    const { itemPreview, error } = cfgParams;
    let { bundleDir } = cfgParams;

    if (!bundleDir) {
        bundleDir = modTools.getDefaultBundleDir(modName);

        const defaultMessage = `Default bundle folder "${bundleDir}" will be used.`;
        if (error) {
            error.message += `\n${defaultMessage}`;
        }
        print.warn(error ?? defaultMessage);
    }

    // Get bundle dirs and item previews from all .cfg files
    const { bundleDirs, itemPreviews } = await getRelevantCfgParams(modName, bundleDir, itemPreview);

    // Remove source code from all bundle dirs
    await _deleteSource(bundleDirs);

    console.log(`Building ${modName}`);

    // Run stingray and process its output
    const modDir = modTools.getModDir(modName);
    const sdkDir = await modTools.getModToolsDir();

    // A mod with a list of the game's files it uses is compiled from a copy of it and those files
    let sourceDir = modDir;
    if (sources.hasList(modDir)) {
        sourceDir = path.combine(modTempDir, 'source');
        await sources.stage(modDir, sourceDir, bundleDirs);
    }

    const stingrayExitCode = await _runStingray(toolsDir, sourceDir, dataDir, buildDir, sdkDir, verbose, useModCore);
    await _processStingrayOutput(modName, dataDir, stingrayExitCode, ignoreBuildErrors);

    // Remove bundle and .mod files from bundle folders
    await _cleanBundleDir(bundleDir);

    let modWorkshopDir;
    if (makeWorkshopCopy) {
        modWorkshopDir = await _getModWorkshopDir(modName, modId);
        await _cleanBundleDir(modWorkshopDir);
    }

    // Copy bundle and .mod file to bundleDir and optionally modWorkshopDir
    await _copyModFiles(modName, buildDir, bundleDir, modWorkshopDir);

    // Copy source code, ignoring bundle dirs, item previews and .cfg files
    if (copySource) {
        await _copySource(modName, bundleDir, bundleDirs, itemPreviews);
    }

    console.log(`Successfully built ${modName}`);
}

// Checks if temp folder exists, optionally removes it
async function _getTempDir(modName, shouldRemove) {
    const tempDir = modTools.getTempDir(modName);
    const tempExists = await pfs.accessibleDir(tempDir);

    if (tempExists && shouldRemove) {

        try {
            await pfs.deleteDirectory(tempDir);
        }
        catch (error) {
            error.message += '\nFailed to delete temp folder';
        }

        console.log(`Removed ${tempDir}`);
    }
    else if (tempExists) {
        console.log(`Overwriting temp folder`);
    }

    return tempDir;
}

// Builds the bundle
async function _runStingray(toolsDir, modDir, dataDir, buildDir, sdkDir, verbose, useModCore) {
    const stingrayParams = [
        '--compile-for', 'win32',
        '--source-dir', modDir,
        '--data-dir', dataDir,
        '--bundle-dir', buildDir
    ];

    // The SDK's core folder, unless the mod's own "core" folder is to be used
    if (!useModCore) {
        stingrayParams.push('--map-source-dir', 'core', path.combine(sdkDir, 'sdk'));
    }

    // Spawn stingray.exe, by its full path: Node doesn't look for a program in the folder cwd sets. Node quotes the
    // path and the arguments that have spaces.
    const stingrayDir = path.combine(toolsDir, config.get('stingrayDir'));
    const stingray = childProcess.spawn(
        path.combine(stingrayDir, config.get('stingrayExe')),
        stingrayParams,
        {
            // Working from stingray's location
            cwd: stingrayDir
        }
    );

    // Print stingray output if --verbose flag is set
    stingray.stdout.on('data', data => {
        if (verbose) {
            console.log(str.rmn(data));
        }
    });

    stingray.stderr.on('data', data => {
        console.error(str.rmn(data));
    });

    const startTime = Date.now();

    return await new Promise((resolve, reject) => {
        stingray.on('error', reject);

        stingray.on('close', code => {

            // Build time in seconds
            const buildTime = Math.round((Date.now() - startTime) / 10) / 100;

            console.log(`Finished building in ${buildTime}s`);
            resolve(code);
        });
    });
}

// Reads and outputs processed_bundles.csv
async function _processStingrayOutput(modName, dataDir, code, ignoreBuildErrors) {

    // Suggest what user needs to do if stingray exited with an exit code
    if (code) {
        print.error(
            `Stingray exited with error code: ${code}.\n` +
            `Check your scripts for syntax errors and .package files for invalid resource paths.`
        );
    }

    // Read and output processed_bundles.csv generated by stingray.exe
    let data = '';
    try {
        data = await pfs.readFile(path.combine(dataDir, 'processed_bundles.csv'), 'utf8');
    }
    catch (error) {
        print.error(error);
        print.error(`Failed to read processed_bundles.csv`);
    }

    if (data) {
        _outputFailedBundles(data, modName);
    }

    // Throw on error if --ignore-errors flag isn't set
    if (ignoreBuildErrors) {
        console.log(`Ignoring build errors`);
    }
    else if (code || !data) {
        throw new Error(`Failed to build ${modName}`);
    }
}

// Outputs built files which are empty
function _outputFailedBundles(data, modName) {

    // The first line is the header
    const lines = str.rmn(data).split('\n').slice(1);

    for (const line of lines) {
        const bundle = line.split(',');

        // Each line has to be bundle, "resource", "type", "bytes"
        if (bundle.length < 4) {
            print.error(`Incorrect processed_bundles.csv string\n${bundle}`);
            continue;
        }

        // processed_bundles.csv has a list of processed files with how much space they take up in the bundle
        // If it's 0, that means the file failed to be included
        if (Number(bundle[3]) === 0) {
            const name = bundle[1].replace(/"/g, '');
            const ext = bundle[2].replace(/"/g, '');
            print.error(`Failed to build ${modTools.getModDir(modName)}/${name}.${ext}`);
        }
    }
}

// Returns mod's directory in workshop folder
async function _getModWorkshopDir(modName, modId) {

    if (modId) {
        console.log(`Using specified item ID`);
    }
    else {
        modId = await modTools.getModId(modName);
    }

    console.log(`Item ID: ${modId}`);

    const workshopDir = await modTools.getWorkshopDir();

    return path.combine(workshopDir, String(modId));
}

// Copies the .mod file and the bundles from buildDir to bundleDir, and to modWorkshopDir if given. The compiler names a
// bundle by its hash, without an extension, and the copy gets the bundle extension; a bundle's .stream file keeps its
// name.
async function _copyModFiles(modName, buildDir, bundleDir, modWorkshopDir) {
    const modFilePath = modTools.getModFilePath(modName);
    const files = [{ source: modFilePath, name: path.basename(modFilePath) }];

    for (const fileName of await pfs.getFileNames(buildDir)) {
        if (/^[0-9a-f]+$/.test(fileName)) {
            files.push({ source: path.combine(buildDir, fileName), name: fileName + config.get('bundleExtension') });
        }
        else if (/^[0-9a-f]+\.stream$/.test(fileName)) {
            files.push({ source: path.combine(buildDir, fileName), name: fileName });
        }
    }

    for (const targetDir of [bundleDir, modWorkshopDir].filter(Boolean)) {
        console.log(`Copying mod files to "${targetDir}"`);
        await pfs.mkdir(targetDir, { recursive: true });

        for (const { source, name } of files) {
            await pfs.copyFile(source, path.combine(targetDir, name));
        }
    }
}

// Removes bundle and .mod files from bundleDir
async function _cleanBundleDir(bundleDir) {

    if (!await pfs.accessibleDir(bundleDir)) {
        return;
    }

    const extensions = [config.get('bundleExtension'), config.get('modFileExtension')];

    for (const fileName of await pfs.getFileNames(bundleDir)) {
        if (extensions.some(extension => fileName.endsWith(extension))) {
            await pfs.unlink(path.combine(bundleDir, fileName));
        }
    }
}

// The mod's bundle folders, which aren't its sources: the one its .cfg names, or the default one, and those of its
// other .cfg files
export async function getBundleDirs(modName) {
    let bundleDir;

    try {
        bundleDir = await modTools.getBundleDir(modName);
    }
    catch {
        bundleDir = modTools.getDefaultBundleDir(modName);
    }

    const { bundleDirs } = await getRelevantCfgParams(modName, bundleDir);
    return bundleDirs;
}

// Returns arrays with bundle dirs and item previews from all .cfg files
export async function getRelevantCfgParams(modName, targetBundleDir, targetItemPreview) {
    const modDir = modTools.getModDir(modName);
    const bundleDirs = targetBundleDir ? [targetBundleDir] : [];
    const itemPreviews = targetItemPreview ? [targetItemPreview] : [];

    for (const fileName of await pfs.getFileNames(modDir)) {

        const filePath = path.combine(modDir, fileName);

        if (path.parse(filePath).ext !== '.cfg' || !await pfs.accessibleFile(filePath)) {
            continue;
        }

        const cfgData = await pfs.readFile(filePath, 'utf8');
        const { bundleDir, itemPreview } = _getParamsFromCfgData(modName, filePath, cfgData);

        if (bundleDir && !bundleDirs.includes(bundleDir)) {
            bundleDirs.push(bundleDir);
        }

        if (itemPreview && !itemPreviews.includes(itemPreview)) {
            itemPreviews.push(itemPreview);
        }
    }

    return { bundleDirs, itemPreviews };
}

function _getParamsFromCfgData(modName, cfgPath, cfgData) {
    const modDir = modTools.getModDir(modName);
    let bundleDir, itemPreview, error;

    try {
        bundleDir = path.absolutify(path.fix(cfg.getMappedValue(cfgPath, cfgData, 'bundleDir')), modDir);
    }
    catch (cfgError) {
        bundleDir = null;
        error = cfgError;
    }

    try {
        itemPreview = path.absolutify(path.fix(cfg.getMappedValue(cfgPath, cfgData, 'itemPreview')), modDir);
    }
    catch {
        itemPreview = null;
    }

    return { bundleDir, itemPreview, error };
}

async function _deleteSource(bundleDirs = []) {

    console.log('Deleting old source files');

    for (const bundleDir of bundleDirs) {
        const sourcePath = path.combine(bundleDir, 'source');

        if (await pfs.accessibleDir(sourcePath)) {
            console.log(`Deleting "${sourcePath}"`);
            await pfs.deleteDirectory(sourcePath);
        }
    }
}

// Copies source code, ignoring bundle dirs, ignoredDirsPerMod, item previews and .cfg files
async function _copySource(modName, targetBundleDir, bundleDirs = [], itemPreviews = []) {
    const modDir = modTools.getModDir(modName);
    const ignoredDirs = [...bundleDirs, ...config.get('ignoredDirsPerMod').map(dir => path.combine(modDir, dir))];

    const src = [
        path.combine(modDir, '/**/*'),
        '!' + path.combine(modDir, '/*.cfg'),
        ...ignoredDirs.flatMap(dir => ['!' + dir, '!' + dir + '/**']),
        ...itemPreviews.map(itemPreview => '!' + itemPreview)
    ];

    const sourcePath = path.combine(targetBundleDir, 'source');

    console.log(`Copying source files to "${sourcePath}"`);
    return await new Promise((resolve, reject) => {
        vinyl.src(src, { base: modDir, dot: config.get('includeDotFiles') })
            .pipe(vinyl.dest(sourcePath))
            .on('error', reject)
            .on('end', resolve);
    });
}
