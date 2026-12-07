# Making the videos without finished art (free tools, honestly)

## 1. The honest position

Hollis's real art doesn't exist yet. The Blender gouache shader and the Skia rig are still being built (W1). So for this test:

- **We use no AI-generated images or video.** None.
- **We don't show anything as "the app" or "the final Hollis".** There is no app screen to show yet, and we don't fake one.
- **What we do show:** real footage of ordinary life, typography in the brand fonts, and a hand-made paper sketch of a tortoise that is clearly labeled as a placeholder.
- **Work-in-progress renders** from the Blender pipeline stay out of the 15 test videos. Keeping them out keeps the hooks comparable, and some base meshes may come from AI 3D generation (PLAN asset pipeline). If you share one elsewhere (for example in the r/SideProject post), label it "work in progress, not final art". If any part of it was AI-generated, say that too.

This is also on-brand. The 02 anti-slop rules ban AI gradients, glowing orbs, sparkles, confetti and mascot bounce, and a pencil sketch on real paper is closer to Hollis than any of those.

## 2. The five formats

Every hook uses the same mix: 2 × POV real life, 1 × Letter, 1 × Paper Hollis, 1 × Glasshouse stand-in.

### F1 · POV real life
Your hands doing the everyday thing: chopping, laying out a shirt, folding a napkin. Hollis never appears. His lines arrive as text, as if a letter came in.
- Film at 1080×1920 (9:16), 30 fps, in natural light, with the phone propped on a stack of books.
- No faces needed. If anyone else appears, get their OK.
- No screens with real content: no TV picture, no app UI, no other brands' logos in focus.

### F2 · Letter
Hollis's words, typeset like correspondence. This is the closest thing to the real app's chat, which is laid out as prose and postcards, not bubbles.
- Make a page in Google Docs, Google Slides, LibreOffice or Canva's free tier. Avoid Canva's AI image features and stock illustrations.
  - Background: chalk paper `#F4EFE4`.
  - Text: ink `#1F2A24`.
  - Hollis's lines: **Newsreader** or **Instrument Serif**.
  - User lines and labels: **Instrument Sans**.
  - All three are free from Google Fonts under the SIL Open Font License.
- Margins as wide as a book page. One line per beat. Small caps for labels ("WHAT I NOTED THIS WEEK").
- Show it one of three ways:
  - (a) Put the page full-screen on a laptop and film it at an angle, with your hand and a mug in frame.
  - (b) Print it if you already have a printer.
  - (c) Copy it out by hand in pen. Handwriting suits Hollis.
- Reveal lines one at a time with plain fades in the editor (300–600 ms). No typewriter bounce, no sparkle effects.

### F3 · Paper Hollis
A hand-made tortoise cut-out, used as a stand-in puppet.
- Draw a tortoise in side view on thin card, about 10 cm long, with pencil plus whatever paint or coloured pencils you already own. Aim for a believable animal (heavy shell, wrinkled neck, a heavy-lidded deadpan eye), not a cartoon: no blush, no smile, no big eyes.
- Make **three versions** of the head and neck: tucked in, neutral, and stretched out. Swapping them is the whole "animation". Two to three stop-motion frames per move is enough; slow is the point.
- Put a small label in the corner of the first frame he appears in: **"placeholder sketch · final art in progress"**.
- Shoot on a windowsill, a desk or a kitchen counter. Use a free stop-motion app's basic tier, or film stills and cut them together in the editor.

### F4 · Glasshouse stand-in
Atmosphere instead of a character: real houseplants, a lamp, a window, condensation on glass (pour hot water into a jar), a calendar, a mug.
- A public conservatory or botanical glasshouse is ideal if one near you is free to enter and allows filming. Check its photography rules, and keep strangers out of frame.
- Light it with one warm lamp. Shoot at dusk or night for the "Lamplight" feel.

### F5 · Work in progress (not used in the 15 test videos)
Screen recordings of the real pipeline: the Blender scene, a shader test. Only for build-in-public posts, and only with the label described in §1.

## 3. Sound and voice

- **Room sound, recorded by you:** a kettle, rain on a window, a pen scratching, a page turning, a pot set on wood. These match the app's foley plan and carry no copyright.
- **No music** unless you made it. Don't use trending sounds: they're copyrighted, often unavailable to business accounts, and they make hooks harder to compare.
- **Hollis's voice: pick one approach and use it for all 15 videos.**
  1. **Text-only (safe default).** On-screen text carries his lines, with room sound underneath.
  2. **Your own voice, or a friend's.** Low, flat, unhurried, slightly slower than natural. Record in a wardrobe or under a duvet to kill echo. Clean up with Audacity (free): noise reduction, then normalise loudness. If it's a friend, get their written OK to use the recording.
  3. **Text-to-speech.** This is AI-generated audio. If you use it:
     - switch on TikTok's AI-generated content label and Instagram's AI label;
     - write "Voice: text-to-speech" in the caption;
     - don't use any voice that imitates a real person.
     It also won't be Hollis's real voice (voice Visits are v1.1), so you'd be testing the wrong thing. Not recommended.
- **Captions:** turn on the platform's auto-captions for accessibility, then fix any errors. Speech-to-text captions don't need an AI content label.

## 4. Free tools

| Job | Free tool | Notes |
|---|---|---|
| Filming | Your phone's camera | 9:16, 1080×1920, 30 fps. Lock exposure and focus (long-press on most phones). |
| Editing (desktop) | **DaVinci Resolve** (free version), **Kdenlive** (open source), **Clipchamp** (comes with Windows 11; check the export settings on the free tier) | Any of these will do. Resolve is the most capable. Clipchamp is the quickest to start. |
| Editing (phone) | TikTok's or Instagram's in-app editor, Instagram's Edits app, or CapCut | Avoid AI effects, AI avatars, stock "AI art" and auto-generated backgrounds in all of them. |
| Letter pages | Google Docs or Slides, LibreOffice, Canva free | Fonts from Google Fonts: Newsreader, Instrument Serif, Instrument Sans (OFL). |
| Sketch clean-up | **Krita** (free) or GIMP | Only for brightening a photo of the paper sketch. Don't redraw digitally to fake "final art". |
| Audio | **Audacity** (free) | Noise reduction, normalise. |
| Waitlist | Google Forms or Tally (free tier) | See README §1. |
| Scoring | Google Sheets | Import `scoring-sheet.csv`. |

**Style checks before export:**
- No emoji anywhere.
- No exclamation marks.
- No purple or gradient backgrounds, glow, sparkles, confetti or bouncing text.
- Keep text out of the bottom 20% and the right-hand edge, where the app's buttons sit.
- Text on screen for at least 2.5 s per line, so people can read it.
- End card and code card on every video.

## 5. If the floor fails (README §5, rule 1)

If no hook reaches the floor, change the **format**, not the hooks, and rerun with the same scripts. In this order:
1. **Faster opening.** Put the first Hollis line in the first 2 seconds, before the setup.
2. **Letter-only.** All 15 videos as F2 Letters. The writing is the product; test it on its own.
3. **Founder to camera, 10 s intro.** "I'm building an app where an old tortoise keeps notes on your week. Here's what he says when…", then the script. People often follow a maker before a character.

Tell the orchestrator which format you switched to, so the results write-up says so.
