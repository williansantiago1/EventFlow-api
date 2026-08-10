import type { ErrorCode } from "./error-codes.js";
import { ErrorCodes } from "./error-codes.js";

export type AppErrorFields = Record<string, string>;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly fields: AppErrorFields;
  readonly expose: boolean;

  constructor(params: {
    code: ErrorCode;
    message: string;
    statusCode?: number;
    fields?: AppErrorFields;
    expose?: boolean;
    cause?: unknown;
  }) {
    super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
    this.name = "AppError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? defaultStatus(params.code);
    this.fields = params.fields ?? {};
    this.expose = params.expose ?? true;
  }

  static validation(message: string, fields: AppErrorFields = {}): AppError {
    return new AppError({
      code: ErrorCodes.VALIDATION_ERROR,
      message,
      statusCode: 400,
      fields,
    });
  }

  static unauthorized(message = "Autenticação necessária."): AppError {
    return new AppError({
      code: ErrorCodes.UNAUTHENTICATED,
      message,
      statusCode: 401,
    });
  }

  static forbidden(message = "Você não tem permissão para esta ação."): AppError {
    return new AppError({
      code: ErrorCodes.FORBIDDEN,
      message,
      statusCode: 403,
    });
  }

  static notFound(code: ErrorCode = ErrorCodes.NOT_FOUND, message = "Recurso não encontrado."): AppError {
    return new AppError({ code, message, statusCode: 404 });
  }

  static conflict(code: ErrorCode, message: string): AppError {
    return new AppError({ code, message, statusCode: 409 });
  }

  static unprocessable(code: ErrorCode, message: string): AppError {
    return new AppError({ code, message, statusCode: 422 });
  }

  static internal(message = "Erro interno.", cause?: unknown): AppError {
    return new AppError({
      code: ErrorCodes.INTERNAL_ERROR,
      message,
      statusCode: 500,
      expose: false,
      cause,
    });
  }
}

function defaultStatus(code: ErrorCode): number {
  switch (code) {
    case ErrorCodes.VALIDATION_ERROR:
    case ErrorCodes.IDEMPOTENCY_KEY_REQUIRED:
      return 400;
    case ErrorCodes.UNAUTHENTICATED:
    case ErrorCodes.INVALID_CREDENTIALS:
    case ErrorCodes.SESSION_REVOKED:
      return 401;
    case ErrorCodes.FORBIDDEN:
      return 403;
    case ErrorCodes.NOT_FOUND:
    case ErrorCodes.ORGANIZER_NOT_FOUND:
    case ErrorCodes.MEMBER_NOT_FOUND:
    case ErrorCodes.EVENT_NOT_FOUND:
    case ErrorCodes.OFFER_NOT_FOUND:
    case ErrorCodes.LOT_NOT_FOUND:
    case ErrorCodes.RESERVATION_NOT_FOUND:
    case ErrorCodes.ORDER_NOT_FOUND:
    case ErrorCodes.PAYMENT_NOT_FOUND:
    case ErrorCodes.TICKET_NOT_FOUND:
      return 404;
    case ErrorCodes.CONFLICT:
    case ErrorCodes.IDEMPOTENCY_KEY_REUSED:
    case ErrorCodes.EMAIL_ALREADY_REGISTERED:
    case ErrorCodes.TICKET_ALREADY_USED:
      return 409;
    case ErrorCodes.RATE_LIMITED:
      return 429;
    case ErrorCodes.DEPENDENCY_UNAVAILABLE:
      return 503;
    default:
      return 422;
  }
}
