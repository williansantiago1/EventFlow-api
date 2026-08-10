import { describe, expect, it } from "vitest";
import {
  availableQuantity,
  confirmReservedInventory,
  releaseReservedInventory,
  reserveInventory,
  type InventoryState,
} from "./inventory.js";

const base: InventoryState = { capacity: 10, reserved: 2, sold: 3 };

describe("inventory reservation math", () => {
  it("computes available seats", () => {
    expect(availableQuantity(base)).toBe(5);
  });

  it("reserves when capacity allows", () => {
    const result = reserveInventory(base, 5);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.next).toEqual({ capacity: 10, reserved: 7, sold: 3 });
    }
  });

  it("rejects oversell attempts", () => {
    const result = reserveInventory(base, 6);
    expect(result).toEqual({ ok: false, reason: "SOLD_OUT" });
  });

  it("simulates concurrent winners without exceeding capacity", () => {
    let state: InventoryState = { capacity: 5, reserved: 0, sold: 0 };
    const attempts = [3, 3, 2];
    const outcomes = attempts.map((qty) => {
      const result = reserveInventory(state, qty);
      if (result.ok) {
        state = result.next;
      }
      return result.ok;
    });

    expect(outcomes).toEqual([true, false, true]);
    expect(state).toEqual({ capacity: 5, reserved: 5, sold: 0 });
    expect(availableQuantity(state)).toBe(0);
  });

  it("releases reserved seats on expire/cancel", () => {
    const reserved = reserveInventory(base, 2);
    expect(reserved.ok).toBe(true);
    if (!reserved.ok) return;
    const released = releaseReservedInventory(reserved.next, 2);
    expect(released.ok).toBe(true);
    if (released.ok) {
      expect(released.next).toEqual(base);
    }
  });

  it("moves reserved to sold on confirmation", () => {
    const reserved = reserveInventory(base, 2);
    expect(reserved.ok).toBe(true);
    if (!reserved.ok) return;
    const confirmed = confirmReservedInventory(reserved.next, 2);
    expect(confirmed.ok).toBe(true);
    if (confirmed.ok) {
      expect(confirmed.next).toEqual({ capacity: 10, reserved: 2, sold: 5 });
    }
  });
});
