import {launch,setup,frame} from "./browser.mjs";
import {mountTranscript} from "./transcript.mjs";
import assert from "node:assert/strict";

const browser=await launch();
let checks=0;
function check(ok,name,extra){
  assert.ok(ok,name+" "+JSON.stringify(extra));
  console.log("✓",name);
  checks++;
}

function measure(){
  const rect=s=>q(s).getBoundingClientRect();
  const editor=q("[data-composer-input]");
  const scroll=rect("[data-input-scroll]"), box=rect("[data-composer-card]");
  const button=rect("[data-primary-mode]");
  const seat=rect("[data-composer-seat]");
  return {
    lines:editor.childElementCount,input:Math.round(scroll.height*10)/10,card:Math.round(box.height*10)/10,button:Math.round(button.height*10)/10,
    inset:Math.round(innerHeight-button.bottom),seat:Math.round(seat.bottom),cardRight:Math.round(box.right-button.right),
    focused:document.activeElement===editor,selection:editor.contains(getSelection().anchorNode),
    reading:Math.round(q('[data-index="4"]').getBoundingClientRect().top),
    outer:q("[data-conversation-scroll-host]").scrollTop,root:scrollY,
    bottom:Math.round(button.bottom),width:Math.round(box.width),
  };
}

async function resize(p,width,height) {
  await p.setViewportSize({width,height});
  await frame(p,3);
  return p.evaluate(measure);
}

try {
  for(const [w,h,small,button] of [[790,560,235,44],[690,880,392,44],[390,560,264,38]]) {
    const p=await setup(browser,{width:w,height:h});
    await p.evaluate(mountTranscript,{rows:20,lines:1});
    await frame(p,5);
    await p.evaluate(()=>{
      const editor=q("[data-composer-input]");
      editor.focus({preventScroll:true});
      const range=document.createRange();
      range.selectNodeContents(editor);range.collapse(false);
      getSelection().removeAllRanges();getSelection().addRange(range);
      q("#transcript").scrollTop=650;
    });
    const base=await p.evaluate(measure);
    const stable=(s)=>s.button===button&&s.inset===base.inset&&s.width===base.width&&
      s.cardRight<=10&&s.cardRight>=0&&s.reading===base.reading&&!s.outer&&!s.root;
    const snapshots=[];
    for(const height of [h-35,Math.round((h+small)/2),small]){
      snapshots.push(await resize(p,w,height));
    }
    await p.waitForTimeout(310);
    const late=await p.evaluate(measure);
    check([...snapshots,late].every(s=>stable(s)&&s.focused&&s.selection&&s.card===base.card)&&
      JSON.stringify(late)===JSON.stringify(snapshots.at(-1)),w+"px · 键盘弹起并停稳，光标、按钮和阅读行保持稳定",{base,snapshots,late});

    const heights=[];
    for(const lines of [2,4,12,30,3,1]) {
      await p.evaluate(count=>setLines(count),lines);
      await frame(p,2);
      const state=await p.evaluate(measure);
      heights.push(state);
    }
    check(heights.every(stable)&&heights[2].input===heights[3].input&&heights[3].input>=49&&
      heights[3].input<=small/2&&heights.at(-1).card===base.card,
      w+"px · 输入 1 到 30 行再删回一行，发送键不移位，长文本在框内滚动",heights);
    const restored=await resize(p,w,h);
    await p.waitForTimeout(270);
    const settled=await p.evaluate(measure);
    check(stable(restored)&&stable(settled)&&settled.card===base.card&&settled.bottom===base.bottom,
      w+"px · 键盘收起后恢复原高度，没有第二次跳动",{base,restored,settled});

    if(w===790){
      await p.evaluate(()=>{
        setLines(16);
        window.emulateViewport=(height,offsetTop=0,scale=1)=>{
          for(const [key,value] of Object.entries({height,offsetTop,scale})) {
            Object.defineProperty(visualViewport,key,{value,configurable:true});
          }
          visualViewport.dispatchEvent(new Event("resize"));
          visualViewport.dispatchEvent(new Event("scroll"));
        };
        emulateViewport(245);
      });
      await frame(p,6);
      const overlay=await p.evaluate(measure);
      check(overlay.seat===245&&overlay.bottom<=245&&overlay.input<=90&&overlay.button===44,
        "只压缩可视区域的键盘 · 输入框在键盘上方，不重复抬升",overlay);
      await p.evaluate(()=>emulateViewport(260,40));
      await frame(p,4);
      const panned=await p.evaluate(measure);
      check(panned.seat===300&&panned.bottom<=300,"浏览器已上移页面时只补偿剩余遮挡",panned);
      await p.evaluate(()=>emulateViewport(260,40,2));
      await frame(p,4);
      const zoom=await p.evaluate(measure);
      check(zoom.seat===560&&zoom.input===145,"双指缩放不触发键盘补偿",zoom);
      await p.evaluate(()=>{emulateViewport(245);configure({keyboardSlim:false})});
      await frame(p,5);
      const optOut=await p.evaluate(measure);
      check(optOut.seat===560&&optOut.input===145,"关闭键盘精简模式后还原宿主布局",optOut);
      await p.evaluate(()=>{configure({keyboardSlim:true});emulateViewport(560);});
      await frame(p,3);
      const restored=await p.evaluate(measure);
      check(restored.seat===560&&restored.input===145,"可视窗口恢复后清空补偿",restored);
    }
    assert.deepEqual(p.errors,[]);
    await p.close();
  }
  console.log(checks,"keyboard checks passed");
}finally{await browser.close()}
