// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { readWikiPage } from "./wiki-page";

const PICTURE = "https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/1/11/Part.png";
const read = (body: string) => readWikiPage(`<div class="mw-parser-output">${body}</div>`).map(({ title, content }) => [title, renderToStaticMarkup(content)]);

test("keeps the helpful sections and puts the rewards last", () => {
  const page = "<p>Intro</p><h2>Dialogue</h2><p>Hi</p><h2>Rewards</h2><p>EXP</p><h2>Guide</h2><p>Go there</p><table class='navbox'></table><h2>Notes</h2>";
  expect(read(page)).toEqual([
    ["Guide", "<p>Go there</p>"],
    ["Rewards", "<p>EXP</p>"],
  ]);
});

test("stacks tabs under their titles and reads late-loading pictures", () => {
  const tab = (content: string) => `<div class="wds-tab__content">${content}</div>`;
  const label = (title: string) => `<li><div class="wds-tabs__tab-label"><a href="#">${title}</a></div></li>`;
  const [[, html]] = read(
    `<h2>Build</h2><div class="tabber"><ul>${label("Shopping List")}${label("Inspect View")}</ul>` +
      `${tab('<div class="mobileonly">Shopping List</div><table><tbody><tr><td colspan="2"><a href="/wiki/MP5">MP5</a></td></tr></tbody></table>')}` +
      `${tab(`<img src="data:image/gif;base64,x" data-src="${PICTURE}" width="127" height="64">`)}</div>`,
  ) as [[string, string]];
  expect(html.match(/<h4>.*?<\/h4>/g)).toEqual(["<h4>Shopping List</h4>", "<h4>Inspect View</h4>"]);
  expect(html).toContain('<td colSpan="2"><a href="https://escapefromtarkov.fandom.com/wiki/MP5" target="_blank" rel="noreferrer">MP5</a></td>');
  expect(html).toContain(`src="${PICTURE}" width="127" height="64"`);
});

test("lets nothing active or foreign through", () => {
  const [[, html]] = read(
    '<h2>Guide</h2><script>bad()</script><iframe src="https://example.com"></iframe><p onclick="bad()" style="color:red">Text</p>' +
      '<a href="javascript:bad()">one</a><a href="https://example.com">two</a><img src="https://example.com/x.png" onerror="bad()"><svg onload="bad()"></svg><form><input></form>',
  ) as [[string, string]];
  expect(html).not.toMatch(/bad|example|script|iframe|style|href|<img|<svg|<form|<input/);
  expect(html).toContain("<p>Text</p>");
});
