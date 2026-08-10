import type { OrganizerMemberRole } from "../db/client.js";
import {
  AppError,
  ErrorCodes,
  createId,
  IdPrefixes,
  normalizeLimit,
  paginateItems,
} from "../lib/index.js";
import {
  slugifyOrganizerName,
  type OrganizerMemberView,
  type OrganizerWithRole,
} from "../entities/organizer.entity.js";
import type { OrganizerRepository } from "../repository/organizer.repository.js";

export class OrganizerService {
  constructor(private readonly organizers: OrganizerRepository) {}

  async create(input: {
    userId: string;
    name: string;
    description?: string;
    slug?: string;
  }) {
    const baseSlug = input.slug?.trim() || slugifyOrganizerName(input.name);
    if (!baseSlug) {
      throw AppError.validation("Slug inválido.");
    }

    const existing = await this.organizers.findBySlug(baseSlug);
    if (existing) {
      throw AppError.conflict(ErrorCodes.CONFLICT, "Slug de organizador já em uso.");
    }

    const organizerId = createId(IdPrefixes.organizer);
    await this.organizers.createOrganizerWithOwner({
      organizerId,
      userId: input.userId,
      name: input.name.trim(),
      slug: baseSlug,
      description: input.description?.trim(),
    });

    return this.getByIdForUser(organizerId, input.userId);
  }

  async listForUser(userId: string, limit?: number) {
    const take = normalizeLimit(limit);
    const memberships = await this.organizers.listMembershipsWithOrganizer(
      userId,
      take + 1,
    );

    return paginateItems(
      memberships.map((m) => ({
        id: m.organizer.id,
        name: m.organizer.name,
        slug: m.organizer.slug,
        description: m.organizer.description,
        role: m.role,
        createdAt: m.organizer.createdAt,
      })),
      take,
      (item) => item.id,
    );
  }

  async getByIdForUser(
    organizerId: string,
    userId: string,
  ): Promise<OrganizerWithRole> {
    const membership = await this.requireMembership(organizerId, userId, [
      "OWNER",
      "MANAGER",
      "CHECKIN",
    ]);
    const organizer = await this.organizers.findByIdOrThrow(organizerId);
    return {
      id: organizer.id,
      name: organizer.name,
      slug: organizer.slug,
      description: organizer.description,
      role: membership.role,
      createdAt: organizer.createdAt,
      updatedAt: organizer.updatedAt,
    };
  }

  async listMembers(
    organizerId: string,
    userId: string,
  ): Promise<OrganizerMemberView[]> {
    await this.requireMembership(organizerId, userId, ["OWNER", "MANAGER"]);
    const members = await this.organizers.listActiveMembers(organizerId);
    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.user.email,
      name: m.user.name,
      role: m.role,
      createdAt: m.createdAt,
    }));
  }

  async addMember(input: {
    organizerId: string;
    actorUserId: string;
    email: string;
    role: OrganizerMemberRole;
  }): Promise<OrganizerMemberView> {
    await this.requireMembership(input.organizerId, input.actorUserId, ["OWNER"]);
    if (input.role === "OWNER") {
      throw AppError.validation("Não é possível adicionar outro OWNER diretamente.");
    }

    const user = await this.organizers.findUserByEmail(input.email);
    if (!user) {
      throw AppError.notFound(ErrorCodes.NOT_FOUND, "Usuário não encontrado.");
    }

    const existing = await this.organizers.findMembershipByOrganizerAndUser(
      input.organizerId,
      user.id,
    );

    if (existing?.status === "ACTIVE") {
      throw AppError.conflict(ErrorCodes.CONFLICT, "Membro já faz parte da equipe.");
    }

    const member =
      existing == null
        ? await this.organizers.createMember({
            organizerId: input.organizerId,
            userId: user.id,
            role: input.role,
          })
        : await this.organizers.reactivateMember(existing.id, input.role);

    return {
      id: member.id,
      userId: user.id,
      email: user.email,
      name: user.name,
      role: member.role,
    };
  }

  async requireMembership(
    organizerId: string,
    userId: string,
    roles: OrganizerMemberRole[],
  ) {
    const membership = await this.organizers.findActiveMembership(
      organizerId,
      userId,
      roles,
    );
    if (!membership) {
      throw AppError.forbidden();
    }
    return membership;
  }
}
