// Stroke icons from the mockup. Decorative: the link or button they sit in
// carries the name (aria-label).

const base = {
  "aria-hidden": true,
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function BackIcon() {
  return (
    <svg {...base} strokeWidth={2.5}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function GearIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </svg>
  );
}

export function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg {...base} fill={filled ? "#FFC83D" : "none"}>
      <path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg {...base} width={20} height={20} strokeWidth={2.5}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg {...base} width={14} height={14} strokeWidth={3}>
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}
