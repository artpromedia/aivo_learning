/** Explicit operator command; service boot never mutates broker configuration.
 * Run with the learning-svc workspace's tsx and an authorized NATS_URL.
 */
import { connect, nanos, RetentionPolicy, StorageType } from "nats";

const name = "AIVO_LEARNING_EVENTS";
const subjects = ["lesson.source_served", "learning_experience.*"];
const replicas = Number(process.env.AIVO_EVENT_STREAM_REPLICAS ?? "3");
if (![1, 3, 5].includes(replicas)) throw new Error("AIVO_EVENT_STREAM_REPLICAS must be 1, 3 or 5");
if (process.env.NODE_ENV === "production" && replicas < 3) throw new Error("Production event storage requires at least three broker replicas");
if (!process.env.NATS_URL) throw new Error("NATS_URL required");

const nc = await connect({ servers: process.env.NATS_URL, timeout: 5000, reconnect: false });
try {
  const manager = await nc.jetstreamManager();
  let info;
  try { info = await manager.streams.info(name); }
  catch (error: any) { if (String(error.code) !== "404") throw error; }
  if (!info && process.argv.includes("--apply")) {
    info = await manager.streams.add({
      name, subjects, storage: StorageType.File, retention: RetentionPolicy.Limits,
      num_replicas: replicas, max_age: nanos(30 * 24 * 3600 * 1000),
      duplicate_window: nanos(24 * 3600 * 1000),
      max_bytes: 10 * 1024 ** 3,
    });
  }
  if (!info) throw new Error("Stream missing. Review capacity/retention, then run with --apply to create it");
  const config = info.config;
  if (config.storage !== StorageType.File || config.retention !== RetentionPolicy.Limits || config.num_replicas < replicas || !subjects.every(s => config.subjects?.includes(s))) {
    throw new Error("Existing stream does not meet the requested durability contract; operator reconciliation required");
  }
  // Do not log the credentialed URL or message data.
  process.stdout.write(`${name}: durable stream verified (${config.num_replicas} replicas)\n`);
} finally { await nc.close(); }
