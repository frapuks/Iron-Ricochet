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

describe("PlacePicker « Ma position » button", () => {
  it("moves the point to the current position and looks its city up", async () => {
    let calls = 0;
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) => {
          calls += 1;
          const coords = calls === 1 ? { latitude: 48.58, longitude: 7.75 } : { latitude: 48.08, longitude: 7.36 };
          ok({ coords } as GeolocationPosition);
        },
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () => (url.includes("lat=48.08") ? { label: "Colmar", lat: 48.08, lng: 7.36 } : { label: "Strasbourg", lat: 48.58, lng: 7.75 }),
      })),
    );
    const onChange = vi.fn();
    render(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <PlacePicker value={null} onChange={onChange} />
      </NextIntlClientProvider>,
    );
    await vi.waitFor(() => expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ locationLabel: "Strasbourg" })));
    await userEvent.setup().click(screen.getByRole("button", { name: fr.place.locate }));
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ precision: "EXACT", lat: 48.08, lng: 7.36, locationLabel: "Colmar" }),
    );
  });

  it("says so when the position cannot be found", async () => {
    let calls = 0;
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) => {
          calls += 1;
          if (calls === 1) ok({ coords: { latitude: 48.58, longitude: 7.75 } } as GeolocationPosition);
          else fail({ code: 1 } as GeolocationPositionError);
        },
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ label: "Strasbourg", lat: 48.58, lng: 7.75 }) })));
    render(
      <NextIntlClientProvider locale="fr" messages={fr}>
        <PlacePicker value={null} onChange={vi.fn()} />
      </NextIntlClientProvider>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: fr.place.locate }));
    expect(await screen.findByText(fr.place.locateFailed)).toBeInTheDocument();
  });
});
