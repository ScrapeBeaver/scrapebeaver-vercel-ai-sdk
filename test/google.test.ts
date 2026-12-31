import { InsufficientCreditsError } from 'scrapebeaver';
import { describe, expect, it } from 'vitest';
import { googleAiOverview, googleImages, googleNews, googleSearch, googleVideos } from '../src/index.js';
import { callOptions, exec, mockClient, organic, searchMetadata } from './helpers.js';

describe('googleSearch', () => {
  it('sends the query with the tool defaults and the model input, and gives a compact page', async () => {
    const { client, sent } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        search_information: {},
        organic_success: true,
        organic_results: organic(12),
        pagination: { current: 3, next_start: 30 },
        knowledge_graph: { title: 'Acme', subtitle: 'Company', description: 'Makes anvils.' },
        ai_overview: { text: 'Acme makes anvils.', sources: [{ title: 'Acme', link: 'https://acme.test', extra: 1 }] },
        related_questions: [{ question: 'Who owns Acme?', snippet: null, title: null, link: null }],
        related_searches: [{ query: 'acme anvils', link: 'https://www.google.com/search?q=acme+anvils' }],
        ads: [{ title: 'ad' }],
      },
    });
    const tool = googleSearch({ client, country: 'US', locale: 'en', safe: 'strict' });
    const out = await exec(tool)({ query: 'acme', country: 'GB', timeRange: 'week', page: 3 }, callOptions());

    expect(sent).toHaveLength(1);
    expect(sent[0]!.method).toBe('POST');
    expect(sent[0]!.path).toBe('/v1/search/light');
    expect(sent[0]!.headers['X-API-Key']).toBe('psk_test');
    expect(sent[0]!.body).toMatchObject({
      query: 'acme',
      country: 'GB',
      locale: 'en',
      safe: 'strict',
      time_range: 'week',
      start: 20,
    });
    expect(out).toEqual({
      query: 'acme',
      results: organic(10).map(({ position, title, link, displayed_link, snippet }) => ({
        position,
        title,
        link,
        displayedLink: displayed_link,
        snippet,
      })),
      aiOverview: { text: 'Acme makes anvils.', sources: [{ title: 'Acme', link: 'https://acme.test' }] },
      knowledgeGraph: { title: 'Acme', subtitle: 'Company', description: 'Makes anvils.' },
      peopleAlsoAsk: [{ question: 'Who owns Acme?' }],
      relatedSearches: ['acme anvils'],
      nextPage: 4,
    });
  });

  it('searches the US in English unless told otherwise, and says why a page is empty', async () => {
    const { client, sent } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        search_information: {},
        organic_success: false,
        organic_results: [],
        pagination: { current: 1, next_start: null },
        error: 'no_results',
      },
    });
    const out = await exec(googleSearch({ client }))({ query: 'zzzz qqqq' }, callOptions());
    const { request_id, ...body } = sent[0]!.body!;
    expect(body).toEqual({ query: 'zzzz qqqq', country: 'US', locale: 'en' });
    expect(typeof request_id).toBe('string');
    expect(out).toEqual({ query: 'zzzz qqqq', results: [], error: 'no_results' });
  });

  it('honours maxResults', async () => {
    const { client } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        search_information: {},
        organic_success: true,
        organic_results: organic(10),
        pagination: { current: 1 },
      },
    });
    const out = await exec(googleSearch({ client, maxResults: 3 }))({ query: 'x' }, callOptions());
    expect(out.results.map((r) => r.position)).toEqual([1, 2, 3]);
  });

  it('throws the API error, so the AI SDK reports it to the model', async () => {
    const { client } = mockClient({ status: 402, body: { detail: 'Not enough credits' } });
    await expect(exec(googleSearch({ client }))({ query: 'x' }, callOptions())).rejects.toBeInstanceOf(
      InsufficientCreditsError,
    );
  });

  it('stops when the AI SDK aborts the call', async () => {
    const { client } = mockClient();
    const controller = new AbortController();
    controller.abort();
    await expect(
      exec(googleSearch({ client }))({ query: 'x' }, callOptions(controller.signal)),
    ).rejects.toThrow();
  });

  it('asks for a key, with where to get one, only when it is called', async () => {
    const saved = { a: process.env.SCRAPEBEAVER_API_KEY, b: process.env.SCRAPEBEAVER_KEY };
    delete process.env.SCRAPEBEAVER_API_KEY;
    delete process.env.SCRAPEBEAVER_KEY;
    try {
      const tool = googleSearch(); // making the tool needs no key
      await expect(exec(tool)({ query: 'x' }, callOptions())).rejects.toThrow(/scrapebeaver\.com\/account/);
    } finally {
      if (saved.a !== undefined) process.env.SCRAPEBEAVER_API_KEY = saved.a;
      if (saved.b !== undefined) process.env.SCRAPEBEAVER_KEY = saved.b;
    }
  });
});

describe('googleNews', () => {
  it('gives the articles with publisher and time', async () => {
    const { client, sent } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        news_results: [
          {
            position: 1,
            title: 'Anvils are back',
            link: 'https://news.test/a',
            redirect_link: 'https://news.google.com/x',
            source: 'News Test',
            date: '3 hours ago',
            published_at: '2026-12-13T07:00:00Z',
            snippet: 'They never left.',
          },
        ],
        pagination: { current: 1, next_start: 10 },
      },
    });
    const out = await exec(googleNews({ client }))({ query: 'anvils', timeRange: 'day' }, callOptions());
    expect(sent[0]!.path).toBe('/v1/search/news');
    expect(sent[0]!.body).toMatchObject({ query: 'anvils', time_range: 'day' });
    expect(out).toEqual({
      query: 'anvils',
      articles: [
        {
          position: 1,
          title: 'Anvils are back',
          link: 'https://news.test/a',
          source: 'News Test',
          date: '3 hours ago',
          publishedAt: '2026-12-13T07:00:00Z',
          snippet: 'They never left.',
        },
      ],
      nextPage: 2,
    });
  });
});

describe('googleImages', () => {
  it('gives ten images by default, with the image and its page', async () => {
    const images = Array.from({ length: 100 }, (_, i) => ({
      position: i + 1,
      title: `Image ${i + 1}`,
      link: `https://page.test/${i + 1}`,
      source: 'Page Test',
      image: `https://img.test/${i + 1}.jpg`,
      image_width: 800,
      image_height: 600,
      thumbnail: 'https://encrypted-tbn0.gstatic.com/x',
    }));
    const { client, sent } = mockClient({
      body: { search_metadata: searchMetadata, search_parameters: {}, image_results: images },
    });
    const out = await exec(googleImages({ client }))({ query: 'red panda' }, callOptions());
    expect(sent[0]!.path).toBe('/v1/search/images');
    expect(out.images).toHaveLength(10);
    expect(out.images[0]).toEqual({
      position: 1,
      title: 'Image 1',
      imageUrl: 'https://img.test/1.jpg',
      pageUrl: 'https://page.test/1',
      source: 'Page Test',
      width: 800,
      height: 600,
    });
  });
});

describe('googleVideos', () => {
  it('gives the videos with channel and length', async () => {
    const { client, sent } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        video_results: [
          {
            position: 1,
            title: 'How anvils are made',
            link: 'https://www.youtube.com/watch?v=abc',
            source: 'YouTube',
            channel: 'Forge TV',
            date: '2 weeks ago',
            duration: '11:10',
            snippet: null,
            video_id: 'abc',
          },
        ],
        pagination: { current: 1, next_start: null },
      },
    });
    const out = await exec(googleVideos({ client }))({ query: 'anvil', page: 2 }, callOptions());
    expect(sent[0]!.path).toBe('/v1/search/videos');
    expect(sent[0]!.body).toMatchObject({ query: 'anvil', start: 10 });
    expect(out).toEqual({
      query: 'anvil',
      videos: [
        {
          position: 1,
          title: 'How anvils are made',
          link: 'https://www.youtube.com/watch?v=abc',
          source: 'YouTube',
          channel: 'Forge TV',
          date: '2 weeks ago',
          duration: '11:10',
        },
      ],
    });
  });
});

describe('googleAiOverview', () => {
  it('gives the overview and the pages it cites', async () => {
    const { client, sent } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        ai_overview: { text: 'Heat pumps move heat.', sources: [{ title: 'Energy', link: 'https://energy.test' }] },
        ai_state: 'complete',
      },
    });
    const out = await exec(googleAiOverview({ client, locale: 'en' }))(
      { query: 'how do heat pumps work' },
      callOptions(),
    );
    expect(sent[0]!.path).toBe('/v1/search/ai-overview');
    expect(sent[0]!.body).toMatchObject({ query: 'how do heat pumps work', locale: 'en' });
    expect(out).toEqual({
      query: 'how do heat pumps work',
      found: true,
      text: 'Heat pumps move heat.',
      sources: [{ title: 'Energy', link: 'https://energy.test' }],
    });
  });

  it('says so when Google wrote none', async () => {
    const { client } = mockClient({
      body: { search_metadata: searchMetadata, search_parameters: {}, ai_state: 'absent' },
    });
    const out = await exec(googleAiOverview({ client }))({ query: 'acme' }, callOptions());
    expect(out).toEqual({ query: 'acme', found: false });
  });
});
