import IORedis from "ioredis";
import { getRedisUrl } from "@/lib/server/config";

type RedisGlobal = typeof globalThis & {
  __redisClient?: IORedis;
};

const g = globalThis as RedisGlobal;

function createRedisClient() {
  const client = new IORedis(getRedisUrl(), {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    enableOfflineQueue: false,
    lazyConnect: true,
    connectTimeout: 2000,
    retryStrategy(times) {
      if (times >= 2) {
        return null;
      }
      return 200;
    },
  });

  // Avoid process-level unhandled "error" events when Redis is temporarily unavailable.
  client.on("error", () => {});
  return client;
}

export function getRedisClient() {
  if (!g.__redisClient || g.__redisClient.status === "end") {
    g.__redisClient = createRedisClient();
  }
  return g.__redisClient;
}
