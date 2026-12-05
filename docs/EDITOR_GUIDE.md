pls continue the # Goonj Studio — Complete Editor Guide (Hindi & English)

## 1. Admin Quick Action Dashboard (`/admin`)
Admin login ke baad `/admin` par **5 Quick Action CTAs** dikhte hain:
1. **Konva Flyer & Thumbnail** → `/editor/<projectId>/design` (Flyers `1:1`, `4:5`, `9:16` & YouTube Thumbnails `16:9`)
2. **Video Timeline Editor** → `/editor/<projectId>/timeline` (Remotion Multi-track Video Editor + 1080p MP4 Render)
3. **AI News Editor** → `/admin/ai-studio` (AI Rewrite, Summarize, Translate, Fact-Check)
4. **Website CMS** → `/admin/website` (Public Pages, Gallery, Branding & Social Media Links)
5. **News Desk & Projects** → `/admin/news-desk` (Reporter submissions, approvals, projects)

---

## 2. Video Timeline Editor (`/editor/<projectId>/timeline`)

### A. Video, Photo aur Audio/Music Import kaise karein
1. Preview ke neeche **Timeline Action Bar** me green **"Import Video / Photo"** button par click karein aur device se video (`.mp4`/`.mov`) ya photo select karein — wo **`Video / Photos`** track par add ho jayegi.
2. Background music ke liye **"+ Add Music"** button par click karke `.mp3`/`.wav` file upload karein — wo **`Music`** track par add ho jayegi.

### B. Mic (Voiceover Recording), Speaker (Volume/Mute) aur Music Library
- **Direct Mic Recording (Timeline me hi)**:
  - Timeline Action Bar me **"Record Mic"** button par click karein, bolna shuru karein, aur khatam hone par **"Stop Mic"** dabayein — aapka voiceover automatically upload hokar **`Voiceover`** track par add ho jayega.
  - Teleprompter ke saath recording ya built-in Music Library ke liye **Scene Mode** (`/editor/<projectId>` → **Voice Studio**) bhi use kar sakte hain.
- **Speaker / Volume / Mute Controls (Timeline me)**:
  - **`Voiceover`** aur **`Music`** track ke left header par **Speaker icon** (mute/unmute) diya gaya hai.
  - Kisi bhi audio ya video clip ko select karke right **Inspector** (mobile par **"Edit Clip"**) me:
    - **Volume (`0%–150%`)** slider adjust karein.
    - **Speed (`0.5x–2.0x`)** set karein.
    - Music clip par **"Auto-duck music under Voiceover"** check karein taaki jab voiceover chale to music ki awaaz automatically kam ho jaye.

### C. Subtitles Add aur Edit kaise karein
1. **Manual Subtitle Clip**: Timeline Action Bar me **"+ Sub"** par click karein → **`Subtitles`** track par playhead position par ek subtitle clip add hoga.
2. Clip ko select karke right **Inspector** me Hindi, Hinglish ya English text likhein.
3. Subtitle clip ko drag karke timing move karein aur left/right handles se duration trim karein.
4. **Auto / AI Subtitles**: **Scene Mode → Voice Studio** me audio se automatic subtitles generate karke edit kar sakte hain; wo Timeline ke `Subtitles` track par import ho jate hain.

### D. Text, Breaking Badges, Blur Boxes & On-Canvas Editing
- **+ Text**: Video par headline/caption overlay add karta hai.
- **+ Badge**: Breaking News / LIVE ribbon add karta hai.
- **+ Blur**: Face ya number plate hide karne ke liye blur box add karta hai (final MP4 render me burn-in hota hai).
- **Konva Handles: ON**: Jab video paused ho, preview ke upar hi Text, Badge aur Blur box ko drag, resize aur rotate kar sakte hain.

### E. Timeline Editing Controls & Shortcuts
- **Play / Pause**: Preview ke neeche **Play/Pause** button (ya Desktop par `Space` / `K`).
- **Shuttle**: `J` (-1 sec) / `L` (+1 sec), ya ruler par click karke seek karein.
- **Split**: Clip select karke **"Split"** button (ya `S` key) dabayein.
- **Trim**: Clip ke left/right edge handles drag karein (mobile par 44px+ touch handles aur two-finger pinch-to-zoom supported hai).
- **Delete / Ripple Delete**: Inspector me Trash icon (normal delete) ya **Ripple** (baaki clips ko peeche shift karta hai).
- **Undo / Redo**: Top bar arrows ya `Ctrl+Z` / `Ctrl+Y` (60 steps).
- **Keyframes**: Inspector ke neeche **"+ Keyframe @ Xs"** se position/scale/opacity animation add karein.

### F. Templates (`V1`–`V12`), Ratio Reframe & Final Export
- **Templates**: Top bar dropdown se `V1` se `V12` news themes switch karein.
- **Aspect Ratio**: `9:16 Reel`, `16:9 YouTube`, ya `1:1 Square` me switch karne par saare layers auto-reframe ho jate hain.
- **Thumb from Frame**: Isse 16:9 thumbnail draft bankar seedha **Konva Canvas Studio** khulta hai.
- **Render MP4**: Top-right **"Render MP4"** par click karne par Safety Check verify hokar Vercel Sandbox Remotion renderer se 1080p MP4 render queue ho jata hai.

---

## 3. Konva Flyer & Thumbnail Studio (`/editor/<projectId>/design`)
- **Presets (`F1`–`F12` & `YT1`–`YT4`)**: Left panel ke **Presets** tab se template chunein; news headline/photo automatically fill ho jati hai.
- **Text & AI Rewrite**: Canvas par text double-click karke edit karein, Devanagari fonts (`Noto Sans Devanagari`, `Mukta`, `Hind`) chunein, ya Inspector me **AI Rewrite** use karein.
- **Brand Kit & Gallery**: Left panel ke **Brand** aur **Gallery** tabs se logo, watermark, colors aur images add karein.
- **QR Code & Shapes**: Top toolbar se `+ QR`, `+ Shape`, aur `+ Badge` (`फाइल फोटो`, `प्रतीकात्मक तस्वीर`, `विज्ञापन`) add karein.
- **Export**: **PNG** / **JPG** button se high-res image device me download karein, ya **Cloud** button se Safety-checked Cloudinary archive me save karein.
