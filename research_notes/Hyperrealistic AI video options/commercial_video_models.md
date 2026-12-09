# Commercial (closed) AI video models for hyper-realistic humans, as of December 2026

Research date: 2026-12-09. Many figures come from third-party pricing and reseller blogs, because official pages were not reachable or did not show numbers. Each item says when that is the case. Check prices against the providers' own pages before budgeting.

**The main changes since 2025:**
- OpenAI has left video generation. The Sora API closed on 2026-09-24.
- Google did not ship "Veo 4". It shipped the **Gemini Omni** video family instead (I/O, May 2026). Veo 3.1 is still on Vertex.
- Kling 4.0 (Oct 2026) and Seedance 2.5 (Jul 2026, Flash Nov 2026) are the headline closed models from Chinese labs.
- The Artificial Analysis (AA) leaderboards now rank video generated *with audio*. New entrants lead them: Agnes, Utopai, MAGI-2, HeyGen Video 1, FLUX 3 video, Boreal-H3.

## Q1. Which models take reference images or video of a specific real person and keep the identity across shots?

### Takeaway
The deepest reference systems in late 2026 are **Seedance 2.5** (up to 30 images, 10 videos and 10 audio clips per request) and **Kling 4.0** (up to 10 images, 5 videos, 7 named "elements" and 3 voices). **Gemini Omni** accepts reference images or videos. **Veo 3.1** accepts only up to 3 subject images, and only for 8 s clips. **Sora's cameo feature is gone.** How well identity holds for *real* faces depends heavily on policy: ByteDance's official service reportedly rejects real faces unless an enterprise rights tier is bought.

### Cited Findings

**Google Gemini Omni and Veo 3.1**
- Google Cloud's "Generate videos from references" docs list the Omni models that take reference images *or videos*: `gemini-omni-flash-preview`, `gemini-omni-1.2-flash` and `gemini-omni-1.1-flash-preview`. The Veo models take reference *subject images* only: `veo-3.1-generate-001` and `veo-3.1-fast-generate-001`. — [Google Cloud docs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references)
- Veo takes "up to three images of a single person, character, or product". With subject images, `veo-3.1-generate-001` returns only 8 s videos. The docs give no image limit for Omni. — [Google Cloud docs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references)
- Google announced Gemini Omni instead of Veo 4 at I/O 2026, and Omni Flash went live the same day. Google's current Veo model is Veo 3.1 (released 2025-10-15). — [Cinevva news, 2026-05-19](https://app.cinevva.com/news/2026-05-19-google-io-gemini-omni); [Wikipedia: Veo](https://en.wikipedia.org/wiki/Veo_(text-to-video_model)). One low-reliability blog claims Veo 4 shipped — [Rangy](https://rangy.ai/blog/gemini-omni-video-model/). I found no official confirmation of that.
- Omni can restyle real videos (it was showcased for YouTube Shorts). — [Android Authority](https://www.androidauthority.com/google-gemini-omni-video-model-youtube-shorts-3668469/)

**ByteDance Seedance 2.5 and OmniHuman**
- On fal, Seedance 2.5 reference-to-video takes up to 30 images, 10 videos and 10 audio clips ("up to 50 reference inputs"). — [fal, 2026-11-25](https://fal.ai/learn/tools/best-way-to-access-seedance-2-5-api)
- Sources conflict on real-person references:
  - Reseller ArgoLink claims "native support for real-person references, no manual approval". — [ArgoLink](https://argolink.io/en/models/seedance-2.5)
  - Other sources say ByteDance's official service rejects reference images and videos that contain real faces. Enterprise face-based generation reportedly needs "Advanced Creation Rights" from $1,400/month or $14,000/year.
  - A provider comparison lists fal's real-person reference status as "Restricted". — [ReAPI](https://reapi.ai/blog/cheapest-seedance-2-5-2026); [BeatAPI](https://beatapi.io/blog/seedance-2-5-api-pricing); [Muapi comparison](https://muapi.ai/comparison/seedance-2.5-omni-reference). These come from search-result summaries, and I did not verify the exact page for each claim.
- OmniHuman on fal makes audio-synced talking or performing video from a single reference image. — [fal OmniHuman](https://fal.ai/models/fal-ai/bytedance/omnihuman)

**Kling 4.0**
- Muapi's Kling 4.0 endpoints take up to 10 reference images, 5 reference videos (2–30 s each, 30 s combined), 7 named elements and 3 voices, with at most 15 materials in total. Each element is 2–4 images or a 3–8 s character video. Prompts address these with @tags. Kuaishou's announcement mentions "linked shots". — [Muapi Kling 4](https://muapi.ai/kling-4)
- Kling 2.6 introduced "Elements", which combine up to 4 reference images for character consistency. Kling 3.0 (Feb 2026) has an Omni variant. — [Unifically](https://unifically.com/blogs/kling-2.6); [Atlas Cloud](https://www.atlascloud.ai/blog/tips/kling-3.0-review-features-pricing-ai-alternatives)

**OpenAI Sora**
- OpenAI announced on 2026-03-24 that Sora would be discontinued. The app and web closed on 2026-04-26 and the API on 2026-09-24. OpenAI gave no official reason. Reports cite waning usage and compute being diverted to other models. — [9to5Google](https://9to5google.com/2026/03/24/openai-shutting-down-sora-video-generation-app-but-without-explaining-why/); [Neowin](https://www.neowin.net/news/openai-to-shut-down-sora-app-and-apis-as-it-shifts-focus-to-coding-ai/); [DeepLearning.AI The Batch](https://www.deeplearning.ai/the-batch/openai-announced-it-would-shut-down-sora-its-once-state-of-the-art-video-model)
- One source says cameo was never offered in the same form through the API. A "Characters API" for reusable characters was reportedly added in March 2026. This is secondhand. — [invideo](https://invideo.io/blog/sora-ai-video-generator/); [FrameSurfer](https://framesurfer.com/blogs/sora-2-pricing)
- One source says Azure OpenAI still listed Sora 2 at $0.10/s for 720p, checked 2026-11-30. This is unverified. — [FrameSurfer](https://framesurfer.com/blogs/sora-2-pricing)

**Runway**
- No "Gen-5" was found. Gen-4.5 is the current model according to all results (Runway References, Act-Two and Aleph details were not re-verified for late 2026). — [The Rundown](https://www.therundown.ai/tools/runway-gen-4-5); [Wikipedia: Runway](https://en.wikipedia.org/wiki/Runway_(company))

### Inferences
- **For a pipeline that must keep one real person's identity across many 5–15 s shots, the practical leaders are:**
  - Kling 4.0, with named elements built from a short character video plus a voice reference.
  - Seedance 2.5, which has the most reference slots, but real-face use is restricted on official routes.
  - Gemini Omni, with image or video references on Vertex.
- Veo 3.1's 3-image, 8 s-only reference mode is weaker for identity.
- A common fallback is to generate a consistent still of the person first, then animate it with image-to-video.
- Audio-driven avatar models (OmniHuman, HeyGen Video 1) are a separate, cheaper option for talking-head shots.

### Gaps
- No independent benchmark of identity consistency across shots (face similarity across clips) was found for any late-2026 model.
- Runway's current reference and character features (Gen-4 References, Act-Two) were not confirmed as of December 2026.
- Not covered: Luma Ray 3.x, Pika, Midjourney video, MiniMax H3, HeyGen and Grok Imagine. I found no reference or identity details for these.
- Not stated for Gemini Omni: the number of reference images allowed, or a person or face policy.

## Q2. Native audio, lip-sync, clip length, resolution and frame rate

### Takeaway
Native audio is now standard among the leaders. AA's main boards rank video *with audio*.

| Model | Max clip length | Resolution | Audio |
|---|---|---|---|
| Kling 4.0 | 30 s | 4K/HDR | Stereo |
| Seedance 2.5 | 30 s | 4K | Lip-synced speech |
| Gemini Omni 1.2 Flash | 15 s | 4K | Native audio |
| Veo 3.1 | 8 s | 4K | Native audio |

Frame rates were rarely stated.

### Cited Findings
- **Seedance 2.5 on fal:**
  - Length is 4–30 s in whole seconds, or `auto`.
  - Resolution is 480p, 720p, 1080p or 4K on US endpoints. Flash is 480p or 720p only.
  - Seven aspect ratios, from 21:9 to 9:16.
  - `generate_audio` is on by default and adds SFX, ambience and lip-synced speech at the same price.
  - A 480p draft can be re-rendered at 1080p or 4K within 14 days.
  - fps is not stated.
  - [fal](https://fal.ai/learn/tools/best-way-to-access-seedance-2-5-api)
- **Kling 4.0:**
  - Length is 3–30 s (Flash: 3–20 s).
  - Resolution is 720p, 1080p or 4K (Flash: 720p only). HDR is available at 1080p and 4K.
  - Native audio. `keep_original_sound` applies to reference videos.
  - Keyframe-to-video supports up to 8 middle keyframes.
  - [Muapi](https://muapi.ai/kling-4)
  - A separate guide describes two-channel stereo with lip-sync in multiple languages and 10-bit HDR. It says the global launch was October 2026. — [Fastlane](https://www.fastlane.ai/models/kling-4-0)
- **Gemini Omni:**
  - 1.2 Flash makes 3–15 s clips. The preview models make 3–10 s.
  - 1.2 Flash and 1.1 Flash Preview support 360p, 720p, 1080p or 4K (default 720p). `gemini-omni-flash-preview` is 720p only.
  - 16:9 and 9:16, and the model infers the ratio from the prompt if it is not set.
  - [Google Cloud docs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references)
  - 1.2 Flash has native audio and can generate and edit up to 15 s. — [Anikuku guide](https://anikuku.com/blog/gemini-omni-1-2-flash-api-pricing-guide) (secondary); [Coverr](https://coverr.co/blog/gemini-omni-flash-native-audio-video-ai-model-2026)
- **Veo 3.1:**
  - Clips are 4, 6 or 8 s. Resolution is 720p, 1080p or 4K, with 4K on `veo-3.1-generate-001` only.
  - [Google Cloud docs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references)
  - It is priced with and without audio. — [CostGoat](https://costgoat.com/pricing/google-veo)
- **MiniMax H3 (Hailuo):** "native stereo", 2K tier. — [invideo pricing, Aug 2026](https://invideo.io/blog/ai-video-model-pricing)

### Inferences
- With 15–30 s per clip and native lip-synced dialogue, a 30–90 s Short needs only 3–8 generations.
- Character consistency within one long clip comes free. Consistency across clips still needs references.

### Gaps
- Frame rates (24, 25 or 30 fps) are not documented in any source found.
- Not confirmed:
  - lip-sync quality for user-supplied voice audio, except as listed for Kling's voice references and Seedance's audio references
  - Runway Gen-4.5 audio
  - Luma Ray 3.x audio

## Q3. API availability, price per second and rate limits

### Takeaway
Every leading closed model except Utopai X has a usable API, directly or through fal.ai, Vertex or resellers. Prices (USD per second of output, 1080p unless noted) vary about 20-fold:

| Price range | Models |
|---|---|
| Cheapest, under $0.10/s | Gemini Omni Flash, MAGI-2, HeyGen Video 1, Pika H3 Flex, MiniMax H3 768p |
| Mid-range, about $0.12–0.25/s | Kling 4.0, Runway Gen-4.5, Grok Imagine 1.5 |
| Premium, about $1.16/s | Seedance 2.5 on fal |

### Cited Findings
- **AA list price for 1 minute on the creator's API (1080p where offered):**

  | Model | $/min |
  |---|---|
  | Pika H3 Flex | 2.10 |
  | HeyGen Video 1 | 2.40 |
  | Boreal-H3 | 2.42 |
  | Agnes Video 3.0 Preview | 4.80 |
  | MAGI-2 | 4.80 |
  | MiniMax H3 768p | 4.80 |
  | Gemini Omni Flash 1.2 | 6.26 |
  | FLUX 3 Max | 8.70 |
  | Seedance 2.5 Flash 720p | 9.00 |
  | MiniMax H3 Max | 9.60 |
  | Wan 3.0 | 12.00 |
  | Kling 4.0 | 12.60 |
  | FLUX 3 | 14.40 |
  | Seedance 2.0 | 22.45 |
  | Seedance 2.5 | 34.12 |
  | Utopai X | no API |

  [AA T2V leaderboard](https://artificialanalysis.ai/video/leaderboard/text-to-video); [AA I2V leaderboard](https://artificialanalysis.ai/video/leaderboard/image-to-video). Fetched 2026-12-09.
- **Seedance 2.5 (fal):**
  - About $0.22/s at 480p, $0.47/s at 720p, $1.16/s at 1080p and $1.84/s at 4K.
  - Billing is per video token, $0.0214 per 1,000 tokens at 480p and 720p.
  - Article dated 2026-11-25. — [fal](https://fal.ai/learn/tools/best-way-to-access-seedance-2-5-api)
  - When video references are used, input video seconds are billed too, with a 0.6 multiplier on fal (secondary source). — [BeatAPI](https://beatapi.io/blog/seedance-2-5-api-pricing)
  - Resellers advertise about $0.087/s. — [ArgoLink](https://argolink.io/en/models/seedance-2.5)
- **OmniHuman (fal):** $0.14 per output second, for both v1 and v1.5. — [fal](https://fal.ai/models/fal-ai/bytedance/omnihuman)
- **Kling 4.0 (Muapi, quoting official list prices):**
  - $0.157/s at 720p, $0.235/s at 1080p and $0.549/s at 4K.
  - HDR adds $0.047/s at 1080p or $0.078/s at 4K.
  - With reference videos or video elements: $0.094, $0.141 or $0.329 per second, billed on reference plus output seconds, with a minimum of 2× the output length.
  - Flash is $0.094/s, or $0.126/s with references.
  - [Muapi](https://muapi.ai/kling-4)
  - The official API reportedly has served Kling 4.0 since 2026-10-28 and Flash since 2026-11-04. Muapi says Flash pricing was not yet published. The sources conflict on this. — [search-summary claims, Muapi](https://muapi.ai/kling-4)
  - Kling 3.0 is on fal. — [fal Kling v3](https://fal.ai/models/fal-ai/kling-video/v3/standard/text-to-video/api)
- **Gemini Omni Flash** (Gemini API and Vertex; secondary sources that conflict):
  - Original preview: about $17.50 per 1M video-output tokens, roughly $0.10/s at 720p.
  - 1.1 Flash: $0.03/s at 360p, $0.10/s at 720p, $0.15/s at 1080p and $0.30/s at 4K.
  - 1.2 Flash: $12 per 1M output tokens, which I estimate at about $0.07/s at 720p (my arithmetic, not a source figure).
  - No free tier.
  - [eesel](https://www.eesel.ai/blog/gemini-omni-flash-pricing); [Apidog](https://apidog.com/blog/gemini-omni-1-1-flash-pricing/); [Anikuku](https://anikuku.com/blog/gemini-omni-1-2-flash-api-pricing-guide)
  - Also on Vercel AI Gateway. — [Vercel](https://vercel.com/ai-gateway/models/gemini-omni-flash-preview)
- **Veo 3.1 (Vertex, per second; secondary sources that partly conflict):**

  | Tier | Video only | With audio |
  |---|---|---|
  | Standard, 720p/1080p | ~$0.20 | ~$0.40 |
  | Standard, 4K | ~$0.40 | ~$0.60 |
  | Fast | ~$0.08–0.10 | ~$0.10–0.12 |
  | Lite | ~$0.03–0.05 | ~$0.05–0.08 |

  [CostGoat (Dec 2026)](https://costgoat.com/pricing/google-veo); [Vidlark](https://vidlark.ai/guides/veo-3-pricing); [Modellix](https://www.modellix.ai/blog/veo-3-1-price). One source says Veo 3 was retired on 2026-06-30, and another says it is still sold.
- **Runway Gen-4.5 API:** 12 credits/s at $0.01 per credit, about $0.12/s, so a 5 s clip costs about $0.60. API credits are separate from app subscriptions. Surcharges for ProRes, HDR and PNG differ between sources. — [FairStack](https://fairstack.ai/blog/runway-pricing); [DIYAI](https://diyai.io/ai-tools/video-generation/runway-pricing/); [Camclo3d](https://camclo3d.com/blog/runway-pricing)
- **xAI Grok Imagine** (secondary sources):
  - grok-imagine-video-1.5: $0.08/s at 480p, $0.14/s at 720p and $0.25/s at 1080p. Reference images cost about $0.01 each.
  - Lite: about $0.02/s at 480p.
  - The original grok-imagine-video: $0.05–0.07/s.
  - [FrameSurfer](https://framesurfer.com/blogs/grok-imagine-video); [AIVideoAPIs, Nov 2026](https://aivideoapis.com/models/grok-imagine-video/); [Novoads](https://novoads.ai/en/blog/grok-imagine-pricing)
- **MiniMax H3 (Hailuo):** about $0.08/s at 768p to $0.13/s at 2K on the MiniMax Open Platform. Sources conflict. — [invideo, Aug 2026](https://invideo.io/blog/ai-video-model-pricing); [MiniMax pricing doc](https://platform.minimax.io/docs/guides/pricing-video.md)
- **Luma:** Ray 3 at about $1.10 per video; Ray 3.2 at about $0.30 per 720p 5 s clip (secondary). — [AnotherWrapper](https://anotherwrapper.com/tools/llm-pricing/video-models/ray-3); [Luma API pricing](https://lumalabs.ai/api/pricing)
- **Sora 2 (historical, API closed 2026-09-24):** sora-2 at $0.10/s for 720p; sora-2-pro at $0.30, $0.50 or $0.70 per second by resolution; batch jobs at half price. — [FrameSurfer](https://framesurfer.com/blogs/sora-2-pricing)

### Inferences
- **Cost of a 60 s Short assembled from shots, at 1080p with audio, excluding retakes:**

  | Model | Approx. cost |
  |---|---|
  | Gemini Omni Flash | ~$6–9 |
  | Kling 4.0 | ~$14 |
  | Runway Gen-4.5 | ~$7 |
  | Seedance 2.5 (fal) | ~$70 |

- Plan for 2–4× this for retakes.
- fal.ai is the single aggregator that covers the most of these models (Seedance, OmniHuman, Kling, MiniMax H3 Max, FLUX 3 video).

### Gaps
- **Rate limits and concurrency:** not found for any provider.
- **Official prices:** Google's, xAI's and Runway's own pricing pages were not fetched, so those figures are secondary.
- **Midjourney video:** I found no API, and no pricing in the sources searched.
- **Pika:** API pricing not confirmed beyond the AA figure.

## Q4. Policies on real people's likeness and watermarks

### Takeaway
Policies are tightening. Google's references API defaults to "allow_adult" person generation. ByteDance's official Seedance route reportedly blocks real faces without paid enterprise rights. xAI refuses explicit real-person content after its January 2026 deepfake scandal. Sora's consent-based cameo system no longer exists.

### Cited Findings
- **Veo REST API:** `personGeneration` is `allow_adult` (adults only, the default) or `disallow`. The page links to responsible-AI guidelines. It does not set out a celebrity policy or mention SynthID. — [Google Cloud docs](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references)
- **Gemini Omni:** PixVerse's guide advises caution with real-person likeness and covers SynthID for Omni Flash. I did not see the guide's exact wording on SynthID. — [PixVerse](https://pixverse.ai/en/blog/gemini-omni-video-model-review)
- **Seedance:** sources conflict on whether real-face references are blocked or need enterprise "Advanced Creation Rights". — [ReAPI](https://reapi.ai/blog/cheapest-seedance-2-5-2026); [ArgoLink](https://argolink.io/en/models/seedance-2.5)
- **xAI:** in November, xAI's Safety account said Grok Imagine refuses explicit images of minors or real people, and classifiers check prompts and outputs. The Imagine feature was limited to paid subscribers by March 19, after the January 2026 scandal. — [Wikipedia: Grok sexual deepfake scandal](https://en.wikipedia.org/wiki/Grok_sexual_deepfake_scandal); [Basenor](https://www.basenor.com/blogs/news/xai-tightens-grok-imagine-safeguards-against-illicit-content)
- **Sora:** API cameo access reportedly required signed consent. That source is unreliable, and the feature is gone anyway. — [Apiframe](https://apiframe.ai/blog/best-sora-api-providers-2026)

### Inferences
- **A pipeline that uses a real person's likeness should:**
  - keep written consent on file
  - expect Google models to carry SynthID
  - expect providers or resellers to refuse public figures
- ByteDance's official route is the most restrictive for real faces. Some resellers advertise looser rules, which carries terms-of-service risk.

### Gaps
- No official late-2026 statement found from Google, Kuaishou, Runway or MiniMax on:
  - celebrity or public-figure blocks
  - consent verification for uploaded faces
  - C2PA metadata
- No official Kling 4.0 face policy found.

## Q5. Quality rankings as of late 2026

### Takeaway
On the AA video arenas (with audio, fetched 2026-12-09), the top models are newer entrants plus Chinese labs:
- **Text-to-video:** Agnes Video 3.0 Preview leads (1178), then Utopai X and Wan 3.0 (1172).
- **Image-to-video:** Seedance 2.5 leads (1163), with MAGI-2 effectively tied (1162).

Google's Gemini Omni Flash 1.2 and Kling 4.0 are close behind in text-to-video (8th and 12th). Sora and Veo 3.1 are no longer in the top 20.

### Cited Findings
- **AA-Video-T2V v2.1, top 12:**

  | Rank | Model | Elo | Released |
  |---|---|---|---|
  | 1 | Agnes Video 3.0 Preview (Sapiens AI) | 1178 | not listed |
  | 2 | Utopai X | 1172 | Sep 2026, no API |
  | 3 | Wan 3.0 (Alibaba) | 1172 | Aug 2026 |
  | 4 | MiniMax H3 768p (open weights) | 1163 | |
  | 5 | Hyperflow H3 | 1156 | |
  | 6 | Seedance 2.5 | 1151 | |
  | 7 | FLUX 3 Max (via fal) | 1151 | |
  | 8 | Gemini Omni Flash 1.2 | 1150 | Nov 2026 |
  | 9 | MAGI-2 | 1149 | |
  | 10 | MiniMax H3 Max | 1147 | |
  | 11 | HeyGen Video 1 | 1147 | |
  | 12 | Kling 4.0 | 1143 | |

  Kling 3.0 1080p Pro is the fixed anchor at Elo 1000. Eight models were added in the last 30 days. — [AA T2V](https://artificialanalysis.ai/video/leaderboard/text-to-video)
- **AA-Video-I2V v2.1, top 10:**

  | Rank | Model | Elo |
  |---|---|---|
  | 1 | Seedance 2.5 | 1163 |
  | 2 | MAGI-2 | 1162 |
  | 3 | Utopai X | 1151 |
  | 4 | Boreal-H3 (Creatify) | 1144 |
  | 5 | Seedance 2.0 | 1141 |
  | 6 | Kling 4.0 | 1140 |
  | 7 | MiniMax H3 768p | 1136 |
  | 8 | Seedance 2.5 Flash | 1130 |
  | 9 | HiDream-O1-Video-1.1 | 1129 |
  | 10 | HeyGen Video 1 | 1125 |

  Wan 3.0 is 16th and Gemini Omni Flash 1.2 is 19th (1087). — [AA I2V](https://artificialanalysis.ai/video/leaderboard/image-to-video)
- A September 2026 snapshot had Gemini Omni Flash first in text-to-video at 1238. This shows how fast the rankings change, and the scale may differ. — [Benchmarklist, scraped 2026-09-02](https://benchmarklist.com/benchmarks/artificial_analysis_text_to_video/)
- Runway Gen-4.5, Luma Ray, Pika's closed models, Grok Imagine and Veo 3.1 do not appear in the fetched top 20 of either board.

### Inferences
- For hyper-real people in image-to-video, which is the most relevant mode for reference-driven pipelines, the price/quality picture is:
  - Seedance 2.5 is best but most expensive.
  - Kling 4.0 is the strong mid-priced option.
  - MAGI-2 and HeyGen Video 1 are cheap high scorers worth testing.
  - Gemini Omni is strong for text-to-video but weaker for image-to-video.
- Elo gaps under about 10 points sit inside the 95% intervals.

### Gaps
- The AA boards do not measure identity consistency or lip-sync accuracy.
- I found no benchmark specific to realistic humans.
- Agnes, Utopai, MAGI-2 and Boreal: not researched beyond AA (API terms, reference features).
