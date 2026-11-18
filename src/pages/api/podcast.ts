import type { APIRoute } from 'astro';
import { VOICES } from '../../lib/voices';

interface NewsItem {
  title: string;
  description: string;
  source: string;
  category: string;
}

interface FeedConfig {
  name: string;
  url: string;
}

interface Episode {
  id: string;
  title: string;
  description: string;
  showNotes: string;
  script: string;
  filename: string;
  fileSize: number;
  pubDate: string;
  duration: number;
  categories: string[];
}

const RSS_FEEDS: Record<string, { label: string; feeds: FeedConfig[] }> = {
  ai: {
    label: 'AI & Claude Code',
    feeds: [
      { name: 'AI - Claude/Anthropic', url: 'https://news.google.com/rss/search?q=Claude+Code+OR+Anthropic+Claude+OR+Claude+AI+agent+OR+Claude+Cowork&hl=en-US&gl=US&ceid=US:en' },
      { name: 'AI - General', url: 'https://news.google.com/rss/search?q=artificial+intelligence+capabilities+OR+AI+coding+assistant+OR+OpenAI+OR+Google+Gemini&hl=en-US&gl=US&ceid=US:en' },
      { name: 'AI - Industry', url: 'https://news.google.com/rss/search?q=AI+enterprise+adoption+OR+generative+AI+business+OR+AI+agent+framework&hl=en-US&gl=US&ceid=US:en' },
    ],
  },
  apple: {
    label: 'Apple',
    feeds: [
      { name: 'Apple', url: 'https://news.google.com/rss/search?q=Apple+iPhone+OR+Apple+macOS+OR+Apple+iOS+OR+Apple+WWDC+OR+Apple+Vision+Pro&hl=en-US&gl=US&ceid=US:en' },
      { name: '9to5Mac', url: 'https://9to5mac.com/feed/' },
      { name: 'MacRumors', url: 'https://feeds.macrumors.com/MacRumors-All' },
    ],
  },
  autodesk: {
    label: 'Graitec & Autodesk',
    feeds: [
      { name: 'Autodesk/Graitec', url: 'https://news.google.com/rss/search?q=Autodesk+OR+Graitec+OR+Revit+OR+BIM+software&hl=en-US&gl=US&ceid=US:en' },
      { name: 'AEC Tech', url: 'https://news.google.com/rss/search?q=construction+technology+OR+digital+twin+building+OR+AEC+software&hl=en-US&gl=US&ceid=US:en' },
    ],
  },
  nfl: {
    label: 'NFL',
    feeds: [
      { name: 'Detroit Lions', url: 'https://news.google.com/rss/search?q=Detroit+Lions+NFL&hl=en-US&gl=US&ceid=US:en' },
      { name: 'NFL News', url: 'https://news.google.com/rss/search?q=NFL+trade+OR+NFL+draft+OR+NFL+free+agency+OR+NFL+playoff&hl=en-US&gl=US&ceid=US:en' },
    ],
  },
  detroit_sports: {
    label: 'Detroit Sports',
    feeds: [
      { name: 'Detroit Pistons', url: 'https://news.google.com/rss/search?q=Detroit+Pistons+NBA&hl=en-US&gl=US&ceid=US:en' },
      { name: 'Detroit Red Wings', url: 'https://news.google.com/rss/search?q=Detroit+Red+Wings+NHL&hl=en-US&gl=US&ceid=US:en' },
      { name: 'Detroit Tigers', url: 'https://news.google.com/rss/search?q=Detroit+Tigers+MLB&hl=en-US&gl=US&ceid=US:en' },
    ],
  },
  college_sports: {
    label: 'College Sports',
    feeds: [
      { name: 'Ohio State Buckeyes Football', url: 'https://news.google.com/rss/search?q=Ohio+State+Buckeyes+football+OR+Ohio+State+Big+Ten&hl=en-US&gl=US&ceid=US:en' },
      { name: 'Dayton Flyers Basketball', url: 'https://news.google.com/rss/search?q=Dayton+Flyers+basketball+OR+Dayton+Flyers+NCAA+OR+Dayton+A-10&hl=en-US&gl=US&ceid=US:en' },
      { name: 'South Carolina Gamecocks Football', url: 'https://news.google.com/rss/search?q=South+Carolina+Gamecocks+football+OR+South+Carolina+SEC&hl=en-US&gl=US&ceid=US:en' },
    ],
  },
};

// VOICES is now imported from ../../lib/voices

const ELEVENLABS_VOICE_ID = 'smW9HWtDdL6aPelXioDK';

// --- Helpers ---

function extractTag(xml: string, tag: string): string {
  const cdataRegex = new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i');
  const cdataMatch = xml.match(cdataRegex);
  if (cdataMatch) return cdataMatch[1].trim();
  const tagRegex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const tagMatch = xml.match(tagRegex);
  if (tagMatch) return tagMatch[1].trim();
  return '';
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#\d+;/g, '').trim();
}

function parseRSSItems(xml: string, feedName: string, category: string): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
    const itemXml = match[1];
    let title = stripHtml(extractTag(itemXml, 'title'));
    const description = stripHtml(extractTag(itemXml, 'description'));
    const sourceTag = extractTag(itemXml, 'source');
    const source = sourceTag ? stripHtml(sourceTag) : feedName;
    const dashIndex = title.lastIndexOf(' - ');
    if (dashIndex > 20) title = title.substring(0, dashIndex);
    if (title) items.push({ title, description: description.slice(0, 300), source, category });
  }
  return items;
}

async function fetchFeed(url: string, name: string, category: string): Promise<NewsItem[]> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0'][Math.floor(Math.random() * 3)], 'Accept': 'application/rss+xml, application/xml, text/xml, */*' },
    });
    clearTimeout(timeout);
    if (!response.ok) return [];
    const xml = await response.text();
    return parseRSSItems(xml, name, category);
  } catch { return []; }
}

// --- KV-backed episode storage ---

async function readEpisodes(kv: any): Promise<Episode[]> {
  try {
    const data = await kv.get('episodes', { type: 'json' });
    return data || [];
  } catch { return []; }
}

// Previous episodes (1-40) used ephemeral filesystem storage and their audio was lost.
// We continue numbering from 41 onward with persistent KV storage.
const EPISODE_NUMBER_OFFSET = 40;

async function getNextEpisodeNumber(kv: any): Promise<number> {
  const episodes = await readEpisodes(kv);
  if (episodes.length === 0) return EPISODE_NUMBER_OFFSET + 1;
  let maxNum = 0;
  for (const ep of episodes) {
    const match = ep.title.match(/Ep\.\s*(\d+)/);
    if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
  }
  return maxNum > 0 ? maxNum + 1 : EPISODE_NUMBER_OFFSET + episodes.length + 1;
}

async function hasTodaysEpisode(kv: any): Promise<boolean> {
  const episodes = await readEpisodes(kv);
  const today = new Date().toISOString().slice(0, 10);
  return episodes.some(ep => ep.pubDate && new Date(ep.pubDate).toISOString().slice(0, 10) === today);
}

async function saveEpisode(kv: any, episode: Episode) {
  const episodes = await readEpisodes(kv);
  episodes.unshift(episode);
  await kv.put('episodes', JSON.stringify(episodes));
}

async function saveAudio(kv: any, filename: string, data: ArrayBuffer) {
  await kv.put(`audio:${filename}`, data);
}

// --- GET: return available voices ---
export const GET: APIRoute = async () => {
  const voiceList = Object.entries(VOICES).map(([id, name]) => ({ id, name }));
  return new Response(JSON.stringify(voiceList), {
    headers: { 'Content-Type': 'application/json' },
  });
};

// --- Job status helpers (KV-backed) ---

interface JobStatus {
  status: 'pending' | 'fetching_news' | 'generating_script' | 'generating_show_notes' | 'generating_audio' | 'publishing' | 'complete' | 'error';
  step?: string;
  progress?: string;
  result?: any;
  error?: string;
  startedAt: string;
  updatedAt: string;
}

async function setJobStatus(kv: any, jobId: string, update: Partial<JobStatus>) {
  const existing = await kv.get(`job:${jobId}`, { type: 'json' }) as JobStatus | null;
  const status: JobStatus = {
    ...existing,
    ...update,
    updatedAt: new Date().toISOString(),
  } as JobStatus;
  // Jobs expire after 1 hour
  await kv.put(`job:${jobId}`, JSON.stringify(status), { expirationTtl: 3600 });

  // Persist errors and completions to a non-expiring log for debugging.
  // This lets us diagnose why episodes are missing days after the fact.
  if (update.status === 'error' || update.status === 'complete') {
    try {
      const logs: any[] = (await kv.get('generation_log', { type: 'json' })) || [];
      logs.unshift({
        jobId,
        status: update.status,
        error: update.error || null,
        timestamp: new Date().toISOString(),
        result: update.status === 'complete' ? { title: update.result?.title, storiesCount: update.result?.storiesCount } : null,
      });
      // Keep last 30 entries
      await kv.put('generation_log', JSON.stringify(logs.slice(0, 30)));
    } catch { /* non-critical */ }
  }
}

async function getJobStatus(kv: any, jobId: string): Promise<JobStatus | null> {
  return kv.get(`job:${jobId}`, { type: 'json' });
}

// --- POST: start async generation job ---
export const POST: APIRoute = async ({ request, locals }) => {
  const headers = { 'Content-Type': 'application/json' };

  const runtime = (locals as any).runtime;
  const kv = runtime?.env?.EPISODES_KV;

  if (!kv) {
    return new Response(JSON.stringify({ error: 'EPISODES_KV binding not available.' }), { status: 500, headers });
  }

  try {
    const body = await request.json();
    const categories: string[] = body.categories || [];
    const voice: string = body.voice || 'elevenlabs-bryan';
    const force: boolean = body.force || false;

    if (!force && await hasTodaysEpisode(kv)) {
      return new Response(JSON.stringify({ message: 'Episode already exists for today. Pass "force": true to override.' }), { status: 200, headers });
    }

    if (categories.length === 0) {
      return new Response(JSON.stringify({ error: 'Please select at least one category.' }), { status: 400, headers });
    }

    const apiKey = runtime?.env?.ANTHROPIC_API_KEY || import.meta.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not configured.' }), { status: 500, headers });
    }

    const elevenLabsKey = runtime?.env?.ELEVENLABS_API_KEY || import.meta.env.ELEVENLABS_API_KEY || '';

    // Generate a unique job ID
    const jobId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await setJobStatus(kv, jobId, {
      status: 'pending',
      step: 'Starting podcast generation...',
      startedAt: new Date().toISOString(),
    });

    // Use a streaming response to keep the Worker alive during the full pipeline.
    // waitUntil only gives 30s after response — not enough for Claude API + TTS.
    // Streaming keeps the connection open → unlimited wall-clock time.
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    // Send jobId as the first line immediately
    writer.write(encoder.encode(JSON.stringify({ jobId }) + '\n'));

    // Run the pipeline inline, sending keep-alive pings every 15s
    (async () => {
      const keepAlive = setInterval(() => {
        writer.write(encoder.encode('\n')).catch(() => {});
      }, 15_000);
      try {
        await generatePodcastAsync(kv, jobId, categories, voice, apiKey, elevenLabsKey);
        writer.write(encoder.encode(JSON.stringify({ done: true }) + '\n')).catch(() => {});
      } catch (err: any) {
        console.error('Pipeline error:', err);
        writer.write(encoder.encode(JSON.stringify({ error: err?.message }) + '\n')).catch(() => {});
      } finally {
        clearInterval(keepAlive);
        writer.close().catch(() => {});
      }
    })();

    return new Response(readable, {
      headers: { 'Content-Type': 'application/x-ndjson', 'Access-Control-Allow-Origin': '*' },
    });

  } catch (error: any) {
    console.error('Podcast start error:', error);
    return new Response(JSON.stringify({ error: `Server error: ${error?.message || 'Unknown error'}` }), { status: 500, headers });
  }
};

// --- Stream Claude API response to avoid timeout ---
async function streamClaudeResponse(apiKey: string, prompt: string, maxTokens: number): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      stream: true,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('Claude API error:', response.status, errText);
    throw new Error(`AI generation failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  // Read the SSE stream and accumulate text deltas
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // keep incomplete line in buffer

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6).trim();
      if (data === '[DONE]') continue;
      try {
        const event = JSON.parse(data);
        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
          text += event.delta.text;
        }
        if (event.type === 'error') {
          throw new Error(`Claude stream error: ${event.error?.message || JSON.stringify(event.error)}`);
        }
      } catch (e: any) {
        if (e.message?.startsWith('Claude stream error')) throw e;
        // Skip unparseable lines (e.g. event: lines)
      }
    }
  }

  return text;
}

// --- Background generation pipeline ---
async function generatePodcastAsync(
  kv: any,
  jobId: string,
  categories: string[],
  voice: string,
  apiKey: string,
  elevenLabsKey: string,
) {
  try {
    // STEP 1: Fetch news
    await setJobStatus(kv, jobId, { status: 'fetching_news', step: 'Fetching latest news from RSS feeds...' });

    const fetchPromises: Promise<NewsItem[]>[] = [];
    const selectedLabels: string[] = [];
    for (const cat of categories) {
      const config = RSS_FEEDS[cat];
      if (!config) continue;
      selectedLabels.push(config.label);
      for (const feed of config.feeds) {
        fetchPromises.push(fetchFeed(feed.url, feed.name, config.label));
      }
    }
    // Sequential fetch with delay to avoid Google rate limiting
    const results: NewsItem[][] = [];
    for (const p of fetchPromises) {
      results.push(await p);
      await new Promise(r => setTimeout(r, 2000)); // 2s delay between feeds
    }
    const allItems = results.flat();
    const seen = new Set<string>();
    const uniqueItems = allItems.filter(item => {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    if (uniqueItems.length === 0) {
      await setJobStatus(kv, jobId, { status: 'error', error: 'Could not fetch news. Try again.' });
      return;
    }

    await setJobStatus(kv, jobId, {
      status: 'fetching_news',
      step: `Found ${uniqueItems.length} stories`,
      progress: `${uniqueItems.length} stories across ${selectedLabels.join(', ')}`,
    });

    // STEP 2: Generate script with Claude
    await setJobStatus(kv, jobId, { status: 'generating_script', step: 'Writing your podcast script with AI...' });

    const episodeNumber = await getNextEpisodeNumber(kv);
    const grouped: Record<string, NewsItem[]> = {};
    for (const item of uniqueItems) {
      if (!grouped[item.category]) grouped[item.category] = [];
      if (grouped[item.category].length < 10) grouped[item.category].push(item);
    }
    const newsText = Object.entries(grouped)
      .map(([category, items]) => {
        const list = items.map((item, i) => `  ${i + 1}. [${item.source}] ${item.title}\n     ${item.description || 'No description.'}`).join('\n');
        return `=== ${category.toUpperCase()} ===\n${list}`;
      }).join('\n\n');

    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const prompt = `You are Bryan Hennigan, host of "Hennigan's Huddle" — a daily news briefing that blends tech, sports, and industry insights with real personality and honest opinions.

WHO BRYAN IS (use to shape the voice — weave details in subtly, not all at once):
- Grew up in Detroit, Michigan. Blue-collar Midwest kid. Graduated from the University of Dayton (go Flyers).
- 15+ years in enterprise software — strategic account management in AEC/construction tech, PLM, Autodesk, Graitec. He's seen every buzzword cycle come and go and knows which ones are real.
- Now lives on Lake Murray, South Carolina with his big family. Traded Detroit winters for lake sunsets but kept every ounce of the Motor City edge.
- Founded Hen Solutions LLC — building AI-powered tools and content. He's not just covering AI, he's building with it every day.
- Middle-aged dad. Big family. Juggles work, kids, side hustles, and an unreasonable number of screens. Your listeners relate to this.
- Die-hard Detroit sports fan. Lions, Tigers, Pistons, Red Wings. Also bleeds Dayton Flyers basketball (alma mater) and Ohio State Buckeyes football.

PERSONALITY — THIS IS CRITICAL:
- Bryan has STRONG OPINIONS. He doesn't hedge. He tells you what he thinks and why. He calls out corporate BS, overhyped announcements, and vaporware. He also gets genuinely fired up when something is actually good.
- He's FUNNY. Dry humor, sarcasm, self-deprecating dad jokes, pop culture references. He sounds like the smartest, funniest guy at a tailgate, not a news anchor.
- He uses ADULT LANGUAGE naturally — damn, hell, bullshit, ass, pissed off. Like seasoning, not the main course. A well-placed "that's bullshit" is more effective than cursing every sentence. Never use anything beyond PG-13 level.
- He makes it PERSONAL. 1-2 subtle references per episode, max. Examples: "I'm sitting on the dock at Lake Murray reading this and I can't believe what I'm seeing," or "I've been selling software to GCs since before BIM was a thing — this is either going to change everything or change nothing," or "My oldest asked me to explain blockchain last night and honestly I think he understood it better than most CEOs."
- He CONNECTS with listeners. He's the sharp friend who reads everything so you don't have to. He respects your intelligence — no dumbing down, no corporate speak, no "synergizing our paradigm shift."

Generate a podcast script of approximately 1,800 words (MINIMUM 1,500 words — critical for episode length). MUST be at least 10 minutes at ~150 wpm. Target 10-15 minutes. Going past 15 minutes is fine but NEVER under 10.

Today's date: ${today}
Episode number: ${episodeNumber}

STRUCTURE & TIMING:
1. COLD OPEN (~15 seconds): Hit them with the most jaw-dropping or infuriating headline of the day. Make them lean in. Then transition to the greeting.
2. GREETING (~15 seconds): "Welcome to episode ${episodeNumber} of Hennigan's Huddle. I'm Bryan Hennigan, and today is ${today}." Quick preview of what's coming — make it sound like something they can't skip.
3. AI & TECHNOLOGY (~3-4 minutes): Lead with the biggest AI stories. Don't just report — give your TAKE. What's real? What's hype? Cover Claude, Anthropic, OpenAI, and emerging tools. Be opinionated. Go deep on the top 1-2 stories.
4. APPLE (~2 minutes): Apple news with personality. Not just specs — what does this mean for people who actually use this stuff?
5. GRAITEC & AUTODESK (~2 minutes): AEC industry tech — Revit, BIM, construction software. Connect it to real job sites and real workflows.
6. SPORTS ROUNDUP (~3-4 minutes): THIS IS WHERE YOU LET LOOSE. Opinionated, emotional, homer sports coverage. Hit the biggest stories:
   - NFL — Lead with the Detroit Lions (you bleed Honolulu Blue), but also cover major league-wide stories, trades, drama, and playoff implications. You're a football junkie, not just a Lions fan.
   - Detroit Tigers (MLB) — suffering builds character.
   - Detroit Pistons (NBA) — the rebuild, the hope, the pain.
   - Detroit Red Wings (NHL) — Original Six loyalty runs deep.
   - Ohio State Buckeyes Football (NCAA) — THE Ohio State. Big Ten pride.
   - University of Dayton Flyers Men's Basketball (NCAA) — alma mater, always rep the Flyers. A-10 conference coverage when relevant.
   - University of South Carolina Gamecocks Football (NCAA) — your adopted home team. You live in SC now, you've got skin in the game. SEC coverage when it matters.
   Include scores when available. Give each team 2-3 punchy sentences. Talk trash, show love, be a real fan. This isn't SportsCenter neutral — you grew up in Detroit, went to school in Dayton, and now live on Lake Murray in South Carolina. You've got loyalties in three states and no apologies.
7. SIGN-OFF (~30 seconds): "That's your huddle for ${today}." Maybe a parting joke or thought. "I'm Bryan Hennigan — have a great day, and I'll catch you tomorrow on Hennigan's Huddle."

FORMAT RULES (NON-NEGOTIABLE):
- Write ONLY spoken words. Zero stage directions, sound cues, brackets, or formatting marks.
- No markdown whatsoever — no #, *, ---, bold, headers, or bullet characters.
- Plain text paragraphs only, separated by blank lines.
- Short paragraphs (2-3 sentences) for natural speech pacing.
- Vary sentence length. Quick punches mixed with longer analytical riffs.

NEWS STORIES TO COVER:

${newsText}`;

    // Use streaming to avoid timeout — tokens arrive incrementally so the
    // connection stays alive for the entire generation (no 90s cliff).
    let script = await streamClaudeResponse(apiKey, prompt, 4000);

    if (!script) {
      await setJobStatus(kv, jobId, { status: 'error', error: 'AI script generation failed — no text returned.' });
      return;
    }

    let wordCount = script.split(/\s+/).length;

    // Enforce minimum word count — retry once if too short for 10+ minutes
    if (wordCount < 1500) {
      console.log(`Script too short (${wordCount} words). Retrying with stronger prompt...`);
      await setJobStatus(kv, jobId, { status: 'generating_script', step: `Script was ${wordCount} words — regenerating longer version...` });
      const retryScript = await streamClaudeResponse(
        apiKey,
        prompt + '\n\nIMPORTANT: Your previous attempt was only ' + wordCount + ' words. This episode MUST NEVER be under 10 minutes. Target 1,500-2,250 words (10-15 minutes at 150 wpm). Expand each section with more analysis, stronger opinions, more hot takes, deeper sports commentary, humor, and personal perspective. Add more personality — not filler. Do NOT summarize — elaborate and opine.',
        4000,
      );
      if (retryScript && retryScript.split(/\s+/).length > wordCount) {
        script = retryScript;
        wordCount = script.split(/\s+/).length;
        console.log(`Retry succeeded: ${wordCount} words`);
      }
    }
    const estimatedMinutes = Math.round(wordCount / 150);
    const title = `Ep. ${episodeNumber} — Hennigan's Huddle — ${today}`;

    // STEP 2b: Generate show notes
    await setJobStatus(kv, jobId, { status: 'generating_show_notes', step: 'Creating show notes...' });

    let showNotes = '';
    try {
      const summaryPrompt = `Given the following podcast script, generate concise show notes for a podcast episode listing. Format as plain text (no markdown).

Start with a 1-2 sentence episode overview, then list the key topics and takeaways.

Format:
[1-2 sentence overview of the episode]

Topics covered:
- [Topic 1]: [Key takeaway in 1 sentence]
- [Topic 2]: [Key takeaway in 1 sentence]
...

Keep it to 6-10 bullet points max. Be specific about what was discussed, not generic.

SCRIPT:
${script.slice(0, 6000)}`;

      const summaryController = new AbortController();
      const summaryTimeout = setTimeout(() => summaryController.abort(), 30_000);
      const summaryResponse = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: 'claude-haiku-4-5', max_tokens: 1024, messages: [{ role: 'user', content: summaryPrompt }] }),
        signal: summaryController.signal,
      });
      clearTimeout(summaryTimeout);

      if (summaryResponse.ok) {
        const summaryData: any = await summaryResponse.json();
        showNotes = summaryData.content?.[0]?.text || '';
      }
    } catch (e: any) {
      console.warn('Show notes error:', e?.message);
    }

    if (!showNotes) {
      showNotes = `Episode ${episodeNumber} of Hennigan's Huddle covering ${selectedLabels.join(', ')}. ${uniqueItems.length} stories in ~${estimatedMinutes} minutes.`;
    }

    // STEP 3: Generate audio
    await setJobStatus(kv, jobId, { status: 'generating_audio', step: 'Converting script to audio with your voice...' });

    let audioFilename = '';
    let audioFileSize = 0;
    let audioDuration = 0;
    let audioError = '';

    const cleanScript = script
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1')
      .replace(/^[-*_]{3,}\s*$/gm, '')
      .replace(/^[-*]\s+/gm, '')
      .replace(/^\d+\.\s+/gm, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_~`>]/g, '');

    try {
      if (voice === 'elevenlabs-bryan') {
        if (!elevenLabsKey) {
          throw new Error('ELEVENLABS_API_KEY not configured.');
        }
        const paragraphs = cleanScript.split('\n\n').filter((p: string) => p.trim());
        const chunks: string[] = [];
        let current = '';
        for (const para of paragraphs) {
          if ((current + '\n\n' + para).length > 2500 && current) {
            chunks.push(current.trim());
            current = para;
          } else {
            current = current ? current + '\n\n' + para : para;
          }
        }
        if (current.trim()) chunks.push(current.trim());

        const audioChunks: ArrayBuffer[] = [];

        for (let i = 0; i < chunks.length; i++) {
          await setJobStatus(kv, jobId, {
            status: 'generating_audio',
            step: `Generating audio chunk ${i + 1} of ${chunks.length}...`,
            progress: `${Math.round(((i) / chunks.length) * 100)}%`,
          });

          // Retry each chunk up to 3 times with exponential backoff.
          // ElevenLabs occasionally returns 429 (rate limit) or 500 (server error).
          let chunkAudio: ArrayBuffer | null = null;
          let lastChunkErr = '';
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              if (attempt > 0) {
                // Wait 2s, 5s before retries
                await new Promise(r => setTimeout(r, attempt === 1 ? 2000 : 5000));
              }
              // 64 kbps keeps episodes well under Cloudflare KV's 25MB value
              // limit (a long 37-min episode at 96 kbps hit 26.4MB and the KV
              // PUT failed with 413). 64 kbps is plenty for spoken-word voice.
              const elResponse = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}?output_format=mp3_44100_64`, {
                method: 'POST',
                headers: {
                  'xi-api-key': elevenLabsKey,
                  'Content-Type': 'application/json',
                  'Accept': 'audio/mpeg',
                },
                body: JSON.stringify({
                  text: chunks[i],
                  model_id: 'eleven_turbo_v2',
                  // 2026-07-02 (Bryan): lightened for playful humor delivery (stability 0.70->0.40, style 0.30->0.60). Keep in sync with digest_output.py / regen_voice.py / preview-voice.ts.
                  voice_settings: { stability: 0.40, similarity_boost: 0.85, style: 0.60 },
                }),
              });

              if (!elResponse.ok) {
                const errText = await elResponse.text();
                lastChunkErr = `ElevenLabs ${elResponse.status} on chunk ${i + 1}/${chunks.length} (attempt ${attempt + 1}): ${errText.slice(0, 200)}`;
                console.error(lastChunkErr);
                // 401/403 = bad API key, don't retry
                if (elResponse.status === 401 || elResponse.status === 403) break;
                continue;
              }

              chunkAudio = await elResponse.arrayBuffer();
              break; // Success
            } catch (fetchErr: any) {
              lastChunkErr = `ElevenLabs fetch error on chunk ${i + 1} (attempt ${attempt + 1}): ${fetchErr?.message || 'unknown'}`;
              console.error(lastChunkErr);
            }
          }

          if (!chunkAudio) {
            throw new Error(lastChunkErr || `ElevenLabs failed on chunk ${i + 1} after 3 attempts`);
          }

          audioChunks.push(chunkAudio);
        }

        const totalLength = audioChunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
        const combined = new Uint8Array(totalLength);
        let offset = 0;
        for (const chunk of audioChunks) {
          combined.set(new Uint8Array(chunk), offset);
          offset += chunk.byteLength;
        }

        const id = Date.now().toString(36);
        audioFilename = `episode-${id}.mp3`;

        // Cloudflare KV rejects values over 25MB (26,214,400 bytes). Catch an
        // oversized episode here with a clear message instead of a raw 413.
        // At 64 kbps this should never trigger for a normal 10-20 min episode.
        const KV_MAX_BYTES = 26_214_400;
        if (totalLength > KV_MAX_BYTES) {
          throw new Error(
            `Episode audio is ${(totalLength / 1024 / 1024).toFixed(1)}MB — over the ` +
            `25MB storage limit. The episode ran unusually long; try selecting fewer ` +
            `topics for a shorter briefing.`
          );
        }

        await saveAudio(kv, audioFilename, combined.buffer);

        audioFileSize = totalLength;
        const bytesPerSecond = 16000;
        audioDuration = Math.round(totalLength / bytesPerSecond);
        const wordBasedDuration = wordCount / 150 * 60;
        if (audioDuration > 2700 || audioDuration < 30) {
          audioDuration = Math.round(wordBasedDuration);
        }
      } else {
        throw new Error('Edge TTS is not available in Cloudflare Workers. Use "elevenlabs-bryan" voice.');
      }

      // STEP 4: Publish
      await setJobStatus(kv, jobId, { status: 'publishing', step: 'Publishing episode to feed...' });

      const id = audioFilename.replace('episode-', '').replace('.mp3', '');
      const episode: Episode = {
        id,
        title,
        description: `${uniqueItems.length} stories · ${selectedLabels.join(', ')} · ~${estimatedMinutes} min`,
        showNotes,
        script,
        filename: audioFilename,
        fileSize: audioFileSize,
        pubDate: new Date().toUTCString(),
        duration: audioDuration,
        categories: selectedLabels,
      };
      await saveEpisode(kv, episode);

    } catch (ttsErr: any) {
      console.error('TTS/publish error:', ttsErr?.message || ttsErr);
      audioError = ttsErr?.message || 'Audio generation failed';
    }

    // Mark job complete with full result
    await setJobStatus(kv, jobId, {
      status: audioError ? 'error' : 'complete',
      step: audioError ? 'Audio generation failed' : 'Episode published!',
      error: audioError || undefined,
      result: {
        script,
        title,
        categories: selectedLabels,
        generatedAt: new Date().toISOString(),
        storiesCount: uniqueItems.length,
        wordCount,
        estimatedMinutes,
        audioFilename,
        audioError,
        published: audioFilename !== '',
      },
    });

  } catch (error: any) {
    console.error('Background generation error:', error);
    await setJobStatus(kv, jobId, {
      status: 'error',
      error: `Server error: ${error?.message || 'Unknown error'}`,
    });
  }
}
