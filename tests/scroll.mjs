import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import {mountTranscript} from "./transcript.mjs";
import assert from "node:assert/strict";

const browser=await launch();
const baseline=Boolean(process.env.WFU_BASELINE);
let checks=0;
function check(condition,name,detail) {
  if (!baseline) assert.ok(condition, name+" "+JSON.stringify(detail));
  console.log(condition?"✓":"·",name,detail??"");
  checks++;
}

// Use Chromium's touch path as well as synthetic events. Pause before release
// to limit fling velocity when measuring the scroller that received the touch.
async function drag(page, from, to, x=370) {
  const cdp=await page.context().newCDPSession(page);
  const send=(type,y)=>cdp.send("Input.dispatchTouchEvent",{
    type,touchPoints:y==null?[]:[{x,y,id:0,radiusX:4,radiusY:4}],
  });
  try{
    await send("touchStart",from);
    for(let i=1;i<=10;i++)await send("touchMove",Math.round(from+(to-from)*i/10));
    await page.waitForTimeout(105);
    await send("touchEnd");
    await frame(page,4);
  }finally{await cdp.detach()}
}

function touchReads() {
  let reads=0,scans=0;
  const restores=[];
  const original=document.querySelector;
  try{
    for (const key of ["scrollWidth","clientWidth"]) {
      const d=Object.getOwnPropertyDescriptor(Element.prototype,key);
      Object.defineProperty(Element.prototype,key,{...d,get(){reads++;return d.get.call(this)}});
      restores.push(()=>Object.defineProperty(Element.prototype,key,d));
    }
    document.querySelector=function(selector){
      if(selector!=="[data-conversation-scroll-host]")scans++;
      return original.call(this,selector);
    };
    for(let i=0;i<40;i++){
      for(const [kind,x,y] of [["touchstart",180,336],["touchmove",182,300],["touchmove",182,220],["touchend",182,210]]){
        fire(kind,x,y,"[data-conversation-scroll-host]");
      }
    }
    return {swipes:40,reads,scans};
  }finally{
    restores.forEach(restore=>restore());
    document.querySelector=original;
  }
}

async function readJumps(){
  const el=q("#transcript"), initialHeight=el.scrollHeight;
  const positions=[5000,600,7000,3300,2300,1300,4500,1700,5400];
  let drift=0,maxRangeChange=0;
  for(const offset of positions){
    el.scrollTop=offset;
    const first=[...el.querySelectorAll("[data-index]")].find(row=>row.getBoundingClientRect().bottom>95);
    const top=first.getBoundingClientRect().top;
    for(let f=0;f<4;f++){
      await new Promise(requestAnimationFrame);
      drift=Math.max(drift,Math.abs(first.getBoundingClientRect().top-top));
      maxRangeChange=Math.max(maxRangeChange,Math.abs(el.scrollHeight-initialHeight));
    }
  }
  return {positions:positions.length,initialHeight,drift:Math.round(drift*100)/100,maxRangeChange};
}

try{
  for(const virtual of [true,false]){
    const p=await setup(browser);
    await p.evaluate(mountTranscript,{virtual,rows:54});
    await frame(p,6);
    const stats=await p.evaluate(readJumps);
    check(stats.drift<1&&stats.maxRangeChange<=1,(virtual?"虚拟列表":"普通列表")+" · 快速上下反向滚动后已读段落位置稳定",stats);
    if(virtual){
      await fitTouchWindow(p);
      const reads=await p.evaluate(touchReads);
      check(reads.reads===0&&reads.scans===0,"纵向手势跳过宽度读取和文档扫描",reads);
      const end=await p.evaluate(()=>{
        const sc=q("#transcript"), panel=q("[data-conversation-scroll-host]");
        sc.scrollTop=sc.scrollHeight;
        return {height:sc.clientHeight,viewport:panel.clientHeight,
          gap:Math.round(q("[data-composer-seat]").getBoundingClientRect().top-q('[data-index="53"]').getBoundingClientRect().bottom)};
      });
      check(end.height===end.viewport&&Math.abs(end.gap-12)<=1,"滚动区域与宿主等高，末行保留 12px 间距",end);
      const anchor=await p.evaluate(()=>{q("#transcript").scrollTop=1800;return q("#transcript").scrollTop});
      await drag(p,380,100);
      const next=await p.evaluate(()=>q("#transcript").scrollTop);
      await drag(p,100,355);
      const last=await p.evaluate(()=>q("#transcript").scrollTop);
      check(next>anchor+100&&last<next-100&&await p.evaluate(()=>!marked("sidebar-open")&&!marked("rightbar-open")&&!q("[data-conversation-scroll-host]").scrollTop),"浏览器真实触摸通道双向滑动，不带出抽屉或外层滚动",{anchor,next,last});
      await p.evaluate(()=>{setLines(16);q("[data-input-scroll]").scrollTop=0;});
      await frame(p,5);
      const rect=await p.locator("[data-input-scroll]").boundingBox();
      const chatTop=await p.evaluate(()=>q("#transcript").scrollTop);
      await drag(p,Math.floor(rect.y+rect.height-10),Math.ceil(rect.y+10));
      const after=await p.evaluate(()=>({editor:q("[data-input-scroll]").scrollTop,chat:q("#transcript").scrollTop}));
      check(after.editor>25&&Math.abs(after.chat-chatTop)<1,"多行输入内部滚动不带动对话",after);
      await p.evaluate(()=>{q("[data-input-scroll]").scrollTop=100000;});
      await drag(p,Math.floor(rect.y+rect.height-10),Math.ceil(rect.y+10));
      check(await p.evaluate(position=>Math.abs(q("#transcript").scrollTop-position)<1,chatTop),"输入框滚到边界也不串滚");
      await p.evaluate(()=>{
        for(const type of ["touchstart","touchmove","touchend"])fire(type,type==="touchstart"?70:310,360,"[data-input-scroll]");
      });
      await frame(p,3);
      check(await p.evaluate(()=>!marked("drawer-dragging")&&!marked("sidebar-open")),"输入区边缘横划不触发抽屉");
    }
    assert.deepEqual(p.errors,[]);
    await p.close();
  }

  for (const [w,h,posture] of [[690,690,"inner-landscape"],[390,646,"outer-portrait"]]) {
    const p=await setup(browser,{width:w,height:h});
    await p.evaluate(mountTranscript,{virtual:true,lines:14});
    await frame(p,5);
    const measure=()=>p.evaluate(()=>{
      const rect=q('[data-index="9"]').getBoundingClientRect();
      return [marked('on'),marked('duo-rail'),marked('inner-landscape'),marked('outer-portrait'),
        rect.top,rect.width,q("[data-input-scroll]").offsetHeight,q('[data-primary-mode]').offsetHeight];
    });
    await p.evaluate(()=>q("#transcript").scrollTop=1620);
    const initial=await measure();
    const samples=[];
    for(const step of [36,76,57,0]){
      await p.setViewportSize({width:w,height:h+step});
      await p.evaluate(()=>sessionChanged());
      await frame(p,4);
      samples.push(await measure());
    }
    check(initial[0]&&initial[1]&&await p.evaluate(k=>marked(k),posture)&&samples.every(sample=>sample.every((v,i)=>typeof v==="number"?Math.abs(v-initial[i])<=0.05:v===initial[i])),
      w+"px · 模拟地址栏收放，阅读位置、侧轨和多行高度稳定",{initial,samples});
    assert.deepEqual(p.errors,[]);
    await p.close();
  }
  console.log(checks,"scroll checks completed");
} finally { await browser.close(); }
