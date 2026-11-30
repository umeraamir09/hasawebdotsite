import assert from "node:assert/strict";

const RESOLVE = "/api/owner/skill-logos/resolve";
const SEARCH = "/api/owner/skill-logos/search";

// Issue 96: the owner routes that match, fetch, clean and cache skill logos,
// through the real owner router and a local stand-in for Iconify.
export async function checkSkillLogos({ request, sql, iconify }) {
  const resolve = (owner, body, extra = {}) =>
    request(RESOLVE, body, { owner, method: "POST", ...extra });
  const search = (owner, query, extra = {}) =>
    request(
      `${SEARCH}?q=${encodeURIComponent(query)}`,
      {},
      {
        owner,
        method: "GET",
        ...extra,
      },
    );
  const iconRequests = () =>
    iconify.state.requests.filter((item) => !item.startsWith("/collection"));
  await sql("DELETE FROM skill_icon");
  await sql("DELETE FROM skill_icon_name");
  await sql("DELETE FROM skill_icon_set");

  // Only a signed-in owner may spend the Worker's outbound requests.
  for (const owner of [null, "expired", "deleting"]) {
    await resolve(owner, { name: "Docker" }, { status: 401 });
    await search(owner, "docker", { status: 401 });
  }
  assert.deepEqual(iconify.state.requests, []);
  await resolve("bob", { name: "Docker", extra: 1 }, { status: 422 });
  await resolve(
    "bob",
    { name: "Docker", iconId: "mdi:docker" },
    { status: 422 },
  );
  await resolve("bob", { name: "x".repeat(201) }, { status: 422 });
  await resolve("bob", { iconId: "none" }, { status: 422 });
  await search("bob", "x".repeat(101), { status: 422 });
  await request(RESOLVE, {}, { owner: "bob", method: "GET", status: 405 });
  await request(SEARCH, {}, { owner: "bob", method: "POST", status: 405 });
  assert.deepEqual(iconify.state.requests, []);

  // Automatic matching reads the four set lists, then fetches one icon.
  const docker = await resolve("bob", { name: " Docker " });
  assert.equal(docker.logo.iconId, "logos:docker-icon");
  assert.match(
    docker.logo.svg,
    /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/,
  );
  assert.equal(
    iconify.state.requests.filter((item) => item.startsWith("/collection"))
      .length,
    4,
  );
  assert.equal(iconRequests().length, 1);
  assert.deepEqual(
    await sql(
      "SELECT icon_id, license_spdx, author, svg IS NULL AS rejected FROM skill_icon",
    ),
    [
      {
        icon_id: "logos:docker-icon",
        license_spdx: "MIT",
        author: "Fixture author",
        rejected: 0,
      },
    ],
  );
  // The cache answers the same skill, and a spelling of it, without Iconify.
  const before = iconify.state.requests.length;
  assert.deepEqual(await resolve("alice", { name: "docker" }), docker);
  assert.equal(iconify.state.requests.length, before);

  // No match: no logo and no request. None: no logo for a skill that has one.
  assert.deepEqual(await resolve("bob", { name: "Zig" }), { logo: null });
  assert.deepEqual(await resolve("bob", { name: "Docker", iconId: "none" }), {
    logo: null,
  });
  assert.equal(iconify.state.requests.length, before);

  // An explicit logo from another set.
  const picked = await resolve("bob", {
    name: "Docker",
    iconId: "simple-icons:docker",
  });
  assert.equal(picked.logo.iconId, "simple-icons:docker");
  assert.equal(
    (
      await sql(
        "SELECT license_spdx FROM skill_icon WHERE icon_id='simple-icons:docker'",
      )
    )[0].license_spdx,
    "CC0-1.0",
  );

  // An unreachable Iconify answers no logo, stores nothing and recovers.
  iconify.state.failure = 503;
  assert.deepEqual(await resolve("bob", { name: "React" }), { logo: null });
  assert.equal(
    (
      await sql(
        "SELECT count(*) AS n FROM skill_icon WHERE icon_id LIKE '%react%'",
      )
    )[0].n,
    0,
  );
  iconify.state.failure = null;
  assert.equal(
    (await resolve("bob", { name: "React" })).logo.iconId,
    "logos:react",
  );

  // Search lists matches best first, one request per set at most.
  const asked = iconRequests().length;
  const found = await search("bob", "docker");
  assert.deepEqual(
    found.logos.map((logo) => logo.iconId),
    [
      "logos:docker",
      "devicon:docker",
      "skill-icons:docker",
      "simple-icons:docker",
      "logos:docker-icon",
    ],
  );
  assert.ok(iconRequests().length - asked <= 4);
  assert.deepEqual(await search("bob", "   "), { logos: [] });
}
