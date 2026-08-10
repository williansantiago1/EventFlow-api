import type { OrganizerService } from "./organizer.service.js";
import type { OrganizerDashboard } from "../entities/dashboard.entity.js";
import type { DashboardRepository } from "../repository/dashboard.repository.js";

export class DashboardService {
  constructor(
    private readonly dashboard: DashboardRepository,
    private readonly organizers: OrganizerService,
  ) {}

  async getOrganizerDashboard(
    organizerId: string,
    userId: string,
  ): Promise<OrganizerDashboard> {
    await this.organizers.requireMembership(organizerId, userId, ["OWNER", "MANAGER"]);

    const events = await this.dashboard.listEventsByOrganizer(organizerId);
    const eventIds = events.map((event) => event.id);

    const [totals, byEvent] = await Promise.all([
      this.dashboard.aggregateTotals(eventIds),
      this.dashboard.aggregateByEvent(events),
    ]);

    return {
      organizerId,
      totals: {
        events: events.length,
        paidOrders: totals.paidOrders,
        ticketsIssued: totals.ticketsIssued,
        checkins: totals.checkins,
        revenueCents: totals.revenueCents,
        currency: "BRL",
      },
      events: byEvent,
    };
  }

  async getOrganizerDashboardCsv(organizerId: string, userId: string): Promise<string> {
    const dashboard = await this.getOrganizerDashboard(organizerId, userId);
    const header = [
      "eventId",
      "title",
      "status",
      "paidOrders",
      "ticketsIssued",
      "checkins",
      "revenueCents",
      "currency",
    ];
    const rows = dashboard.events.map((event) =>
      [
        event.eventId,
        csvEscape(event.title),
        event.status,
        String(event.paidOrders),
        String(event.ticketsIssued),
        String(event.checkins),
        String(event.revenueCents),
        dashboard.totals.currency,
      ].join(","),
    );
    return [header.join(","), ...rows].join("\n") + "\n";
  }
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
