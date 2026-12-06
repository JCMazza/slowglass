## raster-audio
# Slowglass asset pipeline research (2026-12-06)

**About the user's request.** Fable isn't recommended anywhere below. The answer to "can't you make them with MCP like Blender or GIMP" is mostly yes:
- **Blender** (already installed and connected) is the strongest tool for keeping Hollis consistent.
- **GIMP and Krita MCPs** exist but are all community-built.
- **Command-line image tools** (ImageMagick, libvips) give the most repeatable "gouache on paper" finish.
- **AI models** are best used to design the look and make textures. They should not produce every final asset on their own.

The web search tool worked; WebFetch was not used. **(U)** marks claims I could not confirm on a primary or official page.

---

## 0. Recommended pipeline

1. **Style bible.** Make 20–40 curated gouache plates of Hollis, the glasshouse and plants. Use Nano Banana Pro, FLUX.2 or Recraft, then pick by hand.
2. **Hollis as a 3D model rendered as gouache in Blender.** This is how you stay consistent:
   - Build or clean up one tortoise mesh. `generate_3d` can give you a starting mesh.
   - The deadpan expressions (eyelids, gaze, neck) become rig controls.
   - The **13 scutes become 13 material slots**, so each one is easy to recolour.
   - The **~30 accessories become separate objects.**
   - Render from fixed cameras with a gouache shader and Kuwahara compositing. Blender Studio describes this exact setup for its 5.3 splash: a gouache shader node group, a Kuwahara filter on each render pass, and painterly depth of field ([studio.blender.org](https://studio.blender.org/blog/blender-5-3-splash-screen-study/)). Free compositor add-ons: PaintFilter ([blendatlas](https://blendatlas.com/products/free-blender-paint-filter-addon)) and PaintFX, which is CC0 and needs Blender 4.5+ ([gumroad](https://ayitzmatt.gumroad.com/l/PaintFX)).
   - Render the body parts as separate PNG layers (head, eyelids, neck, shell, each scute) so they can be meshed and boned in Rive.
3. **Scripted finish with ImageMagick or libvips** (section 1): palette remap, paper grain, edge wobble, WebP/AVIF export. This is the same every time and can live in git, which keeps the output from looking like generic AI art.
4. **Icons.** Write the 1.25px engraved icons directly as SVG on a fixed grid in code. Optionally generate drafts with Recraft's vector or icon styles, then clean up the strokes. Tracing tools (vtracer, potrace) produce filled outlines, not centre-line strokes, so they don't suit engraved line icons ([vtracer](https://github.com/visioncortex/vtracer)).
5. **Sound.** Generate with the ElevenLabs MCP or API, or take CC0 recordings. Then trim, fade and peak-normalise with ffmpeg (section 3).

**About the Blender MCP you have.** "MCP for Blender" (ahujasid) is a **community** server; Blender Lab runs a separate official one ([comparison](https://mcpplaygroundonline.com/blog/blender-mcp-server), [README](https://raw.githubusercontent.com/ahujasid/mcp-for-blender/main/README.md)).
- Its `generate_image` uses **Nano Banana** and spends Premium credits or money.
- `generate_3d` uses Tripo, Hunyuan3D, Rodin or Meshy, makes one object per call, and takes 1–3 minutes.
- `generate_gaussian_world` (World Labs Marble) **needs Blender 5.3 or later. You have 5.2**, so it won't run yet ([glama](https://glama.ai/mcp/servers/stickology/blender-MCP/tools/generate_gaussian_world)).
- `execute_blender_code` runs any bpy Python. That's what builds the shader, compositor and batch render setup.

---

## 1. Scriptable raster post-processing on Windows

### Tools and how far to trust them

| Tool | Status | Trust and notes |
|---|---|---|
| **ImageMagick 7** | Official package: `winget install ImageMagick.Q16-HDRI`. Signed releases have gone to winget automatically since 7.1.1-31. Latest is about 7.1.2-32 ([imagemagick.org](https://imagemagick.net/script/download.php), [advancedinstaller](https://www.advancedinstaller.com/imagemagick-latest-release-automatically-published-to-winget.html)) | High. On Windows, use **double quotes**. |
| **libvips** | `winget install --id=libvips.libvips -e` ([winget](https://winget.reloaded/package/libvips.libvips)) **(U: package ID is from a third-party listing)** | High. Fast and low on memory. Use it for bulk WebP/AVIF. |
| **GIMP 3 batch** | `gimp-console-3.0 -idf --batch-interpreter python-fu-eval -b "..."`. GIMP 3 uses `gi.repository.Gimp` (`Gimp.get_pdb().lookup_procedure()`, `create_config()`, `proc.run()`). The old `gimpfu`/`pdb` scripts from 2.x **don't work** ([gimp-batch-folder](https://github.com/mamipi972/gimp-batch-folder)). Without a final quit command the process hangs ([ntcore](https://ntcore.com/batch-image-manipulation-using-python-and-gimp/)). | Works but clumsy. **(U)** Whether `-b "gimp-quit 0"` works under the Python interpreter. Try `--quit` instead. |
| **GIMP MCP servers** | **None from the GIMP project.** All community: maorcc/gimp-mcp (the most used); the `gimp-mcp` PyPI package 0.6.0 (Nov 2026, GIMP 3.2+, `uvx gimp-mcp setup`/`doctor`, about 52 tools, an allowlist of about 420 PDB procedures); tifyr/gimp3-mcp; Hackerobi/gimp-mcp-pro (67 tools); Diterex (tested on Windows with GIMP 3.2.4) ([PyPI](https://pypi.org/project/gimp-mcp/), [maorcc](https://www.plugable.io/mcp/maorcc/gimp-mcp), [tifyr](https://github.com/tifyr/gimp3-mcp), [Hackerobi](https://github.com/Hackerobi/gimp-mcp-pro), [Diterex](https://glama.ai/mcp/servers/Diterex/gimp-mcp)) | **Medium to low.** Most can run any Python inside GIMP (tifyr's `call_api`, Diterex's `live_run_python`). Diterex warns that anything on localhost can drive GIMP while the bridge runs. The PyPI package's allowlist is the most cautious design. Plug-ins must be reinstalled after each GIMP minor upgrade. **(U)** Which repo the PyPI `gimp-mcp` package comes from. Use these for hands-on touch-ups only, not the production pipeline. |
| **Krita MCP** | All community: SanSaSane (standard library only, `run_python`, reads the canvas back as PNG), nanayax3/badeesindi (FastMCP over HTTP on :5678), cyyprezz (bearer token, loopback only), kritapilot ([SanSaSane](https://github.com/SanSaSane/krita-mcp), [cyyprezz](https://github.com/cyyprezz/krita-codex-mcp), [badeesindi](https://github.com/badeesindi/krita-mcp)) | Medium to low. cyyprezz's token authentication is the safest design. |
| **Krita AI Diffusion** (Acly) | A local ComfyUI backend running Flux 2, SDXL and LoRAs. Flux reference images go through Redux; IP-Adapter is for SD and SDXL. Monthly releases ([GitHub](https://github.com/Acly/krita-ai-diffusion), [model DB](https://docs.interstice.cloud/models/)) | High (about 10k stars). Free if your GPU is good enough. It's the best local way to paint over and fix gouache images. |

### ImageMagick recipes (IM7, Windows cmd syntax)

These were put together from the docs and are **not yet run on your machine**. Test them first.

```bat
:: 1) Brand palette image from hex tokens (the "-remap" approach: https://github.com/ImageMagick/ImageMagick/discussions/6619)
magick xc:"#F3EBDD" xc:"#2F4A3A" xc:"#7A8F5B" xc:"#B5643C" xc:"#3B3A36" +append palette.png

:: 2) Flatten into gouache-like masses and snap to the palette without dithering (start from PNG, not JPEG)
magick in.png -kuwahara 3 -dither None -remap palette.png flat.png

:: 3) Edge wobble: displace with a blurred noise map (https://usage.imagemagick.org/mapping/#displace)
magick flat.png ( +clone +noise Random -blur 0x3 -colorspace Gray -auto-level ) -compose displace -set option:compose:args 3x3 -composite wobble.png

:: 4) Paper grain: multiply a greyscale paper scan, lifted to soften it. Do this LAST: it adds colours outside the palette.
magick wobble.png ( paper.jpg -colorspace Gray -resize "%[fx:u.w]x%[fx:u.h]!" -level 55%,100% ) -compose Multiply -composite final.png

:: 5) Export
magick final.png -quality 82 -define webp:method=6 final.webp
magick final.png -quality 50 final.avif     :: (U) needs the libheif delegate in the Windows build
```

Notes on these recipes:
- `-remap` turns dithering on by default. Use `-dither None` or `+dither`. Remapping in linear RGB (`-colorspace RGB` before, sRGB after) picks closer colours ([IM options](https://imagemagick.org/command-line-options/), [forum](http://www.imagemagick.org/discourse-server/viewtopic.php?t=34910)).
- Multiplying a greyscale paper scan is the standard paper-texture method ([Adobe community](https://community.adobe.com/t5/photoshop-ecosystem-discussions/best-practices-for-adding-paper-textures-to-images/td-p/13453232)).
- **(U)** Check the exact `( paper.jpg ... -resize ...)` syntax, which takes its size from the first image.

### libvips recipes

- `vips copy final.png "final.avif[Q=45,effort=6,bitdepth=8]"`. Files ending `.avif` default to AV1. Q defaults to 50, effort to 4, and bit depth defaults to **12**, so set 8 for compatibility ([heifsave](https://www.libvips.org/API/8.17/method.Image.heifsave.html), [discussion](https://github.com/libvips/libvips/discussions/4720)).
- WebP: `vips webpsave in.png out.webp --Q 82`. Q defaults to 75; `near_lossless` is available; `target_size` needs 8.17.4 or later ([webpsave](https://www.libvips.org/API/8.17/method.Image.webpsave.html)).
- Multiply blend: `vips composite2 base.png paper.png out.png multiply` **(U: written from memory)**.

### In the app (Expo)

- `expo-image` shows WebP and AVIF on iOS, Android and web, including animated AVIF on Android since 1.12.7 ([docs](https://docs.expo.dev/versions/latest/sdk/image/), [npm](https://www.npmjs.com/package/expo-image)).
- If animated WebP renders wrongly on iOS, set `useAppleWebpCodec={false}`.

### App icon and splash (Expo SDK 54+)

Source: [Expo docs](https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/).
- `icon.png`: **exactly 1024×1024**, no transparency, no rounded corners. The OS applies the mask.
- iOS: SDK 54+ accepts an Icon Composer `.icon` folder through `ios.icon`. The template's default `ios.icon` overrides `icon.png`, so remove or replace it.
- Android: `adaptiveIcon` with foreground, background and **monochrome** layers. Keep the artwork inside the centre ~66% (that figure is community advice).
- Splash: the `expo-splash-screen` plugin takes a **1024×1024 transparent PNG** (`splash-icon.png`) plus `backgroundColor` and `imageWidth` (about 200), with an optional `dark` variant. Expo Go does not show your splash; use a development build.
- Generate every variant from one master with ImageMagick:
  ```bat
  magick -size 1024x1024 xc:"#F3EBDD" ( hollis.png -resize 660x660 ) -gravity center -composite icon.png
  ```

---

## 2. AI image models for consistent gouache

| Model | Consistency features | Licence | How to reach it | Fit for Slowglass |
|---|---|---|---|---|
| **FLUX.2 [dev] + your own style or character LoRA** | Trained on 9–50 images; fal trainer costs $0.008 per step (about $8 for 1,000 steps). FLUX.2 also takes multiple references: up to 10 in the playground, 8 through the API ([fal](https://fal.ai/models/fal-ai/flux-2-trainer), [BFL](https://bfl.ai/blog/flux-2), [decoder](https://the-decoder.com/black-forest-labs-launches-flux-2-with-a-new-multi-reference-feature/)) | API outputs can be used commercially. Self-hosted dev weights need a paid BFL licence (about $999 a month) to deploy commercially; only klein-4B is Apache 2.0 ([invideo](https://invideo.io/blog/flux-ai-image-generator/)) **(U: check against BFL's licence page)** | API (BFL, fal, Replicate); locally through Krita AI Diffusion or ComfyUI | **Best way to lock the look.** Train one LoRA on your curated gouache plates. |
| **Nano Banana Pro** (`gemini-3-pro-image`) / **NB2** (`gemini-3.1-flash-image`) | Up to 14 reference images: Pro takes 6 object + 5 character; NB2 takes 10 object + 4 character + 3 style **(U: NB2 split is from a community MCP README)** ([Willison](https://simonwillison.net/2025/Nov/20/nano-banana-pro/), [gemini-image-mcp](https://github.com/JimothySnicket/gemini-image-mcp)) | Invisible **SynthID** watermark on everything. **(U)** Gemini API output ownership terms were not confirmed. | **Already reachable through Blender MCP `generate_image`** (Premium credits). Also community MCPs such as amit-y11 and Wimplunch (which adds cost caps and sandboxing). No official Google MCP found. Price: $0.134 per 1K–2K image, $0.24 at 4K, half price in batch | Strongest reference-image editing. Good for the style bible and scene plates. |
| **Recraft V4.1** | `create_style` from 1–5 reference images returns a `style_id`, tied to the model and base style you picked; about $0.04 ([Recraft MCP docs](https://www.recraft.ai/docs/mcp-reference/tools)) | **Paid plan: you own the output and can use it commercially, and this holds after you cancel. Free plan: Recraft owns it.** Using outputs to train AI is banned on every plan, so **you can't train your FLUX LoRA on Recraft images** ([Recraft](https://www.recraft.ai/docs/plans-and-billing/commercial-rights-and-ownership)) | **Official MCP** (recraft-ai/mcp-recraft-server) plus an API | Good for icons and vector drafts and a locked style. |
| **GPT-image-2 / 2.5 / 2.6** | Reference images always processed at high fidelity; leave `input_fidelity` out ([OpenAI](https://developers.openai.com/api/docs/guides/image-generation)). Up to 16 references **(U, third-party)**. Transparent backgrounds only on 2.5/2.6 **(U)** ([apiyi](https://docs.apiyi.com/en/api-capabilities/gpt-image-2/overview)) | **(U)** OpenAI terms are generally understood to assign outputs to the user; not checked here | API | Strong at following instructions and editing. |
| **Midjourney V7/V8** | `--sref` for style; `--oref` takes one image, weight `--ow` 1–1000, costs 2× GPU time, **runs on V7 only** ([prompt-architects](https://prompt-architects.com/blog/92-midjourney-character-consistency-cref-oref), [flowith](https://flowith.io/blog/midjourney-v7-consistent-characters-masterclass/)) | Paid plans allow commercial use; companies over $1M revenue need Pro or Mega; Stealth mode starts at Pro ($60/month) ([terms.law](https://terms.law/ai-output-rights/midjourney/)) | **No official API.** Automated access breaks the terms ([unifically](https://unifically.com/blogs/midjourney-api)). Not usable through MCP. | Very good looks, but manual use only. |
| **Ideogram 3.0 Character / 4.x** | 3.0 Character endpoint takes 1 character reference + up to 10 style references; 4.x takes up to 5 references and has Style Codes ([dev docs](https://developer.ideogram.ai/api-reference/images/generate/ideogram-3-character)) | Commercial use allowed; no indemnity ([Ideogram](https://ideogram.ai/features/ai-character-generator/)) | API, fal, Replicate | Best at typography; character mode is tuned for people. |
| **Higgsfield Soul ID** | Trained on **20–80 photos of one human face** ([help](https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-create-and-use-a-soul-id-character)) | Commercial use allowed ([Higgsfield](https://higgsfield.ai/soul-intro)) | API status unclear **(U)** | **Not suitable for a tortoise.** |
| **Adobe Firefly** | Style and structure references; Custom Models are in beta | IP indemnity for enterprise customers only; beta features and partner models excluded ([beri.net](https://www.beri.net/article/best-ai-image-generator-indemnity-firefly-vertex-imagen-openai-getty-shutterstock)) | Firefly Services needs an enterprise deal (about $1k/month, U) | Only worth it if you need indemnity. |

**Legal point to flag for the founder.** The US Copyright Office's Part 2 report (January 2025) says purely AI-generated images, prompts and picking one output are **not copyrightable**. Human selection, arrangement and meaningful edits can be protected ([copyright.gov PDF](https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf), [LoC](https://newsroom.loc.gov/news/copyright-office-releases-part-2-of-artificial-intelligence-report/s/f3959c36-d616-498d-b8f9-67641fd18bab)). So:
- Others may be free to copy the raw Hollis art.
- A Blender model that you build and rig yourself adds more human authorship.
- Protect the name "Hollis" and the "Slowglass" brand with trademarks.

---

## 3. Sound effects

### AI generation

**ElevenLabs.** `POST /v1/sound-generation` ([API ref](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)):
- `duration_seconds` from **0.5 to 30**, `loop`, `prompt_influence` (default 0.3), models `eleven_text_to_sound_v2` and `eleven_text_to_sound_v3`.
- v2 is said to retire on 2027-03-01 **(U)**. Use v3.
- **Official MCP** (`mcp/elevenlabs`, tool `text_to_sound_effects`) ([Docker](https://hub.docker.com/mcp/server/elevenlabs/overview)). Older builds capped length at 5 seconds **(U)**.
- **Paid plans (Starter, $6, and up) allow royalty-free commercial use with no attribution. The free plan is personal use only.** You may not use outputs to build a competing product ([8frame](https://www.8frame.co/blog/best-ai-sound-effects-generator-2026), [stork](https://www.stork.ai/blog/elevenlabs-sound-effects-2026)).
- Pricing sources disagree (per minute vs per generation) **(U)**.

**Stable Audio.** 2.5 is available through the API, fal and Replicate. Stability says it was trained on licensed data and is "commercially safe" ([Stability](https://stability.ai/news-updates/stability-ai-introduces-stable-audio-25-the-first-audio-model-built-for-enterprise-sound-production-at-scale)). **Stable Audio 3.0 Small SFX** has open weights under the Community License: free for commercial use under $1M annual revenue ([soundgen](https://soundgen.ai/ai-music-models)) **(U)**. That means you could run it locally for free.

### CC0 and royalty-free fallbacks

- **Kenney Interface Sounds**: 100 files, CC0 ([kenney.nl](https://kenney.nl/assets/interface-sounds)). Also Kenney UI Audio and Impact Sounds.
- **Freesound CC0 page turns**, licences confirmed on their pages:
  - Noizemaker #23190 ([link](https://freesound.org/people/Noizemaker/sounds/23190/))
  - davidbain #136778 ([link](https://freesound.org/people/davidbain/sounds/136778/))
  - bbrocer #382651 ([link](https://freesound.org/people/bbrocer/sounds/382651/))
  - Kodack #256475 ([link](https://freesound.org/people/Kodack/sounds/256475/))
  - keweldog paper rustle #181774 ([link](https://freesound.org/people/keweldog/sounds/181774/))
  - Filter Freesound searches by licence = CC0. Licences vary from file to file.
- **Sonniss GDC bundles**: royalty-free, commercial use, no attribution, licence v2.0. **Not CC0.** ([license](https://sonniss.com/gdc-bundle-license/), [archive](https://sonniss.com/gameaudiogdc/))
- Not allowed: BBC Sound Effects (non-commercial only).
- Honest note: the most premium-sounding glass, terracotta and pen sounds would come from 10 minutes of phone recording in a quiet room. If you'd rather not record, generate variations and choose by ear.

### Best practices for short UI sounds

- **Length:** about 80–300 ms. A sound should end no later than 0.3 s after its animation. Trim leading silence, because the first 10–30 ms set the impression. The more often a sound plays, the quieter and shorter it should be ([Toptal](https://www.toptal.com/designers/ux/ux-sounds-guide), [Soundi](https://soundi.si/en/guide/sfx-design-tips.html)).
- **Loudness:** recommended targets range from −23 to −14 LUFS ([SFX Engine](https://sfxengine.com/blog/sound-effects-for-phones), [Envato](https://elements.envato.com/learn/ui-sound-design-ai)). Integrated LUFS isn't meaningful for clips under about 400 ms, so match by peak or short-term level instead.
  - Suggested targets: taps about −20 LUFS short-term with a −6 dBFS peak; rain loop about −24.
  - Use mono at 44.1 or 48 kHz. Phone speakers roll off low frequencies, so keep the energy around 1–4 kHz.
- **ffmpeg** (written from memory, test it):
  ```bash
  ffmpeg -i in.wav -af "silenceremove=start_periods=1:start_threshold=-50dB,afade=t=out:st=0.22:d=0.08,volume=…" -ac 1 -ar 48000 -c:a pcm_s16le out.wav
  ```
  Use `loudnorm` only on loops longer than 3 s.
- **Formats:**
  - Ship **16-bit mono WAV for clips under 1 s** (about 30 KB each, no decode delay, no MP3 lead-in padding).
  - Use **AAC (.m4a)** for longer loops.
  - **Avoid .ogg on iOS**: AVFoundation doesn't decode Vorbis **(U: from memory, but well established)**.
  - iOS notification sounds must be .caf/.wav/.aiff and under 30 s **(U)**.
- **Playback in React Native:**
  - `expo-audio`: use `mixWithOthers`, create players ahead of time, and reuse them with `seekTo(0)` then `play()`. Issue #42900 reports latency from missing preload; newer docs mention `preload()` **(U: whether it's fixed)** ([docs](https://docs.expo.dev/versions/latest/sdk/audio/), [issue](https://github.com/expo/expo/issues/42900)).
  - For sounds tied to animation, **Rive audio events** play embedded MP3, WAV or FLAC in `@rive-app/react-native` with no extra code. Embedding makes the .riv file bigger; referenced assets need loading code ([Rive RN audio](https://rive.app/docs/runtimes/react-native/playing-audio), [audio events](https://rive.app/docs/editor/events/audio-events)).

### Still unverified

- Gemini API output ownership terms.
- OpenAI image limits (16 references, transparency on 2.5/2.6).
- FLUX dev commercial-output licence wording.
- Midjourney figures, which come only from third-party sites.
- Stable Audio hosted-plan licence tiers.
- Exact winget ID for libvips.
- Whether the Windows ImageMagick build includes AVIF support.
- GIMP 3 batch quit syntax.
