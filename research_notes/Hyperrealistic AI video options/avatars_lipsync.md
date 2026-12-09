# AI Avatar / Digital Twin and Lip-Sync Tools (state as of December 2026)

Source note: most price and spec figures come from 2026 third-party comparison blogs and API resellers (fal etc.), several written by competing vendors (HeyGen, Higgsfield, Creatify publish rankings that favour themselves). Vendor first-party pages fetched directly: sync.so docs, HeyGen's own blog (updated 2026-12-07), and snippets from HeyGen and Synthesia docs. Prices change month to month (HeyGen changed API rates in Sept 2026), so confirm them before budgeting.

## 1. Footage needed, setup time and realism (gestures, full body, talking head)

### Takeaway
The commercial twins (HeyGen Avatar V/IV, Synthesia Express-2, Argil, Captions/Mirage, Tavus) build a twin from about 1 to 5 minutes of the person on camera plus a consent clip. HeyGen recommends 2 minutes at 1080p. All of them are still presenter-style: speaking to camera, with gestures and sometimes full-body framing. Acting, or moving through a new scene, needs image+audio models (OmniHuman, Kling Avatar, Hedra, Creatify Aurora) or motion-transfer models (Kling Motion Control, Runway Act-Two, Wan Animate).

### Cited Findings
**HeyGen**
- HeyGen's developer docs recommend about 2 minutes of footage at 1080p for the best twin quality. Third-party guides say 2 to 5 minutes, and some claim Avatar V can train from about 15 s (unverified against HeyGen's docs). — [HeyGen docs: Video to Avatar](https://developers.heygen.com/docs/avatar-from-video); [Segmind Avatar V wrapper](https://www.segmind.com/models/heygen-avatar-v-create)
- HeyGen's comparison blog says the twin supports full-body shots, not only head-and-shoulders framing. — [HeyGen: Photo vs Digital Twin vs Avatar V](https://www.heygen.com/en-gb/blog/photo-avatar-vs-digital-twin-vs-avatar-v-vs-instant-avatar)
- Avatar V "holds expression and gesture across full 2-minute videos". It costs 48 credits/min, against 31 for Avatar IV Video Look and 4 for Avatar III (HeyGen blog, updated 2026-12-07; prices captured June–Oct 2026). — [HeyGen: Best digital twin platforms](https://www.heygen.com/blog/best-digital-twin-video-platforms)
- Model ladder: Avatar III (older twin), Avatar IV (animates a single photo, or a twin/studio avatar), Avatar V (newest, output at 720p/1080p/4K). — [TeamDay Nov 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026)

**Synthesia**
- A personal avatar is built from recorded footage or a photo plus a live consent recording. One source says 2 to 3 minutes of footage. — [Synthesia docs: Personal avatars](https://docs.synthesia.io/docs/personal-avatars); [Rework 2026 comparison](https://resources.rework.com/tools/ai-video/best-ai-avatar-generators-2026)
- Synthesia's research post describes Express-2 as generating full-body, gesturing avatars at 1080p, 30 fps, of arbitrary duration, available to all paying users. — [Synthesia Express-2 research](https://synthesiaresearch.github.io/express-video/)

**Argil**
- About 2 minutes of footage plus a separate consent video. One source describes a live "nod-and-turn" check. — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms); [Kompozy Argil review](https://kompozy.io/reviews/argil)

**Captions / Mirage**
- The twin is built from a phone recording and is described as the fastest to set up. Mirage generates the full frame rather than animating a cropped still. Digital twins sit on the higher tier. Mirage "AI Actors" are fully synthetic people. — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms); [Prizmad Captions review](https://prizmad.com/review/captions-ai); [Rework](https://resources.rework.com/tools/ai-video/best-ai-avatar-generators-2026)

**Tavus**
- Footage figures conflict: one source says a 2-minute video and about 30 min of training; another recommends 1 minute (30 s speaking, 30 s listening). Phoenix-4.5 reportedly trains from a photo or video and gives a preview within minutes. Tavus is built mainly for real-time conversational video. — [Tavus review (LemonSlice)](https://lemonslice.com/i/tavus-review); [RightAIChoice](https://rightaichoice.com/tools/tavus); [ChatForest](https://chatforest.com/reviews/tavus-conversational-video-ai-api/)

**D-ID**
- Works from a photo or video, with a voice clone on the Pro plan. HeyGen's comparison gives it a quality score of 7.4, below Synthesia (8.6), Tavus (8.4) and Argil (8.0). The scores come from a competitor. — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms)

**Image+audio "acting" models (one photo of the person, no training)**
- OmniHuman v2 (ByteDance) takes a photo, audio and an optional text prompt; expression and movement follow the audio; audio from 4 s to 5 min. It does not re-sync existing video. v1.5 is superseded. — [TeamDay Nov 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- OmniHuman 1.5 is often recommended for dramatic, full-body acting from an image, and stood out against Hedra Character-3 in a May 2026 Curious Refuge test. — [Hyperdream comparison](https://www.hyperdream.co/blog/ai-talking-head-models); [Stork talking-head API pricing](https://www.stork.ai/blog/talking-head-api-pricing-2026)
- Hedra Character-3 dates from March 2025. Hedra's newer Omnia model arrived in February 2026. Reviewers found Hedra expressive but its facial animation sometimes off. — [Hedra review (Promer)](https://promer.ai/blog/hedra-review); [OnVid](https://onvid.ai/models/hedra)
- Kling AI Avatar v2 (Standard/Pro) takes an image, audio and an optional prompt, and works on humans, animals and cartoons. Kling's flagship video model is Kling 4.0, launched globally in October 2026. — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026); [Stork](https://www.stork.ai/blog/talking-head-api-pricing-2026)
- Creatify Aurora (image+audio, speaking or singing, 480p/720p). Creatify's own benchmark ranks Aurora 2.0 first; New Measure's independent Avatar Arena puts it second on personal avatars, behind HeyGen. — [ChatCut UGC tools](https://chatcut.io/blog/best-ai-ugc-video-generator); [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- Higgsfield is positioned as a cinematic AI video/UGC generator ("Soul" avatars, from about $19/mo) rather than a talking-head twin tool. — [aiugcreviews Higgsfield vs Captions](https://aiugcreviews.com/compare/higgsfield-vs-captions)

### Inferences
- For an automated shorts pipeline, the most realistic "the creator talking" output is a trained twin (HeyGen Avatar V, Synthesia Express-2), or real footage of the creator re-voiced with lip-sync (sync-3). Image-driven models (OmniHuman v2, Kling Avatar) give more varied acting and scenes but lower identity fidelity than a trained twin.

### Gaps
- No independent, dated test of realism across HeyGen Avatar V, Synthesia Express-2 and Mirage found. The quality scores come from competitor blogs.
- Exact setup and training times for HeyGen, Synthesia and Argil were not stated in the sources (Tavus: about 30 min, unverified).
- Not verified: whether Hedra released a "Character-4"; Omnia is the newest named model.

## 2. API availability, price per minute and limits

### Takeaway
Most of these are usable by API: HeyGen, Tavus, D-ID, sync.so, Creatify, Kling, OmniHuman (via fal), Hedra and Runway. Synthesia's API is on the Enterprise plan. Twin video costs roughly $0.60–$7.20/min at HeyGen depending on the model generation. Lip-sync of existing footage costs $2.40–$8/min at sync.so and less than $1/min with Kling LipSync or LatentSync.

### Cited Findings
**HeyGen**
- API prices (Nov 2026): Avatar IV digital twin $4.83/min (was $4.00 until Sept 2026), Avatar III digital twin $0.60/min, Avatar V digital twin $7.20/min, Avatar IV photo avatar $2.31/min. Creating a twin by API costs $2.13 per call; a photo avatar costs $1.32. — [HeyGen: Best avatar/talking-head APIs](https://www.heygen.com/blog/best-ai-avatar-talking-head-apis); [ugcgen HeyGen API pricing](https://ugcgen.ai/heygen-api-pricing); [Spatius](https://www.spatius.ai/blog/heygen-pricing-2026/)
- The API is prepaid and billed separately from the web plans. No free API credits since February 2026. Credits expire after 12 months. Self-serve accounts can run up to 10 jobs at once. — [lifeinside HeyGen pricing](https://www.lifeinside.io/ai-avatar-tools/heygen-pricing)
- Creating a twin through the API reportedly needs Enterprise (third-party claim). — [Segmind](https://www.segmind.com/models/heygen-avatar-v-create)
- Web plans: Pro from $49/mo for 1,000 credits; Creator includes 600 credits. At 48 credits/min, Avatar V gives about 12.5 min/mo of twin video on Creator and about 20 min on Pro (my arithmetic from HeyGen's own credit figures). — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms)
- Cost per finished minute at plan rates (HeyGen's table): HeyGen $1.50, Captions $1.56, Argil $1.69, Synthesia $3.69, D-ID $6.75, Tavus $24.81. Argil has an API on its Classic plan; Tavus offers personalized renders by API; D-ID has a "strong API and streaming". — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms)

**Synthesia, Tavus**
- Synthesia's API, with 360 min/yr included, is on Enterprise (review claim). — [Synthesia reviews search, e.g. aibirdview](https://aibirdview.com/blog/synthesia-review)
- Tavus developer tiers (Aug 2026): Basic free, Starter $59/mo, Growth $397/mo, Enterprise custom. Conversation overage is about $0.32–0.37/min; generated video about $0.90–1.00/min; an extra replica costs $40–65. — [RevenueFlow Tavus pricing](https://www.revenueflow.com/blog/tavus-pricing); [therundown Tavus](https://www.therundown.ai/tools/tavus)

**sync.so (Sync Labs), first-party docs**
- Billed per output frame. Per-second equivalents at 25 fps:

  | Model | Price per second | Notes |
  |---|---|---|
  | lipsync-1.9.0-beta | $0.02–0.025 | legacy |
  | lipsync-2 | $0.04–0.05 | 512×512 face |
  | lipsync-2-pro | $0.067–0.083 | adds diffusion super-resolution; 1.5–2x slower |
  | sync-3 | $0.107–0.133 | newest; full-shot context; native 4K; handles profiles, occlusions, partial faces; can open silent lips |
  | react-1 | $0.133–0.167 | re-directs facial emotion; paid plans only |

  Max duration per job runs from 1 min (Hobbyist) to 30 min (Scale+). lipsync-2 and 2-pro chunk video into 30–40 s pieces. Human-like faces only. — [sync.so docs: Lipsync models](https://sync.so/docs/models/lipsync)
- Through fal: sync-3 $8/min, lipsync-2-pro $5/min, react-1 $10/min. Free tier: three 15 s generations a month. — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)

**Image+audio and lip-sync APIs (per second, mostly on fal, checked 2026-11-14)**

  | Model | Price per second | Notes |
  |---|---|---|
  | OmniHuman v2 | $0.105 | |
  | OmniHuman v1.5 | $0.16 | 60 s cap at 720p on fal |
  | Kling AI Avatar v2 Standard | $0.0562 | |
  | Kling AI Avatar v2 Pro | $0.115 | |
  | Kling LipSync | $0.014 per input second | |
  | MiniMax H3 Max lip sync | $0.05 (480p) to $0.32 (2K) | audio up to 15 min |
  | Creatify Aurora | $0.07 (480p) / $0.14 (720p) | |
  | VEED Fabric 1.0 | $0.08 (480p) / $0.15 (720p) | |
  | HeyGen Avatar V | $0.0667 direct / $0.10 on fal | |
  | LatentSync | $0.20 per clip up to 40 s, then $0.005/s | |
  | Wan2.2-S2V | $0.10–0.20 | |

  — [TeamDay Nov 2026](https://www.teamday.ai/blog/best-ai-avatar-models-2026); [Stork](https://www.stork.ai/blog/talking-head-api-pricing-2026)
- Hedra Character-3 API: $1.50 / $3.00 / $3.75 per minute at 540p / 720p / 1080p, up to 10 min per call. Length caps elsewhere: Kling Avatar 300 s, Wan2.2-S2V under 20 s. — [Stork](https://www.stork.ai/blog/talking-head-api-pricing-2026); [Hedra pricing (lokeshkapoor)](https://lokeshkapoor.com/blog/hedra-pricing)

**Runway Act-Two**
- API: 5 credits/s at $0.01 per credit, about $0.05/s ($3/min). App and API credits are separate. One source cites a 3 s minimum. — [8frame Runway pricing](https://www.8frame.co/blog/runway-pricing-explained); [ReelPulse](https://reelpulse.net/guides/runway-ai-pricing-api-for-short-drama)

### Inferences
- Cheapest realistic route for automated shorts: film a short library of real clips of the creator, then re-lip-sync each new script with sync-3 (about $6.40–8/min) or lipsync-2-pro (about $4–5/min). Equal-or-better identity fidelity at HeyGen Avatar V API rates ($7.20/min) costs about the same. HeyGen Avatar III ($0.60/min) is the budget twin.

### Gaps
- No first-party pages were fetched for HeyGen API pricing, Synthesia API, Captions/Mirage API, Argil API, Higgsfield, D-ID API or Kling direct API. Figures come from resellers and blogs.
- Captions/Mirage public API: not confirmed in the sources found.

## 3. New environments and actions; full-body motion transfer (performance capture)

### Takeaway
Trained twins mostly talk to camera; backgrounds can be swapped and full-body framing is possible. For acting or performance capture, the options as of Dec 2026 are Kling Motion Control (2.6/3.0: full-body transfer from a 3–30 s driving video onto a character image), Runway Act-Two (face, voice and, with a character image, hand and body gestures), Wan2.2-Animate (open; body and face transfer or character replacement), and OmniHuman, which takes a text prompt for actions.

### Cited Findings
- Kling 2.6 Motion Control takes a driving motion video plus a character image, up to 30 s. It also copies camera moves from the reference. The character image should match the reference framing (no full-body reference with a half-body image). — [Kling guide](https://kling.ai/blog/ai-motion-transfer-video-tutorial); [Kling quickstart](https://kling.ai/quickstart/motion-control-user-guide); [Vercel FAQ](https://vercel.com/ai-gateway/models/kling-v2.6-motion-control/faq)
- Kling 3.0 Motion Control is described as transferring full-body motion (walking, dancing, martial arts) from any 3–30 s reference. A Kling technical report (arXiv, 2026-03-03) covers transfer of body, face and hand gestures. — [Magnific/Freepik Kling 3.0 Motion Control](https://www.magnific.com/kling-3-0-motion-control); [arXiv 2603.03160](https://arxiv.org/abs/2603.03160)
- Runway Act-Two transfers motion, speech and expression, plus body and hand gestures when given a character image. No successor was found as of late 2026. Runway's Aleph is its video-to-video editing model. — [aiwiki Act-Two](https://aiwiki.ai/wiki/runway_act_two); [Jutsu Studio Aleph/Act-Two alternatives](https://jutsustudio.com/blog/runway-aleph-alternatives/)
- Wan 2.2 Animate is a body and facial motion transfer model, not a lip-sync tool. — [RunPod Wan 2.2 guide](https://www.runpod.io/articles/guides/comfyui-wan-2-2)
- OmniHuman v2 accepts an optional text prompt to direct action and movement. Wan2.2-S2V produces body and camera motion from speech plus an image. — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- Creatify Boreal (released 2026-09-15) is a full video model with native audio (prompt plus optional image and audio, about 20 s, $0.01/s at 720p), not an avatar model. — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- Synthesia offers template-based scenes, with no specifics on placing the twin elsewhere. HeyGen supports background removal. — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms); [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)

### Inferences
- One workable "creator acts in a new scene" chain:
  1. Generate a still of the creator in the scene with an image model.
  2. Drive it with Kling Motion Control from an actor's performance (or with OmniHuman v2 from audio and a prompt).
  3. Fix the mouth with sync-3 against the cloned voice.

  Expect identity drift; a trained twin is still more faithful.

### Gaps
- No independent benchmark of full-body motion-transfer fidelity (Kling vs Act-Two vs Wan Animate) found.
- Kling Motion Control API pricing was not captured.

## 4. Consent and verification each vendor enforces

### Takeaway
HeyGen and Synthesia enforce a matched consent video. Synthesia's must be recorded live and cannot be uploaded; HeyGen's must be recorded by the person themselves, and Enterprise can waive or pre-upload it. Argil uses a consent video plus a liveness check, possibly conditional. Tavus requires a consent statement but puts legal responsibility on the customer. Captions/Mirage, D-ID and the image+audio APIs (fal, Kling, OmniHuman, Hedra) document little or no consent gating. ElevenLabs PVC needs a voice captcha.

### Cited Findings
- **HeyGen:** each video twin needs its own consent clip from the same person, and consent cannot be delegated. The help centre says under 30 s; the API docs say under 35 s. Enterprise can upload a pre-recorded consent or have the step waived. — [HeyGen help: Recording your consent video](https://help.heygen.com/en/articles/12092609-recording-your-consent-video); [HeyGen docs](https://developers.heygen.com/docs/avatar-from-video)
- **Synthesia:** consent must be recorded live (no uploads) by the same person shown in the footage, aged 18+. One source mentions an on-screen passcode and deletion if the person opts out. — [Synthesia docs](https://docs.synthesia.io/docs/personal-avatars); [Rework](https://resources.rework.com/tools/ai-video/best-ai-avatar-generators-2026)
- **Argil:** consent video plus a nod-and-turn live check. Its terms reportedly say consent applies "where enabled". — [Kompozy](https://kompozy.io/reviews/argil); [Rework](https://resources.rework.com/tools/ai-video/best-ai-avatar-generators-2026)
- **Captions/Mirage:** no consent-proof requirement documented on its site, per one reviewer. — [Rework](https://resources.rework.com/tools/ai-video/best-ai-avatar-generators-2026)
- **Tavus:** a training consent statement is required. The customer is responsible for biometric notices, releases and lawful use. — [LemonSlice Tavus review](https://lemonslice.com/i/tavus-review)
- **Segmind's HeyGen wrapper:** reports that consent is "skipped" when no reroute URL is passed (third-party, unverified). — [Segmind](https://www.segmind.com/models/heygen-avatar-v-create)
- **ElevenLabs:** Professional Voice Cloning needs a voice-captcha check; you can clone only your own voice, and others clone on their own account and share it. — [eesel ElevenLabs alternatives](https://eesel.ai/blog/elevenlabs-alternatives); [Forasoft ElevenLabs/NO FAKES](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/elevenlabs-pricing-voice-cloning-no-fakes-act)

### Inferences
- For actors (third parties), HeyGen and Synthesia need the actor present to record consent. Plan for each actor to record consent at the shoot. Image-driven APIs do not gate this, so the pipeline should keep its own signed releases.

### Gaps
- D-ID, Hedra, Kling, OmniHuman (BytePlus) and Creatify consent rules not found.

## 5. Open-source lip-sync and animation: quality and GPU needs

### Takeaway
Open models are good enough for budget or self-hosted work but are generally a step below sync-3 and HeyGen. MuseTalk and LatentSync 1.5 run on 8 GB cards, InfiniteTalk and EchoMimicV3 on 12–24 GB, and Wan2.2-Animate/S2V (14B) want 48 GB-class or data-center GPUs. Newer 2026 open models are LongCat-Video-Avatar 1.5 (Meituan, MIT), daVinci-MagiHuman (Apache 2.0) and SoulX-FlashHead (real-time).

### Cited Findings
- **Lip-sync (re-dubbing existing video):**
  - MuseTalk: 4 GB+ VRAM in fp16, 8 GB+ recommended; 7.6 GB measured on an RTX 3090. — [aigcpanel MuseTalk](https://aigcpanel.com/en/document/105); [sadtalker.ai list](https://sadtalker.ai/open-source-lip-sync-models)
  - LatentSync: about 8 GB for v1.5, 18 GB for v1.6. — [sadtalker.ai list](https://sadtalker.ai/open-source-lip-sync-models)
- **InfiniteTalk (MeiGen, Apache 2.0, Aug 2025):** long talking video and dubbing from video and audio. VRAM figures conflict: 6 GB minimum at 480p in one source; 12 GB at 480p in low-VRAM mode and 40 GB+ at 720p in another. Its fal endpoint is now deprecated. — [aigcpanel InfiniteTalk](https://aigcpanel.com/en/document/229); [DEV community](https://dev.to/local_ai_28441e061d716cb1/infinitetalk-i-gave-a-portrait-a-voice-it-took-one-audio-file-and-zero-cloud-services-2g8); [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- **Wan2.2-S2V-14B (Apache 2.0, Aug 2025):** speech plus image to video with body and camera motion; 120 frames per call (7.5 s at 16 fps). — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- **Wan2.2-Animate-14B:** the ComfyUI template needs about 28.8 GB of fp8 model files and in practice a 48 GB GPU. Defaults are tuned for 8×A800 at 720p. — [RunPod](https://www.runpod.io/articles/guides/comfyui-wan-2-2); [Wan GPU guide 2026](https://runaihome.com/blog/wan-video-local-ai-gpu-guide-2026/)
- **EchoMimicV3 (Ant Group, Apache 2.0, 1.3B params):** 12 GB VRAM, 16 GB in ComfyUI; tested on A100, RTX 4090D and V100. Unified multi-task human animation. — [EchoMimicV3 HF README](https://huggingface.co/BadToBest/EchoMimicV3/blob/main/README.md); [arXiv 2507.03905](https://arxiv.org/html/2507.03905v4)
- **Hallo3 (Fudan, CVPR 2025):** portrait animation from video-diffusion with dynamic backgrounds; one secondary blog says it keeps identity for minutes. — [CVPR paper](https://openaccess.thecvf.com/content/CVPR2025/papers/Cui_Hallo3_Highly_Dynamic_and_Realistic_Portrait_Image_Animation_with_Video_CVPR_2025_paper.pdf)
- **LivePortrait:** real-time portrait animation driven by expressions from a driving video; suited to avatars and stylised content. — [pixazo open-source lip-sync](https://www.pixazo.ai/blog/best-open-source-lip-sync-models)
- **2026 open models:**
  - LongCat-Video-Avatar 1.5 (Meituan, MIT, May 2026): long, multi-person video, 8-step distilled.
  - daVinci-MagiHuman (GAIR, Apache 2.0, Mar 2026): face plus body.
  - SoulX-FlashHead (Feb 2026, 1.3B, real-time streaming; custom licence).
  - Self-hosting these needs a data-center GPU for practical speed.

  — [TeamDay](https://www.teamday.ai/blog/best-ai-avatar-models-2026)
- **Speed:** heavy diffusion talking-head models are generally not real-time on a single GPU in 2026. — [Forasoft (2026-06-01)](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/tavus-heygen-synthesia-lip-sync-avatars-production)

### Inferences
- On a single 24 GB card: LatentSync 1.5/1.6 or MuseTalk to re-dub real clips of the creator, and InfiniteTalk or EchoMimicV3 for photo-to-talking. Full-body Wan Animate realistically needs a rented 48–80 GB GPU, or fal/Replicate.

### Gaps
- No licence or VRAM figures found for FantasyTalking, Hallo3 or LivePortrait. No head-to-head quality benchmark of open models against sync-3 found (the sadtalker.ai list could not be fetched: HTTP 429).

## 6. Voice cloning to pair with the avatars (brief)

### Takeaway
ElevenLabs is still the default (Professional Voice Cloning from the Creator tier, about $22/mo; API about $0.08 per 1k characters on v3/v4). Fish Audio is the cheap alternative, at about $15 per million characters. MiniMax has a rapid clone. HeyGen and Synthesia include their own voice cloning.

### Cited Findings
- ElevenLabs:
  - The Creator plan ($22/mo, 121k credits) is the first tier with PVC.
  - API speech costs about $0.08 per 1,000 characters on Eleven v4, v3 and Multilingual v2 (Nov 2026 write-up).
  - PVC requires a voice captcha.

  — [eesel](https://eesel.ai/blog/elevenlabs-alternatives); [Forasoft](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/elevenlabs-pricing-voice-cloning-no-fakes-act)
- Fish Audio: API about $15 per million characters. S2 Pro beat ElevenLabs v3 about 60/40 in Fish's own blind test (vendor claim). It has a verified Professional clone path, and its free tier is non-commercial. — [eesel](https://eesel.ai/blog/elevenlabs-alternatives); [dupple](https://dupple.com/learn/elevenlabs-alternatives)
- MiniMax Rapid Voice Cloning costs about $1.50 per voice; no verification step documented. Resemble AI's rapid clone works from about 10 s of audio. — [agentpedia voice cloning 2026](https://agentpedia.codes/blog/best-ai-voice-cloning-tools-2026); [eesel](https://eesel.ai/blog/elevenlabs-alternatives)
- HeyGen builds a voice clone together with the twin; D-ID adds a voice clone on Pro. — [HeyGen comparison](https://www.heygen.com/blog/best-digital-twin-video-platforms)

### Inferences
- Lip-sync quality depends on clean TTS audio. sync-3 and HeyGen accept any audio file, so a voice can be cloned once (ElevenLabs or Fish) and reused across every video vendor.

### Gaps
- Not verified: current ElevenLabs PVC minimum audio (sources conflict), and whether Fish Audio or MiniMax verify the speaker's identity.
