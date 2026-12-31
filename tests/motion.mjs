import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";

const b=await launch();
const before=Boolean(process.env.WFU_BASELINE);
try {
  const p=await setup(b);
  const sample=await p.evaluate(async()=>{
    const panel=q('[class*="_sidebarCol_"], [data-phone-drawer]');
    const x=()=>panel.getBoundingClientRect().right;
    fire("touchstart",80);
    q("[data-layout-center-col]").dispatchEvent(new PointerEvent("pointermove",{
      bubbles:true,cancelable:true,isPrimary:true,pointerType:"touch",pointerId:3,clientX:86,clientY:210,
    }));
    const first=x();
    q("[data-layout-center-col]").dispatchEvent(new PointerEvent("pointercancel",{bubbles:true,pointerId:3}));
    fire("touchmove",248);
    await new Promise(requestAnimationFrame);
    const nextFrame=x();
    await new Promise(r=>setTimeout(r,120));
    const held=x();
    fire("touchend",248);
    const anim=panel.getAnimations().find(a=>a.constructor===Animation);
    anim.pause();
    const {duration,easing}=anim.effect.getTiming();
    const positions=Array.from({length:9},(_,i)=>{
      anim.currentTime=duration*i/8;
      return Math.round(x()*100)/100;
    });
    const distances=positions.slice(1).map((px,i)=>+(px-positions[i]).toFixed(2));
    anim.finish();
    return {first,nextFrame,held,duration,easing,positions,distances,
      peakRatio:Math.max(...distances)/((positions.at(-1)-positions[0])/8)};
  });
  console.log("motion samples",JSON.stringify(sample));
  if(!before){
    assert.ok(Math.abs(sample.first-6)<0.5);
    assert.ok(Math.abs(sample.held-168)<0.5&&Math.abs(sample.nextFrame-168)<0.5);
    assert.ok(sample.duration<=105&&sample.peakRatio<1.35&&sample.distances.every(d=>d>0));
    console.log("✓ 首个 6px 位移直接响应，分段位移持续同向，速度峰值低于平均值的 1.35 倍");
  }
  await frame(p,3);
  const closing=await p.evaluate(()=>{
    q('.wfu-sidebar-scrim').click();
    const anim=q('[class*="_sidebarCol_"], [data-phone-drawer]').getAnimations()[0];
    return anim?.effect.getTiming().duration;
  });
  console.log("close duration",closing);
  if(!before)assert.ok(closing<=145);
  await p.close();

  const phone=await setup(b,{width:390,height:620});
  await fitTouchWindow(phone);
  const native=await phone.evaluate(async()=>{
    q('[data-rail-action="sidebar"]').click();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return ['[data-phone-stage]','[data-phone-drawer]','[class*="_phoneBackdrop_"]'].map(s=>{
      const anim=q(s).getAnimations().find(a=>a.constructor===Animation);
      return anim&&[anim.effect.getTiming().duration,anim.effect.getTiming().easing];
    });
  });
  console.log("native phone drawer",JSON.stringify(native));
  if(!before){
    const spring=native[0]?.[1]?.startsWith("linear(");
    assert.ok(native.every(s=>s&&s[0]>0&&s[0]<=(spring?380:170)&&s[0]===native[0][0]&&s[1]===native[0][1]));
    console.log("✓ 外屏左栏、主屏和遮罩同步，"+(spring?"保留新版原生弹簧曲线":"缩短旧版滑行"));
  }
  // The offline shell provides this real sheet and grab handle without
  // requiring a user account. Open it for gesture checks, never submit.
  await phone.locator('[class*="_panelList_"] button').filter({hasText:"定时任务"}).first().tap({timeout:3000});
  await phone.getByText("新建定时任务",{exact:true}).first().tap({timeout:3000});
  await phone.waitForSelector('[data-bottom-sheet]',{timeout:2000});
  const timing=await phone.evaluate(()=>getComputedStyle(q('[data-bottom-sheet]')).animationDuration);
  console.log("sheet entry",timing);
  if(!before)assert.ok(parseFloat(timing)<=0.15);
  await phone.waitForTimeout(350);
  const drag=async (dy,cancel=false)=>phone.evaluate(async({dy,cancel})=>{
    const handle=q('[class*="_handleZone_"]');
    const sheet=q('[data-bottom-sheet]');
    const pos=()=>sheet.getBoundingClientRect().top;
    const emit=(type,y)=>handle.dispatchEvent(new PointerEvent(type,{
      pointerId:11,pointerType:"touch",bubbles:true,cancelable:true,isPrimary:true,button:0,clientX:150,clientY:y,
    }));
    const start=pos();
    emit('pointerdown',40);emit('pointermove',40+dy);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const held=pos()-start;
    emit(cancel?'pointercancel':'pointerup',40+dy);
    await new Promise(requestAnimationFrame);
    const release=pos()-start;
    const anim=sheet.getAnimations().find(a=>a.constructor===Animation);
    const duration=anim?.effect.getTiming().duration;
    if(anim)await anim.finished.catch(()=>{});
    return {held,release,duration,leaving:!!sheet.closest('[data-leaving="true"]'),end:pos()-start};
  },{dy,cancel});
  for(const [dy,cancel] of [[36,false],[90,true],[110,false]]){
    const s=await drag(dy,cancel);
    console.log("sheet",dy,cancel,JSON.stringify(s));
    if(!before){
      assert.ok(Math.abs(s.held-dy)<1&&Math.abs(s.release-dy)<1);
      assert.ok(s.duration<=120);
      if(cancel||dy<64)assert.ok(!s.leaving&&Math.abs(s.end)<1);
      else await phone.waitForSelector('[data-bottom-sheet]',{state:'detached',timeout:1500});
    }
    await phone.waitForTimeout(180);
  }
  assert.deepEqual(phone.errors,[]);
  if(!before)console.log("✓ 宿主底部面板短拖回弹、系统取消和拖动关闭都从松手位置继续");
}finally{await b.close()}
