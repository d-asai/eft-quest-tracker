import { useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "./Icon";

interface Props {
  source: string;
  /** The full-size version, or empty when the picture is only an icon. */
  full: string;
  width: number | undefined;
  height: number | undefined;
  caption: string;
}

/**
 * A wiki picture. Clicking it opens it as large as the window allows, with the guide's other pictures one click away.
 * The wiki keeps some pictures behind a check for real visitors. Those can only be seen on the wiki itself.
 */
export function Picture({ source, full, width, height, caption }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [missing, setMissing] = useState(false);
  const [noFull, setNoFull] = useState(false);
  if (missing) return <span className="missing muted">Picture only on the wiki page</span>;
  const image = <img src={source} width={width} height={height} alt="" loading="lazy" onError={() => setMissing(true)} />;
  if (!full) return image;

  const others = () => [...(button.current?.closest(".guide")?.querySelectorAll<HTMLButtonElement>(".section[open] .picture") ?? [])];
  const go = (step: number) => {
    const all = others();
    dialog.current!.close();
    all.at((all.indexOf(button.current!) + step) % all.length)!.click();
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  };
  return (
    <>
      <button
        ref={button}
        className="picture"
        aria-label="Enlarge picture"
        onClick={() => {
          setOpened(true);
          dialog.current!.showModal();
        }}
      >
        {image}
      </button>
      <dialog ref={dialog} className="enlarged" aria-label="Picture" onClick={() => dialog.current!.close()} onClose={() => setOpened(false)} onKeyDown={press}>
        {opened && (
          <>
            <img src={noFull ? source : full} alt="" onError={() => setNoFull(true)} />
            <div className="viewer-tools" onClick={(event) => event.stopPropagation()}>
              <p>{caption}</p>
              {others().length > 1 && (
                <>
                  <button className="icon-button" aria-label="Previous picture" title="Previous picture" onClick={() => go(-1)}>
                    <Icon name="previous" />
                  </button>
                  <button className="icon-button" aria-label="Next picture" title="Next picture" onClick={() => go(1)}>
                    <Icon name="next" />
                  </button>
                </>
              )}
              <button className="icon-button" aria-label="Close picture" title="Close" onClick={() => dialog.current!.close()}>
                <Icon name="close" />
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
