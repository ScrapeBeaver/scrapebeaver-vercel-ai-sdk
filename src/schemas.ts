import { z } from 'zod';

export const query = z.string().min(1).max(500).describe('What to search for, as you would type it into Google.');

export const country = (fallback: string) =>
  z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .optional()
    .describe(`Two-letter country code to search from, e.g. "US", "GB", "DE". Default "${fallback}".`);

export const locale = (fallback: string) =>
  z
    .string()
    .min(2)
    .max(35)
    .optional()
    .describe(`Language of the results, e.g. "en", "en-GB", "de". Default "${fallback}".`);

export const timeRange = z
  .enum(['day', 'week', 'month', 'year'])
  .optional()
  .describe('Only results from the past day, week, month or year. Omit for any time.');

export const page = z
  .number()
  .int()
  .min(1)
  .max(20)
  .optional()
  .describe('Results page, 1 to 20 (about ten results each). Default 1. Each page is a separate billed request.');

export type TimeRange = 'day' | 'week' | 'month' | 'year';
export type SafeSearch = 'off' | 'moderate' | 'strict';

/** Settings shared by the Google tools: defaults the model can override per call. */
export interface GoogleToolSettings {
  /** Default country, two letters. Default `"US"`. */
  country?: string;
  /** Default language of the results page. Default `"en"`. */
  locale?: string;
  /** Safe search. Default: off. */
  safe?: SafeSearch;
  /** How many results to give the model, at most. Default 10. */
  maxResults?: number;
}

export const DEFAULT_MAX_RESULTS = 10;
// Without them Google picks a country and language from wherever the request leaves.
export const DEFAULT_COUNTRY = 'US';
export const DEFAULT_LOCALE = 'en';

/** `start` of a results page: 0 for page 1, 10 for page 2, ... */
export const startOf = (p: number | undefined) => (p && p > 1 ? (p - 1) * 10 : undefined);
