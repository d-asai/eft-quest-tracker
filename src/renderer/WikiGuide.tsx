import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Mode } from "../shared/types";
import { asStrings, useSaved } from "./saved";
import { readWikiPage } from "./wiki-page";

interface Props {
  mode: Mode;
  questId: string;
  /** Empty when the quest has no wiki page. */
  link: string;
  /** From tarkov.dev. Shown between the guide and the rewards. */
  requirements: string[];
}

const REQUIREMENTS = "Requirements";
const REWARDS = "Rewards";

/** The guide, build, requirements and rewards. Each part can be folded away, and stays that way for every quest. */
export function WikiGuide({ mode, questId, link, requirements }: Props) {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [closed, setClosed] = useSaved("closed-sections", asStrings);
  const sections = useMemo(() => (html === null ? [] : readWikiPage(html)), [html]);

  useEffect(() => {
    if (!link) return;
    let current = true;
    setFailed(false);
    window.tracker.getWikiPage(mode, questId).then(
      (page) => current && setHtml(page),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [mode, questId, link, attempt]);

  const section = (title: string, content: ReactNode) => (
    <details key={title} className="section" open={!closed.includes(title)}>
      <summary
        className="group-head"
        onClick={(event) => {
          event.preventDefault(); // React opens and closes it, so that the choice is kept.
          setClosed(closed.includes(title) ? closed.filter((other) => other !== title) : [...closed, title]);
        }}
      >
        {title}
      </summary>
      {content}
    </details>
  );
  const fromWiki = (wanted: string) => sections.find(({ title }) => title === wanted)?.content;
  const needed = fromWiki(REQUIREMENTS);
  const rewards = fromWiki(REWARDS);
  return (
    <div className="guide" role="region" aria-label="Wiki guide">
      {failed ? (
        <div className="where">
          <span className="muted">The wiki guide could not be loaded.</span>
          <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
        </div>
      ) : (
        link && html === null && <p className="muted where">Loading the wiki guide…</p>
      )}
      {sections.filter(({ title }) => ![REQUIREMENTS, REWARDS].includes(title)).map(({ title, content }) => section(title, content))}
      {(requirements.length > 0 || needed) &&
        section(
          REQUIREMENTS,
          <>
            {requirements.length > 0 && (
              <ul>
                {requirements.map((requirement) => (
                  <li key={requirement}>{requirement}</li>
                ))}
              </ul>
            )}
            {needed}
          </>,
        )}
      {rewards && section(REWARDS, rewards)}
      {html !== null && (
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
      )}
    </div>
  );
}
