/**
 * AxioTune Desktop Interactive Smart Stacks Engine (> 768px only, zero mobile impact)
 * - Unified rAF scheduler + IntersectionObserver viewport culling + auto-sleep at rest
 * - All 6 stacks run in seamless infinite circular loops so cards never run out
 * - Shared global feed deduplicator + local play/skip/banish telemetry
 */
(function () {
    'use strict';

    const STATS_KEY = 'ax_track_stats_v1';
    const BANISHED_KEY = 'ax_banished_tracks_v1';
    const BANISH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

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

    const FALLBACK_EDITS = [
        { id: 'edit_1', t: 'Blinding Lights (Slowed + Reverb)', a: 'The Weeknd Edit', img: 'cover_starboy.jpg', videoId: 'fHI8X4OXluQ' },
        { id: 'edit_2', t: 'Metamorphosis (Phonk)', a: 'INTERWORLD', img: 'cover_dracula.jpg', videoId: 'lJvRohYSrZM' },
        { id: 'edit_3', t: 'Memory Reboot (Slowed)', a: 'VOJ, Narvent', img: 'cover_wide_awake.jpg', videoId: 'wL8DVHuWI7Y' },
        { id: 'edit_4', t: 'After Dark (Slowed + Reverb)', a: 'Mr.Kitty Edit', img: 'cover_34_35.jpg', videoId: 'sVx1mJDeUjY' },
        { id: 'edit_5', t: 'Rapture (Slowed)', a: 'Interworld', img: 'cover_harleys.jpg', videoId: '8pQ1_8g6j2w' },
        { id: 'edit_6', t: 'Sahara (Phonk)', a: 'Hensonn', img: 'cover_positions.jpg', videoId: 'pIZ0QRWK0zg' }
    ];

    // ── Optimized Single-Loop Scheduler (Intersection + Idle Auto-Sleep) ──
    function createScheduler() {
        const tasks = new Set();
        let rafId = null;

        function loop(ts) {
            let activeCount = 0;
            tasks.forEach((task) => {
                if (!document.body.contains(task.el)) {
                    tasks.delete(task);
                    return;
                }
                if (task.visible && !task.settled && !document.hidden) {
                    const keepRunning = task.step(ts);
                    if (keepRunning) activeCount += 1;
                    else task.settled = true;
                }
            });
            if (activeCount > 0) rafId = requestAnimationFrame(loop);
            else rafId = null;
        }

        function wake(task) {
            if (!task) return;
            task.settled = false;
            if (!rafId && task.visible && !document.hidden) {
                rafId = requestAnimationFrame(loop);
            }
        }

        const observer = typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    tasks.forEach((task) => {
                        if (task.el === entry.target) {
                            task.visible = entry.isIntersecting;
                            if (task.visible && !task.settled) wake(task);
                        }
                    });
                });
            }, { rootMargin: '140px' })
            : null;

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && !rafId) {
                const anyAwake = Array.from(tasks).some(t => t.visible && !t.settled);
                if (anyAwake) rafId = requestAnimationFrame(loop);
            }
        });

        function register(el, stepFn) {
            const task = { el, step: stepFn, visible: true, settled: false };
            tasks.add(task);
            if (observer) observer.observe(el);
            wake(task);
            return () => wake(task);
        }

        return { register };
    }

    function readJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed != null ? parsed : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
    }

    function getHistory() {
        try {
            if (typeof window.getHistoryList === 'function') {
                const list = window.getHistoryList();
                if (Array.isArray(list) && list.length) return list;
            }
        } catch (_) {}
        const arr = readJson('music_history_full', []);
        return Array.isArray(arr) ? arr : [];
    }

    function getLiked() {
        try {
            if (typeof window.getLikedSongs === 'function') {
                const list = window.getLikedSongs();
                if (Array.isArray(list) && list.length) return list;
            }
        } catch (_) {}
        const arr = readJson('liked_songs', []);
        return Array.isArray(arr) ? arr : [];
    }

    function getBanishedMap() {
        const map = readJson(BANISHED_KEY, {});
        const now = Date.now();
        let dirty = false;
        Object.keys(map).forEach((k) => {
            if (!map[k] || map[k].until <= now) {
                delete map[k];
                dirty = true;
            }
        });
        if (dirty) writeJson(BANISHED_KEY, map);
        return map;
    }

    function banishTrack(s) {
        if (!s) return;
        const map = getBanishedMap();
        const k = s.videoId || s.id || normText(s.t);
        if (!k) return;
        map[k] = { until: Date.now() + BANISH_TTL_MS, title: s.t, artist: s.a };
        writeJson(BANISHED_KEY, map);
    }

    function likeTrack(s) {
        if (!s) return;
        const liked = getLiked();
        const title = s.t || s.title || '';
        const artist = s.a || s.artist || '';
        const vid = s.videoId || s.id || '';
        const exists = liked.some(x => (x.videoId && vid && x.videoId === vid) || (x.title === title && x.artist === artist));
        if (!exists) {
            liked.unshift({ title, artist, cover: s.img || '', videoId: vid, likedAt: new Date().toISOString() });
            writeJson('liked_songs', liked);
            try {
                fetch('/api/library/likes/toggle', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ video_id: vid, title, artist, cover: s.img || '' })
                }).catch(() => {});
            } catch (_) {}
        }
        if (typeof showToast === 'function') showToast(`Liked "${title}"`);
    }

    function normText(v) {
        return String(v || '').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function trackKey(s) {
        if (!s) return '';
        return (s.videoId || s.id || '') + '::' + normText(s.t || s.title);
    }

    function upgradeThumb(url, vid) {
        if (!url && vid) return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        if (!url) return 'default_cover.jpg';
        if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
            return url.includes('=') ? url.split('=')[0] + '=w600-h600-l90-rj' : url;
        }
        if (url.includes('ytimg.com/vi/') || url.includes('youtube.com/vi/')) {
            return url.replace('/mqdefault.jpg', '/hqdefault.jpg').replace('/default.jpg', '/hqdefault.jpg');
        }
        return url;
    }

    function bindImgFallback(imgEl, s, portraitCrop) {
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
        imgEl.addEventListener('load', () => {
            if (imgEl.naturalWidth === 120 && imgEl.naturalHeight === 90 && !imgEl.dataset.hqTried && s && s.videoId) {
                imgEl.dataset.hqTried = '1';
                imgEl.src = `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg`;
            } else if (portraitCrop && imgEl.src.includes('hqdefault.jpg')) {
                imgEl.classList.add('yt-crop');
            }
        });
    }

    function formatTrack(item) {
        if (!item) return null;
        const vid = item.videoId || item.id || '';
        if (String(vid).startsWith('test_')) return null;
        const title = item.title || item.t || 'Unknown Title';
        const artist = item.artist || item.a || item.uploader || 'Unknown Artist';
        const img = upgradeThumb(item.cover || item.thumbnail || item.img || '', vid);
        return { id: vid || title, videoId: vid, t: title, a: artist, img };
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

    // ── Play / Skip / Time-of-Day Telemetry ──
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
            if (activeVid) {
                recordOutcome(activeVid, true);
                activeVid = null;
            }
        });
    }

    function scoreTrackForHour(s, hour) {
        const stats = readJson(STATS_KEY, {});
        const st = stats[s.videoId || s.id];
        if (!st) return 0;
        const hrCount = (st.hours && st.hours[String(hour)]) || 0;
        return st.completions * 3 + hrCount * 2 - st.skips * 2.5;
    }

    function createDeduplicator() {
        const usedIds = new Set();
        const usedTitles = new Set();
        const banished = getBanishedMap();

        function isFree(s) {
            if (!s) return false;
            const id = s.videoId || s.id;
            const nt = normText(s.t);
            if (id && banished[id]) return false;
            if (nt && banished[nt]) return false;
            if (id && usedIds.has(id)) return false;
            if (nt && usedTitles.has(nt)) return false;
            return true;
        }

        function reserveList(list) {
            (list || []).forEach((s) => {
                if (s.videoId) usedIds.add(s.videoId);
                else if (s.id) usedIds.add(s.id);
                const nt = normText(s.t);
                if (nt) usedTitles.add(nt);
            });
        }

        function claim(candidates, limit) {
            const out = [];
            (candidates || []).forEach((s) => {
                if (!isFree(s) || out.length >= limit) return;
                reserveList([s]);
                out.push(s);
            });
            return out;
        }

        return { claim, reserveList, isFree };
    }

    async function fetchJson(url) {
        try {
            const r = await fetch(url);
            return r.ok ? await r.json() : null;
        } catch (_) {
            return null;
        }
    }

    async function fetchRecs(videoId, query) {
        if (videoId) {
            const d = await fetchJson('/api/recommendations?video_id=' + encodeURIComponent(videoId));
            const list = d && (d.tracks || d.results || (d.section && d.section.contents));
            if (Array.isArray(list) && list.length) return list.map(formatTrack).filter(Boolean);
        }
        if (query) {
            const d = await fetchJson('/api/multi_search?q=' + encodeURIComponent(query));
            const list = d && [].concat(d.songs || [], d.videos || []);
            if (Array.isArray(list) && list.length) return list.map(formatTrack).filter(Boolean);
        }
        return [];
    }

    // ── 01. INFINITE VELOCITY THROW DECK ("New For You") ──
    function mountThrowDeck(stageEl, footerEl, initialPool, scheduler) {
        let pool = initialPool.slice();
        let fetchingMore = false;
        let dragX = 0, dragY = 0, rot = 0, vx = 0, dragging = false;
        let captured = false, pointerId = null, startX = 0, startY = 0;
        let flying = null;

        function setFooter() {
            const top = pool[0];
            footerEl.innerHTML = top
                ? `<strong>${top.t} — ${top.a}</strong><span>Infinite loop • ${pool.length} queued</span>`
                : `<strong>No unseen tracks</strong><span>Resetting loop…</span>`;
        }

        async function topUpPool(seedTrack) {
            if (fetchingMore || !seedTrack) return;
            fetchingMore = true;
            const banished = getBanishedMap();
            const existing = new Set(pool.map(trackKey));
            const more = await fetchRecs(seedTrack.videoId, `${seedTrack.t} ${seedTrack.a}`);
            more.forEach((m) => {
                const k = trackKey(m);
                const id = m.videoId || m.id;
                if (id && !banished[id] && !existing.has(k)) {
                    existing.add(k);
                    pool.push(m);
                }
            });
            fetchingMore = false;
            setFooter();
        }

        function renderCards() {
            stageEl.innerHTML = '';
            const visible = pool.slice(0, 4);
            visible.forEach((s, pos) => {
                const el = document.createElement('div');
                el.className = pos === 0 ? 'ax-dk-throw ax-dk-focusable' : 'ax-dk-throw';
                if (pos === 0) el.tabIndex = 0;
                el.innerHTML = `
                    <img src="${s.img}" alt="${s.t}">
                    <div class="ax-dk-badge like">LIKE ♥</div>
                    <div class="ax-dk-badge toss">HIDE ✕</div>
                    <div class="ax-dk-throw-meta"><b>${s.t}</b><span>${s.a}</span></div>
                `;
                bindImgFallback(el.querySelector('img'), s, false);
                if (pos === 0) {
                    el.addEventListener('click', () => {
                        if (Math.hypot(dragX, dragY) < 8 && !flying) onPlay(s);
                    });
                    el.addEventListener('keydown', (e) => {
                        if (e.key === 'ArrowRight') { e.preventDefault(); commitSwipe(1); }
                        else if (e.key === 'ArrowLeft') { e.preventDefault(); commitSwipe(-1); }
                        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPlay(s); }
                    });
                }
                stageEl.appendChild(el);
            });
            setFooter();
        }

        let wake = () => {};

        function commitSwipe(dir) {
            if (!pool.length || flying) return;
            const acted = pool[0];
            flying = { dir };
            vx = dir * 26;
            wake();

            if (dir > 0) likeTrack(acted);
            else {
                banishTrack(acted);
                if (typeof showToast === 'function') showToast(`Hidden "${acted.t}" for 30 days`);
            }

            setTimeout(() => {
                const popped = pool.shift();
                // Infinite loop guarantee: Liked songs recycle to the tail; Hidden songs only stay out unless pool would become empty
                if (dir > 0) {
                    pool.push(popped);
                } else if (pool.length === 0) {
                    pool = CURATED_LIBRARY.filter(c => !getBanishedMap()[c.videoId || c.id]);
                    if (!pool.length) pool = CURATED_LIBRARY.slice();
                }
                if (pool.length <= 4) topUpPool(pool[pool.length - 1] || acted);
                dragX = 0; dragY = 0; rot = 0; vx = 0; flying = null;
                renderCards();
                wake();
            }, 210);
        }

        stageEl.addEventListener('pointerdown', (e) => {
            if (!pool.length || flying) return;
            dragging = true; captured = false; pointerId = e.pointerId;
            startX = e.clientX; startY = e.clientY;
            dragX = 0; dragY = 0; vx = 0;
            wake();
        });
        stageEl.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!captured && Math.hypot(dx, dy) > 6) {
                captured = true;
                try { stageEl.setPointerCapture(pointerId); } catch (_) {}
            }
            if (captured) {
                vx = dx - dragX;
                dragX = dx;
                dragY = dy * 0.2;
                rot = dx * 0.08;
                wake();
            }
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            if (captured) { try { stageEl.releasePointerCapture(pointerId); } catch (_) {} }
            captured = false;
            if (Math.abs(dragX) > 68 || Math.abs(vx) > 10) commitSwipe(dragX >= 0 ? 1 : -1);
            else wake();
        }
        stageEl.addEventListener('pointerup', endDrag);
        stageEl.addEventListener('pointercancel', endDrag);

        renderCards();
        wake = scheduler.register(stageEl, () => {
            let moving = dragging || Boolean(flying);
            if (flying) {
                dragX += vx;
                rot += flying.dir * 2.4;
            } else if (!dragging) {
                if (Math.abs(dragX) > 0.2 || Math.abs(dragY) > 0.2 || Math.abs(rot) > 0.05) {
                    dragX *= 0.78; dragY *= 0.78; rot *= 0.78;
                    moving = true;
                } else {
                    dragX = 0; dragY = 0; rot = 0;
                }
            }
            const cards = stageEl.querySelectorAll('.ax-dk-throw');
            cards.forEach((el, pos) => {
                if (pos === 0) {
                    const fade = flying ? Math.max(0, 1 - Math.abs(dragX) / 260) : 1;
                    el.style.zIndex = '20';
                    el.style.opacity = fade.toFixed(2);
                    el.style.transform = `translate3d(${dragX.toFixed(1)}px, ${dragY.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
                    const lB = el.querySelector('.ax-dk-badge.like');
                    const tB = el.querySelector('.ax-dk-badge.toss');
                    if (lB) lB.style.opacity = Math.max(0, Math.min(1, dragX / 68)).toFixed(2);
                    if (tB) tB.style.opacity = Math.max(0, Math.min(1, -dragX / 68)).toFixed(2);
                } else {
                    const lift = Math.min(1, Math.abs(dragX) / 140);
                    const eff = pos - lift * 0.85;
                    el.style.zIndex = String(20 - pos);
                    el.style.opacity = String(Math.max(0.25, 1 - eff * 0.24));
                    el.style.transform = `translate3d(0, ${(eff * 11).toFixed(1)}px, 0) scale(${(1 - eff * 0.065).toFixed(3)})`;
                }
            });
            return moving;
        });

        return {
            likeTop: () => commitSwipe(1),
            tossTop: () => commitSwipe(-1),
            replacePool: (next) => { pool = next.slice(); renderCards(); wake(); }
        };
    }

    // ── 02. CIRCULAR 4:5 PORTRAIT LOUVER ("Edits, Slowed & Phonk") ──
    function mountPortraitLouver(stageEl, footerEl, initialPool, scheduler) {
        let songs = initialPool.slice();
        let wavePos = 0, targetPos = 0, vel = 0;
        let slats = [];
        let stageW = stageEl.clientWidth || 520;
        let dragging = false, startX = 0, lastX = 0;
        let lastActive = -1;
        let wake = () => {};

        if (typeof ResizeObserver !== 'undefined') {
            new ResizeObserver((entries) => {
                if (entries[0]) stageW = entries[0].contentRect.width || 520;
                wake();
            }).observe(stageEl);
        }

        function modIdx(v) {
            const N = Math.max(1, songs.length);
            return ((Math.round(v) % N) + N) % N;
        }

        function updateFooter() {
            const act = modIdx(wavePos);
            const t = songs[act];
            if (t) footerEl.innerHTML = `<strong>${t.t} — ${t.a}</strong><span>Circular 4:5 Audio Edits</span>`;
        }

        function build() {
            stageEl.innerHTML = '';
            slats = songs.map((s, i) => {
                const el = document.createElement('div');
                el.className = 'ax-dk-slat ax-dk-focusable';
                el.tabIndex = 0;
                el.innerHTML = `
                    <img src="${s.img}" alt="${s.t}">
                    <div class="ax-dk-slat-dim"></div>
                    <span class="ax-dk-slat-pill">AUDIO EDIT</span>
                    <div class="ax-dk-slat-cap"><b>${s.t}</b><span>${s.a}</span></div>
                `;
                bindImgFallback(el.querySelector('img'), s, true);
                el.addEventListener('click', () => {
                    if (Math.abs(lastX - startX) > 6) return;
                    const N = songs.length;
                    const diff = ((i - wavePos) % N + N * 1.5) % N - N * 0.5;
                    if (Math.abs(diff) < 0.35) onPlay(s);
                    else { targetPos = wavePos + diff; wake(); }
                });
                stageEl.appendChild(el);
                return { el, dim: el.querySelector('.ax-dk-slat-dim') };
            });
            updateFooter();
        }

        stageEl.addEventListener('pointerdown', (e) => {
            dragging = true; startX = e.clientX; lastX = e.clientX; vel = 0; wake();
        });
        stageEl.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - lastX;
            lastX = e.clientX;
            targetPos -= dx * 0.011;
            wavePos -= dx * 0.011;
            vel = -dx * 0.011;
            wake();
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            targetPos = Math.round(wavePos + vel * 4);
            wake();
        }
        stageEl.addEventListener('pointerup', endDrag);
        stageEl.addEventListener('pointercancel', endDrag);

        stageEl.addEventListener('wheel', (e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
                e.preventDefault();
                const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
                targetPos += d * 0.004;
                wake();
            }
        }, { passive: false });

        build();
        wake = scheduler.register(stageEl, () => {
            let moving = dragging;
            if (!dragging) {
                const force = (targetPos - wavePos) * 0.16;
                vel = (vel + force) * 0.74;
                wavePos += vel;
                if (Math.abs(targetPos - wavePos) > 0.004 || Math.abs(vel) > 0.004) moving = true;
                else { wavePos = targetPos; vel = 0; }
            }

            const N = Math.max(1, slats.length);
            const pitch = Math.min(44, Math.max(26, (stageW - 220) / Math.max(1, Math.min(N, 7) - 1)));
            const act = modIdx(wavePos);
            if (act !== lastActive) { lastActive = act; updateFooter(); }

            slats.forEach(({ el, dim }, i) => {
                const d = ((i - wavePos) % N + N * 1.5) % N - N * 0.5;
                const weight = Math.exp(-(d * d) / 1.1);
                const tx = d * pitch + Math.tanh(d * 1.15) * 60;
                const tz = weight * 95 - Math.abs(d) * 32;
                const rotY = Math.tanh(d * 1.35) * -65;
                const sc = 0.84 + weight * 0.17;
                const edgeFade = Math.max(0, 1 - Math.max(0, Math.abs(d) - 2.6) / 1.0);

                el.style.zIndex = String(Math.round(50 - Math.abs(d) * 6));
                el.style.opacity = edgeFade.toFixed(2);
                dim.style.opacity = Math.max(0, 1 - weight * 1.15).toFixed(2);
                el.style.transform = `translate3d(${tx.toFixed(1)}px, 0, ${tz.toFixed(1)}px) rotateY(${rotY.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
                el.classList.toggle('is-open', weight > 0.72);
            });
            return moving;
        });

        return {
            step: (delta) => { targetPos = Math.round(targetPos) + delta; wake(); },
            replacePool: (next) => { songs = next.slice(); wavePos = 0; targetPos = 0; vel = 0; build(); wake(); }
        };
    }

    // ── 03. CIRCULAR LYRIC-PEEK WAVE ("Lyrics Dekho, Fir Suno") ──
    function mountLyricPeek(stageEl, footerEl, initialPool, scheduler) {
        let tracks = initialPool.slice();
        let idx = 0, peeling = false, peelProg = 0, dragY = 0, dragging = false, startY = 0;
        const lyricHooks = {};
        let wake = () => {};

        function updateFooter() {
            const front = tracks[idx];
            if (front) footerEl.innerHTML = `<strong>${front.t} — ${front.a}</strong><span>Circular Lyric Hooks</span>`;
        }

        async function hydrateLyrics(list) {
            const queue = list.slice(0, 6);
            for (let i = 0; i < queue.length; i += 2) {
                await Promise.all(queue.slice(i, i + 2).map(async (s) => {
                    const key = trackKey(s);
                    if (lyricHooks[key]) return;
                    const d = await fetchJson(`/api/lyrics?videoId=${encodeURIComponent(s.videoId || '')}&title=${encodeURIComponent(s.t)}&artist=${encodeURIComponent(s.a)}`);
                    let hook = '';
                    if (d && Array.isArray(d.lines) && d.lines.length) {
                        const clean = d.lines.map(l => (typeof l === 'string' ? l : l.text || '')).map(x => x.trim()).filter(x => x.length > 6);
                        if (clean.length >= 2) hook = `"${clean[0]} / ${clean[1]}"`;
                        else if (clean.length === 1) hook = `"${clean[0]}"`;
                    } else if (d && d.lyrics) {
                        const raw = d.lyrics.split(/\r?\n/).map(x => x.trim()).filter(x => x.length > 6 && !x.startsWith('['));
                        if (raw.length >= 2) hook = `"${raw[0]} / ${raw[1]}"`;
                    }
                    if (hook) {
                        lyricHooks[key] = hook;
                        renderCards();
                        wake();
                    }
                }));
            }
        }

        function renderCards() {
            stageEl.innerHTML = '';
            tracks.forEach((s, i) => {
                const el = document.createElement('div');
                el.className = 'ax-dk-lyric ax-dk-focusable';
                if ((i - idx + tracks.length) % tracks.length === 0) el.tabIndex = 0;
                const hook = lyricHooks[trackKey(s)] || `Tap to listen to "${s.t}" by ${s.a}`;
                el.innerHTML = `
                    <img src="${s.img}" alt="${s.t}">
                    <div class="ax-dk-lyric-body">
                        <div class="ax-dk-lyric-hook">${hook}</div>
                        <div class="ax-dk-lyric-sub">${s.t} • ${s.a}</div>
                    </div>
                `;
                bindImgFallback(el.querySelector('img'), s, false);
                el.addEventListener('click', () => {
                    const pos = (i - idx + tracks.length) % tracks.length;
                    if (pos === 0 && Math.abs(dragY) < 8) onPlay(s);
                });
                stageEl.appendChild(el);
            });
            updateFooter();
        }

        function triggerPeel() {
            if (peeling || tracks.length < 2) return;
            peeling = true; peelProg = 0; dragY = 0; wake();
        }

        stageEl.addEventListener('pointerdown', (e) => { dragging = true; startY = e.clientY; dragY = 0; wake(); });
        stageEl.addEventListener('pointermove', (e) => {
            if (!dragging || peeling) return;
            const dy = e.clientY - startY;
            if (dy < -8) { dragY = Math.max(-75, dy); wake(); }
        });
        stageEl.addEventListener('pointerup', () => {
            if (!dragging) return;
            dragging = false;
            if (dragY < -36) triggerPeel();
            else { dragY = 0; wake(); }
        });

        renderCards();
        hydrateLyrics(tracks);
        wake = scheduler.register(stageEl, () => {
            let moving = dragging || peeling;
            if (peeling) {
                peelProg += 0.075;
                if (peelProg >= 1) {
                    peeling = false; peelProg = 0;
                    idx = (idx + 1) % tracks.length;
                    updateFooter();
                }
            } else if (!dragging && Math.abs(dragY) > 0.2) {
                dragY *= 0.78;
                moving = true;
            } else if (!dragging) {
                dragY = 0;
            }

            const N = tracks.length;
            stageEl.querySelectorAll('.ax-dk-lyric').forEach((el, i) => {
                const pos = (i - idx + N) % N;
                if (peeling && pos === 0) {
                    el.style.zIndex = '40';
                    el.style.opacity = Math.max(0, 1 - peelProg * 1.25).toFixed(2);
                    el.style.transform = `translate3d(${(peelProg * 42).toFixed(1)}px, ${(-peelProg * 115).toFixed(1)}px, 0) rotate(${(peelProg * 7).toFixed(1)}deg) scale(${(1 - peelProg * 0.08).toFixed(3)})`;
                } else if (pos <= 3) {
                    const eff = peeling ? pos - Math.min(1, peelProg * 1.1) : pos;
                    const ty = (pos === 0 && !peeling ? dragY : 0) - eff * 14;
                    el.style.zIndex = String(30 - pos);
                    el.style.opacity = String(Math.max(0, 1 - eff * 0.28));
                    el.style.transform = `translate3d(${(eff * 7).toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${(1 - eff * 0.055).toFixed(3)})`;
                } else {
                    el.style.zIndex = '0';
                    el.style.opacity = '0';
                }
            });
            return moving;
        });

        return {
            peelNext: triggerPeel,
            replacePool: (next) => { tracks = next.slice(); idx = 0; renderCards(); hydrateLyrics(tracks); wake(); }
        };
    }

    // ── 04. CIRCULAR 3D VINYL CRATE FLIPPER ("Purane Favorites") ──
    function mountVinylCrate(stageEl, footerEl, initialPool, scheduler) {
        let tracks = initialPool.slice();
        let idx = 0, flipped = false;
        let crateStartY = 0, crateDragged = false;
        let wake = () => {};

        const disc = document.createElement('div');
        disc.className = 'ax-dk-disc';
        disc.innerHTML = `<img src="${tracks[0]?.img || 'default_cover.jpg'}" alt="">`;

        function syncDisc() {
            const front = tracks[idx];
            if (!front) return;
            disc.querySelector('img').src = front.img;
            disc.style.transform = flipped ? 'translateY(-44px) rotate(130deg)' : 'translateY(-6px) rotate(0deg)';
            footerEl.innerHTML = `<strong>${front.t} — ${front.a}</strong><span>${flipped ? 'Tap sleeve to spin audio' : 'Tap sleeve to slide vinyl'}</span>`;
        }

        function build() {
            stageEl.innerHTML = '';
            stageEl.appendChild(disc);
            tracks.forEach((s, i) => {
                const el = document.createElement('div');
                el.className = 'ax-dk-crate ax-dk-focusable';
                if (i === idx) el.tabIndex = 0;
                el.innerHTML = `<img src="${s.img}" alt="${s.t}">`;
                bindImgFallback(el.querySelector('img'), s, false);
                el.addEventListener('click', () => {
                    if (crateDragged) return;
                    if ((i - idx + tracks.length) % tracks.length !== 0) return;
                    if (flipped) onPlay(s);
                    else { flipped = true; syncDisc(); wake(); }
                });
                stageEl.appendChild(el);
            });
            syncDisc();
        }

        function step(delta) {
            flipped = false;
            idx = (idx + delta + tracks.length) % tracks.length;
            syncDisc();
            wake();
        }

        stageEl.addEventListener('pointerdown', (e) => { crateStartY = e.clientY; crateDragged = false; });
        stageEl.addEventListener('pointerup', (e) => {
            const dy = e.clientY - crateStartY;
            if (Math.abs(dy) > 36) { crateDragged = true; step(dy > 0 ? 1 : -1); }
        });

        build();
        wake = scheduler.register(stageEl, () => {
            const N = tracks.length;
            stageEl.querySelectorAll('.ax-dk-crate').forEach((el, i) => {
                const pos = (i - idx + N) % N;
                if (pos === 0) {
                    el.style.zIndex = '25';
                    el.style.opacity = '1';
                    el.style.transform = flipped
                        ? 'translate3d(0, 16px, 26px) rotateX(-16deg) scale(1.03)'
                        : 'translate3d(0, 10px, 16px) rotateX(0deg) scale(1)';
                } else if (pos <= 3) {
                    el.style.zIndex = String(20 - pos);
                    el.style.opacity = String(Math.max(0.25, 1 - pos * 0.25));
                    el.style.transform = `translate3d(0, ${(10 - pos * 15)}px, ${(-pos * 32)}px) scale(${(1 - pos * 0.06).toFixed(3)})`;
                } else {
                    el.style.zIndex = '0';
                    el.style.opacity = '0';
                }
            });
            return false; // settles immediately after frame!
        });

        return { step, replacePool: (next) => { tracks = next.slice(); idx = 0; flipped = false; build(); wake(); } };
    }

    // ── 05. INFINITE DEPTH DRUM ROLLER ("Abhi Ke Mood Se") ──
    function mountTimeDrum(stageEl, footerEl, initialPool, scheduler) {
        let tracks = initialPool.slice();
        let drumIdx = 0, targetIdx = 0, vel = 0, dragging = false, startY = 0;
        let lastSnapped = -1;
        let wake = () => {};

        function updateFooter() {
            const N = Math.max(1, tracks.length);
            const snapped = ((Math.round(drumIdx) % N) + N) % N;
            const t = tracks[snapped];
            if (t) footerEl.innerHTML = `<strong>${t.t} — ${t.a}</strong><span>Ranked by skip &amp; hour score</span>`;
        }

        function build() {
            stageEl.innerHTML = '';
            tracks.forEach((s, i) => {
                const el = document.createElement('div');
                el.className = 'ax-dk-drum ax-dk-focusable';
                el.innerHTML = `
                    <img src="${s.img}" alt="${s.t}">
                    <div class="ax-dk-drum-info"><b>${s.t}</b><span>${s.a}</span></div>
                `;
                bindImgFallback(el.querySelector('img'), s, false);
                el.addEventListener('click', () => {
                    const N = tracks.length;
                    const snapped = ((Math.round(drumIdx) % N) + N) % N;
                    if (snapped === i) onPlay(s);
                    else { targetIdx += ((i - drumIdx) % N + N * 1.5) % N - N * 0.5; wake(); }
                });
                stageEl.appendChild(el);
            });
            updateFooter();
        }

        stageEl.addEventListener('pointerdown', (e) => { dragging = true; startY = e.clientY; vel = 0; wake(); });
        stageEl.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dy = e.clientY - startY;
            startY = e.clientY;
            targetIdx -= dy * 0.015;
            drumIdx -= dy * 0.015;
            wake();
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            targetIdx = Math.round(targetIdx);
            wake();
        }
        stageEl.addEventListener('pointerup', endDrag);
        stageEl.addEventListener('pointercancel', endDrag);

        build();
        wake = scheduler.register(stageEl, () => {
            let moving = dragging;
            if (!dragging) {
                vel = (vel + (targetIdx - drumIdx) * 0.16) * 0.76;
                drumIdx += vel;
                if (Math.abs(targetIdx - drumIdx) > 0.004 || Math.abs(vel) > 0.004) moving = true;
                else { drumIdx = targetIdx; vel = 0; }
            }
            const N = Math.max(1, tracks.length);
            const snapped = ((Math.round(drumIdx) % N) + N) % N;
            if (snapped !== lastSnapped) { lastSnapped = snapped; updateFooter(); }

            stageEl.querySelectorAll('.ax-dk-drum').forEach((el, i) => {
                const diff = ((i - drumIdx) % N + N * 1.5) % N - N * 0.5;
                const ang = diff * 0.44;
                const ty = Math.sin(ang) * 116;
                const tz = Math.cos(ang) * 58 - 58;
                const rx = -diff * 22;
                const sc = Math.max(0.76, 1 - Math.abs(diff) * 0.08);
                const op = Math.max(0, 1 - Math.max(0, Math.abs(diff) - 1.5) * 0.6);
                el.style.zIndex = String(Math.round(40 - Math.abs(diff) * 10));
                el.style.opacity = op.toFixed(2);
                el.style.transform = `translate3d(0, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateX(${rx.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
                el.classList.toggle('is-center', i === snapped && Math.abs(diff) < 0.4);
            });
            return moving;
        });

        return {
            step: (delta) => { targetIdx = Math.round(targetIdx) + delta; wake(); },
            replacePool: (next) => { tracks = next.slice(); drumIdx = 0; targetIdx = 0; vel = 0; build(); wake(); }
        };
    }

    // ── 06. INFINITE LOOP DIAGONAL SHEAR PORTAL ("Original -> Slowed / Remix") ──
    function mountShearPortal(stageEl, footerEl, initialChain, scheduler) {
        let chain = initialChain.slice();
        let idx = 0;
        let split = 0, targetSplit = 0, phase = 'idle';
        let dragging = false, startX = 0, startY = 0;
        let wake = () => {};

        stageEl.innerHTML = `
            <div class="ax-dk-portal-stage">
                <div class="ax-dk-portal-under"><img alt=""></div>
                <div class="ax-dk-portal-half ax-dk-portal-top"><img alt=""></div>
                <div class="ax-dk-portal-half ax-dk-portal-bot"><img alt=""></div>
                <div class="ax-dk-portal-seam"></div>
            </div>
        `;
        const pStage = stageEl.querySelector('.ax-dk-portal-stage');
        const underEl = stageEl.querySelector('.ax-dk-portal-under');
        const topEl = stageEl.querySelector('.ax-dk-portal-top');
        const botEl = stageEl.querySelector('.ax-dk-portal-bot');
        const seamEl = stageEl.querySelector('.ax-dk-portal-seam');

        function syncFaces() {
            const front = chain[idx % chain.length];
            const under = chain[(idx + 1) % chain.length];
            if (!front || !under) return;
            underEl.querySelector('img').src = under.img;
            topEl.querySelector('img').src = front.img;
            botEl.querySelector('img').src = front.img;
            footerEl.innerHTML = `<strong>Front: ${front.t}</strong><span>Shear → ${under.t}</span>`;
        }

        function triggerShear() {
            if (phase === 'completing' || chain.length < 2) return;
            phase = 'completing';
            targetSplit = 1.05;
            wake();
        }

        pStage.addEventListener('pointerdown', (e) => {
            if (phase === 'completing') return;
            dragging = true; startX = e.clientX; startY = e.clientY; phase = 'dragging'; wake();
        });
        pStage.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            split = Math.min(1.02, Math.hypot(e.clientX - startX, e.clientY - startY) / 130);
            targetSplit = split;
            wake();
        });
        function endDrag() {
            if (!dragging) return;
            dragging = false;
            if (split > 0.34) triggerShear();
            else { phase = 'idle'; targetSplit = 0; wake(); }
        }
        pStage.addEventListener('pointerup', endDrag);
        pStage.addEventListener('pointercancel', endDrag);

        syncFaces();
        wake = scheduler.register(stageEl, () => {
            let moving = dragging;
            if (phase === 'completing') {
                split += (1.05 - split) * 0.21;
                moving = true;
                if (split >= 0.99) {
                    const played = chain[(idx + 1) % chain.length];
                    idx = (idx + 1) % chain.length;
                    split = 0; targetSplit = 0; phase = 'idle';
                    syncFaces();
                    onPlay(played);
                    moving = false;
                }
            } else if (phase === 'idle') {
                if (Math.abs(targetSplit - split) > 0.005) {
                    split += (targetSplit - split) * 0.22;
                    moving = true;
                } else {
                    split = targetSplit;
                }
            }

            const s = Math.max(0, split);
            const fade = Math.max(0, 1 - Math.max(0, s - 0.45) * 1.9);
            topEl.style.opacity = fade.toFixed(2);
            botEl.style.opacity = fade.toFixed(2);
            topEl.style.transform = `translate3d(${(-s * 96).toFixed(1)}px, ${(-s * 76).toFixed(1)}px, 0) rotate(${(-s * 13).toFixed(1)}deg)`;
            botEl.style.transform = `translate3d(${(s * 96).toFixed(1)}px, ${(s * 76).toFixed(1)}px, 0) rotate(${(s * 13).toFixed(1)}deg)`;
            underEl.style.transform = `scale(${(0.84 + 0.16 * Math.min(1, s * 1.15)).toFixed(3)})`;
            seamEl.style.opacity = (Math.sin(Math.min(1, s * 1.1) * Math.PI) * 0.95).toFixed(2);
            seamEl.style.transform = `translate(-50%, -50%) rotate(-45deg) scaleX(${(0.25 + s * 0.85).toFixed(2)})`;
            return moving;
        });

        return {
            shear: triggerShear,
            setChain: (nextChain) => { if (nextChain.length >= 2) { chain = nextChain.slice(); idx = 0; syncFaces(); wake(); } }
        };
    }

    function getTimeContext() {
        const hr = new Date().getHours();
        if (hr >= 5 && hr < 12) return { label: 'Morning Energy', hr };
        if (hr >= 12 && hr < 17) return { label: 'Deep Focus', hr };
        if (hr >= 17 && hr < 22) return { label: 'Evening Chill', hr };
        return { label: 'Late Night', hr };
    }

    async function initDesktopStacks() {
        if (window.innerWidth <= 768) return;
        const container = document.getElementById('ax-desktop-stacks');
        if (!container || container.dataset.initialized === '1') return;
        container.dataset.initialized = '1';

        initPlaySkipTelemetry();
        const scheduler = createScheduler();
        const dedup = createDeduplicator();
        const history = getHistory();
        const liked = getLiked();
        const timeCtx = getTimeContext();

        const seed1 = history.length > 0 ? formatTrack(history[0]) : CURATED_LIBRARY[0];
        const seed2 = history.find(h => normText(h.title) !== normText(seed1.t))
            ? formatTrack(history.find(h => normText(h.title) !== normText(seed1.t)))
            : CURATED_LIBRARY[1];

        const initNew = dedup.claim(CURATED_LIBRARY.filter(c => c.t !== seed1.t), 3);
        const initEdits = dedup.claim(FALLBACK_EDITS, 6);
        const initLyrics = dedup.claim(CURATED_LIBRARY.slice(3), 3);
        const forgottenRaw = [].concat(liked.slice().reverse(), history.slice(5)).map(formatTrack).filter(Boolean);
        const initCap = dedup.claim(forgottenRaw.length ? forgottenRaw : CURATED_LIBRARY.slice(5), 4);
        const initDrum = dedup.claim(CURATED_LIBRARY, 5).sort((a, b) => scoreTrackForHour(b, timeCtx.hr) - scoreTrackForHour(a, timeCtx.hr));
        const initChain = [
            seed1,
            { id: 'alt_' + seed1.videoId, t: `${seed1.t} (Slowed + Reverb)`, a: seed1.a, img: seed1.img, videoId: seed1.videoId },
            seed2,
            { id: 'alt_' + seed2.videoId, t: `${seed2.t} (Remix / Edits)`, a: seed2.a, img: seed2.img, videoId: seed2.videoId }
        ];

        container.innerHTML = `
            <div class="ax-dk-header">
                <div>
                    <div class="ax-dk-kicker">Interactive Discovery</div>
                    <h2 class="ax-dk-heading">Personalized Smart Stacks</h2>
                </div>
            </div>
            <div class="ax-dk-grid">
                <article class="ax-dk-card" id="dk-sec-new">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">01 / Infinite Swipe Loop</div>
                            <h3 class="ax-dk-title">New For You</h3>
                            <p class="ax-dk-sub">Drag right ♥ to Like &amp; queue • Drag left ✕ to hide 30d</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-btn-toss">Hide ✕</button>
                            <button type="button" class="ax-dk-btn" id="dk-btn-like">Like ♥</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-new"></div>
                    <div class="ax-dk-foot" id="dk-foot-new"></div>
                </article>

                <article class="ax-dk-card" id="dk-sec-edits">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">02 / Audio-Only 4:5 Reels</div>
                            <h3 class="ax-dk-title">Edits, Slowed &amp; Phonk</h3>
                            <p class="ax-dk-sub">Viral YouTube edits cropped to 4:5 posters • zero video playback</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-edit-prev">←</button>
                            <button type="button" class="ax-dk-btn" id="dk-edit-next">→</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-edits"></div>
                    <div class="ax-dk-foot" id="dk-foot-edits"></div>
                </article>

                <article class="ax-dk-card" id="dk-sec-lyrics">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">03 / Chorus Preview</div>
                            <h3 class="ax-dk-title">Lyrics Dekho, Fir Suno</h3>
                            <p class="ax-dk-sub">Read synced hook lines before committing to the full track</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-lyric-peel">Peel Next ↗</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-lyrics"></div>
                    <div class="ax-dk-foot" id="dk-foot-lyrics"></div>
                </article>

                <article class="ax-dk-card" id="dk-sec-capsule">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">04 / Time Capsule</div>
                            <h3 class="ax-dk-title">Purane Favorites</h3>
                            <p class="ax-dk-sub">Older likes &amp; buried gems • Tap front sleeve to pull vinyl</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-crate-next">Flip ↓</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-capsule"></div>
                    <div class="ax-dk-foot" id="dk-foot-capsule"></div>
                </article>

                <article class="ax-dk-card" id="dk-sec-drum">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">05 / Smart Telemetry</div>
                            <h3 class="ax-dk-title">Abhi Ke Mood Se • ${timeCtx.label}</h3>
                            <p class="ax-dk-sub">Spin the drum • Ranked by completion rate &amp; hour of day</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-drum-prev">↑</button>
                            <button type="button" class="ax-dk-btn" id="dk-drum-next">↓</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-drum"></div>
                    <div class="ax-dk-foot" id="dk-foot-drum"></div>
                </article>

                <article class="ax-dk-card" id="dk-sec-portal">
                    <div class="ax-dk-card-head">
                        <div>
                            <div class="ax-dk-num">06 / Version Switch Loop</div>
                            <h3 class="ax-dk-title">Original → Slowed / Remix</h3>
                            <p class="ax-dk-sub">Cleave diagonally across covers to cycle original &amp; alt cuts</p>
                        </div>
                        <div class="ax-dk-actions">
                            <button type="button" class="ax-dk-btn" id="dk-shear-btn">Shear ⟋</button>
                        </div>
                    </div>
                    <div class="ax-dk-stage" id="dk-stage-portal"></div>
                    <div class="ax-dk-foot" id="dk-foot-portal"></div>
                </article>
            </div>
        `;

        const throwCtrl = mountThrowDeck(document.getElementById('dk-stage-new'), document.getElementById('dk-foot-new'), initNew, scheduler);
        document.getElementById('dk-btn-like').onclick = () => throwCtrl.likeTop();
        document.getElementById('dk-btn-toss').onclick = () => throwCtrl.tossTop();

        const editCtrl = mountPortraitLouver(document.getElementById('dk-stage-edits'), document.getElementById('dk-foot-edits'), initEdits, scheduler);
        document.getElementById('dk-edit-prev').onclick = () => editCtrl.step(-1);
        document.getElementById('dk-edit-next').onclick = () => editCtrl.step(1);

        const lyricCtrl = mountLyricPeek(document.getElementById('dk-stage-lyrics'), document.getElementById('dk-foot-lyrics'), initLyrics, scheduler);
        document.getElementById('dk-lyric-peel').onclick = () => lyricCtrl.peelNext();

        const crateCtrl = mountVinylCrate(document.getElementById('dk-stage-capsule'), document.getElementById('dk-foot-capsule'), initCap, scheduler);
        document.getElementById('dk-crate-next').onclick = () => crateCtrl.step(1);

        const drumCtrl = mountTimeDrum(document.getElementById('dk-stage-drum'), document.getElementById('dk-foot-drum'), initDrum, scheduler);
        document.getElementById('dk-drum-prev').onclick = () => drumCtrl.step(-1);
        document.getElementById('dk-drum-next').onclick = () => drumCtrl.step(1);

        const shearCtrl = mountShearPortal(document.getElementById('dk-stage-portal'), document.getElementById('dk-foot-portal'), initChain, scheduler);
        document.getElementById('dk-shear-btn').onclick = () => shearCtrl.shear();

        // Live Hydration with Strict Global De-duplication
        const liveDedup = createDeduplicator();
        const recentKeys = new Set(history.slice(0, 6).map(h => h.videoId || h.id).filter(Boolean));

        const [recs, editsData, quickData, alt1Data, alt2Data, trendingData] = await Promise.all([
            fetchRecs(seed1.videoId, `${seed1.t} ${seed1.a}`),
            fetchJson('/api/multi_search?q=' + encodeURIComponent(`${seed1.a !== 'Tame Impala ft. JENNIE' ? seed1.a + ' ' : ''}slowed reverb phonk edit`)),
            fetchJson('/api/quick_picks'),
            fetchJson('/api/multi_search?q=' + encodeURIComponent(`${seed1.t} slowed reverb`)),
            fetchJson('/api/multi_search?q=' + encodeURIComponent(`${seed2.t} slowed reverb`)),
            fetchJson('/api/trending')
        ]);

        const freshRecs = (recs || []).filter(r => !recentKeys.has(r.videoId));
        const editVideos = editsData ? [].concat(editsData.videos || [], editsData.songs || []).map(formatTrack).filter(Boolean) : [];
        const trendSongs = trendingData && trendingData.trending ? trendingData.trending.map(formatTrack).filter(Boolean) : [];
        const topGlobal = trendingData && trendingData.top_songs ? trendingData.top_songs.map(formatTrack).filter(Boolean) : [];
        const quickList = quickData && quickData.section && Array.isArray(quickData.section.contents)
            ? quickData.section.contents.map(formatTrack).filter(Boolean)
            : [];
        const rankedMood = quickList.concat(topGlobal).sort((a, b) => scoreTrackForHour(b, timeCtx.hr) - scoreTrackForHour(a, timeCtx.hr));

        const newLive = freshRecs.length >= 3 ? liveDedup.claim(freshRecs, 10) : [];
        if (newLive.length < 3) liveDedup.reserveList(initNew);
        else throwCtrl.replacePool(newLive);

        const editsLive = editVideos.length >= 4 ? liveDedup.claim(editVideos, 8) : [];
        if (editsLive.length < 4) liveDedup.reserveList(initEdits);
        else editCtrl.replacePool(editsLive);

        const lyricLive = trendSongs.length >= 3 ? liveDedup.claim(trendSongs, 7) : [];
        if (lyricLive.length < 3) liveDedup.reserveList(initLyrics);
        else lyricCtrl.replacePool(lyricLive);

        const capPool = forgottenRaw.concat(trendSongs.slice(5), topGlobal);
        const capLive = capPool.length >= 3 ? liveDedup.claim(capPool, 8) : [];
        if (capLive.length < 3) liveDedup.reserveList(initCap);
        else crateCtrl.replacePool(capLive);

        const drumLive = rankedMood.length >= 4 ? liveDedup.claim(rankedMood, 9) : [];
        if (drumLive.length >= 4) drumCtrl.replacePool(drumLive);

        const chain = [];
        const m1 = alt1Data && [].concat(alt1Data.videos || [], alt1Data.songs || []).find(x => x.videoId && x.videoId !== seed1.videoId);
        const m2 = alt2Data && [].concat(alt2Data.videos || [], alt2Data.songs || []).find(x => x.videoId && x.videoId !== seed2.videoId);
        chain.push(seed1, m1 ? formatTrack(m1) : initChain[1], seed2, m2 ? formatTrack(m2) : initChain[3]);
        if (topGlobal.length >= 2) {
            chain.push(topGlobal[0], topGlobal[1]);
        }
        shearCtrl.setChain(chain);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDesktopStacks);
    } else {
        initDesktopStacks();
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (window.innerWidth > 768) initDesktopStacks();
        }, 250);
    }, { passive: true });
})();
