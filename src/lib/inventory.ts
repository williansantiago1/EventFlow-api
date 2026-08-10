/**
 * Pure inventory reservation math used by domain tests and application logic.
 * Concurrent safety is enforced by conditional SQL updates in infrastructure.
 */
export interface InventoryState {
  readonly capacity: number;
  readonly reserved: number;
  readonly sold: number;
}

export type ReserveInventoryResult =
  | { readonly ok: true; readonly next: InventoryState }
  | { readonly ok: false; readonly reason: "INVALID_QUANTITY" | "SOLD_OUT" };

export type ReleaseInventoryResult =
  | { readonly ok: true; readonly next: InventoryState }
  | { readonly ok: false; readonly reason: "INVALID_QUANTITY" | "INSUFFICIENT_RESERVED" };

export function availableQuantity(state: InventoryState): number {
  return state.capacity - state.reserved - state.sold;
}

export function reserveInventory(
  state: InventoryState,
  quantity: number,
): ReserveInventoryResult {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }
  if (availableQuantity(state) < quantity) {
    return { ok: false, reason: "SOLD_OUT" };
  }
  return {
    ok: true,
    next: {
      capacity: state.capacity,
      reserved: state.reserved + quantity,
      sold: state.sold,
    },
  };
}

export function releaseReservedInventory(
  state: InventoryState,
  quantity: number,
): ReleaseInventoryResult {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }
  if (state.reserved < quantity) {
    return { ok: false, reason: "INSUFFICIENT_RESERVED" };
  }
  return {
    ok: true,
    next: {
      capacity: state.capacity,
      reserved: state.reserved - quantity,
      sold: state.sold,
    },
  };
}

export function confirmReservedInventory(
  state: InventoryState,
  quantity: number,
): ReleaseInventoryResult {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }
  if (state.reserved < quantity) {
    return { ok: false, reason: "INSUFFICIENT_RESERVED" };
  }
  return {
    ok: true,
    next: {
      capacity: state.capacity,
      reserved: state.reserved - quantity,
      sold: state.sold + quantity,
    },
  };
}
