// Cloudflare Worker entry: the OpenNext site, plus a cron trigger for the
// Last Trip Standing deadlines (see app/api/play/cron/route.ts).
// Built by `opennextjs-cloudflare build`; wrangler.jsonc points "main" here.
// Generated at build time (may not exist on a fresh checkout), hence ts-ignore.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import handler from "./.open-next/worker.js";

interface Env {
  WORKER_SELF_REFERENCE: { fetch(req: Request): Promise<Response> };
  CRON_SECRET?: string;
}

const worker = {
  fetch: handler.fetch,
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    if (!env.CRON_SECRET) return;
    ctx.waitUntil(
      env.WORKER_SELF_REFERENCE.fetch(
        new Request("https://mystrip.in/api/play/cron", { method: "POST", headers: { "x-cron-secret": env.CRON_SECRET } }),
      ).then((r) => r.text()),
    );
  },
};

export default worker;
