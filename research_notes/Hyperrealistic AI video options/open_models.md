# Open-weight (self-hostable) models for hyper-realistic humans and environments, December 2026

Research done 2026-12-09, 17 tool calls in all. Many of the pages that came back were SEO or affiliate blogs with conflicting claims. Primary sources (Hugging Face model cards, the Artificial Analysis leaderboard, VentureBeat) are preferred and marked where used. Items not verified in this session are listed under Gaps, not as facts.

## Q1. Which open model is best for photoreal humans now? Clip length, resolution and speed per clip

### Takeaway
The open-weight landscape changed in mid-to-late 2026. On Artificial Analysis's open-weights text-to-video board (v2.1), three models released Jul–Oct 2026 lead: MiniMax H3, Hyperflow H3 and Pika H3 Flex. They sit about 200 Elo above LTX-2.5. Their licenses are restrictive, and MiniMax H3 excludes the US, EU, UK and South Korea. Wan 2.2 (Apache 2.0, Jul 2025) remains the community workhorse for photoreal humans and LoRAs. It is the only line with a full open identity toolchain (T2V, I2V, S2V, Animate, Animate-2), and Alibaba's newer Wan versions (2.5/2.6/2.7) appear to be API-only. HunyuanVideo 1.5 (8.3B) and LTX-2.x are the practical consumer-GPU options. LTX-2.5 is the fastest and has native audio.

### Cited Findings
**Leaderboard (open-weights only, AA-Video-T2V v2.1, with audio), primary source:**
- Ranking: 1. MiniMax H3 (768p), Elo 1163, released Jul 2026. 2. Hyperflow H3 (Video Rebirth), 1156, Sep 2026. 3. Pika H3 Flex (Pika Labs), 1120, Oct 2026. 4. LTX-2.5 Fast, 936, Aug 2026. 5. LTX-2.5 Pro, 931. 6. LTX-2.3 Pro, 881, Mar 2026. 7. LTX-2.3 Fast, 829. Wan and Hunyuan are not listed on this audio board, probably because they generate no audio. — [Artificial Analysis T2V open-weights](https://artificialanalysis.ai/video/leaderboard/text-to-video/open-weights)
- Image-to-video v2.1, open weights: MiniMax H3 at 1136, Hyperflow H3 at 1124, Pika H3 Flex at 1115. The overall T2V board leader (closed) was "Agnes Video 3.0 Preview" at 1178, only about 15 Elo above MiniMax H3 (search snippet, not fetched). — [AA I2V open-weights](https://artificialanalysis.ai/video/leaderboard/image-to-video/open-weights); [AA T2V](https://artificialanalysis.ai/video/leaderboard/text-to-video)
- An older third-party snapshot put MiniMax H3 at 1159, 3rd of 35 overall on T2V. Elo scales were re-pinned between v1 and v2, so scores from different versions are not comparable. — [aiwiki best open-weight video models](https://aiwiki.ai/wiki/best_open_weight_video_models)

**MiniMax H3:**
- API launched Jul 31, 2026. Weights went to MiniMaxAI/MiniMax-H3 on Aug 3, 2026. Reportedly 33B parameters with a 42.5 GB download. The base 768p model is open; the 2K "Regenerate" module is not. — [RunPod blog](https://www.runpod.io/blog/minimax-h3-the-open-weight-omni-modal-video-model-and-what-it-takes-to-run-it); [ProgrammingInsider](https://programminginsider.com/minimax-h3-open-weight-release-gives-developers-a-33-billion-parameter-video-model-with-full-api-access/); [NYU RITS](https://rits.shanghai.nyu.edu/ai/minimax-releases-h3-2k-video-with-native-audio-open-weights-promised/)
- License: MiniMax H3 Community License. Commercial users must display the model name, and nobody may distill other models from its outputs. The grant reportedly does not cover the EU, UK, South Korea or US. Sources conflict on commercial terms: one describes a revenue cap of US$20M, while DeepLearning.AI describes free commercial use. — [NYU RITS: "ships H3 weights with US and EU excluded"](https://rits.shanghai.nyu.edu/ai/minimax-ships-h3-weights-with-the-us-and-eu-excluded/); [The Batch](https://www.deeplearning.ai/the-batch/minimaxs-state-of-the-art-video-model-is-only-minimally-open); [HF discussion](https://huggingface.co/MiniMaxAI/MiniMax-H3/discussions/12)
- Hardware: the official card shows a 4-GPU SGLang command but publishes no peak VRAM figure. A claim that it runs on a 12 GB RTX 3060 is unverified. — [search summary of model card / Atlas Cloud](https://www.atlascloud.ai/blog/guides/minimax-h3-open-source-weights); [MiniMax local deploy docs](https://platform.minimax.io/docs/guides/local-deploy-h3)

**LTX-2 / 2.3 / 2.5 (Lightricks / LTX):**
- LTX-2 shipped open weights in Jan 2026: native 4K with synchronized audio, up to 20 s, weights plus training code. — [OpenSourceForU, Jan 2026](https://www.opensourceforu.com/2026/01/ltx-2-from-lightricks-delivers-native-4k-audio-video-with-fully-open-weights/); [LTX blog](https://ltx.io/blog/ltx-2-is-now-open-source)
- LTX-2.3 is a 22B model (Mar 2026). — [InVideo guide, Aug 2026](https://invideo.io/blog/ltx-ai-video-generator/)
- LTX-2.5 was released Aug 11, 2026. Open weights on HF, native in ComfyUI. Up to 20 s per generation at 24/25 fps, 720p to 1080p (Pro), with a 4K tier. Native multishot. Gemma 4 text backbone. Runs on any GPU with ≥16 GB VRAM and on Mac. Self-hosted speed: 6.8 s for a 10 s 720p I2V clip on 2× GB200; 23.7 s through the API at 1080p. Vendor-reported 67% blind-preference win rate. — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights)

**Wan (Alibaba):**
- Wan2.2-T2V-A14B is a MoE with two ~14B experts (high-noise and low-noise; 27B total, ~14B active). It renders 5 s clips at 480p/720p under Apache 2.0, with weights released Jul 28, 2025. A single GPU needs ≥80 GB VRAM without offload; `--offload_model`, `--convert_model_dtype` and `--t5_cpu` reduce that. TI2V-5B (dense, high-compression VAE) does 720p at 24 fps, "a 5-second 720P video in under 9 minutes on a single consumer-grade GPU". It has Diffusers support. — [HF Wan2.2-T2V-A14B](https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B)
- Wan2.2-S2V-14B is speech-to-video (audio-driven talking or singing humans) at 480p/720p, Apache 2.0. — [HF Wan2.2-S2V-14B](https://huggingface.co/Wan-AI/Wan2.2-S2V-14B)
- Wan2.2-Animate-14B does character animation and character replacement: a driving video plus a character image swap the person in the video. Apache 2.0. — [HF Wan2.2-Animate-14B](https://huggingface.co/wan-ai/wan2.2-animate-14b); [NVIDIA NIM card](https://build.nvidia.com/wan-ai/wan2.2-animate-2-14b/modelcard)
- **Wan-Animate-2-14B (new, Aug 7, 2026):** Base and distilled weights under Apache 2.0. Inputs are a reference image, a driving video and a prompt, with no separate motion extractor, plus text-driven viewpoint control. A "Lite" real-time variant is announced but has no weights. Default 720p on 8× A800, 480p on 2× A800. Diffusers `WanAnimate2Pipeline` works; ComfyUI is on the to-do list. — [HF Wan-Animate-2-14B](https://huggingface.co/Wan-AI/Wan-Animate-2-14B)
- Wan 2.5 (Sep 2025) and Wan 2.6 (Dec 2025) are API-only. Wan 2.7 (Mar 2026) is disputed: SEO sites claim Apache weights for T2V/I2V-14B, but a check on Nov 2, 2026 found no Wan 2.7 weights on the Wan-AI HF org. All 27 repos there were Wan 2.1/2.2 based. — [localaimaster](https://localaimaster.com/blog/wan-2-7-open-source); [wan27.org 2.7 guide](https://wan27.org/blog/wan-2-7-open-source-guide); [wan27.org 2.6](https://www.wan27.org/blog/wan-2-6-open-source-guide)
- Wan 3.0 is also disputed. One unofficial site says 1.3B and 14B weights shipped in late Apr 2026 under Apache 2.0 (14B: native 4K, up to 30 s, audio, ≥24 GB VRAM, quantized on 12–16 GB); another says it is API-only in public beta. That site states it is not affiliated with Alibaba. — [wan27.org Wan 3 open source](https://wan27.org/blog/wan-3-open-source); [Atlas Cloud](https://www.atlascloud.ai/ja/blog/tips/is-wan-3.0-open-source)

**HunyuanVideo 1.5 (Tencent, Nov 2025):**
- 8.3B parameters. ComfyUI calls it "flagship-quality on consumer GPUs (24GB VRAM)". The minimum is 14 GB with offloading and VAE tiling; bf16 weights alone are about 16.6 GB. Wan2GP builds run it on about 6 GB. An Unsloth 720p FP8 build exists. — [HF tencent/HunyuanVideo-1.5](https://huggingface.co/tencent/HunyuanVideo-1.5); [ComfyUI docs](https://docs.comfy.org/tutorials/video/hunyuan/hunyuan-video-1-5); [AlphaSignal](https://alphasignal.ai/news/tencent-s-hunyuanvideo-1-5-shrinks-open-video-ai-to-fit-14-gb-gpus?lid=8BGOljkLWmnQCRAV); [tech report arXiv 2511.18870](https://arxiv.org/abs/2511.18870)
- Roundups rate HunyuanVideo 1.5 best for natural motion and physics, Wan 2.2 the photoreal leader, and Mochi as older. — [Thunder Compute](https://www.thundercompute.com/blog/best-open-source-ai-video-generation-models); [Modal](https://modal.com/blog/text-to-video-ai-article)

**"Open" claims to distrust:** Alibaba's HappyHorse 1.0 is treated as closed because its "open source" claims lack verified downloadable weights. — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights)

### Inferences
- For **photoreal humans with a specific identity**, the practical December 2026 pick is still Wan 2.2: A14B T2V/I2V plus a character LoRA, Animate or Animate-2 for performance transfer, and S2V for talking heads. It has the largest LoRA and ComfyUI ecosystem and a clean Apache 2.0 license. MiniMax H3 may have the best raw quality among open models, but its territorial exclusions make it legally unusable for a US, EU or UK operator. Its LoRA tooling is also immature; I found no musubi or ai-toolkit support.
- For speed and audio, use LTX-2.5. Its human realism trails the H3-class models by about 200 Elo, but the license is free under $10M ARR.
- Wan 2.2 is limited to 5 s per generation, so longer shots need I2V chaining (last-frame continuation) or LTX-2.5/H3, which generate up to 20 s.

### Gaps
- No primary per-clip timings for 4090, 5090, A100 or H100. The Wan 2.2 card's efficiency table is an image I could not read. The only firm figures are TI2V-5B under 9 min for 5 s at 720p on a consumer GPU, and LTX-2.5 6.8 s on 2× GB200.
- I did not verify SkyReels (V2/V3), MAGI-1, Step-Video, Mochi 1, CogVideoX, HunyuanCustom or HunyuanVideo-Avatar this session. I know of them from before mid-2026: SkyReels V2 (infinite-length, Wan-based), MAGI-1 (Sand AI, autoregressive), Step-Video-T2V 30B, Mochi 1 (Apache 2.0), CogVideoX (older), HunyuanCustom (subject-to-video) and HunyuanVideo-Avatar (audio-driven). None led a 2026 leaderboard I saw. Treat their current status as unverified.
- Hyperflow H3 and Pika H3 Flex licenses and VRAM: not researched.
- Wan 2.7 and 3.0 open status: unresolved. Check huggingface.co/Wan-AI directly.

## Q2. Keeping a specific person's identity: LoRA data needs, training time and cost; reference, face-swap and image tools

### Takeaway
For video, a Wan 2.2 character LoRA trained with musubi-tuner or ai-toolkit on about 20–30 varied photos (or short clips) is the standard approach. Rank 32 fits 12 GB VRAM. Wan 2.2 A14B needs both the high-noise and low-noise experts trained. Animate and Animate-2 transfer a real performance onto a reference image with no training at all. Face swap is the post fix, but inswapper_128, the model behind ReActor, Roop and FaceFusion's default, is non-commercial without a paid InsightFace license.

### Cited Findings
- Data: 20–30 images are typical. A 2026 ai-toolkit guide suggests 25–30 with varied angles and lighting; an overview cites 20–50. — [wan27.org Wan 2.2 LoRA guide](https://wan27.org/blog/wan-2-2-lora-training-guide); [MindStudio](https://www.mindstudio.ai/blog/what-is-wan-2-2-video-open-source)
- Settings: a test LoRA at rank 32 for 10 epochs fits 12 GB VRAM and is enough for one character. — [wan27.org guide](https://wan27.org/blog/wan-2-2-lora-training-guide)
- musubi-tuner examples: 7 images × 128 epochs = 896 steps. One user trained about 1800 steps on the low-noise expert and 600 on the high-noise expert and reports better face and body fidelity (anecdotal). The workflow caches latents and text-encoder outputs, then runs `wan_train_network.py`. — [musubi-tuner discussion #455](https://github.com/kohya-ss/musubi-tuner/discussions/455); [cloudgpu.app guide](https://cloudgpu.app/guides/how-to-train-a-wan-2-2-lora-with-musubi-tuner-on-a-cloud-gpu)
- At inference, LoRAs may not fully activate below about 15 steps; 20–30 are typical. — [wan27.org guide](https://wan27.org/blog/wan-2-2-lora-training-guide)
- Hosted training: fal's Wan 2.2 image trainer costs $0.0045 per step with a 100-step minimum, so about $4–8 for 900–1800 steps. — [fal wan-22-image-trainer](https://fal.ai/models/fal-ai/wan-22-image-trainer)
- Other trainers: ComfyUI-Realtime-Lora trains LoRAs inside ComfyUI for Z-Image, Flux Klein, SDXL, Flux, Wan 2.2 and SD 1.5. — [GitHub](https://github.com/shootthesound/comfyUI-Realtime-Lora); [wan22-lora-training webui](https://github.com/NevermoreCY/wan22-lora-training)
- Face swap licensing: FaceFusion's code is MIT, but some models it can load are non-commercial. InsightFace models, inswapper_128 included, are for non-commercial research only, and the commercial InSwapper license is sold separately. RunDiffusion will not host inswapper for that reason. — [WaveSpeed face-swap roundup 2026](https://www.wavespeed.ai/blog/posts/open-source-face-swap-software/); [InsightFace face swapping](https://www.insightface.ai/solutions/face-swapping); [RunDiffusion](https://learn.rundiffusion.com/faceswapping)
- Image models: FLUX.2 [dev] is under the FLUX Non-Commercial License. Outputs are reportedly usable commercially, though sources differ. Running it in a paid product needs a BFL license. FLUX.2 [klein] 4B is Apache 2.0. Fine-tuning and LoRA training on dev are permitted, but the LoRA stays bound by dev's terms. — [HF FLUX.2-dev](https://huggingface.co/black-forest-labs/FLUX.2-dev); [GitHub flux2](https://github.com/black-forest-labs/flux2); [BFL licensing help](https://help.bfl.ai/articles/9272590838-self-serve-dev-license-overview-pricing); [Flowith FAQ](https://flowith.io/blog/flux-2-pro-dev-faq-licensing-lora-fine-tuning-api-rate-limits-self-hosting/)
- FLUX 3 Video exists as a closed API at $0.17/s. FLUX 3 open dev weights were not released as of the source. — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights); [wan27.org FLUX 3 HF](https://wan27.org/blog/flux-3-huggingface)

### Inferences
- A robust pipeline:
  1. Train an identity LoRA on an image model.
  2. Generate photoreal keyframes.
  3. Animate them with Wan 2.2 I2V plus the same person's Wan LoRA, or drive them with Animate-2 from a real performance video.
  4. Optionally clean up faces with a swap pass.
  5. Upscale and interpolate.
- On a rented 4090 or 5090 (about $0.35–0.70/h; see Q3), a 1–3 h training run costs roughly $1–3. The training time is my estimate; no source gave wall-clock figures.
- For commercial work, avoid inswapper, FLUX.2 dev unlicensed, and FLUX.1 Kontext dev, which was also non-commercial as of 2025 (from memory). Apache-licensed paths are Wan 2.2 and Animate-2, FLUX.2 klein, and Qwen-Image, which was Apache 2.0 as of Aug 2025 (from memory, not verified this session).

### Gaps
- No verified 2026 figures for how many seconds of video a video-LoRA needs. Community practice (unverified) is a few dozen 2–5 s clips or images.
- Not verified this session: Qwen-Image-Edit (2509/2511) license and identity quality, HiDream-I1/E1, PuLID, InstantID, IP-Adapter, and OneTrainer and ai-toolkit specifics. From memory, unverified: PuLID-FLUX and InstantID code is Apache-licensed, but they rely on InsightFace antelopev2 face-embedding models, which carry the same non-commercial restriction as inswapper.
- No wall-clock training times from primary sources.

## Q3. Cloud GPU options, prices and cost per finished minute

### Takeaway
As of late Nov to Dec 2026, an H100 rents for about $1.73–2.21/h on Vast.ai, $2.69 (Community) to $4.39 (Secure) on RunPod, and $3.79–4.89 on Lambda. An RTX 5090 rents for about $0.49–0.68/h on Vast.ai and $0.69–1.39/h on RunPod; Lambda offers none. Hosted open-model APIs (LTX-2.5) cost $0.09–0.12/s, or $5.40–7.20 per finished minute of raw generation before retakes.

### Cited Findings
- H100: Vast.ai median about $2.21/h, offers from $1.73 (Nov 28, 2026). RunPod Community H100 SXM $2.69, Secure $4.39; RunPod Secure H100 PCIe $2.89 (Dec 2026). Lambda H100 SXM $4.89, PCIe $3.79. RunPod Secure H100 SXM rose from $3.29 to $4.39 between May and Nov 2026. — [Aliteq, Dec 2026](https://aliteq.com/runpod-vs-vast-vs-lambda-cheapest-gpu-cloud); [neurohive](https://neurohive.io/en/guides/cloud-gpu-pricing/); [klymentiev](https://klymentiev.com/blog/runpod-vs-lambda-vs-vast); [promptquorum](https://www.promptquorum.com/local-llms/cloud-gpu-rental-comparison-2026)
- RTX 5090 (32 GB): Vast.ai $0.49 low, $0.66 median. RunPod $1.39 Secure, $0.69 Community. Not offered on Lambda. — same sources
- Hosted APIs, per 10 s 720p clip with audio: LTX-2.5 Fast $0.09/s ($0.90 per clip), LTX-2.5 Pro $0.12/s; LTX Fast at 4K $0.30/s. Closed comparisons: Veo 3.1 Lite $0.05/s, Veo 3.1 Fast $0.10/s, Veo 3.1 $0.40/s. — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights)
- AA lists API prices per minute: MiniMax H3 $4.80, Pika H3 Flex $2.10, LTX-2.5 Fast $7.80, LTX-2.5 Pro $10.20. — [AA open-weights board](https://artificialanalysis.ai/video/leaderboard/text-to-video/open-weights)
- fal hosts Wan 2.2 trainers; Replicate hosts Wan 2.2 Animate. — [fal](https://fal.ai/models/fal-ai/wan-22-image-trainer); [Replicate wan-2.2-animate](https://replicate.com/wan-video/wan-2.2-animate-animation)

### Inferences
- Worked example: Wan 2.2 A14B at 720p on an H100. Assume about 4–6 min per 5 s clip with lightning or distill LoRAs off; this figure is not sourced. That is 12 clips, or 48–72 GPU-minutes, per finished minute. At about $2.5/h that is roughly $2–3 raw. Allowing 3–5 takes per kept shot, plus upscaling and interpolation, gives about $10–20 per finished minute. On a 5090 at about $0.7/h, generation is slower but costs similar or less.
- LTX-2.5 self-hosted is far cheaper per second: about 7 s of compute per 10 s clip on 2× GB200.
- Hosted APIs come to about $5–10 per raw minute; with retakes, about $20–50 per finished minute.
- These are rough estimates; validate with a benchmark run.

### Gaps
- Modal per-second pricing and fal or Replicate per-second prices for Wan 2.2 generation were not retrieved.
- No measured per-clip times on H100, A100, 4090 or 5090 from primary sources.

## Q4. Licenses: is commercial use allowed?

### Takeaway
Wan 2.1, 2.2 and Animate-2 are Apache 2.0, so commercial use is fine. LTX-2.x is free under $10M ARR, with restrictions. MiniMax H3 is free-ish but excludes the US, EU, UK and Korea and requires attribution. FLUX.2 dev is non-commercial without a paid license (klein 4B is Apache). InsightFace models, inswapper included, are non-commercial.

### Cited Findings
- Wan 2.2 T2V, S2V and Animate: Apache 2.0. — [HF Wan2.2-T2V-A14B](https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B); [HF S2V](https://huggingface.co/Wan-AI/Wan2.2-S2V-14B)
- Wan-Animate-2-14B: Apache 2.0. NVIDIA's NIM build of it falls under the NVIDIA Open Model License. — [HF](https://huggingface.co/Wan-AI/Wan-Animate-2-14B); [NGC governing terms](https://catalog.ngc.nvidia.com/orgs/nim/wan-ai/containers/wan2.2-animate-2-14b/1.0.0/governing-terms)
- LTX-2.x Community License:
  - Free under $10M ARR, counted across affiliates, with free evaluation for any company.
  - Not OSI open source. Derivatives, including distillations and models trained on its outputs, inherit the license.
  - No military use. Content must be disclosed as machine-generated, and provenance or "latent disclosure" features must not be removed.
  - Unauthorized commercial use triggers back-fees due within 30 days.
  - — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights); [Lightricks license PDF](https://static.lightricks.com/legal/ltx-2-open-weights-license-0.X.pdf)
- MiniMax H3 Community License: attribution required, no distillation, US/EU/UK/South Korea excluded, commercial terms conflicting. — [NYU RITS](https://rits.shanghai.nyu.edu/ai/minimax-ships-h3-weights-with-the-us-and-eu-excluded/); [The Batch](https://www.deeplearning.ai/the-batch/minimaxs-state-of-the-art-video-model-is-only-minimally-open)
- FLUX.2: dev is non-commercial, klein 4B is Apache 2.0. — [HF FLUX.2-dev](https://huggingface.co/black-forest-labs/FLUX.2-dev); [GitHub flux2](https://github.com/black-forest-labs/flux2)
- InsightFace and inswapper: non-commercial research only; a commercial license is sold separately. — [InsightFace](https://www.insightface.ai/solutions/face-swapping); [WaveSpeed](https://www.wavespeed.ai/blog/posts/open-source-face-swap-software/)

### Inferences
- An all-Apache identity stack is possible: Wan 2.2 or Animate-2 plus a Wan LoRA, with Qwen-Image or FLUX.2 klein for stills (Qwen license not verified this session). Face-embedding tools such as PuLID, InstantID and ReActor bring InsightFace terms with them.
- Separate from model licenses, using a real person's likeness needs that person's consent and release under right-of-publicity and deepfake laws. LTX's license also requires AI disclosure.

### Gaps
- HunyuanVideo 1.5's license was not verified this session. From memory, the Tencent Hunyuan Community License excludes the EU, UK and South Korea and requires a separate license above 100M MAU; check the HF LICENSE.
- Licenses not checked: Hyperflow H3, Pika H3 Flex, SeedVR2, HiDream, Qwen-Image-Edit.

## Q5. Quality gap vs. top closed models (late 2026), plus upscaling and interpolation

### Takeaway
At the top, the gap is now small on paper. The best open-weight T2V model, MiniMax H3 at 1163, sits about 15 Elo below the overall leader (Agnes Video 3.0 Preview, 1178, on the v2.1 board), and H3 ranked 3rd of 35 on an earlier snapshot. The permissively licensed, LoRA-friendly models are much further behind: LTX-2.5 is about 230 Elo below the H3 tier, and Wan 2.2 isn't on the current audio boards.

### Cited Findings
- Open T2V leader MiniMax H3 at 1163 vs. overall leader Agnes Video 3.0 Preview at 1178 (search-result snippet of the AA page; the closed table itself was not fetched). — [AA T2V v2.1](https://artificialanalysis.ai/video/leaderboard/text-to-video)
- LTX-2.5 Fast at 936 vs. MiniMax H3 at 1163. — [AA open-weights](https://artificialanalysis.ai/video/leaderboard/text-to-video/open-weights)
- Closed competitors named in late-2026 coverage: Veo 3.1, Gemini Omni Flash, Grok 1.5, MiniMax H3 API, Seedance 2.5, Kling 3.0 Pro, FLUX 3 Video, HappyHorse 1.0. — [VentureBeat](https://venturebeat.com/technology/ltx-2-5-can-generate-a-10-second-ai-video-from-an-image-in-just-6-8-seconds-on-nvidia-superchips-and-its-open-weights)

### Inferences
- In practice, the gap a self-hoster feels depends on license and toolchain: H3-tier quality comes with legal limits, while Wan 2.2 tooling is the most mature. The open route's edge is identity control (LoRAs, Animate-2) that closed APIs restrict for real people.
- Upscaling and interpolation: the standard finish is SeedVR2 (open, ByteDance) or Topaz Video AI (paid, closed) for upscaling, and RIFE or GIMM-VFI for 16→24/30 fps interpolation, all available as ComfyUI nodes. This comes from community practice I knew before mid-2026; none of it was verified this session.

### Gaps
- No independent 2026 benchmark measured "human photorealism" specifically. AA Elo is general preference.
- SeedVR2, Topaz and RIFE versions, licenses and speeds were not verified this session.
- VBench 2026 results were not retrieved.
