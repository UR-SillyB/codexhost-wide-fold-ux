import {launch, setup, frame} from "./browser.mjs";
import {mountTranscript} from "./transcript.mjs";
import assert from "node:assert/strict";

const b = await launch();
try {
  // 1. Settings IME stability (both visual-only viewport shrink and resizes-content shrink)
  for (const [width, height] of [[790, 600], [390, 620]]) {
    const p = await setup(b, {width, height});
    await p.evaluate(() => {
      const overlay = document.createElement("div");
      overlay.id = "test-settings-overlay";
      overlay.className = "_overlay_test_1";
      overlay.style.cssText = "position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;";
      overlay.innerHTML = `
        <div class="_mask_test_1" style="position:absolute;inset:0;backdrop-filter:blur(8px);animation:wfu-spin 200ms linear 1;"></div>
        <div data-shortcut-modal="settings" role="dialog" aria-modal="true" class="_panel_test_1"
          style="position:relative;z-index:1;width:720px;height:520px;display:flex;flex-direction:column;animation:wfu-spin 200ms linear 1;transition:transform 140ms ease;">
          <div class="_options_test_1" style="flex:1;overflow-y:auto;">
            <input id="settings-input" type="text" value="test" />
            <input id="settings-input-2" type="text" value="next" />
          </div>
        </div>
      `;
      document.body.append(overlay);
      window.emulateVV = (h, offsetTop = 0, scale = 1) => {
        for (const [k, v] of Object.entries({height: h, offsetTop, scale})) {
          Object.defineProperty(visualViewport, k, {value: v, configurable: true});
        }
        visualViewport.dispatchEvent(new Event("resize"));
        visualViewport.dispatchEvent(new Event("scroll"));
      };
    });
    await frame(p, 3);
    await p.evaluate(() => q("#settings-input").focus());
    await frame(p, 3);
    assert.equal(await p.evaluate(() => marked("modal-ime")), true);

    // Visual-viewport shrink (iOS / visual-only IME): overlay pins to visualViewport, top stays steady, no animation/blur.
    const tops = [];
    for (const [vh, ot] of [[420, 0], [310, 0], [290, 24]]) {
      await p.evaluate(({vh, ot}) => emulateVV(vh, ot), {vh, ot});
      await frame(p, 3);
      const state = await p.evaluate(() => {
        const ov = q("#test-settings-overlay");
        const panel = q('[data-shortcut-modal="settings"]');
        const mask = q("._mask_test_1");
        const pr = panel.getBoundingClientRect();
        const ovS = getComputedStyle(ov);
        const pS = getComputedStyle(panel);
        const mS = getComputedStyle(mask);
        return {
          ovTop: Math.round(ov.getBoundingClientRect().top),
          ovHeight: Math.round(ov.getBoundingClientRect().height),
          panelTop: Math.round(pr.top),
          panelBottom: Math.round(pr.bottom),
          anim: pS.animationName,
          trans: pS.transitionProperty,
          blur: mS.backdropFilter,
          align: ovS.alignItems,
        };
      });
      tops.push(state);
      assert.equal(state.anim, "none");
      assert.equal(state.trans, "none");
      assert.equal(state.blur, "none");
      assert.ok(state.align === "flex-start" || state.align === "start" || state.align === "flow-start", JSON.stringify(state));
      assert.equal(state.ovTop, ot);
      assert.equal(state.ovHeight, vh);
      assert.ok(state.panelBottom <= ot + vh, JSON.stringify(state));
    }
    // Top offset relative to visual viewport stays constant (8px) across height frames (no center-bounce flicker).
    assert.equal(tops[0].panelTop, 8);
    assert.equal(tops[1].panelTop, 8);
    assert.equal(tops[2].panelTop, 24 + 8);

    // Switching focus between two inputs inside Settings keeps modal-ime on without toggling off.
    await p.evaluate(() => q("#settings-input-2").focus());
    await frame(p, 3);
    assert.equal(await p.evaluate(() => marked("modal-ime")), true);

    // Blur restores normal state.
    await p.evaluate((h) => { q("#settings-input-2").blur(); emulateVV(h, 0); }, height);
    await frame(p, 4);
    assert.equal(await p.evaluate(() => marked("modal-ime")), false);
    assert.deepEqual(p.errors, []);
    await p.close();
    console.log("✓", width, "px · 设置页弹出输入法时锁定可视区、顶部锚定、禁止动画与模糊重播");
  }

  // 2. Composer centered with zero right-edge white margin even under summary-island reserve / scrollbar vars / stale scrollLeft.
  for (const [width, height] of [[790, 580], [880, 620], [390, 620]]) {
    const p = await setup(b, {width, height});
    await p.evaluate(mountTranscript, {rows: 10, lines: 1});
    await frame(p, 4);
    await p.evaluate(() => {
      const content = q("[data-conversation-content]");
      content.style.setProperty("--dsh-summary-island-reserve", "180px");
      content.style.setProperty("--dsh-scrollbar-width", "12px");
      const scrollHost = q("[data-conversation-scroll-host]");
      scrollHost.style.marginRight = "14px";
    });
    await frame(p, 4);
    const geom = await p.evaluate(() => {
      const center = q("[data-layout-center-col]").getBoundingClientRect();
      const rail = q(".wfu-duo-rail").getBoundingClientRect();
      const seat = q("[data-composer-seat]").getBoundingClientRect();
      const card = q("[data-composer-card]").getBoundingClientRect();
      const contentLeft = rail.right;
      const contentRight = center.right;
      const leftGap = Math.round(card.left - contentLeft);
      const rightGap = Math.round(contentRight - card.right);
      return {
        centerRight: Math.round(center.right),
        viewportWidth: innerWidth,
        seatLeft: Math.round(seat.left),
        seatRight: Math.round(seat.right),
        leftGap,
        rightGap,
      };
    });
    assert.equal(geom.centerRight, width, JSON.stringify(geom));
    assert.ok(Math.abs(geom.leftGap - geom.rightGap) <= 2, "composer shifted off-center: " + JSON.stringify(geom));
    assert.ok(geom.rightGap <= 20, "phantom white margin on right: " + JSON.stringify(geom));
    assert.deepEqual(p.errors, []);
    await p.close();
    console.log("✓", width, "px · 输入框水平居中、页面右侧无白边（左右留白", geom.leftGap, "/", geom.rightGap, "px）");
  }
} finally {
  await b.close();
}
