export type DashboardEventRow = {
  eventId: string;
  title: string;
  status: string;
  paidOrders: number;
  ticketsIssued: number;
  checkins: number;
  revenueCents: number;
};

export type DashboardTotals = {
  events: number;
  paidOrders: number;
  ticketsIssued: number;
  checkins: number;
  revenueCents: number;
  currency: string;
};

export type OrganizerDashboard = {
  organizerId: string;
  totals: DashboardTotals;
  events: DashboardEventRow[];
};

export type EventSummary = {
  id: string;
  title: string;
  status: string;
};
