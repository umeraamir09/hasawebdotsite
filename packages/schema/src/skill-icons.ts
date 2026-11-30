import { SKILL_ICON_SETS } from "./components/skills";

export type SkillIconSet = (typeof SKILL_ICON_SETS)[number];

// The name with the symbols that carry meaning spelled out, lowercase and
// without accents.
function spell(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("c++", "cpp")
    .replaceAll("c#", "csharp")
    .replaceAll("f#", "fsharp")
    .replaceAll(".net", "dotnet")
    .replaceAll("&", " and ");
}
// A skill name as a compact key: lowercase letters and digits only, so
// "React.js", "react js" and "REACT-JS" are the same key.
export function skillKey(name: string): string {
  return spell(name).replace(/[^a-z0-9]/g, "");
}
// The name as a hyphenated slug ("visual studio code" becomes
// "visual-studio-code"), the way the logos set names multi-word icons.
function skillSlug(name: string): string {
  return spell(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-");
}

// An alias maps a skill key to the icon name. A string is the icon name in
// every set. An object names it per set (`default` covers the unlisted sets).
// The sets disagree on spelling, so the table is where "Postgres" becomes
// postgresql and "Windows" becomes microsoft-windows in the logos set. Every
// target exists in its set; skill-icons.test.ts checks the Figma set.
type Alias =
  | string
  | ({ default?: string } & Partial<Record<SkillIconSet, string>>);
const GO: Alias = {
  default: "go",
  "skill-icons": "golang",
};
const VSCODE: Alias = {
  logos: "visual-studio-code",
  devicon: "vscode",
  "skill-icons": "vscode",
};
const GOOGLE_CLOUD: Alias = {
  logos: "google-cloud",
  default: "googlecloud",
};
const AWS: Alias = { logos: "aws", default: "amazonwebservices" };
const HTML: Alias = {
  logos: "html-5",
  "skill-icons": "html",
  default: "html5",
};
const GITHUB_ACTIONS: Alias = {
  logos: "github-actions",
  default: "githubactions",
};
const MATERIAL_UI: Alias = {
  logos: "material-ui",
  "simple-icons": "mui",
  default: "materialui",
};
const ALIASES: Record<string, Alias> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  node: "nodejs",
  reactjs: "react",
  vuejs: "vue",
  next: "nextjs",
  tailwind: "tailwindcss",
  postgres: "postgresql",
  psql: "postgresql",
  mongo: "mongodb",
  k8s: "kubernetes",
  sklearn: "scikitlearn",
  scss: "sass",
  expressjs: "express",
  nest: "nestjs",
  golang: GO,
  go: GO,
  cpp: {
    logos: "c-plusplus",
    "skill-icons": "cpp",
    default: "cplusplus",
  },
  csharp: { logos: "c-sharp", "skill-icons": "cs", default: "csharp" },
  dotnet: { devicon: "dotnetcore", default: "dotnet" },
  vscode: VSCODE,
  visualstudiocode: VSCODE,
  windows: {
    logos: "microsoft-windows",
    devicon: "windows11",
    default: "windows",
  },
  linux: { logos: "linux-tux", default: "linux" },
  gcp: GOOGLE_CLOUD,
  googlecloud: GOOGLE_CLOUD,
  aws: AWS,
  amazonwebservices: AWS,
  html: HTML,
  html5: HTML,
  css3: "css3",
  githubactions: GITHUB_ACTIONS,
  materialui: MATERIAL_UI,
  mui: MATERIAL_UI,
  photoshop: { logos: "adobe-photoshop", default: "photoshop" },
  aftereffects: { logos: "adobe-after-effects", default: "aftereffects" },
  premierepro: {
    logos: "adobe-premiere",
    "skill-icons": "premiere",
    default: "premierepro",
  },
};

// Icon names for one skill key in one set, best first. The logos set names
// its plain mark `<name>-icon` and its wordmark `<name>`, so the mark comes
// first. Skill Icons names light and dark tiles `<name>-dark` and
// `<name>-light`. Simple Icons spells ".js" as "dotjs".
function setNames(
  set: SkillIconSet,
  key: string,
  slug: string,
  alias: Alias | undefined,
): string[] {
  const aliased =
    alias === undefined
      ? undefined
      : typeof alias === "string"
        ? alias
        : (alias[set] ?? alias.default);
  const bases = [
    ...new Set([...(aliased ? [aliased] : []), slug, key].filter(Boolean)),
  ];
  const names: string[] = [];
  for (const base of bases) {
    if (set === "logos") names.push(`${base}-icon`, base);
    else if (set === "skill-icons")
      names.push(base, `${base}-dark`, `${base}-light`);
    else names.push(base);
  }
  if (set === "simple-icons" && key.length > 3 && key.endsWith("js"))
    names.push(`${key.slice(0, -2)}dotjs`);
  return [...new Set(names)].filter((name) =>
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name),
  );
}

/**
 * Icon IDs that could show a skill, in the order to try them: the four sets
 * in priority order, and within a set the best spelling first. A skill with no
 * letters or digits has none. The caller keeps the first ID the set lists.
 */
export function skillIconCandidates(name: string): string[] {
  const key = skillKey(name);
  if (key.length < 2) return [];
  const slug = skillSlug(name);
  const alias = Object.hasOwn(ALIASES, key) ? ALIASES[key] : undefined;
  return SKILL_ICON_SETS.flatMap((set) =>
    setNames(set, key, slug, alias).map((icon) => `${set}:${icon}`),
  );
}

/**
 * The key a logo is looked up by: the owner's pick, or for automatic matching
 * the normalized name, so "React.js" and "react js" share one logo. `null`
 * means the owner chose no logo or the name has no letters or digits.
 */
export function skillLogoKey(entry: {
  name: string;
  iconId?: string | undefined;
}): string | null {
  if (entry.iconId === "none") return null;
  if (entry.iconId) return entry.iconId;
  const key = skillKey(entry.name);
  return key.length < 2 ? null : `auto:${key}`;
}

/** The set and icon name of a stored icon ID, or null for "none". */
export function parseSkillIconId(
  id: string,
): { set: SkillIconSet; name: string } | null {
  const [set, name] = id.split(":");
  return SKILL_ICON_SETS.includes(set as SkillIconSet) && name
    ? { set: set as SkillIconSet, name }
    : null;
}
