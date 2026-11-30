// A score ticket contains only a seed and the steering the cart actually received.
// GitHub Actions runs the same fixed-timestep course before publishing a best.
const WheelScores = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const board = byId('leaders');
  const pagesOwner = location.hostname.match(/^([a-z\d-]+)\.github\.io$/i)?.[1];
  const project = location.pathname.split('/')[1];
  const repo = pagesOwner && /^[\w.-]+$/.test(project) ? pagesOwner+'/'+project : 'Spotless-ai/one-bad-wheel';
  const ticketKey = 'one-bad-wheel.ticket.v1';
  let bestTicket = null, bytes = [], seed = 0, ticks = 0, count = 0, lastDirection = 0;
  let refreshId = 0, onClose;
  try {
    const value = JSON.parse(localStorage.getItem(ticketKey));
    if (Number.isSafeInteger(value?.score) && /^OBW1\.[0-9a-z]+\.[0-9a-z]+\.[\w-]+$/.test(value.ticket))
      bestTicket = value;
  } catch { /* The current session still has scores when storage is unavailable. */ }

  function start(value) {
    seed = value;
    bytes = [];
    ticks = count = lastDirection = 0;
  }
  function flush() {
    if (!count) return;
    let word = (count-1)*3 + lastDirection+1;
    while (word >= 128) {
      bytes.push((word % 128) + 128);
      word = Math.floor(word/128);
    }
    bytes.push(word);
    count = 0;
  }
  function record(direction) {
    ticks++;
    if (ticks > 864000 || bytes.length > 45000) return;
    if (direction !== lastDirection) flush();
    lastDirection = direction;
    count++;
  }
  function finish(score) {
    if (!ticks || ticks>864000 || bytes.length>45000 || (bestTicket && score<=bestTicket.score)) return;
    flush();
    const packed = btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const ticket = ['OBW1',seed.toString(36),score.toString(36),packed].join('.');
    if (ticket.length>60000) return;
    bestTicket = {score,ticket};
    try { localStorage.setItem(ticketKey,JSON.stringify(bestTicket)); } catch { /* Session only. */ }
  }
  function showTicket() {
    byId('submit-section').hidden = !bestTicket;
    if (!bestTicket) return;
    const manual = bestTicket.ticket.length > 5500;
    byId('entry-score').textContent = bestTicket.score.toLocaleString()+' pts';
    const link = new URL('https://github.com/'+repo+'/issues/new');
    link.searchParams.set('title','[Wheel score]');
    if (!manual) link.searchParams.set('body',bestTicket.ticket);
    byId('submit-best').href = link.href;
    const field = byId('replay-copy');
    field.hidden = !manual;
    field.value = manual ? bestTicket.ticket : '';
    byId('submit-help').textContent = manual
      ? 'Copy the code below into the GitHub ticket and post it to enter.'
      : 'Post the prefilled score ticket to enter under your GitHub name.';
  }
  function renderRows(entries) {
    const list = byId('ranks');
    list.replaceChildren();
    for (const row of entries.slice(0,10)) {
      if (typeof row.login !== 'string' || !Number.isSafeInteger(row.score) || row.score<0) continue;
      const li = document.createElement('li');
      const name = document.createElement('span'), score = document.createElement('strong');
      name.textContent = row.login;
      score.textContent = row.score.toLocaleString();
      li.append(name,score);
      list.append(li);
    }
    return list.childElementCount;
  }
  async function refresh() {
    const request = ++refreshId;
    const status = byId('board-status');
    status.textContent = 'Reading the board…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const path = 'https://raw.githubusercontent.com/'+repo+'/scores/top10.json?t='+Math.floor(Date.now()/5000);
      const response = await fetch(path,{signal:controller.signal,cache:'no-store',credentials:'omit'});
      if (!response.ok) throw Error('Board unavailable');
      const data = await response.json();
      if (!Array.isArray(data.entries)) throw Error('Invalid board');
      if (request===refreshId) status.textContent = renderRows(data.entries) ? '' : 'The board is open. Land the first score.';
    } catch {
      if (request===refreshId) status.textContent = 'Couldn’t reach the score board. Refresh to try again.';
    } finally { clearTimeout(timeout); }
  }
  function open(restore) {
    if (board.open) return;
    onClose = restore;
    showTicket();
    board.showModal();
    refresh();
  }
  byId('close-board').addEventListener('click',() => board.close());
  byId('refresh-board').addEventListener('click',refresh);
  byId('replay-copy').addEventListener('focus',event => event.target.select());
  board.addEventListener('close',() => { refreshId++; onClose?.(); });
  return {start,record,finish,open,get visible() {return board.open;}};
})();
