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
  const full = element.closest("a")?.getAttribute("href") ?? "";
  return (
    <Picture
      key={key}
      source={source}
      full={full.startsWith(PICTURES) ? full : ""}
      width={Number(element.getAttribute("width")) || undefined}
      height={Number(element.getAttribute("height")) || undefined}
    />
  );
}

const span = (element: Element, name: string) => Number(element.getAttribute(name)) || undefined;
