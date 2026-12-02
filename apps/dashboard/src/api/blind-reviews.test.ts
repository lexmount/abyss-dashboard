import { describe, expect, it } from "vitest";
import { responseKey } from "./blind-reviews";

describe("response event selection", () => {
  const id = "019fffff-0000-7000-8888-0123456789ab";
  it("accepts an event key or a link from the session inspector", () => {
    expect(responseKey(id.toUpperCase())).toBe(id);
    expect(responseKey("/sessions/session?inspect=" + id)).toBe(id);
    expect(responseKey("/sessions/session?event=" + id)).toBe(id);
  });
  it("rejects a session link without a selected response", () => {
    expect(responseKey("/sessions/" + id)).toBeUndefined();
  });
});
