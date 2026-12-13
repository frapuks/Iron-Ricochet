import { describe, expect, it } from "vitest";
import L from "leaflet";
import { tooltipContent } from "./tooltip-content";

describe("tooltipContent", () => {
  const evil = '<img src=x onerror=alert(1)>';

  it("renders a label as plain text, never as HTML", () => {
    const el = tooltipContent(evil);
    expect(el.textContent).toBe(evil);
    expect(el.querySelector("img")).toBeNull();
    expect(el.childElementCount).toBe(0);
  });

  it("keeps the label as text once bound to a Leaflet tooltip", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const map = L.map(container).setView([48.58, 7.75], 10);
    const marker = L.circleMarker([48.58, 7.75]).bindTooltip(tooltipContent(evil)).addTo(map);
    marker.openTooltip();
    const tooltip = container.querySelector(".leaflet-tooltip");
    expect(tooltip?.textContent).toBe(evil);
    expect(tooltip?.querySelector("img")).toBeNull();
    map.remove();
    container.remove();
  });
});
