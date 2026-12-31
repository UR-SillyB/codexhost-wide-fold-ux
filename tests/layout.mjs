import assert from "node:assert/strict";
import {launch, setup, frame} from "./browser.mjs";

const browser = await launch();
let checks = 0;
async function check(page, label, fn, arg) {
  await frame(page, 3);
  const result = await page.evaluate(fn, arg);
  assert.equal(result, true, label + " " + JSON.stringify(result));
  assert.deepEqual(page.errors, []);
  console.log("✓", label);
  checks++;
}
async function picker(page) {
  // The disconnected shell has no model catalog. Supply the host menu structure
  // and deliberately request native replacement mode, even on a wide device.
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.id = "picker";
    el.className = "_menu_l6n4n_126 _modelOpen_l6n4n_593 _modelReplace_l6n4n_167";
    el.innerHTML = `<div class="_panel_l6n4n_138 _modelPanel_l6n4n_153" data-menu-material>
      <div class="_panelHeader_l6n4n_192"><button class="_backButton_l6n4n_179">‹</button>模型</div>
      <div class="_searchRow_l6n4n_320"><label class="_search_l6n4n_320"><input placeholder="搜索模型"></label></div>
      <div class="_groups_l6n4n_378">${Array.from({length:20},(_,i)=>'<div class="_modelRow_l6n4n_388"><button class="_option_l6n4n_398">模型 '+(i+1)+'</button></div>').join("")}</div>
    </div><div class="_panel_l6n4n_138 _thinkingPanel_l6n4n_175" data-menu-material>
    <div class="_panelHeader_l6n4n_192">推理强度</div>
    <div class="_thinkingOptions_l6n4n_187"><div style="height:350px">标准</div></div></div>`;
    document.body.append(el);
  });
  await frame(page);
}
const withinPicker = ({dual,side,above=false}) => {
  const a=q('#picker'), left=q('[class*="_thinkingPanel_"]').getBoundingClientRect(),
        right=q('[class*="_modelPanel_"]').getBoundingClientRect(), bar=q('.wfu-duo-rail').getBoundingClientRect();
  const safeLeft = side==="left" ? bar.right+7 : 7, safeRight = side==="right" ? bar.left-7 : innerWidth-7;
  const inside = r => r.x>=safeLeft && r.right<=safeRight && r.top>=7 && r.bottom<=innerHeight-7 && r.height>30;
  const nav = q('[class*="_backButton_"]').getBoundingClientRect().width > 0;
  const groups = q('[class*="_groups_"]');
  if (!inside(right) || !marked(dual?"mm-dual":"mm-replace",a) || nav===dual ||
      (dual ? !inside(left) || left.right > innerWidth/2-9 || right.left < innerWidth/2+9 : left.width>0) ||
      groups.clientHeight < 30 || groups.scrollHeight<=groups.clientHeight || (above&&!marked("mm-above",a))) {
    return {left:left.toJSON(),right:right.toJSON(),safeLeft,safeRight,nav,groups:groups.clientHeight,attrs:a.getAttributeNames()};
  }
  return true;
};
try {
  const p = await setup(browser,{accounts:4});
  await check(p,"展开内屏 · 发送键贴右，保留双环",()=>{
    const send = q('[data-primary-mode]').getBoundingClientRect(), card=q('[data-composer-card]').getBoundingClientRect();
    return card.right-send.right<=10 && q('.wfu-quota-btn[data-dual]')!==null && marked("duo-rail-left");
  });
  await picker(p);
  await check(p,"内屏双面板避开折痕",withinPicker,{dual:true,side:"left"});
  await p.evaluate(()=>configure({duoRailSide:"right"}));
  await check(p,"右侧轨双栏不被挤出",withinPicker,{dual:true,side:"right"});
  await p.setViewportSize({width:640,height:510});
  await check(p,"640px 单面板回退，保留返回键",withinPicker,{dual:false,side:"right"});
  await p.setViewportSize({width:390,height:560});
  await check(p,"折回外屏保留模型搜索与列表",withinPicker,{dual:false,side:"right"});
  await p.evaluate(()=>configure({duoRailSide:"left"}));
  await check(p,"外屏左轨安全区",withinPicker,{dual:false,side:"left"});
  await p.setViewportSize({width:320,height:195});
  await check(p,"超窄视口，键盘上方可滚动",withinPicker,{dual:false,side:"left"});
  await p.evaluate(()=>q("#picker").remove());
  await p.setViewportSize({width:390,height:560});
  await frame(p,4);
  await p.evaluate(()=>{
    const el=document.createElement("div");
    el.className="_portal_118aq_90";
    el.id="portal";
    el.style.cssText="width:450px;min-width:350px;left:56px;top:20px;height:120px;";
    document.body.append(el);
  });
  await check(p,"宽弹层重复布局时不解除限宽",async ()=>{
    for(let i=0;i<4;i++){
      dispatchEvent(new Event('resize'));
      await new Promise(requestAnimationFrame);
      const r=q('#portal').getBoundingClientRect();
      if(r.left<56||r.right>382) return r.toJSON();
    }
    return true;
  });
  await p.evaluate(()=>q('#portal').remove());
  await p.setViewportSize({width:790,height:235});
  await frame(p,4);
  await p.evaluate(()=>{
    for(const label of ["桌面截图","语音输入"]){
      const btn=document.createElement('button');
      btn.setAttribute("aria-label",label);
      q("[data-composer-toolbar]").append(btn);
    }
    window.configure({railComposerActions:true});
  });
  await check(p,"235px 高 · 五个侧轨操作与首个配额环均可点",()=>{
    const els = [...document.querySelectorAll('.wfu-rail-btn'),q('.wfu-quota-btn')];
    return els.every(el=>{
      const r=el.getBoundingClientRect();
      return r.height>=32&&r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }) || els.map(el=>el.getBoundingClientRect().toJSON());
  });
  await p.evaluate(()=>q(".wfu-quota-btn").click());
  await check(p,"配额详情限制在可见区域",()=>{
    const r=q(".wfu-quota-popover").getBoundingClientRect();
    return r.top>=0&&r.bottom<=innerHeight && q(".wfu-qp-list").scrollHeight>q(".wfu-qp-list").clientHeight;
  });
  await p.evaluate(()=>configure({duoRailMode:"off"}));
  await check(p,"切换侧轨时清理弹窗",()=>!q(".wfu-quota-popover")&&!marked("duo-rail"));
  await p.evaluate(()=>configure({duoRailMode:"duo-auto"}));
  await p.setViewportSize({width:839,height:580});
  await check(p,"839px 悬浮抽屉",()=>marked("overlay-sidebar"));
  await p.setViewportSize({width:840,height:580});
  await check(p,"跨越 1px 断点切换双栏",()=>marked("split-sidebar"));
  await p.evaluate(()=>q('[data-rail-action="sidebar"]').click());
  await p.waitForFunction(()=>marked("sidebar-open"));
  await check(p,"宽屏保留 304px 常驻栏，快捷操作填满可用列",()=>{
    const bar=q('[class*="_sidebarCol_"], [data-phone-drawer]').getBoundingClientRect();
    const list=q('[class*="_panelList_"]').getBoundingClientRect();
    const buttons=[...document.querySelectorAll('[class*="_panelList_"] button')];
    return bar.width===304 && Math.abs(list.right-buttons.at(-1).getBoundingClientRect().right)<1;
  });
  await picker(p);
  await check(p,"常驻左栏时，模型菜单避开左栏与折痕",withinPicker,{dual:false,side:"left"});
  await p.evaluate(()=>{q("#picker").remove();dispose()});
  await check(p,"卸载无挂载残留",()=>!marked("on")&&!q('.wfu-duo-rail, .wfu-shell-layer, [data-wide-fold-ux]'));
  await p.close();
  const desktop = await setup(browser,{width:1200,height:820,touch:false});
  await check(desktop,"普通桌面自动模式不启用",()=>!marked("on")&&!q(".wfu-duo-rail"));
  await desktop.close();
  console.log(checks, "layout checks passed");
}finally{await browser.close()}
