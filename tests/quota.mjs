import {launch,setup,frame} from "./browser.mjs";
import assert from "node:assert/strict";

const b=await launch();
try {
  const p=await setup(b,{width:790,height:310,accounts:4});
  await p.waitForFunction(()=>document.querySelectorAll(".wfu-quota-btn").length===4);
  const first=p.locator(".wfu-quota-btn").first();
  assert.match(await first.getAttribute("aria-label"),/Codex · 4/);
  await first.tap();
  assert.equal(await first.getAttribute("aria-expanded"),"true");
  const titles=await p.locator(".wfu-qp-name").allTextContents();
  assert.deepEqual(titles,["Codex · 4","Codex · 3","Codex · 2","Codex · 1"]);
  console.log("✓ 多账号按列表编号，额度低的优先");
  await p.evaluate(()=>q(".wfu-qp-list").scrollTop=65);
  await p.locator(".wfu-qp-refresh").click();
  await p.waitForFunction(()=>q(".wfu-qp-refresh")?.getAttribute("aria-busy")==="false");
  assert.equal(await p.locator(".wfu-qp-list").evaluate(el=>el.scrollTop),65);
  console.log("✓ 刷新额度后保持阅读位置");
  await p.route("**/api/ch/v1/rpc",r=>{
    const data=r.request().postDataJSON();
    if(data.method!=="codexhost/account/usage/inspect")return r.fallback();
    return r.fulfill({json:{result:{usage:{planFiveHourUsedPercent:null,planSevenDayUsedPercent:49}}}});
  });
  await p.locator(".wfu-qp-refresh").click();
  await p.waitForFunction(()=>q(".wfu-qp-refresh")?.getAttribute("aria-busy")==="false");
  await frame(p);
  assert.equal(await p.locator('.wfu-quota-btn[data-dual]').count(),0);
  assert.deepEqual(await p.locator(".wfu-qp-pct").allTextContents(),Array(4).fill("51%"));
  console.log("✓ 缺失的额度不显示为 100%");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".wfu-quota-popover").count(),0);
  assert.equal(await first.getAttribute("aria-expanded"),"false");
  assert.deepEqual(p.errors,[]);
  console.log("✓ Esc 收起额度详情并同步辅助功能状态");
}finally{await b.close()}
