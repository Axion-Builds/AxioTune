<div align="center">

  <img src="logo.png?v=4" alt="AxioTune Logo" width="104" height="104" style="border-radius: 24px; box-shadow: 0 12px 35px rgba(0, 0, 0, 0.45);" />

  # AxioTune
  ### Open-Source Web Music Streaming Client Built for Speed & Visual Polish

  <p align="center">
    <b>AxioTune</b> is a free, open-source web music streaming client with a Liquid Glass UI, word-by-word karaoke lyrics, animated WebGL background shaders, and offline track caching.<br/>
    <b>Liquid Glass Interface &middot; Word-by-Word Synced Lyrics &middot; Kawarp WebGL Shaders &middot; Taste Personalization</b>
  </p>

  <p align="center">
    <a href="https://axiotune.onrender.com"><img src="https://img.shields.io/badge/Live_Demo-axiotune.onrender.com-2ea44f?style=flat-square&logo=render&logoColor=white" alt="Live Demo" /></a>
    <a href="https://github.com/Axion-Builds/AxioTune"><img src="https://img.shields.io/github/stars/Axion-Builds/AxioTune?style=flat-square&logo=github&color=333" alt="GitHub Stars" /></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" /></a>
    <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
  </p>

  <p align="center">
    <a href="#setup--first-visit">Setup</a> &bull;
    <a href="#screen-recordings--media">Screen Recordings</a> &bull;
    <a href="#core-features">Features</a> &bull;
    <a href="#tech-stack">Tech Stack</a> &bull;
    <a href="#quickstart">Quickstart</a> &bull;
    <a href="#running-with-docker">Docker</a> &bull;
    <a href="#keyboard-shortcuts">Shortcuts</a> &bull;
    <a href="#deployment-notes">Deployment</a>
  </p>

</div>

---

## Setup & First Visit

> [!IMPORTANT]
> When opening AxioTune for the first time (including Incognito windows), you will be prompted to **Connect YouTube Music** (via desktop sign-in or the 1-click green **Sync YTM** bookmarklet pill) or **Continue as guest**, followed by an **artist & genre taste picker** to tailor your initial feed.
>
> 1. **Optional 1-Click YTM Sync** → Press `Ctrl` + `Shift` + `B` (`Cmd` + `Shift` + `B` on Mac) to show your Bookmarks Bar, drag the green **Sync YTM** pill there, open `music.youtube.com` logged in, and click the bookmark.
> 2. **No password collection** → AxioTune never asks for your Google password; session cookies are only used to enable personalized YouTube Music queues, library playlists, and recommendations.

---

## Screen Recordings & Media

### 1. Desktop Playback Interface & 3D Cover Flow

<p align="center">
  <img src="assets/recordings/axiotune-home-coverflow.png" alt="AxioTune Desktop Interface & Cover Flow" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Desktop Home experience featuring the frosted sticky header, Quick Picks 3D Cover Flow carousel, and adaptive Kawarp WebGL backdrop.</em></sub>
</p>

<br />

### 2. AI Taste Mix & Smart Recommendations

<p align="center">
  <img src="assets/recordings/axiotune-ai-taste-mix.png" alt="AxioTune AI Taste Mix & Recommendations" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Personalized Taste Mix and discovery feeds balanced across your onboarding picks, liked tracks, and listening history.</em></sub>
</p>

<br />

### 3. Curated Mood Collections & Thematic Discovery

<p align="center">
  <img src="assets/recordings/axiotune-curated-discovery.png" alt="AxioTune Curated Mood Collections & Throwbacks" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Mood, era, and genre carousels with instant playback and dynamic album-art backdrop matching.</em></sub>
</p>

<br />

### 4. Personal Music Library & Playlists

<p align="center">
  <img src="assets/recordings/axiotune-library-playlists.png" alt="AxioTune Personal Library & Playlists" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Personal library with custom playlists, liked songs, IndexedDB offline downloads, and optional YouTube Music playlist sync.</em></sub>
</p>

<br />

### Live Demonstrations

<table>
  <thead>
    <tr>
      <th width="50%" align="center"><b>Interface Navigation & Quick Picks</b></th>
      <th width="50%" align="center"><b>Syllable-Level Lyrics & Hover Dock</b></th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <a href="https://raw.githubusercontent.com/Axion-Builds/AxioTune/main/assets/recordings/axiotune-navigation-demo.mp4">
          <img src="assets/recordings/axiotune-navigation-demo.gif" alt="Interface Navigation & Quick Picks Demo" width="100%" style="border-radius: 8px;" />
        </a>
        <br />
        <sub><em>Browsing carousels, responsive layout, and track playback. (<a href="https://raw.githubusercontent.com/Axion-Builds/AxioTune/main/assets/recordings/axiotune-navigation-demo.mp4">View Full MP4</a>)</em></sub>
      </td>
      <td align="center">
        <a href="https://raw.githubusercontent.com/Axion-Builds/AxioTune/main/assets/recordings/axiotune-lyrics-sync-demo.mp4">
          <img src="assets/recordings/axiotune-lyrics-sync-demo.gif" alt="Syllable-Level Lyrics & Hover Dock Demo" width="100%" style="border-radius: 8px;" />
        </a>
        <br />
        <sub><em>Word-by-word karaoke sweep and floating Liquid Glass control dock. (<a href="https://raw.githubusercontent.com/Axion-Builds/AxioTune/main/assets/recordings/axiotune-lyrics-sync-demo.mp4">View Full MP4</a>)</em></sub>
      </td>
    </tr>
  </tbody>
</table>

---

## Core Features

### 1. Liquid Glass Interface & Adaptive Backdrop
- **Translucent Surface Architecture**: Layered backdrop blurs, subtle glass borders, and frosted top/mobile navigation bars.
- **Kawarp WebGL Shader Canvas**: Extracts colors from active album artwork to render an animated fluid mesh gradient backdrop (`#webgl-shader-canvas`), plus animated Live Posters where available.
- **3D Cover Flow & Dense Discovery Grids**: Hardware-accelerated horizontal Cover Flow for **Quick Picks** alongside 4-row dense song grids and hover vinyl-card carousels.
- **Responsive Layout**: Dedicated desktop split-view (player, lyrics, queue) and mobile bottom navigation / player sheet layouts.

### 2. Multi-Source Lyrics Engine
- **Word-by-Word & Line-Synced Parsing**: Supports word-level TTML timestamps (`lrc.red`, `BetterLyrics`, `Unison`) as well as line-synced/plain LRC (`LyricsPlus`, `YouTube Music`, `LRCLIB`).
- **Hover Control Dock & Source Switcher**: Floating bottom pill expands on hover with source selection popup, draggable provider priority modal, and active-line transitions (`Cinema`, `Cascade`, `Spring`, `Slide`) with configurable glow intensity.
- **Live Sync Offset**: Fine-tune timing on the fly with `+0.1s` / `-0.1s` controls.
- **Romanization & Translation**: One-click toggles via `/api/translate-lyrics` for non-Latin pronunciation and line-by-line translation.

### 3. Personalization, Offline Library & Focus Mode
- **First-Visit Taste Onboarding**: Pick favorite artists (with live YTM artist search) and genres/vibes on first visit—or re-tune anytime from Settings—to populate Quick Picks and Home recommendations.
- **Offline Audio Downloads**: Save tracks in-browser via **IndexedDB** for playback in the Library Downloads tab.
- **Queue, History & Study Focus Screen**: Full queue management (Play Next, Add to Queue, Shuffle, Repeat off/all/one), listening history, SQLite-backed playlists, and a built-in Pomodoro / Focus timer dashboard.

---

## Tech Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, SQLite | Async REST API, SQLite library/focus storage (`music_db.sqlite`), cover cache, stream proxying |
| **Audio Resolvers** | ytmusicapi, yt-dlp | Search, Home feeds, artist/album browsing, audio stream & download resolution |
| **Lyrics Pipeline** | lrc.red, BetterLyrics, Unison, LyricsPlus, LRCLIB, YouTube Music | Word-level TTML parser, LRC sync, translation & romanization |
| **Frontend Core** | Vanilla HTML5, CSS3, ES2022 JavaScript | Zero-framework responsive client UI |
| **Graphics & Tactile Audio** | Kawarp WebGL Canvas, Web Audio API | Fluid album-art background mesh shaders and rotary dial tactile click synthesis |
| **Client Storage** | IndexedDB, localStorage | Offline downloaded tracks, custom playlists, history, and UI/taste preferences |

---

## Quickstart

### Prerequisites
- Python 3.10 or higher
- FFmpeg (recommended for audio stream/download processing)
- Git

### 1. Clone the Repository
```bash
git clone https://github.com/Axion-Builds/AxioTune.git
cd AxioTune
```

### 2. Install Python Dependencies
```bash
pip install -r requirements.txt
```

### 3. Launch the Server

**Windows:**
```powershell
python backend.py
```

**macOS / Linux:**
```bash
python3 backend.py
```

### 4. Access the Application
Open your web browser and navigate to:
```
http://localhost:10000
```

---

## Running with Docker

```bash
# Build the container image
docker build -t axiotune .

# Run container on port 10000
docker run -d -p 10000:10000 --name axiotune-app axiotune
```

Access the application at `http://localhost:10000`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| <kbd>Space</kbd> | Play / Pause |
| <kbd>&larr;</kbd> / <kbd>&rarr;</kbd> | Previous / Next Track |
| <kbd>&uarr;</kbd> / <kbd>&darr;</kbd> | Volume Up / Down |
| <kbd>L</kbd> | Toggle Synced Lyrics View |
| <kbd>Q</kbd> | Toggle Queue Panel |
| <kbd>Ctrl</kbd> + <kbd>K</kbd> / <kbd>Cmd</kbd> + <kbd>K</kbd> | Focus Header Search Bar |
| <kbd>Esc</kbd> | Close Track Context Menu / Add-to-Playlist Modal |

---

## Deployment Notes

AxioTune is ready for containerized or platform deployments (Render, Railway, Fly.io, VPS):

- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `python backend.py`
- **Environment**: Set `PORT=10000` (or allow the platform to assign `$PORT`). Optionally set `YTM_COOKIE` for server-side catalog/radio playback while preserving per-browser login prompts.

---

## Author

Developed by **Adarsh Shukla** ([Axion Builds](https://github.com/Axion-Builds)).
