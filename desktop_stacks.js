/**
 * AxioTune Desktop "Right Now" Artwork Stack (> 768px only)
 * - Clean full-width Home section placed directly after "Because you listened to"
 * - Artwork-first infinite circular 3D depth drum (no boxes, no pill rows)
 * - Local skip/completion/hour scoring + rAF idle auto-sleep via IntersectionObserver
 */
(function () {
    'use strict';

    const STATS_KEY = 'ax_track_stats_v1';
    const CURATED_LIBRARY = [
        { id: 'dracula', t: 'Dracula', a: 'Tame Impala ft. JENNIE', img: 'cover_dracula.jpg', videoId: '7Tst_QhP4lI' },
        { id: 'wide_awake', t: 'Wide Awake', a: 'Katy Perry', img: 'cover_wide_awake.jpg', videoId: 'k0BWlvnBmIE' },
        { id: 'harleys', t: 'Harleys In Hawaii', a: 'Katy Perry', img: 'cover_harleys.jpg', videoId: 'sQEgke1107Y' },
        { id: '34_35', t: '34+35', a: 'Ariana Grande', img: 'cover_34_35.jpg', videoId: 'B6_iQ9MaNBo' },
        { id: 'positions', t: 'positions', a: 'Ariana Grande', img: 'cover_positions.jpg', videoId: 'tcYodQoapMg' },
        { id: 'attention', t: 'Attention', a: 'Charlie Puth', img: 'cover_attention.jpg', videoId: 'nfs8NYg7yQM' },
        { id: 'starboy', t: 'Starboy', a: 'The Weeknd ft. Daft Punk', img: 'cover_starboy.jpg', videoId: '34Na4j8AVgA' },
        { id: 'something_about_you', t: 'Something About You', a: 'Eyedress, Dent May', img: 'cover_something_about_you.jpg', videoId: 'P1Z9s8yJ7g0' }
    ];

    function readJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
    }

    function upgradeThumb(url, vid) {
        if (!url && vid) return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        if (!url) return 'default_cover.jpg';
        if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
            return url.includes('=') ? url.split('=')[0] + '=w600-h600-l90-rj' : url;
        }
        return url;
    }

    function bindImgFallback(imgEl, s) {
        if (!imgEl) return;
        imgEl.addEventListener('error', () => {
            if (!imgEl.dataset.hqTried && s && s.videoId) {
                imgEl.dataset.hqTried = '1';
                imgEl.src = `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg`;
            } else if (!imgEl.dataset.defTried) {
                imgEl.dataset.defTried = '1';
                imgEl.src = 'default_cover.jpg';
            }
        });
    }

    function normTitle(v) {
        return String(v || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\b(ft|feat)\b.*$/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function formatTrack(item) {
        if (!item) return null;
        const vid = item.videoId || item.id || '';
        if (String(vid).startsWith('test_')) return null;
        const title = item.title || item.t || 'Unknown Title';
        const artist = item.artist || item.a || item.uploader || 'Unknown Artist';
        return { id: vid || title, videoId: vid, t: title, a: artist, img: upgradeThumb(item.cover || item.thumbnail || item.img || '', vid) };
    }

    function onPlay(s) {
        if (!s) return;
        if (typeof window.playSong === 'function') {
            window.playSong(s.videoId || s.id, {
                title: s.t,
                artist: s.a,
                cover: s.img || 'default_cover.jpg',
                videoId: s.videoId || s.id
            });
        } else if (typeof window.searchAndPlay === 'function') {
            window.searchAndPlay(s.t + ' ' + s.a);
        }
    }

    function initPlaySkipTelemetry() {
        if (window._axDesktopTelemetryBound || typeof audioPlayer === 'undefined') return;
        window._axDesktopTelemetryBound = true;
        let activeVid = null, maxPct = 0, maxSec = 0, durSec = 0;

        function recordOutcome(vid, completed) {
            if (!vid) return;
            const stats = readJson(STATS_KEY, {});
            const entry = stats[vid] || { plays: 0, skips: 0, completions: 0, hours: {}, lastPlayed: 0 };
            entry.plays += 1;
            entry.lastPlayed = Date.now();
            const hr = String(new Date().getHours());
            if (completed || maxPct >= 0.72) {
                entry.completions += 1;
                entry.hours[hr] = (entry.hours[hr] || 0) + 1;
            } else if (durSec > 50 && maxSec > 1 && maxSec < 22 && maxPct < 0.25) {
                entry.skips += 1;
            }
            stats[vid] = entry;
            writeJson(STATS_KEY, stats);
        }

        audioPlayer.addEventListener('play', () => {
            const vid = typeof currentVideoId !== 'undefined' ? currentVideoId : null;
            if (vid && vid !== activeVid) {
                if (activeVid) recordOutcome(activeVid, false);
                activeVid = vid;
                maxPct = 0; maxSec = 0; durSec = 0;
            }
        });
        audioPlayer.addEventListener('timeupdate', () => {
            const cur = Number(audioPlayer.currentTime) || 0;
            const dur = Number(audioPlayer.duration) || 0;
            if (cur > maxSec) maxSec = cur;
            if (dur > 0) {
                durSec = dur;
                const p = cur / dur;
                if (p > maxPct) maxPct = p;
            }
        });
        audioPlayer.addEventListener('ended', () => {
            if (activeVid) { recordOutcome(activeVid, true); activeVid = null; }
        });
    }

    function scoreTrackForHour(s, hour) {
        const stats = readJson(STATS_KEY, {});
        const st = stats[s.videoId || s.id];
        if (!st) return 0;
        const hrCount = (st.hours && st.hours[String(hour)]) || 0;
        return st.completions * 3 + hrCount * 2 - st.skips * 2.5;
    }

    function getTimeContext() {
        const hr = new Date().getHours();
        if (hr >= 5 && hr < 12) return { label: 'Morning Energy', hr };
        if (hr >= 12 && hr < 17) return { label: 'Deep Focus', hr };
        if (hr >= 17 && hr < 22) return { label: 'Evening Chill', hr };
        return { label: 'Late Night', hr };
    }

    async function fetchJson(url) {
        try {
            const r = await fetch(url);
            return r.ok ? await r.json() : null;
        } catch (_) {
            return null;
        }
    }

    async function initDesktopRightNow() {
        if (window.innerWidth <= 768) return;
        const container = document.getElementById('ax-desktop-stacks');
        if (!container || container.dataset.initialized === '1') return;
        container.dataset.initialized = '1';

        initPlaySkipTelemetry();
        const timeCtx = getTimeContext();

        let tracks = CURATED_LIBRARY.slice().sort((a, b) => scoreTrackForHour(b, timeCtx.hr) - scoreTrackForHour(a, timeCtx.hr));
        let drumIdx = 0, targetIdx = 0, vel = 0, dragging = false, startY = 0, dragTravel = 0;
        let lastSnapped = -1;
        let rafId = null, isVisible = true, settled = false;

        container.innerHTML = `
            <div class="home-section" id="dk-sec-rightnow">
                <div class="ax-rn-head">
                    <h2 class="section-title">Right Now &bull; ${timeCtx.label}</h2>
                    <div class="ax-rn-controls">
                        <button type="button" class="ax-rn-nav" id="ax-rn-prev" aria-label="Previous track">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>
                        </button>
                        <button type="button" class="ax-rn-nav" id="ax-rn-next" aria-label="Next track">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>
                        </button>
                    </div>
                </div>
                <div class="ax-rn-layout">
                    <div class="ax-rn-stage" id="ax-rn-stage"></div>
                    <div class="ax-rn-info">
                        <div class="ax-rn-context">Selected for this hour</div>
                        <h3 class="ax-rn-active-title" id="ax-rn-title">—</h3>
                        <div class="ax-rn-active-artist" id="ax-rn-artist">—</div>
                        <button type="button" class="ax-rn-play" id="ax-rn-play">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                            <span>Play Now</span>
                        </button>
                        <div class="ax-rn-upnext" id="ax-rn-upnext"></div>
                    </div>
                </div>
            </div>
        `;

        const stage = document.getElementById('ax-rn-stage');
        const titleEl = document.getElementById('ax-rn-title');
        const artistEl = document.getElementById('ax-rn-artist');
        const upNextEl = document.getElementById('ax-rn-upnext');

        function modIdx(v) {
            const N = Math.max(1, tracks.length);
            return ((Math.round(v) % N) + N) % N;
        }

        function updateSpotlight(active) {
            const cur = tracks[active];
            if (!cur) return;
            titleEl.textContent = cur.t;
            artistEl.textContent = cur.a;

            upNextEl.innerHTML = '';
            for (let offset = 1; offset <= 3; offset++) {
                const nextI = (active + offset) % tracks.length;
                const s = tracks[nextI];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ax-rn-row';
                btn.innerHTML = `
                    <img src="${s.img}" alt="${s.t}">
                    <div class="ax-rn-row-meta"><b>${s.t}</b><span>${s.a}</span></div>
                `;
                bindImgFallback(btn.querySelector('img'), s);
                btn.addEventListener('click', () => {
                    const N = tracks.length;
                    const diff = ((nextI - drumIdx) % N + N * 1.5) % N - N * 0.5;
                    targetIdx = drumIdx + diff;
                    wake();
                });
                upNextEl.appendChild(btn);
            }
        }

        function buildCards() {
            stage.innerHTML = '';
            tracks.forEach((s, i) => {
                const el = document.createElement('div');
                el.className = 'ax-rn-card';
                el.tabIndex = 0;
                el.innerHTML = `<img src="${s.img}" alt="${s.t}">`;
                bindImgFallback(el.querySelector('img'), s);
                el.addEventListener('click', () => {
                    if (dragTravel > 6) return;
                    const N = tracks.length;
                    if (modIdx(drumIdx) === i) {
                        onPlay(s);
                    } else {
                        const diff = ((i - drumIdx) % N + N * 1.5) % N - N * 0.5;
                        targetIdx = drumIdx + diff;
                        wake();
                    }
                });
                stage.appendChild(el);
            });
            lastSnapped = modIdx(drumIdx);
            updateSpotlight(lastSnapped);
            wake();
        }

        function tick() {
            rafId = null;
            if (!document.body.contains(stage) || !isVisible || document.hidden) return;

            let moving = dragging;
            if (!dragging) {
                vel = (vel + (targetIdx - drumIdx) * 0.16) * 0.76;
                drumIdx += vel;
                if (Math.abs(targetIdx - drumIdx) > 0.004 || Math.abs(vel) > 0.004) moving = true;
                else { drumIdx = targetIdx; vel = 0; }
            }

            const N = Math.max(1, tracks.length);
            const active = modIdx(drumIdx);
            if (active !== lastSnapped) {
                lastSnapped = active;
                updateSpotlight(active);
            }

            stage.querySelectorAll('.ax-rn-card').forEach((el, i) => {
                const diff = ((i - drumIdx) % N + N * 1.5) % N - N * 0.5;
                const absD = Math.abs(diff);
                const ty = diff * 54;
                const tz = -absD * 92;
                const rx = -diff * 12;
                const sc = Math.max(0.7, 1 - absD * 0.11);
                const op = Math.max(0, 1 - Math.max(0, absD - 1.5) * 0.65);

                el.style.zIndex = String(Math.round(50 - absD * 10));
                el.style.opacity = op.toFixed(2);
                el.style.transform = `translate3d(0, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateX(${rx.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
            });

            if (moving) rafId = requestAnimationFrame(tick);
            else settled = true;
        }

        function wake() {
            settled = false;
            if (!rafId && isVisible && !document.hidden) {
                rafId = requestAnimationFrame(tick);
            }
        }

        if (typeof IntersectionObserver !== 'undefined') {
            new IntersectionObserver((entries) => {
                if (entries[0]) {
                    isVisible = entries[0].isIntersecting;
                    if (isVisible && !settled) wake();
                }
            }, { rootMargin: '120px' }).observe(stage);
        }

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && isVisible && !settled) wake();
        });

        stage.addEventListener('pointerdown', (e) => {
            dragging = true; startY = e.clientY; dragTravel = 0; vel = 0; wake();
        });
        stage.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dy = e.clientY - startY;
            startY = e.clientY;
            dragTravel += Math.abs(dy);
            targetIdx -= dy * 0.012;
            drumIdx -= dy * 0.012;
            wake();
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            targetIdx = Math.round(targetIdx);
            wake();
        }
        stage.addEventListener('pointerup', endDrag);
        stage.addEventListener('pointercancel', endDrag);

        document.getElementById('ax-rn-prev').onclick = () => { targetIdx = Math.round(targetIdx) - 1; wake(); };
        document.getElementById('ax-rn-next').onclick = () => { targetIdx = Math.round(targetIdx) + 1; wake(); };
        document.getElementById('ax-rn-play').onclick = () => onPlay(tracks[modIdx(drumIdx)]);

        buildCards();

        // Hydrate live personalized hour-ranked tracks
        const [quickData, trendData] = await Promise.all([
            fetchJson('/api/quick_picks'),
            fetchJson('/api/trending')
        ]);

        const seen = new Set();
        const seenTitles = new Set();
        const combined = [];
        const addList = (arr) => {
            (arr || []).forEach((item) => {
                const t = formatTrack(item);
                const nt = t ? normTitle(t.t) : '';
                if (t && t.videoId && !seen.has(t.videoId) && (!nt || !seenTitles.has(nt))) {
                    seen.add(t.videoId);
                    if (nt) seenTitles.add(nt);
                    combined.push(t);
                }
            });
        };
        if (quickData && quickData.section && Array.isArray(quickData.section.contents)) {
            addList(quickData.section.contents);
        }
        if (trendData && Array.isArray(trendData.top_songs)) {
            addList(trendData.top_songs);
        }
        if (combined.length >= 5) {
            tracks = combined.slice(0, 10).sort((a, b) => scoreTrackForHour(b, timeCtx.hr) - scoreTrackForHour(a, timeCtx.hr));
            drumIdx = 0; targetIdx = 0; vel = 0;
            buildCards();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDesktopRightNow);
    } else {
        initDesktopRightNow();
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (window.innerWidth > 768) initDesktopRightNow();
        }, 250);
    }, { passive: true });
})();
