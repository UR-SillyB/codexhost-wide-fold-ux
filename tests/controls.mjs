import {launch,setup,frame,fitTouchWindow} from "./browser.mjs";
import assert from "node:assert/strict";
import {mountTranscript} from "./transcript.mjs";

const browser=await launch();
let total=0;
async function check(p,name,fn,arg){
  await frame(p,3);
  const result=await p.evaluate(fn,arg);
  assert.equal(result,true,name+" "+JSON.stringify(result));
  assert.deepEqual(p.errors,[]);
  console.log("✓",name);
  total++;
}

function sizes([primary,secondary,icons,dock,rail]){
  const side=q('[data-cx-region="sidebar"]');
  const bounds=side.getBoundingClientRect();
  const errors=[];
  const expect=(el,width,height,glyph)=>{
    const r=el.getBoundingClientRect();
    const label=el.getAttribute("aria-label")||el.className;
    if(r.height!==height||r.width<width||(side.contains(el)&&(r.right>bounds.right+1||r.x<bounds.left-1))) {
      errors.push([label,r.x,r.y,r.width,r.height,width,height]);
    }
    if(glyph&&Math.abs(el.querySelector("svg").getBoundingClientRect().width-glyph)>0.2)errors.push([label,"icon",glyph]);
  };
  const small=[...side.querySelectorAll('[data-history-navigation] button,[class*="_toggle_bzoc2_"],[class*="_toggle_6lxy2_"],[class*="_toggle_1t1e0_"],[class*="_toggle_wn0gi_"],[class*="_sectionHeader_smt0v_"] button,[class*="_sectionHeader_5ysh_"] button,[class*="_sectionHeader_9fvwg_"] button,[class*="_sectionHeader_l9imt_"] button,[class*="_action_1lk9v_"],[class*="_addButton_w277e_"],[class*="_addButton_16qra_"],[class*="_footArea_"] [class*="_iconButton_"]')];
  const visible=small.filter(el=>el.getClientRects().length>0);
  const minVisible=app.hasAttribute("data-phone")?9:10;
  if(visible.length<minVisible)errors.push(["missing",visible.map(el=>el.ariaLabel)]);
  for(const el of visible)expect(el,secondary,secondary,icons);
  expect(side.querySelector('[class*="_newSession_"]'),120,primary,icons);
  for(const el of side.querySelectorAll('[class*="_panelRow_"]'))expect(el,side.querySelectorAll('[class*="_panelRow_"]').length>=5?36:44,dock,icons);
  for(const el of side.querySelectorAll('[class*="_footArea_"] button'))expect(el,secondary,secondary);
  for(const el of app.querySelectorAll('.wfu-rail-btn:not([hidden])'))expect(el,rail,rail);
  expect(q('[data-primary-mode]'),primary,primary,icons-2);
  for(const container of side.querySelectorAll('[class*="_logoRow_"], [class*="_sectionHeader_smt0v_"], [class*="_sectionHeader_5ysh_"], [class*="_sectionHeader_9fvwg_"], [class*="_sectionHeader_l9imt_"],[class*="_footArea_"],[class*="_panelList_"]')){
    const seen=[];
    for(const btn of container.querySelectorAll("button")){
      const rect=btn.getBoundingClientRect();
      if(!rect.width)continue;
      if(seen.some(r=>r.x<rect.right-0.2&&r.right>rect.x+0.2&&r.y<rect.bottom-0.2&&r.bottom>rect.y+0.2))
        errors.push(["overlap",btn.ariaLabel,rect]);
      seen.push(rect);
    }
  }
  return !errors.length||errors;
}

try{
  const p=await setup(browser,{width:850,height:600,reduced:true});
  await fitTouchWindow(p);
  await p.locator('[data-rail-action="sidebar"]').tap();
  await p.waitForFunction(()=>marked("sidebar-open")&&q('[data-history-navigation]'));
  await p.waitForTimeout(350);
  await check(p,"展开态 · 常用按钮 44px，侧栏 40px，快捷入口 52px",sizes,[44,40,20,52,44]);
  await check(p,"按钮和 18px 发送图标对齐，侧轨居中",()=>{
    const buttons=[q('[data-primary-mode]'),...app.querySelectorAll(".wfu-rail-btn:not([hidden])")];
    const errors=[];
    for(const btn of buttons){
      const r=btn.getBoundingClientRect(),g=btn.querySelector("svg").getBoundingClientRect();
      if(Math.abs(r.left+r.width/2-g.left-g.width/2)>1||Math.abs(r.top+r.height/2-g.top-g.height/2)>1)errors.push(btn.ariaLabel);
    }
    return !errors.length||errors;
  });
  await p.evaluate(()=>configure({compactDensity:"compact"}));
  await check(p,"紧凑档 · 38px 主按钮与 36px 辅助按钮互不遮挡",sizes,[38,36,18,46,40]);
  await p.evaluate(()=>configure({compactDensity:"comfortable",splitSidebarWidth:220}));
  await p.waitForTimeout(330);
  await check(p,"220px 窄分栏 · 大按钮和底部四个入口全部可用",sizes,[46,44,22,56,44]);
  await check(p,"窄分栏快捷入口保留完整标签，底部的按钮中心均可触摸",()=>{
    const side=q('[data-cx-region="sidebar"]');
    const labels=[...side.querySelectorAll('[class*="_panelTitle_"]')];
    const foot=[...side.querySelectorAll('[class*="_footArea_"] button')];
    const hit=el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    return ((labels.length===4||labels.length===5)&&labels.every(t=>t.offsetWidth>0&&t.scrollWidth<=t.clientWidth+1)&&(foot.length===4||foot.length===5)&&foot.every(hit))||
      {labels:labels.map(t=>[t.scrollWidth,t.clientWidth]),foot:foot.map(el=>[el.ariaLabel,hit(el)])};
  });
  const addedFifth=await p.evaluate(()=>{
    const panel=q('[class*="_panelList_"]');
    if(panel.querySelectorAll("button").length>=5)return false;
    const shortcut=panel.querySelector("button").cloneNode(true);
    shortcut.setAttribute("aria-label","更多");
    panel.append(shortcut);
    return true;
  });
  await check(p,"最窄分栏可放五个入口，不重叠或换行",()=>{
    const buttons=[...document.querySelectorAll('[class*="_panelList_"] button')];
    const rects=buttons.map(el=>el.getBoundingClientRect());
    const labels=buttons.map(el=>el.querySelector('[class*="_panelTitle_"]'));
    return rects.length===5&&rects.every(r=>r.width>=36&&r.y===rects[0].y&&r.right<220)&&
      labels.every(el=>el.offsetWidth&&el.clientHeight>=13&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1)||rects;
  });
  if(addedFifth)await p.evaluate(()=>q('[class*="_panelList_"]').lastElementChild.remove());
  await p.setViewportSize({width:850,height:235});
  await fitTouchWindow(p);
  await check(p,"235px 高 · 侧栏可滚动到工作区和设置，没有被截断",()=>{
    const side=q('[data-cx-region="sidebar"]');
    const list=side.querySelector('[class*="_list_smt0v_"], [class*="_list_5ysh_"], [class*="_list_9fvwg_"], [class*="_list_l9imt_"]');
    const newBtn=side.querySelector('[class*="_newSession_"]').getBoundingClientRect();
    const historyEl=side.querySelector("[data-history-navigation]");
    const history=historyEl?historyEl.getBoundingClientRect():null;
    side.scrollTop=side.scrollHeight;
    const settings=side.querySelector('[aria-label="设置"]');
    const r=settings.getBoundingClientRect();
    const hit=settings.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    return ((history?newBtn.right<=history.left+0.5:newBtn.right<=side.getBoundingClientRect().right)&&list.clientHeight>=40&&side.scrollTop>0&&r.bottom<=innerHeight&&hit)||
      {newBtn,history,height:list.clientHeight,top:side.scrollTop,r,hit};
  });
  await p.setViewportSize({width:850,height:600});
  await p.evaluate(()=>configure({compactDensity:"balanced",splitSidebarWidth:304}));
  await frame(p,6);
  await p.locator('[class*="_searchButton_smt0v_"], [class*="_searchButton_5ysh_"], [class*="_searchButton_9fvwg_"], [class*="_searchButton_l9imt_"]').first().tap({timeout:3000});
  await p.waitForTimeout(360);
  await check(p,"放大搜索按钮后，轻触打开并聚焦宿主搜索框",()=>{
    const input=document.activeElement, r=input.getBoundingClientRect();
    return (input.matches("input")&&input.placeholder.includes("搜索")&&r.width>140&&r.right<=innerWidth&&r.left>=0)||[input.className,r];
  });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
  await check(p,"关闭搜索后保留左侧分栏",()=>(app.hasAttribute("data-phone")||marked("sidebar-open"))&&!document.activeElement.matches('input'));
  await p.evaluate(mountTranscript,{rows:2,lines:1});
  await p.evaluate(()=>{
    const tail=document.createElement("div");
    tail.dataset.chatFlowKind="turn-tail";
    tail.innerHTML='<div class="_actions_y5zo1_5"><span class="_timeStart_y5zo1_15">09:20</span>'+
      ["复制","朗读","更多"].map(name=>'<button class="_action_y5zo1_5" aria-label="'+name+'"><svg></svg></button>').join("")+'</div>';
    q('[data-virtual-spacer="after"]').before(tail);
    const slot=document.createElement("div");
    slot.className="_toBottomSlot_ls7nf_403";
    slot.innerHTML='<button class="_toBottom_ls7nf_403" aria-label="回到底部"></button>';
    if(q('[data-composer-variant]').className.includes("_q7834_")||q('[data-composer-variant]').className.includes("_ayb7y_")||q('[data-composer-variant]').className.includes("_fana6_")){
      slot.className="_toBottomSlot_w9rso_349";
      slot.firstChild.className="_toBottom_w9rso_349";
    }else if(q('[data-composer-variant]').className.includes("_3dbeb_")){
      slot.className="_toBottomSlot_16lcz_389";
      slot.firstChild.className="_toBottom_16lcz_389";
    }
    q('[data-chat-virtualized]').append(slot);
  });
  await check(p,"回复操作不会压住末行，回到底部按钮位于输入框上方",()=>{
    const top=q('[data-index="1"]').getBoundingClientRect().bottom;
    const row=q('[data-chat-flow-kind="turn-tail"]').getBoundingClientRect();
    const jump=q('[class*="_toBottom_"]').getBoundingClientRect();
    const seat=q('[data-composer-seat]').getBoundingClientRect();
    return row.top>=top&&row.height>=44&&jump.height===44&&jump.width===44&&jump.bottom<=seat.top&&
      [...document.querySelectorAll('[data-chat-flow-kind="turn-tail"] button')].every(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=row.top&&r.bottom<=row.bottom&&r.height===44&&el.querySelector("svg").getBoundingClientRect().height===18;
      })||{top,row,jump,seat};
  });
  await p.close();
  const outer=await setup(browser,{width:390,height:560});
  await check(outer,"外屏仍使用 38px 发送键和 40px 侧轨按钮",()=>q('[data-primary-mode]').offsetHeight===38&&q('.wfu-rail-btn').offsetHeight===40);
  await outer.evaluate(()=>{
    const modes=q('[class*="_modes_"]');
    for (const text of ["工作环境","权限设置","指令"]){
      const btn=document.createElement("button");btn.textContent=text;modes.append(btn);
    }
    const controls=q('[class*="_standardControls_"]');
    const label=document.createElement("button");
    label.textContent="模型与推理强度";
    label.className="_trigger_l6n4n_10";
    controls.append(label);
  });
  await check(outer,"窄屏多工具横向滚动，发送键固定且标签保持单行",()=>{
    const wrap=q("[data-toolbar-scroll]"),send=q("[data-primary-mode]");
    const left=send.getBoundingClientRect().left;
    wrap.scrollLeft=wrap.scrollWidth;
    return wrap.scrollLeft>0&&send.getBoundingClientRect().left===left&&
      q('[data-composer-toolbar]').offsetHeight===40&&
      getComputedStyle(q('[class*="_trigger_l6n4n_"]')).whiteSpace==="nowrap"||[wrap.scrollLeft,left,wrap.scrollWidth];
  });
  await outer.close();
  console.log(total,"control checks passed");
}finally{await browser.close()}
