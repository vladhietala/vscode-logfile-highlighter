'use strict';

import * as vscode from 'vscode';
import { CustomTimestampFormatParser } from './TimestampParsers/CustomTimestampFormatParser';

/** Based on mrkriv's implementation in upstream PR #748. */
export class CustomTimestampFormatController {
    private disposable: vscode.Disposable;

    constructor(private formatParser: CustomTimestampFormatParser) {
        this.loadFormats();
        this.disposable = vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('logFileHighlighter.customTimestampFormats')) {
                this.loadFormats();
            }
        });
    }

    public dispose() {
        this.disposable.dispose();
    }

    private loadFormats(): void {
        const formats = vscode.workspace.getConfiguration('logFileHighlighter').get<unknown>('customTimestampFormats', []);
        const errors = this.formatParser.setFormats(formats);
        if (errors.length) {
            vscode.window.showErrorMessage(`Log File Highlighter: ${errors.join('\n')}`);
        }
    }
}
