<div align="center">

  <img src="logo.png?v=4" alt="AxioTune Logo" width="104" height="104" style="border-radius: 24px; box-shadow: 0 12px 35px rgba(0, 0, 0, 0.45);" />

  # AxioTune
  ### The Audiophile Web Streaming Platform Engineered for Aesthetic & Performance

  <p align="center">
    <b>AxioTune</b> is a free, open-source web music streaming client with Apple Liquid Glass UI, real-time syllable-level karaoke lyrics, 3D vinyl engine, and Web Audio DSP studio.<br/>
    <b>Apple Liquid Glass Architecture &middot; Syllable-Level Karaoke Sync &middot; 3D Vinyl Engine &middot; Web Audio DSP Studio</b>
  </p>

  <p align="center">
    <a href="https://axiotune.onrender.com"><img src="https://img.shields.io/badge/Live_Demo-axiotune.onrender.com-2ea44f?style=flat-square&logo=render&logoColor=white" alt="Live Demo" /></a>
    <a href="https://github.com/Axion-Builds/AxioTune"><img src="https://img.shields.io/github/stars/Axion-Builds/AxioTune?style=flat-square&logo=github&color=333" alt="GitHub Stars" /></a>
    <a href="https://github.com/Axion-Builds/AxioTune/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License" /></a>
    <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" /></a>
    <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
  </p>

  <p align="center">
    <a href="#about-axiotune">About</a> &bull;
    <a href="#screen-recordings--media">Screen Recordings</a> &bull;
    <a href="#core-features">Features</a> &bull;
    <a href="#audio-dsp-pipeline">Audio DSP</a> &bull;
    <a href="#lyrics-engine">Lyrics Engine</a> &bull;
    <a href="#architecture">Architecture</a> &bull;
    <a href="#quickstart">Quickstart</a> &bull;
    <a href="#keyboard-shortcuts">Shortcuts</a>
  </p>

</div>

---

> [!IMPORTANT]
> ### ⚠️ IMPORTANT - SETUP & SESSION INITIALIZATION [QUICK 30 SEC]
> 
> 1. **Open the website** → You will see a **green pill**.
> 2. **Press `CTRL` + `SHIFT` + `B`** → This will open your bookmarks bar. **Drag** that green pill into the bookmarks bar.
> 3. **Open YouTube Music** in a new tab → **Click** on the saved green pill bookmark.

  ⚠️WE DONT ASK FOR PASSWORDS , THIS IS ONLY FOR QUEUE AND SONGS RECCOMENDATIONS - Its not login.


---

## Screen Recordings & Media

### 1. Desktop Playback Interface & 3D Cover Flow

<p align="center">
  <img src="assets/recordings/axiotune-home-coverflow.png" alt="AxioTune Desktop Interface & Cover Flow" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Full desktop experience featuring the Apple-inspired seamless frosted top bar, 3D Quick Picks Cover Flow carousel, and ambient visualizer background.</em></sub>
</p>

<br />

### 2. AI Taste Mix & Smart Recommendations

<p align="center">
  <img src="assets/recordings/axiotune-ai-taste-mix.png" alt="AxioTune AI Taste Mix & Recommendations" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Intelligent AI Taste Mix balanced across liked songs, top historical artists, and diverse discovery anchors.</em></sub>
</p>

<br />

### 3. Curated Mood Collections & Thematic Discovery

<p align="center">
  <img src="assets/recordings/axiotune-curated-discovery.png" alt="AxioTune Curated Mood Collections & Throwbacks" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Richly textured genre, era, and seasonal carousels with instant playback and dynamic ambient background matching.</em></sub>
</p>

<br />

### 4. Personal Music Library & Playlists

<p align="center">
  <img src="assets/recordings/axiotune-library-playlists.png" alt="AxioTune Personal Library & Playlists" width="100%" style="border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);" />
  <br />
  <sub><em>Comprehensive personal library with custom playlist creation, liked tracks collections, and local/cloud synchronization.</em></sub>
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
        <sub><em>Real-time syllable karaoke vocal wipe and liquid glass dock. (<a href="https://raw.githubusercontent.com/Axion-Builds/AxioTune/main/assets/recordings/axiotune-lyrics-sync-demo.mp4">View Full MP4</a>)</em></sub>
      </td>
    </tr>
  </tbody>
</table>

---

## Core Features

### 1. Liquid Glass Interface
- **Dynamic Specular Optics**: Layered backdrop blurs (`backdrop-filter: blur(28px) saturate(190%)`), subtle border rim reflections, and multi-stop elevation shadows.
- **Adaptive Canvas Engine**: Extracts dominant and accent colors from the active album cover to paint a smooth, moving GPU gradient backdrop.
- **Fluid Spring Animations**: Micro-interactions and card transitions driven by `cubic-bezier(0.16, 1, 0.3, 1)` easing.
- **Responsive Layout**: Adapts between a desktop split-view (player, lyrics, queue) and a focused mobile-optimized sheet interface.

### 2. Better-Lyrics Engine
- **Syllable-Level Vocal Wipe**: Parses word-level timestamps (TTML and extended LRC) for left-to-right progressive karaoke fills.
- **Hover-Expandable Control Dock**: A compact, floating Apple-style capsule dock that rests non-intrusively and smoothly expands on mouse hover to reveal version switchers, timing controls, and language tools.
- **Multi-Provider Fallback**: Discovers and switches between available lyrics sources (LRCLIB, synchronized providers, plain text fallbacks).
- **Millisecond Timing Offset**: Fine-tune lyric sync on the fly with `+0.1s` / `-0.1s` adjustment buttons to eliminate audio-display lag.
- **Romanization & Translation**: One-click toggles for non-Latin script pronunciation and machine translation.

### 3. Interactive 3D Vinyl Turntable
- **Realistic Turntable Physics**: Rotational inertia, acceleration/deceleration curves, and realistic vinyl surface specular shine.
- **Stylus Tracking**: Animated tonearm that positions itself dynamically based on current track progress.


---

## Tech Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| **Backend** | Python 3.10+, FastAPI, Uvicorn | Async REST API, WebSocket party rooms, stream resolving |
| **Audio Resolvers** | ytmusicapi, yt-dlp | Search indexing, album metadata, audio stream extraction |
| **Lyrics Provider** | LRCLIB API, synced lyrics parser | Word-level TTML timestamps and line-synced LRC text |
| **Frontend Core** | Vanilla HTML5, CSS3, ES2022 JavaScript | Lightweight client architecture without framework overhead |
| **Graphics & DSP** | WebGL Canvas, Web Audio API | Ambient visualizer canvas, 3D spatializer, 8D orbital panner |
| **Client Storage** | IndexedDB, Cache Storage API | Offline audio blob caching and local preferences storage |

---

## Quickstart

### Prerequisites
- Python 3.10 or higher
- FFmpeg (recommended for audio stream processing)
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
| <kbd>L</kbd> | Toggle Synced Lyrics View |
| <kbd>K</kbd> or <kbd>&rarr;</kbd> | Next Song |
| <kbd>J</kbd> or <kbd>&larr;</kbd> | Previous Song / Restart Track |
| <kbd>M</kbd> | Mute / Unmute Volume |
| <kbd>F</kbd> | Toggle Fullscreen Mode |
| <kbd>/</kbd> | Focus Search Bar |
| <kbd>Esc</kbd> | Close Modal / Exit Fullscreen |

---

## Deployment Notes

AxioTune is ready for containerized or platform deployments (Render, Railway, Fly.io, VPS):

- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `python backend.py`
- **Environment**: Set `PORT=10000` (or allow the platform to assign `$PORT`).

---

## License

This project is licensed under the [MIT License](LICENSE).
<br />
Developed by **Adarsh Shukla** ([Axion Builds](https://github.com/Axion-Builds)).
