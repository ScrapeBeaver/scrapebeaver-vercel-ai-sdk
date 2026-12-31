// Against the real API, with SCRAPEBEAVER_API_KEY: `npm run test:live`. Spends about 8 credits.
// Skipped unless SCRAPEBEAVER_LIVE=1, so `npm test` never leaves the machine.
import { describe, expect, it } from 'vitest';
import {
  askAiAssistant,
  googleAiOverview,
  googleImages,
  googleNews,
  googleSearch,
  googleVideos,
} from '../src/index.js';
import { exec } from './helpers.js';

const live = process.env.SCRAPEBEAVER_LIVE === '1';
const show = (name: string, value: unknown) => console.log(`${name}: ${JSON.stringify(value).slice(0, 600)}`);

describe.skipIf(!live)('live', () => {
  it('googleSearch', async () => {
    const out = await exec(googleSearch({ country: 'US', locale: 'en' }))({ query: 'vercel ai sdk' });
    show('googleSearch', out);
    expect(out.results.length).toBeGreaterThan(0);
  }, 90_000);

  it('googleNews', async () => {
    const out = await exec(googleNews())({ query: 'artificial intelligence', timeRange: 'week' });
    show('googleNews', out);
    expect(out.articles.length).toBeGreaterThan(0);
  }, 90_000);

  it('googleImages', async () => {
    const out = await exec(googleImages({ maxResults: 3 }))({ query: 'red panda' });
    show('googleImages', out);
    expect(out.images.length).toBeGreaterThan(0);
  }, 90_000);

  it('googleVideos', async () => {
    const out = await exec(googleVideos({ maxResults: 3 }))({ query: 'how to make sourdough bread' });
    show('googleVideos', out);
    expect(out.videos.length).toBeGreaterThan(0);
  }, 90_000);

  it('googleAiOverview', async () => {
    const out = await exec(googleAiOverview({ country: 'US', locale: 'en' }))({ query: 'how do heat pumps work' });
    show('googleAiOverview', out);
    expect(typeof out.found).toBe('boolean');
  }, 90_000);

  it('askAiAssistant', async () => {
    const started = Date.now();
    const out = await exec(askAiAssistant())({ prompt: 'What is the best CRM for a 10-person sales team? Answer briefly.' });
    show(`askAiAssistant (${Math.round((Date.now() - started) / 1000)} s)`, out);
    expect(out.status).toBe('completed');
  }, 300_000);
});
