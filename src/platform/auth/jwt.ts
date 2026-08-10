import { SignJWT, jwtVerify } from "jose";

export type AccessTokenPayload = {
  sub: string;
  sid: string;
  email: string;
  name: string;
};

export type TokenConfig = {
  secret: string;
  issuer: string;
  audience: string;
  accessTtlSeconds: number;
};

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(
  payload: AccessTokenPayload,
  config: TokenConfig,
): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    sid: payload.sid,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt()
    .setExpirationTime(`${config.accessTtlSeconds}s`)
    .sign(secretKey(config.secret));
}

export async function verifyAccessToken(
  token: string,
  config: TokenConfig,
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, secretKey(config.secret), {
    issuer: config.issuer,
    audience: config.audience,
  });

  if (
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.name !== "string"
  ) {
    throw new Error("Invalid access token payload.");
  }

  return {
    sub: payload.sub,
    sid: payload.sid,
    email: payload.email,
    name: payload.name,
  };
}
