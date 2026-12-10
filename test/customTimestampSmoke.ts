'use strict';

import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { CustomTimestampFormatController } from '../src/CustomTimestampFormatController';
import { ProgressIndicator } from '../src/ProgressIndicator';
import { SelectionHelper } from '../src/SelectionHelper';
import { TimePeriodCalculator } from '../src/TimePeriodCalculator';
import { TimePeriodController } from '../src/TimePeriodController';
import { CustomTimestampFormatParser } from '../src/TimestampParsers/CustomTimestampFormatParser';
import { TimestampParser } from '../src/TimestampParsers/TimestampParser';

export async function run(): Promise<void> {
    const config = vscode.workspace.getConfiguration('logFileHighlighter');
    const formats = JSON.parse(fs.readFileSync(path.join(process.env.TIMESTAMP_TEST_ROOT, 'config/custom-timestamps.json'), 'utf8'));
    assert.deepStrictEqual(config.get('customTimestampFormats'), formats, 'Package defaults must enable configured timestamp formats');
    const extension = vscode.extensions.getExtension('vladhietala.logfilehighlighter-custom-timestamps');
    assert.ok(extension, 'The packaged extension must be discovered');
    await extension.activate();
    assert.ok(extension.isActive, 'The production bundle must activate');
    assert.ok((await vscode.commands.getCommands()).includes('logFileHighlighter.removeProgressIndicatorDecorations'));

    const custom = new CustomTimestampFormatParser();
    const controller = new CustomTimestampFormatController(custom);
    const parser = new TimestampParser(custom);
    const calculator = new TimePeriodCalculator(parser);
    const helper = new SelectionHelper();
    const progress = new ProgressIndicator(calculator, helper, parser);
    let timeController: TimePeriodController | undefined;
    try {
        for (const sample of [
            { lines: ['23/10/2026;18:02:25:22 start', '23/10/2026;18:02:25:37 middle', '23/10/2026;18:02:25:52 end'], display: 'Selected: 300ms' },
            { lines: ['23/10/2026 18:02:47.520 start', '23/10/2026 18:02:47.670 middle', '23/10/2026 18:02:47.820 end'], display: 'Selected: 300ms' },
            { lines: ['23/10/2026;23:59:59:99 start', '24/10/2026;00:00:00:00 middle', '24/10/2026;00:00:00:01 end'], display: 'Selected: 20ms' }
        ]) {
            const doc = await vscode.workspace.openTextDocument({ language: 'log', content: sample.lines.join('\n') });
            const editor = await vscode.window.showTextDocument(doc);
            editor.selection = new vscode.Selection(0, 0, 2, sample.lines[2].length);
            timeController = new TimePeriodController(calculator, helper);
            const status = (timeController as unknown as { _statusBarItem: vscode.StatusBarItem })._statusBarItem;
            assert.strictEqual(status.text, sample.display, 'Status-bar duration');

            let captured: vscode.Range[] = [];
            // Forward to the real editor and retain the submitted ranges for assertions.
            const observedEditor = {
                document: doc, selection: editor.selection,
                setDecorations: (decoration: vscode.TextEditorDecorationType, ranges: vscode.Range[]) => {
                    captured = ranges;
                    editor.setDecorations(decoration, ranges);
                }
            } as vscode.TextEditor;
            progress.setUnderlineColor('#00ff1f8f');
            progress.decorateLines(observedEditor, 0, 2);
            assert.strictEqual(captured.length, 3, 'Each selected timestamp must receive a progress range');
            assert.strictEqual(captured[0].end.character, 0);
            const width = parser.getTimestampFromText(sample.lines[2]).original.length;
            assert.strictEqual(captured[1].end.character, Math.floor(width / 2), 'Middle timestamp is at 50%');
            assert.strictEqual(captured[2].end.character, width, 'Last timestamp is at 100%');
            timeController.dispose();
            timeController = undefined;
            console.log(`PASS: ${sample.lines[0]} -> ${sample.display}, progress 0/50/100%`);
        }

        const changed = new Promise<void>((resolve) => {
            const listener = vscode.workspace.onDidChangeConfiguration((event) => {
                if (event.affectsConfiguration('logFileHighlighter.customTimestampFormats')) {
                    listener.dispose();
                    resolve();
                }
            });
        });
        await config.update('customTimestampFormats', [{ pattern: 'time=\\d{2}:\\d{2}:\\d{2}:\\d{2}', format: '[time=]HH:mm:ss:SS' }], vscode.ConfigurationTarget.Global);
        await changed;
        assert.strictEqual(parser.getTimestampFromText('time=18:02:25:22').duration.milliseconds(), 220);
        console.log('PASS: configuration change applied without reloading');
        await vscode.commands.executeCommand('logFileHighlighter.removeProgressIndicatorDecorations');
    } finally {
        if (timeController) { timeController.dispose(); }
        progress.removeAllDecorations();
        controller.dispose();
    }
}
