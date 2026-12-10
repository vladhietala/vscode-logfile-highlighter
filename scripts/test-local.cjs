'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runTests } = require('@vscode/test-electron');
const root = path.resolve(__dirname, '..');
const extensionPath = fs.readFileSync(path.join(root, 'artifacts', 'local-extension-path.txt'), 'utf8').trim();
const executable = process.env.VSCODE_EXECUTABLE || (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe') : undefined);
if (executable && !fs.existsSync(executable)) {
    throw new Error('VS Code executable not found. Set VSCODE_EXECUTABLE to the installed Code executable.');
}
const profile = fs.mkdtempSync(path.join(root, '.local-build', 'test-profile-'));

// The test host uses a separate profile and extension directory, never the user's settings.
runTests({
    vscodeExecutablePath: executable,
    extensionDevelopmentPath: extensionPath,
    extensionTestsPath: path.join(root, 'out', 'test', 'customTimestampSmoke.js'),
    launchArgs: ['--user-data-dir', profile, '--extensions-dir', path.join(profile, 'extensions'),
        '--disable-extensions', '--disable-gpu', '--skip-welcome', '--skip-release-notes'],
    extensionTestsEnv: { TIMESTAMP_TEST_ROOT: root }
}).catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
