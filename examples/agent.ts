// A small research agent: the model decides which ScrapeBeaver tools to call, reads what they
// return, and answers with links. Every tool call is printed as it happens.
//
//   npm install @scrapebeaver/ai-sdk ai zod @ai-sdk/openai @ai-sdk/anthropic
//   export SCRAPEBEAVER_API_KEY=psk_...
//
//   MODEL=ollama:llama3.1:8b node agent.ts "What changed in the Vercel AI SDK this month?"
//   MODEL=openai:gpt-5-mini node agent.ts "..."          (needs OPENAI_API_KEY)
//   MODEL=anthropic:claude-sonnet-5-5 node agent.ts "..." (needs ANTHROPIC_API_KEY)
//
// Ollama is reached through its OpenAI-compatible endpoint (OLLAMA_BASE_URL, default
// http://localhost:11434/v1); pick a model that supports tool calling.
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { askAiAssistant, googleNews, googleSearch } from '@scrapebeaver/ai-sdk';
import { generateText, stepCountIs } from 'ai';

function model(spec: string) {
  const [provider = '', ...rest] = spec.split(':');
  const id = rest.join(':');
  switch (provider) {
    case 'ollama':
      return createOpenAI({
        baseURL: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434/v1',
        apiKey: 'ollama', // Ollama ignores it, the provider wants one
      }).chat(id || 'llama3.1:8b');
    case 'openai':
      return createOpenAI().chat(id || 'gpt-5-mini');
    case 'anthropic':
      return createAnthropic()(id || 'claude-sonnet-5-5');
    default:
      throw new Error(`MODEL must be ollama:<model>, openai:<model> or anthropic:<model>, not "${spec}"`);
  }
}

const started = Date.now();
const at = () => `${((Date.now() - started) / 1000).toFixed(1)}s`;
const short = (value: unknown, max = 240) => {
  const text = JSON.stringify(value) ?? '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const question =
  process.argv.slice(2).join(' ') ||
  'What is new in the Vercel AI SDK this month? Search Google and the news, then answer with links.';
const modelSpec = process.env.MODEL ?? 'ollama:llama3.1:8b';

const { text, steps, totalUsage } = await generateText({
  model: model(modelSpec),
  system:
    'You answer questions about the current web. Use the tools to look things up before you ' +
    'answer, then answer only from what they returned and cite the links you used. ' +
    `Today is ${new Date().toISOString().slice(0, 10)}.`,
  prompt: question,
  tools: {
    googleSearch: googleSearch({ maxResults: 5 }), // fewer results keep small local models in context
    googleNews: googleNews({ maxResults: 5 }),
    askAiAssistant: askAiAssistant(),
  },
  stopWhen: stepCountIs(5),
  // Small local models call tools far more reliably without sampling noise.
  temperature: modelSpec.startsWith('ollama') ? 0 : undefined,
  onStepFinish({ content }) {
    for (const part of content) {
      if (part.type === 'tool-call') console.log(`${at()} → ${part.toolName}(${short(part.input)})`);
      if (part.type === 'tool-result') console.log(`${at()} ← ${part.toolName}: ${short(part.output)}`);
      if (part.type === 'tool-error') console.log(`${at()} ✗ ${part.toolName}: ${String(part.error)}`);
    }
  },
});

console.log(`\n${text}\n`);
console.log(`${modelSpec}: ${steps.length} steps in ${at()}, ${totalUsage.totalTokens ?? '?'} tokens`);
