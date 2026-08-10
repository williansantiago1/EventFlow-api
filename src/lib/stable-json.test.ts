import { describe, expect, it } from "vitest";

import { stableStringify } from "./stable-json.js";

describe("stableStringify", () => {
  it("is independent of key insertion order", () => {
    const a = stableStringify({ b: 1, a: 2 });
    const c = stableStringify({ a: 2, b: 1 });
    expect(a).toBe(c);
    expect(a).toBe('{"a":2,"b":1}');
  });
});
