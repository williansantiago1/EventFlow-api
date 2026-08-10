import type { FastifyReply, FastifyRequest } from "fastify";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { DashboardService } from "../services/dashboard.service.js";

export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  getDashboard = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const query = request.query as { format?: string };

      if (query.format === "csv") {
        const csv = await this.dashboardService.getOrganizerDashboardCsv(
          organizerId,
          user.sub,
        );
        return reply
          .header("content-type", "text/csv; charset=utf-8")
          .header(
            "content-disposition",
            `attachment; filename="dashboard-${organizerId}.csv"`,
          )
          .send(csv);
      }

      const dashboard = await this.dashboardService.getOrganizerDashboard(
        organizerId,
        user.sub,
      );
      return reply.send({ dashboard });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  getDashboardCsv = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const csv = await this.dashboardService.getOrganizerDashboardCsv(
        organizerId,
        user.sub,
      );
      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header(
          "content-disposition",
          `attachment; filename="dashboard-${organizerId}.csv"`,
        )
        .send(csv);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };
}
