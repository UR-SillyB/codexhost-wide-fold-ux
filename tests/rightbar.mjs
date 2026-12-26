import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";
import {mountTools, settled, gesture} from "./tools-panel.mjs";

const b=await launch();
try{
  for(const [width,height,fullscreen] of [[390,620,true],[690,540,true],[790,610,true],[890,605,false]]){
    const p=await setup(b,{width,height,reduced:width===690});
    await fitTouchWindow(p);
    await mountTools(p,fullscreen);
    const baseline=await settled(p,0);
    await gesture(p,width-25,10);
    const preview=await settled(p,1);
    assert.equal(preview.mainWidth,baseline.mainWidth);
    assert.deepEqual(preview.calls,["open"]);
    console.log("✓",width,"px · 长甩只到预览位，主屏可见",preview.left,"px，聊天宽度保持不变");
    await gesture(p,width-28,10,"#tool-content",true);
    await settled(p,1);
    await gesture(p,width-28,10,"#tool-content");
    const full=await settled(p,2);
    assert.deepEqual(full.calls,["open"]);
    await gesture(p,10,width-10,"#tool-content",true);
    await settled(p,2);
    await gesture(p,10,width-10,"#tool-content");
    await settled(p,1);
    await gesture(p,preview.left+12,width-5,"#tool-content");
    const closed=await settled(p,0);
    assert.deepEqual(closed.calls,["open","close"]);
    console.log("✓",width,"px · 预览与全屏双向切换，取消复位，连续右滑分两步关闭");
    await gesture(p,width-20,10);
    await settled(p,1);
    await p.touchscreen.tap(20,150);
    await settled(p,0);
    await gesture(p,width-20,10);
    await settled(p,1);
    await gesture(p,width-28,10,"#tool-content");
    await settled(p,2);
    await p.evaluate(()=>setTools(false));
    await settled(p,0);
    await gesture(p,width-20,10);
    await settled(p,1);
    console.log("✓",width,"px · 点预览外关闭，原生关闭后重开仍从预览开始");
    const mode=p.locator(".wfu-tool-size");
    assert.equal(await mode.getAttribute("aria-label"),"全屏显示右栏");
    await mode.tap({timeout:1800});
    await settled(p,2);
    assert.equal(await mode.getAttribute("aria-label"),"恢复右栏预览");
    await mode.tap({timeout:1800});
    await settled(p,1);
    console.log("✓",width,"px · 点按钮切换全屏与预览，图标和无障碍名称同步");
    if(width===790) {
      await p.evaluate(()=>setTools(false));await settled(p,0);
      await p.evaluate(()=>{
        fire("touchstart",650);fire("touchmove",440);fire("touchend",440);
        fire("touchstart",685,180,"#tool-content");fire("touchmove",405,180,"#tool-content");fire("touchend",405,180,"#tool-content");
      });
      await settled(p,2);
      console.log("✓ 前一次滑动尚未结束时，再次左滑也能展开");
      await p.evaluate(()=>{
        fire("touchstart",40,180,"#tool-content");fire("touchmove",212,180,"#tool-content");fire("touchend",212,180,"#tool-content");
        fire("touchstart",455,180,"#tool-content");fire("touchmove",747,180,"#tool-content");fire("touchend",747,180,"#tool-content");
      });
      await settled(p,0);
      console.log("✓ 全屏退到预览的动画中再次往右滑，仍能直接关闭");
      await p.evaluate(()=>{
        const panel=q('[data-sidebar-right-session="current"]');
        const float=document.createElement("div");
        float.dataset.dockkitHost="float";
        float.innerHTML='<section id="floating-tool" data-dockkit-float style="position:fixed;left:155px;top:83px;width:106px;height:54px;pointer-events:auto;background:white">窗口</section>';
        panel.removeAttribute("aria-hidden");
        panel.append(float);
      });
      const floatAvailable=()=>p.evaluate(()=>{
        const el=q("#floating-tool");
        const r=el.getBoundingClientRect();
        return r.x===155&&el.contains(document.elementFromPoint(165,100))&&Number(getComputedStyle(q("[data-rightbar-col]")).opacity)===1;
      });
      await settled(p,0);
      assert.ok(await floatAvailable());
      await gesture(p,170,430,"#floating-tool");await settled(p,0);
      assert.equal(await p.evaluate(()=>marked("sidebar-open")),false);
      await gesture(p,680,180);await settled(p,1);
      assert.ok(await floatAvailable());
      console.log("✓ 右栏关闭和预览时独立浮窗保持坐标和点击，浮窗内拖动不触发侧栏");

      // Scroller at scrollLeft=0 inside rightbar must still allow swiping right to close.
      await p.evaluate(()=>{
        const box=document.createElement("div");
        box.id="hscroll-tool";
        box.style.cssText="width:200px;overflow-x:auto;white-space:nowrap;";
        box.innerHTML='<div style="width:900px;height:60px;">wide code line inside rightbar</div>';
        q("#tool-content").append(box);
      });
      await gesture(p,preview.left+40,width-10,"#hscroll-tool");
      await settled(p,0);
      console.log("✓ 右栏内横向滚动区位于最左端时，右滑仍可顺畅退出");

      // Async React open (delayed 2 frames) must NOT be aborted by update() before commit.
      await p.evaluate(()=>{
        const expand=q("[data-sidebar-right-expand]");
        const origSetTools=window.setTools;
        window._origSetTools=origSetTools;
        expand.onclick=e=>{
          e.stopPropagation();
          calls.push("open-async");
          requestAnimationFrame(()=>requestAnimationFrame(()=>origSetTools(true)));
        };
      });
      await gesture(p,width-20,20);
      await settled(p,1);
      await p.evaluate(()=>{
        const expand=q("[data-sidebar-right-expand]");
        expand.onclick=e=>{e.stopPropagation();calls.push("open");window._origSetTools(true);};
      });
      console.log("✓ 宿主异步提交右栏打开状态时，左滑手势不会被中途打断");

      // Left-edge swipe right over a terminal inside rightbar still dismisses it.
      await p.evaluate(()=>{
        const term=document.createElement("div");
        term.id="term-tool";
        term.setAttribute("data-sidebar-terminal","");
        term.style.cssText="width:100%;height:120px;";
        q("#tool-content").prepend(term);
      });
      await gesture(p,preview.left+8,width-10,"#term-tool");
      await settled(p,0);
      console.log("✓ 从右栏左缘起手右滑，即使落在终端区域也可滑出收起");

      // After repeated left/right swipes, light leftward brushes (8px..11px) AND aborted async-open
      // rightbar swipes (where React commits open AFTER touchend) MUST NEVER flash the rightbar open!
      await p.evaluate(()=>{
        const expand=q("[data-sidebar-right-expand]");
        const origSetTools=window._origSetTools || window.setTools;
        expand.onclick=e=>{
          e.stopPropagation();
          calls.push("open-delayed");
          setTimeout(()=>origSetTools(true), 35);
        };
      });
      for (let i = 0; i < 4; i++) {
        await gesture(p, 70, 260);
        await p.waitForFunction(()=>marked("sidebar-open") && !marked("drawer-dragging"), null, {timeout: 2000});
        await gesture(p, 260, 40, '[data-cx-region="sidebar"]');
        await p.waitForFunction(()=>!marked("sidebar-open") && !marked("drawer-dragging"), null, {timeout: 2000});
      }
      // 1) Light 9px leftward brush -> must not open or mark right-dragging at all.
      await p.evaluate(()=>{
        fire("touchstart", 500);
        fire("touchmove", 491);
        fire("touchend", 491);
      });
      await p.waitForTimeout(80);
      assert.equal(await p.evaluate(()=>marked("rightbar-open") || marked("right-dragging")), false);
      // 2) Short 18px leftward drag released BEFORE delayed React open commits (35ms later) -> must revert silently with zero flash!
      const flashed = await p.evaluate(async ()=>{
        let sawFlash = false;
        const col = q("[data-rightbar-col]");
        const timer = setInterval(()=>{
          const r = col.getBoundingClientRect();
          if (marked("rightbar-open") && !marked("right-dragging") && r.left < innerWidth - 10) sawFlash = true;
        }, 8);
        fire("touchstart", 500);
        fire("touchmove", 482);
        fire("touchend", 482);
        await new Promise(r=>setTimeout(r, 260));
        clearInterval(timer);
        return { sawFlash, open: marked("rightbar-open"), dragging: marked("right-dragging"), nativeOpen: q('[data-sidebar-right-session="current"]').hasAttribute("data-sidebar-right-open") };
      });
      assert.deepEqual(flashed, { sawFlash: false, open: false, dragging: false, nativeOpen: false });
      await p.evaluate(()=>{
        const expand=q("[data-sidebar-right-expand]");
        const origSetTools=window._origSetTools || window.setTools;
        expand.onclick=e=>{e.stopPropagation();calls.push("open");origSetTools(true);};
      });
      console.log("✓ 多次左右滑后轻划及异步打开中止时，右侧栏零闪烁并静默回退");
    }
    if(width===890) {
      // Docked (button-opened) rightbar on >=840px can also be closed by swiping right.
      await p.evaluate(()=>{
        q("[data-sidebar-right-expand]").click();
      });
      await frame(p,4);
      assert.equal(await p.evaluate(()=>marked("rightbar-open")),true);
      await gesture(p,620,870,"#tool-content");
      await settled(p,0);
      console.log("✓ 890 px · 宽屏按钮打开的常驻右栏也可直接右滑收起");
    }
    await p.close();
  }
}finally{await b.close()}
