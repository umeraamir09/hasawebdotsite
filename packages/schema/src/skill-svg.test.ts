import { describe, expect, it } from "vitest";
import { cleanSkillSvg, isCleanSkillSvg } from "./skill-svg";

const wrap = (inner: string, attributes = 'viewBox="0 0 24 24"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${inner}</svg>`;

describe("skill logo cleaning", () => {
  it("keeps plain shapes and their paint", () => {
    const svg = cleanSkillSvg(
      wrap(
        '<g fill-rule="evenodd"><path fill="#ff0000" d="M0 0h24v24H0z"/><circle cx="12" cy="12" r="5" fill="rgb(0 0 255)" opacity=".5"/></g>',
      ),
    );
    expect(svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill-rule="evenodd"><path fill="#ff0000" d="M0 0h24v24H0z"/><circle cx="12" cy="12" r="5" fill="rgb(0 0 255)" opacity=".5"/></g></svg>',
    );
  });

  it("keeps gradients and rewrites their ids to the icon's scope", () => {
    const svg = cleanSkillSvg(
      wrap(
        '<defs><linearGradient id="a" x1="0" x2="1" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#005ba1"/></linearGradient></defs><path fill="url(#a)" d="M0 0h1v1z"/>',
      ),
      "logos:example",
    );
    expect(svg).toMatch(/<linearGradient id="(sl[a-z0-9]+-1)"/);
    const id = /id="([^"]+)"/.exec(svg ?? "")?.[1];
    expect(svg).toContain(`fill="url(#${id})"`);
    expect(svg).not.toContain('id="a"');
    // Another icon gets other ids, so two logos never share a gradient.
    const other = cleanSkillSvg(
      wrap(
        '<defs><linearGradient id="a"><stop offset="0" stop-color="red"/></linearGradient></defs><path fill="url(#a)" d="M0 0h1v1z"/>',
      ),
      "devicon:example",
    );
    expect(/id="([^"]+)"/.exec(other ?? "")?.[1]).not.toBe(id);
  });

  it("drops a reference to an id the file does not define", () => {
    const svg = cleanSkillSvg(wrap('<path fill="url(#missing)" d="M0 0z"/>'));
    expect(svg).toBe(wrap('<path d="M0 0z"/>'));
  });

  it("themes neutral dark and light paint but not colors", () => {
    const svg = cleanSkillSvg(
      wrap(
        '<path fill="#191717" d="M0 0z"/><path fill="#fff" stroke="black" d="M1 1z"/><path fill="#e34f26" d="M2 2z"/>',
      ),
    );
    expect(svg).toContain('<path d="M0 0z" class="sl-fill-ink"/>');
    expect(svg).toContain('class="sl-fill-page sl-stroke-ink"');
    expect(svg).toContain('fill="#e34f26"');
  });

  it("keeps white as white inside a mask", () => {
    const svg = cleanSkillSvg(
      wrap(
        '<mask id="m"><rect width="24" height="24" fill="#fff"/></mask><path mask="url(#m)" d="M0 0z"/>',
      ),
    );
    expect(svg).toContain('<rect width="24" height="24" fill="#fff"/>');
    expect(svg).not.toContain("sl-fill-page");
  });

  it("returns what it produced when cleaned again", () => {
    const svg = cleanSkillSvg(
      wrap(
        '<defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/></radialGradient></defs><path fill="url(#g)" stroke="#000" d="M0 0h2v2z"/>',
      ),
      "logos:example",
    );
    expect(svg).not.toBeNull();
    expect(isCleanSkillSvg(svg ?? "")).toBe(true);
    expect(cleanSkillSvg(svg ?? "", "logos:example")).toBe(svg);
  });

  describe("unsafe input", () => {
    it("removes scripts and everything inside them", () => {
      const svg = cleanSkillSvg(
        wrap('<script>alert(1)</script><path d="M0 0z"/>'),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("removes event handler attributes", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<path onload="alert(1)" onclick="x()" d="M0 0z" onmouseover=alert(1) />',
          'viewBox="0 0 24 24" onload="alert(1)"',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("removes foreign objects with their HTML", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<foreignObject width="10" height="10"><iframe src="https://evil.test"></iframe><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject><path d="M0 0z"/>',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("removes external references and links", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<image href="https://evil.test/x.png" width="4" height="4"/><use xlink:href="https://evil.test/a.svg#b"/><a href="javascript:alert(1)"><path d="M1 1z"/></a><path fill="url(https://evil.test/a.svg#b)" stroke="url(//evil.test/x)" d="M0 0z"/>',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("removes style, animation and unknown elements", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<style>path{fill:url(https://evil.test/x)}</style><path style="fill:red" class="evil" d="M0 0z"><animate attributeName="d" to="M1 1z"/><set attributeName="onclick" to="x()"/></path><text>hi</text><switch><path d="M9 9z"/></switch>',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>').replace("/>", "></path>"));
    });

    it("removes comments, processing instructions and CDATA", () => {
      const svg = cleanSkillSvg(
        `<?xml version="1.0"?><!-- <script>alert(1)</script> --><svg viewBox="0 0 1 1"><![CDATA[<script>x</script>]]><path d="M0 0z"/></svg>`,
      );
      expect(svg).toBe(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0z"/></svg>',
      );
    });

    it("rejects a DOCTYPE with entity declarations", () => {
      expect(
        cleanSkillSvg(
          `<!DOCTYPE svg [<!ENTITY x "y">]><svg viewBox="0 0 1 1"><path d="M0 0z"/></svg>`,
        ),
      ).toBeNull();
    });

    it("drops values that are not plain geometry or paint", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<path d="M0 0z" fill="red;} body{x:1" stroke-width="1&quot; onload=&quot;x" transform="translate(1) alert(1)"/><rect width="javascript:1" height="2"/>',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/><rect height="2"/>'));
    });

    it("does not read inherited object properties as names", () => {
      const svg = cleanSkillSvg(
        wrap(
          '<constructor/><toString d="x"/><path constructor="1" __proto__="2" d="M0 0z"/>',
        ),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("rejects markup that is not a well-formed SVG", () => {
      for (const input of [
        "",
        "hello",
        "<html><body></body></html>",
        "<svg viewBox='0 0 1 1'><path d='M0 0z'></svg>",
        "<svg viewBox='0 0 1 1'><path d='M0 0z'/>",
        "<svg viewBox='0 0 1 1'><path d=\"M0 0z/></svg>",
        "<svg viewBox='0 0 1 1'><</svg>",
        "<svg viewBox='0 0 1 1'></svg>",
        "<svg><path d='M0 0z'/></svg>",
        "<path d='M0 0z'/>",
        "<svg viewBox='0 0 1 1'><g/></svg>",
      ])
        expect(cleanSkillSvg(input)).toBeNull();
    });

    it("keeps only the first root", () => {
      const svg = cleanSkillSvg(
        `${wrap('<path d="M0 0z"/>')}<svg viewBox="0 0 1 1"><path d="M9 9z"/></svg>`,
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });

    it("drops a nested svg", () => {
      const svg = cleanSkillSvg(
        wrap('<svg viewBox="0 0 1 1"><path d="M9 9z"/></svg><path d="M0 0z"/>'),
      );
      expect(svg).toBe(wrap('<path d="M0 0z"/>'));
    });
  });

  describe("limits", () => {
    it("rejects input over the size cap", () => {
      expect(
        cleanSkillSvg(wrap(`<path d="${"M0 0z".repeat(40_000)}"/>`)),
      ).toBeNull();
    });

    it("rejects output over the size cap", () => {
      const row = `<path d="${"M0 0h1v1z".repeat(150)}"/>`;
      expect(cleanSkillSvg(wrap(row.repeat(2)))).not.toBeNull();
      expect(cleanSkillSvg(wrap(row.repeat(30)))).toBeNull();
    });

    it("rejects an icon whose outline was dropped", () => {
      expect(cleanSkillSvg(wrap('<path d="M0 0z; alert(1)"/>'))).toBeNull();
      expect(
        cleanSkillSvg(wrap(`<path d="${"M0 0z".repeat(5_000)}"/>`)),
      ).toBeNull();
      expect(cleanSkillSvg(wrap('<polygon points="0,0 a"/>'))).toBeNull();
    });

    it("rejects too many elements", () => {
      expect(cleanSkillSvg(wrap('<path d="M0 0z"/>'.repeat(700)))).toBeNull();
    });
  });
});
