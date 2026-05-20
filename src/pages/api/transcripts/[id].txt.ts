/**
 * DEPRECATED — this file kept for backward compatibility.
 * The [...id].ts catch-all route now handles all transcript requests.
 * This .txt.ts pattern was silently failing with the Cloudflare adapter.
 */
import type { APIRoute } from 'astro';

// Redirect to the catch-all handler which strips .txt and serves the transcript
export const GET: APIRoute = async ({ params, redirect }) => {
  const episodeId = params.id || '';
  return redirect(`/api/transcripts/${episodeId}`, 301);
};
