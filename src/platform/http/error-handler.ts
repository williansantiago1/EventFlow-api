import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes, createId, IdPrefixes } from "../../lib/index.js";

export function getRequestId(request: FastifyRequest): string {
  const existing = request.headers["x-request-id"];
  if (typeof existing === "string" && existing.length > 0) {
    return existing;
  }
  return createId(IdPrefixes.request);
}

export function sendAppError(
  reply: FastifyReply,
  error: AppError,
  requestId: string,
): FastifyReply {
  return reply.status(error.statusCode).send({
    error: {
      code: error.code,
      message: error.expose ? error.message : "Erro interno.",
      fields: error.fields,
      requestId,
    },
  });
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return AppError.internal("Erro interno.", error);
}

export async function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const requestId = getRequestId(request);
  request.log.error({ err: error, requestId }, "request failed");

  if (error instanceof AppError) {
    sendAppError(reply, error, requestId);
    return;
  }

  if ("validation" in error && error.validation) {
    sendAppError(
      reply,
      AppError.validation("Payload inválido."),
      requestId,
    );
    return;
  }

  sendAppError(
    reply,
    new AppError({
      code: ErrorCodes.INTERNAL_ERROR,
      message: "Erro interno.",
      statusCode: 500,
      expose: false,
    }),
    requestId,
  );
}
