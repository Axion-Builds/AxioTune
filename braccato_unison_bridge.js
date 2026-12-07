/**
 * AxioTune <-> Official @kawarp/core (v1.4.0) + @braccato/core (v1.22.0) + Unison Theme Bridge
 * Uses upstream MIT modules directly for desktop WebGL shader & synchronized lyrics rendering.
 */
import Kawarp from "./vendor/kawarp-core/dist/index.js";
import "./vendor/braccato-core/dist/element.js";
import { injectRomanization, injectTranslation, removeRomanization, removeTranslation } from "./vendor/braccato-core/dist/index.js";

// Expose upstream Kawarp v1.4.0 globally and notify AxioShaderEngine
window.Kawarp = Kawarp;
window.dispatchEvent(new CustomEvent("axio:kawarp-ready", { detail: { Kawarp } }));

/**
 * Exact bright-artwork luminance measurement ported from better-lyrics/shaders
 * (contents/lib/artworkBrightness.ts).
 */
const HIGHLIGHT_PERCENTILE = 0.9;
const MAX_TARGET_REDUCTION = 0.8;

window.AxioArtworkBrightness = {
    measureHighlightLuminance(rgbaPixels) {
        const pixelCount = (rgbaPixels?.length || 0) / 4;
        if (pixelCount <= 0) return 0;
        const luminances = new Float32Array(pixelCount);
        for (let i = 0; i < pixelCount; i++) {
            const o = i * 4;
            luminances[i] = (0.2126 * rgbaPixels[o] + 0.7152 * rgbaPixels[o + 1] + 0.0722 * rgbaPixels[o + 2]) / 255;
        }
        luminances.sort();
        return luminances[Math.min(pixelCount - 1, Math.floor(pixelCount * HIGHLIGHT_PERCENTILE))];
    },
    brightnessForHighlight(highlightLuminance, dimStrength = 0.65) {
        const clampedStrength = Math.min(1, Math.max(0, dimStrength));
        const target = 1 - MAX_TARGET_REDUCTION * clampedStrength;
        if (highlightLuminance <= target) return 1;
        return Math.max(0.28, target / Math.max(0.01, highlightLuminance));
    }
};

/**
 * Exact Unison theme stylesheet (better-lyrics/unison web/src/components/braccato-theme.css)
 * bridged cleanly to AxioTune's desktop font/size CSS custom properties.
 */
const UNISON_BRACCATO_THEME = `
/*
blyrics-hide-instrumental-only = true;
blyrics-letter-wave = true;
*/

.blyrics-container {
	--blyrics-font-family: var(--lyrics-font-family, Satoshi, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif);
	--blyrics-font-size: var(--lyrics-font-size, clamp(1.85rem, 3.15vw, 2.85rem));
	--blyrics-font-weight: 600;
	--blyrics-line-height: 1.4;
	--blyrics-padding: 1rem;
	--blyrics-scale: 0.96;
	--blyrics-active-scale: var(--axio-lrc-active-scale, 1);
	--blyrics-hover-scale: 1.01;
	--blyrics-animate-line-scale: var(--axio-lrc-animate-scale, 1);
	--blyrics-animate-word-wobble: var(--axio-lrc-animate-wobble, 1);
	--blyrics-animate-highlight-glow: var(--axio-lrc-animate-glow, 1);
	--blyrics-glow-color: var(--axio-lrc-glow-color, color(display-p3 1 1 1 / 0.65));
	--blyrics-highlight-glow-radius-from: var(--axio-lrc-glow-radius, 0.72rem);
	--blyrics-highlight-glow-radius-to: var(--axio-lrc-glow-radius-to, 0.36rem);
	--blyrics-word-wobble-transform-from: var(--axio-lrc-wobble-from, scaleX(1));
	--blyrics-word-wobble-transform-peak: var(--axio-lrc-wobble-peak, translateX(0.03em) scaleX(1.015));
	--blyrics-word-wobble-transform-settle: var(--axio-lrc-wobble-settle, translateX(0) scaleX(1));
	--blyrics-word-wobble-transform-to: var(--axio-lrc-wobble-to, scaleX(1));
	--blyrics-letter-wave-transform: var(--axio-lrc-wave-peak, translateY(-0.045em));
	--blyrics-letter-wave-settle: var(--axio-lrc-wave-settle, translateY(-0.015em));
	--blyrics-letter-wave-duration: 0.75s;
	--blyrics-letter-wave-emphasis-scale: 1.09;
	--blyrics-highlight-swipe-start-to: var(--axio-lrc-swipe-start-to, 1.4);
	--blyrics-highlight-swipe-end-to: var(--axio-lrc-swipe-end-to, 1.55);
	--blyrics-translated-font-size: max(1rem, calc(var(--blyrics-font-size) * 0.56));
	--blyrics-padding-bottom: 40vh;
	padding-top: 32vh !important;
	padding-inline: 16px 32px;
}

.blyrics-container .blyrics--romanized {
	padding: 0.2em 0.55em;
}

.blyrics-background-lyric {
	font-size: 0.72em;
	font-weight: 500;
}

.blyrics--line > .blyrics-background-line {
	margin-top: 0.14em;
	line-height: 1.32;
	opacity: 0.86;
	transition: opacity 0.25s ease;
}

.blyrics--line.blyrics--active > .blyrics-background-line {
	opacity: 0.96;
}

.blyrics--line > .blyrics-line-main:has(> .blyrics-bidi-run:empty) {
	display: none;
}

.blyrics-container > div {
	padding: 15px 0 !important;
	transform-origin: left center;
	transition:
		filter calc(var(--blyrics-duration) / 3) 0.4s,
		opacity calc(var(--blyrics-duration) / 2) 0.166s,
		transform 0.166s var(--blyrics-anim-delay, 0s) !important;
}

.blyrics-container:has(.blyrics--active):not(.blyrics-user-scrolling) > div:not(.blyrics--active):not(.blyrics--active ~ div) {
	opacity: 0.33;
	filter: blur(2.5px);
}

.blyrics-container > div.blyrics--active ~ div {
	opacity: 0.66;
}

.blyrics-container > :is(.blyrics--active, .blyrics--animating) {
	opacity: 1 !important;
	filter: none !important;
}

@media (hover: hover) {
	.blyrics-container > div:hover {
		opacity: 1 !important;
		filter: none !important;
		transform: scale(var(--blyrics-hover-scale));
		transition: opacity 0.3s ease, filter 0.3s ease, transform 0.3s ease !important;
	}
}

@media (prefers-reduced-motion: reduce) {
	.blyrics-container > div {
		filter: none !important;
	}
	.blyrics-container > div:hover {
		transform: none;
	}
}

.blyrics-word-highlight {
	--blyrics-glow-color: var(--axio-lrc-glow-color, color(display-p3 1 1 1 / 0.65));
}

.blyrics-word-highlight[data-long-word] {
	--blyrics-glow-color: var(--axio-lrc-glow-color-strong, color(display-p3 1 1 1 / 0.95));
}

/* AxioTune Line Transition Animation Presets (Pure CSS transitions triggered strictly at vocal timestamp) */
:root[data-lyrics-transition="spring"] .blyrics-container {
	--blyrics-lyric-scroll-timing-function: cubic-bezier(0.18, 1, 0.28, 1);
	--blyrics-line-scroll-duration: calc(500ms + min(var(--blyrics-line-scroll-abs-relative-index), 5) * 24ms);
	--blyrics-line-scroll-above-duration: calc(480ms + min(var(--blyrics-line-scroll-abs-relative-index), 5) * 18ms);
	--blyrics-line-scroll-below-duration: calc(520ms + min(var(--blyrics-line-scroll-abs-relative-index), 5) * 28ms);
	--blyrics-animate-line-scale: var(--axio-lrc-animate-scale, 0);
	--blyrics-scale: 0.95;
}

:root[data-lyrics-transition="spring"] .blyrics-container > div {
	transform: scale(0.95);
	transition:
		filter 0.36s cubic-bezier(0.22, 1, 0.36, 1),
		opacity 0.32s ease,
		transform 0.52s cubic-bezier(0.34, 1.48, 0.64, 1) !important;
}

:root[data-lyrics-transition="spring"] .blyrics-container > div:is(.blyrics--active, .blyrics--animating):not(.axio--line-current) {
	opacity: 0.62 !important;
}

:root[data-lyrics-transition="spring"] .blyrics-container:has(.axio--line-current):not(.blyrics-user-scrolling) > div:not(.axio--line-current):not(.axio--line-current ~ div) {
	opacity: 0.33 !important;
	filter: blur(2.4px) !important;
}

:root[data-lyrics-transition="spring"] .blyrics-container > div.axio--line-current {
	opacity: 1 !important;
	filter: none !important;
	transform: translateY(-2.5px) scale(var(--axio-lrc-transition-scale, 0.97)) !important;
}

:root[data-lyrics-transition="slide"] .blyrics-container {
	--blyrics-lyric-scroll-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
	--blyrics-line-scroll-duration: calc(600ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 22ms);
	--blyrics-line-scroll-above-duration: calc(560ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 18ms);
	--blyrics-line-scroll-below-duration: calc(620ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 26ms);
	--blyrics-animate-line-scale: var(--axio-lrc-animate-scale, 0);
	--blyrics-scale: 0.955;
}

:root[data-lyrics-transition="slide"] .blyrics-container > div {
	transform: translateX(0px) scale(var(--blyrics-scale));
	transition:
		filter 0.38s cubic-bezier(0.22, 1, 0.36, 1),
		opacity 0.36s ease,
		transform 0.5s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

:root[data-lyrics-transition="slide"] .blyrics-container > div:is(.blyrics--active, .blyrics--animating):not(.axio--line-current) {
	opacity: 0.62 !important;
}

:root[data-lyrics-transition="slide"] .blyrics-container:has(.axio--line-current):not(.blyrics-user-scrolling) > div:not(.axio--line-current):not(.axio--line-current ~ div) {
	transform: translateX(-4px) scale(0.95);
	opacity: 0.33 !important;
	filter: blur(2.4px) !important;
}

:root[data-lyrics-transition="slide"] .blyrics-container > div.axio--line-current {
	opacity: 1 !important;
	filter: none !important;
	transform: translateX(12px) scale(var(--axio-lrc-transition-scale, 0.965)) !important;
}

:root[data-lyrics-transition="cinematic"] .blyrics-container {
	--blyrics-lyric-scroll-timing-function: cubic-bezier(0.28, 0.06, 0.18, 1);
	--blyrics-line-scroll-duration: calc(1150ms + log(var(--blyrics-line-scroll-abs-relative-index) + 2, 2.71828) * 115ms + (var(--blyrics-line-scroll-abs-relative-index) + 1) * 28ms);
	--blyrics-line-scroll-above-duration: calc(1180ms + min(var(--blyrics-line-scroll-abs-relative-index), 6) * 32ms);
	--blyrics-line-scroll-below-duration: calc(1150ms + log(var(--blyrics-line-scroll-abs-relative-index) + 2, 2.71828) * 115ms + (var(--blyrics-line-scroll-abs-relative-index) + 1) * 28ms);
	--blyrics-animate-line-scale: var(--axio-lrc-animate-scale, 0);
	--blyrics-scale: 0.955;
}

:root[data-lyrics-transition="cinematic"] .blyrics-container > div {
	transform: scale(var(--blyrics-scale));
	transition:
		filter 1.15s cubic-bezier(0.25, 0.1, 0.25, 1),
		opacity 1.05s cubic-bezier(0.25, 0.1, 0.25, 1),
		transform 1.15s cubic-bezier(0.25, 0.1, 0.25, 1) !important;
}

:root[data-lyrics-transition="cinematic"] .blyrics-container > div:is(.blyrics--active, .blyrics--animating):not(.axio--line-current) {
	opacity: 0.48 !important;
	filter: blur(1.2px) !important;
}

:root[data-lyrics-transition="cinematic"] .blyrics-container:has(.axio--line-current):not(.blyrics-user-scrolling) > div:not(.axio--line-current):not(.axio--line-current ~ div) {
	opacity: 0.24 !important;
	filter: blur(2.8px) !important;
	transform: scale(0.95);
}

:root[data-lyrics-transition="cinematic"] .blyrics-container:has(.axio--line-current):not(.blyrics-user-scrolling) > div.axio--line-current ~ div {
	opacity: 0.48 !important;
	filter: blur(1.2px) !important;
}

:root[data-lyrics-transition="cinematic"] .blyrics-container > div.axio--line-current {
	opacity: 1 !important;
	filter: blur(0px) !important;
	transform: scale(var(--axio-lrc-transition-scale, 0.968)) !important;
}

@media (prefers-reduced-motion: reduce) {
	:root[data-lyrics-transition] .blyrics-container {
		--blyrics-animate-line-scale: 0;
	}
}
`;

const BRACCATO_EL_ID = "braccato-desktop-lyrics";
const RESUME_BTN_ID = "braccato-resume-scroll-btn";

let elementRef = null;
let resumeBtnRef = null;
let rafId = null;
let ownScroll = false;
let currentBraccatoLyrics = [];
let getClockFn = null;

function ensureResumeButton(rightPanel, onClick) {
    if (!resumeBtnRef || !resumeBtnRef.isConnected) {
        resumeBtnRef = document.getElementById(RESUME_BTN_ID);
        if (!resumeBtnRef && rightPanel) {
            resumeBtnRef = document.createElement("button");
            resumeBtnRef.id = RESUME_BTN_ID;
            resumeBtnRef.type = "button";
            resumeBtnRef.className = "braccato-resume-pill hidden";
            resumeBtnRef.textContent = "Resume sync";
            rightPanel.appendChild(resumeBtnRef);
        }
    }
    if (resumeBtnRef) {
        resumeBtnRef.onclick = (e) => {
            e.stopPropagation();
            onClick?.();
        };
    }
    return resumeBtnRef;
}

function setResumeVisible(visible) {
    if (!resumeBtnRef) return;
    resumeBtnRef.classList.toggle("hidden", !visible);
}

function decorateElementLines() {
    const el = elementRef;
    const renderer = el?.renderer;
    if (!renderer || !Array.isArray(currentBraccatoLyrics)) return;

    const showRoman = !!window._lyricsRomanizationEnabled;
    const showTrans = !!window._lyricsTranslationEnabled;
    const targetLang = window._lyricsTargetLang || "en";

    renderer.lines.forEach((line, i) => {
        const lyric = currentBraccatoLyrics[i];
        if (!lyric || !line?.lyricElement) return;
        removeRomanization(line.lyricElement, line);
        removeTranslation(line.lyricElement);
        if (showRoman && lyric.romanization) {
            injectRomanization(document, line.lyricElement, line, lyric.romanization, lyric.timedRomanization);
        }
        const transText = lyric.translation?.text;
        if (showTrans && transText) {
            injectTranslation(document, line.lyricElement, transText, targetLang);
        }
    });

    renderer.scheduleLyricPositionUpdate(() => el.isConnected, () => {});
}

function startClockLoop() {
    if (rafId !== null) return;
    const tick = () => {
        const el = elementRef;
        if (el && el.isConnected && window.innerWidth > 768) {
            const rp = document.getElementById("right-panel");
            if (rp && rp.classList.contains("braccato-active") && typeof getClockFn === "function") {
                const { timeS, playing } = getClockFn();
                el.currentTime = timeS;
                el.playing = playing;
            }
        }
        rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
}

function ensureElement(rightPanel) {
    if (!rightPanel) return null;
    if (elementRef && elementRef.isConnected) return elementRef;

    let el = document.getElementById(BRACCATO_EL_ID);
    if (!el) {
        el = document.createElement("braccato-lyrics");
        el.id = BRACCATO_EL_ID;
        const dock = document.getElementById("lyrics-floating-dock");
        if (dock && dock.parentElement === rightPanel) {
            rightPanel.insertBefore(el, dock);
        } else {
            rightPanel.appendChild(el);
        }
    }
    elementRef = el;

    const resumeFn = () => {
        el.renderer?.resumeAutoscroll();
        setResumeVisible(false);
        if (el.currentTime !== 0 || el.playing) return;
        ownScroll = true;
        el.scrollTop = 0;
        requestAnimationFrame(() => { ownScroll = false; });
    };

    ensureResumeButton(rightPanel, resumeFn);

    el.host = {
        getScrollElement: () => el,
        isViewVisible: () => {
            const ps = document.getElementById("player-screen");
            return !!(
                ps &&
                (ps.classList.contains("active-screen") || ps.classList.contains("active")) &&
                rightPanel.dataset.view !== "queue" &&
                !rightPanel.classList.contains("lyrics-hidden")
            );
        },
        isLoaderActive: () => false,
        setResumeAffordanceVisible: (visible) => setResumeVisible(visible),
    };
    el.tickOptions = { countEveryUserScroll: true, smoothScroll: true };
    el.theme = UNISON_BRACCATO_THEME;

    el.addEventListener("braccato:lyrics-loaded", decorateElementLines);
    el.addEventListener("braccato:line-click", (e) => {
        const timeS = e?.detail?.timeS;
        if (typeof timeS !== "number" || !Number.isFinite(timeS)) return;
        const audio = document.getElementById("audio-player");
        const offset = Number(window._lyricsTimeOffset || 0);
        if (audio) {
            audio.currentTime = Math.max(0, timeS - offset);
            if (audio.paused) audio.play().catch(() => {});
        }
        resumeFn();
    });
    el.addEventListener("scroll", () => {
        if (!ownScroll) el.renderer?.noteUserScroll();
    }, { passive: true });

    startClockLoop();
    return el;
}

function toBraccatoLyrics(lyricsData, lyricsType) {
    if (!Array.isArray(lyricsData) || lyricsData.length === 0) return [];
    const isWordSynced = lyricsType === "word_synced";

    return lyricsData.map((line, idx) => {
        const startS = Number(line.start ?? line.time ?? 0);
        const nextLine = lyricsData[idx + 1];
        const fallbackEndS = nextLine ? Number(nextLine.start ?? nextLine.time ?? startS + 3.5) : startS + 4.5;
        const endS = Number(line.end ?? fallbackEndS);
        const startTimeMs = Math.max(0, Math.round(startS * 1000));
        const durationMs = Math.max(200, Math.round(Math.max(0.2, endS - startS) * 1000));

        if (line.isInstrumental) {
            return {
                startTimeMs,
                durationMs,
                words: "",
                isInstrumental: true,
            };
        }

        const rawWords = Array.isArray(line.words) ? line.words : [];
        let parts;
        if (isWordSynced && rawWords.length > 0) {
            parts = rawWords.map((w, wIdx) => {
                const wStart = Number(w.start ?? w.time ?? startS);
                const wEnd = Number(w.end ?? (wStart + 0.45));
                const wText = String(w.text ?? w.word ?? "");
                const sameStreamNext = wIdx < rawWords.length - 1 && Boolean(rawWords[wIdx + 1]?.isBackground) === Boolean(w.isBackground);
                const needsSpace = w.spaceAfter !== false && sameStreamNext;
                const part = {
                    startTimeMs: Math.max(0, Math.round(wStart * 1000)),
                    durationMs: Math.max(120, Math.round(Math.max(0.12, wEnd - wStart) * 1000)),
                    words: needsSpace && !/\s$/.test(wText) ? wText + " " : wText,
                };
                if (w.isBackground) {
                    part.isBackground = true;
                    part.backgroundGroup = Number.isFinite(w.backgroundGroup) ? w.backgroundGroup : 0;
                }
                return part;
            });
        } else {
            const rawLineTxt = String(line.text || "").trim();
            const trailingBgMatch = rawLineTxt.match(/^(.*?\S)\s+(\([^()]+\))$/);
            if (trailingBgMatch) {
                parts = [
                    { startTimeMs, durationMs: 0, words: trailingBgMatch[1] },
                    { startTimeMs, durationMs: 0, words: trailingBgMatch[2], isBackground: true, backgroundGroup: 0 },
                ];
            } else if (/^\([^()]+\)$/.test(rawLineTxt)) {
                parts = [
                    { startTimeMs, durationMs: 0, words: rawLineTxt, isBackground: true, backgroundGroup: 0 },
                ];
            }
        }

        const item = {
            startTimeMs,
            durationMs,
            words: String(line.text || ""),
            isInstrumental: false,
        };
        if (line.agent) {
            item.agent = String(line.agent);
        }
        if (parts && parts.length > 0) {
            item.parts = parts;
        }
        if (line.romanization) {
            item.romanization = String(line.romanization);
        }
        if (line.translation) {
            item.translation = { text: String(line.translation), lang: "en" };
        }
        return item;
    });
}

window.AxioBraccato = {
    bindClock(fn) {
        getClockFn = fn;
    },
    isSupportedDesktop() {
        return window.innerWidth > 768;
    },
    setLyrics(lyricsData, lyricsType, rightPanel) {
        if (window.innerWidth <= 768 || !rightPanel) return false;
        const el = ensureElement(rightPanel);
        if (!el) return false;

        currentBraccatoLyrics = toBraccatoLyrics(lyricsData, lyricsType);
        rightPanel.classList.remove("plain-lyrics-mode");
        rightPanel.classList.add("braccato-active");
        setResumeVisible(false);

        el.tickOptions = { countEveryUserScroll: true, smoothScroll: true };
        el.lyrics = currentBraccatoLyrics;
        decorateElementLines();

        if (typeof getClockFn === "function") {
            const { timeS, playing } = getClockFn();
            el.currentTime = timeS;
            el.playing = playing;
        }
        return true;
    },
    clear() {
        const rp = document.getElementById("right-panel");
        if (rp) rp.classList.remove("braccato-active");
        setResumeVisible(false);
        currentBraccatoLyrics = [];
        if (elementRef) {
            elementRef.lyrics = [];
        }
    },
    updateTeaserFromActive() {
        const el = elementRef;
        if (!el) return;
        const active = el.querySelector(".blyrics--active");
        const teaserEl = document.getElementById("player-lyric-teaser-text");
        if (active && teaserEl) {
            const txt = active.textContent?.trim();
            if (txt) teaserEl.textContent = txt;
        }
    },
    reapplyTheme() {
        if (elementRef) {
            elementRef.theme = UNISON_BRACCATO_THEME;
        }
    },
    setTransitionMode(mode) {
        document.documentElement.dataset.lyricsTransition = mode || "cinematic";
        if (elementRef) {
            elementRef.theme = UNISON_BRACCATO_THEME;
        }
    }
};

window.dispatchEvent(new CustomEvent("axio:braccato-ready", { detail: { AxioBraccato: window.AxioBraccato } }));
