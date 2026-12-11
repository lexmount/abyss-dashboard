import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { AnnotatedResponse } from "./annotated-response";

afterEach(cleanup);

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
  fireEvent(document, new Event("selectionchange"));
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

it("clears the previous entry action when the selection moves or collapses", () => {
  const controls = {
    notes: [],
    save: vi.fn(),
    labels: { add: "Annotate", note: "Note", save: "Save", cancel: "Cancel" },
  };
  const { container } = render(
    <>
      {["First", "Last"].map((text, index) => (
        <article key={text}>
          <AnnotatedResponse
            text={text}
            index={index}
            notes={[]}
            controls={controls}
            clipped={false}
          />
        </article>
      ))}
    </>,
  );
  const entries = container.querySelectorAll("article");
  for (const entry of entries) {
    const selection = document.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(entry.querySelector("pre")!);
    selection.removeAllRanges();
    selection.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    expect(entry).toContainElement(
      screen.getByRole("button", { name: "Annotate" }),
    );
  }
  document.getSelection()!.removeAllRanges();
  fireEvent(document, new Event("selectionchange"));
  expect(screen.queryByRole("button", { name: "Annotate" })).toBeNull();
});

it("locates a note near the start of a long answer without focusing an editor", () => {
  const controls = {
    notes: [],
    save: vi.fn(),
    labels: { add: "Annotate", note: "Note", save: "Save", cancel: "Cancel" },
  };
  const note = {
    entry_index: 0,
    start_offset: 0,
    end_offset: 3,
    note: "Revisit the opening.",
  };
  const { container } = render(
    <AnnotatedResponse
      text={"abc\n".repeat(1000)}
      index={0}
      notes={[note]}
      controls={controls}
      clipped={false}
    />,
  );
  const mark = container.querySelector("mark")!;
  mark.scrollIntoView = vi.fn();
  fireEvent.click(screen.getByRole("button", { name: note.note }));
  expect(mark.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("marks the session's search hits across notes, keeping the text", () => {
  const controls = {
    notes: [],
    save: vi.fn(),
    labels: { add: "Annotate", note: "Note", save: "Save", cancel: "Cancel" },
  };
  const { container } = render(
    <AnnotatedResponse
      index={0}
      text="find me, then find me"
      notes={[{ entry_index: 0, start_offset: 5, end_offset: 13, note: "n" }]}
      controls={controls}
      clipped={false}
      matches={[
        [0, 7],
        [14, 21],
      ]}
      activeMatch={1}
    />,
  );
  const pre = container.querySelector("pre")!;
  expect(pre.textContent).toBe("find me, then find me");
  // The first hit runs into the note, so it is marked in two parts.
  expect(
    Array.from(
      pre.querySelectorAll("mark:not([data-offset])"),
      (mark) => mark.textContent,
    ),
  ).toEqual(["find ", "me", "find me"]);
  expect(pre.querySelector("[data-active-match]")).toHaveTextContent("find me");
  // The note keeps its text, split where the hit ends.
  expect(
    Array.from(
      pre.querySelectorAll("[data-offset]"),
      (mark) => mark.textContent,
    ),
  ).toEqual(["me", ", then"]);
});
