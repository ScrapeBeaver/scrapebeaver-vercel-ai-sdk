// The tools inside the AI SDK itself: a mock model calls a tool, the AI SDK runs it and sends the
// result back. Runs against whichever `ai` is installed (check.sh tries 5, 6 and 7).
import { generateText, stepCountIs } from 'ai';
import * as aiTest from 'ai/test';
import { describe, expect, it } from 'vitest';
import { askAiAssistant, googleSearch } from '../src/index.js';
import { llmTask, mockClient, organic, searchMetadata } from './helpers.js';

type Part = { type: 'text'; text: string } | { type: 'tool-call'; toolCallId: string; toolName: string; input: string };

/** A model that answers with the given parts, one turn after another, and records what it was sent. */
function mockModel(turns: Part[]) {
  const mocks = aiTest as Record<string, unknown>;
  const V3 = mocks.MockLanguageModelV3 as (new (o: object) => object) | undefined;
  const V2 = mocks.MockLanguageModelV2 as (new (o: object) => object) | undefined;
  const calls: { tools?: { name: string; inputSchema: Record<string, unknown> }[]; prompt: unknown }[] = [];
  let i = 0;
  const doGenerate = async (options: (typeof calls)[number]) => {
    calls.push(options);
    const part = turns[i++]!;
    const finish = part.type === 'tool-call' ? 'tool-calls' : 'stop';
    return V3
      ? {
          content: [part],
          finishReason: { unified: finish, raw: undefined },
          usage: {
            inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
            outputTokens: { total: 1, text: 1, reasoning: 0 },
          },
          warnings: [],
        }
      : { content: [part], finishReason: finish, usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, warnings: [] };
  };
  const Mock = V3 ?? V2;
  if (!Mock) throw new Error('ai/test has no mock language model');
  return { model: new Mock({ doGenerate }) as never, calls };
}

describe('in generateText', () => {
  it('a model calls googleSearch and gets the results back', async () => {
    const { client } = mockClient({
      body: {
        search_metadata: searchMetadata,
        search_parameters: {},
        search_information: {},
        organic_success: true,
        organic_results: organic(2),
        pagination: { current: 1, next_start: 10 },
      },
    });
    const { model, calls } = mockModel([
      { type: 'tool-call', toolCallId: 'c1', toolName: 'googleSearch', input: JSON.stringify({ query: 'acme' }) },
      { type: 'text', text: 'Acme is result 1.' },
    ]);
    const result = await generateText({
      model,
      prompt: 'What is Acme?',
      tools: { googleSearch: googleSearch({ client }) },
      stopWhen: stepCountIs(3),
    });

    expect(result.text).toBe('Acme is result 1.');
    const schema = calls[0]!.tools![0]!.inputSchema;
    expect(schema).toMatchObject({ type: 'object', required: ['query'] });
    expect(Object.keys(schema.properties as object).sort()).toEqual(['country', 'locale', 'page', 'query', 'timeRange']);
    expect(result.steps[0]!.toolResults[0]!.output).toMatchObject({ query: 'acme', nextPage: 2 });
    expect(JSON.stringify(calls[1]!.prompt)).toContain('https://example.com/1');
  });

  it('a model asks an AI assistant', async () => {
    const { client } = mockClient({
      body: llmTask({
        status: 'completed',
        engine: 'gemini',
        answer: { markdown: 'Pipedrive.', text: 'Pipedrive.', model: null, web_search: true },
        credits_charged: 2,
      }),
    });
    const { model, calls } = mockModel([
      {
        type: 'tool-call',
        toolCallId: 'c1',
        toolName: 'askAiAssistant',
        input: JSON.stringify({ prompt: 'best crm', engine: 'gemini' }),
      },
      { type: 'text', text: 'Gemini says Pipedrive.' },
    ]);
    const result = await generateText({
      model,
      prompt: 'What does Gemini recommend?',
      tools: { askAiAssistant: askAiAssistant({ client }) },
      stopWhen: stepCountIs(3),
    });
    expect(result.text).toBe('Gemini says Pipedrive.');
    expect(calls[0]!.tools![0]!.inputSchema).toMatchObject({ required: ['prompt'] });
    expect(result.steps[0]!.toolResults[0]!.output).toMatchObject({ engine: 'gemini', answer: 'Pipedrive.' });
  });
});
