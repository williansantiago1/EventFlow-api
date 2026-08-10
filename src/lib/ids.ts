import { ulid } from "ulid";

export const IdPrefixes = {
  request: "req",
  user: "usr",
  credential: "cred",
  session: "ses",
  token: "tok",
  organizer: "org",
  organizerMember: "om",
  event: "evt",
  location: "loc",
  category: "cat",
  lot: "lot",
  offer: "off",
  inventory: "inv",
  reservation: "rsv",
  reservationItem: "rsi",
  order: "ord",
  orderItem: "ori",
  payment: "pay",
  paymentWebhook: "pwh",
  ticket: "tkt",
  ticketQr: "tqr",
  checkin: "chk",
  outbox: "obx",
  consumedEvent: "cev",
  failedJob: "fjb",
  idempotency: "idm",
  audit: "aud",
} as const;

export type IdPrefix = (typeof IdPrefixes)[keyof typeof IdPrefixes];

export function createId(prefix: IdPrefix): string {
  return `${prefix}_${ulid().toLowerCase()}`;
}

export function isPrefixedId(value: string, prefix: IdPrefix): boolean {
  return value.startsWith(`${prefix}_`) && value.length > prefix.length + 1;
}
