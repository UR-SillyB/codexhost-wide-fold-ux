import {launch, setup, frame} from "./browser.mjs";
import assert from "node:assert/strict";
const browser=await launch();
let checks=0;
const ok=(state,msg)=>{
  assert.ok(state,msg);
  console.log("✓",msg);
  checks++;
};
async function settled(p, open, side="left") {
  await p.waitForFunction(({open,side})=>{
    const left=side==="left";
    return marked(left?"sidebar-open":"rightbar-open")===open &&
      app.hasAttribute(left?"data-sidebar-collapsed":"data-rightbar-collapsed")!==open &&
      !marked("drawer-dragging")&&!marked("right-dragging");
  },{open,side},{timeout:3000});
  await frame(p);
  assert.deepEqual(p.errors,[]);
}
const start = (p,x,dx) => p.evaluate(([x,dx])=>{
  fire("touchstart",x);
  fire("touchmove",x+dx);
},[x,dx]);
const end=(p,x,type="touchend")=>p.evaluate(([x,type])=>fire(type,x),[x,type]);
const pos=p=>p.evaluate(()=>q('[class*="_sidebarCol_"], [data-phone-drawer]').getBoundingClientRect().right);
const scrim=p=>p.evaluate(()=>Number(getComputedStyle(q('.wfu-sidebar-scrim')).opacity));
async function addRight(p) {
  // Right tools only exist in a connected conversation, model their native
  // toggle contract in the real column while keeping all services offline.
  await p.evaluate(()=>{
    const btn = document.createElement("button");
    btn.setAttribute("aria-label","打开右侧边栏");
    btn.onclick=()=>app.removeAttribute("data-rightbar-collapsed");
    q("[data-layout-center-col]").append(btn);
    const close = document.createElement("button");
    close.setAttribute("aria-label","关闭右侧边栏");
    close.onclick=()=>app.setAttribute("data-rightbar-collapsed","true");
    q("[data-rightbar-col]").append(close);
  });
}
try{
  const p=await setup(browser);
  await p.evaluate(()=>{
    fire("touchstart",120);
    fire("touchmove",129,226);
    fire("touchmove",130,234);
    fire("touchmove",240,240);
    fire("touchend",240,240);
  });
  await frame(p);
  ok(await pos(p)===0,"小步斜向滚动不触发抽屉");
  await p.evaluate(()=>{
    const block=document.createElement("pre");
    block.id="code";
    block.style.cssText="overflow-x:auto;width:150px;position:absolute;top:300px";
    block.textContent="abcdefghij".repeat(100);
    q('[data-layout-center-col]').append(block);
    fire("touchstart",50,310,"#code");
    fire("touchmove",270,310,"#code");
    fire("touchend",270,310,"#code");
    block.remove();
  });
  await frame(p);
  ok(await pos(p)===0,"横向代码块保留滚动");
  await start(p,90,370);
  await p.evaluate(()=>fire("touchmove",430));
  await frame(p);
  ok(Math.abs(await pos(p)-290)<1 && Math.abs(await scrim(p)-290/320)<0.01,"越界后反向 30px 立即回拖，遮罩同步");
  await end(p,430,"touchcancel");
  await settled(p,false);
  ok(await pos(p)===0,"取消打开恢复关闭");
  await start(p,90,36);
  await p.waitForTimeout(175);
  await end(p,126);
  await settled(p,false);
  ok(await pos(p)===0,"短滑后停顿不会带出旧速度");
  await start(p,90,151);
  await p.waitForTimeout(130);
  await end(p,241);
  await settled(p,false);
  ok(await pos(p)===0,"半程之前慢放收回");
  await start(p,90,169);
  await p.waitForTimeout(130);
  await end(p,259);
  await settled(p,true);
  ok(await pos(p)===320,"过半慢放打开");
  await start(p,310,-198);
  await frame(p);
  ok(Math.abs(await pos(p)-122)<1,"已开抽屉连续向左拖动");
  await end(p,112,"touchcancel");
  await settled(p,true);
  ok(await pos(p)===320,"取消收起恢复打开");
  await p.keyboard.press('Escape');
  await settled(p,false);
  await start(p,90,220);
  await end(p,310);
  await p.touchscreen.tap(590,285);
  await settled(p,false);
  ok(await pos(p)===0,"松手立即点遮罩，下一次触摸不会被吞");
  await p.evaluate(()=>{
    fire("touchstart",80);
    fire("touchmove",265);
    fire("touchend",265);
  });
  await p.waitForFunction(()=>marked("sidebar-open"));
  const takeover=await p.evaluate(()=>{
    const panel=q('[class*="_sidebarCol_"], [data-phone-drawer]');
    const x=panel.getBoundingClientRect().right;
    fire('touchstart',220);
    const tapped=panel.getBoundingClientRect().right;
    fire('touchmove',188);
    const after=panel.getBoundingClientRect().right;
    return [x,tapped,after];
  });
  ok(Math.abs(takeover[0]-takeover[1])<1 && Math.abs(takeover[0]-32-takeover[2])<1,"滑行中按下不跳帧，反向接管位移连续 "+takeover);
  await p.evaluate(()=>{fire("touchmove",5);fire("touchend",5)});
  await settled(p,false);
  await start(p,450,-150);
  await frame(p);
  ok(!await p.evaluate(()=>marked("right-dragging")),"没有右栏入口时不留遮罩");
  await end(p,300);
  await addRight(p);
  await start(p,520,-232);
  await frame(p);
  ok(await p.evaluate(()=>Math.abs(q("[data-rightbar-col]").getBoundingClientRect().left-innerWidth+232)<1),"右栏 1:1 跟手");
  await end(p,288);
  await settled(p,true,"right");
  ok(await p.evaluate(()=>q("[data-rightbar-col]").getBoundingClientRect().width===360),"保留 360px 右工具栏");
  await p.touchscreen.tap(160,235);
  await settled(p,false,"right");
  ok(await scrim(p)===0,"右栏关闭无残留遮罩");
  await start(p,120,205);
  await p.evaluate(()=>{
    const target=q("[data-layout-center-col]");
    const touches=[1,2].map(identifier=>new Touch({identifier,target,clientX:325,clientY:210}));
    target.dispatchEvent(new TouchEvent("touchstart",{touches,bubbles:true,changedTouches:touches.slice(1)}));
  });
  await settled(p,false);
  ok(await pos(p)===0,"双指接入取消单指手势");
  await p.evaluate(()=>configure({edgeSwipeDrawer:false}));
  await start(p,80,240);await end(p,320);
  await frame(p);
  ok(await pos(p)===0,"关闭侧滑设置后不拦截");
  await p.evaluate(()=>configure({edgeSwipeDrawer:true}));
  const cdp = await p.context().newCDPSession(p);
  for(const [i,x] of [130,135,140,147,159,201,247,313,367,null].entries()){
    await cdp.send("Input.dispatchTouchEvent",{
      type: i===0?"touchStart":x===null?"touchEnd":"touchMove",
      touchPoints:x===null?[]:[{x,y:340,id:1}],
    });
  }
  await settled(p,true);
  ok(await pos(p)===320,"Chrome 触摸输入分步拉开");
  await p.keyboard.press("Escape");
  await settled(p,false);
  await p.emulateMedia({reducedMotion:"reduce"});
  await start(p,60,215);
  await frame(p);
  ok(await p.evaluate(()=>getComputedStyle(q("[data-layout-center-col]")).transform==="none"),"减少动态效果时不移动聊天背景");
  await end(p,275);
  await settled(p,true);
  ok(await p.evaluate(()=>q('[class*="_sidebarCol_"], [data-phone-drawer]').getAnimations().length===0),"减少动态效果时不继续滑行");
  await p.keyboard.press("Escape");
  await settled(p,false);
  await p.close();
  const wide=await setup(browser,{width:890,height:610});
  await start(wide,60,103);
  await frame(wide);
  const checkSplit=async expected=>wide.evaluate(expected=>{
    const sidebar=q('[class*="_sidebarCol_"], [data-phone-drawer]').getBoundingClientRect();
    const main=q("[data-layout-center-col]").getBoundingClientRect();
    return [sidebar.right,main.left,main.width,expected];
  },expected);
  const middle=await checkSplit(103);
  ok(Math.abs(middle[0]-103)<1&&Math.abs(middle[1]-103)<1&&middle[2]===890,"宽屏分栏首段跟手拖动，聊天保持原宽 "+middle);
  await wide.evaluate(()=>{fire("touchmove",291);fire("touchend",291)});
  await settled(wide,true);
  const split=await checkSplit(304);
  ok(split[0]===304&&split[1]===304&&split[2]===586,"松手后分栏只切换一次宽度 "+split);
  await wide.evaluate(()=>{
    for(const [type,x] of [["touchstart",280],["touchmove",60],["touchend",60]])fire(type,x,180,'[data-cx-region="sidebar"]');
  });
  await settled(wide,false);
  ok(await pos(wide)===0,"从宽屏左侧分栏内向左滑可收起");
  await wide.locator('[data-rail-action="sidebar"]').tap();
  await settled(wide,true);
  await wide.locator('[data-rail-action="sidebar"]').tap();
  await settled(wide,false);
  ok(await pos(wide)===0,"宽屏侧轨按钮也可开合常驻分栏");
  await wide.close();
  const phone=await setup(browser,{width:390,height:560});
  await phone.locator('[data-rail-action="sidebar"]').tap();
  await settled(phone,true);
  await phone.waitForFunction(()=>q("[data-phone-drawer]").getBoundingClientRect().width===320, null, {timeout:2200});
  ok(await phone.evaluate(()=>q("[data-phone-drawer]").hasAttribute("data-open")&&q("[data-phone-drawer]").getBoundingClientRect().width===320),"外屏沿用宿主抽屉，预留点按区域");
  await phone.touchscreen.tap(370,315);
  await settled(phone,false);
  ok(!await phone.evaluate(()=>marked("drawer-dragging")),"外屏由原生遮罩关闭");
  await phone.close();
  console.log(checks,"gesture checks passed");
}finally{await browser.close()}
