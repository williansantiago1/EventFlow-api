import { randomBytes } from "node:crypto";
import {
  AppError,
  ErrorCodes,
  createId,
  IdPrefixes,
  ok,
  err,
  type Result,
} from "../lib/index.js";
import { assertPasswordPolicy } from "../entities/password-policy.js";
import { hashPassword, verifyPassword } from "../platform/auth/password.js";
import {
  signAccessToken,
  type AccessTokenPayload,
  type TokenConfig,
} from "../platform/auth/jwt.js";
import type {
  AuthSessionResult,
  SessionContextView,
  UserMeView,
  UserMembershipView,
} from "../entities/user.entity.js";
import type { AuthRepository } from "../repository/auth.repository.js";
import type { UserRepository } from "../repository/user.repository.js";

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly auth: AuthRepository,
    private readonly tokenConfig: TokenConfig,
    private readonly refreshTtlSeconds: number,
  ) {}

  async register(input: {
    email: string;
    name: string;
    password: string;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<Result<AuthSessionResult, AppError>> {
    const passwordError = assertPasswordPolicy(input.password);
    if (passwordError) {
      return err(AppError.validation(passwordError, { password: passwordError }));
    }

    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing) {
      return err(
        AppError.conflict(
          ErrorCodes.EMAIL_ALREADY_REGISTERED,
          "Este e-mail já está cadastrado.",
        ),
      );
    }

    const userId = createId(IdPrefixes.user);
    const passwordHash = await hashPassword(input.password);

    await this.users.createWithCredential({
      userId,
      email,
      name: input.name.trim(),
      passwordHash,
    });

    return ok(
      await this.createSession({
        userId,
        email,
        name: input.name.trim(),
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
      }),
    );
  }

  async login(input: {
    email: string;
    password: string;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<Result<AuthSessionResult, AppError>> {
    const email = input.email.trim().toLowerCase();
    const user = await this.users.findByEmailWithCredential(email);

    if (!user?.credential || user.status !== "ACTIVE") {
      return err(
        new AppError({
          code: ErrorCodes.INVALID_CREDENTIALS,
          message: "E-mail ou senha inválidos.",
          statusCode: 401,
        }),
      );
    }

    const valid = await verifyPassword(input.password, user.credential.passwordHash);
    if (!valid) {
      return err(
        new AppError({
          code: ErrorCodes.INVALID_CREDENTIALS,
          message: "E-mail ou senha inválidos.",
          statusCode: 401,
        }),
      );
    }

    return ok(
      await this.createSession({
        userId: user.id,
        email: user.email,
        name: user.name,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
      }),
    );
  }

  async refresh(refreshToken: string): Promise<Result<AuthSessionResult, AppError>> {
    const session = await this.auth.findActiveSessionByRefreshToken(refreshToken);

    if (!session || session.user.status !== "ACTIVE") {
      return err(
        new AppError({
          code: ErrorCodes.SESSION_REVOKED,
          message: "Sessão inválida.",
          statusCode: 401,
        }),
      );
    }

    await this.auth.revokeSession(session.id);

    return ok(
      await this.createSession({
        userId: session.user.id,
        email: session.user.email,
        name: session.user.name,
        userAgent: session.userAgent ?? undefined,
        ipAddress: session.ipAddress ?? undefined,
      }),
    );
  }

  async logout(sessionId: string): Promise<void> {
    await this.auth.revokeActiveSession(sessionId);
  }

  async me(userId: string): Promise<UserMeView> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw AppError.notFound();
    }
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
      memberships: await this.listMemberships(user.id),
    };
  }

  async listMemberships(userId: string): Promise<UserMembershipView[]> {
    const rows = await this.users.listMemberships(userId);
    return rows.map((row) => ({
      organizerId: row.organizer.id,
      name: row.organizer.name,
      slug: row.organizer.slug,
      role: row.role,
    }));
  }

  async getSessionContext(userId: string): Promise<SessionContextView> {
    const user = await this.me(userId);
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      memberships: user.memberships,
    };
  }

  private async createSession(input: {
    userId: string;
    email: string;
    name: string;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<AuthSessionResult> {
    const sessionId = createId(IdPrefixes.session);
    const refreshToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + this.refreshTtlSeconds * 1000);

    await this.auth.createSession({
      sessionId,
      userId: input.userId,
      refreshToken,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      expiresAt,
    });

    const payload: AccessTokenPayload = {
      sub: input.userId,
      sid: sessionId,
      email: input.email,
      name: input.name,
    };

    const accessToken = await signAccessToken(payload, this.tokenConfig);

    return {
      user: {
        id: input.userId,
        email: input.email,
        name: input.name,
      },
      accessToken,
      refreshToken,
      sessionId,
    };
  }
}
