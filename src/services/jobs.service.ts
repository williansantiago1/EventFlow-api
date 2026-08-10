import { AppError, ErrorCodes } from "../lib/index.js";
import type { FailedJobRepository } from "../repository/failed-job.repository.js";

export class JobsService {
  constructor(private readonly failedJobs: FailedJobRepository) {}

  async listFailedJobs() {
    return this.failedJobs.listRecent(100);
  }

  async resolveFailedJob(id: string) {
    const existing = await this.failedJobs.findById(id);
    if (!existing) {
      throw AppError.notFound(ErrorCodes.NOT_FOUND, "Failed job não encontrado.");
    }
    return this.failedJobs.markResolved(id);
  }
}
