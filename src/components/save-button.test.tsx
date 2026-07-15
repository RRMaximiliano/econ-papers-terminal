import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SaveButton, savedPapersStorageKey } from "./save-button";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("SaveButton", () => {
  it("persists and removes a paper while updating its accessible state", () => {
    render(<SaveButton paperId="paper-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Save paper" }));
    expect(JSON.parse(window.localStorage.getItem(savedPapersStorageKey) ?? "[]")).toEqual([
      "paper-1",
    ]);
    expect(screen.getByRole("button", { name: "Remove saved paper" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Remove saved paper" }));
    expect(JSON.parse(window.localStorage.getItem(savedPapersStorageKey) ?? "[]")).toEqual([]);
    expect(screen.getByRole("button", { name: "Save paper" })).toBeDefined();
  });
});
