# Video hosting activation (R2)

The video-episode endpoints (`/api/push-video`, `/api/videos/*`,
`/api/video-feed.xml`) and the episode-page video player are all in place and
deploy safely **without** R2 — they simply return a clear 500 ("video hosting
not activated yet") until the R2 bucket binding is added.

The R2 binding is intentionally **not** in `wrangler.json` yet, because R2 is
not currently enabled on this Cloudflare account. Declaring a binding to a
bucket that doesn't exist makes `wrangler deploy` fail, which would take the
whole podcast site's deploy down with it. Keep the binding out until the
one-time setup below is done.

## One-time activation

1. **Enable R2** for the account in the Cloudflare dashboard
   (Dashboard → R2 → *Enable*). R2 has a free tier; no card is charged for the
   volumes this podcast uses.

2. **Create the bucket:**

   ```bash
   npx wrangler r2 bucket create hennigans-huddle-videos
   ```

3. **Add the binding back to `wrangler.json`** — put this block right after the
   `kv_namespaces` array:

   ```json
   "r2_buckets": [
     {
       "binding": "VIDEOS_R2",
       "bucket_name": "hennigans-huddle-videos"
     }
   ],
   ```

4. **Redeploy:**

   ```bash
   npm run build && npm run deploy
   ```

Once deployed, the pipeline's `push_video_to_worker()` will start succeeding and
video episodes will appear on the episode pages and in `/api/video-feed.xml`.

Until then, the pipeline still generates videos locally and logs that the push
was skipped/failed — the audio episode publishes exactly as before.
