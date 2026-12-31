# ScrapeBeaver tools for the Vercel AI SDK

Give your [AI SDK](https://ai-sdk.dev) agent live Google results and the answers ChatGPT, Gemini
and Meta AI give people, through the [ScrapeBeaver API](https://scrapebeaver.com): Google Search,
News, Images, Videos and AI Overview as compact JSON, and an assistant's answer with the sources
it cited. Works with AI SDK 5, 6 and 7, any model.

```bash
npm install @scrapebeaver/ai-sdk
```

Get a key at [scrapebeaver.com/account](https://scrapebeaver.com/account) (free plan: 100 credits a
month, sign in with Google, no card) and set `SCRAPEBEAVER_API_KEY`.

```ts
import { askAiAssistant, googleNews, googleSearch } from '@scrapebeaver/ai-sdk';
import { generateText, stepCountIs } from 'ai';

const { text } = await generateText({
  model: 'openai/gpt-5-mini',
  prompt: 'Which CRM do Google and ChatGPT recommend for a small sales team? Cite sources.',
  tools: {
    googleSearch: googleSearch(),
    googleNews: googleNews(),
    askAiAssistant: askAiAssistant(),
  },
  stopWhen: stepCountIs(6),
});
```

## Tools

| Tool | What the model gets | Credits |
|---|---|---|
| `googleSearch()` | Organic results, and when Google shows them its AI Overview, knowledge panel, "People also ask", related searches | 1 a page |
| `googleNews()` | Articles with publisher, date and snippet | 1 |
| `googleImages()` | Image URLs with size and the page each is on | 2 |
| `googleVideos()` | Videos with platform, channel, length and age | 1 |
| `googleAiOverview()` | Google's AI Overview for a query and the pages it cites | 1 |
| `askAiAssistant()` | ChatGPT, Gemini or Meta AI's answer (Markdown) and its sources, cited or not | 2 an answer |

The model chooses `query`, `country`, `locale`, `timeRange` and `page` (`prompt` and `engine` for
`askAiAssistant`). You set defaults and limits when you create a tool:

```ts
googleSearch({
  apiKey: 'psk_...',  // default: SCRAPEBEAVER_API_KEY
  country: 'GB',      // default: 'US'
  locale: 'en-GB',    // default: 'en'
  safe: 'strict',     // default: off
  maxResults: 5,      // results given to the model, default 10
});

askAiAssistant({ engine: 'gemini', timeout: 180_000 }); // default: 'chatgpt', 4 minutes
```

An assistant usually answers in 10 to 90 seconds; the tool waits for it and only an answer is
charged. Errors (a wrong key, no credits left) reach the model as the tool's error. To share one
client, its retries and its `fetch`, pass `client: new ScrapeBeaver({ ... })` from the
[`scrapebeaver`](https://www.npmjs.com/package/scrapebeaver) SDK.

## Example: a research agent

[`examples/agent.ts`](examples/agent.ts) is a small agent: the model decides which tools to call,
reads what they return and answers with links, and each call is printed as it happens. Pick the
model with `MODEL`: a local one through [Ollama](https://ollama.com), or OpenAI or Anthropic.

```bash
npm install && npm run build   # in a clone of this repository
export SCRAPEBEAVER_API_KEY=psk_...
MODEL=ollama:llama3.1:8b node examples/agent.ts "What happened in tech news this week?"
MODEL=openai:gpt-5-mini node examples/agent.ts "..."          # OPENAI_API_KEY
MODEL=anthropic:claude-sonnet-5-5 node examples/agent.ts "..." # ANTHROPIC_API_KEY
```

```
6.9s → googleNews({"query":"tech news this week","timeRange":"week",...})
6.9s ← googleNews: {"query":"tech news this week","articles":[{"title":"Wall St Week Ahead...
This week in tech news: ...
```

Small local models call tools more reliably at temperature 0, which the example sets for Ollama.

## Links

[Docs](https://scrapebeaver.com/docs) · [API keys](https://scrapebeaver.com/account) ·
[Example](examples/agent.ts) · Questions: dev@scrapebeaver.com · MIT License
