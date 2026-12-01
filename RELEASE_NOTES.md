## Download
Click **Cutroom-Setup-1.9.1.exe** under *Assets* below, then run it. It updates your existing install.
If Windows SmartScreen says "Windows protected your PC", click **More info → Run anyway**.
**Collaborating?** Both people need 1.9 for the internet connection fixes.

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
