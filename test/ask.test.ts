import { describe, expect, it } from 'vitest';
import { askAiAssistant } from '../src/index.js';
import { callOptions, exec, llmTask, mockClient } from './helpers.js';

const answered = llmTask({
  status: 'completed',
  outcome: 'answered',
  completed_at: '2026-12-13T10:01:00Z',
  answer: { markdown: '**HubSpot** or Pipedrive.', text: 'HubSpot or Pipedrive.', model: 'gpt-5', web_search: true },
  sources: [
    { position: 1, url: 'https://crm.test/best', title: 'Best CRMs', domain: 'crm.test', cited: true },
    { position: 2, url: 'https://other.test', title: null, domain: 'other.test', cited: false },
  ],
  credits_charged: 2,
});

describe('askAiAssistant', () => {
  it('creates the task with a short wait, then reads it until it has finished', async () => {
    const { client, sent } = mockClient({ body: llmTask() }, { body: llmTask() }, { body: answered });
    const out = await exec(askAiAssistant({ client }))({ prompt: 'best crm' }, callOptions());

    expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'POST /v1/llm/chatgpt/tasks',
      'GET /v1/llm/tasks/task_1',
      'GET /v1/llm/tasks/task_1',
    ]);
    // Every wait stays well under the ~50 s at which the API's front cuts a request.
    expect(sent[0]!.body).toEqual({ prompt: 'best crm', wait_seconds: 25 });
    expect(sent[0]!.headers['Idempotency-Key']).toBeTruthy();
    expect(sent[1]!.query.get('wait_seconds')).toBe('25');
    expect(out).toEqual({
      engine: 'chatgpt',
      status: 'completed',
      answer: '**HubSpot** or Pipedrive.',
      sources: [
        { position: 1, url: 'https://crm.test/best', title: 'Best CRMs', cited: true },
        { position: 2, url: 'https://other.test', cited: false },
      ],
      taskId: 'task_1',
    });
  });

  it('asks the engine the model chose, else the configured one', async () => {
    const { client, sent } = mockClient({ body: { ...answered, engine: 'gemini' } }, { body: { ...answered, engine: 'meta_ai' } });
    const tool = askAiAssistant({ client, engine: 'gemini' });
    await exec(tool)({ prompt: 'hi' }, callOptions());
    await exec(tool)({ prompt: 'hi', engine: 'meta_ai' }, callOptions());
    expect(sent.map((s) => s.path)).toEqual(['/v1/llm/gemini/tasks', '/v1/llm/meta_ai/tasks']);
  });

  it('reports a failed task with its reason', async () => {
    const { client } = mockClient({
      body: llmTask({
        status: 'failed',
        outcome: 'engine_error',
        error: { code: 'engine_error', message: 'The assistant did not answer.', retryable: true },
      }),
    });
    const out = await exec(askAiAssistant({ client }))({ prompt: 'x' }, callOptions());
    expect(out).toEqual({ engine: 'chatgpt', status: 'failed', taskId: 'task_1', error: 'The assistant did not answer.' });
  });

  it('gives the unfinished task back when its timeout runs out', async () => {
    const { client, sent } = mockClient({ body: llmTask({ status: 'queued' }) });
    const out = await exec(askAiAssistant({ client, timeout: 900 }))({ prompt: 'x' }, callOptions());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({ wait_seconds: 0 });
    expect(out).toMatchObject({ status: 'queued', taskId: 'task_1' });
    expect(out.error).toMatch(/not answered yet/);
  });
});
