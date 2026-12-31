// The offline CodexHost shell has no real transcript. Reuse its editor and all
// scroll ancestors, and populate only the missing chat rows with local text.
export function mountTranscript({rows=54, virtual=true, lines=1}={}) {
  const shell=q('[data-cx-region="conversation"]');
  const composer=q('[data-composer-seat]');
  const parent=q("[data-conversation-scroll-host]");
  shell.dataset.phase="active";
  q("[data-conversation-content]").dataset.contentPhase="active";
  const stack=q('[class*="_composerHero_"]');
  if (stack) {
    stack.classList.remove("_composerHero_qc5ys_1173","_composerHero_m9kp9_1179","_composerHero_14or8_1198");
    stack.querySelector(':scope > [class*="_root_1muhg_"]')?.remove();
  }
  q("[data-composer-top-bar]")?.remove();
  const variant=q('[data-composer-variant]');
  variant.dataset.composerVariant='normal';
  const v067=variant.className.includes("_ayb7y_") || variant.className.includes("_fana6_");
  const v064=variant.className.includes("_q7834_") || v067;
  const updated=variant.className.includes("_3dbeb_") || v064;
  variant.classList.remove('_hero_1ef1e_27','_hero_3dbeb_27','_hero_q7834_17','_hero_ayb7y_23','_hero_fana6_23');
  q('[data-composer-placeholder]')?.remove();
  const editor=q('[data-composer-input]');
  editor.classList.remove('_inputDisabled_1ef1e_395','_inputDisabled_3dbeb_408','_inputDisabled_q7834_408','_inputDisabled_ayb7y_428','_inputDisabled_fana6_428');
  editor.removeAttribute('inert');
  editor.removeAttribute('aria-disabled');
  editor.setAttribute('contenteditable','true');
  editor.dataset.phase='ready';
  editor.spellcheck=false;
  window.setLines = count => {
    editor.replaceChildren(...Array.from({length:count},(_,i)=>{
      const line=document.createElement("div");
      line.textContent=(i+1)+"　保留折叠屏的双栏布局和侧轨。";
      return line;
    }));
  };
  setLines(lines);
  const frame=document.createElement("div");
  frame.className="_frame_ls7nf_1";
  if(virtual)frame.dataset.chatVirtualized="";
  frame.innerHTML='<div class="_root_ls7nf_9"><div class="_scroll_ls7nf_20" data-conversation-scroll id="transcript"><div class="_column_ls7nf_87" data-chat-flow></div></div></div>';
  const listClass=cls=>v064?cls.replaceAll("_ls7nf_","_w9rso_"):updated?cls.replaceAll("_ls7nf_","_16lcz_"):cls;
  frame.className=listClass(frame.className);
  frame.innerHTML=listClass(frame.innerHTML);
  parent.insertBefore(frame,composer);
  const list=q('[data-chat-flow]');
  for(let i=0;i<rows;i++){
    const row=document.createElement("div");
    row.className=listClass("_virtualRow_ls7nf_116");
    row.dataset.index=i;
    row.style.paddingTop="12px";
    const entry=document.createElement("div");
    entry.dataset.chatFlowKind="assistant-step";
    const markdown=document.createElement("div");
    markdown.className="_markdown_fixture";
    const title=document.createElement('strong');
    title.textContent='第 '+(i+1)+' 段　'+["任务清单","聊天记录","会议纪要","修改建议"][i%4];
    markdown.append(title);
    const p=document.createElement("p");
    p.style.margin="4px 0 0";
    p.textContent='展开屏幕时可以并排查看会话和内容。上下滑动时，留意当前阅读的位置。'.repeat([1,5,2,12,1,9,3,20,1][i%9]);
    markdown.append(p);
    entry.append(markdown);
    row.append(entry);
    list.append(row);
  }
  if(virtual){
    const spacer=document.createElement("div");
    spacer.dataset.virtualSpacer="after";
    spacer.style.cssText="height:calc(var(--dsh-composer-height, 94px) + 40px); flex:none";
    list.append(spacer);
  }
}
