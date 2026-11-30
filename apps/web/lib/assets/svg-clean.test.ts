import { describe, expect, it } from "vitest";
import { cleanSvg } from "./svg-clean";

const wrap = (body: string, attributes = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${attributes}>${body}</svg>`;

describe("cleanSvg", () => {
  it("keeps shapes, gradients and local references", () => {
    const source = `<?xml version="1.0"?><!-- logo -->
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64" class="x" data-name="a">
        <defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs>
        <path d="M0 0h64v64H0z" fill="url(#g)"/>
        <circle cx="32" cy="32" r="8" fill='#fff'/>
      </svg>`;
    const cleaned = cleanSvg(source);
    expect(cleaned).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path d="M0 0h64v64H0z" fill="url(#g)"/><circle cx="32" cy="32" r="8" fill="#fff"/></svg>',
    );
  });

  it.each([
    ["a script element", wrap("<script>alert(1)</script>")],
    ["an event handler", wrap('<path d="M0 0" onload="alert(1)"/>')],
    ["an event handler on the root", wrap("", ' onclick="x()"')],
    ["foreignObject", wrap("<foreignObject><div/></foreignObject>")],
    ["an image element", wrap('<image href="https://evil.test/a.png"/>')],
    ["a use element", wrap('<use href="#a"/>')],
    ["an anchor", wrap('<a href="javascript:alert(1)"><path d="M0 0"/></a>')],
    [
      "a style element",
      wrap("<style>@import url(https://evil.test/a.css)</style>"),
    ],
    ["a style attribute", wrap('<path d="M0 0" style="fill:red"/>')],
    [
      "an animation",
      wrap('<set attributeName="href" to="javascript:alert(1)"/>'),
    ],
    ["an href", wrap('<path d="M0 0" href="https://evil.test"/>')],
    ["an xlink href", wrap('<path d="M0 0" xlink:href="https://evil.test"/>')],
    [
      "a remote url()",
      wrap('<path d="M0 0" fill="url(https://evil.test/a.svg#x)"/>'),
    ],
    [
      "a data url()",
      wrap('<path d="M0 0" fill="url(data:image/svg+xml;base64,AAAA)"/>'),
    ],
    ["a javascript value", wrap('<path d="M0 0" fill="javascript:alert(1)"/>')],
    ["an entity in a value", wrap('<path d="M0 0" fill="&#106;avascript:x"/>')],
    ["a doctype", `<!DOCTYPE svg [<!ENTITY a "b">]>${wrap("")}`],
    ["CDATA", wrap("<![CDATA[x]]>")],
    ["a processing instruction", wrap("<?php echo 1 ?>")],
    ["visible text", wrap("hello")],
    ["a second root", `${wrap("")}${wrap("")}`],
    ["a nested svg", wrap('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["a wrong namespace", '<svg xmlns="http://evil.test/ns"></svg>'],
    ["a missing namespace", "<svg><path d='M0 0'/></svg>"],
    ["an unclosed element", wrap("<g>").replace("</svg>", "")],
    ["a mismatched close", wrap("<g></path>")],
    ["a duplicate attribute", wrap('<path d="M0 0" d="M1 1"/>')],
    ["a broken tag", wrap('<path d="M0 0" "/>')],
    ["not an svg root", '<html xmlns="http://www.w3.org/2000/svg"></html>'],
    ["an empty file", ""],
  ])("rejects %s", (_name, source) => {
    expect(cleanSvg(source)).toBeNull();
  });

  it("rejects a file over 1 MiB", () => {
    expect(cleanSvg(wrap(`<g id="${"a".repeat(1_048_577)}"/>`))).toBeNull();
  });

  it("rejects nesting deeper than 32 elements", () => {
    expect(cleanSvg(wrap("<g>".repeat(40) + "</g>".repeat(40)))).toBeNull();
  });
});
