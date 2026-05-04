import { NextResponse } from "next/server";

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

type RateLimitStore = Map<string, RateLimitBucket>;

const globalForRateLimit = globalThis as typeof globalThis & {
  __anamneseRateLimitStore?: RateLimitStore;
};

const store = globalForRateLimit.__anamneseRateLimitStore ?? new Map<string, RateLimitBucket>();
globalForRateLimit.__anamneseRateLimitStore = store;

export type RateLimitOptions = {
  namespace: string;
  key: string;
  limit: number;
  windowMs: number;
};

export function getClientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export function checkRateLimit({ namespace, key, limit, windowMs }: RateLimitOptions) {
  const now = Date.now();
  const bucketKey = `${namespace}:${key}`;
  const bucket = store.get(bucketKey);

  if (!bucket || bucket.resetAt <= now) {
    store.set(bucketKey, {
      count: 1,
      resetAt: now + windowMs
    });

    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0
    };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
    };
  }

  bucket.count += 1;

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: 0
  };
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      message: "Muitas tentativas. Aguarde alguns instantes e tente novamente."
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds)
      }
    }
  );
}

export function enforceRateLimit(
  request: Request,
  options: Omit<RateLimitOptions, "key"> & { keyParts?: Array<string | null | undefined> }
) {
  const key = [getClientIp(request), ...(options.keyParts ?? [])]
    .filter(Boolean)
    .join(":");
  const result = checkRateLimit({ ...options, key });

  if (!result.allowed) {
    return rateLimitResponse(result.retryAfterSeconds);
  }

  return null;
}
