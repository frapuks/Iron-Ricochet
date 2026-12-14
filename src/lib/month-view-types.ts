import type { Locale } from "@/i18n/config";
import type { DisplayName } from "./display-name";
import type { PassageType } from "./token-view-types";

export type MonthStory = { id: string; text: string; language: Locale; editedAt: string | null };

export type MonthPassage = {
  id: string;
  type: PassageType;
  /** YYYY-MM-DD */
  date: string;
  city: string;
  disputed: boolean;
  /** Null unless the passage is shared (R7). */
  shared: { name: DisplayName; role: "ORIGIN" | "RECEIVER"; story: MonthStory } | null;
};

/** Public view: deliberately has no token code anywhere (R8). */
export type TokenOfTheMonthView = {
  /** YYYY-MM */
  month: string;
  /** Newest first, ORIGIN last. */
  passages: MonthPassage[];
  /** Chronological, rounded to 2 decimals. */
  points: { lat: number; lng: number; label: string }[];
  goodDeeds: number;
  cities: number;
  startCity: string;
  currentCity: string;
};
