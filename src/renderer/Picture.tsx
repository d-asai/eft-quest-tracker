import { useRef, useState } from "react";

interface Props {
  source: string;
  /** The full-size version, or empty when there is none to show. */
  full: string;
  width: number | undefined;
  height: number | undefined;
}

/**
 * A wiki picture. Clicking it shows it as large as the window allows.
 * The wiki keeps some pictures behind a check for real visitors. Those can only be seen on the wiki itself.
 */
export function Picture({ source, full, width, height }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [missing, setMissing] = useState(false);
  const [noFull, setNoFull] = useState(false);
  if (missing) return <span className="missing muted">Picture only on the wiki page</span>;
  const image = <img src={source} width={width} height={height} alt="" loading="lazy" onError={() => setMissing(true)} />;
  if (!full) return image;
  return (
    <>
      <button
        className="picture"
        aria-label="Enlarge picture"
        onClick={() => {
          setOpened(true);
          dialog.current!.showModal();
        }}
      >
        {image}
      </button>
      <dialog ref={dialog} className="enlarged" aria-label="Picture" onClick={() => dialog.current!.close()}>
        {opened && <img src={noFull ? source : full} alt="" onError={() => setNoFull(true)} />}
      </dialog>
    </>
  );
}
