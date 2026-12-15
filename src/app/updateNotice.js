// Both the app and the offline preview use this dialog. All markup is static.
export function createUpdateNotice(exportBackup) {
  const modal = document.createElement('dialog');
  modal.id = 'sr-update';
  modal.setAttribute('aria-labelledby','sr-update-heading');
  modal.setAttribute('aria-describedby','sr-update-detail');
  modal.innerHTML = `<div class="sr-sky">
 <svg aria-hidden="true" viewBox="0 0 220 145" fill="none">
 <defs><linearGradient id="sr-planet" x1=".15" y1="0" x2=".75" y2=".92"><stop stop-color="#fff4c9"/><stop offset=".46" stop-color="#b1d9c2"/><stop offset="1" stop-color="#3a7779"/></linearGradient></defs>
 <circle cx="116" cy="73" r="65" stroke="#b2e7db" stroke-opacity=".15" stroke-dasharray="2 5"/>
 <g transform="rotate(-26 116 73)"><ellipse cx="116" cy="73" rx="104" ry="23" stroke="#f1d8a7" opacity=".4"/><circle cx="116" cy="73" r="42" fill="url(#sr-planet)"/><path d="M74 71 Q115 76 158 66 M77 86 Q110 92 155 80 M83 48 Q109 53 148 46" stroke="#f5f0cf" opacity=".32" stroke-width="3"/><path d="M12 73a104 23 0 0 0 208 0M26 73a90 17 0 0 0 180 0" stroke="#f5dfae" stroke-width="1.5"/></g>
 <path d="m51 22 2 8 8 2-8 2-2 8-2-8-8-2 8-2zm117 77 1.5 6 6 1.5-6 1.5-1.5 6-1.5-6-6-1.5 6-1.5z" fill="#fae8b9"/>
 <g fill="#d1eade"><circle cx="23" cy="60" r="1.5"/><circle cx="95" cy="17" r="1"/><circle cx="176" cy="31" r="3"/><circle cx="87" cy="119" r="2.3"/><circle cx="142" cy="131" r="1"/></g></svg>
 <div class="sr-meta">距离更新还有</div><div class="sr-clock" role="timer">05:00</div><div class="sr-time"></div></div>
 <div class="sr-copy"><h2 id="sr-update-heading">星际学院网页版即将更新</h2>
 <p id="sr-update-detail">请先<strong>导出完整存档</strong>，保存好当前进度。更新期间服务会短暂中断，建议暂时不要发送新消息。</p>
 <footer><button type="button" autofocus><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg><span>导出完整存档</span></button><button type="button">收起提醒</button></footer>
 <div class="sr-note" role="status" hidden></div></div>`;
  const chip = document.createElement('button');
  chip.id = 'sr-update-chip';
  chip.type = 'button';
  chip.hidden = true;
  document.body.append(modal,chip);
  const el = selector => modal.querySelector(selector);
  const download = el('button');
  const hide = el('button:last-child');
  const note = el('.sr-note');
  const original = el('p').innerHTML;
  let notice, deadline, tick, lastState, busy = false;
  function show(){
    chip.hidden = true;
    if (!modal.open) modal.showModal();
  }
  function reset(){
    clearInterval(tick);
    modal.close();
    chip.hidden = true;
    notice = lastState = undefined;
    note.hidden = true;
  }
  function minimize(){
    if (notice && ['complete','cancelled'].includes(notice.phase)) return reset();
    modal.close();
    chip.hidden = false;
  }
  chip.onclick = show;
  hide.onclick = minimize;
  modal.oncancel = event => {event.preventDefault(); minimize();};
  download.onclick = async () => {
    if (busy || !notice) return;
    const id = notice.id;
    busy = download.disabled = true;
    el('button span').textContent = '正在导出…';
    note.hidden = true;
    let ok = false;
    try { ok = await exportBackup(); } catch { /* Let the user try again. */ }
    busy = download.disabled = false;
    el('button span').textContent = '导出完整存档';
    if (notice?.id !== id || lastState !== 'scheduled') return;
    note.hidden = false;
    note.textContent = ok ? '已发起下载，请确认存档已保存。' : '未完成导出。请等当前操作结束后重试。';
  };
  function render(){
    const seconds = Math.ceil((deadline - performance.now()) / 1000);
    if (seconds <= -900) return reset();
    const state = notice.phase === 'scheduled' && seconds <= 0 ? 'waiting' : notice.phase;
    const two = n => String(n).padStart(2,'0');
    const time = state === 'scheduled' ? two(Math.floor(seconds/60))+':'+two(seconds%60) : '00:00';
    const title = {scheduled:'星际学院网页版即将更新',waiting:'正在确认更新状态',deploying:'星际学院网页版正在更新',complete:'更新完成',cancelled:'本次更新已取消'}[state];
    el('.sr-clock').textContent = time;
    chip.textContent = state === 'scheduled' ? '即将更新 · '+time : title;
    if (lastState === state) return;
    lastState = state;
    el('h2').textContent = title;
    el('.sr-meta').textContent = state === 'scheduled' ? '距离更新还有' : '更新通知';
    el('.sr-clock').hidden = state !== 'scheduled';
    el('.sr-time').textContent = '计划更新时间 '+new Date(notice.scheduledAt).toLocaleTimeString('zh-CN',{hour12:false});
    el('p').innerHTML = {scheduled:original,waiting:'已到计划更新时间，请稍候。',deploying:'请保留当前页面，等待服务恢复。',complete:'请确认进度已保存，再刷新页面体验新版本。',cancelled:'本次更新已取消，请留意后续通知。'}[state];
    note.hidden = true;
    download.hidden = state !== 'scheduled';
    hide.textContent = ['complete','cancelled'].includes(state) ? '知道了' : '收起提醒';
  }
  function update({serverNow,notice:next}){
    if (!next) return reset();
    if (!Number.isFinite(serverNow) || !Number.isFinite(next.scheduledAt)) return;
    const first = next.id !== notice?.id;
    if (first && next.phase !== 'scheduled' && next.phase !== 'deploying') return reset();
    if (next.phase === 'complete' && !next.refresh) return reset();
    if (first) reset();
    notice = next;
    deadline = performance.now() + (next.scheduledAt - serverNow);
    render();
    if (first && notice){show(); tick = setInterval(render, 250);}
  }
  return {update, destroy(){reset(); modal.remove(); chip.remove();}};
}
