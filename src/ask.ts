import { tool, type Tool } from 'ai';
import type { LlmTask } from 'scrapebeaver';
import { z } from 'zod';
import { compact, lazyClient, nonEmpty, type ScrapeBeaverClientOptions } from './client.js';

export const AI_ASSISTANTS = ['chatgpt', 'gemini', 'meta_ai'] as const;
export type AiAssistant = (typeof AI_ASSISTANTS)[number];

export interface AskAiAssistantOptions extends ScrapeBeaverClientOptions {
  /** The assistant asked when the model does not choose one. Default `"chatgpt"`. */
  engine?: AiAssistant;
  /** How long to wait for the answer, in milliseconds. Default 240 000 (4 minutes). */
  timeout?: number;
}

export interface AskAiAssistantInput {
  prompt: string;
  engine?: AiAssistant;
}

export interface AskAiAssistantResult {
  engine: string;
  /** `completed`, or `queued`/`running` when the answer did not come in time, or `failed`/`expired`. */
  status: string;
  /** The assistant's answer, as Markdown. */
  answer?: string;
  /** The pages the assistant looked at; `cited` marks the ones its answer cites. */
  sources?: { position: number; url: string; title?: string; cited: boolean }[];
  /** The task's id: `GET /v1/llm/tasks/{id}` reads it later. */
  taskId: string;
  error?: string;
}

// The API's front cuts a request at about 50 s, and an answer can take longer than that: the
// task is created with a short wait, then read with short waits until it has finished.
const CREATE_WAIT_S = 25;
const GET_WAIT_S = 25;
const DEFAULT_TIMEOUT_MS = 240_000;
const UNFINISHED = new Set(['queued', 'running']);

/**
 * Ask ChatGPT, Gemini or Meta AI a question as a user of its web app would, and get its answer
 * with the sources it used. 2 credits an answer; a failed or expired task costs nothing.
 */
export function askAiAssistant(options: AskAiAssistantOptions = {}): Tool<AskAiAssistantInput, AskAiAssistantResult> {
  const client = lazyClient(options);
  const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
  return tool({
    description:
      'Ask a consumer AI assistant (ChatGPT, Gemini or Meta AI) a question, as a person would in its app, ' +
      'and get its answer with the web sources it used and cited. Use it to see what these assistants ' +
      'tell people about a topic, brand or product. An answer usually takes 20 to 90 seconds.',
    inputSchema: z.object({
      prompt: z.string().min(1).max(4000).describe('The question or message to send to the assistant.'),
      engine: z
        .enum(AI_ASSISTANTS)
        .optional()
        .describe(`Which assistant to ask. Default: "${options.engine ?? 'chatgpt'}".`),
    }),
    execute: async (input, { abortSignal }): Promise<AskAiAssistantResult> => {
      const engine = input.engine ?? options.engine ?? 'chatgpt';
      const deadline = Date.now() + timeout;
      const left = () => Math.floor((deadline - Date.now()) / 1000);
      const llm = client().llm;
      let task = await llm.create(engine, input.prompt, {
        waitSeconds: Math.max(0, Math.min(CREATE_WAIT_S, left())),
        signal: abortSignal,
      });
      while (UNFINISHED.has(task.status) && left() >= 1) {
        task = await llm.get(task, { waitSeconds: Math.min(GET_WAIT_S, left()), signal: abortSignal });
      }
      return toResult(task);
    },
  });
}

function toResult(task: LlmTask): AskAiAssistantResult {
  let error: string | undefined;
  if (task.error) error = task.error.message;
  else if (UNFINISHED.has(task.status)) error = 'The assistant had not answered yet when the tool stopped waiting.';
  return compact({
    engine: task.engine,
    status: task.status,
    answer: task.answer?.markdown || task.answer?.text || undefined,
    sources: nonEmpty(
      task.sources?.map((s) => compact({ position: s.position, url: s.url, title: s.title ?? undefined, cited: s.cited })),
    ),
    taskId: task.id,
    error,
  });
}
