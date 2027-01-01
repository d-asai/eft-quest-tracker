import { createElement, type ReactNode } from "react";
import { Picture } from "./Picture";

// Turns a wiki page into our own elements. Only what is named here gets through: no scripts, styles or frames,
// links only to the wiki, and pictures only from its picture server.

export interface Section {
  title: string;
  content: ReactNode[];
}

const WIKI = "https://escapefromtarkov.fandom.com";
const PICTURES = "https://static.wikia.nocookie.net/";
/** Smaller pictures are icons. */
const MIN_ENLARGED = 200;
/** Already on the quest page, or no help with the quest. */
const LEFT_OUT = ["Dialogue", "Failure Dialogue", "Objectives", "Trivia", "See also"];
const KEPT = new Set("p ul ol li b strong i em h3 h4 h5 table thead tbody tr th td br hr code blockquote dl dt dd sup sub".split(" "));
const DROPPED = "script, style, noscript, iframe, object, .navbox, .mobileonly, .mw-empty-elt, .mw-editsection, .toc";
/** Text directly in these is only line breaks between the parts. */
const NO_TEXT = new Set(["table", "thead", "tbody", "tr", "ul", "ol", "dl"]);

/** The helpful sections of a quest page, with the rewards last. */
export function readWikiPage(html: string): Section[] {
  // The page's security policy would report every style attribute, although none of them is used.
  const page = new DOMParser().parseFromString(html.replace(/\sstyle="[^"]*"/g, ""), "text/html");
  const sections: Section[] = [];
  let current: Section | null = null;
  for (const node of (page.querySelector(".mw-parser-output") ?? page.body).childNodes) {
    if (node.nodeName === "H2") sections.push((current = { title: node.textContent!.trim(), content: [] }));
    else current?.content.push(convert(node, current.content.length));
  }
  const shown = sections.filter(({ title, content }) => !LEFT_OUT.includes(title) && content.some((part) => part !== null));
  return [...shown.filter(({ title }) => title !== "Rewards"), ...shown.filter(({ title }) => title === "Rewards")];
}

function convert(node: Node, key: number): ReactNode {
  if (node.nodeType === 3) return node.textContent!.trim() || !NO_TEXT.has(node.parentNode!.nodeName.toLowerCase()) ? node.textContent : null;
  if (node.nodeType !== 1) return null;
  const element = node as Element;
  if (element.matches(DROPPED)) return null;
  if (element.matches(".tabber")) return <div key={key}>{tabs(element)}</div>;

  const name = element.localName;
  if (name === "img") return picture(element, key);
  if (name === "table" && isItemTable(element as HTMLTableElement)) return itemRows(element as HTMLTableElement, key);
  const children = [...element.childNodes].map(convert);
  if (name === "a") {
    const href = element.getAttribute("href") ?? "";
    if (!href.startsWith("/wiki/") || element.querySelector("img")) return <span key={key}>{children}</span>;
    return (
      <a key={key} href={WIKI + href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  if (name === "br" || name === "hr") return createElement(name, { key });
  if (name === "table") {
    return (
      <div key={key} className="table">
        <table>{children}</table>
      </div>
    );
  }
  if (name === "td" || name === "th") return createElement(name, { key, colSpan: span(element, "colspan"), rowSpan: span(element, "rowspan") }, children);
  if (element.matches(".gallery, .gallerytext")) return createElement(name === "ul" ? "ul" : "div", { key, className: element.classList[0] }, children);
  if (KEPT.has(name)) return createElement(name, { key }, children);
  return name === "div" ? <div key={key}>{children}</div> : <span key={key}>{children}</span>;
}

const textOf = (element: Element | undefined) => element?.textContent?.trim() ?? "";
const headerOf = (table: HTMLTableElement) => [...table.rows].find((row) => textOf(row.cells[0]) === "Icon");

/** Tables with a picture, a name and some facts for each item. Anything less regular stays a table. */
function isItemTable(table: HTMLTableElement): boolean {
  const header = headerOf(table);
  if (!header || header.cells.length < 3) return false;
  return [...table.rows].slice(header.rowIndex + 1).every((row) => row.cells.length === header.cells.length && !row.querySelector("[rowspan], [colspan], table"));
}

/** One row for each item, instead of a wide table. */
function itemRows(table: HTMLTableElement, key: number): ReactNode {
  const header = headerOf(table)!;
  const titles = [...header.cells].map(textOf);
  const title = [...table.rows].slice(0, header.rowIndex).map((row) => textOf(row.cells[0])).join(" ");
  return (
    <div key={key}>
      {title && <h4>{title}</h4>}
      <ul className="item-rows">
        {[...table.rows].slice(header.rowIndex + 1).map((row, index) => {
          const cell = (wanted: RegExp) => row.cells[titles.findIndex((name) => wanted.test(name))];
          const amount = textOf(cell(/^Amount$/i));
          const facts = [textOf(cell(/^Requirement$/i)), /^yes/i.test(textOf(cell(/^Find in raid$/i))) && "found in raid", sellers(cell(/^Sold by$/i), cell(/^Loyalty level$/i))];
          const others = [...row.cells].filter((_, at) => at > 1 && !/^(Amount|Requirement|Find in raid|Sold by|Loyalty level)$/i.test(titles[at]!) && textOf(row.cells[at]));
          return (
            <li key={index}>
              <span className="item-picture">{[...row.cells[0]!.childNodes].map(convert)}</span>
              <div>
                <p>
                  {Number(amount) !== 1 && /^\d/.test(amount) && <span className="amount">{amount}× </span>}
                  {[...row.cells[1]!.childNodes].map(convert)}
                </p>
                <p className="muted">{facts.filter(Boolean).join(" · ")}</p>
                {others.map((other) => (
                  <div key={other.cellIndex} className="muted">
                    {[...other.childNodes].map(convert)}
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The wiki lists traders and their levels in two cells, with lines between them. */
function sellers(traders: Element | undefined, levels: Element | undefined): string {
  const parts = (cell: Element | undefined) => (cell?.innerHTML ?? "").split(/<hr[^>]*>/).map((html) => textOf(new DOMParser().parseFromString(html, "text/html").body));
  const level = parts(levels);
  return parts(traders)
    .map((trader, index) => [trader, level[index]].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(", ");
}

/** The wiki's tabs, one below the other. */
function tabs(element: Element): ReactNode[] {
  const titles = [...element.querySelectorAll(".wds-tabs__tab-label")].map((label) => label.textContent!.trim());
  return [...element.children]
    .filter((child) => child.matches(".wds-tab__content"))
    .map((child, index) => (
      <div key={index}>
        <h4>{titles[index]}</h4>
        {[...child.childNodes].map(convert)}
      </div>
    ));
}

function picture(element: Element, key: number): ReactNode {
  const source = element.getAttribute("data-src") ?? element.getAttribute("src") ?? "";
  if (!source.startsWith(PICTURES)) return null;
  const link = element.closest("a")?.getAttribute("href") ?? "";
  const width = Number(element.getAttribute("width")) || undefined;
  // Pictures in the guide that link nowhere can still be enlarged. Icons link to the page of the item.
  const full = link.startsWith(PICTURES) ? link : !link && (width ?? 0) >= MIN_ENLARGED ? source : "";
  return (
    <Picture
      key={key}
      source={source}
      full={full}
      width={width}
      height={Number(element.getAttribute("height")) || undefined}
      caption={textOf(element.closest(".gallerybox")?.querySelector(".gallerytext") ?? undefined) || (link.startsWith("/wiki/") ? "" : (element.closest("a")?.title ?? ""))}
    />
  );
}

const span = (element: Element, name: string) => Number(element.getAttribute(name)) || undefined;
