import {frame} from "./browser.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Tools normally need a connected session. Use the installed stylesheet and
// model the same attributes, including a retained (hidden) session and the
// phone's zero-width grid track. Do not open a live session.
const assets=path.join(process.env.CODEXHOST_WEB || "/Applications/codexhost.app/Contents/Resources/app/web","assets");
const style=fs.readdirSync(assets).find(name=>name.endsWith(".css")&&
  fs.readFileSync(path.join(assets,name),"utf8").includes("[data-sidebar-right-phone-motion]"));
const panelClass=style&&fs.readFileSync(path.join(assets,style),"utf8").match(/\.(_panel_\w+_\d+)\[data-sidebar-right-panel=/)?.[1];
async function mountTools(p,fullscreen) {
  if(style)await p.addStyleTag({url:"/assets/"+style});
  await p.evaluate(({fullscreen,panelClass})=>{
    const col=q("[data-rightbar-col]");
    const stage=q("[data-phone-stage]");
    const open=document.createElement("button");
    open.dataset.sidebarRightExpand="true";
    open.textContent="工具";
    q("[data-layout-center-col]").append(open);
    const wrapper=document.createElement("div");
    wrapper.hidden=true;
    wrapper.innerHTML='<div data-sidebar-right-panel="push" data-sidebar-right-session="previous" data-sidebar-right-open><button data-sidebar-right-toggle></button></div>';
    col.append(wrapper);
    const panel=document.createElement("div");
    panel.className=panelClass||"test-tools";
    panel.dataset.sidebarRightSession="current";
    panel.dataset.sidebarRightPanel=fullscreen?"fullscreen":"push";
    panel.style.cssText="position:absolute;inset:0 0 0 auto;width:100vw;--dsh-sidebar-width:100vw";
    panel.innerHTML='<div data-dockkit-host="dock" data-sidebar-right-motion-target style="position:absolute;inset:0;background:#f8f9fa;pointer-events:auto;transform:translateX(100vw);opacity:0"><div data-dockkit-strip-chrome style="display:flex;justify-content:end;align-items:center"><button data-sidebar-right-mode="fullscreen">展开</button><button data-sidebar-right-toggle>收起</button></div><div id="tool-content" style="height:85%;padding:12px">项目文件</div></div>';
    const close=panel.querySelector("[data-sidebar-right-toggle]");
    window.calls=[];
    window.setTools=on=>{
      panel.toggleAttribute("data-sidebar-right-open",on);
      panel.setAttribute("aria-hidden",String(!on));
      app.toggleAttribute("data-rightbar-fullscreen",on&&fullscreen);
      app.toggleAttribute("data-rightbar-collapsed",!on||app.hasAttribute("data-phone"));
      if(app.hasAttribute("data-phone")){
        if(on)stage.dataset.phoneStageActive="right";else delete stage.dataset.phoneStageActive;
        stage.style.transform=on?"translateX(-94px)":"";
        panel.toggleAttribute("data-sidebar-right-phone-motion",on);
      }
      open.disabled=on;
    };
    open.onclick=()=>{calls.push("open");setTools(true)};
    close.onclick=()=>{calls.push("close");setTools(false)};
    col.append(panel);
    setTools(false);
  },{fullscreen,panelClass});
  await frame(p,3);
}
async function settled(p,phase) {
  await p.waitForFunction(phase=>!marked("right-dragging")&&marked("rightbar-open")===(phase>0)&&
    marked("right-expanded")===(phase===2),phase,{timeout:2500});
  await frame(p,2);
  const metrics=await p.evaluate(()=>{
    const col=q("[data-rightbar-col]");
    const panel=q('[data-sidebar-right-session="current"]');
    const main=q("[data-layout-center-col]");
    const rect=col.getBoundingClientRect();
    const r=panel.getBoundingClientRect();
    const content=q("#tool-content");
    const hit=(x,y)=>document.elementFromPoint(x,y);
    return {
      w:innerWidth,left:rect.x,width:rect.width,panelWidth:r.width,
      mainWidth:main.getBoundingClientRect().width,screen:innerWidth-main.getBoundingClientRect().x,
      hit:content.contains(hit(innerWidth-30,138)),
      scrim:hit(20,150)?.classList.contains("wfu-sidebar-scrim"),
      opacity:getComputedStyle(content.parentElement).opacity,
      on:panel.hasAttribute("data-sidebar-right-open"),
      active:marked("overlay-rightbar"),calls,stage:getComputedStyle(q("[data-phone-stage]")).transform,
    };
  });
  const width=phase===2?metrics.w:phase===1?Math.min(360,Math.round(metrics.w*0.82)):0;
  const closedOffscreen = phase===0 && (Math.abs(metrics.width)<1 || (metrics.opacity==="0" && !metrics.hit));
  assert.ok(metrics.on===(phase>0)&&metrics.active&&(phase===0 ? closedOffscreen : Math.abs(metrics.width-width)<1)&&
    (!phase||Math.abs(metrics.left+width-metrics.w)<1&&Math.abs(metrics.panelWidth-width)<1&&
    metrics.hit&&metrics.opacity==="1"&&metrics.stage==="none")&&
    (phase===1?metrics.scrim:!metrics.scrim),JSON.stringify({phase,metrics}));
  assert.deepEqual(p.errors,[]);
  return metrics;
}
const gesture=(p,x,end,selector="[data-layout-center-col]",cancel=false)=>p.evaluate(({x,end,selector,cancel})=>{
  fire("touchstart",x,180,selector);
  fire("touchmove",end,180,selector);
  fire(cancel?"touchcancel":"touchend",end,180,selector);
},{x,end,selector,cancel});

export {mountTools, settled, gesture};
