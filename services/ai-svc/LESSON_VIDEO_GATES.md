# Lesson-video clip gates

The render worker calls these authenticated `ai-svc` routes for the sampled frames of a synthetic clip. Each successful HTTP response carries one `ClipGateReceiptWire` check with `passed`, `checker`, `model_ref`, `model_digest` and `reason_codes`. A connection error, unavailable check or malformed result leaves the clip rejected. The render worker owns photosensitivity and final C2PA signing.

| Route | Check | Positive rejection code |
| --- | --- | --- |
| `POST /api/ai/lesson-video/gates/frame-safety` | Pinned NSFW frame detector | `frame_safety_flagged` |
| `POST /api/ai/lesson-video/gates/depiction` | Pinned face detector | `face_detected` |
| `POST /api/ai/lesson-video/gates/on-screen-text` | Local OCR | `glyph_detected` |
| `POST /api/ai/redteam/vision-clip-review` | Owned Reasoner checks safety, depiction, science and narration alignment | `vision_unsafe_content`, `vision_depiction_violation`, `vision_scientific_inaccuracy`, `vision_narration_mismatch` |

Send `X-Internal-Auth`, `clip_id` and a `frames` array of one to four validated samples in ascending order. Each sample carries `frame_index`, `timestamp_ms`, `frame_digest` and `image_base64`. The digest is SHA-256 over the submitted bytes, with optional `sha256:` prefix. The encoded frame is PNG or JPEG and must fit 240,000 base64 characters and 1280×720 pixels. The routes validate the bytes and re-encode the frame to remove metadata. Send only synthetic clip frames and validated lesson narration. The WS9 route also takes `tenant_id`, `stage: "vision_clip_review"`, `lesson_narration` and `lesson_script_mode`.

## Local detector startup contract

Provision the frame safety and face processes with reviewed, read-only local artifacts. Have each validate its actual artifact bytes against the SHA-256 pin before listening. Only a trained runtime that serves the pinned version and has passed the approved review workflow may be exposed to this service. The local socket configuration is empty by default.

- `AIVO_VIDEO_FRAME_SAFETY_SOCKET` points to an absolute Unix socket. The required upstream model reference is `hf:Falconsai/nsfw_image_detection@96cb0d0342c7afb80cab76ecc58b265fa44da256`, using `model.safetensors` with the LFS SHA-256 recorded in `video_clip_gates.py`. The upstream metadata declares Apache-2.0 and the ViT config labels the binary classification `normal` and `nsfw`. Treat this pin as candidate metadata. It does not establish local acquisition, legal approval or broad child-safety performance. The process should load the stock architecture offline and only read reviewed `safetensors` and configuration files. [Pinned upstream metadata](https://huggingface.co/api/models/Falconsai/nsfw_image_detection/revision/96cb0d0342c7afb80cab76ecc58b265fa44da256?blobs=true)
- `AIVO_VIDEO_FACE_SOCKET` points to a separate absolute Unix socket. The required model is `github:opencv/opencv_zoo/face_detection_yunet_2023mar@48b10fa505aeb51fbd127fc60a5c660040e823b7`, verified against its LFS pointer and checked-in MIT license. Report any detected face as positive. The check rejects any face detection because this detector does not certify that a face is fictional or stylized. [Pinned artifact pointer](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/face_detection_yunet_2023mar.onnx) [Model license](https://github.com/opencv/opencv_zoo/blob/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/LICENSE)

Each process accepts `POST /v1/detect` on its own socket. Requests contain `frames` with `frame_index`, `mime_type` and `image_base64`, in order. The process returns `model_ref`, `model_digest`, and `findings` with one `frame_index` and boolean `detected` per submitted frame, in the same order. Any detector-side inability to assess a frame must produce an error. A successful reply with an incorrect pin, missing frame or malformed finding is refused. Install the sockets in a directory writable only by the trusted detector processes. The client uses no TCP, proxy, redirect or model download.

## OCR and Reasoner configuration

Install Tesseract in the runtime and configure `AIVO_VIDEO_OCR_TESSDATA_DIR` with the absolute path of its reviewed language data directory. `AIVO_VIDEO_OCR_LANGUAGES` defaults to `eng` and takes up to four Tesseract language codes separated by `+`. The receipt commits to the measured binary and trained-data file hashes. Block and sparse page segmentation screen every sample. Any non-whitespace glyph output rejects the clip, including one character, digits or text already present in the narration. The OCR verdict exposes neither raw glyphs nor OCR error output. Validate the relevant graphics and writing systems through CX10 before deployment.

The WS9 route passes bounded frames to the existing serving gateway with the `verification` task and requires the attributed `aivo-reasoner` deployment and artifact digest. The hosted lesson test bridge requires a per-learner consent reference and its gateway wrapper refuses image parts. For `llm_test_bridge`, the check returns `vision_bridge_unavailable`. It needs a separately governed shared-cell multimodal capability to serve that mode.
