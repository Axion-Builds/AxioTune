let _errCnt=0; window.onerror=function(m,u,l){if(typeof m==='string' && m.includes('ResizeObserver loop')) return true;if(++_errCnt>5)return false;console.error(m,l);let e=document.createElement('div');e.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(28,28,34,0.92);border:1px solid rgba(255,69,58,0.45);color:white;padding:8px 14px;z-index:999999;border-radius:10px;font-size:12px;backdrop-filter:blur(12px);';e.textContent='Err: '+m+' (L'+l+')';document.body.appendChild(e);setTimeout(()=>e.remove(),4000);return false;};
window.onunhandledrejection = function(event) { console.error('Promise Rejection: ', event.reason); };
window._localNetworkIp = null;
fetch('/api/ip').then(r => r.json()).then(data => { window._localNetworkIp = data.ip; }).catch(() => {});

// Liquid Glass Loader HTML
const TERMINAL_LOADER_HTML = `<div class="axio-glass-loader"><span class="axio-glass-spinner"></span><span class="axio-glass-loader-text">Loading...</span></div>`;

/* ══════════════════════════════════════════════════════════════════
   AXIOTUNE WEBGL SHADER ENGINE — Powered by Official Kawarp (@kawarp/core)
   Fluid Animated Background + Multi-Pass Kawase Blur + Simplex Domain Warping
   ══════════════════════════════════════════════════════════════════ */
window.AxioShaderEngine = (function() {
    let canvas, kawarp;
    let isRunning = false;
    let currentImage = null;
    let pendingImage = null;
    let beatPulse = 0.0;
    let currentWarp = 0.85;
    let currentSpeed = 0.26;
    let userBrightnessScale = 1.0;
    let userSpeedScale = 1.0;
    let lastClampAmount = 0;
    let lastHighlightLum = 0.88;
    let animId = null;

    function syncCanvasResolution() {
        if (!canvas) return;
        const scale = document.body?.classList.contains('performance-mode') ? 0.25 : 0.36;
        canvas.width = Math.max(1, Math.round(window.innerWidth * scale));
        canvas.height = Math.max(1, Math.round(window.innerHeight * scale));
        if (kawarp) kawarp.resize();
    }

    function isDisabledByPrefs() {
        return window.innerWidth <= 768 ||
            document.body?.classList.contains('performance-mode') ||
            document.body?.classList.contains('disable-animations');
    }

    function init() {
        if (isDisabledByPrefs()) {
            return; // Pure OLED black on mobile or low-power mode
        }
        if (kawarp) return;
        canvas = document.getElementById('webgl-shader-canvas');
        if (!canvas) return;

        try {
            if (typeof window.Kawarp !== 'undefined') {
                syncCanvasResolution();
                kawarp = new window.Kawarp(canvas, {
                    warpIntensity: 0.85,
                    blurPasses: 11,
                    animationSpeed: Math.max(0.1, Math.min(5.0, 0.26 * userSpeedScale)),
                    saturation: 1.16,
                    tintColor: [0.06, 0.06, 0.10],
                    tintIntensity: 0.20,
                    dithering: 0.008,
                    transitionDuration: 420,
                    scale: 1.0
                });
                currentWarp = 0.85;
                currentSpeed = Math.max(0.1, Math.min(5.0, 0.26 * userSpeedScale));
                applyCanvasFilter();

                if (!document.hidden) {
                    kawarp.start();
                    isRunning = true;
                    startBeatLoop();
                }

                const coverArt = document.getElementById('cover-art');
                const toLoad = pendingImage || ((coverArt && coverArt.src && coverArt.src !== window.location.href && !coverArt.src.includes('default_cover.jpg'))
                    ? (coverArt.src.startsWith('data:') || coverArt.src.startsWith('blob:') || coverArt.src.startsWith('/')
                        ? coverArt.src
                        : ('/api/cover?yt_thumb=' + encodeURIComponent(coverArt.src) + '&q=' + encodeURIComponent(((document.getElementById('track-title')?.textContent || '') + ' ' + (document.getElementById('track-artist')?.textContent || '')).trim())))
                    : null);
                pendingImage = null;
                if (toLoad) {
                    loadImage(toLoad);
                }
            }
        } catch(e) {
            console.warn('Kawarp init error:', e);
        }
    }

    function startBeatLoop() {
        if (animId !== null || !isRunning || document.hidden) return;
        function loop() {
            if (!kawarp || !isRunning || document.hidden) {
                animId = null;
                return;
            }
            const isPlaying = typeof audioPlayer !== 'undefined' && !audioPlayer.paused;
            let targetWarp = 0.85;
            let targetSpeed = Math.max(0.1, Math.min(5.0, 0.24 * userSpeedScale));
            if (isPlaying) {
                const t = performance.now() * 0.001;
                const rPulse = (Math.sin(t * 3.8) * 0.5 + 0.5) * 0.25;
                beatPulse = Math.max(beatPulse, rPulse);
                targetWarp = Math.min(0.92, 0.86 + beatPulse * 0.045);
                targetSpeed = Math.max(0.1, Math.min(5.0, (0.72 + beatPulse * 0.14) * userSpeedScale));
                beatPulse *= 0.94;
            } else {
                beatPulse *= 0.88;
                if (beatPulse < 0.005) beatPulse = 0;
            }

            // Smoothly damp warpIntensity & animationSpeed so pausing never causes a visual jerk
            currentWarp += (targetWarp - currentWarp) * 0.05;
            currentSpeed += (targetSpeed - currentSpeed) * 0.05;
            kawarp.warpIntensity = currentWarp;
            kawarp.animationSpeed = currentSpeed;

            if (!isPlaying && beatPulse === 0 && Math.abs(targetWarp - currentWarp) < 0.0008 && Math.abs(targetSpeed - currentSpeed) < 0.001) {
                currentWarp = targetWarp;
                currentSpeed = targetSpeed;
                kawarp.warpIntensity = currentWarp;
                kawarp.animationSpeed = currentSpeed;
                animId = null;
                return;
            }
            animId = requestAnimationFrame(loop);
        }
        animId = requestAnimationFrame(loop);
    }

    function loadImage(url) {
        if (!url) return;
        if (!kawarp) {
            pendingImage = url;
            return;
        }
        if (url === currentImage) return;
        currentImage = url;
        setHighlightClamp(0);
        try {
            kawarp.loadImage(url).catch(e => {
                console.warn('Kawarp loadImage failed:', e);
            });
        } catch(e) {}
    }

    function applyCanvasFilter() {
        if (!canvas) canvas = document.getElementById('webgl-shader-canvas');
        if (!canvas) return;
        const mult = userBrightnessScale;
        if (!lastClampAmount || lastClampAmount <= 0.001) {
            canvas.style.filter = `blur(14px) brightness(${(0.76 * mult).toFixed(3)})`;
            if (kawarp) kawarp.tintIntensity = 0.20;
            return;
        }
        const lum = typeof lastHighlightLum === 'number' ? lastHighlightLum : 0.88;
        const bright = window.AxioArtworkBrightness
            ? window.AxioArtworkBrightness.brightnessForHighlight(lum, Math.min(1, lastClampAmount * 0.75))
            : Math.max(0.38, 1 - lastClampAmount * 0.48);
        canvas.style.filter = `blur(14px) brightness(${(bright * 0.78 * mult).toFixed(3)}) saturate(1.08)`;
        if (kawarp) kawarp.tintIntensity = 0.30;
    }

    function setHighlightClamp(amount, highlightLum) {
        lastClampAmount = amount || 0;
        lastHighlightLum = typeof highlightLum === 'number' ? highlightLum : 0.88;
        applyCanvasFilter();
    }

    function setBrightnessScale(scale) {
        const parsed = Number(scale);
        userBrightnessScale = Number.isFinite(parsed) ? Math.max(0.35, Math.min(2.2, parsed)) : 1.0;
        applyCanvasFilter();
    }

    function setSpeedScale(scale) {
        const parsed = Number(scale);
        userSpeedScale = Number.isFinite(parsed) ? Math.max(0.25, Math.min(4.5, parsed)) : 1.0;
        if (kawarp) {
            const isPlaying = typeof audioPlayer !== 'undefined' && !audioPlayer.paused;
            const base = isPlaying ? 0.72 : 0.24;
            const nextSpeed = Math.max(0.1, Math.min(5.0, base * userSpeedScale));
            currentSpeed = nextSpeed;
            kawarp.animationSpeed = nextSpeed;
            if (isRunning && !document.hidden) startBeatLoop();
        }
    }

    function loadGradient(colors, angle = 135) {
        if (!kawarp || !Array.isArray(colors) || colors.length < 2) return;
        currentImage = null;
        try {
            kawarp.loadGradient(colors, angle);
        } catch(e) {}
    }

    function triggerBeat(intensity = 1.0) {
        beatPulse = Math.min(2.0, beatPulse + intensity * 0.8);
    }

    function start() {
        if (isDisabledByPrefs() || document.hidden) return;
        if (!kawarp) { init(); return; }
        kawarp.start();
        isRunning = true;
        startBeatLoop();
    }

    function stop() {
        if (kawarp) kawarp.stop();
        isRunning = false;
        if (animId !== null) {
            cancelAnimationFrame(animId);
            animId = null;
        }
    }

    window.addEventListener('resize', () => {
        if (isDisabledByPrefs()) {
            stop();
        } else {
            syncCanvasResolution();
            if (!isRunning && kawarp) start();
            else if (!kawarp) init();
        }
    }, { passive: true });

    window.addEventListener('axio:kawarp-ready', () => init(), { once: true });

    if (document.getElementById('webgl-shader-canvas')) {
        setTimeout(init, 10);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        window.addEventListener('load', init);
    }

    return {
        init,
        start,
        stop,
        wakeBeat: startBeatLoop,
        loadImage,
        loadGradient,
        setHighlightClamp,
        setBrightnessScale,
        setSpeedScale,
        triggerBeat,
        get instance() { return kawarp; }
    };
})();
let ytPlayer;
const audioPlayer = {
    _src: '',
    _queuedVid: null,
    _volume: 1,
    _playbackRate: 1,
    paused: true,
    readyState: 0,
    error: null,
    listeners: {},
    _mode: 'yt',
    _proxyDuration: 0,
    _realAudio: new Audio(),
    _ytBufferTimer: null,
    initRealAudio: function() {
        if (this._realAudioInitialized) return;
        this._realAudioInitialized = true;
        const events = ['play', 'pause', 'timeupdate', 'ended', 'waiting', 'playing', 'loadedmetadata', 'canplay', 'stalled', 'error'];
        events.forEach(e => {
            this._realAudio.addEventListener(e, () => {
                if (this._mode === 'local') {
                    this.readyState = this._realAudio.readyState || 0;
                    this.error = this._realAudio.error || null;
                    if (e === 'play' || e === 'playing') this.paused = false;
                    if (e === 'pause' || e === 'ended') this.paused = true;
                    this.dispatchEvent(e);
                }
            });
        });
    },
    addEventListener: function(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    },
    dispatchEvent: function(evt, data) {
        if (this.listeners[evt]) {
            this.listeners[evt].forEach(cb => {
                try {
                    cb(data);
                } catch(e) {
                    console.error('Error in listener for', evt, e);
                }
            });
        }
    },
    play: async function() {
        if (this._mode === 'local') {
            await this._realAudio.play().catch(e => console.warn('Local audio play error', e));
            this.paused = false;
            return Promise.resolve();
        }
        if (ytPlayer && ytPlayer.playVideo) ytPlayer.playVideo();
        this.paused = false;
        this.dispatchEvent('play');
        return Promise.resolve();
    },
    pause: function() {
        if (this._mode === 'local') {
            this._realAudio.pause();
            this.paused = true;
            return;
        }
        if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo();
        this.paused = true;
        this.dispatchEvent('pause');
    },
    load: function() { /* no-op */ },
    set src(val) {
        this.initRealAudio();
        this._src = val;
        this.error = null;
        this.readyState = 0;
        if (this._ytBufferTimer) { clearTimeout(this._ytBufferTimer); this._ytBufferTimer = null; }
        
        if (!val) {
            try { this._realAudio.pause(); } catch(e){}
            this._realAudio.removeAttribute('src');
            if (ytPlayer && ytPlayer.stopVideo) try { ytPlayer.stopVideo(); } catch(e){}
            return;
        }

        // Handle ANY direct audio stream URL (http, https, relative proxy path, or blob)
        if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/') || val.startsWith('blob:')) {
            this._mode = 'local';
            if (ytPlayer && ytPlayer.stopVideo) {
                try { ytPlayer.stopVideo(); } catch(e){}
            } else if (ytPlayer && ytPlayer.pauseVideo) {
                try { ytPlayer.pauseVideo(); } catch(e){}
            }
            this._realAudio.preload = 'auto';
            this._realAudio.src = val;
            this._realAudio.load();
            this.paused = true;
            return;
        }

        // Otherwise handle YouTube Video ID (e.g. 11-char ID like 'dQw4w9WgXcQ')
        this._mode = 'yt';
        try {
            this._realAudio.pause();
            this._realAudio.removeAttribute('src');
            this._realAudio.load();
        } catch(e){}

        if (ytPlayer && ytPlayer.loadVideoById && val) {
            ytPlayer.loadVideoById(val);
            this.paused = false;
            this.dispatchEvent('play');
        } else if (val) {
            this._queuedVid = val;
        }
    },
    get src() { return this._src; },
    get currentTime() { 
        if (this._mode === 'local') return this._realAudio.currentTime;
        if (!ytPlayer || !ytPlayer.getCurrentTime) return 0;
        const now = performance.now();
        if (!window._lastYtReadTime || now - window._lastYtReadTime > 150) {
            window._cachedYtTime = ytPlayer.getCurrentTime() || 0;
            window._lastYtReadTime = now;
        }
        if (this.paused) return window._cachedYtTime || 0;
        return (window._cachedYtTime || 0) + ((now - window._lastYtReadTime) / 1000);
    },
    set currentTime(val) { 
        if (this._mode === 'local') { this._realAudio.currentTime = val; return; }
        if (ytPlayer && ytPlayer.seekTo) ytPlayer.seekTo(val, true); 
    },
    get duration() {
        if (this._mode === 'local') return this._realAudio.duration || this._proxyDuration || 0;
        return ytPlayer && ytPlayer.getDuration ? ytPlayer.getDuration() : 0; 
    },
    get volume() { return this._volume; },
    set volume(val) {
        this._volume = val;
        this._realAudio.volume = val;
        if (ytPlayer && ytPlayer.setVolume) ytPlayer.setVolume(val * 100);
    },
    get playbackRate() { return this._playbackRate; },
    set playbackRate(val) {
        this._playbackRate = val;
        this._realAudio.playbackRate = val;
        if (ytPlayer && ytPlayer.setPlaybackRate) ytPlayer.setPlaybackRate(val);
    }
};

async function handleIframePlaybackError(vid, errorCode) {
    console.warn(`[YouTube IFrame] Error ${errorCode} on video ${vid}. Attempting high-speed stream fallback.`);
    if (!vid) return;
    const savedTime = audioPlayer.currentTime || 0;
    try {
        const res = await fetch(`/api/stream?id=${encodeURIComponent(vid)}&refresh=true`);
        if (res.ok) {
            const streamData = await res.json();
            if (streamData && streamData.url) {
                const targetUrl = streamData.requires_proxy === false ? streamData.url : '/api/proxy_stream?url=' + encodeURIComponent(streamData.url);
                if (savedTime > 2) {
                    const seekOnce = () => {
                        if (audioPlayer._mode === 'local' && audioPlayer._realAudio) {
                            try { audioPlayer._realAudio.currentTime = savedTime; } catch(_) {}
                        }
                        audioPlayer._realAudio.removeEventListener('loadedmetadata', seekOnce);
                    };
                    audioPlayer._realAudio.addEventListener('loadedmetadata', seekOnce);
                }
                audioPlayer.src = targetUrl;
                audioPlayer.play().catch(e => console.warn("Fallback play error:", e));
                return;
            }
        }
    } catch (e) {
        console.error("IFrame fallback stream error:", e);
    }
    audioPlayer.dispatchEvent('error');
}

window.onYouTubeIframeAPIReady = function() {
    ytPlayer = new YT.Player('youtube-player', {
        height: '200',
        width: '200',
        videoId: '',
        playerVars: {
            'playsinline': 1,
            'controls': 0,
            'disablekb': 1,
            'autoplay': 1,
            'origin': window.location.origin
        },
        events: {
            'onReady': () => { 
                audioPlayer.readyState = 4; 
                if (audioPlayer._queuedVid) {
                    const qVid = audioPlayer._queuedVid;
                    audioPlayer._queuedVid = null;
                    ytPlayer.loadVideoById(qVid);
                    audioPlayer.paused = false;
                    audioPlayer.dispatchEvent('play');
                }
            },
            'onStateChange': onPlayerStateChange,
            'onError': (e) => { 
                const errCode = e ? e.data : 0;
                console.warn('[YouTube IFrame Player onError]:', errCode);
                if (errCode === 101 || errCode === 150 || errCode === 100 || errCode === 2) {
                    if (typeof handleIframePlaybackError === 'function') {
                        handleIframePlaybackError(currentVideoId, errCode);
                        return;
                    }
                }
                audioPlayer.dispatchEvent('error'); 
            }
        }
    });
};

// Scroll Listener for Top Bar
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.screen-view').forEach(screen => {
        let topBarScrollTimeout;
        screen.addEventListener('scroll', () => {
            if (!screen.classList.contains('active-screen')) return;
            const topBar = document.getElementById('top-bar-wrapper');
            if (topBar) {
                if (topBarScrollTimeout) return;
                topBarScrollTimeout = requestAnimationFrame(() => {
                    const st = screen.scrollTop;
                    topBar.style.transform = st > 50 ? 'translateY(-4px)' : 'translateY(0)';
                    topBarScrollTimeout = null;
                });
            }
        }, {passive: true});
    });
});
if (window.YT && window.YT.Player) {
    window.onYouTubeIframeAPIReady();
}

let timeupdateInterval = null;
function onPlayerStateChange(event) {
    if (audioPlayer._mode !== 'yt') return;
    if (event.data == YT.PlayerState.PLAYING) {
        if (audioPlayer._ytBufferTimer) { clearTimeout(audioPlayer._ytBufferTimer); audioPlayer._ytBufferTimer = null; }
        audioPlayer.paused = false;
        audioPlayer.readyState = 4;
        audioPlayer.dispatchEvent('play');
        audioPlayer.dispatchEvent('playing');
        audioPlayer.dispatchEvent('loadedmetadata');
        if (timeupdateInterval) clearInterval(timeupdateInterval);
        timeupdateInterval = setInterval(() => {
            if (audioPlayer._mode === 'yt' && !audioPlayer.paused) {
                audioPlayer.dispatchEvent('timeupdate');
            }
        }, 150);
    } else if (event.data == YT.PlayerState.PAUSED) {
        if (audioPlayer._ytBufferTimer) { clearTimeout(audioPlayer._ytBufferTimer); audioPlayer._ytBufferTimer = null; }
        audioPlayer.paused = true;
        if (timeupdateInterval) { clearInterval(timeupdateInterval); timeupdateInterval = null; }
        audioPlayer.dispatchEvent('pause');
    } else if (event.data == YT.PlayerState.ENDED) {
        if (audioPlayer._ytBufferTimer) { clearTimeout(audioPlayer._ytBufferTimer); audioPlayer._ytBufferTimer = null; }
        audioPlayer.paused = true;
        if (timeupdateInterval) { clearInterval(timeupdateInterval); timeupdateInterval = null; }
        audioPlayer.dispatchEvent('ended');
    } else if (event.data == YT.PlayerState.BUFFERING) {
        audioPlayer.readyState = 2;
        if (audioPlayer._ytBufferTimer) clearTimeout(audioPlayer._ytBufferTimer);
        audioPlayer._ytBufferTimer = setTimeout(() => {
            audioPlayer._ytBufferTimer = null;
            if (audioPlayer._mode === 'yt' && typeof ytPlayer?.getPlayerState === 'function' && ytPlayer.getPlayerState() === YT.PlayerState.BUFFERING) {
                audioPlayer.dispatchEvent('stalled');
            }
        }, 7000);
    }
}
// ------------------------------------------
        const playPauseBtn = document.getElementById('play-pause-btn');
        const songSearchInput = document.getElementById('song-search');
        const searchBtn = document.getElementById('search-btn');
        const lyricsContainer = document.getElementById('lyrics-container');
        
        // Wrap lyrics container for horizontal sliding (Focus Mode trick) without fighting JS Y-transforms
        const lyricsWrapper = document.createElement('div');
        lyricsWrapper.id = 'lyrics-wrapper';
        lyricsContainer.parentNode.insertBefore(lyricsWrapper, lyricsContainer);
        lyricsWrapper.appendChild(lyricsContainer);
        const coverArt = document.getElementById('cover-art');
        const coverArtContainer = document.getElementById('cover-art-container');
        const backgroundLayer = document.getElementById('background-layer');
        const progressContainer = document.getElementById('progress-container');
        const progressBar = document.getElementById('progress-bar');
        const currentTimeEl = document.getElementById('current-time');
        const durationEl = document.getElementById('duration');
        const rightPanel = document.getElementById('right-panel');
        const trackTitleEl = document.getElementById('track-title');
        const trackArtistEl = document.getElementById('track-artist');
        
        const homeScreen = document.getElementById('home-screen');
        const playerScreen = document.getElementById('player-screen');

        // Fix z-index stacking context issue by moving controls to root
        const topControls = document.getElementById('top-right-controls');
        if (topControls) document.body.appendChild(topControls);

// queue-panel is now placed directly at body level in HTML — no move needed


        // ── IndexedDB Offline Storage Setup ──
        let db;
        const dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open('AxioTuneDB', 1);
            request.onerror = (e) => reject('IndexedDB error: ' + e.target.error);
            request.onsuccess = (e) => {
                db = e.target.result;
                resolve(db);
                loadDownloadedSongs(); // Load UI once ready
            };
            request.onupgradeneeded = (e) => {
                const upgradeDb = e.target.result;
                if (!upgradeDb.objectStoreNames.contains('downloads')) {
                    // id is the youtube videoId
                    upgradeDb.createObjectStore('downloads', { keyPath: 'id' });
                }
            };
        });

        // Save a song to IndexedDB
        async function saveDownloadedSong(songMeta, blob) {
            await dbPromise;
            return new Promise((resolve, reject) => {
                const tx = db.transaction('downloads', 'readwrite');
                const store = tx.objectStore('downloads');
                const record = {
                    id: songMeta.id,
                    title: songMeta.title,
                    artist: songMeta.artist || songMeta.uploader,
                    cover: songMeta.thumbnail || songMeta.cover,
                    blob: blob,
                    savedAt: Date.now()
                };
                store.put(record);
                tx.oncomplete = () => {
                    showToast('Saved offline: ' + record.title);
                    loadDownloadedSongs();
                    resolve();
                };
                tx.onerror = () => reject(tx.error);
            });
        }

        // Get all downloaded songs
        async function getDownloadedSongs() {
            await dbPromise;
            return new Promise((resolve, reject) => {
                const tx = db.transaction('downloads', 'readonly');
                const store = tx.objectStore('downloads');
                const request = store.getAll();
                request.onsuccess = () => resolve(request.result || []);
                request.onerror = () => reject(request.error);
            });
        }

        // Fast single-track lookup without decoding every cached audio blob
        async function getDownloadedSongById(id) {
            if (!id) return null;
            await dbPromise;
            return new Promise((resolve) => {
                try {
                    const tx = db.transaction('downloads', 'readonly');
                    const store = tx.objectStore('downloads');
                    const request = store.get(id);
                    request.onsuccess = () => resolve(request.result || null);
                    request.onerror = () => resolve(null);
                } catch (_) {
                    resolve(null);
                }
            });
        }
        
        // Remove downloaded song
        async function deleteDownloadedSong(id) {
            await dbPromise;
            return new Promise((resolve, reject) => {
                const tx = db.transaction('downloads', 'readwrite');
                const store = tx.objectStore('downloads');
                store.delete(id);
                tx.oncomplete = () => {
                    loadDownloadedSongs();
                    resolve();
                };
                tx.onerror = () => reject(tx.error);
            });
        }
        window.deleteDownloadedSong = deleteDownloadedSong;

        // ── Offline Mode ──
        function updateNetworkStatus() {
            if (!navigator.onLine) {
                showToast('Device is offline. Using local cache.');
                // Removed aggressive redirects that break local testing
            } else {
                document.body.classList.remove('offline-mode');
                showToast('Back online!');
            }
        }
        window.addEventListener('online', updateNetworkStatus);
        window.addEventListener('offline', updateNetworkStatus);
        
        // Initial check on load
        setTimeout(updateNetworkStatus, 500);
        let lyricsData = [];
        let wordElements = [];
        let lineElements = [];
        let targetY = 0;
        let currentY = 0;
        let scrollVelY = 0;
        let isDraggingProgress = false;
        let activeLineIndex = -1;
        let isSongLoaded = false; // Robust flag to track if any song has been loaded
        let currentVideoId = null;
        let streamRefreshInProgress = false;

        // Helper function to build srcset for responsive images safely
        function buildSrcset(thumbnails) {
            if (!thumbnails || !Array.isArray(thumbnails)) return '';
            return thumbnails.map(t => `${t.url} ${t.width}w`).join(', ');
        }

        // ── NEW FEATURE STATE ──
        // Shuffle / Repeat
        let isShuffled = false;
        let repeatMode = 0; // 0=off, 1=all, 2=one
        let originalQueue = []; // backup for un-shuffle

        // Liked songs & playlists (persisted in localStorage)
        const LIKED_KEY = 'liked_songs_v1';
        const PLAYLISTS_KEY = 'playlists_v1';
        let currentSongMeta = null; // { title, artist, cover } for the currently playing song

        let backendLikedSongs = [];
        let backendPlaylists = [];
        let backendYtPlaylists = [];

        function getLikedSongs() {
            if (backendLikedSongs && backendLikedSongs.length > 0) return backendLikedSongs;
            try {
                const local = JSON.parse(localStorage.getItem('liked_songs') || '[]');
                if (local.length > 0) {
                    backendLikedSongs = local;
                    return local;
                }
            } catch(e) {}
            return [];
        }

        function saveLikedSongs(arr) {
            backendLikedSongs = arr;
            try {
                localStorage.setItem('liked_songs', JSON.stringify(arr));
            } catch(e) {}
        }

        function getPlaylists() {
            if (backendPlaylists && backendPlaylists.length > 0) return backendPlaylists;
            try {
                const local = JSON.parse(localStorage.getItem('playlists') || '[]');
                if (local.length > 0) {
                    backendPlaylists = local;
                    return local;
                }
            } catch(e) {}
            return [];
        }

        function savePlaylists(arr) {
            backendPlaylists = arr;
            try {
                localStorage.setItem('playlists', JSON.stringify(arr));
            } catch(e) {}
        }

        async function fetchLibraryData() {
            try {
                const resL = await fetch('/api/library/likes');
                if (resL.ok) {
                    const data = await resL.json();
                    if (data.results && data.results.length > 0) {
                        backendLikedSongs = data.results;
                        saveLikedSongs(data.results);
                    }
                }
                const resP = await fetch('/api/library/playlists');
                if (resP.ok) {
                    const data = await resP.json();
                    if (data.playlists) {
                        const localPlaylists = getPlaylists();
                        const merged = [];

                        // 1. Process backend playlists
                        data.playlists.forEach(bp => {
                            const localMatch = localPlaylists.find(lp => lp.id == bp.id || (lp.name && bp.name && lp.name.trim().toLowerCase() === bp.name.trim().toLowerCase()));
                            const localSongs = (localMatch && Array.isArray(localMatch.songs)) ? localMatch.songs : [];
                            const backendSongs = Array.isArray(bp.songs) ? bp.songs : [];

                            const songMap = new Map();
                            backendSongs.forEach(s => {
                                const k = s.id || s.videoId || s.title;
                                if (k) songMap.set(k, s);
                            });

                            // Preserve any songs saved locally that backend missed
                            localSongs.forEach(s => {
                                const k = s.id || s.videoId || s.title;
                                if (k && !songMap.has(k)) {
                                    songMap.set(k, s);
                                    if (bp.id) {
                                        fetch(`/api/library/playlists/${bp.id}/tracks`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({
                                                video_id: s.id || s.videoId || '',
                                                title: s.title || '',
                                                artist: s.artist || '',
                                                cover: s.cover || s.thumbnail || ''
                                            })
                                        }).catch(() => {});
                                    }
                                }
                            });

                            bp.songs = Array.from(songMap.values());
                            if (localMatch && localMatch.customCover && !bp.customCover) {
                                bp.customCover = localMatch.customCover;
                            }
                            merged.push(bp);
                        });

                        // 2. Keep local-only playlists and sync them
                        localPlaylists.forEach(lp => {
                            const inMerged = merged.some(m => m.id == lp.id || (m.name && lp.name && m.name.trim().toLowerCase() === lp.name.trim().toLowerCase()));
                            if (!inMerged) {
                                merged.push(lp);
                                fetch('/api/library/playlists', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ name: lp.name })
                                }).then(r => r.json()).then(d => {
                                    if (d.id) {
                                        lp.id = d.id;
                                        (lp.songs || []).forEach(s => {
                                            fetch(`/api/library/playlists/${d.id}/tracks`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({
                                                    video_id: s.id || s.videoId || '',
                                                    title: s.title || '',
                                                    artist: s.artist || '',
                                                    cover: s.cover || s.thumbnail || ''
                                                })
                                            }).catch(() => {});
                                        });
                                        savePlaylists(merged);
                                    }
                                }).catch(() => {});
                            }
                        });

                        backendPlaylists = merged;
                        savePlaylists(merged);
                    }
                }
                try {
                    const resYt = await fetch('/api/library/yt_playlists');
                    if (resYt.ok) {
                        const dataYt = await resYt.json();
                        if (dataYt.playlists && dataYt.playlists.length > 0) {
                            backendYtPlaylists = dataYt.playlists;
                        }
                    }
                } catch(e) {}
            } catch(e) { console.error('Library sync error', e); }
            if (typeof renderFullLibrary === 'function') renderFullLibrary();
        }
        // Fetch library on load
        fetchLibraryData();

        function isSongLiked(title, artist) {
            return getLikedSongs().some(s => s.title === title && s.artist === artist);
        }

        async function downloadAndSaveSong(songMeta, triggerFileSave = false) {
            if(!songMeta || !songMeta.id) return;
            const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(songMeta.title || 'Track') : (songMeta.title || 'Track');
            const cleanFileName = ((songMeta.title || 'AxioTune_Track').replace(/[\\/:*?"<>|]/g, '').trim() || 'AxioTune_Track') + '.m4a';
            const progressContainer = document.getElementById('download-progress-container');
            let progressEl = null;
            try {
                const existing = await getDownloadedSongById(songMeta.id);
                if (existing && existing.blob) {
                    if (triggerFileSave) {
                        const url = URL.createObjectURL(existing.blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = cleanFileName;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(() => URL.revokeObjectURL(url), 4000);
                        showToast('Downloaded: ' + (songMeta.title || 'Track'));
                    } else {
                        showToast('Already saved offline: ' + (songMeta.title || 'Track'));
                    }
                    return;
                }

                progressEl = document.createElement('div');
                progressEl.style.cssText = 'background:rgba(24,24,28,0.92);backdrop-filter:blur(12px);color:white;padding:10px 15px;border-radius:10px;font-size:0.9rem;border:1px solid rgba(255,255,255,0.14);display:flex;align-items:center;gap:10px;';
                progressEl.innerHTML = `<div class="spinner" style="width:16px;height:16px;border:2px solid rgba(255,255,255,0.2);border-top-color:var(--accent);border-radius:50%;animation:glassSpin 0.8s linear infinite;"></div> Downloading ${safeTitle}...`;
                if(progressContainer) progressContainer.appendChild(progressEl);

                const res = await fetch(`/api/download?id=${encodeURIComponent(songMeta.id)}&title=${encodeURIComponent(songMeta.title || 'Track')}`);
                if(!res.ok) throw new Error(`Download failed (${res.status})`);
                const blob = await res.blob();
                if (!blob || blob.size === 0) throw new Error("Empty download");
                await saveDownloadedSong(songMeta, blob);

                if (triggerFileSave) {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = cleanFileName;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(url), 4000);
                }

                if (progressEl) {
                    progressEl.innerHTML = `<svg viewBox="0 0 24 24" style="fill:#30d158;width:18px;height:18px;"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Saved: ${safeTitle}`;
                    setTimeout(() => progressEl.remove(), 3000);
                }
            } catch (err) {
                console.error("Download failed:", err);
                showToast('Download failed: ' + (songMeta.title || 'Track'));
                if (progressEl) {
                    progressEl.innerHTML = `<svg viewBox="0 0 24 24" style="fill:#ff453a;width:18px;height:18px;"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg> Failed: ${safeTitle}`;
                    setTimeout(() => progressEl.remove(), 4000);
                }
            }
        }

        function toggleLike(songObjOverride = null) {
            const targetSong = songObjOverride || currentSongMeta;
            if (!targetSong) return;
            const liked = getLikedSongs();
            const idx = liked.findIndex(s => s.title === targetSong.title && s.artist === targetSong.artist);
            
            let isLiking = false;
            if (idx === -1) {
                liked.unshift({ ...targetSong, likedAt: new Date().toISOString() });
                isLiking = true;
                if (!songObjOverride || (currentSongMeta && currentSongMeta.title === targetSong.title)) setLikeUI(true);
                showToast('Added to Liked Songs  ');
                // Auto-download disabled
            } else {
                liked.splice(idx, 1);
                if (!songObjOverride || (currentSongMeta && currentSongMeta.title === targetSong.title)) setLikeUI(false);
                showToast('Removed from Liked Songs');
            }
            saveLikedSongs(liked);
            
            // Backend sync
            fetch('/api/library/likes/toggle', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    video_id: targetSong.videoId || targetSong.id || '',
                    title: targetSong.title,
                    artist: targetSong.artist,
                    cover: targetSong.cover || ''
                })
            }).catch(e => console.error(e));
        }

        function setLikeUI(isLiked) {
            const likeBtn = document.getElementById('like-btn');
            const miniLikeBtn = document.getElementById('mini-like-btn');
            const filledHeart = '<svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
            const emptyHeart = '<svg viewBox="0 0 24 24"><path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55l-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z"/></svg>';
            if (likeBtn) {
                likeBtn.innerHTML = isLiked ? filledHeart : emptyHeart;
                likeBtn.classList.toggle('liked', isLiked);
            }
            if (miniLikeBtn) {
                miniLikeBtn.innerHTML = isLiked ? filledHeart : emptyHeart;
                miniLikeBtn.classList.toggle('liked', isLiked);
            }
            const starSvg = isLiked 
                ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="#ffd700" stroke="#ffd700" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>'
                : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
            ['player-star-btn', 'mch-star-btn'].forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.classList.toggle('active', isLiked);
                    el.innerHTML = starSvg;
                }
            });
        }

        function syncBitChordMobileHeader(title, artist, cover) {
            const mchTitle = document.getElementById('mch-title');
            const mchArtist = document.getElementById('mch-artist');
            const mchCover = document.getElementById('mch-cover');
            if (mchTitle && title) mchTitle.textContent = title;
            if (mchArtist && artist) mchArtist.textContent = artist;
            if (mchCover && cover) mchCover.src = cover;
        }
        window.syncBitChordMobileHeader = syncBitChordMobileHeader;

        // Like button click
        document.getElementById('like-btn')?.addEventListener('click', () => toggleLike());
        
        document.getElementById('download-btn')?.addEventListener('click', () => {
            if (!currentSongMeta || !currentSongMeta.id) return;
            downloadAndSaveSong(currentSongMeta, true);
        });

        // ── ── ── SHUFFLE ── ── ──        // ── SHUFFLE ──
        function toggleShuffle() {
            isShuffled = !isShuffled;
            const shuffleBtn = document.getElementById('shuffle-btn');
            shuffleBtn?.classList.toggle('active', isShuffled);
            const qShuffleBtn = document.getElementById('queue-shuffle-btn');
            qShuffleBtn?.classList.toggle('active', isShuffled);
            if (isShuffled) {
                originalQueue = [...queueList];
                // Fisher-Yates shuffle, keep current song at front
                const current = queueList[currentQueueIndex];
                const rest = queueList.filter((_, i) => i !== currentQueueIndex);
                for (let i = rest.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [rest[i], rest[j]] = [rest[j], rest[i]];
                }
                queueList = [current, ...rest];
                currentQueueIndex = 0;
                renderQueue();
                showToast('Shuffle ON');
            } else {
                queueList = [...originalQueue];
                renderQueue();
                showToast('Shuffle OFF');
            }
            if (typeof updateQueueControlsState === 'function') updateQueueControlsState();
        }
        window.toggleShuffle = toggleShuffle;

        const shuffleBtn = document.getElementById('shuffle-btn');
        shuffleBtn?.addEventListener('click', toggleShuffle);

        // ── ── ── REPEAT ── ── ──
        const repeatBtn = document.getElementById('repeat-btn');
        const repeatSVG_off = '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>';
        const repeatSVG_all = '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>';
        const repeatSVG_one = '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>';
        window.cycleRepeatMode = function(e) {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            repeatMode = (repeatMode + 1) % 3;
            const btn = document.getElementById('repeat-btn');
            if (btn) {
                btn.classList.remove('active', 'repeat-one');
                if (repeatMode === 0) btn.innerHTML = repeatSVG_off;
                else if (repeatMode === 1) { btn.classList.add('active'); btn.innerHTML = repeatSVG_all; }
                else { btn.classList.add('active', 'repeat-one'); btn.innerHTML = repeatSVG_one; }
            }
            if (repeatMode === 0) showToast('Repeat OFF');
            else if (repeatMode === 1) showToast('Repeat ALL');
            else showToast('Repeat ONE');
            if (typeof updateQueueControlsState === 'function') updateQueueControlsState();
        };
        repeatBtn?.addEventListener('click', window.cycleRepeatMode);

        // ── TOAST NOTIFICATION ──
        function showToast(msg) {
            if (window.innerWidth <= 768 && (msg.includes('Lyrics Active') || msg.includes('YouTube Official'))) return;
            let t = document.getElementById('toast-notif');
            if (!t) {
                t = document.createElement('div');
                t.id = 'toast-notif';
                t.style.cssText = 'position:fixed;bottom:130px;left:50%;transform:translate(-50%,0);background:rgba(30,20,50,0.9);backdrop-filter:blur(20px);color:white;padding:10px 22px;border-radius:30px;font-size:0.9rem;font-weight:600;z-index:99999;pointer-events:none;opacity:0;transition:opacity 0.3s;border:1px solid rgba(255,255,255,0.15);box-shadow:0 10px 30px rgba(0,0,0,0.4);';
                document.body.appendChild(t);
            }
            t.textContent = msg;
            t.style.opacity = '1';
            clearTimeout(t._timer);
            t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2000);
        }

        // ── LIBRARY SCREEN LOGIC (Modern Apple / BitChord Spec) ──
        let activeLibraryTab = 'all';

        function showLibrary() {
            if (playerScreen.classList.contains('active-screen') && isSongLoaded) {
                triggerFlipAnimation(coverArtContainer, miniCover, () => { coverArtContainer.style.opacity = '1'; });
            }
            if (isSongLoaded) miniPlayer.classList.remove('hidden-mini');
            showScreenExcept('library-screen');
            requestAnimationFrame(() => renderFullLibrary());
        }

        function renderFullLibrary() {
            renderLikedSongs();
            renderPlaylists();
            renderArtists();
            loadDownloadedSongs();
            updateLibraryStats();
        }

        async function updateLibraryStats() {
            const liked = getLikedSongs();
            const localPlaylists = getPlaylists();
            const ytPlaylists = backendYtPlaylists || [];
            const totalPlaylists = localPlaylists.length + ytPlaylists.length;
            const downloads = typeof getDownloadedSongs === 'function' ? await getDownloadedSongs() : [];

            const metaSubtitle = document.getElementById('lib-meta-subtitle');
            if (metaSubtitle) {
                metaSubtitle.textContent = `${liked.length} liked · ${totalPlaylists} playlist${totalPlaylists !== 1 ? 's' : ''}`;
            }

            const heroLikedCount = document.getElementById('lib-hero-liked-count');
            if (heroLikedCount) heroLikedCount.textContent = `${liked.length} song${liked.length !== 1 ? 's' : ''}`;

            const heroDownloadCount = document.getElementById('lib-hero-download-count');
            if (heroDownloadCount) heroDownloadCount.textContent = `${downloads.length} track${downloads.length !== 1 ? 's' : ''}`;
        }

        window.switchLibTab = function(tabName, clickedBtn) {
            activeLibraryTab = tabName;
            const pills = document.querySelectorAll('.lib-filter-pill');
            pills.forEach(p => {
                if (p.getAttribute('data-tab') === tabName) {
                    p.classList.add('active');
                } else {
                    p.classList.remove('active');
                }
            });

            const panels = {
                'all': document.getElementById('lib-panel-all'),
                'playlists': document.getElementById('lib-panel-playlists'),
                'liked': document.getElementById('lib-panel-liked'),
                'artists': document.getElementById('lib-panel-artists'),
                'downloads': document.getElementById('lib-panel-downloads')
            };

            Object.keys(panels).forEach(key => {
                if (panels[key]) {
                    panels[key].style.display = (key === tabName) ? 'block' : 'none';
                }
            });

            const heroGrid = document.getElementById('lib-hero-grid');
            if (heroGrid) {
                heroGrid.style.display = (tabName === 'all') ? 'grid' : 'none';
            }

            // Clear search filter input on tab switch
            const filterInput = document.getElementById('lib-filter-input');
            if (filterInput && filterInput.value) {
                filterInput.value = '';
                filterLibraryContent('');
            }

            if (tabName === 'all') renderFullLibrary();
            else if (tabName === 'playlists') renderPlaylists();
            else if (tabName === 'liked') renderLikedSongs();
            else if (tabName === 'artists') renderArtists();
            else if (tabName === 'downloads') loadDownloadedSongs();
        };

        window.filterLibraryContent = function(query) {
            const q = (query || '').toLowerCase().trim();
            
            // Filter track rows
            document.querySelectorAll('#library-screen .lib-track-row').forEach(row => {
                const title = (row.querySelector('.lib-track-title')?.textContent || '').toLowerCase();
                const artist = (row.querySelector('.lib-track-artist')?.textContent || '').toLowerCase();
                row.style.display = (!q || title.includes(q) || artist.includes(q)) ? 'flex' : 'none';
            });

            // Filter playlist cards
            document.querySelectorAll('#library-screen .lib-playlist-card').forEach(card => {
                const title = (card.querySelector('.lib-pl-title')?.textContent || '').toLowerCase();
                card.style.display = (!q || title.includes(q)) ? 'flex' : 'none';
            });

            // Filter artist cards
            document.querySelectorAll('#library-screen .lib-artist-card').forEach(card => {
                const name = (card.querySelector('.lib-artist-name')?.textContent || '').toLowerCase();
                card.style.display = (!q || name.includes(q)) ? 'flex' : 'none';
            });
        };

        function renderLikedSongs() {
            const listEl = document.getElementById('liked-songs-list');
            const overviewEl = document.getElementById('liked-overview-list');
            const liked = getLikedSongs();
            
            const likedCountLabel = document.getElementById('liked-count-label');
            if (likedCountLabel) likedCountLabel.textContent = `${liked.length} Song${liked.length !== 1 ? 's' : ''}`;

            if (liked.length === 0) {
                const emptyHtml = `
                    <div class="lib-empty-state">
                        <svg viewBox="0 0 24 24" class="lib-empty-icon"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                        <div class="lib-empty-title">No Liked Songs Yet</div>
                        <div class="lib-empty-desc">Tap the heart icon while playing any song to save it here for instant access.</div>
                    </div>
                `;
                if (listEl) listEl.innerHTML = emptyHtml;
                if (overviewEl) overviewEl.innerHTML = emptyHtml;
                return;
            }

            const buildRow = (song, idx) => {
                const vid = song.videoId || song.id || '';
                const coverUrl = song.cover || song.thumbnail || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : 'default_cover.jpg');
                const row = document.createElement('div');
                row.className = 'lib-track-row';
                row.innerHTML = `
                    <div class="lib-track-idx">${idx + 1}</div>
                    <img src="${coverUrl}" class="lib-track-cover" onerror="this.src='default_cover.jpg'" alt="${song.title}">
                    <div class="lib-track-info">
                        <div class="lib-track-title">${song.title}</div>
                        <div class="lib-track-artist">${song.artist || 'Unknown Artist'}</div>
                    </div>
                    <div class="lib-track-actions">
                        <button class="lib-track-btn liked" title="Remove from Liked" onclick="event.stopPropagation(); window.toggleLikeFromLib('${vid}', '${encodeURIComponent(song.title)}')">
                            <svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                        </button>
                    </div>
                `;
                row.addEventListener('click', () => {
                    queueList.length = 0;
                    liked.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.videoId || s.id || '' }));
                    currentQueueIndex = idx;
                    window._preserveQueue = true;
                    renderQueue();
                    window._forceQueueSong = { videoId: vid, title: song.title, artist: song.artist, cover: coverUrl };
                    songSearchInput.value = `${song.title} ${song.artist}`.trim();
                    searchBtn.click();
                    showToast(`▶ Playing: ${song.title}`);
                });
                return row;
            };

            if (listEl) {
                listEl.innerHTML = '';
                liked.forEach((song, idx) => listEl.appendChild(buildRow(song, idx)));
            }
            if (overviewEl) {
                overviewEl.innerHTML = '';
                liked.slice(0, 6).forEach((song, idx) => overviewEl.appendChild(buildRow(song, idx)));
            }
        }

        window.toggleLikeFromLib = function(videoId, encodedTitle) {
            const title = decodeURIComponent(encodedTitle);
            const liked = getLikedSongs();
            const idx = liked.findIndex(s => s.title === title || (videoId && (s.videoId === videoId || s.id === videoId)));
            if (idx !== -1) {
                liked.splice(idx, 1);
                saveLikedSongs(liked);
                if (videoId) {
                    fetch('/api/library/likes/toggle', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ video_id: videoId, title, artist: '', cover: '' })
                    }).catch(() => {});
                }
                renderLikedSongs();
                updateLibraryStats();
                if (currentSongMeta && currentSongMeta.title === title) setLikeUI(false);
                showToast('Removed from Liked Songs');
            }
        };

        
        // ── DYNAMIC DETERMINISTIC PLAYLIST ARTWORK & ATMOSPHERIC SURFACE ENGINE ──
        const PLAYLIST_GRADIENTS = [
            { bg: 'linear-gradient(145deg, #27222c 0%, #141219 100%)' }, // Smoked Obsidian
            { bg: 'linear-gradient(145deg, #321d24 0%, #170d12 100%)' }, // Deep Rosewood
            { bg: 'linear-gradient(145deg, #1b2736 0%, #0e141d 100%)' }, // Midnight Slate
            { bg: 'linear-gradient(145deg, #1a2c27 0%, #0d1614 100%)' }, // Smoked Pine
            { bg: 'linear-gradient(145deg, #252236 0%, #12111d 100%)' }, // Twilight Ink
            { bg: 'linear-gradient(145deg, #2f251d 0%, #17120e 100%)' }, // Warm Espresso
            { bg: 'linear-gradient(145deg, #27272c 0%, #131317 100%)' }, // Graphite Titanium
            { bg: 'linear-gradient(145deg, #1d292d 0%, #0e1518 100%)' }  // Nordic Mist
        ];

        function getPlaylistDeterministicGradient(seedStr) {
            let hash = 0;
            const str = String(seedStr || 'Playlist');
            for (let i = 0; i < str.length; i++) {
                hash = (hash << 5) - hash + str.charCodeAt(i);
                hash |= 0;
            }
            const idx = Math.abs(hash) % PLAYLIST_GRADIENTS.length;
            return PLAYLIST_GRADIENTS[idx];
        }
        window.getPlaylistDeterministicGradient = getPlaylistDeterministicGradient;

        function isValidSongCover(cover, id) {
            if (!cover || typeof cover !== 'string') return false;
            if (cover.includes('default_cover.jpg') || cover.includes('example.com')) return false;
            if (cover.startsWith('data:image/') || cover.startsWith('http://') || cover.startsWith('https://')) {
                return true;
            }
            return false;
        }

        function getPlaylistFallbackHTML(seed, initial) {
            const grad = getPlaylistDeterministicGradient(seed);
            const safeLetter = typeof escapeHtml === 'function'
                ? escapeHtml((initial || String(seed).trim().charAt(0) || 'P').toUpperCase())
                : ((initial || String(seed).trim().charAt(0) || 'P').toUpperCase());
            return `<div style="width:100%;height:100%;background:${grad.bg};display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;border-radius:inherit;overflow:hidden;border:1px solid rgba(255,255,255,0.08);box-shadow:inset 0 1px 0 rgba(255,255,255,0.12),inset 0 -20px 40px rgba(0,0,0,0.45);"><div style="position:absolute;inset:0;background:radial-gradient(circle at 24% 18%, rgba(255,255,255,0.12) 0%, transparent 58%);pointer-events:none;"></div><svg viewBox="0 0 24 24" style="width:32%;height:32%;fill:rgba(255,255,255,0.86);margin-bottom:6px;"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg><span style="font-size:0.78rem;font-weight:700;color:rgba(255,255,255,0.62);letter-spacing:1.5px;text-transform:uppercase;">${safeLetter}</span></div>`;
        }
        window.getPlaylistFallbackHTML = getPlaylistFallbackHTML;

        function buildPlaylistArtHTML(pl) {
            const seed = pl.id || pl.name || 'Playlist';
            const grad = getPlaylistDeterministicGradient(seed);
            const initial = (pl.name || 'P').trim().charAt(0).toUpperCase();

            if (pl.customCover && !pl.customCover.includes('default_cover.jpg')) {
                return `<img src="${pl.customCover}" class="lib-pl-cover-img" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML=window.getPlaylistFallbackHTML('${escapeHtml(seed)}')" alt="">`;
            }

            if (pl.isYt && pl.cover && !pl.cover.includes('default_cover.jpg')) {
                return `<img src="${pl.cover}" class="lib-pl-cover-img" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML=window.getPlaylistFallbackHTML('${escapeHtml(seed)}')" alt="">`;
            }

            const songs = (pl.songs || []);
            const validCovers = [];
            for (const s of songs) {
                if (isValidSongCover(s.cover, s.id || s.videoId)) {
                    validCovers.push(s.cover);
                } else if (s.id && /^[a-zA-Z0-9_-]{11}$/.test(s.id)) {
                    validCovers.push(`https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`);
                } else if (s.videoId && /^[a-zA-Z0-9_-]{11}$/.test(s.videoId)) {
                    validCovers.push(`https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg`);
                }
            }

            if (validCovers.length >= 4) {
                const c = validCovers.slice(0, 4);
                return `<div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;width:100%;height:100%;overflow:hidden;border-radius:inherit;">${c.map(src => `<img src="${src}" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.background='${grad.bg}';this.style.opacity='0.6';">`).join('')}</div>`;
            }

            if (validCovers.length > 0) {
                return `<img src="${validCovers[0]}" class="lib-pl-cover-img" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML=window.getPlaylistFallbackHTML('${escapeHtml(seed)}')" alt="">`;
            }

            return getPlaylistFallbackHTML(seed, initial);
        }
        window.buildPlaylistArtHTML = buildPlaylistArtHTML;

        // ── COLLAPSE PLAYER VIEW HELPER ──
        window.collapsePlayerView = function() {
            if (typeof window.goBack === 'function') {
                window.goBack();
            } else if (typeof showScreenExcept === 'function') {
                showScreenExcept('home-screen', true);
            }
        };

        function renderPlaylists() {
            const listEl = document.getElementById('playlists-list');
            const overviewEl = document.getElementById('playlists-overview-grid');
            const localPlaylists = getPlaylists();
            const ytPlaylists = backendYtPlaylists || [];

            const allPlaylists = [
                ...localPlaylists.map((pl, idx) => ({ ...pl, isLocal: true, localIdx: idx })),
                ...ytPlaylists.map(pl => ({ ...pl, isYt: true }))
            ];

            const countLabel = document.getElementById('playlists-count-label');
            if (countLabel) countLabel.textContent = `${allPlaylists.length} Playlist${allPlaylists.length !== 1 ? 's' : ''}`;

            if (allPlaylists.length === 0) {
                const emptyHtml = `
                    <div class="lib-empty-state" style="grid-column: 1/-1;">
                        <svg viewBox="0 0 24 24" class="lib-empty-icon"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>
                        <div class="lib-empty-title">No Playlists Yet</div>
                        <div class="lib-empty-desc">Create custom playlists or sync your YouTube Music account to import playlists.</div>
                        <button class="lib-btn-primary" onclick="window.openCreatePlaylistModal()">+ Create Playlist</button>
                    </div>
                `;
                if (listEl) listEl.innerHTML = emptyHtml;
                if (overviewEl) overviewEl.innerHTML = emptyHtml;
                return;
            }

            const buildCard = (pl) => {
                const card = document.createElement('div');
                card.className = 'lib-playlist-card';

                let coverHtml = buildPlaylistArtHTML(pl);

                const countText = pl.isYt ? `${pl.trackCount || 0} tracks` : `${(pl.songs || []).length} song${(pl.songs || []).length !== 1 ? 's' : ''}`;
                const badgeHtml = pl.isYt ? `<span class="lib-badge-ytm">YTM</span>` : '';
                const nameText = pl.name || pl.title || 'Untitled Playlist';

                card.innerHTML = `
                    <div class="lib-pl-cover-wrap">
                        ${coverHtml}
                        <div class="lib-pl-play-overlay">
                            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                        </div>
                    </div>
                    <div class="lib-pl-title" title="${nameText}">${nameText}</div>
                    <div class="lib-pl-meta">
                        ${badgeHtml}
                        <span>${countText}</span>
                    </div>
                `;

                card.addEventListener('click', () => {
                    if (pl.isYt) {
                        if (typeof showRemotePlaylistPage === 'function') {
                            showRemotePlaylistPage(pl.id, nameText);
                        } else {
                            showToast('Opening playlist...');
                        }
                    } else {
                        openPlaylistPage(pl.localIdx);
                    }
                });

                return card;
            };

            if (listEl) {
                listEl.innerHTML = '';
                allPlaylists.forEach(pl => listEl.appendChild(buildCard(pl)));
            }
            if (overviewEl) {
                overviewEl.innerHTML = '';
                allPlaylists.slice(0, 8).forEach(pl => overviewEl.appendChild(buildCard(pl)));
            }
        }
        window.renderLibraryPlaylists = renderPlaylists; // Alias for backward compatibility!

        async function renderArtists() {
            const listEl = document.getElementById('artists-list');
            const overviewEl = document.getElementById('artists-overview-row');
            const liked = getLikedSongs();
            const downloads = typeof getDownloadedSongs === 'function' ? await getDownloadedSongs() : [];
            const allSongs = [...liked, ...downloads];
            const artistMap = {};

            const followed = JSON.parse(localStorage.getItem('followedArtists') || '[]');
            followed.forEach(fa => {
                if (fa && fa.name) {
                    artistMap[fa.name] = { name: fa.name, cover: fa.thumb || fa.cover || '', count: 1, browseId: fa.browseId, isFollowed: true };
                }
            });

            allSongs.forEach(song => {
                const aName = (song.artist || '').trim();
                if (aName && aName !== 'Unknown' && aName !== 'Artist') {
                    if (!artistMap[aName]) {
                        artistMap[aName] = { name: aName, cover: song.cover || song.thumbnail || '', count: 1, browseId: null, isFollowed: false };
                    } else {
                        artistMap[aName].count++;
                        if (!artistMap[aName].cover && (song.cover || song.thumbnail)) {
                            artistMap[aName].cover = song.cover || song.thumbnail;
                        }
                    }
                }
            });

            const artists = Object.values(artistMap).sort((a, b) => (b.isFollowed ? 1000 : 0) + b.count - ((a.isFollowed ? 1000 : 0) + a.count));
            const countLabel = document.getElementById('artists-count-label');
            if (countLabel) countLabel.textContent = `${artists.length} Artist${artists.length !== 1 ? 's' : ''}`;

            if (artists.length === 0) {
                const emptyHtml = `
                    <div class="lib-empty-state" style="grid-column: 1/-1;">
                        <svg viewBox="0 0 24 24" class="lib-empty-icon"><path d="M12 4a4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4 4 4 0 0 1 4-4m0 10c4.42 0 8 1.79 8 4v2H4v-2c0-2.21 3.58-4 8-4z"/></svg>
                        <div class="lib-empty-title">No Artists Yet</div>
                        <div class="lib-empty-desc">Follow artists or like songs to automatically build your artist collection.</div>
                    </div>
                `;
                if (listEl) listEl.innerHTML = emptyHtml;
                if (overviewEl) overviewEl.innerHTML = emptyHtml;
                return;
            }

            const artistFallback = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><circle cx="60" cy="60" r="60" fill="#222"/><circle cx="60" cy="48" r="18" fill="#666"/><path d="M28 102c4-18 16-26 32-26s28 8 32 26" fill="#666"/></svg>');
            const buildCard = (artist) => {
                const coverUrl = artist.cover ? (artist.cover.startsWith('http') ? artist.cover : getCoverUrl(artist.name, artist.cover)) : getCoverUrl(artist.name, '');
                const card = document.createElement('div');
                card.className = 'lib-artist-card';
                card.innerHTML = `
                    <div class="lib-artist-avatar-wrap">
                        <img src="${escapeHtml(coverUrl)}" class="lib-artist-avatar" onerror="this.onerror=null;this.src='${artistFallback}'">
                    </div>
                    <div class="lib-artist-name" title="${escapeHtml(artist.name)}">${escapeHtml(artist.name)}</div>
                    <div class="lib-artist-sub">${artist.isFollowed ? '★ Followed' : `${artist.count} song${artist.count !== 1 ? 's' : ''}`}</div>
                `;
                card.addEventListener('click', () => {
                    showArtistPage(artist.browseId || artist.name);
                });
                return card;
            };

            if (listEl) {
                listEl.innerHTML = '';
                artists.forEach(a => listEl.appendChild(buildCard(a)));
            }
            if (overviewEl) {
                overviewEl.innerHTML = '';
                artists.slice(0, 10).forEach(a => overviewEl.appendChild(buildCard(a)));
            }
        }
        window.loadLibraryArtists = renderArtists;

        async function loadDownloadedSongs() {
            const listEl = document.getElementById('downloaded-songs-list');
            if (!listEl) return;
            try {
                const songs = await getDownloadedSongs();
                const countLabel = document.getElementById('downloads-count-label');
                if (countLabel) countLabel.textContent = `${songs.length} Offline Track${songs.length !== 1 ? 's' : ''}`;
                
                if (songs.length === 0) {
                    listEl.innerHTML = `
                        <div class="lib-empty-state">
                            <svg viewBox="0 0 24 24" class="lib-empty-icon"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5 5-1.41-1.41L12.17 15H8v-2h4.17l-1.58-1.59L12 10l5 5z"/></svg>
                            <div class="lib-empty-title">No Downloaded Songs</div>
                            <div class="lib-empty-desc">Liked tracks and playlist songs can be saved offline directly to your device storage.</div>
                        </div>
                    `;
                    return;
                }

                listEl.innerHTML = '';
                songs.forEach((song, idx) => {
                    window._downloadedCache = window._downloadedCache || {};
                    if (!window._downloadedCache[song.id] && song.blob) {
                        window._downloadedCache[song.id] = URL.createObjectURL(song.blob);
                    }
                    
                    const row = document.createElement('div');
                    row.className = 'lib-track-row';
                    row.innerHTML = `
                        <div class="lib-track-idx">${idx + 1}</div>
                        <img src="${song.cover || 'default_cover.jpg'}" class="lib-track-cover" onerror="this.src='default_cover.jpg'" alt="${song.title}">
                        <div class="lib-track-info">
                            <div class="lib-track-title">${song.title}</div>
                            <div class="lib-track-artist">${song.artist || 'Offline Track'}</div>
                        </div>
                        <div class="lib-track-actions">
                            <span style="font-size:0.75rem; color:#30d158; margin-right:4px;">💾 Saved</span>
                            <button class="lib-track-btn" title="Delete offline download" onclick="event.stopPropagation(); window.deleteDownloadedSong('${song.id}');">
                                <svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
                            </button>
                        </div>
                    `;
                    row.addEventListener('click', () => {
                        playDownloadedSong(song.id);
                    });
                    listEl.appendChild(row);
                });
            } catch(e) {
                console.error(e);
                listEl.innerHTML = '<div class="lib-empty-state"><div class="lib-empty-title">Error loading downloads</div></div>';
            }
        }

        window.playAllLikedSongs = function() {
            const liked = getLikedSongs();
            if (liked.length === 0) return showToast('No liked songs to play');
            queueList.length = 0;
            liked.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.videoId || s.id || '' }));
            currentQueueIndex = 0;
            window._preserveQueue = true;
            renderQueue();
            const first = liked[0];
            window._forceQueueSong = { videoId: first.videoId || first.id, title: first.title, artist: first.artist, cover: first.cover };
            songSearchInput.value = `${first.title} ${first.artist}`.trim();
            searchBtn.click();
            showToast(`▶ Playing Liked Songs`);
        };

        window.shuffleLikedSongs = function() {
            const liked = getLikedSongs();
            if (liked.length === 0) return showToast('No liked songs to shuffle');
            const shuffled = [...liked].sort(() => Math.random() - 0.5);
            queueList.length = 0;
            shuffled.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.videoId || s.id || '' }));
            currentQueueIndex = 0;
            window._preserveQueue = true;
            renderQueue();
            const first = shuffled[0];
            window._forceQueueSong = { videoId: first.videoId || first.id, title: first.title, artist: first.artist, cover: first.cover };
            songSearchInput.value = `${first.title} ${first.artist}`.trim();
            searchBtn.click();
            showToast(`🔀 Shuffling Liked Songs`);
        };

        window.playAllDownloads = async function() {
            const songs = typeof getDownloadedSongs === 'function' ? await getDownloadedSongs() : [];
            if (songs.length === 0) return showToast('No downloaded tracks');
            playDownloadedSong(songs[0].id);
        };

        window.openCreatePlaylistModal = function() {
            const modal = document.getElementById('create-playlist-modal');
            const input = document.getElementById('modal-playlist-name');
            if (modal) {
                modal.style.display = 'flex';
                if (input) {
                    input.value = '';
                    setTimeout(() => input.focus(), 60);
                }
            }
        };

        window.closeCreatePlaylistModal = function() {
            const modal = document.getElementById('create-playlist-modal');
            if (modal) modal.style.display = 'none';
        };

        window.submitCreatePlaylist = async function() {
            const input = document.getElementById('modal-playlist-name') || document.getElementById('new-playlist-input');
            const name = input ? input.value.trim() : '';
            if (!name) return;
            
            const playlists = getPlaylists();
            if (playlists.some(p => (p.name || '').toLowerCase() === name.toLowerCase())) {
                showToast('Playlist already exists');
                return;
            }

            let backendId = null;
            // Sync with backend FIRST so we have the real SQLite playlist_id
            try {
                const res = await fetch('/api/library/playlists', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.id) backendId = data.id;
                }
            } catch(e) { console.error('Playlist backend create error', e); }

            const newPl = { 
                id: backendId || Date.now(), 
                name, 
                songs: [], 
                createdAt: new Date().toISOString() 
            };
            playlists.unshift(newPl);
            savePlaylists(playlists);

            if (input) input.value = '';
            window.closeCreatePlaylistModal();
            renderPlaylists();
            updateLibraryStats();
            showToast(`Playlist "${name}" created!`);
        };

        window.setPlayPauseUI = function(isPlaying) {
            if (typeof setBhIcon === 'function') setBhIcon(!!isPlaying);
            if (miniPlayPauseBtn) {
                miniPlayPauseBtn.innerHTML = isPlaying
                    ? '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
                    : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
            }
            if (playPauseBtn) playPauseBtn.classList.toggle('playing', !!isPlaying);
            if (coverArtContainer) coverArtContainer.classList.toggle('playing', !!isPlaying);
            const coverWrap = document.getElementById('cover-wrapper');
            if (coverWrap) coverWrap.classList.toggle('playing', !!isPlaying);
        };

        window.playDownloadedSong = async function(id) {
            const songs = await getDownloadedSongs();
            const song = songs.find(s => s.id === id);
            if (!song) return;
            
            queueList = songs.map(s => ({
                ...s,
                localUrl: window._downloadedCache[s.id] || (s.blob ? URL.createObjectURL(s.blob) : '')
            }));
            const index = queueList.findIndex(s => s.id === id);
            currentQueueIndex = Math.max(0, index);
            window._preserveQueue = true;
            renderQueue();
            
            playQueueIndex(currentQueueIndex);
            window.setPlayPauseUI(true);
        };

        // ── PLAYLIST FULL PAGE & BACKEND SYNC ──
        window._currentOpenPlaylist = null;
        window._playlistSearchTimer = null;

        // Exit playlist view back to previous screen (Library or Home)
        window.exitPlaylistView = function() {
            window._currentOpenPlaylist = null;
            if (typeof window.goBack === 'function') {
                window.goBack();
            } else if (typeof showScreenExcept === 'function') {
                showScreenExcept('library-screen', true);
            }
        };

        // Open full playlist screen
        function openPlaylistPage(plIdentifier) {
            const playlists = getPlaylists();
            let pl = null;
            let plIdx = -1;

            // 1. Strict priority: match by id (number or string)
            plIdx = playlists.findIndex(p => p.id == plIdentifier);
            if (plIdx !== -1) {
                pl = playlists[plIdx];
            } else {
                // 2. Priority: match by name
                plIdx = playlists.findIndex(p => p.name === plIdentifier);
                if (plIdx !== -1) {
                    pl = playlists[plIdx];
                } else if (typeof plIdentifier === 'number' && plIdentifier >= 0 && plIdentifier < playlists.length && playlists[plIdentifier]) {
                    // 3. Fallback: array index
                    pl = playlists[plIdentifier];
                    plIdx = plIdentifier;
                }
            }

            if (!pl) return;
            window._currentOpenPlaylist = pl;

            const bgEl = document.getElementById('playlist-hero-bg');
            const artEl = document.getElementById('playlist-screen-art');
            const nameEl = document.getElementById('playlist-screen-name');
            const countEl = document.getElementById('playlist-screen-count');
            const tracksEl = document.getElementById('playlist-screen-tracks');
            const navRight = document.getElementById('playlist-nav-right');
            const badgeEl = document.getElementById('playlist-type-badge');
            const renameBtn = document.querySelector('.pl-rename-inline-btn');
            const shuffleBtn = document.getElementById('pl-screen-shuffle-btn');

            if (navRight) navRight.style.display = '';
            if (renameBtn) renameBtn.style.display = '';
            if (shuffleBtn) shuffleBtn.onclick = () => window.shuffleCurrentPlaylist();
            if (badgeEl) badgeEl.textContent = 'PLAYLIST • AXIO SYNC';

            if (nameEl) nameEl.textContent = pl.name || 'Untitled Playlist';
            if (countEl) {
                const songCount = (pl.songs || []).length;
                countEl.textContent = `${songCount} song${songCount !== 1 ? 's' : ''} • Axio Cloud Sync`;
            }

            // Build distinctive cover artwork & atmospheric background
            const seed = pl.id || pl.name || 'Playlist';
            const grad = getPlaylistDeterministicGradient(seed);
            if (artEl) {
                artEl.innerHTML = buildPlaylistArtHTML(pl);
            }
            if (bgEl) {
                const songs = pl.songs || [];
                const firstValid = songs.find(s => isValidSongCover(s.cover, s.id || s.videoId));
                bgEl.style.background = '';
                if (pl.customCover && !pl.customCover.includes('default_cover.jpg')) {
                    bgEl.style.backgroundImage = `url(${pl.customCover})`;
                } else if (firstValid) {
                    bgEl.style.backgroundImage = `url(${firstValid.cover})`;
                } else {
                    bgEl.style.backgroundImage = 'none';
                    bgEl.style.background = grad.bg;
                }
            }

            // Cover upload handler
            const artContainer = artEl.parentElement;
            if (artContainer) {
                const oldOverlay = artContainer.querySelector('.playlist-art-overlay');
                if (oldOverlay) oldOverlay.remove();
                
                const overlay = document.createElement('div');
                overlay.className = 'playlist-art-overlay';
                overlay.innerHTML = `<svg viewBox="0 0 24 24"><path d="M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM5 19V5h14v14H5zm6.43-6.53l-3.07 3.83-3.83-4.8L2 17h16l-5.32-6.72z"/></svg>Upload Photo`;
                artContainer.appendChild(overlay);

                artContainer.onclick = () => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => {
                        const file = e.target.files[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (re) => {
                            pl.customCover = re.target.result;
                            savePlaylists(getPlaylists());
                            openPlaylistPage(pl.id || plIdx);
                        };
                        reader.readAsDataURL(file);
                    };
                    input.click();
                };
            }

            // Render track list
            if (tracksEl) {
                tracksEl.innerHTML = '';
                const songs = pl.songs || [];
                if (songs.length === 0) {
                    tracksEl.innerHTML = `
                        <div class="lib-empty-state" style="margin-top:40px;">
                            <div class="lib-empty-icon">🎵</div>
                            <div class="lib-empty-title">This playlist is empty</div>
                            <div class="lib-empty-sub">Add songs using the 'Add Songs' button above or from any song's 3-dot menu.</div>
                            <button class="lib-btn-primary" style="margin-top:16px;" onclick="window.openPlaylistAddModal()">
                                ➕ Add Songs Now
                            </button>
                        </div>
                    `;
                } else {
                    const frag = document.createDocumentFragment();
                    songs.forEach((song, sIdx) => {
                        const coverUrl = getCoverUrl(`${song.title} ${song.artist}`, song.cover || '', song.id || song.videoId);
                        const row = document.createElement('div');
                        row.className = 'playlist-track-row';
                        row.innerHTML = `
                            <div class="ptr-num-col">
                                <span class="ptr-num">${sIdx + 1}</span>
                                <svg class="ptr-play-icon" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            </div>
                            <div class="ptr-title-col">
                                <img class="ptr-cover" src="default_cover.jpg" data-src="${escapeHtml(coverUrl)}" onerror="this.src='default_cover.jpg'" alt="">
                                <div class="ptr-meta">
                                    <div class="ptr-title">${escapeHtml(song.title)}</div>
                                    <div class="ptr-sub">${escapeHtml(song.artist || 'Unknown')}</div>
                                </div>
                            </div>
                            <div class="ptr-artist">${escapeHtml(song.artist || 'Unknown')}</div>
                            <div class="ptr-actions">
                                <button class="ptr-action-btn ptr-more-btn" title="More Options">
                                    <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                                </button>
                                <button class="ptr-action-btn ptr-remove-btn" title="Remove from playlist" onclick="event.stopPropagation(); window.removeSongFromPlaylist('${pl.id}', '${song.id || song.videoId}', ${sIdx})">
                                    <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
                                </button>
                            </div>
                        `;

                        row.querySelector('.ptr-more-btn')?.addEventListener('click', (ev) => {
                            ev.stopPropagation();
                            window.openSongContextMenu(ev, `${song.title || ''} ${song.artist || ''}`.trim());
                        });

                        row.addEventListener('click', () => {
                            queueList.length = 0;
                            songs.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.id || s.videoId || '' }));
                            currentQueueIndex = sIdx;
                            window._forceQueueSong = { videoId: song.id || song.videoId, title: song.title, artist: song.artist, cover: song.cover };
                            window._preserveQueue = true; // Preserve playlist tracks in queue!
                            renderQueue();
                            songSearchInput.value = `${song.title} ${song.artist}`;
                            searchBtn.click();
                            if (typeof showPlayer === 'function') showPlayer();
                            showToast(`▶ Playing: ${song.title}`);
                        });

                        frag.appendChild(row);
                    });
                    tracksEl.appendChild(frag);
                    if (typeof setupLazyCovers === 'function') setupLazyCovers(tracksEl);
                }
            }

            // Play All button
            const playAllBtn = document.getElementById('pl-screen-play-all-btn');
            if (playAllBtn) {
                playAllBtn.onclick = () => {
                    const songs = pl.songs || [];
                    if (songs.length === 0) return showToast('No songs in playlist');
                    queueList.length = 0;
                    songs.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.id || s.videoId || '' }));
                    currentQueueIndex = 0;
                    const first = songs[0];
                    window._forceQueueSong = { videoId: first.id || first.videoId, title: first.title, artist: first.artist, cover: first.cover };
                    window._preserveQueue = true;
                    renderQueue();
                    songSearchInput.value = `${first.title} ${first.artist}`;
                    searchBtn.click();
                    if (typeof showPlayer === 'function') showPlayer();
                    showToast(`▶ Playing all from ${pl.name}`);
                    return;
                };
            }

            if (typeof showScreenExcept === 'function') {
                showScreenExcept('playlist-full-screen');
            } else if (typeof window.showScreen === 'function') {
                window.showScreen('playlist-full-screen');
            }
        }
        window.openPlaylistPage = openPlaylistPage;

        // Shuffle Current Playlist
        window.shuffleCurrentPlaylist = function() {
            const pl = window._currentOpenPlaylist;
            if (!pl || !pl.songs || pl.songs.length === 0) return showToast('No songs to shuffle');
            const shuffled = [...pl.songs].sort(() => Math.random() - 0.5);
            queueList.length = 0;
            shuffled.forEach(s => queueList.push({ title: s.title, artist: s.artist, cover: s.cover || '', videoId: s.id || s.videoId || '' }));
            currentQueueIndex = 0;
            window._preserveQueue = true;
            renderQueue();
            const first = shuffled[0];
            window._forceQueueSong = { videoId: first.id || first.videoId, title: first.title, artist: first.artist, cover: first.cover, localPlaylistId: pl.id };
            songSearchInput.value = `${first.title} ${first.artist}`;
            searchBtn.click();
            if (typeof showPlayer === 'function') showPlayer();
            showToast(`🔀 Shuffling ${pl.name}`);
        };

        // Rename Current Playlist
        window.promptRenameCurrentPlaylist = async function() {
            const pl = window._currentOpenPlaylist;
            if (!pl) return;
            const newName = prompt(`Rename playlist "${pl.name}":`, pl.name);
            if (!newName || !newName.trim() || newName.trim() === pl.name) return;
            
            const cleanName = newName.trim();
            pl.name = cleanName;
            
            // Sync with backend SQLite
            if (pl.id) {
                try {
                    await fetch(`/api/library/playlists/${pl.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: cleanName })
                    });
                } catch(e) { console.warn('Backend playlist rename failed', e); }
            }

            savePlaylists(getPlaylists());
            const nameEl = document.getElementById('playlist-screen-name');
            if (nameEl) nameEl.textContent = cleanName;
            if (typeof renderPlaylists === 'function') renderPlaylists();
            showToast(`Playlist renamed to "${cleanName}"`);
        };

        // Delete Current Playlist
        window.confirmDeleteCurrentPlaylist = async function() {
            const pl = window._currentOpenPlaylist;
            if (!pl) return;
            if (!confirm(`Are you sure you want to delete the playlist "${pl.name}"?`)) return;

            // Delete from SQLite backend
            if (pl.id) {
                try {
                    await fetch(`/api/library/playlists/${pl.id}`, { method: 'DELETE' });
                } catch(e) { console.warn('Backend playlist delete failed', e); }
            }

            const playlists = getPlaylists().filter(p => p.id != pl.id && p.name !== pl.name);
            savePlaylists(playlists);
            showToast(`Playlist "${pl.name}" deleted`);
            window.exitPlaylistView();
        };

        // Remove single track from playlist
        window.removeSongFromPlaylist = async function(plId, videoId, sIdx) {
            const playlists = getPlaylists();
            const pl = playlists.find(p => p.id == plId) || window._currentOpenPlaylist;
            if (!pl) return;

            // Remove from backend SQLite
            if (pl.id && videoId) {
                try {
                    await fetch(`/api/library/playlists/${pl.id}/tracks/${encodeURIComponent(videoId)}`, { method: 'DELETE' });
                } catch(e) { console.warn('Backend track delete failed', e); }
            }

            if (typeof sIdx === 'number' && pl.songs[sIdx]) {
                pl.songs.splice(sIdx, 1);
            } else if (videoId) {
                pl.songs = pl.songs.filter(s => (s.id || s.videoId) !== videoId);
            }

            savePlaylists(playlists);
            openPlaylistPage(pl.id || pl.name);
            showToast('Song removed from playlist');
        };

        // Quick Add Songs Modal Logic
        window.openPlaylistAddModal = function() {
            const pl = window._currentOpenPlaylist;
            if (!pl) return showToast('Open a playlist first');
            const modal = document.getElementById('playlist-add-songs-modal');
            const sub = document.getElementById('add-modal-pl-name');
            const input = document.getElementById('playlist-add-search-input');
            const results = document.getElementById('playlist-add-results');

            if (sub) sub.textContent = `Adding to "${pl.name}"`;
            if (input) { input.value = ''; input.focus(); }
            if (results) results.innerHTML = '<div class="pl-add-empty">Type song title or artist above to search...</div>';
            if (modal) modal.classList.remove('hidden-modal');
        };

        window.closePlaylistAddModal = function() {
            const modal = document.getElementById('playlist-add-songs-modal');
            if (modal) modal.classList.add('hidden-modal');
        };

        window.debouncedPlaylistSearch = function(query) {
            clearTimeout(window._playlistSearchTimer);
            const trimmed = (query || '').trim();
            const resultsEl = document.getElementById('playlist-add-results');
            if (!trimmed || trimmed.length < 2) {
                if (resultsEl) resultsEl.innerHTML = '<div class="pl-add-empty">Type song title or artist above to search...</div>';
                return;
            }

            if (resultsEl) resultsEl.innerHTML = '<div class="pl-add-empty"><span class="spinner" style="width:16px;height:16px;display:inline-block;vertical-align:middle;margin-right:8px;"></span>Searching tracks...</div>';

            window._playlistSearchTimer = setTimeout(async () => {
                try {
                    const res = await fetch(`/api/search_category?q=${encodeURIComponent(trimmed)}&type=songs`);
                    if (res.ok) {
                        const data = await res.json();
                        const tracks = data.results || [];
                        if (tracks.length === 0) {
                            resultsEl.innerHTML = '<div class="pl-add-empty">No matching songs found.</div>';
                            return;
                        }
                        resultsEl.innerHTML = '';
                        tracks.forEach(t => {
                            const row = document.createElement('div');
                            row.className = 'pl-search-row';
                            row.innerHTML = `
                                <img class="pl-search-cover" src="${t.thumbnail || 'default_cover.jpg'}" onerror="this.src='default_cover.jpg'" alt="">
                                <div class="pl-search-info">
                                    <div class="pl-search-title">${escapeHtml(t.title || 'Unknown Title')}</div>
                                    <div class="pl-search-artist">${escapeHtml(t.artist || 'Unknown Artist')}</div>
                                </div>
                                <button class="pl-search-add-btn">
                                    ➕ Add
                                </button>
                            `;
                            const addBtn = row.querySelector('.pl-search-add-btn');
                            addBtn.onclick = () => {
                                window.addSongToCurrentPlaylist({
                                    id: t.videoId || t.id,
                                    videoId: t.videoId || t.id,
                                    title: t.title,
                                    artist: t.artist,
                                    cover: t.cover || t.thumbnail || ''
                                });
                                addBtn.textContent = '✓ Added';
                                addBtn.style.background = '#238636';
                            };
                            resultsEl.appendChild(row);
                        });
                    }
                } catch(err) {
                    console.error('Playlist search error', err);
                    if (resultsEl) resultsEl.innerHTML = '<div class="pl-add-empty">Search failed. Try another keyword.</div>';
                }
            }, 260);
        };

        window.addSongToCurrentPlaylist = async function(songMeta) {
            const cur = window._currentOpenPlaylist;
            if (!cur) return;
            const playlists = getPlaylists();
            const pl = playlists.find(p => p.id == cur.id || p.name === cur.name) || cur;
            pl.songs = pl.songs || [];
            
            const songId = songMeta.id || songMeta.videoId || '';
            const songTitle = songMeta.title || '';
            const alreadyIn = pl.songs.some(s => (songId && (s.id === songId || s.videoId === songId)) || (s.title && s.title.toLowerCase() === songTitle.toLowerCase()));
            if (alreadyIn) {
                showToast(`Already in ${pl.name}`);
                return;
            }

            const cleanSong = {
                id: songId,
                videoId: songId,
                title: songTitle,
                artist: songMeta.artist || 'Unknown Artist',
                cover: songMeta.cover || songMeta.thumbnail || '',
                query: `${songTitle} ${songMeta.artist || ''}`.trim()
            };

            pl.songs.push(cleanSong);
            window._currentOpenPlaylist = pl;
            savePlaylists(playlists);

            // Add to SQLite backend
            if (pl.id) {
                try {
                    await fetch(`/api/library/playlists/${pl.id}/tracks`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            video_id: cleanSong.videoId,
                            title: cleanSong.title,
                            artist: cleanSong.artist,
                            cover: cleanSong.cover
                        })
                    });
                } catch(e) { console.warn('Backend add track error', e); }
            }

            showToast(`Added to "${pl.name}"`);
            openPlaylistPage(pl.id);
        };

        // ── New Playlist creation button triggers ──
        document.getElementById('new-playlist-btn')?.addEventListener('click', () => window.openCreatePlaylistModal());
        document.getElementById('create-playlist-btn')?.addEventListener('click', () => window.openCreatePlaylistModal());

        // ── Add to Playlist popup from Song Context Menu ──
        const addToPlaylistPopup = document.getElementById('add-to-playlist-popup');
        document.getElementById('close-playlist-popup')?.addEventListener('click', () => {
            if (addToPlaylistPopup) addToPlaylistPopup.classList.remove('open');
        });

        function openAddToPlaylistPopup(songMeta) {
            const popupList = document.getElementById('popup-playlists-list');
            const createInput = document.getElementById('popup-new-playlist-input');
            const createBtn = document.getElementById('popup-create-playlist-btn');
            
            if (createBtn) {
                const newCreateBtn = createBtn.cloneNode(true);
                createBtn.parentNode.replaceChild(newCreateBtn, createBtn);
                
                newCreateBtn.addEventListener('click', async () => {
                    const name = createInput ? createInput.value.trim() : '';
                    if (!name) return;
                    const pls = getPlaylists();
                    if (pls.some(p => p.name.toLowerCase() === name.toLowerCase())) {
                        showToast('Playlist already exists');
                        return;
                    }

                    // Create in SQLite backend FIRST
                    let newId = null;
                    try {
                        const res = await fetch('/api/library/playlists', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ name })
                        });
                        if (res.ok) {
                            const d = await res.json();
                            if (d.id) newId = d.id;
                        }
                    } catch(e) { console.warn('Playlist create backend err', e); }

                    const finalId = newId || Date.now();
                    const cleanSong = {
                        id: songMeta.id || songMeta.videoId || '',
                        videoId: songMeta.id || songMeta.videoId || '',
                        title: songMeta.title || '',
                        artist: songMeta.artist || '',
                        cover: songMeta.cover || songMeta.thumbnail || '',
                        query: songMeta.query || `${songMeta.title || ''} ${songMeta.artist || ''}`.trim()
                    };

                    const newPl = { id: finalId, name, songs: [cleanSong], createdAt: new Date().toISOString() };
                    pls.unshift(newPl);
                    savePlaylists(pls);

                    // Add track to SQLite backend
                    if (finalId) {
                        try {
                            await fetch(`/api/library/playlists/${finalId}/tracks`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    video_id: cleanSong.videoId,
                                    title: cleanSong.title,
                                    artist: cleanSong.artist,
                                    cover: cleanSong.cover
                                })
                            });
                        } catch(e) {}
                    }

                    if (createInput) createInput.value = '';
                    showToast(`Created & Added to "${name}"`);
                    if (typeof renderPlaylists === 'function') renderPlaylists();
                    if (addToPlaylistPopup) addToPlaylistPopup.classList.remove('open');
                });
            }
            
            const renderPopupList = () => {
                const playlists = getPlaylists();
                if (!popupList) return;
                if (playlists.length === 0) {
                    popupList.innerHTML = '<div class="empty-state lib-empty" style="font-size:0.95rem;">No playlists yet! Create one above.</div>';
                } else {
                    popupList.innerHTML = '';
                    playlists.forEach((pl) => {
                        const item = document.createElement('div');
                        item.className = 'popup-playlist-item';
                        item.innerHTML = `
                            <svg viewBox="0 0 24 24" style="width:20px;height:20px;fill:rgba(255,255,255,0.5);flex-shrink:0;"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>
                            <span>${escapeHtml(pl.name)}</span>
                        `;
                        item.addEventListener('click', async () => {
                            const masterPlaylists = getPlaylists();
                            const targetPl = masterPlaylists.find(p => p.id == pl.id || p.name === pl.name) || pl;
                            targetPl.songs = targetPl.songs || [];
                            
                            const songId = songMeta.id || songMeta.videoId || '';
                            const songTitle = songMeta.title || '';
                            const alreadyIn = targetPl.songs.some(s => (songId && (s.id === songId || s.videoId === songId)) || (s.title && s.title.toLowerCase() === songTitle.toLowerCase()));
                            
                            if (!alreadyIn) {
                                const cleanSong = {
                                    id: songId,
                                    videoId: songId,
                                    title: songTitle,
                                    artist: songMeta.artist || 'Unknown Artist',
                                    cover: songMeta.cover || songMeta.thumbnail || '',
                                    query: songMeta.query || `${songTitle} ${songMeta.artist || ''}`.trim()
                                };
                                targetPl.songs.push(cleanSong);
                                savePlaylists(masterPlaylists);
                                
                                // Sync to backend SQLite
                                if (targetPl.id) {
                                    try {
                                        await fetch(`/api/library/playlists/${targetPl.id}/tracks`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({
                                                video_id: cleanSong.videoId,
                                                title: cleanSong.title,
                                                artist: cleanSong.artist,
                                                cover: cleanSong.cover
                                            })
                                        });
                                    } catch(e) { console.warn('Add track to backend failed', e); }
                                }
                                showToast(`Added to "${targetPl.name}"`);
                                if (typeof renderPlaylists === 'function') renderPlaylists();
                            } else {
                                showToast(`Already in "${targetPl.name}"`);
                            }
                            if (addToPlaylistPopup) addToPlaylistPopup.classList.remove('open');
                        });
                        popupList.appendChild(item);
                    });
                }
            };
            
            renderPopupList();
            if (addToPlaylistPopup) addToPlaylistPopup.classList.add('open');
        }
        window.openAddToPlaylistPopup = openAddToPlaylistPopup;

        currentY = targetY = rightPanel.offsetHeight / 2;
        scrollVelY = 0;
        lyricsContainer.style.transform = `translate3d(0, ${currentY.toFixed(2)}px, 0)`;

        // Handle ENTER key in search — show results page first
        songSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const q = songSearchInput.value.trim();
                if (q) showSearchResultsPage(q);
            }
        });

        // ── PC Sticky Header Search Bridge ──
        // Mirror #pch-search-input ── #song-search so all existing
        // live-suggestions, Enter-to-search, and clear logic still work.
        const pchInput = document.getElementById('pch-search-input');
        if (pchInput) {
            // Typing in header search ── sync to real input + fire its 'input' event
            pchInput.addEventListener('input', () => {
                songSearchInput.value = pchInput.value;
                songSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
                // Show clear button in real bar (for logic compatibility)
                const clr = document.getElementById('clear-search-btn');
                if (clr) clr.style.display = pchInput.value ? '' : 'none';
            });
            // Focus on header search ── open suggestions if text present
            pchInput.addEventListener('focus', () => {
                const q = pchInput.value.trim();
                if (q.length >= 2 && typeof fetchSuggestions === 'function') {
                    if (typeof ensureSuggestionsPosition === 'function') ensureSuggestionsPosition();
                    fetchSuggestions(q, activeFilter);
                }
            });
            pchInput.addEventListener('blur', () => {
                if (!isSelectingSuggestion && typeof hideSuggestions === 'function') {
                    setTimeout(hideSuggestions, 180);
                }
            });
            // Enter / Arrow navigation in header search
            pchInput.addEventListener('keydown', (e) => {
                const items = document.querySelectorAll('.suggest-item');
                const isSugVisible = suggestionsBox && suggestionsBox.classList.contains('visible') && items.length > 0;
                if (e.key === 'Escape') {
                    if (typeof hideSuggestions === 'function') hideSuggestions();
                    pchInput.blur();
                } else if (e.key === 'ArrowDown' && isSugVisible) {
                    e.preventDefault();
                    activeSuggestionIndex = (activeSuggestionIndex + 1) % items.length;
                    if (typeof updateActiveSuggestion === 'function') updateActiveSuggestion(items);
                } else if (e.key === 'ArrowUp' && isSugVisible) {
                    e.preventDefault();
                    activeSuggestionIndex = (activeSuggestionIndex - 1 + items.length) % items.length;
                    if (typeof updateActiveSuggestion === 'function') updateActiveSuggestion(items);
                } else if (e.key === 'Enter') {
                    if (isSugVisible && activeSuggestionIndex >= 0 && items[activeSuggestionIndex]) {
                        e.preventDefault();
                        items[activeSuggestionIndex].click();
                    } else {
                        e.preventDefault();
                        const q = pchInput.value.trim();
                        if (q) {
                            if (typeof hideSuggestions === 'function') hideSuggestions();
                            showSearchResultsPage(q);
                        }
                    }
                }
            });
            // Keep both inputs in sync if real search changes programmatically
            const origOnInput = songSearchInput.oninput;
            songSearchInput.addEventListener('input', () => {
                if (document.activeElement !== pchInput) {
                    pchInput.value = songSearchInput.value;
                }
            });
        }

        // ============================================================
        // VOLUME CONTROLS (Keyboard & Scroll)
        // ============================================================
        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            
            if (e.code === 'Space') {
                e.preventDefault();
                if (playPauseBtn && !playPauseBtn.disabled) playPauseBtn.click();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                let v = Math.min(1, audioPlayer.volume + 0.05);
                audioPlayer.volume = v;
                showToast(`Volume: ${Math.round(v * 100)}%`);
                if (window.updateVolumeUI) window.updateVolumeUI(v);
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                let v = Math.max(0, audioPlayer.volume - 0.05);
                audioPlayer.volume = v;
                showToast(`Volume: ${Math.round(v * 100)}%`);
                if (window.updateVolumeUI) window.updateVolumeUI(v);
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                if (nextBtn && !nextBtn.disabled) nextBtn.click();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (prevBtn && !prevBtn.disabled) prevBtn.click();
            } else if (e.key.toLowerCase() === 'l') {
                e.preventDefault();
                const lyricsBtn = document.getElementById('player-lyrics-btn') || document.getElementById('lyrics-btn');
                if (lyricsBtn) lyricsBtn.click();
            } else if (e.key.toLowerCase() === 'q') {
                e.preventDefault();
                if (typeof toggleQueue === 'function') {
                    toggleQueue();
                } else {
                    const queueNavBtn = document.getElementById('floating-queue-btn');
                    if (queueNavBtn) queueNavBtn.click();
                }
            }
        });

        const volCoverWrapper = document.getElementById('cover-art-container');
        if (volCoverWrapper) {
            volCoverWrapper.addEventListener('wheel', (e) => {
                e.preventDefault();
                let v = audioPlayer.volume;
                if (e.deltaY < 0) {
                    v = Math.min(1, v + 0.05);
                } else {
                    v = Math.max(0, v - 0.05);
                }
                audioPlayer.volume = v;
                showToast(`Volume: ${Math.round(v * 100)}%`);
            });
        }

        // ============================================================
        // FULL SCREEN & AUTO-HIDE UI LOGIC
        // ============================================================
        const fullScreenBtn = document.getElementById('full-screen-btn');
        if (fullScreenBtn) {
            fullScreenBtn.addEventListener('click', () => {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(err => console.log(err));
                } else {
                    document.exitFullscreen();
                }
            });
        }

        document.addEventListener('fullscreenchange', () => {
            const isFs = !!document.fullscreenElement;
            if (isFs) {
                document.body.classList.add('full-screen-mode');
            } else {
                document.body.classList.remove('full-screen-mode');
                document.body.classList.remove('show-ui');
            }
            const enterIcon = fullScreenBtn?.querySelector('.fs-enter-icon');
            const exitIcon = fullScreenBtn?.querySelector('.fs-exit-icon');
            if (enterIcon && exitIcon) {
                enterIcon.style.display = isFs ? 'none' : 'block';
                exitIcon.style.display = isFs ? 'block' : 'none';
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (document.fullscreenElement) {
                // Show UI if mouse is on the left third of screen OR top right corner
                if (e.clientX < window.innerWidth * 0.3 || (e.clientX > window.innerWidth - 300 && e.clientY < 100)) {
                    document.body.classList.add('show-ui');
                } else {
                    document.body.classList.remove('show-ui');
                }
            }
        });

        // ============================================================
        // GLOBAL COVER URL HELPER — routes ALL images through backend
        // This proxy: 1) fetches iTunes artwork, 2) falls back to YT thumb
        // No CORS, no expiry, works from any device on the network!
        // ============================================================
        function resolveYtThumb(ytThumb, size = 'card') {
            if (!ytThumb || typeof ytThumb !== 'string') return '';
            if (ytThumb.includes('/api/cover')) {
                try {
                    const parsed = new URL(ytThumb, window.location.origin);
                    const orig = parsed.searchParams.get('yt_thumb');
                    if (orig && orig.startsWith('http')) return resolveYtThumb(orig, size);
                } catch(e) {}
                return '';
            }
            
            // Optimize Google/YouTube Music thumbnail sizes: 540x540 for cards, 1200x1200 for player
            if (ytThumb.includes('googleusercontent.com') || ytThumb.includes('ggpht.com') || ytThumb.includes('scdn.co')) {
                const targetDim = size === 'large' ? 'w1200-h1200' : 'w540-h540';
                if (ytThumb.includes('=')) {
                    return ytThumb.split('=')[0] + `=${targetDim}-l90-rj`;
                }
                return ytThumb.replace('ab67616d0000b273', 'ab67616d00001e02');
            }

            return ytThumb;
        }

        function getCoverUrl(query, ytThumb, vid, isPlayerScreen = false) {
            let thumb = resolveYtThumb(ytThumb, isPlayerScreen ? 'large' : 'card');
            
            // If thumb is already an official square Google / YouTube Music / Spotify cover, use it directly!
            if (thumb && (thumb.includes('googleusercontent.com') || thumb.includes('ggpht.com') || thumb.includes('scdn.co'))) {
                return thumb;
            }

            // For player screen: route through /api/cover to fetch verified ultra-HD artwork
            if (isPlayerScreen) {
                const params = new URLSearchParams();
                if (query) params.set('q', query);
                if (thumb && thumb.startsWith('http')) params.set('yt_thumb', thumb);
                if (vid) params.set('vid', vid);
                params.set('hd', 'true');
                return `/api/cover?${params.toString()}`;
            }

            // Direct CDN loading for snappy UI
            if (thumb && thumb.startsWith('http')) {
                return thumb;
            }

            if (vid) {
                return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
            }
            
            return 'default_cover.jpg';
        }

        function getEntryCoverUrl(entry) {
            const title = entry.title || '';
            const artist = entry.artist || '';
            const query = `${title} ${artist}`.trim();
            let thumb = resolveYtThumb(entry.cover || entry.ytThumb, 'card');
            const videoId = entry.videoId || entry.id;
            if (!thumb && videoId) {
                thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
            }
            return getCoverUrl(query, thumb, videoId);
        }

        document.addEventListener('error', (e) => {
            const img = e.target;
            if (img.tagName !== 'IMG' || img.dataset.fallbackDone === '2') return;
            
            // 1. Smart YouTube HD Step-Down: maxresdefault / hq720 / sddefault -> hqdefault (100% exists)
            if (img.src.includes('/maxresdefault.jpg') || img.src.includes('/hq720.jpg') || img.src.includes('/sddefault.jpg')) {
                img.src = img.src.replace(/\/maxresdefault\.jpg|\/hq720\.jpg|\/sddefault\.jpg/g, '/hqdefault.jpg');
                return;
            }
            
            // 2. Only allow HD Apple Music lookup for the actual player cover screen (#cover-art)
            const isPlayerArt = img.id === 'cover-art' || img.id === 'player-bg-art' || img.classList.contains('player-cover-target');
            const q = img.dataset.query || img.closest('[data-query]')?.getAttribute('data-query');
            if (isPlayerArt && q && img.dataset.fallbackDone !== '1') {
                img.dataset.fallbackDone = '1';
                img.src = getCoverUrl(q, '', '', true);
                return;
            }

            // 3. Guaranteed instant fallback for all cards (0 network latency)
            if (!img.src.includes('default_cover.jpg')) {
                img.dataset.fallbackDone = '2';
                img.src = 'default_cover.jpg';
            }
        }, true);

        function setupLazyCovers(root = document) {
            const images = root.querySelectorAll('img[data-src]');
            if (!images.length) return;
            if (!('IntersectionObserver' in window)) {
                images.forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
                return;
            }
            const io = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) return;
                    const img = entry.target;
                    if (img.dataset.src) {
                        img.src = img.dataset.src;
                        img.removeAttribute('data-src');
                    }
                    io.unobserve(img);
                });
            }, { rootMargin: '120px', threshold: 0.01 });
            images.forEach(img => io.observe(img));
        }

        // ============================================================
        // SETTINGS ENGINE — All settings, fully working, persisted
        // ============================================================
        const SETTINGS_KEY = 'app_settings_v1';
        const DEFAULT_SETTINGS = {
            accentColor: '#ffffff', accentRgb: '255,255,255',
            bgBrightness: 50, liquidSpeed: 100, glassBlur: '30px', cardLayout: 'vinyl',
            audioQuality: 'hq', playbackSpeed: 100, crossfade: 3,
            autoplay: true, sleepTimerMins: 0,
            normalizeVolume: false, lyricsFontSize: 'medium',
            lyricsFont: 'default', titleFont: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Inter", sans-serif', headingFont: 'Newsreader', lyricsStyle: 'bold',
            lyricsTransition: 'cinematic',
            miniPlayerStyle: 'pill', doubleTapSeek: true,
            haptic: true, incognito: false
        };

        const LEGACY_LYRICS_SIZE_MAP = {
            'clamp(0.9rem,1.8vw,1.6rem)': 'small',
            'clamp(1.2rem,2.5vw,2.2rem)': 'medium',
            'clamp(1.5rem,3.2vw,2.8rem)': 'large',
            'clamp(1.8rem,4vw,3.5rem)': 'xlarge'
        };
        const VALID_LYRICS_TRANSITIONS = ['cascade', 'spring', 'slide', 'cinematic'];

        function normalizeLyricsFontSizeKey(val) {
            if (!val) return 'medium';
            if (LEGACY_LYRICS_SIZE_MAP[val]) return LEGACY_LYRICS_SIZE_MAP[val];
            if (['small', 'medium', 'large', 'xlarge'].includes(val)) return val;
            return 'medium';
        }

        function loadSettings() {
            try {
                const s = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
                let changed = false;
                const oldRainbowColors = ['#ff476d', '#bf5af2', '#0a84ff', '#30d158', '#ffd60a', '#ff9f0a', '#ff375f', '#64d2ff'];
                if (oldRainbowColors.includes((s.accentColor || '').toLowerCase())) {
                    s.accentColor = '#ffffff';
                    s.accentRgb = '255,255,255';
                    changed = true;
                }
                const normalizedSize = normalizeLyricsFontSizeKey(s.lyricsFontSize);
                if (LEGACY_LYRICS_SIZE_MAP[s.lyricsFontSize]) {
                    s.lyricsFontSize = normalizedSize;
                    changed = true;
                }
                if (!VALID_LYRICS_TRANSITIONS.includes(s.lyricsTransition)) {
                    s.lyricsTransition = 'cinematic';
                    changed = true;
                }
                if (!localStorage.getItem('axio_lrc_default_cinematic_v1')) {
                    if (s.lyricsTransition === 'cascade') {
                        s.lyricsTransition = 'cinematic';
                        changed = true;
                    }
                    localStorage.setItem('axio_lrc_default_cinematic_v1', '1');
                }
                if (changed) saveSettings(s);
                return s;
            }
            catch(e) { return { ...DEFAULT_SETTINGS }; }
        }
        function saveSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

        let appSettings = loadSettings();
        let sleepTimerInterval = null;
        let audioContext = null, gainNode = null;

        function applySettings(s) {
            const root = document.documentElement;
            // Accent color
            root.style.setProperty('--accent', s.accentColor);
            root.style.setProperty('--accent-rgb', s.accentRgb);

            // Contrast foreground color for text/icons on accent backgrounds
            const rgbArr = (s.accentRgb || '255,255,255').split(',').map(Number);
            const luminance = (0.299 * (rgbArr[0] || 255) + 0.587 * (rgbArr[1] || 255) + 0.114 * (rgbArr[2] || 255)) / 255;
            const accentFg = luminance > 0.65 ? '#0a0a0c' : '#ffffff';
            root.style.setProperty('--accent-fg', accentFg);
            // Background brightness & Liquid speed
            const bgPct = Number.isFinite(Number(s.bgBrightness)) ? Number(s.bgBrightness) : 50;
            root.style.setProperty('--bg-brightness', bgPct / 100);
            root.style.setProperty('--webgl-brightness', ((0.76 * bgPct) / 50).toFixed(3));
            if (window.AxioShaderEngine?.setBrightnessScale) {
                window.AxioShaderEngine.setBrightnessScale(bgPct / 50);
            }
            const liqPct = Number.isFinite(Number(s.liquidSpeed)) ? Number(s.liquidSpeed) : 100;
            if (window.AxioShaderEngine?.setSpeedScale) {
                window.AxioShaderEngine.setSpeedScale(liqPct / 100);
            }
            // Glass blur
            root.style.setProperty('--glass-blur', s.glassBlur);
            // Title font: Apple Music System Font Stack
            root.style.setProperty('--title-font', '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", "Inter", sans-serif');

            // Section heading font locked permanently to Apple HIG SF Pro Display
            root.style.setProperty('--font-heading', '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", sans-serif');
            // Lyrics font size & family & style & line transition animation
            const fontSizeMap = {
                small: 'clamp(1.38rem, 2.35vw, 2.15rem)',
                medium: 'clamp(1.85rem, 3.15vw, 2.85rem)',
                large: 'clamp(2.15rem, 3.65vw, 3.35rem)',
                xlarge: 'clamp(2.45rem, 4.2vw, 3.9rem)'
            };
            const sizeKey = normalizeLyricsFontSizeKey(s.lyricsFontSize);
            const resolvedFontSize = fontSizeMap[sizeKey]
                || (typeof s.lyricsFontSize === 'string' && (s.lyricsFontSize.includes('rem') || s.lyricsFontSize.includes('px')) ? s.lyricsFontSize : fontSizeMap.medium);
            root.style.setProperty('--lyrics-font-size', resolvedFontSize);

            const transitionMode = VALID_LYRICS_TRANSITIONS.includes(s.lyricsTransition) ? s.lyricsTransition : 'cinematic';
            root.dataset.lyricsTransition = transitionMode;
            const dockTransBtn = document.getElementById('lyrics-transition-dock-btn');
            if (dockTransBtn) {
                const shortLabels = { cascade: 'Cascade', spring: 'Spring', slide: 'Slide', cinematic: 'Cinema' };
                const span = dockTransBtn.querySelector('.dock-motion-label');
                if (span) span.textContent = shortLabels[transitionMode] || 'Cinema';
                dockTransBtn.classList.toggle('active', transitionMode !== 'cinematic');
            }

            const fontMap = {
                default: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Inter', 'Helvetica Neue', sans-serif",
                inter: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                sfpro: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Inter', sans-serif",
                outfit: "'Outfit', sans-serif",
                playfair: "'Playfair Display', serif",
                cinzel: "'Cinzel', serif",
                lobster: "'Lobster', cursive",
                bebas: "'Bebas Neue', cursive",
                "'Courier New', monospace": "'Courier New', monospace"
            };
            const resolvedFont = fontMap[s.lyricsFont]
                || (typeof s.lyricsFont === 'string' && s.lyricsFont.trim() && s.lyricsFont !== 'default' ? s.lyricsFont : fontMap.default);
            root.style.setProperty('--lyrics-font-family', resolvedFont);

            // Lyrics active style (supports both mobile .lyric-line and desktop Braccato .blyrics--active)
            const styleTag = document.getElementById('dynamic-lyric-style') || (() => {
                const t = document.createElement('style'); t.id = 'dynamic-lyric-style';
                document.head.appendChild(t); return t;
            })();
            if (s.lyricsStyle === 'glow') {
                styleTag.textContent =
                    '.lyric-line.active-line { text-shadow: 0 0 18px rgba(255, 255, 255, 0.55); filter: blur(0px) drop-shadow(0 0 var(--axio-lrc-glow-radius, 0.65rem) rgba(255, 255, 255, 0.55)) !important; }\n' +
                    '#braccato-desktop-lyrics .blyrics-container > div:is(.axio--line-current, .blyrics--active) .blyrics-line-main { text-shadow: 0 0 22px rgba(255, 255, 255, 0.52); filter: drop-shadow(0 0 14px rgba(255, 255, 255, 0.48)) !important; }';
            } else if (s.lyricsStyle === 'underline') {
                styleTag.textContent =
                    '.lyric-line.active-line { text-decoration: underline; text-decoration-color: rgba(255, 255, 255, 0.7); }\n' +
                    '#braccato-desktop-lyrics .blyrics--active .blyrics-line-main { text-decoration: underline; text-decoration-color: rgba(255, 255, 255, 0.75); text-underline-offset: 6px; }';
            } else {
                styleTag.textContent =
                    '#braccato-desktop-lyrics .blyrics--active { --blyrics-font-weight: 700; }';
            }
            if (typeof applyLyricsAnimationSettings === 'function') {
                applyLyricsAnimationSettings();
            }
            if (window.AxioBraccato?.setTransitionMode) {
                window.AxioBraccato.setTransitionMode(transitionMode);
            } else if (window.AxioBraccato?.reapplyTheme) {
                window.AxioBraccato.reapplyTheme();
            }
            // Playback speed
            audioPlayer.playbackRate = s.playbackSpeed / 100;
            // Mini player style
            const mp = document.getElementById('mini-player');
            mp.classList.remove('mp-pill', 'mp-card', 'mp-bar');
            mp.classList.add(`mp-${s.miniPlayerStyle}`);
            // Card layout on home
            document.querySelectorAll('.vinyl-scroll-container').forEach(c => {
                c.classList.remove('layout-grid', 'layout-list');
                if (s.cardLayout !== 'vinyl') c.classList.add(`layout-${s.cardLayout}`);
            });
        }

        function syncSettingsUI(s) {
            // Accent swatches
            let matchedPreset = false;
            document.querySelectorAll('.color-swatch:not(.custom-color-swatch)').forEach(sw => {
                const isMatch = (sw.dataset.color || '').toLowerCase() === (s.accentColor || '').toLowerCase();
                sw.classList.toggle('active', isMatch);
                if (isMatch) matchedPreset = true;
            });
            const customSwatch = document.getElementById('custom-accent-swatch');
            if (customSwatch) {
                customSwatch.classList.toggle('active', !matchedPreset);
                if (!matchedPreset && s.accentColor) {
                    customSwatch.style.background = s.accentColor;
                } else {
                    customSwatch.style.background = '';
                }
            }
            const customPicker = document.getElementById('custom-accent-picker');
            if (customPicker && s.accentColor && s.accentColor.startsWith('#')) {
                customPicker.value = s.accentColor;
            }
            const bbs = document.getElementById('bg-brightness-slider');
            const bgPct = Number.isFinite(Number(s.bgBrightness)) ? Number(s.bgBrightness) : 50;
            if (bbs) bbs.value = bgPct;
            const bbl = document.getElementById('bg-brightness-label');
            if (bbl) bbl.textContent = `${bgPct}%`;
            const lssSpeed = document.getElementById('bg-liquid-speed-slider');
            const liqPct = Number.isFinite(Number(s.liquidSpeed)) ? Number(s.liquidSpeed) : 100;
            if (lssSpeed) lssSpeed.value = liqPct;
            const lsl = document.getElementById('bg-liquid-speed-label');
            if (lsl) lsl.textContent = `${(liqPct / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}x`;
            const gbs = document.getElementById('glass-blur-select');
            if (gbs) gbs.value = s.glassBlur;
            const cls = document.getElementById('card-layout-select');
            if (cls) cls.value = s.cardLayout;
            const aqs = document.getElementById('audio-quality-select');
            if (aqs) aqs.value = s.audioQuality;
            const spd = document.getElementById('speed-slider');
            if (spd) { spd.value = s.playbackSpeed; document.getElementById('speed-label').textContent = (s.playbackSpeed/100).toFixed(2).replace('.00','').replace('.25','¼').replace('.50','½').replace('.75','¾') + 'x'; }
            const cfs = document.getElementById('crossfade-slider');
            if (cfs) { cfs.value = s.crossfade; document.getElementById('crossfade-label').textContent = s.crossfade + 's'; }
            const apt = document.getElementById('autoplay-toggle');
            if (apt) apt.checked = s.autoplay;
            const nv = document.getElementById('normalize-toggle');
            if (nv) nv.checked = s.normalizeVolume;
            const lss = document.getElementById('lyrics-size-select');
            if (lss) lss.value = normalizeLyricsFontSizeKey(s.lyricsFontSize);
            const lfs = document.getElementById('lyrics-font-select');
            if (lfs) lfs.value = s.lyricsFont || 'default';
            const lst = document.getElementById('lyrics-style-select');
            if (lst) lst.value = s.lyricsStyle || 'bold';
            const ltr = document.getElementById('lyrics-transition-select');
            if (ltr) ltr.value = VALID_LYRICS_TRANSITIONS.includes(s.lyricsTransition) ? s.lyricsTransition : 'cinematic';
            const ltl = document.getElementById('lyrics-translate-lang-select');
            if (ltl) ltl.value = localStorage.getItem('axio_lyrics_target_lang') || window._lyricsTargetLang || 'en';
            const ldp = document.getElementById('lyrics-default-provider-select');
            if (ldp) ldp.value = localStorage.getItem('axio_lyrics_default_provider') || 'all';
            const mps = document.getElementById('mini-player-style-select');
            if (mps) mps.value = s.miniPlayerStyle;
            const dts = document.getElementById('doubletap-toggle');
            if (dts) dts.checked = s.doubleTapSeek;
            const hpt = document.getElementById('haptic-toggle');
            if (hpt) hpt.checked = s.haptic;
            const igt = document.getElementById('incognito-toggle');
            if (igt) igt.checked = s.incognito;

        }

        function setupSettingsUI() {

            // Lyrics size
            document.getElementById('lyrics-size-select')?.addEventListener('change', (e) => {
                appSettings.lyricsFontSize = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Lyrics font
            document.getElementById('lyrics-font-select')?.addEventListener('change', (e) => {
                appSettings.lyricsFont = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
        }

        function initSettingsListeners() {
            // Accent color swatches (presets)
            document.querySelectorAll('.color-swatch:not(.custom-color-swatch)').forEach(sw => {
                sw.addEventListener('click', () => {
                    appSettings.accentColor = sw.dataset.color;
                    appSettings.accentRgb = sw.dataset.rgb;
                    saveSettings(appSettings); applySettings(appSettings); syncSettingsUI(appSettings);
                });
            });

            // Custom color picker input
            const customPicker = document.getElementById('custom-accent-picker');
            if (customPicker) {
                customPicker.addEventListener('input', (e) => {
                    const hex = e.target.value;
                    const r = parseInt(hex.slice(1, 3), 16) || 255;
                    const g = parseInt(hex.slice(3, 5), 16) || 255;
                    const b = parseInt(hex.slice(5, 7), 16) || 255;
                    appSettings.accentColor = hex;
                    appSettings.accentRgb = `${r},${g},${b}`;
                    saveSettings(appSettings);
                    applySettings(appSettings);
                    syncSettingsUI(appSettings);
                });
            }
            // Background brightness
            document.getElementById('bg-brightness-slider')?.addEventListener('input', (e) => {
                appSettings.bgBrightness = parseInt(e.target.value, 10) || 50;
                const bbl = document.getElementById('bg-brightness-label');
                if (bbl) bbl.textContent = `${appSettings.bgBrightness}%`;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Liquid motion speed
            document.getElementById('bg-liquid-speed-slider')?.addEventListener('input', (e) => {
                appSettings.liquidSpeed = parseInt(e.target.value, 10) || 100;
                const lsl = document.getElementById('bg-liquid-speed-label');
                if (lsl) lsl.textContent = `${(appSettings.liquidSpeed / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}x`;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Glass blur
            document.getElementById('glass-blur-select')?.addEventListener('change', (e) => {
                appSettings.glassBlur = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Card layout
            document.getElementById('card-layout-select')?.addEventListener('change', (e) => {
                appSettings.cardLayout = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Audio quality
            document.getElementById('audio-quality-select')?.addEventListener('change', (e) => {
                appSettings.audioQuality = e.target.value;
                saveSettings(appSettings);
            });
            // Playback speed
            document.getElementById('speed-slider')?.addEventListener('input', (e) => {
                appSettings.playbackSpeed = parseInt(e.target.value);
                audioPlayer.playbackRate = appSettings.playbackSpeed / 100;
                const labels = { 50:'0.5x', 75:'0.75x', 100:'1x', 125:'1.25x', 150:'1.5x', 175:'1.75x', 200:'2x' };
                document.getElementById('speed-label').textContent = labels[appSettings.playbackSpeed] || appSettings.playbackSpeed/100 + 'x';
                saveSettings(appSettings);
            });
            // Crossfade
            document.getElementById('crossfade-slider')?.addEventListener('input', (e) => {
                appSettings.crossfade = parseInt(e.target.value);
                document.getElementById('crossfade-label').textContent = appSettings.crossfade + 's';
                saveSettings(appSettings);
            });
            // Autoplay
            document.getElementById('autoplay-toggle')?.addEventListener('change', (e) => {
                appSettings.autoplay = e.target.checked;
                saveSettings(appSettings);
                if (typeof updateQueueControlsState === 'function') updateQueueControlsState();
            });
            // Normalize
            document.getElementById('normalize-toggle')?.addEventListener('change', (e) => {
                appSettings.normalizeVolume = e.target.checked;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Sleep timer
            document.getElementById('sleep-timer-start-btn')?.addEventListener('click', () => {
                clearInterval(sleepTimerInterval);
                const mins = parseInt(document.getElementById('sleep-timer-select').value);
                if (mins === 0) { document.getElementById('sleep-timer-display').textContent = 'Auto-pause countdown'; return; }
                let remaining = mins * 60;
                const display = document.getElementById('sleep-timer-display');
                sleepTimerInterval = setInterval(() => {
                    remaining--;
                    const m = Math.floor(remaining / 60), s = remaining % 60;
                    display.textContent = `Sleeping in ${m}:${s.toString().padStart(2,'0')}`;
                    if (remaining <= 0) {
                        clearInterval(sleepTimerInterval);
                        // Fade out and pause
                        const fadeOut = setInterval(() => {
                            if (audioPlayer.volume > 0.05) { audioPlayer.volume = Math.max(0, audioPlayer.volume - 0.05); }
                            else { audioPlayer.pause(); audioPlayer.volume = 1; clearInterval(fadeOut); display.textContent = 'Auto-pause countdown'; }
                        }, 200);
                    }
                }, 1000);
                display.textContent = `Sleeping in ${mins}:00`;
            });

            // Lyrics size
            document.getElementById('lyrics-size-select')?.addEventListener('change', (e) => {
                appSettings.lyricsFontSize = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Lyrics font
            document.getElementById('lyrics-font-select')?.addEventListener('change', (e) => {
                appSettings.lyricsFont = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Lyrics style
            document.getElementById('lyrics-style-select')?.addEventListener('change', (e) => {
                appSettings.lyricsStyle = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Lyrics line transition animation
            document.getElementById('lyrics-transition-select')?.addEventListener('change', (e) => {
                appSettings.lyricsTransition = VALID_LYRICS_TRANSITIONS.includes(e.target.value) ? e.target.value : 'cinematic';
                saveSettings(appSettings); applySettings(appSettings);
            });
            window.cycleLyricsTransitionMode = function(ev) {
                if (ev) ev.stopPropagation();
                const current = VALID_LYRICS_TRANSITIONS.includes(appSettings.lyricsTransition) ? appSettings.lyricsTransition : 'cinematic';
                const next = VALID_LYRICS_TRANSITIONS[(VALID_LYRICS_TRANSITIONS.indexOf(current) + 1) % VALID_LYRICS_TRANSITIONS.length];
                appSettings.lyricsTransition = next;
                saveSettings(appSettings);
                applySettings(appSettings);
                syncSettingsUI(appSettings);
                const labels = {
                    cascade: 'Apple Cascade',
                    spring: 'Elastic Spring Lift',
                    slide: 'Kinetic Slide & Glide',
                    cinematic: 'Cinematic Focus Pull'
                };
                if (typeof showToast === 'function') showToast(`✨ Lyrics Motion: ${labels[next] || next}`);
            };
            // Lyrics Translation Language
            document.getElementById('lyrics-translate-lang-select')?.addEventListener('change', async (e) => {
                window._lyricsTargetLang = e.target.value;
                localStorage.setItem('axio_lyrics_target_lang', e.target.value);
                if (lyricsData && lyricsData.length > 0) {
                    lyricsData.forEach(l => l.translation = '');
                    if (window._lyricsTranslationEnabled) {
                        showToast("🌐 Updating translation language...");
                        await window.fetchTranslationsForLines(lyricsData);
                        renderLyrics();
                    }
                }
            });
            // Lyrics Default Provider
            document.getElementById('lyrics-default-provider-select')?.addEventListener('change', (e) => {
                localStorage.setItem('axio_lyrics_default_provider', e.target.value);
            });
            // Mini player style
            document.getElementById('mini-player-style-select')?.addEventListener('change', (e) => {
                appSettings.miniPlayerStyle = e.target.value;
                saveSettings(appSettings); applySettings(appSettings);
            });
            // Double-tap seek
            document.getElementById('doubletap-toggle')?.addEventListener('change', (e) => {
                appSettings.doubleTapSeek = e.target.checked;
                saveSettings(appSettings);
            });
            // Haptic
            document.getElementById('haptic-toggle')?.addEventListener('change', (e) => {
                appSettings.haptic = e.target.checked;
                saveSettings(appSettings);
            });
            // Incognito
            document.getElementById('incognito-toggle')?.addEventListener('change', (e) => {
                appSettings.incognito = e.target.checked;
                saveSettings(appSettings);
            });
            // Export History
            document.getElementById('export-history-btn')?.addEventListener('click', () => {
                const history = localStorage.getItem('music_history_full') || '[]';
                const blob = new Blob([history], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `music_history_${new Date().toISOString().slice(0,10)}.json`;
                a.click();
            });
            // Clear queue
            document.getElementById('clear-queue-btn')?.addEventListener('click', () => {
                if (confirm('Clear entire queue?')) {
                    queueList = []; currentQueueIndex = -1; renderQueue();
                    alert('Queue cleared!');
                }
            });
            // Clear history
            document.getElementById('clear-history-btn')?.addEventListener('click', () => {
                if (confirm('Delete all listening history? This cannot be undone.')) {
                    localStorage.removeItem('music_history_full');
                    localStorage.removeItem('music_history');
                    alert('History cleared!');
                }
            });
            // Reset all settings
            document.getElementById('reset-settings-btn')?.addEventListener('click', () => {
                if (confirm('Reset ALL settings to default?')) {
                    appSettings = { ...DEFAULT_SETTINGS };
                    saveSettings(appSettings);
                    applySettings(appSettings);
                    syncSettingsUI(appSettings);
                    localStorage.setItem('axio_live_posters', 'true');
                    document.body.classList.remove('live-posters-disabled');
                    const lpToggle = document.getElementById('live-poster-toggle');
                    if (lpToggle) lpToggle.checked = true;
                    window.AxioLivePoster?.syncPlaybackState?.();
                    alert('Settings reset to defaults!');
                }
            });
        }

        // ============================================================
        // LIVE SEARCH SUGGESTIONS ENGINE
        // ============================================================
        const suggestionsBox = document.getElementById('search-suggestions');
        let activeFilter = 'all';
        let suggestDebounce = null;
        let isSelectingSuggestion = false;

        function ensureSuggestionsPosition() {
            if (!suggestionsBox) return;
            const isDesktop = window.innerWidth > 768;
            const desktopParent = document.querySelector('.pch-search-wrap');
            const mobileParent = document.getElementById('top-bar') || document.getElementById('top-bar-wrapper');
            if (isDesktop && desktopParent) {
                if (suggestionsBox.parentElement !== desktopParent) {
                    desktopParent.appendChild(suggestionsBox);
                }
            } else if (mobileParent) {
                if (suggestionsBox.parentElement !== mobileParent) {
                    mobileParent.appendChild(suggestionsBox);
                }
            }
        }
        window.addEventListener('resize', ensureSuggestionsPosition);
        ensureSuggestionsPosition();

        // ── Global Back Button & Navigation Stack (Zero Loops) ──
        const globalBackBtn = document.getElementById('global-back-btn');
        const screenHistory = [];

        function getActiveScreenId() {
            const ids = ['home-screen','player-screen','history-screen','focus-screen','settings-screen','artist-screen','album-screen','library-screen','search-screen','playlist-full-screen'];
            return ids.find(id => document.getElementById(id)?.classList.contains('active-screen')) || 'home-screen';
        }

        function runScreenPostLoad(screenId) {
            if (screenId === 'home-screen' && typeof refreshHomePersonalization === 'function') {
                requestAnimationFrame(() => refreshHomePersonalization());
            } else if (screenId === 'library-screen' && typeof renderFullLibrary === 'function') {
                requestAnimationFrame(() => renderFullLibrary());
            } else if (screenId === 'history-screen' && typeof renderHistory === 'function') {
                requestAnimationFrame(() => renderHistory());
            } else if (screenId === 'settings-screen' && typeof syncSettingsUI === 'function') {
                syncSettingsUI(appSettings);
            }
        }

        window.addEventListener('popstate', (e) => {
            const target = (e.state && e.state.screen) ? e.state.screen : (screenHistory.length > 0 ? screenHistory.pop() : 'home-screen');
            window._isNavigatingBack = true;
            try {
                if (typeof showScreenExcept === 'function') {
                    showScreenExcept(target, true);
                    runScreenPostLoad(target);
                }
            } finally {
                window._isNavigatingBack = false;
            }
        });

        function goBack() {
            const current = getActiveScreenId();
            if (current === 'home-screen') return;
            let prev = null;
            while (screenHistory.length > 0) {
                const candidate = screenHistory.pop();
                if (candidate && candidate !== current) {
                    prev = candidate;
                    break;
                }
            }
            if (!prev) prev = 'home-screen';

            window._isNavigatingBack = true;
            try {
                if (typeof showScreenExcept === 'function') {
                    showScreenExcept(prev, true);
                }
                if (window.history && window.history.replaceState) {
                    window.history.replaceState({ screen: prev }, '', '#' + prev);
                }
                runScreenPostLoad(prev);
            } finally {
                window._isNavigatingBack = false;
            }
        }
        window.goBack = goBack;
        globalBackBtn?.addEventListener('click', goBack);

        // Close suggestions on outside click
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.pch-search-wrap') && !e.target.closest('#top-bar') && !e.target.closest('#top-bar-wrapper') && !e.target.closest('#search-suggestions')) {
                hideSuggestions();
            }
        });

        let activeSuggestionIndex = -1;

        async function fetchSuggestions(q, filter) {
            ensureSuggestionsPosition();
            suggestionsBox.innerHTML = '<div class="suggest-spinner"><div class="suggest-spinner-glass"></div>Searching...</div>';
            suggestionsBox.classList.add('visible');
            activeSuggestionIndex = -1;
            try {
                const res = await fetch(`/api/suggest?q=${encodeURIComponent(q)}&filter=${filter}`);
                const data = await res.json();
                renderSuggestions(data.results || []);
            } catch(e) {
                suggestionsBox.innerHTML = '<div class="suggest-spinner">Could not reach server.</div>';
            }
        }

        function renderSuggestions(results) {
            if (!results.length) {
                suggestionsBox.innerHTML = '<div class="suggest-spinner">No results found</div>';
                return;
            }
            suggestionsBox.innerHTML = '';
            results.forEach((r, i) => {
                const item = document.createElement('div');
                item.className = 'suggest-item';
                item.style.animationDelay = `${i * 30}ms`;

                const coverClass = r.type === 'artist' ? 'suggest-cover artist-cover' : 'suggest-cover';
                const coverSrc = r.cover ? getCoverUrl(r.query, r.cover, r.id || r.videoId) : 'default_cover.jpg';
                const badgeClass = `suggest-badge badge-${r.type}`;
                const badgeLabel = r.type === 'video' ? '🎬 Video' : r.type === 'artist' ? '👤 Artist' : r.type === 'album' ? '💿 Album' : '🎵 Song';
                const artistLine = r.artist ? `<div class="suggest-artist">${r.artist}</div>` : '';

                item.innerHTML = `
                    <img src="${coverSrc}" class="${coverClass}" loading="lazy">
                    <div class="suggest-info">
                        <div class="suggest-title">${r.title}</div>
                        ${artistLine}
                    </div>
                    <span class="${badgeClass}">${badgeLabel}</span>
                `;

                item.addEventListener('mousedown', (e) => {
                    e.preventDefault(); // Don't blur the input
                    isSelectingSuggestion = true;
                });

                item.addEventListener('click', () => {
                    hideSuggestions();
                    songSearchInput.value = r.query;
                    if (pchInput) pchInput.value = r.query;
                    if (r.type === 'song' || r.type === 'video') {
                        if (r.videoId || r.id) {
                            window.playSong(r.videoId || r.id, r);
                        } else {
                            searchBtn.click();
                        }
                    } else if (r.type === 'artist') {
                        if (r.browseId) {
                            showArtistPage(r.browseId);
                        } else {
//                             songSearchInput.value = r.title + ' top songs';
                            searchBtn.click();
                        }
                    } else if (r.type === 'album') {
                        if (r.browseId) {
                            showAlbumPage(r.browseId);
                        } else {
                            songSearchInput.value = r.query;
                            searchBtn.click();
                        }
                    }
                    isSelectingSuggestion = false;
                });

                suggestionsBox.appendChild(item);
            });
        }

        function hideSuggestions() {
            suggestionsBox.classList.remove('visible');
            setTimeout(() => { if (!suggestionsBox.classList.contains('visible')) suggestionsBox.innerHTML = ''; }, 250);
        }

        // Debounced input listener
        const clearSearchBtn = document.getElementById('clear-search-btn');
        songSearchInput.addEventListener('input', () => {
            const q = songSearchInput.value.trim();
            clearSearchBtn.style.display = q.length > 0 ? 'block' : 'none';
            clearTimeout(suggestDebounce);
            if (q.length < 2) { hideSuggestions(); return; }
            suggestDebounce = setTimeout(() => fetchSuggestions(q, activeFilter), 300);
        });

        clearSearchBtn.addEventListener('click', () => {
            songSearchInput.value = '';
            clearSearchBtn.style.display = 'none';
            hideSuggestions();
            songSearchInput.focus();
        });

        songSearchInput.addEventListener('keydown', (e) => {
            const items = document.querySelectorAll('.suggest-item');
            if (e.key === 'Escape') {
                hideSuggestions();
            } else if (e.key === 'ArrowDown' && suggestionsBox.classList.contains('visible') && items.length > 0) {
                e.preventDefault();
                activeSuggestionIndex = (activeSuggestionIndex + 1) % items.length;
                updateActiveSuggestion(items);
            } else if (e.key === 'ArrowUp' && suggestionsBox.classList.contains('visible') && items.length > 0) {
                e.preventDefault();
                activeSuggestionIndex = (activeSuggestionIndex - 1 + items.length) % items.length;
                updateActiveSuggestion(items);
            } else if (e.key === 'Enter') {
                if (activeSuggestionIndex >= 0 && items.length > 0 && suggestionsBox.classList.contains('visible')) {
                    e.preventDefault();
                    items[activeSuggestionIndex].click();
                } else {
                    e.preventDefault();
                    const q = songSearchInput.value.trim();
                    if (q) { hideSuggestions(); showSearchResultsPage(q); }
                }
            }
        });

        function updateActiveSuggestion(items) {
            items.forEach((item, index) => {
                if (index === activeSuggestionIndex) {
                    item.classList.add('selected');
                    item.scrollIntoView({ block: 'nearest' });
                } else {
                    item.classList.remove('selected');
                }
            });
        }


        songSearchInput.addEventListener('blur', () => {
            if (!isSelectingSuggestion) setTimeout(hideSuggestions, 150);
        });

        songSearchInput.addEventListener('focus', () => {
            const q = songSearchInput.value.trim();
            if (q.length >= 2) fetchSuggestions(q, activeFilter);
        });

        // Double-click / Double-tap 10s seeking (-10s / +10s) with animated ripple badge
        function triggerSeekRipple(side) {
            if (!isSongLoaded || !appSettings?.doubleTapSeek) return;
            if (side === 'right') {
                audioPlayer.currentTime = Math.min(audioPlayer.duration || 9999, audioPlayer.currentTime + 10);
            } else {
                audioPlayer.currentTime = Math.max(0, audioPlayer.currentTime - 10);
            }

            const container = document.getElementById('cover-art-container') || document.getElementById('player-screen');
            if (container) {
                const existing = container.querySelector('.seek-ripple-indicator');
                if (existing) existing.remove();

                const ripple = document.createElement('div');
                ripple.className = `seek-ripple-indicator ${side === 'right' ? 'right-seek' : 'left-seek'}`;
                ripple.innerHTML = `
                    <div class="seek-ripple-icon">${side === 'right' ? 'â©' : 'âª'}</div>
                    <div>${side === 'right' ? '+10s' : '-10s'}</div>
                `;
                container.appendChild(ripple);
                setTimeout(() => ripple.remove(), 650);
            }
            if (navigator.vibrate) navigator.vibrate(30);
        }

        // Double click mouse listener on player cover art
        const coverArtEl = document.getElementById('cover-art-container');
        coverArtEl?.addEventListener('dblclick', (e) => {
            const rect = coverArtEl.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const side = clickX < rect.width / 2 ? 'left' : 'right';
            triggerSeekRipple(side);
        });

        // Touch double tap seek
        let lastTapTime = 0, lastTapSide = '';
        document.getElementById('player-screen')?.addEventListener('touchend', (e) => {
            if (!isSongLoaded) return;
            const now = Date.now();
            const screenW = window.innerWidth;
            const tapX = e.changedTouches[0].clientX;
            const side = tapX < screenW / 2 ? 'left' : 'right';
            if (now - lastTapTime < 380 && side === lastTapSide) {
                triggerSeekRipple(side);
            }
            lastTapTime = now; lastTapSide = side;
        });

        // Lyrics Toggle Button
        const lyricsToggleBtn = document.getElementById('lyrics-toggle-btn');
        const lyricsBtnLabel = document.getElementById('lyrics-btn-label');
        const playerLyricsBtn = document.getElementById('player-lyrics-btn');

        function setLyricsVisibility(hidden) {
            rightPanel.classList.toggle('lyrics-hidden', hidden);
            const playerScr = document.getElementById('player-screen');
            playerScr?.classList.toggle('cinematic-mode', hidden);
            playerScr?.classList.toggle('mobile-lyrics-active', !hidden);
            if (!hidden) playerScr?.classList.remove('mobile-queue-active');
            if (lyricsToggleBtn) lyricsToggleBtn.classList.toggle('lyrics-on', !hidden);
            if (lyricsBtnLabel) lyricsBtnLabel.textContent = hidden ? 'Lyrics OFF' : 'Lyrics ON';
            if (playerLyricsBtn) playerLyricsBtn.classList.toggle('active', !hidden);
            if (hidden && typeof updateCinematicCards === 'function') updateCinematicCards();
            if (appSettings.haptic && navigator.vibrate) navigator.vibrate(15);
        }

        lyricsToggleBtn?.addEventListener('click', () => {
            const isHidden = !rightPanel.classList.contains('lyrics-hidden');
            setLyricsVisibility(isHidden);
        });

        playerLyricsBtn?.addEventListener('click', (e) => {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const rPanel = document.getElementById('right-panel');
            if (rPanel && rPanel.dataset.view === 'queue') {
                if (typeof window.switchPlayerRightPanelView === 'function') {
                    window.switchPlayerRightPanelView('lyrics');
                }
                return;
            }
            const isHidden = !rightPanel.classList.contains('lyrics-hidden');
            setLyricsVisibility(isHidden);
        });

        // Haptic on key buttons
        ['play-pause-btn','next-btn','prev-btn','mini-play-pause-btn','mini-next-btn'].forEach(id => {
            document.getElementById(id)?.addEventListener('click', () => {
                if (appSettings.haptic && navigator.vibrate) navigator.vibrate(15);
            });
        });

        // Apply on boot
        applySettings(appSettings);
        initSettingsListeners();
        if (typeof window.initBetterLyricsDock === 'function') window.initBetterLyricsDock();
        syncSettingsUI(appSettings);

        // ========================================================
        // GPU-ACCELERATED SHARED POSTER FLIP TRANSITION
        // ========================================================
        let _posterMorphActiveAnim = null;
        let _posterMorphActiveClone = null;
        window._posterMorphInProgress = false;

        function cleanupPosterMorph() {
            if (_posterMorphActiveAnim) {
                try { _posterMorphActiveAnim.cancel(); } catch (e) {}
                _posterMorphActiveAnim = null;
            }
            if (_posterMorphActiveClone) {
                try { _posterMorphActiveClone.remove(); } catch (e) {}
                _posterMorphActiveClone = null;
            }
            document.body.classList.remove('poster-morph-active');
            const cac = document.getElementById('cover-art-container');
            const mc = document.getElementById('mini-cover');
            const mp = document.getElementById('mini-player');
            if (cac) { cac.style.opacity = '1'; cac.style.boxShadow = 'none'; cac.style.transition = ''; }
            if (mc) { mc.style.opacity = '1'; mc.style.boxShadow = 'none'; mc.style.transition = ''; }
            if (mp) mp.classList.remove('morph-docking');
            window._posterMorphInProgress = false;
        }

        function getMiniCoverRestingRect() {
            const mp = document.getElementById('mini-player');
            const mc = document.getElementById('mini-cover');
            if (!mp || !mc) return null;

            const wasHidden = mp.classList.contains('hidden-mini');
            if (wasHidden) {
                mp.style.transition = 'none';
                mp.classList.remove('hidden-mini');
            }
            const rect = mc.getBoundingClientRect();
            if (wasHidden) {
                mp.classList.add('hidden-mini');
                void mp.offsetWidth;
                mp.style.transition = '';
            }
            return rect;
        }

        function getPlayerCoverRestingRect() {
            const ps = document.getElementById('player-screen');
            const cac = document.getElementById('cover-art-container');
            if (!ps || !cac) return null;

            const wasHidden = ps.classList.contains('hidden-screen');
            const wasActive = ps.classList.contains('active-screen');
            if (wasHidden || !wasActive) {
                ps.style.transition = 'none';
                ps.classList.remove('hidden-screen');
                ps.classList.add('active-screen');
            }
            const rect = cac.getBoundingClientRect();
            if (wasHidden || !wasActive) {
                ps.classList.remove('active-screen');
                if (wasHidden) ps.classList.add('hidden-screen');
                void ps.offsetWidth;
                ps.style.transition = '';
            }
            return rect;
        }

        function triggerPosterMorph(direction, onScreenSwitch) {
            if (typeof isSongLoaded === 'undefined' || !isSongLoaded) {
                if (typeof onScreenSwitch === 'function') onScreenSwitch();
                return;
            }

            cleanupPosterMorph();

            const cac = document.getElementById('cover-art-container');
            const mc = document.getElementById('mini-cover');
            const mainImg = document.getElementById('cover-art') || document.getElementById('default-cover-icon');
            if (!cac || !mc) {
                if (typeof onScreenSwitch === 'function') onScreenSwitch();
                return;
            }

            const imgSrc = mc.src || (mainImg ? mainImg.src : '') || 'default_cover.jpg?v=3';

            let fromRect, toRect, fromRadius, toRadius;
            if (direction === 'collapse') {
                fromRect = cac.getBoundingClientRect();
                toRect = getMiniCoverRestingRect();
                fromRadius = '20px';
                toRadius = '14px';

                // Lock mini-player in resting position and fade in smoothly
                const mp = document.getElementById('mini-player');
                if (mp) {
                    mp.classList.remove('hidden-mini');
                    mp.classList.add('morph-docking');
                }
            } else {
                fromRect = getMiniCoverRestingRect();
                toRect = getPlayerCoverRestingRect();
                fromRadius = '14px';
                toRadius = '20px';
            }

            if (!fromRect || !toRect || fromRect.width === 0 || toRect.width === 0) {
                if (typeof onScreenSwitch === 'function') onScreenSwitch();
                return;
            }

            const clone = document.createElement('img');
            clone.id = 'poster-morph-clone';
            clone.src = imgSrc;
            clone.style.position = 'fixed';
            clone.style.left = fromRect.left + 'px';
            clone.style.top = fromRect.top + 'px';
            clone.style.width = fromRect.width + 'px';
            clone.style.height = fromRect.height + 'px';
            clone.style.borderRadius = fromRadius;
            clone.style.boxShadow = 'none';
            clone.style.objectFit = 'cover';
            clone.style.zIndex = '100000';
            clone.style.pointerEvents = 'none';
            clone.style.willChange = 'transform, border-radius';
            clone.style.transformOrigin = '0 0';
            clone.style.backfaceVisibility = 'hidden';
            document.body.appendChild(clone);
            _posterMorphActiveClone = clone;
            window._posterMorphInProgress = true;
            document.body.classList.add('poster-morph-active');

            if (direction === 'collapse') {
                cac.style.transition = 'none';
                cac.style.opacity = '0';
                // Zero-gap handover: mc remains at opacity 1 inside mini-player underneath the clone.
                // When clone arrives and is removed, mc is already 100% visible, eliminating the 0.5s disappearance.
                mc.style.transition = 'none';
                mc.style.opacity = '1';
                mc.style.boxShadow = 'none';
            } else {
                mc.style.transition = 'none';
                mc.style.opacity = '0';
                cac.style.transition = 'none';
                cac.style.opacity = '0';
            }

            if (typeof onScreenSwitch === 'function') {
                onScreenSwitch();
            }

            const deltaX = toRect.left - fromRect.left;
            const deltaY = toRect.top - fromRect.top;
            const scaleX = toRect.width / fromRect.width;
            const scaleY = toRect.height / fromRect.height;
            const compensatedTargetRadius = Math.round(parseFloat(toRadius) / scaleX) + 'px';

            const anim = clone.animate([
                {
                    transform: 'translate3d(0px, 0px, 0) scale(1, 1)',
                    borderRadius: fromRadius
                },
                {
                    transform: `translate3d(${deltaX}px, ${deltaY}px, 0) scale(${scaleX}, ${scaleY})`,
                    borderRadius: compensatedTargetRadius
                }
            ], {
                duration: 440,
                easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
                fill: 'forwards'
            });

            _posterMorphActiveAnim = anim;

            let finished = false;
            let fallbackTimer = null;
            const finishHandler = () => {
                if (finished) return;
                finished = true;
                if (fallbackTimer) clearTimeout(fallbackTimer);
                document.body.classList.remove('poster-morph-active');

                if (direction === 'collapse') {
                    if (mc) {
                        mc.style.transition = 'none';
                        mc.style.opacity = '1';
                        mc.style.boxShadow = 'none';
                    }
                    if (cac) {
                        cac.style.transition = 'none';
                        cac.style.opacity = '1';
                    }
                } else {
                    if (cac) {
                        cac.style.transition = 'none';
                        cac.style.opacity = '1';
                        cac.style.boxShadow = 'none';
                    }
                    if (mc) {
                        mc.style.transition = 'none';
                        mc.style.opacity = '1';
                        mc.style.boxShadow = 'none';
                    }
                }

                if (_posterMorphActiveClone) {
                    try { _posterMorphActiveClone.remove(); } catch (e) {}
                    _posterMorphActiveClone = null;
                }

                const mp = document.getElementById('mini-player');
                if (mp) mp.classList.remove('morph-docking');
                _posterMorphActiveAnim = null;
                window._posterMorphInProgress = false;

                requestAnimationFrame(() => {
                    if (cac) cac.style.transition = '';
                    if (mc) {
                        mc.style.transition = '';
                        mc.style.boxShadow = 'none';
                    }
                });
            };

            anim.onfinish = finishHandler;
            anim.oncancel = finishHandler;
            fallbackTimer = setTimeout(finishHandler, 460);
        }
        window.triggerPosterMorph = triggerPosterMorph;

        // Screen Switch Logic & Mini Player Logic
        const miniPlayer = document.getElementById('mini-player');
        const ghostCover = document.getElementById('ghost-cover');
        const miniCover = document.getElementById('mini-cover');
        const miniTitle = document.getElementById('mini-title');
        const miniArtist = document.getElementById('mini-artist');
        const miniPlayPauseBtn = document.getElementById('mini-play-pause-btn');

        miniPlayer.addEventListener('click', (e) => {
            if (e.target.closest('.mini-btn')) return;
            showPlayer();
        });
        
        miniPlayPauseBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (audioPlayer.paused) audioPlayer.play();
            else audioPlayer.pause();
        });

        document.getElementById('mini-next-btn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            document.getElementById('next-btn')?.click();
        });

        function showHome() {
            if (isSongLoaded) {
                miniPlayer.classList.remove('hidden-mini');
            }
            if (!window._isNavigatingBack && typeof screenHistory !== 'undefined') {
                screenHistory.length = 0;
            }
            showScreenExcept('home-screen');
            if (typeof refreshHomePersonalization === 'function') {
                requestAnimationFrame(() => refreshHomePersonalization());
            }
        }

        function showPlayer() {
            const playerScr = document.getElementById('player-screen');
            if (playerScr && playerScr.classList.contains('active-screen')) return;

            const miniPlayerEl = document.getElementById('mini-player');
            if (miniPlayerEl) miniPlayerEl.classList.add('hidden-mini');
            showScreenExcept('player-screen');
        }
        window.showPlayer = showPlayer;

        function showHistory() {
            if (isSongLoaded) {
                miniPlayer.classList.remove('hidden-mini');
            }
            showScreenExcept('history-screen');
            requestAnimationFrame(() => renderHistory());
        }

        function showSettings() {
            if (isSongLoaded) miniPlayer.classList.remove('hidden-mini');
            showScreenExcept('settings-screen');
            syncSettingsUI(appSettings);
        }
        window.showHome = showHome;
        window.showLibrary = showLibrary;
        window.showHistory = showHistory;
        window.showSettings = showSettings;

        // --- HISTORY & HOME PERSONALIZATION LOGIC ---
        function getHistoryList() {
            try {
                const historyStr = localStorage.getItem('music_history_full') || '[]';
                const list = JSON.parse(historyStr);
                let modified = false;
                const normalized = (list || []).map(item => {
                    if (!item) return null;
                    const vid = item.videoId || item.id || '';
                    const artist = item.artist || item.uploader || '';
                    if (!item.videoId && vid) {
                        item.videoId = vid;
                        modified = true;
                    }
                    if (!item.artist && artist) {
                        item.artist = artist;
                        modified = true;
                    }
                    if (!item.cover && vid) {
                        item.cover = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
                        modified = true;
                    }
                    return item;
                }).filter(Boolean);
                if (modified) {
                    localStorage.setItem('music_history_full', JSON.stringify(normalized));
                }
                return normalized;
            } catch(e) {
                return [];
            }
        }
        window.getHistoryList = getHistoryList;

        function refreshHomePersonalization() {
            try {
                const historyList = getHistoryList();
                const jumpSection = document.getElementById('jump-back-in-section');
                if (historyList && historyList.length > 0) {
                    if (jumpSection) jumpSection.style.display = 'block';
                    const uniqueHistory = [];
                    const seen = new Set();
                    for (let h of historyList) {
                        const uid = (h.videoId || h.id || '') + '|' + (h.title || '');
                        if (!seen.has(uid)) {
                            seen.add(uid);
                            uniqueHistory.push(h);
                        }
                    }

                    // Pad with liked songs or available history so every desktop slide has 18 items (no 2-card gap)
                    let filledHistory = [...uniqueHistory];
                    const remainder = filledHistory.length % 18;
                    if (remainder !== 0) {
                        let liked = [];
                        try {
                            liked = JSON.parse(localStorage.getItem('liked_songs') || '[]');
                        } catch(e) {}
                        const pool = [...liked, ...uniqueHistory];
                        for (let p of pool) {
                            if (filledHistory.length % 18 === 0) break;
                            const pUid = (p.videoId || p.id || '') + '|' + (p.title || '');
                            if (!seen.has(pUid)) {
                                seen.add(pUid);
                                filledHistory.push(p);
                            }
                        }
                    }

                    populateArtGrid('jump-back-in-container', filledHistory.slice(0, 54));
                    populateTasteMix(uniqueHistory);
                    populateBecauseRows(uniqueHistory);
                } else {
                    if (jumpSection) jumpSection.style.display = 'none';
                    populateTasteMix([]);
                    const becauseCont = document.getElementById('home-because-rows-container');
                    if (becauseCont) becauseCont.innerHTML = '';
                }
            } catch(e) {
                console.warn('refreshHomePersonalization error:', e);
            }
        }
        window.refreshHomePersonalization = refreshHomePersonalization;

        function saveToHistory(songData, rawYtThumb) {
            if (appSettings.incognito) return; // Incognito mode — skip saving
            let history = getHistoryList();
            const vid = songData.videoId || songData.id || currentVideoId || '';
            let thumb = resolveYtThumb(rawYtThumb) || resolveYtThumb(songData.thumbnail) || resolveYtThumb(songData.cover) || '';
            if (!thumb && vid) {
                thumb = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
            }
            const artistName = songData.artist || songData.uploader || '';
            const newEntry = {
                title: songData.title || '',
                artist: artistName,
                cover: thumb,
                videoId: vid,
                timestamp: new Date().toISOString()
            };
            history = history.filter(h => (h.videoId && newEntry.videoId ? h.videoId !== newEntry.videoId : h.title !== newEntry.title)); // Remove dupes
            history.unshift(newEntry);
            if (history.length > 100) history.pop();
            localStorage.setItem('music_history_full', JSON.stringify(history));
            
            // Legacy saving for recommendations API
            let simpleHistory = localStorage.getItem('music_history');
            simpleHistory = simpleHistory ? simpleHistory.split(',') : [];
            const query = `${songData.title} ${artistName}`.trim();
            if (query && !simpleHistory.includes(query)) simpleHistory.push(query);
            if (simpleHistory.length > 5) simpleHistory.shift();
            localStorage.setItem('music_history', simpleHistory.join(','));

            // Dynamically refresh Home personalization immediately
            refreshHomePersonalization();
        }

        function renderHistory() {
            const container = document.getElementById('history-container');
            container.innerHTML = '';
            const history = JSON.parse(localStorage.getItem('music_history_full') || '[]');
            
            if (history.length === 0) {
                container.innerHTML = '<div class="empty-state">No listening history yet. Go find your vibe!</div>';
                return;
            }
            
            const grouped = {};
            history.forEach(item => {
                const date = new Date(item.timestamp);
                const dateStr = date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
                if(!grouped[dateStr]) grouped[dateStr] = [];
                grouped[dateStr].push(item);
            });
            
            for (const [dateStr, items] of Object.entries(grouped)) {
                const dateHeader = document.createElement('h2');
                dateHeader.className = 'history-date-header';
                dateHeader.textContent = dateStr;
                container.appendChild(dateHeader);
                
                items.forEach(item => {
                    const coverUrl = getEntryCoverUrl(item);
                    const div = document.createElement('div');
                    div.className = 'premium-list-item';
                    div.innerHTML = `
                        <img src="${coverUrl}">
                        <div class="premium-list-info">
                            <div class="premium-list-title">${item.title}</div>
                            <div class="premium-list-artist">${item.artist}</div>
                            <div class="premium-list-meta">${new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
                        </div>
                        <button class="premium-play-btn">
                            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                        </button>
                    `;
                    div.querySelector('.premium-play-btn').addEventListener('click', (e) => {
                        e.stopPropagation();
                        window._forceQueueSong = { videoId: item.videoId || item.id || '', title: item.title, artist: item.artist, cover: item.cover || '' };
                        songSearchInput.value = `${item.title || ''} ${item.artist || ''}`.trim();
                        searchBtn.click();
                    });
                    div.addEventListener('click', () => {
                        window._forceQueueSong = { videoId: item.videoId || item.id || '', title: item.title, artist: item.artist, cover: item.cover || '' };
                        songSearchInput.value = `${item.title || ''} ${item.artist || ''}`.trim();
                        searchBtn.click();
                    });
                    container.appendChild(div);
                });
            }
        }

        // --- AUDIO VISUALIZER (Removed per user request) ---
        function initAudioVisualizer() {
            // Feature reverted.
        }
        function visualizeBass() {
            // Feature reverted.
        }

        // ── QUEUE SYSTEM & DUAL RIGHT PANEL (LYRICS ↔ QUEUE) ──
        let queueList = [];
        let currentQueueIndex = -1;
        let queueRenderLimit = 20;
        const queueNavBtn = document.getElementById('floating-queue-btn');
        const nextBtn = document.getElementById('next-btn');
        const prevBtn = document.getElementById('prev-btn');

        function switchPlayerRightPanelView(targetView) {
            const rPanel = document.getElementById('right-panel');
            const pLyricsBtn = document.getElementById('player-lyrics-btn');
            const pQueueBtn = document.getElementById('player-queue-btn');
            const playerScr = document.getElementById('player-screen');

            if (!rPanel) return;

            if (targetView === 'queue') {
                rPanel.dataset.view = 'queue';
                rPanel.classList.remove('lyrics-hidden');
                playerScr?.classList.remove('cinematic-mode');
                playerScr?.classList.add('mobile-queue-active');
                playerScr?.classList.remove('mobile-lyrics-active');
                pQueueBtn?.classList.add('active');
                pLyricsBtn?.classList.remove('active');
                queueNavBtn?.classList.add('active');
                renderQueue();
            } else {
                rPanel.dataset.view = 'lyrics';
                pQueueBtn?.classList.remove('active');
                pLyricsBtn?.classList.add('active');
                queueNavBtn?.classList.remove('active');
                rPanel.classList.remove('lyrics-hidden');
                playerScr?.classList.remove('cinematic-mode');
                playerScr?.classList.add('mobile-lyrics-active');
                playerScr?.classList.remove('mobile-queue-active');
            }
            if (typeof updateQueueControlsState === 'function') updateQueueControlsState();
            if (typeof appSettings !== 'undefined' && appSettings?.haptic && navigator.vibrate) navigator.vibrate(15);
        }
        window.switchPlayerRightPanelView = switchPlayerRightPanelView;

        function openQueue() {
            const playerScr = document.getElementById('player-screen');
            const isPlayerActive = playerScr?.classList.contains('active-screen') || playerScr?.classList.contains('active');
            if (!isPlayerActive) {
                if (typeof showPlayer === 'function') showPlayer();
                else if (window.showPlayer) window.showPlayer();
            }
            switchPlayerRightPanelView('queue');
        }

        function closeQueue() {
            switchPlayerRightPanelView('lyrics');
        }

        function toggleQueue(e) {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const playerScr = document.getElementById('player-screen');
            const isPlayerActive = playerScr?.classList.contains('active-screen') || playerScr?.classList.contains('active');
            const rPanel = document.getElementById('right-panel');
            const isQueue = rPanel?.dataset.view === 'queue';

            if (!isPlayerActive) {
                if (typeof showPlayer === 'function') showPlayer();
                else if (window.showPlayer) window.showPlayer();
                switchPlayerRightPanelView('queue');
            } else {
                if (isQueue) {
                    switchPlayerRightPanelView('lyrics');
                } else {
                    switchPlayerRightPanelView('queue');
                }
            }
        }
        window.toggleQueue = toggleQueue;
        window.openQueue = openQueue;
        window.closeQueue = closeQueue;

        queueNavBtn?.addEventListener('click', toggleQueue);

        const playerQueueBtn = document.getElementById('player-queue-btn');
        playerQueueBtn?.addEventListener('click', (e) => {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const rPanel = document.getElementById('right-panel');
            const playerScr = document.getElementById('player-screen');
            if (window.innerWidth <= 768 && rPanel?.dataset.view === 'queue' && playerScr?.classList.contains('mobile-queue-active')) {
                playerScr.classList.remove('mobile-queue-active');
                playerScr.classList.add('cinematic-mode');
                playerQueueBtn.classList.remove('active');
                return;
            }
            if (rPanel?.dataset.view === 'queue') {
                switchPlayerRightPanelView('lyrics');
            } else {
                switchPlayerRightPanelView('queue');
            }
        });

        // Top drag pill handle in Queue view switches view back to lyrics
        document.querySelector('.pq-drag-pill')?.addEventListener('click', () => {
            switchPlayerRightPanelView('lyrics');
        });

        // Sync live equalizer bar bouncing with playback state
        audioPlayer?.addEventListener('play', () => {
            document.querySelectorAll('.pq-live-eq').forEach(eq => eq.classList.remove('paused'));
        });
        audioPlayer?.addEventListener('pause', () => {
            document.querySelectorAll('.pq-live-eq').forEach(eq => eq.classList.add('paused'));
        });
        audioPlayer?.addEventListener('ended', () => {
            document.querySelectorAll('.pq-live-eq').forEach(eq => eq.classList.add('paused'));
        });

        // Black hole icon toggle helper
        function setBhIcon(playing) {
            const playIcon = playPauseBtn.querySelector('.bh-play-icon');
            const pauseIcon = playPauseBtn.querySelector('.bh-pause-icon');
            if (playIcon) playIcon.style.display = playing ? 'none' : 'block';
            if (pauseIcon) pauseIcon.style.display = playing ? 'block' : 'none';
        }

        let queuePopulationToken = 0;
        window._isQueueLoading = false;

        async function populateQueue(videoId, append = false, currentTitle = '', currentArtist = '') {
            if (!videoId && !currentTitle) return;
            const myToken = ++queuePopulationToken;
            window._isQueueLoading = true;

            if (!append) {
                queueRenderLimit = 10;
                // Instantly update queue with the playing song to prevent stale queue bugs
                queueList = [{
                    videoId: currentVideoId || videoId,
                    id: currentVideoId || videoId,
                    title: currentTitle || (currentSongMeta ? currentSongMeta.title : 'Unknown'),
                    artist: currentArtist || (currentSongMeta ? (currentSongMeta.artist || currentSongMeta.uploader) : 'Unknown'),
                    cover: currentSongMeta ? (currentSongMeta.cover || currentSongMeta.thumbnail) : ''
                }];
                currentQueueIndex = 0;
                renderQueue();
            } else {
                if (queueList.length <= currentQueueIndex + 1) {
                    renderQueue();
                }
            }
            
            try {
                const title = currentTitle || currentSongMeta?.title || '';
                const artist = currentArtist || currentSongMeta?.artist || currentSongMeta?.uploader || '';
                const vid = videoId || currentVideoId || '';

                async function fetchRecs(targetVid, targetTitle, targetArtist) {
                    const params = new URLSearchParams();
                    if (targetVid) params.set('videoId', targetVid);
                    if (targetTitle) params.set('title', targetTitle);
                    if (targetArtist) params.set('artist', targetArtist);
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 20000);
                    try {
                        const res = await fetch(`/api/recommendations?${params.toString()}`, { signal: controller.signal });
                        clearTimeout(timeoutId);
                        if (!res.ok) return [];
                        const data = await res.json();
                        return (data.status === 'success' && Array.isArray(data.recommendations)) ? data.recommendations : [];
                    } catch(e) {
                        clearTimeout(timeoutId);
                        return [];
                    }
                }

                // Official YouTube Music Radio queue fetch
                let recs = await fetchRecs(vid, title, artist);
                if (myToken !== queuePopulationToken) return;

                if (!recs || recs.length === 0) {
                    if (title || artist) {
                        recs = await fetchRecs('', title, artist);
                    }
                }
                if (myToken !== queuePopulationToken) return;

                if (recs && recs.length > 0) {
                    const existingIds = new Set(queueList.map(s => s.videoId || s.id).filter(Boolean));
                    let addedAny = false;

                    // Keep queue cohesive by preventing endless pile-up of old songs
                    if (currentQueueIndex > 4) {
                        const trimCount = currentQueueIndex - 1;
                        queueList = queueList.slice(trimCount);
                        currentQueueIndex = 1;
                    }

                    recs.slice(0, 50).forEach(s => {
                        const trackId = s.videoId || s.id;
                        if (trackId && !existingIds.has(trackId)) {
                            existingIds.add(trackId);
                            queueList.push({
                                videoId: trackId,
                                id: trackId,
                                title: s.title,
                                artist: s.artist || s.uploader || '',
                                cover: s.cover || s.thumbnail || ''
                            });
                            addedAny = true;
                        }
                    });
                    if (addedAny) {
                        prefetchNextSong(); // Start prefetching the next song for zero latency
                    }
                }
            } catch(e) {
                console.error('Failed to populate queue:', e);
            } finally {
                if (myToken === queuePopulationToken) {
                    window._isQueueLoading = false;
                    renderQueue();
                }
            }
        }

        window.retryPopulateQueue = function() {
            if (!currentSongMeta && !currentVideoId) return;
            const title = currentSongMeta?.title || trackTitleEl?.textContent || '';
            const artist = currentSongMeta?.artist || trackArtistEl?.textContent || '';
            const vid = currentVideoId || currentSongMeta?.videoId || '';
            populateQueue(vid, true, title, artist);
        };
        
        window.playTrackFromList = function(songJsonStr) {
            try {
                const song = typeof songJsonStr === 'string' ? JSON.parse(songJsonStr.replace(/&quot;/g, '"')) : songJsonStr;
                const vid = song.videoId || song.id || '';
                const title = song.title || '';
                const artist = song.artist || song.uploader || 'Unknown';
                songSearchInput.value = `${title} ${artist}`.trim();
                window._forceQueueSong = {
                    id: vid,
                    videoId: vid,
                    title: title,
                    artist: artist,
                    thumbnail: song.cover || song.thumbnail || ''
                };
                searchBtn.click();
            } catch(e) { console.error('playTrackFromList error:', e); }
        };

        let prefetchedStreamUrl = null;
        let prefetchVideoId = null;

        async function fetchStreamUrl(videoId, refresh = false, title = '', artist = '') {
            const params = new URLSearchParams();
            if (videoId) params.set('id', videoId);
            if (refresh) params.set('refresh', 'true');
            if (title) params.set('title', title);
            if (artist) params.set('artist', artist);
            const res = await fetch(`/api/stream?${params.toString()}`);
            if (!res.ok) throw new Error('Stream request failed');
            return await res.json();
        }

        const _prefetchedStreamIds = new Set();

        async function refreshCurrentStream(shouldResume = true) {
            if (!currentVideoId || streamRefreshInProgress) return false;
            streamRefreshInProgress = true;
            try {
                const savedTime = audioPlayer.currentTime || 0;
                const data = await fetchStreamUrl(
                    currentVideoId,
                    true,
                    currentSongMeta?.title || '',
                    currentSongMeta?.artist || ''
                ).catch(() => null);

                if (data && data.url) {
                    const targetUrl = data.requires_proxy === false
                        ? data.url
                        : '/api/proxy_stream?url=' + encodeURIComponent(data.url);
                    if (savedTime > 2 && audioPlayer._realAudio) {
                        const seekOnce = () => {
                            if (audioPlayer._mode === 'local' && audioPlayer._realAudio) {
                                try { audioPlayer._realAudio.currentTime = savedTime; } catch (_) {}
                            }
                            audioPlayer._realAudio.removeEventListener('loadedmetadata', seekOnce);
                        };
                        audioPlayer._realAudio.addEventListener('loadedmetadata', seekOnce);
                    }
                    audioPlayer.src = targetUrl;
                    if (shouldResume) await audioPlayer.play().catch(() => {});
                    return true;
                }

                audioPlayer.src = currentVideoId;
                if (savedTime > 0) audioPlayer.currentTime = savedTime;
                if (shouldResume) await audioPlayer.play().catch(() => {});
                return true;
            } catch (e) {
                console.warn('Stream refresh failed:', e);
                return false;
            } finally {
                streamRefreshInProgress = false;
            }
        }

        async function prefetchNextSong() {
            if (queueList.length === 0 || currentQueueIndex >= queueList.length - 1) return;
            const nextSong = queueList[currentQueueIndex + 1];
            if (!nextSong) return;
            if (nextSong.title && typeof fetchLyricsForQueueSong === 'function') {
                try {
                    fetchLyricsForQueueSong(nextSong.title, nextSong.artist, nextSong.videoId);
                } catch(e) {}
            }
            const nextVid = nextSong.videoId || nextSong.id;
            if (nextVid && !_prefetchedStreamIds.has(nextVid)) {
                _prefetchedStreamIds.add(nextVid);
                fetch(`/api/stream?id=${encodeURIComponent(nextVid)}&title=${encodeURIComponent(nextSong.title || '')}&artist=${encodeURIComponent(nextSong.artist || '')}`)
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        if (d && d.url) {
                            prefetchedStreamUrl = d.url;
                            prefetchVideoId = nextVid;
                        }
                    })
                    .catch(() => {});
            }
        }

        // 🎵 CINEMATIC CARDS UPDATER 🎵
        window.updateCinematicCards = function() {
            const prevContainer = document.getElementById('cinematic-prev');
            const nextContainer = document.getElementById('cinematic-next');
            if (!prevContainer || !nextContainer) return;

            const prevImg = prevContainer.querySelector('img');
            const nextImg = nextContainer.querySelector('img');

            if (!queueList || queueList.length === 0) {
                prevContainer.style.opacity = '0';
                nextContainer.style.opacity = '0';
                return;
            }

            // Prev Card
            if (currentQueueIndex > 0) {
                const prevSong = queueList[currentQueueIndex - 1];
                if (prevImg) prevImg.src = getCoverUrl(`${prevSong.title} ${prevSong.artist}`, prevSong.cover || '', prevSong.id || prevSong.videoId);
                prevContainer.style.opacity = '';
                prevContainer.onclick = () => playQueueIndex(currentQueueIndex - 1);
            } else {
                prevContainer.style.opacity = '0';
                prevContainer.onclick = null;
            }

            // Next Card
            if (currentQueueIndex < queueList.length - 1) {
                const nextSong = queueList[currentQueueIndex + 1];
                if (nextImg) nextImg.src = getCoverUrl(`${nextSong.title} ${nextSong.artist}`, nextSong.cover || '', nextSong.id || nextSong.videoId);
                nextContainer.style.opacity = '';
                nextContainer.onclick = () => playQueueIndex(currentQueueIndex + 1);
            } else {
                nextContainer.style.opacity = '0';
                nextContainer.onclick = null;
            }
        };

        // ══════════════════════════════════════════════════════════════════
        // 🎤 BETTER-LYRICS MULTI-PROVIDER & FLOATING CONTROLS ENGINE
        // ══════════════════════════════════════════════════════════════════
        window._availableLyricsSources = [];
        window._currentLyricsSourceIndex = 0;
        window._lyricsTimeOffset = 0.0;
        window._lyricsTranslationEnabled = localStorage.getItem('axio_lyrics_translate') === 'true';
        window._lyricsRomanizationEnabled = localStorage.getItem('axio_lyrics_romanize') === 'true';
        window._lyricsTargetLang = localStorage.getItem('axio_lyrics_target_lang') || 'en';

        // Helper to parse standard LRC string ([00:12.34] lyric text) into lyricsData structure
        function parseLrcString(lrcStr) {
            if (!lrcStr) return [];
            const rawLines = lrcStr.split('\n');
            const parsedLines = [];
            
            rawLines.forEach((line) => {
                const match = line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
                if (match) {
                    const min = parseInt(match[1], 10);
                    const sec = parseFloat(match[2]);
                    const time = min * 60 + sec;
                    const text = match[3].trim();
                    if (text) {
                        const inlineMatches = Array.from(text.matchAll(/<(\d+):(\d+(?:\.\d+)?)>([^<]+)/g));
                        let words = [];
                        let cleanText = text;
                        if (inlineMatches.length > 0) {
                            cleanText = text.replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
                            words = inlineMatches.map((m, idx, arr) => {
                                const wMin = parseInt(m[1], 10);
                                const wSec = parseFloat(m[2]);
                                const wStart = wMin * 60 + wSec;
                                let wEnd = wStart + 0.45;
                                if (idx + 1 < arr.length) {
                                    const nextMin = parseInt(arr[idx+1][1], 10);
                                    const nextSec = parseFloat(arr[idx+1][2]);
                                    wEnd = nextMin * 60 + nextSec;
                                }
                                return { text: m[3].trim(), start: wStart, end: wEnd };
                            });
                        }
                        parsedLines.push({ time, text: cleanText, words });
                    }
                }
            });

            return parsedLines.map((l, lineIdx, lineArr) => {
                const nextLineTime = (lineIdx + 1 < lineArr.length) ? lineArr[lineIdx + 1].time : (l.time + 3.8);
                return {
                    start: l.time,
                    end: nextLineTime,
                    text: l.text,
                    isInstrumental: false,
                    words: l.words || []
                };
            });
        }

        function escapeHtml(str) {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }

        window.updateLyricsDockUI = function() {
            const dock = document.getElementById('lyrics-floating-dock');
            const sourceNameEl = document.getElementById('lyrics-source-name');
            const sourceCountEl = document.getElementById('lyrics-source-count');
            const popup = document.getElementById('lyrics-sources-popup');
            const listEl = document.getElementById('lyrics-sources-list');
            const translateBtn = document.getElementById('lyrics-translate-btn');
            const romanizeBtn = document.getElementById('lyrics-romanize-btn');
            const offsetDisplay = document.getElementById('lyrics-offset-display');

            if (!dock) return;

            const hasLyrics = (lyricsData && lyricsData.length > 0) || (window._currentLyricsType === 'plain_text' && window._currentPlainTextLyrics);
            if (!hasLyrics) {
                dock.classList.add('hidden');
                return;
            }
            dock.classList.remove('hidden');

            const sources = window._availableLyricsSources || [];
            const idx = window._currentLyricsSourceIndex || 0;
            const currentSrc = sources[idx];

            if (sourceNameEl) {
                sourceNameEl.textContent = currentSrc ? (currentSrc.provider_badge || currentSrc.provider || currentSrc.name || 'Lyrics') : 'Lyrics';
            }
            if (sourceCountEl) {
                sourceCountEl.textContent = sources.length > 0 ? `${idx + 1}/${sources.length}` : '1/1';
            }

            if (offsetDisplay) {
                const off = window._lyricsTimeOffset || 0;
                offsetDisplay.textContent = `${off > 0 ? '+' : ''}${off.toFixed(1)}s`;
            }

            if (translateBtn) {
                translateBtn.classList.toggle('active', !!window._lyricsTranslationEnabled);
            }
            if (romanizeBtn) {
                romanizeBtn.classList.toggle('active', !!window._lyricsRomanizationEnabled);
            }

            // Populate popup list
            if (listEl && sources.length > 0) {
                listEl.innerHTML = '';
                sources.forEach((src, sIdx) => {
                    const item = document.createElement('div');
                    item.className = `source-item ${sIdx === idx ? 'active' : ''}`;
                    const tag = src.type === 'word_synced' ? 'Word-by-Word' : (src.type === 'plain_text' ? 'Plain Text' : 'Line-Synced');
                    const iconSvg = src.type === 'word_synced'
                        ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>'
                        : (src.type === 'plain_text'
                            ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>'
                            : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>');
                    const linkHtml = src.attribution_url
                        ? `<a href="${escapeHtml(src.attribution_url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="View on Unison" style="color:inherit;opacity:0.7;text-decoration:underline;font-size:11px;margin-left:4px;">Unison</a>`
                        : '';
                    const curatorHtml = src.submitter_url
                        ? `<a href="${escapeHtml(src.submitter_url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="View submitter on Unison" style="color:inherit;opacity:0.7;text-decoration:underline;font-size:11px;margin-left:4px;">Curator</a>`
                        : '';
                    item.innerHTML = `
                        <span style="display:flex;align-items:center;gap:7px;flex:1;min-width:0;overflow:hidden;white-space:nowrap;">
                            <span style="display:inline-flex;opacity:0.85;flex-shrink:0;">${iconSvg}</span>
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${escapeHtml(src.name || src.provider || 'Source')}</span>
                            ${linkHtml}${curatorHtml}
                        </span>
                        <span class="source-item-tag ${src.type || ''}">${tag}</span>
                    `;
                    item.onclick = (e) => {
                        e.stopPropagation();
                        window.switchLyricsSource(sIdx, e);
                        if (popup) popup.classList.add('hidden');
                        dock?.classList.remove('is-expanded');
                    };
                    listEl.appendChild(item);
                });
            }
        };

        window.LYRICS_PROVIDERS_META = {
            lrcred: {
                id: 'lrcred',
                name: 'lrc.red',
                desc: 'Apple Music syllable timings & word-by-word TTML',
                tag: 'Word-by-Word',
                tagClass: 'syllable'
            },
            musixmatch: {
                id: 'musixmatch',
                name: 'Musixmatch',
                desc: 'Official catalog, RichSync & line-synced timings',
                tag: 'Word / Synced',
                tagClass: 'syllable'
            },
            lyricsplus: {
                id: 'lyricsplus',
                name: 'LyricsPlus',
                desc: 'Syllable by syllable, on community server',
                tag: 'Syllable',
                tagClass: 'syllable'
            },
            paxsenix: {
                id: 'paxsenix',
                name: 'PaxSenix',
                desc: 'Apple Music timings through third-party proxy',
                tag: 'Syllable',
                tagClass: 'syllable'
            },
            betterlyrics: {
                id: 'betterlyrics',
                name: 'BetterLyrics',
                desc: 'Apple Music timings, word by word',
                tag: 'Syllable',
                tagClass: 'syllable'
            },
            unison: {
                id: 'unison',
                name: 'Unison',
                desc: 'BetterLyrics community rich-synced TTML',
                tag: 'Syllable',
                tagClass: 'syllable'
            },
            simpmusic: {
                id: 'simpmusic',
                name: 'SimpMusic',
                desc: 'Matched on the video, so never wrong',
                tag: 'Lines',
                tagClass: 'lines'
            },
            kugou: {
                id: 'kugou',
                name: 'KuGou',
                desc: 'Whole lines, strong outside the US/West',
                tag: 'Lines',
                tagClass: 'lines'
            },
            lrclib: {
                id: 'lrclib',
                name: 'LRCLIB',
                desc: 'Whole lines only, and always up',
                tag: 'Lines',
                tagClass: 'lines'
            }
        };

        window.getLyricsSourcesOrder = function() {
            const defaultOrder = ['lrcred', 'musixmatch', 'lyricsplus', 'betterlyrics', 'unison', 'paxsenix', 'simpmusic', 'kugou', 'lrclib'];
            try {
                const saved = localStorage.getItem('axio_lyrics_sources_order');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        const missing = defaultOrder.filter(k => !parsed.includes(k));
                        if (missing.length > 0) {
                            const newOrder = [...missing.filter(k => ['lrcred', 'musixmatch'].includes(k)), ...parsed, ...missing.filter(k => !['lrcred', 'musixmatch'].includes(k))];
                            localStorage.setItem('axio_lyrics_sources_order', JSON.stringify(newOrder));
                            return newOrder;
                        }
                        return parsed;
                    }
                }
            } catch(e) {}
            return defaultOrder;
        };

        window.getLyricsSourcesEnabled = function() {
            const defaults = { lrcred: true, musixmatch: true, lyricsplus: true, unison: true, paxsenix: true, betterlyrics: true, simpmusic: true, kugou: true, lrclib: true };
            try {
                const saved = localStorage.getItem('axio_lyrics_sources_enabled');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    return { ...defaults, ...parsed };
                }
            } catch(e) {}
            return defaults;
        };

        window.getLyricsPrioritizeSyllable = function() {
            const saved = localStorage.getItem('axio_lyrics_prioritize_syllable');
            return saved !== null ? saved === 'true' : true;
        };

        window.getPaxsenixApiKey = function() {
            return localStorage.getItem('axio_lyrics_paxsenix_key') || '';
        };

        window.openLyricsSourcesModal = function(e) {
            if (e && e.stopPropagation) e.stopPropagation();
            const modal = document.getElementById('lyrics-sources-modal');
            if (!modal) return;
            window.renderLyricsSourcesModal();
            modal.classList.remove('hidden');
        };

        window.closeLyricsSourcesModal = function() {
            const modal = document.getElementById('lyrics-sources-modal');
            if (modal) modal.classList.add('hidden');
        };

        window.renderLyricsSourcesModal = function() {
            const listEl = document.getElementById('lyrics-sources-drag-list');
            if (!listEl) return;
            const order = window.getLyricsSourcesOrder();
            const enabled = window.getLyricsSourcesEnabled();

            listEl.innerHTML = '';
            order.forEach((key, idx) => {
                const meta = window.LYRICS_PROVIDERS_META[key];
                if (!meta) return;
                const isEnabled = enabled[key] !== false;

                const row = document.createElement('div');
                row.className = 'lyrics-source-item';
                row.setAttribute('draggable', 'true');
                row.dataset.key = key;
                row.dataset.index = idx;

                row.innerHTML = `
                    <div class="lyrics-source-item-left">
                        <span class="lyrics-source-handle" title="Drag to reorder">＝</span>
                        <div class="lyrics-source-info">
                            <div class="lyrics-source-title">
                                ${meta.name}
                                <span class="lyrics-source-badge-tag ${meta.tagClass}">${meta.tag}</span>
                            </div>
                            <div class="lyrics-source-desc">${meta.desc}</div>
                        </div>
                    </div>
                    <div class="lyrics-source-item-right">
                        <button class="lyrics-source-arrow-btn" title="Move Up" onclick="window.moveLyricsSource(${idx}, -1, event)">▲</button>
                        <button class="lyrics-source-arrow-btn" title="Move Down" onclick="window.moveLyricsSource(${idx}, 1, event)">▼</button>
                        <div class="lyrics-source-check ${isEnabled ? '' : 'inactive'}" title="${isEnabled ? 'Disable source' : 'Enable source'}" onclick="window.toggleLyricsSourceEnabled('${key}', event)">
                            ${isEnabled ? '✓' : '○'}
                        </div>
                    </div>
                `;

                // Drag and drop events
                row.addEventListener('dragstart', (e) => {
                    row.classList.add('dragging');
                    e.dataTransfer.setData('text/plain', String(idx));
                });
                row.addEventListener('dragend', () => {
                    row.classList.remove('dragging');
                });
                row.addEventListener('dragover', (e) => {
                    e.preventDefault();
                });
                row.addEventListener('drop', (e) => {
                    e.preventDefault();
                    const fromIdx = parseInt(e.dataTransfer.getData('text/plain'), 10);
                    const toIdx = idx;
                    if (!isNaN(fromIdx) && fromIdx !== toIdx) {
                        const newOrder = [...order];
                        const [moved] = newOrder.splice(fromIdx, 1);
                        newOrder.splice(toIdx, 0, moved);
                        localStorage.setItem('axio_lyrics_sources_order', JSON.stringify(newOrder));
                        window.renderLyricsSourcesModal();
                        if (currentVideoId && currentTrackTitle) {
                            fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
                        }
                    }
                });

                listEl.appendChild(row);
            });

            // Update settings rows
            const mxmKey = window.getMusixmatchApiKey ? window.getMusixmatchApiKey() : '';
            const mxmLabel = document.getElementById('musixmatch-key-label');
            if (mxmLabel) {
                mxmLabel.textContent = mxmKey ? `Musixmatch token/key — Configured (${mxmKey.slice(0, 4)}••••)` : 'Musixmatch token/key — optional, not configured';
            }
            const paxKey = window.getPaxsenixApiKey();
            const paxLabel = document.getElementById('paxsenix-key-label');
            if (paxLabel) {
                paxLabel.textContent = paxKey ? `PaxSenix API key — Configured (${paxKey.slice(0, 4)}••••)` : 'PaxSenix API key — optional, not configured';
            }
            const betterKey = window.getBetterlyricsApiKey();
            const betterLabel = document.getElementById('betterlyrics-key-label');
            if (betterLabel) {
                betterLabel.textContent = betterKey ? `BetterLyrics API key — Configured (${betterKey.slice(0, 4)}••••)` : 'BetterLyrics API key — optional, not configured';
            }
            const sylSwitch = document.getElementById('lyrics-prioritize-syllable-switch');
            if (sylSwitch) {
                sylSwitch.checked = window.getLyricsPrioritizeSyllable();
            }
        };

        window.moveLyricsSource = function(idx, direction, e) {
            if (e && e.stopPropagation) e.stopPropagation();
            const order = window.getLyricsSourcesOrder();
            const targetIdx = idx + direction;
            if (targetIdx < 0 || targetIdx >= order.length) return;
            const newOrder = [...order];
            const [moved] = newOrder.splice(idx, 1);
            newOrder.splice(targetIdx, 0, moved);
            localStorage.setItem('axio_lyrics_sources_order', JSON.stringify(newOrder));
            window.renderLyricsSourcesModal();
            if (currentVideoId && currentTrackTitle) {
                fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
            }
        };

        window.toggleLyricsSourceEnabled = function(key, e) {
            if (e && e.stopPropagation) e.stopPropagation();
            const enabled = window.getLyricsSourcesEnabled();
            enabled[key] = !enabled[key];
            localStorage.setItem('axio_lyrics_sources_enabled', JSON.stringify(enabled));
            window.renderLyricsSourcesModal();
            if (currentVideoId && currentTrackTitle) {
                fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
            }
        };

        window.togglePrioritizeSyllable = function(checked) {
            localStorage.setItem('axio_lyrics_prioritize_syllable', String(checked));
            showToast(checked ? "Prioritizing syllable/word-by-word lyrics" : "Using first available lyrics source");
            if (currentVideoId && currentTrackTitle) {
                fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
            }
        };

        window.promptPaxsenixKey = function() {
            const current = window.getPaxsenixApiKey();
            const val = prompt("Enter PaxSenix API Key (leave empty to remove):", current);
            if (val !== null) {
                localStorage.setItem('axio_lyrics_paxsenix_key', val.trim());
                window.renderLyricsSourcesModal();
                showToast(val.trim() ? "PaxSenix API key saved" : "PaxSenix API key cleared");
                if (currentVideoId && currentTrackTitle) {
                    fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
                }
            }
        };

        window.getBetterlyricsApiKey = function() {
            return localStorage.getItem('axio_lyrics_betterlyrics_key') || '';
        };

        window.promptBetterlyricsKey = function() {
            const current = window.getBetterlyricsApiKey();
            const val = prompt("Enter BetterLyrics API Key (leave empty to remove):", current);
            if (val !== null) {
                localStorage.setItem('axio_lyrics_betterlyrics_key', val.trim());
                window.renderLyricsSourcesModal();
                showToast(val.trim() ? "BetterLyrics API key saved" : "BetterLyrics API key cleared");
                if (currentVideoId && currentTrackTitle) {
                    fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
                }
            }
        };

        window.getMusixmatchApiKey = function() {
            return localStorage.getItem('axio_lyrics_musixmatch_key') || '';
        };

        window.promptMusixmatchKey = function() {
            const current = window.getMusixmatchApiKey();
            const val = prompt("Enter Musixmatch API Key or User Token (optional, leave empty for default):", current);
            if (val !== null) {
                localStorage.setItem('axio_lyrics_musixmatch_key', val.trim());
                window.renderLyricsSourcesModal();
                showToast(val.trim() ? "Musixmatch credential saved" : "Musixmatch credential cleared");
                if (currentVideoId && currentTrackTitle) {
                    fetchLyricsForQueueSong(currentTrackTitle, currentTrackArtist, currentVideoId);
                }
            }
        };

        window.switchLyricsSource = async function(newIdx, e) {
            if (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
            }
            const sources = window._availableLyricsSources || [];
            if (!sources || sources.length === 0) return;

            if (newIdx < 0) newIdx = sources.length - 1;
            if (newIdx >= sources.length) newIdx = 0;
            window._currentLyricsSourceIndex = newIdx;

            const src = sources[newIdx];
            if (!src) return;

            window._lyricsProviderBadge = src.provider_badge || src.provider || src.name || 'Lyrics';
            window._currentLyricsType = src.type;
            window._currentLyricsCredits = {
                provider: src.provider_badge || src.provider || src.name || 'Lyrics',
                source_name: src.name || '',
                type: src.type || '',
                songwriters: Array.isArray(src.songwriters) ? src.songwriters : (window._currentLyricsCredits?.songwriters || []),
                curator: src.curator || '',
                lyric_partner: src.lyric_partner || (window._currentLyricsCredits?.lyric_partner || ''),
                attribution_url: src.attribution_url || '',
                submitter_url: src.submitter_url || ''
            };

            if ((src.type === 'word_synced' || src.type === 'line_synced') && src.lines && src.lines.length > 0) {
                window._currentPlainTextLyrics = '';
                const isWordType = src.type === 'word_synced';
                lyricsData = normalizeLyricsApiLines(src.lines, isWordType);

                if ((window._lyricsTranslationEnabled || window._lyricsRomanizationEnabled) && lyricsData.length > 0) {
                    await window.fetchTranslationsForLines(lyricsData);
                }

                const badgeBtn = document.getElementById('lyrics-source-badge-btn');
                if (badgeBtn) {
                    badgeBtn.classList.remove('is-switching');
                    void badgeBtn.offsetWidth;
                    badgeBtn.classList.add('is-switching');
                }
                renderLyrics();
                window.updateLyricsDockUI();
                showToast(src.type === 'word_synced' ? `Word-by-Word: ${src.name || src.provider}` : `Synced Lyrics: ${src.name || src.provider}`);
            } else if (src.type === 'plain_text' && src.lyrics) {
                window._currentPlainTextLyrics = src.lyrics;
                renderPlainLyrics(src.lyrics);
                window.updateLyricsDockUI();
                showToast(`Plain Lyrics: ${src.name || src.provider}`);
            } else {
                lyricsData = [];
                if (lyricsContainer) {
                    lyricsContainer.innerHTML = '<div class="empty-state" style="margin-top:0;">No lyrics available in this source.</div>';
                }
                window.updateLyricsDockUI();
            }
        };

        window.toggleLyricsSourcesPopup = function(e) {
            if (e && e.stopPropagation) e.stopPropagation();
            const popup = document.getElementById('lyrics-sources-popup');
            const dock = document.getElementById('lyrics-floating-dock');
            if (popup) {
                const nowHidden = popup.classList.toggle('hidden');
                if (dock) dock.classList.toggle('is-expanded', !nowHidden);
            }
        };

        // Close lyrics sources popup when clicking outside
        document.addEventListener('click', (e) => {
            const popup = document.getElementById('lyrics-sources-popup');
            const dock = document.getElementById('lyrics-floating-dock');
            if (popup && !popup.classList.contains('hidden') && (!dock || !dock.contains(e.target))) {
                popup.classList.add('hidden');
                if (dock) dock.classList.remove('is-expanded');
            }
        });

        window.toggleLyricsTranslation = async function(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            window._lyricsTranslationEnabled = !window._lyricsTranslationEnabled;
            localStorage.setItem('axio_lyrics_translate', window._lyricsTranslationEnabled ? 'true' : 'false');
            
            const translateBtn = document.getElementById('lyrics-translate-btn');
            if (translateBtn) translateBtn.classList.toggle('active', !!window._lyricsTranslationEnabled);

            if (window._lyricsTranslationEnabled) {
                showToast("🌐 Translation: Fetching subtitles...");
                if (lyricsData && lyricsData.length > 0) {
                    const needsFetch = lyricsData.some(l => !l.isInstrumental && !l.translation);
                    if (needsFetch) {
                        await window.fetchTranslationsForLines(lyricsData);
                    }
                }
                renderLyrics();
                showToast("🌐 Real-Time Lyrics Translation ON");
            } else {
                renderLyrics();
                showToast("🌐 Translation OFF");
            }
            window.updateLyricsDockUI();
        };

        window.toggleLyricsRomanization = async function(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            window._lyricsRomanizationEnabled = !window._lyricsRomanizationEnabled;
            localStorage.setItem('axio_lyrics_romanize', window._lyricsRomanizationEnabled ? 'true' : 'false');
            
            const romanizeBtn = document.getElementById('lyrics-romanize-btn');
            if (romanizeBtn) romanizeBtn.classList.toggle('active', !!window._lyricsRomanizationEnabled);
            
            if (window._lyricsRomanizationEnabled) {
                showToast("🔤 Romanization: Loading pronunciation...");
                if (lyricsData && lyricsData.length > 0) {
                    const needsFetch = lyricsData.some(l => !l.isInstrumental && !l.romanization);
                    if (needsFetch) {
                        await window.fetchTranslationsForLines(lyricsData);
                    }
                }
                renderLyrics();
                showToast("🔤 Romanization ON");
            } else {
                renderLyrics();
                showToast("🔤 Romanization OFF");
            }
            window.updateLyricsDockUI();
        };

        window.adjustLyricsOffset = function(delta, e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            window._lyricsTimeOffset = Math.round(((window._lyricsTimeOffset || 0) + delta) * 10) / 10;
            const offsetDisplay = document.getElementById('lyrics-offset-display');
            if (offsetDisplay) {
                offsetDisplay.textContent = `${window._lyricsTimeOffset > 0 ? '+' : ''}${window._lyricsTimeOffset.toFixed(1)}s`;
            }
            showToast(`⏱ Offset: ${window._lyricsTimeOffset.toFixed(1)}s`);
        };

        window.fetchTranslationsForLines = async function(linesList) {
            if (!linesList || linesList.length === 0) return;
            const textLines = linesList.map(l => l.isInstrumental ? '• • •' : (l.text || ''));
            try {
                const res = await fetch('/api/translate-lyrics', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lines: textLines, target_lang: window._lyricsTargetLang || 'en' })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.status === 'success') {
                        if (Array.isArray(data.translations)) {
                            data.translations.forEach((t, i) => {
                                if (linesList[i] && !linesList[i].isInstrumental && t) {
                                    linesList[i].translation = t;
                                }
                            });
                        }
                        if (Array.isArray(data.romanizations)) {
                            data.romanizations.forEach((r, i) => {
                                if (linesList[i] && !linesList[i].isInstrumental && r) {
                                    linesList[i].romanization = r;
                                }
                            });
                        }
                    }
                }
            } catch (err) {
                console.warn("Translation/Romanization fetch failed:", err);
            }
        };

                window.isLyricsDockExpanded = false;

        window.toggleLyricsDockExpansion = function(e, forceState) {
            if (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
            }
            const dock = document.getElementById('lyrics-floating-dock');
            if (!dock) return;

            if (typeof forceState === 'boolean') {
                window.isLyricsDockExpanded = forceState;
            } else {
                window.isLyricsDockExpanded = !window.isLyricsDockExpanded;
            }

            dock.classList.toggle('is-expanded', window.isLyricsDockExpanded);

            if (!window.isLyricsDockExpanded) {
                const popup = document.getElementById('lyrics-sources-popup');
                if (popup) popup.classList.add('hidden');
            }
        };

        window.handleLyricsBadgeClick = function(e) {
            if (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
            }
            // Clicking the badge opens the available lyric sources popup
            window.toggleLyricsSourcesPopup(e);
        };

        window.initBetterLyricsDock = function() {
            const prevBtn = document.getElementById('lyrics-source-prev-btn');
            const nextBtn = document.getElementById('lyrics-source-next-btn');
            const badgeBtn = document.getElementById('lyrics-source-badge-btn');
            const popup = document.getElementById('lyrics-sources-popup');
            const translateBtn = document.getElementById('lyrics-translate-btn');
            const romanizeBtn = document.getElementById('lyrics-romanize-btn');
            const minusBtn = document.getElementById('lyrics-offset-minus-btn');
            const plusBtn = document.getElementById('lyrics-offset-plus-btn');

            if (prevBtn) prevBtn.onclick = (e) => window.switchLyricsSource((window._currentLyricsSourceIndex || 0) - 1, e);
            if (nextBtn) nextBtn.onclick = (e) => window.switchLyricsSource((window._currentLyricsSourceIndex || 0) + 1, e);
            if (badgeBtn) badgeBtn.onclick = (e) => window.handleLyricsBadgeClick(e);
            if (translateBtn) translateBtn.onclick = (e) => window.toggleLyricsTranslation(e);
            if (romanizeBtn) romanizeBtn.onclick = (e) => window.toggleLyricsRomanization(e);
            if (minusBtn) minusBtn.onclick = (e) => window.adjustLyricsOffset(-0.1, e);
            if (plusBtn) plusBtn.onclick = (e) => window.adjustLyricsOffset(0.1, e);

            // Auto-close popup when clicking outside the dock
            document.addEventListener('click', (e) => {
                const dock = document.getElementById('lyrics-floating-dock');
                if (popup && !popup.classList.contains('hidden')) {
                    if (!dock || !dock.contains(e.target)) {
                        popup.classList.add('hidden');
                    }
                }
            });
        };

        // Self-initialize Better-Lyrics dock listeners
        try { window.initBetterLyricsDock(); } catch(e) {}

        function normalizeLyricsApiLines(apiLines, isWordType) {
            if (!Array.isArray(apiLines)) return [];
            return apiLines.map((l, lineIdx, lineArr) => {
                const nextLineTime = (lineIdx + 1 < lineArr.length) ? lineArr[lineIdx + 1].time : (l.time + 3.5);
                const resolvedEnd = (l.end && l.end > l.time) ? l.end : nextLineTime;
                const hasWords = isWordType && Array.isArray(l.words) && l.words.length > 0;
                const mapped = {
                    start: l.time,
                    end: resolvedEnd,
                    text: l.text || '',
                    translation: l.translation || '',
                    romanization: l.romanization || '',
                    isInstrumental: !!l.isInstrumental,
                    words: hasWords ? l.words.map((w, idx, arr) => {
                        const wStart = w.time || w.start || 0;
                        let nextTime = (w.end && w.end > wStart)
                            ? w.end
                            : ((idx + 1 < arr.length) ? arr[idx + 1].time : (wStart + 0.48));
                        if (nextTime <= wStart) nextTime = wStart + 0.3;
                        const item = {
                            text: w.word || w.text || '',
                            start: wStart,
                            end: nextTime,
                            spaceAfter: w.spaceAfter !== false
                        };
                        if (w.isBackground) {
                            item.isBackground = true;
                            item.backgroundGroup = Number.isFinite(w.backgroundGroup) ? w.backgroundGroup : 0;
                        }
                        return item;
                    }) : []
                };
                if (l.agent) mapped.agent = l.agent;
                return mapped;
            });
        }

        // — Background Tasks for Queue Playback (Asynchronous to prevent autoplay blocks) —
        async function fetchLyricsForQueueSong(title, artist, videoId) {
            try {
                if (currentVideoId !== videoId && videoId) return;
                window._lyricsTimeOffset = 0.0;
                window._currentLyricsType = 'none';
                window._currentPlainTextLyrics = '';
                if (rightPanel) rightPanel.classList.remove('plain-lyrics-mode');
                if (lyricsContainer) {
                    lyricsContainer.classList.remove('plain-lyrics-mode');
                    lyricsContainer.style.transform = '';
                    lyricsContainer.innerHTML = `
                        <div class="empty-state loading-state-wrapper" style="margin-top:0;">
                            ${TERMINAL_LOADER_HTML}
                        </div>
                    `;
                }

                const cleanTitle = (title || '').split('(')[0].split('[')[0].split('|')[0].trim();
                const cleanArtist = (artist || '').replace(/VEVO|Official|Topic|Music/gi, '').trim();

                let fetchedLines = null;
                let lyricsType = 'none';
                let plainTextLyrics = '';
                window._availableLyricsSources = [];
                window._currentLyricsSourceIndex = 0;

                // STEP 1: Try /api/lyrics (backend multi-provider API with exact 8-source fallback chain)
                try {
                    const preferredProv = localStorage.getItem('axio_lyrics_default_provider') || 'all';
                    let orderedList = (window.getLyricsSourcesOrder ? window.getLyricsSourcesOrder() : ['lrcred', 'musixmatch', 'lyricsplus', 'betterlyrics', 'unison', 'paxsenix', 'simpmusic', 'kugou', 'lrclib'])
                        .filter(k => (window.getLyricsSourcesEnabled ? window.getLyricsSourcesEnabled()[k] !== false : true));
                    if (preferredProv === 'unison' || preferredProv === 'lrclib') {
                        orderedList = [preferredProv, ...orderedList.filter(k => k !== preferredProv)];
                    }
                    const order = orderedList.join(',');
                    const prioritize = preferredProv === 'lrclib'
                        ? false
                        : (window.getLyricsPrioritizeSyllable ? window.getLyricsPrioritizeSyllable() : true);
                    const paxKey = window.getPaxsenixApiKey ? window.getPaxsenixApiKey() : '';
                    const betterKey = window.getBetterlyricsApiKey ? window.getBetterlyricsApiKey() : '';
                    const mxmKey = window.getMusixmatchApiKey ? window.getMusixmatchApiKey() : '';

                    const ytRes = await fetch(`/api/lyrics?videoId=${encodeURIComponent(videoId || '')}&title=${encodeURIComponent(cleanTitle)}&artist=${encodeURIComponent(cleanArtist)}&order=${encodeURIComponent(order)}&prioritize_syllable=${prioritize}&paxsenix_key=${encodeURIComponent(paxKey)}&betterlyrics_key=${encodeURIComponent(betterKey)}&musixmatch_key=${encodeURIComponent(mxmKey)}`);
                    if (ytRes.ok) {
                        const ytData = await ytRes.json();
                        if (ytData.status === 'success') {
                            if (ytData.sources && Array.isArray(ytData.sources)) {
                                window._availableLyricsSources = ytData.sources;
                                let chosenSrc = null;
                                if (preferredProv === 'youtube') {
                                    chosenSrc = ytData.sources.find(s => s.id === 'ytmusic' || /youtube/i.test(s.provider || ''));
                                } else if (preferredProv !== 'all') {
                                    chosenSrc = ytData.sources.find(s => (s.id || '').startsWith(preferredProv));
                                }
                                if (chosenSrc && chosenSrc.lines && chosenSrc.lines.length > 0) {
                                    ytData.lines = chosenSrc.lines;
                                    ytData.type = chosenSrc.type;
                                    ytData.source = chosenSrc.name;
                                    ytData.provider = chosenSrc.provider;
                                    ytData.provider_badge = chosenSrc.provider_badge || chosenSrc.provider;
                                }
                                const actIdx = ytData.sources.findIndex(s => (ytData.source && s.name === ytData.source) || (ytData.provider && s.provider === ytData.provider));
                                window._currentLyricsSourceIndex = actIdx >= 0 ? actIdx : 0;
                            }
                            window._lyricsProviderBadge = ytData.provider_badge || ytData.provider || 'Lyrics';
                            window._currentLyricsType = ytData.type || 'none';
                            const activeMeta = Array.isArray(ytData.sources)
                                ? (ytData.sources[window._currentLyricsSourceIndex] || ytData.sources[0] || {})
                                : {};
                            window._currentLyricsCredits = ytData.credits ? {
                                ...ytData.credits,
                                provider: activeMeta.provider_badge || activeMeta.provider || ytData.credits.provider || window._lyricsProviderBadge,
                                source_name: activeMeta.name || ytData.credits.source_name || '',
                                type: activeMeta.type || ytData.type || '',
                                curator: activeMeta.curator || ytData.credits.curator || '',
                                attribution_url: activeMeta.attribution_url || ytData.credits.attribution_url || '',
                                submitter_url: activeMeta.submitter_url || ytData.credits.submitter_url || ''
                            } : {
                                provider: window._lyricsProviderBadge,
                                source_name: ytData.source || '',
                                type: ytData.type || '',
                                songwriters: activeMeta.songwriters || [],
                                curator: activeMeta.curator || '',
                                lyric_partner: activeMeta.lyric_partner || '',
                                attribution_url: activeMeta.attribution_url || '',
                                submitter_url: activeMeta.submitter_url || ''
                            };

                            if ((ytData.type === 'word_synced' || ytData.type === 'line_synced') && ytData.lines && ytData.lines.length > 0) {
                                lyricsType = ytData.type;
                                window._currentPlainTextLyrics = '';
                                const isWordType = ytData.type === 'word_synced';
                                fetchedLines = normalizeLyricsApiLines(ytData.lines, isWordType);
                            } else if (ytData.type === 'plain_text' && ytData.lyrics) {
                                plainTextLyrics = ytData.lyrics;
                                lyricsType = 'plain_text';
                                window._currentPlainTextLyrics = ytData.lyrics;
                            }
                        }
                    }
                } catch(e) { console.warn("API /api/lyrics unavailable, falling back to LRCLIB:", e); }

                // STEP 2: Fallback to LRCLIB Public API if step 1 produced no lines
                if (!fetchedLines && !plainTextLyrics) {
                    try {
                        const lrcRes = await fetch(`https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`);
                        if (lrcRes.ok) {
                            const lrcData = await lrcRes.json();
                            if (lrcData.syncedLyrics) {
                                fetchedLines = parseLrcString(lrcData.syncedLyrics);
                                const hasWordTimes = fetchedLines.some(l => l.words && l.words.length > 0);
                                lyricsType = hasWordTimes ? 'word_synced' : 'line_synced';
                                window._currentLyricsType = lyricsType;
                                window._availableLyricsSources.push({
                                    id: 'lrclib_fallback',
                                    provider: 'LRCLib',
                                    name: `LRCLib • ${cleanArtist}`,
                                    type: lyricsType,
                                    lines: fetchedLines
                                });
                                window._lyricsProviderBadge = 'LRCLib';
                                window._currentLyricsCredits = { provider: 'LRCLib', source_name: `LRCLib • ${cleanArtist}`, type: lyricsType, songwriters: [] };
                            } else if (lrcData.plainLyrics) {
                                plainTextLyrics = lrcData.plainLyrics;
                                lyricsType = 'plain_text';
                                window._currentLyricsType = 'plain_text';
                                window._availableLyricsSources.push({
                                    id: 'lrclib_plain_fallback',
                                    provider: 'LRCLib',
                                    name: `LRCLib (Plain) • ${cleanArtist}`,
                                    type: 'plain_text',
                                    lyrics: plainTextLyrics
                                });
                                window._lyricsProviderBadge = 'LRCLib';
                                window._currentLyricsCredits = { provider: 'LRCLib', source_name: `LRCLib (Plain) • ${cleanArtist}`, type: 'plain_text', songwriters: [] };
                            }
                        }
                    } catch (lrcErr) { console.warn("LRCLIB fallback failed:", lrcErr); }
                }

                if (currentVideoId !== videoId && videoId) return;

                if (fetchedLines && fetchedLines.length > 0) {
                    lyricsData = fetchedLines;
                    if (window._lyricsTranslationEnabled || window._lyricsRomanizationEnabled) {
                        await window.fetchTranslationsForLines(lyricsData);
                    }
                    renderLyrics();
                    window.updateLyricsDockUI();
                    showToast(lyricsType === 'word_synced' ? "✨ Word-by-Word Lyrics Active" : "🎵 Line-Synced Lyrics Active");
                } else if (plainTextLyrics) {
                    renderPlainLyrics(plainTextLyrics);
                    window.updateLyricsDockUI();
                    showToast("📄 Official Lyrics Active");
                } else {
                    lyricsData = [];
                    window._currentLyricsType = 'none';
                    window._currentPlainTextLyrics = '';
                    lyricsContainer.innerHTML = '<div class="empty-state" style="margin-top:0;">No lyrics found for this song.<br><br><span style="font-size:1rem; opacity:0.7">Audio is playing beautifully though!</span></div>';
                    window.updateLyricsDockUI();
                }
            } catch (err) {
                console.error("Lyrics Error:", err);
                if (currentVideoId !== videoId && videoId) return;
                lyricsData = [];
                window._currentLyricsType = 'none';
                window._currentPlainTextLyrics = '';
                lyricsContainer.innerHTML = '<div class="empty-state" style="margin-top:0;">No lyrics found for this song.<br><br><span style="font-size:1rem; opacity:0.7">Audio is playing beautifully though!</span></div>';
                window.updateLyricsDockUI();
            }
        }

        async function fetchHdCoverForQueueSong(title, artist, videoId, rawYtThumb) {
            // If already an authentic square Google/YTMusic album art, it is already 1200x1200px — skip iTunes query
            if (rawYtThumb && (rawYtThumb.includes('googleusercontent.com') || rawYtThumb.includes('ggpht.com') || rawYtThumb.includes('scdn.co'))) {
                const hdThumb = resolveYtThumb(rawYtThumb, 'large');
                if (currentVideoId === videoId && coverArt.src !== hdThumb) {
                    coverArt.src = hdThumb;
                    miniCover.src = resolveYtThumb(rawYtThumb, 'small');
                    const qNowArt = document.querySelector('.pq-item-cover, .q-card-now-art');
                    if (qNowArt) qNowArt.src = hdThumb;
                    updateMediaSession(title, artist, hdThumb);
                }
                return;
            }

            const actualSongQuery = `${title} ${artist}`;
            const coverUrl = getCoverUrl(actualSongQuery, rawYtThumb, videoId, true);
            
            const hdImg = new Image();
            hdImg.crossOrigin = 'Anonymous';
            hdImg.src = coverUrl;
            hdImg.decode().then(() => {
                if (currentVideoId === videoId) {
                    delete coverArt.dataset.fallbackDone;
                    delete miniCover.dataset.fallbackDone;
                    coverArt.setAttribute('crossorigin', 'anonymous');
                    coverArt.src = hdImg.src;
                    miniCover.src = hdImg.src;
                    const qNowArt = document.querySelector('.pq-item-cover, .q-card-now-art');
                    if (qNowArt) qNowArt.src = hdImg.src;
                    updateMediaSession(title, artist, hdImg.src);
                    
                    coverArt.classList.remove('cover-changing');
                    void coverArt.offsetWidth;
                    coverArt.classList.add('cover-changing');
                    
                    const bgLayer = document.getElementById('background-layer');
                    if (bgLayer) bgLayer.style.backgroundImage = `url(${hdImg.src})`;
                }
            }).catch(e => console.warn("Failed to decode HD cover for queue", e));
        }

        // ── Clickable Player Title (Album/Playlist) & Multi-Artist Links ──
        function setPlayerTitleAndArtists(meta) {
            const titleEl = document.getElementById('track-title');
            const artistEl = document.getElementById('track-artist');
            const title = (meta?.title || '').trim();
            const artistStr = (meta?.artist || meta?.uploader || 'Unknown').trim();

            if (titleEl) {
                titleEl.textContent = title;
                const canLinkTitle = Boolean(title && !/ready to stream/i.test(title));
                titleEl.classList.toggle('is-link', canLinkTitle);
                titleEl.onclick = canLinkTitle ? async (e) => {
                    e.stopPropagation();
                    const cur = currentSongMeta || meta || {};
                    if (cur.localPlaylistId && typeof window.openPlaylistPage === 'function') {
                        window.openPlaylistPage(cur.localPlaylistId);
                        return;
                    }
                    if (cur.playlistId && typeof window.showRemotePlaylistPage === 'function') {
                        window.showRemotePlaylistPage(cur.playlistId);
                        return;
                    }
                    if (window._currentOpenPlaylist && Array.isArray(window._currentOpenPlaylist.songs)) {
                        const vid = cur.videoId || cur.id || currentVideoId;
                        const matched = window._currentOpenPlaylist.songs.some(s => (s.videoId || s.id) === vid || s.title === cur.title);
                        if (matched && typeof window.openPlaylistPage === 'function') {
                            window.openPlaylistPage(window._currentOpenPlaylist.id);
                            return;
                        }
                    }
                    if (cur.albumId && typeof showAlbumPage === 'function') {
                        showAlbumPage(cur.albumId);
                        return;
                    }
                    try {
                        const q = `${cur.title || title} ${cur.artist || artistStr}`.trim();
                        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
                        if (res.ok) {
                            const data = await res.json();
                            if (data.albumId && typeof showAlbumPage === 'function') {
                                cur.albumId = data.albumId;
                                showAlbumPage(data.albumId);
                                return;
                            }
                        }
                    } catch(err) {}
                    if (typeof window.showLibrary === 'function') window.showLibrary();
                } : null;
            }

            if (artistEl) {
                artistEl.innerHTML = '';
                const parts = artistStr.split(/\s*,\s*|\s*&\s*|\s+feat\.?\s+|\s+ft\.?\s+/i).map(s => s.trim()).filter(Boolean);
                const idMap = new Map();
                if (Array.isArray(meta?.artistIds)) {
                    meta.artistIds.forEach(a => {
                        if (a && a.name && a.id) idMap.set(a.name.toLowerCase(), a.id);
                    });
                }
                const names = parts.length > 0 ? parts : [artistStr];
                names.forEach((name, idx) => {
                    if (idx > 0) artistEl.appendChild(document.createTextNode(', '));
                    const span = document.createElement('span');
                    span.className = 'player-artist-link';
                    span.textContent = name;
                    span.title = `Open ${name}`;
                    span.onclick = (e) => {
                        e.stopPropagation();
                        if (/^(unknown|unknown artist|axiotune)$/i.test(name)) return;
                        const targetId = idMap.get(name.toLowerCase()) || name;
                        if (typeof showArtistPage === 'function') showArtistPage(targetId);
                    };
                    artistEl.appendChild(span);
                });
            }
        }
        window.setPlayerTitleAndArtists = setPlayerTitleAndArtists;

        // ── Reliable queue navigation ──
        function playQueueIndex(idx) {
            if (idx < 0 || idx >= queueList.length) return;
            const isNext = (idx === currentQueueIndex + 1);
            currentQueueIndex = idx;
            renderQueue();
            const song = queueList[idx];

            window.hasPlayedFirstSong = true;
            if (typeof showPlayer === 'function') showPlayer();
            else if (window.showPlayer) window.showPlayer();
            
            if (song.localUrl) {
                // Local File Pipeline Bypass
                isSongLoaded = true;
                currentSongMeta = song;
                setPlayerTitleAndArtists(song);
                miniTitle.textContent = song.title;
                miniArtist.textContent = song.artist;
                syncBitChordMobileHeader(song.title, song.artist, song.cover);
                delete coverArt.dataset.fallbackDone;
                delete miniCover.dataset.fallbackDone;
                coverArt.src = song.cover;
                miniCover.src = song.cover;
                document.body.classList.add('song-playing');
                
                // Clear old lyrics
                lyricsData = [];
                wordElements = [];
                lineElements = [];
                lyricsContainer.innerHTML = '<div class="empty-state" style="margin-top:0;">Lyrics not available offline</div>';
                
                audioPlayer.src = song.localUrl;
                audioPlayer.play().catch(e => console.log('Local play error:', e));
                if (window.setPlayPauseUI) window.setPlayPauseUI(true);
                return;
            }
            
            // YouTube Playback Pipeline Bypass (Fully synchronous track loading to ensure reliable background autoplay)
            isSongLoaded = true;
            currentVideoId = song.videoId;
            currentSongMeta = {
                id: song.videoId,
                videoId: song.videoId,
                title: song.title,
                artist: song.artist,
                cover: song.cover || '',
                albumId: song.albumId || '',
                playlistId: song.playlistId || '',
                localPlaylistId: song.localPlaylistId || '',
                artistIds: song.artistIds || []
            };
            
            // Enable control buttons
            playPauseBtn.disabled = false;
            nextBtn.disabled = false;
            prevBtn.disabled = false;

            // UI Text Update (clickable title + individual artist links)
            setPlayerTitleAndArtists(currentSongMeta);
            miniTitle.textContent = song.title;
            miniArtist.textContent = song.artist;

            // Cover Art Update - Instantly fallback to YouTube thumbnail if cover is missing
            const rawYtThumb = song.cover || `https://img.youtube.com/vi/${song.videoId}/hqdefault.jpg`;
            const hdThumb = resolveYtThumb(rawYtThumb, 'large') || rawYtThumb;
            const smallThumb = resolveYtThumb(rawYtThumb, 'small') || rawYtThumb;
            
            delete coverArt.dataset.fallbackDone;
            delete miniCover.dataset.fallbackDone;
            coverArt.removeAttribute('crossorigin');
            coverArt.src = hdThumb;
            miniCover.src = smallThumb;
            syncBitChordMobileHeader(song.title, song.artist, smallThumb);
            const expBadge = document.getElementById('player-explicit-badge');
            if (expBadge) {
                const isExp = Boolean(song.isExplicit || song.explicit || /\b(explicit|dirty|uncensored)\b/i.test(song.title));
                expBadge.style.display = isExp ? 'inline-flex' : 'none';
            }
            if (typeof updateDynamicColors === 'function') {
                updateDynamicColors();
            }
            // Fetch verified HD Cover in background
            fetchHdCoverForQueueSong(song.title, song.artist, song.videoId, rawYtThumb);
            
            coverArt.style.display = 'block';
            const defaultCoverIcon = document.getElementById('default-cover-icon');
            if (defaultCoverIcon) defaultCoverIcon.style.display = 'none';

            // Show changing transition animations
            coverArt.classList.remove('cover-changing');
            trackTitleEl.classList.remove('title-changing');
            void coverArt.offsetWidth; // force reflow
            coverArt.classList.add('cover-changing');
            trackTitleEl.classList.add('title-changing');
            
            document.body.classList.add('song-playing');
            
            // Update Media Session
            updateMediaSession(song.title, song.artist, hdThumb);

            // Sync Like/Favorite UI
            setLikeUI(isSongLiked(song.title, song.artist));

            // Save to Local History
            saveToHistory({
                id: song.videoId,
                title: song.title,
                uploader: song.artist,
                thumbnail: song.cover || ''
            }, rawYtThumb);

            // Clear old lyrics
            lyricsData = [];
            wordElements = [];
            lineElements = [];
            activeLineIndex = -1;
            targetY = 0;
            currentY = 0;
            scrollVelY = 0;
            window._currentLyricsType = 'none';
            window._currentPlainTextLyrics = '';
            if (window.AxioBraccato) window.AxioBraccato.clear();
            if (rightPanel) rightPanel.classList.remove('plain-lyrics-mode');
            if (lyricsContainer) {
                lyricsContainer.classList.remove('plain-lyrics-mode');
                lyricsContainer.style.transform = '';
                lyricsContainer.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:0;">' + TERMINAL_LOADER_HTML + '</div>';
            }

            // 1. Instant Official YouTube IFrame Playback (Zero server delay!)
            const targetVid = song.videoId;
            audioPlayer.src = targetVid;
            audioPlayer.play().catch(e => console.warn("Queue play failed:", e));
            prefetchNextSong();

            // 3. Asynchronously fetch recommendations for infinite radio / next track queueing (only when queue is running low)
            if (queueList.length - currentQueueIndex < 6) {
                populateQueue(song.videoId, true, song.title, song.artist);
            }

            // 4. Asynchronously fetch & render lyrics
            fetchLyricsForQueueSong(song.title, song.artist, song.videoId);

        }

        // --- PIPELINE ---
        let currentPlaybackToken = 0;
        let searchAbortController = null;
        
        searchBtn.addEventListener('click', async () => {
            // Audio visualizer and spatial audio removed.

            const query = songSearchInput.value.trim();
            if (!query) return;

            window.hasPlayedFirstSong = true;
            if (typeof showPlayer === 'function') showPlayer();
            else if (window.showPlayer) window.showPlayer();

            currentPlaybackToken++;
            const myToken = currentPlaybackToken;

            if (searchAbortController) searchAbortController.abort();
            searchAbortController = new AbortController();
            const signal = searchAbortController.signal;
            songSearchInput.value = ''; // Immediately clear so it doesn't stay populated

            // Cancel any ongoing stream refresh
            streamRefreshInProgress = false;
            
            // DO NOT pause/clear if we just injected a gapless prefetched stream
            if (!window.prefetchedStreamData) {
                audioPlayer.pause();
            }

            // --- SONG TRANSITION ANIMATION ---
            coverArt.classList.remove('cover-changing');
            trackTitleEl.classList.remove('title-changing');
            void coverArt.offsetWidth; // force reflow to restart animation
            coverArt.classList.add('cover-changing');
            trackTitleEl.classList.add('title-changing');

            lyricsContainer.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:0;">' + TERMINAL_LOADER_HTML + '</div>';
            
            let songData = null;
            let isFromQueue = false;
            try {
                // STEP 1: Get song metadata (Bypass search if forced from queue/direct song click)
                const forced = window._forceQueueSong;
                window._forceQueueSong = null; // consume immediately so it never leaks to subsequent queries!
                isFromQueue = !!forced;
                
                if (isFromQueue) {
                    songData = {
                        id: forced.videoId || forced.id,
                        videoId: forced.videoId || forced.id,
                        title: forced.title,
                        uploader: forced.artist || forced.uploader || 'Unknown',
                        artist: forced.artist || forced.uploader || 'Unknown',
                        thumbnail: forced.thumbnail || forced.cover || '',
                        albumId: forced.albumId || '',
                        playlistId: forced.playlistId || '',
                        localPlaylistId: forced.localPlaylistId || '',
                        artistIds: forced.artistIds || []
                    };
                } else {
                    const ytRes = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal });
                    if (!ytRes.ok) throw new Error("Backend search failed");
                    songData = await ytRes.json();
                }
                
                if (myToken !== currentPlaybackToken) return; // Race condition check
                
                currentVideoId = songData.id || songData.videoId || null;

                // INSTANT SYNCHRONOUS QUEUE RESET (unless playing a preserved playlist)
                if (!window._preserveQueue) {
                    queueRenderLimit = 10;
                    queueList = [{
                        videoId: currentVideoId,
                        id: currentVideoId,
                        title: songData.title,
                        artist: songData.uploader || songData.artist || '',
                        cover: songData.thumbnail || songData.cover || ''
                    }];
                    currentQueueIndex = 0;
                    renderQueue();
                    // ASYNC QUEUE POPULATION IMMEDIATELY! Do not wait for stream and lyrics!
                    populateQueue(currentVideoId, true, songData.title, songData.uploader || songData.artist || '');
                } else {
                    window._preserveQueue = false; // consume
                }

                // Immediately update UI with clickable track title & individual artist links
                currentSongMeta = {
                    id: currentVideoId,
                    videoId: currentVideoId,
                    title: songData.title,
                    artist: songData.artist || songData.uploader || 'Unknown',
                    cover: songData.thumbnail || songData.cover || '',
                    albumId: songData.albumId || '',
                    playlistId: songData.playlistId || '',
                    localPlaylistId: songData.localPlaylistId || '',
                    artistIds: songData.artistIds || []
                };
                setPlayerTitleAndArtists(currentSongMeta);
                miniTitle.textContent = songData.title;
                miniArtist.textContent = currentSongMeta.artist;
                trackTitleEl.classList.remove('title-changing');
                void trackTitleEl.offsetWidth;
                trackTitleEl.classList.add('title-changing');

                // Set cover immediately (show spinner-style blur while loading)
                const rawYtThumb = resolveYtThumb(songData.thumbnail, 'large');
                const actualSongQuery = `${songData.title} ${songData.uploader}`;
                const coverUrl = getCoverUrl(actualSongQuery, rawYtThumb, currentVideoId, true);
                
                
                // Instantly show YouTube thumbnail for snappy UI
                if (rawYtThumb) {
                    delete coverArt.dataset.fallbackDone;
                    delete miniCover.dataset.fallbackDone;
                    coverArt.removeAttribute('crossorigin');
                    coverArt.src = rawYtThumb;
                    
                    const smallThumb = resolveYtThumb(songData.thumbnail, 'small');
                    miniCover.src = smallThumb;
                    syncBitChordMobileHeader(songData.title, songData.uploader || songData.artist || '', smallThumb);

                    const expBadge = document.getElementById('player-explicit-badge');
                    if (expBadge) {
                        const isExp = Boolean(songData.isExplicit || songData.explicit || /\b(explicit|dirty|uncensored)\b/i.test(songData.title));
                        expBadge.style.display = isExp ? 'inline-flex' : 'none';
                    }
                }

                // We ALWAYS add song-playing so the ambient-wrapper becomes visible
                document.body.classList.add('song-playing');
                updateMediaSession(songData.title, songData.uploader, rawYtThumb || 'default_cover.jpg');
                
                coverArt.style.display = 'block';
                document.getElementById('default-cover-icon').style.display = 'none';
                
                // Upgrade to HD iTunes cover silently in background (Only for raw YouTube video thumbnails, skip if official album art)
                const isOfficialCdn = rawYtThumb && (rawYtThumb.includes('googleusercontent.com') || rawYtThumb.includes('ggpht.com') || rawYtThumb.includes('scdn.co'));
                if (!isOfficialCdn) {
                    const hdImg = new Image();
                    hdImg.crossOrigin = 'Anonymous';
                    hdImg.src = coverUrl;
                    hdImg.decode().then(() => {
                        delete coverArt.dataset.fallbackDone;
                        delete miniCover.dataset.fallbackDone;
                        coverArt.setAttribute('crossorigin', 'anonymous');
                        coverArt.src = hdImg.src;
                        miniCover.src = hdImg.src;
                        // (Background is now dynamically drawn via canvas)
                        updateMediaSession(songData.title, songData.uploader, hdImg.src);
                        
                        coverArt.classList.remove('cover-changing');
                        void coverArt.offsetWidth;
                        coverArt.classList.add('cover-changing');
                        
                        const bgLayer = document.getElementById('background-layer');
                        if (bgLayer) bgLayer.style.backgroundImage = `url(${songData.thumbnail ? resolveYtThumb(songData.thumbnail, 'small') : hdImg.src})`;
                    }).catch(e => console.warn("Failed to decode HD cover", e));
                }

                saveToHistory(songData, rawYtThumb);

                // Update currentSongMeta and sync Like button UI
                currentSongMeta = {
                    id: songData.id || songData.videoId || currentVideoId,
                    videoId: songData.videoId || songData.id || currentVideoId,
                    title: songData.title,
                    artist: songData.uploader,
                    cover: songData.thumbnail || ''
                };
                setLikeUI(isSongLiked(songData.title, songData.uploader));

                // STEP 2: Fetch stream URL + lyrics IN PARALLEL for speed!
                lyricsContainer.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:0;">' + TERMINAL_LOADER_HTML + '</div>';

                const cleanTitle = songData.title.split('(')[0].split('[')[0].split('|')[0].trim();
                const cleanArtist = songData.uploader.replace(/VEVO|Official|Topic|Music/gi, '').trim();

                // Check Offline Database FIRST (fast single-record lookup)
                let localSong = null;
                try {
                    localSong = await getDownloadedSongById(songData.id || songData.videoId);
                } catch(e) { console.error("Offline DB read error:", e); }

                if (localSong && localSong.blob) {
                    if (myToken !== currentPlaybackToken) return;
                    audioPlayer.src = URL.createObjectURL(localSong.blob);
                    audioPlayer.play().catch(e => console.warn("Play failed:", e));
                } else {
                    // MAIN ENGINE: Official YouTube IFrame Instant Playback!
                    const playVid = songData.videoId || songData.id || currentVideoId;
                    if (myToken !== currentPlaybackToken) return;
                    audioPlayer.src = playVid;
                    audioPlayer.play().catch(e => console.warn("Play failed:", e));
                }

                isSongLoaded = true;
                playPauseBtn.disabled = false;
                nextBtn.disabled = false;
                prevBtn.disabled = false;
                
                // Ensure recommendations are loaded if not already filled (honor Autoplay setting)
                if (queueList.length <= 1 && (!appSettings || appSettings.autoplay !== false)) {
                    populateQueue(songData.videoId || songData.id || currentVideoId, true, songData.title, songData.uploader || songData.artist || '');
                }

                // Instant Player Badge (Desktop Only)
                if (window.innerWidth > 768) {
                    const badge = document.createElement('div');
                    badge.style.cssText = 'position:fixed;top:20px;right:80px;background:rgba(var(--accent-rgb),0.85);color:white;padding:6px 14px;border-radius:20px;font-size:0.8rem;font-weight:600;z-index:9999;backdrop-filter:blur(10px);transition:opacity 1s;';
                    badge.textContent = '⚡ YouTube Official Player';
                    document.body.appendChild(badge);
                    setTimeout(() => { badge.style.opacity = '0'; setTimeout(() => badge.remove(), 1000); }, 3000);
                }

                // STEP 3: Now process lyrics via Word-by-Word Priority + YT Fallback Pipeline
                fetchLyricsForQueueSong(cleanTitle, cleanArtist, songData.id || songData.videoId);
                
                                                
            } catch (e) {
                if (e.name === 'AbortError') return; // Ignore aborted fetches from rapid skipping
                console.warn("Backend stream failed or blocked on cloud server. Instantly falling back to YouTube Official IFrame Player:", e);
                
                try {
                    const fallbackVid = (songData && (songData.id || songData.videoId)) || currentVideoId || window._lastPlayedVideoId;
                    const fallbackTitle = (songData && songData.title) || trackTitleEl.textContent || query;
                    const fallbackArtist = (songData && songData.uploader) || trackArtistEl.textContent || '';
                    
                    if (fallbackVid) currentVideoId = fallbackVid;
                    
                    const cTitle = (fallbackTitle || query).split('(')[0].split('[')[0].split('|')[0].trim();
                    const cArtist = (fallbackArtist || '').replace(/VEVO|Official|Topic|Music/gi, '').trim();
                    
                    audioPlayer._mode = 'yt';
                    if (fallbackVid) {
                        audioPlayer.src = fallbackVid;
                        audioPlayer.play().catch(err => console.warn("IFrame play failed:", err));
                        populateQueue(fallbackVid, true, fallbackTitle, fallbackArtist);
                    }
                    
                    showToast("🎵 Playing via YouTube Official Player");
                    isSongLoaded = true;
                    playPauseBtn.disabled = false;
                    nextBtn.disabled = false;
                    prevBtn.disabled = false;
                    
                    // Fetch lyrics reliably
                    fetchLyricsForQueueSong(cTitle, cArtist, currentVideoId || fallbackVid || '');
                } catch (fallbackErr) {
                    console.error("Playback Error:", fallbackErr);
                    showToast("Playback Error: " + (fallbackErr.message || "Unknown Error"));
                }
            }
        });

        // Playback listeners
        playPauseBtn.addEventListener('click', () => {
            if (audioPlayer.paused) audioPlayer.play();
            else audioPlayer.pause();
        });

        audioPlayer.addEventListener('play', () => {
            setBhIcon(true);
            miniPlayPauseBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
            playPauseBtn.classList.add('playing');
            coverArtContainer.classList.add('playing');
            document.getElementById('cover-wrapper').classList.add('playing');
            
            window.hasPlayedFirstSong = true;
        });

        audioPlayer.addEventListener('pause', () => {
            setBhIcon(false);
            miniPlayPauseBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
            playPauseBtn.classList.remove('playing');
            coverArtContainer.classList.remove('playing');
            document.getElementById('cover-wrapper').classList.remove('playing');
        });
        
        // Auto Next Song + Repeat Logic
        audioPlayer.addEventListener('ended', () => {
            if (repeatMode === 2) {
                // Repeat ONE: restart same song
                audioPlayer.currentTime = 0;
                audioPlayer.play();
                return;
            }
            const autoplayEnabled = !appSettings || appSettings.autoplay !== false;
            if (queueList.length > 0 && currentQueueIndex < queueList.length - 1 && (autoplayEnabled || window._preserveQueue)) {
                playQueueIndex(currentQueueIndex + 1);
            } else if (repeatMode === 1 && queueList.length > 0) {
                // Repeat ALL: go back to first song
                playQueueIndex(0);
            } else {
                setBhIcon(false);
                miniPlayPauseBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
                playPauseBtn.classList.remove('playing');
                coverArtContainer.classList.remove('playing');
                document.getElementById('cover-wrapper').classList.remove('playing');
            }
        });

        nextBtn.addEventListener('click', () => {
            if (queueList.length > 0 && currentQueueIndex < queueList.length - 1) {
                playQueueIndex(currentQueueIndex + 1);
            }
        });
        
        prevBtn.addEventListener('click', () => {
            if (audioPlayer.currentTime > 5) {
                audioPlayer.currentTime = 0;
            } else if (currentQueueIndex > 0) {
                playQueueIndex(currentQueueIndex - 1);
            }
        });

        audioPlayer.addEventListener('timeupdate', () => {
            if (!isDraggingProgress) updateProgressUI();
        });
        
        audioPlayer.addEventListener('loadedmetadata', () => {
            durationEl.textContent = formatTime(audioPlayer.duration);
        });

        audioPlayer.addEventListener('error', () => {
            if (!currentVideoId || streamRefreshInProgress) return;
            // Ignore abort errors (code 1) or null errors which happen when we switch songs
            const err = audioPlayer.error;
            if (!err || err.code === 1) {
                return;
            }
            console.error('Audio player error:', err);
            refreshCurrentStream(true);
        });

        let _stalledRecoverTimer = null;
        audioPlayer.addEventListener('stalled', () => {
            if (!currentVideoId || streamRefreshInProgress || audioPlayer.readyState >= 3) return;
            if (audioPlayer.paused && audioPlayer.currentTime === 0) return;
            if (_stalledRecoverTimer) clearTimeout(_stalledRecoverTimer);
            const stalledVid = currentVideoId;
            _stalledRecoverTimer = setTimeout(() => {
                _stalledRecoverTimer = null;
                if (currentVideoId !== stalledVid || streamRefreshInProgress) return;
                if (audioPlayer.readyState >= 3) return;
                refreshCurrentStream(!audioPlayer.paused);
            }, 3500);
        });

        function formatTime(seconds) {
            if (isNaN(seconds) || seconds < 0) return "0:00";
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60);
            return `${m}:${s.toString().padStart(2, '0')}`;
        }

        let showRemainingDuration = true;
        durationEl?.addEventListener('click', () => {
            showRemainingDuration = !showRemainingDuration;
            updateProgressUI();
        });

        progressContainer.addEventListener('mousedown', (e) => { isDraggingProgress = true; seekAudio(e); });
        window.addEventListener('mousemove', (e) => { if (isDraggingProgress) seekAudio(e); });
        window.addEventListener('mouseup', () => { isDraggingProgress = false; });

        progressContainer.addEventListener('touchstart', (e) => {
            if (e.touches && e.touches.length > 0) {
                isDraggingProgress = true;
                seekAudio(e.touches[0]);
            }
        }, { passive: true });
        window.addEventListener('touchmove', (e) => {
            if (isDraggingProgress && e.touches && e.touches.length > 0) {
                seekAudio(e.touches[0]);
            }
        }, { passive: true });
        window.addEventListener('touchend', () => { isDraggingProgress = false; });

        function seekAudio(e) {
            const rect = progressContainer.getBoundingClientRect();
            let clientX = e.clientX;
            if (clientX === undefined && e.pageX !== undefined) clientX = e.pageX;
            let offsetX = Math.max(0, Math.min(clientX - rect.left, rect.width));
            const percentage = offsetX / rect.width;
            progressBar.style.width = `${percentage * 100}%`;
            if (audioPlayer.duration) {
                audioPlayer.currentTime = percentage * audioPlayer.duration;
                if (currentTimeEl) currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
                if (durationEl) {
                    if (showRemainingDuration) {
                        const remaining = Math.max(0, audioPlayer.duration - audioPlayer.currentTime);
                        durationEl.textContent = '-' + formatTime(remaining);
                    } else {
                        durationEl.textContent = formatTime(audioPlayer.duration);
                    }
                }
                processLyricsFrame();
            }
        }

        function updateProgressUI() {
            const cur = audioPlayer.currentTime || 0;
            const dur = audioPlayer.duration || 0;
            if (currentTimeEl) currentTimeEl.textContent = formatTime(cur);
            if (!dur || isNaN(dur)) {
                if (durationEl) durationEl.textContent = '-0:00';
                return;
            }
            if (progressBar) progressBar.style.width = `${(cur / dur) * 100}%`;
            if (durationEl) {
                if (showRemainingDuration) {
                    const remaining = Math.max(0, dur - cur);
                    durationEl.textContent = '-' + formatTime(remaining);
                } else {
                    durationEl.textContent = formatTime(dur);
                }
            }
        }

        function convertLrcToJson(lrcText) {
            const lines = lrcText.split('\n');
            const parsedData = [];
            const regex = /\[(\d{2}):(\d{2}\.\d{2})\](.*)/;

            lines.forEach(line => {
                const match = line.match(regex);
                if (match) {
                    const text = match[3].trim();
                    if (text) {
                        parsedData.push({
                            start: parseInt(match[1]) * 60 + parseFloat(match[2]),
                            text: text
                        });
                    }
                }
            });

            const converted = [];
            
            // Inject Intro Instrumental if lyrics start after 4 seconds
            if (parsedData.length > 0 && parsedData[0].start > 4) {
                converted.push({
                    start: 0,
                    end: parsedData[0].start - 0.5,
                    words: [],
                    isInstrumental: true
                });
            }

            for (let i = 0; i < parsedData.length; i++) {
                const current = parsedData[i];
                let endTime = (i < parsedData.length - 1) ? parsedData[i + 1].start : current.start + 5;
                let originalNextStart = (i < parsedData.length - 1) ? parsedData[i + 1].start : null;
                
                if (endTime - current.start > 6) endTime = current.start + 6;
                
                const lineData = { start: current.start, end: endTime, text: current.text, words: [], isInstrumental: false };
                converted.push(lineData);

                // Inject Instrumental Gap if gap is larger than 3 seconds
                if (originalNextStart && (originalNextStart - endTime > 3)) {
                    converted.push({
                        start: endTime + 0.5,
                        end: originalNextStart - 0.5,
                        text: '',
                        words: [],
                        isInstrumental: true
                    });
                }
            }
            return converted;
        }

        function renderPlainLyrics(plainText) {
            lyricsData = [];
            wordElements = [];
            lineElements = [];
            activeLineIndex = -1;
            targetY = 0;
            currentY = 0;
            scrollVelY = 0;
            window._currentLyricsType = 'plain_text';
            window._currentPlainTextLyrics = plainText || '';
            if (window.AxioBraccato) window.AxioBraccato.clear();

            if (rightPanel) {
                rightPanel.classList.add('plain-lyrics-mode');
                rightPanel.scrollTop = 0;
                window._userIsScrollingPlainText = false;
                if (!rightPanel._hasPlainScrollListeners) {
                    rightPanel._hasPlainScrollListeners = true;
                    const onUserScroll = () => {
                        if (window._currentLyricsType === 'plain_text') {
                            window._userIsScrollingPlainText = true;
                            clearTimeout(window._userScrollPlainTimer);
                            window._userScrollPlainTimer = setTimeout(() => {
                                window._userIsScrollingPlainText = false;
                            }, 4000);
                        }
                    };
                    rightPanel.addEventListener('wheel', onUserScroll, { passive: true });
                    rightPanel.addEventListener('touchmove', onUserScroll, { passive: true });
                    rightPanel.addEventListener('pointerdown', onUserScroll, { passive: true });
                }
            }
            if (lyricsContainer) {
                lyricsContainer.classList.add('plain-lyrics-mode');
                lyricsContainer.style.transform = 'none';
                lyricsContainer.innerHTML = '';
            }

            if (!plainText || !plainText.trim()) {
                if (lyricsContainer) {
                    lyricsContainer.innerHTML = '<div class="empty-state" style="margin-top:0;">No lyrics found for this song.</div>';
                }
                return;
            }

            const wrapper = document.createElement('div');
            wrapper.className = 'plain-lyrics-wrapper';

            const lines = plainText.split(/\r?\n/);
            lines.forEach((rawLine) => {
                const trimmed = rawLine.trim();
                if (!trimmed) {
                    const gap = document.createElement('div');
                    gap.className = 'plain-lyric-gap';
                    wrapper.appendChild(gap);
                } else if (/^\[.+\]$/.test(trimmed)) {
                    const header = document.createElement('div');
                    header.className = 'plain-lyric-header';
                    header.textContent = trimmed.replace(/^\[|\]$/g, '').trim();
                    wrapper.appendChild(header);
                } else {
                    const row = document.createElement('div');
                    row.className = 'plain-lyric-row';
                    row.textContent = trimmed;
                    wrapper.appendChild(row);
                }
            });

            if (lyricsContainer) {
                const creditsEl = window.buildLyricsCreditsElement ? window.buildLyricsCreditsElement() : null;
                if (creditsEl) wrapper.appendChild(creditsEl);
                lyricsContainer.appendChild(wrapper);
            }
            window.updateLyricsDockUI();
        }
        window.buildLyricsCreditsElement = function(creditsObj) {
            const c = creditsObj || window._currentLyricsCredits;
            const prov = (c && c.provider) || window._lyricsProviderBadge || '';
            if (!prov) return null;
            const footer = document.createElement('footer');
            footer.className = 'axio-lyrics-credits';
            footer.setAttribute('aria-label', 'Lyrics credits');
            const esc = (s) => String(s || '').replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[ch]));
            const writers = Array.isArray(c?.songwriters) ? c.songwriters.filter(Boolean) : [];
            const partner = (c?.lyric_partner || '').trim();
            const showPartner = partner && !prov.toLowerCase().includes(partner.toLowerCase());
            const typeMap = { word_synced: 'Word-by-Word', line_synced: 'Line-Synced', plain_text: 'Plain Text' };
            const syncLabel = typeMap[c?.type || window._currentLyricsType] || '';
            const rows = [];
            if (writers.length > 0) {
                rows.push(`<div class="axio-lc-row"><span class="axio-lc-kicker">Written by</span><span class="axio-lc-val">${esc(writers.join(', '))}</span></div>`);
            }
            rows.push(
                `<div class="axio-lc-row">` +
                `<span class="axio-lc-kicker">Lyrics via</span>` +
                `<span class="axio-lc-val">${esc(prov)}</span>` +
                (showPartner ? `<span class="axio-lc-kicker">· Partner:</span><span class="axio-lc-val">${esc(partner)}</span>` : '') +
                (syncLabel ? `<span class="axio-lc-badge">${esc(syncLabel)}</span>` : '') +
                `</div>`
            );
            const curator = (c?.curator || '').trim();
            const attrUrl = c?.attribution_url || '';
            const subUrl = c?.submitter_url || '';
            if (curator || attrUrl || subUrl) {
                const links = [];
                if (attrUrl) links.push(`<a class="axio-lc-link" href="${esc(attrUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">View Source</a>`);
                if (subUrl) links.push(`<a class="axio-lc-link" href="${esc(subUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Curator</a>`);
                rows.push(
                    `<div class="axio-lc-row">` +
                    (curator ? `<span class="axio-lc-kicker">Synced by</span><span class="axio-lc-val">${esc(curator)}</span>` : '') +
                    (links.length ? links.join(' ') : '') +
                    `</div>`
                );
            }
            footer.innerHTML = rows.join('');
            return footer;
        };
        window.mountBraccatoCreditsFooter = function() {
            const host = document.getElementById('braccato-desktop-lyrics');
            const cont = host?.querySelector('.blyrics-container');
            if (!cont) return;
            cont.querySelectorAll(':scope > .axio-lyrics-credits').forEach(n => n.remove());
            const el = window.buildLyricsCreditsElement();
            if (el) cont.appendChild(el);
        };
        window.renderPlainLyrics = renderPlainLyrics;
        window.renderLyrics = renderLyrics;
        window.getLyricsData = function() { return lyricsData; };
        window.setLyricsData = function(val) { lyricsData = val; };

        function bindBraccatoClock() {
            if (!window.AxioBraccato) return;
            window.AxioBraccato.bindClock(() => ({
                timeS: Math.max(0, (audioPlayer.currentTime || 0) + (window._lyricsTimeOffset || 0)),
                playing: !audioPlayer.paused
            }));
        }
        bindBraccatoClock();
        window.addEventListener('axio:braccato-ready', () => {
            bindBraccatoClock();
            const mode = VALID_LYRICS_TRANSITIONS.includes(appSettings?.lyricsTransition) ? appSettings.lyricsTransition : 'cinematic';
            document.documentElement.dataset.lyricsTransition = mode;
            if (typeof applyLyricsAnimationSettings === 'function') applyLyricsAnimationSettings();
            window.AxioBraccato?.setTransitionMode?.(mode);
            if (window.innerWidth > 768 && lyricsData && lyricsData.length > 0 && window._currentLyricsType !== 'plain_text') {
                renderLyrics();
            }
        });

        function renderLyrics() {
            lyricsContainer.innerHTML = '';
            wordElements = []; lineElements = []; activeLineIndex = -1;

            if (!lyricsData || lyricsData.length === 0) {
                if (window.AxioBraccato) window.AxioBraccato.clear();
                if (window._currentLyricsType === 'plain_text' && window._currentPlainTextLyrics) {
                    renderPlainLyrics(window._currentPlainTextLyrics);
                }
                return;
            }

            if (window.innerWidth > 768 && window._currentLyricsType !== 'plain_text' && window.AxioBraccato) {
                bindBraccatoClock();
                if (window.AxioBraccato.setLyrics(lyricsData, window._currentLyricsType, rightPanel)) {
                    const brHost = document.getElementById('braccato-desktop-lyrics');
                    if (brHost && !brHost._axioCreditsWired) {
                        brHost._axioCreditsWired = true;
                        brHost.addEventListener('braccato:lyrics-loaded', () => window.mountBraccatoCreditsFooter?.());
                    }
                    window.mountBraccatoCreditsFooter?.();
                    return;
                }
            } else if (window.AxioBraccato) {
                window.AxioBraccato.clear();
            }

            if (rightPanel) rightPanel.classList.remove('plain-lyrics-mode');
            if (lyricsContainer) {
                lyricsContainer.classList.remove('plain-lyrics-mode');
                lyricsContainer.style.transform = '';
            }

            const frag = document.createDocumentFragment();
            lyricsData.forEach((line, lineIdx) => {
                const lineDiv = document.createElement('div');
                lineDiv.className = 'lyric-line';
                lineDiv.dataset.index = lineIdx;
                lineDiv.addEventListener('click', () => {
                    audioPlayer.currentTime = line.start;
                    if (audioPlayer.paused) audioPlayer.play();
                });

                const lineWords = [];

                if (line.isInstrumental) {
                    lineDiv.classList.add('instrumental-line');
                    lineDiv.innerHTML = '<span class="instrumental-dots"><span>&bull;</span><span>&bull;</span><span>&bull;</span></span>';
                } else {
                    // Optional Romanization pronunciation on top
                    if (window._lyricsRomanizationEnabled && line.romanization) {
                        const romSpan = document.createElement('span');
                        romSpan.className = 'lyric-sub-roman';
                        romSpan.textContent = line.romanization;
                        lineDiv.appendChild(romSpan);
                    }

                    // Unified Apple Music typography structure for main & background vocals
                    let rawWords = (Array.isArray(line.words) && line.words.length > 0)
                        ? line.words
                        : null;
                    if (!rawWords) {
                        const rawTxt = String(line.text || '').trim();
                        const trailMatch = rawTxt.match(/^(.*?\S)\s+(\([^()]+\))$/);
                        if (trailMatch) {
                            rawWords = [
                                ...trailMatch[1].split(/\s+/).filter(Boolean).map(w => ({ text: w, start: line.start, end: line.end })),
                                ...trailMatch[2].split(/\s+/).filter(Boolean).map(w => ({ text: w, start: line.start, end: line.end, isBackground: true }))
                            ];
                        } else if (/^\([^()]+\)$/.test(rawTxt)) {
                            rawWords = rawTxt.split(/\s+/).filter(Boolean).map(w => ({ text: w, start: line.start, end: line.end, isBackground: true }));
                        } else {
                            rawWords = rawTxt.split(/\s+/).filter(Boolean).map(w => ({ text: w, start: line.start, end: line.end }));
                        }
                    }

                    const appendWordRow = (rowWords, isBgRow) => {
                        if (!rowWords.length) return;
                        const row = document.createElement('span');
                        row.className = isBgRow ? 'lyric-words-row lyric-bg-words-row' : 'lyric-words-row';
                        rowWords.forEach((word, wIdx) => {
                            const wordSpan = document.createElement('span');
                            const joinNext = word.spaceAfter === false && wIdx < rowWords.length - 1;
                            wordSpan.className = joinNext ? 'lyric-word is-joined-syl' : 'lyric-word';
                            wordSpan.textContent = word.text;
                            wordSpan.dataset.start = word.start;
                            wordSpan.dataset.end = word.end;
                            row.appendChild(wordSpan);
                            if (!joinNext && wIdx < rowWords.length - 1) {
                                row.appendChild(document.createTextNode(' '));
                            }
                            const wData = { el: wordSpan, start: word.start, end: word.end, state: 'future', joinNext };
                            wordElements.push(wData);
                            lineWords.push(wData);
                        });
                        lineDiv.appendChild(row);
                    };

                    appendWordRow(rawWords.filter(w => !w.isBackground), false);
                    appendWordRow(rawWords.filter(w => w.isBackground), true);

                    // Optional Real-Time Translation subtitle on bottom
                    if (window._lyricsTranslationEnabled && line.translation) {
                        const transSpan = document.createElement('span');
                        transSpan.className = 'lyric-sub-translation';
                        transSpan.textContent = line.translation;
                        lineDiv.appendChild(transSpan);
                    }
                }

                frag.appendChild(lineDiv);
                lineElements.push({ el: lineDiv, start: line.start, end: line.end, words: lineWords });
            });
            const creditsEl = window.buildLyricsCreditsElement ? window.buildLyricsCreditsElement() : null;
            if (creditsEl) frag.appendChild(creditsEl);
            lyricsContainer.appendChild(frag);
            
            updateCachedPanelHeight();
            requestAnimationFrame(processLyricsFrame);
        }

        let cachedPanelHeight = 0;
        function updateCachedPanelHeight() {
            if (rightPanel) {
                cachedPanelHeight = rightPanel.offsetHeight || window.innerHeight;
            } else {
                cachedPanelHeight = window.innerHeight;
            }
        }

        window.addEventListener('resize', () => {
            updateCachedPanelHeight();
            processLyricsFrame();
        }, { passive: true });

        function animationLoop() {
            if (!window._appTabHidden) {
                if (!isDraggingProgress && !audioPlayer.paused) updateProgressUI();
                const usingBraccato = window.innerWidth > 768 && rightPanel?.classList.contains('braccato-active');
                if (usingBraccato) {
                    if (!audioPlayer.paused) window.AxioBraccato?.updateTeaserFromActive();
                } else if (lineElements && lineElements.length > 0 && window._currentLyricsType !== 'plain_text') {
                    // Focus Mode: We let it scroll, but CSS will fade it out to prevent lag
                    if (!audioPlayer.paused) processLyricsFrame();
                    else if (Math.abs(targetY - currentY) > 0.1 || Math.abs(scrollVelY) > 0.4) lerpScroll();
                } else if (window._currentLyricsType === 'plain_text' && rightPanel && !audioPlayer.paused && !window._userIsScrollingPlainText) {
                    const dur = audioPlayer.duration;
                    const cur = audioPlayer.currentTime;
                    if (dur > 0 && cur > 0) {
                        const progress = Math.min(1, Math.max(0, cur / dur));
                        const maxScroll = rightPanel.scrollHeight - rightPanel.clientHeight;
                        if (maxScroll > 10) {
                            const desiredScroll = maxScroll * progress;
                            if (Math.abs(rightPanel.scrollTop - desiredScroll) > 1) {
                                rightPanel.scrollTop += (desiredScroll - rightPanel.scrollTop) * 0.05;
                            }
                        }
                    }
                }
            }
            requestAnimationFrame(animationLoop);
        }

        function processLyricsFrame(e) {
            if (window._currentLyricsType === 'plain_text') return;
            if (!lineElements || lineElements.length === 0) return;

            // Apply live timing offset from Better-Lyrics floating dock
            const time = Math.max(0, (audioPlayer.currentTime || 0) + (window._lyricsTimeOffset || 0));
            let currentLineIndex = -1;

            for (let i = 0; i < lineElements.length; i++) {
                if (time >= lineElements[i].start) currentLineIndex = i;
            }

            const isResize = e && e.type === 'resize';
            const lineChanged = activeLineIndex !== currentLineIndex;

            if (lineChanged || isResize) {
                if (lineChanged) {
                    if (activeLineIndex !== -1 && lineElements[activeLineIndex]) {
                        lineElements[activeLineIndex].el.classList.remove('active-line');
                    }
                    if (currentLineIndex !== -1 && lineElements[currentLineIndex]) {
                        lineElements[currentLineIndex].el.classList.add('active-line');
                        const teaserEl = document.getElementById('player-lyric-teaser-text');
                        if (teaserEl) {
                            const rawTxt = lineElements[currentLineIndex].el.textContent?.trim() || '';
                            if (rawTxt) teaserEl.textContent = rawTxt;
                        }
                    }
                    activeLineIndex = currentLineIndex;

                    // Bulk update word states on line transition rather than every frame
                    for (let i = 0; i < lineElements.length; i++) {
                        const line = lineElements[i];
                        if (!line.words || line.words.length === 0) continue;
                        if (i < currentLineIndex) {
                            line.words.forEach(w => {
                                if (w.state !== 'passed') {
                                    w.el.className = w.joinNext ? 'lyric-word is-joined-syl passed' : 'lyric-word passed';
                                    w.el.style.setProperty('--progress', '100%');
                                    w.state = 'passed';
                                }
                            });
                        } else if (i === currentLineIndex && window._currentLyricsType !== 'word_synced') {
                            // Line-synced: All words in the active line light up in Apple Music pure white!
                            line.words.forEach(w => {
                                if (w.state !== 'passed') {
                                    w.el.className = w.joinNext ? 'lyric-word is-joined-syl passed' : 'lyric-word passed';
                                    w.el.style.setProperty('--progress', '100%');
                                    w.state = 'passed';
                                }
                            });
                        } else if (i > currentLineIndex) {
                            line.words.forEach(w => {
                                if (w.state !== 'future') {
                                    w.el.className = w.joinNext ? 'lyric-word is-joined-syl' : 'lyric-word';
                                    w.el.style.setProperty('--progress', '0%');
                                    w.state = 'future';
                                }
                            });
                        }
                    }
                }

                // Calculate center scroll target using cached panel height to avoid layout thrashing
                const panelHeight = cachedPanelHeight || rightPanel.offsetHeight;
                if (activeLineIndex !== -1 && lineElements[activeLineIndex]) {
                    targetY = (panelHeight / 2) - (lineElements[activeLineIndex].el.offsetHeight / 2) - lineElements[activeLineIndex].el.offsetTop;
                } else if (lineElements.length > 0) {
                    targetY = (panelHeight / 2) - (lineElements[0].el.offsetHeight / 2) - lineElements[0].el.offsetTop;
                } else targetY = panelHeight / 2;

                // On mobile: Hardware-accelerated smooth center scroll without fighting touch gestures
                if (lineChanged && window.innerWidth <= 768 && activeLineIndex !== -1 && lineElements[activeLineIndex]) {
                    const activeEl = lineElements[activeLineIndex].el;
                    const container = document.getElementById('lyrics-container');
                    if (container && activeEl) {
                        const targetScroll = activeEl.offsetTop - (container.clientHeight / 2) + (activeEl.clientHeight / 2);
                        container.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
                    }
                }
            }

            // ONLY animate active line's words on every frame if in word_synced mode
            if (window._currentLyricsType === 'word_synced' && currentLineIndex !== -1 && lineElements[currentLineIndex]) {
                const activeLine = lineElements[currentLineIndex];
                if (activeLine.words && activeLine.words.length > 0) {
                    activeLine.words.forEach(w => {
                        let pct = 0;
                        const dur = Math.max(0.15, w.end - w.start);
                        const baseCls = w.joinNext ? 'lyric-word is-joined-syl' : 'lyric-word';
                        if (time >= w.end) {
                            if (w.state !== 'passed') {
                                w.el.className = baseCls + ' passed';
                                w.el.style.setProperty('--progress', '100%');
                                w.state = 'passed';
                            }
                        } else if (time >= w.start) {
                            pct = Math.max(0, Math.min(100, ((time - w.start) / dur) * 100));
                            if (w.state !== 'active') {
                                w.el.className = baseCls + ' active';
                                w.state = 'active';
                            }
                            w.el.style.setProperty('--progress', `${pct}%`);
                        } else {
                            if (w.state !== 'future') {
                                w.el.className = baseCls;
                                w.el.style.setProperty('--progress', '0%');
                                w.state = 'future';
                            }
                        }
                    });
                }
            }

            lerpScroll();
        }

        let lastLerpTs = performance.now();
        function lerpScroll() {
            const now = performance.now();
            const dt = Math.min(0.032, Math.max(0.001, (now - lastLerpTs) / 1000));
            lastLerpTs = now;
            if (window._currentLyricsType === 'plain_text') return;
            // On mobile (<= 768px), we do NOT apply inline translateY transforms to avoid fighting native touch scrolling
            if (window.innerWidth <= 768) {
                if (lyricsContainer && lyricsContainer.style.transform && lyricsContainer.style.transform !== 'none') {
                    lyricsContainer.style.transform = 'none';
                }
                return;
            }
            const diff = targetY - currentY;
            if (Math.abs(diff) > 0.25 || Math.abs(scrollVelY) > 0.4) {
                const springPresets = {
                    cascade:   { stiffness: 58, damping: 15.25 },
                    spring:    { stiffness: 92, damping: 14.0 },
                    slide:     { stiffness: 68, damping: 16.5 },
                    cinematic: { stiffness: 28, damping: 11.2 }
                };
                const { stiffness, damping } = springPresets[appSettings?.lyricsTransition] || springPresets.cinematic;
                const accel = diff * stiffness - scrollVelY * damping;
                scrollVelY += accel * dt;
                currentY += scrollVelY * dt;
                lyricsContainer.style.transform = `translate3d(0, ${currentY.toFixed(2)}px, 0)`;
            } else if (currentY !== targetY) {
                currentY = targetY;
                scrollVelY = 0;
                lyricsContainer.style.transform = `translate3d(0, ${currentY.toFixed(2)}px, 0)`;
            }
        }

        requestAnimationFrame(animationLoop);

        // ══════════════════════════════════════════════════════════════
        // 📱 LIQUID BEZEL EXPANSION DOCK (Apple Action-Button Bezel Expansion)
        // ══════════════════════════════════════════════════════════════
        function initBezelNavigation() {
            const container = document.getElementById('radial-nav-container');
            const stage = document.getElementById('bezel-bulge-stage');
            const trigger = document.getElementById('bezel-trigger-edge');
            const idleNotch = document.getElementById('bezel-idle-notch');
            const pathEl = document.getElementById('bezel-path-bg');
            const labelEl = document.getElementById('bezel-floating-label');
            const buttons = Array.from(document.querySelectorAll('.bezel-nav-item'));

            if (!container || !stage || buttons.length === 0) return;

            // ── Satisfying Tactile Haptic Audio Synthesis (Web Audio API) ──
            let audioCtx = null;
            function getAudioContext() {
                try {
                    if (!audioCtx) {
                        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
                        if (AudioCtxClass) audioCtx = new AudioCtxClass();
                    }
                    if (audioCtx && audioCtx.state === 'suspended') {
                        audioCtx.resume();
                    }
                    return audioCtx;
                } catch(e) {
                    return null;
                }
            }

            function playRotaryTickSound(isSnap = false) {
                try {
                    const ctx = getAudioContext();
                    if (!ctx) return;
                    const now = ctx.currentTime;
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();

                    if (isSnap) {
                        // Resonant satisfying mechanical snap when an item is selected
                        osc.type = 'triangle';
                        osc.frequency.setValueAtTime(360, now);
                        osc.frequency.exponentialRampToValueAtTime(70, now + 0.024);
                        gain.gain.setValueAtTime(0.18, now);
                        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
                        osc.connect(gain);
                        gain.connect(ctx.destination);
                        osc.start(now);
                        osc.stop(now + 0.026);
                    } else {
                        // Ultra-crisp mechanical micro-tick on bezel expansion / hover
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(1400, now);
                        osc.frequency.exponentialRampToValueAtTime(320, now + 0.008);
                        gain.gain.setValueAtTime(0.07, now);
                        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.008);
                        osc.connect(gain);
                        gain.connect(ctx.destination);
                        osc.start(now);
                        osc.stop(now + 0.01);
                    }
                } catch(err) {}
            }

            // ── Mathematical G2 Continuous Curvature S-Fillet SVG Generator ──
            function getBezelPath(w) {
                if (w <= 0.4) {
                    return "M 0,0 L 0,240 Z";
                }
                const H = 240;
                const hf = 40;
                const yTop = hf;
                const yBot = H - hf;
                const cp1y = hf * 0.55;
                const cp2y = hf * 0.45;
                return `M 0,0 C 0,${cp1y.toFixed(2)} ${w.toFixed(2)},${cp2y.toFixed(2)} ${w.toFixed(2)},${yTop} L ${w.toFixed(2)},${yBot} C ${w.toFixed(2)},${(H - cp2y).toFixed(2)} 0,${(H - cp1y).toFixed(2)} 0,${H} L 0,0 Z`;
            }

            // ── Apple Spring Physics Solver for Bezel Bulge ──
            let currentW = 0;
            let velocityW = 0;
            let targetW = 0;
            let isSpringActive = false;
            let lastFrameTime = performance.now();
            let isExpanded = false;
            let collapseTimer = null;

            function updateSpring(now) {
                const dt = Math.min(0.04, (now - lastFrameTime) / 1000);
                lastFrameTime = now;

                // Apple Damped Spring: stiffness 320, damping 26
                const stiffness = 320;
                const damping = 26;
                const force = -stiffness * (currentW - targetW);
                const dampForce = -damping * velocityW;
                const accel = force + dampForce;

                velocityW += accel * dt;
                currentW += velocityW * dt;

                if (pathEl) {
                    pathEl.setAttribute('d', getBezelPath(Math.max(0, currentW)));
                }

                if (Math.abs(currentW - targetW) > 0.08 || Math.abs(velocityW) > 0.5) {
                    requestAnimationFrame(updateSpring);
                } else {
                    currentW = targetW;
                    velocityW = 0;
                    isSpringActive = false;
                    if (pathEl) pathEl.setAttribute('d', getBezelPath(currentW));
                }
            }

            function triggerSpring(target) {
                targetW = target;
                lastFrameTime = performance.now();
                if (!isSpringActive) {
                    isSpringActive = true;
                    requestAnimationFrame(updateSpring);
                }
            }

            function expandBezel() {
                if (collapseTimer) clearTimeout(collapseTimer);
                if (!isExpanded) {
                    isExpanded = true;
                    container.classList.add('is-expanded');
                    container.classList.remove('collapsed');
                    triggerSpring(68);
                    playRotaryTickSound(false);
                }
            }

            function collapseBezel() {
                if (collapseTimer) clearTimeout(collapseTimer);
                collapseTimer = setTimeout(() => {
                    isExpanded = false;
                    container.classList.remove('is-expanded');
                    container.classList.add('collapsed');
                    if (labelEl) labelEl.classList.remove('is-visible');
                    triggerSpring(0);
                }, 140);
            }

            // Proximity & Stage Listeners
            if (stage) {
                stage.addEventListener('mouseenter', expandBezel);
                stage.addEventListener('mouseleave', collapseBezel);
            }
            if (trigger) {
                trigger.addEventListener('mouseenter', expandBezel);
            }
            if (idleNotch) {
                idleNotch.addEventListener('mouseenter', expandBezel);
                idleNotch.addEventListener('click', expandBezel);
            }

            // Dynamic Proximity Detection near Left Edge
            document.addEventListener('mousemove', (e) => {
                if (e.clientX <= 28) {
                    expandBezel();
                } else if (e.clientX > 180 && isExpanded) {
                    collapseBezel();
                }
            }, { passive: true });

            // ── Navigation Action Handler ──
            function navigateToAction(action) {
                if (action === 'home') {
                    if (typeof showHome === 'function') showHome();
                    else if (typeof showScreenExcept === 'function') showScreenExcept('home-screen');
                } else if (action === 'library') {
                    if (typeof showLibrary === 'function') showLibrary();
                    else if (typeof showScreenExcept === 'function') showScreenExcept('library-screen');
                } else if (action === 'history' || action === 'focus') {
                    if (typeof showFocus === 'function') showFocus();
                    else if (typeof showScreenExcept === 'function') showScreenExcept('focus-screen');
                } else if (action === 'queue') {
                    if (typeof window.toggleQueue === 'function') {
                        window.toggleQueue();
                    } else {
                        const qBtn = document.getElementById('floating-queue-btn') || document.getElementById('queue-btn');
                        if (qBtn) qBtn.click();
                    }
                } else if (action === 'settings') {
                    if (typeof showSettings === 'function') showSettings();
                    else if (typeof showScreenExcept === 'function') showScreenExcept('settings-screen');
                }
            }

            // ── Button Interactions & Dynamic Floating Label ──
            buttons.forEach((btn, idx) => {
                btn.addEventListener('mouseenter', () => {
                    const title = btn.getAttribute('data-title') || 'NAV';
                    if (labelEl && stage) {
                        labelEl.textContent = title;
                        // Vertically align label exactly with hovered button center
                        const btnRect = btn.getBoundingClientRect();
                        const stageRect = stage.getBoundingClientRect();
                        const targetTop = (btnRect.top - stageRect.top) + (btnRect.height / 2);
                        labelEl.style.top = `${targetTop}px`;
                        labelEl.classList.add('is-visible');
                    }
                    playRotaryTickSound(false);
                });

                btn.addEventListener('mouseleave', () => {
                    if (labelEl) labelEl.classList.remove('is-visible');
                });

                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const action = btn.dataset.action;
                    buttons.forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    playRotaryTickSound(true);
                    navigateToAction(action);
                });
            });

            // Backward-compatibility alias
            window.rotateRadialToItem = function(idx) {
                if (buttons[idx]) {
                    buttons.forEach(b => b.classList.remove('active'));
                    buttons[idx].classList.add('active');
                }
            };

            // Set initial collapsed state
            if (pathEl) pathEl.setAttribute('d', getBezelPath(0));
        }

        // Initialize Liquid Bezel Navigation Dock
        initBezelNavigation();

        // True Vibrant Color Palette Extractor (Better-Lyrics / Apple Music Accuracy)
        function extractVibrantPalette(ctx, width, height) {
            const imgData = ctx.getImageData(0, 0, width, height).data;
            const buckets = [];
            
            for (let i = 0; i < imgData.length; i += 4) {
                const r = imgData[i];
                const g = imgData[i + 1];
                const b = imgData[i + 2];
                const a = imgData[i + 3];
                if (a < 128) continue;
                
                const max = Math.max(r, g, b);
                const min = Math.min(r, g, b);
                const delta = max - min;
                const sat = max === 0 ? 0 : delta / max;
                const lum = (max + min) / 510;
                
                // Prioritize vibrant saturated and rich contrast tones
                const score = sat * 3.0 + (lum > 0.12 && lum < 0.88 ? 1.2 : 0.1);
                buckets.push({ r, g, b, sat, lum, score });
            }
            
            if (buckets.length === 0) return null;
            
            buckets.sort((a, b) => b.score - a.score);
            
            function dist(c1, c2) {
                const dr = c1.r - c2.r;
                const dg = c1.g - c2.g;
                const db = c1.b - c2.b;
                return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
            }
            
            const palette = [];
            for (const c of buckets) {
                let distinct = true;
                for (const p of palette) {
                    if (dist(c, p) < 32) {
                        distinct = false;
                        break;
                    }
                }
                if (distinct) {
                    palette.push(c);
                    if (palette.length >= 5) break;
                }
            }
            
            // Fill remaining if needed
            while (palette.length < 5) {
                const idx = Math.floor((palette.length / 5) * (buckets.length - 1));
                palette.push(buckets[idx]);
            }
            
            return palette.map(p => [p.r, p.g, p.b]);
        }

        let _lastDynamicColorKey = '';
        let _dynamicColorToken = 0;

        async function updateDynamicColors() {
            try {
                const title = (trackTitleEl?.textContent || '').trim();
                const artist = (trackArtistEl?.textContent || '').trim();
                const rawSrc = coverArt.src || '';
                const effectiveSrc = (rawSrc && !rawSrc.includes('default_cover.jpg') && rawSrc !== window.location.href) 
                    ? rawSrc 
                    : (currentSongMeta?.cover || rawSrc);

                if (!effectiveSrc || effectiveSrc === window.location.href) return;

                const isLocalOrData = effectiveSrc.startsWith('data:') || effectiveSrc.startsWith('blob:') || (effectiveSrc.startsWith('/') && !effectiveSrc.includes('default_cover.jpg'));
                
                // Guaranteed CORS-enabled proxy URL for Kawarp WebGL texture & remote images
                const proxyUrl = isLocalOrData ? effectiveSrc : ('/api/cover?yt_thumb=' + encodeURIComponent(effectiveSrc) + '&q=' + encodeURIComponent(title + ' ' + artist));
                const colorKey = `${proxyUrl}|${coverArt.complete ? 1 : 0}`;
                if (colorKey === _lastDynamicColorKey) return;
                _lastDynamicColorKey = colorKey;
                const myColorToken = ++_dynamicColorToken;

                let usedGradient = false;
                function processImageData(ctx) {
                    if (myColorToken !== _dynamicColorToken) return;
                    const data = ctx.getImageData(0, 0, 32, 32).data;
                    let rSum = 0, gSum = 0, bSum = 0;
                    let whitePixelCount = 0;
                    const totalPixels = data.length / 4;

                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i], g = data[i+1], b = data[i+2];
                        rSum += r; gSum += g; bSum += b;
                        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                        // Check for near-white pixels (high luminance or all channels high)
                        if (lum > 210 || (r > 200 && g > 200 && b > 200)) {
                            whitePixelCount++;
                        }
                    }

                    const avgR = Math.round(rSum / totalPixels);
                    const avgG = Math.round(gSum / totalPixels);
                    const avgB = Math.round(bSum / totalPixels);
                    const avgLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;
                    const whiteRatio = whitePixelCount / totalPixels;

                    // Mobile scrim preserved; desktop enables Apple Music WebGL highlight clamp only on majorly white covers
                    const isMobileView = window.innerWidth <= 768;
                    const isMajorlyWhite = isMobileView && (whiteRatio >= 0.28 || avgLum >= 0.60);
                    const playerScreenEl = document.getElementById('player-screen');
                    if (playerScreenEl) {
                        playerScreenEl.classList.toggle('white-poster-scrim', isMajorlyWhite);
                    }
                    document.body.classList.toggle('white-poster-scrim', isMajorlyWhite);

                    const isWhiteCover = !isMobileView && (whiteRatio >= 0.42 || avgLum >= 0.64);
                    if (window.AxioShaderEngine?.setHighlightClamp) {
                        const highlightLum = window.AxioArtworkBrightness
                            ? window.AxioArtworkBrightness.measureHighlightLuminance(data)
                            : Math.min(1, avgLum + 0.18);
                        const ratioScore = Math.max(0, Math.min(1, (whiteRatio - 0.38) / 0.35));
                        const lumScore = Math.max(0, Math.min(1, (avgLum - 0.60) / 0.25));
                        const clampAmt = isWhiteCover ? Math.max(0.45, Math.min(1, Math.max(ratioScore, lumScore))) : 0;
                        window.AxioShaderEngine.setHighlightClamp(clampAmt, highlightLum);
                    }

                    if (!isMobileView && (whiteRatio >= 0.72 || avgLum >= 0.80) && window.AxioShaderEngine?.loadGradient) {
                        usedGradient = true;
                        const rawPalette = extractVibrantPalette(ctx, 32, 32) || [];
                        const richHex = rawPalette
                            .map(([r, g, b]) => {
                                const max = Math.max(r, g, b), min = Math.min(r, g, b);
                                const sat = max === 0 ? 0 : (max - min) / max;
                                return { r, g, b, sat };
                            })
                            .filter(c => c.sat >= 0.18)
                            .slice(0, 4)
                            .map(({ r, g, b }) => {
                                const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                                const scale = lum > 0.42 ? (0.42 / lum) : 1;
                                return `rgb(${Math.round(r * scale)}, ${Math.round(g * scale)}, ${Math.round(b * scale)})`;
                            });
                        const stops = richHex.length >= 2
                            ? richHex
                            : ['#23293a', '#353e56', '#181c29', '#2b3246'];
                        window.AxioShaderEngine.loadGradient(stops, 135);
                    }

                    sideNavEl?.style.setProperty('--chameleon-glow', `rgba(${avgR},${avgG},${avgB},0.12)`);

                    // Bind radial navigation wheel colors to poster colors
                    const radialContainer = document.getElementById('radial-nav-container');
                    if (radialContainer) {
                        radialContainer.style.setProperty('--radial-color', `rgb(${avgR},${avgG},${avgB})`);
                        radialContainer.style.setProperty('--radial-glow', `rgba(${avgR},${avgG},${avgB},0.85)`);
                        radialContainer.style.setProperty('--radial-color-rgb', `${avgR},${avgG},${avgB}`);
                    }
                    const stop1 = document.getElementById('radial-grad-stop-1');
                    const stop2 = document.getElementById('radial-grad-stop-2');
                    if (stop1) stop1.setAttribute('stop-color', `rgb(${avgR},${avgG},${avgB})`);
                    if (stop2) stop2.setAttribute('stop-color', `rgb(${avgR},${avgG},${avgB})`);
                }

                // Try direct canvas read first if not default cover placeholder
                let directSuccess = false;
                if (coverArt.complete && coverArt.naturalWidth > 0 && !coverArt.src.includes('default_cover.jpg')) {
                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = 32; canvas.height = 32;
                        const ctx = canvas.getContext('2d', { willReadFrequently: true });
                        ctx.drawImage(coverArt, 0, 0, 32, 32);
                        processImageData(ctx);
                        directSuccess = true;
                    } catch(e) {
                        directSuccess = false;
                    }
                }

                if (!usedGradient && window.AxioShaderEngine) {
                    window.AxioShaderEngine.loadImage(proxyUrl);
                }

                if (!directSuccess) {
                    const img = new Image();
                    img.crossOrigin = 'anonymous';
                    img.onload = () => {
                        if (myColorToken !== _dynamicColorToken) return;
                        try {
                            const canvas = document.createElement('canvas');
                            canvas.width = 32; canvas.height = 32;
                            const ctx = canvas.getContext('2d', { willReadFrequently: true });
                            ctx.drawImage(img, 0, 0, 32, 32);
                            processImageData(ctx);
                        } catch(e) {}
                    };
                    img.src = proxyUrl;
                }
            } catch(e) {}
        }
        
        coverArt.addEventListener('load', updateDynamicColors);

        // --- 🧬 SMART HYBRID TASTE ENGINE ---
        function getTasteSeeds() {
            try {
                const historyList = (typeof getHistoryList === 'function' ? getHistoryList() : []);
                const likedSongs = (typeof getLikedSongs === 'function' ? getLikedSongs() : []);
                const scores = new Map();

                // 1. Frequency & recency in history
                historyList.forEach((item, idx) => {
                    const vid = item.videoId || item.id;
                    if (!vid) return;
                    const recencyBonus = Math.max(0, (20 - idx) * 0.1);
                    const current = scores.get(vid) || { score: 0, item };
                    current.score += 1.5 + recencyBonus;
                    scores.set(vid, current);
                });

                // 2. Liked songs high priority
                likedSongs.forEach(item => {
                    const vid = item.video_id || item.videoId || item.id;
                    if (!vid) return;
                    const current = scores.get(vid) || { score: 0, item };
                    current.score += 3.0;
                    scores.set(vid, current);
                });

                const sorted = Array.from(scores.entries()).sort((a, b) => b[1].score - a[1].score);
                return sorted.slice(0, 4).map(entry => entry[0]);
            } catch(e) {
                console.warn('getTasteSeeds error:', e);
                return [];
            }
        }
        function getTastePreferences() {
            try {
                const raw = JSON.parse(localStorage.getItem('axio_taste_prefs') || 'null');
                if (raw && typeof raw === 'object') {
                    return {
                        artists: Array.isArray(raw.artists) ? raw.artists.filter(Boolean).slice(0, 8) : [],
                        genres: Array.isArray(raw.genres) ? raw.genres.filter(Boolean).slice(0, 6) : []
                    };
                }
            } catch(e) {}
            return { artists: [], genres: [] };
        }
        window.getTastePreferences = getTastePreferences;

        window.getTasteSeeds = getTasteSeeds;

        window.refreshQuickPicks = async function(event) {
            if (event) event.stopPropagation();
            const btn = document.getElementById('qp-refresh-btn');
            if (btn) {
                btn.style.transform = 'rotate(360deg)';
                btn.style.transition = 'transform 0.6s ease';
                setTimeout(() => { if (btn) { btn.style.transform = ''; btn.style.transition = ''; } }, 600);
            }
            const container = document.getElementById('home-quick-picks-container');
            if (!container) return;
            try {
                const seeds = getTasteSeeds();
                const tastePrefs = getTastePreferences();
                const historyList = (typeof getHistoryList === 'function' ? getHistoryList() : []);
                const historyVids = historyList.map(h => h.videoId || h.id).filter(Boolean).slice(0, 40);
                let url = `/api/quick_picks?refresh=true`;
                if (seeds.length > 0) url += `&seeds=${encodeURIComponent(seeds.join(','))}`;
                if (historyVids.length > 0) url += `&history=${encodeURIComponent(historyVids.join(','))}`;
                if (tastePrefs.artists.length > 0) url += `&taste_artists=${encodeURIComponent(tastePrefs.artists.join(','))}`;
                if (tastePrefs.genres.length > 0) url += `&taste_genres=${encodeURIComponent(tastePrefs.genres.join(','))}`;
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    if (data.status === 'success' && data.section && data.section.contents && data.section.contents.length > 0) {
                        populateCoverFlow('home-quick-picks-container', data.section.contents);
                        if (typeof showToast === 'function') showToast('Refreshed Smart Quick Picks');
                    }
                }
            } catch(e) {
                console.error('refreshQuickPicks error:', e);
            }
        };

        // --- AUTO-TRENDING & PERSONALIZATION ---
        async function loadTrendingFeeds(forceRefresh = false) {
            try {
                // Populate Jump Back In, Your Taste Mix, Because rows
                refreshHomePersonalization();
                populateHomeTopArtists();

                // Load Dynamic Sections Asynchronously
                const dynamicContainer = document.getElementById('dynamic-sections');
                if (!dynamicContainer) return;
                dynamicContainer.innerHTML = '<div class="empty-state loading-state-wrapper" style="padding:40px;">' + TERMINAL_LOADER_HTML + '</div>';
                
                // Smart Hybrid Seeds: extract user's top played/liked songs + onboarding taste for personalized Quick Picks
                const seeds = getTasteSeeds();
                const tastePrefs = getTastePreferences();
                const historyList = (typeof getHistoryList === 'function' ? getHistoryList() : []);
                const historyVids = historyList.map(h => h.videoId || h.id).filter(Boolean).slice(0, 40);
                const params = [];
                if (seeds.length > 0) params.push(`seeds=${encodeURIComponent(seeds.join(','))}`);
                if (historyVids.length > 0) params.push(`history=${encodeURIComponent(historyVids.join(','))}`);
                if (tastePrefs.artists.length > 0) params.push(`taste_artists=${encodeURIComponent(tastePrefs.artists.join(','))}`);
                if (tastePrefs.genres.length > 0) params.push(`taste_genres=${encodeURIComponent(tastePrefs.genres.join(','))}`);
                if (forceRefresh) params.push('refresh=true');
                const homeUrl = params.length > 0 ? `/api/home?${params.join('&')}` : '/api/home';
                const res = await fetch(homeUrl);
                const data = await res.json();
                
                if (data.status === 'success' && data.feed && data.feed.length > 0) {
                    dynamicContainer.innerHTML = '';
                    const quickSec = document.getElementById('home-quick-picks-section');
                    const quickCont = document.getElementById('home-quick-picks-container');
                    const quickTitle = document.getElementById('home-quick-picks-title');
                    let quickPicksHandled = false;

                    data.feed.forEach((section, idx) => {
                        if (!section.contents || section.contents.length === 0) return;

                        // Check if this is Quick Picks (must be placed first at top of Home screen with Cover Flow)
                        const isQuickPicks = section.title && section.title.toLowerCase().includes('quick pick');
                        if (isQuickPicks && !quickPicksHandled && quickSec && quickCont) {
                            if (quickTitle) quickTitle.textContent = section.title.replace(/⚡\s*/g, '').trim() || 'Quick Picks';
                            populateCoverFlow('home-quick-picks-container', section.contents);
                            quickSec.style.display = 'block';
                            quickPicksHandled = true;
                            return; // Do not duplicate in lower dynamic sections
                        }
                        
                        const sectionId = 'home-sec-' + idx;
                        // Use grid for song lists, vinyl scroll rows for playlists/albums
                        const isGrid = section.contents.some(item => item.type === 'song');
                        const layoutClass = isGrid ? 'dense-grid-container' : 'vinyl-scroll-container';
                        
                        const html = `
                            <div class="home-section">
                                <h2 class="section-title">${section.title}</h2>
                                <div class="${layoutClass}" id="${sectionId}"></div>
                            </div>
                        `;
                        dynamicContainer.insertAdjacentHTML('beforeend', html);
                        
                        if (isGrid) {
                            populateDenseGrid(sectionId, section.contents);
                        } else {
                            populateVinylContainer(sectionId, section.contents);
                        }
                    });
                } else {
                    // If no feed data, try loading generic trending songs instead
                    dynamicContainer.innerHTML = '';
                    const trendingQueries = [
                        'Top Bollywood hits 2024', 
                        'Best English songs 2024',
                        'Viral hits trending now'
                    ];
                    for (const q of trendingQueries) {
                        try {
                            const tRes = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
                            if (tRes.ok) {
                                const tData = await tRes.json();
                                if (tData && tData.id) {
                                    const sectionId = 'trend-' + Math.random().toString(36).slice(2);
                                    dynamicContainer.insertAdjacentHTML('beforeend', `
                                        <div class="home-section">
                                            <h2 class="section-title">${q}</h2>
                                            <div class="dense-grid-container" id="${sectionId}"></div>
                                        </div>`);
                                    populateDenseGrid(sectionId, [{ title: tData.title, artist: tData.uploader, cover: tData.thumbnail, query: q }]);
                                }
                            }
                        } catch(e2) { /* ignore */ }
                    }
                    if (!dynamicContainer.innerHTML.trim()) {
                        dynamicContainer.innerHTML = '<div class="empty-state" style="opacity:0.5; font-size:0.9rem;">Sync your YouTube Music account in ⚙️ Settings to see personalized recommendations.</div>';
                    }
                }
            } catch(e) {
                console.error("Failed to load home feeds", e);
                const dyn = document.getElementById('dynamic-sections');
                if (dyn) {
                    dyn.innerHTML = '<div class="empty-state">Network error fetching feeds. Ensure backend is running.</div>';
                }
            }
        }
        window.loadTrendingFeeds = loadTrendingFeeds;

        // ══════════════════════════════════════════════════════════════════════════
        // 🎵 3D COVER FLOW ENGINE (Quick Picks)
        // Infinite Loop + Extra 3D Pop-Out + Clean White Glass Theme
        // ══════════════════════════════════════════════════════════════════════════

        // ══════════════════════════════════════════════════════════════════════════
        // 🎵 3D COVER FLOW ENGINE (Quick Picks)
        // ══════════════════════════════════════════════════════════════════════════
        // ⚡ HYPER-OPTIMIZED 60FPS/120FPS HARDWARE-ACCELERATED COVER FLOW ENGINE
        // Zero Layout Thrashing + 3-Buffer Loop + Instant 1:1 Gesture Response
        // ══════════════════════════════════════════════════════════════════════════

        let _cfCards = null;
        let _cfCardMids = null;
        let _cfContainerWidth = 0;
        let _cfActiveCenterIdx = -1;
        let _cfLastScrollLeft = -99999;

        function refreshCoverFlowCache(container) {
            if (!container) return;
            _cfCards = Array.from(container.querySelectorAll('.cover-flow-card'));
            if (!_cfCards.length) return;
            _cfContainerWidth = container.clientWidth || 800;
            _cfCardMids = new Float32Array(_cfCards.length);
            for (let i = 0; i < _cfCards.length; i++) {
                _cfCardMids[i] = _cfCards[i].offsetLeft + _cfCards[i].offsetWidth / 2;
            }
        }

        function updateCoverFlow(container) {
            if (!container) return;
            const sl = container.scrollLeft;
            if (Math.abs(sl - _cfLastScrollLeft) < 0.4) return;
            _cfLastScrollLeft = sl;

            if (!_cfCards || !_cfCardMids || _cfCards.length !== _cfCardMids.length) {
                refreshCoverFlowCache(container);
            }
            const cards = _cfCards;
            const mids = _cfCardMids;
            if (!cards || !cards.length) return;

            const c = sl + _cfContainerWidth / 2;
            const divisor = 145;
            const cullRadius = _cfContainerWidth / 2 + 180;

            let closestIdx = -1;
            let closestDist = Infinity;

            for (let i = 0; i < cards.length; i++) {
                const mid = mids[i];
                const deltaX = mid - c;
                const absDeltaX = Math.abs(deltaX);

                const card = cards[i];

                // Viewport Culling: Skip expensive 3D calculation for off-screen cards
                if (absDeltaX > cullRadius) {
                    if (!card._isCulled) {
                        card._isCulled = true;
                        card.style.transform = deltaX < 0 ? 'rotateY(42deg) scale(0.9) translateZ(0)' : 'rotateY(-42deg) scale(0.9) translateZ(0)';
                        card.style.zIndex = '1';
                    }
                    continue;
                }

                card._isCulled = false;
                const d = deltaX / divisor;
                const a = Math.max(-1, Math.min(1, d)); // clamped [-1, 1]
                const absA = Math.abs(a);

                const scale = 1.04 - absA * 0.14;
                const rotateY = -a * 42;

                card.style.transform = `rotateY(${rotateY.toFixed(1)}deg) scale(${scale.toFixed(3)}) translateZ(0)`;
                card.style.zIndex = Math.max(1, 100 - Math.round(absDeltaX / 16));

                if (absDeltaX < closestDist) {
                    closestDist = absDeltaX;
                    closestIdx = i;
                }
            }

            // Only update is-center class on the single active card (Zero class-toggle churn)
            if (closestIdx !== _cfActiveCenterIdx) {
                if (_cfActiveCenterIdx >= 0 && cards[_cfActiveCenterIdx]) {
                    cards[_cfActiveCenterIdx].classList.remove('is-center');
                }
                if (closestIdx >= 0 && cards[closestIdx] && closestDist < divisor * 0.72) {
                    cards[closestIdx].classList.add('is-center');
                    _cfActiveCenterIdx = closestIdx;
                } else {
                    _cfActiveCenterIdx = -1;
                }
            }
        }

        function smoothScrollTo(container, targetLeft, duration = 280) {
            if (!container) return;
            if (container._scrollAnim) cancelAnimationFrame(container._scrollAnim);
            const startLeft = container.scrollLeft;
            const distance = targetLeft - startLeft;
            if (Math.abs(distance) < 1) {
                container.scrollLeft = targetLeft;
                return;
            }
            const startTime = performance.now();
            const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

            function step(now) {
                const elapsed = now - startTime;
                const progress = Math.min(1, elapsed / duration);
                container.scrollLeft = startLeft + distance * easeOutCubic(progress);
                if (progress < 1) {
                    container._scrollAnim = requestAnimationFrame(step);
                } else {
                    container._scrollAnim = null;
                }
            }
            container._scrollAnim = requestAnimationFrame(step);
        }

        function centerCoverFlowCard(container, card, smooth = true) {
            if (!container || !card) return;
            const targetLeft = (card.offsetLeft + card.offsetWidth / 2) - (container.clientWidth / 2);
            if (smooth) {
                smoothScrollTo(container, Math.max(0, targetLeft), 280);
            } else {
                container.scrollLeft = Math.max(0, targetLeft);
            }
        }

        window.scrollQuickPicks = function(direction) {
            const container = document.getElementById('home-quick-picks-container');
            if (!container) return;
            const cards = _cfCards || Array.from(container.querySelectorAll('.cover-flow-card'));
            if (!cards || cards.length === 0) return;

            const c = container.scrollLeft + container.clientWidth / 2;
            let closestIdx = 0;
            let minDiff = Infinity;
            for (let idx = 0; idx < cards.length; idx++) {
                const mid = (_cfCardMids && _cfCardMids[idx]) || (cards[idx].offsetLeft + cards[idx].offsetWidth / 2);
                const diff = Math.abs(mid - c);
                if (diff < minDiff) {
                    minDiff = diff;
                    closestIdx = idx;
                }
            }

            const targetIdx = closestIdx + direction;
            if (targetIdx >= 0 && targetIdx < cards.length) {
                centerCoverFlowCard(container, cards[targetIdx], true);
            }
        };

        function populateCoverFlow(containerId, entries) {
            const container = document.getElementById(containerId);
            if (!container) return;
            _cfCards = null;
            _cfCardMids = null;
            _cfActiveCenterIdx = -1;
            _cfLastScrollLeft = -99999;
            container.innerHTML = '';
            container.className = 'cover-flow-container flow';

            // Filter history: keep already-heard history songs minimal (max 2) in Quick Picks
            const historyList = (typeof getHistoryList === 'function' ? getHistoryList() : []);
            const historySet = new Set(historyList.map(h => (h.videoId || h.id || '').trim()).filter(Boolean));
            const historyTitles = new Set(historyList.map(h => (h.title || '').trim().toLowerCase()).filter(Boolean));

            let historyCount = 0;
            const MAX_HISTORY = 2;
            const filteredEntries = [];
            const deferredHistory = [];

            (entries || []).forEach(item => {
                if (!item || typeof item !== 'object') return;
                const titleStr = (item.title || item.name || '').trim();
                if (!titleStr || titleStr.toLowerCase() === 'unknown title' || titleStr.toLowerCase() === 'axiotune') return; // Discard ghost cards with empty/invalid titles!
                const vid = (item.videoId || item.id || '').trim();
                const cover = (item.cover || item.thumbnail || item.thumb || '').trim();
                if (!vid && !cover && !item.browseId && !item.playlistId) return; // Discard invalid ghost items!

                const titleNorm = titleStr.toLowerCase();
                const isHistory = (vid && historySet.has(vid)) || (titleNorm && historyTitles.has(titleNorm));
                if (isHistory) {
                    if (historyCount < MAX_HISTORY) {
                        historyCount++;
                        filteredEntries.push(item);
                    } else {
                        deferredHistory.push(item);
                    }
                } else {
                    filteredEntries.push(item);
                }
            });

            // Backfill if list is too small
            while (filteredEntries.length < 12 && deferredHistory.length > 0) {
                filteredEntries.push(deferredHistory.shift());
            }

            if (filteredEntries.length === 0) return;

            // Expanded Quick Picks capacity for rich horizontal exploration (up to 48 unique tracks)
            const maxBase = Math.min(48, filteredEntries.length);
            let baseList = filteredEntries.slice(0, maxBase);
            while (baseList.length < 12 && filteredEntries.length > 0) {
                baseList = baseList.concat(filteredEntries);
            }
            baseList = baseList.slice(0, 48);

            // 3 Buffer Sets: [Set 0 (left), Set 1 (active center), Set 2 (right)] — 70% fewer DOM elements!
            const loopList = [...baseList, ...baseList, ...baseList];
            const baseCount = baseList.length;

            function renderCard(item, overallIdx) {
                const title = item.title || item.name || 'Unknown Title';
                const subtitle = item.artist || item.uploader || 'Unknown Artist';
                const videoId = item.videoId || item.id;
                let rawThumb = item.cover || item.thumbnail || item.thumb || '';
                if (!rawThumb && videoId) {
                    rawThumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                }
                const thumb = getCoverUrl(`${title} ${subtitle}`, rawThumb, videoId);
                const query = `${title} ${subtitle}`;
                const fallbackThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : 'default_cover.jpg';
                const escapedQuery = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const isTrackCard = !(item.playlistId || item.type === 'playlist' || item.browseId || item.type === 'album' || item.type === 'artist');

                const card = document.createElement('div');
                card.className = 'cover-flow-card t';
                card.dataset.index = overallIdx;
                card.dataset.videoId = videoId || '';
                card.setAttribute('data-query', query);
                card.innerHTML = `
                    <div class="cf-art-frame">
                        <img src="${thumb}" alt="" class="cf-cover-img" decoding="async" onerror="if(this.src!=='${fallbackThumb}'){this.src='${fallbackThumb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                        ${isTrackCard ? `<button type="button" class="cf-more-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${escapedQuery}')" title="More options" aria-label="More options">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                        </button>` : ''}
                    </div>
                    <div class="cf-meta-panel">
                        <b title="${escapeHtml(title)}">${escapeHtml(title)}</b>
                        <i title="${escapeHtml(subtitle)}">${escapeHtml(subtitle)}</i>
                    </div>
                `;

                card.onclick = (ev) => {
                    if (container._justDragged) return;
                    if (ev.target && ev.target.closest && ev.target.closest('.cf-more-btn')) return;
                    centerCoverFlowCard(container, card, true);
                    if (item.playlistId || item.type === 'playlist') {
                        showRemotePlaylistPage(item.playlistId);
                    } else if (item.browseId || item.type === 'album') {
                        showAlbumPage(item.browseId);
                    } else if (item.type === 'artist') {
                        showArtistPage(item.browseId || item.name || item.title);
                    } else if (videoId) {
                        window.playSong(videoId, { title, artist: subtitle, cover: thumb, videoId }, card);
                    } else {
                        songSearchInput.value = query; searchBtn.click();
                    }
                };

                return card;
            }

            loopList.forEach((item, idx) => {
                container.appendChild(renderCard(item, idx));
            });

            // Initialize scroll physics & silent infinite wrapping
            let ticking = false;
            let setWidth = 0;
            let isNormalizing = false;
            let scrollEndTimer = null;

            const checkSilentWrap = () => {
                if (isNormalizing || !setWidth || container._scrollAnim) return;
                const sl = container.scrollLeft;
                if (sl >= 1.85 * setWidth) {
                    isNormalizing = true;
                    container.scrollLeft -= setWidth;
                    _cfLastScrollLeft = container.scrollLeft;
                    isNormalizing = false;
                } else if (sl <= 0.15 * setWidth) {
                    isNormalizing = true;
                    container.scrollLeft += setWidth;
                    _cfLastScrollLeft = container.scrollLeft;
                    isNormalizing = false;
                }
            };

            container.addEventListener('scroll', () => {
                if (!container.classList.contains('is-scrolling')) {
                    container.classList.add('is-scrolling');
                }
                clearTimeout(scrollEndTimer);
                scrollEndTimer = setTimeout(() => {
                    container.classList.remove('is-scrolling');
                }, 120);

                if (!ticking) {
                    requestAnimationFrame(() => {
                        updateCoverFlow(container);
                        checkSilentWrap();
                        ticking = false;
                    });
                    ticking = true;
                }
            }, { passive: true });

            // Mouse click-and-drag for desktop users with rAF batching
            let isDown = false;
            let startX = 0;
            let startScroll = 0;
            let hasMoved = false;
            let dragRaf = null;

            container.addEventListener('mousedown', (e) => {
                if (e.button !== 0 || e.target.closest('.cf-more-btn')) return;
                isDown = true;
                hasMoved = false;
                container._justDragged = false;
                startX = e.pageX - container.offsetLeft;
                startScroll = container.scrollLeft;
            });

            window.addEventListener('mousemove', (e) => {
                if (!isDown) return;
                const x = e.pageX - container.offsetLeft;
                const walk = (x - startX);
                if (Math.abs(walk) > 8) {
                    if (!hasMoved) {
                        hasMoved = true;
                        container._justDragged = true;
                        container.classList.add('is-dragging');
                    }
                }
                if (!hasMoved) return;
                if (!dragRaf) {
                    dragRaf = requestAnimationFrame(() => {
                        container.scrollLeft = startScroll - walk;
                        dragRaf = null;
                    });
                }
            }, { passive: true });

            window.addEventListener('mouseup', () => {
                if (!isDown) return;
                isDown = false;
                if (dragRaf) {
                    cancelAnimationFrame(dragRaf);
                    dragRaf = null;
                }
                container.classList.remove('is-dragging');
                if (hasMoved) {
                    setTimeout(() => { container._justDragged = false; }, 80);
                }
            });

            // Wheel / trackpad gesture listener
            container.addEventListener('wheel', (e) => {
                if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                    e.stopPropagation();
                }
            }, { passive: true });

            // Initial positioning at the middle set (Set 1)
            requestAnimationFrame(() => {
                refreshCoverFlowCache(container);
                const cards = _cfCards;
                if (cards && cards.length > baseCount && cards[1]) {
                    setWidth = (cards[baseCount].offsetLeft - cards[0].offsetLeft) || (cards.length * 146 / 3);
                    const centerCard = cards[baseCount];
                    centerCoverFlowCard(container, centerCard, false);
                }
                updateCoverFlow(container);
            });

            if (!container._hasCfResizeHook) {
                container._hasCfResizeHook = true;
                window.addEventListener('resize', () => {
                    const el = document.getElementById(containerId);
                    if (!el || !el.isConnected) return;
                    _cfLastScrollLeft = -99999;
                    refreshCoverFlowCache(el);
                    updateCoverFlow(el);
                }, { passive: true });
            }
        }

        function populateDenseGrid(containerId, entries) {
            const container = document.getElementById(containerId);
            if (!container) return;
            const list = Array.isArray(entries) ? entries.slice(0, 24) : [];
            container.innerHTML = '';
            container.className = list.length > 0 && list.length <= 8
                ? 'dense-grid-container dense-sparse'
                : 'dense-grid-container';

            const frag = document.createDocumentFragment();
            list.forEach((item, idx) => {
                const title = item.title || item.name || 'Unknown Title';
                const subtitle = item.artist || item.uploader || 'Unknown Artist';
                const videoId = item.videoId || item.id;
                let rawThumb = item.cover || item.thumbnail || item.thumb || '';
                if (!rawThumb && videoId) {
                    rawThumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
                }
                const thumb = getCoverUrl(`${title} ${subtitle}`, rawThumb, videoId);
                const query = `${title} ${subtitle}`;
                const fallbackThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : 'default_cover.jpg';
                const escapedQuery = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');

                const card = document.createElement('div');
                card.className = 'dense-card';
                card.style.animationDelay = `${Math.min(idx, 12) * 0.025}s`;
                card.setAttribute('data-query', query);
                card.innerHTML = `
                    <img src="default_cover.jpg" data-src="${escapeHtml(thumb)}" alt="" class="dense-card-cover" decoding="async" onerror="if(this.src!=='${fallbackThumb}'){this.src='${fallbackThumb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                    <div class="dense-card-info">
                        <div class="dense-card-title">${escapeHtml(title)}</div>
                        <div class="dense-card-artist">${escapeHtml(subtitle)}</div>
                    </div>
                    <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${escapedQuery}')">
                        <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                    </button>
                `;
                card.onclick = () => {
                    if (item.playlistId || item.type === 'playlist') {
                        showRemotePlaylistPage(item.playlistId);
                    } else if (item.browseId || item.type === 'album') {
                        showAlbumPage(item.browseId);
                    } else if (item.type === 'artist') {
                        showArtistPage(item.browseId || item.name || item.title);
                    } else if (videoId) {
                        const songJson = JSON.stringify({title: title, artist: subtitle, cover: thumb, videoId: videoId}).replace(/"/g, '&quot;');
                        window.playSong(videoId, songJson, card);
                    } else {
                        songSearchInput.value = query; searchBtn.click();
                    }
                };
                frag.appendChild(card);
            });
            container.appendChild(frag);
            setupLazyCovers(container);
        }

        // 🎨 ART GRID — Pure album art squares for "Jump Back In"
        function populateArtGrid(containerId, entries) {
            const container = document.getElementById(containerId);
            if (!container) return;
            container.innerHTML = '';
            container.className = 'jump-back-wrapper';

            const chunkSize = 18;
            const numPages = Math.ceil(entries.length / chunkSize);
            
            for (let i = 0; i < entries.length; i += chunkSize) {
                const chunk = entries.slice(i, i + chunkSize);
                const slide = document.createElement('div');
                slide.className = 'jump-back-slide art-grid-container';

                chunk.forEach((item, idx) => {
                    const title = item.title || item.name || 'Unknown';
                    const subtitle = item.artist || item.uploader || '';
                    const videoId = item.videoId || item.id;
                    let rawThumb = item.cover || item.thumbnail || item.thumb || '';
                    if (!rawThumb && videoId) rawThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
                    const thumb = getCoverUrl(`${title} ${subtitle}`, rawThumb, videoId);
                    const fallbackThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : 'default_cover.jpg';
                    const safeTitle = title.replace(/</g,'&lt;').replace(/>/g,'&gt;');
                    const safeArtist = subtitle.replace(/</g,'&lt;').replace(/>/g,'&gt;');
    
                    const card = document.createElement('div');
                    card.className = 'art-grid-card';
                    card.style.animationDelay = `${idx * 0.035}s`;
                    card.innerHTML = `
                        <img src="${thumb}" alt="${safeTitle}" loading="lazy" decoding="async"
                             onerror="if(this.src!=='${fallbackThumb}'){this.src='${fallbackThumb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                        <div class="art-grid-overlay">
                            <div class="art-grid-play-btn">
                                <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            </div>
                            <div class="art-grid-title">${safeTitle}</div>
                            <div class="art-grid-artist">${safeArtist}</div>
                        </div>
                    `;
                    card.onclick = () => {
                        if (videoId) {
                            const songJson = JSON.stringify({title, artist: subtitle, cover: thumb, videoId}).replace(/"/g, '&quot;');
                            window.playSong(videoId, songJson, card);
                        } else {
                            songSearchInput.value = `${title} ${subtitle}`; searchBtn.click();
                        }
                    };
                    slide.appendChild(card);
                });
                container.appendChild(slide);
            }
            
            // Add dots indicator
            if (numPages > 1) {
                let dotsContainer = document.getElementById(containerId + '-dots');
                if (!dotsContainer) {
                    dotsContainer = document.createElement('div');
                    dotsContainer.id = containerId + '-dots';
                    dotsContainer.className = 'carousel-dots';
                    container.parentNode.insertBefore(dotsContainer, container.nextSibling);
                }
                dotsContainer.innerHTML = '';
                for (let i = 0; i < numPages; i++) {
                    const dot = document.createElement('div');
                    dot.className = 'carousel-dot' + (i === 0 ? ' active' : '');
                    dot.onclick = () => {
                        const slides = container.querySelectorAll('.jump-back-slide');
                        if (slides[i]) slides[i].scrollIntoView({behavior: 'smooth', block: 'nearest', inline: 'start'});
                    };
                    dotsContainer.appendChild(dot);
                }
                
                // Update dots on scroll
                const dotsList = Array.from(dotsContainer.children);
                let scrollTimeout;
                container.addEventListener('scroll', () => {
                    if(scrollTimeout) return;
                    scrollTimeout = requestAnimationFrame(() => {
                        scrollTimeout = null;
                    const scrollLeft = container.scrollLeft;
                    const slideWidth = container.clientWidth;
                    const activeIndex = Math.round(scrollLeft / slideWidth);
                    const dots = Array.from(dotsContainer.children);
                    dotsList.forEach((d, i) => d.classList.toggle('active', i === activeIndex));
                    });
                }, {passive: true});
            }
        }

        // 🎬 CINEMATIC CARDS — Spotify/Apple Music Style Square Cards for "AI Mix"
        function populateCinematicCards(containerId, entries) {
            const container = document.getElementById(containerId);
            if (!container) return;
            container.innerHTML = '';
            container.className = 'cinematic-scroll-container';

            entries.forEach((item, idx) => {
                const title = item.title || item.name || 'Unknown';
                const subtitle = item.artist || item.uploader || 'Artist';
                const videoId = item.videoId || item.id;
                let rawThumb = item.cover || item.thumbnail || item.thumb || '';
                if (!rawThumb && videoId) rawThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
                const thumb = getCoverUrl(`${title} ${subtitle}`, rawThumb, videoId);
                const fallbackThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : 'default_cover.jpg';
                const effectiveThumb = thumb || fallbackThumb;
                const safeTitle = title.replace(/</g,'&lt;').replace(/>/g,'&gt;');
                const safeArtist = subtitle.replace(/</g,'&lt;').replace(/>/g,'&gt;');
                const loadingAttr = idx < 8 ? 'eager' : 'lazy';

                const card = document.createElement('div');
                card.className = 'cinematic-card';
                card.style.animationDelay = `${idx * 0.04}s`;
                card.innerHTML = `
                    <div class="cinematic-poster-wrap">
                        <img src="${effectiveThumb}" class="cinematic-card-img" alt="${safeTitle}" loading="${loadingAttr}" decoding="async"
                             onerror="if(this.src!=='${fallbackThumb}'){this.src='${fallbackThumb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                        <div class="cinematic-card-play">
                            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                        </div>
                    </div>
                    <div class="cinematic-card-meta">
                        <div class="cinematic-card-artist">${safeArtist}</div>
                        <div class="cinematic-card-title-row">
                            <div class="cinematic-card-title">${safeTitle}</div>
                            <button class="cinematic-card-more" title="Options" onclick="event.stopPropagation(); openSongContextMenu(event, '${`${title} ${subtitle}`.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}');">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                            </button>
                        </div>
                    </div>
                `;
                card.onclick = () => {
                    if (videoId) {
                        window.playSong(videoId, {title, artist: subtitle, cover: effectiveThumb, videoId}, card);
                    } else {
                        songSearchInput.value = `${title} ${subtitle}`; searchBtn.click();
                    }
                };
                container.appendChild(card);
            });
        }



        async function populateHomeTopArtists() {
            const container = document.getElementById('home-top-artists-container');
            const section = document.getElementById('home-top-artists-section');
            if (!container || !section) return;

            const artistMap = {};

            // 1. Explicitly Followed Artists (Highest Priority)
            const followed = JSON.parse(localStorage.getItem('followedArtists') || '[]');
            followed.forEach(fa => {
                if (fa && fa.name) {
                    artistMap[fa.name] = { 
                        name: fa.name, 
                        cover: fa.thumb || fa.cover || '', 
                        count: 1000, 
                        browseId: fa.browseId,
                        isFollowed: true 
                    };
                }
            });

            // 2. Artists from Liked Songs, Downloads, and Listening History
            const liked = typeof getLikedSongs === 'function' ? getLikedSongs() : [];
            const downloads = typeof getDownloadedSongs === 'function' ? await getDownloadedSongs() : [];
            const history = JSON.parse(localStorage.getItem('music_history_full') || '[]');
            const allSongs = [...liked, ...downloads, ...history];

            allSongs.forEach(song => {
                const artistName = (song.artist || song.uploader || '').trim();
                if (artistName && artistName !== 'Unknown' && artistName !== 'Artist' && !artistName.includes('Topic')) {
                    if (!artistMap[artistName]) {
                        artistMap[artistName] = { 
                            name: artistName, 
                            cover: song.cover || song.thumbnail || '', 
                            count: 1, 
                            browseId: song.browseId || null,
                            isFollowed: false 
                        };
                    } else {
                        artistMap[artistName].count++;
                        if (!artistMap[artistName].cover && (song.cover || song.thumbnail)) {
                            artistMap[artistName].cover = song.cover || song.thumbnail;
                        }
                    }
                }
            });

            // 3. Curated Popular Fallback Artists if user hasn't followed or played many artists yet
            const curatedArtists = [
                { name: 'Arijit Singh', cover: 'https://lh3.googleusercontent.com/W_yOqnKSDYyeVOY_AsXhuAtb6rW3vCL3GtJ9DA1GxWOrJfyeSOqzvTv_TkFHijdkVPXWutASBlRFPg=w540-h540-p-l90-rj', browseId: 'UCDxKh1gFWeYsqePvgVzmPoQ' },
                { name: 'Karan Aujla', cover: 'https://lh3.googleusercontent.com/k7sgqqcV5VScaMZtTmS8W_tfouLVBpgyJII0epYE2Vjw1-zzhGgUCV51aHxZn6cmZKKJgUfNlIVpZg=w540-h540-p-l90-rj', browseId: 'UCSmK5WX5U4gdtebWjoL81og' },
                { name: 'Diljit Dosanjh', cover: 'https://yt3.googleusercontent.com/7EYXXMXY594V8y4sZT2aawmdKgDAGTu5jNm9C-HpR3jY9cZJ0NMxS__nZKBdWZ1PUpJPjc2BAA=w540-h540-p-l90-rj', browseId: 'UCJ2m-WpROlZCiZZID9r7NSQ' },
                { name: 'Seedhe Maut', cover: 'https://yt3.googleusercontent.com/DUcKt_1YaJ_48_T_hlxWg285BGKkTfwNdzKRV82G-gHZVerUQ8FD8Dl2hkqHLUirrJDnG4C3RA=w540-h540-p-l90-rj', browseId: 'UCL0-89BZ7NWvJfmwDunDJ-A' },
                { name: 'Talwiinder', cover: 'https://yt3.googleusercontent.com/0De49y6rapW7TKzBDdTt3U9HnYywH07Aor86krePXqqBEt4ZmLKOY93D54Qr8werS27mhfUWpEI=w540-h540-p-l90-rj', browseId: 'UCz8Qz331jq9EhY0a1iw67wQ' },
                { name: 'AP Dhillon', cover: 'https://lh3.googleusercontent.com/yJh1MZL2FvtJz3YeDAUhTRpfdUSwdotWw8XmB_An-4coKiVG4pDpUGRAPV7ooqmzBP4HAWrtjPyAfI4=w540-h540-p-l90-rj', browseId: 'UCQmNiXx378nooDuZPA2fTAg' },
                { name: 'Shreya Ghoshal', cover: 'https://yt3.ggpht.com/PgINZNe0qVxgMSXKG5vF82bNN4WCC12zgWsz9I7OLs4CLF9Cn0Vxq7Xc1ToupnzXrCv0nKfe3VM=w540-h540-p-l90-rj', browseId: 'UCrC-7fsdTCYeaRBpwA6j-Eg' },
                { name: 'The Weeknd', cover: 'https://lh3.googleusercontent.com/U-SAmNOu4TynE818gLCfKsuHZ0U5YNEtO9mrjSI9WCCKERs98LzrCal5kajBBTQNwdcisoB2Bn-pHp4=w540-h540-p-l90-rj', browseId: 'UClYV6hHlupm_S_ObS1W-DYw' },
                { name: 'Travis Scott', cover: 'https://yt3.googleusercontent.com/r9k_FpAswxhQnl_cudiaT2ocWFccR6SzEFXgZ9a12iR5eDPSILlIL2EQewyQ-yYSt1JFyH1pqnoBXxs=w540-h540-p-l90-rj', browseId: 'UCf_gP4AMRSgAfyzbkeS9k4g' },
                { name: 'Taylor Swift', cover: 'https://yt3.googleusercontent.com/RCpTA6EXJQyjVFDosWOKa2SMmqkua_lA9mHPDWWciLwgqpZLz-k8rXWRF_367trrQ7up9BUwCbk6kRk=w540-h540-p-l90-rj', browseId: 'UCPC0L1d253x-KuMNwa05TpA' }
            ];

            curatedArtists.forEach(ca => {
                if (!artistMap[ca.name]) {
                    artistMap[ca.name] = { name: ca.name, cover: ca.cover, count: 0, browseId: ca.browseId, isFollowed: false };
                } else if (!artistMap[ca.name].cover || artistMap[ca.name].cover.includes('scdn.co')) {
                    artistMap[ca.name].cover = ca.cover;
                    if (!artistMap[ca.name].browseId) artistMap[ca.name].browseId = ca.browseId;
                }
            });

            const artists = Object.values(artistMap).sort((a, b) => b.count - a.count);
            section.style.display = 'block';
            container.innerHTML = '';

            artists.slice(0, 18).forEach((artist, idx) => {
                const coverUrl = artist.cover ? (artist.cover.startsWith('http') ? artist.cover : resolveYtThumb(artist.cover, 'card')) : 'default_cover.jpg';
                const card = document.createElement('div');
                card.className = 'artist-circle-card';
                card.style.animation = `slideUpFadeIn 0.4s ease forwards`;
                card.style.animationDelay = `${idx * 0.04}s`;
                card.innerHTML = `
                    <div class="artist-avatar-wrap">
                        <img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(artist.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg';">
                    </div>
                    <div class="artist-name-label" title="${artist.name}">${artist.name}</div>
                    <div class="artist-sub-label">${artist.isFollowed ? '★ Followed' : 'Artist'}</div>
                `;
                card.onclick = () => showArtistPage(artist.browseId || artist.name);
                container.appendChild(card);
            });
        }

        populateHomeTopArtists();
        window.populateHomeTopArtists = populateHomeTopArtists;

        // ── SMART RECOMMENDATION ENGINE ──
        // 1) Taste Mix: picks 5 diverse songs from history, fetches recs for each, shuffles all together
        // 2) Because Rows: 3 separate "Because you listened to X" rows from different songs

        let tasteMixToken = 0;
        window._tasteMixCache = window._tasteMixCache || null;
        window._tasteMixCacheTime = window._tasteMixCacheTime || 0;

        try {
            if (!window._tasteMixCache) {
                const storedMix = localStorage.getItem('axio_taste_mix_cache');
                if (storedMix) {
                    window._tasteMixCache = JSON.parse(storedMix);
                    window._tasteMixCacheTime = parseInt(localStorage.getItem('axio_taste_mix_cache_time') || '0', 10);
                }
            }
        } catch(e) {}

        async function populateTasteMix(historyItems) {
            const section = document.getElementById('home-taste-mix-section');
            const container = document.getElementById('home-taste-mix-container');
            if (!section || !container) return;

            const myToken = ++tasteMixToken;
            section.style.display = 'block';

            // Instant render from cache (in-memory or localStorage) immediately
            if (window._tasteMixCache && Array.isArray(window._tasteMixCache) && window._tasteMixCache.length > 0) {
                populateCinematicCards('home-taste-mix-container', window._tasteMixCache);
            }

            const valid = (historyItems || []).filter(h => h && (h.videoId || h.id || h.title));

            // If no history items yet, load trending tracks into Taste Mix as a starter AI Mix
            if (valid.length === 0) {
                if (!window._tasteMixCache || window._tasteMixCache.length === 0) {
                    if (window.innerWidth <= 768) {
                        container.innerHTML = '<div class="cinematic-card skeleton-card" style="width:160px;height:225px;border-radius:20px;background:rgba(255,255,255,0.06);flex-shrink:0;"></div><div class="cinematic-card skeleton-card" style="width:160px;height:225px;border-radius:20px;background:rgba(255,255,255,0.06);flex-shrink:0;"></div>';
                    } else {
                        container.innerHTML = '<div class="empty-state" style="padding:24px;">' + TERMINAL_LOADER_HTML + '</div>';
                    }
                }
                try {
                    const trendRes = await fetch('/api/trending');
                    const trendData = await trendRes.json();
                    if (myToken !== tasteMixToken) return;
                    const items = trendData.results || trendData.trending || trendData.top_songs || [];
                    if (items.length > 0) {
                        const cards = items.slice(0, 24).map(s => ({
                            videoId: s.videoId || s.id,
                            id: s.videoId || s.id,
                            title: s.title,
                            artist: s.artist || s.uploader || '',
                            cover: s.cover || s.thumbnail || (s.videoId ? `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg` : ''),
                            type: 'song'
                        }));
                        window._tasteMixCache = cards;
                        window._tasteMixCacheTime = Date.now();
                        try {
                            localStorage.setItem('axio_taste_mix_cache', JSON.stringify(cards));
                            localStorage.setItem('axio_taste_mix_cache_time', String(Date.now()));
                        } catch(e) {}
                        populateCinematicCards('home-taste-mix-container', cards);
                    }
                } catch(e) {}
                return;
            }

            // ── AI TASTE PORTFOLIO ALGORITHM ──
            // Do NOT rely solely on the last listened song.
            // Balance across:
            // 1. Liked Songs (highest intent of user taste)
            // 2. High-Frequency / Top Artists from long-term history
            // 3. Diverse artist buckets (never 2 seeds from the same artist)
            // 4. Discovery anchors from deeper history
            const seeds = [];
            const seenSeedArtists = new Set();
            const seenSeedVids = new Set();

            const likedSongs = (typeof getLikedSongs === 'function' ? getLikedSongs() : []);
            
            // Frequency map across full history
            const artistCounts = new Map();
            const songCounts = new Map();
            valid.forEach(item => {
                const art = (item.artist || item.uploader || '').trim();
                const normArt = art.toLowerCase();
                const vid = item.videoId || item.id;
                if (normArt) artistCounts.set(normArt, (artistCounts.get(normArt) || 0) + 1);
                if (vid) songCounts.set(vid, (songCounts.get(vid) || 0) + 1);
            });

            // Anchor 1: User's Top Liked Song (if available)
            if (likedSongs.length > 0) {
                for (const lk of likedSongs) {
                    const lkArt = (lk.artist || lk.uploader || '').trim().toLowerCase();
                    const lkVid = lk.video_id || lk.videoId || lk.id;
                    if (lkVid && !seenSeedVids.has(lkVid)) {
                        seenSeedVids.add(lkVid);
                        if (lkArt) seenSeedArtists.add(lkArt);
                        seeds.push({
                            id: lkVid, videoId: lkVid,
                            title: lk.title,
                            artist: lk.artist || lk.uploader || '',
                            cover: lk.cover || lk.thumbnail || ''
                        });
                        break;
                    }
                }
            }

            // Anchor 2: Most Played Song in History (different artist)
            const sortedByPlays = [...valid].sort((a, b) => {
                const countA = songCounts.get(a.videoId || a.id) || 0;
                const countB = songCounts.get(b.videoId || b.id) || 0;
                return countB - countA;
            });
            for (const item of sortedByPlays) {
                const art = (item.artist || item.uploader || '').trim().toLowerCase();
                const vid = item.videoId || item.id;
                if (vid && !seenSeedVids.has(vid) && art && !seenSeedArtists.has(art)) {
                    seenSeedVids.add(vid);
                    seenSeedArtists.add(art);
                    seeds.push(item);
                    break;
                }
            }

            // Anchor 3: Top Artist from listening history (different artist)
            const sortedArtists = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]);
            for (const [topArt] of sortedArtists) {
                if (!seenSeedArtists.has(topArt)) {
                    const songForArt = valid.find(s => ((s.artist || s.uploader || '').trim().toLowerCase() === topArt));
                    if (songForArt && !seenSeedVids.has(songForArt.videoId || songForArt.id)) {
                        seenSeedVids.add(songForArt.videoId || songForArt.id);
                        seenSeedArtists.add(topArt);
                        seeds.push(songForArt);
                        break;
                    }
                }
            }

            // Anchor 4: Discovery anchor from deeper history
            if (valid.length > 4) {
                const olderHalf = valid.slice(Math.floor(valid.length / 2));
                for (const item of olderHalf) {
                    const art = (item.artist || item.uploader || '').trim().toLowerCase();
                    const vid = item.videoId || item.id;
                    if (vid && !seenSeedVids.has(vid) && art && !seenSeedArtists.has(art)) {
                        seenSeedVids.add(vid);
                        seenSeedArtists.add(art);
                        seeds.push(item);
                        break;
                    }
                }
            }

            // Fallback backfill up to 4 diverse seeds without repeating artists
            for (const item of valid) {
                if (seeds.length >= 4) break;
                const art = (item.artist || item.uploader || '').trim().toLowerCase();
                const vid = item.videoId || item.id;
                if (vid && !seenSeedVids.has(vid) && art && !seenSeedArtists.has(art)) {
                    seenSeedVids.add(vid);
                    seenSeedArtists.add(art);
                    seeds.push(item);
                }
            }
            if (seeds.length === 0 && valid.length > 0) seeds.push(valid[0]);

            if (!window._tasteMixCache || window._tasteMixCache.length === 0) {
                container.innerHTML = '<div class="empty-state" style="padding:24px;">' + TERMINAL_LOADER_HTML + '</div>';
            }

            const recsPerSeed = [];
            const seenIds = new Set();
            let firstSeedRendered = false;

            // Fetch recommendations for each diverse seed concurrently
            await Promise.all(seeds.map(async (seed, sIdx) => {
                try {
                    const vid = seed.videoId || seed.id || '';
                    const title = seed.title || '';
                    const artist = seed.artist || seed.uploader || '';
                    const params = new URLSearchParams();
                    if (vid) params.set('videoId', vid);
                    if (title) params.set('title', title);
                    if (artist) params.set('artist', artist);

                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 15000);
                    const res = await fetch(`/api/recommendations?${params.toString()}`, { signal: controller.signal });
                    clearTimeout(timeoutId);
                    const data = await res.json();
                    if (myToken !== tasteMixToken) return;

                    if (data.status === 'success' && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
                        const seedTracks = [];
                        data.recommendations.forEach(s => {
                            const trackId = s.videoId || s.id;
                            if (trackId && !seenIds.has(trackId)) {
                                seenIds.add(trackId);
                                seedTracks.push({
                                    videoId: trackId,
                                    id: trackId,
                                    title: s.title,
                                    artist: s.artist || s.uploader || '',
                                    cover: s.cover || s.thumbnail || (trackId ? `https://i.ytimg.com/vi/${trackId}/hqdefault.jpg` : ''),
                                    type: 'song'
                                });
                            }
                        });
                        recsPerSeed[sIdx] = seedTracks;

                        // Progressive render: show initial batch smoothly
                        if (!firstSeedRendered && seedTracks.length >= 6 && myToken === tasteMixToken) {
                            firstSeedRendered = true;
                            populateCinematicCards('home-taste-mix-container', seedTracks.slice(0, 24));
                        }
                    }
                } catch(e) {
                    console.warn("TasteMix seed error:", e);
                }
            }));

            // Interleave recommendations round-robin across all diverse seeds
            const allRecs = [];
            const maxLen = Math.max(...recsPerSeed.map(r => (r ? r.length : 0)), 0);
            for (let step = 0; step < maxLen; step++) {
                for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
                    const tracks = recsPerSeed[sIdx];
                    if (tracks && tracks[step]) {
                        allRecs.push(tracks[step]);
                    }
                }
            }

            if (myToken !== tasteMixToken) return;

            if (allRecs.length === 0) {
                if (!window._tasteMixCache || window._tasteMixCache.length === 0) {
                    try {
                        const trendRes = await fetch('/api/trending');
                        const trendData = await trendRes.json();
                        if (myToken !== tasteMixToken) return;
                        const items = trendData.results || trendData.trending || trendData.top_songs || [];
                        if (items.length > 0) {
                            const fallbackCards = items.slice(0, 24).map(s => ({
                                videoId: s.videoId || s.id,
                                id: s.videoId || s.id,
                                title: s.title,
                                artist: s.artist || s.uploader || '',
                                cover: s.cover || s.thumbnail || (s.videoId ? `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg` : ''),
                                type: 'song'
                            }));
                            window._tasteMixCache = fallbackCards;
                            window._tasteMixCacheTime = Date.now();
                            try {
                                localStorage.setItem('axio_taste_mix_cache', JSON.stringify(fallbackCards));
                                localStorage.setItem('axio_taste_mix_cache_time', String(Date.now()));
                            } catch(e) {}
                            populateCinematicCards('home-taste-mix-container', fallbackCards);
                        }
                    } catch(e) {}
                }
                return;
            }

            // Shuffle the pool for true AI mix variety
            for (let i = allRecs.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [allRecs[i], allRecs[j]] = [allRecs[j], allRecs[i]];
            }

            const finalCards = allRecs.slice(0, 24);
            window._tasteMixCache = finalCards;
            window._tasteMixCacheTime = Date.now();
            try {
                localStorage.setItem('axio_taste_mix_cache', JSON.stringify(finalCards));
                localStorage.setItem('axio_taste_mix_cache_time', String(Date.now()));
            } catch(e) {}
            populateCinematicCards('home-taste-mix-container', finalCards);
        }

        let becauseRowsToken = 0;
        async function populateBecauseRows(historyItems) {
            const rowsContainer = document.getElementById('home-because-rows-container');
            if (!rowsContainer || !historyItems || historyItems.length === 0) return;
            if (window.innerWidth <= 768) {
                rowsContainer.innerHTML = '';
                return;
            }

            const myToken = ++becauseRowsToken;
            const validHistory = historyItems.filter(h => h && (h.videoId || h.id || h.title));
            if (validHistory.length === 0) {
                rowsContainer.innerHTML = '';
                return;
            }

            // Pick up to 3 distinct songs from history
            const picks = [];
            const seenTitles = new Set();
            for (const h of validHistory) {
                const norm = (h.title || '').trim().toLowerCase();
                if (norm && !seenTitles.has(norm)) {
                    seenTitles.add(norm);
                    picks.push(h);
                    if (picks.length >= 3) break;
                }
            }
            if (picks.length === 0) return;

            rowsContainer.innerHTML = '';

            // Fetch all because rows concurrently via Promise.all
            await Promise.all(picks.map(async (song) => {
                try {
                    const vid = song.videoId || song.id || '';
                    const title = song.title || '';
                    const artist = song.artist || song.uploader || '';
                    const params = new URLSearchParams();
                    if (vid) params.set('videoId', vid);
                    if (title) params.set('title', title);
                    if (artist) params.set('artist', artist);

                    const res = await fetch(`/api/recommendations?${params.toString()}`);
                    if (myToken !== becauseRowsToken) return;
                    const data = await res.json();
                    if (myToken !== becauseRowsToken) return;
                    if (data.status !== 'success' || !data.recommendations || data.recommendations.length === 0) return;

                    const rowId = 'because-row-' + (vid || Math.random().toString(36).slice(2, 8));
                    if (document.getElementById(rowId)) return;
                    const sectionEl = document.createElement('div');
                    sectionEl.className = 'home-section';
                    sectionEl.style.marginBottom = '28px';
                    const songCover = song.cover || (vid ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg` : 'default_cover.jpg');
                    const escapedTitle = title.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    sectionEl.innerHTML = `
                        <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
                            <img src="${getCoverUrl((title + ' ' + artist).trim(), songCover, vid)}" 
                                 style="width:38px;height:38px;border-radius:10px;object-fit:cover;flex-shrink:0;box-shadow:0 4px 12px rgba(0,0,0,0.4);" 
                                 onerror="this.src='default_cover.jpg'" alt="">
                            <div>
                                <div style="font-size:0.7rem;color:rgba(255,255,255,0.5);font-weight:600;text-transform:uppercase;letter-spacing:0.8px;">Because you listened to</div>
                                <h2 class="section-title" style="margin:0; font-size:1.05rem;">${escapedTitle}</h2>
                            </div>
                        </div>
                        <div class="dense-grid-container" id="${rowId}"></div>
                    `;
                    rowsContainer.appendChild(sectionEl);

                    populateDenseGrid(rowId, data.recommendations.map(s => ({
                        videoId: s.videoId || s.id,
                        id: s.videoId || s.id,
                        title: s.title,
                        artist: s.artist || s.uploader || '',
                        cover: s.cover || s.thumbnail || '',
                        type: 'song'
                    })));
                } catch(e) {
                    console.warn("Because row error:", e);
                }
            }));
        }

        function populateVinylContainer(containerId, entries) {
            const container = document.getElementById(containerId);
            container.innerHTML = ''; 

            entries.forEach(entry => {
                const title = entry.title || 'Unknown Title';
                const artist = entry.artist || 'Unknown Artist';
                const query = `${title} ${artist}`;
                
                // Use backend proxy — iTunes first, then YouTube thumb, never black!
                const coverUrl = getEntryCoverUrl(entry);

                const card = document.createElement("d" + "iv");
                card.className = 'vinyl-card';
                card.setAttribute('data-query', query);
                
                card.innerHTML = `
                    <div class="vinyl-cover-wrapper">
                        <div class="vinyl-disc"></div>
                        <img data-src="${coverUrl}" alt="" class="vinyl-cover" loading="lazy" decoding="async" data-query="${query.replace(/"/g, '&quot;')}">
                    </div>
                    <div class="vinyl-info">${title}<br><span>${artist}</span></div>
                `;

                card.addEventListener('click', () => {
                    if (entry.playlistId || entry.type === 'playlist') {
                        showRemotePlaylistPage(entry.playlistId);
                    } else if (entry.browseId || entry.type === 'album') {
                        showAlbumPage(entry.browseId);
                    } else if (entry.type === 'artist') {
                        showArtistPage(entry.browseId);
                    } else {
                        songSearchInput.value = query;
                        searchBtn.click();
                    }
                });

                container.appendChild(card);
            });
            setupLazyCovers(container);
        }

        // --- ARTIST & ALBUM PAGES ---
        function showScreenExcept(showId, isBackNavigation = false) {
            const screenIds = ['home-screen','player-screen','history-screen','focus-screen','settings-screen','artist-screen','album-screen','library-screen','search-screen','playlist-full-screen'];
            const currentScreen = screenIds.find(id => {
                const el = document.getElementById(id);
                return el && el.classList.contains('active-screen');
            });
            if (!isBackNavigation && !window._isNavigatingBack && currentScreen && currentScreen !== showId && typeof screenHistory !== 'undefined') {
                if (screenHistory[screenHistory.length - 1] !== currentScreen) {
                    screenHistory.push(currentScreen);
                    if (screenHistory.length > 25) screenHistory.shift();
                }
                if (window.history && window.history.pushState) {
                    window.history.pushState({ screen: showId }, '', '#' + showId);
                }
            }

            // Update desktop top-bar Back button visibility (hidden on Home root)
            const pchBackBtn = document.getElementById('pch-back-btn');
            if (pchBackBtn) {
                pchBackBtn.classList.toggle('hidden-back', showId === 'home-screen');
            }

            // Keep left bezel nav dock active item synchronized
            const bezelAction = showId === 'home-screen' ? 'home'
                : showId === 'library-screen' ? 'library'
                : (showId === 'focus-screen' || showId === 'history-screen') ? 'focus'
                : null;
            if (bezelAction) {
                document.querySelectorAll('.bezel-nav-item').forEach(b => {
                    b.classList.toggle('active', b.getAttribute('data-action') === bezelAction);
                });
            }

            // Shared Poster FLIP transition when leaving player-screen (Collapse to Mini)
            if (currentScreen === 'player-screen' && showId !== 'player-screen' && 
                typeof isSongLoaded !== 'undefined' && isSongLoaded && !window._posterMorphInProgress) {
                if (typeof triggerPosterMorph === 'function') {
                    triggerPosterMorph('collapse');
                }
            }
            // Shared Poster FLIP transition when entering player-screen directly (Expand from Mini)
            if (currentScreen !== 'player-screen' && showId === 'player-screen' && 
                typeof isSongLoaded !== 'undefined' && isSongLoaded && !window._posterMorphInProgress) {
                const miniPlayerEl = document.getElementById('mini-player');
                if (miniPlayerEl && !miniPlayerEl.classList.contains('hidden-mini')) {
                    if (typeof triggerPosterMorph === 'function') {
                        triggerPosterMorph('expand');
                    }
                }
            }

            screenIds.forEach(id => {
                const el = document.getElementById(id);
                if (!el) return;
                if (id === showId) {
                    el.classList.remove('hidden-screen');
                    el.classList.add('active-screen');
                    document.body.classList.add(id + '-active');
                    
                    // Sync top bar scroll position for the new screen
                    const topBar = document.getElementById('top-bar-wrapper');
                    if (topBar) {
                        topBar.style.transform = 'translateY(0)';
                    }

                } else {
                    el.classList.remove('active-screen');
                    el.classList.add('hidden-screen');
                    document.body.classList.remove(id + '-active');
                }
            });

            // INSTANT MINI-PLAYER & HEADER VISIBILITY SYNC
            const miniPlayerEl = document.getElementById('mini-player');
            const pcHeaderEl = document.getElementById('pc-sticky-header');

            // Sync Mobile Bottom Nav active tab
            const rawTabName = showId.replace('-screen', '');
            document.querySelectorAll('.mbn-tab').forEach(tab => {
                tab.classList.toggle('active', tab.dataset.tab === rawTabName);
            });
            if (showId === 'player-screen') {
                if (miniPlayerEl) miniPlayerEl.classList.add('hidden-mini');
                if (pcHeaderEl) pcHeaderEl.style.display = 'none';
                document.body.classList.add('player-screen-active');
            } else {
                document.body.classList.remove('player-screen-active');
                if (pcHeaderEl) {
                    pcHeaderEl.style.display = 'flex';
                    pcHeaderEl.style.opacity = '1';
                    pcHeaderEl.style.visibility = 'visible';
                }
                if (miniPlayerEl && typeof isSongLoaded !== 'undefined' && isSongLoaded) {
                    miniPlayerEl.classList.remove('hidden-mini');
                }
            }

            if (typeof closeQueue === 'function') closeQueue();
        }
        window.showScreen = showScreenExcept;
        const showScreen = showScreenExcept;

        // ──
        // SEARCH RESULTS PAGE
        // ──
        let srAllResults = { songs: [], videos: [], albums: [], artists: [] };
        let srActiveCategory = 'all';

        async function showSearchResultsPage(query) {
            // Show search screen, mini player if needed
            if (isSongLoaded) miniPlayer.classList.remove('hidden-mini');
            showScreenExcept('search-screen');
            document.getElementById('search-screen').scrollTop = 0;

            // Set header title
            document.getElementById('search-results-query').innerHTML =
                `<span>Results for </span>"${query}"`;

            // Reset tabs to 'All'
            srActiveCategory = 'all';
            document.querySelectorAll('.sr-tab').forEach(t => t.classList.toggle('active', t.dataset.cat === 'all'));

            // Show spinner, clear results
            const loadingEl = document.getElementById('search-loading-state');
            const contentEl = document.getElementById('search-results-content');
            loadingEl.style.display = 'flex';
            contentEl.innerHTML = '';

            try {
                const res = await fetch(`/api/multi_search?q=${encodeURIComponent(query)}`);
                const data = await res.json();
                srAllResults = data;
            } catch (e) {
                srAllResults = { songs: [], videos: [], albums: [], artists: [] };
            }

            loadingEl.style.display = 'none';
            renderSearchResults();
        }

        function renderSearchResults() {
            const contentEl = document.getElementById('search-results-content');
            contentEl.innerHTML = '';
            const cat = srActiveCategory;

            const songs   = (cat === 'all' || cat === 'song')   ? srAllResults.songs   : [];
            const videos  = (cat === 'all' || cat === 'video')  ? srAllResults.videos  : [];
            const albums  = (cat === 'all' || cat === 'album')  ? srAllResults.albums  : [];
            const artists = (cat === 'all' || cat === 'artist') ? srAllResults.artists : [];

            const total = songs.length + videos.length + albums.length + artists.length;
            if (total === 0) {
                contentEl.innerHTML = `<div class="sr-empty"><span>🔍 </span>No results found.<br>Try a different search term.</div>`;
                return;
            }

            let delay = 0;

            // ── SONGS & TOP RESULT ──
            if (songs.length > 0) {
                if (cat === 'all') {
                    // Top Result + Stacked layout
                    const headerHtml = `<div class="section-header">
                        <div class="sr-section-title" style="margin:0;">🎵 Top Results & Songs</div>
                        <button class="see-all-btn" onclick="document.querySelector('.sr-tab[data-cat=\\'song\\']').click()">See All</button>
                    </div>`;
                    contentEl.insertAdjacentHTML('beforeend', headerHtml);

                    const topRow = document.createElement('div');
                    topRow.className = 'sr-top-row';
                    
                    // Top Result Card (first item, let's use the first song)
                    const topSong = songs[0];
                    const topCard = document.createElement('div');
                    topCard.className = 'sr-top-card anim-slide-up';
                    topCard.innerHTML = `
                        <img src="${getCoverUrl(topSong.title + " " + topSong.artist, topSong.cover, topSong.videoId)}" alt="${topSong.title.replace(/"/g, '&quot;')}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg'">
                        <div class="sr-top-title">${topSong.title}</div>
                        <div class="sr-top-type">Song • ${topSong.artist}</div>
                        <button class="sr-top-play" onclick="event.stopPropagation(); playSong('${topSong.videoId}', '${JSON.stringify(topSong).replace(/"/g, '&quot;')}', this)">
                            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                        </button>
                    `;
                    topCard.addEventListener('click', () => {
                        if (topSong.videoId) {
                            window.playSong(topSong.videoId, topSong, topCard);
                        } else {
                            songSearchInput.value = topSong.query; searchBtn.click();
                        }
                    });
                    
                    // Stacked list (next 4 songs)
                    const stackedList = document.createElement('div');
                    stackedList.className = 'sr-stacked-list';
                    songs.slice(1, 5).forEach((s, i) => {
                        const row = document.createElement('div');
                        row.className = 'sr-stacked-row anim-slide-up';
                        row.style.animationDelay = `${delay}s`; delay += 0.055;
                        row.innerHTML = `
                            <img src="${getCoverUrl(s.title + " " + s.artist, s.cover, s.videoId)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg'">
                            <div class="sr-stacked-info">
                                <div class="sr-song-title">${s.title}</div>
                                <div class="sr-song-artist">${s.artist}</div>
                            </div>
                            <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${s.query.replace(/'/g, "\\'").replace(/"/g, '&quot;')}')">
                                <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                            </button>
                        `;
                        row.addEventListener('click', () => {
                            if (s.videoId) {
                                window.playSong(s.videoId, s, row);
                            } else {
                                songSearchInput.value = s.query; searchBtn.click();
                            }
                        });
                        stackedList.appendChild(row);
                    });
                    
                    topRow.appendChild(topCard);
                    topRow.appendChild(stackedList);
                    contentEl.appendChild(topRow);

                } else {
                    // Full songs list (for See All view)
                    const list = document.createElement('div');
                    list.className = 'sr-song-list full-list';
                    songs.forEach((s, i) => {
                        const row = document.createElement('div');
                        row.className = 'sr-song-row anim-slide-up';
                        row.style.animationDelay = `${delay}s`; delay += 0.055;
                        row.innerHTML = `
                            <img class="sr-song-cover" src="${getCoverUrl(s.title + " " + s.artist, s.cover, s.videoId)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg'">
                            <div class="sr-song-info">
                                <div class="sr-song-title">${s.title}</div>
                                <div class="sr-song-artist">${s.artist}</div>
                            </div>
                            <div class="sr-song-type-badge">Song</div>
                            <button class="sr-play-icon" title="Play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
                            <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${s.query.replace(/'/g, "\\'").replace(/"/g, '&quot;')}')">
                                <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                            </button>`;
                        row.addEventListener('click', () => {
                            if (s.videoId) {
                                window.playSong(s.videoId, s, row);
                            } else {
                                songSearchInput.value = s.query; searchBtn.click();
                            }
                        });
                        list.appendChild(row);
                    });
                    contentEl.appendChild(list);
                }
            }

            // ── VIDEOS & TOP RESULT ──
            if (videos.length > 0) {
                if (cat === 'all') {
                    // Top Result + Stacked layout
                    const headerHtml = `<div class="section-header">
                        <div class="sr-section-title" style="margin:0;">🎬 Top Video & More</div>
                        <button class="see-all-btn" onclick="document.querySelector('.sr-tab[data-cat=\\'video\\']').click()">See All</button>
                    </div>`;
                    contentEl.insertAdjacentHTML('beforeend', headerHtml);

                    const topRow = document.createElement('div');
                    topRow.className = 'sr-top-row';
                    
                    // Top Result Card
                    const topVideo = videos[0];
                    const topCard = document.createElement('div');
                    topCard.className = 'sr-top-card anim-slide-up';
                    topCard.innerHTML = `
                        <img src="${getCoverUrl(topVideo.title + " " + topVideo.artist, topVideo.cover, topVideo.videoId)}" alt="${topVideo.title.replace(/"/g, '&quot;')}" style="border-radius: 8px; width: 140px; height: 78px; object-fit: cover; box-shadow: 0 8px 24px rgba(0,0,0,0.4);">
                        <div class="sr-top-title">${topVideo.title}</div>
                        <div class="sr-top-type" style="color: rgba(255,255,255,0.5); font-weight: 600; display: flex; align-items: center; gap: 8px;">
                            <span style="background: rgba(255,255,255,0.15); color: white; padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px;">Video</span>
                            ${topVideo.artist}
                        </div>
                        <button class="sr-top-play" onclick="event.stopPropagation(); playSong('${topVideo.videoId}', '${JSON.stringify(topVideo).replace(/"/g, '&quot;')}', this)">
                            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                        </button>
                    `;
                    topCard.addEventListener('click', () => {
                        if (topVideo.videoId) {
                            window.playSong(topVideo.videoId, topVideo, topCard);
                        } else {
                            songSearchInput.value = topVideo.query; searchBtn.click();
                        }
                    });
                    
                    // Stacked list (next 4 videos)
                    const stackedList = document.createElement('div');
                    stackedList.className = 'sr-stacked-list';
                    videos.slice(1, 5).forEach((v, i) => {
                        const row = document.createElement('div');
                        row.className = 'sr-stacked-row anim-slide-up';
                        row.style.animationDelay = `${delay}s`; delay += 0.055;
                        row.innerHTML = `
                            <img src="${getCoverUrl(v.title + " " + v.artist, v.cover, v.videoId)}" style="width: 80px; height: 45px; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">
                            <div class="sr-stacked-info">
                                <div class="sr-song-title">${v.title}</div>
                                <div class="sr-song-artist">${v.artist}</div>
                            </div>
                            <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${v.query.replace(/'/g, "\\'").replace(/"/g, '&quot;')}')">
                                <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                            </button>
                        `;
                        row.addEventListener('click', () => {
                            if (v.videoId) {
                                window.playSong(v.videoId, v, row);
                            } else {
                                songSearchInput.value = v.query; searchBtn.click();
                            }
                        });
                        stackedList.appendChild(row);
                    });
                    
                    topRow.appendChild(topCard);
                    topRow.appendChild(stackedList);
                    contentEl.appendChild(topRow);

                } else {
                    const list = document.createElement('div');
                    list.className = 'sr-song-list full-list';
                    videos.forEach((v, i) => {
                        const row = document.createElement('div');
                        row.className = 'sr-song-row anim-slide-up';
                        row.style.animationDelay = `${delay}s`; delay += 0.055;
                        row.innerHTML = `
                            <img class="sr-song-cover" src="${getCoverUrl(v.title + " " + v.artist, v.cover, v.videoId)}" style="border-radius:8px;">
                            <div class="sr-song-info">
                                <div class="sr-song-title">${v.title}</div>
                                <div class="sr-song-artist">${v.artist}</div>
                            </div>
                            <div class="sr-song-type-badge">Video</div>
                            <button class="sr-play-icon" title="Play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
                            <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${v.query.replace(/'/g, "\\'").replace(/"/g, '&quot;')}')">
                                <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                            </button>`;
                        row.addEventListener('click', () => {
                            if (v.videoId) {
                                window.playSong(v.videoId, v, row);
                            } else {
                                songSearchInput.value = v.query; searchBtn.click();
                            }
                        });
                        list.appendChild(row);
                    });
                    contentEl.appendChild(list);
                }
            }

            // ── ALBUMS ──
            if (albums.length > 0) {
                if (cat === 'all') {
                    const headerHtml = `<div class="section-header">
                        <div class="sr-section-title" style="margin:0;">💿 Albums</div>
                        <button class="see-all-btn" onclick="document.querySelector('.sr-tab[data-cat=\\'album\\']').click()">See All</button>
                    </div>`;
                    contentEl.insertAdjacentHTML('beforeend', headerHtml);
                }
                const grid = document.createElement('div');
                grid.className = 'sr-card-grid';
                albums.forEach((a, i) => {
                    const card = document.createElement('div');
                    card.className = 'sr-card album';
                    card.style.animationDelay = `${delay}s`; delay += 0.06;
                    card.innerHTML = `
                        <img class="sr-card-cover" src="${getCoverUrl(a.title + " " + a.artist, a.cover)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg'">
                        <div class="sr-card-name">${a.title}</div>
                        <div class="sr-card-sub">${a.artist}</div>`;
                    card.addEventListener('click', () => {
                        if (a.browseId) showAlbumPage(a.browseId);
                        else { songSearchInput.value = `${a.title} ${a.artist}`; searchBtn.click(); }
                    });
                    grid.appendChild(card);
                });
                contentEl.appendChild(grid);
            }

            // ── ARTISTS ──
            if (artists.length > 0) {
                if (cat === 'all') {
                    const headerHtml = `<div class="section-header">
                        <div class="sr-section-title" style="margin:0;">👤 Artists</div>
                        <button class="see-all-btn" onclick="document.querySelector('.sr-tab[data-cat=\\'artist\\']').click()">See All</button>
                    </div>`;
                    contentEl.insertAdjacentHTML('beforeend', headerHtml);
                }
                const grid = document.createElement('div');
                grid.className = 'sr-card-grid';
                artists.forEach((ar, i) => {
                    const card = document.createElement('div');
                    card.className = 'sr-card artist';
                    card.style.animationDelay = `${delay}s`; delay += 0.06;
                    card.innerHTML = `
                        <img class="sr-card-cover" src="${getCoverUrl(ar.title, ar.cover)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='default_cover.jpg'">
                        <div class="sr-card-name">${ar.title}</div>`;
                    card.addEventListener('click', () => {
                        if (ar.browseId) showArtistPage(ar.browseId);
                        else { songSearchInput.value = ar.title; searchBtn.click(); }
                    });
                    grid.appendChild(card);
                });
                contentEl.appendChild(grid);
            }
        }

        // Category tab clicks
        document.querySelectorAll('.sr-tab').forEach(tab => {
            tab.addEventListener('click', async () => {
                document.querySelectorAll('.sr-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                srActiveCategory = tab.dataset.cat;
                const contentEl = document.getElementById('search-results-content');
                contentEl.innerHTML = '';
                
                if (srActiveCategory === 'all') {
                    document.getElementById('search-loading-state').style.display = 'none';
                    renderSearchResults();
                } else {
                    document.getElementById('search-loading-state').style.display = 'flex';
                    try {
                        let queryParam = songSearchInput.value.trim();
                        let typeParam = srActiveCategory + 's'; // e.g. song -> songs
                        const res = await fetch(`/api/search_category?q=${encodeURIComponent(queryParam)}&type=${encodeURIComponent(typeParam)}`);
                        const data = await res.json();
                        
                        // Swap data temporarily so renderSearchResults uses the expanded list
                        let originalCatData = srAllResults[typeParam];
                        srAllResults[typeParam] = data.results || [];
                        
                        document.getElementById('search-loading-state').style.display = 'none';
                        renderSearchResults();
                        
                        // Restore original so 'all' tab doesn't show 20 items
                        srAllResults[typeParam] = originalCatData;
                    } catch (e) {
                        console.error(e);
                        document.getElementById('search-loading-state').style.display = 'none';
                        renderSearchResults();
                    }
                }
            });
        });

        // Back button
        document.getElementById('search-back-btn')?.addEventListener('click', () => {
            if (typeof window.goBack === 'function') window.goBack();
            else if (typeof showHome === 'function') showHome();
        });

        async function showArtistPage(browseId) {
            showScreenExcept('artist-screen');
            const content = document.getElementById('artist-content');
            content.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:100px;">' + TERMINAL_LOADER_HTML + '</div>';
            
            try {
                const res = await fetch(`/api/artist?id=${encodeURIComponent(browseId)}`);
                const data = await res.json();
                
                if (data.status === 'success' && data.artist) {
                    const artist = data.artist;
                    const thumb = artist.thumbnails && artist.thumbnails.length > 0 ? getCoverUrl(artist.name, artist.thumbnails[artist.thumbnails.length-1].url) : 'default_cover.jpg';
                    const subs = artist.subscribers ? ` • ${artist.subscribers}` : '';
                    
                    let html = `
                        <div class="hero-banner">
                            <button class="screen-back-btn hero-back-btn" title="Back" onclick="window.goBack()">
                                <svg viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
                            </button>
                            <div class="hero-bg" style="background-image: url('${thumb}')"></div>
                            <div class="hero-content">
                                <img src="${thumb}" alt="${artist.name}" class="hero-avatar anim-pop">
                                <div class="hero-info">
                                    <h1 class="anim-slide-up" style="animation-delay: 0.1s">${artist.name}</h1>
                                    <p class="anim-slide-up" style="animation-delay: 0.2s">Artist${subs}</p>
                                    <div class="apple-btn-row anim-slide-up" style="animation-delay: 0.3s">
                                        <button class="apple-btn apple-play-btn" onclick="playFirstTrack()"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play</button>
                                        <button class="apple-btn apple-shuffle-btn" onclick="playFirstTrack()"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M10.59,9.17L5.41,4,4,5.41l5.17,5.17,1.42-1.41zM14.5,4l2.04,2.04L4,18.59,5.41,20l12.55-12.55L20,9.5V4h-5.5zm.33,9.41l-1.41,1.41,3.13,3.13L14.5,20H20v-5.5l-2.04,2.04-3.13-3.13z"/></svg> Shuffle</button>
                                        ${getFollowButtonHtml(browseId, artist.name, thumb)}
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                    
                    let firstSongJson = '';

                    if (artist.songs && artist.songs.results && artist.songs.results.length > 0) {
                        let seeAllBtn = '';
                        if (artist.songs.browseId) {
                            seeAllBtn = `<button class="see-all-btn anim-slide-up" style="animation-delay: 0.4s" onclick="fetchArtistAllSongs('${artist.songs.browseId}', '${artist.name.replace(/'/g, "\\'")}')">See All</button>`;
                        }
                        html += `<div class="page-section"><div class="section-header"><h2 class="anim-slide-up" style="animation-delay: 0.4s">Top Songs</h2>${seeAllBtn}</div><div class="tracklist-container" id="artist-songs-container">`;
                        artist.songs.results.forEach((song, idx) => {
                            const songThumb = song.thumbnails && song.thumbnails.length > 0 ? getCoverUrl(song.title, song.thumbnails[song.thumbnails.length-1].url, song.id || song.videoId) : 'default_cover.jpg';
                            const songJson = JSON.stringify({title: song.title, artist: artist.name}).replace(/"/g, '&quot;');
                            if(idx === 0) firstSongJson = songJson;
                            const delay = 0.4 + (idx * 0.05);
                            html += `
                                <div class="tracklist-item anim-slide-up" style="animation-delay: ${delay}s" onclick="playTrackFromList('${songJson}')">
                                    <div class="tracklist-index">${idx + 1}</div>
                                    <img src="${songThumb}">
                                    <div class="tracklist-info">
                                        <div class="tracklist-title">${song.title}</div>
                                        <div class="tracklist-artist">${artist.name}</div>
                                    </div>
                                    <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${song.title.replace(/'/g, "\\'").replace(/"/g, '&quot;')} ${artist.name.replace(/'/g, "\\'").replace(/"/g, '&quot;')}')">
                                        <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                                    </button>
                                    <button class="premium-play-btn"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
                                </div>
                            `;
                        });
                        html += `</div></div>`;
                    }
                    
                    if (artist.albums && artist.albums.results && artist.albums.results.length > 0) {
                        html += `<div class="page-section"><h2 class="anim-slide-up" style="animation-delay: 0.8s">Albums</h2><div class="vinyl-scroll-container anim-slide-up" style="animation-delay: 0.9s">`;
                        artist.albums.results.forEach(album => {
                            const albThumb = album.thumbnails && album.thumbnails.length > 0 ? getCoverUrl(album.title, album.thumbnails[album.thumbnails.length-1].url, album.browseId) : 'default_cover.jpg';
                            html += `
                                <div class="vinyl-card" onclick="showAlbumPage('${album.browseId}')">
                                    <div class="vinyl-cover-wrapper">
                                        <div class="vinyl-disc"></div>
                                        <img src="${albThumb}" class="vinyl-cover">
                                    </div>
                                    <div class="vinyl-info">${album.title}<br><span>${album.year || artist.name}</span></div>
                                </div>
                            `;
                        });
                        html += `</div></div>`;
                    }
                    
                    if (artist.description) {
                         html += `<div class="page-section"><h2 class="anim-slide-up" style="animation-delay: 1s">About</h2>
                         <p class="anim-slide-up" style="animation-delay: 1.1s; color: rgba(255,255,255,0.7); line-height: 1.6;">${artist.description}</p></div>`;
                    }

                    // Attach the first song to window so Play button works
                    window.playFirstTrack = () => {
                        if(firstSongJson) playTrackFromList(firstSongJson);
                    };

                    content.innerHTML = html;
                } else {
                    content.innerHTML = '<div class="empty-state">Could not load artist.</div>';
                }
            } catch(e) {
                content.innerHTML = '<div class="empty-state">Error connecting to server.</div>';
            }
        }

        async function showAlbumPage(browseId) {
            showScreenExcept('album-screen');
            const content = document.getElementById('album-content');
            content.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:100px;">' + TERMINAL_LOADER_HTML + '</div>';
            
            try {
                const res = await fetch(`/api/album?id=${encodeURIComponent(browseId)}`);
                const data = await res.json();
                
                if (data.status === 'success' && data.album) {
                    const album = data.album;
                    const thumb = album.thumbnails && album.thumbnails.length > 0 ? getCoverUrl(album.title, album.thumbnails[album.thumbnails.length-1].url, browseId) : 'default_cover.jpg';
                    const artistName = album.artists && album.artists.length > 0 ? album.artists[0].name : 'Unknown Artist';
                    
                    let html = `
                        <div class="hero-banner">
                            <button class="screen-back-btn hero-back-btn" title="Back" onclick="window.goBack()">
                                <svg viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
                            </button>
                            <div class="hero-bg" style="background-image: url('${thumb}')"></div>
                            <div class="hero-content">
                                <img src="${thumb}" alt="${album.title}" class="hero-album-cover anim-pop">
                                <div class="hero-info">
                                    <h1 class="anim-slide-up" style="animation-delay: 0.1s">${album.title}</h1>
                                    <p class="anim-slide-up" style="animation-delay: 0.2s">${artistName} • ${album.year || ''} • ${album.trackCount || 0} tracks</p>
                                    <div class="apple-btn-row anim-slide-up" style="animation-delay: 0.3s">
                                        <button class="apple-btn apple-play-btn" onclick="playFirstTrack()"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play</button>
                                        <button class="apple-btn apple-shuffle-btn" onclick="playFirstTrack()"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M10.59,9.17L5.41,4,4,5.41l5.17,5.17,1.42-1.41zM14.5,4l2.04,2.04L4,18.59,5.41,20l12.55-12.55L20,9.5V4h-5.5zm.33,9.41l-1.41,1.41,3.13,3.13L14.5,20H20v-5.5l-2.04,2.04-3.13-3.13z"/></svg> Shuffle</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                    
                    let firstSongJson = '';

                    if (album.tracks && album.tracks.length > 0) {
                        html += `<div class="page-section"><h2 class="anim-slide-up" style="animation-delay: 0.4s">Tracklist</h2><div class="tracklist-container">`;
                        album.tracks.forEach((track, idx) => {
                            const trackArtist = track.artists ? track.artists[0].name : artistName;
                            const songJson = JSON.stringify({title: track.title, artist: trackArtist}).replace(/"/g, '&quot;');
                            if(idx === 0) firstSongJson = songJson;
                            const delay = 0.4 + (idx * 0.05);
                            html += `
                                <div class="tracklist-item anim-slide-up" style="animation-delay: ${delay}s" onclick="playTrackFromList('${songJson}')">
                                    <div class="tracklist-index">${idx+1}</div>
                                    <div class="tracklist-info" style="padding-left:10px;">
                                        <div class="tracklist-title">${track.title}</div>
                                        <div class="tracklist-artist">${trackArtist}</div>
                                    </div>
                                    <button class="song-options-btn" onclick="event.stopPropagation(); openSongContextMenu(event, '${track.title.replace(/'/g, "\\'").replace(/"/g, '&quot;')} ${track.artists && track.artists[0] ? track.artists[0].name.replace(/'/g, "\\'").replace(/"/g, '&quot;') : ''}')">
                                        <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                                    </button>
                                    <button class="premium-play-btn"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
                                </div>
                            `;
                        });
                        html += `</div></div>`;
                    }
                    
                    // Attach the first song to window so Play button works
                    window.playFirstTrack = () => {
                        if(firstSongJson) playTrackFromList(firstSongJson);
                    };

                    content.innerHTML = html;
                } else {
                    content.innerHTML = '<div class="empty-state">Could not load album.</div>';
                }
            } catch(e) {
                content.innerHTML = '<div class="empty-state">Error connecting to server.</div>';
            }
        }

        async function showRemotePlaylistPage(playlistId) {
            window._currentOpenPlaylist = null;
            showScreenExcept('playlist-full-screen');
            const bgEl = document.getElementById('playlist-hero-bg');
            const artEl = document.getElementById('playlist-screen-art');
            const nameEl = document.getElementById('playlist-screen-name');
            const countEl = document.getElementById('playlist-screen-count');
            const tracksEl = document.getElementById('playlist-screen-tracks');
            const playAllBtn = document.getElementById('pl-screen-play-all-btn');
            const shuffleBtn = document.getElementById('pl-screen-shuffle-btn');
            const navRight = document.getElementById('playlist-nav-right');
            const badgeEl = document.getElementById('playlist-type-badge');
            const renameBtn = document.querySelector('.pl-rename-inline-btn');

            if (navRight) navRight.style.display = 'none';
            if (renameBtn) renameBtn.style.display = 'none';
            if (badgeEl) badgeEl.textContent = 'COMMUNITY PLAYLIST';

            nameEl.textContent = 'Loading...';
            countEl.textContent = '';
            artEl.innerHTML = '<div style="width:100%;height:100%;background:rgba(255,255,255,0.05);display:flex;align-items:center;justify-content:center;"><div class="premium-glass-loader" style="width:40px;height:40px;"></div></div>';
            tracksEl.innerHTML = '<div class="empty-state loading-state-wrapper" style="margin-top:50px;"><p>Loading playlist tracks...</p></div>';

            // Clear any old overlay/click handler
            const artContainer = artEl.parentElement;
            if (artContainer) artContainer.onclick = null;
            const oldOverlay = artContainer?.querySelector('.playlist-art-overlay');
            if (oldOverlay) oldOverlay.remove();

            try {
                const res = await fetch(`/api/playlist?id=${encodeURIComponent(playlistId)}`);
                const data = await res.json();

                if (data.status === 'success' && data.playlist) {
                    const pl = data.playlist;
                    const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
                    nameEl.textContent = pl.title || 'Community Playlist';
                    countEl.textContent = `${pl.trackCount || tracks.length || 0} songs • Community Playlist`;

                    const thumb = pl.thumbnails && pl.thumbnails.length > 0
                        ? getCoverUrl(pl.title, pl.thumbnails[pl.thumbnails.length - 1].url, playlistId)
                        : 'default_cover.jpg';
                    artEl.innerHTML = `<img src="${escapeHtml(thumb)}" onerror="this.src='default_cover.jpg'" alt="">`;

                    if (bgEl) {
                        bgEl.style.background = '';
                        bgEl.style.backgroundImage = thumb ? `url(${thumb})` : 'none';
                    }

                    const mapRemoteTrack = (t) => {
                        const artistName = t.artists && t.artists.length > 0 ? t.artists[0].name : 'Unknown Artist';
                        const coverUrl = t.thumbnails && t.thumbnails.length > 0 ? t.thumbnails[t.thumbnails.length - 1].url : '';
                        return { title: t.title || 'Unknown Track', artist: artistName, cover: coverUrl, videoId: t.videoId || t.id || '' };
                    };

                    tracksEl.innerHTML = '';
                    if (tracks.length === 0) {
                        tracksEl.innerHTML = '<div class="empty-state">No songs in this playlist.</div>';
                    } else {
                        const frag = document.createDocumentFragment();
                        tracks.forEach((track, sIdx) => {
                            const trackArtist = track.artists && track.artists.length > 0 ? track.artists[0].name : 'Unknown Artist';
                            const trackVid = track.id || track.videoId || '';
                            const trackThumb = track.thumbnails && track.thumbnails.length > 0
                                ? getCoverUrl(track.title, track.thumbnails[track.thumbnails.length - 1].url, trackVid)
                                : 'default_cover.jpg';
                            const row = document.createElement('div');
                            row.className = 'playlist-track-row';
                            row.innerHTML = `
                                <div class="ptr-num-col">
                                    <span class="ptr-num">${sIdx + 1}</span>
                                    <svg class="ptr-play-icon" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                </div>
                                <div class="ptr-title-col">
                                    <img class="ptr-cover" src="default_cover.jpg" data-src="${escapeHtml(trackThumb)}" onerror="this.src='default_cover.jpg'" alt="">
                                    <div class="ptr-meta">
                                        <div class="ptr-title">${escapeHtml(track.title || 'Unknown Track')}</div>
                                        <div class="ptr-sub">${escapeHtml(trackArtist)}</div>
                                    </div>
                                </div>
                                <div class="ptr-artist">${escapeHtml(trackArtist)}</div>
                                <div class="ptr-actions">
                                    <button class="ptr-action-btn ptr-more-btn" title="More Options">
                                        <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
                                    </button>
                                </div>
                            `;

                            row.querySelector('.ptr-more-btn')?.addEventListener('click', (ev) => {
                                ev.stopPropagation();
                                window.openSongContextMenu(ev, `${track.title || ''} ${trackArtist}`.trim());
                            });

                            row.addEventListener('click', () => {
                                queueList.length = 0;
                                tracks.forEach(t => queueList.push(mapRemoteTrack(t)));
                                currentQueueIndex = sIdx;
                                window._preserveQueue = true;
                                renderQueue();
                                window._forceQueueSong = { videoId: trackVid, title: track.title, artist: trackArtist, cover: trackThumb };
                                songSearchInput.value = `${track.title} ${trackArtist}`;
                                searchBtn.click();
                                if (typeof showPlayer === 'function') showPlayer();
                                showToast(`▶ Playing from ${pl.title}`);
                            });
                            frag.appendChild(row);
                        });
                        tracksEl.appendChild(frag);
                        if (typeof setupLazyCovers === 'function') setupLazyCovers(tracksEl);

                        if (playAllBtn) {
                            playAllBtn.onclick = () => {
                                queueList.length = 0;
                                tracks.forEach(t => queueList.push(mapRemoteTrack(t)));
                                currentQueueIndex = 0;
                                window._preserveQueue = true;
                                renderQueue();
                                const first = queueList[0];
                                window._forceQueueSong = { videoId: first.videoId, title: first.title, artist: first.artist, cover: first.cover };
                                songSearchInput.value = `${first.title} ${first.artist}`;
                                searchBtn.click();
                                if (typeof showPlayer === 'function') showPlayer();
                                showToast(`▶ Playing ${pl.title}`);
                            };
                        }

                        if (shuffleBtn) {
                            shuffleBtn.onclick = () => {
                                const shuffled = tracks.map(mapRemoteTrack).sort(() => Math.random() - 0.5);
                                queueList.length = 0;
                                shuffled.forEach(s => queueList.push(s));
                                currentQueueIndex = 0;
                                window._preserveQueue = true;
                                renderQueue();
                                const first = queueList[0];
                                window._forceQueueSong = { videoId: first.videoId, title: first.title, artist: first.artist, cover: first.cover };
                                songSearchInput.value = `${first.title} ${first.artist}`;
                                searchBtn.click();
                                if (typeof showPlayer === 'function') showPlayer();
                                showToast(`🔀 Shuffling ${pl.title}`);
                            };
                        }
                    }
                } else {
                    nameEl.textContent = 'Error';
                    tracksEl.innerHTML = '<div class="empty-state">Failed to load playlist.</div>';
                }
            } catch (err) {
                console.error(err);
                nameEl.textContent = 'Error';
                tracksEl.innerHTML = '<div class="empty-state">Failed to load playlist.</div>';
            }
        }
        window.showRemotePlaylistPage = showRemotePlaylistPage;

        window.playSong = function(videoId, songDataOrJson, element) {
            try {
                let song = songDataOrJson;
                if (typeof songDataOrJson === 'string') {
                    try {
                        song = JSON.parse(songDataOrJson.replace(/&quot;/g, '"'));
                    } catch(err) {
                        song = { title: songDataOrJson, artist: 'Unknown' };
                    }
                }
                if (!song || typeof song !== 'object') song = {};
                const sTitle = song.title || '';
                const sArtist = song.artist || song.uploader || '';
                const sThumb = song.cover || song.thumbnail || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');
                songSearchInput.value = `${sTitle} ${sArtist}`.trim();
                window._forceQueueSong = { id: videoId, videoId, title: sTitle, artist: sArtist, thumbnail: sThumb };
                searchBtn.click();
            } catch(e) { console.error('playSong error:', e); }
        };

        // ── COVER ART FLOAT ANIMATION & PLAYBACK REPORTING ──
        const coverWrapper = document.getElementById('cover-wrapper');
        let lastReportedVideoId = null;
        audioPlayer.addEventListener('play', () => {
            if (coverWrapper) coverWrapper.classList.add('now-playing-active');
            if (currentVideoId && currentVideoId !== lastReportedVideoId) {
                lastReportedVideoId = currentVideoId;
                fetch('/api/playback/report', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: currentVideoId })
                }).catch(() => {});
            }
        });
        audioPlayer.addEventListener('pause', () => {
            if (coverWrapper) coverWrapper.classList.remove('now-playing-active');
        });
        audioPlayer.addEventListener('ended', () => {
            if (coverWrapper) coverWrapper.classList.remove('now-playing-active');
        });

        // ── MOOD RADIO SYSTEM ──
        let activeMoodChip = null;

        document.querySelectorAll('.mood-chip').forEach(chip => {
            chip.addEventListener('click', async () => {
                const mood = chip.dataset.mood;
                // Toggle off if same chip
                if (activeMoodChip === mood) {
                    chip.classList.remove('active-mood');
                    activeMoodChip = null;
                    document.getElementById('mood-radio-container').innerHTML = '';
                    return;
                }
                // Deactivate previous
                document.querySelectorAll('.mood-chip').forEach(c => c.classList.remove('active-mood', 'loading'));
                chip.classList.add('active-mood', 'loading');
                activeMoodChip = mood;

                const container = document.getElementById('mood-radio-container');
                container.innerHTML = '<div class="empty-state loading-state-wrapper" style="padding:20px;font-size:1rem;"><div class="premium-glass-loader"></div><div>Loading ' + mood + ' radio...</div></div>';

                try {
                    const res = await fetch(`/api/radio?mood=${encodeURIComponent(mood)}`);
                    const data = await res.json();
                    chip.classList.remove('loading');
                    if (data.status === 'success' && data.tracks && data.tracks.length > 0) {
                        populateVinylContainer('mood-radio-container', data.tracks);
                        showToast(`📻 ${mood} Radio loaded!`);
                    } else {
                        container.innerHTML = '<div class="empty-state">Nothing found. Try another mood!</div>';
                    }
                } catch(e) {
                    chip.classList.remove('loading');
                    container.innerHTML = '<div class="empty-state">Network error. Check server.</div>';
                }
            });
        });

        window.playMoodRadio = function(mood) {
            if (!mood) return;
            const targetChip = Array.from(document.querySelectorAll('.mood-chip')).find(
                c => (c.dataset.mood || '').toLowerCase() === mood.toLowerCase()
            );
            if (targetChip) {
                if (!targetChip.classList.contains('active-mood')) targetChip.click();
                targetChip.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            const container = document.getElementById('mood-radio-container');
            if (!container) return;
            fetch(`/api/radio?mood=${encodeURIComponent(mood)}`)
                .then(r => r.json())
                .then(data => {
                    if (data.status === 'success' && Array.isArray(data.tracks) && data.tracks.length > 0) {
                        populateVinylContainer('mood-radio-container', data.tracks);
                        showToast(`📻 ${mood} Radio loaded!`);
                    }
                })
                .catch(() => showToast('Could not load mood radio'));
        };

        // ── ULTRA-PREMIUM APPLE-SPEC QUEUE RENDERER ──
        function renderQueue() {
            if (typeof updateCinematicCards === 'function') updateCinematicCards();
            
            const nowCardEl = document.getElementById('pq-now-playing-card');
            const upcomingListEl = document.getElementById('pq-upcoming-list');
            if (!nowCardEl && !upcomingListEl) return;

            if (nowCardEl) nowCardEl.innerHTML = '';
            if (upcomingListEl) upcomingListEl.innerHTML = '';

            const isAudioPlaying = audioPlayer && !audioPlayer.paused && !audioPlayer.ended;

            if (queueList.length === 0) {
                if (nowCardEl) {
                    nowCardEl.innerHTML = `
                        <div class="pq-empty-state">
                            <div class="pq-empty-title">Nothing playing right now</div>
                            <div class="pq-empty-desc">Search and select a song to start listening</div>
                        </div>`;
                }
                if (upcomingListEl) {
                    upcomingListEl.innerHTML = `
                        <div class="pq-empty-state">
                            <div class="pq-empty-title">Queue is empty</div>
                            <div class="pq-empty-desc">Upcoming songs will appear here automatically</div>
                        </div>`;
                }
                return;
            }

            const nowIdx = (currentQueueIndex >= 0 && currentQueueIndex < queueList.length) ? currentQueueIndex : 0;
            const nowSong = queueList[nowIdx];

            // 1. NOW PLAYING ROW (Matches user reference image)
            if (nowCardEl && nowSong) {
                const nowVid = nowSong.id || nowSong.videoId || '';
                const nowFb = nowVid ? `https://i.ytimg.com/vi/${nowVid}/hqdefault.jpg` : 'default_cover.jpg';
                const playerScreenCover = document.getElementById('cover-art')?.src;
                const nowThumb = (playerScreenCover && playerScreenCover.startsWith('http') && !playerScreenCover.includes('default_cover.jpg'))
                    ? playerScreenCover
                    : (typeof getCoverUrl === 'function' ? getCoverUrl(`${nowSong.title} ${nowSong.artist}`, nowSong.cover || '', nowVid) : (nowSong.cover || nowFb));
                const isExplicit = Boolean(nowSong.isExplicit || nowSong.explicit || /\b(explicit|dirty|uncensored)\b/i.test(nowSong.title));

                const item = document.createElement('div');
                item.className = 'pq-item pq-now-playing-item';
                item.innerHTML = `
                    <img src="${nowThumb}" class="pq-item-cover" alt="Cover" onerror="if(this.src!=='${nowFb}'){this.src='${nowFb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                    <div class="pq-item-info">
                        <div class="pq-item-title-row">
                            ${isExplicit ? '<span class="pq-explicit-badge">E</span>' : ''}
                            <span class="pq-item-title" title="${escapeHtml(nowSong.title)}">${escapeHtml(nowSong.title)}</span>
                        </div>
                        <div class="pq-item-artist" title="${escapeHtml(nowSong.artist)}">${escapeHtml(nowSong.artist)}</div>
                    </div>
                    <div class="pq-item-actions">
                        <div class="pq-live-eq ${isAudioPlaying ? '' : 'paused'}" title="${isAudioPlaying ? 'Playing' : 'Paused'}">
                            <span class="pq-live-eq-bar"></span>
                            <span class="pq-live-eq-bar"></span>
                            <span class="pq-live-eq-bar"></span>
                            <span class="pq-live-eq-bar"></span>
                        </div>
                        <button class="pq-item-btn pq-now-clear-btn" title="Clear upcoming queue">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                        </button>
                    </div>
                `;

                // Clicking row toggles playback, clicking clear button clears upcoming
                item.addEventListener('click', (e) => {
                    if (e.target.closest('.pq-now-clear-btn')) {
                        e.stopPropagation();
                        if (queueList.length > nowIdx + 1) {
                            queueList.splice(nowIdx + 1);
                            renderQueue();
                            if (typeof showToast === 'function') showToast('Upcoming queue cleared 🧹');
                        }
                        return;
                    }
                    if (typeof playPauseBtn !== 'undefined' && playPauseBtn) {
                        playPauseBtn.click();
                    }
                });

                nowCardEl.appendChild(item);
            }

            // 2. UPCOMING TRACKS LIST
            if (upcomingListEl) {
                window._pqDragIndex = null;
                const startIndex = nowIdx + 1;
                const totalUpcoming = queueList.length - startIndex;

                if (totalUpcoming <= 0) {
                    const emptyUpcoming = document.createElement('div');
                    emptyUpcoming.className = 'pq-empty-state';
                    if (window._isQueueLoading) {
                        emptyUpcoming.innerHTML = `
                            <div class="pq-loading-spinner" style="width:24px;height:24px;border:2px solid rgba(255,255,255,0.15);border-top-color:#fff;border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto 12px auto;"></div>
                            <div class="pq-empty-title">Curating upcoming tracks...</div>
                            <div class="pq-empty-desc">Finding tracks matching your current vibe</div>
                        `;
                    } else {
                        emptyUpcoming.innerHTML = `
                            <div class="pq-empty-title">No upcoming songs</div>
                            <div class="pq-empty-desc">${isSongLoaded ? 'AutoPlay will recommend similar music soon...' : 'Add songs to queue or enable AutoPlay'}</div>
                            ${isSongLoaded ? '<button class="pq-retry-btn" onclick="retryPopulateQueue()" style="margin-top:14px;padding:8px 18px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);border-radius:20px;color:#fff;font-size:0.8rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:all 0.2s ease;">✦ Discover similar songs</button>' : ''}
                        `;
                    }
                    upcomingListEl.appendChild(emptyUpcoming);
                } else {
                    for (let idx = startIndex; idx < queueList.length; idx++) {
                        const song = queueList[idx];
                        const songVid = song.id || song.videoId || '';
                        const songFb = songVid ? `https://i.ytimg.com/vi/${songVid}/hqdefault.jpg` : 'default_cover.jpg';
                        const thumb = (typeof getCoverUrl === 'function') ? getCoverUrl(`${song.title} ${song.artist}`, song.cover || '', songVid) : (song.cover || songFb);
                        const isExplicit = Boolean(song.isExplicit || song.explicit || /\b(explicit|dirty|uncensored)\b/i.test(song.title));

                        const row = document.createElement('div');
                        row.className = 'pq-item';
                        row.setAttribute('draggable', 'true');
                        row.setAttribute('data-idx', idx);

                        row.innerHTML = `
                            <span class="pq-drag-handle" title="Drag to reorder">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                    <path d="M4 9h16v2H4zm0 4h16v2H4z"/>
                                </svg>
                            </span>
                            <img src="${thumb}" class="pq-item-cover" alt="Cover" onerror="if(this.src!=='${songFb}'){this.src='${songFb}';}else{this.onerror=null;this.src='default_cover.jpg';}">
                            <div class="pq-item-info">
                                <div class="pq-item-title-row">
                                    ${isExplicit ? '<span class="pq-explicit-badge">E</span>' : ''}
                                    <span class="pq-item-title" title="${escapeHtml(song.title)}">${escapeHtml(song.title)}</span>
                                </div>
                                <div class="pq-item-artist" title="${escapeHtml(song.artist)}">${escapeHtml(song.artist)}</div>
                            </div>
                            <div class="pq-item-actions">
                                <button class="pq-item-btn pq-remove-btn" data-idx="${idx}" title="Remove from queue">
                                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                                    </svg>
                                </button>
                            </div>
                        `;

                        // Drag & drop reorder events
                        row.addEventListener('dragstart', (e) => {
                            window._pqDragIndex = idx;
                            row.classList.add('dragging');
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', idx.toString());
                        });

                        row.addEventListener('dragover', (e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (window._pqDragIndex !== null && window._pqDragIndex !== idx) {
                                row.classList.add('drag-over');
                            }
                        });

                        row.addEventListener('dragleave', () => {
                            row.classList.remove('drag-over');
                        });

                        row.addEventListener('drop', (e) => {
                            e.preventDefault();
                            row.classList.remove('drag-over');
                            row.classList.remove('dragging');
                            const fromIdx = window._pqDragIndex !== null ? window._pqDragIndex : parseInt(e.dataTransfer.getData('text/plain'), 10);
                            const toIdx = idx;

                            if (!isNaN(fromIdx) && fromIdx !== toIdx && fromIdx > nowIdx && toIdx > nowIdx) {
                                const [moved] = queueList.splice(fromIdx, 1);
                                queueList.splice(toIdx, 0, moved);
                                renderQueue();
                                if (typeof showToast === 'function') showToast('Queue reordered 🎵');
                            }
                            window._pqDragIndex = null;
                        });

                        row.addEventListener('dragend', () => {
                            row.classList.remove('dragging');
                            row.classList.remove('drag-over');
                            document.querySelectorAll('.pq-item').forEach(c => c.classList.remove('drag-over', 'dragging'));
                            window._pqDragIndex = null;
                        });

                        // Click to remove or click to play
                        row.addEventListener('click', (e) => {
                            const removeBtn = e.target.closest('.pq-remove-btn');
                            if (removeBtn) {
                                e.stopPropagation();
                                queueList.splice(idx, 1);
                                renderQueue();
                                if (typeof showToast === 'function') showToast('Removed from queue');
                                return;
                            }
                            if (e.target.closest('.pq-drag-handle')) {
                                return;
                            }
                            playQueueIndex(idx);
                        });

                        upcomingListEl.appendChild(row);
                    }
                }
            }
        }
        
        // Clear Queue Header Button
        document.getElementById('queue-header-clear-btn')?.addEventListener('click', () => {
            if(queueList.length <= 1) return;
            const currentSong = queueList[currentQueueIndex];
            queueList.splice(0, queueList.length);
            if(currentSong) {
                queueList.push(currentSong);
                currentQueueIndex = 0;
            }
            renderQueue();
        });

        // ── QUEUE CONTROL BUTTONS SYNC (Apple & BitChord Spec) ──
        function updateQueueControlsState() {
            const qShuffleBtn = document.getElementById('queue-shuffle-btn');
            const qRepeatBtn = document.getElementById('queue-repeat-btn');
            const qAutoplayBtn = document.getElementById('queue-autoplay-btn');

            const pqShuffle = document.getElementById('pq-capsule-shuffle');
            const pqRepeat = document.getElementById('pq-capsule-repeat');
            const pqAutoplay = document.getElementById('pq-capsule-autoplay');

            if (qShuffleBtn) qShuffleBtn.classList.toggle('active', isShuffled);
            if (pqShuffle) pqShuffle.classList.toggle('active', isShuffled);

            if (qRepeatBtn) {
                qRepeatBtn.classList.remove('active', 'repeat-one');
                if (repeatMode === 1) {
                    qRepeatBtn.classList.add('active');
                } else if (repeatMode === 2) {
                    qRepeatBtn.classList.add('active', 'repeat-one');
                }
            }
            if (pqRepeat) {
                pqRepeat.classList.toggle('active', repeatMode > 0);
            }

            const apt = document.getElementById('autoplay-toggle');
            const isAutoplay = apt ? apt.checked : true;
            if (qAutoplayBtn) qAutoplayBtn.classList.toggle('active', isAutoplay);
            if (pqAutoplay) pqAutoplay.classList.toggle('active', isAutoplay);
        }
        window.updateQueueControlsState = updateQueueControlsState;

        window.toggleAutoPlay = function(e) {
            if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
            const apt = document.getElementById('autoplay-toggle');
            if (apt) {
                apt.checked = !apt.checked;
                apt.dispatchEvent(new Event('change'));
            }
            updateQueueControlsState();
        };

        // Register queue controls click listeners directly (no dependency on legacy toolbar IDs)
        document.getElementById('queue-shuffle-btn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof window.toggleShuffle === 'function') window.toggleShuffle();
        });

        document.getElementById('queue-repeat-btn')?.addEventListener('click', (e) => {
            window.cycleRepeatMode(e);
        });

        document.getElementById('queue-autoplay-btn')?.addEventListener('click', (e) => {
            window.toggleAutoPlay(e);
        });

        // ── YOUTUBE MUSIC ACCOUNT SYNC LOGIC ──
        const syncDot = document.getElementById('sync-status-dot');
        const syncText = document.getElementById('sync-status-text');
        const syncForm = document.getElementById('sync-form-container');
        const unsyncForm = document.getElementById('unsync-container');
        const syncHeadersInput = document.getElementById('sync-headers-input');
        const syncBtn = document.getElementById('sync-btn');
        const unsyncBtn = document.getElementById('unsync-btn');

        // Tab switching logic
        const tabBtnBookmark = document.getElementById('tab-btn-bookmark');
        const tabBtnPopup = document.getElementById('tab-btn-popup');
        const panelBookmark = document.getElementById('sync-method-bookmark-panel');
        const panelPopup = document.getElementById('sync-method-popup-panel');
        const startGoogleLoginBtn = document.getElementById('start-google-login-btn');
        const loginPopupStatus = document.getElementById('login-popup-status');

        tabBtnBookmark?.addEventListener('click', () => {
            tabBtnBookmark.classList.add('active');
            tabBtnBookmark.style.background = 'rgba(255,255,255,0.08)';
            tabBtnBookmark.style.color = 'white';
            if (tabBtnPopup) {
                tabBtnPopup.classList.remove('active');
                tabBtnPopup.style.background = 'transparent';
                tabBtnPopup.style.color = 'rgba(255,255,255,0.6)';
            }
            if (panelBookmark) panelBookmark.style.display = 'flex';
            if (panelPopup) panelPopup.style.display = 'none';
        });

        tabBtnPopup?.addEventListener('click', () => {
            tabBtnPopup.classList.add('active');
            tabBtnPopup.style.background = 'rgba(255,255,255,0.08)';
            tabBtnPopup.style.color = 'white';
            if (tabBtnBookmark) {
                tabBtnBookmark.classList.remove('active');
                tabBtnBookmark.style.background = 'transparent';
                tabBtnBookmark.style.color = 'rgba(255,255,255,0.6)';
            }
            if (panelPopup) panelPopup.style.display = 'flex';
            if (panelBookmark) panelBookmark.style.display = 'none';
        });

        // 1-Click Interactive Google Sign-in Handler
        let loginPollTimer = null;
        startGoogleLoginBtn?.addEventListener('click', async () => {
            startGoogleLoginBtn.disabled = true;
            const originalHtml = startGoogleLoginBtn.innerHTML;
            startGoogleLoginBtn.innerHTML = `
                <div class="loader-spinner" style="width:16px;height:16px;border:2px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;animation:spin 0.8s linear infinite;"></div>
                Opening Login Window...
            `;
            if (loginPopupStatus) {
                loginPopupStatus.style.display = 'block';
                loginPopupStatus.style.color = '#ff9500';
                loginPopupStatus.textContent = '⏳ Google sign-in window launched. Please sign in with your account...';
            }

            try {
                const res = await fetch('/api/auth/start_login', { method: 'POST' });
                const startData = await res.json();
                
                if (startData.status === 'started' || startData.status === 'in_progress') {
                    // Poll status every 1500ms
                    if (loginPollTimer) clearInterval(loginPollTimer);
                    loginPollTimer = setInterval(async () => {
                        try {
                            const pollRes = await fetch('/api/auth/login_poll');
                            const pollData = await pollRes.json();
                            
                            if (pollData.status === 'in_progress') {
                                if (loginPopupStatus) {
                                    loginPopupStatus.textContent = pollData.message || '⏳ Waiting for you to complete sign-in in the popup window...';
                                }
                            } else if (pollData.status === 'success') {
                                clearInterval(loginPollTimer);
                                loginPollTimer = null;
                                if (loginPopupStatus) {
                                    loginPopupStatus.style.color = '#28cd41';
                                    loginPopupStatus.textContent = '🎉 Successfully authenticated with YouTube Music!';
                                }
                                showToast(`Welcome, ${pollData.user?.name || 'User'}! YouTube Music connected.`);
                                await checkSyncStatus();
                                try { await fetch('/api/sync_library', {method: 'POST'}); } catch(e){}
                                if (typeof fetchLibraryData === 'function') await fetchLibraryData();
                                loadTrendingFeeds();
                                startGoogleLoginBtn.disabled = false;
                                startGoogleLoginBtn.innerHTML = originalHtml;
                            } else if (pollData.status === 'manual_required') {
                                clearInterval(loginPollTimer);
                                loginPollTimer = null;
                                if (loginPopupStatus) {
                                    loginPopupStatus.style.color = '#ff9500';
                                    loginPopupStatus.textContent = pollData.message || 'Direct desktop window unavailable. Please use the 1-Click Bookmarklet.';
                                }
                                showToast('💡 Direct desktop window unavailable. Switched to Bookmarklet sync.');
                                startGoogleLoginBtn.disabled = false;
                                startGoogleLoginBtn.innerHTML = originalHtml;
                                if (tabBtnBookmark) tabBtnBookmark.click();
                            } else if (pollData.status === 'cancelled') {
                                clearInterval(loginPollTimer);
                                loginPollTimer = null;
                                if (loginPopupStatus) {
                                    loginPopupStatus.style.color = '#ff476d';
                                    loginPopupStatus.textContent = '⚠️ Sign-in was cancelled or the window was closed.';
                                }
                                showToast('⚠️ Sign-in cancelled.');
                                startGoogleLoginBtn.disabled = false;
                                startGoogleLoginBtn.innerHTML = originalHtml;
                            } else if (pollData.status === 'error') {
                                clearInterval(loginPollTimer);
                                loginPollTimer = null;
                                if (loginPopupStatus) {
                                    loginPopupStatus.style.color = '#ff476d';
                                    loginPopupStatus.textContent = `❌ ${pollData.error || 'Authentication failed.'}`;
                                }
                                showToast(`❌ Error: ${pollData.error || 'Sign-in failed'}`);
                                startGoogleLoginBtn.disabled = false;
                                startGoogleLoginBtn.innerHTML = originalHtml;
                            }
                        } catch (pErr) {
                            console.error('Polling error:', pErr);
                        }
                    }, 1500);
                } else if (startData.status === 'manual_required') {
                    if (loginPopupStatus) {
                        loginPopupStatus.style.display = 'block';
                        loginPopupStatus.style.color = '#ff9500';
                        loginPopupStatus.textContent = startData.message || 'Direct desktop window unavailable in cloud mode. Switched to 1-Click Bookmarklet.';
                    }
                    showToast('💡 Please use the 1-Click Bookmarklet to sync.');
                    startGoogleLoginBtn.disabled = false;
                    startGoogleLoginBtn.innerHTML = originalHtml;
                    if (tabBtnBookmark) tabBtnBookmark.click();
                } else {
                    showToast('⚠️ Could not open login window: ' + (startData.message || 'Unknown error'));
                    startGoogleLoginBtn.disabled = false;
                    startGoogleLoginBtn.innerHTML = originalHtml;
                }
            } catch (err) {
                console.error('Login start error:', err);
                showToast('⚠️ Network error connecting to backend.');
                startGoogleLoginBtn.disabled = false;
                startGoogleLoginBtn.innerHTML = originalHtml;
            }
        });

        async function checkSyncStatus() {
            try {
                const res = await fetch('/api/auth/status');
                const data = await res.json();
                const hasClientYtm = localStorage.getItem('axio_user_session') === 'ytm' || !!localStorage.getItem('axio_ytm_cookie');
                if (data.synced && hasClientYtm) {
                    if (syncDot) syncDot.style.background = '#28cd41'; // Green
                    const userGreeting = data.user && data.user.name ? `Synced as ${data.user.name} (${data.user.handle || 'YouTube Music'})` : 'Synced with your YouTube Music Account!';
                    if (syncText) syncText.textContent = userGreeting;
                    if (syncForm) syncForm.style.display = 'none';
                    if (unsyncForm) unsyncForm.style.display = 'flex';
                } else if (data.synced && !hasClientYtm) {
                    if (syncDot) syncDot.style.background = '#ff476d';
                    if (syncText) syncText.textContent = 'Running in Guest Mode — Sign in to link your YTM library';
                    if (syncForm) syncForm.style.display = 'flex';
                    if (unsyncForm) unsyncForm.style.display = 'none';
                } else {
                    const savedCookie = localStorage.getItem('axio_ytm_cookie');
                    if (savedCookie) {
                        try {
                            const restoreRes = await fetch('/api/sync_bookmark', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ cookie: savedCookie })
                            });
                            const restoreData = await restoreRes.json();
                            if (restoreData.status === 'success') {
                                if (syncDot) syncDot.style.background = '#28cd41';
                                const userGreeting = restoreData.user && restoreData.user.name ? `Synced as ${restoreData.user.name} (${restoreData.user.handle || 'YouTube Music'})` : 'Synced with your YouTube Music Account!';
                                if (syncText) syncText.textContent = userGreeting;
                                if (syncForm) syncForm.style.display = 'none';
                                if (unsyncForm) unsyncForm.style.display = 'flex';
                                return;
                            }
                        } catch(re) {}
                    }
                    if (syncDot) syncDot.style.background = '#ff476d'; // Red/Rose
                    if (syncText) syncText.textContent = 'Running in Guest Mode (Anonymous)';
                    if (syncForm) syncForm.style.display = 'flex';
                    if (unsyncForm) unsyncForm.style.display = 'none';
                }
            } catch(e) {
                console.error("Error checking sync status:", e);
            }
        }
        window.checkSyncStatus = checkSyncStatus;

        syncBtn?.addEventListener('click', async () => {
            const headersVal = syncHeadersInput?.value?.strip ? syncHeadersInput.value.strip() : syncHeadersInput?.value?.trim();
            if (!headersVal) {
                showToast("⚠️ Please paste your raw browser headers first!");
                return;
            }

            syncBtn.disabled = true;
            const originalText = syncBtn.textContent;
            syncBtn.textContent = '⚡ Syncing account...';

            try {
                const res = await fetch('/api/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ headers: headersVal })
                });
                const data = await res.json();
                if (data.status === 'success') {
                    try {
                        localStorage.setItem('axio_user_session', 'ytm');
                        localStorage.setItem('axio_login_dismissed', 'true');
                    } catch(e){}
                    window.isYtmSynced = true;
                    showToast("Account Synced! Syncing Library...");
                    try { await fetch('/api/sync_library', {method: 'POST'}); } catch(e){}
                    if (syncHeadersInput) syncHeadersInput.value = '';
                    await checkSyncStatus();
                    if(typeof fetchLibraryData === 'function') await fetchLibraryData();
                    loadTrendingFeeds(); // Reload personalized home sections
                    showToast("Library Synced Successfully!");
                } else {
                    showToast("⚠️ Sync failed: " + (data.message || "Invalid headers."));
                }
            } catch(e) {
                showToast("⚠️ Network error while syncing.");
            } finally {
                syncBtn.disabled = false;
                syncBtn.textContent = originalText;
            }
        });

        unsyncBtn?.addEventListener('click', async () => {
            if (!confirm("Are you sure you want to disconnect your YouTube Music account?")) return;

            try {
                localStorage.removeItem('axio_ytm_cookie');
                localStorage.setItem('axio_user_session', 'guest');
                window.isYtmSynced = false;
                const res = await fetch('/api/unsync', { method: 'POST' });
                const data = await res.json();
                showToast("☁️ Account Disconnected!");
                await checkSyncStatus();
                loadTrendingFeeds(); // Reload standard trending feed
            } catch(e) {
                showToast("⚠️ Failed to disconnect account.");
            }
        });

        // ── 1-CLICK BOOKMARKLET REDIRECT HANDLER ──
        if (window.location.hash.startsWith('#sync_cookie=')) {
            const cookieVal = decodeURIComponent(window.location.hash.replace('#sync_cookie=', ''));
            window.history.replaceState("", document.title, window.location.pathname + window.location.search);
            
            const overlay = document.createElement('div');
            overlay.style.position = 'fixed';
            overlay.style.top = '0';
            overlay.style.left = '0';
            overlay.style.width = '100vw';
            overlay.style.height = '100vh';
            overlay.style.background = 'rgba(10, 10, 12, 0.96)';
            overlay.style.backdropFilter = 'blur(30px)';
            overlay.style.webkitBackdropFilter = 'blur(30px)';
            overlay.style.zIndex = '999999';
            overlay.style.display = 'flex';
            overlay.style.flexDirection = 'column';
            overlay.style.alignItems = 'center';
            overlay.style.justifyContent = 'center';
            overlay.style.color = 'white';
            overlay.style.fontFamily = 'system-ui, -apple-system, sans-serif';
            overlay.style.textAlign = 'center';
            overlay.style.padding = '20px';
            
            overlay.innerHTML = `
                <div style="font-size: 3.5rem; margin-bottom: 24px;">⚡</div>
                <div style="font-size: 1.5rem; font-weight: 700; margin-bottom: 12px; letter-spacing:-0.5px;">Syncing with YouTube Music...</div>
                <div style="font-size: 0.95rem; color: rgba(255,255,255,0.6);" id="sync-overlay-status">Verifying secure credentials...</div>
            `;
            document.body.appendChild(overlay);
            
            fetch('/api/sync_bookmark', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cookie: cookieVal })
            })
            .then(res => res.json())
            .then(data => {
                if (data.status === 'success') {
                    // Persist for seamless auto-reconnect across Render deploys & restarts
                    localStorage.setItem('axio_ytm_cookie', cookieVal);
                    localStorage.setItem('axio_user_session', 'ytm');
                    localStorage.setItem('axio_login_dismissed', 'true');
                    // Alert other tabs (like the main streamer tab) to auto-reload feeds
                    localStorage.setItem('ytm_sync_trigger', Date.now());
                    
                    overlay.innerHTML = `
                        <div style="font-size: 3.5rem; margin-bottom: 24px;">🎉</div>
                        <div style="font-size: 1.6rem; font-weight: 700; color: #28cd41; margin-bottom: 12px; letter-spacing:-0.5px;">Sync Successful!</div>
                        <div style="font-size: 0.95rem; color: rgba(255,255,255,0.8); margin-bottom: 24px; max-width:400px; line-height:1.5;">Your personalized YouTube Music recommendations and Up Next queue have been successfully activated!</div>
                        <button onclick="window.close(); setTimeout(function(){ window.location.href='/'; }, 300);" style="padding: 12px 28px; background: #28cd41; color: white; border: none; border-radius: 12px; font-weight: 700; font-size:0.95rem; cursor: pointer; box-shadow: 0 4px 15px rgba(40,205,65,0.3);">Go to AxioTune</button>
                    `;
                } else {
                    overlay.innerHTML = `
                        <div style="font-size: 3.5rem; margin-bottom: 24px;">❌</div>
                        <div style="font-size: 1.6rem; font-weight: 700; color: #ff476d; margin-bottom: 12px; letter-spacing:-0.5px;">Sync Failed</div>
                        <div style="font-size: 0.95rem; color: rgba(255,255,255,0.8); margin-bottom: 24px; max-width:400px; line-height:1.5;">${data.message}</div>
                        <button onclick="document.body.removeChild(this.parentNode);" style="padding: 12px 28px; background: rgba(255,255,255,0.1); color: white; border: none; border-radius: 12px; font-weight: 700; font-size:0.95rem; cursor: pointer;">Go to Streamer</button>
                    `;
                }
            })
            .catch(err => {
                overlay.innerHTML = `
                    <div style="font-size: 3.5rem; margin-bottom: 24px;">❌</div>
                    <div style="font-size: 1.6rem; font-weight: 700; color: #ff476d; margin-bottom: 12px; letter-spacing:-0.5px;">Connection Error</div>
                    <div style="font-size: 0.95rem; color: rgba(255,255,255,0.8); margin-bottom: 24px; max-width:400px; line-height:1.5;">Could not communicate with the local server. Make sure AxioTune is running.</div>
                    <button onclick="document.body.removeChild(this.parentNode);" style="padding: 12px 28px; background: rgba(255,255,255,0.1); color: white; border: none; border-radius: 12px; font-weight: 700; font-size:0.95rem; cursor: pointer;">Close</button>
                `;
            });
        }

        function initSyncBookmarklet() {
            const links = document.querySelectorAll('.sync-bookmarklet-link, #sync-bookmarklet-link, #login-bookmarklet-link, #mandatory-bookmarklet-link');
            if (!links || links.length === 0) return;
            const origin = window.location.origin;
            const js = `(function(){if(window.location.host.indexOf('music.youtube.com')===-1){alert('\\uD83D\\uDC49 Pehle music.youtube.com kholiye aur login karke fir click karein!');return;}var c=document.cookie||'';if(!c||c.indexOf('SAPISID')===-1){alert('\\u26A0\\uFE0F Aap YouTube Music par logged in nahi hain! Pehle music.youtube.com par Google se sign in karein, fir is bookmark par click karein.');return;}window.open('${origin}/#sync_cookie='+encodeURIComponent(c),'_blank');})();`;
            links.forEach(link => {
                link.href = `javascript:${js}`;
            });
        }
        window.initSyncBookmarklet = initSyncBookmarklet;

        initSyncBookmarklet();

        // Initialize sync status check
        checkSyncStatus();

        // Initialize Live Feeds on Startup
        loadTrendingFeeds();
        document.getElementById('create-playlist-btn')?.addEventListener('click', () => {
            const input = document.getElementById('new-playlist-input');
            const name = input.value.trim();
            if (!name) return;
            const pls = getPlaylists();
            pls.unshift({ name, songs: [] });
            savePlaylists(pls);
            input.value = '';
            renderPlaylists();
            showToast('Playlist created!');
        });
        document.getElementById('new-playlist-input')?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') document.getElementById('create-playlist-btn').click();
        });

        renderPlaylists();

        // Cross-tab auto-refresh listener
        window.addEventListener('storage', (e) => {
            if (e.key === 'ytm_sync_trigger') {
                checkSyncStatus();
                loadTrendingFeeds();
                renderPlaylists();
                showToast("☁️ YouTube Music account synced successfully!");
            }
        });

        // ── Song Context Menu Logic (Uiverse HetPatel69 nervous-treefrog-70) ──
        const contextMenu = document.getElementById('song-context-menu');
        let currentContextQuery = null;

        window.openSongContextMenu = function(e, query) {
            if (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
            }
            currentContextQuery = query;
            if (!contextMenu) return;
            
            // Positioning the menu fixed within viewport
            const triggerEl = e ? e.currentTarget : null;
            let targetRect;
            if (triggerEl && triggerEl.getBoundingClientRect) {
                targetRect = triggerEl.getBoundingClientRect();
            } else if (e && typeof e.clientX === 'number') {
                targetRect = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY };
            } else {
                targetRect = { left: window.innerWidth / 2 - 100, right: window.innerWidth / 2 + 100, top: 120, bottom: 120 };
            }

            const menuWidth = 215;
            const menuHeight = 270;
            
            let left = targetRect.left;
            let top = targetRect.bottom + 6;
            
            // Collision detection with viewport edges
            if (left + menuWidth > window.innerWidth - 12) {
                left = window.innerWidth - menuWidth - 12;
            }
            if (left < 10) left = 10;
            
            if (top + menuHeight > window.innerHeight - 12) {
                top = Math.max(10, targetRect.top - menuHeight - 6);
            }
            
            contextMenu.style.left = `${Math.round(left)}px`;
            contextMenu.style.top = `${Math.round(top)}px`;
            
            contextMenu.classList.remove('hidden-context-menu', 'is-closing');
        };

        window.closeSongContextMenu = function() {
            if (!contextMenu || contextMenu.classList.contains('hidden-context-menu')) return;
            contextMenu.classList.add('is-closing');
            setTimeout(() => {
                contextMenu.classList.add('hidden-context-menu');
                contextMenu.classList.remove('is-closing');
            }, 140);
        };

        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (contextMenu && !contextMenu.classList.contains('hidden-context-menu') && 
                !contextMenu.contains(e.target) && !e.target.closest('.ptr-more-btn, .song-options-btn, .lib-track-btn')) {
                window.closeSongContextMenu();
            }
        });

        // Close menu on Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                window.closeSongContextMenu();
                window.closePlaylistAddModal();
            }
        });

        // Open context menu from the full-screen player cover
        window.openSongContextMenuFromPlayer = function(e) {
            if (e) {
                if (e.preventDefault) e.preventDefault();
                if (e.stopPropagation) e.stopPropagation();
            }
            const title = document.getElementById('track-title')?.textContent || '';
            const artist = document.getElementById('track-artist')?.textContent || '';
            const query = `${title} ${artist}`.trim();
            if (!query || query === 'Apple Music Ready to stream' || query === 'AxioTune Ready to stream') return;
            openSongContextMenu(e, query);
        };

        document.querySelectorAll('#song-context-menu .context-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const action = btn.getAttribute('data-action');
                window.closeSongContextMenu();
                
                if (!currentContextQuery) return;
                
                if (action === 'play-next' || action === 'add-to-queue' || action === 'like' || action === 'add-to-playlist' || action === 'download' || action === 'share' || action === 'go-to-artist') {
                    if (action === 'play-next') showToast('Adding to Play Next...');
                    else if (action === 'add-to-queue') showToast('Adding to Queue...');
                    else if (action === 'download') showToast('Starting Download...');
                    else if (action === 'go-to-artist') showToast('Finding Artist...');
                    
                    try {
                        const res = await fetch(`/api/search?q=${encodeURIComponent(currentContextQuery)}`);
                        if (res.ok) {
                            const raw = await res.json();
                            const data = Array.isArray(raw) ? raw[0] : raw;
                            if (!data || !data.id) {
                                showToast('Track not found');
                                return;
                            }
                            const songObj = {
                                title: data.title,
                                artist: data.uploader || 'Unknown Artist',
                                cover: data.thumbnail || '',
                                thumbnail: data.thumbnail || '',
                                query: currentContextQuery,
                                id: data.id,
                                videoId: data.id
                            };
                            
                            if (action === 'play-next') {
                                if (queueList.length === 0) {
                                    queueList.push(songObj);
                                    currentQueueIndex = 0;
                                } else {
                                    const insertIdx = Math.max(0, Math.min(queueList.length, currentQueueIndex + 1));
                                    queueList.splice(insertIdx, 0, songObj);
                                }
                                window._preserveQueue = true;
                                showToast('Added to Play Next');
                                renderQueue();
                            } else if (action === 'add-to-queue') {
                                queueList.push(songObj);
                                if (currentQueueIndex < 0) currentQueueIndex = 0;
                                window._preserveQueue = true;
                                showToast('Added to Queue');
                                renderQueue();
                            } else if (action === 'like') {
                                toggleLike(songObj);
                            } else if (action === 'download') {
                                await downloadAndSaveSong(songObj, true);
                            } else if (action === 'add-to-playlist') {
                                openAddToPlaylistPopup(songObj);
                            } else if (action === 'share') {
                                const shareUrl = window.location.origin + window.location.pathname + '?s=' + data.id;
                                navigator.clipboard.writeText(shareUrl);
                                showToast('Song link copied to clipboard!');
                            } else if (action === 'go-to-artist') {
                                const artRes = await fetch(`/api/artist_from_song?id=${data.id}`);
                                const artData = await artRes.json();
                                if (artData.status === 'success') {
                                    showArtistPage(artData.browseId);
                                } else {
                                    showToast('Could not find artist profile.');
                                }
                            }
                        }
                    } catch(err) {
                        showToast('Failed to process action');
                    }
                }
            });
        });

// --- Top Right Controls & Document PiP MiniPlayer Logic ---
document.addEventListener('DOMContentLoaded', () => {
    // 1. Volume Control
    const volumeSlider = document.getElementById('volume-slider');
    const volumeMuteBtn = document.getElementById('volume-mute-btn');
    if (volumeSlider) {
        // Initialize volume
        audioPlayer.volume = 1;
        
        volumeSlider.addEventListener('input', (e) => {
            audioPlayer.volume = e.target.value;
            if (audioPlayer.volume === 0) {
                volumeMuteBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';
            } else {
                volumeMuteBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
            }
        });

        volumeMuteBtn.addEventListener('click', () => {
            if (audioPlayer.volume > 0) {
                window.lastVolume = audioPlayer.volume;
                audioPlayer.volume = 0;
                volumeSlider.value = 0;
            } else {
                audioPlayer.volume = window.lastVolume || 1;
                volumeSlider.value = audioPlayer.volume;
            }
            volumeSlider.dispatchEvent(new Event('input'));
        });
    }

    // 2. PiP MiniPlayer
    const pipBtn = document.getElementById('floating-pip-btn');
    if (pipBtn) {
        pipBtn.addEventListener('click', async () => {
            if (!('documentPictureInPicture' in window)) {
                alert('MiniPlayer (Document PiP) is not supported in your browser. Please use Chrome or Edge v111+ on Desktop.');
                return;
            }
            
            if (window.pipWindow) {
                window.pipWindow.close();
                return;
            }
            
            try {
                const pipWindow = await window.documentPictureInPicture.requestWindow({
                    width: 380,
                    height: 140,
                });
                window.pipWindow = pipWindow;
                
                // Copy stylesheets
                [...document.styleSheets].forEach((styleSheet) => {
                    try {
                        const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
                        const style = document.createElement('style');
                        style.textContent = cssRules;
                        pipWindow.document.head.appendChild(style);
                    } catch (e) {
                        const link = document.createElement('link');
                        link.rel = 'stylesheet';
                        link.type = styleSheet.type;
                        link.media = styleSheet.media;
                        link.href = styleSheet.href;
                        pipWindow.document.head.appendChild(link);
                    }
                });
                
                const currentCover = document.getElementById('cover-art').src || 'default_cover.jpg';
                const currentTitle = document.getElementById('track-title').textContent;
                const currentArtist = document.getElementById('track-artist').textContent;

                pipWindow.document.body.innerHTML = `
                    <div class="pip-container" id="pip-bg" style="background-image: url('${currentCover}')">
                        <div class="pip-blur-overlay"></div>
                        <div class="pip-content">
                            <div class="pip-top-row">
                                <img class="pip-cover" id="pip-cover" src="${currentCover}">
                                <div class="pip-info">
                                    <div class="pip-title" id="pip-title">${currentTitle}</div>
                                    <div class="pip-artist" id="pip-artist">${currentArtist}</div>
                                    <div class="pip-progress-row">
                                        <span id="pip-curr">0:00</span>
                                        <div class="pip-progress-bar-container" id="pip-prog-bg">
                                            <div class="pip-progress-fill" id="pip-prog-fill"></div>
                                        </div>
                                        <span id="pip-dur">0:00</span>
                                    </div>
                                </div>
                            </div>
                            <div class="pip-controls-row">
                                <div class="pip-left-controls">
                                    <button class="pip-btn"><svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg></button>
                                </div>
                                <div class="pip-center-controls">
                                    <button class="pip-btn" id="pip-prev"><svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg></button>
                                    <button class="pip-btn pip-play-btn" id="pip-play">${audioPlayer.paused ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'}</button>
                                    <button class="pip-btn" id="pip-next"><svg viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg></button>
                                </div>
                                <div class="pip-right-controls">
                                    <button class="pip-btn"><svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-6 9H7v-2h7v2zm4-3H7V6h11v2z"/></svg></button>
                                    <button class="pip-btn"><svg viewBox="0 0 24 24"><path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/></svg></button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                
                const pipDoc = pipWindow.document;
                pipDoc.getElementById('pip-play').addEventListener('click', () => document.getElementById('play-pause-btn').click());
                pipDoc.getElementById('pip-prev').addEventListener('click', () => document.getElementById('prev-btn').click());
                pipDoc.getElementById('pip-next').addEventListener('click', () => document.getElementById('next-btn').click());
                
                const pipProgBg = pipDoc.getElementById('pip-prog-bg');
                pipProgBg.addEventListener('click', (e) => {
                    const rect = pipProgBg.getBoundingClientRect();
                    const pos = (e.clientX - rect.left) / rect.width;
                    audioPlayer.currentTime = pos * audioPlayer.duration;
                });

                pipWindow.addEventListener("pagehide", () => {
                    window.pipWindow = null;
                });
                
            } catch (error) {
                console.error('PiP failed', error);
            }
        });
    }
});

// Update PiP window dynamically
function updatePiPState() {
    if (!window.pipWindow) return;
    const pipDoc = window.pipWindow.document;
    
    // Update metadata
    const currentCover = document.getElementById('cover-art').src;
    pipDoc.getElementById('pip-cover').src = currentCover;
    pipDoc.getElementById('pip-bg').style.backgroundImage = `url('${currentCover}')`;
    pipDoc.getElementById('pip-title').textContent = document.getElementById('track-title').textContent;
    pipDoc.getElementById('pip-artist').textContent = document.getElementById('track-artist').textContent;
}

function updatePiPPlayback() {
    if (!window.pipWindow) return;
    const pipDoc = window.pipWindow.document;
    const ap = audioPlayer;
    
    // Update Play/Pause Icon
    pipDoc.getElementById('pip-play').innerHTML = ap.paused ? 
        '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' : 
        '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
}

function updatePiPProgress() {
    if (!window.pipWindow) return;
    const pipDoc = window.pipWindow.document;
    const ap = audioPlayer;
    
    if (ap.duration) {
        pipDoc.getElementById('pip-prog-fill').style.width = (ap.currentTime / ap.duration * 100) + '%';
        pipDoc.getElementById('pip-curr').textContent = formatTime(ap.currentTime);
        pipDoc.getElementById('pip-dur').textContent = formatTime(ap.duration);
    }
}

// Hook into existing events (We need to monkey patch or add listeners where state changes)
const originalAudioPlayer = audioPlayer;
originalAudioPlayer.addEventListener('timeupdate', updatePiPProgress);
originalAudioPlayer.addEventListener('play', updatePiPPlayback);
originalAudioPlayer.addEventListener('pause', updatePiPPlayback);

// Hook into track changes
const observer = new MutationObserver(() => updatePiPState());
observer.observe(document.getElementById('track-title'), { childList: true });
observer.observe(document.getElementById('cover-art'), { attributes: true, attributeFilter: ['src'] });

// Attach gradient update to volume slider
document.addEventListener('DOMContentLoaded', () => {
    const vSlider = document.getElementById('volume-slider');
    if(vSlider) {
        function updateSliderFill() {
            const val = (vSlider.value - vSlider.min) / (vSlider.max - vSlider.min) * 100;
            vSlider.style.background = `linear-gradient(to right, #ffffff ${val}%, rgba(255, 255, 255, 0.2) ${val}%)`;
        }
        vSlider.addEventListener('input', updateSliderFill);
        // initial fill
        updateSliderFill();
    }
});

// --- LYRICS ANIMATION STYLE SETTINGS CONTROLLER ---



// --- LYRICS ANIMATION STYLE SETTINGS CONTROLLER ---
var defaultLyricsSettings = {
    lineBounce: false,
    bounceAmplitude: 0,
    glowIntensity: 35,
    fillSmoothness: 20
};

function getLyricsSettings() {
    const fallbackDefaults = (typeof defaultLyricsSettings !== 'undefined' && defaultLyricsSettings)
        ? defaultLyricsSettings
        : { lineBounce: false, bounceAmplitude: 0, glowIntensity: 35, fillSmoothness: 20 };
    try {
        const saved = localStorage.getItem('axiotune_lyrics_settings');
        if (!saved) return { ...fallbackDefaults };
        const parsed = JSON.parse(saved);
        // Automatically migrate old legacy defaults (100, 100, 8) to new calibrated defaults (0, 35, 20)
        if (parsed.bounceAmplitude === 100 && parsed.glowIntensity === 100 && parsed.fillSmoothness === 8) {
            const upgraded = { ...fallbackDefaults };
            saveLyricsSettings(upgraded);
            return upgraded;
        }
        return { ...fallbackDefaults, ...parsed };
    } catch(e) {
        return { ...fallbackDefaults };
    }
}

function saveLyricsSettings(settings) {
    try {
        localStorage.setItem('axiotune_lyrics_settings', JSON.stringify(settings));
    } catch(e) {}
}

function applyLyricsAnimationSettings(settings) {
    const s = settings || getLyricsSettings();
    const root = document.documentElement;

    // Preserve BetterLyrics/Unison built-in word bounce/wave untouched; line-level extra bounce removed
    root.style.setProperty('--lrc-bounce-scale', '1.000');
    root.style.setProperty('--lrc-bounce-y', '0px');

    const transitionMode = (typeof appSettings !== 'undefined' && appSettings?.lyricsTransition) || root.dataset.lyricsTransition || 'cinematic';
    const transitionBaseScale = transitionMode === 'spring' ? 0.97 : transitionMode === 'slide' ? 0.965 : transitionMode === 'cinematic' ? 0.968 : 0.96;
    root.style.setProperty('--axio-lrc-transition-scale', transitionBaseScale.toFixed(3));

    root.style.setProperty('--axio-lrc-animate-scale', '0');
    root.style.setProperty('--axio-lrc-animate-wobble', '1');
    root.style.setProperty('--axio-lrc-active-scale', '1');
    root.style.setProperty('--axio-lrc-wave-peak', 'translateY(-0.045em)');
    root.style.setProperty('--axio-lrc-wave-settle', 'translateY(-0.015em)');
    root.style.setProperty('--axio-lrc-wobble-from', 'scaleX(1)');
    root.style.setProperty('--axio-lrc-wobble-peak', 'translateX(0.025em) scaleX(1.014)');
    root.style.setProperty('--axio-lrc-wobble-settle', 'translateX(0) scaleX(1)');
    root.style.setProperty('--axio-lrc-wobble-to', 'scaleX(1)');

    // Glow Intensity + Neon Glow Preset -> unified radiant word & line glow
    const isGlowStyle = (typeof appSettings !== 'undefined' && appSettings?.lyricsStyle === 'glow');
    const rawGlowPct = (s.glowIntensity !== undefined ? s.glowIntensity : 35) / 100;
    const glowPct = isGlowStyle ? Math.max(0.65, rawGlowPct) : rawGlowPct;
    const remFrom = glowPct > 0.01 ? (0.35 + glowPct * 0.95) : 0;
    const remTo = glowPct > 0.01 ? (remFrom * 0.55) : 0;
    const glowAlpha = Math.min(1, 0.4 + 0.45 * glowPct);

    root.style.setProperty('--lrc-glow-radius', glowPct > 0.01 ? `${Math.round(14 * glowPct)}px` : '0px');
    root.style.setProperty('--lrc-glow-opacity', (0.85 * glowPct).toFixed(2));
    root.style.setProperty('--axio-lrc-animate-glow', glowPct > 0.01 ? '1' : '0');
    root.style.setProperty('--axio-lrc-glow-radius', `${remFrom.toFixed(2)}rem`);
    root.style.setProperty('--axio-lrc-glow-radius-to', `${remTo.toFixed(2)}rem`);
    root.style.setProperty('--axio-lrc-glow-color', glowPct > 0.01
        ? `color(display-p3 1 1 1 / ${glowAlpha.toFixed(3)})`
        : 'transparent');
    root.style.setProperty('--axio-lrc-glow-color-strong', glowPct > 0.01
        ? `color(display-p3 1 1 1 / ${Math.min(1, glowAlpha + 0.14).toFixed(3)})`
        : 'transparent');

    // Fill Smoothness (20px full smoothness default)
    const smoothness = s.fillSmoothness !== undefined ? s.fillSmoothness : 20;
    root.style.setProperty('--lrc-fill-smoothness', `${smoothness}px`);
    const fadeEdge = 0.02 + (Math.min(20, Math.max(0, smoothness)) / 20) * 0.22;
    const swipeStartTo = 1.0 + fadeEdge * 1.6;
    const swipeEndTo = swipeStartTo + fadeEdge;
    root.style.setProperty('--axio-lrc-swipe-start-to', swipeStartTo.toFixed(3));
    root.style.setProperty('--axio-lrc-swipe-end-to', swipeEndTo.toFixed(3));

    if (window.AxioBraccato?.reapplyTheme) {
        clearTimeout(window._axioGlowThemeTimer);
        window._axioGlowThemeTimer = setTimeout(() => window.AxioBraccato?.reapplyTheme?.(), 50);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const lyricsSet = getLyricsSettings();
    applyLyricsAnimationSettings(lyricsSet);

    const glowSlider = document.getElementById('lrc-glow-intensity');
    const glowVal = document.getElementById('lrc-glow-intensity-val');
    const fillSlider = document.getElementById('lrc-fill-smoothness');
    const fillVal = document.getElementById('lrc-fill-smoothness-val');

    if (glowSlider && glowVal) {
        glowSlider.value = lyricsSet.glowIntensity;
        glowVal.textContent = `${lyricsSet.glowIntensity}%`;
        glowSlider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            glowVal.textContent = `${val}%`;
            const current = getLyricsSettings();
            current.glowIntensity = val;
            saveLyricsSettings(current);
            applyLyricsAnimationSettings(current);
        });
    }

    if (fillSlider && fillVal) {
        fillSlider.value = lyricsSet.fillSmoothness;
        fillVal.textContent = lyricsSet.fillSmoothness === 20 ? '20 dp (Full)' : `${lyricsSet.fillSmoothness} dp`;
        fillSlider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            fillVal.textContent = val === 20 ? '20 dp (Full)' : `${val} dp`;
            const current = getLyricsSettings();
            current.fillSmoothness = val;
            saveLyricsSettings(current);
            applyLyricsAnimationSettings(current);
        });
    }

    // Performance Mode
    const perfToggle = document.getElementById('performance-mode-toggle');
    if (perfToggle) {
        const perfVal = localStorage.getItem('apple_performance_mode');
        const isPerf = perfVal === null ? false : perfVal === 'true';
        perfToggle.checked = isPerf;
        if (isPerf) {
            document.body.classList.add('performance-mode');
            window.AxioShaderEngine?.stop?.();
        } else {
            document.body.classList.remove('performance-mode');
        }
        
        perfToggle.addEventListener('change', (e) => {
            localStorage.setItem('apple_performance_mode', e.target.checked);
            if (e.target.checked) {
                document.body.classList.add('performance-mode');
                window.AxioShaderEngine?.stop?.();
                window.AxioLivePoster?.syncPlaybackState?.();
            } else {
                document.body.classList.remove('performance-mode');
                window.AxioShaderEngine?.start?.();
                window.AxioLivePoster?.syncPlaybackState?.();
            }
        });
    }

    // Animations
    const animToggle = document.getElementById('animations-toggle');
    if (animToggle) {
        // Default to true if not set
        const animVal = localStorage.getItem('apple_animations');
        const isAnim = animVal === null ? true : animVal === 'true';
        animToggle.checked = isAnim;
        if (!isAnim) {
            document.body.classList.add('disable-animations');
            window.AxioShaderEngine?.stop?.();
        }
        
        animToggle.addEventListener('change', (e) => {
            localStorage.setItem('apple_animations', e.target.checked);
            if (!e.target.checked) {
                document.body.classList.add('disable-animations');
                window.AxioShaderEngine?.stop?.();
                window.AxioLivePoster?.syncPlaybackState?.();
            } else {
                document.body.classList.remove('disable-animations');
                window.AxioShaderEngine?.start?.();
                window.AxioLivePoster?.syncPlaybackState?.();
            }
        });
    }
});


// --- MEDIA SESSION API (Windows Taskbar & Lock Screen Integration) ---
if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => { if (audioPlayer.paused) audioPlayer.play(); });
    navigator.mediaSession.setActionHandler('pause', () => { if (!audioPlayer.paused) audioPlayer.pause(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
        if (queueList.length > 0 && currentQueueIndex > 0) playQueueIndex(currentQueueIndex - 1);
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
        if (queueList.length > 0 && currentQueueIndex < queueList.length - 1) playQueueIndex(currentQueueIndex + 1);
    });
}

function updateMediaSession(title, artist, artworkUrl) {
    if ('mediaSession' in navigator) {
        // Fallback to absolute URL if it's a relative default image
        let finalArt = artworkUrl;
        if (artworkUrl && artworkUrl.includes('default_cover.jpg')) {
            finalArt = window.location.origin + '/default_cover.jpg';
        }
        navigator.mediaSession.metadata = new MediaMetadata({
            title: title || 'Unknown Title',
            artist: artist || 'Unknown Artist',
            album: 'AxioTune',
            artwork: [
                { src: finalArt, sizes: '512x512', type: 'image/jpeg' }
            ]
        });
    }
}

let followedArtists = JSON.parse(localStorage.getItem('followedArtists') || '[]');

window.getFollowButtonHtml = function(browseId, name, thumb) {
    const isFollowing = followedArtists.some(a => a.browseId === browseId);
    if(isFollowing) {
        return `<button id="follow-artist-btn" class="apple-btn apple-follow-btn following" onclick="toggleFollowArtist('${browseId}', '${name.replace(/'/g, "\\'")}', '${thumb}')"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Following</button>`;
    } else {
        return `<button id="follow-artist-btn" class="apple-btn apple-follow-btn" onclick="toggleFollowArtist('${browseId}', '${name.replace(/'/g, "\\'")}', '${thumb}')"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg> Follow</button>`;
    }
};

window.toggleFollowArtist = function(browseId, name, thumb) {
    const idx = followedArtists.findIndex(a => a.browseId === browseId);
    if(idx > -1) {
        followedArtists.splice(idx, 1);
    } else {
        followedArtists.push({browseId, name, thumb});
    }
    localStorage.setItem('followedArtists', JSON.stringify(followedArtists));
    
    const btn = document.getElementById('follow-artist-btn');
    if(btn) {
        if(idx > -1) {
            btn.classList.remove('following');
            btn.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg> Follow`;
        } else {
            btn.classList.add('following');
            btn.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Following`;
        }
    }
    if(window.loadLibraryArtists) window.loadLibraryArtists();
};

window.fetchArtistAllSongs = async function(browseId, artistName) {
    const container = document.getElementById('artist-songs-container');
    if(!container) return;
    
    // Find the See All button and show loading state
    const btn = document.querySelector('.section-header .see-all-btn');
    if(btn) {
        btn.dataset.originalText = btn.innerText;
        btn.innerHTML = 'Loading...';
        btn.disabled = true;
    }
    
    try {
        const res = await fetch(`/api/playlist?id=${encodeURIComponent(browseId)}`);
        const data = await res.json();
        
        if (data.status === 'success' && data.playlist && data.playlist.tracks) {
            let html = '<div class="sr-card-grid">';
            data.playlist.tracks.forEach((song, idx) => {
                const songThumb = song.thumbnails && song.thumbnails.length > 0 ? getCoverUrl(song.title, song.thumbnails[song.thumbnails.length-1].url, song.id || song.videoId) : 'default_cover.jpg';
                const songJson = JSON.stringify({title: song.title, artist: artistName}).replace(/"/g, '&quot;');
                
                html += `
                    <div class="sr-card album anim-slide-up" style="animation-delay: ${0.05 + (Math.min(idx, 20) * 0.05)}s" onclick="playSong('${song.videoId}', '${songJson}', this)">
                        <img src="${songThumb}" class="sr-card-cover" alt="${song.title}">
                        <div class="sr-card-name">${song.title}</div>
                        <div class="sr-card-sub">${artistName}</div>
                    </div>
                `;
            });
            html += '</div>';
            container.innerHTML = html;
            
            if(btn) btn.style.display = 'none'; // hide the See All button after loading all songs
        } else {
            if(btn) {
                btn.innerHTML = 'Error';
                btn.disabled = false;
            }
        }
    } catch(e) {
        console.error(e);
        if(btn) {
            btn.innerHTML = 'Error';
            btn.disabled = false;
        }
    }
};

// PWA Install Logic
window.deferredPrompt = null;

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/service-worker.js').catch(err => {
            console.log('ServiceWorker registration failed: ', err);
        });
    });
}

window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent the mini-infobar from appearing on mobile
    e.preventDefault();
    // Stash the event so it can be triggered later.
    window.deferredPrompt = e;
    
    // Check if there is an install button already in DOM, if so show it
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) {
        installBtn.style.display = 'flex';
    }
});

// Download Menu Logic
window.toggleDownloadMenu = function(e) {
    if(e) e.stopPropagation();
    const menu = document.getElementById('download-dropdown-menu');
    if(menu) {
        menu.classList.toggle('hidden-dropdown');
    }
};

window.showMobileInstallAlert = function() { window.toggleDownloadMenu(); window.open('https://github.com/Axion-Builds/AxioTune/releases', '_blank'); };

window.installPWA = async function() { if(!window.deferredPrompt) return; window.deferredPrompt.prompt(); await window.deferredPrompt.userChoice; window.deferredPrompt = null; };



window.downloadAppFor = function(os) {
    const githubReleasesLink = 'https://github.com/Axion-Builds/AxioTune/releases';
    window.open(githubReleasesLink, '_blank');
};

document.addEventListener('click', (e) => {
    const menu = document.getElementById('download-dropdown-menu');
    const btn = document.getElementById('download-app-btn');
    if (menu && !menu.classList.contains('hidden-dropdown')) {
        if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
            menu.classList.add('hidden-dropdown');
        }
    }
});

let currentTheme = localStorage.getItem('app_theme') || 'dynamic';
applyTheme(currentTheme);

function applyTheme(theme) {
    document.body.classList.remove('theme-dynamic', 'theme-static', 'pitch-black-mode');
    document.documentElement.classList.remove('pitch-black-mode');
    const btn = document.getElementById('dark-mode-btn');
    const iconPath = document.getElementById('theme-icon-path') || document.getElementById('pch-theme-icon');

    if (theme === 'static') {
        document.body.classList.add('theme-static');
        if (btn) {
            btn.style.background = 'rgba(255, 152, 0, 0.15)'; 
            btn.style.color = '#ff9800';
            btn.title = "Static Wallpaper (YT Music Style)";
        }
        if (iconPath) iconPath.setAttribute('d', 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z'); 
    } else if (theme === 'dark') {
        document.body.classList.add('pitch-black-mode');
        document.documentElement.classList.add('pitch-black-mode');
        if (btn) {
            btn.style.background = 'rgba(255, 71, 109, 0.15)'; 
            btn.style.color = '#ff476d';
            btn.title = "Pitch Black Mode";
        }
        if (iconPath) iconPath.setAttribute('d', 'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-3.03 0-5.5-2.47-5.5-5.5 0-1.82.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z'); 
    } else {
        document.body.classList.add('theme-dynamic');
        if (btn) {
            btn.style.background = 'rgba(255, 255, 255, 0.05)';
            btn.style.color = 'rgba(255,255,255,0.6)';
            btn.title = "Dynamic Wallpaper (Apple Music Style)";
        }
        if (iconPath) iconPath.setAttribute('d', 'M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z'); 
    }
}

window.cycleTheme = function() {
    if (currentTheme === 'dynamic') {
        currentTheme = 'static';
    } else if (currentTheme === 'static') {
        currentTheme = 'dark';
    } else {
        currentTheme = 'dynamic';
    }
    localStorage.setItem('app_theme', currentTheme);
    applyTheme(currentTheme);
};

document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const sharedSongId = urlParams.get('s');
    if (sharedSongId) {
        try {
            showToast('Loading shared song...');
            const res = await fetch(`/api/search?q=${sharedSongId}`);
            if (res.ok) {
                const raw = await res.json();
                const data = Array.isArray(raw) ? raw[0] : raw;
                if (data && data.id) {
                    const songObj = {
                        title: data.title,
                        artist: data.uploader || 'Unknown Artist',
                        cover: data.thumbnail || '',
                        query: (data.title || '') + ' ' + (data.uploader || ''),
                        id: data.id,
                        videoId: data.id
                    };
                    playSong(data.id, JSON.stringify(songObj));
                }
            }
        } catch(e) {
            console.error('Failed to load shared song', e);
        }
    }
});

// ── 3D Cover Art Tilt + Glare ──
(function () {
    const container = document.getElementById('cover-art-container');
    const coverWrapper = document.getElementById('cover-wrapper');
    if (!container || !coverWrapper) return;

    // --- Inject glare overlay div ---
    const glare = document.createElement('div');
    glare.id = 'cover-glare';
    container.appendChild(glare);

    // --- 3D Tilt Logic ---
    container.addEventListener('mouseenter', () => {
        container.style.animation = 'none';
        container.style.transition = 'none';
    });

    container.addEventListener('mousemove', (e) => {
        container.style.animation = 'none';
        const rect = container.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = (e.clientX - cx) / (rect.width / 2);
        const dy = (e.clientY - cy) / (rect.height / 2);

        container.style.transform = `perspective(800px) rotateX(${dy * -18}deg) rotateY(${dx * 18}deg) scale(1.06)`;

        // Move glare to mouse position
        const gx = ((e.clientX - rect.left) / rect.width) * 100;
        const gy = ((e.clientY - rect.top) / rect.height) * 100;
        glare.style.setProperty('--gx', `${gx}%`);
        glare.style.setProperty('--gy', `${gy}%`);
    });

    container.addEventListener('mouseleave', () => {
        container.style.transition = 'transform 0.6s cubic-bezier(0.2,0.8,0.2,1)';
        container.style.transform = '';
        setTimeout(() => { 
            container.style.transition = ''; 
            container.style.animation = ''; // Restore CSS animation
        }, 600);
    });
})();

// ── Page Visibility Optimization (stop wasted rAF when tab is hidden) ──
(function() {
    let rafId = null;
    // Patch requestAnimationFrame to track the animation loop ID
    // We just listen to visibility and pause/resume the audio-derived loops via a flag
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            // Tab hidden — audio still plays but pause WebGL shader & lyrics rendering
            window._appTabHidden = true;
            window.AxioShaderEngine?.stop?.();
        } else {
            window._appTabHidden = false;
            window.AxioShaderEngine?.start?.();
        }
    });
    if (typeof audioPlayer !== 'undefined' && audioPlayer.addEventListener) {
        audioPlayer.addEventListener('play', () => {
            window.AxioShaderEngine?.wakeBeat?.();
        });
    }
})();

// ── Voice Search (Mic Button) ──
(function () {
    const micBtn = document.getElementById('mic-btn');
    const searchInput = document.getElementById('song-search');
    if (!micBtn || !searchInput) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { micBtn.style.display = 'none'; return; }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let isListening = false;
    micBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isListening) { recognition.stop(); return; }
        recognition.start();
    });
    recognition.onstart = () => { isListening = true; micBtn.classList.add('listening'); searchInput.placeholder = 'Listening...'; };
    recognition.onresult = (event) => {
        searchInput.value = event.results[0][0].transcript;
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    };
    recognition.onend = () => {
        isListening = false; micBtn.classList.remove('listening'); searchInput.placeholder = 'Search songs, artists, albums...';
        if (searchInput.value.trim()) searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    };
    recognition.onerror = () => { isListening = false; micBtn.classList.remove('listening'); searchInput.placeholder = 'Search songs, artists, albums...'; };
})();

// ── Lyrics Glow Intensity Slider ──
(function() {
    const slider = document.getElementById('lyrics-glow-slider');
    const valText = document.getElementById('glow-intensity-val');
    if (!slider || !valText) return;

    const savedGlow = localStorage.getItem('lyrics_glow_v1') || '2';
    slider.value = savedGlow;
    updateGlow(savedGlow);

    slider.addEventListener('input', (e) => {
        updateGlow(e.target.value);
    });

    slider.addEventListener('change', (e) => {
        localStorage.setItem('lyrics_glow_v1', e.target.value);
    });

    function updateGlow(val) {
        const num = parseInt(val, 10);
        document.documentElement.style.setProperty('--lyrics-glow-intensity', `${num}px`);
        if (num === 0) valText.textContent = 'None';
        else if (num <= 2) valText.textContent = 'Low';
        else if (num <= 5) valText.textContent = 'Medium';
        else valText.textContent = 'High';
    }
})();

// ═══════════════════════════════════════════════════════════════════
// AXIØTUNE LUXURY FOOTER ENGINE & INTERACTIVE CONTROLS
// ═══════════════════════════════════════════════════════════════════
window.scrollHomeToTop = function() {
    const homeScreen = document.getElementById('home-screen');
    if (homeScreen) {
        homeScreen.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.scrollToHomeSection = function(sectionId) {
    const el = document.getElementById(sectionId);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
        window.scrollHomeToTop();
    }
};

window.playSurpriseTrack = function() {
    const surprisePool = [
        { id: '4NRXx6U8ABQ', title: 'Blinding Lights', artist: 'The Weeknd' },
        { id: 'kJQP7kiw5Fk', title: 'Despacito', artist: 'Luis Fonsi, Daddy Yankee' },
        { id: 'BddP6PYo2gs', title: 'Kesariya', artist: 'Arijit Singh, Pritam' },
        { id: 'JGwWNGJdvx8', title: 'Shape of You', artist: 'Ed Sheeran' },
        { id: 'k7sgqqcV5VS', title: 'Softly', artist: 'Karan Aujla' },
        { id: '3tmd-ClpJxA', title: 'Starboy', artist: 'The Weeknd, Daft Punk' },
        { id: 'yJh1MZL2Fvt', title: 'Brown Munde', artist: 'AP Dhillon, Gurinder Gill' },
        { id: 'hT_nvWreIhg', title: 'Counting Stars', artist: 'OneRepublic' },
        { id: '60ItHLz5WEA', title: 'Faded', artist: 'Alan Walker' },
        { id: 'fRh_vgS2dFE', title: 'Sorry', artist: 'Justin Bieber' }
    ];
    const pick = surprisePool[Math.floor(Math.random() * surprisePool.length)];
    if (typeof showToast === 'function') {
        showToast(`🎲 Discovery: Playing "${pick.title}" ✨`);
    }
    const songObj = {
        title: pick.title,
        artist: pick.artist,
        cover: `https://i.ytimg.com/vi/${pick.id}/hqdefault.jpg`,
        id: pick.id,
        videoId: pick.id
    };
    if (typeof window.playSong === 'function') {
        window.playSong(pick.id, JSON.stringify(songObj));
    }
};

// Footer Audio EQ Spectrum Animation Hook
(function() {
    const updateFooterEq = () => {
        const eqWrap = document.getElementById('footer-live-eq');
        const eqLabel = document.getElementById('footer-eq-label');
        if (!eqWrap) return;
        
        if (typeof audioPlayer !== 'undefined' && !audioPlayer.paused && !audioPlayer.ended) {
            eqWrap.classList.add('is-playing');
            const songTitle = document.getElementById('track-title')?.textContent?.trim();
            if (eqLabel && songTitle && songTitle !== 'AxioTune') {
                eqLabel.textContent = `Streaming: ${songTitle.length > 22 ? songTitle.slice(0, 22) + '...' : songTitle}`;
            } else if (eqLabel) {
                eqLabel.textContent = 'Audio Engine: 320kbps Active';
            }
        } else {
            eqWrap.classList.remove('is-playing');
            if (eqLabel) {
                eqLabel.textContent = 'Audio Engine: Ready';
            }
        }
    };

    if (typeof audioPlayer !== 'undefined') {
        audioPlayer.addEventListener('play', updateFooterEq);
        audioPlayer.addEventListener('pause', updateFooterEq);
        audioPlayer.addEventListener('ended', updateFooterEq);
    }
    document.addEventListener('DOMContentLoaded', updateFooterEq);
})();

// ══════════════════════════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════════════════════════
// 🌿 SAGE TIME TRACKER DASHBOARD ENGINE (Exact Spec 1:1)
// ══════════════════════════════════════════════════════════════════════════

(function() {
    let selectedSubjectColor = '#85A958';
    let sageTimerState = {
        period: 'today',
        unit: 'MINUTES',
        totalSecs: 0,
        remainingSecs: 0,
        isRunning: false,
        timerInterval: null,
        soundEnabled: true,
        isDarkTheme: false,
        isTimeless: false,
        timelessElapsedSecs: 0,
        activeTask: {
            id: null,
            title: "No Active Task",
            subject: "General",
            isTimeless: false
        },
        cachedSubjects: []
    };

    // ── Synthesized Zen Chime (Web Audio API) ──
    function playChimeBell() {
        if (!sageTimerState.soundEnabled) return;
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const now = ctx.currentTime;
            const freqs = [528, 1056, 1584];
            freqs.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = idx === 0 ? 'sine' : 'triangle';
                osc.frequency.setValueAtTime(freq, now);
                gain.gain.setValueAtTime(0.001, now);
                gain.gain.exponentialRampToValueAtTime(0.2 / (idx + 1), now + 0.05);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 3.0);
            });
        } catch(e) {
            console.warn('playChimeBell error:', e);
        }
    }

    // ── Screen Activator ──
    window.showFocus = function() {
        if (typeof showScreenExcept === 'function') {
            showScreenExcept('focus-screen');
        }
        document.body.classList.add('focus-screen-active');

        // Update nav dock item active state
        document.querySelectorAll('.bezel-nav-item').forEach(b => {
            const action = b.getAttribute('data-action');
            b.classList.toggle('active', action === 'focus' || action === 'history');
        });
        requestAnimationFrame(() => {
            loadSavedSageData();
            updateFocusTimerDisplay();
        });
    };

    async function loadSavedSageData() {
        try {
            const savedTheme = localStorage.getItem('axio_focus_theme') || 'light';
            const screen = document.getElementById('focus-screen');
            if (screen) {
                const isDark = savedTheme === 'dark';
                screen.classList.toggle('dark-theme', isDark);
                sageTimerState.isDarkTheme = isDark;
                const icon = document.getElementById('focus-theme-icon');
                if (icon) icon.textContent = isDark ? '☀️' : '🌙';
            }

            // Sync with FastAPI backend
            const res = await fetch('/api/focus/dashboard');
            if (res.ok) {
                const data = await res.json();
                
                // Top header stats
                const weekTotalEl = document.getElementById('sage-week-total');
                if (weekTotalEl) {
                    weekTotalEl.textContent = `Week total: ${data.week_total_hours || 0}h`;
                }

                // 1. Red Box: Active Study Task (Clean: default to 'No Active Task' if none)
                const statusEl = document.getElementById('sage-current-task-status');
                const glyphEl = document.getElementById('sage-current-task-glyph');
                const titleEl = document.getElementById('sage-current-task-title');
                const subEl = document.getElementById('sage-current-task-sub');
                const dotEl = document.getElementById('sage-live-dot');

                if (data.current_task && data.current_task.title && data.current_task.title !== 'No Active Task') {
                    if (statusEl) statusEl.textContent = data.current_task.badge || 'ACTIVE';
                    if (titleEl) titleEl.textContent = data.current_task.title;
                    if (subEl) subEl.textContent = data.current_task.subtitle || 'Focus Session • In Progress';
                    if (dotEl) dotEl.style.opacity = '1';

                    const tLower = (data.current_task.title || '').toLowerCase();
                    if (glyphEl) {
                        if (tLower.includes('physic')) glyphEl.textContent = '⚛️';
                        else if (tLower.includes('math')) glyphEl.textContent = '📐';
                        else if (tLower.includes('chem')) glyphEl.textContent = '🧪';
                        else if (tLower.includes('code') || tLower.includes('prog')) glyphEl.textContent = '💻';
                        else glyphEl.textContent = '📚';
                    }
                } else {
                    if (statusEl) statusEl.textContent = 'READY';
                    if (titleEl) titleEl.textContent = 'No Active Task';
                    if (subEl) subEl.textContent = 'Select a task from below or start the timer';
                    if (glyphEl) glyphEl.textContent = '📖';
                    if (dotEl) dotEl.style.opacity = '0.4';
                }

                // 2. Yellow Box: Cumulative Study Report & Total Hours
                const totalHoursEl = document.getElementById('sage-total-hours');
                if (totalHoursEl) {
                    totalHoursEl.textContent = `${data.total_study_hours || 0}h`;
                }
                renderStudyReport(data.subjects_report || [], data.total_study_hours || 0);

                // 3. Green Box: To-Do Tasks
                renderTasksList(data.tasks || []);

                // Initial Timer setup if not already running
                if (!sageTimerState.isRunning && !sageTimerState.isTimeless && sageTimerState.period === 'today') {
                    const todaySecs = data.today_seconds || 0;
                    sageTimerState.totalSecs = todaySecs;
                    sageTimerState.remainingSecs = todaySecs;
                    updateFocusTimerDisplay();
                }
            }
        } catch(e) {
            console.warn('loadSavedSageData backend fetch warning:', e);
        }
    }

    // ── Yellow Box: Left-Side Animation Expansion Toggle ──
    window.toggleSubjectsLeftExpand = function(force) {
        const card = document.getElementById('sage-study-report-card');
        const btn = document.getElementById('sage-btn-expand-left');
        if (!card) return;
        const isExp = force !== undefined ? force : !card.classList.contains('expanded-left');
        card.classList.toggle('expanded-left', isExp);
        if (btn) {
            const label = btn.querySelector('.sage-expand-label');
            const chevron = btn.querySelector('.sage-expand-chevron');
            if (label) label.textContent = isExp ? 'Collapse' : 'Expand';
            if (chevron) chevron.textContent = isExp ? '⟶' : '⟵';
        }
    };

    // ── Subject Addition Modal / Form ──
    window.toggleAddSubjectForm = function(force) {
        const form = document.getElementById('sage-add-subject-form');
        if (!form) return;
        const isShown = force !== undefined ? force : (form.style.display !== 'none');
        form.style.display = isShown ? 'none' : 'flex';
        if (!isShown) {
            const nameInput = document.getElementById('sage-new-subject-name');
            if (nameInput) nameInput.focus();
            // Automatically expand left if not already expanded so user sees new subject clearly
            window.toggleSubjectsLeftExpand(true);
        }
    };

    window.selectSubjectColor = function(el, color) {
        selectedSubjectColor = color;
        document.querySelectorAll('.sage-color-dot').forEach(d => d.classList.remove('active'));
        if (el) el.classList.add('active');
    };

    window.handleCreateSubject = async function(event) {
        if (event && event.preventDefault) event.preventDefault();
        const input = document.getElementById('sage-new-subject-name');
        const name = input ? input.value.trim() : '';
        if (!name) return;

        try {
            const res = await fetch('/api/focus/subjects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name,
                    color: selectedSubjectColor || '#85A958'
                })
            });
            if (res.ok) {
                if (input) input.value = '';
                toggleAddSubjectForm(false);
                loadSavedSageData();
                if (typeof showToast === 'function') showToast(`Added subject: "${name}" 🌿`);
            } else {
                const err = await res.json();
                if (typeof showToast === 'function') showToast(err.detail || 'Could not add subject');
            }
        } catch(e) {
            console.warn('Error creating subject:', e);
        }
    };

    window.deleteSubject = async function(subjectId) {
        if (!confirm('Delete this subject from tracker?')) return;
        try {
            await fetch(`/api/focus/subjects/${subjectId}`, {
                method: 'DELETE'
            });
            loadSavedSageData();
            if (typeof showToast === 'function') showToast('Subject deleted 🗑️');
        } catch(e) {
            console.warn('Error deleting subject:', e);
        }
    };

    function renderStudyReport(subjects, totalHours) {
        sageTimerState.cachedSubjects = subjects;
        const countBadge = document.getElementById('sage-subjects-count-badge');
        if (countBadge) countBadge.textContent = subjects.length.toString();

        // Top summary breakdown bar & percentages
        const pctContainer = document.getElementById('sage-breakdown-percentages');
        const barContainer = document.getElementById('sage-breakdown-bar');

        if (pctContainer) {
            if (subjects.length === 0) {
                pctContainer.innerHTML = '<span style="font-size:11px; color:#8A9685;">No subjects added yet</span>';
            } else {
                pctContainer.innerHTML = subjects.slice(0, 3).map((s, idx) => {
                    const cls = idx === 0 ? 'pct-green' : (idx === 1 ? 'pct-dark' : 'pct-light');
                    return `<span class="sage-pct ${cls}">${s.name} ${s.percentage}%</span>`;
                }).join('');
            }
        }

        if (barContainer) {
            if (subjects.length === 0) {
                barContainer.innerHTML = '<span class="sage-bar-segment" style="width: 100%; background: rgba(0,0,0,0.06);"></span>';
            } else {
                barContainer.innerHTML = subjects.slice(0, 3).map((s, idx) => {
                    const cls = idx === 0 ? 'seg-green' : (idx === 1 ? 'seg-dark' : 'seg-light');
                    return `<span class="sage-bar-segment ${cls}" style="width: ${Math.max(5, s.percentage)}%; background-color: ${s.color};"></span>`;
                }).join('');
            }
        }

        // Expanded Subjects Left Wing List
        const innerContainer = document.getElementById('sage-report-subjects-container');
        if (innerContainer) {
            if (subjects.length === 0) {
                innerContainer.innerHTML = `
                    <div style="text-align: center; padding: 20px 8px; color: #7A8674; font-size: 12px; line-height: 1.5;">
                        No subjects yet.<br>Click <strong style="color: #6C9F36; cursor:pointer;" onclick="toggleAddSubjectForm(true)">+</strong> above to add Physics, Chemistry, Maths...
                    </div>
                `;
            } else {
                innerContainer.innerHTML = subjects.map(s => `
                    <div class="sage-subject-item">
                        <div class="sage-subject-item-left">
                            <span class="sage-subject-color-dot" style="background-color: ${s.color};"></span>
                            <span class="sage-subject-name" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>
                            <span class="sage-subject-sessions-badge">${s.sessions} sessions</span>
                        </div>
                        <div class="sage-subject-item-right">
                            <span class="sage-subject-hours">${s.formatted}</span>
                            <span class="sage-subject-pct">${s.percentage}%</span>
                            <button type="button" class="sage-btn-del-subj" onclick="deleteSubject(${s.id})" title="Delete subject">✕</button>
                        </div>
                    </div>
                `).join('');
            }
        }
    }

    // ── Green Box: To-Do Tasks Management ──
    window.toggleTaskForm = function(force) {
        const form = document.getElementById('sage-task-form');
        if (!form) return;
        const isShown = force !== undefined ? force : (form.style.display !== 'none');
        form.style.display = isShown ? 'none' : 'flex';
        if (!isShown) {
            const titleInput = document.getElementById('sage-task-input-title');
            if (titleInput) titleInput.focus();
        }
    };

    window.handleCreateTask = async function(event) {
        if (event && event.preventDefault) event.preventDefault();
        const titleInput = document.getElementById('sage-task-input-title');
        const timeInput = document.getElementById('sage-task-input-time');
        const title = titleInput ? titleInput.value.trim() : '';
        const timeStr = timeInput && timeInput.value.trim() ? timeInput.value.trim() : '25m';
        if (!title) return;

        // Auto-assign subject from available subjects list or title
        let subject = 'General';
        const tLower = title.toLowerCase();
        if (sageTimerState.cachedSubjects && sageTimerState.cachedSubjects.length > 0) {
            for (const s of sageTimerState.cachedSubjects) {
                if (tLower.includes(s.name.toLowerCase())) {
                    subject = s.name;
                    break;
                }
            }
            if (subject === 'General' && sageTimerState.cachedSubjects.length > 0) {
                subject = sageTimerState.cachedSubjects[0].name;
            }
        } else {
            if (tLower.includes('math')) subject = 'Mathematics';
            else if (tLower.includes('chem')) subject = 'Chemistry';
            else if (tLower.includes('code') || tLower.includes('prog')) subject = 'Coding';
            else if (tLower.includes('physic')) subject = 'Physics';
        }

        let durationMins = 25;
        const match = timeStr.match(/(\d+)\s*m/i);
        if (match) durationMins = parseInt(match[1], 10);

        try {
            await fetch('/api/focus/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: title,
                    subject: subject,
                    time_str: timeStr,
                    is_timeless: false,
                    duration_mins: durationMins
                })
            });
            if (titleInput) titleInput.value = '';
            if (timeInput) timeInput.value = '';
            toggleTaskForm(false);
            loadSavedSageData();
            if (typeof showToast === 'function') showToast(`Added task: "${title}" 🌿`);
        } catch(e) {
            console.warn('Error creating task:', e);
        }
    };

    window.handleCreateTimelessTask = async function() {
        const titleInput = document.getElementById('sage-task-input-title');
        const title = titleInput && titleInput.value.trim() ? titleInput.value.trim() : 'Open Focus Session';

        let subject = 'General';
        const tLower = title.toLowerCase();
        if (sageTimerState.cachedSubjects && sageTimerState.cachedSubjects.length > 0) {
            for (const s of sageTimerState.cachedSubjects) {
                if (tLower.includes(s.name.toLowerCase())) {
                    subject = s.name;
                    break;
                }
            }
            if (subject === 'General' && sageTimerState.cachedSubjects.length > 0) {
                subject = sageTimerState.cachedSubjects[0].name;
            }
        } else {
            if (tLower.includes('math')) subject = 'Mathematics';
            else if (tLower.includes('chem')) subject = 'Chemistry';
            else if (tLower.includes('code') || tLower.includes('prog')) subject = 'Coding';
            else if (tLower.includes('physic')) subject = 'Physics';
        }

        try {
            await fetch('/api/focus/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: title,
                    subject: subject,
                    time_str: 'Timeless ∞',
                    is_timeless: true,
                    duration_mins: 0
                })
            });
            if (titleInput) titleInput.value = '';
            toggleTaskForm(false);
            loadSavedSageData();
            if (typeof showToast === 'function') showToast(`Created Timeless Task: "${title}" ∞ 🌿`);
        } catch(e) {
            console.warn('Error creating timeless task:', e);
        }
    };

    window.toggleTaskCompleted = async function(taskId, completed) {
        try {
            await fetch(`/api/focus/tasks/${taskId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ completed: completed })
            });
            loadSavedSageData();
        } catch(e) {
            console.warn('Error updating task status:', e);
        }
    };

    window.deleteTask = async function(taskId) {
        try {
            await fetch(`/api/focus/tasks/${taskId}`, {
                method: 'DELETE'
            });
            loadSavedSageData();
            if (typeof showToast === 'function') showToast('Task removed 🗑️');
        } catch(e) {
            console.warn('Error deleting task:', e);
        }
    };

    window.selectTaskForFocus = async function(task) {
        sageTimerState.activeTask = {
            id: task.id,
            title: task.title,
            subject: task.subject || 'General',
            isTimeless: !!task.is_timeless
        };

        // Update Red Box immediately
        const titleEl = document.getElementById('sage-current-task-title');
        const subEl = document.getElementById('sage-current-task-sub');
        const glyphEl = document.getElementById('sage-current-task-glyph');
        const statusEl = document.getElementById('sage-current-task-status');
        const dotEl = document.getElementById('sage-live-dot');

        if (statusEl) statusEl.textContent = 'ACTIVE';
        if (dotEl) dotEl.style.opacity = '1';
        if (titleEl) titleEl.textContent = task.title;
        if (subEl) subEl.textContent = `${task.subject} • ${task.time_str || 'Focus'}`;
        if (glyphEl) {
            const sLower = (task.subject || '').toLowerCase();
            if (sLower.includes('physic')) glyphEl.textContent = '⚛️';
            else if (sLower.includes('math')) glyphEl.textContent = '📐';
            else if (sLower.includes('chem')) glyphEl.textContent = '🧪';
            else if (sLower.includes('code')) glyphEl.textContent = '💻';
            else glyphEl.textContent = '📚';
        }

        // Notify backend of active task
        try {
            await fetch('/api/focus/active-task', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: task.title,
                    subject: task.subject || 'Physics',
                    time_desc: task.is_timeless ? 'Timeless ∞' : (task.time_str || '25m Focus')
                })
            });
        } catch(e) {}

        // Configure Timer
        if (sageTimerState.isRunning) {
            clearInterval(sageTimerState.timerInterval);
            sageTimerState.isRunning = false;
        }

        if (task.is_timeless) {
            sageTimerState.isTimeless = true;
            sageTimerState.timelessElapsedSecs = 0;
            sageTimerState.unit = 'TIMELESS ∞';
            sageTimerState.remainingSecs = 0;
            sageTimerState.totalSecs = 3600;
            const digitsEl = document.getElementById('focus-timer-digits');
            const unitEl = document.getElementById('focus-timer-unit');
            if (digitsEl) digitsEl.textContent = '00:00';
            if (unitEl) unitEl.textContent = 'TIMELESS ∞';
            if (typeof showToast === 'function') showToast(`Timeless mode ready: "${task.title}" ∞`);
        } else {
            sageTimerState.isTimeless = false;
            let durationSecs = (task.duration_mins || 25) * 60;
            sageTimerState.totalSecs = durationSecs;
            sageTimerState.remainingSecs = durationSecs;
            sageTimerState.unit = durationSecs >= 3600 ? 'HOURS' : 'MINUTES';
            updateFocusTimerDisplay();
            if (typeof showToast === 'function') showToast(`Ready to study: "${task.title}" (${task.duration_mins || 25}m) 🌿`);
        }
    };

    function renderTasksList(tasks) {
        const list = document.getElementById('sage-tasks-list');
        const countBadge = document.getElementById('sage-tasks-count');
        if (!list) return;
        if (countBadge) countBadge.textContent = tasks.length.toString();

        list.innerHTML = '';
        if (tasks.length === 0) {
            list.innerHTML = '<div style="text-align: center; padding: 24px 0; color: #7A8574; font-size: 13px;">No study tasks scheduled for today. Click "+ Add new task" above!</div>';
            return;
        }

        tasks.forEach(task => {
            const row = document.createElement('div');
            row.className = 'sage-task-row';
            row.setAttribute('data-id', task.id);

            const isTimeless = !!task.is_timeless;
            const timeDisplay = isTimeless ? '∞' : (task.time_str || '25m');
            const badgeCls = isTimeless ? 'sage-task-time-badge timeless' : 'sage-task-time-badge';

            const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(task.title) : task.title;
            const safeSubject = typeof escapeHtml === 'function' ? escapeHtml(task.subject || 'Study') : (task.subject || 'Study');

            row.innerHTML = `
                <div class="sage-task-left">
                    <input type="checkbox" class="sage-task-checkbox" ${task.completed ? 'checked' : ''} onchange="toggleTaskCompleted(${task.id}, this.checked)" title="Mark completed" />
                    <span class="${badgeCls}" title="${isTimeless ? 'Timeless open-ended session' : 'Scheduled time'}">${timeDisplay}</span>
                    <div class="sage-task-texts">
                        <h4 class="sage-task-name ${task.completed ? 'completed' : ''}">${safeTitle}</h4>
                        <span class="sage-task-subject-tag">${safeSubject}</span>
                    </div>
                </div>
                <div class="sage-task-actions">
                    <button type="button" class="sage-btn-focus-task" onclick='selectTaskForFocus(${JSON.stringify(task).replace(/'/g, "&#39;")})' title="Set as Current Task and focus">
                        ▶ Focus
                    </button>
                    <button type="button" class="sage-btn-del-task" onclick="deleteTask(${task.id})" title="Delete task">
                        ✕
                    </button>
                </div>
            `;
            list.appendChild(row);
        });
    }

    // ── Update Display & Circular Gauge Dial ──
    function updateFocusTimerDisplay() {
        if (sageTimerState.isTimeless) {
            const elapsed = sageTimerState.timelessElapsedSecs;
            const mins = Math.floor(elapsed / 60);
            const secs = elapsed % 60;
            const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

            const digitsEl = document.getElementById('focus-timer-digits');
            const unitEl = document.getElementById('focus-timer-unit');
            if (digitsEl) digitsEl.textContent = formatted;
            if (unitEl) unitEl.textContent = 'TIMELESS ∞';

            // Animate gauge loop
            const circle = document.getElementById('sage-dial-progress-circle');
            const headDot = document.getElementById('sage-dial-head-dot');
            const circumference = 596.9;
            const ratio = (elapsed % 3600) / 3600;
            const offset = circumference * (1 - ratio);

            if (circle) circle.setAttribute('stroke-dashoffset', offset.toFixed(1));
            if (headDot) {
                const angleDeg = (ratio * 360) - 90;
                const angleRad = (angleDeg * Math.PI) / 180;
                headDot.setAttribute('cx', (110 + 95 * Math.cos(angleRad)).toFixed(1));
                headDot.setAttribute('cy', (110 + 95 * Math.sin(angleRad)).toFixed(1));
            }
            return;
        }

        const total = Math.max(0, sageTimerState.remainingSecs);
        let formatted = '';

        if (sageTimerState.unit === 'HOURS') {
            const hrs = Math.floor(total / 3600);
            const mins = Math.floor((total % 3600) / 60);
            formatted = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        } else {
            const mins = Math.floor(total / 60);
            const secs = total % 60;
            formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }

        const digitsEl = document.getElementById('focus-timer-digits');
        const unitEl = document.getElementById('focus-timer-unit');
        if (digitsEl) digitsEl.textContent = formatted;
        if (unitEl) unitEl.textContent = sageTimerState.unit;

        // Update SVG Progress Arc & Glowing Head Dot
        const circle = document.getElementById('sage-dial-progress-circle');
        const headDot = document.getElementById('sage-dial-head-dot');
        const circumference = 596.9; // 2 * pi * 95

        const ratio = sageTimerState.totalSecs > 0 ? (total / sageTimerState.totalSecs) : 0;
        const offset = circumference * (1 - ratio);

        if (circle) {
            circle.setAttribute('stroke-dashoffset', offset.toFixed(1));
        }

        if (headDot) {
            const angleDeg = (ratio * 360) - 90;
            const angleRad = (angleDeg * Math.PI) / 180;
            const cx = 110 + 95 * Math.cos(angleRad);
            const cy = 110 + 95 * Math.sin(angleRad);
            headDot.setAttribute('cx', cx.toFixed(1));
            headDot.setAttribute('cy', cy.toFixed(1));
        }

        // Browser title update when active
        const focusScreen = document.getElementById('focus-screen');
        if (focusScreen && focusScreen.classList.contains('active-screen') && sageTimerState.isRunning) {
            document.title = `(${formatted}) Time Tracker • AxioTune`;
        }
    }

    // ── Log completed session to backend and update cumulative subject hours ──
    async function logSessionToBackend(durationSecs) {
        if (durationSecs <= 0) return;
        const activeSubject = sageTimerState.activeTask.subject || 'Physics';
        try {
            await fetch('/api/focus/log', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    duration_seconds: durationSecs,
                    project_name: activeSubject
                })
            });
            // Automatically reload dashboard to update cumulative subject calculation
            loadSavedSageData();
        } catch(e) {
            console.warn('Error logging session to backend:', e);
        }
    }

    // ── Play / Pause Button ──
    window.toggleFocusTimer = function() {
        const iconContainer = document.getElementById('sage-play-pause-icon');

        if (sageTimerState.isRunning) {
            // Pause
            clearInterval(sageTimerState.timerInterval);
            sageTimerState.isRunning = false;
            if (iconContainer) {
                iconContainer.innerHTML = '<polygon points="7,5 19,12 7,19"></polygon>';
            }
            // If timeless, log time accrued so far
            if (sageTimerState.isTimeless && sageTimerState.timelessElapsedSecs > 10) {
                logSessionToBackend(sageTimerState.timelessElapsedSecs);
            }
        } else {
            // Play / Resume
            sageTimerState.isRunning = true;
            if (iconContainer) {
                iconContainer.innerHTML = '<rect x="6" y="5" width="4" height="14" rx="1.5"></rect><rect x="14" y="5" width="4" height="14" rx="1.5"></rect>';
            }

            sageTimerState.timerInterval = setInterval(() => {
                if (sageTimerState.isTimeless) {
                    // Timeless mode: count up until user stops it
                    sageTimerState.timelessElapsedSecs++;
                    updateFocusTimerDisplay();
                } else {
                    // Timed mode: count down
                    if (sageTimerState.remainingSecs > 0) {
                        sageTimerState.remainingSecs--;
                        updateFocusTimerDisplay();
                    } else {
                        clearInterval(sageTimerState.timerInterval);
                        sageTimerState.isRunning = false;
                        playChimeBell();
                        if (iconContainer) {
                            iconContainer.innerHTML = '<polygon points="7,5 19,12 7,19"></polygon>';
                        }
                        logSessionToBackend(sageTimerState.totalSecs);
                        if (typeof showToast === 'function') showToast(`Focus session completed! Logged to ${sageTimerState.activeTask.subject || 'Study'} 🌿`);
                    }
                }
            }, 1000);
        }
    };

    // ── Reset / Stop Button ──
    window.resetFocusTimer = function() {
        if (sageTimerState.isRunning) {
            clearInterval(sageTimerState.timerInterval);
            sageTimerState.isRunning = false;
        }

        if (sageTimerState.isTimeless) {
            const elapsed = sageTimerState.timelessElapsedSecs;
            if (elapsed > 5) {
                logSessionToBackend(elapsed);
                if (typeof showToast === 'function') showToast(`Logged ${Math.round(elapsed / 60)}m to ${sageTimerState.activeTask.subject || 'Study'} 🌿`);
            }
            sageTimerState.timelessElapsedSecs = 0;
            const digitsEl = document.getElementById('focus-timer-digits');
            if (digitsEl) digitsEl.textContent = '00:00';
        } else {
            sageTimerState.remainingSecs = sageTimerState.totalSecs;
            updateFocusTimerDisplay();
        }

        const iconContainer = document.getElementById('sage-play-pause-icon');
        if (iconContainer) {
            iconContainer.innerHTML = '<polygon points="7,5 19,12 7,19"></polygon>';
        }
        if (typeof showToast === 'function') showToast('Timer reset ⏱️');
    };

    // ── Add Time (+15 min) ──
    window.addFocusMinutes = function(mins) {
        const addSecs = (mins || 15) * 60;
        if (sageTimerState.isTimeless) {
            sageTimerState.timelessElapsedSecs += addSecs;
        } else {
            sageTimerState.remainingSecs += addSecs;
            sageTimerState.totalSecs += addSecs;
        }
        updateFocusTimerDisplay();
        if (typeof showToast === 'function') showToast(`+${mins} min added to tracker 🌿`);
    };

    // ── Toggle Period (Today 07:16 vs Focus 25m vs Deep Work 45m) ──
    window.toggleSagePeriod = function() {
        sageTimerState.isTimeless = false;
        const periodText = document.getElementById('sage-period-text');
        if (sageTimerState.period === 'today') {
            sageTimerState.period = 'focus25';
            sageTimerState.unit = 'MINUTES';
            sageTimerState.totalSecs = 25 * 60;
            sageTimerState.remainingSecs = 25 * 60;
            if (periodText) periodText.textContent = 'Focus 25m';
        } else if (sageTimerState.period === 'focus25') {
            sageTimerState.period = 'deep45';
            sageTimerState.unit = 'MINUTES';
            sageTimerState.totalSecs = 45 * 60;
            sageTimerState.remainingSecs = 45 * 60;
            if (periodText) periodText.textContent = 'Deep 45m';
        } else {
            sageTimerState.period = 'today';
            sageTimerState.unit = 'HOURS';
            sageTimerState.totalSecs = 7 * 3600 + 16 * 60;
            sageTimerState.remainingSecs = 7 * 3600 + 16 * 60;
            if (periodText) periodText.textContent = 'Today';
        }

        if (sageTimerState.isRunning) {
            clearInterval(sageTimerState.timerInterval);
            sageTimerState.isRunning = false;
            const iconContainer = document.getElementById('sage-play-pause-icon');
            if (iconContainer) {
                iconContainer.innerHTML = '<polygon points="7,5 19,12 7,19"></polygon>';
            }
        }
        updateFocusTimerDisplay();
    };

    // ── Sound Notification Toggle ──
    window.toggleFocusSound = function() {
        sageTimerState.soundEnabled = !sageTimerState.soundEnabled;
        const btn = document.getElementById('focus-sound-btn');
        if (btn) btn.style.opacity = sageTimerState.soundEnabled ? '1' : '0.4';
        if (typeof showToast === 'function') {
            showToast(sageTimerState.soundEnabled ? 'Chime sound enabled 🔔' : 'Chime sound muted 🔕');
        }
    };

    // ── Theme Toggle (Cozy Light vs Night Dark) ──
    window.toggleFocusTheme = function() {
        const screenEl = document.getElementById('focus-screen');
        if (!screenEl) return;
        const isDark = screenEl.classList.toggle('dark-theme');
        sageTimerState.isDarkTheme = isDark;
        const icon = document.getElementById('focus-theme-icon');
        if (icon) icon.textContent = isDark ? '☀️' : '🌙';
        localStorage.setItem('axio_focus_theme', isDark ? 'dark' : 'light');
        if (typeof showToast === 'function') {
            showToast(isDark ? 'Cozy Dark Mode activated 🌙' : 'Serene Sage Day Mode ☀️');
        }
    };

    // Initialize on load
    document.addEventListener('DOMContentLoaded', () => {
        loadSavedSageData();
        updateFocusTimerDisplay();
    });
})();



// ===== AxioTune - Glass Sheet Header Ctrl+K Shortcut =====
document.addEventListener('keydown', function (e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    var input = document.getElementById('pch-search-input');
    if (input) {
      input.focus();
      if (input.select) input.select();
    }
  }
});

// ===== AxioTune - Live Album Posters (Apple Music editorialVideo) =====
window.AxioLivePoster = (function () {
  const clientCache = new Map();
  let reqSeq = 0;
  let activeKey = '';
  let activeMp4Url = '';
  let loadTimer = null;

  function isEnabled() {
    if (localStorage.getItem('axio_live_posters') === 'false') return false;
    if (document.body.classList.contains('performance-mode')) return false;
    if (document.body.classList.contains('disable-animations')) return false;
    return true;
  }

  function isPlayerVisible() {
    const ps = document.getElementById('player-screen');
    return !!(ps && !ps.classList.contains('hidden-screen') && !document.hidden);
  }

  function getVideoEl() {
    return document.getElementById('live-poster-video');
  }

  function clearVideo() {
    const video = getVideoEl();
    activeMp4Url = '';
    if (!video) return;
    video.classList.remove('is-ready');
    try { video.pause(); } catch (e) {}
    if (video.getAttribute('src')) {
      video.removeAttribute('src');
      try { video.load(); } catch (e) {}
    }
  }

  function attachVideo(mp4Url, token) {
    const video = getVideoEl();
    if (!video || !mp4Url || token !== reqSeq || !isEnabled()) return;
    if (activeMp4Url === mp4Url && video.getAttribute('src') === mp4Url) {
      if (isPlayerVisible() && video.paused) {
        video.play().catch(() => {});
      }
      return;
    }

    activeMp4Url = mp4Url;
    video.classList.remove('is-ready');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.src = mp4Url;

    const reveal = () => {
      if (token !== reqSeq || video.getAttribute('src') !== mp4Url) return;
      if (video.videoWidth > 0 && isEnabled()) {
        video.classList.add('is-ready');
      }
    };

    video.onloadeddata = reveal;
    video.onplaying = reveal;
    video.onerror = () => {
      if (token === reqSeq) clearVideo();
    };

    try { video.load(); } catch (e) {}
    if (isPlayerVisible()) {
      video.play().catch(() => {});
    }
  }

  async function resolveAndPlay(title, artist) {
    const cleanTitle = (title || '').trim();
    const cleanArtist = (artist || '').trim();
    if (!cleanTitle || cleanTitle === 'AxioTune' || cleanArtist === 'Ready to stream') {
      clearVideo();
      return;
    }

    const key = `${cleanTitle.toLowerCase()}||${cleanArtist.toLowerCase()}`;
    if (key === activeKey && activeMp4Url) {
      syncPlaybackState();
      return;
    }

    activeKey = key;
    const token = ++reqSeq;
    clearVideo();

    if (!isEnabled()) return;

    let data = clientCache.get(key);
    if (!data) {
      try {
        const params = new URLSearchParams({ title: cleanTitle, artist: cleanArtist });
        const resp = await fetch(`/api/live-poster?${params.toString()}`);
        if (!resp.ok) return;
        data = await resp.json();
        clientCache.set(key, data);
      } catch (e) {
        return;
      }
    }

    if (token !== reqSeq || !isEnabled()) return;
    if (data && data.found && data.mp4_url) {
      attachVideo(data.mp4_url, token);
    }
  }

  function scheduleFromDom() {
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      const title = document.getElementById('track-title')?.textContent || '';
      const artist = document.getElementById('track-artist')?.textContent || '';
      resolveAndPlay(title, artist);
    }, 90);
  }

  function syncPlaybackState() {
    const enabled = isEnabled();
    document.body.classList.toggle('live-posters-disabled', localStorage.getItem('axio_live_posters') === 'false');
    const video = getVideoEl();
    if (!enabled) {
      if (video) {
        video.classList.remove('is-ready');
        try { video.pause(); } catch (e) {}
      }
      return;
    }

    if (!activeMp4Url && activeKey) {
      scheduleFromDom();
      return;
    }

    if (!video || !activeMp4Url) return;
    if (isPlayerVisible()) {
      if (!video.getAttribute('src')) {
        attachVideo(activeMp4Url, reqSeq);
      } else {
        if (video.videoWidth > 0) video.classList.add('is-ready');
        if (video.paused) video.play().catch(() => {});
      }
    } else if (!video.paused) {
      try { video.pause(); } catch (e) {}
    }
  }

  function init() {
    const toggle = document.getElementById('live-poster-toggle');
    const saved = localStorage.getItem('axio_live_posters');
    const on = saved === null ? true : saved === 'true';
    if (toggle) {
      toggle.checked = on;
      toggle.addEventListener('change', (e) => {
        localStorage.setItem('axio_live_posters', String(e.target.checked));
        document.body.classList.toggle('live-posters-disabled', !e.target.checked);
        if (e.target.checked) {
          activeKey = '';
          scheduleFromDom();
        } else {
          syncPlaybackState();
        }
      });
    }
    document.body.classList.toggle('live-posters-disabled', !on);

    const titleEl = document.getElementById('track-title');
    if (titleEl) {
      new MutationObserver(() => {
        const nextTitle = (titleEl.textContent || '').trim();
        const nextArtist = (document.getElementById('track-artist')?.textContent || '').trim();
        const nextKey = `${nextTitle.toLowerCase()}||${nextArtist.toLowerCase()}`;
        if (nextKey !== activeKey) clearVideo();
        scheduleFromDom();
      }).observe(titleEl, { childList: true, characterData: true, subtree: true });
    }

    const playerEl = document.getElementById('player-screen');
    if (playerEl) {
      new MutationObserver(() => syncPlaybackState()).observe(playerEl, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    document.addEventListener('visibilitychange', syncPlaybackState);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    loadForTrack: resolveAndPlay,
    clear: clearVideo,
    syncPlaybackState
  };
})();

(function initAxioTasteOnboarding() {
  const STARTER_ARTISTS = [
    { name: 'The Weeknd', thumb: 'https://lh3.googleusercontent.com/U-SAmNOu4TynE818gLCfKsuHZ0U5YNEtO9mrjSI9WCCKERs98LzrCal5kajBBTQNwdcisoB2Bn-pHp4=w540-h540-p-l90-rj', browseId: 'UClYV6hHlupm_S_ObS1W-DYw' },
    { name: 'Arijit Singh', thumb: 'https://lh3.googleusercontent.com/W_yOqnKSDYyeVOY_AsXhuAtb6rW3vCL3GtJ9DA1GxWOrJfyeSOqzvTv_TkFHijdkVPXWutASBlRFPg=w540-h540-p-l90-rj', browseId: 'UCDxKh1gFWeYsqePvgVzmPoQ' },
    { name: 'Taylor Swift', thumb: 'https://yt3.googleusercontent.com/RCpTA6EXJQyjVFDosWOKa2SMmqkua_lA9mHPDWWciLwgqpZLz-k8rXWRF_367trrQ7up9BUwCbk6kRk=w540-h540-p-l90-rj', browseId: 'UCPC0L1d253x-KuMNwa05TpA' },
    { name: 'Seedhe Maut', thumb: 'https://yt3.googleusercontent.com/DUcKt_1YaJ_48_T_hlxWg285BGKkTfwNdzKRV82G-gHZVerUQ8FD8Dl2hkqHLUirrJDnG4C3RA=w540-h540-p-l90-rj', browseId: 'UCL0-89BZ7NWvJfmwDunDJ-A' },
    { name: 'Karan Aujla', thumb: 'https://lh3.googleusercontent.com/k7sgqqcV5VScaMZtTmS8W_tfouLVBpgyJII0epYE2Vjw1-zzhGgUCV51aHxZn6cmZKKJgUfNlIVpZg=w540-h540-p-l90-rj', browseId: 'UCSmK5WX5U4gdtebWjoL81og' },
    { name: 'Travis Scott', thumb: 'https://yt3.googleusercontent.com/r9k_FpAswxhQnl_cudiaT2ocWFccR6SzEFXgZ9a12iR5eDPSILlIL2EQewyQ-yYSt1JFyH1pqnoBXxs=w540-h540-p-l90-rj', browseId: 'UCf_gP4AMRSgAfyzbkeS9k4g' },
    { name: 'Diljit Dosanjh', thumb: 'https://yt3.googleusercontent.com/7EYXXMXY594V8y4sZT2aawmdKgDAGTu5jNm9C-HpR3jY9cZJ0NMxS__nZKBdWZ1PUpJPjc2BAA=w540-h540-p-l90-rj', browseId: 'UCJ2m-WpROlZCiZZID9r7NSQ' },
    { name: 'AP Dhillon', thumb: 'https://lh3.googleusercontent.com/yJh1MZL2FvtJz3YeDAUhTRpfdUSwdotWw8XmB_An-4coKiVG4pDpUGRAPV7ooqmzBP4HAWrtjPyAfI4=w540-h540-p-l90-rj', browseId: 'UCQmNiXx378nooDuZPA2fTAg' },
    { name: 'Shreya Ghoshal', thumb: 'https://yt3.ggpht.com/PgINZNe0qVxgMSXKG5vF82bNN4WCC12zgWsz9I7OLs4CLF9Cn0Vxq7Xc1ToupnzXrCv0nKfe3VM=w540-h540-p-l90-rj', browseId: 'UCrC-7fsdTCYeaRBpwA6j-Eg' },
    { name: 'Talwiinder', thumb: 'https://yt3.googleusercontent.com/0De49y6rapW7TKzBDdTt3U9HnYywH07Aor86krePXqqBEt4ZmLKOY93D54Qr8werS27mhfUWpEI=w540-h540-p-l90-rj', browseId: 'UCz8Qz331jq9EhY0a1iw67wQ' },
    { name: 'Billie Eilish', thumb: '', browseId: '' },
    { name: 'Kendrick Lamar', thumb: '', browseId: '' },
    { name: 'Tame Impala', thumb: '', browseId: '' },
    { name: 'Frank Ocean', thumb: '', browseId: '' },
    { name: 'Pritam', thumb: '', browseId: '' }
  ];

  const GENRE_OPTIONS = [
    'Pop',
    'Hip-Hop & Rap',
    'Indie & Alternative',
    'R&B / Soul',
    'Desi & Bollywood',
    'Punjabi',
    'Electronic & House',
    'Rock',
    'Lo-Fi & Chill',
    'Acoustic & Jazz'
  ];

  let artistCatalog = [...STARTER_ARTISTS];
  const selectedArtists = new Map();
  const selectedGenres = new Set();
  let searchDebounceTimer = null;

  function escapeText(str) {
    return String(str || '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function initialsFor(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function loadStoredTaste() {
    selectedArtists.clear();
    selectedGenres.clear();
    const prefs = typeof window.getTastePreferences === 'function'
      ? window.getTastePreferences()
      : { artists: [], genres: [] };
    let followed = [];
    try { followed = JSON.parse(localStorage.getItem('followedArtists') || '[]'); } catch(e) {}

    prefs.artists.forEach(name => {
      const existing = artistCatalog.find(a => a.name.toLowerCase() === name.toLowerCase())
        || followed.find(f => f && f.name && f.name.toLowerCase() === name.toLowerCase());
      const entry = existing
        ? { name: existing.name, thumb: existing.thumb || existing.cover || '', browseId: existing.browseId || '' }
        : { name, thumb: '', browseId: '' };
      if (!artistCatalog.some(a => a.name.toLowerCase() === entry.name.toLowerCase())) {
        artistCatalog.unshift(entry);
      }
      selectedArtists.set(entry.name.toLowerCase(), entry);
    });
    prefs.genres.forEach(g => selectedGenres.add(g));
  }

  function updateSummary() {
    const summaryEl = document.getElementById('taste-selection-summary');
    const saveBtn = document.getElementById('taste-save-btn');
    if (!summaryEl) return;
    const aCount = selectedArtists.size;
    const gCount = selectedGenres.size;
    if (aCount === 0 && gCount === 0) {
      summaryEl.textContent = 'Pick artists or genres, or skip for general picks';
    } else {
      summaryEl.textContent = `${aCount} ${aCount === 1 ? 'artist' : 'artists'} · ${gCount} ${gCount === 1 ? 'genre' : 'genres'} selected`;
    }
    if (saveBtn) {
      saveBtn.textContent = (aCount === 0 && gCount === 0) ? 'Continue to Home' : 'Build My Feed';
    }
  }

  function renderArtistsGrid() {
    const grid = document.getElementById('taste-artists-grid');
    if (!grid) return;
    grid.innerHTML = artistCatalog.map(art => {
      const isSelected = selectedArtists.has(art.name.toLowerCase());
      const safeName = escapeText(art.name);
      const initText = escapeText(initialsFor(art.name));
      const avatarHtml = art.thumb
        ? `<img src="${escapeText(art.thumb)}" alt="${safeName}" loading="lazy" onerror="this.remove();">`
        : '';
      return `
        <button type="button" class="axio-taste-artist-chip ${isSelected ? 'selected' : ''}" data-artist="${safeName}" aria-pressed="${isSelected}">
          <span class="axio-taste-check" aria-hidden="true">✓</span>
          <span class="axio-taste-avatar"><span>${initText}</span>${avatarHtml}</span>
          <span class="axio-taste-artist-name">${safeName}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.axio-taste-artist-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.artist || '';
        const key = name.toLowerCase();
        if (selectedArtists.has(key)) {
          selectedArtists.delete(key);
        } else {
          const entry = artistCatalog.find(a => a.name.toLowerCase() === key) || { name, thumb: '', browseId: '' };
          selectedArtists.set(key, entry);
        }
        renderArtistsGrid();
        updateSummary();
      });
    });
  }

  function renderGenresGrid() {
    const grid = document.getElementById('taste-genres-grid');
    if (!grid) return;
    grid.innerHTML = GENRE_OPTIONS.map(g => {
      const isSelected = selectedGenres.has(g);
      const safeG = escapeText(g);
      return `<button type="button" class="axio-taste-genre-chip ${isSelected ? 'selected' : ''}" data-genre="${safeG}" aria-pressed="${isSelected}">${safeG}</button>`;
    }).join('');

    grid.querySelectorAll('.axio-taste-genre-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const genre = btn.dataset.genre || '';
        if (selectedGenres.has(genre)) {
          selectedGenres.delete(genre);
        } else {
          selectedGenres.add(genre);
        }
        renderGenresGrid();
        updateSummary();
      });
    });
  }

  function hideSearchResults() {
    const resultsEl = document.getElementById('taste-artist-search-results');
    if (resultsEl) {
      resultsEl.classList.add('hidden');
      resultsEl.innerHTML = '';
    }
  }

  async function runArtistSearch(query) {
    const resultsEl = document.getElementById('taste-artist-search-results');
    if (!resultsEl) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      hideSearchResults();
      return;
    }
    try {
      const res = await fetch(`/api/suggest?q=${encodeURIComponent(trimmed)}&filter=artist`);
      const data = await res.json();
      const list = Array.isArray(data.results) ? data.results.filter(r => r && r.title) : [];
      if (list.length === 0) {
        resultsEl.innerHTML = `<div style="padding:10px;font-size:0.84rem;color:rgba(255,255,255,0.5);">No artists found for "${escapeText(trimmed)}"</div>`;
        resultsEl.classList.remove('hidden');
        return;
      }
      resultsEl.innerHTML = list.slice(0, 6).map(item => {
        const name = item.title;
        const picked = selectedArtists.has(name.toLowerCase());
        const thumb = item.cover || '';
        const imgTag = thumb ? `<img src="${escapeText(thumb)}" alt="" onerror="this.style.visibility='hidden'">` : '';
        return `
          <button type="button" class="axio-taste-search-item" data-name="${escapeText(name)}" data-thumb="${escapeText(thumb)}" data-browse="${escapeText(item.browseId || '')}">
            ${imgTag}
            <span class="axio-taste-search-item-meta">${escapeText(name)}</span>
            <span class="axio-taste-search-item-action">${picked ? 'Selected' : 'Add'}</span>
          </button>
        `;
      }).join('');
      resultsEl.classList.remove('hidden');

      resultsEl.querySelectorAll('.axio-taste-search-item').forEach(row => {
        row.addEventListener('click', () => {
          const entry = {
            name: row.dataset.name || '',
            thumb: row.dataset.thumb || '',
            browseId: row.dataset.browse || ''
          };
          const key = entry.name.toLowerCase();
          if (!artistCatalog.some(a => a.name.toLowerCase() === key)) {
            artistCatalog.unshift(entry);
          }
          selectedArtists.set(key, entry);
          const input = document.getElementById('taste-artist-search');
          const clearBtn = document.getElementById('taste-artist-search-clear');
          if (input) input.value = '';
          if (clearBtn) clearBtn.classList.add('hidden');
          hideSearchResults();
          renderArtistsGrid();
          updateSummary();
        });
      });
    } catch(e) {
      hideSearchResults();
    }
  }

  window.openTasteOnboarding = function(allowEdit = false) {
    const overlay = document.getElementById('axio-taste-onboarding');
    if (!overlay) return;
    if (!allowEdit && localStorage.getItem('axio_taste_onboarded')) return;
    loadStoredTaste();
    renderArtistsGrid();
    renderGenresGrid();
    updateSummary();
    hideSearchResults();
    overlay.classList.remove('hidden');
  };

  window.closeTasteOnboarding = function() {
    const overlay = document.getElementById('axio-taste-onboarding');
    if (overlay) overlay.classList.add('hidden');
  };

  window.maybeOpenTasteOnboarding = function() {
    try {
      const loginEl = document.getElementById('axio-login-screen');
      const loginVisible = loginEl && !loginEl.classList.contains('login-dismissed');
      if (loginVisible) return;
      if (!localStorage.getItem('axio_taste_onboarded')) {
        window.openTasteOnboarding(false);
      }
    } catch(e) {}
  };

  function saveTasteAndRefresh(skipped = false) {
    try {
      if (skipped && selectedArtists.size === 0 && selectedGenres.size === 0) {
        localStorage.setItem('axio_taste_onboarded', 'skipped');
        window.closeTasteOnboarding();
        return;
      }

      const artistsList = Array.from(selectedArtists.values());
      const prefsPayload = {
        artists: artistsList.map(a => a.name),
        genres: Array.from(selectedGenres)
      };
      localStorage.setItem('axio_taste_prefs', JSON.stringify(prefsPayload));
      localStorage.setItem('axio_taste_onboarded', 'done');

      if (artistsList.length > 0) {
        let followed = [];
        try { followed = JSON.parse(localStorage.getItem('followedArtists') || '[]'); } catch(e) {}
        artistsList.forEach(art => {
          const exists = followed.some(f => f && f.name && f.name.toLowerCase() === art.name.toLowerCase());
          if (!exists) {
            followed.push({ name: art.name, thumb: art.thumb || '', browseId: art.browseId || '' });
          }
        });
        localStorage.setItem('followedArtists', JSON.stringify(followed));
      }

      window.closeTasteOnboarding();
      if (typeof window.populateHomeTopArtists === 'function') window.populateHomeTopArtists();
      if (typeof window.loadTrendingFeeds === 'function') window.loadTrendingFeeds(true);
      if (typeof showToast === 'function' && (prefsPayload.artists.length > 0 || prefsPayload.genres.length > 0)) {
        showToast('Personalized your Quick Picks & Home feed');
      }
    } catch(e) {
      window.closeTasteOnboarding();
    }
  }

  function wireControls() {
    const searchInput = document.getElementById('taste-artist-search');
    const clearBtn = document.getElementById('taste-artist-search-clear');
    const skipBtn = document.getElementById('taste-skip-btn');
    const saveBtn = document.getElementById('taste-save-btn');
    const overlay = document.getElementById('axio-taste-onboarding');

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const val = searchInput.value;
        if (clearBtn) clearBtn.classList.toggle('hidden', !val.trim());
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => runArtistSearch(val), 240);
      });
    }
    if (clearBtn && searchInput) {
      clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearBtn.classList.add('hidden');
        hideSearchResults();
        searchInput.focus();
      });
    }
    if (skipBtn) skipBtn.addEventListener('click', () => saveTasteAndRefresh(true));
    if (saveBtn) saveBtn.addEventListener('click', () => saveTasteAndRefresh(false));
    if (overlay) {
      overlay.addEventListener('click', e => {
        if (e.target === overlay && localStorage.getItem('axio_taste_onboarded')) {
          window.closeTasteOnboarding();
        }
      });
    }

    if (localStorage.getItem('axio_login_dismissed') === 'true' && !localStorage.getItem('axio_taste_onboarded')) {
      setTimeout(() => window.maybeOpenTasteOnboarding(), 320);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireControls);
  } else {
    wireControls();
  }
})();
