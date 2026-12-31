import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { compact, lazyClient, nonEmpty, type ScrapeBeaverClientOptions } from './client.js';
import {
  country,
  DEFAULT_COUNTRY,
  DEFAULT_LOCALE,
  DEFAULT_MAX_RESULTS,
  locale,
  page,
  query,
  startOf,
  timeRange,
  type GoogleToolSettings,
  type TimeRange,
} from './schemas.js';

/** The `country` and `locale` inputs, each telling the model the default it gets without it. */
const place = (options: { country?: string; locale?: string }) => ({
  country: country(options.country ?? DEFAULT_COUNTRY),
  locale: locale(options.locale ?? DEFAULT_LOCALE),
});

// ---------------------------------------------------------------------------------------------
// Google Search

export type GoogleSearchOptions = ScrapeBeaverClientOptions & GoogleToolSettings;

export interface GoogleSearchInput {
  query: string;
  country?: string;
  locale?: string;
  timeRange?: TimeRange;
  page?: number;
}

export interface GoogleSearchResult {
  query: string;
  results: {
    position: number;
    title: string;
    link: string;
    /** The site and path as Google shows it, e.g. "https://ai-sdk.dev › docs". */
    displayedLink?: string;
    snippet?: string;
    date?: string;
    source?: string;
  }[];
  /** Google's AI Overview, when the results page showed one. */
  aiOverview?: { text: string; sources?: { title: string; link: string }[] };
  knowledgeGraph?: { title?: string; subtitle?: string; description?: string };
  peopleAlsoAsk?: { question: string; snippet?: string; link?: string }[];
  relatedSearches?: string[];
  /** The `page` to ask for next, when Google has more. */
  nextPage?: number;
  /** Why there are no results, when Google gave none. */
  error?: string;
}

/**
 * Google Search: the organic results of a Google results page, with its AI Overview, knowledge
 * panel, "People also ask" and related searches when Google shows them. 1 credit a page.
 */
export function googleSearch(options: GoogleSearchOptions = {}): Tool<GoogleSearchInput, GoogleSearchResult> {
  const client = lazyClient(options);
  const max = options.maxResults ?? DEFAULT_MAX_RESULTS;
  return tool({
    description:
      'Search Google and get the results page as JSON: organic results (title, link, snippet), and when ' +
      'Google shows them, its AI Overview, knowledge panel, "People also ask" and related searches. ' +
      'Use it for current facts, to find pages, or to see what ranks on Google for a query.',
    inputSchema: z.object({ query, ...place(options), timeRange, page }),
    execute: async (input, { abortSignal }): Promise<GoogleSearchResult> => {
      const res = await client().search(
        input.query,
        compact({
          country: input.country ?? options.country ?? DEFAULT_COUNTRY,
          locale: input.locale ?? options.locale ?? DEFAULT_LOCALE,
          time_range: input.timeRange,
          safe: options.safe,
          start: startOf(input.page),
          signal: abortSignal,
        }),
      );
      const kg = res.knowledge_graph;
      const ov = res.ai_overview;
      const next = res.pagination?.next_start;
      return compact({
        query: input.query,
        results: (res.organic_results ?? []).slice(0, max).map((r) =>
          compact({
            position: r.position,
            title: r.title,
            link: r.link,
            displayedLink: r.displayed_link ?? undefined,
            snippet: r.snippet ?? undefined,
            date: r.date ?? undefined,
            source: r.source ?? undefined,
          }),
        ),
        aiOverview: ov?.text
          ? compact({ text: ov.text, sources: nonEmpty(ov.sources?.map((s) => ({ title: s.title, link: s.link }))) })
          : undefined,
        knowledgeGraph:
          kg && (kg.title || kg.description)
            ? compact({
                title: kg.title ?? undefined,
                subtitle: kg.subtitle ?? undefined,
                description: kg.description ?? undefined,
              })
            : undefined,
        peopleAlsoAsk: nonEmpty(
          res.related_questions?.map((q) =>
            compact({ question: q.question, snippet: q.snippet ?? undefined, link: q.link ?? undefined }),
          ),
        ),
        relatedSearches: nonEmpty(res.related_searches?.map((s) => s.query)),
        nextPage: typeof next === 'number' ? next / 10 + 1 : undefined,
        error: res.organic_success ? undefined : (res.error ?? 'Google returned no results for this query.'),
      });
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Google News

export type GoogleNewsOptions = ScrapeBeaverClientOptions & GoogleToolSettings;

export interface GoogleNewsInput {
  query: string;
  country?: string;
  locale?: string;
  timeRange?: TimeRange;
  page?: number;
}

export interface GoogleNewsResult {
  query: string;
  articles: {
    position: number;
    title: string;
    link: string;
    source?: string;
    /** As Google words it, e.g. "3 hours ago". */
    date?: string;
    /** ISO 8601, UTC. */
    publishedAt?: string;
    snippet?: string;
  }[];
  nextPage?: number;
}

/** Google News: recent articles with publisher and time. 1 credit. */
export function googleNews(options: GoogleNewsOptions = {}): Tool<GoogleNewsInput, GoogleNewsResult> {
  const client = lazyClient(options);
  const max = options.maxResults ?? DEFAULT_MAX_RESULTS;
  return tool({
    description:
      'Search Google News for recent articles: title, link, publisher, when it was published and a snippet. ' +
      'Use it for news, events and anything that happened recently.',
    inputSchema: z.object({ query, ...place(options), timeRange, page }),
    execute: async (input, { abortSignal }): Promise<GoogleNewsResult> => {
      const res = await client().news(
        input.query,
        compact({
          country: input.country ?? options.country ?? DEFAULT_COUNTRY,
          locale: input.locale ?? options.locale ?? DEFAULT_LOCALE,
          time_range: input.timeRange,
          safe: options.safe,
          start: startOf(input.page),
          signal: abortSignal,
        }),
      );
      const next = res.pagination?.next_start;
      return compact({
        query: input.query,
        articles: (res.news_results ?? []).slice(0, max).map((a) =>
          compact({
            position: a.position,
            title: a.title,
            link: a.link,
            source: a.source ?? undefined,
            date: a.date ?? undefined,
            publishedAt: a.published_at ?? undefined,
            snippet: a.snippet ?? undefined,
          }),
        ),
        nextPage: typeof next === 'number' ? next / 10 + 1 : undefined,
      });
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Google Images

export type GoogleImagesOptions = ScrapeBeaverClientOptions & GoogleToolSettings;

export interface GoogleImagesInput {
  query: string;
  country?: string;
  locale?: string;
  timeRange?: TimeRange;
}

export interface GoogleImagesResult {
  query: string;
  images: {
    position: number;
    title: string;
    /** The image file. */
    imageUrl?: string;
    /** The page the image is on. */
    pageUrl: string;
    source?: string;
    width?: number;
    height?: number;
  }[];
}

/** Google Images: image addresses with size and the page each is on. 2 credits. */
export function googleImages(options: GoogleImagesOptions = {}): Tool<GoogleImagesInput, GoogleImagesResult> {
  const client = lazyClient(options);
  const max = options.maxResults ?? DEFAULT_MAX_RESULTS;
  return tool({
    description:
      'Search Google Images: image URLs with their size, title and the page each image is on. ' +
      'Use it to find pictures, logos, product photos or diagrams.',
    inputSchema: z.object({ query, ...place(options), timeRange }),
    execute: async (input, { abortSignal }): Promise<GoogleImagesResult> => {
      const res = await client().images(
        input.query,
        compact({
          country: input.country ?? options.country ?? DEFAULT_COUNTRY,
          locale: input.locale ?? options.locale ?? DEFAULT_LOCALE,
          time_range: input.timeRange,
          safe: options.safe,
          signal: abortSignal,
        }),
      );
      return {
        query: input.query,
        images: (res.image_results ?? []).slice(0, max).map((i) =>
          compact({
            position: i.position,
            title: i.title,
            imageUrl: i.image ?? undefined,
            pageUrl: i.link,
            source: i.source ?? undefined,
            width: i.image_width ?? undefined,
            height: i.image_height ?? undefined,
          }),
        ),
      };
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Google Videos

export type GoogleVideosOptions = ScrapeBeaverClientOptions & GoogleToolSettings;

export interface GoogleVideosInput {
  query: string;
  country?: string;
  locale?: string;
  timeRange?: TimeRange;
  page?: number;
}

export interface GoogleVideosResult {
  query: string;
  videos: {
    position: number;
    title: string;
    link: string;
    /** The platform, e.g. "YouTube". */
    source?: string;
    channel?: string;
    date?: string;
    duration?: string;
    snippet?: string;
  }[];
  nextPage?: number;
}

/** Google Videos: videos with platform, channel, age and length. 1 credit. */
export function googleVideos(options: GoogleVideosOptions = {}): Tool<GoogleVideosInput, GoogleVideosResult> {
  const client = lazyClient(options);
  const max = options.maxResults ?? DEFAULT_MAX_RESULTS;
  return tool({
    description:
      'Search Google Videos: videos from YouTube and other platforms with title, link, channel, ' +
      'length, age and description. Use it to find tutorials, talks, reviews or clips.',
    inputSchema: z.object({ query, ...place(options), timeRange, page }),
    execute: async (input, { abortSignal }): Promise<GoogleVideosResult> => {
      const res = await client().videos(
        input.query,
        compact({
          country: input.country ?? options.country ?? DEFAULT_COUNTRY,
          locale: input.locale ?? options.locale ?? DEFAULT_LOCALE,
          time_range: input.timeRange,
          safe: options.safe,
          start: startOf(input.page),
          signal: abortSignal,
        }),
      );
      const next = res.pagination?.next_start;
      return compact({
        query: input.query,
        videos: (res.video_results ?? []).slice(0, max).map((v) =>
          compact({
            position: v.position,
            title: v.title,
            link: v.link,
            source: v.source ?? undefined,
            channel: v.channel ?? undefined,
            date: v.date ?? undefined,
            duration: v.duration ?? undefined,
            snippet: v.snippet ?? undefined,
          }),
        ),
        nextPage: typeof next === 'number' ? next / 10 + 1 : undefined,
      });
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Google AI Overview

export type GoogleAiOverviewOptions = ScrapeBeaverClientOptions & Pick<GoogleToolSettings, 'country' | 'locale'>;

export interface GoogleAiOverviewInput {
  query: string;
  country?: string;
  locale?: string;
}

export interface GoogleAiOverviewResult {
  query: string;
  /** Whether Google wrote an AI Overview for this query. */
  found: boolean;
  text?: string;
  /** The pages Google cites for it. */
  sources?: { title: string; link: string }[];
}

/** Google's AI Overview for a query, with the pages it cites. 1 credit. */
export function googleAiOverview(
  options: GoogleAiOverviewOptions = {},
): Tool<GoogleAiOverviewInput, GoogleAiOverviewResult> {
  const client = lazyClient(options);
  return tool({
    description:
      "Get Google's AI Overview for a query: the summary Google writes at the top of its results, " +
      'with the pages it cites. Use it to see what Google itself answers and which sites it trusts. ' +
      'Google writes one for many questions, not for every query.',
    inputSchema: z.object({
      query: query.describe('The question or query to get Google\'s AI Overview for.'),
      ...place(options),
    }),
    execute: async (input, { abortSignal }): Promise<GoogleAiOverviewResult> => {
      const res = await client().aiOverview(
        input.query,
        compact({
          country: input.country ?? options.country ?? DEFAULT_COUNTRY,
          locale: input.locale ?? options.locale ?? DEFAULT_LOCALE,
          signal: abortSignal,
        }),
      );
      const ov = res.ai_overview;
      if (!ov?.text) return { query: input.query, found: false };
      return compact({
        query: input.query,
        found: true,
        text: ov.text,
        sources: nonEmpty(ov.sources?.map((s) => ({ title: s.title, link: s.link }))),
      });
    },
  });
}

