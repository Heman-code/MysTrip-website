import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// Everything here stays inside Cloudflare's Workers Free plan: KV holds the
// ISR/data cache (R2 would need a card on file), D1 backs revalidateTag /
// revalidatePath from the admin routes, and the in-memory queue handles
// background revalidation without needing Durable Objects or Queues.
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  tagCache: d1NextTagCache,
  queue: memoryQueue,
  // Serve ISR hits straight from KV without booting the Next.js server, which
  // is most of the time-to-first-byte on a cached page. Must be off if PPR is ever used.
  enableCacheInterception: true,
});
