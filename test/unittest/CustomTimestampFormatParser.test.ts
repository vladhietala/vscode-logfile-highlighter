'use strict';

import * as fs from 'fs';
import moment = require('moment');
import * as path from 'path';
import { TimePeriodCalculator } from '../../src/TimePeriodCalculator';
import { CustomTimestampFormatParser } from '../../src/TimestampParsers/CustomTimestampFormatParser';
import { TimestampParser } from '../../src/TimestampParsers/TimestampParser';

const customFormats = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../config/custom-timestamps.json'), 'utf8'));

describe('CustomTimestampFormatParser (based on upstream #748)', () => {
    let custom: CustomTimestampFormatParser;
    let parser: TimestampParser;
    let calculator: TimePeriodCalculator;

    beforeEach(() => {
        custom = new CustomTimestampFormatParser();
        expect(custom.setFormats(customFormats)).toEqual([]);
        parser = new TimestampParser(custom);
        calculator = new TimePeriodCalculator(parser);
    });

    it('parses the configured day/month/year timestamp with milliseconds and its position in the line', () => {
        const result = parser.getTimestampFromText('INFO 23/10/2026 18:02:47.520 message');
        expect(result.original).toBe('23/10/2026 18:02:47.520');
        expect(result.matchIndex).toBe(5);
        expect(result.moment.format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-10-23 18:02:47.520');
        expect(result.microseconds).toBe(0);
    });

    it('interprets the supplied :22 as 220 milliseconds', () => {
        const result = parser.getTimestampFromText('23/10/2026;18:02:25:22;message');
        expect(result.original).toBe('23/10/2026;18:02:25:22');
        expect(result.moment.format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-10-23 18:02:25.220');
    });

    it('calculates durations from centiseconds, including a date boundary', () => {
        const period = calculator.getTimePeriod('23/10/2026;23:59:59:99 start', '24/10/2026;00:00:00:01 end');
        expect(period.getDurationAsMicroseconds()).toBe(20000);
        expect(calculator.convertToDisplayString(period)).toBe('Selected: 20ms');
    });

    it('calculates durations from milliseconds', () => {
        const period = calculator.getTimePeriod('23/10/2026 18:02:47.520 start', '23/10/2026 18:02:48.820 end');
        expect(period.getDurationAsMicroseconds()).toBe(1300000);
        expect(calculator.convertToDisplayString(period)).toBe('Selected: 1s, 300ms');
    });

    it('gives configured day/month dates priority over built-in month/day dates', () => {
        expect(parser.getTimestampFromText('03/04/2026 18:02:47.520').moment.month()).toBe(3);
        custom.setFormats([]);
        expect(parser.getTimestampFromText('03/04/2026 18:02:47.520').moment.month()).toBe(2);
    });

    it('keeps built-in ISO and American formats available', () => {
        expect(parser.getTimestampFromText('2026-10-23T18:02:47.520Z').moment.toISOString()).toBe('2026-10-23T18:02:47.520Z');
        expect(parser.getTimestampFromText('10/23/2026 18:02:47.520').moment.date()).toBe(23);
    });

    it('rejects impossible dates, invalid times, wrong separators and partial fractions in the custom parser', () => {
        for (const text of ['31/02/2026 18:02:47.520', '23/10/2026 25:02:47.520',
            '23/10/2026;18:02:25:222', '23/10/2026 18:02:47.5201']) {
            expect(custom.parse(text)).withContext(text).toBeNull();
        }
        custom.setFormats([{ pattern: '.+', format: 'DD/MM/YYYY HH:mm:ss.SSS' }]);
        expect(custom.parse('23/10/2026;18:02:47.520')).toBeNull();
        expect(custom.parse('23/10/2026 18:02:47.520 trailing')).toBeNull();
    });

    it('normalizes a full timestamp using the local timezone, without assuming UTC', () => {
        const result = custom.parse('23/10/2026 18:02:47.520');
        expect(result.normalizedTimestamp).toBe(moment('2026-10-23T18:02:47.520').toISOString());
    });

    it('respects an explicit timezone offset', () => {
        custom.setFormats([{ pattern: '.+', format: 'DD/MM/YYYY HH:mm:ss.SSSZ' }]);
        expect(parser.getTimestampFromText('23/10/2026 18:02:47.520-03:00').moment.toISOString())
            .toBe('2026-10-23T21:02:47.520Z');
    });

    it('handles time-only formats as durations and ignores literal date-token letters', () => {
        custom.setFormats([{ pattern: 'time=\\d{2}:\\d{2}:\\d{2}:\\d{2}', format: '[time=]HH:mm:ss:SS' }]);
        const result = parser.getTimestampFromText('time=18:02:25:22');
        expect(result.moment).toBeUndefined();
        expect(result.duration.asMilliseconds()).toBe(((18 * 60 + 2) * 60 + 25) * 1000 + 220);
        expect(calculator.getTimePeriod('time=18:02:25:22', 'time=18:02:25:52').getDurationAsMicroseconds()).toBe(300000);
    });

    it('supports overriding date detection for partial calendar dates', () => {
        custom.setFormats([{ pattern: '.+', format: 'MM-DD HH:mm:ss.SSS', containsDate: false }]);
        const result = parser.getTimestampFromText('10-23 18:02:47.520');
        expect(result.moment).toBeUndefined();
        expect(result.duration.milliseconds()).toBe(520);
    });

    it('preserves microseconds captured after the first three fractional digits', () => {
        custom.setFormats([{
            pattern: '\\d{2}/\\d{2}/\\d{4} \\d{2}:\\d{2}:\\d{2}\\.\\d{3}(?<microseconds>\\d{3})',
            format: 'DD/MM/YYYY HH:mm:ss.SSSSSS'
        }]);
        const result = parser.getTimestampFromText('23/10/2026 18:02:47.520123');
        expect(result.microseconds).toBe(123);
        expect(result.moment.milliseconds()).toBe(520);
    });

    it('validates malformed settings without discarding other valid entries', () => {
        const errors = custom.setFormats([null, {}, { pattern: 42, format: 'SS' },
            { pattern: '[', format: 'SS' }, { pattern: '.*', format: 'SS' },
            { pattern: 'x', format: 'SS', containsDate: 'false' }, ...customFormats]);
        expect(errors.length).toBe(6);
        expect(custom.parse('23/10/2026;18:02:25:22')).not.toBeNull();
    });

    it('clears old formats when the setting is replaced or is not an array', () => {
        expect(custom.setFormats({}).length).toBe(1);
        expect(custom.parse('23/10/2026;18:02:25:22')).toBeNull();
        custom.setFormats(customFormats);
        custom.setFormats([]);
        expect(custom.parse('23/10/2026;18:02:25:22')).toBeNull();
    });

    it('skips zero-length matches even when the regex only matches empty on non-empty input', () => {
        custom.setFormats([{ pattern: '(?=23)', format: 'HH' }]);
        expect(custom.parse('23')).toBeNull();
    });

    it('tries the next configured format when an earlier format cannot parse the match', () => {
        custom.setFormats([{ pattern: '.+', format: 'YYYY-MM-DD' }, ...customFormats]);
        expect(custom.parse('23/10/2026;18:02:25:22')).not.toBeNull();
    });
});
