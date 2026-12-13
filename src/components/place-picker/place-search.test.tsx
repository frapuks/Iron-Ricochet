import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import fr from "../../../messages/fr.json";
import { PlaceSearch } from "./place-search";

function setup(onPick = vi.fn()) {
  render(
    <NextIntlClientProvider locale="fr" messages={fr}>
      <PlaceSearch onPick={onPick} />
    </NextIntlClientProvider>,
  );
  return { user: userEvent.setup(), onPick };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlaceSearch", () => {
  it("searches after typing, lists results and reports the picked one", async () => {
    const place = { label: "Strasbourg", lat: 48.58, lng: 7.75 };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [place] });
    vi.stubGlobal("fetch", fetchMock);
    const { user, onPick } = setup();
    await user.type(screen.getByLabelText(fr.place.searchLabel), "Stras");
    const result = await screen.findByRole("button", { name: "Strasbourg" }, { timeout: 3000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/places/search?q=Stras");
    await user.click(result);
    expect(onPick).toHaveBeenCalledWith(place);
  });

  it("does not search under 2 characters", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { user } = setup();
    await user.type(screen.getByLabelText(fr.place.searchLabel), "S");
    await new Promise((r) => setTimeout(r, 800));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the unavailable message on a 503", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }));
    const { user } = setup();
    await user.type(screen.getByLabelText(fr.place.searchLabel), "Metz");
    await waitFor(() => expect(screen.getByText(fr.place.error)).toBeInTheDocument(), { timeout: 3000 });
  });
});
