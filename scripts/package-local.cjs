'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
fs.mkdirSync(path.join(root, '.local-build'), { recursive: true });
// Each build has its own staging directory. Nothing in the working tree is overwritten.
const stage = fs.mkdtempSync(path.join(root, '.local-build', 'vsix-'));
const artifacts = path.join(root, 'artifacts');
fs.mkdirSync(artifacts, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
manifest.name = 'logfilehighlighter-custom-timestamps';
manifest.displayName = 'Log File Highlighter (Custom Timestamps)';
manifest.publisher = 'vladhietala';
manifest.description = 'Log highlighting and duration analysis with configurable timestamp formats. Local fork of Log File Highlighter.';
manifest.repository.url = 'https://github.com/vladhietala/vscode-logfile-highlighter.git';
manifest.bugs.url = 'https://github.com/vladhietala/vscode-logfile-highlighter/issues';
manifest.contributes.configuration.properties['logFileHighlighter.customTimestampFormats'].default =
    JSON.parse(fs.readFileSync(path.join(root, 'config', 'custom-timestamps.json'), 'utf8'));
// The webpack bundle contains runtime dependencies; this staging package has no install/build hooks.
delete manifest.scripts;
delete manifest.devDependencies;
delete manifest.dependencies;
manifest.files = ['dist/**', 'content/appicon.png', 'syntaxes/**', 'config/custom-timestamps.json',
    'LICENSE', 'README.md', 'CHANGELOG.md', 'LOCAL-FORK.md'];
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
for (const entry of ['LICENSE', 'CHANGELOG.md', 'LOCAL-FORK.md', 'syntaxes', 'config']) {
    fs.cpSync(path.join(root, entry), path.join(stage, entry), { recursive: true });
}
fs.copyFileSync(path.join(root, 'LOCAL-FORK.md'), path.join(stage, 'README.md'));
fs.mkdirSync(path.join(stage, 'content'));
fs.copyFileSync(path.join(root, 'content', 'appicon.png'), path.join(stage, 'content', 'appicon.png'));
fs.mkdirSync(path.join(stage, 'dist'));
fs.copyFileSync(path.join(root, 'dist', 'extension.js'), path.join(stage, 'dist', 'extension.js'));
fs.copyFileSync(path.join(root, 'dist', 'extension.js.LICENSE.txt'), path.join(stage, 'dist', 'extension.js.LICENSE.txt'));

const output = path.join(artifacts, `${manifest.name}-${manifest.version}.vsix`);
const result = spawnSync(process.execPath, [require.resolve('@vscode/vsce/vsce'),
    'package', '--no-dependencies', '--out', output], { cwd: stage, stdio: 'inherit' });
if (result.error) {
    throw result.error;
}
if (result.status !== 0) {
    process.exit(result.status || 1);
}
const sha256 = createHash('sha256').update(fs.readFileSync(output)).digest('hex');
fs.writeFileSync(output + '.sha256', `${sha256}  ${path.basename(output)}\n`);
console.log(`Local extension: ${manifest.publisher}.${manifest.name}`);
console.log(`SHA256: ${sha256}`);
// The runtime smoke test loads this exact package staging directory.
fs.writeFileSync(path.join(artifacts, 'local-extension-path.txt'), stage + '\n');
