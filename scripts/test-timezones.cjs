'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function run(timezone, args) {
    console.log(`\nTesting with TZ=${timezone}`);
    const result = spawnSync(process.execPath, args, {
        cwd: root, stdio: 'inherit', env: { ...process.env, TZ: timezone }
    });
    if (result.error) {
        throw result.error;
    }
    if (result.status !== 0) {
        process.exit(result.status || 1);
    }
}

// Two upstream fixtures compare calendar durations across 2018-2020 and assume no DST change.
// Run the complete upstream suite in UTC, then exercise our parser in the user's timezone too.
run('UTC', ['out/test/testRunner.js', '-c', 'jasmine.unittest.json']);
run('America/Sao_Paulo', [path.join(path.dirname(require.resolve('jasmine')), '..', 'bin', 'jasmine.js'),
    'out/test/unittest/CustomTimestampFormatParser.test.js']);
