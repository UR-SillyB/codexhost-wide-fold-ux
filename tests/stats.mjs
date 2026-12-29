import {launch, setup, frame, fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";
const b=await launch();
try {
  for(const width of [890,390]){
    const p=await setup(b,{width,height:620,reduced:true,dark:width===390,settings:{splitSidebarWidth:220}});
    await fitTouchWindow(p);
    const popValues=async()=>{
      await frame(p,3);
      assert.deepEqual(p.errors,[]);
      return p.evaluate(()=>{
        const btn=q(".wfu-rail-stats-btn");
        if (!btn || btn.hidden) return [];
        const pop=q(".wfu-stats-popover");
        if (!pop) return [];
        const out=[];
        const pct=pop.querySelector(".wfu-qp-pct");
        if (pct) out.push(["context", pop.querySelector(".wfu-qp-lbl")?.textContent || "", pct.textContent]);
        for (const c of pop.querySelectorAll(".wfu-sp-cell")) {
          out.push([c.dataset.statKey, c.querySelector(".wfu-sp-lbl")?.textContent || "", c.querySelector(".wfu-sp-val")?.textContent || ""]);
        }
        return out;
      });
    };
    await p.evaluate(()=>{
      sessionChanged({id:"a",title:"折叠屏布局优化与超长会话标题排版对齐验证测试",running:true});
      const tb=q("[data-composer-toolbar]");
      if (tb && !tb.querySelector('button[aria-label*="截图"]')) {
        const s=document.createElement("button");
        s.type="button";
        s.setAttribute("aria-label","桌面截图");
        tb.append(s);
      }
      const dock=q("[data-composer-dock]");
      window.liveDock=dock;
      dock.innerHTML='<button aria-haspopup="dialog" aria-label="上下文已用 45%"><svg></svg><span>45%</span></button>'+
        '<span data-composer-stat="codexhost-quota"><button aria-label="剩余额度: 72%" aria-haspopup="dialog"><span>72%</span></button></span>'+
        '<span data-composer-stat="codexhost-indicators"><button data-indicator-id="review" aria-label="审阅 · 提示 · 12m"><span>12m</span></button></span>'+
        '<span data-composer-stat="codexhost-usage" data-clipped><button aria-haspopup="dialog" aria-label="用量: CH 84% · 45 tok/s · $0.03"><span>CH 84% · 45 tok/s · $0.03</span></button></span>';
    });
    await frame(p,3);
    // Duo rail stats icon sits in the bottom composer group BELOW the middle/bottom divider & ABOVE screenshot, with NO blue dot!
    const railStatsBefore = await p.evaluate(() => {
      const btn = q(".wfu-rail-stats-btn");
      const quota = q(".wfu-rail-quota");
      const divider = q(".wfu-rail-composer-group > .wfu-rail-divider");
      const shot = q('[data-rail-action="screenshot"]');
      const peek = q('[data-rail-action="header-peek"]');
      const bRect = btn?.getBoundingClientRect();
      const qRect = quota?.getBoundingClientRect();
      const dRect = divider?.getBoundingClientRect();
      const sRect = shot?.getBoundingClientRect();
      return btn ? {
        hidden: btn.hidden,
        inBottomGroup: Boolean(btn.closest(".wfu-rail-composer-group")),
        val: btn.querySelector(".wfu-stats-gauge-val")?.textContent,
        dot: getComputedStyle(btn, "::after").content,
        label: btn.getAttribute("aria-label"),
        belowQuota: Boolean(qRect && bRect && qRect.bottom <= bRect.top + 1),
        belowDivider: Boolean(dRect && bRect && dRect.bottom <= bRect.top + 1),
        aboveScreenshot: Boolean(sRect && bRect && bRect.bottom <= sRect.top + 1),
        peekDefaultOn: Boolean(marked("header-peek") && peek?.getAttribute("aria-pressed") === "true"),
        sidebarCards: document.querySelectorAll(".wfu-task, .wfu-stats").length,
      } : null;
    });
    assert.deepEqual(railStatsBefore, {
      hidden: false,
      inBottomGroup: true,
      val: "45%",
      dot: "none",
      label: "当前会话统计 · 上下文 45% · 速度 45 tok/s · 缓存命中 84% · 费用 $0.03 · 剩余额度 72% · 审阅 12m",
      belowQuota: true,
      belowDivider: true,
      aboveScreenshot: true,
      peekDefaultOn: true,
      sidebarCards: 0,
    });
    await p.locator(".wfu-rail-stats-btn").tap({timeout:2500});
    await frame(p,2);
    const popCheck = await p.evaluate(() => {
      const pop = q(".wfu-stats-popover");
      const head = pop?.querySelector(".wfu-qp-header")?.getBoundingClientRect();
      const title = pop?.querySelector(".wfu-sp-title")?.getBoundingClientRect();
      const badge = pop?.querySelector(".wfu-qp-plan")?.getBoundingClientRect();
      return pop ? {
        noAccentStrip: pop.querySelector(".wfu-accent-strip") === null,
        badgeSingleLine: Boolean(badge && badge.height <= 24 && badge.width >= 42),
        badgeAligned: Boolean(head && title && badge &&
          badge.right <= head.right + 1 &&
          badge.left >= title.right - 1 &&
          Math.abs((badge.top + badge.bottom) / 2 - (title.top + title.bottom) / 2) <= 3),
      } : null;
    });
    assert.deepEqual(popCheck, { noAccentStrip: true, badgeSingleLine: true, badgeAligned: true });
    const base=[["context","上下文","45%"],["rate","速度","45 tok/s"],["cache","缓存命中","84%"],["cost","费用","$0.03"],["quota","剩余额度","72%"],["extra-review","审阅","12m"]];
    assert.deepEqual(await popValues(), base);
    console.log("✓",width,"px · Duo 侧轨上下文图标无蓝点、位于用量下/截图上，浮层实时统计对齐且左侧栏无冗余卡片");

    // 81 live speed updates in popover stay in sync!
    await p.evaluate(()=>{
      const line=liveDock.querySelector('[data-composer-stat="codexhost-usage"] span').firstChild;
      for(let i=0;i<=80;i++)line.data="CH 84% · API "+i+".5 tok/s · $0.03";
    });
    base[1][2]="API 80.5 tok/s";
    assert.deepEqual(await popValues(), base);
    await p.evaluate(()=>configure({hideBottomDock:false}));
    assert.deepEqual(await popValues(), base);
    assert.equal(await p.evaluate(()=>marked("hide-dock")),false);
    console.log("✓",width,"px · 81 次速度刷新在侧轨统计浮层实时同步，可同时显示原底栏");

    // Tapping sidebar button closes the stats popover cleanly and NEVER mounts .wfu-task/.wfu-stats inside sidebar.
    await p.locator('[data-rail-action="sidebar"]').tap({timeout:3000});
    await frame(p,3);
    assert.equal(await p.locator(".wfu-stats-popover").count(), 0);
    assert.equal(await p.locator(".wfu-task, .wfu-stats").count(), 0);
    // Close phone drawer overlay so the Duo rail stays directly tappable on 390px.
    if (width === 390) {
      await p.evaluate(() => q('[class*="_phoneBackdrop_"]')?.click());
      await frame(p, 4);
    }

    // Session switch clears stale dock data and hides icon cleanly until new metrics arrive.
    await p.evaluate(()=>sessionChanged({id:"b",title:"新的会话",running:true}));
    await frame(p,3);
    assert.equal(await p.evaluate(()=>q(".wfu-rail-stats-btn").hidden), true);
    await p.evaluate(()=>{
      liveDock.innerHTML='<span data-composer-stat="codexhost-usage"><button aria-label="用量: 20 tok/s"></button></span>';
    });
    await frame(p,3);
    await p.locator(".wfu-rail-stats-btn").tap({timeout:2500});
    assert.deepEqual(await popValues(),[["rate","速度","20 tok/s"]]);
    await p.evaluate(()=>liveDock.querySelector("button").setAttribute("aria-label","Usage: Context: 32%"));
    assert.deepEqual(await popValues(),[["context","上下文","32%"]]);
    await p.evaluate(()=>{
      const next=liveDock.cloneNode(false);
      next.innerHTML='<span data-composer-stat="codexhost-usage">120K tokens</span>';
      liveDock.replaceWith(next);
      window.liveDock=next;
    });
    await frame(p,3);
    assert.deepEqual(await popValues(),[["other-0","","120K tokens"]]);
    console.log("✓",width,"px · 切会话立即清除旧值，识别无障碍标签和替换后的底栏");

    // Split pane focus isolation.
    await p.evaluate(()=>{
      const first=liveDock.parentElement;
      first.dataset.splitSession="b";
      first.dataset.splitFocused="true";
      const second=document.createElement("div");
      second.dataset.splitSession="c";
      second.dataset.splitFocused="false";
      second.innerHTML='<div data-composer-dock><span data-composer-stat="codexhost-usage">7 tok/s</span></div>';
      q("[data-layout-center-col]").append(second);
      window.paneA=first;
      window.paneB=second;
      sessionChanged({id:"b",title:"第一个窗格",running:false});
    });
    assert.deepEqual(await popValues(),[["other-0","","120K tokens"]]);
    await p.evaluate(()=>{paneA.dataset.splitFocused="false";paneB.dataset.splitFocused="true"});
    await frame(p,3);
    assert.equal(await p.evaluate(()=>q(".wfu-rail-stats-btn").hidden), true);
    await p.evaluate(()=>sessionChanged({id:"c",title:"第二个窗格",running:true}));
    await frame(p,3);
    await p.locator(".wfu-rail-stats-btn").tap({timeout:2500});
    assert.deepEqual(await popValues(),[["rate","速度","7 tok/s"]]);
    await p.evaluate(()=>liveDock.firstChild.textContent="111 tok/s");
    assert.deepEqual(await popValues(),[["rate","速度","7 tok/s"]]);
    await p.evaluate(()=>paneB.firstChild.replaceChildren());
    await frame(p,3);
    assert.equal(await p.evaluate(()=>q(".wfu-rail-stats-btn").hidden), true);
    // Verify topbar peek toggle stays unchanged across task switches (both ON and OFF).
    assert.equal(await p.evaluate(() => marked("header-peek")), true);
    await p.evaluate(() => sessionChanged({id: "d1", title: "任务切换一", running: false}));
    await frame(p, 2);
    assert.equal(await p.evaluate(() => marked("header-peek")), true);
    await p.locator('[data-rail-action="header-peek"]').tap();
    await frame(p, 2);
    assert.equal(await p.evaluate(() => marked("header-peek")), false);
    await p.evaluate(() => sessionChanged({id: "d2", title: "任务切换二", running: true}));
    await frame(p, 2);
    assert.equal(await p.evaluate(() => marked("header-peek")), false);
    await p.evaluate(()=>sessionChanged(null));
    await frame(p,3);
    assert.equal(await p.locator(".wfu-task, .wfu-stats, .wfu-stats-popover").count(),0);
    await p.evaluate(()=>dispose());
    assert.deepEqual(p.errors,[]);
    console.log("✓",width,"px · 只跟随焦点会话，未聚焦窗格无干扰，清空数据时隐藏");
    await p.close();
  }
}finally{await b.close()}
