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

test("shows item tables as rows, and leaves irregular ones as they are", () => {
  const table = (head: string[], ...rows: string[]) =>
    `<table><tbody><tr><th colspan="6">Related Quest Items</th></tr><tr>${head.map((name) => `<th>${name}\n</th>`).join("")}</tr>${rows.join("")}</tbody></table>`;
  const icon = `<td><a href="/wiki/Salewa"><img src="${PICTURE}" width="64"></a></td>`;
  const [[, needed]] = read(
    `<h2>Guide</h2>${table(["Icon", "Item name", "Amount", "Requirement", "Find in raid", "Notes"], `<tr>${icon}<td><a href="/wiki/Salewa">Salewa</a></td><td>3</td><td>Handover item</td><th>Yes</th><td>Any condition</td></tr>`)}`,
  ) as [[string, string]];
  expect(needed).not.toContain("<table");
  expect(needed).toContain("<h4>Related Quest Items</h4>");
  expect(needed.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|")).toBe("|Related Quest Items|3× |Salewa|Handover item · found in raid|Any condition|");

  const [[, sold]] = read(
    `<h2>Build</h2>${table(["Icon", "Attachment", "Sold By", "Loyalty Level"], `<tr>${icon}<td>Grip</td><td>Mechanic<hr>Jaeger</td><td>LL1 (Barter)<hr>LL2</td></tr>`)}`,
  ) as [[string, string]];
  expect(sold).toContain("Mechanic LL1 (Barter), Jaeger LL2");

  const [[, irregular]] = read(`<h2>Build</h2>${table(["Icon", "Attachment", "Sold By"], `<tr>${icon}<td colspan="2">Grip</td></tr>`)}`) as [[string, string]];
  expect(irregular).toContain("<table");
});
