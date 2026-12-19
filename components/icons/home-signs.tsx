import type { ReactNode } from "react";

/**
 * The home signs: hand-drawn marks for the things a household keeps coming back to.
 * They are not controls. Lucide still draws every button and chevron. These are for More rows,
 * domain headers, section signs and the empty-state sign, and they take their colour from the
 * words beside them with `currentColor`.
 *
 * `SIGNS` is the pilot sixteen, kept as their own map so the pilot can still be compared with the
 * emoji. `MORE_SIGNS` is every row More shows: the pilot marks, the seven added for rows that had
 * none, and a single-person mark so Profile and People are not the same drawing.
 */

type SignProps = { size?: number; className?: string };

function Sign({ size = 24, className, children }: SignProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function HomeSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M3.2 11 12 3.8 20.8 11" />
      <path d="M5.2 9.8V20h13.6V9.8" />
      <path d="M9.6 20v-5.4h4.8V20" />
      <path d="M8.2 13.2h2.1" />
    </Sign>
  );
}

export function MoneySign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M9.2 9.1c0-1 1.1-1.7 2.8-1.7s2.8.6 2.8 1.6-1 1.4-2.8 1.8-2.8.9-2.8 1.9 1.1 1.6 2.8 1.6 2.8-.6 2.8-1.6" />
      <path d="M12 6.6v10.8" />
    </Sign>
  );
}

export function CareSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M12 9.4c-.9-1.8-3.6-1.6-3.6.5 0 1.7 2.2 3.1 3.6 4.3 1.4-1.2 3.6-2.6 3.6-4.3 0-2.1-2.7-2.3-3.6-.5Z" />
      <path d="M4.6 14.6c0 3.2 3.2 5.4 7.4 5.4s7.4-2.2 7.4-5.4" />
      <path d="M3.2 17.4 4.6 14.6M20.8 17.4l-1.4-2.8" />
    </Sign>
  );
}

export function FamilySign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="8.1" cy="7.4" r="2.4" />
      <circle cx="15.9" cy="7.4" r="2.4" />
      <circle cx="12" cy="14.7" r="2" />
      <path d="M3.6 17.4c0-2.7 2-4.6 4.5-4.6 1.7 0 3.1.8 3.8 2.1" />
      <path d="M20.4 17.4c0-2.7-2-4.6-4.5-4.6-1.7 0-3.1.8-3.8 2.1" />
    </Sign>
  );
}

export function PaperSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M6.4 3.4h7.2l4 4V20.6H6.4Z" />
      <path d="M13.6 3.4v4h4" />
      <path d="M9.2 11.4h5.6M9.2 14.4h5.6M9.2 17.2h3.4" />
    </Sign>
  );
}

export function KeySign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="8.2" cy="9.5" r="3.6" />
      <path d="m10.8 12.1 8 8" />
      <path d="m15.8 17.1 1.9-1.9M18 19.3l1.9-1.9" />
    </Sign>
  );
}

export function PetSign(props: SignProps) {
  return (
    <Sign {...props}>
      <ellipse cx="12" cy="15.6" rx="3.9" ry="3.1" />
      <ellipse cx="6.4" cy="10.6" rx="1.9" ry="2.2" />
      <ellipse cx="9.6" cy="6.9" rx="1.8" ry="2.2" />
      <ellipse cx="14.4" cy="6.9" rx="1.8" ry="2.2" />
      <ellipse cx="17.6" cy="10.6" rx="1.9" ry="2.2" />
    </Sign>
  );
}

export function GiftSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4.4 9.8h15.2v10.4H4.4Z" />
      <path d="M3.2 6.9h17.6v2.9H3.2Z" />
      <path d="M12 6.9v13.3" />
      <path d="M12 6.9C10.9 4.6 8 4.7 8 6.2c0 1.4 2.9 1.5 4 .7 1.1.8 4 .7 4-.7 0-1.5-2.9-1.6-4 .7Z" />
    </Sign>
  );
}

export function StorySign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4 5.2c2.9-.9 5.4-.7 8 1.1 2.6-1.8 5.1-2 8-1.1v13.9c-2.9-.9-5.4-.7-8 1.1-2.6-1.8-5.1-2-8-1.1Z" />
      <path d="M12 6.3v13.9" />
      <path d="M7 9.2c1.2-.2 2.3 0 3.2.5M7 12.4c1.2-.2 2.3 0 3.2.5" />
    </Sign>
  );
}

export function DateSign(props: SignProps) {
  return (
    <Sign {...props}>
      <rect x="3.6" y="6.2" width="16.8" height="14.2" rx="1.6" />
      <path d="M7.8 3.4v4.6M16.2 3.4v4.6M3.6 10.6h16.8" />
      <path d="M7.8 14.2h2.1" />
    </Sign>
  );
}

export function WarningSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M12 3.6 21.2 20H2.8Z" />
      <path d="M12 9.2v4.9M12 17.2h.01" />
    </Sign>
  );
}

export function InfoSign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11v5.7M12 7.7h.01" />
    </Sign>
  );
}

export function SchoolSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M2.4 8.9 12 4.5l9.6 4.4L12 13.3Z" />
      <path d="M6.2 10.8v4.9c0 1.5 2.6 2.8 5.8 2.8s5.8-1.3 5.8-2.8v-4.9" />
      <path d="M21.6 8.9v5.4" />
    </Sign>
  );
}

export function FoodSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4 13.1h16a8 8 0 0 1-16 0Z" />
      <path d="M8 9.6c0-1 .9-1.7.9-2.8M12 9.6c0-1 .9-1.7.9-2.8M16 9.6c0-1 .9-1.7.9-2.8" />
    </Sign>
  );
}

export function CarSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M3.2 14.2 5 9.9c.4-1 1.4-1.6 2.5-1.6h9c1.1 0 2.1.6 2.5 1.6l1.8 4.3" />
      <path d="M3.2 14.2h17.6v3.7H3.2Z" />
      <path d="M7.4 10.2 9 6.7h6l1.6 3.5" />
      <circle cx="7.2" cy="18" r="1.8" />
      <circle cx="16.8" cy="18" r="1.8" />
    </Sign>
  );
}

export function HealthSign(props: SignProps) {
  return (
    <Sign {...props}>
      <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.2" />
      <path d="M12 8.2v7.6M8.2 12h7.6" />
    </Sign>
  );
}

export function PersonSign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="12" cy="7.8" r="3.2" />
      <path d="M5.6 20c0-3.6 2.9-6 6.4-6s6.4 2.4 6.4 6" />
    </Sign>
  );
}

export function FindSign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="10.6" cy="10.6" r="5.4" />
      <path d="m14.8 14.8 5 5" />
      <path d="M8.4 10.6a2.2 2.2 0 0 1 2.2-2.2" />
    </Sign>
  );
}

export function DeviceSign(props: SignProps) {
  return (
    <Sign {...props}>
      <rect x="7.2" y="2.8" width="9.6" height="18.4" rx="2.6" />
      <path d="M10.8 5.4h2.4" />
      <path d="M12 18.2h.01" />
    </Sign>
  );
}

export function ActivitySign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4.9 9.2a7.6 7.6 0 1 1-.1 5.6" />
      <path d="M4.6 5.2v4h4" />
      <path d="M12 8.6v4l2.7 1.6" />
    </Sign>
  );
}

export function SettingsSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4 7.4h6.2M14.2 7.4h5.8" />
      <circle cx="12.2" cy="7.4" r="2" />
      <path d="M4 12h10.2M18.2 12h1.8" />
      <circle cx="16.2" cy="12" r="2" />
      <path d="M4 16.6h3.2M11.2 16.6h8.8" />
      <circle cx="9.2" cy="16.6" r="2" />
    </Sign>
  );
}

export function ChildSign(props: SignProps) {
  return (
    <Sign {...props}>
      <circle cx="12" cy="8" r="2.9" />
      <path d="M8.4 20c0-3.6 1.6-5.9 3.6-5.9s3.6 2.3 3.6 5.9" />
      <path d="M9.4 14.8 8 16.4M14.6 14.8 16 16.4" />
    </Sign>
  );
}

export function BoxSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M4 7.6h16v12.2H4Z" />
      <path d="M4 7.6 6.4 3.8h11.2L20 7.6" />
      <path d="M4 11.3h16M12 7.6v3.7" />
    </Sign>
  );
}

export function DoveSign(props: SignProps) {
  return (
    <Sign {...props}>
      <path d="M16 7.4h.01" />
      <path d="M3.6 17.6H12a7.4 7.4 0 0 0 7.4-7.4V7.2a3.7 3.7 0 0 0-6.7-2.1L3 19" />
      <path d="m19.4 7.2 2 .5-2 .5" />
      <path d="M10 17.6v2.6M14 17.4v2.4" />
      <path d="M7 17.6a5.6 5.6 0 0 0 3.6-9.9" />
    </Sign>
  );
}

/** The set in the order the words are written, so a reviewer can read it beside `ICON_NAMES`. */
export const SIGNS = {
  home: HomeSign,
  money: MoneySign,
  care: CareSign,
  family: FamilySign,
  paper: PaperSign,
  key: KeySign,
  pet: PetSign,
  gift: GiftSign,
  story: StorySign,
  date: DateSign,
  warning: WarningSign,
  info: InfoSign,
  school: SchoolSign,
  food: FoodSign,
  car: CarSign,
  health: HealthSign,
} as const;

export type SignName = keyof typeof SIGNS;

/**
 * Every row on More, by the word the page uses for it. Profile and People are deliberately
 * different marks: one person, and the family together. The tint and the chevron stay on the row;
 * the sign only draws the thing, in the row's own colour.
 */
export const MORE_SIGNS = {
  profile: PersonSign,
  find: FindSign,
  call: WarningSign,
  medicines: HealthSign,
  knows: PaperSign,
  planning: DoveSign,
  made: GiftSign,
  away: BoxSign,
  devices: DeviceSign,
  people: FamilySign,
  features: SettingsSign,
  children: ChildSign,
  activity: ActivitySign,
  money: MoneySign,
} as const;

export type MoreSignName = keyof typeof MORE_SIGNS;
