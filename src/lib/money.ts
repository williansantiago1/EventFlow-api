export type CurrencyCode = "BRL";

export interface Money {
  readonly amountCents: number;
  readonly currency: CurrencyCode;
}

export function money(amountCents: number, currency: CurrencyCode = "BRL"): Money {
  if (!Number.isInteger(amountCents)) {
    throw new Error("Money amount must be an integer number of cents.");
  }
  if (amountCents < 0) {
    throw new Error("Money amount cannot be negative.");
  }
  return { amountCents, currency };
}

export function addMoney(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountCents + b.amountCents, a.currency);
}

export function multiplyMoney(value: Money, quantity: number): Money {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error("Quantity must be a non-negative integer.");
  }
  return money(value.amountCents * quantity, value.currency);
}

export function formatMoney(value: Money, locale = "pt-BR"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: value.currency,
  }).format(value.amountCents / 100);
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error("Currency mismatch.");
  }
}
