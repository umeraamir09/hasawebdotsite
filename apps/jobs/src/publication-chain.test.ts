import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryBucket, sqliteD1 } from "../../../packages/db/test/sqlite-d1";
import { type DispatchEnv, runPublicationBatch } from "./publication-dispatch";

const NOW = 1_800_000_000_000;

// A cleanup deletes 16 objects per bucket per step, so 40 leftover objects
// take three deleting steps and a final step that clears the rows.
function world() {
  const db = sqliteD1();
  const sites = memoryBucket();
  const wakes: unknown[] = [];
  const id = crypto.randomUUID();
  db.sqlite
    .prepare(
      "INSERT INTO publication_candidate(id,portfolio_id,owner_id,source_revision,source,status,cursor,renderer_version,next_attempt_at,deadline_at,created_at,updated_at) VALUES(?,'p','o',1,'{}','cleaning','[]','publication-v8',0,?,?,?)",
    )
    .run(id, NOW + 3_600_000, NOW, NOW);
  for (let n = 0; n < 40; n++)
    void sites.put(`candidate/${id}/page-${n}.html`, "<p>");
  const env = {
    APP_ENV: "test",
    DB: db,
    SITES_BUCKET: sites,
    PUBLIC_ASSETS_BUCKET: memoryBucket(),
    PUBLICATION_QUEUE: { send: async (body: unknown) => void wakes.push(body) },
  } as unknown as DispatchEnv;
  const status = () =>
    (
      db.sqlite
        .prepare("SELECT status FROM publication_candidate WHERE id=?")
        .get(id) as { status: string }
    ).status;
  return { env, db, id, sites, wakes, status };
}

describe("publication step chaining", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it("runs one step and wakes the queue without a budget", async () => {
    const { env, id, wakes, status } = world();
    const result = await runPublicationBatch(env, id);
    expect(result).toMatchObject({ claimed: true, status: "cleaning" });
    expect(status()).toBe("cleaning");
    expect(wakes).toEqual([{ candidateId: id }]);
  });

  it("chains steps in one message until the candidate settles", async () => {
    const { env, id, sites, wakes, status } = world();
    const result = await runPublicationBatch(env, id, 10_000);
    expect(result).toMatchObject({ claimed: true, status: "cleaned" });
    expect(status()).toBe("cleaned");
    expect(sites.objects.size).toBe(0);
    expect(wakes).toEqual([]);
  });

  it("hands the rest to the queue when the budget runs out", async () => {
    const { env, id, wakes, status } = world();
    const list = env.SITES_BUCKET.list.bind(env.SITES_BUCKET);
    env.SITES_BUCKET.list = (async (options) => {
      vi.setSystemTime(Date.now() + 6_000);
      return list(options);
    }) as R2Bucket["list"];
    await runPublicationBatch(env, id, 10_000);
    expect(status()).toBe("cleaning");
    expect(wakes).toEqual([{ candidateId: id }]);
  });

  it("stops without a wake when another worker holds the lease", async () => {
    const { env, db, id, wakes } = world();
    db.sqlite
      .prepare(
        "UPDATE publication_candidate SET lease_token='other',lease_until=? WHERE id=?",
      )
      .run(NOW + 60_000, id);
    expect(await runPublicationBatch(env, id, 10_000)).toEqual({
      claimed: false,
    });
    expect(wakes).toEqual([]);
  });
});
