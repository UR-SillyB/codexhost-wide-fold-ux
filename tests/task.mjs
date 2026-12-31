import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";
const b=await launch();
try {
  for (const width of [850,390]) {
    const p=await setup(b,{width,height:620,dark:width===390,reduced:true,settings:{splitSidebarWidth:220}});
    await fitTouchWindow(p);
    await p.evaluate(()=>sessionChanged({id:"a",title:"折叠屏布局优化",running:true}));
    await frame(p,3);
    const rail=p.locator('[data-rail-action="sidebar"]');
    assert.equal(await rail.getAttribute("data-task-state"),"ongoing");
    assert.match(await rail.getAttribute("aria-label"),/折叠屏布局优化.*进行中/);
    await rail.tap();
    await frame(p,3);
    // Left sidebar MUST NOT render the legacy .wfu-task / .wfu-stats card anymore.
    const verify=async(state,title,label)=>{
      await frame(p,3);
      const result=await p.evaluate(()=>{
        const rail=q('[data-rail-action="sidebar"]');
        return [
          document.querySelectorAll(".wfu-task").length,
          document.querySelectorAll(".wfu-stats").length,
          rail.dataset.taskState,
          rail.getAttribute("aria-label"),
          getComputedStyle(rail, "::after").content,
        ];
      });
      assert.equal(result[0], 0);
      assert.equal(result[1], 0);
      assert.equal(result[2], state);
      assert.equal(result[3], `侧边栏 · ${title} · ${label}`);
      // Sidebar button MUST NOT render any status dot (tasks live in dedicated rail task rings).
      assert.equal(result[4], "none");
      assert.deepEqual(p.errors,[]);
    };
    await verify("ongoing","折叠屏布局优化","进行中");
    await p.evaluate(()=>{
      const row=document.createElement("div");
      row.id="active";
      row.setAttribute("aria-current","page");
      row.dataset.rowKey="session:a";
      row.innerHTML='<span data-session-title>折叠屏布局优化</span><span data-session-status="warning"><span class="_visuallyHidden_session">等待用户审批</span><span aria-hidden="true">待审批</span></span>';
      q('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]').prepend(row);
    });
    await verify("warning","折叠屏布局优化","待审批");
    await p.evaluate(()=>q("#active [aria-hidden]").firstChild.data="待回答");
    await verify("warning","折叠屏布局优化","待回答");
    await p.evaluate(()=>sessionChanged({id:"b",title:"工具栏对齐",running:false}));
    await verify("idle","工具栏对齐","空闲");
    await p.evaluate(()=>{
      q("#active").dataset.rowKey="recent:b";
      const state=q("#active [data-session-status]");
      state.dataset.sessionStatus="done";
      state.textContent="";
    });
    await verify("done","工具栏对齐","已完成");
    await p.evaluate(()=>{
      q("#active").remove();
      sessionChanged({id:"b",title:"工具栏对齐",running:true});
    });
    await verify("ongoing","工具栏对齐","进行中");
    console.log("✓",width,"px · 左侧栏已移除当前任务/上下文卡片，侧轨状态同步与无空闲灰点正常");
    await p.evaluate(()=>{
      q('[class*="_triggerName_"]').textContent="工作区的 MacBook Pro 2026";
      q('[class*="_accountLabel_"]').textContent="firstname.familyname@example.com";
    });
    await frame(p,4);
    const controls=await p.evaluate(()=>{
      const side=q('[data-cx-region="sidebar"]');
      side.scrollTop=side.scrollHeight;
      const labels=side.querySelectorAll('[class*="_triggerName_"],[class*="_accountLabel_"],[class*="_panelTitle_"]');
      const failures=[];
      for(const el of labels) {
        const r=el.getBoundingClientRect(),btn=el.closest("button").getBoundingClientRect();
        if(!r.width||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
          r.bottom>btn.bottom+1||r.top<btn.top-1||r.right>btn.right+1||r.left<btn.left-1)failures.push([el.textContent,r,btn]);
      }
      const buttons=side.querySelectorAll('[class*="_footArea_"] button');
      for(const el of buttons){
        const r=el.getBoundingClientRect();
        if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))failures.push([el.className,r]);
      }
      return [labels.length,buttons.length,failures];
    });
    assert.deepEqual(controls,[7,5,[]]);
    console.log("✓",width,"px · 设备长名称和邮箱完整换行，底部四键可点击");
    await p.evaluate(()=>sessionChanged({id:"blank",title:"新会话",isBlank:true,running:false}));
    await frame(p,3);
    assert.equal(await p.locator(".wfu-task").count(),0);
    assert.equal(await rail.getAttribute("data-task-state"),null);
    await p.evaluate(()=>sessionChanged(null));
    await frame(p,3);
    assert.equal(await rail.getAttribute("title"),"侧边栏");
    await p.evaluate(()=>dispose());
    assert.deepEqual(p.errors,[]);
    console.log("✓",width,"px · 空会话和退出时清除上一个任务的状态及标题");
    await p.close();
  }
} finally {await b.close()}
