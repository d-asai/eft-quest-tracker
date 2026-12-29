import { useEffect, useMemo, useState } from "react";
import type { Mode } from "../shared/types";
import { readWikiPage } from "./wiki-page";

interface Props {
  mode: Mode;
  questId: string;
  link: string;
}

/** The guide, build and pictures from the quest's wiki page. */
export function WikiGuide({ mode, questId, link }: Props) {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sections = useMemo(() => (html === null ? [] : readWikiPage(html)), [html]);

  useEffect(() => {
    let current = true;
    setFailed(false);
    window.tracker.getWikiPage(mode, questId).then(
      (page) => current && setHtml(page),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [mode, questId, attempt]);

  if (failed) {
    return (
      <div className="where">
        <span className="muted">The wiki guide could not be loaded.</span>
        <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
      </div>
    );
  }
  if (html === null) return <p className="muted where">Loading the wiki guide…</p>;
  return (
    <div className="guide" role="region" aria-label="Wiki guide">
      {sections.map(({ title, content }) => (
        <section key={title}>
          <h3 className="group-head">{title}</h3>
          {content}
        </section>
      ))}
      <p className="muted source">
        Shortened from{" "}
        <a href={link} target="_blank" rel="noreferrer">
          this page
        </a>{" "}
        of the Escape from Tarkov Wiki,{" "}
        <a href="https://www.fandom.com/licensing" target="_blank" rel="noreferrer">
          CC BY-NC-SA
        </a>
        . It is written by players and may be out of date.
      </p>
    </div>
  );
}
