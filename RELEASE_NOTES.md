## Download
Click **Cutroom-Setup-1.24.0.exe** under *Assets* below, then run it. It updates your existing install, or click **Update** in Cutroom.
If Windows SmartScreen says "Windows protected your PC", click **More info → Run anyway**.
**Collaborating?** 1.24 works with friends on 1.23 or 1.22. Themes are your own and never change anyone else's screen. Friends on 1.22 play speed-ramped clips at one steady speed until they update.

## What's new in 1.24

- **🩶 A new grey look, Graphite:** Cutroom's main theme is now made of neutral greys, the look most professional editors use, so your colours aren't thrown off by a tinted interface.
  - **Flat and calm:** panels sit flat on a slightly darker frame with no glow or shadow, corners are a little tighter, and the teal accent only marks what's active. The picture sits on plain dark grey.
  - **Easy to read:** grey doesn't mean faint. Text, labels and dividers keep strong contrast, so small labels and the lines between panels stay easy to see.
  - **Three brightness levels:** **Graphite** (the new default), **Charcoal** (darker) and **Silver** (light grey). Find them in **Appearance → Themes** (the ✨ button at the top, or **Help → Appearance & themes…**).
  - Timeline clips use calmer **Studio** colours, and the home screen has a quiet grey backdrop. You can still switch to the animated one in **Customise**.
  - **Upgrading?** If you were on the old default, Cutroom switches you to Graphite once and tells you. The old blue-black colours are still there as **Classic dark**. If you picked any other theme, it stays exactly as you set it.
- **⌨️ Menus work from the keyboard:** in right-click menus, **↑ / ↓** move, **Enter** picks and **Esc** closes. A menu also closes by itself when a window such as Export opens, instead of staying on top of it.
- **🧹 Small fixes:** the Video editor card on the home screen shows the right number of transitions (66), the empty Animate screen follows your accent colour instead of always glowing purple, and Cutroom opens in grey straight away instead of flashing blue first.

## What's new in 1.23

- **⚡ Speed ramps:** make a clip race, slow right down for the big moment, then race off again, like the velocity edits on TikTok and Reels.
  - Select a video clip, open the **Speed** tab and pick a ramp: **Velocity, Slow hit, Launch, Double hit, Time stop, Rush in, Rush out, Speed up** or **Slow down**.
  - **Bend it yourself** in the curve editor: drag the dots up for faster and down for slower (they snap to ¼×, ½×, 1×, 2× and 4×; hold Shift for any speed), double-click to add a dot and right-click to remove one.
  - A ramp never throws away footage: the clip gets shorter or longer to fit, and the clips after it move along with it. The sound is ramped too.
  - Ramped clips show a speed line on the timeline. Splitting, trimming, slip and combine all keep the right frames, and the export matches the preview frame for frame.
- **🥁 Beat & velocity effects:** a new effects group for short-form edits.
  - **Echo trail** leaves fading copies behind anything that moves, as a blend, glow or rainbow trail. Switch on **Only when fast** to trail just the fast parts of a ramp.
  - **Beat punch** zooms, shakes and tilts on every beat. **Beat hit** flashes, splits the colours, zoom-blurs, glows, inverts or goes black and white on every beat.
  - They follow your **beat markers** (from **Detect beats**), any markers you place yourself, or a tempo you type in.
  - **Speed smear** streaks the picture sideways, up and down, or as a zoom while a ramp is going fast.
  - 3 new transitions in a new **Edit hits** group: **Impact** (flash + shake), **Speed smear** and **Zoom blur**.
- **🎬 Edit styles in one click:** **Velocity edit, Phonk edit, Hype highlight, Anime edit** and **Soft glow vlog**.
  - Open them from the **Effects** panel (or Ctrl+K and type "edit style"). Pick a style and Cutroom finds the beats in your music, ramps your clips, adds transitions on the cuts and puts the look on a top track that you can tweak or delete.
  - Tick off the parts you don't want: beats, ramps, transitions or the look. The looks are also under **Preset looks** in the Effects panel, so you can use one on its own.
  - The whole style is **one undo step**.
- **🖥️ Workspaces and pro editing tools:** the layout ideas that the big editors use, in Cutroom's own style.
  - **Workspaces** at the top: **Edit, Effects, Color, Audio** and **Captions** (Alt+1 to Alt+5). Each one opens the right panels and remembers its own timeline height. Right-click one to reset it. Nothing is ever hidden away: every tool still works in every workspace.
  - **Slip tool (Y):** drag a clip to use earlier or later footage without moving it.
  - **Slide tool (U):** drag a clip between its neighbours. The clip before gets longer and the clip after gets shorter, so nothing else moves.
  - **Rate stretch (Shift+R):** drag a clip's edge to make it fit a gap; the speed changes so the same footage fills the new length. **R** still records a voiceover.
  - **Track select forward (A):** click to grab a clip and everything after it on the track (hold Shift for every track), then drag to make room.
  - The **keyboard shortcuts list (?)** has a new Pro tools group.
- **📊 Video scopes:** turn on scopes from the player (or use the **Color** workspace) for a **Waveform**, **RGB parade**, **Vectorscope** (with colour targets and a skin-tone line) or **Histogram**. They only redraw when the picture changes, so they don't slow playback down.
- **📱 Safe zones and pace check:**
  - **Safe zones** (button above the player) show the action and title safe areas. On vertical video they shade where phone apps put their top bar, side buttons and caption, so your text doesn't end up underneath them.
  - **Pace check (P)** marks shots that drag on (over 3.5 s on vertical video, 6 s on landscape) and cuts so quick they look like mistakes. It also tells you your average shot length and how soon your first cut comes.
- **🤖 Claude can make edits like these too:** the Claude connector can now add or remove speed ramps and apply edit styles ("give this a phonk edit"). Each one is still a single undo step. Claude now knows 27 tools.

## What's new in 1.22

- **🤖 Let Claude help you edit:** Cutroom now has a built-in connector, so Claude (Claude Desktop or Claude Code) can work on your project with you. It's **off until you switch it on**.
  - Click the **Claude** button (the sparkles at the top) or **Help → Claude**, and flip the switch. **Add to Claude Desktop** sets it up in one click, then restart Claude Desktop. For Claude Code there's a ready-made command to copy.
  - **You choose how much Claude can do:** **Look only** (it can see your project but change nothing), **Ask me first** (a card pops up for each change, with Allow and Decline) or **Can edit**.
  - Claude can **see your video** frame by frame, **read what's said** in your clips, find pauses, cut out stretches, split, trim and move clips, add text, animations, keyframes with curves, transitions, filters, effects and markers, and save. It knows 26 tools in all.
  - **Every change Claude makes is one undo step** named "Claude: …", so **Ctrl+Z** takes it back. Clips Claude has just changed glow orange so you can spot them.
  - If Cutroom isn't open when Claude needs it, Claude opens it for you. If the connector is switched off, Cutroom asks once whether to allow it.
  - **Safe by design:** it only listens on your own PC (nothing from the network or from websites can reach it), it needs a secret key that changes every time Cutroom starts, and Claude can't delete or move files on your computer: it can only import files into your project and save the project you have open. Exporting is always up to you. The Claude window shows a list of everything Claude has done.
- **🔔 New version alerts:**
  - When a new version is out, a **banner** under the top bar shows its highlights, with **What's new** and **Update now** buttons.
  - A **Windows notification** tells you about it, once per version, if Cutroom isn't the window you're using. Click it to open the update window. You can switch these off in **Help → Check for updates…**.
  - Cutroom's **taskbar icon gets a small badge** and flashes so you notice it.
  - The new **🔔 bell** at the top keeps a list of updates, finished downloads and "Coming soon" versions, with a button for each one.
  - When the next version passes its Windows tests, you hear about it too.
- **🔗 Steadier internet sessions:** if the internet meeting points lose the very first messages when someone joins, Cutroom now notices and asks for them again instead of quietly skipping them. A lost message is also noticed sooner. Still works with friends on 1.21 and 1.20.
- **🎨 A cleaner look, made for Windows:**
  - A **status bar** along the bottom shows save state, canvas size and frame rate, project length, clip count, Claude, live collaboration, updates and your version. Click any part of it to jump to that setting.
  - **Use your Windows accent colour:** pick the Windows swatch in **Appearance → Colours**, and Cutroom follows it when you change it in Windows.
  - The top bar fits smaller windows and laptop screens. Labels tuck away into icons (hover for a tip) instead of squashing the project name.
  - The **Project Overview** in the inspector now updates straight away when you add media or clips.
- **⚡ Lighter on your PC:** Cutroom no longer keeps the processor busy while you look at a selected text clip. The text animation previews now play when you point at them, like the effect and transition cards. That leaves more power for playback, exports and captions, and is easier on laptop batteries.

## What's new in 1.21

- **🎢 Keyframe curves you can bend:** every keyframe has a curve that decides *how* it moves to the next one.
  - **33 curves** in 5 groups: Basic, Smooth, Slow down, Speed up and Playful (back, bounce, elastic, spring and wiggle). There are also **12 ready-made styles**, such as Snappy, Swift, Whip, Soft overshoot, Pull & pop and Cinematic.
  - **Curve editor:** drag the two handles to shape your own curve, watch a ball run along it, or type exact numbers. **Save it to My curves** to use it again. Use it on one keyframe, a whole property or the whole clip, and **Play this part** to see it on your video before you apply it.
  - **Right-click any keyframe** (on the timeline or in the inspector) for quick curves, or double-click it to open the editor. The shape and colour of each keyframe show its curve at a glance.
  - In the **Keyframes graph**, drag the white handles to bend a curve right there.
  - New tools: **One curve for all**, **Play backwards** (mirrors the whole animation), **Copy keyframes** and **Paste at playhead**, and **Delete keyframes here**.
  - Volume keyframes follow their curves too, in the preview and in the export.
- **✨ Animation presets you can edit:**
  - **53 presets** in In, Out, Full clip, Loop and Audio. New ones include Rise & fade, Whip in, Spring up, Elastic pop, Tilt in, Whip out, Blur out, Ken Burns drift, Slow push in, Beat punch, Bob, Camera shake, Flash and Dip & recover.
  - Hover over a preset to see it move. **Length** and **Strength** sliders change any preset before you add it.
  - **Customize a copy** of any preset, or make a **New preset** from scratch. The preset editor has a live preview, a lane for each property with keys you drag, any property you want to animate, a curve for every key, and where it goes: start, end, the whole clip, a loop or the playhead.
  - **Save this clip's animation as a preset**, then find it under **My presets**.
  - **Export and import** presets to share them with friends. Double-click a `.cutkf` file to add its presets to Cutroom.
- **⬆️ Updates built in:**
  - Cutroom checks GitHub when it starts (only the version number is fetched; nothing about you is sent). When a new version is out, an **Update** button appears at the top. One click downloads it, checks that the file hasn't been tampered with, saves your project and restarts into the new version. You can also use **Help → Check for updates…**.
  - **Coming soon:** as soon as the next version passes its Windows tests, it shows up at the top of the GitHub Releases page as **"Coming soon: Cutroom X"** with its list of changes. Cutroom's home screen shows it too.
  - After an update, a **What's new** window shows what changed.
- **🪟 A better Windows install:**
  - Setup has a new welcome page and finish page with Cutroom artwork. Updates skip the welcome page.
  - **Join links** (`cutroom://`) work straight after installing, and are removed cleanly when you uninstall.
  - Double-click **`.cutanim`**, **`.cuttheme`** and **`.cutkf`** files to open them in Cutroom.
  - Before every release, the automatic Windows tests now install Cutroom, start it, update it over the top and uninstall it.
- **👥 Collaboration you can rely on:**
  - **✓ In sync** badge for guests, so you can see that your copy matches the host's. The session window also says how you're connected: on your Wi-Fi, a direct internet link, or through the relay.
  - **The relay no longer loses updates.** If a message goes missing on the way, Cutroom asks for it again. Tests drop a quarter of all messages and everything still arrives, in order.
  - If an edit ever goes missing, Cutroom notices and fixes it by itself. This includes removed files, and your own edits that never reached the host.
  - A file that was cut short on the way is downloaded again instead of being used broken.
  - One slow guest no longer holds up files for everyone else.
  - Works with friends who still have 1.20.
- **Also:** a video and its linked sound now count as one clip in the inspector, so the **Keyframes** tab is right there. A **+ sound** chip lets you edit just the sound.

## What's new in 1.20

- **📱 Make a Short:** turn a landscape recording (gameplay + facecam, a stream, a podcast) into a 9:16 Short in seconds. Open it from the **Smart** panel, right-click a clip, the **Clip** menu or **Ctrl+K**.
  - **6 layouts:** Camera on top, Half & half, Camera at bottom, Camera in a corner, Just crop to vertical, and Fit + blurred background.
  - **Drag boxes on a real frame of your video:** a teal **Camera** box and an orange **Gameplay** box. Drag a corner to resize, or snap the camera box to a corner. A slider picks which frame you see.
  - **Live 9:16 preview** shows exactly how the Short will look.
  - **Apply to all clips from this video** and **switch the project to 9:16**, all in one undo step. Your boxes are remembered for next time.
- **✍️ Much better text:**
  - **Text animation gallery** with live previews. Click one to apply it and watch it play.
    - 14 smooth motions: Smooth rise, Line reveal, Word by word, Word reveal, Letter cascade, Word pop, Cinematic blur, Tracking in, Grow, Slide in, Stretch up, Bounce drop, Typewriter and Decode.
    - **Masked slide-ups:** text rises from behind an invisible line, like in movie titles.
    - **Animate by letter, word or line**, and pick the **feel**: Smooth, Soft, Snappy, Bouncy, Elastic or Linear. New ins and outs too: slide up and down, mask reveal, from left or right, blur, grow, tracking and stretch, plus a gentle **float** loop.
    - **Animate out too** plays a matching exit.
  - **Highlight words:** select words and click **Highlight words** (or type `*like this*`). They get a highlight colour or a box behind them.
  - **Font picker** with search, about 110 fonts (only the ones on your computer are shown), recently used fonts, and any font name you type.
  - **Weight** (Light to Black), **case** (ALL CAPS, lower case, Title Case), **wrap width** so long lines break by themselves, **shadow blur, distance and angle**, and **background padding and roundness**.
  - **5 new styles:** Smooth rise, Line reveal, Shorts pop, Highlight box and Cinematic.
  - Clip slide-in and slide-out animations are smoother, and blurred text draws much faster.
- **🛠️ Fix & enhance** (Smart panel, right-click a clip, or **Ctrl+K**). These tools use the FFmpeg built into Cutroom and work on just the part of the clip you use. Your original file is never changed.
  - **Stabilize shaky video** (gentle, normal or strong).
  - **Smooth slow motion**, 2× or 4×, with new in-between frames. It shows roughly how long it will take, and clips after it move along.
  - **Reverse**, sound included.
  - **Clean up grainy video**, **Fix flicker** (timelapses and screen recordings) and **Fix interlace lines** (old camcorder and TV recordings).
  - **Remove a logo or watermark:** draw a box over it on a frame of your video.
  - **Remove black bars:** finds letterbox and pillarbox bars and crops them off so the picture fills the frame.
  - **Studio voice** and **Remove hum** for speech, instantly and undoable. They're also in **Audio → Voice effect**.
  - **Find the best frame** for a thumbnail, and **Save as GIF**.
  - Choose **Replace the clip** or **New layer above**. A progress bar and **Cancel** are always there. Close the window and it keeps working in the background.
- **👥 Collaboration, rebuilt to be rock solid:**
  - **Two people can edit the same clip at the same time.** One moves it while the other changes its opacity, and both changes stay.
  - **Dragging and sliders never jump back** while you're in a session.
  - **Undo only takes back your own changes.** It never removes something a friend did since, or a layer someone put clips on.
  - **Nothing is lost when the connection drops.** Changes you make while reconnecting are sent once you're back.
  - **Internet sessions now reconnect by themselves** after a Wi-Fi blip, instead of saying the host ended the session.
  - **Joining keeps your own project safe:** if it has unsaved changes, a copy is saved to **Your previous files** on the home screen before the host's project opens.
  - **Media is more reliable:**
    - A file a friend is still sending shows *Waiting for the file…* and appears by itself, instead of a "Download failed" error.
    - Failed uploads retry by themselves, and interrupted downloads resume where they stopped.
    - Re-linked files are shared again.
    - A **↑ %** chip next to **LIVE** shows files you're still sending.
  - **People list:** no more duplicate names after someone reconnects, and someone whose Wi-Fi died disappears from the list within about 15 seconds.
  - **End session** no longer hangs.
  - If two computers have **different Cutroom versions**, you now get a clear message telling you to update both, instead of edits going wrong.
  - Voice effects on a friend's computer wait for the file to arrive instead of failing.

## What's new in 1.19

- **🎨 New Appearance studio:** click the **✨** button at the top (or **Help → Appearance & themes…**). It has four tabs.
  - **Themes:**
    - **19 themes.** Dark: Dark, Midnight, Neon, Synthwave, Deep sea, Forest, Sunset, Ember, Coffee, Slate, Mono and High contrast. Light: Light, Paper, Rose, Lavender, Glacier, Matcha and Sand.
    - **🎲 Surprise me** makes a brand-new theme and gives it a name.
    - **Save as my theme** keeps your favourites in a "My themes" row.
    - **Follow Windows** switches between a day theme and a night theme when Windows changes between light and dark.
  - **Colours:**
    - Pick any **accent colour**, or a **two-colour gradient accent**.
    - **Build your own theme** from a hue, a richness slider and dark or light mode.
    - **Backgrounds:** 11 gradients, or **your own picture** behind the whole app, with blur and darken sliders.
    - **See-through panels** let your background show through.
    - **Clip colours:** 8 palettes for the timeline (Classic, Vivid, Pastel, Neon, Ocean, Sunset, Mono, or match the theme).
  - **Layout:**
    - **Interface size** from 80% to 130%.
    - **Density:** compact, cozy or roomy.
    - **Corner roundness**, **5 fonts**, a **glow** effect, and an option to **turn animations off**.
  - **Share:** copy a theme as a code and send it to a friend, or save and open `.cuttheme` files.
- **✨ A more polished look everywhere:**
  - Deeper panels, an accent line on the top bar, gradient buttons and sliders, and a tidier tool rail that fits every tool.
  - Notifications now show a countdown bar.
  - The timeline playhead, ruler and waveforms follow your theme.
  - **The home screen follows your theme too.** Its animated background, cards and title take your theme's colours, and light themes are now easy to read.
- **🎞️ Split at scene changes** (Smart panel or Smart menu): finds every cut in a long video and splits it there, or just drops markers.
  - Choose how sensitive it is (a few, normal or many cuts) and preview every scene as a thumbnail first.
  - Linked audio is split along with the video.
- **🔊 Even out volume** (Smart panel or Smart menu): makes every clip equally loud, the way YouTube, TikTok and Spotify measure it.
  - Targets: −14, −16 or −20 LUFS.
  - Music is spotted automatically and kept **12 dB under voices**, so it never drowns anyone out.
  - Nothing is pushed so loud it distorts.
  - Every clip gets a meter and a tick-box, so you choose exactly which clips change. It's all one undo step.
- **🕘 Version history** (**File → Version history…**):
  - Cutroom keeps a copy every time you save, plus a quiet auto-save every few minutes while you work.
  - **📌 Save a version now** with a name like "before the big re-cut".
  - Each version shows a thumbnail, its length and its clip count. **Restore** brings any version back, and keeps a "Before restore" copy so you can change your mind.
- **🎯 Focus mode:** press **`** (the key left of 1) or click the new button above the player to hide the side panels and give the player the whole width. Press it again to bring them back.
- **⌘ Command palette (Ctrl+K)** gained: Surprise me, Glow, Interface bigger/smaller/100%, Version history, Focus mode, Split at scene changes and Even out volume.
- **Fixes:**
  - The play button's icon no longer disappears on gradient or picture backgrounds.
  - The Appearance window's header icon is no longer oversized.

## What's new in 1.18

- **🏠 A home screen you can make your own:** click **✎ Customise** at the top of the home screen.
  - **Greeting:** add your name for a "Good morning, Alex 👋".
  - **Background:**
    - **Animated** (the original)
    - **Calm** (one still frame, nothing moving)
    - **Colour** (any colour you pick)
    - **My picture** (your own wallpaper, with a darken slider so text stays readable)
    - **Plain**
  - **Sections:** show, hide and **reorder** every part of the home screen (drag ⠿ or use ▲▼). Put your previous files at the top, hide what you never use.
  - **Compact layout:** a smaller header, so your projects are visible without scrolling.
  - **List view** for previous files.
  - **★ Pin** any previous file and it stays at the top.
- **👥 New "Friends & sessions" section on the home screen:**
  - **Your studio:** a **join code that stays the same every time you host**. Friends save it once and use it every time. You can turn this off in the session window to get a fresh code each time.
  - **🎬 Host a session** in one click, and **📨 Copy invite** puts a ready-to-paste message on your clipboard for Discord, WhatsApp or email. The message holds your code, a click-to-join link, your Wi-Fi address and a download link for friends who don't have Cutroom yet.
  - **Friends' studios:** every studio you join is saved here.
    - A **live light** shows whether each one is hosting right now, plus the project name and how many people are in it.
    - Click **Join** to go straight back in.
    - **Add a friend's code** yourself, rename studios (✎) and remove them (×).
  - Wi-Fi servers you've saved are listed too, with their ping.
- **🚪 "Ask me before someone joins":** turn it on when hosting (in Collaborate, the session window or the home screen).
  - Anyone who joins waits in a lobby, and a card pops up for you: **Let in** or **Not now**.
  - Friends who reconnect after a drop aren't asked again.
- **Remove someone from a session:** the host now has a **Remove** button next to each person in the session window. They keep their own copy of the project.
- **Invite links:** `cutroom://join/CODE` links open Cutroom and join straight away once Cutroom is installed.
- **Fixes:**
  - With "ask me first" on, friends joining over the internet now see that they're waiting to be let in.
  - Removing an internet guest no longer leaves a ghost entry in the host's people list.

## What's new in 1.17

- **✨ New Smart panel:** the left-hand rail (and the new **Smart** menu at the top) gathers the tools that do the tedious parts for you. They all run on your computer.
- **📝 Edit by transcript:**
  - Cutroom listens to a clip and shows what was said as text.
  - **Drag across words and press Delete**, and those words are cut out of the video.
  - **Remove filler words** marks every "um", "uh" and stutter ("to to") in one click.
  - **Shorten long pauses** trims the silent gaps (shown as ⏸ 1.4s chips you can toggle).
  - Click any word to jump the playhead there.
- **✂️ Remove silences (jump cuts):** cuts every pause out of a talking clip in one go.
  - A live strip shows exactly what will be cut and how much time you save.
  - Tune it for a quiet room or a noisy one, choose how long a pause must be, and how much breathing room to keep.
- **🎚️ Auto-duck music:** music turns down whenever someone speaks and comes back up in the pauses, using volume keyframes you can fine-tune.
  - Choose how far down it goes, how smooth the fade is, and whether it stays down through short pauses.
- **Every cut keeps everything in sync:** the video and its linked sound are cut together, and everything later on the timeline slides up. Captions drop the cut words and keep the rest on time, and markers move with the content. One **Ctrl+Z** undoes the whole thing.
- Long videos with lots of volume keyframes now export reliably.

## What's new in 1.16

- **✨ Auto captions, built on FFmpeg's speech-to-text:**
  - Click **Auto captions** at the top of the **Text** panel. You can also right-click a clip, right-click the Player, or use the command palette (**Ctrl+K**).
  - Cutroom listens to your clips and turns the speech into captions that light up **word by word as they're spoken**.
  - Everything runs **on your computer** with FFmpeg's built-in whisper filter. Nothing is uploaded.
  - The first time, Cutroom downloads a speech model once:
    - **Fast:** 75 MB
    - **Balanced:** 142 MB (recommended)
    - **Accurate:** 466 MB
  - Pick a language (or let it detect one) and which clips to listen to.
  - **10 animated styles** with live previews: **Bold pop, Karaoke, Highlight box** (a box glides from word to word), **Bounce, Neon glow, Underline** (slides along), **Typewriter, Rise up, Punch zoom** and **Classic subtitles**.
  - Choose the highlight colour, how many words show at once (1–8), and the position (top, middle or bottom).
  - Filler words (um, uh) and tags like [Music] are removed automatically.
  - The new **Captions tab** lets you:
    - change the style, colour, size, position or ALL CAPS for every caption at once
    - re-split them with more or fewer words
    - fix any word in the transcript; timing adjusts automatically
    - nudge everything earlier or later
    - **export a .srt** subtitle file for YouTube and other sites
- **🔗 Linking and unlinking clips is easier:**
  - Click the 🔗 badge on a linked clip to unlink it.
  - **Alt+click** picks just one clip of a linked pair.
  - **Ctrl+L** links the selected clips and **Ctrl+Shift+L** unlinks them.
  - **Link / Unlink** buttons appear in the selection bar.
- **⬭ Easier masking:**
  - Right-click a clip in the Player → **Draw a rectangle / circle / freeform mask**, then drag.
  - Opening the Mask tab on a clip without masks goes straight into drawing mode.
  - All of a clip's masks show as outlines on the Player; click one to edit it.
- The Windows installer now bundles the **gyan.dev full FFmpeg build**, which includes speech-to-text. Every release is tested on Windows by speaking a sentence and turning it into captions.

## What's new in 1.15

- **🌍 Joining with the internet code works again.** The free connection service Cutroom used had started rejecting messages, so internet joining failed for everyone.
  - Cutroom now meets through **several public connection points at once**. If one is down or blocked, the others carry the session.
  - Everything is still end-to-end encrypted with the secret in your join code.
  - Tested on Windows: host gets a code, friend joins from it, edits and media flow both ways.
- **📶 Same-Wi-Fi joining fixed for the real reasons it fails:**
  - **Windows Firewall block rules:** if you ever dismissed Windows' "Allow access" box, Windows quietly blocked Cutroom (especially on networks marked *Public*). **Fix connection** now removes those block rules and adds a single allow rule. Collaborate shows clearly whether Windows is blocking you.
  - **The right address:** the host's screen shows the address of the adapter that's actually connected to your router (labelled Wi-Fi or Ethernet). VPN and virtual adapters (Hyper-V, WSL, VirtualBox, VMware…) are moved out of the way.
  - **Finds sessions even when broadcasts are blocked:** the "On your Wi-Fi" list now also scans your network directly, so it works even if your own firewall blocks discovery messages.
  - **Failed joins tell you why**, with what to do next:
    - an internet address typed by mistake
    - your own address
    - nobody hosting at that address
    - you're on different networks (guest Wi-Fi, hotspot, VPN)
    - the host's firewall, or a router that keeps devices apart

    There's a box right there to paste the internet code instead.
- **⤡ Easier resizing:**
  - Dragging a clip's **corner resizes from the opposite corner**, like design apps (hold **Alt** to resize from the centre).
  - The **side handles crop** that side of a video or image.
  - All handles are easier to grab.
- **⬭ Easier masks:**
  - **8 handles:** drag a side to stretch one way, or a corner to stretch both. The opposite side stays put. Hold **Shift** to keep the shape, **Alt** to resize from the centre.
  - A **mask toolbar** appears under the mask: **Invert · Sharper · Softer · Fit to clip · Duplicate · Delete**.
  - The size shows while you drag.
- **🧪 The Windows test now also checks** that a Windows-made block rule is detected and fixed, and that joining with the internet code works.

## What's new in 1.14

- **📶 Wi-Fi sessions:**
  - **Hosting:** open **Collaborate → Open session**. Your computer's **IP address** (like `192.168.1.20`) is shown in big letters with a copy button.
  - **Joining:** people on the same Wi-Fi see your session in the **On your Wi-Fi** list and join in one click. They can also **type your IP address**, either in Collaborate or in the box on the home screen. Computer names (like `DESKTOP-1234`) work too.
  - **No code needed on your Wi-Fi** by default. Untick it to require the 6-digit code from your session window.
  - Not on the same Wi-Fi? The **internet join code** still works from anywhere.
- **🖥️ Saved servers:** every session you join is remembered, so you can rejoin in one click. Each one shows whether it's online, its ping, and how many people are in it. Remove one with ×.
- **✅ Joining that just works:**
  - A step-by-step join window shows each step: *Finding the session → Connecting → Opening the project → Getting the media*, with a progress bar.
  - If something's wrong, it tells you exactly what to check and gives you a **Try again** button.
  - **Dropped connections reconnect by themselves.** If your Wi-Fi blips, you rejoin the same session in seconds without losing your place.
  - A stalled connection is noticed within about 8 seconds instead of minutes.
  - Two people with the same name are told apart automatically (e.g. "Alex 2").
  - The join window warns you if the host is on a different Cutroom version.
- **🛡️ Asks for Wi-Fi access (Windows):** the first time you use Cutroom, it asks to be allowed on your network, so friends on your Wi-Fi can reach your sessions. Windows shows one permission box; choose **Yes**. Only Cutroom is allowed. If you skipped it, it asks again when you host, and there's an **Allow on my Wi-Fi** button in Collaborate.
- **⌨️ Typing is never interrupted:** fixed text boxes kicking you out after a letter or a short pause.
  - The Animate, Photo, and Video panels keep your cursor in place while they update, even while someone else edits in a live session.
  - Right after you create text (Animate or Photo text tool, or **T** in the video editor), whatever you type goes into the text, not to tool shortcuts.
- **🔋 Much lighter on your computer:** fixed Cutroom keeping the graphics card busy while idle, which made sessions laggy and could freeze slower PCs.
  - An idle editor and an idle live session now use almost nothing.
  - Joining a session from the home screen now takes you straight into the editor; before, the home screen kept running behind it.
  - The home screen's animated background rests when you're not using it.
- **📂 Your previous files:** the home screen lists all your recent projects, up to 40, with **All / Video / Photo / Animate** filters and a count for each.
- **🧪 Tested on Windows before every release:** no installer is published unless this passes. a test now runs on a real Windows machine before each installer is published. It runs two copies of Cutroom side by side and checks hosting, joining by IP, the join code lock, syncing both ways, chat, reconnecting, media download, multi-track audio, and the firewall permission.

## What's new in 1.13

- **🔪 Blade snaps to the playhead:**
  - With the blade tool, move near the white playhead line and the cut jumps onto it. The cut line turns white and says *playhead*, so you know you'll cut exactly there. Hold Shift to cut freely.
  - A video and its linked audio layers are now **cut together**, by the blade and by S/split. Hold Alt to cut only the clip you click. The right-hand pieces stay linked to each other.
- **🎚️ Every audio track, on its own layer:**
  - Videos with several audio tracks (OBS, game and screen recordings, cameras with a separate mic) now show **all of them**. For example, game audio, mic, and music each get their own linked audio layer when you add the video.
  - Each track also appears in Media so you can use it alone. Tracks named in the file keep their names.
- **🤝 Collaboration upgrades:**
  - **Live dock** on the Player during a session, showing who's here.
  - **Session chat:** press Enter, or click 💬. Messages pop up for everyone.
  - **Emoji reactions** that float up on everyone's Player.
  - **Live cursors:** see where the others are pointing on the Player.
  - **See what others selected:** their clips are outlined in their colour on your Player.
  - **Follow mode:** click someone's avatar to follow their playhead and selection. Click the banner or press Esc to stop.
  - **Self-healing sync:** everyone's copy is checked against the host every few seconds. If one ever drifts out of step, it re-syncs automatically. Guests also have a **Re-sync** button in the session window.
  - The top bar no longer overlaps the LIVE indicator.

## What's new in 1.12

- **🎨 Copy & paste style:** press **Ctrl+Alt+C** on a clip, select other clips, then press **Ctrl+Alt+V**. A checklist lets you choose what to copy:
  - effects, colour & filters, animation, masks, crop
  - layer styles, blend mode, position & size
  - warp & motion blur, puppet pins, text style, volume & voice

  Ctrl+Alt+Shift+V pastes everything except position. It's also in the right-click menus and the Edit menu.
- **🖱️ Right-click in the Player:** right-click a clip for **Fit to frame, Fill frame, Centre, Reset position & size, Crop, Add mask, Puppet pins, Flip, Copy/Paste style, Bring to front, Duplicate,** and **Delete**. Right-click empty space to **add text right there**, paste, or save the frame as a PNG.
- **⌨️ Arrow keys move clips on the player:** hover over the Player and press the arrow keys to move the selected clip 1px at a time, or 10px with Shift. Away from the Player, the arrows still step frames as before.
- **⤢ F = fit to frame, Shift+F = fill frame.** Crops are taken into account.
- **↔️ Scrub any setting:** drag a slider's **name** left or right to change it, like After Effects. Hold Shift for faster, Alt for finer.
- **🧮 Maths in number boxes:** type `1920/2`, `50+25`, or `*2` (doubles the current value).
- **↶ Undo history:** press **H**, or use **Edit → Undo history**, to see your recent steps and jump back or forward several steps at once.
- **🖐 Middle-mouse drag** pans the timeline.
- The shortcuts list (**?**) and the command palette (**Ctrl+K**) include all of the above.

## What's new in 1.11

- **✂️ Crop anything:** select a clip, then press **Crop on player** (in the Image/Video tab) or right-click it → **Crop…**.
  - Drag the edges or corners to trim, and drag inside to slide the crop window around.
  - One-click sizes: **Free, Original, 1:1, 16:9, 9:16, 4:5, 4:3**. Hold Shift to keep the current shape.
  - Press **Enter** or **Done** to finish. Crops can be keyframed with the Left/Right/Top/Bottom sliders.
- **➡️ Slide in and out from every side:** the Animation tab has a direction pad for **In** and **Out**. Pick any of the 8 sides or corners and the clip glides fully in from, or out to, the edge of the frame.
  - Choose the **Feel**: Smooth, Bouncy, Snappy, or Linear. Optionally fade while sliding.
  - **Preview** plays it instantly.
- **⬭ Better masking:**
  - While you edit a mask, the part it hides shows as a faint ghost, so you can see exactly what you're cutting away. Exports are not affected.
  - **Animated reveals** in one click: Circle, Heart, Wipe → ← ↓ ↑, Box, and Split. Use them as **Reveal at start** or **Hide at end**.
  - New **Opacity** for each mask.
  - Drag the new diamond handle on the player to **feather** (soften) the edge.
- **🧲 Smoother transforming:**
  - Dragging, scaling, and rotating in the player now update in step with the screen.
  - The timeline no longer rebuilds on every mouse move.
  - Clips **snap** to the frame's centre and edges, and to the centres and edges of other clips, with guide lines.
  - Scale clicks into 100%, and rotation into 0°, 45°, and 90°. Hold Shift to move freely.
  - A live readout shows position, scale %, and angle while you drag.
  - Clips are easier to grab: the click area is a little larger than the clip.

## What's new in 1.10

- **🎯 Drag & drop effects that just work:**
  - Dragging an effect onto a clip in the timeline works again. The clip under your pointer lights up so you can see where it will land.
  - You can also drop effects, transitions, and filters **straight onto a clip in the Player**. Stickers and text land exactly where you drop them.
- **👆 Easier selecting:**
  - Hover over the Player to see an outline and the name of the clip you'd pick.
  - **Alt+click** picks the layer underneath, for stacked clips.
- **⬭ Draw masks by dragging:** in the **Mask** tab, pick a shape, then **drag on the clip in the Player** to draw it. Click instead of dragging for a centred mask. Hold Shift for a perfect circle or square, and press Esc to cancel.
- **📌 Puppet tool (like After Effects' Puppet pin):** open the new **Puppet** tab on any image, video, text, or shape.
  - **Click** the clip in the Player to add pins.
  - **Drag** a pin to bend the picture naturally while the other pins hold still.
  - Moving a pin later in the clip **keyframes it automatically**, so it animates. Alt+drag moves a pin without bending, and double-click deletes it.
  - A **Stiffness** slider controls how the bend spreads.
- **🦴 Rig presets for images:** put a picture into a ready-made rig in one click:
  - **Person** (wave, walk, dance, idle)
  - **Waving arm**
  - **Head** (nod, bob, tilt)
  - **Tail wag**
  - **Flag / cloth**
  - **Breathing**
  - **Squash & stretch**
  - **Sway** (plants, hair, trees)

  The rig places named pins and animates them. Drag the pins to fit your image, then change the motion, **Speed**, and **Strength**. Your pin positions are kept.
- **✨ Smoother everything:**
  - Ctrl+scroll zooms the timeline smoothly around your pointer.
  - The timeline glides along with the playhead during playback.
  - Softer hover and press animations throughout.

## What's new in 1.9.1

- **Text is always visible and on top:**
  - New text, stickers, and shapes always go on a layer **above** your video. Before, they could land on an empty track underneath it and be hidden behind the picture.
  - New text has a dark **outline** and a stronger shadow, so it's readable on any footage.
- **No automatic effects at the start:** new text, text styles, stickers, and shapes now **appear instantly**, with no pop or fade-in. Add an entrance yourself in the **Animation** tab whenever you want one.
  - Right-click any clip → **Bring to front (top layer)** to rescue text that's hidden in an older project.

## What's new in 1.9

- **🔊 Video sound comes in on its own audio layer:** when you add a video, its audio is placed on a separate audio track automatically. They're **linked**, so they still select, move, split, trim, and delete together. Right-click → **Unlink video & audio** to edit them separately. Turn this off in **Project → Editing** if you prefer.
- **⧉ Combine clips (Ctrl+J):** select two or more clips and press **Combine**.
  - Pieces you cut from the same video are re-joined **instantly** with no quality loss.
  - Different clips are rendered into **one new video** (saved in *Videos → Cutroom Combined*) that replaces them. It keeps the first clip's look, and its sound comes in on its own audio layer.
  - Undo brings the originals back.
- **✂️ Nicer cutting:**
  - **Q** cuts away everything before the playhead, and **W** everything after it. The gap closes automatically.
  - The **blade tool** shows a live cut line with the exact time, snaps to the playhead, and has a blade cursor.
  - A quick **flash** shows exactly where each cut happened.
  - **Remove gaps** closes the empty spaces in one click.
- **Simpler editing:** a labelled action bar appears above the timeline when you select clips: **Split · Trim start · Trim end · Combine · Remove gaps · Delete**. These are also in the right-click menu and the command palette (Ctrl+K).
- **🌍 Internet collaboration fixes:**
  - Sessions no longer fall back to same-Wi-Fi-only because of an over-strict startup check.
  - If the two computers can't connect directly (common on phone hotspots and many home routers), Cutroom now **automatically relays the session through the connection service**. Everything stays end-to-end encrypted with the secret in your join code.
  - Adds a public relay server as an extra route.
