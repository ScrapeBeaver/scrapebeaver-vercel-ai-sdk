import type { Tool } from 'ai';
import { ScrapeBeaver } from 'scrapebeaver';

export interface Sent {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown> | undefined;
  headers: Record<string, string>;
}

type Reply = { status?: number; body: unknown } | ((sent: Sent) => { status?: number; body: unknown });

/**
 * A client whose HTTP layer is a list of replies, one per request, in order. Nothing leaves the
 * process: every request is recorded in `sent`.
 */
export function mockClient(...replies: Reply[]) {
  const sent: Sent[] = [];
  const queue = [...replies];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    if (init.signal?.aborted) throw init.signal.reason ?? new DOMException('aborted', 'AbortError');
    const s: Sent = {
      method: init.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)),
    };
    sent.push(s);
    const next = queue.shift();
    if (!next) throw new Error(`unexpected request ${s.method} ${s.path}`);
    const reply = typeof next === 'function' ? next(s) : next;
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const client = new ScrapeBeaver({ apiKey: 'psk_test', fetch: fetch as typeof globalThis.fetch, maxRetries: 0 });
  return { client, sent };
}

/** What `execute` gets from the AI SDK besides the input. */
export const callOptions = (abortSignal?: AbortSignal) =>
  ({ toolCallId: 'call_1', messages: [], abortSignal, context: {} }) as never;

export const searchMetadata = { id: 'srch_1', status: 'Success' };

export function organic(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    position: i + 1,
    title: `Result ${i + 1}`,
    link: `https://example.com/${i + 1}`,
    displayed_link: `https://example.com › ${i + 1}`,
    snippet: `Snippet ${i + 1}`,
    snippet_highlighted_words: [],
    date: null,
    source: null,
  }));
}

export function llmTask(over: Record<string, unknown> = {}) {
  return {
    id: 'task_1',
    engine: 'chatgpt',
    country: 'US',
    prompt: 'best crm',
    tag: null,
    status: 'running',
    outcome: null,
    created_at: '2026-12-13T10:00:00Z',
    completed_at: null,
    answer: null,
    sources: [],
    credits_charged: 0,
    receipt: null,
    error: null,
    ...over,
  };
}

/** Runs a tool as the AI SDK would, and gives its result. */
export const exec =
  <I, O>(tool: Tool<I, O>) =>
  async (input: I, options: never = callOptions()): Promise<O> =>
    (await tool.execute!(input, options)) as O;
