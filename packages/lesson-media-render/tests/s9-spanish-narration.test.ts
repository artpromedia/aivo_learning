/**
 * S9: Spanish narration. The owned-TTS provider sends the language to ai-svc
 * and refuses audio labelled for another language; the local fallback speaks
 * Spanish through espeak-ng instead of failing or speaking English; and a
 * route contract runs the provider against ai-svc's real
 * `/api/ai/v1/speech/synthesize` route for `en` and `es`.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createWavBuffer,
  EspeakNgLocalFallbackProvider,
  isValidWavBuffer,
  LocalFallbackNarrationProvider,
  OwnedTtsNarrationProvider,
} from "../src/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AI_SVC = path.resolve(HERE, "../../../services/ai-svc");
const AI_SVC_PYTHON = process.env.AIVO_AI_SVC_PYTHON ?? path.join(AI_SVC, ".venv/bin/python");
const HAS_AI_SVC = existsSync(AI_SVC_PYTHON);
const HAS_ESPEAK = spawnSync("espeak-ng", ["--version"]).status === 0;

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "s9-narration-"));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

function jsonReply(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

describe("S9 owned TTS: the requested language reaches ai-svc and comes back", () => {
  it("sends es for an es-MX request and accepts Spanish audio", async () => {
    const sent: any[] = [];
    const provider = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.test",
      authToken: "tok",
      fetchImpl: (async (_url: string, init: any) => {
        sent.push(JSON.parse(init.body));
        return jsonReply({ audioBase64: createWavBuffer(400).toString("base64"), mimeType: "audio/wav", language: "es" });
      }) as typeof fetch,
    });
    const out = await provider.synthesizeToWav({ text: "Hola, vamos a contar.", locale: "es-MX", outWavPath: path.join(dir, "owned-es.wav") });
    expect(sent[0]).toMatchObject({ language: "es", locale: "es-MX", text: "Hola, vamos a contar.", voice: "buddy-warm" });
    expect(out.engine.language).toBe("es");
    expect(isValidWavBuffer(await readFile(out.wavPath))).toBe(true);
  });

  it("refuses audio labelled for another language or of another type", async () => {
    const english = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.test",
      fetchImpl: (async () => jsonReply({ audioBase64: createWavBuffer(400).toString("base64"), mimeType: "audio/wav", language: "en" })) as typeof fetch,
    });
    await expect(english.synthesizeToWav({ text: "Hola", locale: "es", outWavPath: path.join(dir, "mismatch.wav") })).rejects.toThrow("owned_tts_language_mismatch");
    const mp3 = new OwnedTtsNarrationProvider({
      baseUrl: "http://ai-svc.test",
      fetchImpl: (async () => jsonReply({ audioBase64: createWavBuffer(400).toString("base64"), mimeType: "audio/mpeg", language: "es" })) as typeof fetch,
    });
    await expect(mp3.synthesizeToWav({ text: "Hola", locale: "es", outWavPath: path.join(dir, "mp3.wav") })).rejects.toThrow("owned_tts_unexpected_mime_type");
  });
});

describe("S9 local fallback: Spanish is spoken, never English", () => {
  it("routes es to espeak-ng and en to libflite", () => {
    const local = new LocalFallbackNarrationProvider();
    expect(local.describeEngine("es")).toMatchObject({ engine: "espeak-ng", voice: "es", language: "es" });
    expect(local.describeEngine("es-419")).toMatchObject({ engine: "espeak-ng", voice: "es-419" });
    expect(local.describeEngine("en-US")).toMatchObject({ engine: "libflite", language: "en" });
    expect(local.supportsLanguage("xx")).toBe(false);
  });

  it("fails visibly when the espeak-ng binary is missing", async () => {
    const missing = new EspeakNgLocalFallbackProvider({ espeakPath: "/nonexistent/espeak-ng" });
    await expect(missing.synthesizeToWav({ text: "Hola", locale: "es", outWavPath: path.join(dir, "missing.wav") })).rejects.toThrow("espeak_ng_unavailable");
  });

  it.skipIf(!HAS_ESPEAK)("synthesizes a Spanish RIFF/WAVE clip with espeak-ng", async () => {
    const out = await new LocalFallbackNarrationProvider().synthesizeToWav({ text: "Hola, vamos a contar hasta diez.", locale: "es", outWavPath: path.join(dir, "local-es.wav") });
    const wav = await readFile(out.wavPath);
    expect(isValidWavBuffer(wav)).toBe(true);
    expect(wav.length).toBeGreaterThan(1000);
    expect(out.engine).toMatchObject({ engine: "espeak-ng", language: "es" });
    expect(out.durationMs ?? 0).toBeGreaterThan(500);
  });
});

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as { port: number }).port;
      srv.close(() => resolve(port));
    });
  });
}

describe.skipIf(!HAS_AI_SVC)("S9 route contract: narration-provider against ai-svc speech_tts", () => {
  const TOKEN = "s9-contract-internal-token";
  let server: ChildProcess;
  let base: string;

  beforeAll(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(AI_SVC_PYTHON, [path.join(HERE, "fixtures/ai_svc_speech_contract_server.py"), AI_SVC, String(port)], {
      env: { ...process.env, INTERNAL_AI_TOKEN: TOKEN, ENV: "test", NODE_ENV: "test" },
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    server.stderr?.on("data", (chunk) => (stderr += String(chunk)));
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(`${base}/healthz`)).ok) return;
      } catch {
        /* not up yet */
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`ai-svc contract server did not start: ${stderr.slice(-800)}`);
  }, 60_000);

  afterAll(() => {
    server?.kill("SIGKILL");
  });

  for (const [locale, lang] of [["en-US", "en"], ["es-MX", "es"]] as const) {
    it(`${locale}: ai-svc returns non-empty audio/wav bytes in ${lang}`, async () => {
      const seen: Array<{ contentType: string | null; gatewayLocale: string | null }> = [];
      const provider = new OwnedTtsNarrationProvider({
        baseUrl: base,
        authToken: TOKEN,
        authHeaderName: "x-internal-auth",
        fetchImpl: (async (url: string, init: any) => {
          const res = await fetch(url, init);
          seen.push({ contentType: res.headers.get("content-type"), gatewayLocale: res.headers.get("x-contract-gateway-locale") });
          const body = await res.clone().json();
          expect(body.mimeType).toBe("audio/wav");
          expect(body.language).toBe(lang);
          return res;
        }) as typeof fetch,
      });
      const out = await provider.synthesizeToWav({ text: lang === "es" ? "Hola, vamos a contar." : "Hello, let us count.", locale, outWavPath: path.join(dir, `contract-${lang}.wav`) });
      const wav = await readFile(out.wavPath);
      expect(wav.length).toBeGreaterThan(44);
      expect(isValidWavBuffer(wav)).toBe(true);
      expect(out.engine.language).toBe(lang);
      expect(seen[0]?.contentType).toMatch(/application\/json/);
      expect(seen[0]?.gatewayLocale).toBe(lang);
    });
  }

  it("a request without the internal token is refused", async () => {
    const provider = new OwnedTtsNarrationProvider({ baseUrl: base });
    await expect(provider.synthesizeToWav({ text: "Hola", locale: "es", outWavPath: path.join(dir, "unauth.wav") })).rejects.toThrow("owned_tts_http_401");
  });
});
