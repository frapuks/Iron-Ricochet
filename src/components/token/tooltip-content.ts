/**
 * Leaflet inserts string tooltip/popup content as HTML. Labels are user input
 * (place names typed or picked by holders), so they go in as a text node only.
 */
export function tooltipContent(label: string): HTMLElement {
  const span = document.createElement("span");
  span.textContent = label;
  return span;
}
