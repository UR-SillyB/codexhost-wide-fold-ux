import {launch, setup, frame, fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";

const b = await launch();
try {
  for (const width of [790, 390]) {
    const p = await setup(b, {width, height: 640, dark: width === 390});
    await fitTouchWindow(p);

    // 1. Fallback mode (when session-tabs storage is absent): sessions older than 60-minute idle timeout MUST NOT appear.
    await p.evaluate(() => {
      localStorage.removeItem("codexhost.web.session-tabs.v2:local");
      const now = Date.now();
      sessionChanged({id: "t-old-1", title: "两小时前会话", running: false});
      threadTreeChanged({
        revision: 1,
        parents: {},
        nodes: {
          "t-old-1": { harnessId: "codex", title: "两小时前会话", status: "idle", archived: false, updatedAtMs: now - 2 * 3600_000 },
          "t-old-2": { harnessId: "claude", title: "昨天会话", status: "idle", archived: false, updatedAtMs: now - 24 * 3600_000 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);
    assert.equal(await p.locator(".wfu-rail-task-btn").count(), 0);
    assert.equal(await p.evaluate(() => q(".wfu-rail-tasks").hidden), true);
    const idleSidebarDot = await p.evaluate(() => getComputedStyle(q('[data-rail-action="sidebar"]'), "::after").content);
    assert.equal(idleSidebarDot, "none");
    console.log("✓", width, "px · 超过 60 分钟空闲阈值的旧会话不显示，侧边栏按钮无空闲小灰点");

    // 2. Running + pending + recently finished (<60m) tasks ARE shown (up to 3, strictly by time),
    //    while >60m idle & archived tasks are excluded.
    await p.evaluate(() => {
      const now = Date.now();
      sessionChanged({id: "t-run", title: "折叠屏布局优化", running: true});
      threadTreeChanged({
        revision: 2,
        parents: { "t-child": "t-parent" },
        nodes: {
          "t-stale-idle": { harnessId: "claude", title: "三小时前空闲", status: "idle", archived: false, updatedAtMs: now - 3 * 3600_000 },
          "t-fourth-recent": { harnessId: "codex", title: "四十分钟前", status: "idle", archived: false, updatedAtMs: now - 40 * 60_000 },
          "t-run": { harnessId: "codex", title: "折叠屏布局优化", status: "running", archived: false, updatedAtMs: now - 10 * 60_000 },
          "t-just-done": { harnessId: "claude", title: "刚刚结束任务", status: "running", archived: false, updatedAtMs: now - 5 * 60_000 },
          "t-parent": { harnessId: "gemini", title: "父任务", status: "idle", archived: false, updatedAtMs: now - 20 * 60_000 },
          "t-child": { harnessId: "codex", title: "子任务待审", status: "waiting", archived: false, updatedAtMs: now - 2 * 60_000 },
          "t-archived": { harnessId: "codex", title: "已归档", status: "running", archived: true, updatedAtMs: now - 1000 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);

    const readItems = () => p.evaluate(() => [...document.querySelectorAll(".wfu-rail-task-btn")].map(el => ({
      id: el.dataset.threadId,
      ring: el.dataset.taskRing,
      unreadDone: el.dataset.unreadDone === "true",
      dot: getComputedStyle(el, "::after").content,
      active: el.classList.contains("wfu-rail-task-active"),
      current: el.getAttribute("aria-current"),
      bg: getComputedStyle(el).backgroundColor,
      shadow: getComputedStyle(el).boxShadow,
    })));
    const items = await readItems();
    assert.deepEqual(items.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["t-parent", "pending", false, false],
      ["t-just-done", "running", false, false],
      ["t-run", "running", true, false],
    ]);
    assert.equal(items.length, 3);
    assert.notEqual(items[2].bg, "rgba(0, 0, 0, 0)");
    assert.notEqual(items[2].shadow, "none");
    assert.equal(items[2].current, "page");
    assert.equal(items[0].dot, "none");
    assert.equal(items[1].dot, "none");
    assert.equal(items[2].dot, "none");
    console.log("✓", width, "px · 展示进行中/待处理/60分钟内任务（上限 3 个）、按时间排序、浅色高亮");

    // 3. Background task completes -> shows small blue dot without changing order.
    await p.evaluate(() => {
      const now = Date.now();
      threadTreeChanged({
        revision: 3,
        parents: { "t-child": "t-parent" },
        nodes: {
          "t-just-done": { harnessId: "claude", title: "刚刚结束任务", status: "idle", archived: false, updatedAtMs: now - 5 * 60_000 },
          "t-run": { harnessId: "codex", title: "折叠屏布局优化", status: "running", archived: false, updatedAtMs: now - 10 * 60_000 },
          "t-parent": { harnessId: "gemini", title: "父任务", status: "idle", archived: false, updatedAtMs: now - 20 * 60_000 },
          "t-child": { harnessId: "codex", title: "子任务待审", status: "waiting", archived: false, updatedAtMs: now - 2 * 60_000 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);
    const afterComplete = await readItems();
    assert.deepEqual(afterComplete.map(i => [i.id, i.ring, i.unreadDone]), [
      ["t-parent", "pending", false],
      ["t-just-done", "completed", true],
      ["t-run", "running", false],
    ]);
    assert.notEqual(afterComplete[1].dot, "none");

    // 4. Tapping the completed task clears the blue dot immediately while KEEPING it in the 60-minute recent window!
    await p.locator('.wfu-rail-task-btn[data-thread-id="t-just-done"]').tap();
    await frame(p, 4);
    assert.deepEqual(await p.evaluate(() => openedThreads), ["t-just-done"]);
    const afterTap = await readItems();
    assert.deepEqual(afterTap.map(i => [i.id, i.ring, i.unreadDone]), [
      ["t-parent", "pending", false],
      ["t-just-done", "idle", false],
      ["t-run", "running", false],
    ]);
    assert.equal(afterTap[1].dot, "none");
    console.log("✓", width, "px · 后台任务完成显小蓝点，点击后蓝点消失且 60 分钟内仍保留在侧轨");

    // 5. Real-world sidebar DOM mix: running + 12分钟刚刚结束 + 2小时前空闲; only first 2 show (not forced to 3!).
    await p.setViewportSize({width, height: 560});
    await p.evaluate(() => {
      const list = q('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]') || q('[data-cx-region="sidebar"]');
      list.querySelectorAll("[data-row-key]").forEach(el => el.remove());
      const mkRow = (rk, title, html, extra = {}) => {
        const row = document.createElement("div");
        row.dataset.rowKey = rk;
        if (extra.current) row.setAttribute("aria-current", "page");
        row.innerHTML = `<span data-session-title>${title}</span>${html}`;
        list.append(row);
      };
      mkRow("recent:live1", "正在运行", '<span class="_time_abc" data-session-status="ongoing"></span>', {current: true});
      mkRow("recent:recent12m", "12分钟前结束", '<span class="_time_abc">12分钟</span>');
      mkRow("recent:stale2h", "2小时前空闲", '<span class="_time_abc">2小时</span>');
      sessionChanged({id: "live1", title: "正在运行", running: true});
      threadTreeChanged({revision: 4, parents: {}, nodes: {}, truncated: false});
    });
    await frame(p, 4);
    const mixed = await readItems();
    assert.deepEqual(mixed.map(i => [i.id, i.ring]), [
      ["live1", "running"],
      ["recent12m", "idle"],
    ]);

    // 6. Respect CodexHost's configured tabIdleTimeoutMinutes (e.g. 10 min filters out 12分钟!).
    await p.evaluate(() => {
      localStorage.setItem("codexhost.web.preferences.v1:ui-workspace", JSON.stringify({user: {tabIdleTimeoutMinutes: 10}, revision: 1}));
      threadTreeChanged({revision: 5, parents: {}, nodes: {}, truncated: false});
    });
    await frame(p, 4);
    const customTimeout = await readItems();
    assert.deepEqual(customTimeout.map(i => i.id), ["live1"]);
    await p.evaluate(() => localStorage.removeItem("codexhost.web.preferences.v1:ui-workspace"));
    console.log("✓", width, "px · 在干的与 60 分钟内刚结束任务正常显示，超期旧会话自动隐藏并跟随宿主闲置设置");

    // 7. Session Tabs 1-to-1 sync: when CodexHost session tabs exist (storage or topbar tab strip),
    //    Duo rail mirrors the EXACT tabs in EXACT tab order (never mixing unrelated sidebar sessions).
    await p.evaluate(() => {
      const now = Date.now();
      localStorage.setItem("codexhost.web.session-tabs.v2:local", JSON.stringify({
        version: 2,
        entries: [
          { sessionId: "tab-a", lastVisitedAt: now - 20 * 60_000, target: "tab-a" },
          { sessionId: "tab-b", lastVisitedAt: now - 5 * 60_000, target: "tab-b" },
          { sessionId: "tab-c", lastVisitedAt: now - 60_000, target: "tab-c" },
        ],
      }));
      const list = q('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]') || q('[data-cx-region="sidebar"]');
      list.querySelectorAll("[data-row-key]").forEach(el => el.remove());
      const mkRow = (rk, title, html) => {
        const row = document.createElement("div");
        row.dataset.rowKey = rk;
        row.innerHTML = `<span data-session-title>${title}</span>${html}`;
        list.append(row);
      };
      mkRow("recent:unrelated-new", "未开标签的新会话", '<span class="_time_abc">刚刚</span>');
      mkRow("recent:tab-b", "标签二", '<span class="_time_abc" data-session-status="done"></span>');
      mkRow("recent:tab-a", "标签一", '<span class="_time_abc">20分钟</span>');
      mkRow("recent:tab-c", "标签三", '<span class="_time_abc" data-session-status="ongoing"></span>');
      sessionChanged({id: "tab-a", title: "标签一", running: false});
    });
    await frame(p, 4);
    const fromTabCache = await readItems();
    assert.deepEqual(fromTabCache.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["tab-a", "idle", true, false],
      ["tab-b", "completed", false, true],
      ["tab-c", "running", false, false],
    ]);

    // Closing a tab in storage (or clearing all tabs) mirrors immediately in the Duo rail!
    await p.evaluate(() => {
      const now = Date.now();
      localStorage.setItem("codexhost.web.session-tabs.v2:local", JSON.stringify({
        version: 2,
        entries: [
          { sessionId: "tab-a", lastVisitedAt: now - 20 * 60_000, target: "tab-a" },
          { sessionId: "tab-c", lastVisitedAt: now - 60_000, target: "tab-c" },
        ],
      }));
      sessionChanged({id: "tab-c", title: "标签三", running: true});
    });
    await frame(p, 4);
    const afterCloseTab = await readItems();
    assert.deepEqual(afterCloseTab.map(i => [i.id, i.active]), [
      ["tab-a", false],
      ["tab-c", true],
    ]);

    // Clearing all tabs (entries: []) empties the Duo rail immediately!
    await p.evaluate(() => {
      localStorage.setItem("codexhost.web.session-tabs.v2:local", JSON.stringify({ version: 2, entries: [] }));
      sessionChanged({id: "tab-c", title: "标签三", running: false});
    });
    await frame(p, 4);
    assert.deepEqual(await readItems(), []);

    // Live topbar tab strip DOM takes precedence and mirrors 1-to-1!
    await p.evaluate(() => {
      const topbar = q('[data-cx-region="topbar"]');
      if (topbar) {
        const nav = document.createElement("nav");
        nav.id = "mock-tabs";
        nav.className = "_shortcuts_test";
        nav.innerHTML =
          '<div class="_shortcut_test" data-active="true"><button class="_select_test" aria-current="page" title="实时标签甲" aria-label="实时标签甲 · live-tab-1 · 进行中"><span class="_title_test">实时标签甲</span><span class="_activity_test" title="进行中"><span data-state="ongoing"></span></span></button></div>' +
          '<div class="_shortcut_test"><button class="_select_test" title="实时标签乙" aria-label="实时标签乙 · live-tab-2 · 已完成"><span class="_title_test">实时标签乙</span><span class="_activity_test" title="已完成"><span data-state="done"></span></span></button></div>';
        topbar.append(nav);
      }
    });
    await frame(p, 4);
    const fromLiveStrip = await readItems();
    assert.deepEqual(fromLiveStrip.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["live-tab-1", "running", true, false],
      ["live-tab-2", "completed", false, true],
    ]);
    await p.evaluate(() => {
      q("#mock-tabs")?.remove();
      localStorage.removeItem("codexhost.web.session-tabs.v2:local");
    });
    console.log("✓", width, "px · Duo 侧轨最近任务与标签页（缓存及实时顶栏标签条）1:1 严格一致");

    // 7b. Regression (v1.1.6): liveTabs and mounted sidebar domRows take precedence over stale
    //     threadTreeSnapshot ("running") and activeSession.running (true).
    //     Scenario A: liveTabs shows done / idle while threadTreeSnapshot & activeSession.running are still running.
    await p.evaluate(() => {
      const now = Date.now();
      const topbar = q('[data-cx-region="topbar"]');
      if (topbar) {
        const nav = document.createElement("nav");
        nav.id = "mock-tabs-stale";
        nav.className = "_shortcuts_test";
        nav.innerHTML =
          '<div class="_shortcut_test" data-active="true"><button class="_select_test" aria-current="page" title="完成任务" aria-label="完成任务 · stale-a · 已完成"><span class="_title_test">完成任务</span><span class="_activity_test" title="已完成"><span data-state="done"></span></span></button></div>' +
          '<div class="_shortcut_test"><button class="_select_test" title="空闲任务" aria-label="空闲任务 · stale-b"><span class="_title_test">空闲任务</span></button></div>';
        topbar.append(nav);
      }
      sessionChanged({id: "stale-a", title: "完成任务", running: true});
      threadTreeChanged({
        revision: 10,
        parents: {},
        nodes: {
          "stale-a": { harnessId: "codex", title: "完成任务", status: "running", archived: false, updatedAtMs: now - 1000 },
          "stale-b": { harnessId: "claude", title: "空闲任务", status: "running", archived: false, updatedAtMs: now - 2000 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);
    const scenarioA = await readItems();
    assert.deepEqual(scenarioA.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["stale-a", "completed", true, true],
      ["stale-b", "idle", false, false],
    ]);
    await p.evaluate(() => q("#mock-tabs-stale")?.remove());

    //     Scenario B: no liveTabs, sidebar domRows show done / idle while threadTreeSnapshot & activeSession.running are still running.
    await p.evaluate(() => {
      const now = Date.now();
      localStorage.setItem("codexhost.web.session-tabs.v2:local", JSON.stringify({
        version: 2,
        entries: [
          { sessionId: "dom-done", lastVisitedAt: now - 2000, target: "dom-done" },
          { sessionId: "dom-idle", lastVisitedAt: now - 1000, target: "dom-idle" },
        ],
      }));
      const list = q('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]') || q('[data-cx-region="sidebar"]');
      list.querySelectorAll("[data-row-key]").forEach(el => el.remove());
      const mkRow = (rk, title, html, extra = {}) => {
        const row = document.createElement("div");
        row.dataset.rowKey = rk;
        if (extra.current) row.setAttribute("aria-current", "page");
        row.innerHTML = `<span data-session-title>${title}</span>${html}`;
        list.append(row);
      };
      mkRow("recent:dom-done", "侧栏已完成", '<span class="_time_abc" data-session-status="done"></span>', {current: true});
      mkRow("recent:dom-idle", "侧栏空闲", '<span class="_time_abc">3分钟</span>');
      sessionChanged({id: "dom-done", title: "侧栏已完成", running: true});
      threadTreeChanged({
        revision: 11,
        parents: {},
        nodes: {
          "dom-done": { harnessId: "codex", title: "侧栏已完成", status: "running", archived: false, updatedAtMs: now - 1000 },
          "dom-idle": { harnessId: "claude", title: "侧栏空闲", status: "running", archived: false, updatedAtMs: now - 2000 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);
    const scenarioB = await readItems();
    assert.deepEqual(scenarioB.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["dom-done", "completed", true, true],
      ["dom-idle", "idle", false, false],
    ]);
    assert.equal(await p.evaluate(() => q('[data-rail-action="sidebar"]')?.dataset.taskState), "done");

    //     Scenario C: mounted parent row is idle (no data-session-status); delegated child "waiting"
    //     MUST still roll up as "pending", while a sibling parent with only stale "running" child/node stays "completed".
    await p.evaluate(() => {
      const now = Date.now();
      localStorage.setItem("codexhost.web.session-tabs.v2:local", JSON.stringify({
        version: 2,
        entries: [
          { sessionId: "parent-wait", lastVisitedAt: now - 2000, target: "parent-wait" },
          { sessionId: "parent-stale-run", lastVisitedAt: now - 1000, target: "parent-stale-run" },
        ],
      }));
      const list = q('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]') || q('[data-cx-region="sidebar"]');
      list.querySelectorAll("[data-row-key]").forEach(el => el.remove());
      const mkRow = (rk, title, html, extra = {}) => {
        const row = document.createElement("div");
        row.dataset.rowKey = rk;
        if (extra.current) row.setAttribute("aria-current", "page");
        row.innerHTML = `<span data-session-title>${title}</span>${html}`;
        list.append(row);
      };
      mkRow("recent:parent-wait", "父任务有待审子会话", '<span class="_time_abc">2分钟</span>');
      mkRow("recent:parent-stale-run", "父任务仅子会话滞后运行", '<span class="_time_abc" data-session-status="done"></span>', {current: true});
      sessionChanged({id: "parent-stale-run", title: "父任务仅子会话滞后运行", running: true});
      threadTreeChanged({
        revision: 12,
        parents: {
          "child-wait": "parent-wait",
          "child-stale-run": "parent-stale-run",
        },
        nodes: {
          "parent-wait": { harnessId: "codex", title: "父任务有待审子会话", status: "idle", archived: false, updatedAtMs: now - 2000 },
          "child-wait": { harnessId: "claude", title: "待审子会话", status: "waiting", archived: false, updatedAtMs: now - 1000 },
          "parent-stale-run": { harnessId: "codex", title: "父任务仅子会话滞后运行", status: "running", archived: false, updatedAtMs: now - 1500 },
          "child-stale-run": { harnessId: "claude", title: "滞后运行子会话", status: "running", archived: false, updatedAtMs: now - 500 },
        },
        truncated: false,
      });
    });
    await frame(p, 4);
    const scenarioC = await readItems();
    assert.deepEqual(scenarioC.map(i => [i.id, i.ring, i.active, i.unreadDone]), [
      ["parent-wait", "pending", false, false],
      ["parent-stale-run", "completed", true, true],
    ]);
    await p.evaluate(() => localStorage.removeItem("codexhost.web.session-tabs.v2:local"));
    console.log("✓", width, "px · 实时标签条/已挂载侧栏行不被滞后 running 覆盖，且委派子会话 waiting 仍上卷为 pending");

    // 8. At 235px keyboard height, task rings yield cleanly.
    await p.setViewportSize({width, height: 235});
    await frame(p, 4);
    assert.equal(await p.evaluate(() => getComputedStyle(q(".wfu-rail-tasks")).display === "none"), true);
    await p.setViewportSize({width, height: 640});
    await frame(p, 4);

    // 8. Turning off railTasks hides the task rings cleanly.
    await p.evaluate(() => configure({railTasks: false}));
    await frame(p, 3);
    assert.equal(await p.locator(".wfu-rail-task-btn").count(), 0);
    assert.equal(await p.evaluate(() => q(".wfu-rail-tasks").hidden), true);

    assert.deepEqual(p.errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
