export const QueueNames = {
  reservationExpiration: "reservation-expiration",
  paymentWebhook: "payment-webhook",
  ticketIssuance: "ticket-issuance",
  outboxPublisher: "outbox-publisher",
} as const;

export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];
