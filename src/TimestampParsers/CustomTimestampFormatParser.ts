'use strict';

import moment = require('moment');
import { TimestampFormatParser, TimestampMatch } from './TimestampParser';

export interface ICustomTimestampFormat {
    pattern: string;
    format: string;
    /** Defaults to detecting calendar tokens in the format (outside escaped literals). */
    containsDate?: boolean;
}

interface IValidatedFormat {
    format: string;
    regex: RegExp;
    containsDate: boolean;
}

/** Based on mrkriv's implementation in upstream PR #748. */
export class CustomTimestampFormatParser implements TimestampFormatParser {
    private validatedFormats: IValidatedFormat[] = [];

    /** Compile once per configuration change; keep valid entries when another entry is invalid. */
    public setFormats(formats: unknown): string[] {
        this.validatedFormats = [];
        const errors: string[] = [];
        if (!Array.isArray(formats)) {
            return ['customTimestampFormats must be an array.'];
        }

        formats.forEach((entry: unknown, index: number) => {
            const format = entry as ICustomTimestampFormat;
            const setting = `customTimestampFormats[${index}]`;
            if (!format || typeof format.pattern !== 'string' || !format.pattern.trim() ||
                typeof format.format !== 'string' || !format.format.trim() ||
                (format.containsDate !== undefined && typeof format.containsDate !== 'boolean')) {
                errors.push(`${setting}: pattern and format must be non-empty strings; containsDate must be a boolean if specified.`);
                return;
            }

            try {
                const regex = new RegExp(format.pattern);
                if (regex.test('')) {
                    errors.push(`${setting}: the pattern must not match an empty string.`);
                    return;
                }
                // Moment treats bracketed text and escaped characters as literals, not tokens.
                const tokens = format.format.replace(/\[[^\]]*\]|\\./g, '');
                this.validatedFormats.push({
                    format: format.format,
                    regex,
                    containsDate: format.containsDate === undefined ? /[YyQMDdDEeWwGgXx]/.test(tokens) : format.containsDate
                });
            } catch (error) {
                errors.push(`${setting}: invalid regular expression (${error.message}).`);
            }
        });
        return errors;
    }

    public parse(text: string): TimestampMatch | null {
        for (const format of this.validatedFormats) {
            const match = format.regex.exec(text);
            if (!match || !match[0]) {
                continue;
            }

            // Strict parsing rejects impossible dates and unmatched separators/text.
            const timestamp = moment(match[0], format.format, true);
            if (!timestamp.isValid()) {
                continue;
            }

            return {
                match,
                normalizedTimestamp: format.containsDate ? timestamp.toISOString() : timestamp.format('HH:mm:ss.SSS'),
                containsDate: format.containsDate
            } as TimestampMatch;
        }
        return null;
    }
}
