import { createTodayHintCache } from "@/lib/today-cache";
import { chunkedSecureKeyValueStore } from "./chunkedSecureKeyValueStore";

export const todayHintCache = createTodayHintCache(chunkedSecureKeyValueStore);
