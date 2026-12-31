import {launch,setup,frame} from "./browser.mjs";
import assert from "node:assert/strict";
const b=await launch();
try {
  const p=await setup(b,{native:true, settings:{duoRailSide:"right",embedQuotaOrb:false}});
  await p.waitForSelector("html[data-cx-ext-wide-fold-ux-duo-rail-right]",{timeout:4000});
  assert.equal(await p.locator("[data-cx-web-ext-mount='wide-fold-ux']").count(),3);
  assert.equal(await p.locator(".wfu-duo-rail").evaluate(el=>el.getBoundingClientRect().right),790);
  assert.equal(await p.locator(".wfu-quota-btn").count(),0);
  assert.equal(await p.locator('[data-primary-mode]').evaluate(el=>el.offsetHeight),44);
  assert.equal(await p.locator('[data-rail-action="sidebar"]').evaluate(el=>el.offsetHeight),44);
  await p.locator('[data-rail-action="sidebar"]').tap();
  await p.waitForSelector("html[data-cx-ext-wide-fold-ux-sidebar-open]",{timeout:3000});
  await frame(p,2);
  assert.equal(await p.locator('[class*="_sidebarCol_"], [data-phone-drawer]').evaluate(el=>el.offsetWidth),320);
  const sideBtn = p.locator('[data-cx-region="sidebar"] :is([data-history-navigation] button, button[class*="_toggle_wn0gi_"], button[class*="_toggle_1t1e0_"])').first();
  await sideBtn.waitFor({state:"visible",timeout:3000});
  assert.equal(await sideBtn.evaluate(el=>el.offsetHeight),40);
  await p.touchscreen.tap(610,330);
  await p.waitForFunction(()=>document.querySelector('[data-cx-region="app"]').hasAttribute("data-sidebar-collapsed") &&
    !document.documentElement.hasAttribute("data-cx-ext-wide-fold-ux-drawer-dragging"),null,{timeout:3500});
  assert.deepEqual(p.errors,[]);
  console.log("✓ CodexHost native extension loader, settings, rail, drawer and dismissal");
}finally{await b.close()}
