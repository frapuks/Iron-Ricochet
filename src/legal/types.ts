export type LegalKind = "legal" | "privacy" | "terms";

export type LegalBlock = { p: string } | { list: string[] };

export type LegalDoc = {
  title: string;
  /** YYYY-MM-DD */
  updated: string;
  sections: { id: string; heading: string; blocks: LegalBlock[] }[];
};

/** What only the site owner knows; null renders a placeholder. */
export type LegalFacts = {
  publisher: string | null;
  address: string | null;
  host: string | null;
  contactEmail: string | null;
};
