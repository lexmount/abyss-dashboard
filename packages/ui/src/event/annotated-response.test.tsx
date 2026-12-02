import { fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { AnnotatedResponse } from "./annotated-response";

it("measures the second occurrence across existing highlight nodes", () => {
  const save = vi.fn().mockResolvedValue(undefined);
  const controls = {
    notes: [],
    save,
    labels: { add: "Annotate", note: "Note", save: "Save", cancel: "Cancel" },
  };
  const notes = [
    { entry_index: 2, start_offset: 7, end_offset: 8, note: "Existing" },
  ];
  const { container } = render(
    <AnnotatedResponse
      index={2}
      text="😀abc abc"
      notes={notes}
      controls={controls}
      clipped={false}
    />,
  );
  const pre = container.querySelector("pre")!;
  const range = document.createRange();
  range.setStart(pre.firstChild!, 6);
  range.setEnd(pre.lastChild!, 1);
  document.getSelection()!.removeAllRanges();
  document.getSelection()!.addRange(range);
  fireEvent.pointerUp(pre);
  fireEvent.click(screen.getByRole("button", { name: "Annotate" }));
  fireEvent.change(screen.getByLabelText("Note"), {
    target: { value: "Second only" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith({
    entry_index: 2,
    start_offset: 6,
    end_offset: 9,
    note: "Second only",
  });
  expect(pre.textContent).toBe("😀abc abc");
});
