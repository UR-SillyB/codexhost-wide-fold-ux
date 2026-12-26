import {launch,setup,frame} from "./browser.mjs";
import {mountTranscript} from "./transcript.mjs";
import assert from "node:assert/strict";
const b=await launch();
try{
  for (const [width,virtual,rail] of [[790,true,"left"],[390,false,"right"],[690,true,"off"]]){
    const p=await setup(b,{width,height:560,settings:rail==="off"?{duoRailMode:"off"}:{duoRailSide:rail}});
    await p.evaluate(mountTranscript,{virtual,rows:54});
    await frame(p,5);
    await p.evaluate(()=>{q("#transcript").scrollTop=2300});
    await p.waitForSelector('[data-web-connection][role="status"]',{timeout:14000});
    await frame(p,2);
    const result=await p.evaluate(()=>{
      const slot=q('[data-slot="conversation.header.notice"]');
      const notice=slot.querySelector('[role="status"][data-web-connection]');
      const button=notice.querySelector("button");
      const info=()=>{
        const sc=q("#transcript"),r=sc.getBoundingClientRect();
        return [r.top,r.height,sc.scrollTop,q('[data-index="13"]').getBoundingClientRect().top,
          q("[data-composer-card]").getBoundingClientRect().top];
      };
      const snaps=[info()];
      const checkTap=()=>{
        const r=button.getBoundingClientRect();
        return r.width>=44&&r.height>=44&&r.x>0&&r.right<=innerWidth&&
          button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      };
      let hits=checkTap();
      const next=notice.nextSibling;
      for(let i=0;i<12;i++){
        notice.remove();snaps.push(info());
        slot.insertBefore(notice,next);snaps.push(info());
        hits=hits&&checkTap();
      }
      const alert=document.createElement("div");
      alert.setAttribute("role","alert");
      alert.setAttribute("data-remote-history-error","retry");
      alert.style.height="40px";alert.textContent="历史记录加载失败";
      slot.prepend(alert);
      const alertHeight=alert.getBoundingClientRect().height;
      const alertIntact=alertHeight===40&&getComputedStyle(alert).position!=="absolute"&&
        notice.getBoundingClientRect().top>=alert.getBoundingClientRect().bottom;
      alert.remove();
      return {
        drift:Math.max(...snaps.flatMap(s=>s.map((v,i)=>Math.abs(v-snaps[0][i])))),
        hits,alertIntact,frames:snaps.length,top:snaps[0][0],height:snaps[0][1],
      };
    });
    assert.ok(result.drift<1&&result.hits&&result.alertIntact,JSON.stringify({width,virtual,rail,result}));
    assert.deepEqual(p.errors,[]);
    console.log("✓",width,"px · 连接提示反复出现及消失，重试可点，历史错误可见",JSON.stringify(result));
    await p.close();
  }
}finally{await b.close()}
