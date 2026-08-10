import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AppError, ErrorCodes } from "../lib/index.js";
import { getAuthUser } from "../platform/http/auth-guard.js";
import { getRequestId, sendAppError } from "../platform/http/error-handler.js";
import type { AuthService } from "../services/auth.service.js";

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(200),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export type AuthCookieConfig = {
  cookieNames: {
    access: string;
    refresh: string;
    csrf: string;
  };
  cookieSecure: boolean;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
};

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly cookies: AuthCookieConfig,
  ) {}

  private setSessionCookies(
    reply: FastifyReply,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    reply.setCookie(this.cookies.cookieNames.access, tokens.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cookies.cookieSecure,
      path: "/",
      maxAge: this.cookies.accessTtlSeconds,
    });
    reply.setCookie(this.cookies.cookieNames.refresh, tokens.refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.cookies.cookieSecure,
      path: "/api/v1/auth",
      maxAge: this.cookies.refreshTtlSeconds,
    });
  }

  register = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendAppError(
        reply,
        AppError.validation("Dados de cadastro inválidos."),
        getRequestId(request),
      );
    }

    const result = await this.authService.register({
      ...parsed.data,
      userAgent: request.headers["user-agent"],
      ipAddress: request.ip,
    });

    if (!result.ok) {
      return sendAppError(reply, result.error, getRequestId(request));
    }

    this.setSessionCookies(reply, result.value);
    const context = await this.authService.getSessionContext(result.value.user.id);
    return reply.status(201).send({
      user: context.user,
      memberships: context.memberships,
      accessToken: result.value.accessToken,
    });
  };

  login = async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return sendAppError(
        reply,
        AppError.validation("Dados de login inválidos."),
        getRequestId(request),
      );
    }

    const result = await this.authService.login({
      ...parsed.data,
      userAgent: request.headers["user-agent"],
      ipAddress: request.ip,
    });

    if (!result.ok) {
      return sendAppError(reply, result.error, getRequestId(request));
    }

    this.setSessionCookies(reply, result.value);
    const context = await this.authService.getSessionContext(result.value.user.id);
    return reply.send({
      user: context.user,
      memberships: context.memberships,
      accessToken: result.value.accessToken,
    });
  };

  refresh = async (request: FastifyRequest, reply: FastifyReply) => {
    const refreshToken = request.cookies[this.cookies.cookieNames.refresh];
    if (!refreshToken) {
      return sendAppError(
        reply,
        new AppError({
          code: ErrorCodes.SESSION_REVOKED,
          message: "Refresh token ausente.",
          statusCode: 401,
        }),
        getRequestId(request),
      );
    }

    const result = await this.authService.refresh(refreshToken);
    if (!result.ok) {
      return sendAppError(reply, result.error, getRequestId(request));
    }

    this.setSessionCookies(reply, result.value);
    const context = await this.authService.getSessionContext(result.value.user.id);
    return reply.send({
      user: context.user,
      memberships: context.memberships,
      accessToken: result.value.accessToken,
    });
  };

  logout = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = getAuthUser(request);
    await this.authService.logout(user.sid);
    reply.clearCookie(this.cookies.cookieNames.access, { path: "/" });
    reply.clearCookie(this.cookies.cookieNames.refresh, { path: "/api/v1/auth" });
    return reply.status(204).send();
  };

  me = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = getAuthUser(request);
    const context = await this.authService.getSessionContext(user.sub);
    return reply.send(context);
  };
}
