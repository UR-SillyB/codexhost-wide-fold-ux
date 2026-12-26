// Optional integration check. Read the matching official motion modules from
// a separate checkout. Neither the host source nor its assets ship in the ZIP.
import {setup,launch,frame,fitTouchWindow} from "./browser.mjs";
import {mountTools} from "./tools-panel.mjs";
import {stripTypeScriptTypes} from "node:module";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const layout=process.env.CODEXHOST_LAYOUT_SRC;
if(!layout)throw Error("Set CODEXHOST_LAYOUT_SRC to the matching ui-layout/src/client directory");
const source=["phone-sidebar-swipe","phone-stage-coordinator","phone-rightbar-motion"].map(name=>
  stripTypeScriptTypes(fs.readFileSync(path.join(layout,name+".ts"),"utf8"),{mode:"strip"})
    .replace(/^import .*?from [^;]+;/gms,"").replace(/^export /gm,"")).join("\n");

const b=await launch();
try{
  const p=await setup(b,{width:390,height:620});
  await fitTouchWindow(p);
  await mountTools(p,true);
  await p.addScriptTag({content:"(()=>{const PHONE_BREAKPOINT=640;"+source+";window.mountNativeSwipe=bindPhoneRightbarMotion;})()"});
  await p.evaluate(()=>{
    const el=q('[data-sidebar-right-session="current"]');
    const host=q('[data-dockkit-host="dock"]');
    const open=q("[data-sidebar-right-expand]");
    open.style.cssText="position:absolute;top:0";
    const navigation=mountNativeSwipe(app,{element:el,expanded:false,paint:(x,shown)=>{
      el.setAttribute("data-sidebar-right-phone-motion","");
      el.style.setProperty("--dsh-rightbar-phone-visibility",shown?"visible":"hidden");
      host.style.opacity=shown?"1":"0";
      host.style.transform=shown?"translateX("+x+"px)":"translateX(110%)";
    },onExpandedChange:on=>{calls.push(on);setTools(on)}},q('[data-phone-stage]'),q('[class*="_phoneBackdrop_"]'));
    window.setTools=on=>{
      el.toggleAttribute("data-sidebar-right-open",on);
      el.setAttribute("aria-hidden",String(!on));
      app.toggleAttribute("data-rightbar-fullscreen",on);
      open.disabled=on;
      navigation.setExpanded(on);
    };
    window.track=()=>{
      const r=host.getBoundingClientRect();
      return {
        owner:q("[data-phone-stage]").dataset.phoneStageActive||"none",
        left:!app.hasAttribute("data-sidebar-collapsed"),
        right:marked("rightbar-open"), full:marked("right-expanded"),
        moving:marked("right-dragging")||marked("drawer-dragging"),
        width:Math.round(r.width),
        hit:!!document.elementFromPoint(208,350)?.closest("[data-rightbar-col]"),
      };
    };
  });
  await frame(p,5);
  const c=await p.context().newCDPSession(p);
  let count=0;
  const swipe=async (a,z,phase,rapid)=>{
    const xs=[0,.07,.17,.38,.67,.8,1].map(t=>Math.round(a+t*(z-a)));
    const id=++count;
    for(const [i,x] of [...xs,null].entries()){
      await c.send("Input.dispatchTouchEvent",{type:i===0?"touchStart":x===null?"touchEnd":"touchMove",touchPoints:x===null?[]:[{id,x,y:350}]});
    }
    await frame(p,2);
    const info=await p.evaluate(()=>track());
    const diagnostic=JSON.stringify({count,phase,rapid,info});
    const right=phase==="preview"||phase==="full";
    assert.equal(info.left,phase==="left",diagnostic);
    assert.equal(info.right,right,diagnostic);
    assert.equal(info.full,phase==="full",diagnostic);
    assert.equal(info.moving,false,diagnostic);
    assert.equal(info.width,phase==="full"?390:320,diagnostic);
    if(right)assert.equal(info.hit,true,diagnostic);
    if(!rapid){
      await p.waitForFunction(phase=>{
        const s=track();
        const owner=phase==="rest"?"none":phase==="left"?"left":"right";
        return s.owner===owner&&!q("[data-phone-stage]").getAnimations().length;
      },phase,{timeout:1900});
    }
    assert.deepEqual(p.errors,[]);
  };
  const loops=Number(process.env.WFU_PHONE_LOOPS)||6;
  for(let i=0;i<loops;i++){
    const rapid=i%3!==0;
    await swipe(356,38,"preview",rapid);
    await swipe(344,76,"full",rapid);
    await swipe(55,354,"preview",rapid);
    await swipe(102,366,"rest",rapid);
    await swipe(88,336,"left",rapid);
    await swipe(rapid?363:271,12,"rest",rapid);
    const log=await p.evaluate(()=>calls);
    assert.deepEqual(log,Array.from({length:2*(i+1)},(_,n)=>n%2===0));
  }
  await p.waitForFunction(()=>track().owner==="none"&&!track().hit&&!track().moving,null,{timeout:2300});
  await c.detach();
  await p.close();
  console.log("✓ 官方手机右栏手势模块 + 宿主左栏 ·",count,"次浏览器触摸，",loops,"轮预览、全屏、逐级返回和换边，每轮只通知宿主一对开关事件");
}finally{await b.close()}
