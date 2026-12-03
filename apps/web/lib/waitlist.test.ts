import { describe, expect, it } from "vitest";
import { waitlistRequest } from "./waitlist";

function database() {
  const rows: unknown[][] = [];
  return {
    rows,
    db: {
      prepare: () => ({
        bind: (...values: unknown[]) => ({
          run: async () => {
            rows.push(values);
          },
        }),
      }),
    } as unknown as D1Database,
  };
}

const post = (body: string, type = "application/json") =>
  new Request("https://hasaweb.site/api/waitlist", {
    method: "POST",
    headers: { "content-type": type },
    body,
  });

describe("waitlistRequest", () => {
  it("does nothing outside waitlist mode", async () => {
    expect(
      await waitlistRequest(new Request("https://hasaweb.site/sign-in"), {}),
    ).toBeNull();
  });

  it("serves only the page and the endpoint in waitlist mode", async () => {
    const env = { LANDING_MODE: "waitlist" };
    const get = (path: string) =>
      waitlistRequest(new Request(`https://hasaweb.site${path}`), env);
    expect(await get("/")).toBeNull();
    for (const path of ["/sign-in", "/editor", "/api/auth/session"])
      expect((await get(path))?.status).toBe(404);
    expect((await get("/api/waitlist"))?.status).toBe(405);
  });

  it("stores a normalized email and answers JSON", async () => {
    const { db, rows } = database();
    const response = await waitlistRequest(
      post(JSON.stringify({ email: " Maya@Example.com " })),
      { LANDING_MODE: "waitlist", WAITLIST_DB: db },
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ result: "joined" });
    expect(rows[0]?.[0]).toBe("maya@example.com");
  });

  it("redirects a form post back to the page", async () => {
    const { db } = database();
    const response = await waitlistRequest(
      post("email=maya%40example.com", "application/x-www-form-urlencoded"),
      { LANDING_MODE: "waitlist", WAITLIST_DB: db },
    );
    expect(response?.status).toBe(303);
    expect(response?.headers.get("location")).toBe("/?waitlist=joined");
  });

  it("rejects bad emails and oversize bodies without writing", async () => {
    const { db, rows } = database();
    const env = { LANDING_MODE: "waitlist", WAITLIST_DB: db };
    for (const body of [
      JSON.stringify({ email: "nope" }),
      JSON.stringify({}),
      "{",
      JSON.stringify({ email: `${"a".repeat(2000)}@example.com` }),
    ])
      expect((await waitlistRequest(post(body), env))?.status).toBe(422);
    expect(rows).toHaveLength(0);
  });

  it("answers 429 without writing when the limiter refuses", async () => {
    const { db, rows } = database();
    const response = await waitlistRequest(
      post(JSON.stringify({ email: "maya@example.com" })),
      {
        LANDING_MODE: "waitlist",
        WAITLIST_DB: db,
        WAITLIST_LIMITER: { limit: async () => ({ success: false }) },
      },
    );
    expect(response?.status).toBe(429);
    expect(rows).toHaveLength(0);
  });
});
