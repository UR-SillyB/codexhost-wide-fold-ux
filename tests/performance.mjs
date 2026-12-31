import {launch, setup, frame} from "./browser.mjs";
import assert from "node:assert/strict";
const browser=await launch();
try{
  const p=await setup(browser);
  const cdp=await p.context().newCDPSession(p);
  await cdp.send("Performance.enable");
  const sample=async()=>Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(({name,value})=>[name,value]));
  await p.evaluate(()=>{
    fire("touchstart",60);
    fire("touchmove",80);
  });
  await p.waitForFunction(()=>marked("drawer-dragging")&&marked("sidebar-open")&&!app.hasAttribute("data-animating"),null,{timeout:3500});
  await frame(p,3);
  const before=await sample();
  const result=await p.evaluate(async()=>{
    const panel=q('[class*="_sidebarCol_"], [data-phone-drawer]');
    const styleNodes=[...document.querySelectorAll("style[data-wide-fold-ux]")];
    const appMarks=()=>document.documentElement.getAttributeNames().filter(n=>n.startsWith('data-cx-ext-wide-fold-ux-')).join("|");
    const marks=appMarks();
    let rewrites=0;
    const mo=new MutationObserver(records=>rewrites+=records.length);
    for(const el of styleNodes)mo.observe(el,{childList:true,subtree:true,characterData:true});
    const count=120;
    const anim=panel.getAnimations()[0];
    const descriptor=Object.getOwnPropertyDescriptor(Animation.prototype,"currentTime");
    let writes=0;
    Object.defineProperty(Animation.prototype,"currentTime",{...descriptor,set(t){
      if(this===anim) writes++;
      descriptor.set.call(this,t);
    }});
    let maxDelta=0;
    for(let i=0;i<count;i++) {
      const x=80+(i<=60?i:120-i)*4;
      fire("touchmove",x);
      if (i%4===3) {
        await new Promise(requestAnimationFrame);
        maxDelta=Math.max(maxDelta,Math.abs(panel.getBoundingClientRect().right-(x-60)));
      }
    }
    mo.disconnect();
    Object.defineProperty(Animation.prototype,"currentTime",descriptor);
    return {writes,moves:count,frames:count/4,rewrites,maxDelta,stableMarks:marks===appMarks(),sameAnimation:panel.getAnimations()[0]===anim};
  });
  const after=await sample();
  console.log({...result,layoutCount:after.LayoutCount-before.LayoutCount,recalcStyleCount:after.RecalcStyleCount-before.RecalcStyleCount});
  if (!process.env.WFU_BASELINE) assert.ok(result.writes<=result.frames);
  assert.equal(result.rewrites,0);
  assert.equal(result.stableMarks,true);
  assert.equal(result.sameAnimation,true);
  assert.ok(result.maxDelta<1);
  assert.deepEqual(p.errors,[]);
  await p.evaluate(()=>{fire("touchcancel",84);dispose()});
}finally{await browser.close()}
