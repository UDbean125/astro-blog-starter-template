/**
 * GET /api/videos/<episode-....mp4> — streams a video episode from R2.
 *
 * Range-aware so the <video> element and podcast apps can seek. Mirrors the
 * audio route (/api/episodes/[...file]) but reads from the VIDEOS_R2 bucket
 * instead of KV, streaming the body rather than buffering it.
 */
import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, request, locals }) => {
  const filename = params.file;
  if (!filename || !filename.endsWith('.mp4')) {
    return new Response('Not found', { status: 404 });
  }

  const safe = filename.split('/').pop() || filename;

  const runtime = (locals as any).runtime;
  const bucket = runtime?.env?.VIDEOS_R2;

  if (!bucket) {
    return new Response('Video storage not configured', { status: 500 });
  }

  const key = `videos/${safe}`;

  // Prevent Cloudflare CDN from caching video (it strips Range headers)
  const noCdnCache = {
    'CDN-Cache-Control': 'no-store',
    'CF-Cache-Status': 'DYNAMIC',
  };

  const head = await bucket.head(key);
  if (!head) {
    return new Response('Not found', { status: 404 });
  }
  const totalSize = head.size;

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
    if (match && (match[1] || match[2])) {
      let start: number;
      let end: number;
      if (match[1]) {
        start = parseInt(match[1], 10);
        end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
      } else {
        // Suffix range: bytes=-N (last N bytes)
        const suffix = Math.min(parseInt(match[2], 10), totalSize);
        start = totalSize - suffix;
        end = totalSize - 1;
      }
      if (start >= totalSize || start > end) {
        return new Response('Range not satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${totalSize}` },
        });
      }

      const length = end - start + 1;
      const object = await bucket.get(key, { range: { offset: start, length } });
      if (!object) {
        return new Response('Not found', { status: 404 });
      }

      return new Response(object.body, {
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': length.toString(),
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-cache',
          ...noCdnCache,
        },
      });
    }
  }

  const object = await bucket.get(key);
  if (!object) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(object.body, {
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': totalSize.toString(),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
      ...noCdnCache,
    },
  });
};
