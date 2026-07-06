/**
 * GET /api/video-feed.xml — RSS feed for the VIDEO edition of Hennigan's Huddle.
 *
 * Same episode data as /api/feed.xml but with video/mp4 enclosures served
 * from R2. Only episodes that have a video attached appear here, so the feed
 * stays valid even while the back catalog is audio-only. Subscribe in a
 * video-capable podcast app (Apple Podcasts supports video enclosures).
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

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GET: APIRoute = async ({ locals }) => {
  const baseUrl = 'https://podcast.hhsolutions.cloud';

  const runtime = (locals as any).runtime;
  const kv = runtime?.env?.EPISODES_KV;

  let episodes: Episode[] = [];
  if (kv) {
    try {
      episodes = (await kv.get('episodes', { type: 'json' })) || [];
    } catch {
      episodes = [];
    }
  }

  // Video feed only carries episodes that actually have a video
  const videoEpisodes = episodes
    .filter((ep) => ep.videoFilename && ep.videoSize)
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
    .slice(0, 30);

  const items = videoEpisodes.map(ep => {
    const notes = ep.showNotes || ep.description;
    const truncatedNotes = notes.slice(0, 3000);
    const notesHtml = truncatedNotes.replace(/\n/g, '<br>');
    const transcriptTag = ep.script
      ? `\n      <podcast:transcript url="${baseUrl}/api/transcripts/${ep.id}" type="text/plain" language="en"/>`
      : '';
    return `
    <item>
      <title>${escapeXml(ep.title)}</title>
      <description>${escapeXml(truncatedNotes)}</description>
      <content:encoded><![CDATA[<p>${notesHtml}</p>]]></content:encoded>
      <enclosure url="${baseUrl}/api/videos/${ep.videoFilename}" length="${ep.videoSize}" type="video/mp4"/>
      <pubDate>${ep.pubDate}</pubDate>
      <itunes:duration>${formatDuration(ep.duration)}</itunes:duration>
      <itunes:explicit>false</itunes:explicit>
      <itunes:image href="${baseUrl}/podcast-cover-v3.png"/>
      <itunes:summary>${escapeXml(truncatedNotes.slice(0, 2000))}</itunes:summary>${transcriptTag}
      <link>${baseUrl}/episodes/${ep.id}</link>
      <guid isPermaLink="false">video-${ep.id}</guid>
    </item>`}).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
  xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:atom="http://www.w3.org/2005/Atom"
  xmlns:podcast="https://podcastindex.org/namespace/1.0">
  <channel>
    <title>Hennigan's Huddle (Video)</title>
    <link>https://podcast.hhsolutions.cloud</link>
    <atom:link href="${baseUrl}/api/video-feed.xml" rel="self" type="application/rss+xml"/>
    <language>en-us</language>
    <description>The video edition of Hennigan's Huddle — your 10-15 minute daily briefing on AI, Apple, construction tech, NFL, and sports, hosted by Bryan Hennigan. New episodes every morning.</description>
    <itunes:author>Bryan Hennigan</itunes:author>
    <itunes:summary>The video edition of Hennigan's Huddle. Bryan Hennigan delivers a daily 10-15 minute briefing covering AI, Claude Code, Apple products, Autodesk and construction technology, NFL and Detroit Lions, Tigers, Pistons, Red Wings, Ohio State Buckeyes, Dayton Flyers, and South Carolina Gamecocks.</itunes:summary>
    <itunes:image href="${baseUrl}/podcast-cover-v3.png"/>
    <itunes:owner>
      <itunes:name>Bryan Hennigan</itunes:name>
      <itunes:email>BryanHennigan@Hen-Solutions.com</itunes:email>
    </itunes:owner>
    <itunes:category text="News">
      <itunes:category text="Daily News"/>
    </itunes:category>
    <itunes:category text="Technology"/>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
    <podcast:locked>no</podcast:locked>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <pubDate>${videoEpisodes.length > 0 ? new Date(videoEpisodes[0].pubDate).toUTCString() : new Date().toUTCString()}</pubDate>
    ${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
      'Access-Control-Allow-Origin': '*',
    },
  });
};
