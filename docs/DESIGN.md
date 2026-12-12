# Cutroom design notes

This file records what we learned from studying professional editors and short-form editing trends, and the rules that keep Cutroom's own look. Read it before changing the editor's layout, its tools or its effects.

Cutroom follows the industry's working conventions: panel layout, tool shortcuts and what scopes show. It never copies another product's branding, icons, colours, names or trade dress. Every icon is our own SVG, the accent is Cutroom teal, and feature names describe what the feature does.

---

## 1. What the professional editors do (researched December 2026)

### Adobe Premiere Pro (25.x)

- **Workspaces.** Named layouts (Editing, Color, Effects, Audio, Graphics and others) rearrange the same panels for one job each. Users switch between them from a bar or menu and can reset each one.
- **Panels.**
  - Project/bins, Source monitor (raw clip) and Program monitor (the edit).
  - Timeline, Effects (searchable browser) and Effect Controls (per-clip keyframes).
  - Lumetri Color with Lumetri Scopes.
  - **Properties** (added in 25.0): a context-aware panel showing only the controls that make sense for what is selected, including several clips at once. It replaced Essential Graphics for everyday edits.
- **Appearance.** Two dark modes, a light mode and a high-contrast option. Newer releases have cleaner menus and larger, clearer controls.
- **Tools and keys.**
  - **V** selection, **A** track select forward, **B** ripple edit, **N** rolling edit.
  - **R** rate stretch, **C** razor, **Y** slip, **U** slide, **P** pen, **H** hand, **T** type.
  - **J / K / L** shuttle; **I / O** in/out; **Q / W** ripple trim the start/end to the playhead.
  - Source patching and track targeting choose which tracks an edit lands on, and sync lock keeps tracks aligned during ripple edits.
- **Speed.** Time Remapping draws a speed curve on the clip with smooth ramps between speeds. Rate stretch drags a clip's edge to change speed.

### DaVinci Resolve 20

- **Pages.** A bar along the bottom switches the whole screen between Media, Cut, Edit, Fusion, Color, Fairlight and Deliver. Each page is a workspace built for one stage of the job.
- **Cut page** (for fast turnarounds):
  - A single viewer that can show the whole source tape.
  - A dual timeline: an overview strip above a zoomed working timeline.
  - Smart Indicator edits that need no in/out points.
  - The **Boring Detector**, which highlights shots that run too long and jump cuts that are too short.
- **Edit page.** A classic track timeline with an Inspector (redesigned in 17) and a source track selector (20.2).
- **Color page.** Node-based grading with permanent **video scopes**: waveform, RGB parade, vectorscope and histogram.
- **Keys and speed.**
  - **B** is the blade in Resolve.
  - Retime curves and speed ramps sit on a per-clip retime bar.

### CapCut desktop (the short-form reference)

- **Layout.** An asset hub top-left with tabs (Media, Audio, Text, Stickers, Effects, Transitions, Captions, Filters, Adjustments). The player is in the middle, details on the right and the timeline at the bottom. Cutroom's base layout matches this; it is the layout most new editors already know.
- **Speed.** Curve speed presets (Montage, Hero, Bullet, Jump cut, Flash in/out) are the core of "velocity" edits.
- **Templates.** Many trends are templates: a beat-synced cut list with effects pre-placed on the beats.

### TikTok / Reels / Shorts edit language (2025–2026 trends)

- **Velocity edit.** The clip races into a moment and drops into slow motion on the hit, then speeds out. It is built from a speed ramp, usually smoothed with motion blur.
- **On-beat hits.** On each beat: a white flash frame, a zoom punch-in, a short camera shake, an RGB split or a glow pulse.
- **Echo / trails.** Ghost copies of the last frames trail behind fast motion (sports, dance, anime/AMV edits).
- **Look.** High contrast, crushed blacks, teal-orange or desaturated grade, plus grain or VHS texture for retro edits.
- **Transitions.** Whip pans, zoom punch, spin blur, shake, flash and glitch. Keep them short: 4–8 frames.
- **Safe zones.** The app's own buttons and captions cover the right edge and the bottom of a 9:16 frame. Keep text and faces out of those areas.
- **Pace.** The first 1–3 seconds must hook the viewer. Shots longer than about 4 s feel slow in short-form.

---

## 2. Cutroom's design rules

1. **One screen, three jobs.** The library (left), player (centre) and inspector (right) sit above the timeline. Workspaces reshape this screen; they never open a different app.
2. **Workspaces are presets, not prisons.** Each workspace (Edit, Effects, Color, Audio, Captions) only changes:
   - which library tab and inspector section are open;
   - the timeline height;
   - whether the scopes are shown.

   Everything stays reachable from every workspace. The last workspace is remembered.
3. **Industry keys where we can.**
   - V select, B blade, A track select forward, Y slip, U slide, H hand.
   - J/K/L, I/O, Q/W, S split, M marker and N snapping.
   - Where Cutroom already used a key differently before 1.23, the old binding stays. R was already "record voiceover", so R still records and rate stretch is **Shift+R**. P is the pace check.
   - Workspaces are Alt+1…5 (Edit, Effects, Color, Audio, Captions).
4. **Our own look.**
   - Teal accent (`--accent`) on near-black panels, 10 px radius, Segoe UI Variable on Windows, mono timecode.
   - Icons are Cutroom's line icons (`app/js/util.js` icon set).
   - Never use another product's logo, colour scheme, page names or panel art.
5. **Nothing animates while idle.** Looping CSS animations and canvas redraws stop when nobody is looking. The Windows smoke test enforces this ("nothing keeps animating while Cutroom sits idle"). Scopes and previews redraw only while visible, and only when the frame changes.
6. **Every edit is one undo step**, named for what it did (`C.act(label, fn)`).
7. **Effects work the same in preview and export.** Anything that changes time (speed ramps, echo) must be handled in `C.srcTime`, the engine's playback and `E.exportSession`. Export is the source of truth.

---

## 3. Sources

- Premiere Pro 25 — what's new: https://helpx.adobe.com/vn_vi/premiere-pro/using/whats-new/2025.html
- Premiere Pro review (25.x UI): https://www.creativebloq.com/reviews/adobe-premiere-pro-review
- Properties panel: https://helpx.adobe.com/premiere-pro/using/about-properties-panel.html
- Properties panel beta announcement: https://community.adobe.com/announcements-732/now-in-beta-properties-panel-for-premiere-pro-313857
- Source patching and track targeting: https://helpx.adobe.com/fi/premiere-pro/using/source-patching-track-targetting.html
- Premiere keyboard shortcuts: https://www.apress.com/kr/blog/all-blog-posts/20-vital-keyboard-shortcuts-for-adobe-premiere-pro-editing/15208074
- DaVinci Resolve 20 new features: https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_20_New_Features_Guide.pdf
- DaVinci Resolve 20.2 new features: https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_20.2_New_Features_Guide.pdf
- Resolve Cut page: https://www.tourboxtech.com/en/news/cut-page-davinci-resolve.html
- Resolve Boring Detector: https://www.premiumbeat.com/blog/davinci-resolves-boring-detector/
- CapCut on PC: https://www.capcut.com/resource/how-to-use-capcut-on-pc
- CapCut TikTok templates: https://www.capcut.com/help/templates-for-tiktok
- CapCut trending videos: https://www.capcut.com/resource/capcut-trending-videos
- CapCut creative trends 2025: https://www.capcut.com/newsroom/revealing-the-creative-trends-on-capcut-in-2025
- Velocity edits: https://filmora.wondershare.com/video-effect/tip-to-create-video-with-velocity-edit.html
- Velocity edit effect: https://morphic.com/resources/vfx/velocity-edit-effect
- Camera shake transition: https://help.maxon.net/rg/en-us/Content/html/Transitions_camera-shake-transition.html
