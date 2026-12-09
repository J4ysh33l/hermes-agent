# Pipeline design for hyper-realistic AI short videos with consistent real characters (state as of Dec 2026)

Scope: the practical pipeline (stages, tools, orchestration, QC, costs) for a programmatic studio that already has a writer, a director/storyboard step, OmniVoice voice cloning and Remotion/Three.js rendering, and wants a photoreal style fed by the user's own photos and videos of real people.

Source-quality note: almost all 2026 material on this topic is vendor or aggregator blogs (fal, wavespeed, teamday, LTX, Orkas, each::labs, domer.io and others). Primary model documentation was rarely reachable through search. Prices change monthly, and several sources contradict each other; contradictions are flagged inline. Research date: 2026-12-09.

## 1. Stage order and tools at each stage

### Takeaway
The pipeline practitioners converge on is: reference pack (a turnaround of 4-6 views per character, saved once and reused) → location/environment plates → a validated keyframe still per shot (start frame, optionally an end frame) → image-to-video or reference-to-video per 2-8 s shot → lip-sync (native audio or a dedicated pass) → upscale → grade, sound and assembly. Getting the still right before paying for video is the main cost control. By late 2026 the reference-to-video models (Kling 4.0 up to 10 reference images, Seedance 2.5 up to 30, Veo 3.1 up to 3) take over part of what used to need a LoRA.

### Cited Findings
**Reference pack / character sheet**
- Guides recommend a turnaround sheet of 4-6 views per character, with front, three-quarter, profile and back as the practical minimum for a speaking character. A common method is to generate one contact-sheet grid image with 4-6 views, then crop it into separate files — [domer.io workflow guide](https://domer.io/blog/consistent-ai-video-characters-workflow-guide-0cd3fd6e); [domer.io multi-image workflow](https://domer.io/blog/consistent-characters-ai-video-multi-image-workflow-4c177444)
- "Define each character once and reuse a saved reference" is one of Orkas's five cost rules (Aug 2026, updated Nov 2026) — [Orkas](https://orkas.ai/blog/ai-video-cost-is-retries/)
- Research (Oct 2026) shows that expression-diverse reference sets improve identity preservation in video generation compared with a single neutral photo. This supports including smiling, talking and profile references from the user's own footage — [arXiv 2610.11023](https://arxiv.org/html/2610.11023v1)
- One Nov 2026 paper shows a single image can be enough to personalise human video diffusion at test time, using self-generated supervision. This is a research alternative to training a LoRA — [arXiv 2611.02964](https://arxiv.org/pdf/2611.02964)

**Keyframe / still generation (Nov 2026 model landscape and prices per image)**
- Nano Banana 2.1 costs about $0.034 (Google or Replicate) and $0.04 on fal. Nano Banana Pro costs $0.134 on Google and $0.15 on fal or Replicate. FLUX.3 costs $0.024 on Replicate and $0.048 on fal. Seedream 5.0 Pro costs $0.045 on BytePlus or Replicate. GPT Image 2 costs $0.012, $0.047 or $0.128 (low, medium, high) on Replicate. GPT Image 2.6 (Flare and Sunburst) was released Nov 4, 2026. Imagen 4 costs $0.02-0.06 on Vertex. All prices were checked Nov 2-7, 2026 — [teamday.ai providers comparison](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026)
- Older guides name Flux variants, Midjourney character reference, and Stable Diffusion with identity adapters for keyframes. Validating the still is the cheapest place to catch errors: "if the keyframe does not match the reference sheet, no amount of motion prompting will fix it" — [Baidu Cloud pipeline article](https://intl.cloud.baidu.com/en/article/11864425); [domer.io](https://domer.io/blog/consistent-ai-video-characters-workflow-b4b07985)
- Deprecations to note: gpt-image-1 shut down Oct 23, 2026, gpt-image-1.5 shut down Dec 1, 2026, and the original Nano Banana (gemini-2.5-flash-image) shuts down Mar 15, 2027 — [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026)

**Image-to-video / reference-to-video (late 2026)**
- Kling 4.0 (available since about Oct 2026): clips of 3-30 s, up to 4K, up to 10 reference images, 5 reference videos and 3 reference audios (15 files max), native stereo audio, and video-edit and video-extend endpoints. It costs $0.157/s at 720p, $0.235/s at 1080p and $0.549/s at 4K — [wavespeed.ai comparison (updated Dec 1, 2026)](https://wavespeed.ai/blog/ai-comparisons/kling-4-0-vs-veo-3-1-vs-seedance-2-5/)
- Veo 3.1 makes fixed 4, 6 or 8 s clips, with first- and last-frame control, 1-3 reference images, native audio and 4K. It is described as "the short-shot specialist" — [wavespeed.ai](https://wavespeed.ai/blog/ai-comparisons/kling-4-0-vs-veo-3-1-vs-seedance-2-5/)
- Seedance 2.5 makes clips of 4-30 s with up to 30 reference images plus video and audio references. It is recommended for recurring characters and asset-heavy briefs — [wavespeed.ai](https://wavespeed.ai/blog/ai-comparisons/kling-4-0-vs-veo-3-1-vs-seedance-2-5/). Sources disagree on the reference cap: some say 30, others 50 multimodal references (30 images, 10 videos, 10 audio) — [nereo.io](https://www.nereo.io/blog/kling-4-0-vs-veo-3-1-vs-seedance-2-5)
- Kling 3.0 multi-shot mode generates up to 6 scenes in one call (3-15 s each). Kling O3 reference-to-video takes up to 7 images plus a video — [wavespeed.ai](https://wavespeed.ai/blog/ai-comparisons/kling-4-0-vs-veo-3-1-vs-seedance-2-5/)
- Kling 4.0 accepts a start frame and an optional end frame (tutorial dated early Nov 2026) — [Masonry](https://masonry.so/blog/consistent-character-ai-video-tutorial)
- Other video models priced in Nov 2026: Wan 3.0 ($0.07-0.10/s), Gemini Omni 1.2 Flash (about $0.07/s on Google), Grok Imagine Video 1.5 ($0.08/s on xAI) and LTX-2.5 (on fal). **The Sora API shut down Sep 24, 2026** — [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026)
- One blind-vote comparison claims Seedance wins blind votes and that Veo's $0.40 tier scores like its $0.10 Fast tier. I did not verify this; it is a blog headline — [izzedo.chat](https://www.izzedo.chat/blog/veo-vs-kling-vs-seedance)

**Shot design and chaining**
- Guides suggest shots of 2-5 s with the camera move written out, and a new keyframe for lighting changes (for example day to night) rather than stretching one reference set across them — [domer.io](https://domer.io/blog/multi-image-character-consistency-ai-image-to-video)
- Keyframe chaining (using the last frame of one clip as the first frame of the next) compounds artifacts and colour shifts. The recommended approach is reference conditioning as the baseline, chaining only for continuous action, and face replacement as a repair tool — [Baidu Cloud article](https://intl.cloud.baidu.com/en/article/11864425)

**Lip-sync / dialogue**
- Footage you already have: Sync 3 (Sync Labs) takes a video URL and an audio URL, outputs up to 4K at 60 fps, and handles turned-away speakers, faces half in shadow, handheld footage and two-shots. Sync Lipsync v2 Pro adds sync_mode settings (cut_off, loop, bounce, silence, remap) for when the audio and video lengths differ — [each::labs, Oct 22, 2026](https://www.eachlabs.ai/blog/best-ai-lip-sync-models-2026)
- Photo to talking video: OmniHuman 2.0 takes 4-300 s of audio in one request, supports several people and a prompt for posture and camera. Kling Avatar v2 has Standard and Pro tiers (iterate on Standard, render the final on Pro). LTX 2.3 Lipsync makes 5-20 s clips (draft at 480p, finish at 1080p with the same seed). P-Video Avatar (Pruna) is also listed — [each::labs](https://www.eachlabs.ai/blog/best-ai-lip-sync-models-2026)
- One API test reports SyncNet scores of 6.35 for Kling AI Avatar v2 Standard, 6.87 for OmniHuman 1.5 and 8.11 for VEED Fabric. In the same test, the cheapest models move only the head and face, while OmniHuman 1.5 and Fabric also gesture with the body and hands — [stork.ai talking-head pricing](https://www.stork.ai/blog/talking-head-api-pricing-2026)
- sync.so prices conflict: about $0.04-0.05/s in one source and $0.05-0.13/s in another. Kling lip-sync through a gateway costs about $0.014/s — [nereo.io lip sync](https://www.nereo.io/blog/best-ai-lip-sync-tools-2026); [agentpedia](https://agentpedia.codes/blog/best-ai-lip-sync-tools-2026)
- Kling 4.0, Veo 3.1 and Seedance 2.5 all generate native audio. Kling 4.0 also accepts reference audio, which could carry an OmniVoice line. Whether the lip-sync from that path is good enough for dialogue is not documented — [wavespeed.ai](https://wavespeed.ai/blog/ai-comparisons/kling-4-0-vs-veo-3-1-vs-seedance-2-5/)

**Upscale / finishing**
- Topaz on fal comes in three endpoints. Precision costs about $0.80 for a 1-minute 1080p upscale and $3.10 for 4K. Generative (Starlight Fast 2) costs $0.60 per 10 s up to 1080p and $1.30 in 4K. Creative (Astra 2) is priced by the resolution delivered. fal's roundup also names a FLUX 3 Video Upscaler — [fal.ai upscalers](https://fal.ai/learn/tools/video-to-video-upscalers); [fal Topaz](https://fal.ai/topaz)
- A traditional-style AI ad pipeline (Sep 2025, older): Whisk for characters and locations, Runway Act-Two driven by live performers (to remove stiffness and uncanny motion), Suno for music, Artlist for SFX, an ElevenLabs cloned voice, Photoshop clean-up, and DaVinci Resolve for the edit, grade and separate stereo and social mixes — [Visual Production Partners](https://www.visualproductionpartners.com/post/case-study-ai-generated-advertisement-production-pipeline)

### Inferences
- Suggested order for this studio: (1) a reference pack built from the user's photos and video frames (4-6 angles plus expression variety, cropped and quality-checked by ArcFace against each other); (2) location plates from Nano Banana Pro, Seedream 5 or FLUX.3, with the identity reference supplied; (3) one keyframe per storyboard shot (start frame, plus an end frame for moves); (4) I2V or R2V per shot, 4-8 s; (5) a lip-sync pass for shots where a face is speaking, driven by OmniVoice audio (Sync 3 on the generated clip, or OmniHuman/Kling Avatar for talking-head inserts); (6) Topaz upscale on the selected takes only; (7) grade, captions, SFX and the music bed in the existing Remotion assembly. Remotion stays the editor and compositor; the photoreal clips become media layers.
- Generating dialogue shots with silent or ambient native audio, then running a dedicated lip-sync pass with the cloned voice, keeps one voice across all shots. Native model audio would give each shot its own voice.
- Interpolation was not covered by any 2026 source found. The fps of generated output (usually 24) is probably fine for shorts.

### Gaps
- No reliable 2026 source on FLUX Kontext or Midjourney API status, or on LoRA training costs and services (for example fal's LoRA trainers) for real-person identity.
- No independent head-to-head test of identity consistency across shots among Kling 4, Seedance 2.5 and Veo 3.1; the rankings are blog opinion.
- No 2026 source on frame interpolation endpoints (RIFE, FILM, Topaz Apollo) in API pipelines.

## 2. Orchestration options and automated QC / regeneration

### Takeaway
Most programmatic studios call individual models from their own backend through an aggregator (fal for speed and breadth, Replicate for the widest catalog, Runway's API for its own and resold models, Vertex/Gemini for Veo, BytePlus for the cheapest Seedance). ComfyUI with ComfyDeploy is the choice when the logic lives in a node graph (open models, LoRAs, face-swap repair). QC is still built in-house: InsightFace/ArcFace cosine similarity per frame against the reference gallery, a VLM judge with a fixed rubric, and either regeneration or local repair. No vendor sells a turnkey identity-QC loop.

### Cited Findings
**Aggregators and routes (Nov 2026)**
- fal hosts FLUX.3/2, Seedream 5, GPT Image 2.6, Nano Banana 2.1, Kling 4/3, Seedance 2.5, Wan 3, LTX-2.5, Gemini Omni and Grok Imagine. **fal removed its Veo 3.1 endpoints on Nov 17, 2026.** Replicate carries the same plus Veo 3.1. The Runway API sells Gen-4.5 and Aleph 2 and resells Kling, Seedance, Wan, Veo and Nano Banana. Veo 3.1 is Vertex-only at Google — [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026)
- Route price differences are large. Seedance 2.5 at 720p costs about $0.23/s on BytePlus or Replicate, $0.30 on Runway and about $0.47 on fal. Kling 3 Pro costs $0.112/s on fal and $0.224 on Replicate. Veo 3.1 Fast with audio costs $0.10/s on Vertex and $0.15 on Replicate or Runway — [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026); [aiapi-pro](https://aiapi-pro.com/blog/ai-video-generation-api-pricing-2026)
- Sources conflict on fal Veo: one Nov 2026 source says fal removes Veo on Nov 17; another says fal matched first-party Veo prices — [techsy.io](https://techsy.io/en/blog/best-ai-video-providers); [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026)
- ComfyDeploy turns a ComfyUI graph into a versioned HTTP endpoint, pinning node and model versions, and supports chaining several models in one graph. fal and Replicate call single models, so chaining is manual in your own code. Reported cold starts: fal under 2 s, Replicate 10-30 s, ComfyDeploy variable. Billing: ComfyDeploy about $30-90/month plus per-run fees; the others are usage-based. Source is vendor-adjacent (Wireflow competes in this space) — [wireflow.ai](https://www.wireflow.ai/blog/best-comfyui-hosted-api-tools-in-2026); [runflow ComfyUI API guide](https://www.runflow.io/blog/comfyui-api-developer-guide)

**Face-identity QC**
- Standard scoring: InsightFace detects and aligns the face (warped to a 112×112 template), ArcFace embeds it, and the score is the cosine similarity between the reference and the best-matching face track in the shot — [arXiv 2611.36000](https://arxiv.org/pdf/2611.36000)
- A local ArcFace toolkit (InsightFace buffalo_l) gives a rule of thumb: the same person scores above 0.4 and a different person below 0.3. It advises reading scores relative to the ceiling a run reports (reference against reference), not against 1.0 — [GitHub facematch](https://github.com/an80sPWNstar/facematch)
- For video, score each frame by its maximum similarity to the reference gallery rather than to one photo, which is more robust to expression changes. Report identity separately by expression intensity — [arXiv 2610.11023](https://arxiv.org/html/2610.11023v1)
- Guarding against metric gaming: when candidates are selected with ArcFace, re-score them with a second recognizer (FaceNet512, SFace) — [arXiv 2611.02964](https://arxiv.org/pdf/2611.02964)

**VLM critics and regeneration loops**
- Vibrics (arXiv 2612.12662, Dec 2026): a judge agent scores evidence from the prompts, process traces and videos against a rubric frozen before scoring. Its refine step regenerates and re-evaluates. Using a rubric cut the standard deviation of repeated scores from 0.48 to 0.13 — [arXiv 2612.12662](https://arxiv.org/pdf/2612.12662)
- VQQA (arXiv 2603.12310, Google per one summary): a VLM writes critiques covering flicker, blur and physical hallucinations, then rewrites the generation prompt and repeats until a quality threshold is met — [alphaxiv](https://www.alphaxiv.org/abs/2603.12310); [arXiv html](https://arxiv.org/html/2603.12310v1)
- ArtiFix (arXiv 2611.40165, Nov 2026) localises artifacts and repairs only that region, arguing that full regeneration can change the subject — [arXiv 2611.40165](https://arxiv.org/html/2611.40165v1)

### Inferences
- The studio's existing critic and fix-run loop maps directly onto this: add a per-shot gate of (a) ArcFace max-gallery similarity per sampled frame (for example 2 fps), failing the take if the median falls below a calibrated fraction of the reference ceiling or if any frame drops sharply; (b) a Gemini VLM judge with a frozen rubric (hands, text, physics, flicker, uncanny mouth, matching the storyboard); (c) on failure, regenerate with a rewritten prompt (the VQQA pattern), capped at N tries, then fall back to a simpler shot (a static push-in on the keyframe, which Remotion can render as a Ken Burns or parallax move).
- Practical routing: Kling via fal (or Runway when promos run), Seedance via BytePlus directly (half fal's price, and the only compliant real-face path; see §4), Veo via Vertex. A thin provider abstraction is worth having because endpoints disappear (fal Veo, the Sora API).

### Gaps
- No public write-up of a production agent loop with real retry thresholds and pass rates for identity QC; thresholds must be calibrated in-house.
- No 2026 data on OpenRouter-style video aggregators beyond fal, Replicate and Runway.

## 3. Cost and time per finished 60-second video, retries and success rates

### Takeaway
Generation alone comes to roughly $20-60 per finished minute at typical 2026 rates and retry counts (LTX, Nov 2026). Calculators at premium tiers reach $100-500, and one documented production reported $315-750 per finished minute at a ~25% keeper rate. Plan on 3 attempts per usable shot for well-controlled models, 5 for mid-tier and 8 for entry-tier. Character-heavy work can need 15-20 regenerations per scene. Lip-sync, upscaling and stills add only a few dollars per minute; retries dominate the bill.

### Cited Findings
- LTX (Nov 15, 2026): 12 shots × 4 s (48 s usable). Entry tier: 8 attempts at $0.05/s = $19.20. Mid tier: 5 attempts at $0.15/s = $36. Premium: 3 attempts at $0.40/s = $57.60. Overall $20-60 per finished minute at the generation layer, more at 4K. "Script, design and editing time are now the largest cost lines" — [LTX](https://ltx.io/blog/ai-video-generation-cost)
- Teams typically need 3-10 attempts per usable shot — [LTX](https://ltx.io/blog/ai-video-generation-cost)
- Published 2026 reporting puts the cost of finished video at $13-220 per minute (attributed to LTX Studio). Character work needed 15-20 regenerations per scene. Complex shots (fast motion, several characters, hands and faces) run a 30-40% regeneration rate. Kling users reported 40-60% failure rates at peak hours (anecdotal) — [Orkas, updated Nov 10, 2026](https://orkas.ai/blog/ai-video-cost-is-retries/)
- A calculator: $10-50 per finished minute on budget models, $100-500 on premium (Veo 3.1 standard) at 3× retries. One documented production reported $315-750 per finished minute at about a 25% keeper rate — [screenweaver calculator](https://www.screenweaver.ai/tools/ai-video-cost-calculator) (via search summary; not fetched in full)
- A Kavel analysis of 714 logged generations found success rates of 55-73% by model type, or 1.37-1.80 attempts per success — [sozee.ai](https://sozee.ai/resources/ai-video-cost-comparison-2026/) (secondary citation)
- Per-unit costs for the other stages: stills $0.02-0.15 each; Topaz upscale about $0.80/min at 1080p and $3.10/min at 4K (Precision); lip-sync about $0.014-0.13/s depending on the tool — [teamday.ai](https://www.teamday.ai/blog/ai-image-video-api-providers-comparison-2026); [fal Topaz](https://fal.ai/topaz); [agentpedia](https://agentpedia.codes/blog/best-ai-lip-sync-tools-2026)
- Time: AI video generation takes "hours to days", against 1-3 weeks for freelance and 4-8 weeks for agency production — [LTX](https://ltx.io/blog/ai-video-generation-cost). A traditional-style AI ad took under a third of the time of a comparable shot ad (Sep 2025) — [Visual Production Partners](https://www.visualproductionpartners.com/post/case-study-ai-generated-advertisement-production-pipeline). A Super Bowl AI spot (Svedka, 2026) took four months for 30 s at brand quality — [svyazi-agency](https://svyazi-agency.com/blog/ai-video-trends)

### Inferences (worked estimate for one 60 s short: about 15 shots × 4 s, generating ~60 s of footage per pass)
- **Budget** (Wan 3.0, Gemini Omni Flash, Veo 3.1 Lite or Fast at about $0.05-0.10/s, 720p, about 6 attempts per shot, Nano Banana 2.1 stills, Kling lip-sync, no 4K): video $18-36, stills about $2, lip-sync about $1, upscale to 1080p about $1. **Total about $20-40.**
- **Mid** (Kling 4 at 720p $0.157/s or Seedance 2.5 on BytePlus about $0.23/s, about 4 attempts, Nano Banana Pro or Seedream 5 stills, Sync 3 on the speaking shots, Topaz 1080p): video about $38-55, stills about $5-10, lip-sync about $3-8, upscale about $1. **Total about $50-75.**
- **Premium** (Veo 3.1 standard with audio $0.40/s or Kling 4 at 1080p $0.235/s, about 3-5 attempts, extra coverage takes, Topaz 4K): video about $70-120, plus about $15 in other stages. **Total about $90-140.** Higher if keeper rates are near 25%, which matches the $315-750/min report.
- Wall-clock time: per-shot generation usually takes 1-5 minutes, and shots run in parallel, so a fully automated 60 s video takes roughly 30-90 minutes including retries. This is my estimate; no source gave per-shot latency.

### Gaps
- No authoritative 2026 benchmark for per-shot latency or for keeper rates on real-person identity work specifically.
- Full screenweaver and Kavel data was not reviewed first-hand.

## 4. Failure modes and mitigations (including the real-person policy problem)

### Takeaway
The biggest risks for this studio are policy and identity, not image quality. Seedance blocks direct uploads of real faces except through a verified real-person asset flow. Veo allows adults (allow_adult) but filters inconsistently. Kling's rules are unclear. Identity drifts over chained shots and expression changes. Hands, fast motion, several characters, on-screen text and lip-sync on profile or occluded faces are the usual failures. Mitigations: lock references, stay on the still until it passes, use short shots, avoid generated text (overlay it in Remotion), lip-sync as a separate pass, repair locally, and use performance capture or real footage where the uncanny valley matters.

### Cited Findings
- **Seedance real faces:** BytePlus ModelArk says the Seedance 2.5 and 2.0 series do not support direct upload of reference images or videos containing real human faces. The compliant path is a real-human asset flow: authorization invitation, the person logs in and completes real-person verification, uploads material, passes a face-consistency review, and the asset is accepted. Face-containing outputs generated by certain models on the same ModelArk account within the past 30 days can be reused as input — [sume.com](https://www.sume.com/blog/seedance-real-human-face-reference-images-rejected-2-5-and-2-0-what-to-do-on-sume); [brioi](https://brioi.com/en/articles/seedance-real-face/); [oceantoken](https://oceantoken.ai/blog/fixes/seedance-content-filters-real-faces). Third-party blogs describe the filter more broadly than the official docs; access varies by front end.
- **Veo 3.1:** image-to-video with a person needs personGeneration omitted or set to allow_adult, with no allowlist. Yet one developer's consented, adult photo of themselves was still filtered. EU, UK, Switzerland and MENA are allow_adult only — [Google AI dev forum](https://discuss.ai.google.dev/t/veo-3-1-image-to-video-rejects-documented-persongeneration-allow-adult/181139); [forum allowlist thread](https://discuss.ai.google.dev/t/request-allowlist-access-for-veo-3-1-image-to-video-with-the-account-owners-own-likeness-consented-adult-project-gen-lang-client-03168333/186494)
- **Kling:** no clear official statement found. One 2026 comparison says its terms prohibit generating real individuals, but refusals are inconsistent — [wan27.org](https://wan27.org/blog/kling-3-0-vs-veo-3-1); [grailogic](https://grailogic.com/articles/ai-video-censorship-2026/)
- **Consent and disclosure:** guides advise written consent from any real person whose face is used. One secondary blog says realistic AI images, video and voices in ads reaching the EU must be disclosed from Aug 2026 (unverified) — [glbgpt](https://www.glbgpt.com/resources/ai-video-human-face-seedance-veo-kling/); [svyazi-agency](https://svyazi-agency.com/blog/ai-video-trends)
- **Identity drift:** keyframe chaining compounds artifacts and colour shifts; use reference conditioning, with face replacement for repair — [Baidu Cloud](https://intl.cloud.baidu.com/en/article/11864425). Expression changes lower identity scores; expression-diverse references help — [arXiv 2610.11023](https://arxiv.org/html/2610.11023v1). Full regeneration can alter the subject, so local repair is preferred — [ArtiFix](https://arxiv.org/html/2611.40165v1)
- **Complex shots:** fast motion, several characters, hands and faces show 30-40% regeneration rates — [Orkas](https://orkas.ai/blog/ai-video-cost-is-retries/). Orkas caps each video at 6 shots and 3 characters and uses one keyframe for near-static shots — [Orkas](https://orkas.ai/blog/ai-video-cost-is-retries/)
- **Lip-sync:** hard cases are speakers turned away, faces half in shadow, handheld footage and two-shots. Sync 3 claims to handle them — [each::labs](https://www.eachlabs.ai/blog/best-ai-lip-sync-models-2026). Cheaper avatar models move only the head and face, which reads as stiff — [stork.ai](https://www.stork.ai/blog/talking-head-api-pricing-2026)
- **Stiff, uncanny motion:** performance capture (Runway Act-Two driven by live performers) "eliminated the stiffness" in one ad case study (2025) — [Visual Production Partners](https://www.visualproductionpartners.com/post/case-study-ai-generated-advertisement-production-pipeline)
- **Physics, flicker, blur:** VLM critique and prompt rewriting (VQQA) — [arXiv 2603.12310](https://arxiv.org/html/2603.12310v1)

### Inferences
- For the user's own photos of real people, the most reliable routes are likely to be: Veo 3.1 on Vertex with allow_adult (expect some false filtering); Kling 4 via fal or Runway (works in practice, but its terms are unclear); Seedance only through the ModelArk verified real-human asset flow, which requires each person to verify themselves. Store each person's written consent with the reference pack. The user's own video clips are also a lip-sync source: Sync 3 can re-voice real footage with OmniVoice audio, which may be more realistic than a generated talking head.
- Keep all text, captions and logos out of the generation prompts and overlay them in Remotion.

### Gaps
- No official Kling or Google documentation was retrieved directly; the policy picture comes from forums and blogs.
- No quantitative data on how often hands or physics fail, by model.

## 5. Case studies / write-ups (2026)

### Takeaway
Independent, end-to-end write-ups of fully automated photoreal channels are scarce. Most "case studies" are vendor marketing. The best-documented examples are brand ads (Svedka Super Bowl 2026, Atera B2B with Runway and ElevenLabs, Popeyes AI micro-drama) and one detailed 2025 spec-ad pipeline (Visual Production Partners).

### Cited Findings
- Svedka's 2026 Super Bowl spot revived its Fembot character; four months of work for a 30 s ad — [svyazi-agency](https://svyazi-agency.com/blog/ai-video-trends)
- An Atera B2B commercial was fully AI-generated, with Runway for video and ElevenLabs for voice. Popeyes ran a three-episode AI drama on TikTok and Meta — [svyazi-agency](https://svyazi-agency.com/blog/ai-video-trends); [thatworksmedia](https://thatworksmedia.com/en/the-best-ai-generated-commercials/)
- Visual Production Partners spec ad (Sep 2025): Whisk, Runway Act-Two, Suno, Artlist, ElevenLabs, Photoshop and Resolve; "minimal corrective passes"; the author admits "full and exacting control of performance, detail, camera movement and music is not yet attainable" — [VPP](https://www.visualproductionpartners.com/post/case-study-ai-generated-advertisement-production-pipeline)
- Vendor claims about URL-to-video systems (Gemini 2.5 Flash script, generated visuals, ElevenLabs VO) and a faceless channel (about 50k monthly views in 4 months) are unaudited marketing — [logicissue](https://www.logicissue.com/ai-video-automation-pipeline-that-turns-urls-into-cinematic-ads/); [teachaitools](https://teachaitools.blog/blog/how-to-start-profitable-faceless-youtube-channel-2026-ai-automation-guide)
- Orkas (a product) sets default limits of 6 shots and 3 characters per video and quotes the price before the first billable call — [Orkas](https://orkas.ai/blog/ai-video-cost-is-retries/)

### Inferences
- Brand work shows that photoreal characters at "commercial" quality still involve heavy human effort (months for Svedka). A fully automated studio should aim at "good short-form" quality, with fallbacks (simpler shots, real footage) rather than chasing hero-shot perfection.

### Gaps
- No verified YouTube creator breakdowns or engineering blogs from automated photoreal channels in 2026 with real metrics (cost per video, retry logs) were found.
