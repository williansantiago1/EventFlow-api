export type OrderEntity = {
  id: string;
  eventId: string;
  userId: string;
  reservationId: string;
  status: string;
  totalCents: number;
  currency: string;
  idempotencyKey: string;
  paidAt: Date | null;
  cancelledAt: Date | null;
  expiredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type OrderItemEntity = {
  id: string;
  orderId: string;
  offerId: string;
  quantity: number;
  unitPriceCents: number;
  currency: string;
};

export type PaymentEntity = {
  id: string;
  orderId: string;
  status: string;
  provider: string;
  providerPaymentId: string | null;
  amountCents: number;
  currency: string;
  idempotencyKey: string;
  approvedAt: Date | null;
  failedAt: Date | null;
  expiredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type PaymentWebhookEntity = {
  id: string;
  paymentId: string | null;
  providerEventId: string;
  payloadJson: unknown;
  signature: string;
  processedAt: Date | null;
  createdAt: Date;
};

export type OrderWithItems = OrderEntity & {
  items: OrderItemEntity[];
};

export type OrderDetail = OrderEntity & {
  items: OrderItemEntity[];
  payment: PaymentEntity | null;
  tickets: unknown[];
};
