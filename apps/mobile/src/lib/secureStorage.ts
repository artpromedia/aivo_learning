/**
 * SecureStore-backed KeyValueStore for on-device persistence.
 *
 * Isolated in the mobile app (it imports expo-secure-store, a native module).
 * The pure offline logic lives in the shared web lib — apps/web/src/lib/offline
 * — and depends only on the KeyValueStore interface, so it is typechecked +
 * unit-tested in CI without ever loading this native adapter. The mobile app
 * injects this adapter into the OfflineOutbox / LessonCache at runtime.
 *
 * KEYS (P04): SecureStore accepts only /^[\w.-]+$/ keys and THROWS on
 * anything else, while the durable stores persist under "@aivo/…" keys.
 * Every logical key therefore goes through `secureStoreKey` (identity for
 * keys SecureStore already accepts, an injective encoding otherwise) — see
 * ./secureStoreKey.ts for the evidence and the mapping.
 *
 * NOTE: expo-secure-store caps each value at ~2KB. The outbox + lesson cache
 * store small JSON envelopes (operation metadata, lesson summaries) which fit
 * comfortably; do NOT cache full media blobs here.
 */
import * as SecureStore from "./secureSessionStorage";
import type { KeyValueStore } from "@/lib/offline/storage";
import { createSecureKeyValueStore } from "./secureStoreKey";

export const secureKeyValueStore: KeyValueStore = createSecureKeyValueStore(SecureStore);
