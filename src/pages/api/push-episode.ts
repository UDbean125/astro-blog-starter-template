/**
 * POST /api/push-episode — accepts an episode from the local pipeline.
 *
 * The unified Hennigan's Huddle pipeline generates episodes on Bryan's Mac
 * (no timeout constraints) and pushes them here for serving via the
 * Cloudflare Worker's feed and audio endpoints.
 *
 * Auth: requires ?key=<CRON_SECRET> query param.
 *
 * Body: JSON with:
 *   - audioBase64: string  — base64-encoded MP3 file
 *   - metadata: object     — episode metadata
 *
 * Metadata shape:
 * {
 *   title: string,
 *   description: string,
 *   showNotes?: string,
 *   script?: string,
 *   filename: string,        // e.g. "episode-2026-05-03.mp3"
 *   duration: number,        // seconds
 *   categories?: string[],
 *   pubDate?: string,        // optional RFC-822/ISO date. If provided, the
 *                            // episode keeps this date instead of "now".
 *                            // Required when re-pushing a back-dated episode
 *                            // (e.g. fixing a wrong-voice back-catalog episode)
 *                            // so it replaces the original rather than
 *                            // creating a duplicate.
 * }
 */
import type { APIRoute } from 'astro';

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

// Also export GET so Astro registers the route
export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({ endpoint: 'push-episode', method: 'POST required' }), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const headers = { 'Content-Type': 'application/json' };

  const runtime = (locals as any).runtime;
  const env = runtime?.env;
  const kv = env?.EPISODES_KV;

  if (!kv) {
    return new Response(JSON.stringify({ error: 'EPISODES_KV binding not available.' }), { status: 500, headers });
  }

  // Auth check
  const cronSecret = env?.CRON_SECRET;
  if (cronSecret) {
    const url = new URL(request.url);
    const key = url.searchParams.get('key');
    if (key !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
    }
  }

  try {
    const body = await request.json();
    const { audioBase64, metadata: meta } = body;

    if (!audioBase64) {
      return new Response(JSON.stringify({ error: 'Missing "audioBase64" in request body.' }), { status: 400, headers });
    }
    if (!meta) {
      return new Response(JSON.stringify({ error: 'Missing "metadata" in request body.' }), { status: 400, headers });
    }

    const filename = meta.filename || `episode-${Date.now().toString(36)}.mp3`;
    const id = filename.replace('episode-', '').replace('.mp3', '');

    // Resolve the publication date. If the caller supplies an explicit pubDate
    // (re-push of a back-dated episode), honour it so the episode keeps its
    // original date. Otherwise default to now (normal daily publish).
    let pubDate = new Date().toUTCString();
    if (meta.pubDate) {
      const parsed = new Date(meta.pubDate);
      if (!isNaN(parsed.getTime())) {
        pubDate = parsed.toUTCString();
      }
    }

    // Decode base64 audio
    const binaryString = atob(audioBase64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const audioBuffer = bytes.buffer;

    // Store audio in KV
    await kv.put(`audio:${filename}`, audioBuffer);

    // Build episode object
    const episode: Episode = {
      id,
      title: meta.title || `Hennigan's Huddle`,
      description: meta.description || '',
      showNotes: meta.showNotes || meta.description || '',
      script: meta.script || '',
      filename,
      fileSize: audioBuffer.byteLength,
      pubDate,
      duration: meta.duration || Math.round(audioBuffer.byteLength / 16000),
      categories: meta.categories || [],
    };

    // Add to episodes array (prepend)
    const episodes: Episode[] = (await kv.get('episodes', { type: 'json' })) || [];

    // Deduplicate by the episode's stable id (the date, e.g. "2026-05-19"),
    // NOT by "today". Keying off id means a re-push of a back-dated episode
    // REPLACES the original entry instead of creating a duplicate. Fallback:
    // also drop any entry with the same filename.
    const filtered = episodes.filter((ep: Episode) => {
      return ep.id !== id && ep.filename !== filename;
    });

    filtered.unshift(episode);

    // Keep the list ordered newest-first by pubDate so a re-pushed back-dated
    // episode lands in its correct chronological slot, not at the top.
    filtered.sort((a: Episode, b: Episode) => {
      const ta = new Date(a.pubDate).getTime();
      const tb = new Date(b.pubDate).getTime();
      return (isNaN(tb) ? 0 : tb) - (isNaN(ta) ? 0 : ta);
    });

    await kv.put('episodes', JSON.stringify(filtered));

    // Log success
    try {
      const logs: any[] = (await kv.get('generation_log', { type: 'json' })) || [];
      logs.unshift({
        jobId: `push-${id}`,
        status: 'complete',
        source: 'local-pipeline',
        timestamp: new Date().toISOString(),
        result: { title: episode.title, fileSize: audioBuffer.byteLength },
      });
      await kv.put('generation_log', JSON.stringify(logs.slice(0, 30)));
    } catch { /* non-critical */ }

    return new Response(JSON.stringify({
      ok: true,
      message: `Episode published: ${episode.title}`,
      id: episode.id,
      filename: episode.filename,
      fileSize: audioBuffer.byteLength,
    }), { headers });

  } catch (err: any) {
    return new Response(JSON.stringify({
      error: `Push failed: ${err?.message || 'Unknown error'}`,
    }), { status: 500, headers });
  }
};
