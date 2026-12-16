import type { Locale } from "@/i18n/config";
import type { DisplayName } from "./display-name";

export type PassageType = "ORIGIN" | "GOOD_DEED" | "SIMPLE_GIFT" | "DROP";

export type StoryView =
  /** Masked content: only its id, so that its author can still reach « Modifier mon récit ». */
  | { hidden: true; id: string }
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
  /** null: the holder deleted their account (anonymous holder). `{ masked: true }`: pseudonym hidden by moderation. */
  receiverName: DisplayName;
  /** null when there is no giver, or when the giver is anonymous. */
  giverName: DisplayName;
  /** Content is masked (all stories `{ hidden: true }`) while a passage is disputed. */
  disputed: boolean;
  /** The giver's version was removed by moderation: no new one can be added. */
  giverVersionClosed: boolean;
  receiverStory: StoryView | null;
  giverStory: StoryView | null;
  originStory: StoryView | null;
};

export type TokenSummary = {
  goodDeeds: number;
  cities: number;
  /** YYYY-MM */
  since: string;
  /** null: the current holder is anonymous. */
  holderName: DisplayName;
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
