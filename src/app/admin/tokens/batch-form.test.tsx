import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fr from "../../../../messages/fr.json";

const createBatchAction = vi.fn();
vi.mock("./actions", () => ({ createBatchAction: (...args: unknown[]) => createBatchAction(...args) }));

import { BatchForm } from "./batch-form";

function setup() {
  render(
    <NextIntlClientProvider locale="fr" messages={fr}>
      <BatchForm />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(fr.admin.batch.name), "Marché");
  await user.type(screen.getByLabelText(fr.admin.batch.quantity), "5");
}

describe("BatchForm", () => {
  beforeEach(() => {
    cleanup();
    createBatchAction.mockReset();
  });

  it("shows the created message after a successful submit, then clears it on edit", async () => {
    createBatchAction.mockResolvedValue({ ok: true, id: "b1" });
    const user = setup();
    await fill(user);
    await user.click(screen.getByRole("button", { name: fr.admin.batch.submit }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(fr.admin.batch.created));
    expect(createBatchAction).toHaveBeenCalledWith({ name: "Marché", quantity: 5 });
    await user.type(screen.getByLabelText(fr.admin.batch.name), "x");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows the error message when the action reports a failure", async () => {
    createBatchAction.mockResolvedValue({ ok: false });
    const user = setup();
    await fill(user);
    await user.click(screen.getByRole("button", { name: fr.admin.batch.submit }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(fr.admin.batch.error));
  });

  it("describes both inputs by the hint while the form is incomplete", () => {
    setup();
    expect(screen.getByLabelText(fr.admin.batch.name)).toHaveAccessibleDescription(fr.admin.batch.nameRequired);
    expect(screen.getByLabelText(fr.admin.batch.quantity)).toHaveAccessibleDescription(fr.admin.batch.nameRequired);
  });

  it("shows the error message when the action rejects", async () => {
    createBatchAction.mockRejectedValue(new Error("db down"));
    const user = setup();
    await fill(user);
    await user.click(screen.getByRole("button", { name: fr.admin.batch.submit }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(fr.admin.batch.error));
  });
});
