const icons = {
  user: "M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  star: "m12 2.8 2.95 6 6.62.97-4.8 4.65 1.14 6.58L12 17.9 6.09 21l1.14-6.58-4.8-4.65L9.05 8.8Z",
  blind:
    "M3 3l18 18M10.5 5.2 12 5c4.3 0 7.6 3.1 10 7a21 21 0 0 1-3.1 4M6.4 6.6A17.9 17.9 0 0 0 2 12c2.4 4 5.7 7 10 7q3 0 5.3-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2",
  eye: "M2 12q4.4-7 10-7t10 7q-4.4 7-10 7T2 12ZM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0Z",
  flip: "M4 10a8.3 8.3 0 0 1 13.9-4.1L20 8M20 3v5h-5m5 6a8.3 8.3 0 0 1-13.9 4.1L4 16m0 5v-5h5",
  first: "M5 5v14m13-13-7 6 7 6",
  previous: "m15 5-7 7 7 7",
  play: "M7 4.6Q7 3 8.5 4l12 7q1.6 1 0 2l-12 7Q7 21 7 19.4Z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  next: "m9 5 7 7-7 7",
  last: "M19 5v14M6 6l7 6-7 6",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5.5 5.5",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.3M3 12h.3M3 18h.3",
  people:
    "M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M17 5a3.5 3.5 0 0 1 0 6.4M18 14.5q4 .6 4 5.5",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  external: "M6 18 18 6M7 6h11v11",
  sort: "M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4",
  up: "M12 20V4M5 11l7-7 7 7",
};
export function Icon({
  name,
  size = 20,
  filled = false,
}: {
  name: keyof typeof icons;
  size?: number;
  filled?: boolean;
}) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "play" || name === "pause" ? 0 : 1.9}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
