import IORedis from "ioredis";

import { env } from "@/lib/config/env";

declare global {
  // eslint-disable-next-line no-var
  var redis: IORedis | undefined;
}

export const redis =
  global.redis ??
  new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    lazyConnect: true
  });

if (process.env.NODE_ENV !== "production") {
  global.redis = redis;
}
