import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError } from "../../lib/index.js";
import type { AccessTokenPayload } from "../auth/jwt.js";
import { verifyAccessToken, type TokenConfig } from "../auth/jwt.js";

export type AuthUser = AccessTokenPayload;

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export function createAuthGuard(params: {
  tokenConfig: TokenConfig;
  accessCookieName: string;
}) {
  return async function requireAuth(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    const cookieToken = request.cookies[params.accessCookieName];
    const header = request.headers.authorization;
    const bearer =
      typeof header === "string" && header.startsWith("Bearer ")
        ? header.slice("Bearer ".length)
        : undefined;
    const token = cookieToken ?? bearer;

    if (!token) {
      throw AppError.unauthorized();
    }

    try {
      request.authUser = await verifyAccessToken(token, params.tokenConfig);
    } catch {
      throw AppError.unauthorized("Sessão inválida ou expirada.");
    }
  };
}

export function getAuthUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) {
    throw AppError.unauthorized();
  }
  return request.authUser;
}
