import assert from "node:assert/strict";
import {launch, setup, frame} from "./browser.mjs";

const browser=await launch();
let checks=0;
async function verify(p,msg,fn) {
  await frame(p,3);
  const value=await p.evaluate(fn);
  assert.equal(value,true,msg+" "+JSON.stringify(value));
  assert.deepEqual(p.errors,[]);
  console.log("✓",msg);
  checks++;
}

try {
  const p=await setup(browser,{dark:true});
  await p.evaluate(()=>{
    const seat=document.createElement("span");
    seat.dataset.toolbarFixed="voice";
    seat.id="voice";
    seat.className="_entry_xtmb3_2";
    seat.innerHTML='<button class="_icon_xtmb3_42" aria-label="语音输入" disabled>录音</button>';
    q('[data-composer-toolbar]').append(seat);
  });
  await verify(p,"异步出现的语音入口与禁用状态同步",()=>{
    const proxy=q('[data-rail-action="voice"]');
    return proxy.disabled&&!proxy.hidden&&getComputedStyle(q("#voice")).visibility==="hidden";
  });
  await p.evaluate(()=>{
    q("#voice button").disabled=false;
    q("#voice button").onclick=()=>{
      const seat=q("#voice");
      seat.removeAttribute("data-toolbar-fixed");
      seat.dataset.live="";
      seat.innerHTML='<button aria-label="取消语音输入">取消</button><button aria-label="完成语音输入">完成</button>';
    };
  });
  await verify(p,"异步解除禁用",()=>!q('[data-rail-action="voice"]').disabled);
  await p.locator('[data-rail-action="voice"]').tap();
  await verify(p,"录音控制留在宿主，停止按钮不被移到侧轨",()=>{
    return [...q("#voice").children].every(el=>el.checkVisibility({visibilityProperty:true})&&el.offsetWidth>0)
      && q('[data-rail-action="voice"]').hidden;
  });
  await p.evaluate(()=>{q("#voice").remove();configure({railComposerActions:false})});
  await verify(p,"关闭侧轨操作后恢复原生入口",()=>!q("[data-cx-ext-wide-fold-ux-rail-source]")&&q('[class*="_addSeat_"]').offsetWidth>0);
  await p.evaluate(()=>{configure({railComposerActions:true});for(let i=0;i<10;i++)sessionChanged()});
  await verify(p,"连续切换会话不会重复挂载",()=>document.querySelectorAll(".wfu-duo-rail").length===1&&q('[class*="_addSeat_"]').offsetWidth===0);
  await p.evaluate(()=>{
    const original=q("[data-composer-toolbar]");
    const replacement=original.cloneNode(true);
    replacement.querySelector('[class*="_add_"]').remove();
    original.replaceWith(replacement);
    window.restoreToolbar=()=>replacement.replaceWith(original);
  });
  await verify(p,"整个输入工具栏被替换后收回失效入口",()=>q('[data-rail-action="plus"]').hidden);
  await p.evaluate(()=>restoreToolbar());
  await verify(p,"恢复工具栏后重绑入口",()=>!q('[data-rail-action="plus"]').hidden);
  await p.evaluate(()=>q('.wfu-rail-host').remove());
  await verify(p,"挂载点替换后重建侧轨",()=>!!q(".wfu-rail-host")&&!!q(".wfu-quota-btn"));
  await p.evaluate(()=>{
    const text=document.createElement("span");
    text.id="selection";
    text.textContent="选中文字";
    q("[data-layout-center-col]").append(text);
    const range=document.createRange();
    range.selectNodeContents(text);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    fire("touchstart",60);fire("touchmove",310);fire("touchend",310);
  });
  await verify(p,"保留文字选择",()=>!marked("drawer-dragging")&&!marked("sidebar-open"));
  await p.evaluate(()=>{
    getSelection().removeAllRanges();
    q("#selection").remove();
    fire("touchstart",60);fire("touchmove",220);
  });
  await frame(p,3);
  await p.setViewportSize({width:390,height:560});
  await verify(p,"折叠中断手势后清理动画",()=>!marked("drawer-dragging")&&marked("phone-shell")&&q(".wfu-sidebar-scrim").getAnimations().length===0);
  await p.evaluate(()=>{
    const el=document.createElement("div");
    el.className="_menu_otu94_126";
    el.id="legacy";
    document.body.append(el);
  });
  await frame(p);
  await p.evaluate(()=>dispose());
  await verify(p,"有菜单时宿主先终止信号再卸载",()=>!marked('on')&&!q('.wfu-duo-rail')&&!marked("mm-active",q("#legacy")));
  await p.close();
  const pc=await setup(browser,{touch:false,width:820,height:545,settings:{activationMode:"always"}});
  await verify(pc,"桌面手动预览",()=>marked("on")&&Boolean(q(".wfu-duo-rail")));
  await pc.evaluate(()=>configure({activationMode:"auto"}));
  await verify(pc,"自动模式收回所有桌面触控覆盖层",()=>!marked("on")&&!q(".wfu-duo-rail, .wfu-shell-layer, [data-cx-ext-wide-fold-ux-rail-source]"));
  await pc.close();
  console.log(checks, "lifecycle checks passed");
}finally{await browser.close()}
