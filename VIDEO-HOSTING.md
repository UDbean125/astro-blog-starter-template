# Video hosting (R2) — live since 2026-11-18 ET

The video edition is live. Nothing in this file is pending.

| Piece | State |
| --- | --- |
| R2 | Enabled on account `167ed0bc5bf754d472723e6b117788af` |
| Bucket | `hennigans-huddle-videos` (created 2026-07-18) |
| Binding | `VIDEOS_R2` in `wrangler.json` |
| Objects | `videos/episode-YYYY-MM-DD.mp4` |
| Feed | `https://podcast.hhsolutions.cloud/api/video-feed.xml` |
| Streaming | `https://podcast.hhsolutions.cloud/api/videos/episode-YYYY-MM-DD.mp4` (Range-aware, 206) |
| Ingest | `POST /api/push-video?key=<CRON_SECRET>&filename=episode-YYYY-MM-DD.mp4` (raw MP4 body) |

## How the custom domain reaches these routes

`podcast.hhsolutions.cloud/*` is owned by the `hen-solutions-proxy` Worker, which
forwards an allowlist of podcast paths to `bryans-daily-podcast.jwnjw86xr7.workers.dev`
and sends everything else to the Hen Solutions marketing site. The video paths are
not on that allowlist, so this Worker declares three more-specific zone routes in
`wrangler.json` (`routes`), which Cloudflare prefers over the proxy's catch-all:

- `podcast.hhsolutions.cloud/api/video-feed.xml*`
- `podcast.hhsolutions.cloud/api/videos/*`
- `podcast.hhsolutions.cloud/api/push-video*`

The trailing `*` is required for a route to match URLs that carry a query string.
Same pattern as the existing `podcast.hhsolutions.cloud/podcast-cover-v3.png`
route to `podcast-cover-override`.

## Deploy

```bash
pnpm install
pnpm run build
pnpm dlx wrangler deploy
```

`wrangler` sees two accounts on this machine; `account_id` in `wrangler.json`
selects the right one. Roll back with `pnpm dlx wrangler rollback`.

## Verify after a deploy

```bash
curl -sI https://podcast.hhsolutions.cloud/api/feed.xml | grep -i content-type        # application/rss+xml
curl -s  https://podcast.hhsolutions.cloud/api/video-feed.xml | grep -c '<item>'       # video episodes
curl -sI -r 0-1023 https://podcast.hhsolutions.cloud/api/videos/episode-2026-11-18.mp4 # 206 video/mp4
```

## Publish a video for an existing episode

The audio episode must already be in KV (the video attaches to it). From the
pipeline repo (`podcast-pipeline`, see its `VIDEO-PODCAST.md`):

```bash
python3 video_generator.py path/to/episode-2026-11-18.mp3 --title "Episode title" --date 2026-11-18 --mode audiogram
```

then `push_video_to_worker('videos/episode-2026-11-18.mp4', '2026-11-18')` with
`BRYANS_DAILY_CRON_SECRET` in the environment. Files over 95 MB are not pushed
(Cloudflare's 100 MB request body limit); `HUDDLE_VIDEO_MAX_MB` controls the
render budget.
