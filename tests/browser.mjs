import {chromium} from "playwright";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

export const root = process.env.WFU_DIR || fileURLToPath(new URL("../", import.meta.url));
const host = process.env.CODEXHOST_WEB || "/Applications/codexhost.app/Contents/Resources/app/web";
export const launch = () => chromium.launch({channel: process.env.WFU_BROWSER || "chrome", headless: true});
export const frame = (page, n = 2) => page.evaluate(async n => {
  while(n-- > 0) await new Promise(resolve => requestAnimationFrame(resolve));
}, n);

// Headless Chrome on macOS can size the native window to the emulated page
// height including its own chrome. The bottom of the page then receives touch
// events but cannot start a compositor scroll. Leave the emulated size alone.
export async function fitTouchWindow(page) {
  const client=await page.context().newCDPSession(page);
  const {width,height}=page.viewportSize();
  try {
    const {windowId,bounds}=await client.send("Browser.getWindowForTarget");
    if (bounds.height < height+140 || bounds.width < width+20) {
      await client.send("Browser.setWindowBounds",{windowId,bounds:{
        width:Math.max(bounds.width,width+20),height:Math.max(bounds.height,height+160),
      }});
      await frame(page,4);
    }
  } finally { await client.detach(); }
}

export async function setup(browser, {width = 790, height = 560, touch = true, settings = {}, reduced = false, accounts = 2, dark = false, native = false} = {}) {
  if (!fs.existsSync(path.join(host, "index.html"))) throw new Error("Set CODEXHOST_WEB to CodexHost's app/web directory");
  const page = await browser.newPage({
    viewport: {width, height}, isMobile: touch, hasTouch: touch, locale: "zh-CN",
    reducedMotion: reduced ? "reduce" : "no-preference", colorScheme: dark ? "dark" : "light",
    serviceWorkers: "block",
  });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"),"utf8"));
  const extension = {manifest, id:manifest.id, activationId:crypto.randomUUID(), digest:"a".repeat(64),
    settingsRevision:0, installedAt:new Date().toISOString(), source:{type:"localDir"}};
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  // Offline shell. No real accounts, storage, sessions, sockets or calls to the host.
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", r => {
    const u = new URL(r.request().url());
    if (u.origin !== "https://wfu.test") return r.abort();
    if (u.pathname === "/plugin.mjs") return r.fulfill({path: path.join(root,"web/index.mjs"), contentType:"text/javascript"});
    if (native && u.pathname.startsWith("/api/extensions/assets/")) {
      const asset = u.pathname.split("/").slice(-2).join("/");
      if (![manifest.web.entry, manifest.web.style, manifest.icon].includes(asset)) return r.abort();
      return r.fulfill({path:path.join(root,asset)});
    }
    if (!u.pathname.startsWith("/api/")) {
      const file = path.join(host, u.pathname === "/" ? "index.html" : u.pathname);
      if (file.startsWith(host + "/") && fs.existsSync(file) && fs.statSync(file).isFile()) return r.fulfill({path:file});
      return r.fulfill({status:404, body:""});
    }
    const {method,params} = r.request().postDataJSON() || {};
    let result = {};
    if (method === "codexhost/extensions/snapshot") result = {revision:1, extensions:native?[extension]:[]};
    if (method === "codexhost/extensions/settings/get") result = {settingsRevision:0, values:settings};
    if (method === "codexhost/account/list") result.accounts = Array.from({length: accounts},(_,i) => ({accountId:String(i+1),planType:"pro"}));
    if (method === "codexhost/account/usage/inspect") result.usage = {planFiveHourUsedPercent: +params.accountId * 19, planSevenDayUsedPercent: 34};
    return r.fulfill({json:{result}});
  });
  await page.goto("https://wfu.test/");
  await page.waitForSelector('[data-layout-center-col]', {timeout:5000});
  if (native) {
    await page.waitForSelector('[data-cx-web-ext-mount="wide-fold-ux"] .wfu-duo-rail', {timeout:5000});
    await frame(page,4);
    return page;
  }
  await page.addStyleTag({path:path.join(root,"web/style.css")});
  await page.evaluate(async settings => {
    const {activate} = await import("/plugin.mjs");
    const ctrl = new AbortController();
    const marks = new Map();
    window.openedThreads = [];
    const cleanup = activate({
      signal:ctrl.signal,
      storage: {get:async () => settings, onChange:fn => window.configure = fn},
      session: {
        getActive:() => window.activeSession,
        onChange(fn) {
          window.sessionChanged = value => {
            if (value !== undefined) window.activeSession = value;
            fn(value);
          };
          return () => {window.sessionChanged = null};
        },
      },
      threads: {
        watchTree(fn) {
          window.threadTreeChanged = snapshot => fn(snapshot);
          return () => {window.threadTreeChanged = null};
        },
      },
      navigate: {
        async openThread(id) {
          window.openedThreads.push(id);
        },
      },
      harnesses: {
        describe(id) {
          return {name: id === "codex" ? "Codex" : id, icon: "/harness-icons/" + encodeURIComponent(id)};
        },
      },
      dom: {
        mount(parent,position) {
          const container = document.createElement("div");
          if (position === "prepend") parent.prepend(container);
          else parent.append(container);
          return {container, dispose:() => container.remove()};
        },
        mark(el,key) {
          const attr = "data-cx-ext-wide-fold-ux-" + key;
          if (!marks.has(el)) marks.set(el,new Set());
          marks.get(el).add(attr);
          el.setAttribute(attr,"");
        },
        unmark(el,key) { ctrl.signal.throwIfAborted(); el.removeAttribute("data-cx-ext-wide-fold-ux-" + key); }
      }
    });
    window.dispose = () => {
      ctrl.abort();
      cleanup();
      for (const [el,keys] of marks) for (const key of keys) el.removeAttribute(key);
    };
    window.q = s => document.querySelector(s);
    window.app = q('[data-cx-region="app"]');
    window.marked = (k,el=document.documentElement) => el.hasAttribute("data-cx-ext-wide-fold-ux-"+k);
    window.fire = (type,x,y=210,selector="[data-layout-center-col]",id=1) => {
      const target=q(selector);
      const t=new Touch({identifier:id,target,clientX:x,clientY:y});
      const touches=type==="touchend"||type==="touchcancel"?[]:[t];
      target.dispatchEvent(new TouchEvent(type,{bubbles:true,changedTouches:[t],touches}));
    };
  },settings);
  await frame(page,4);
  return page;
}
