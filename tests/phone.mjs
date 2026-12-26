import {launch,setup,fitTouchWindow,frame} from "./browser.mjs";
import assert from "node:assert/strict";

const browser=await launch();
try{
  const p=await setup(browser,{width:390,height:620});
  await fitTouchWindow(p);
  const toggle=p.locator('[data-rail-action="sidebar"]');
  const waitOpen=async open=>{
    await p.waitForFunction(open=>{
      const stage=q("[data-phone-stage]"),sheet=q("[data-phone-drawer]");
      return app.hasAttribute("data-sidebar-collapsed")!==open&&sheet.hasAttribute("data-open")===open&&
        !marked("drawer-dragging")&&!stage.getAnimations().length&&sheet.inert!==open&&
        (stage.dataset.phoneStageActive==="left")===open;
    },open,{timeout:2400});
    await frame(p,2);
    assert.deepEqual(p.errors,[]);
  };
  await toggle.tap();
  await waitOpen(true);
  const body='[data-phone-sidebar-content]';
  const slide=async (x,y,type="touchend")=>p.evaluate(async({x,y,body,type})=>{
    const stage=q("[data-phone-stage]");
    const pos=()=>new DOMMatrixReadOnly(getComputedStyle(stage).transform).m41;
    const start=pos();
    fire("touchstart",265,305,body);
    fire("touchmove",x,y,body);
    await new Promise(requestAnimationFrame);
    const held=pos();
    fire(type,x,y,body);
    await new Promise(requestAnimationFrame);
    const end=pos();
    return {start,held,end};
  },{x,y,body,type});
  const down=await slide(263,125);
  assert.ok(Math.abs(down.start-down.held)<1);
  await waitOpen(true);
  const cancel=await slide(40,305,"touchcancel");
  assert.ok(Math.abs(cancel.start-cancel.held-225)<1);
  await waitOpen(true);
  const close=await slide(39,305);
  console.log("phone drawer body",JSON.stringify(close));
  assert.ok(Math.abs(close.start-close.held-226)<1&&close.end<=close.held+1);
  await waitOpen(false);
  console.log("✓ 外屏左栏列表内拖动和松手续接，取消回到原位，纵向滑动不触发关闭");
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.evaluate(()=>{
    fire("touchstart",36,190,".wfu-duo-rail");fire("touchmove",302,190,".wfu-duo-rail");fire("touchend",302,190,".wfu-duo-rail");
  });
  await waitOpen(true);
  await slide(35,305);await waitOpen(false);
  await toggle.tap();await waitOpen(true);
  await p.touchscreen.tap(361,270);await waitOpen(false);
  console.log("✓ 外屏从 Duo 侧轨起滑、列表内返回、再点按钮和原生遮罩，减少动态效果可用");
  await p.close();

  const tablet=await setup(browser);
  await tablet.evaluate(()=>{
    const wrap=document.createElement("div");
    wrap.id="protected";
    q("[data-layout-center-col]").append(wrap);
    for(const attr of ["data-ui-card-wrapper","data-ui-card","data-summary-island-action","data-input-scroll","data-sidebar-terminal","data-dockkit-strip-tabs"]){
      wrap.setAttribute(attr,"");
      fire("touchstart",100,200,"#protected");fire("touchmove",345,200,"#protected");fire("touchend",345,200,"#protected");
      if(marked("drawer-dragging"))throw Error(attr+" swallowed the drag");
      wrap.removeAttribute(attr);
    }
    wrap.remove();
  });
  await frame(tablet,4);
  assert.equal(await tablet.evaluate(()=>marked("sidebar-open")),false);
  assert.deepEqual(tablet.errors,[]);
  console.log("✓ 插件手势避让新版交互卡片、摘要操作、编辑器、终端和 Dock 标签栏");
}finally{await browser.close()}
