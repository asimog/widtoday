/** Something that has come due, or is coming later today. */
export type DueItem = {
  /** Always the same for the same thing on the same day. */
  key: string;
  kind: "reminder" | "medicine" | "refill" | "checkin" | "task";
  id: string;
  title: string;
  note: string;
  date: string;
  /** The date in words. */
  day: string;
  /** Such as 17:30. Empty means any time that day. */
  time: string;
  /** Its time has passed. */
  late: boolean;
};
