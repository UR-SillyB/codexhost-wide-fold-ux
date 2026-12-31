import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import {mountTools, settled, gesture} from "./tools-panel.mjs";
import assert from "node:assert/strict";

const b=await launch();
try {
  for (const width of process.env.WFU_INTERRUPTS_ONLY ? [] : [790,890]) {
    const p=await setup(b,{width,height:585,reduced:true});
    await fitTouchWindow(p);
    await mountTools(p,true);
    const stress=await p.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame);
      const panel='#tool-content', side='[data-cx-region="sidebar"]', main='[data-layout-center-col]';
      const w=innerWidth;
      const hidden=document.createElement("div");
      hidden.hidden=true;
      hidden.innerHTML='<div role="dialog" aria-modal="true">Hidden menu</div>';
      document.body.append(hidden);
      const route=[
        [68,366,main,"left"], [260,10,side,"rest"],
        [w-32,w-322,main,"preview"],[w-36,33,panel,"full"],
        [28,w-25,panel,"preview"],[w-310,w-9,panel,"rest"],
      ];
      let swipes=0;
      const mismatch=[];
      for(let n=0;n<20;n++){
        for(const [x,to,target,state] of route){
          const id=++swipes;
          for(const [kind,px] of [["touchstart",x],["touchmove",to],["touchend",to]])
            fire(kind,px,220,target,id);
          await frame();
          const title=state==="left", tools=state==="preview"||state==="full";
          const check=()=>marked("sidebar-open")===title&&marked("rightbar-open")===tools&&
            !marked("drawer-dragging")&&!marked("right-dragging")&&marked("right-expanded")===(state==="full")&&
            app.hasAttribute("data-sidebar-collapsed")!==title&&
            q('[data-sidebar-right-session="current"]').hasAttribute("data-sidebar-right-open")===tools;
          for(let retry=0;retry<3&&!check();retry++)await frame();
          const hit=document.elementFromPoint(state==="left"?145:widthAtRest(state),220);
          if(!check()||!hit?.closest(tools?"[data-rightbar-col]":title?side:main)){
            mismatch.push({id,state,hit:hit?.outerHTML.slice(0,75),actual:[...document.documentElement.attributes]
              .map(attr=>attr.name.split("wide-fold-ux-")[1]).filter(v=>v&&/dragging|open|expanded/.test(v))});
            break;
          }
        }
        if(mismatch.length) break;
      }
      function widthAtRest(state){return state==="rest"?w/2:w-120;}
      hidden.remove();
      return {mismatch,swipes,switches:calls.length,buttons:document.querySelectorAll(".wfu-tool-size-slot").length};
    });
    assert.deepEqual(stress,{mismatch:[],swipes:120,switches:40,buttons:0});
    assert.deepEqual(p.errors,[]);
    console.log("✓",width,"px · 120 次交替滑动逐次验证落点和点击命中，每轮只开关工具一次");
    await p.close();
  }

  const p=await setup(b,{width:790,height:605});
  await mountTools(p,true);
  const center="[data-layout-center-col]",left='[data-cx-region="sidebar"]',right="#tool-content";
  const awaitLeft=async open=>{
    await p.waitForFunction(open=>marked("sidebar-open")===open&&!marked("drawer-dragging")&&
      app.hasAttribute("data-sidebar-collapsed")!==open,open,{timeout:2200});
    await frame(p);
    assert.deepEqual(p.errors,[]);
  };
  for(const [selector,x,end,side] of [[center,55,249,"left"],[center,680,454,"right"]]){
    const state=async open=>side==="left"?awaitLeft(open):settled(p,Number(open));
    await p.evaluate(({selector,x,end,side})=>{
      fire("touchstart",x,190,selector);fire("touchmove",end,190,selector);fire("touchend",end,190,selector);
      const panel=q(side==="left"?'[class*="_sidebarCol_"], [data-phone-drawer]':'[data-rightbar-col]');
      panel.getAnimations().forEach(a=>a.cancel());
    },{selector,x,end,side});
    await state(true);
    await p.evaluate(side=>{
      fire("touchstart",side==="left"?302:460);
      fire("touchmove",side==="left"?94:681);
      fire("touchend",side==="left"?94:681);
      q(side==="left"?'[class*="_sidebarCol_"], [data-phone-drawer]':'[data-rightbar-col]').getAnimations().forEach(a=>a.pause());
    },side);
    await state(false);
    for(const event of ["blur","pagehide","touchcancel","missing"]) {
      await p.evaluate(({event,x,end,selector})=>{
        fire("touchstart",x,190,selector);fire("touchmove",end,190,selector);
        if(event==="missing")q(selector).dispatchEvent(new TouchEvent("touchend",{bubbles:true}));
        else if(event==="touchcancel")fire(event,end,190,selector);
        else window.dispatchEvent(new Event(event));
      },{event,x,end,selector});
      if(process.env.WFU_INTERRUPTS_ONLY) {
        await frame(p,6);
        console.log(side,event,await p.evaluate(()=>[marked("sidebar-open"),app.hasAttribute("data-sidebar-collapsed"),
          marked("drawer-dragging"),marked("rightbar-open"),marked("right-dragging"),calls.slice(-4)]));
      }
      await state(false);
    }
    await p.evaluate(({x,end,selector})=>{
      const el=q(selector);
      el.addEventListener("touchend",e=>e.stopPropagation(),{once:true});
      fire("touchstart",x,190,selector);fire("touchmove",end,190,selector);fire("touchend",end,190,selector);
    },{x,end,selector});
    await state(true);
    await p.keyboard.press("Escape");
    await state(false);
    console.log("✓",side,"· 动画被取消或暂停、切后台、空结束事件及子组件吞掉松手事件后仍可开合");
  }
  await gesture(p,55,302); await awaitLeft(true);
  await p.evaluate(()=>{
    fire("touchstart",288);fire("touchmove",85);fire("touchend",85);
    fire("touchstart",660);fire("touchmove",430);fire("touchend",430);
  });
  await settled(p,1);
  await awaitLeft(false);
  await p.evaluate(()=>{
    fire("touchstart",433,180,"#tool-content");fire("touchmove",658,180,"#tool-content");fire("touchend",658,180,"#tool-content");
    fire("touchstart",60);fire("touchmove",280);fire("touchend",280);
  });
  await awaitLeft(true);
  assert.equal(await p.evaluate(()=>marked("rightbar-open")||marked("right-dragging")),false);
  await gesture(p,273,11,left);await awaitLeft(false);
  await gesture(p,668,388);await settled(p,1);
  await gesture(p,714,15,right);await settled(p,2);
  await p.evaluate(()=>{
    const el=q('[data-sidebar-right-session="current"]');
    fire("touchstart",45,190,"#tool-content");fire("touchmove",190,190,"#tool-content");
    el.dataset.sidebarRightSession="other";
  });
  await frame(p,4);
  assert.ok(await p.evaluate(()=>!marked("right-expanded")&&!marked("right-dragging")));
  await p.evaluate(()=>{q('[data-sidebar-right-session="other"]').dataset.sidebarRightSession="current";setTools(false)});
  await settled(p,0);
  console.log("✓ 同帧先关左再开右、先关右再开左，拖动中换会话清掉全屏状态");
  await p.close();
} finally {await b.close()}
