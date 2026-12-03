# dazzlerabhi30800/nextjs-ai-shorts-generator (commit 5945381)

**Licence:** no licence file in the repo. Two small repos carry this name (dazzlerabhi30800, 3 stars;
AliasAhshan, 1 star); this survey read the first. Tell me if you meant another one.

## Pipeline in 5 lines
1. A Next.js form: topic, image style, duration.
2. Gemini writes `[{imagePrompt, contextText}]`.
3. Deepgram speaks the text; AssemblyAI returns caption timings.
4. An image is generated per scene and stored in Firebase.
5. A Remotion player shows images with a slow zoom and captions; Neon/Drizzle keeps the user's videos.

## Better than Hermes (orchestration)
- Nothing: every step is a paid web service, no queue, retries or cache. It is a tutorial app.

## Visual designs
- Images with a slow zoom (Ken Burns) and one centred caption line. Path 1's `Picture` scene already does this.
