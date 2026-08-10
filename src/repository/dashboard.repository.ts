import type { PrismaClient } from "../db/client.js";
import type {
  DashboardEventRow,
  EventSummary,
} from "../entities/dashboard.entity.js";

export class DashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listEventsByOrganizer(organizerId: string): Promise<EventSummary[]> {
    return this.prisma.event.findMany({
      where: { organizerId },
      select: { id: true, title: true, status: true },
    });
  }

  async aggregateTotals(eventIds: string[]) {
    const [ordersPaid, ticketsIssued, checkins, revenue] = await Promise.all([
      this.prisma.order.count({
        where: { eventId: { in: eventIds }, status: "PAID" },
      }),
      this.prisma.ticket.count({
        where: { eventId: { in: eventIds } },
      }),
      this.prisma.checkin.count({
        where: { eventId: { in: eventIds } },
      }),
      this.prisma.order.aggregate({
        where: { eventId: { in: eventIds }, status: "PAID" },
        _sum: { totalCents: true },
      }),
    ]);

    return {
      paidOrders: ordersPaid,
      ticketsIssued,
      checkins,
      revenueCents: revenue._sum.totalCents ?? 0,
    };
  }

  async aggregateByEvent(events: EventSummary[]): Promise<DashboardEventRow[]> {
    return Promise.all(
      events.map(async (event) => {
        const [paidOrders, issued, checkedIn, eventRevenue] = await Promise.all([
          this.prisma.order.count({ where: { eventId: event.id, status: "PAID" } }),
          this.prisma.ticket.count({ where: { eventId: event.id } }),
          this.prisma.checkin.count({ where: { eventId: event.id } }),
          this.prisma.order.aggregate({
            where: { eventId: event.id, status: "PAID" },
            _sum: { totalCents: true },
          }),
        ]);
        return {
          eventId: event.id,
          title: event.title,
          status: event.status,
          paidOrders,
          ticketsIssued: issued,
          checkins: checkedIn,
          revenueCents: eventRevenue._sum.totalCents ?? 0,
        };
      }),
    );
  }
}
