const ICONS = {
  quests: "M4 5h2M9 5h11M4 12h2M9 12h11M4 19h2M9 19h11",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  settings: "M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h9M17 18h3M15 16v4",
  pin: "M9 3h6l-1 7 4 4H6l4-4zM12 14v7",
  more: "M5 11.2v1.6M12 11.2v1.6M19 11.2v1.6M4.2 12h1.6M11.2 12h1.6M18.2 12h1.6",
  unknown: "M9 9a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 2.2M12 17.5v.01",
  sidebar: "M3 4h18v16H3zM9 4v16",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  whole: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  target: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v5M12 17v5M2 12h5M17 12h5",
  turnLeft: "M4 4v6h6M4.6 10A8 8 0 1 1 4 14",
  turnRight: "M20 4v6h-6M19.4 10A8 8 0 1 0 20 14",
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  check: "M4 12.5l5 5L20 6.5",
  bag: "M5 8h14v12H5zM9 8V6a3 3 0 0 1 6 0v2M9 13h6",
  close: "M6 6l12 12M18 6 6 18",
};
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}
