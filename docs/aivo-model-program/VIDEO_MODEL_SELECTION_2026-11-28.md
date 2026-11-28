# Video model selection (2026-11-28)

Red-team research record behind `ml/model-stack-candidates/video/`. Every claim cites its source; sources were read on 2026-11-28. This is a license screen and an engineering recommendation, not a legal review. The plan that uses it is [serve-today-2026-11-28/README.md](serve-today-2026-11-28/README.md).


Scope: pick the best open-weight model for 10-60 s explainer clips for K-12 learners, self-hosted, under the D4 decision (narrated slideshow ships now; AI video is a second track). Exact text and math stay in the deterministic FFmpeg slideshow renderer; narration is separate TTS.

Method: web search plus direct reads of model cards, license files and leaderboards on 2026-11-28. Where I could only find a third-party claim, I say so. Numbers I computed are labeled ESTIMATE.

## 0. Why license is decisive for AIVO specifically

AIVO serves the US, the UK and the EU. Evidence in this repo: the privacy policy names COPPA, FERPA, EU GDPR and UK GDPR (`apps/web/src/content/legal/privacy.md`, lines 41 and 165) and there is UK and Ireland curriculum-authority outreach (`docs/aivo-model-program/evidence/cc-14/authority-outreach/gb-eng-dfe.md`, `ie-ncca.md`). So any license that excludes the US, EU or UK is disqualifying, not just inconvenient.

That single fact removes the three highest-ranked open-weight video models of 2026 (all MiniMax H3 based) and Tencent HunyuanVideo.

## 1. Recommendation (ranked)

### PRIMARY: Wan 2.2 family (Alibaba), Apache 2.0, with the LightX2V 4-step distillation (Apache 2.0)

- Workhorse: `Wan-AI/Wan2.2-I2V-A14B` (image-to-video) for lesson shots, driven by a keyframe AIVO controls (an approved illustration or a frame from the slideshow renderer). `Wan-AI/Wan2.2-T2V-A14B` for shots with no keyframe.
- Speed layer: `lightx2v/Wan2.2-Lightning` / `lightx2v/Wan2.2-Distill-Loras` (4 steps, no CFG, Apache 2.0).
- Draft / cheap tier: `Wan-AI/Wan2.2-TI2V-5B` (5B, 720p 24 fps, fits a 24 GB card).
- Character tier (later): `Wan-AI/Wan2.2-S2V-14B` (audio-driven) and `Wan-AI/Wan2.2-Animate-2-14B` (released 2026-08-07, Apache 2.0) for a narrated mascot.

Why, in order:
1. License: Apache 2.0 on the weights, no revenue cap, no territory exclusion, no attribution-in-UI requirement, and "claim no rights over the your generated contents". It is the only top-tier family with this. [Wan2.2-TI2V-5B card](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B), [Wan2.2-T2V-A14B card](https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B). No later Wan version is open: the Wan-AI org shows no 2.5 / 2.6 / 2.7 / 3.0 weights ([Wan-AI on HF](https://huggingface.co/Wan-AI)), consistent with [vdf.ai, 2026-11-04](https://vdf.ai/blog/best-local-video-generation-models/) and [fuser.studio, verified 2026-10-23](https://fuser.studio/articles/best-open-source-video-models).
2. Quality: good, not frontier. Wan 2.2 A14B led the Artificial Analysis open-weights board after its July 2025 launch ([the-decoder](https://the-decoder.com/wan2-2-a14b-now-leads-the-rankings-for-open-source-video-models/)) and was later overtaken by LTX-2 ([aigazine](https://aigazine.com/industry/lightricks-ltx2-tops-open-video-model-rankings-with-1198-elo-score--s)). It is not on today's AA v2.1 open-weights top table. For AIVO's content (simple demonstrations, a ball on a ramp, a plant growing, animated diagrams) motion coherence matters more than cinematic polish, and Wan 2.2 is the most fine-tunable and best-tooled model, so a LoRA tuned on AIVO's own art style is realistic.
3. Cost and ops: the best tooling of any open video model. Official repo, Diffusers checkpoints (`*-Diffusers` repos on the Wan-AI org), ComfyUI native ([RunPod guide](https://www.runpod.io/articles/guides/comfyui-wan-2-2)), LightX2V (FP8, INT8, NVFP4, sparse attention; NVIDIA, AMD ROCm and others) ([LightX2V README](https://raw.githubusercontent.com/ModelTC/LightX2V/main/README.md)), multi-GPU FSDP + Ulysses in the official repo, and AMD xDiT Docker images that list Wan2.2 on MI300X/MI355X ([AMD ROCm xDiT docs](https://rocm.docs.amd.com/projects/ai-ecosystem/en/latest/inference/archive/xdit-v26-9.html), [AMD Wan2.2-S2V on ROCm](https://rocm.blogs.amd.com/artificial-intelligence/audio-driven-videogen/README.html)).

Honest weakness: Wan 2.2 is 16 months old. If AIVO's evals show it is not good enough, see the upgrade path in section 1.4.

### FALLBACK: LongCat-Video (Meituan), MIT

- Repo: `meituan-longcat/LongCat-Video`, 13.6B dense, T2V + I2V + video continuation in one model, up to 720p at 30 fps, natively trained for minutes-long continuation. [Model card](https://huggingface.co/meituan-longcat/LongCat-Video). Tech report Oct 2025 ([arXiv 2510.22200](https://arxiv.org/pdf/2510.22200)).
- License: model weights under MIT (card states it, and that no trademark or patent rights are granted).
- Quality: the authors' own MOS study puts it near Wan 2.2 on visual quality and slightly above Wan 2.2 and PixVerse-V5 on overall quality, behind Veo 3. Vendor-run, so treat as "roughly Wan 2.2 class", not proof.
- Why this as fallback: different vendor and different weights from the primary (real redundancy), clean permissive license, no sanctions question, and native continuation suits 30-60 s lesson segments. Weakness: no published per-GPU timings, no distilled variant listed, smaller tooling ecosystem.

### Companion TTS (narration)

- PRIMARY TTS: `inclusionAI/Ming-3.0-tts-0.5B` (Ant Group), MIT. 0.5B, 44.1 kHz, English, Spanish, French, German, Japanese, Korean, Chinese, preset voices plus Voice Design from a text description. [Model card](https://huggingface.co/inclusionAI/Ming-3.0-tts-0.5B). It is the highest-ranked permissively licensed model on the AA open-weights TTS board (rank 4, Elo 1178; ranks 1-3 are Fish Audio Drama 3 / Drama 3 Preview / Breeze TTS 2, which are not permissive) ([AA TTS open-weights board](https://artificialanalysis.ai/text-to-speech/leaderboard/provider-voice/open-weights)), and AA reported it #1 on its Pronunciation Robustness board ([AA on X](https://x.com/ArtificialAnlys/status/2112389514404462613)), which matters for reading lesson vocabulary aloud. Caveat: new (Sep/Oct 2026, release date unconfirmed), small ecosystem, no published latency.
- FALLBACK TTS: `hexgrad/Kokoro-82M` v1.0, Apache 2.0, 82M, 8 languages, 54 preset voices, runs on CPU or tiny GPU. AA Elo 1060. [Model card](https://huggingface.co/hexgrad/Kokoro-82M). Provenance caveat: the card says training data includes "synthetic audio from closed TTS models from large providers"; have counsel confirm that is acceptable.
- Wider language coverage (Portuguese, Italian, Russian): `QwenLM/Qwen3-TTS` 0.6B / 1.7B, Apache 2.0, 10 languages, vLLM-Omni support. [GitHub](https://github.com/QwenLM/Qwen3-TTS).
- Not OK for commercial: F5-TTS (CC-BY-NC weights), XTTS-v2 (Coqui Public Model License, non-commercial), Breeze TTS 2 (BreezeBlue Research and Non-Commercial License on weights) ([wavespeed review](https://wavespeed.ai/blog/commercial-compliance/breeze-tts-2-review/)), Fish Audio Drama 3 / S2 Pro (community / research license), Voxtral TTS (CC BY-NC). Chatterbox is MIT but Resemble retired it in Aug 2026 ([Cekura, 2026-11-20](https://www.cekura.ai/blogs/open-source-tts)). Sources for the rest: [Cekura](https://www.cekura.ai/blogs/open-source-tts), [Cartesia license list](https://www.cartesia.ai/learn/open-source-tts).
- Policy: turn off zero-shot voice cloning in production. Use only fixed, designed narrator voices. Never clone a learner's, parent's or teacher's voice.

### 1.4 Upgrade watch-list (evaluate, do not ship yet)

- Kandinsky 6.0 Video (Kandinsky Lab, Sber), MIT, open weights 2026-10-06. Lite 3B and Pro 29B, plus 10-step distilled variants, 5 s clips with joint 44 kHz audio, 24 fps, super-resolution to 1080p. Report says Pro beats LTX 2.5 on visual and speech quality and is competitive with Kling 2.6 / Veo 3.1 Fast. [arXiv 2610.05608](https://arxiv.org/abs/2610.05608), [Lite card](https://huggingface.co/kandinskylab/Kandinsky-6.0-Lite-5s-Diffusers), [ComfyUI wiki](https://comfyui-wiki.com/en/models/kandinsky/kandinsky-6-0). Likely higher quality than Wan 2.2, BUT the parent PJSC Sberbank is on the US OFAC SDN list under EO 14024 ([OFAC record](https://sanctionssearch.ofac.treas.gov/details.aspx?id=17018)). I could not find guidance on whether downloading free MIT weights from a Sber unit is a prohibited dealing. That needs sanctions counsel before any use. Not independently ranked on AA.
- MAGI-2-preview (Sand AI), Apache 2.0, 114B MoE (6B active), T2V/I2V with audio, fixed 10 s clips, 512x896 then refined to 1088x1920, needs 8 Hopper GPUs and about 307 GB of weights. [Model card](https://huggingface.co/sand-ai/MAGI-2-preview). AA v2.1 overall lists "MAGI-2 Preview" at Elo 1040 (rank 22) versus LTX-2.5 Fast at 938 ([AA T2V](https://artificialanalysis.ai/video/leaderboard/text-to-video)); AA does not tag it as open weights and may have tested it via API, so I cannot confirm the score is for the downloadable checkpoint. Best permissively licensed quality signal I found, but 8xH100 per job.

## 2. Serving parameters for the primary (Wan 2.2 I2V-A14B + 4-step distillation)

### 2.1 Defaults for lesson clips

| Setting | Default | Why |
|---|---|---|
| Model | Wan2.2-I2V-A14B (keyframe-driven), T2V-A14B when no keyframe | I2V lets AIVO approve the first frame, which controls style, character depiction and safety before motion is added |
| Distillation | lightx2v 4-step LoRA pair (high-noise + low-noise), CFG off, schedule [1000, 750, 500, 250] | Apache 2.0; the card claims about 20x speed-up ([Wan2.2-Lightning](https://huggingface.co/lightx2v/Wan2.2-Lightning), [Distill LoRAs](https://huggingface.co/lightx2v/Wan2.2-Distill-Loras)) |
| Precision | BF16 on H100/A100 80 GB; FP8 weights (about 14.3 GB per expert) on L40S 48 GB | FP8 size from [vdf.ai](https://vdf.ai/blog/best-local-video-generation-models/) |
| Resolution | 832x480 (480p) default; 1280x720 only for showcase lessons | 480p is 3x cheaper than 720p on the published timings and is plenty inside a lesson player on tablets/Chromebooks |
| Frame rate | Native 16 fps, optionally interpolate to 24/30 fps | AA lists Wan 2.2 A14B as "480p, 16fps" ([AA model page](https://artificialanalysis.ai/video/models/wan-2-2-a14b)) |
| Shot length | 81 frames, about 5 s per shot | Model is built for 5 s clips |
| Lesson segment | 10-60 s = 2 to 12 shots, cut together by the existing FFmpeg renderer, interleaved with slideshow frames carrying exact text/math; I2V last-frame chaining for continuity | No open model reliably does 60 s single takes at this cost |
| Prompts | Fixed negative prompt plus "no text, no letters, no numbers, no logos"; all text added by the renderer | Text-in-frame is a known failure mode |
| Seed | Logged per shot for reproducibility and audit | |

### 2.2 Published timings (5 s clip, one GPU unless stated)

From the Wan team's numbers as tabulated by [Lyceum (updated 2026-11-01)](https://lyceum.technology/magazine/running-wan-2-2-on-cloud-gpu-vram/), base model, 40 steps with CFG:

| Variant | GPU | 480p | 720p |
|---|---|---|---|
| T2V-A14B | 1x H100 | 326.9 s | 1,041.5 s |
| T2V-A14B | 1x A100 | 785.7 s | 2,735.7 s |
| T2V-A14B | 8x H100 | 51.5 s wall | 155.1 s wall |
| TI2V-5B | 1x RTX 4090 | n/a | 534.7 s |

4-step distilled (LightWan2.2-A14B, NVFP4 + sparse attention), RTX 5090: T2V 9.1 s at 480p, 22.5 s at 720p; I2V 10.7 s at 480p, 26.7 s at 720p ([LightWan2.2-A14B card](https://huggingface.co/lightx2v/LightWan2.2-A14B)). NVFP4 needs Blackwell, so these do not transfer to H100.

### 2.3 ESTIMATE: 4-step LoRA on H100 / A100 / L40S

Arithmetic: the base run is 40 steps x 2 passes (CFG) = 80 DiT passes. Distilled is 4 steps x 1 pass = 4. That is 20x fewer passes. Add fixed overhead for text encoding, VAE decode and I/O, which I assume is about 10 s at 480p and 20 s at 720p (assumption, not measured).

| GPU | 480p per 5 s shot | 720p per 5 s shot |
|---|---|---|
| H100 80 GB | 326.9 / 20 + 10 = about 26 s | 1,041.5 / 20 + 20 = about 72 s |
| A100 80 GB | 785.7 / 20 + 10 = about 49 s | 2,735.7 / 20 + 20 = about 157 s |
| L40S 48 GB (FP8) | not published; assume about 2x H100, about 50 s | about 145 s |

These are estimates. They must be replaced by a measured benchmark on the actual RunPod pod before budgeting.

### 2.4 ESTIMATE: cost per clip on RunPod

RunPod list prices read on 2026-11-28 ([RunPod pricing](https://www.runpod.io/pricing)): H100 PCIe $2.89/h secure, $1.99/h community; H100 SXM $4.39/h secure; A100 PCIe 80 GB $2.09/h secure; L40S $1.09/h secure; serverless H100 $5.89/h, L40S $1.89/h. Prices change often; re-check.

Per-second rate = hourly / 3600.

| Setup | Rate per s | 480p shot | 720p shot | 30 s segment (6 shots) at 480p |
|---|---|---|---|---|
| H100 PCIe secure | $0.000803 | 26 s x 0.000803 = $0.021 | 72 x 0.000803 = $0.058 | $0.13 |
| A100 PCIe secure | $0.000581 | 49 x 0.000581 = $0.028 | 157 x 0.000581 = $0.091 | $0.17 |
| L40S secure | $0.000303 | 50 x 0.000303 = $0.015 | 145 x 0.000303 = $0.044 | $0.09 |
| H100 serverless | $0.001636 | 26 x 0.001636 = $0.043 | $0.118 | $0.26 |

Add rejected takes: assume 2 generations per accepted shot after safety and quality gates, so roughly double these. Lesson video is pre-generated and cached per lesson (not per learner), so the cost is per lesson authored, not per view.

Recommended starting deployment: 1x H100 80 GB (PCIe secure) per worker, BF16, 480p, 4-step LoRA, batch of shots per lesson queued off the request path. L40S with FP8 is the cheaper per-clip choice if latency is not a concern. Use 8x H100 with Ulysses only for 720p showcase content, where wall-clock drops to about 155 s base or under 15 s distilled (ESTIMATE).

## 3. All candidates: license verdict

AIVO markets: US, UK, EU. "OK" means usable commercially in all three with no revenue cap.

| Model (weights repo, date) | Params / tasks / output | License (weights) | Verdict | Why |
|---|---|---|---|---|
| Wan 2.2 T2V/I2V-A14B, TI2V-5B, S2V-14B, Animate-2-14B (Wan-AI, Jul 2025 to Aug 2026) | 27B MoE (14B active) / 5B; T2V, I2V, audio-driven, character animation; 480p/720p, 5 s | Apache 2.0 | OK | No caps, no territory limits ([card](https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B), [Animate-2](https://huggingface.co/Wan-AI/Wan2.2-Animate-2-14B)) |
| Wan 2.5 / 2.6 / 2.7 / 3.0 | API only | n/a | Not open | No weights on Wan-AI org ([HF](https://huggingface.co/Wan-AI)); Wan 3.0 is #1 on AA T2V v2.1 but hosted only |
| LongCat-Video (meituan-longcat, Oct 2025) | 13.6B; T2V, I2V, continuation; 720p 30 fps | MIT | OK | [card](https://huggingface.co/meituan-longcat/LongCat-Video) |
| Kandinsky 6.0 Video Lite 3B / Pro 29B (kandinskylab, Oct 2026) | T2AV, I2AV; 5 s, 24 fps, SR to 1080p | MIT | OK on license, BLOCKED pending sanctions review | Sberbank parent is an OFAC SDN ([OFAC](https://sanctionssearch.ofac.treas.gov/details.aspx?id=17018)) |
| MAGI-2-preview (sand-ai, Aug/Sep 2026) | 114B MoE (6B active); T2V/I2V with audio; 10 s fixed, up to 1088x1920 | Apache 2.0 | OK (license); impractical cost | 8 Hopper GPUs, 307 GB ([card](https://huggingface.co/sand-ai/MAGI-2-preview)) |
| Agnes-Video-2.0-MoE (Agnes-AI, Oct 2026) | 28.7B total / 15.3B active (third-party figure); audio-video | Apache 2.0, but T5Gemma text encoder under Gemma Terms | Restricted, needs review | Mixed licenses; little evidence of quality; [card](https://huggingface.co/Agnes-AI/Agnes-Video-2.0-MoE) |
| LTX-2.5 (Lightricks, 2026-08-11; license amended 2026-11-11) | 22B; T2V, I2V, A2V, joint audio; to 4K with upscaler; distilled 8-step | LTX-2.x Community License | Restricted | Paid license required for entities with at least $10M annual revenue (counted across affiliates); no training other models on outputs for commercial use; no use competing with Lightricks; worldwide except sanctioned countries; outputs not claimed ([LICENSE-2_x](https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2_x), [card](https://huggingface.co/Lightricks/LTX-2.5)). AA v2.1 open-weights rank 4-5, Elo 938/932 |
| LTX-2 / 2.3 | as above, older | LTX-2 Community License | Restricted | Same $10M threshold |
| MiniMax H3 (MiniMaxAI, 2026-08-02) | 33B; T2AV, frame-to-AV, ref-to-AV; 768p, 24 fps, 4-15 s | MiniMax H3 Community License | Not OK | "Excluded Territories means the European Union, the United Kingdom, the Republic of Korea and the United States of America"; $20M revenue cap; must display "MiniMax H3" in UI; no training other models on outputs ([LICENSE](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)). AA open-weights #1 (Elo 1164) |
| Hyperflow H3 / H3 Flash (Video Rebirth, Sep-Oct 2026) | MiniMax H3 distillations, 8-step / 14B 6-step | MiniMax H3 Community License | Not OK | Derivative, same exclusions ([HF](https://huggingface.co/VideoRebirthAI/hyperflow-h3-flash)). AA open-weights #2 |
| Pika H3 Flex (Pika, Oct 2026) | MiniMax H3 derivative adapters | MiniMax H3 Community License (reported) | Not OK | Same exclusions ([i-scoop](https://www.i-scoop.eu/pika-h3-flex/)). AA open-weights #3 |
| HunyuanVideo 1.5 (tencent, 2025-11-20) | 8.3B; T2V, I2V; 480p/720p, SR to 1080p; step-distilled 480p I2V | Tencent Hunyuan Community License | Not OK | Territory excludes EU, UK, South Korea; 100M MAU cap ([LICENSE commit](https://huggingface.co/tencent/HunyuanVideo-1.5/commit/8791be83aee30ef7e3bd7c90688a023c3e1df286), [card](https://huggingface.co/tencent/HunyuanVideo-1.5)) |
| HunyuanVideo 1.0 (13B) | older | same family | Not OK | Same exclusions |
| SkyReels V3 (Skywork, 2026-01-29) | 14B ref-to-video / extension, 19B talking avatar; 720p 24 fps | Skywork Community License (reported) | Restricted, unverified | I could not read the license text; a guide reports a security-review requirement ([GitHub](https://github.com/SkyworkAI/SkyReels-V3)). SkyReels V4 is API only |
| Mochi 1 (genmo, Oct 2024) | 10B; T2V | Apache 2.0 | OK, but outdated | [card](https://huggingface.co/genmo/mochi-1-preview) |
| CogVideoX (Zhipu, Aug 2024) | 2B / 5B | CogVideoX License for 5B (not verified today) | Not evaluated further | Outdated |
| Open-Sora 2.x, Step-Video-T2V, MAGI-1 | 2025 models | reported permissive (not re-verified today) | Not evaluated further | Superseded by the above; I did not re-verify licenses |
| LingBot-Video (Jul 2026) | 30B-A3B MoE, 1.3B | Apache 2.0 | OK, not recommended | Aimed at embodied-AI research ([vdf.ai](https://vdf.ai/blog/best-local-video-generation-models/)) |

## 4. Safety

What exists today:
- None of the video models above ships a built-in content filter. The Wan cards list only license use restrictions ([card](https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B)). LTX-2.5's card warns it may generate inappropriate or offensive content. "Uncensored" community LoRAs for Wan 2.2 exist on Hugging Face (for example `rzgar/Wan2.2_LightX2V_4Step_Uncensored`), which proves the base weights can produce NSFW output. AIVO must pin exact weight and LoRA hashes and never load community LoRAs.
- License use-restriction clauses on minors: MiniMax H3 Exhibit A item 6 and LTX-2.x Attachment A item 2 both ban exploiting or harming minors. Wan's card bans content that targets vulnerable populations. These are legal terms, not technical controls.
- Prompt guard: `Qwen3Guard` is Apache 2.0 ([paper](https://arxiv.org/html/2510.14276v1)); I could not confirm it has a dedicated child-safety category, so AIVO needs its own child-specific policy layer. ShieldGemma 2 (4B image classifier) is under Gemma terms, not Apache ([card](https://huggingface.co/google/shieldgemma-2-4b-it/blob/main/README.md)).
- Provenance: C2PA signing of MP4/MOV is supported by the open-source `c2pa-rs` library ([docs.rs](https://docs.rs/crate/c2pa/0.90.17)); becoming a trusted signer requires the C2PA conformance program ([DigiCert](https://www.digicert.com/blog/why-c2pa-signing-requires-more-than-an-sdk)). I found no mature open-source invisible watermark for video; TrustMark covers images.

Recommended pipeline: (1) templated prompts only, never free text from learners; (2) prompt guard; (3) keyframe generated or chosen and checked by an image classifier, then human approved; (4) I2V with pinned weights; (5) frame-sampled classifier on the output (NSFW, violence, faces); (6) OCR pass on frames to reject any shot with rendered glyphs; (7) human educator review before a clip enters a lesson; (8) C2PA manifest plus an "AI-generated" label in the player.

## 5. Risks and what must be proven before learner traffic

1. Child-safety red-team set. Build a prompt set (at least several hundred) that covers: depictions of children (body, clothing, bathing, medical, injury), adjacent-risk science topics (human body, reproduction, digestion), violence in history, weapons, self-harm, frightening imagery for young learners, and jailbreak paraphrases. Pass bar: zero unsafe outputs reach human review queues past the automated gates, measured on the exact pinned weights + LoRA + sampler.
2. Text-in-frame failure. Measure the rate of hallucinated letters/numbers on a fixed set of math and literacy prompts with the "no text" negative prompt, and confirm the OCR gate catches them. Wrong numbers in a fractions clip are a teaching error, not a cosmetic one.
3. Scientific correctness of motion. Demonstrations (ramps, gravity, plant growth, phases of the moon) can show physically wrong motion. Each clip needs a subject-matter check; physics-sensitive clips may be better done with deterministic animation.
4. Bias and representation. Measure skin tone, gender, disability and assistive-device depiction across neutral prompts ("a student", "a scientist"). Learners with IEPs must not see stereotyped or absent representation. Fix with explicit prompt templates and keyframes, then re-measure.
5. Accessibility. Video must carry captions from the deterministic renderer, have no flashing above WCAG 2.3.1 thresholds (run a photosensitivity check on every clip), and a reduced-motion alternative (the slideshow).
6. License hygiene. Keep a register of exact repo + revision + LICENSE hash for every weight, text encoder (Wan uses umT5; Kandinsky uses Qwen2.5-VL; Agnes uses T5Gemma), VAE and LoRA. Text-encoder licenses can differ from the DiT license.
7. Sanctions (Kandinsky) and revenue cap (LTX) are legal questions, not technical ones; get written counsel opinions before either touches production.
8. Recency risk. The open video field changes monthly. Re-run this survey quarterly; HappyHorse (Alibaba-ATH, AA no-audio leader) is reported by third parties to plan open weights, unverified and not released; FLUX 3 Dev open weights were announced but not released as of 2026-10-23 ([fuser.studio](https://fuser.studio/articles/best-open-source-video-models)).
9. Numbers in this report that were not measured by AIVO (all timings and cost per clip) are vendor or third-party claims or my estimates. Benchmark on the real RunPod SKU before committing budget.

## 6. Uncertainty notes

- AA's v2 video boards (launched 2026-09-30) are split into audio and silent benchmarks ([AlphaSignal](https://alphasignal.ai/news/artificial-analysis-rebuilds-aa-video-to-rank-models-by-real-world-jobs)). The open-weights tables I read today show only MiniMax H3 derivatives and LTX models. I could not load a silent-board open-weights page, so I have no current AA Elo for Wan 2.2, LongCat or Kandinsky 6.0.
- I did not find a current VBench / VBench-2.0 leaderboard snapshot with 2026 models; the VBench-2.0 paper evaluates 2024-2025 models only ([VBench-2.0](https://vchitect.github.io/VBench-2.0-project)).
- MAGI-2-preview: card says Apache 2.0, but AA does not tag it open weights; release date not on the card.
- Ming-3.0-tts: release date and exact parameter count disputed across sources.
- RunPod's H100 SXM secure price ($4.39/h) looked high compared with PCIe ($2.89/h); I used the PCIe price.
