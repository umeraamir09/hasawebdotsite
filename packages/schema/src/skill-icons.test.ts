import { describe, expect, it } from "vitest";
import { skillIconCandidates, skillKey } from "./skill-icons";

// Icons that exist in the four Iconify sets under the names the 20 logos on
// the Figma "Skill Logos" board could take, read from each set's index. Only
// the first existing candidate counts, so the list holds the lower-priority
// spellings too. That shows logos winning over devicon, devicon over
// skill-icons and skill-icons over simple-icons.
const AVAILABLE = new Set([
  "logos:cloudflare",
  "logos:cloudflare-icon",
  "logos:docker",
  "logos:docker-icon",
  "logos:github",
  "logos:github-icon",
  "logos:javascript",
  "logos:linux-tux",
  "logos:microsoft-windows",
  "logos:microsoft-windows-icon",
  "logos:nextjs",
  "logos:nextjs-icon",
  "logos:nodejs",
  "logos:nodejs-icon",
  "logos:obsidian",
  "logos:obsidian-icon",
  "logos:postgresql",
  "logos:postman",
  "logos:postman-icon",
  "logos:python",
  "logos:react",
  "logos:supabase",
  "logos:supabase-icon",
  "logos:tailwindcss",
  "logos:tailwindcss-icon",
  "logos:typescript",
  "logos:typescript-icon",
  "logos:vercel",
  "logos:vercel-icon",
  "logos:visual-studio-code",
  "devicon:cloudflare",
  "devicon:docker",
  "devicon:github",
  "devicon:javascript",
  "devicon:linux",
  "devicon:nextjs",
  "devicon:nodejs",
  "devicon:postgresql",
  "devicon:postman",
  "devicon:python",
  "devicon:react",
  "devicon:supabase",
  "devicon:tailwindcss",
  "devicon:typescript",
  "devicon:vercel",
  "devicon:vscode",
  "skill-icons:cloudflare-dark",
  "skill-icons:cloudflare-light",
  "skill-icons:docker",
  "skill-icons:github-dark",
  "skill-icons:javascript",
  "skill-icons:linux-dark",
  "skill-icons:nextjs-dark",
  "skill-icons:nodejs-dark",
  "skill-icons:obsidian-dark",
  "skill-icons:postgresql-dark",
  "skill-icons:postman",
  "skill-icons:python-dark",
  "skill-icons:react-dark",
  "skill-icons:supabase-dark",
  "skill-icons:tailwindcss-dark",
  "skill-icons:typescript",
  "skill-icons:vercel-dark",
  "skill-icons:vscode-dark",
  "skill-icons:windows-dark",
  "simple-icons:cloudflare",
  "simple-icons:convex",
  "simple-icons:docker",
  "simple-icons:github",
  "simple-icons:javascript",
  "simple-icons:linux",
  "simple-icons:nextdotjs",
  "simple-icons:nodedotjs",
  "simple-icons:obsidian",
  "simple-icons:postgresql",
  "simple-icons:postman",
  "simple-icons:python",
  "simple-icons:react",
  "simple-icons:supabase",
  "simple-icons:tailwindcss",
  "simple-icons:typescript",
  "simple-icons:vercel",
]);
const match = (name: string, available = AVAILABLE) =>
  skillIconCandidates(name).find((id) => available.has(id)) ?? null;

describe("skill logo matcher", () => {
  // Each row is the label under a logo on the Figma board and the icon the
  // matcher picks. None of the four sets has a SQL logo, so that skill shows
  // its name alone.
  it.each([
    ["Cloudflare", "logos:cloudflare-icon"],
    ["Docker", "logos:docker-icon"],
    ["GitHub", "logos:github-icon"],
    ["JavaScript", "logos:javascript"],
    ["Linux", "logos:linux-tux"],
    ["Next.js", "logos:nextjs-icon"],
    ["Node.js", "logos:nodejs-icon"],
    ["Obsidian", "logos:obsidian-icon"],
    ["PostgreSQL", "logos:postgresql"],
    ["Postman", "logos:postman-icon"],
    ["Python", "logos:python"],
    ["React.js", "logos:react"],
    ["SQL", null],
    ["Supabase", "logos:supabase-icon"],
    ["Tailwind CSS", "logos:tailwindcss-icon"],
    ["TypeScript", "logos:typescript-icon"],
    ["Vercel", "logos:vercel-icon"],
    ["VS Code", "logos:visual-studio-code"],
    ["Windows", "logos:microsoft-windows-icon"],
    ["Convex", "simple-icons:convex"],
  ])("%s", (name, expected) => {
    expect(match(name)).toBe(expected);
  });

  it("matches short names and spellings through the alias table", () => {
    expect(match("JS")).toBe("logos:javascript");
    expect(match("TS")).toBe("logos:typescript-icon");
    expect(match("Postgres")).toBe("logos:postgresql");
    expect(match("react")).toBe("logos:react");
    expect(match("  NODE js ")).toBe("logos:nodejs-icon");
    expect(match("Visual Studio Code")).toBe("logos:visual-studio-code");
  });

  it("uses the next set when an earlier one has no icon", () => {
    expect(
      match("React", new Set(["devicon:react", "simple-icons:react"])),
    ).toBe("devicon:react");
    expect(match("Next.js", new Set(["simple-icons:nextdotjs"]))).toBe(
      "simple-icons:nextdotjs",
    );
  });

  it("lists the sets in priority order", () => {
    const order = ["logos", "devicon", "skill-icons", "simple-icons"];
    const sets = skillIconCandidates("Docker").map(
      (id) => id.split(":")[0] ?? "",
    );
    expect(sets.map((set) => order.indexOf(set))).toEqual(
      sets.map((set) => order.indexOf(set)).sort((a, b) => a - b),
    );
    expect(new Set(sets)).toEqual(new Set(order));
  });

  it("proposes nothing for names without letters or digits", () => {
    for (const name of ["", "   ", "!!!", "x"])
      expect(skillIconCandidates(name)).toEqual([]);
  });

  it("only proposes IDs the draft schema accepts", () => {
    for (const name of ["constructor", "__proto__", "C++", "C#", "a/b", "Ünï"])
      for (const id of skillIconCandidates(name))
        expect(id).toMatch(
          /^(?:logos|devicon|skill-icons|simple-icons):[a-z0-9]+(?:-[a-z0-9]+)*$/,
        );
  });

  it("reduces a name to one key", () => {
    expect(skillKey("React.js")).toBe("reactjs");
    expect(skillKey("c++")).toBe("cpp");
    expect(skillKey("Café")).toBe("cafe");
  });
});
