/**
 * GET /api/transcripts/{episodeId} — serve episode transcript as plain text.
 *
 * Apple Podcasts fetches this URL from the <podcast:transcript> tag in the RSS feed.
 * Uses a catch-all route ([...id]) to avoid Astro content-negotiation issues
 * with the Cloudflare adapter — the previous [id].txt.ts pattern was silently
 * failing (404) because the adapter didn't register extension-based routes.
 *
 * Handles both /api/transcripts/2026-05-12 and /api/transcripts/2026-05-12.txt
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
}

export const GET: APIRoute = async ({ params, locals }) => {
  let episodeId = params.id;
  if (!episodeId) {
    return new Response('Not found', { status: 404 });
  }

  // Strip .txt extension if present (feed URLs may include it)
  episodeId = episodeId.replace(/\.txt$/, '');

  const runtime = (locals as any).runtime;
  const kv = runtime?.env?.EPISODES_KV;

  if (!kv) {
    return new Response('Storage not configured', { status: 500 });
  }

  // Find the episode in the episodes list
  let episodes: Episode[] = [];
  try {
    episodes = (await kv.get('episodes', { type: 'json' })) || [];
  } catch {
    return new Response('Error reading episodes', { status: 500 });
  }

  const episode = episodes.find(ep => ep.id === episodeId);
  if (!episode || !episode.script) {
    return new Response('Transcript not available for this episode', { status: 404 });
  }

  return new Response(episode.script, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
      'Access-Control-Allow-Origin': '*',
    },
  });
};
