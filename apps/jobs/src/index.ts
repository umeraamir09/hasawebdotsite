import type { WorkflowEvent, WorkflowStep } from "cloudflare:workers";
import { WorkerEntrypoint, WorkflowEntrypoint } from "cloudflare:workers";
import { captureServerException } from "@hasaweb/analytics";
import type { AuthEnvironment } from "@hasaweb/auth";
import { health, isLocalProbe } from "@hasaweb/config";
import {
  type DeletionWake,
  deletionWakeSchema,
  deliverMessage,
  type OutboxMessage,
  outboxMessageSchema,
  type UnpublishWake,
  unpublishWakeSchema,
  type Wake,
  wakeSchema,
} from "@hasaweb/db";
import { emailProvider } from "@hasaweb/email";
import { parseRefreshMessage, type RefreshMessage } from "@hasaweb/github";
import { runAccountDeletion } from "./account-deletion";
import type { ContactBindings } from "./contact-routes";
import { type GitHubBindings, processGitHubRefresh } from "./github-routes";
import { ownerRouter } from "./owner-api";
import type { PublicationCacheEnv } from "./publication-cache";
import {
  type DispatchEnv,
  PUBLICATION_CHAIN_MS,
  runPublicationBatch,
} from "./publication-dispatch";
import type { PublicationBindings } from "./publication-routes";
import { withdrawUnpublished } from "./publication-unpublish";
import { withdrawPublication } from "./publication-withdrawal";
import { runScheduled } from "./scheduled";
import type { GeocodingBindings } from "./time-zone";

// Only a named service binding can reach this API. The default HTTP entry has no owner routes.
export class OwnerApi extends WorkerEntrypoint<
  AuthEnvironment &
    PublicationBindings &
    Partial<GitHubBindings> &
    GeocodingBindings &
    ContactBindings
> {
  fetch(request: Request) {
    return ownerRouter.fetch(request, this.env, this.ctx);
  }
}

interface Env
  extends DispatchEnv,
    PublicationCacheEnv,
    ContactBindings,
    Partial<Omit<GitHubBindings, "GITHUB_QUEUE">> {
  APP_ENV: string;
  DB: D1Database;
  SITES_BUCKET: R2Bucket;
  PUBLIC_ASSETS_BUCKET: R2Bucket;
  CONTACT_QUEUE: Queue<{ id: string } | OutboxMessage>;
  CONTACT_QUEUE_NAME?: string;
  GITHUB_QUEUE: Queue<RefreshMessage>;
  PUBLISH_WORKFLOW: Workflow<{ id: string }>;
  PUBLICATION_QUEUE_NAME?: string;
  GITHUB_QUEUE_NAME?: string;
  // Production binds jobs to itself so publication work runs placed.
  PUBLICATION_RUNNER?: Fetcher;
  POSTHOG_KEY?: string;
  POSTHOG_HOST?: string;
}

const PUBLICATION_RUN_URL = "https://jobs.internal/__publication/run";

// One publication queue message: a candidate's steps, then its withdrawal, an
// Unpublish withdrawal, or an account deletion stage. Unknown bodies are dropped.
async function runPublicationMessage(env: Env, body: unknown) {
  const wake = wakeSchema.safeParse(body);
  if (wake.success) {
    await runPublicationBatch(env, wake.data.candidateId, PUBLICATION_CHAIN_MS);
    await withdrawPublication(env, wake.data.candidateId);
    return;
  }
  const unpublish = unpublishWakeSchema.safeParse(body);
  if (unpublish.success)
    return withdrawUnpublished(env, unpublish.data.withdrawalId);
  const deletion = deletionWakeSchema.safeParse(body);
  if (deletion.success)
    return runAccountDeletion(env, deletion.data.deletionId);
}
export class RuntimeWorkflow extends WorkflowEntrypoint<Env, { id: string }> {
  async run(event: WorkflowEvent<{ id: string }>, step: WorkflowStep) {
    if (this.env.APP_ENV !== "local")
      throw new Error("Development workflow disabled");
    await step.do("record runtime probe", async () => {
      await this.env.DB.prepare(
        "INSERT OR REPLACE INTO runtime_probe (key, value) VALUES (?, ?)",
      )
        .bind(`workflow:${event.payload.id}`, "complete")
        .run();
    });
  }
}
function reportJobsError(
  env: Env,
  ctx: ExecutionContext | undefined,
  error: unknown,
  handler: string,
) {
  const pending = captureServerException(env, error, {
    worker: "jobs",
    handler,
  });
  if (ctx) ctx.waitUntil(pending);
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext) {
    try {
      return await handleFetch(request, env);
    } catch (error) {
      console.error(
        "request failed",
        error instanceof Error ? error.name : "unknown",
      );
      reportJobsError(env, ctx, error, "fetch");
      return new Response(null, { status: 500 });
    }
  },
  async queue(batch, env, ctx?: ExecutionContext) {
    try {
      await handleQueue(batch, env, ctx);
    } catch (error) {
      reportJobsError(env, ctx, error, "queue");
      throw error;
    }
  },
  async scheduled(event, env, ctx?: ExecutionContext) {
    try {
      await runScheduled(
        { cron: event.cron, scheduledTime: event.scheduledTime },
        env,
      );
    } catch (error) {
      reportJobsError(env, ctx, error, "scheduled");
      throw error;
    }
    if (env.APP_ENV !== "local") return;
    await env.DB.prepare(
      "INSERT OR REPLACE INTO runtime_probe (key, value) VALUES ('cron', 'complete')",
    ).run();
  },
} satisfies ExportedHandler<
  Env,
  | { id: string }
  | Wake
  | UnpublishWake
  | DeletionWake
  | RefreshMessage
  | OutboxMessage
>;

async function handleFetch(request: Request, env: Env) {
  const path = new URL(request.url).pathname;
  if (path === "/health") return health("jobs");
  // Reached only through the PUBLICATION_RUNNER self binding: jobs has no
  // route or workers.dev address, and web forwards nothing here.
  if (
    env.PUBLICATION_RUNNER &&
    path === new URL(PUBLICATION_RUN_URL).pathname &&
    request.method === "POST"
  ) {
    await runPublicationMessage(env, await request.json().catch(() => null));
    return new Response(null, { status: 204 });
  }
  if (!isLocalProbe(request, env.APP_ENV))
    return new Response(null, { status: 404 });
  if (path === "/__dev/results" && request.method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT key, value FROM runtime_probe ORDER BY key",
    ).all();
    const site = await env.SITES_BUCKET.get("runtime/site.txt");
    const asset = await env.PUBLIC_ASSETS_BUCKET.get("runtime/asset.txt");
    return Response.json({
      rows: rows.results,
      site: await site?.text(),
      asset: await asset?.text(),
    });
  }
  return new Response(null, { status: 404 });
}

async function handleQueue(
  batch: MessageBatch<
    | { id: string }
    | Wake
    | UnpublishWake
    | DeletionWake
    | RefreshMessage
    | OutboxMessage
  >,
  env: Env,
  ctx?: ExecutionContext,
) {
  if (
    batch.queue === (env.PUBLICATION_QUEUE_NAME ?? "hasaweb-publication-local")
  ) {
    for (const message of batch.messages) {
      try {
        if (env.PUBLICATION_RUNNER) {
          // Placement moves only fetch handlers, so the work runs in this
          // Worker's own fetch handler, next to D1 and R2.
          const response = await env.PUBLICATION_RUNNER.fetch(
            PUBLICATION_RUN_URL,
            { method: "POST", body: JSON.stringify(message.body) },
          );
          if (!response.ok) throw new Error("Publication step failed");
        } else await runPublicationMessage(env, message.body);
        message.ack();
      } catch (error) {
        reportJobsError(env, ctx, error, "publication");
        message.retry({ delaySeconds: 2 });
      }
    }
    return;
  }
  let messages = batch.messages;
  if (batch.queue === (env.CONTACT_QUEUE_NAME ?? "hasaweb-contact-local")) {
    const probes: (typeof messages)[number][] = [];
    const provider = emailProvider(env);
    for (const message of messages) {
      const delivery = outboxMessageSchema.safeParse(message.body);
      if (!delivery.success) {
        probes.push(message);
        continue;
      }
      // The outbox row is the durable record: a failure here leaves it due
      // (or leased) for the cron sweep, never for redelivery.
      if (provider)
        await deliverMessage(
          env.DB,
          provider,
          delivery.data.outboxId,
          Date.now(),
        ).catch((error: unknown) => {
          console.error(
            "contact delivery failed",
            error instanceof Error ? error.name : typeof error,
          );
          reportJobsError(env, ctx, error, "contact");
        });
      message.ack();
    }
    if (!probes.length) return;
    if (env.APP_ENV !== "local") {
      for (const message of probes) message.ack();
      return;
    }
    messages = probes;
  }
  if (batch.queue === (env.GITHUB_QUEUE_NAME ?? "hasaweb-github-local")) {
    const probes: (typeof messages)[number][] = [];
    for (const message of messages) {
      const refresh = parseRefreshMessage(message.body);
      if (!refresh) {
        probes.push(message);
        continue;
      }
      // D1 records the request; a failure is retried by the next request
      // after the window, never by redelivering this message.
      await processGitHubRefresh(env, refresh).catch((error: unknown) => {
        console.error(
          "github refresh failed",
          error instanceof Error ? error.name : typeof error,
        );
        reportJobsError(env, ctx, error, "github");
      });
      message.ack();
    }
    if (!probes.length) return;
    // Outside local development an unknown message can never succeed.
    // Acknowledge it rather than retry the batch until it is dropped.
    if (env.APP_ENV !== "local") {
      for (const message of probes) message.ack();
      return;
    }
    messages = probes;
  }
  if (env.APP_ENV !== "local") throw new Error("Development queue disabled");
  for (const message of messages) {
    if (!("id" in message.body)) {
      message.ack();
      continue;
    }
    await env.DB.prepare(
      "INSERT OR REPLACE INTO runtime_probe (key, value) VALUES (?, ?)",
    )
      .bind(`${batch.queue}:${message.body.id}`, "complete")
      .run();
    message.ack();
  }
}
