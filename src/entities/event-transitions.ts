import type { EventStatus } from "../db/client.js";
import { AppError, ErrorCodes } from "../lib/index.js";

const allowed: Record<EventStatus, EventStatus[]> = {
  DRAFT: ["PUBLISHED", "CANCELLED"],
  PUBLISHED: ["FINISHED", "CANCELLED"],
  FINISHED: [],
  CANCELLED: [],
};

export function assertEventTransition(from: EventStatus, to: EventStatus): void {
  if (!allowed[from].includes(to)) {
    throw AppError.unprocessable(
      ErrorCodes.EVENT_INVALID_TRANSITION,
      `Transição de evento inválida: ${from} -> ${to}.`,
    );
  }
}
