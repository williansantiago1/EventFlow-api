import type {
  FastifyReply,
  FastifyRequest,
  HookHandlerDoneFunction,
} from "fastify";

export type AuthPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply,
) => Promise<void>;

export type FastifyPreHandler =
  | AuthPreHandler
  | ((
      request: FastifyRequest,
      reply: FastifyReply,
      done: HookHandlerDoneFunction,
    ) => void);
