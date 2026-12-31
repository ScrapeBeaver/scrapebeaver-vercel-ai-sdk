import { ScrapeBeaver } from 'scrapebeaver';

/** What every ScrapeBeaver tool takes. */
export interface ScrapeBeaverClientOptions {
  /** Your API key (`psk_...`). Default: `SCRAPEBEAVER_API_KEY` from the environment. */
  apiKey?: string;
  /** A client of the `scrapebeaver` SDK to share between tools (its key, retries and fetch are used). */
  client?: ScrapeBeaver;
  /** Default: `https://api.scrapebeaver.com`. */
  baseURL?: string;
}

/**
 * The client is made on the first call, not when the tool is made: an app can build its tools
 * at startup before the key is in the environment, and a missing key is reported to the model
 * as the tool's error, with where to get one.
 */
export function lazyClient(options: ScrapeBeaverClientOptions): () => ScrapeBeaver {
  let client = options.client;
  return () => (client ??= new ScrapeBeaver({ apiKey: options.apiKey, baseURL: options.baseURL }));
}

/** The same object without the keys whose value is `undefined` or `null`: fewer tokens for the model. */
export function compact<T extends object>(value: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (v !== undefined && v !== null) out[key] = v;
  }
  return out as T;
}

/** The array, or `undefined` when it is missing or empty. */
export const nonEmpty = <T>(items: T[] | null | undefined): T[] | undefined => (items?.length ? items : undefined);
