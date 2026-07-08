/**
 * POST /api/push-video — accepts a video episode from the local pipeline.
 *
 * The pipeline on Bryan's Mac renders the talking-head/audiogram MP4 (see
 * podcast-pipeline/video_generator.py) and POSTs the raw bytes here AFTER the
 * audio episode has been pushed. The MP4 is stored in R2 (videos are far too
 * large for KV's 25 MiB value limit) and videoFilename/videoSize are attached
 * to the episode's entry in the episodes KV array.
 *
 * Auth: requires ?key=<CRON_SECRET> query param (same auth as push-episode).
 *
 * Query params:
 *   - key:      CRON_SECRET
 *   - filename: e.g. "episode-2026-07-06.mp4" — must match an existing
 *               episode's id (episode-<id>.mp4)
 *
 * Body: raw video/mp4 bytes (NOT base64 — Cloudflare's request body limit is
 * 100 MB and base64 would inflate the payload by a third).
 */
import type { APIRoute } from 'astro';

interface Episode {
  id: string;
  title: string;
  description: string;
  showNotes?: string;
  script?: string;
  filename: string;
  fileSize: number;
  pubDate: string;
  duration: number;
  categories: string[];
  videoFilename?: string;
  videoSize?: number;
}

const FILENAME_RE = /^episode-[A-Za-z0-9-]+\.mp4$/;

export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({ endpoint: 'push-video', method: 'POST required' }), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const headers = { 'Content-Type': 'application/json' };

  const runtime = (locals as any).runtime;
  const env = runtime?.env;
  const kv = env?.EPISODES_KV;
  const bucket = env?.VIDEOS_R2;

  if (!kv) {
    return new Response(JSON.stringify({ error: 'EPISODES_KV binding not available.' }), { status: 500, headers });
  }
  if (!bucket) {
    return new Response(JSON.stringify({
      error: 'VIDEOS_R2 binding not available. Video hosting is not activated yet — '
        + 'enable R2 on the Cloudflare account, run "wrangler r2 bucket create '
        + 'hennigans-huddle-videos", add the r2_buckets binding to wrangler.json '
        + '(see VIDEO-HOSTING.md), and redeploy.',
    }), { status: 500, headers });
  }

  // Auth check (same pattern as push-episode)
  const url = new URL(request.url);
  const cronSecret = env?.CRON_SECRET;
  if (cronSecret) {
    const key = url.searchParams.get('key');
    if (key !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers });
    }
  }

  const filename = url.searchParams.get('filename') || '';
  if (!FILENAME_RE.test(filename)) {
    return new Response(JSON.stringify({
      error: 'Invalid or missing "filename" query param (expected episode-<id>.mp4).',
    }), { status: 400, headers });
  }
  const id = filename.replace('episode-', '').replace('.mp4', '');

  // The video attaches to an existing episode — require it up front so a
  // mis-ordered push fails loudly instead of orphaning an R2 object.
  const episodes: Episode[] = (await kv.get('episodes', { type: 'json' })) || [];
  const episodeIndex = episodes.findIndex((ep) => ep.id === id);
  if (episodeIndex === -1) {
    return new Response(JSON.stringify({
      error: `No episode with id "${id}" in KV — push the audio episode first.`,
    }), { status: 404, headers });
  }

  if (!request.body) {
    return new Response(JSON.stringify({ error: 'Missing request body (raw MP4 bytes).' }), { status: 400, headers });
  }

  try {
    // Stream straight into R2 — a full-episode MP4 is too large to buffer.
    const object = await bucket.put(`videos/${filename}`, request.body, {
      httpMetadata: { contentType: 'video/mp4' },
    });

    const videoSize = object?.size ?? Number(request.headers.get('Content-Length') || 0);

    episodes[episodeIndex] = {
      ...episodes[episodeIndex],
      videoFilename: filename,
      videoSize,
    };
    await kv.put('episodes', JSON.stringify(episodes));

    // Log success (same non-critical pattern as push-episode)
    try {
      const logs: any[] = (await kv.get('generation_log', { type: 'json' })) || [];
      logs.unshift({
        jobId: `push-video-${id}`,
        status: 'complete',
        source: 'local-pipeline',
        timestamp: new Date().toISOString(),
        result: { videoFilename: filename, videoSize },
      });
      await kv.put('generation_log', JSON.stringify(logs.slice(0, 30)));
    } catch { /* non-critical */ }

    return new Response(JSON.stringify({
      ok: true,
      message: `Video published for episode ${id}`,
      id,
      videoFilename: filename,
      videoSize,
    }), { headers });
  } catch (err: any) {
    return new Response(JSON.stringify({
      error: `Video push failed: ${err?.message || 'Unknown error'}`,
    }), { status: 500, headers });
  }
};
