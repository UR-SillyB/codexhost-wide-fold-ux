/** Wide Fold UX — CodexHost foldable layout, rail and touch navigation. */

const DEFAULTS = Object.freeze({
  activationMode: "auto",      // "auto" | "all-touch" | "always"
  mistGlassTheme: true,        // DSH Go Mist Glass translucent theme
  themeAccent: "mist",         // "mist" | "daiqing" | "dusk" | "turquoise" | "amber" | "graphite"
  duoRailMode: "duo-auto",     // "duo-auto" | "always" | "off"
  duoRailSide: "left",         // "left" | "right"
  embedQuotaOrb: true,         // native built-in quota widget inside Duo rail
  railTasks: true,             // compact running & recent task rings in Duo rail
  redesignSidebar: true,       // compact shortcuts, current task and responsive footer
  dshTypography: true,         // DSH Go reading typography & sidebar scale
  railComposerActions: true,   // move +, screenshot, voice into Duo rail
  sidebarMode: "adaptive",     // "adaptive" | "overlay" | "split" | "compact-rail"
  splitSidebarWidth: 304,      // 220..340
  respectFoldCrease: true,
  compactDensity: "balanced",  // "compact" | "balanced" | "comfortable"
  hideBottomDock: true,
  fastRendering: true,
  edgeToEdge: true,
  wideContentMeasure: true,
  keyboardSlim: true,
  edgeSwipeDrawer: true,
  showPostureBadge: false,
});

// 1:1 calibrated with Android DshAccent presets in Theme.kt
const DSH_ACCENTS = Object.freeze([
  { id: "mist", labelZh: "雾蓝", labelEn: "Mist", hex: "#4B67B4" },
  { id: "daiqing", labelZh: "黛青", labelEn: "Daiqing", hex: "#236185" },
  { id: "dusk", labelZh: "暮紫", labelEn: "Dusk", hex: "#726291" },
  { id: "turquoise", labelZh: "松石", labelEn: "Turquoise", hex: "#34766F" },
  { id: "amber", labelZh: "琥珀", labelEn: "Amber", hex: "#8D6636" },
  { id: "graphite", labelZh: "石墨", labelEn: "Graphite", hex: "#2C2E32" },
]);
const DSH_ACCENT_IDS = DSH_ACCENTS.map(a => a.id);

// Keep browser toolbar motion out of posture and activation decisions.
const BROWSER_CHROME_PX = 110;
const SWIPE_TRIGGER_PX = 48;
const DRAG_H_SLOP = 5;
const RIGHT_OPEN_H_SLOP = 10;
const DRAG_V_SLOP = 12;
const FLING_VELOCITY = 0.24; // CSS pixels/ms, measured over the last movement only
const FLING_MIN_PX = 24;     // Prevent tiny tap-jitter from triggering a fling
const VELOCITY_WINDOW_MS = 90;
const DRAG_SNAP_THRESHOLD = 0.5;
const GLIDE_OPEN_MS = 150;
const GLIDE_CLOSE_MS = 135;
// Near-constant travel with a short deceleration, shared with CSS button opens.
const GLIDE_EASING = "cubic-bezier(0.28,0.32,0.66,0.98)";
const SIDEBAR_MODES = ["adaptive", "overlay", "split", "compact-rail"];
const DUO_RAIL_WIDTH = 48;
const MAX_RAIL_TASKS = 3;
const DEFAULT_IDLE_TIMEOUT_MS = 60 * 60 * 1000;
const QUOTA_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isTouchCapable(win) {
  const nav = win.navigator;
  if (nav.userAgentData?.mobile === true) return true;
  if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony|MIUI|HyperOS|Fold/iu.test(nav.userAgent)) {
    return true;
  }
  const coarse = win.matchMedia("(pointer: coarse)").matches;
  const noHover = win.matchMedia("(hover: none)").matches;
  const touchPoints = (nav.maxTouchPoints ?? 0) > 0;
  return (coarse || noHover) && touchPoints;
}

function isWideFoldEnvelope(win, w, h, baselineMaxH) {
  const shortSide = Math.min(w, h);
  const longSide = Math.max(w, h);
  if (shortSide <= 0 || shortSide > 1024 || longSide > 1366) return false;
  const refH = Math.max(h, baselineMaxH || 0);
  const ratio = Math.max(w, refH) / Math.max(1, Math.min(w, refH));
  if (ratio <= 1.72) return true;
  if (w >= 340 && refH <= 650 && w / Math.max(1, refH) >= 0.56) return true;
  if (w >= 640 && w <= 1180 && w > refH && refH <= 760) return true;
  return false;
}

function classifyPosture(w, h, baselineH, isPhoneAttr) {
  const effectiveH = Math.max(h, baselineH || h);
  const isLandscape = w >= effectiveH * 0.96 && w >= 540;
  if (isLandscape) return "inner-landscape";
  if (w >= 500 || (!isPhoneAttr && w >= 480)) return "inner-portrait";
  return "outer-portrait";
}

function isZhLocale(doc, win) {
  const lang = (doc.documentElement.lang || win.navigator.language || "").toLowerCase();
  return lang.startsWith("zh");
}

function svgEl(doc, tag, attrs = {}) {
  const el = doc.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function makeIcon(doc, kind) {
  const svg = svgEl(doc, "svg", {
    viewBox: "0 0 20 20",
    width: 20,
    height: 20,
    fill: "none",
    "aria-hidden": "true",
  });
  const s = {
    stroke: "currentColor",
    "stroke-width": "1.65",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  };

  if (kind === "sidebar") {
    svg.append(
      svgEl(doc, "rect", { x: 2.5, y: 3.25, width: 15, height: 13.5, rx: 3.2, ...s }),
      svgEl(doc, "line", { x1: 7.4, y1: 3.6, x2: 7.4, y2: 16.4, ...s }),
      svgEl(doc, "line", { x1: 4.5, y1: 7.2, x2: 5.5, y2: 7.2, ...s }),
      svgEl(doc, "line", { x1: 4.5, y1: 10.1, x2: 5.5, y2: 10.1, ...s }),
    );
  } else if (kind === "expand" || kind === "restore") {
    const d = kind === "expand"
      ? "M3.75 7.75V4.5a.75.75 0 0 1 .75-.75h3.25M12.25 3.75h3.25a.75.75 0 0 1 .75.75v3.25M16.25 12.25v3.25a.75.75 0 0 1-.75.75h-3.25M7.75 16.25H4.5a.75.75 0 0 1-.75-.75v-3.25"
      : "M3.75 7.75H7a.75.75 0 0 0 .75-.75V3.75M12.25 3.75V7a.75.75 0 0 0 .75.75h3.25M16.25 12.25H13a.75.75 0 0 0-.75.75v3.25M7.75 16.25V13a.75.75 0 0 0-.75-.75H3.75";
    svg.append(svgEl(doc, "path", { d, ...s }));
  } else if (kind === "header-peek") {
    svg.append(
      svgEl(doc, "rect", { x: 2.5, y: 3.25, width: 15, height: 13.5, rx: 3.2, ...s }),
      svgEl(doc, "line", { x1: 2.9, y1: 7.8, x2: 17.1, y2: 7.8, ...s }),
      svgEl(doc, "line", { x1: 5.5, y1: 5.5, x2: 8.5, y2: 5.5, ...s }),
    );
  } else if (kind === "plus") {
    svg.append(svgEl(doc, "path", { d: "M10 4.25v11.5M4.25 10h11.5", ...s }));
  } else if (kind === "screenshot") {
    svg.append(
      svgEl(doc, "path", {
        d: "M6.75 3.25H5A2 2 0 0 0 3 5.25V7M13.25 3.25H15a2 2 0 0 1 2 2V7M6.75 16.75H5a2 2 0 0 1-2-2V13M13.25 16.75H15a2 2 0 0 0 2-2V13",
        ...s,
      }),
      svgEl(doc, "circle", { cx: 10, cy: 10, r: 2.6, ...s }),
    );
  } else if (kind === "voice") {
    svg.append(
      svgEl(doc, "rect", { x: 7.25, y: 2.75, width: 5.5, height: 8.75, rx: 2.75, ...s }),
      svgEl(doc, "path", { d: "M4.75 9.5a5.25 5.25 0 0 0 10.5 0M10 14.75v2.5M7.25 17.25h5.5", ...s }),
    );
  } else if (kind === "refresh") {
    svg.append(
      svgEl(doc, "path", { d: "M15.8 10.1a5.8 5.8 0 1 1-1.5-4M15.9 3.6v3h-3", ...s }),
    );
  } else if (kind === "metrics") {
    svg.append(
      svgEl(doc, "path", { d: "M3.8 14.2a6.6 6.6 0 1 1 12.4 0", ...s }),
      svgEl(doc, "path", { d: "M10 12l3-3.6", ...s }),
      svgEl(doc, "circle", { cx: 10, cy: 12.2, r: 1.35, fill: "currentColor", stroke: "none" }),
    );
  }
  return svg;
}

/* ------------------------------------------- Live Quota Fetcher & Formatter */
function remainingPct(usedPct) {
  if (typeof usedPct !== "number" && (typeof usedPct !== "string" || !usedPct.trim())) return null;
  const u = Number(usedPct);
  if (!Number.isFinite(u)) return null;
  return clamp(Math.round(100 - u), 0, 100);
}

function quotaTone(remain) {
  if (remain <= 5) return "critical";
  if (remain <= 20) return "warn";
  return "normal";
}

function shortHarnessName(id, name) {
  const n = (name || id || "").trim();
  if (/antigravity/iu.test(id || n)) return "AGY";
  if (/claude/iu.test(id || n)) return "Claude";
  if (/codex/iu.test(id || n)) return "Codex";
  if (/copilot/iu.test(id || n)) return "Copilot";
  if (/cursor/iu.test(id || n)) return "Cursor";
  if (/gemini/iu.test(id || n)) return "Gemini";
  if (/kimi/iu.test(id || n)) return "Kimi";
  return n.length <= 8 ? n : n.slice(0, 7);
}

function formatResetCountdown(time, zh) {
  if (!time) return "";
  const ms = (typeof time === "number" ? time * 1000 : Date.parse(time)) - Date.now();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return zh ? "即将重置" : "Resets soon";
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return zh ? `${mins}分后重置` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hrs < 48) {
    return zh
      ? (remM > 0 ? `${hrs}小时${remM}分后重置` : `${hrs}小时后重置`)
      : (remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`);
  }
  const days = Math.round(hrs / 24);
  return zh ? `${days}天后重置` : `${days}d`;
}

function periodLabel(periodType, rawLabel, scopeObj, zh) {
  const locScope = zh ? (scopeObj?.localizations?.["zh-CN"]?.label || scopeObj?.label) : scopeObj?.label;
  const p =
    periodType === "five_hour"
      ? (zh ? "5小时" : "5h")
      : periodType === "weekly" || periodType === "seven_day"
        ? (zh ? "周额度" : "Weekly")
        : periodType === "daily"
          ? (zh ? "日额度" : "Daily")
          : periodType === "monthly"
            ? (zh ? "月额度" : "Monthly")
            : "";
  if (locScope && p) return `${locScope} · ${p}`;
  if (locScope) return locScope;
  return rawLabel || p || (zh ? "额度" : "Quota");
}

function selectDualRings(windows) {
  const valid = windows.filter((w) => Number.isFinite(w.remain));
  const primary = valid.filter((w) => w.primaryScope === true);
  const pool = primary.length > 0 ? primary : valid;
  if (pool.length < 2) return null;
  const rank = (w) => {
    const p = w.period;
    if (p === "five_hour") return 0;
    if (p === "daily") return 1;
    if (p === "seven_day" || p === "weekly") return 2;
    if (p === "monthly") return 3;
    return 4;
  };
  const byRank = new Map();
  for (const w of pool) {
    const r = rank(w);
    if (!byRank.has(r)) byRank.set(r, w);
  }
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  if (ranks.length === 1) {
    return pool.length === 2 ? { outer: pool[0], inner: pool[1] } : null;
  }
  const outer = byRank.get(ranks[0]);
  const nonFallback = ranks.filter((r) => r !== 4);
  const inner =
    (rank(outer) === 2 ? null : pool.find((w) => w.period === "seven_day" || w.period === "weekly")) ??
    byRank.get(nonFallback.length > 1 ? nonFallback[nonFallback.length - 1] : 4);
  return inner && inner !== outer ? { outer, inner } : null;
}

function appendRingGroup(doc, svg, radius, winObj) {
  const g = svgEl(doc, "g", { class: `wfu-qring-tone-${winObj.tone}` });
  g.append(svgEl(doc, "circle", {
    cx: 14,
    cy: 14,
    r: radius,
    class: "wfu-qring-track",
    "stroke-linecap": "round",
  }));
  if (winObj.remain > 0) {
    g.append(
      svgEl(doc, "circle", {
        cx: 14,
        cy: 14,
        r: radius,
        class: "wfu-qring-arc",
        pathLength: 100,
        "stroke-dasharray": `${winObj.remain} 100`,
        "stroke-linecap": "round",
        transform: "rotate(-90 14 14)",
      }),
    );
  }
  svg.append(g);
}

function makeHarnessIconImg(doc, harnessId, size, className = "") {
  const img = doc.createElement("img");
  img.src = `/harness-icons/${encodeURIComponent(harnessId)}`;
  img.width = size;
  img.height = size;
  img.alt = "";
  img.draggable = false;
  img.setAttribute("aria-hidden", "true");
  if (className) img.className = className;
  img.addEventListener("error", () => {
    const fallback = svgEl(doc, "svg", {
      viewBox: "0 0 16 16",
      width: size,
      height: size,
      fill: "currentColor",
      "aria-hidden": "true",
    });
    fallback.append(svgEl(doc, "circle", { cx: 8, cy: 8, r: 3.5 }));
    img.replaceWith(fallback);
  }, { once: true });
  return img;
}

function makeQuotaOrbGauge(doc, entry) {
  const dual = selectDualRings(entry.windows);
  const wrap = doc.createElement("span");
  wrap.className = "wfu-orb-gauge";
  wrap.setAttribute("aria-hidden", "true");

  const svg = svgEl(doc, "svg", {
    viewBox: "0 0 28 28",
    width: 28,
    height: 28,
    class: "wfu-qring",
    "aria-hidden": "true",
  });
  if (dual) {
    appendRingGroup(doc, svg, 12.8, dual.outer);
    appendRingGroup(doc, svg, 9.1, dual.inner);
  } else {
    appendRingGroup(doc, svg, 12.2, { remain: entry.remain, tone: entry.tone });
  }

  const iconSlot = doc.createElement("span");
  iconSlot.className = "wfu-orb-icon";
  iconSlot.append(makeHarnessIconImg(doc, entry.harnessId, dual ? 12 : 15));

  wrap.append(svg, iconSlot);
  return { wrap, dual };
}

function makeEmptyQuotaGauge(doc) {
  const wrap = doc.createElement("span");
  wrap.className = "wfu-orb-gauge";
  wrap.setAttribute("aria-hidden", "true");
  const svg = svgEl(doc, "svg", {
    viewBox: "0 0 28 28",
    width: 28,
    height: 28,
    class: "wfu-qring",
    "aria-hidden": "true",
  });
  svg.append(
    svgEl(doc, "circle", { cx: 14, cy: 14, r: 12.2, class: "wfu-qring-dashed" }),
  );
  const glyph = svgEl(doc, "svg", {
    viewBox: "0 0 16 16",
    width: 13,
    height: 13,
    fill: "none",
    class: "wfu-orb-empty-icon",
    "aria-hidden": "true",
  });
  glyph.append(
    svgEl(doc, "circle", { cx: 8, cy: 8, r: 5.5, stroke: "currentColor", "stroke-width": "1.4" }),
    svgEl(doc, "path", { d: "M8 5v3.2l2.1 1.2", stroke: "currentColor", "stroke-width": "1.4", "stroke-linecap": "round" }),
  );
  const iconSlot = doc.createElement("span");
  iconSlot.className = "wfu-orb-icon";
  iconSlot.append(glyph);
  wrap.append(svg, iconSlot);
  return wrap;
}

export function activate(api) {
  const doc = document;
  const win = doc.defaultView;
  const root = doc.documentElement;
  const signal = api.signal;
  const vv = win.visualViewport;
  const reducedMotion = win.matchMedia("(prefers-reduced-motion: reduce)");
  const coarseMq = win.matchMedia("(pointer: coarse)");

  const settings = { ...DEFAULTS };
  let sessionModeOverride = null;
  const HEADER_PEEK_STORAGE_KEY = "wfu.headerPeekOpen";
  let headerPeekOpen = (() => {
    try {
      const saved = win.sessionStorage?.getItem(HEADER_PEEK_STORAGE_KEY);
      if (saved === "0") return false;
      if (saved === "1") return true;
    } catch { /* ignore */ }
    return true;
  })();

  const activeMarks = new Set();
  const setMark = (name, on) => {
    if (signal.aborted) return;
    const next = Boolean(on);
    if (next === activeMarks.has(name)) return;
    if (next) {
      api.dom.mark(root, name);
      activeMarks.add(name);
    } else {
      api.dom.unmark(root, name);
      activeMarks.delete(name);
    }
  };
  const clearAllMarks = () => {
    for (const name of [...activeMarks]) setMark(name, false);
  };

  const bodyMount = api.dom.mount(doc.body);
  // Zero-reparse inline CSS variable writer on :root (avoids <style>.textContent
  // stylesheet invalidation on Chromium during drawer open/close or posture updates).
  const WFU_LAYOUT_VARS = [
    "--wfu-duo-rail-w",
    "--wfu-split-w",
    "--wfu-overlay-w",
    "--wfu-right-overlay-w",
    "--wfu-qp-left",
    "--wfu-right-col",
    "--wfu-composer-max-h",
  ];
  const lastLayoutVars = Object.create(null);
  const writeVars = (vars) => {
    if (!vars) {
      for (const prop of WFU_LAYOUT_VARS) {
        if (lastLayoutVars[prop] !== undefined) {
          root.style.removeProperty(prop);
          delete lastLayoutVars[prop];
        }
      }
      return;
    }
    for (const prop of WFU_LAYOUT_VARS) {
      const val = vars[prop];
      if (val === undefined) {
        if (lastLayoutVars[prop] !== undefined) {
          root.style.removeProperty(prop);
          delete lastLayoutVars[prop];
        }
      } else if (lastLayoutVars[prop] !== val) {
        lastLayoutVars[prop] = val;
        root.style.setProperty(prop, val);
      }
    }
  };

  let lastDarkTheme = null;
  function syncDarkMark() {
    const isDark = Boolean(doc.body?.hasAttribute("data-ds-dark-theme"));
    if (isDark === lastDarkTheme) return;
    lastDarkTheme = isDark;
    setMark("dark-theme", isDark);
  }
  const darkThemeObserver = new MutationObserver(() => {
    if (!signal.aborted) syncDarkMark();
  });
  if (doc.body) {
    darkThemeObserver.observe(doc.body, { attributes: true, attributeFilter: ["data-ds-dark-theme"] });
    syncDarkMark();
  }
  signal.addEventListener("abort", () => darkThemeObserver.disconnect(), { once: true });

  // Fast inline CSS-variable updates on :root — avoids reparsing a <style> sheet
  // with :has() selectors on every single frame of Android IME open/close animation!
  let modalImeActive = false;
  let composerImeFocused = false;
  let focusOutRaf = 0;
  let lastVvH = -1;
  let lastVvTop = -1;
  let lastInset = -1;
  let lastHeroVis = "";

  function isEditableEl(el) {
    return el instanceof Element && el.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  }

  function getActiveSettingsModal() {
    const ae = doc.activeElement;
    if (!isEditableEl(ae)) return null;
    return ae.closest('[data-shortcut-modal="settings"], [role="dialog"][aria-modal="true"]:not([data-phone-drawer])');
  }

  function syncModalIme() {
    if (signal.aborted) return;
    const ae = doc.activeElement;
    const nextModal = Boolean(currentState.active && getActiveSettingsModal());
    if (nextModal !== modalImeActive) {
      modalImeActive = nextModal;
      setMark("modal-ime", nextModal);
    }
    const nextComposer = Boolean(currentState.active && ae instanceof Element && ae.closest("[data-composer-input]"));
    if (nextComposer !== composerImeFocused) {
      composerImeFocused = nextComposer;
    }
    // Only schedule viewport sync if a settings modal is open or visualViewport
    // actually has a non-zero keyboard occlusion inset (skips no-op rAF on Android adjustResize).
    const inset = vv ? Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop)) : 0;
    if (modalImeActive || inset > 1 || lastInset > 0 || lastVvTop > 0) {
      scheduleViewportSync();
    }
  }

  let imeTargetEl = null;
  function clearScopedImeVars() {
    if (imeTargetEl) {
      imeTargetEl.style.removeProperty("--wfu-occluded");
      imeTargetEl.style.removeProperty("--wfu-visual-height");
      imeTargetEl.style.removeProperty("--wfu-hero-visibility");
      imeTargetEl = null;
    }
    lastInset = 0;
    lastVvH = -1;
    lastHeroVis = "";
  }

  function syncVisualViewport() {
    if (!currentState.active || !vv || Math.abs(vv.scale - 1) >= 0.01) {
      if (lastInset > 0 || imeTargetEl) clearScopedImeVars();
      if (lastVvTop > 0) {
        lastVvTop = 0;
        root.style.removeProperty("--wfu-modal-vv-top");
        root.style.removeProperty("--wfu-modal-vv-h");
      }
      return;
    }
    const vvH = Math.round(vv.height);
    const vvTop = Math.max(0, Math.round(vv.offsetTop));
    const inset = Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop));
    if (settings.keyboardSlim && composerImeFocused && inset > 1 && centerEl) {
      // Scope IME vars to centerEl instead of :root so Blink never invalidates
      // inherited custom properties across the sidebar & full document tree.
      if (imeTargetEl && imeTargetEl !== centerEl) clearScopedImeVars();
      imeTargetEl = centerEl;
      if (vvH !== lastVvH) {
        lastVvH = vvH;
        imeTargetEl.style.setProperty("--wfu-visual-height", `${vvH}px`);
      }
      if (inset !== lastInset) {
        lastInset = inset;
        imeTargetEl.style.setProperty("--wfu-occluded", `${inset}px`);
      }
      const heroVis = vvH <= 294 ? "hidden" : "visible";
      if (heroVis !== lastHeroVis) {
        lastHeroVis = heroVis;
        imeTargetEl.style.setProperty("--wfu-hero-visibility", heroVis);
      }
    } else if (lastInset > 0 || imeTargetEl) {
      clearScopedImeVars();
    }
    if (modalImeActive && (win.innerHeight - vv.height > 1 || vvTop > 1)) {
      if (vvTop !== lastVvTop) {
        lastVvTop = vvTop;
        root.style.setProperty("--wfu-modal-vv-top", `${vvTop}px`);
      }
      root.style.setProperty("--wfu-modal-vv-h", `${vvH}px`);
    } else if (lastVvTop > 0) {
      lastVvTop = 0;
      root.style.removeProperty("--wfu-modal-vv-top");
      root.style.removeProperty("--wfu-modal-vv-h");
    }
  }

  doc.addEventListener("focusin", () => {
    if (focusOutRaf) {
      win.cancelAnimationFrame(focusOutRaf);
      focusOutRaf = 0;
    }
    if (currentState.active) syncModalIme();
  }, { capture: true, passive: true, signal });

  doc.addEventListener("focusout", () => {
    if (!currentState.active) return;
    if (!modalImeActive) {
      composerImeFocused = false;
      if (lastInset > 0 || imeTargetEl) scheduleViewportSync();
      return;
    }
    if (focusOutRaf) return;
    focusOutRaf = win.requestAnimationFrame(() => {
      focusOutRaf = 0;
      if (!signal.aborted && currentState.active) syncModalIme();
    });
  }, { capture: true, passive: true, signal });

  const menuStyle = doc.createElement("style");
  menuStyle.dataset.wideFoldUx = "menu-vars";
  bodyMount?.container.append(menuStyle);
  let lastMenuCss = "";
  const writeMenuVars = (css) => {
    if (css === lastMenuCss) return;
    lastMenuCss = css;
    menuStyle.textContent = css;
  };

  const modelMenuStyle = doc.createElement("style");
  modelMenuStyle.dataset.wideFoldUx = "model-menu-vars";
  bodyMount?.container.append(modelMenuStyle);
  let lastModelMenuCss = "";
  const writeModelMenuVars = (css) => {
    if (css === lastModelMenuCss) return;
    lastModelMenuCss = css;
    modelMenuStyle.textContent = css;
  };

  const portalMenuStyle = doc.createElement("style");
  portalMenuStyle.dataset.wideFoldUx = "portal-menu-vars";
  bodyMount?.container.append(portalMenuStyle);
  let lastPortalMenuCss = "";
  const writePortalMenuVars = (css) => {
    if (css === lastPortalMenuCss) return;
    lastPortalMenuCss = css;
    portalMenuStyle.textContent = css;
  };

  let trackedModelMenu = null;
  let trackedPortalMenu = null;
  const MODEL_MENU_MARKS = ["mm-active", "mm-above", "mm-below", "mm-kb", "mm-replace", "mm-dual"];

  function clearModelMenuPlacement() {
    if (!signal.aborted && trackedModelMenu?.isConnected) {
      for (const m of MODEL_MENU_MARKS) api.dom.unmark(trackedModelMenu, m);
    }
    trackedModelMenu = null;
    writeModelMenuVars("");
  }

  function clearPortalMenuPlacement() {
    portalResizeObserver.disconnect();
    if (!signal.aborted && trackedPortalMenu?.isConnected) {
      api.dom.unmark(trackedPortalMenu, "pm-clamped");
    }
    trackedPortalMenu = null;
    writePortalMenuVars("");
  }

  function computeSafeMenuBounds() {
    const vw = vv ? vv.width : win.innerWidth;
    const vvh = vv ? vv.height : win.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;
    const vvLeft = vv?.offsetLeft || 0;
    const topbar = doc.querySelector('[data-cx-region="topbar"]');
    const topbarRect = topbar ? topbar.getBoundingClientRect() : null;
    const topbarBottom = topbarRect && topbarRect.height > 2 ? topbarRect.bottom : vvTop + 6;
    const safeTop = Math.max(vvTop + 8, topbarBottom + 6);
    const safeBottom = vvTop + vvh - 8;
    const cRect = (centerEl ?? appEl)?.getBoundingClientRect() ?? { left: 0, right: vw };
    const railLeft = currentState.duoRailActive && settings.duoRailSide === "left" ? DUO_RAIL_WIDTH : 0;
    const railRight = currentState.duoRailActive && settings.duoRailSide === "right" ? DUO_RAIL_WIDTH : 0;
    const safeLeft = Math.ceil(Math.max(vvLeft, cRect.left + railLeft) + 8);
    const safeRight = Math.floor(Math.min(vvLeft + vw, cRect.right - railRight) - 8);
    const availW = Math.max(1, safeRight - safeLeft);
    return { vw, vvh, safeTop, safeBottom, safeLeft, safeRight, availW };
  }

  function positionModelMenu() {
    if (signal.aborted || !currentState.active) {
      clearModelMenuPlacement();
      return;
    }
    const menu = doc.querySelector('body > [class*="_menu_"] [class*="_thinkingPanel_"]')
      ?.closest('body > [class*="_menu_"]') ?? doc.querySelector('body > :is([class*="_menu_otu94_"],[class*="_menu_l6n4n_"])');
    if (!menu) {
      clearModelMenuPlacement();
      return;
    }
    if (trackedModelMenu && trackedModelMenu !== menu && trackedModelMenu.isConnected) {
      for (const m of MODEL_MENU_MARKS) api.dom.unmark(trackedModelMenu, m);
    }
    trackedModelMenu = menu;

    const { vvh, safeTop, safeBottom, safeLeft, safeRight, availW } = computeSafeMenuBounds();
    const cardRect = doc.querySelector("[data-composer-card]")?.getBoundingClientRect();
    const trigRect = doc.querySelector('[data-composer-toolbar] button:is([class*="_trigger_otu94_"],[class*="_trigger_l6n4n_"])')?.getBoundingClientRect();
    const anchorTop = clamp(cardRect?.top ?? trigRect?.top ?? safeBottom, safeTop, safeBottom);
    const anchorBottom = clamp(cardRect?.bottom ?? trigRect?.bottom ?? safeBottom, safeTop, safeBottom);
    const spaceAbove = Math.max(0, Math.floor(anchorTop - safeTop - 6));
    const spaceBelow = Math.max(0, Math.floor(safeBottom - anchorBottom - 6));

    const kbMode = vvh <= 360 || Math.max(spaceAbove, spaceBelow) < 190;
    const openBelow = !kbMode && spaceBelow > spaceAbove;

    let topCss;
    let bottomCss;
    let maxH;
    if (kbMode) {
      topCss = `${Math.round(safeTop)}px`;
      bottomCss = "auto";
      maxH = clamp(Math.floor(safeBottom - safeTop), 1, 440);
    } else if (openBelow) {
      topCss = `${Math.round(anchorBottom + 6)}px`;
      bottomCss = "auto";
      maxH = Math.min(spaceBelow, 440);
    } else {
      topCss = "auto";
      bottomCss = `${Math.max(8, Math.round(win.innerHeight - anchorTop + 6))}px`;
      maxH = Math.min(spaceAbove, 460);
    }

    // Use the physical seam rather than half the chat column when a panel is docked.
    const foldX = Math.round(win.innerWidth / 2);
    const landscape = currentState.posture === "inner-landscape";
    const avoidFold = settings.respectFoldCrease && landscape;
    const roomLeft = foldX - 10 - safeLeft;
    const roomRight = safeRight - foldX - 10;
    const useDual = landscape && availW >= 580 && (!avoidFold || (roomLeft >= 240 && roomRight >= 280));
    let leftX;
    let leftW;
    let gap = 0;
    let rightW = 0;

    if (useDual) {
      if (avoidFold) {
        gap = 20;
        leftW = clamp(foldX - 10 - safeLeft, 240, 320);
        leftX = foldX - 10 - leftW;
        rightW = clamp(safeRight - (foldX + 10), 280, 376);
      } else {
        gap = 10;
        leftW = clamp(Math.round(availW * 0.42), 240, 300);
        rightW = clamp(availW - leftW - gap, 280, 376);
        leftX = safeLeft;
      }
    } else {
      let start = safeLeft, end = safeRight;
      if (avoidFold && Math.max(roomLeft, roomRight) >= 240) {
        if (roomRight >= roomLeft) start = Math.max(start, foldX + 10);
        else end = Math.min(end, foldX - 10);
      }
      leftW = Math.min(Math.max(1, end - start), currentState.sizeClass === "compact" ? availW : 380);
      leftX = clamp(trigRect ? Math.round(trigRect.right - leftW) : start, start, Math.max(start, end - leftW));
    }

    const placement = kbMode ? "mm-kb" : openBelow ? "mm-below" : "mm-above";
    const layout = useDual ? "mm-dual" : "mm-replace";
    for (const name of MODEL_MENU_MARKS) {
      const needed = name === "mm-active" || name === placement || name === layout;
      if (menu.hasAttribute("data-cx-ext-wide-fold-ux-" + name) === needed) continue;
      if (needed) api.dom.mark(menu, name);
      else api.dom.unmark(menu, name);
    }

    writeModelMenuVars(
      `[data-cx-ext-wide-fold-ux-mm-active]{` +
        `--wfu-mm-left:${leftX}px;` +
        `--wfu-mm-top:${topCss};` +
        `--wfu-mm-bottom:${bottomCss};` +
        `--wfu-mm-w:${leftW}px;` +
        `--wfu-mm-gap:${gap}px;` +
        `--wfu-mm-right-w:${rightW}px;` +
        `--wfu-mm-max-h:${maxH}px;` +
        `}`,
    );
  }

  let portalOrigin = 0;
  const portalResizeObserver = new ResizeObserver(() => scheduleMenus());
  function positionPortalMenu() {
    if (
      signal.aborted ||
      !currentState.active ||
      !currentState.duoRailActive ||
      (currentState.sidebarOpen && currentState.effectiveSidebarMode === "overlay") ||
      (currentState.rightbarOpen && currentState.overlayRightbar)
    ) {
      clearPortalMenuPlacement();
      return;
    }
    const portal = doc.querySelector('body > :is([class*="_portal_gt49w_"], [class*="_portal_1o6ec_"], [class*="_portal_118aq_"])');
    if (!portal) {
      clearPortalMenuPlacement();
      return;
    }
    if (portal !== trackedPortalMenu) {
      clearPortalMenuPlacement();
      trackedPortalMenu = portal;
      portalOrigin = portal.offsetLeft;
      portalResizeObserver.observe(portal);
    }
    const {safeLeft, safeRight, availW} = computeSafeMenuBounds();
    const inlineLeft = Number.parseFloat(portal.style.left);
    const rawLeft = Number.isFinite(inlineLeft) ? inlineLeft : portalOrigin;
    // Retain the bound until the portal unmounts. Re-measuring a constrained
    // width as if it were natural would alternate clamped/unclamped each frame.
    const w = Math.min(portal.offsetWidth, availW);
    const left = clamp(Math.round(rawLeft), safeLeft, Math.max(safeLeft, safeRight - w));
    if (!portal.hasAttribute("data-cx-ext-wide-fold-ux-pm-clamped")) api.dom.mark(portal, "pm-clamped");
    writePortalMenuVars(
      `[data-cx-ext-wide-fold-ux-pm-clamped]{--wfu-pm-left:${left}px;--wfu-pm-max-w:${availW}px;}`,
    );
  }

  let lastOverlayW = 320;
  let lastSplitW = DEFAULTS.splitSidebarWidth;
  let lastRightOverlayW = 360;
  let rightFromSwipe = false;
  let rightExpanded = false;
  let rightSession = null;
  let overlayDrag = null;
  let settling = null;
  let pendingRevertClose = null;
  let dragAnims = [];
  let scrubFrame = 0;

  function cancelDragAnims() {
    if (scrubFrame) win.cancelAnimationFrame(scrubFrame);
    scrubFrame = 0;
    for (const anim of dragAnims) anim.cancel();
    dragAnims = [];
  }

  function clearGlideTimer(glide) {
    if (!glide?.timer) return;
    win.clearTimeout(glide.timer);
    timers.delete(glide.timer);
    glide.timer = 0;
  }

  function stopGlide() {
    clearGlideTimer(settling);
    // Invalidate callbacks before cancel() rejects the old finished promise.
    settling = null;
    cancelDragAnims();
  }

  // The same transforms drive direct manipulation and release. Only the first
  // horizontal movement reads geometry. Move events only seek paused animations.
  function animateOverlay(d, from, to, options, paused = false) {
    const shift = d.width * (d.split ? 1 : 0.14) * d.sign;
    const translate = x => ({ transform: `translate3d(${x}px,0,0)` });
    const panelX = p => d.sign * d.width * (p - 1);
    const add = (el, frames) => {
      if (!el) return;
      if (currentState.desktopShell && appEl?.hasAttribute("data-phone") && el.hasAttribute("data-phone-drawer")) {
        for (const old of el.getAnimations?.() ?? []) {
          if (old.constructor === win.Animation && !dragAnims.includes(old)) old.cancel();
        }
      }
      const anim = el.animate(frames, options);
      dragAnims.push(anim);
      if (paused) anim.pause();
    };
    if (d.phoneBody) {
      const start = phoneBodyFrames(d.width, from);
      const end = phoneBodyFrames(d.width, to);
      [d.panel, d.stage, d.mask].forEach((el, i) => add(el, [start[i], end[i]]));
      return;
    }
    if (d.expandStep) {
      // Lay the tools out at their final width once. Reveal the additional
      // area from the left, leaving the right-hand controls under the finger.
      const reveal = p => ({clipPath:"inset(0 0 0 " + (1 - p) * d.width + "px)"});
      add(d.panel, [reveal(from), reveal(to)]);
      return;
    }
    add(d.panel, [translate(panelX(from)), translate(panelX(to))]);
    if (!reducedMotion.matches) add(centerEl, [translate(from * shift), translate(to * shift)]);
    if (!d.split) add(scrimEl, [{opacity:from}, {opacity:to}]);
  }

  function scrubWaapiProgress(p) {
    for (const anim of dragAnims) anim.currentTime = p * 1000;
  }

  // Keep every sample for velocity and direction, but coalesce multiple
  // move events before one paint into a single write per animated layer.
  function scheduleScrub() {
    if (scrubFrame) return;
    scrubFrame = win.requestAnimationFrame(() => {
      scrubFrame = 0;
      if (overlayDrag?.locked && !signal.aborted) scrubWaapiProgress(overlayDrag.p);
    });
  }

  function clearOverlayDragState() {
    unlockDragTouchMove();
    clearOpenPendingTimer();
    overlayDrag = null;
    stopGlide();
    setMark("right-expanded", rightExpanded);
    for (const name of ["drawer-dragging", "drawer-settled", "right-dragging", "right-settled"]) {
      setMark(name, false);
    }
  }

  let trackedTriggerMenu = null;

  function clearTriggerMenuPlacement() {
    if (!signal.aborted && trackedTriggerMenu?.isConnected) {
      api.dom.unmark(trackedTriggerMenu, "tm-below");
      api.dom.unmark(trackedTriggerMenu, "tm-above");
      api.dom.unmark(trackedTriggerMenu, "tm-fold-left");
    }
    trackedTriggerMenu = null;
    writeMenuVars("");
  }

  function positionTriggerMenu() {
    if (signal.aborted || !currentState.active) {
      clearTriggerMenuPlacement();
      return;
    }
    const menu = doc.querySelector('[data-composer-card] [data-trigger-menu]');
    if (!menu) {
      clearTriggerMenuPlacement();
      return;
    }
    const card = menu.closest('[data-composer-card]');
    if (!card) {
      clearTriggerMenuPlacement();
      return;
    }

    if (trackedTriggerMenu && trackedTriggerMenu !== menu && trackedTriggerMenu.isConnected) {
      api.dom.unmark(trackedTriggerMenu, "tm-below");
      api.dom.unmark(trackedTriggerMenu, "tm-above");
      api.dom.unmark(trackedTriggerMenu, "tm-fold-left");
    }
    trackedTriggerMenu = menu;

    const cardRect = card.getBoundingClientRect();
    const {safeTop, safeBottom} = computeSafeMenuBounds();
    const spaceAbove = Math.max(0, Math.floor(cardRect.top - safeTop - 6));
    const spaceBelow = Math.max(0, Math.floor(safeBottom - cardRect.bottom - 6));
    const openBelow = spaceBelow > spaceAbove;
    const cover = Math.max(spaceAbove, spaceBelow) < 140;
    const height = cover ? Math.max(1, Math.floor(safeBottom - safeTop)) : Math.max(spaceAbove, spaceBelow);

    const foldFlank =
      settings.respectFoldCrease &&
      currentState.posture === "inner-landscape" &&
      !currentState.sidebarOpen &&
      !currentState.rightbarOpen &&
      cardRect.width >= 600;

    if (foldFlank) api.dom.mark(menu, "tm-fold-left");
    else api.dom.unmark(menu, "tm-fold-left");

    const foldMaxW = foldFlank
      ? Math.max(1, Math.min(440, Math.floor(win.innerWidth / 2 - cardRect.left - 10)))
      : 0;
    const foldWidthRule = foldFlank ? `--wfu-tm-w:${foldMaxW}px;` : "";

    if (openBelow || cover) {
      api.dom.unmark(menu, "tm-above");
      api.dom.mark(menu, "tm-below");
      const topOffset = Math.round(cover ? safeTop - cardRect.top : cardRect.height + 6);
      const maxH = Math.min(height, 440);
      writeMenuVars(
        `[data-trigger-menu][data-cx-ext-wide-fold-ux-tm-below]{` +
          `--wfu-tm-top:${topOffset}px;` +
          `--wfu-tm-max-h:${maxH}px;` +
          `${foldWidthRule}` +
          `}`,
      );
    } else {
      api.dom.unmark(menu, "tm-below");
      api.dom.mark(menu, "tm-above");
      const maxH = Math.min(height, 460);
      writeMenuVars(
        `[data-trigger-menu][data-cx-ext-wide-fold-ux-tm-above]{` +
          `--wfu-tm-max-h:${maxH}px;` +
          `${foldWidthRule}` +
          `}`,
      );
    }
  }

  let appEl = null;
  let appMount = null;
  let scrimEl = null;

  let centerEl = null;
  let centerMount = null;
  let railBtns = null;
  let railSources = new Set();
  let railTasksBoxEl = null;
  let railTasksSepEl = null;
  let railStatsBtnEl = null;
  let statsPopoverEl = null;
  let statsPopoverOpen = false;
  let lastRailStatsBtnKey = "";
  let lastStatsPopoverKey = "";
  let latestDockEntries = [];
  let quotaBoxEl = null;
  let quotaPopoverEl = null;
  let badgeEl = null;
  let threadTreeSnapshot = null;
  let railTasksRaf = 0;
  let tabExpireIntervalId = 0;
  let lastRailTasksKey = "";
  const fallbackTaskTs = new Map();
  const seenLiveTasks = new Map();
  const unreadDoneIds = new Set();
  const acknowledgedDoneIds = new Set();

  const timers = new Set();
  const later = (fn, ms) => {
    const id = win.setTimeout(() => {
      timers.delete(id);
      if (!signal.aborted) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  /* ------------------------------------- Built-in Native Rail Quota Engine */
  let quotaEntries = [];
  let quotaLoading = false;
  let settingsReady = false;
  let quotaLoadedOnce = false;
  let quotaPopoverOpen = false;
  let quotaIntervalId = 0;
  let lastQuotaRenderKey = "";

  async function chRpc(method, params = {}) {
    const res = await fetch("api/ch/v1/rpc", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method, params }),
      signal,
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.result ?? null;
  }

  function parseCreditsWindows(credits, zh) {
    if (!credits) return [];
    const windows = [];
    const seen = new Set();
    const primaryScopeId = credits.scope?.id || null;
    const pushWin = (period, rawLabel, scopeObj, usedPct, resetsAt) => {
      const rem = remainingPct(usedPct);
      if (rem === null) return;
      const label = periodLabel(period, rawLabel, scopeObj, zh);
      const key = `${label}|${period || ""}|${rem}`;
      if (seen.has(key)) return;
      seen.add(key);
      const isPrimary = !primaryScopeId || scopeObj?.id === primaryScopeId;
      windows.push({
        label,
        period: period || "",
        remain: rem,
        usedPercent: Number(usedPct),
        primaryScope: isPrimary,
        tone: quotaTone(rem),
        resetsAt,
      });
    };

    if (Number.isFinite(Number(credits.usedPercent))) {
      pushWin(credits.periodType, credits.label, credits.scope, credits.usedPercent, credits.resetsAt);
    }
    if (Array.isArray(credits.productUsage)) {
      for (const pu of credits.productUsage) {
        const pct = pu.usagePercent ?? pu.usedPercent;
        if (Number.isFinite(Number(pct))) {
          pushWin(pu.periodType, pu.product || pu.label, pu.scope, pct, pu.resetsAt);
        }
      }
    }
    return windows;
  }

  function pickTightestWindow(windows) {
    const primary = windows.filter((w) => w.primaryScope === true);
    const pool = primary.length > 0 ? primary : windows;
    return pool.reduce((min, cur) => (cur.remain < min.remain ? cur : min), pool[0]);
  }

  function parseHarnessAccounts(res, zh) {
    const accList = Array.isArray(res?.accounts)
      ? res.accounts
      : (res?.account ? [res.account] : []);
    const out = [];
    for (let i = 0; i < accList.length; i += 1) {
      const acc = accList[i];
      if (!acc) continue;
      const windows = parseCreditsWindows(acc.credits, zh);
      if (windows.length === 0) continue;
      const tightest = pickTightestWindow(windows);
      const accountLabel = acc.email || acc.label || "";
      out.push({
        id: `harness:${res.harnessId}:${i}:${accountLabel}`,
        harnessId: res.harnessId,
        title: (res.harnessName || res.harnessId) + (accList.length > 1 ? " · " + (i + 1) : ""),
        shortName: shortHarnessName(res.harnessId, res.harnessName),
        accountLabel: accountLabel && accountLabel !== res.harnessName ? accountLabel : "",
        plan: acc.plan || "",
        remain: tightest.remain,
        tone: tightest.tone,
        windows,
      });
    }
    return out;
  }

  function parseCodexAccount(account, usageRes, zh) {
    let windows = parseCreditsWindows(usageRes?.accountCredits, zh);
    if (windows.length === 0 && usageRes?.usage) {
      const u = usageRes.usage;
      const fallback = [
        { pct: u.planFiveHourUsedPercent, reset: u.planFiveHourResetsAtUnix, period: "five_hour", defLabel: zh ? "5小时" : "5h" },
        { pct: u.planSevenDayUsedPercent, reset: u.planSevenDayResetsAtUnix, period: "seven_day", defLabel: zh ? "周额度" : "Weekly" },
      ];
      for (const item of fallback) {
        const rem = remainingPct(item.pct);
        if (rem === null) continue;
        windows.push({
          label: item.defLabel,
          period: item.period,
          remain: rem,
          usedPercent: Number(item.pct),
          primaryScope: true,
          tone: quotaTone(rem),
          resetsAt: item.reset,
        });
      }
    }
    if (windows.length === 0) return null;
    const tightest = pickTightestWindow(windows);
    const planRaw = account.planType || "";
    return {
      id: `codex:${account.accountId}`,
      harnessId: "codex",
      title: "Codex",
      shortName: "Codex",
      accountLabel: account.email || account.label || "",
      plan: planRaw ? planRaw.replace(/^./, (c) => c.toUpperCase()) : "",
      remain: tightest.remain,
      tone: tightest.tone,
      windows,
    };
  }

  async function fetchLiveQuotas(refresh = false) {
    if (quotaLoading || signal.aborted) return;
    quotaLoading = true;
    renderQuotaPopover();
    const zh = isZhLocale(doc, win);
    try {
      const [sourcesRes, codexRes] = await Promise.all([
        chRpc("codexhost/harness/accounts/sources").catch(() => null),
        chRpc("codexhost/account/list").catch(() => null),
      ]);

      const nextEntries = [];
      const jobs = [];

      // 1. Codex accounts
      const codexAccounts = Array.isArray(codexRes?.accounts) ? codexRes.accounts.slice(0, 4) : [];
      for (const [index,acc] of codexAccounts.entries()) {
        if (!acc?.accountId) continue;
        jobs.push(
          chRpc("codexhost/account/usage/inspect", { accountId: acc.accountId, ...(refresh ? { refresh: true } : {}) })
            .then((u) => {
              const parsed = parseCodexAccount(acc, u, zh);
              if (parsed) {
                if (codexAccounts.length > 1) parsed.title += " · " + (index + 1);
                nextEntries.push(parsed);
              }
            })
            .catch(() => {}),
        );
      }

      // 2. Harness accounts (parallel inspect, no forced credential refresh unless user taps refresh)
      const srcs = Array.isArray(sourcesRes?.sources) ? sourcesRes.sources : [];
      for (const src of srcs) {
        const hid = src?.harnessId;
        if (!hid) continue;
        jobs.push(
          chRpc("codexhost/harness/accounts/inspect", {
            harnessId: hid,
            ...(refresh ? { refresh: true } : { allowCredentialRefresh: false }),
          })
            .then((r) => {
              for (const parsed of parseHarnessAccounts(r, zh)) {
                nextEntries.push(parsed);
              }
            })
            .catch(() => {}),
        );
      }

      await Promise.allSettled(jobs);
      // Sort matching native floating orb: lowest remaining first, tie-break codex then title
      nextEntries.sort((a, b) => {
        if (Math.abs(a.remain - b.remain) > 0.01) return a.remain - b.remain;
        if (a.harnessId === "codex" && b.harnessId !== "codex") return -1;
        if (b.harnessId === "codex" && a.harnessId !== "codex") return 1;
        return a.title.localeCompare(b.title);
      });
      quotaEntries = nextEntries;
      quotaLoadedOnce = true;
    } catch {
      /* best-effort */
    } finally {
      quotaLoading = false;
      if (!signal.aborted && currentState.active) {
        renderQuotaRail();
        renderQuotaPopover();
      }
    }
  }

  function renderQuotaRail() {
    if (!quotaBoxEl) return;
    const active = Boolean(currentState.duoRailActive && settings.embedQuotaOrb);
    const zh = isZhLocale(doc, win);
    const renderKey = active
      ? `1|${zh ? 1 : 0}|${quotaEntries.map((e) => `${e.id}:${e.title}:${e.remain}:${e.tone}:${e.windows.map((w) => `${w.label}=${w.remain}`).join(",")}`).join(";")}`
      : "0";
    if (renderKey === lastQuotaRenderKey) return;
    lastQuotaRenderKey = renderKey;

    quotaBoxEl.replaceChildren();
    if (!active) {
      quotaBoxEl.hidden = true;
      syncRailTasksSep();
      return;
    }
    quotaBoxEl.hidden = false;
    syncRailTasksSep();
    if (quotaEntries.length === 0) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "wfu-quota-btn";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-expanded", String(quotaPopoverOpen));
      btn.setAttribute("aria-label", zh ? "查看用量额度" : "View usage quota");
      btn.setAttribute("title", zh ? "查看用量额度" : "View usage quota");
      btn.append(makeEmptyQuotaGauge(doc));
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleQuotaPopover();
      });
      quotaBoxEl.append(btn);
      return;
    }

    const visibleCount = quotaEntries.length === 4 ? 4 : 3;
    const shown = quotaEntries.slice(0, visibleCount);
    const overflowCount = Math.max(0, quotaEntries.length - shown.length);

    for (const entry of shown) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "wfu-quota-btn";
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-expanded", String(quotaPopoverOpen));
      btn.dataset.harnessId = entry.harnessId;
      const { wrap, dual } = makeQuotaOrbGauge(doc, entry);
      if (dual) btn.dataset.dual = "true";
      const summary = dual
        ? `${dual.outer.label} ${dual.outer.remain}%, ${dual.inner.label} ${dual.inner.remain}%`
        : `${zh ? "剩余" : "left"} ${entry.remain}%`;
      const fullLabel = `${entry.title} · ${summary}`;
      btn.setAttribute("aria-label", fullLabel);
      btn.setAttribute("title", fullLabel);
      btn.append(wrap);

      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleQuotaPopover();
      });
      quotaBoxEl.append(btn);
    }

    if (overflowCount > 0) {
      const moreBtn = doc.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "wfu-quota-more";
      moreBtn.setAttribute("aria-haspopup", "dialog");
      moreBtn.setAttribute("aria-expanded", String(quotaPopoverOpen));
      moreBtn.textContent = `+${overflowCount}`;
      moreBtn.setAttribute("aria-label", zh ? `另外 ${overflowCount} 个账号` : `${overflowCount} more accounts`);
      moreBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleQuotaPopover();
      });
      quotaBoxEl.append(moreBtn);
    }
  }

  function closeQuotaPopover() {
    if (!quotaPopoverOpen) return;
    quotaPopoverOpen = false;
    for (const btn of quotaBoxEl?.children ?? []) btn.setAttribute("aria-expanded","false");
    if (quotaPopoverEl) {
      quotaPopoverEl.remove();
      quotaPopoverEl = null;
    }
  }

  function toggleQuotaPopover() {
    if (quotaPopoverOpen) {
      closeQuotaPopover();
      return;
    }
    closeStatsPopover();
    quotaPopoverOpen = true;
    for (const btn of quotaBoxEl?.children ?? []) btn.setAttribute("aria-expanded","true");
    renderQuotaPopover();
    if (!quotaLoadedOnce || quotaEntries.length === 0) {
      void fetchLiveQuotas(false);
    }
  }

  function renderQuotaPopover() {
    if (!quotaPopoverOpen || !bodyMount?.container) {
      if (quotaPopoverEl) {
        quotaPopoverEl.remove();
        quotaPopoverEl = null;
      }
      return;
    }
    if (!quotaPopoverEl) {
      quotaPopoverEl = doc.createElement("div");
      quotaPopoverEl.className = "wfu-quota-popover";
      quotaPopoverEl.setAttribute("role", "dialog");
      bodyMount.container.append(quotaPopoverEl);
    }

    const zh = isZhLocale(doc, win);
    quotaPopoverEl.setAttribute("aria-label", zh ? "用量额度" : "Usage quota");
    const scrollTop = quotaPopoverEl.querySelector(".wfu-qp-list")?.scrollTop || 0;
    const keepFocus = quotaPopoverEl.contains(doc.activeElement);
    quotaPopoverEl.replaceChildren();

    const header = doc.createElement("div");
    header.className = "wfu-qp-header";
    const title = doc.createElement("span");
    title.className = "wfu-qp-title";
    title.textContent = zh ? "实时用量额度（剩余）" : "Usage Quota (Remaining)";

    const refreshBtn = doc.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.className = "wfu-qp-refresh";
    if (quotaLoading) refreshBtn.classList.add("wfu-spin");
    refreshBtn.setAttribute("aria-busy", String(quotaLoading));
    refreshBtn.setAttribute("aria-label", zh ? "刷新额度" : "Refresh quota");
    refreshBtn.append(makeIcon(doc, "refresh"));
    refreshBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void fetchLiveQuotas(true);
    });
    header.append(title, refreshBtn);

    const list = doc.createElement("div");
    list.className = "wfu-qp-list";

    if (quotaEntries.length === 0) {
      const empty = doc.createElement("div");
      empty.className = "wfu-qp-empty";
      empty.textContent = quotaLoading
        ? (zh ? "正在读取额度数据…" : "Loading quota…")
        : (zh ? "暂无可用额度信息，点击右上角刷新" : "No quota data yet. Tap refresh.");
      list.append(empty);
    } else {
      for (const entry of quotaEntries) {
        const card = doc.createElement("div");
        card.className = "wfu-qp-card";

        const head = doc.createElement("div");
        head.className = "wfu-qp-card-head";
        const nameWrap = doc.createElement("span");
        nameWrap.className = "wfu-qp-name-wrap";
        nameWrap.append(makeHarnessIconImg(doc, entry.harnessId, 14, "wfu-qp-icon"));
        const name = doc.createElement("span");
        name.className = "wfu-qp-name";
        name.textContent = entry.title;
        nameWrap.append(name);
        head.append(nameWrap);
        if (entry.plan) {
          const plan = doc.createElement("span");
          plan.className = "wfu-qp-plan";
          plan.textContent = entry.plan;
          head.append(plan);
        }
        card.append(head);

        for (const w of entry.windows.slice(0, 4)) {
          const row = doc.createElement("div");
          row.className = "wfu-qp-row";

          const meta = doc.createElement("div");
          meta.className = "wfu-qp-row-meta";
          const lbl = doc.createElement("span");
          lbl.className = "wfu-qp-lbl";
          lbl.textContent = w.label;
          const pct = doc.createElement("span");
          pct.className = `wfu-qp-pct wfu-tone-${w.tone}`;
          const reset = formatResetCountdown(w.resetsAt, zh);
          pct.textContent = `${w.remain}%${reset ? ` · ${reset}` : ""}`;
          meta.append(lbl, pct);

          const bar = doc.createElement("div");
          bar.className = "wfu-qp-bar";
          const fill = doc.createElement("div");
          fill.className = `wfu-qp-fill wfu-tone-${w.tone}`;
          fill.style.width = `${w.remain}%`;
          bar.append(fill);

          row.append(meta, bar);
          card.append(row);
        }
        list.append(card);
      }
    }

    quotaPopoverEl.append(header, list);
    if (scrollTop) list.scrollTop = scrollTop;
    if (keepFocus) refreshBtn.focus({preventScroll:true});
  }

  const baselineHeights = new Map();
  let layoutWidth = 0;
  let currentState = {
    active: false,
    sizeClass: "compact",
    posture: "outer-portrait",
    duoRailActive: false,
    railComposerActions: false,
    effectiveSidebarMode: "adaptive",
    desktopShell: false,
    phoneShell: false,
    sidebarOpen: false,
    rightbarOpen: false,
    overlayRightbar: false,
    rightbarFullscreen: false,
    floatingToggle: false,
  };

  function getWidthBucket(w) {
    return Math.round(w / 24) * 24;
  }

  /* ------------------------------------ Native CodexHost Action Bridges */
  function findNativeSidebarToggle() {
    if (!appEl) return null;
    if (appEl.hasAttribute("data-phone")) {
      const leading = appEl.querySelector("[data-shell-leading]");
      if (leading) {
        const btns = [...leading.querySelectorAll("button")];
        return btns.find((b) => b.className.includes("sidebarButton") || /侧边栏|sidebar/iu.test(b.getAttribute("aria-label"))) ?? null;
      }
      return null;
    }
    const sidebarCol = appEl.querySelector('[class*="_sidebarCol_"]');
    if (!sidebarCol) return null;
    return (
      sidebarCol.querySelector('button[class*="_toggle_"]') ??
      sidebarCol.querySelector('button[aria-label*="侧边栏"], button[aria-label*="Sidebar"]') ??
      null
    );
  }

  function isPhoneDrawerOpen() {
    if (!appEl || !appEl.hasAttribute("data-phone")) return false;
    const stage = centerEl?.closest("[data-phone-stage]");
    if (stage?.getAttribute("data-phone-stage-active") === "left") return true;
    const drawer = observedDrawerEl;
    if (drawer && !drawer.hasAttribute("inert") && drawer.getAttribute("aria-hidden") !== "true") {
      return true;
    }
    return !appEl.hasAttribute("data-sidebar-collapsed");
  }

  function toggleNativeSidebar() {
    closeQuotaPopover();
    closeStatsPopover();
    const btn = findNativeSidebarToggle();
    if (btn instanceof HTMLElement && !btn.matches(":disabled")) {
      btn.click();
      return true;
    }
    return false;
  }

  function sidebarControl() {
    if (currentState.phoneShell || currentState.effectiveSidebarMode === "compact-rail") return toggleNativeSidebar();
    if (overlayOpen("left")) return dismissOverlay("left");
    if (currentState.effectiveSidebarMode !== "split" || reducedMotion.matches) return toggleNativeSidebar();
    const panel = panelFor("left");
    if (!panel) return;
    setMark("drawer-dragging", true);
    if (!toggleNativeSidebar()) {
      setMark("drawer-dragging", false);
      return;
    }
    settleOverlay({side:"left", sign:1, panel, width:lastSplitW, split:true, p:0}, 1);
  }

  function closeExpandedDesktopSidebar() {
    if (!appEl || currentState.phoneShell) return;
    if (appEl.hasAttribute("data-sidebar-collapsed")) return;
    toggleNativeSidebar();
  }

  function openCollapsedDesktopSidebar() {
    if (!appEl || currentState.phoneShell) return false;
    return !appEl.hasAttribute("data-sidebar-collapsed") || toggleNativeSidebar();
  }

  // A fullscreen or overlay tool may have a zero-width *grid column*. The
  // active session's panel, if mounted, is the source of truth in that case.
  function rightPanel() {
    const col = appEl?.querySelector("[data-rightbar-col]");
    if (!col) return null;
    for (const panel of col.querySelectorAll("[data-sidebar-right-panel]")) {
      if (!panel.parentElement.closest('[hidden], [inert], [aria-hidden="true"]')) return panel;
    }
    return null;
  }

  function nativeRightOpen() {
    const panel = rightPanel();
    return panel ? panel.hasAttribute("data-sidebar-right-open") :
      Boolean(appEl && !appEl.hasAttribute("data-rightbar-collapsed"));
  }

  function rightControl(scope, selector) {
    for (const btn of scope?.querySelectorAll(selector) ?? []) {
      if (!btn.matches(":disabled, [aria-disabled=true]") && !btn.closest('[hidden], [inert], [aria-hidden="true"]')) return btn;
    }
    return null;
  }

  function findNativeRightbarOpenBtn() {
    const focused = centerEl?.querySelector('[data-split-focused="true"]');
    return (focused ? rightControl(focused, 'button[data-sidebar-right-expand]') : null) ??
      rightControl(appEl, 'button[data-sidebar-right-expand]') ??
      rightControl(appEl, 'button[aria-label*="打开右侧边栏"], button[aria-label*="open right sidebar" i]');
  }

  function findNativeRightbarCloseBtn() {
    return rightControl(rightPanel() ?? appEl, 'button[data-sidebar-right-toggle]') ??
      rightControl(appEl, 'button[aria-label*="收起右侧边栏"], button[aria-label*="关闭右侧边栏"], button[aria-label*="close right sidebar" i], button[aria-label*="collapse right sidebar" i]') ??
      rightControl(appEl, 'button[data-sidebar-right-expand][data-sidebar-right-active="true"]');
  }

  function setNativeRightOpen(open) {
    if (!appEl) return false;
    if (open) pendingRevertClose = null;
    if (open === nativeRightOpen()) return true;
    const btn = open ? findNativeRightbarOpenBtn() : findNativeRightbarCloseBtn();
    if (!btn) return false;
    closeQuotaPopover();
    closeStatsPopover();
    if (open) rightFromSwipe = true;
    btn.click();
    return true;
  }

  // In a phone preview the native mode control would say "Exit full
  // screen". Supply a local, reversible size action in its own toolbar slot.
  let sizeMount = null;
  function syncToolSizeButton(open = currentState.rightbarOpen && nativeRightOpen()) {
    const active = currentState.overlayRightbar && open && settings.edgeSwipeDrawer;
    const bar = active && rightPanel()?.querySelector("[data-dockkit-strip-chrome]");
    if (sizeMount && (!bar || sizeMount.container.parentElement !== bar)) {
      sizeMount.dispose();
      sizeMount = null;
    }
    if (!bar || !bar.querySelector("[data-sidebar-right-mode]")) return;
    if (!sizeMount) {
      sizeMount = api.dom.mount(bar, "prepend");
      if (!sizeMount) return;
      sizeMount.container.className = "wfu-tool-size-slot";
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "wfu-tool-size";
      button.addEventListener("click", e => {
        e.stopPropagation();
        if (!nativeRightOpen() || overlayDrag?.locked) return;
        const panel = panelFor("right");
        const width = Math.max(1, layoutWidth - lastRightOverlayW);
        const p = settling?.expandStep ? expansionProgress(settling) : Number(rightExpanded);
        const next = settling?.expandStep ? !settling.target : !rightExpanded;
        setMark("right-expanded", true);
        settleOverlay({sign:-1,side:"right",expandStep:true,width,panel,p}, Number(next));
      });
      sizeMount.container.append(button);
    }
    const btn = sizeMount.container.firstElementChild;
    const zh = isZhLocale(doc,win);
    const label = rightExpanded ? (zh ? "恢复右栏预览" : "Restore tool preview")
      : (zh ? "全屏显示右栏" : "Expand tools to full screen");
    if (btn.title === label) return;
    btn.title = label;
    btn.setAttribute("aria-label",label);
    btn.setAttribute("aria-expanded",String(rightExpanded));
    btn.replaceChildren(makeIcon(doc,rightExpanded ? "restore" : "expand"));
  }

  function findComposerBtn(kind, card = doc.querySelector("[data-composer-toolbar]")) {
    if (!card) return null;
    if (kind === "plus") {
      return card.querySelector('button[class*="_add_"], button[aria-label*="添加文件"]');
    }
    if (kind === "screenshot") {
      return card.querySelector('button[aria-label*="截图"], button[aria-label*="Screenshot"], button[class*="_entry_1ojdk"], button[class*="_entry_w53x0_"], button[class*="_entry_zw4le_"]');
    }
    if (kind === "voice") {
      return card.querySelector('button[class*="_icon_1rdfy"], button[class*="_icon_xtmb3_"], button[class*="_icon_1exla_"], [data-toolbar-fixed="voice"] button') ??
        [...card.querySelectorAll('button[aria-label*="语音输入"], button[aria-label="Voice input" i]')]
          .find(btn => !btn.closest("[data-live], [data-trigger-menu], [data-menu-material]"));
    }
    return null;
  }

  function clickComposerBtn(kind) {
    closeQuotaPopover();
    closeStatsPopover();
    const btn = findComposerBtn(kind);
    if (btn instanceof HTMLElement && !btn.matches(":disabled")) {
      btn.click();
      // The native click and toolbar observer share one queued refresh.
      scheduleRailSync();
    }
  }

  function makeRailButton(kind, label, onClick) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "wfu-rail-btn";
    b.dataset.railAction = kind;
    b.setAttribute("aria-label", label);
    b.setAttribute("title", label);
    b.append(makeIcon(doc, kind));
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function ensureMounts(frame) {
    if (frame !== appEl || !appMount?.container.isConnected) {
      appMount?.dispose();
      appMount = null;
      scrimEl = null;
      appEl = frame;
      if (frame) {
        appMount = api.dom.mount(frame);
        if (appMount) {
          appMount.container.className = "wfu-shell-layer";
          const zh = isZhLocale(doc, win);
          const btn = doc.createElement("button");
          btn.type = "button";
          btn.className = "wfu-sidebar-trigger";
          btn.setAttribute("aria-label", zh ? "展开侧边栏" : "Open sidebar");
          btn.setAttribute("title", zh ? "展开侧边栏" : "Open sidebar");
          btn.append(makeIcon(doc, "sidebar"));
          btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            sidebarControl();
          });

          const scrim = doc.createElement("div");
          scrim.className = "wfu-sidebar-scrim";
          scrim.setAttribute("aria-hidden", "true");
          scrim.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (currentState.rightbarOpen && currentState.overlayRightbar) {
              dismissOverlay("right");
            } else {
              dismissOverlay("left");
            }
          });

          appMount.container.append(scrim, btn);
          scrimEl = scrim;
        }
      }
    }

    const nextCenter = frame?.querySelector("[data-layout-center-col]") ?? null;
    if (nextCenter !== centerEl || !centerMount?.container.isConnected) {
      centerMount?.dispose();
      centerMount = null;
      railBtns = null;
      railTasksBoxEl = null;
      railTasksSepEl = null;
      railStatsBtnEl = null;
      quotaBoxEl = null;
      lastQuotaRenderKey = "";
      lastRailTasksKey = "";
      lastRailStatsBtnKey = "";
      centerEl = nextCenter;
      if (nextCenter) {
        centerMount = api.dom.mount(nextCenter);
        if (centerMount) {
          centerMount.container.className = "wfu-rail-host";
          const zh = isZhLocale(doc, win);
          const rail = doc.createElement("aside");
          rail.className = "wfu-duo-rail";
          rail.setAttribute("aria-label", zh ? "侧边操作栏" : "Duo action rail");

          const topGroup = doc.createElement("div");
          topGroup.className = "wfu-rail-group";

          // Middle stack: compact active/recent task rings (ThreadTreeRing style) + quota rings.
          const midGroup = doc.createElement("div");
          midGroup.className = "wfu-rail-mid";

          const railTasksBox = doc.createElement("div");
          railTasksBox.className = "wfu-rail-tasks";
          railTasksBox.setAttribute("role", "list");
          railTasksBox.setAttribute("aria-label", zh ? "运行中与最近任务" : "Running & recent tasks");
          railTasksBox.hidden = true;

          const railTasksSep = doc.createElement("div");
          railTasksSep.className = "wfu-rail-divider wfu-rail-tasks-sep";
          railTasksSep.setAttribute("aria-hidden", "true");
          railTasksSep.hidden = true;

          // Built-in native quota rings container directly inside the vertical rail!
          const quotaBox = doc.createElement("div");
          quotaBox.className = "wfu-rail-quota";

          midGroup.append(railTasksBox, railTasksSep, quotaBox);

          const composerGroup = doc.createElement("div");
          composerGroup.className = "wfu-rail-group wfu-rail-composer-group";
          const divider = doc.createElement("div");
          divider.className = "wfu-rail-divider";
          divider.setAttribute("aria-hidden", "true");

          const railStatsBtn = doc.createElement("button");
          railStatsBtn.type = "button";
          railStatsBtn.className = "wfu-rail-stats-btn";
          railStatsBtn.setAttribute("aria-haspopup", "dialog");
          railStatsBtn.setAttribute("aria-expanded", "false");
          railStatsBtn.setAttribute("aria-label", zh ? "查看当前会话统计" : "View session metrics");
          railStatsBtn.hidden = true;
          railStatsBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleStatsPopover();
          });

          const sidebarBtn = makeRailButton("sidebar", zh ? "侧边栏" : "Sidebar", sidebarControl);
          const peekBtn = makeRailButton("header-peek", zh ? "展开/收起顶栏" : "Toggle top bar", () => {
            headerPeekOpen = !headerPeekOpen;
            try { win.sessionStorage?.setItem(HEADER_PEEK_STORAGE_KEY, headerPeekOpen ? "1" : "0"); } catch { /* ignore */ }
            scheduleUpdate();
          });

          const plusBtn = makeRailButton("plus", zh ? "添加文件或调用指令" : "Add files or commands", () => clickComposerBtn("plus"));
          const screenshotBtn = makeRailButton("screenshot", zh ? "桌面截图" : "Desktop screenshot", () => clickComposerBtn("screenshot"));
          const voiceBtn = makeRailButton("voice", zh ? "语音输入" : "Voice input", () => clickComposerBtn("voice"));

          topGroup.append(sidebarBtn, peekBtn);
          composerGroup.append(divider, railStatsBtn, screenshotBtn, voiceBtn, plusBtn);
          rail.append(topGroup, midGroup, composerGroup);
          centerMount.container.append(rail);

          railTasksBoxEl = railTasksBox;
          railTasksSepEl = railTasksSep;
          railStatsBtnEl = railStatsBtn;
          quotaBoxEl = quotaBox;
          taskKey = "";
          railBtns = { sidebarBtn, peekBtn, composerGroup, plusBtn, screenshotBtn, voiceBtn };
          renderRailTasks();
          renderQuotaRail();
          renderRailStats();
        }
      }
    }
  }

  // The extension API identifies the active task even when its tree row is
  // outside the virtualized list. Only that row may supply a richer status.
  let taskMount = null;
  let taskSidebar = null;
  let taskRaf = 0;
  let taskKey = "";
  let activeSession;
  const anyTaskRow = ':is([data-row-key^="session:"], [data-row-key^="recent:"], [data-row-key^="linked:"], [data-row-key^="recent-group:"], [data-row-key^="group:"])';
  const taskRow = '[aria-current="page"]' + anyTaskRow;
  const taskStatus = "[data-session-status]";

  function parseSidebarRowKey(rk) {
    if (!rk) return null;
    if (rk.startsWith("recent:")) return { id: rk.slice(7), kind: "recent" };
    if (rk.startsWith("session:")) return { id: rk.slice(8), kind: "session" };
    if (rk.startsWith("recent-group:")) {
      const sep = rk.indexOf(":", 13);
      return sep > 13 && sep + 1 < rk.length ? { id: rk.slice(sep + 1), kind: "recent-group" } : null;
    }
    if (rk.startsWith("group:")) {
      const sep = rk.indexOf(":", 6);
      return sep > 6 && sep + 1 < rk.length ? { id: rk.slice(sep + 1), kind: "group" } : null;
    }
    if (rk.startsWith("linked:")) {
      const sep = rk.lastIndexOf(":");
      return sep > 6 && sep + 1 < rk.length ? { id: rk.slice(sep + 1), kind: "linked" } : null;
    }
    return null;
  }

  function parseRelativeAgeMs(raw) {
    const s = (raw || "").trim().toLowerCase().replace(/\s*(?:前|ago)$/iu, "").trim();
    if (!s) return null;
    if (/^(?:刚刚|剛剛|now|just now|ahora|たった今|방금)$/iu.test(s)) return 0;
    const m = s.match(/^(\d+(?:\.\d+)?)\s*(秒|s|sec|secs|分钟|分鐘|分|min|mins|m|小时|小時|時|hr|hrs|h|天|日|days?|d|周|週|wks?|w|个月|個月|月|months?|mos?|mo|mes|年|yrs?|years?|y|a)$/iu);
    if (!m) return null;
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n < 0) return null;
    const u = m[2].toLowerCase();
    if (u === "秒" || u === "s" || u === "sec" || u === "secs") return n * 1000;
    if (u === "分钟" || u === "分鐘" || u === "分" || u === "min" || u === "mins" || u === "m") return n * 60_000;
    if (u === "小时" || u === "小時" || u === "時" || u === "hr" || u === "hrs" || u === "h") return n * 3_600_000;
    if (u === "天" || u === "日" || u === "d" || u === "day" || u === "days") return n * 86_400_000;
    if (u === "周" || u === "週" || u === "w" || u === "wk" || u === "wks") return n * 7 * 86_400_000;
    if (u === "个月" || u === "個月" || u === "月" || u === "mo" || u === "mos" || u === "month" || u === "months" || u === "mes") return n * 30 * 86_400_000;
    if (u === "年" || u === "y" || u === "yr" || u === "yrs" || u === "year" || u === "years" || u === "a") return n * 365 * 86_400_000;
    return null;
  }

  function bucketAgeMs(ms) {
    const age = Math.max(0, Number(ms) || 0);
    if (age < 60_000) return 0;
    if (age < 3_600_000) return Math.floor(age / 60_000) * 60_000;
    if (age < 86_400_000) return Math.floor(age / 3_600_000) * 3_600_000;
    if (age < 30 * 86_400_000) return Math.floor(age / 86_400_000) * 86_400_000;
    if (age < 365 * 86_400_000) return Math.floor(age / (30 * 86_400_000)) * 30 * 86_400_000;
    return Math.floor(age / (365 * 86_400_000)) * 365 * 86_400_000;
  }
  const taskObserver = new MutationObserver(records => {
    if (taskRaf || signal.aborted || !currentState.active) return;
    const relevant = records.some(r => {
      if (r.type === "attributes") return true;
      if (r.target.closest?.(anyTaskRow) || r.target.parentElement?.closest(anyTaskRow)) return true;
      if (r.type === "characterData") return false;
      return [...r.addedNodes, ...r.removedNodes].some(n =>
        n === taskMount?.container || n.nodeType === 1 && (n.matches(anyTaskRow) || n.querySelector(anyTaskRow)));
    });
    if (relevant) taskRaf = win.requestAnimationFrame(() => {
      taskRaf = 0;
      if (currentState.active && !signal.aborted) {
        syncActiveTask();
        renderRailTasks();
        renderStats();
      }
    });
  });

  function syncRailTasksSep() {
    if (!railTasksSepEl) return;
    const hasTop = Boolean(railTasksBoxEl && !railTasksBoxEl.hidden);
    const hasBottom = Boolean(quotaBoxEl && !quotaBoxEl.hidden);
    const both = hasTop && hasBottom;
    if (railTasksSepEl.hidden !== !both) railTasksSepEl.hidden = !both;
  }

  function syncComposerGroupVisibility() {
    if (!railBtns?.composerGroup) return;
    const show = railSources.size > 0 || Boolean(railStatsBtnEl && !railStatsBtnEl.hidden);
    if (railBtns.composerGroup.hidden !== !show) railBtns.composerGroup.hidden = !show;
  }

  function scheduleRailTasks() {
    if (railTasksRaf || signal.aborted || !currentState.active) return;
    railTasksRaf = win.requestAnimationFrame(() => {
      railTasksRaf = 0;
      if (!signal.aborted && currentState.active) renderRailTasks();
    });
  }

  function clickSidebarRow(threadId) {
    const sidebar = appEl?.querySelector('[data-cx-region="sidebar"]');
    if (!sidebar) return false;
    for (const row of sidebar.querySelectorAll(anyTaskRow)) {
      const parsed = parseSidebarRowKey(row.dataset.rowKey || "");
      if (parsed?.id === threadId) {
        const clickable = row.matches("button, a, [role='button'], [role='treeitem']") ? row : row.querySelector("button, a, [role='button']") ?? row;
        clickable.click();
        return true;
      }
    }
    return false;
  }

  function readHostIdleTimeoutMs() {
    try {
      const raw = win.localStorage?.getItem("codexhost.web.preferences.v1:ui-workspace");
      if (raw) {
        const parsed = JSON.parse(raw);
        const mins = parsed?.user?.tabIdleTimeoutMinutes;
        if (typeof mins === "number" && Number.isFinite(mins)) {
          if (mins === 0) return Infinity;
          if (mins > 0) return mins * 60_000;
        }
      }
    } catch { /* storage unavailable */ }
    return DEFAULT_IDLE_TIMEOUT_MS;
  }

  function readHostSessionTabs() {
    // Returns null if CodexHost session-tab storage has never been initialized,
    // or an ordered array of { id, lastVisitedAt } matching CodexHost's exact tab order.
    try {
      const ls = win.localStorage;
      if (!ls) return null;
      const keys = [];
      for (let i = 0; i < ls.length; i += 1) {
        const k = ls.key(i);
        if (k && (k === "codexhost.web.session-tabs.v2:local" || k.startsWith("codexhost.web.session-tabs.v2:local:"))) {
          keys.push(k);
        }
      }
      if (keys.length === 0) return null;
      // Prefer the unscoped key when present; otherwise use the first scoped key.
      keys.sort((a, b) => a.length - b.length);
      const raw = ls.getItem(keys[0]);
      const parsed = JSON.parse(raw || "null");
      if (!Array.isArray(parsed?.entries)) return null;
      const out = [];
      const seen = new Set();
      for (const item of parsed.entries) {
        if (!item || typeof item.sessionId !== "string" || !item.sessionId || seen.has(item.sessionId)) continue;
        seen.add(item.sessionId);
        out.push({
          id: item.sessionId,
          lastVisitedAt: typeof item.lastVisitedAt === "number" && Number.isFinite(item.lastVisitedAt) ? item.lastVisitedAt : 0,
        });
      }
      return out;
    } catch {
      return null;
    }
  }

  function parseTabActivityToRing(activityEl) {
    if (!activityEl) return "idle";
    const state = activityEl.querySelector("[data-state]")?.getAttribute("data-state") ||
      activityEl.querySelector("[data-session-status]")?.getAttribute("data-session-status") || "";
    if (state === "warning") return "pending";
    if (state === "ongoing") return "running";
    if (state === "done") return "completed";
    const label = (activityEl.getAttribute("title") || activityEl.textContent || "").trim();
    if (/待审批|待回答|审批|方案|waiting|approval|question|plan review/iu.test(label)) return "pending";
    if (/进行中|运行中|running|子会话/iu.test(label)) return "running";
    if (/已完成|完成|completed|done/iu.test(label)) return "completed";
    return "idle";
  }

  function readLiveTabStrip(cacheTabs) {
    const scope = appEl ?? doc;
    const nav = scope.querySelector('[data-cx-region="topbar"] nav[class*="_shortcuts_"], [data-slot="conversation.header.shortcuts"] nav[class*="_shortcuts_"], nav[class*="_shortcuts_"]');
    if (!nav) return null;
    const items = [...nav.querySelectorAll('[class*="_shortcut_"]')];
    if (items.length === 0) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < items.length; i += 1) {
      const el = items[i];
      const btn = el.querySelector('button[class*="_select_"]') ?? el.querySelector("button");
      if (!btn) continue;
      const title = btn.querySelector('[class*="_title_"]')?.textContent?.trim() || btn.getAttribute("title")?.trim() || "";
      const aria = btn.getAttribute("aria-label") || "";
      let id = el.dataset.sessionId || btn.dataset.sessionId || "";
      if (!id && aria) {
        // RecentShortcut formats aria-label as `[displayTitle, summary.id, activityLabel].join(" · ")`.
        const prefix = title ? title + " · " : "";
        const rest = prefix && aria.startsWith(prefix) ? aria.slice(prefix.length) : aria;
        const sep = rest.indexOf(" · ");
        id = (sep >= 0 ? rest.slice(0, sep) : rest).trim();
      }
      if (!id && Array.isArray(cacheTabs) && cacheTabs[i]?.id) {
        id = cacheTabs[i].id;
      }
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const active = el.hasAttribute("data-active") || btn.getAttribute("aria-current") === "page";
      const imgSrc = btn.querySelector('[class*="_identity_"] img, img')?.getAttribute("src") || "";
      const harnessId = btn.querySelector("[data-harness-id]")?.getAttribute("data-harness-id") || "";
      const activityEl = btn.querySelector('[class*="_activity_"]');
      const ring = parseTabActivityToRing(activityEl);
      const statusText = ring === "pending" ? (activityEl?.getAttribute("title") || "").split(" · ")[0] : "";
      out.push({ id, title, active, imgSrc, harnessId, ring, statusText, selectBtn: btn });
    }
    return out;
  }

  function clickTabStripRow(threadId) {
    const tabs = readLiveTabStrip(null);
    const match = tabs?.find(t => t.id === threadId);
    if (match?.selectBtn instanceof HTMLElement && match.selectBtn.isConnected) {
      match.selectBtn.click();
      return true;
    }
    return false;
  }

  function acknowledgeDoneTask(threadId) {
    if (!threadId) return;
    const hadUnread = unreadDoneIds.delete(threadId);
    const addedAck = !acknowledgedDoneIds.has(threadId);
    if (addedAck) acknowledgedDoneIds.add(threadId);
    if (hadUnread || addedAck) scheduleRailTasks();
  }

  function openRailTask(threadId) {
    if (!threadId || signal.aborted) return;
    closeQuotaPopover();
    closeStatsPopover();
    acknowledgeDoneTask(threadId);
    if (activeSession?.id === threadId) {
      if (currentState.desktopShell && currentState.effectiveSidebarMode === "overlay" && currentState.sidebarOpen) {
        dismissOverlay("left");
      }
      return;
    }
    if (typeof api.navigate?.openThread === "function") {
      void Promise.resolve(api.navigate.openThread(threadId)).catch(() => {
        if (!signal.aborted && !clickTabStripRow(threadId)) clickSidebarRow(threadId);
      });
    } else if (!clickTabStripRow(threadId)) {
      clickSidebarRow(threadId);
    }
  }

  function readSidebarRowMeta() {
    const rows = new Map();
    const parents = new Map();
    let hasExplicitTime = false;
    let hasAnyDomAge = false;
    const sidebar = appEl?.querySelector('[data-cx-region="sidebar"]');
    if (!sidebar) return { rows, parents, hasExplicitTime, hasAnyDomAge };
    let order = 0;
    let recentOrder = 0;
    let lastRecentAgeMs = 0;
    for (const row of sidebar.querySelectorAll(anyTaskRow)) {
      const parsed = parseSidebarRowKey(row.dataset.rowKey || "");
      if (!parsed || !parsed.id) continue;
      const id = parsed.id;
      const parentId = row.dataset.threadParent || "";
      if (parentId) parents.set(id, parentId);
      // Skip delegated child rows; their live status rolls up onto their root task ring.
      if (parentId || Number(row.dataset.threadDepth) > 0) continue;
      // Skip archived or disabled fallback rows.
      if (
        row.hasAttribute("aria-description") ||
        row.getAttribute("aria-disabled") === "true" ||
        /\b_archived_|archived/i.test(row.className)
      ) continue;

      const title = row.querySelector("[data-session-title]")?.textContent?.trim() || "";
      const indicator = row.querySelector(taskStatus);
      const nativeState = indicator?.dataset.sessionStatus || "";
      const compactLabel = nativeState === "warning"
        ? indicator?.querySelector(':scope > span[aria-hidden="true"]:last-child')?.textContent?.trim() || ""
        : "";
      const timeEl = row.querySelector('[class*="_time_"], [data-session-time]');
      const explicitAgeMs = timeEl && !timeEl.hasAttribute("data-session-status")
        ? parseRelativeAgeMs(timeEl.textContent)
        : null;

      // Skip provisional blank "New Session" rows in real CodexHost sidebar.
      if (
        (activeSession?.isBlank && activeSession.id === id) ||
        (row.dataset.threadSortable === "false" && explicitAgeMs === null && !nativeState && /^(?:新会话|新對話|new session)$/iu.test(title))
      ) continue;

      const isRecent = parsed.kind === "recent" || parsed.kind === "recent-group";
      let domAgeMs = null;
      if (explicitAgeMs !== null) {
        hasExplicitTime = true;
        hasAnyDomAge = true;
        if (isRecent) {
          lastRecentAgeMs = Math.max(lastRecentAgeMs, explicitAgeMs);
          domAgeMs = lastRecentAgeMs;
        } else {
          domAgeMs = explicitAgeMs;
        }
      } else if (isRecent) {
        domAgeMs = lastRecentAgeMs;
        if (nativeState) hasAnyDomAge = true;
      } else if (nativeState === "ongoing" || nativeState === "warning" || nativeState === "done") {
        domAgeMs = 0;
        hasAnyDomAge = true;
      }

      const harnessEl = row.querySelector("[data-harness-id]");
      const harnessId = harnessEl?.getAttribute("data-harness-id") || "";
      const imgSrc = row.querySelector("[data-role-avatar] img, [data-harness-id] img")?.getAttribute("src") || "";
      const active = row.getAttribute("aria-current") === "page";
      const curOrder = order++;
      const curRecentOrder = isRecent ? recentOrder++ : Number.MAX_SAFE_INTEGER;

      const existing = rows.get(id);
      if (existing) {
        if (isRecent && !existing.isRecent) {
          existing.isRecent = true;
          existing.recentOrder = curRecentOrder;
          if (domAgeMs !== null) existing.domAgeMs = domAgeMs;
        } else if (domAgeMs !== null && (existing.domAgeMs === null || domAgeMs < existing.domAgeMs)) {
          existing.domAgeMs = domAgeMs;
        }
        if (title && !existing.title) existing.title = title;
        if (nativeState && !existing.nativeState) existing.nativeState = nativeState;
        if (compactLabel && !existing.compactLabel) existing.compactLabel = compactLabel;
        if (harnessId && !existing.harnessId) existing.harnessId = harnessId;
        if (imgSrc && !existing.imgSrc) existing.imgSrc = imgSrc;
        if (active) existing.active = true;
      } else {
        rows.set(id, {
          id,
          title,
          nativeState,
          compactLabel,
          harnessId,
          imgSrc,
          active,
          isRecent,
          domAgeMs,
          recentOrder: curRecentOrder,
          order: curOrder,
        });
      }
    }
    return { rows, parents, hasExplicitTime, hasAnyDomAge };
  }

  function railRingPriority(ring) {
    if (ring === "pending") return 0;
    if (ring === "running") return 1;
    if (ring === "completed") return 2;
    return 3;
  }

  function collectRailTasks(zh) {
    const domMeta = readSidebarRowMeta();
    const domRows = domMeta.rows;
    const entries = new Map();

    const mergeRing = (cur, next) => (railRingPriority(next) < railRingPriority(cur) ? next : cur);
    const mapNativeToRing = (nativeState) => {
      if (nativeState === "warning") return "pending";
      if (nativeState === "ongoing") return "running";
      if (nativeState === "done") return "completed";
      return "idle";
    };
    const mapTreeToRing = (st) => {
      if (st === "waiting") return "pending";
      if (st === "running") return "running";
      return "idle";
    };

    const nodes = threadTreeSnapshot && threadTreeSnapshot.nodes && typeof threadTreeSnapshot.nodes === "object"
      ? threadTreeSnapshot.nodes : null;
    const parents = threadTreeSnapshot?.parents || {};
    const rootOf = (id) => {
      let cur = id;
      const seen = new Set();
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const treeParent = nodes && parents[cur] && Object.hasOwn(nodes, parents[cur]) ? parents[cur] : null;
        const domParent = domMeta.parents.get(cur) || null;
        const next = treeParent || domParent;
        if (!next) break;
        cur = next;
      }
      return cur;
    };
    const activeId = activeSession && !activeSession.isBlank && activeSession.id ? activeSession.id : null;
    const activeRootId = activeId ? rootOf(activeId) : null;
    const isTaskActive = (id, dom) => {
      if (activeId) return id === activeId || id === activeRootId;
      if (activeSession === null) return false;
      return Boolean(dom?.active);
    };

    const childPending = new Set();
    if (nodes) {
      const rollup = new Map();
      const childUpdated = new Map();
      for (const [id, node] of Object.entries(nodes)) {
        if (!node || node.archived) continue;
        const rootId = rootOf(id);
        const r = mapTreeToRing(node.status);
        rollup.set(rootId, rollup.has(rootId) ? mergeRing(rollup.get(rootId), r) : r);
        if (id !== rootId && node.status === "waiting") childPending.add(rootId);
        const ts = Number(node.updatedAtMs) || 0;
        if (ts > (childUpdated.get(rootId) || 0)) childUpdated.set(rootId, ts);
      }
      for (const [id, node] of Object.entries(nodes)) {
        if (!node || node.archived) continue;
        // Skip delegated children; their live status is rolled up onto their root task ring.
        if (parents[id] && Object.hasOwn(nodes, parents[id])) continue;
        const dom = domRows.get(id);
        const title = dom?.title || node.title?.trim() || "";
        if (node.status === "unknown" && !title && !dom) continue;
        let ring = dom ? mapNativeToRing(dom.nativeState) : (rollup.get(id) ?? mapTreeToRing(node.status));
        if (dom && childPending.has(id)) ring = mergeRing(ring, "pending");
        const harnessId = node.harnessId || dom?.harnessId || "codex";
        const treeUpdatedAtMs = Math.max(Number(node.updatedAtMs) || 0, childUpdated.get(id) || 0);
        entries.set(id, {
          id,
          title: title || (zh ? "未命名任务" : "Untitled task"),
          harnessId,
          imgSrc: dom?.imgSrc || "",
          ring,
          statusText: dom?.compactLabel || "",
          treeUpdatedAtMs,
          fallbackTs: 0,
          domAgeMs: dom ? dom.domAgeMs : null,
          isRecent: Boolean(dom?.isRecent),
          recentOrder: dom ? dom.recentOrder : Number.MAX_SAFE_INTEGER,
          domOrder: dom ? dom.order : Number.MAX_SAFE_INTEGER,
          active: isTaskActive(id, dom),
        });
      }
    }

    for (const [id, dom] of domRows) {
      let ring = mapNativeToRing(dom.nativeState);
      if (childPending.has(id)) ring = mergeRing(ring, "pending");
      const existing = entries.get(id);
      if (existing) {
        existing.ring = ring;
        if (dom.title) existing.title = dom.title;
        if (dom.compactLabel) existing.statusText = dom.compactLabel;
        if (dom.imgSrc && !existing.imgSrc) existing.imgSrc = dom.imgSrc;
        if (dom.harnessId && !existing.harnessId) existing.harnessId = dom.harnessId;
        existing.domAgeMs = dom.domAgeMs;
        existing.isRecent = dom.isRecent;
        existing.recentOrder = dom.recentOrder;
        existing.domOrder = dom.order;
        if (isTaskActive(id, dom)) existing.active = true;
      } else {
        entries.set(id, {
          id,
          title: dom.title || (zh ? "未命名任务" : "Untitled task"),
          harnessId: dom.harnessId || "codex",
          imgSrc: dom.imgSrc || "",
          ring,
          statusText: dom.compactLabel || "",
          treeUpdatedAtMs: 0,
          fallbackTs: 0,
          domAgeMs: dom.domAgeMs,
          isRecent: dom.isRecent,
          recentOrder: dom.recentOrder,
          domOrder: dom.order,
          active: isTaskActive(id, dom),
        });
      }
    }

    if (activeId) {
      const targetId = activeRootId || activeId;
      const existing = entries.get(targetId);
      const domForActive = domRows.get(targetId) || domRows.get(activeId);
      let activeRing = domForActive
        ? mapNativeToRing(domForActive.nativeState)
        : (activeSession.running ? "running" : "idle");
      if (domForActive && childPending.has(targetId)) activeRing = mergeRing(activeRing, "pending");
      if (existing) {
        existing.active = true;
        existing.ring = domForActive ? activeRing : mergeRing(existing.ring, activeRing);
        if (targetId === activeId && activeSession.title?.trim()) existing.title = activeSession.title.trim();
      } else {
        if (!fallbackTaskTs.has(targetId)) fallbackTaskTs.set(targetId, Date.now());
        entries.set(targetId, {
          id: targetId,
          title: activeSession.title?.trim() || (zh ? "未命名任务" : "Untitled task"),
          harnessId: "codex",
          imgSrc: "",
          ring: activeRing,
          statusText: "",
          treeUpdatedAtMs: 0,
          fallbackTs: fallbackTaskTs.get(targetId),
          domAgeMs: 0,
          isRecent: false,
          recentOrder: Number.MAX_SAFE_INTEGER,
          domOrder: 0,
          active: true,
        });
      }
    }

    // Primary source of truth: align 1-to-1 with CodexHost's open Session Tabs
    // (live tab strip DOM when mounted, otherwise codexhost.web.session-tabs.v2:local)
    // in exact tab order, never reshuffling when switching tabs.
    const now = Date.now();
    const idleTimeoutMs = readHostIdleTimeoutMs();
    const cacheTabs = readHostSessionTabs();
    const liveTabs = readLiveTabStrip(cacheTabs);
    const tabVisits = new Map((cacheTabs || []).map(t => [t.id, t.lastVisitedAt]));

    const applyCompletionDot = (e) => {
      if (e.ring === "running" || e.ring === "pending") {
        seenLiveTasks.set(e.id, { title: e.title, harnessId: e.harnessId, imgSrc: e.imgSrc, ts: now });
        unreadDoneIds.delete(e.id);
        acknowledgedDoneIds.delete(e.id);
        e.unreadDone = false;
      } else if (e.ring === "completed") {
        seenLiveTasks.delete(e.id);
        if (!acknowledgedDoneIds.has(e.id)) {
          unreadDoneIds.add(e.id);
          e.unreadDone = true;
        } else {
          e.ring = "idle";
          e.unreadDone = false;
        }
      } else {
        if (seenLiveTasks.has(e.id)) {
          seenLiveTasks.delete(e.id);
          if (!e.active && !acknowledgedDoneIds.has(e.id)) {
            unreadDoneIds.add(e.id);
          }
        }
        if (unreadDoneIds.has(e.id) && !acknowledgedDoneIds.has(e.id)) {
          e.ring = "completed";
          e.unreadDone = true;
        } else {
          e.unreadDone = false;
        }
      }
    };

    const windowTabs = (tabs) => {
      if (tabs.length <= MAX_RAIL_TASKS) return tabs;
      const activeIdx = tabs.findIndex(t => t.active);
      if (activeIdx >= 0 && activeIdx < tabs.length - MAX_RAIL_TASKS) {
        const start = Math.max(0, Math.min(activeIdx, tabs.length - MAX_RAIL_TASKS));
        return tabs.slice(start, start + MAX_RAIL_TASKS);
      }
      return tabs.slice(-MAX_RAIL_TASKS);
    };

    if (liveTabs !== null || cacheTabs !== null) {
      const sourceTabs = liveTabs !== null ? liveTabs : cacheTabs;
      const tabEntries = [];
      for (const tab of sourceTabs) {
        const id = tab.id;
        const treeNode = nodes && Object.hasOwn(nodes, id) ? nodes[id] : null;
        if (treeNode?.archived) continue;
        const dom = domRows.get(id);
        const existing = entries.get(id) || entries.get(rootOf(id));
        const active = typeof tab.active === "boolean"
          ? tab.active || (activeId !== null && (id === activeId || id === activeRootId))
          : isTaskActive(id, dom);
        let ring;
        if (liveTabs !== null) {
          // liveTabs and domRows reflect live cS() / useSessionStatus; never let stale
          // threadTreeSnapshot running or activeSession.running overwrite them.
          // Host cS() does not roll up delegated child "waiting", so preserve childPending.
          ring = tab.ring || "idle";
          if (dom) ring = mergeRing(ring, mapNativeToRing(dom.nativeState));
          if (childPending.has(id)) ring = mergeRing(ring, "pending");
        } else if (dom) {
          // Mounted sidebar row is authoritative; never let stale tree/session running win,
          // while still rolling up delegated child "waiting".
          ring = mapNativeToRing(dom.nativeState);
          if (childPending.has(id)) ring = mergeRing(ring, "pending");
        } else {
          ring = tab.ring || "idle";
          if (existing) ring = mergeRing(ring, existing.ring);
          if (active && activeSession?.running) ring = mergeRing(ring, "running");
        }
        const title =
          tab.title ||
          dom?.title ||
          existing?.title ||
          (active && activeSession?.title?.trim()) ||
          treeNode?.title?.trim() ||
          (zh ? "未命名任务" : "Untitled task");
        const harnessId = tab.harnessId || dom?.harnessId || existing?.harnessId || treeNode?.harnessId || "codex";
        const imgSrc = tab.imgSrc || dom?.imgSrc || existing?.imgSrc || "";
        const statusText = tab.statusText || dom?.compactLabel || existing?.statusText || "";
        const item = { id, title, harnessId, imgSrc, ring, statusText, active, unreadDone: false };
        applyCompletionDot(item);
        tabEntries.push(item);
      }
      return windowTabs(tabEntries);
    }

    // Fallback when CodexHost session-tab storage & tab strip are unavailable
    // (e.g. older host builds or isolated unit tests): keep running, pending,
    // unread-completed, and recently active tasks within the idle timeout window.
    const allCandidates = [...entries.values()];
    const hasSyntheticTreeTs = allCandidates.some(e => e.treeUpdatedAtMs > 0 && e.treeUpdatedAtMs < 1_000_000_000_000);
    const maxSyntheticTs = hasSyntheticTreeTs
      ? allCandidates.reduce((m, e) => (e.treeUpdatedAtMs > m ? e.treeUpdatedAtMs : m), 0)
      : 0;

    const isWithinIdleWindow = (e) => {
      const tabVisitedAt = tabVisits.get(e.id) || 0;
      const tabAge = tabVisitedAt > 0 ? Math.max(0, now - tabVisitedAt) : Infinity;
      let age = Infinity;
      if (e.domAgeMs !== null) {
        age = e.domAgeMs;
      } else if (e.treeUpdatedAtMs >= 1_000_000_000_000) {
        age = Math.max(0, now - e.treeUpdatedAtMs);
      } else if (hasSyntheticTreeTs && e.treeUpdatedAtMs > 0) {
        age = Math.max(0, maxSyntheticTs - e.treeUpdatedAtMs);
      } else if (e.fallbackTs > 0) {
        age = Math.max(0, now - e.fallbackTs);
      }
      if (idleTimeoutMs === Infinity) {
        return tabVisitedAt > 0 || age < DEFAULT_IDLE_TIMEOUT_MS;
      }
      return Math.min(age, tabAge) < idleTimeoutMs;
    };

    const activeEntries = [];
    for (const e of allCandidates) {
      applyCompletionDot(e);
      if (e.ring === "running" || e.ring === "pending" || e.unreadDone || isWithinIdleWindow(e)) {
        activeEntries.push(e);
      }
    }

    // Keep task order strictly chronological and aligned with CodexHost's sidebar history.
    const list = activeEntries;
    const hasRealTreeEpoch = list.some(e => e.treeUpdatedAtMs >= 1_000_000_000_000);
    const useAgeScale = !hasSyntheticTreeTs && (domMeta.hasExplicitTime || (domMeta.hasAnyDomAge && (hasRealTreeEpoch || domRows.size > 0)));

    if (useAgeScale) {
      for (const e of list) {
        if (e.isRecent && e.domAgeMs !== null) {
          e.sortAgeMs = e.domAgeMs;
        } else if (e.domAgeMs !== null) {
          e.sortAgeMs = e.domAgeMs;
        } else if (e.treeUpdatedAtMs >= 1_000_000_000_000) {
          e.sortAgeMs = bucketAgeMs(Math.max(0, now - e.treeUpdatedAtMs));
        } else if (e.fallbackTs > 0) {
          e.sortAgeMs = bucketAgeMs(Math.max(0, now - e.fallbackTs));
        } else {
          e.sortAgeMs = Number.MAX_SAFE_INTEGER;
        }
        e.exactTieTs = e.isRecent ? 0 : e.treeUpdatedAtMs;
      }
      list.sort((a, b) => {
        if (a.sortAgeMs !== b.sortAgeMs) return a.sortAgeMs - b.sortAgeMs;
        if (a.recentOrder !== b.recentOrder) return a.recentOrder - b.recentOrder;
        if (a.exactTieTs !== b.exactTieTs) return b.exactTieTs - a.exactTieTs;
        if (a.domOrder !== b.domOrder) return a.domOrder - b.domOrder;
        return a.id.localeCompare(b.id);
      });
    } else {
      list.sort((a, b) => {
        const aTs = a.treeUpdatedAtMs || a.fallbackTs;
        const bTs = b.treeUpdatedAtMs || b.fallbackTs;
        if (aTs !== bTs) return bTs - aTs;
        if (a.recentOrder !== b.recentOrder) return a.recentOrder - b.recentOrder;
        if (a.domOrder !== b.domOrder) return a.domOrder - b.domOrder;
        return a.id.localeCompare(b.id);
      });
    }
    return list.slice(0, MAX_RAIL_TASKS);
  }

  function makeRailTaskGlyph(task) {
    const wrap = doc.createElement("span");
    wrap.className = "wfu-task-ring-wrap";
    wrap.setAttribute("aria-hidden", "true");

    const ring = doc.createElement("span");
    ring.className = "wfu-task-ring";
    const spinner = doc.createElement("span");
    spinner.className = "wfu-task-ring-spinner";
    const svg = svgEl(doc, "svg", { viewBox: "0 0 26 26", width: 26, height: 26, fill: "none" });
    svg.append(svgEl(doc, "circle", { cx: 13, cy: 13, r: 11.25 }));
    spinner.append(svg);
    ring.append(spinner);

    const iconSlot = doc.createElement("span");
    iconSlot.className = "wfu-task-ring-icon";
    const described = typeof api.harnesses?.describe === "function" ? api.harnesses.describe(task.harnessId) : null;
    const src = task.imgSrc || described?.icon || `/harness-icons/${encodeURIComponent(task.harnessId || "codex")}`;
    const img = doc.createElement("img");
    img.src = src;
    img.width = 14;
    img.height = 14;
    img.alt = "";
    img.draggable = false;
    img.setAttribute("aria-hidden", "true");
    img.addEventListener("error", () => {
      const mono = doc.createElement("span");
      mono.className = "wfu-task-monogram";
      mono.textContent = (task.title || task.harnessId || "T").trim().slice(0, 1).toUpperCase();
      img.replaceWith(mono);
    }, { once: true });
    iconSlot.append(img);

    wrap.append(ring, iconSlot);
    return wrap;
  }

  function renderRailTasks() {
    if (!railTasksBoxEl) return;
    const active = Boolean(currentState.duoRailActive && settings.railTasks);
    const zh = isZhLocale(doc, win);
    const tasks = active ? collectRailTasks(zh) : [];
    const key = active && tasks.length > 0
      ? `1|${zh ? 1 : 0}|${tasks.map(t => `${t.id}:${t.ring}:${t.unreadDone ? 1 : 0}:${t.active ? 1 : 0}:${t.harnessId}:${t.imgSrc}:${t.title}:${t.statusText}`).join(";")}`
      : "0";
    if (key === lastRailTasksKey) {
      syncRailTasksSep();
      return;
    }
    lastRailTasksKey = key;
    railTasksBoxEl.replaceChildren();
    if (!active || tasks.length === 0) {
      railTasksBoxEl.hidden = true;
      syncRailTasksSep();
      return;
    }
    railTasksBoxEl.hidden = false;
    const ringLabels = zh
      ? { pending: "待处理", running: "进行中", completed: "已完成", idle: "最近" }
      : { pending: "Waiting", running: "Running", completed: "Done", idle: "Recent" };
    for (const task of tasks) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "wfu-rail-task-btn" + (task.active ? " wfu-rail-task-active" : "");
      btn.setAttribute("role", "listitem");
      btn.dataset.threadId = task.id;
      btn.dataset.taskRing = task.ring;
      if (task.unreadDone) btn.dataset.unreadDone = "true";
      if (task.active) btn.setAttribute("aria-current", "page");
      const statusLabel = task.statusText || ringLabels[task.ring];
      const fullLabel = `${task.title} · ${statusLabel}`;
      btn.setAttribute("aria-label", fullLabel);
      btn.setAttribute("title", fullLabel);
      btn.append(makeRailTaskGlyph(task));
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openRailTask(task.id);
      });
      railTasksBoxEl.append(btn);
    }
    syncRailTasksSep();
  }

  function releaseTask() {
    taskObserver.disconnect();
    if (taskRaf) win.cancelAnimationFrame(taskRaf);
    taskRaf = 0;
    taskMount?.dispose();
    taskMount = taskSidebar = null;
    taskKey = "";
  }

  function syncActiveTask() {
    const sidebar = appEl.querySelector('[data-cx-region="sidebar"]');
    const region = sidebar?.querySelector('[class*="_regionArea_"]') ?? sidebar;
    if (taskSidebar !== sidebar || (taskMount && taskMount.container.parentNode !== region)) {
      releaseTask();
      taskSidebar = sidebar;
      if (sidebar) taskObserver.observe(sidebar, {
        subtree:true, childList:true, characterData:true, attributes:true,
        attributeFilter:["data-session-status", "aria-current", "data-row-key"],
      });
    }
    const session = activeSession;
    // null means the host explicitly left the conversation. Only fall back
    // to the selected row if this host has no session API (undefined).
    const row = session === null ? null : sidebar?.querySelector(taskRow);
    const key = row?.dataset.rowKey;
    const matched = row && (!session || parseSidebarRowKey(key)?.id === session.id) ? row : null;
    const zh = isZhLocale(doc, win);
    const visible = !session?.isBlank && Boolean(session?.id || matched);
    const title = visible ? (session?.title?.trim() || matched?.querySelector("[data-session-title]")?.textContent.trim()
      || (zh ? "未命名任务" : "Untitled task")) : "";
    const indicator = matched?.querySelector(taskStatus);
    const nativeState = indicator?.dataset.sessionStatus;
    const state = matched
      ? (nativeState === "warning" ? "warning" : nativeState === "ongoing" ? "ongoing" : nativeState === "done" ? "done" : "idle")
      : (session?.running ? "ongoing" : "idle");
    const labels = zh
      ? { ongoing:"进行中", warning:"待处理", done:"已完成", idle:"空闲" }
      : { ongoing:"Running", warning:"Waiting", done:"Done", idle:"Idle" };
    const compact = state === "warning" && indicator?.querySelector(':scope > span[aria-hidden="true"]:last-child');
    const status = compact?.textContent?.trim() || (nativeState === state &&
      indicator?.querySelector('[class*="_visuallyHidden_"]')?.textContent.trim()) || labels[state];
    const nextKey = JSON.stringify([zh,visible,title,state,status,settings.redesignSidebar]);
    if (nextKey === taskKey) return;
    taskKey = nextKey;
    const rail = railBtns?.sidebarBtn;
    if (rail) {
      const label = zh ? "侧边栏" : "Sidebar";
      rail.title = visible ? [label,title,status].join(" · ") : label;
      rail.setAttribute("aria-label", rail.title);
      if (visible) rail.dataset.taskState = state;
      else delete rail.dataset.taskState;
    }
    // Tasks & session metrics now live on the Duo rail; do not clutter the left sidebar with .wfu-task/.wfu-stats.
    if (taskMount) {
      taskMount.dispose();
      taskMount = null;
    }
  }

  // Read the same display strings the host renders below its composer.
  // The dock can be visually hidden by our compact layout. textContent and
  // ARIA values work without forcing layout or calling a usage endpoint.
  let observedDock = null;
  let statsFrame = 0;
  let statsSession;
  let previousDockData = "";
  let staleDockData = null;
  let statsNode = null;
  let statsKey = "";
  const paneObserver = new MutationObserver(() => scheduleUpdate());
  const dockObserver = new MutationObserver(() => {
    if (signal.aborted || !currentState.active) return;
    if (!statsFrame) statsFrame = win.requestAnimationFrame(() => {
      statsFrame = 0;
      if (currentState.active && !signal.aborted) renderStats();
    });
  });

  function activeDock() {
    if (!centerEl) return null;
    const focused = centerEl.querySelector('[data-split-focused="true"]');
    const scope = focused ?? centerEl;
    for (const dock of scope.querySelectorAll("[data-composer-dock]")) {
      if (dock.closest('[hidden], [inert], [aria-hidden="true"], [data-split-focused="false"]')) continue;
      return dock;
    }
    return null;
  }

  function dockMetrics(dock, zh) {
    const stats = new Map();
    const text = n => n?.textContent?.trim().replace(/\s+/gu, " ") || "";
    const aria = n => n?.getAttribute("aria-label")?.trim() || "";
    const add = (key, label, value, title = "") => {
      if (value && !stats.has(key)) stats.set(key, {key, label, value, title});
    };
    const context = zh ? "上下文" : "Context";
    // ContextMeter is a separate sibling of the quota and usage popovers.
    for (const btn of dock.querySelectorAll('button[aria-haspopup="dialog"]')) {
      if (btn.closest("[data-composer-stat]")) continue;
      const reading = text(btn);
      if (/^[~≈<]?\s*\d+[.,\d]*\s*[%％]$/u.test(reading)) add("context",context,reading,aria(btn));
    }
    const usage = dock.querySelector('[data-composer-stat="codexhost-usage"]');
    const summary = text(usage) || aria(usage?.querySelector("button")).replace(/^[^:：]+[:：]\s*/u, "");
    for (const part of summary.split(/\s*·\s*/u).filter(Boolean)) {
      if (/\b(?:tok(?:en)?s?\s*\/\s*s|tps)\b|每秒|\/秒/iu.test(part)) {
        add("rate", zh ? "速度" : "Speed", part);
      } else if (/^(?:CH|缓存命中率?|cache(?: hit)?)\s*[:：]?\s*/iu.test(part)) {
        add("cache",zh ? "缓存命中" : "Cache",part.replace(/^(?:CH|缓存命中率?|cache(?: hit)?)\s*[:：]?\s*/iu,""),part);
      } else if (/^(?:上下文|context)/iu.test(part)) {
        add("context",context,part.replace(/^[^:：]+[:：]\s*/u,""),part);
      } else if (/[¥$€£￥]|\b(?:USD|CNY|EUR)\b/iu.test(part)) {
        add("cost",zh ? "费用" : "Cost",part);
      } else {
        add("other-" + stats.size, "",part);
      }
    }
    const quota = dock.querySelector('[data-composer-stat="codexhost-quota"] button');
    const label = aria(quota).split(/[:：]/u)[0];
    add("quota", label || (zh ? "剩余额度" : "Remaining"), text(quota),aria(quota));
    for (const indicator of dock.querySelectorAll('[data-composer-stat="codexhost-indicators"] [data-indicator-id]')) {
      const title = aria(indicator);
      add("extra-" + indicator.dataset.indicatorId, title.split(" · ")[0], text(indicator), title);
    }
    return [...stats.values()].sort((a,b) => {
      const rank = k => k === "context" ? 0 : k === "rate" ? 1 : 2;
      return rank(a.key) - rank(b.key);
    });
  }

  function parseContextPct(value) {
    if (typeof value !== "string") return null;
    const m = value.match(/(\d+(?:\.\d+)?)\s*[%％]/u);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? clamp(n, 0, 100) : null;
  }

  function contextTone(pct) {
    if (pct >= 88) return "critical";
    if (pct >= 70) return "warn";
    return "normal";
  }

  function closeStatsPopover() {
    if (!statsPopoverOpen) return;
    statsPopoverOpen = false;
    railStatsBtnEl?.setAttribute("aria-expanded", "false");
    railStatsBtnEl?.classList.remove("wfu-rail-active");
    if (statsPopoverEl) {
      statsPopoverEl.remove();
      statsPopoverEl = null;
    }
    lastStatsPopoverKey = "";
  }

  function toggleStatsPopover() {
    if (statsPopoverOpen) {
      closeStatsPopover();
      return;
    }
    closeQuotaPopover();
    statsPopoverOpen = true;
    railStatsBtnEl?.setAttribute("aria-expanded", "true");
    railStatsBtnEl?.classList.add("wfu-rail-active");
    renderStatsPopover();
  }

  function renderRailStats(entries = latestDockEntries, zh = isZhLocale(doc, win)) {
    if (!railStatsBtnEl) return;
    const show = Boolean(currentState.duoRailActive && entries.length > 0);
    if (!show) {
      if (!railStatsBtnEl.hidden) railStatsBtnEl.hidden = true;
      lastRailStatsBtnKey = "0";
      closeStatsPopover();
      syncComposerGroupVisibility();
      return;
    }
    const ctxEntry = entries.find(e => e.key === "context");
    const pct = ctxEntry ? parseContextPct(ctxEntry.value) : null;
    const tone = pct !== null ? contextTone(pct) : "normal";
    const summary = entries.map(e => e.label ? `${e.label} ${e.value}` : e.value).join(" · ");
    const fullLabel = `${zh ? "当前会话统计" : "Session metrics"} · ${summary}`;
    const btnKey = `1|${pct === null ? "" : Math.round(pct)}|${tone}|${fullLabel}`;
    railStatsBtnEl.hidden = false;
    syncComposerGroupVisibility();
    if (btnKey === lastRailStatsBtnKey) return;
    lastRailStatsBtnKey = btnKey;
    railStatsBtnEl.setAttribute("aria-label", fullLabel);
    railStatsBtnEl.setAttribute("title", fullLabel);
    delete railStatsBtnEl.dataset.liveRate;

    const wrap = doc.createElement("span");
    wrap.className = "wfu-stats-gauge";
    wrap.setAttribute("aria-hidden", "true");
    if (pct !== null) {
      const svg = svgEl(doc, "svg", {
        viewBox: "0 0 28 28",
        width: 28,
        height: 28,
        class: "wfu-qring",
        "aria-hidden": "true",
      });
      const g = svgEl(doc, "g", { class: `wfu-qring-tone-${tone}` });
      g.append(svgEl(doc, "circle", {
        cx: 14, cy: 14, r: 12, class: "wfu-qring-track", "stroke-linecap": "round",
      }));
      if (pct > 0) {
        g.append(svgEl(doc, "circle", {
          cx: 14, cy: 14, r: 12, class: "wfu-qring-arc",
          pathLength: 100,
          "stroke-dasharray": `${Math.max(2, Math.round(pct))} 100`,
          "stroke-linecap": "round",
          transform: "rotate(-90 14 14)",
        }));
      }
      svg.append(g);
      const val = doc.createElement("span");
      val.className = `wfu-stats-gauge-val wfu-tone-${tone}`;
      val.textContent = `${Math.round(pct)}%`;
      wrap.append(svg, val);
    } else {
      const svg = svgEl(doc, "svg", {
        viewBox: "0 0 28 28",
        width: 28,
        height: 28,
        class: "wfu-qring",
        "aria-hidden": "true",
      });
      svg.append(svgEl(doc, "circle", { cx: 14, cy: 14, r: 12, class: "wfu-qring-track" }));
      const iconSlot = doc.createElement("span");
      iconSlot.className = "wfu-orb-icon";
      const glyph = makeIcon(doc, "metrics");
      glyph.setAttribute("width", "15");
      glyph.setAttribute("height", "15");
      iconSlot.append(glyph);
      wrap.append(svg, iconSlot);
    }
    railStatsBtnEl.replaceChildren(wrap);
  }

  function renderStatsPopover(entries = latestDockEntries, zh = isZhLocale(doc, win)) {
    if (!statsPopoverOpen || !bodyMount?.container || entries.length === 0) {
      if (statsPopoverEl) {
        statsPopoverEl.remove();
        statsPopoverEl = null;
      }
      lastStatsPopoverKey = "";
      return;
    }
    const taskTitle = activeSession?.title?.trim() || (zh ? "当前会话统计" : "Session metrics");
    const popKey = JSON.stringify([zh, taskTitle, settings.mistGlassTheme, settings.themeAccent, entries]);
    if (statsPopoverEl && statsPopoverEl.isConnected && popKey === lastStatsPopoverKey) return;
    lastStatsPopoverKey = popKey;
    if (!statsPopoverEl) {
      statsPopoverEl = doc.createElement("div");
      statsPopoverEl.className = "wfu-quota-popover wfu-stats-popover";
      statsPopoverEl.setAttribute("role", "dialog");
      bodyMount.container.append(statsPopoverEl);
    }
    statsPopoverEl.setAttribute("aria-label", zh ? "当前会话统计" : "Session metrics");
    statsPopoverEl.replaceChildren();

    const header = doc.createElement("div");
    header.className = "wfu-qp-header";
    const title = doc.createElement("span");
    title.className = "wfu-qp-title wfu-sp-title";
    title.textContent = taskTitle;
    const badge = doc.createElement("span");
    badge.className = "wfu-qp-plan";
    badge.textContent = zh ? "实时统计" : "Metrics";
    header.append(title, badge);

    const list = doc.createElement("div");
    list.className = "wfu-qp-list";

    const ctxEntry = entries.find(e => e.key === "context");
    const ctxPct = ctxEntry ? parseContextPct(ctxEntry.value) : null;
    if (ctxEntry && ctxPct !== null) {
      const tone = contextTone(ctxPct);
      const card = doc.createElement("div");
      card.className = "wfu-qp-card";
      const meta = doc.createElement("div");
      meta.className = "wfu-qp-row-meta";
      const lbl = doc.createElement("span");
      lbl.className = "wfu-qp-lbl";
      lbl.textContent = ctxEntry.label || (zh ? "上下文" : "Context");
      const val = doc.createElement("span");
      val.className = `wfu-qp-pct wfu-tone-${tone}`;
      val.textContent = ctxEntry.value;
      meta.append(lbl, val);
      const bar = doc.createElement("div");
      bar.className = "wfu-qp-bar";
      const fill = doc.createElement("div");
      fill.className = `wfu-qp-fill wfu-tone-${tone}`;
      fill.style.width = `${ctxPct}%`;
      bar.append(fill);
      card.append(meta, bar);
      list.append(card);
    }

    const others = entries.filter(e => !(e === ctxEntry && ctxPct !== null));
    if (others.length > 0) {
      const grid = doc.createElement("div");
      grid.className = "wfu-sp-grid";
      for (const entry of others) {
        const cell = doc.createElement("div");
        cell.className = "wfu-sp-cell";
        cell.dataset.statKey = entry.key;
        if (entry.title) cell.title = entry.title;
        if (entry.label) {
          const lbl = doc.createElement("span");
          lbl.className = "wfu-sp-lbl";
          lbl.textContent = entry.label;
          cell.append(lbl);
        }
        const val = doc.createElement("b");
        val.className = "wfu-sp-val";
        val.textContent = entry.value;
        cell.append(val);
        grid.append(cell);
      }
      list.append(grid);
    }

    statsPopoverEl.append(header, list);
  }

  function renderStats() {
    const dock = observedDock;
    const zh = isZhLocale(doc,win);
    const pane = dock?.closest("[data-split-session]");
    const matches = !pane || !activeSession?.id || pane.dataset.splitSession === activeSession.id;
    const hasSession = activeSession !== null && !activeSession?.isBlank;
    const rawEntries = hasSession && dock?.isConnected && matches ? dockMetrics(dock,zh) : [];
    const key = JSON.stringify(rawEntries);
    if (staleDockData !== key) staleDockData = null;
    if (rawEntries.length) previousDockData = key;
    const entries = staleDockData === key ? [] : rawEntries;
    latestDockEntries = entries;
    renderRailStats(entries, zh);
    renderStatsPopover(entries, zh);
    if (statsNode) {
      statsNode.remove();
      statsNode = null;
      statsKey = "";
    }
  }

  function syncDock() {
    const dock = activeDock();
    const id = activeSession?.id;
    if (dock !== observedDock) {
      dockObserver.disconnect();
      observedDock = dock;
      staleDockData = null;
      previousDockData = "";
      if (dock) {
        dockObserver.observe(dock, {subtree:true, childList:true, characterData:true, attributes:true,
          attributeFilter:["data-composer-stat","aria-label","data-indicator-id"]});
      }
    } else if (statsSession && statsSession !== id && !dock?.closest("[data-split-session]")) {
      // React may keep the previous session's dock for one more commit.
      staleDockData = previousDockData;
    }
    statsSession = id;
    renderStats();
  }

  function syncRailButtonStates(lightweight = false) {
    if (!railBtns || signal.aborted || !currentState.active) return;
    const setActive = (el, on) => {
      if (el.getAttribute("aria-pressed") !== String(Boolean(on))) el.setAttribute("aria-pressed", String(Boolean(on)));
      el.classList.toggle("wfu-rail-active", Boolean(on));
    };
    const drawerOpen = currentState.desktopShell
      ? currentState.sidebarOpen
      : isPhoneDrawerOpen();
    setActive(railBtns.sidebarBtn, drawerOpen);
    setActive(railBtns.peekBtn, headerPeekOpen);
    if (lightweight) return;

    const toolbar = currentState.railComposerActions && doc.querySelector("[data-composer-toolbar]");
    const nativePlus = toolbar ? findComposerBtn("plus", toolbar) : null;
    const nativeShot = toolbar ? findComposerBtn("screenshot", toolbar) : null;
    const nativeVoice = toolbar ? findComposerBtn("voice", toolbar) : null;

    const pairs = [[railBtns.plusBtn, nativePlus], [railBtns.screenshotBtn, nativeShot], [railBtns.voiceBtn, nativeVoice]];
    const sources = new Set();
    for (const [btn, source] of pairs) {
      if (btn.hidden !== !source) btn.hidden = !source;
      const disabled = !source || source.matches(":disabled, [aria-disabled=true]");
      if (btn.disabled !== disabled) btn.disabled = disabled;
      if (!source) continue;
      // Never hide the host's live recording tray (cancel / finish / meter).
      const seat = source.closest('[data-toolbar-fixed="voice"], [class*="_addSeat_"]');
      sources.add(seat ?? source);
    }
    for (const prev of railSources) {
      if (!sources.has(prev) && prev.isConnected) api.dom.unmark(prev, "rail-source");
    }
    for (const source of sources) {
      if (!railSources.has(source)) api.dom.mark(source, "rail-source");
    }
    railSources = sources;
    syncComposerGroupVisibility();
    setActive(railBtns.plusBtn, Boolean(nativePlus && toolbar.closest("[data-composer-card]")?.querySelector("[data-trigger-menu]")));
    setActive(railBtns.voiceBtn, nativeVoice?.getAttribute("aria-pressed") === "true" || nativeVoice?.hasAttribute("data-recording"));
  }

  function syncBadge(w, h) {
    const wantBadge = currentState.active && settings.showPostureBadge;
    if (!wantBadge) {
      if (badgeEl) {
        badgeEl.remove();
        badgeEl = null;
      }
      return;
    }
    if (!badgeEl && bodyMount?.container) {
      const el = doc.createElement("button");
      el.type = "button";
      el.className = "wfu-posture-badge";
      el.addEventListener("click", () => {
        const cur = sessionModeOverride ?? settings.sidebarMode;
        const idx = SIDEBAR_MODES.indexOf(cur);
        sessionModeOverride = SIDEBAR_MODES[(idx + 1) % SIDEBAR_MODES.length];
        scheduleUpdate();
      });
      bodyMount.container.append(el);
      badgeEl = el;
    }
    if (!badgeEl) return;
    const zh = isZhLocale(doc, win);
    const sc = currentState.sizeClass === "regular" ? "Regular" : "Compact";
    const postureLabels = zh
      ? { "outer-portrait": "外屏", "inner-portrait": "内屏竖", "inner-landscape": "内屏横" }
      : { "outer-portrait": "Outer", "inner-portrait": "Inner-P", "inner-landscape": "Inner-L" };
    badgeEl.textContent = `${sc} ${postureLabels[currentState.posture]} ${Math.round(w)}×${Math.round(h)}`;
  }

  function computeRightColCss(frame, viewportW) {
    if (!frame || !nativeRightOpen() || frame.hasAttribute("data-rightbar-collapsed")) return "0px";
    if (frame.hasAttribute("data-rightbar-fullscreen")) return "1fr";
    const inlineCols = frame.style.gridTemplateColumns || "";
    const match = inlineCols.match(/minmax\(\s*0px\s*,\s*(\d+(?:\.\d+)?)px\s*\)\s*$/u);
    const nativeRight = match ? Number(match[1]) : 0;
    const target = nativeRight > 0
      ? Math.min(nativeRight, Math.round(viewportW * 0.46))
      : Math.round(viewportW * 0.44);
    const clamped = clamp(target, Math.min(260, Math.round(viewportW * 0.42)), Math.round(viewportW * 0.5));
    return `minmax(0px, ${clamped}px)`;
  }

  let lastRightbarOpen = false;
  let observedRightCol = null;
  const rightObserver = new MutationObserver(records => {
    if (records.some(r => r.type === "attributes" ?
      r.target.hasAttribute("data-sidebar-right-panel") || (r.attributeName === "hidden" &&
        r.target.querySelector("[data-sidebar-right-panel]")) :
      [...r.addedNodes,...r.removedNodes].some(n => n.nodeType === 1 &&
        (n.matches("[data-sidebar-right-panel], [data-dockkit-strip-chrome], [data-sidebar-right-mode]") || n.querySelector("[data-sidebar-right-panel], [data-dockkit-strip-chrome], [data-sidebar-right-mode]"))))) scheduleUpdate();
  });
  function syncRightObserver() {
    const col = appEl.querySelector("[data-rightbar-col]");
    if (col === observedRightCol) return;
    rightObserver.disconnect();
    observedRightCol = col;
    if (col) rightObserver.observe(col, {
      subtree:true, childList:true, attributes:true,
      attributeFilter:["data-sidebar-right-open","data-sidebar-right-session","data-sidebar-right-panel","data-sidebar-right-phone-motion","hidden"],
    });
  }

  const appObserver = new MutationObserver(() => {
    const active = overlayDrag?.locked ? overlayDrag : settling;
    if (active?.side === "left" && currentState.desktopShell && appEl?.hasAttribute("data-phone")) {
      const dr = appEl.querySelector("[data-phone-drawer]");
      for (const old of dr?.getAnimations?.() ?? []) {
        if (old.constructor === win.Animation && !dragAnims.includes(old)) old.cancel();
      }
    }
    scheduleUpdate();
  });
  let observedApp = null;

  const overlayObserver = new MutationObserver(() => {
    if (!signal.aborted && currentState.active) {
      scheduleMenus(true);
      scheduleRailSync();
    }
  });
  let observedOverlaySlot = null;

  const topbarTabsObserver = new MutationObserver(() => {
    if (!signal.aborted && currentState.active) scheduleRailTasks();
  });
  let observedTopbar = null;

  let railRaf = 0;
  function scheduleRailSync(lightweight = false) {
    if (signal.aborted || railRaf || !currentState.active) return;
    railRaf = win.requestAnimationFrame(() => {
      railRaf = 0;
      const drawerBusy = lightweight || Boolean(
        overlayDrag?.locked || settling || activeMarks.has("drawer-dragging") || activeMarks.has("right-dragging")
      );
      syncRailButtonStates(drawerBusy);
    });
  }
  const toolbarObserver = new MutationObserver(records => {
    if (records.some(record => record.type === "attributes" ||
        [...record.addedNodes, ...record.removedNodes].some(n => n.nodeType === 1))) scheduleRailSync();
  });
  // Watch only the ancestor chain of the composer. This catches React replacing
  // the whole toolbar, without observing streamed text or the transcript subtree.
  let observedToolbar = null;
  let observedDockParent = null;
  let watchedCenter = null;
  const composerPathObserver = new MutationObserver(() => {
    if (!currentState.active || signal.aborted) return;
    if (!centerMount?.container.isConnected || !centerEl?.isConnected ||
        (observedToolbar && !observedToolbar.isConnected) ||
        (observedDock && !observedDock.isConnected) || (!observedDock && activeDock()) ||
        (!observedToolbar && centerEl.querySelector("[data-composer-toolbar]"))) {
      scheduleUpdate();
    }
  });
  // Keep the phone drawer's native pointer capture, accessibility and
  // dismissal. Retime the three synchronized release animations once, before
  // their first paint. Never change unrelated descendants or CSS animations.
  // The drawer edge and mask already support dragging. Its list does
  // not. Preview a list swipe with the same stage, parallax and fade,
  // then hand the actual dismissal back to the native backdrop button.
  function phoneBodyFrames(width, p) {
    return [
      {transform:"translate3d(" + ((p - 1) * width * 0.24) + "px,0,0)", opacity:0.25 + p * 0.75},
      {transform:"translate3d(" + (p * width) + "px,0,0) scale(" + (1 - p * 0.045) + ")"},
      {opacity:p},
    ];
  }
  let phoneRelease = null;
  const retimed = new WeakSet();
  let phoneMotionFrame = 0;
  function syncPhoneMotion() {
    if (!currentState.active || !currentState.phoneShell || (!settings.fastRendering && !phoneRelease) ||
        signal.aborted || reducedMotion.matches || phoneMotionFrame) return;
    const stage = centerEl?.closest("[data-phone-stage]");
    if (!stage || stage.dataset.phoneStageActive !== "left") return;
    phoneMotionFrame = win.requestAnimationFrame(() => {
      phoneMotionFrame = 0;
      const release = phoneRelease;
      phoneRelease = null;
      if (!currentState.active || reducedMotion.matches || stage.dataset.phoneStageActive !== "left") return;
      const layers = [observedDrawerEl, stage, stage.querySelector('[class*="_phoneBackdrop_"]')];
      for (const [index, el] of layers.entries()) {
        for (const animation of el?.getAnimations?.() ?? []) {
          if (retimed.has(animation) || animation.constructor !== win.Animation ||
              animation.playState !== "running" || animation.currentTime > 32) continue;
          const effect = animation.effect;
          const timing = effect?.getTiming();
          if (release && observedDrawerEl?.inert && effect?.setKeyframes &&
              timing.iterations === 1 && timing.duration <= 400) {
            const last = effect.getKeyframes().at(-1);
            if (!last?.transform && last?.opacity == null) continue;
            const end = Object.fromEntries(Object.keys(release.frames[index]).map(k => [k,last[k]]));
            effect.setKeyframes([release.frames[index],end]);
            effect.updateTiming({duration:release.duration, easing:GLIDE_EASING});
            retimed.add(animation);
            continue;
          }
          // CodexHost 0.62+ supplies its own velocity-preserving linear() spring.
          if (!settings.fastRendering || !timing || timing.easing.startsWith("linear(") ||
              timing.iterations !== 1 || timing.duration < 100 || timing.duration > 300 ||
              !effect.getKeyframes().some(k => k.transform || k.opacity != null)) continue;
          retimed.add(animation);
          effect.updateTiming({duration:Math.round(timing.duration * 0.55), easing:GLIDE_EASING});
        }
      }
    });
  }
  const drawerStateObserver = new MutationObserver(() => {
    scheduleRailSync(true);
    syncPhoneMotion();
  });
  let observedDrawerEl = null;

  function syncOverlaySlotObserver() {
    const toolbar = centerEl?.querySelector('[data-split-focused="true"] [data-composer-toolbar]') ??
      centerEl?.querySelector("[data-composer-toolbar]") ?? null;
    const dockParent = activeDock()?.parentElement ?? null;
    if (toolbar !== observedToolbar || dockParent !== observedDockParent || centerEl !== watchedCenter) {
      toolbarObserver.disconnect();
      composerPathObserver.disconnect();
      if (centerEl !== watchedCenter) {
        paneObserver.disconnect();
        if (centerEl) paneObserver.observe(centerEl, {subtree:true, attributes:true,
          attributeFilter:["data-split-focused", "data-split-session"]});
      }
      watchedCenter = centerEl;
      observedDockParent = dockParent;
      for (let el = toolbar?.parentElement ?? dockParent ?? centerEl; el && el !== appEl; el = el.parentElement) {
        composerPathObserver.observe(el, {childList:true});
      }
      // In 0.64.0+ [data-composer-dock] sits inside _dockSurface_, a sibling of _cardStack_.
      // Observe dockParent as well so replacing the dock immediately updates Duo rail stats.
      if (dockParent && dockParent !== appEl) {
        composerPathObserver.observe(dockParent, {childList:true});
      }
      observedToolbar = toolbar;
      if (toolbar) toolbarObserver.observe(toolbar, {
        subtree:true, childList:true, attributes:true,
        attributeFilter:["disabled", "aria-disabled", "aria-pressed", "data-recording", "data-live", "data-toolbar-fixed"],
      });
    }
    const slot = doc.querySelector('[data-slot="conversation.input.overlay"]');
    if (slot !== observedOverlaySlot) {
      overlayObserver.disconnect();
      observedOverlaySlot = slot;
      if (slot) overlayObserver.observe(slot, { childList: true });
    }
    const topbar = appEl?.querySelector('[data-cx-region="topbar"]') ?? null;
    if (topbar !== observedTopbar) {
      topbarTabsObserver.disconnect();
      observedTopbar = topbar;
      if (topbar) {
        topbarTabsObserver.observe(topbar, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["data-active", "aria-current", "title", "data-state", "data-session-status"],
        });
      }
    }
    const drawer = doc.querySelector("[data-phone-drawer]");
    if (drawer !== observedDrawerEl) {
      drawerStateObserver.disconnect();
      observedDrawerEl = drawer;
      if (drawer) {
        drawerStateObserver.observe(drawer, {
          attributes: true,
          attributeFilter: ["inert", "aria-hidden", "data-open"],
        });
      }
    }
  }

  function findFrame() {
    const f = doc.querySelector('[data-cx-region="app"]');
    if (f !== observedApp) {
      appObserver.disconnect();
      bootObserver.disconnect();
      observedApp = f;
      if (f) {
        appObserver.observe(f, {
          attributes: true,
          attributeFilter: [
            "data-phone",
            "data-sidebar-collapsed",
            "data-sidebar-hidden",
            "data-sidebar-zero",
            "data-rightbar-collapsed",
            "data-rightbar-fullscreen",
          ],
        });
        // Observe the shell ancestry only. Streaming message mutations must
        // never schedule a layout pass.
        for (let el = f; el && el !== doc.body; el = el.parentElement) {
          bootObserver.observe(el, {childList:true});
        }
      } else {
        bootObserver.observe(bootTarget, {childList:true, subtree:true});
      }
    }
    return f;
  }

  let rafId = 0;
  let deferredSyncTimer = 0;
  function clearDeferredSync() {
    if (!deferredSyncTimer) return;
    win.clearTimeout(deferredSyncTimer);
    timers.delete(deferredSyncTimer);
    deferredSyncTimer = 0;
  }
  function runHeavyDomSync(activating) {
    if (signal.aborted || !currentState.active) return;
    renderRailTasks();
    renderQuotaRail();
    syncRailButtonStates(false);
    syncOverlaySlotObserver();
    syncActiveTask();
    syncDock();
    syncToolSizeButton();
    if (activating) scheduleMenus(true);
    else scheduleVisibleMenus();
  }
  function scheduleDeferredDomSync(delayMs = 210) {
    clearDeferredSync();
    deferredSyncTimer = later(() => {
      deferredSyncTimer = 0;
      if (signal.aborted || !currentState.active) return;
      if (overlayDrag?.locked || settling) {
        scheduleDeferredDomSync(140);
        return;
      }
      runHeavyDomSync(false);
    }, delayMs);
  }
  function scheduleUpdate() {
    if (rafId || signal.aborted) return;
    rafId = win.requestAnimationFrame(() => {
      rafId = 0;
      update();
    });
  }

  function deactivateLayout() {
    clearDeferredSync();
    clearPhoneHandoff();
    unlockDragTouchMove();
    clearOpenPendingTimer();
    fullSwipe = null;
    currentState.active = false;
    modalImeActive = false;
    if (focusOutRaf) {
      win.cancelAnimationFrame(focusOutRaf);
      focusOutRaf = 0;
    }
    if (railTasksRaf) {
      win.cancelAnimationFrame(railTasksRaf);
      railTasksRaf = 0;
    }
    lastRailTasksKey = "";
    rightFromSwipe = rightExpanded = lastRightbarOpen = false;
    rightSession = observedRightCol = pendingRevertClose = null;
    rightObserver.disconnect();
    sizeMount?.dispose();
    sizeMount = null;
    closeQuotaPopover();
    closeStatsPopover();
    lastRailStatsBtnKey = "";
    latestDockEntries = [];
    clearOverlayDragState();
    clearAllMarks();
    clearTriggerMenuPlacement();
    clearModelMenuPlacement();
    clearPortalMenuPlacement();
    writeVars("");
    syncVisualViewport();
    syncBadge(0, 0);
    overlayObserver.disconnect();
    topbarTabsObserver.disconnect();
    drawerStateObserver.disconnect();
    if (phoneMotionFrame) win.cancelAnimationFrame(phoneMotionFrame);
    phoneMotionFrame = 0;
    phoneRelease = null;
    clearSheetMotion();
    toolbarObserver.disconnect();
    composerPathObserver.disconnect();
    watchedCenter = observedToolbar = observedDockParent = observedDrawerEl = observedOverlaySlot = observedTopbar = null;
    for (const source of railSources) {
      if (!signal.aborted && source.isConnected) api.dom.unmark(source, "rail-source");
    }
    railSources.clear();
    releaseTask();
    paneObserver.disconnect();
    dockObserver.disconnect();
    if (statsFrame) win.cancelAnimationFrame(statsFrame);
    statsFrame = 0;
    observedDock = statsNode = staleDockData = null;
    previousDockData = statsKey = "";
    statsSession = undefined;
    centerMount?.dispose();
    appMount?.dispose();
    centerMount = appMount = centerEl = appEl = null;
    railBtns = railTasksBoxEl = railTasksSepEl = railStatsBtnEl = quotaBoxEl = scrimEl = null;
  }

  function update() {
    if (signal.aborted) return;
    const frame = findFrame();
    if (!frame) {
      if (currentState.active) deactivateLayout();
      return;
    }
    if (appEl && frame !== appEl) deactivateLayout();

    const w = win.innerWidth;
    const h = vv?.scale > 1.01 ? win.innerHeight : (vv?.height ?? win.innerHeight);
    const wKey = getWidthBucket(w);

    // Use the layout viewport as the stable reference. A software keyboard
    // can shrink it by hundreds of pixels. The browser toolbar can grow it
    // again by a few dozen even while a session or the sidebar is changing.
    const prevBase = baselineHeights.get(wKey) || 0;
    const sameWidth = currentState.active && w === layoutWidth;
    const measured = Math.max(h, win.innerHeight);
    const keepBase = sameWidth && prevBase && measured <= prevBase + BROWSER_CHROME_PX;
    const baseH = keepBase ? prevBase : Math.max(measured, prevBase);
    if (prevBase !== baseH) baselineHeights.set(wKey, baseH);
    const layoutHeight = keepBase ? baseH : h;
    layoutWidth = w;

    const touch = isTouchCapable(win);
    let active = false;
    if (settings.activationMode === "always") active = true;
    else if (settings.activationMode === "all-touch") active = touch;
    else active = touch && isWideFoldEnvelope(win, w, layoutHeight, baseH);

    if (!active) {
      if (currentState.active) deactivateLayout();
      return;
    }

    const activating = !currentState.active || appEl !== frame;
    ensureMounts(frame);

    const hostPhone = frame.hasAttribute("data-phone");
    const isPhoneAttr = hostPhone && w < 640;
    const desktopShell = !isPhoneAttr;
    let sidebarCollapsed = frame.hasAttribute("data-sidebar-collapsed");
    let sidebarOpen = !sidebarCollapsed;
    syncRightObserver();
    let rightbarOpen = nativeRightOpen();
    if (pendingRevertClose) {
      if (win.performance.now() >= pendingRevertClose.until) {
        pendingRevertClose = null;
      } else if (pendingRevertClose.side === "right") {
        if (rightbarOpen) {
          if (!pendingRevertClose.closeSent) {
            pendingRevertClose.closeSent = true;
            setNativeRightOpen(false);
          }
          rightbarOpen = false;
        } else if (pendingRevertClose.closeSent) {
          pendingRevertClose = null;
        }
      } else if (pendingRevertClose.side === "left") {
        if (sidebarOpen) {
          if (!pendingRevertClose.closeSent) {
            pendingRevertClose.closeSent = true;
            closeExpandedDesktopSidebar();
          }
          sidebarOpen = false;
          sidebarCollapsed = true;
        } else if (pendingRevertClose.closeSent) {
          pendingRevertClose = null;
        }
      }
    }
    const toolSurface = rightPanel();
    const sessionId = toolSurface?.dataset.sidebarRightSession ?? null;
    const sessionSwitch = rightSession && rightSession !== sessionId;
    const rightOpeningPending = Boolean(
      (overlayDrag?.side === "right" && overlayDrag.openPending) ||
      (settling?.side === "right" && settling.openPending) ||
      pendingRevertClose?.side === "right"
    );
    const phoneStageRight = isPhoneAttr && centerEl?.closest("[data-phone-stage]")?.dataset.phoneStageActive === "right";
    if (sessionSwitch || (!rightbarOpen && !rightOpeningPending && !phoneStageRight) || !settings.edgeSwipeDrawer) {
      rightExpanded = false;
      rightFromSwipe = false;
      if (sessionSwitch && (overlayDrag?.side === "right" || settling?.side === "right")) clearOverlayDragState();
    }
    rightSession = sessionId;
    // A wide desktop can still use its normal split when opened by button.
    // Swipes always start in preview, regardless of the saved native mode.
    const hostFull = rightbarOpen && frame.hasAttribute("data-rightbar-fullscreen");
    const overlayRightbar = settings.edgeSwipeDrawer
      ? isPhoneAttr || w < 840 || rightFromSwipe || !rightbarOpen
      : desktopShell && w < 840 && !hostFull;
    // A bound phone motion surface owns first open, preview dismissal,
    // haptics and the backdrop. Only preview <-> full belongs to us.
    const nativeTools = Boolean(isPhoneAttr && overlayRightbar && !rightFromSwipe &&
      toolSurface?.hasAttribute("data-sidebar-right-phone-motion"));
    const rightbarFullscreen = hostFull && !overlayRightbar;
    const posture = classifyPosture(w, layoutHeight, baseH, isPhoneAttr);
    const sizeClass = posture === "outer-portrait" ? "compact" : "regular";

    const duoRailActive =
      !rightbarFullscreen &&
      (settings.duoRailMode === "always" ||
        (settings.duoRailMode === "duo-auto" &&
          (posture === "outer-portrait" || posture === "inner-landscape")));

    const railComposerActions = duoRailActive && settings.railComposerActions;

    const configuredMode = sessionModeOverride ?? settings.sidebarMode;
    let effectiveSidebarMode = configuredMode;
    if (configuredMode === "adaptive") {
      effectiveSidebarMode =
        posture === "inner-landscape" && w >= 840 ? "split" : "overlay";
    }
    if (duoRailActive && effectiveSidebarMode === "compact-rail") {
      effectiveSidebarMode = posture === "inner-landscape" && w >= 840 ? "split" : "overlay";
    }

    if (
      desktopShell &&
      rightbarOpen && !overlayRightbar &&
      !lastRightbarOpen &&
      sidebarOpen &&
      w < 1024 &&
      effectiveSidebarMode === "split"
    ) {
      later(() => {
        if (appEl && !appEl.hasAttribute("data-rightbar-collapsed")) {
          closeExpandedDesktopSidebar();
        }
      }, 20);
    }
    lastRightbarOpen = rightbarOpen;

    const usesHiddenRail =
      desktopShell &&
      !rightbarFullscreen &&
      (effectiveSidebarMode === "overlay" || effectiveSidebarMode === "split");
    const floatingToggle = usesHiddenRail && sidebarCollapsed && !duoRailActive;

    const prevSidebarOpen = currentState.sidebarOpen;
    const prevRightbarOpen = currentState.rightbarOpen;
    const drawerJustToggled = !activating && (sidebarOpen !== prevSidebarOpen || rightbarOpen !== prevRightbarOpen);

    currentState = {
      active: true,
      sizeClass,
      posture,
      duoRailActive,
      railComposerActions,
      effectiveSidebarMode,
      desktopShell,
      phoneShell: isPhoneAttr,
      sidebarOpen,
      rightbarOpen,
      overlayRightbar,
      nativeTools,
      rightbarFullscreen,
      floatingToggle,
    };

    if (settling?.afterCollapse && !overlayOpen(settling.side)) settling.afterCollapse();
    const moving = overlayDrag?.locked ? overlayDrag : settling;
    const movingSide = moving?.side;
    if (moving && moving.openPending && overlayOpen(movingSide)) {
      moving.openPending = false;
      clearOpenPendingTimer();
    }
    if (movingSide === "left" && desktopShell && hostPhone) {
      const dr = frame.querySelector("[data-phone-drawer]");
      for (const old of dr?.getAnimations?.() ?? []) {
        if (old.constructor === win.Animation && !dragAnims.includes(old)) old.cancel();
      }
    }
    if (movingSide && (rightbarFullscreen ||
        (movingSide === "right" ? !overlayRightbar : moving.phoneBody ? !isPhoneAttr :
          !desktopShell || effectiveSidebarMode !== (moving.split ? "split" : "overlay")) ||
        (!moving.openPending && !overlayOpen(movingSide)))) clearOverlayDragState();
    if (!drawerJustToggled && !rightbarOpen && !sidebarOpen && !overlayDrag && !settling) {
      if (root.scrollLeft) root.scrollLeft = 0;
      if (doc.body.scrollLeft) doc.body.scrollLeft = 0;
      if (centerEl?.scrollLeft) centerEl.scrollLeft = 0;
      if (isPhoneAttr && !isPhoneDrawerOpen()) {
        const stage = centerEl?.closest("[data-phone-stage]");
        if (stage && !stage.hasAttribute("data-phone-stage-active") && stage.style.transform && !stage.getAnimations?.().length) {
          stage.style.transform = "";
        }
      }
    }
    setMark("on", true);
    setMark("mist-glass", settings.mistGlassTheme);
    for (const id of DSH_ACCENT_IDS) {
      setMark(`accent-${id}`, settings.mistGlassTheme && settings.themeAccent === id);
    }
    setMark("sc-compact", sizeClass === "compact");
    setMark("sc-regular", sizeClass === "regular");
    setMark("outer-portrait", posture === "outer-portrait");
    setMark("inner-portrait", posture === "inner-portrait");
    setMark("inner-landscape", posture === "inner-landscape");
    setMark("duo-rail", duoRailActive);
    setMark("duo-rail-right", duoRailActive && settings.duoRailSide === "right");
    setMark("duo-rail-left", duoRailActive && settings.duoRailSide === "left");
    setMark("embed-quota", duoRailActive && settings.embedQuotaOrb);
    setMark("rail-tasks", duoRailActive && settings.railTasks);
    setMark("redesign-sidebar", settings.redesignSidebar);
    setMark("dsh-type", settings.dshTypography);
    setMark("rail-actions", railComposerActions);
    setMark("header-peek", duoRailActive && headerPeekOpen);
    setMark("respect-fold", settings.respectFoldCrease);
    setMark("desktop-shell", desktopShell);
    setMark("phone-shell", isPhoneAttr);
    setMark("host-phone", hostPhone);
    setMark("overlay-sidebar", desktopShell && effectiveSidebarMode === "overlay");
    setMark("split-sidebar", desktopShell && effectiveSidebarMode === "split");
    setMark("compact-rail", desktopShell && effectiveSidebarMode === "compact-rail");
    setMark("sidebar-open", sidebarOpen);
    if (!sidebarOpen && !overlayDrag && !settling) {
      setMark("drawer-settled", false);
    }
    setMark("overlay-rightbar", overlayRightbar);
    setMark("native-tools", nativeTools);
    setMark("rightbar-open", rightbarOpen);
    if (!overlayDrag?.expandStep && !settling?.expandStep) setMark("right-expanded", rightExpanded && overlayRightbar);
    if (!rightbarOpen && !overlayDrag && !settling) {
      setMark("right-settled", false);
    }
    setMark("rightbar-fullscreen", rightbarFullscreen);
    setMark("has-floating-toggle", floatingToggle);
    setMark("edge-to-edge", settings.edgeToEdge);
    setMark("wide-measure", settings.wideContentMeasure);
    setMark("hide-dock", settings.hideBottomDock);
    setMark("fast-render", settings.fastRendering);
    setMark("keyboard-slim", settings.keyboardSlim);
    syncVisualViewport();
    setMark("density-compact", settings.compactDensity === "compact");
    setMark("density-balanced", settings.compactDensity === "balanced");
    setMark("density-comfortable", settings.compactDensity === "comfortable");

    const usableW = duoRailActive ? Math.max(300, w - DUO_RAIL_WIDTH) : w;
    const splitW = clamp(
      Math.round(Number(settings.splitSidebarWidth) || DEFAULTS.splitSidebarWidth),
      220,
      Math.min(340, Math.round(usableW * 0.42)),
    );
    const overlayW = clamp(Math.round(Math.min(320, w * 0.82)), 296, 324);
    lastOverlayW = overlayW;
    const rightOverlayW = Math.min(360, Math.round(w * 0.82));
    lastRightOverlayW = rightOverlayW;
    const rightCol = overlayRightbar ? "0px" : computeRightColCss(frame, w);
    // The resting cap shows full 24px lines plus the editor's 1px top inset.
    // CSS applies a continuous (unrounded) limit during keyboard motion.
    const rows = posture === "inner-landscape"
      ? clamp(Math.round(baseH * 0.25 / 24), 4, 6)
      : posture === "outer-portrait"
        ? clamp(Math.round(baseH * 0.23 / 24), 3, 5)
        : clamp(Math.round(baseH * 0.28 / 24), 5, 8);
    const composerMaxH = 24 * rows + 1;

    let hingeSidebarCss = `${splitW}px`;
    try {
      const segs = win.viewport?.segments;
      if (Array.isArray(segs) && segs.length === 2 && segs[0].width > 0 && segs[1].width > 0) {
        const leftPane = Math.round(segs[0].width);
        if (leftPane >= 220 && leftPane <= 460 && w >= 680) {
          hingeSidebarCss = `${Math.min(splitW, leftPane)}px`;
        }
      }
    } catch {
      /* optional */
    }

    lastSplitW = parseInt(hingeSidebarCss, 10) || splitW;
    const splitOffset =
      desktopShell && effectiveSidebarMode === "split" && sidebarOpen
        ? parseInt(hingeSidebarCss, 10) || splitW
        : 0;
    const popoverLeftPx = settings.duoRailSide === "left" ? splitOffset + DUO_RAIL_WIDTH + 8 : 12;

    writeVars({
      "--wfu-duo-rail-w": `${DUO_RAIL_WIDTH}px`,
      "--wfu-split-w": hingeSidebarCss,
      "--wfu-overlay-w": `${overlayW}px`,
      "--wfu-right-overlay-w": `${rightOverlayW}px`,
      "--wfu-qp-left": `${popoverLeftPx}px`,
      "--wfu-right-col": rightCol,
      "--wfu-composer-max-h": `${composerMaxH}px`,
    });

    if (!duoRailActive || !settings.embedQuotaOrb || (sidebarOpen && effectiveSidebarMode === "overlay") || (rightbarOpen && overlayRightbar)) closeQuotaPopover();
    if (!duoRailActive || (sidebarOpen && effectiveSidebarMode === "overlay") || (rightbarOpen && overlayRightbar)) closeStatsPopover();
    if (settingsReady && duoRailActive && settings.embedQuotaOrb && !quotaLoadedOnce && !quotaLoading) {
      void fetchLiveQuotas(false);
    }

    // Keep frame 1 of drawer open/close glides free of expensive DOM scans &
    // localStorage reads so 90/120Hz animations never hit a slow UI-thread spike.
    const drawerAnimating = !activating && (
      drawerJustToggled ||
      Boolean(overlayDrag?.locked || settling || activeMarks.has("drawer-dragging") || activeMarks.has("right-dragging"))
    );
    if (drawerAnimating) {
      syncRailButtonStates(true);
      syncToolSizeButton();
      scheduleDeferredDomSync(210);
    } else {
      clearDeferredSync();
      runHeavyDomSync(activating);
    }
    syncBadge(w, h);
  }

  /* ---- Unified full-screen horizontal swipe coordination ---- */
  const SWIPE_EXCLUDE =
    'input, textarea, select, [data-input-scroll], [data-composer-input], [data-toolbar-scroll], [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="slider"], [role="listbox"], [role="tablist"], [data-ui-card], [data-ui-card-wrapper], [data-summary-island-action], [data-menu-material], [data-bottom-sheet], canvas, iframe, video, [data-sidebar-terminal], [data-dockkit-host="float"], [data-dockkit-divider], [data-dockkit-strip-tabs], [data-trigger-menu], [role="menu"], .wfu-quota-popover, [class*="_menu_otu94_"], [class*="_menu_l6n4n_"], [class*="_portal_gt49w_"], [class*="_portal_1o6ec_"], [class*="_portal_118aq_"]';

  function hasHorizontalScroller(target, stopAt, dx = 0) {
    let el = target instanceof Element ? target : null;
    while (el && el !== stopAt && el !== doc.body) {
      if (el.scrollWidth > el.clientWidth + 2) {
        const ox = win.getComputedStyle(el).overflowX;
        if (ox === "auto" || ox === "scroll") {
          // Allow swipes that push past an already-reached horizontal scroll edge.
          if (dx > 0 && el.scrollLeft <= 1) {
            el = el.parentElement;
            continue;
          }
          if (dx < 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 1) {
            el = el.parentElement;
            continue;
          }
          return true;
        }
      }
      el = el.parentElement;
    }
    return false;
  }

  function isSwipeBlockedByOverlayOrSelection() {
    for (const el of doc.querySelectorAll('[aria-modal="true"]:not([data-phone-drawer]), dialog[open], [role="menu"], [data-trigger-menu], [data-cx-ext-wide-fold-ux-mm-active], [data-cx-ext-wide-fold-ux-pm-clamped]')) {
      if (el.closest('[hidden], [inert], [aria-hidden="true"], [data-leaving="true"]')) continue;
      if (el.getClientRects().length && win.getComputedStyle(el).visibility !== "hidden") return true;
    }
    try {
      const sel = win.getSelection?.();
      if (sel && sel.isCollapsed === false) return true;
    } catch {
      /* ignore */
    }
    return false;
  }

  let suppressClickUntil = 0;
  doc.addEventListener(
    "click",
    (e) => {
      if (e.isTrusted && e.detail > 0 && win.performance.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    { capture: true, signal },
  );

  // On pointer-up the host clears its inline Y translation in the same
  // commit as dismissal. Continue from the visible position, including a
  // short pull below the threshold that springs back to the resting sheet.
  let sheetDrag = null;
  let sheetFrame = 0;
  let sheetAnimation = null;
  function clearSheetMotion() {
    if (sheetFrame) win.cancelAnimationFrame(sheetFrame);
    sheetFrame = 0;
    sheetDrag = null;
    sheetAnimation?.cancel();
    sheetAnimation = null;
  }
  function finishSheetDrag(e) {
    const drag = sheetDrag;
    if (!drag || e.pointerId !== drag.id) return;
    sheetDrag = null;
    const {sheet} = drag;
    if (!sheet.isConnected || reducedMotion.matches || !sheet.style.transform) return;
    const from = win.getComputedStyle(sheet).transform;
    if (!from || from === "none") return;
    sheetFrame = win.requestAnimationFrame(() => {
      sheetFrame = 0;
      if (!sheet.isConnected || signal.aborted || reducedMotion.matches) return;
      const leaving = Boolean(sheet.closest('[data-bottom-sheet-root][data-leaving="true"]'));
      const end = leaving ? "translateY(100%)" : "translateY(0px)";
      const anim = sheet.animate([{transform:from}, {transform:end}], {
        duration:leaving ? 116 : 90, easing:GLIDE_EASING, fill:leaving ? "forwards" : "backwards",
      });
      sheetAnimation = anim;
      anim.finished.then(() => { if (sheetAnimation === anim) sheetAnimation = null; }, () => {});
    });
  }
  doc.addEventListener("pointerup", finishSheetDrag, {capture:true, passive:true, signal});
  doc.addEventListener("pointercancel", finishSheetDrag, {capture:true, passive:true, signal});
  doc.addEventListener("touchend", syncPhoneMotion, {passive:true, signal});
  doc.addEventListener("touchcancel", syncPhoneMotion, {passive:true, signal});

  /* -------------------------- Close quota popover / overlay on outside tap */
  doc.addEventListener(
    "pointerdown",
    (e) => {
      suppressClickUntil = 0;
      const target = e.target instanceof Element ? e.target : null;
      if (currentState.active && settings.fastRendering && e.isPrimary && e.button === 0 &&
          !reducedMotion.matches && target?.closest('[class*="_handleZone_"]')) {
        const sheet = target.closest("[data-bottom-sheet]");
        if (sheet) {
          clearSheetMotion();
          sheetDrag = {id:e.pointerId, sheet};
        }
      }
      if (quotaPopoverOpen && target && !target.closest(".wfu-quota-popover, .wfu-rail-quota")) {
        closeQuotaPopover();
      }
      if (statsPopoverOpen && target && !target.closest(".wfu-stats-popover, .wfu-rail-stats-btn")) {
        closeStatsPopover();
      }
    },
    { capture: true, passive: true, signal },
  );

  doc.addEventListener(
    "click",
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (quotaPopoverOpen && target && !target.closest(".wfu-quota-popover, .wfu-rail-quota")) {
        closeQuotaPopover();
      }
      if (statsPopoverOpen && target && !target.closest(".wfu-stats-popover, .wfu-rail-stats-btn")) {
        closeStatsPopover();
      }
      if (
        !currentState.active ||
        !currentState.desktopShell ||
        currentState.effectiveSidebarMode !== "overlay" ||
        !currentState.sidebarOpen ||
        !target
      ) {
        return;
      }
      const sidebar = target.closest('[class*="_sidebarCol_"], [data-phone-drawer]');
      if (!sidebar) return;
      if (target.closest('button[aria-haspopup], input, textarea, [class*="_toggle_"]')) return;
      const navHit = target.closest(
        '[data-row-key^="session:"], [data-row-key^="recent:"], [class*="_panelRow_"], [class*="_newSession_"]',
      );
      if (!navHit) return;
      later(() => {
        if (
          currentState.active &&
          currentState.effectiveSidebarMode === "overlay" &&
          currentState.sidebarOpen
        ) {
          dismissOverlay("left");
        }
      }, 0);
    },
    { capture: false, passive: true, signal },
  );

  doc.addEventListener(
    "click",
    (e) => {
      if (!currentState.active) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('[data-cx-region="topbar"]')) {
        later(scheduleRailTasks, 0);
      }
      if (!target.closest("[data-composer-card] button")) return;
      syncOverlaySlotObserver();
      scheduleMenus(true);
      scheduleRailSync();
    },
    { capture: true, passive: true, signal },
  );

  /* ------------------------------ Unified full-screen swipe + symmetric WAAPI glide overlays */
  let fullSwipe = null;
  let phoneHandoff = 0;

  // During a native close the destination has changed, but the old panel
  // still owns the stage. The host rejects the next gesture at touchstart.
  // Recover only gestures that began in that gap, or over the added rail.
  function finishPhoneHandoff(s, dx) {
    if ((s.from === "left" && dx >= 0) || (s.from === "right" && dx <= 0)) return;
    const left = dx > 0;
    const deadline = win.performance.now() + 450;
    const complete = () => {
      phoneHandoff = 0;
      if (signal.aborted || !currentState.active || !settings.edgeSwipeDrawer ||
          !appEl?.hasAttribute("data-phone") || !appEl.hasAttribute("data-sidebar-collapsed") ||
          nativeRightOpen() || !s.target.isConnected || isSwipeBlockedByOverlayOrSelection()) return;
      const owner = centerEl.closest("[data-phone-stage]")?.dataset.phoneStageActive;
      if (owner) {
        if (owner === s.from && win.performance.now() < deadline) phoneHandoff = win.requestAnimationFrame(complete);
        return;
      }
      if (left) toggleNativeSidebar();
      else setNativeRightOpen(true);
    };
    suppressClickUntil = win.performance.now() + 260;
    phoneHandoff = win.requestAnimationFrame(complete);
  }

  function clearPhoneHandoff() {
    if (phoneHandoff) win.cancelAnimationFrame(phoneHandoff);
    phoneHandoff = 0;
  }

  function panelFor(side) {
    return appEl?.querySelector(side === "right" ? "[data-rightbar-col]" : '[class*="_sidebarCol_"], [data-phone-drawer]');
  }

  function overlayOpen(side) {
    return side === "right" ? nativeRightOpen() : !appEl.hasAttribute("data-sidebar-collapsed");
  }

  function visibleProgress(panel, sign, width) {
    const rect = panel.getBoundingClientRect();
    const bounds = appEl.getBoundingClientRect();
    return clamp((sign === 1 ? rect.right - bounds.left : bounds.right - rect.left) / width, 0, 1);
  }

  function recordMotion(d, x, now) {
    const samples = d.samples;
    const last = samples.at(-1);
    const dx = x - last.x;
    if (dx === 0) return;
    // Clamp each step, so a drag past either boundary can reverse immediately.
    d.p = clamp(d.p + (dx * d.sign) / d.width, 0, 1);
    if (samples.length > 1 && dx * (last.x - samples.at(-2).x) < 0) {
      samples.splice(0, samples.length - 1);
    }
    samples.push({x, t:now});
    while (samples.length > 1 && now - samples[0].t > VELOCITY_WINDOW_MS) samples.shift();
  }

  function releaseVelocity(d, now) {
    const first = d.samples[0], last = d.samples.at(-1);
    const dt = last.t - first.t;
    if (now - last.t > VELOCITY_WINDOW_MS || dt < 6) return 0;
    return (last.x - first.x) * d.sign / dt;
  }

  let openPendingTimer = 0;
  function clearOpenPendingTimer() {
    if (!openPendingTimer) return;
    win.clearTimeout(openPendingTimer);
    timers.delete(openPendingTimer);
    openPendingTimer = 0;
  }

  let dragTouchMoveActive = false;
  function onDragTouchMove(e) {
    const d = overlayDrag;
    if (!d) {
      unlockDragTouchMove();
      return;
    }
    if (e.touches.length > 1) return;
    const t = e.touches[0];
    if (t?.identifier !== d.id) return;
    if (d.locked && e.cancelable) {
      e.preventDefault();
    }
  }
  function lockDragTouchMove() {
    if (dragTouchMoveActive || signal.aborted) return;
    dragTouchMoveActive = true;
    win.addEventListener("touchmove", onDragTouchMove, { capture: true, passive: false, signal });
  }
  function unlockDragTouchMove() {
    if (!dragTouchMoveActive) return;
    dragTouchMoveActive = false;
    win.removeEventListener("touchmove", onDragTouchMove, true);
  }

  function settleOverlay(d, target, velocity = 0) {
    unlockDragTouchMove();
    stopGlide();
    const prefix = d.side === "right" ? "right" : "drawer";
    setMark(prefix + "-dragging", true);
    const glide = {side:d.side, target, split:d.split, phoneBody:d.phoneBody, expandStep:d.expandStep, openPending:Boolean(d.openPending), closeSent:false, from:d.p, timer:0};
    settling = glide;
    const finish = () => {
      if (settling !== glide) return;
      const closing = !d.expandStep && !target;
      let open = overlayOpen(d.side);
      // If a light swipe opened the drawer asynchronously and then snapped back to 0,
      // never flash the drawer open when closing or while React is still committing the open/close.
      if (closing) {
        if (open) {
          if (!glide.closeSent) {
            glide.closeSent = true;
            if (d.side === "right") {
              setNativeRightOpen(false);
              syncToolSizeButton(false);
            }
            else closeExpandedDesktopSidebar();
          }
          pendingRevertClose = { side: d.side, until: win.performance.now() + 500, closeSent: true };
          open = false;
        } else if (glide.openPending && !glide.closeSent) {
          pendingRevertClose = { side: d.side, until: win.performance.now() + 500, closeSent: false };
        }
        if (d.side === "right" && currentState.phoneShell) {
          const stage = centerEl?.closest("[data-phone-stage]");
          if (stage?.dataset.phoneStageActive === "right") {
            const targets = rightPanel()?.querySelectorAll("[data-sidebar-right-motion-target]") ?? [];
            for (const el of [stage, stage.querySelector('[class*="_phoneBackdrop_"]'), ...targets]) {
              for (const anim of el?.getAnimations?.() ?? []) {
                if (anim.constructor === win.Animation && anim.playState === "running") anim.finish();
              }
            }
          }
        }
        if (d.side === "left" && currentState.desktopShell && appEl?.hasAttribute("data-phone")) {
          const stage = centerEl?.closest("[data-phone-stage]");
          if (stage?.dataset.phoneStageActive === "left") {
            stage.removeAttribute("data-phone-stage-active");
          }
          const drawer = appEl.querySelector("[data-phone-drawer]");
          if (drawer && appEl.hasAttribute("data-sidebar-collapsed")) {
            drawer.removeAttribute("data-open");
            drawer.setAttribute("aria-hidden", "true");
          }
        }
      }
      if (d.side === "right") {
        if (d.expandStep || !open) rightExpanded = Boolean(open && target);
        setMark("right-expanded", rightExpanded);
        if (d.expandStep || !open) syncToolSizeButton(open);
      }
      setMark(d.side === "right" ? "rightbar-open" : "sidebar-open", open);
      setMark(prefix + "-settled", open);
      setMark(prefix + "-dragging", false);
      stopGlide();
    };
    const commit = () => {
      if (settling !== glide || glide.afterCollapse || signal.aborted) return;
      clearGlideTimer(glide);
      // A system cancel (or a light swipe aborted before React commits open) can land
      // before the host commits the open flag. Wait briefly, then guard via pendingRevertClose.
      if (glide.openPending && !overlayOpen(d.side)) {
        if (!d.expandStep && !target) {
          pendingRevertClose = { side: d.side, until: win.performance.now() + 500, closeSent: false };
          finish();
          return;
        }
        glide.openPending = false;
        glide.timer = later(commit, 16);
        return;
      }
      if (!d.expandStep && !target && overlayOpen(d.side)) {
        if (!glide.closeSent) {
          glide.closeSent = true;
          if (d.side === "right") {
            setNativeRightOpen(false);
            syncToolSizeButton(false);
          }
          else closeExpandedDesktopSidebar();
        }
        // Keep the last animation frame until React commits the collapsed flag.
        if (overlayOpen(d.side)) {
          glide.afterCollapse = finish;
          glide.timer = later(finish, 180);
          return;
        }
      }
      finish();
    };
    glide.commit = commit;
    const distance = Math.abs(d.p - target);
    if (reducedMotion.matches || distance * d.width < 1 || !d.panel.isConnected) {
      commit();
      return;
    }
    const base = target ? GLIDE_OPEN_MS : GLIDE_CLOSE_MS;
    const pixels = distance * d.width;
    // Scale smoothly by remaining distance so high-velocity releases glide instead of teleporting.
    const speed = Math.max(2.2, Math.abs(velocity));
    const duration = Math.round(clamp(pixels / speed + 16, 60, base));
    animateOverlay(d, d.p, target, {duration, easing:GLIDE_EASING, fill:"both"});
    // Browsers can cancel/pause animations on suspension, panel remount
    // or lost compositor state. Both paths are guarded by glide identity.
    glide.timer = later(commit, duration + 96);
    dragAnims[0].finished.then(commit, commit);
  }

  function dismissOverlay(side) {
    const panel = panelFor(side);
    if (!panel || !overlayOpen(side) || (settling?.side === side && !settling.expandStep && !settling.target)) return;
    const sign = side === "left" ? 1 : -1;
    const split = side === "left" && currentState.effectiveSidebarMode === "split";
    const width = split ? lastSplitW : side === "left" ? lastOverlayW :
      activeMarks.has("right-expanded") ? layoutWidth : lastRightOverlayW;
    overlayDrag = null;
    settleOverlay({side, sign, width, panel, split, p:visibleProgress(panel, sign, width)}, 0);
  }

  function finishOverlayDrag(d, isCancel, now) {
    if (!d.locked || !d.side) return;
    const v = isCancel ? 0 : releaseVelocity(d, now);
    const movedPx = Math.abs((d.samples.at(-1)?.x ?? d.x0) - d.x0);
    const threshold = d.expandStep ? Math.min(0.5, 88 / d.width) : DRAG_SNAP_THRESHOLD;
    const target = isCancel ? Number(d.startOpen)
      : (movedPx >= FLING_MIN_PX && Math.abs(v) >= FLING_VELOCITY) ? Number(v > 0)
      : Number(d.p >= (d.startOpen ? 1 - threshold : threshold));
    if (!isCancel) suppressClickUntil = win.performance.now() + 300;
    if (d.phoneBody && !target && d.mask.isConnected) {
      const releaseFrames = phoneBodyFrames(d.width, d.p);
      // Hold the dragged visual frame inline before cancelling WAAPI so the phone
      // stage never snaps back to 320px for a frame while React starts the close glide.
      if (!reducedMotion.matches) {
        if (d.panel) {
          d.panel.style.transform = releaseFrames[0].transform;
          d.panel.style.opacity = String(releaseFrames[0].opacity);
        }
        if (d.stage) d.stage.style.transform = releaseFrames[1].transform;
        d.mask.style.opacity = String(releaseFrames[2].opacity);
      }
      clearOverlayDragState();
      if (!appEl.hasAttribute("data-sidebar-collapsed") && d.stage.dataset.phoneStageActive === "left") {
        if (!reducedMotion.matches) {
          phoneRelease = {frames:releaseFrames,
            duration:Math.round(clamp(d.p * d.width / Math.max(2.2, Math.abs(v)) + 16, 56, GLIDE_CLOSE_MS))};
        }
        d.mask.click();
        syncPhoneMotion();
        // React commits the click & starts host WAAPI on the next frame; resync once more
        // so the close animation starts smoothly from releaseFrames with zero snap-back jump.
        win.requestAnimationFrame(() => {
          if (!signal.aborted) syncPhoneMotion();
        });
      }
      return;
    }
    settleOverlay(d, target, v);
  }

  // The phone shell also listens on document for pointer gestures. Once
  // a right panel drag is unambiguous, let the native handler yield.
  // Taps, vertical pans, selection, native left gestures and horizontal
  // scrollers never get cancelled.
  function canClaim(d, dx = 0) {
    const allowEdgeDx = d.side === "right" && d.startOpen && dx > 0 ? dx : 0;
    return d.target.isConnected && !isSwipeBlockedByOverlayOrSelection() &&
      (d.fromRightEdge || !hasHorizontalScroller(d.target, appEl, allowEdgeDx));
  }

  function expansionProgress(glide) {
    const sampled = dragAnims[0]?.effect.getComputedTiming().progress ?? 0;
    return glide.from + (glide.target - glide.from) * sampled;
  }

  function moveOverlay(d, t, time) {
    const last = d.samples.at(-1);
    if (d.locked && (time < last.t || t.clientX === last.x)) return;
    const dx = t.clientX - d.x0;
    const dy = t.clientY - d.y0;
    const firstMove = !d.locked;
    if (firstMove) {
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ay >= DRAG_V_SLOP && ay >= ax) {
        unlockDragTouchMove();
        overlayDrag = fullSwipe = null;
        return;
      }
      if (ax < DRAG_H_SLOP || ax < ay * 1.2) return;
      // Require a slightly clearer horizontal stroke before opening the rightbar from rest
      // so light brushes or tiny left jitters after closing the left sidebar never flash it.
      const openingClosedRight = (!d.side && dx < 0) ||
        (settling && !settling.target && !settling.expandStep && settling.side === "left" && dx < 0);
      if (openingClosedRight && (ax < RIGHT_OPEN_H_SLOP || ax < ay * 1.25)) return;
      // Finalize any pending collapse from a just-finished close so rapid back-and-forth
      // swipes never collide with stale pre-collapse attributes.
      if (settling?.afterCollapse && !overlayOpen(settling.side)) {
        settling.afterCollapse();
      }
      // A second swipe continuing across the chat while the last panel
      // is leaving belongs to the opposite side. Reversals still take over
      // the visible frame. Never leave the other panel's drag flag behind.
      const closing = settling && !settling.target && !settling.expandStep && settling.side;
      if (closing && !currentState.phoneShell && (closing === "left" ? dx < 0 : dx > 0) &&
          (closing === "left" ? currentState.overlayRightbar : currentState.effectiveSidebarMode !== "compact-rail")) {
        if (!canClaim(d, dx)) {
          unlockDragTouchMove();
          overlayDrag = null;
          return;
        }
        settling.commit();
        if (settling?.afterCollapse) settling.afterCollapse();
        d.side = null;
        d.startOpen = false;
      }
      // The preview is a stop per gesture. A new outward stroke can
      // dismiss it even if the preceding full-to-preview glide still runs.
      if (d.side === "right" && dx > 0 && settling?.expandStep && !settling.target && !currentState.nativeTools) {
        settling.commit();
      }
      // Re-synchronize if a previous close/open committed between touchstart and firstMove,
      // instead of dropping the gesture during rapid repeated swiping.
      if (d.side && !d.phoneBody && d.startOpen !== overlayOpen(d.side)) {
        if (!overlayOpen(d.side)) {
          d.side = null;
          d.startOpen = false;
        } else {
          d.startOpen = true;
        }
      }
      if ((d.phoneBody || (currentState.nativeTools && !rightExpanded && !settling?.expandStep && !d.nativeFallbackClose)) && dx > 0) {
        unlockDragTouchMove();
        overlayDrag = null;
        return;
      }
      if ((!d.side && dx > 0 && (currentState.phoneShell || currentState.effectiveSidebarMode === "compact-rail" ||
          appEl.hasAttribute("data-sidebar-collapsed") === false)) || !canClaim(d, dx)) {
        unlockDragTouchMove();
        overlayDrag = null;
        return;
      }
      if (!d.side) {
        const left = dx > 0;
        if (!left && !currentState.overlayRightbar) {
          unlockDragTouchMove();
          overlayDrag = null;
          return;
        }
        d.side = left ? "left" : "right";
        d.sign = left ? 1 : -1;
      }
      fullSwipe = null;
      d.split = d.side === "left" && currentState.effectiveSidebarMode === "split";
      d.width = d.split ? lastSplitW : d.side === "left" ? lastOverlayW : lastRightOverlayW;
      d.panel = d.phoneBody ? observedDrawerEl : panelFor(d.side);
      if (d.phoneBody && d.panel) d.width = Math.max(1, d.panel.offsetWidth);
      if (!d.panel || (!d.phoneBody && d.startOpen !== overlayOpen(d.side))) {
        unlockDragTouchMove();
        overlayDrag = null;
        return;
      }
      // A tap never interrupts a glide. A new horizontal drag takes over
      // at its visible position, including a CSS-animated button open.
      const glide = settling?.side === d.side ? settling : null;
      const advance = glide && !glide.expandStep && glide.target === 1 && dx < 0;
      const expanding = d.side === "right" && d.startOpen &&
        (glide ? glide.expandStep || advance : rightExpanded || dx < 0);
      if (d.phoneBody) {
        d.p = clamp(Number(win.getComputedStyle(d.mask).opacity), 0, 1);
      } else if (expanding) {
        // A fresh gesture is required to cross the preview stop. Its
        // progress is relative only to the space beyond that stop.
        d.expandStep = true;
        const preview = advance ? lastRightOverlayW * visibleProgress(d.panel, -1, lastRightOverlayW) : lastRightOverlayW;
        d.width = Math.max(1, layoutWidth - preview);
        d.startOpen = glide?.expandStep ? Boolean(glide.target) : rightExpanded;
        d.p = glide?.expandStep ? expansionProgress(glide) : Number(rightExpanded);
        setMark("right-expanded", true);
      } else {
        d.p = d.startOpen ? visibleProgress(d.panel, d.sign, d.width) : 0;
        if (glide) d.startOpen = Boolean(glide.target);
      }
      stopGlide();
      if (!overlayOpen(d.side)) {
        const opened = d.side === "right" ? setNativeRightOpen(true) : openCollapsedDesktopSidebar();
        if (!opened) {
          clearOverlayDragState();
          return;
        }
        d.openPending = !overlayOpen(d.side);
        if (d.openPending) {
          clearOpenPendingTimer();
          openPendingTimer = later(() => {
            openPendingTimer = 0;
            if (overlayDrag === d && d.openPending && !overlayOpen(d.side)) {
              clearOverlayDragState();
            }
          }, 350);
        }
      }
      d.locked = true;
      setMark(d.side === "right" ? "right-dragging" : "drawer-dragging", true);
      if (d.side === "right" && currentState.phoneShell) {
        const stage = centerEl?.closest("[data-phone-stage]");
        if (stage?.dataset.phoneStageActive === "right") {
          const targets = rightPanel()?.querySelectorAll("[data-sidebar-right-motion-target]") ?? [];
          for (const el of [stage, stage.querySelector('[class*="_phoneBackdrop_"]'), ...targets]) {
            for (const anim of el?.getAnimations?.() ?? []) {
              if (anim.constructor === win.Animation && anim.playState === "running") anim.cancel();
            }
          }
        }
      }
      animateOverlay(d, 0, 1, {duration:1000, easing:"linear", fill:"both"}, true);
      if (doc.activeElement?.matches('input, textarea, [contenteditable=""], [contenteditable="true"]')) {
        doc.activeElement.blur();
      }
    }
    const previousProgress = d.p;
    recordMotion(d, t.clientX, time);
    if (firstMove) scrubWaapiProgress(d.p);
    else if (previousProgress !== d.p) scheduleScrub();
  }

  // Pointer samples arrive before the browser's touchmove slop. Use that
  // first sample immediately. Some browsers then stop sending pointer
  // events. Ignore duplicates and reordered samples, not the touch stream.
  win.addEventListener("pointermove", e => {
    const d = overlayDrag;
    if (!d || e.pointerType !== "touch" || !e.isPrimary || e.defaultPrevented) return;
    moveOverlay(d, e, e.timeStamp);
    if (!d.locked || overlayDrag !== d) return;
    if (currentState.nativeTools && d.side === "right") e.stopPropagation();
    if (currentState.phoneShell && e.cancelable) e.preventDefault();
  }, {capture:true, passive:false, signal});

  const NATIVE_RIGHT_PROTECTED = 'a, button, [role="button"], label, [data-dockkit-strip-tabs]';

  function onDocTouchStart(e) {
      fullSwipe = null;
      clearPhoneHandoff();
      suppressClickUntil = 0;
      if (overlayDrag) {
        const previous = overlayDrag;
        overlayDrag = null;
        unlockDragTouchMove();
        finishOverlayDrag(previous, true);
      }
      if (!currentState.active || !settings.edgeSwipeDrawer || e.touches.length !== 1 || vv?.scale > 1.01) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target || !appEl?.contains(target)) return;
      const t = e.touches[0];
      if (settling?.afterCollapse && !overlayOpen(settling.side)) settling.afterCollapse();
      const phone = currentState.phoneShell;
      const drawerOpen = phone
        ? isPhoneDrawerOpen()
        : (settling?.side === "left" && !settling.afterCollapse) ||
          (!appEl.hasAttribute("data-sidebar-collapsed") && !(settling?.side === "left" && settling.afterCollapse));
      // Two quick swipes can arrive before the observer's first frame.
      const rightOpen =
        (settling?.side === "right" && !settling.afterCollapse) ||
        (activeMarks.has("rightbar-open") && !(settling?.side === "right" && settling.afterCollapse));
      const rightColEl = rightOpen ? panelFor("right") : null;
      const rightRect = rightColEl?.getBoundingClientRect();
      const fromRightEdge = Boolean(
        rightOpen && rightRect && rightRect.width > 0 &&
        t.clientX >= rightRect.left - 8 && t.clientX <= rightRect.left + 28
      );
      // Taps and vertical scroll never need geometry or overflow inspection.
      // Allow left-edge escape on an open rightbar even over terminals, iframes or tab strips.
      if (!fromRightEdge && target.closest(SWIPE_EXCLUDE)) return;
      const leftOverlay = !phone && currentState.effectiveSidebarMode === "overlay";
      const start = {target, id:t.identifier, x0:t.clientX, y0:t.clientY, fromRightEdge};
      if (phone) {
        const owner = centerEl.closest("[data-phone-stage]")?.dataset.phoneStageActive;
        const closing = owner === "left" ? observedDrawerEl?.inert && appEl.hasAttribute("data-sidebar-collapsed")
          : owner === "right" && currentState.nativeTools && !nativeRightOpen();
        if (closing || (!owner && !rightOpen && target.closest(".wfu-duo-rail"))) {
          fullSwipe = {...start, phone:true, from:owner, t0:e.timeStamp, maxAbsDy:0};
          return;
        }
        if (drawerOpen && owner === "left" && !observedDrawerEl?.inert &&
            target.closest("[data-phone-sidebar-content]") && !target.closest("[data-phone-sidebar-view]")) {
          const stage = centerEl.closest("[data-phone-stage]");
          const mask = stage?.querySelector('button[class*="_phoneBackdrop_"]');
          if (mask) {
            overlayDrag = {...start, phoneBody:true, side:"left", sign:1, stage, mask,
              startOpen:true, locked:false, samples:[{x:t.clientX, t:e.timeStamp}]};
            lockDragTouchMove();
          }
          return;
        }
        if (drawerOpen) return;
        // Universal non-blocking left-open safety net on phoneShell:
        // CodexHost's native phone drawer rejects non-edge starts (x > 28px) on buttons, links,
        // labels, tool/thinking rows, or overflow-x containers (even when scrollLeft === 0!).
        // Track right-swipes passively; if native drawer claims the stage we stand down instantly,
        // otherwise open the sidebar smoothly once horizontal right travel is unambiguous.
        if (!owner && !rightOpen) {
          fullSwipe = {...start, phone:true, phoneLeftFallback:true, from:null, t0:e.timeStamp, maxAbsDy:0};
        }
        if (currentState.nativeTools && !rightOpen) {
          // CodexHost's native phone rightbar rejects non-edge starts on buttons/links/labels.
          // Let wide-fold-ux open cleanly in those cases instead of dropping the swipe.
          const nearRightEdge = layoutWidth - t.clientX <= 28;
          if (nearRightEdge || !target.closest(NATIVE_RIGHT_PROTECTED)) return;
        }
      }
      if (phone && !currentState.nativeTools && target.closest('[class*="_phoneBackdrop_"]')) return;
      if (currentState.rightbarFullscreen ||
          (!currentState.overlayRightbar && target.closest("[data-rightbar-col]"))) {
        // Still allow swiping right from inside a docked or host-fullscreen rightbar to close it.
        if (rightOpen && target.closest("[data-rightbar-col]")) {
          fullSwipe = {...start, closeDockedRight:true, t0:e.timeStamp, maxAbsDy:0};
        }
        return;
      }

      const split = !phone && currentState.effectiveSidebarMode === "split";
      const withinLeft = target.closest('[class*="_sidebarCol_"], [data-phone-drawer]');
      const leftActive = drawerOpen && (leftOverlay || split && withinLeft);
      const rightActive = rightOpen && currentState.overlayRightbar;
      if (rightActive || leftActive || leftOverlay || split ||
          (currentState.overlayRightbar && !withinLeft && !(phone && drawerOpen))) {
        const side = rightActive ? "right" : leftActive ? "left" : null;
        const nativeFallbackClose = Boolean(
          phone && currentState.nativeTools && rightActive && !rightExpanded &&
          (fromRightEdge || target.closest('a, [data-dockkit-strip-tabs]'))
        );
        overlayDrag = {
          ...start, side, sign:side === "right" ? -1 : 1,
          startOpen:Boolean(side), locked:false, nativeFallbackClose,
          samples:[{x:t.clientX, t:e.timeStamp}],
        };
        lockDragTouchMove();
      }
      // Never replay a completed phone gesture with a second click.
      if (!phone && !leftOverlay && !split && !rightActive) {
        fullSwipe = {
          ...start, drawerOpen, t0:e.timeStamp, maxAbsDy:0,
        };
      }
  }

  // CodexHost 0.68.x sets data-phone on touch devices below 1024px (xc=1024)
  // and attaches document-level capture touchstart listeners that read
  // scrollWidth/clientWidth on every vertical swipe and fight our unfolded
  // desktopShell drawer/rightbar gestures. On >= 640px unfolded screens,
  // intercept touchstart at window capture before document capture while
  // delegating directly to our own handler (native scrolling & taps stay untouched).
  win.addEventListener(
    "touchstart",
    (e) => {
      if (currentState.active && currentState.desktopShell && appEl?.hasAttribute("data-phone") &&
          e.target instanceof Element && appEl.contains(e.target)) {
        onDocTouchStart(e);
        e.stopPropagation();
        return;
      }
      onDocTouchStart(e);
    },
    { capture: true, passive: true, signal },
  );

  // In CodexHost 0.68.x split-sidebar mode over a data-phone DOM, Escape inside
  // the sidebar search box bubbles to Sb()'s document keydown handler and closes
  // the persistent split column. The search input's own onKeyDown ignores
  // defaultPrevented (so search still clears & closes), while Sb() respects it.
  win.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && !e.isComposing && !e.defaultPrevented &&
          currentState.active && currentState.desktopShell &&
          currentState.effectiveSidebarMode === "split" &&
          appEl?.hasAttribute("data-phone") &&
          e.target instanceof Element &&
          e.target.closest("[data-phone-drawer] input")) {
        e.preventDefault();
        if (e.target instanceof HTMLElement) e.target.blur();
      }
    },
    { capture: true, signal },
  );

  win.addEventListener(
    "touchmove",
    (e) => {
      if (overlayDrag) {
        if (e.touches.length > 1) {
          const d = overlayDrag;
          overlayDrag = null;
          unlockDragTouchMove();
          finishOverlayDrag(d, true);
          return;
        }
        const t = e.touches[0];
        if (t?.identifier !== overlayDrag.id) return;
        moveOverlay(overlayDrag, t, e.timeStamp);
        if (currentState.nativeTools && overlayDrag?.locked && overlayDrag.side === "right") {
          // A native rightbar cannot tell full from preview. Let its
          // unclaimed touchend clean up normally without collapsing twice.
          e.stopPropagation();
        }
        return;
      }

      if (!fullSwipe) return;
      if (e.touches.length > 1) {
        fullSwipe = null;
        return;
      }
      const t = e.touches[0];
      if (t?.identifier !== fullSwipe.id) return;
      fullSwipe.maxAbsDy = Math.max(fullSwipe.maxAbsDy, Math.abs(t.clientY - fullSwipe.y0));
      if (fullSwipe.phoneLeftFallback) {
        const stageOwner = centerEl.closest("[data-phone-stage]")?.dataset.phoneStageActive;
        if (stageOwner || !appEl.hasAttribute("data-sidebar-collapsed") || nativeRightOpen()) {
          // Native phone gesture already claimed the swipe — stand down with zero interference!
          fullSwipe = null;
          return;
        }
        const dx = t.clientX - fullSwipe.x0;
        // Left-swipe belongs to rightbar; cancel left fallback immediately.
        if (dx < -DRAG_H_SLOP) {
          fullSwipe = null;
          return;
        }
        // Trigger sidebar open responsively mid-swipe once native clearly ignored this target
        // (e.g. tool call button, thinking row, link, label, code block at scrollLeft=0).
        if (dx >= 42 && dx >= Math.max(fullSwipe.maxAbsDy * 1.35, 42) &&
            fullSwipe.target.isConnected && !isSwipeBlockedByOverlayOrSelection() &&
            !hasHorizontalScroller(fullSwipe.target, appEl, dx)) {
          fullSwipe = null;
          suppressClickUntil = win.performance.now() + 300;
          toggleNativeSidebar();
          return;
        }
      }
      if (fullSwipe.phone && fullSwipe.from && !fullSwipe.resumed) {
        const dx = (t.clientX - fullSwipe.x0) * (fullSwipe.from === "left" ? -1 : 1);
        if (dx > Math.max(fullSwipe.maxAbsDy * 1.25, DRAG_H_SLOP)) {
          fullSwipe.resumed = true;
          // Finish a verified closing stage, letting the native onfinish
          // release its owner. Never cancel a host animation or touch its
          // ordinary open, vertical pan, or same-side reversal.
          const stage = centerEl.closest("[data-phone-stage]");
          if (stage?.dataset.phoneStageActive === fullSwipe.from &&
              appEl.hasAttribute("data-sidebar-collapsed") && !nativeRightOpen()) {
            const panel = fullSwipe.from === "left" ? [observedDrawerEl] :
              rightPanel()?.querySelectorAll("[data-sidebar-right-motion-target]") ?? [];
            for (const layer of [stage,stage.querySelector('[class*="_phoneBackdrop_"]'),...panel]) {
              for (const anim of layer?.getAnimations?.() ?? []) {
                if (anim.constructor === win.Animation && anim.playState === "running" &&
                    anim.effect?.getTiming().iterations === 1 &&
                    anim.effect.getKeyframes().some(frame => frame.transform || frame.opacity != null)) anim.finish();
              }
            }
          }
        }
      }
      if (fullSwipe.maxAbsDy >= DRAG_V_SLOP && fullSwipe.maxAbsDy >= Math.abs(t.clientX - fullSwipe.x0)) {
        fullSwipe = null;
        return;
      }
    },
    { capture:true, passive:true, signal },
  );

  win.addEventListener(
    "touchend",
    (e) => {
      if (overlayDrag) {
        const d = overlayDrag;
        const t = [...e.changedTouches].find((x) => x.identifier === d.id);
        if (!t && e.touches.length) return;
        overlayDrag = null;
        unlockDragTouchMove();
        if (!t) return finishOverlayDrag(d, true);
        if (d.locked) recordMotion(d, t.clientX, e.timeStamp);
        finishOverlayDrag(d, false, e.timeStamp);
        return;
      }

      if (!fullSwipe) return;
      const s = fullSwipe;
      fullSwipe = null;
      const t = [...e.changedTouches].find((x) => x.identifier === s.id);
      if (!t) return;
      const dx = t.clientX - s.x0;
      const dy = t.clientY - s.y0;
      const dt = e.timeStamp - s.t0;
      const minTriggerPx = s.phoneLeftFallback ? 32 : SWIPE_TRIGGER_PX;
      if (Math.abs(dx) < minTriggerPx || (dt > 750 && Math.abs(dx) < layoutWidth * 0.4)) return;
      if (Math.abs(dx) < Math.max(Math.abs(dy), s.maxAbsDy * 0.85) * 1.25) return;
      const allowEdgeDx = (s.closeDockedRight || s.phoneLeftFallback) && dx > 0 ? dx : 0;
      if (!s.target.isConnected || isSwipeBlockedByOverlayOrSelection() || (!s.fromRightEdge && hasHorizontalScroller(s.target, appEl, allowEdgeDx))) return;

      if (s.closeDockedRight) {
        if (dx > 0 && nativeRightOpen()) setNativeRightOpen(false);
        else return;
      } else if (s.phoneLeftFallback) {
        if (dx > 0 && appEl.hasAttribute("data-sidebar-collapsed") && !nativeRightOpen() &&
            !centerEl.closest("[data-phone-stage]")?.dataset.phoneStageActive) {
          toggleNativeSidebar();
        } else return;
      } else if (s.phone) return finishPhoneHandoff(s, dx);
      else if (dx < 0 && s.drawerOpen) closeExpandedDesktopSidebar();
      else if (dx > 0 && !s.drawerOpen && !nativeRightOpen()) openCollapsedDesktopSidebar();
      else return;
      suppressClickUntil = win.performance.now() + 300;
    },
    { capture:true, passive:true, signal },
  );

  function cancelGesture(immediate = false) {
    clearPhoneHandoff();
    unlockDragTouchMove();
    fullSwipe = null;
    const d = overlayDrag;
    overlayDrag = null;
    if (d) finishOverlayDrag(d, true);
    if (immediate) {
      settling?.commit();
      suppressClickUntil = 0;
    }
  }
  const suspendGesture = () => {
    clearSheetMotion();
    cancelGesture(true);
  };
  win.addEventListener("touchcancel", () => cancelGesture(), {capture:true, passive:true, signal});
  win.addEventListener("blur", suspendGesture, {signal});
  win.addEventListener("pagehide", suspendGesture, {signal});
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) suspendGesture();
  }, {signal});

  doc.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      if (quotaPopoverOpen) {
        closeQuotaPopover();
        return;
      }
      if (statsPopoverOpen) {
        closeStatsPopover();
        return;
      }
      if (
        currentState.active &&
        (currentState.desktopShell || currentState.rightbarOpen) &&
        !doc.querySelector('[role="dialog"][aria-modal="true"], [role="menu"], [role="listbox"], [data-trigger-menu], [data-menu-material], [data-bottom-sheet]')
      ) {
        if (currentState.overlayRightbar && currentState.rightbarOpen && !currentState.nativeTools) {
          dismissOverlay("right");
        } else if (currentState.desktopShell && currentState.effectiveSidebarMode === "overlay" && currentState.sidebarOpen) {
          dismissOverlay("left");
        }
      }
    },
    { capture: true, signal },
  );

  /* Coalesce keyboard/viewport and portal changes to one placement per frame. */
  const passiveOpts = { passive: true, signal };
  let lastKnownWidth = win.innerWidth;
  let viewportRaf = 0;
  let menuRaf = 0;
  let discoverTriggerMenu = false;
  function scheduleMenus(checkTrigger = false) {
    if (checkTrigger === true) discoverTriggerMenu = true;
    if (menuRaf || signal.aborted || !currentState.active) return;
    menuRaf = win.requestAnimationFrame(() => {
      menuRaf = 0;
      if (signal.aborted || !currentState.active) return;
      positionModelMenu();
      positionPortalMenu();
      if (trackedTriggerMenu || discoverTriggerMenu) positionTriggerMenu();
      discoverTriggerMenu = false;
    });
  }

  function scheduleVisibleMenus() {
    if (trackedModelMenu || trackedTriggerMenu || trackedPortalMenu) scheduleMenus();
  }

  function scheduleViewportSync() {
    if (viewportRaf || signal.aborted) return;
    viewportRaf = win.requestAnimationFrame(() => {
      viewportRaf = 0;
      if (signal.aborted || !currentState.active) return;
      syncVisualViewport();
      if (settings.showPostureBadge) syncBadge(win.innerWidth, vv?.height ?? win.innerHeight);
    });
  }

  const onViewportResize = () => {
    const w = win.innerWidth;
    if (w !== lastKnownWidth) {
      clearPhoneHandoff();
      fullSwipe = null;
      if (overlayDrag || settling) clearOverlayDragState();
      lastKnownWidth = w;
      scheduleUpdate();
      return;
    }
    // Shrinking and restoring an existing viewport changes neither posture
    // nor the rail. Coalesce window.resize + visualViewport.resize to 1 rAF
    // so Android IME slide animation never runs double layout/style passes per frame.
    const base = baselineHeights.get(getWidthBucket(w)) || 0;
    const height = win.innerHeight;
    if (!modalImeActive && (!currentState.active || height > base + BROWSER_CHROME_PX)) {
      scheduleUpdate();
    } else {
      scheduleViewportSync();
    }
    scheduleVisibleMenus();
  };

  win.addEventListener("resize", onViewportResize, passiveOpts);
  win.addEventListener("orientationchange", () => {
    later(scheduleUpdate, 140);
    later(scheduleUpdate, 380);
  }, passiveOpts);
  win.screen?.orientation?.addEventListener?.("change", () => {
    later(scheduleUpdate, 140);
  }, passiveOpts);
  vv?.addEventListener("resize", onViewportResize, passiveOpts);
  vv?.addEventListener("scroll", () => {
    if (currentState.active && !signal.aborted) {
      scheduleViewportSync();
    }
    scheduleVisibleMenus();
  }, passiveOpts);
  coarseMq.addEventListener("change", scheduleUpdate, passiveOpts);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) clearSheetMotion();
    if (settling && reducedMotion.matches) {
      for (const anim of dragAnims) anim.finish();
    }
  }, passiveOpts);

  activeSession = api.session?.getActive?.();
  const unsubscribeSession = api.session?.onChange?.(session => {
    if (signal.aborted) return;
    activeSession = session === undefined ? api.session?.getActive?.() : session;
    if (activeSession && !activeSession.isBlank && activeSession.id) {
      if (unreadDoneIds.has(activeSession.id)) {
        unreadDoneIds.delete(activeSession.id);
        acknowledgedDoneIds.add(activeSession.id);
      }
    }
    if (currentState.active) scheduleUpdate();
  });

  const unsubscribeThreads = api.threads?.watchTree?.(snapshot => {
    if (signal.aborted) return;
    threadTreeSnapshot = snapshot && typeof snapshot === "object" ? snapshot : null;
    if (currentState.active) scheduleRailTasks();
  });

  quotaIntervalId = win.setInterval(() => {
    if (!signal.aborted && settingsReady && currentState.active && currentState.duoRailActive && settings.embedQuotaOrb && !doc.hidden) {
      void fetchLiveQuotas(false);
    }
  }, QUOTA_REFRESH_INTERVAL_MS);

  tabExpireIntervalId = win.setInterval(() => {
    if (!signal.aborted && currentState.active && currentState.duoRailActive && settings.railTasks && !doc.hidden) {
      scheduleRailTasks();
    }
  }, 10_000);

  win.addEventListener("storage", (e) => {
    if (!signal.aborted && currentState.active && e.key &&
        (e.key.startsWith("codexhost.web.session-tabs.") || e.key === "codexhost.web.preferences.v1:ui-workspace")) {
      scheduleRailTasks();
    }
  }, passiveOpts);

  const bodyPortalObserver = new MutationObserver(records => {
    if (!currentState.active || signal.aborted) return;
    if (trackedPortalMenu || trackedModelMenu || records.some(r => [...r.addedNodes].some(node =>
        node.nodeType === 1 && node.matches('[class*="_menu_"], [class*="_portal_gt49w_"], [class*="_portal_1o6ec_"], [class*="_portal_118aq_"]')))) scheduleMenus();
  });
  bodyPortalObserver.observe(doc.body, { childList: true });

  const bootTarget = doc.getElementById("root") ?? doc.body;
  const bootObserver = new MutationObserver(() => {
    if (!observedApp?.isConnected || (currentState.active &&
        (!centerEl?.isConnected || !centerMount?.container.isConnected || !appMount?.container.isConnected))) scheduleUpdate();
  });
  if (!doc.querySelector('[data-cx-region="app"]')) {
    bootObserver.observe(bootTarget, { childList: true, subtree: true });
  }

  /* --------------------------------------------------------- Settings sync */
  function applySettings(values) {
    if (!values || typeof values !== "object") return;
    if (["auto", "all-touch", "always"].includes(values.activationMode)) {
      settings.activationMode = values.activationMode;
    }
    if (typeof values.mistGlassTheme === "boolean") {
      settings.mistGlassTheme = values.mistGlassTheme;
    }
    if (DSH_ACCENT_IDS.includes(values.themeAccent)) {
      settings.themeAccent = values.themeAccent;
    }
    if (["duo-auto", "always", "off"].includes(values.duoRailMode)) {
      settings.duoRailMode = values.duoRailMode;
    }
    if (["right", "left"].includes(values.duoRailSide)) {
      settings.duoRailSide = values.duoRailSide;
    }
    if (typeof values.embedQuotaOrb === "boolean") settings.embedQuotaOrb = values.embedQuotaOrb;
    if (typeof values.railTasks === "boolean") settings.railTasks = values.railTasks;
    if (typeof values.redesignSidebar === "boolean") settings.redesignSidebar = values.redesignSidebar;
    if (typeof values.dshTypography === "boolean") settings.dshTypography = values.dshTypography;
    if (typeof values.railComposerActions === "boolean") settings.railComposerActions = values.railComposerActions;
    if (SIDEBAR_MODES.includes(values.sidebarMode)) {
      settings.sidebarMode = values.sidebarMode;
      sessionModeOverride = null;
    }
    if (typeof values.splitSidebarWidth === "number" && Number.isFinite(values.splitSidebarWidth)) {
      settings.splitSidebarWidth = clamp(Math.round(values.splitSidebarWidth), 220, 340);
    }
    if (typeof values.respectFoldCrease === "boolean") settings.respectFoldCrease = values.respectFoldCrease;
    if (["compact", "balanced", "comfortable"].includes(values.compactDensity)) {
      settings.compactDensity = values.compactDensity;
    }
    if (typeof values.hideBottomDock === "boolean") settings.hideBottomDock = values.hideBottomDock;
    if (typeof values.fastRendering === "boolean") settings.fastRendering = values.fastRendering;
    if (typeof values.edgeToEdge === "boolean") settings.edgeToEdge = values.edgeToEdge;
    if (typeof values.wideContentMeasure === "boolean") settings.wideContentMeasure = values.wideContentMeasure;
    if (typeof values.keyboardSlim === "boolean") settings.keyboardSlim = values.keyboardSlim;
    if (typeof values.edgeSwipeDrawer === "boolean") {
      settings.edgeSwipeDrawer = values.edgeSwipeDrawer;
      if (!settings.edgeSwipeDrawer) cancelGesture(true);
    }
    if (typeof values.showPostureBadge === "boolean") settings.showPostureBadge = values.showPostureBadge;
    scheduleUpdate();
  }

  let settingsChanged = false;
  api.storage?.onChange?.(values => {
    settingsReady = settingsChanged = true;
    applySettings(values);
  });
  void Promise.resolve(api.storage?.get?.()).then(values => {
    if (!signal.aborted && !settingsChanged && values) applySettings(values);
  }).catch(() => { /* Keep defaults if the host is offline or being unloaded. */ })
    .finally(() => {
      settingsReady = true;
      scheduleUpdate();
    });

  update();

  return () => {
    unsubscribeSession?.();
    unsubscribeThreads?.();
    if (rafId) win.cancelAnimationFrame(rafId);
    if (menuRaf) win.cancelAnimationFrame(menuRaf);
    if (viewportRaf) win.cancelAnimationFrame(viewportRaf);
    if (railRaf) win.cancelAnimationFrame(railRaf);
    if (railTasksRaf) win.cancelAnimationFrame(railTasksRaf);
    if (focusOutRaf) win.cancelAnimationFrame(focusOutRaf);
    if (quotaIntervalId) win.clearInterval(quotaIntervalId);
    if (tabExpireIntervalId) win.clearInterval(tabExpireIntervalId);
    for (const id of timers) win.clearTimeout(id);
    timers.clear();
    appObserver.disconnect();
    bodyPortalObserver.disconnect();
    bootObserver.disconnect();
    deactivateLayout();
    bodyMount?.dispose();
  };
}
