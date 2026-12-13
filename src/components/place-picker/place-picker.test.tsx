import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../../messages/fr.json";
import { PlacePicker } from "./place-picker";

beforeEach(() => {
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: {
      getCurrentPosition: (ok: PositionCallback) =>
        ok({ coords: { latitude: 48.58123, longitude: 7.75189 } } as GeolocationPosition),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlacePicker when lookups fail", () => {
  it("keeps the error message and lets the person type the city name", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }));
    const onChange = vi.fn();
    render(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <PlacePicker value={null} onChange={onChange} />
      </NextIntlClientProvider>,
    );
    expect(await screen.findByText(fr.place.error)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(fr.place.typedLabel), "Strasbourg");
    expect(onChange).toHaveBeenLastCalledWith({
      precision: "EXACT",
      lat: 48.58123,
      lng: 7.75189,
      locationLabel: "Strasbourg",
    });
    await user.click(screen.getByRole("button", { name: fr.place.city }));
    expect(onChange).toHaveBeenLastCalledWith({ precision: "CITY", lat: 48.58, lng: 7.75, locationLabel: "Strasbourg" });
  });
});
