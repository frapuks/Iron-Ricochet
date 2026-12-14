import type { Locale } from "@/i18n/config";

export type PassageType = "ORIGIN" | "GOOD_DEED" | "SIMPLE_GIFT" | "DROP";

export type StoryView =
  | { hidden: true }
  | {
      hidden: false;
      id: string;
      text: string;
      language: Locale;
      /** YYYY-MM-DD in Europe/Paris, null when never edited. */
      editedAt: string | null;
    };

export type PassageView = {
  id: string;
  type: PassageType;
  /** YYYY-MM-DD */
  date: string;
  locationLabel: string;
  lat: number;
  lng: number;
  receiverName: string;
  giverName: string | null;
  /** Content is masked (all stories `{ hidden: true }`) while a passage is disputed. */
  disputed: boolean;
  receiverStory: StoryView | null;
  giverStory: StoryView | null;
  originStory: StoryView | null;
};

export type TokenSummary = {
  goodDeeds: number;
  cities: number;
  /** YYYY-MM */
  since: string;
  holderName: string;
  startCity: string;
  currentCity: string;
};

export type TokenView = {
  code: string;
  /** Most recent first, ORIGIN last. */
  passages: PassageView[];
  /** null when the token has no passage. */
  summary: TokenSummary | null;
};
