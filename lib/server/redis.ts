import IORedis from "ioredis";
import { getRedisUrl } from "@/lib/server/config";

type RedisGlobal = typeof globalThis & {
  __redisClient?: IORedis;
};

const g = globalThis as RedisGlobal;

export function getRedisClient() {
  if (!g.__redisClient) {
    g.__redisClient = new IORedis(getRedisUrl(), {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
  }
  return g.__redisClient;
}
