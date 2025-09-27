function gameInputsFor(game){
  switch(game){
    case 'Roulette':
      return `<label>Choice (0-36/red/black/even/odd)<input id="gChoice" placeholder="red"></label>`;
    case 'Blackjack':
      return `<div class="muted">Single-hand vs Dealer. Server deals and resolves.</div>`;
    case 'Baccarat':
      return `<label>Bet On<select id="gChoice"><option value="player">Player</option><option value="banker">Banker</option><option value="tie">Tie</option></select></label>`;
    case 'Dice Duel':
      return `<div class="muted">Higher roll wins. Server resolves.</div>`;
    case 'High–Low':
      return `<label>Guess<select id="gChoice"><option>High</option><option>Low</option></select></label>`;
    case 'Slots':
      return `<div class="muted">3-reel spin. Payouts by symbols.</div>`;
    case 'Video Poker':
      return `<div class="muted">Auto-evaluate 5-card hand (demo).</div>`;
    case 'Keno':
      return `<label>Pick a number (1–10)<input id="gChoice" type="number" min="1" max="10" value="5"></label>`;
    case 'War':
      return `<div class="muted">High card wins.</div>`;
    case 'Wheel of Fate':
      return `<label>Segment (1–10)<input id="gChoice" type="number" min="1" max="10" value="7"></label>`;
    case 'Fight Bets':
      return `<label>Fighter A<input id="gA"></label><label>Fighter B<input id="gB"></label>`;
    default:
      return '';
  }
}

function mountGame(container, table){
  container.innerHTML = `<div class="card">
    <h2>${table.game} — ${table.name}</h2>
    <div id="gameUI"></div>
    <div id="gameLog" class="log"></div>
  </div>`;

  const ui = document.getElementById('gameUI');
  const log = document.getElementById('gameLog');
  const me = JSON.parse(localStorage.getItem('rv_me')||'{"name":"Guest","area":"floor"}');

  function append(s){ log.textContent += s + "\n"; log.scrollTop = log.scrollHeight; }

  ui.innerHTML = `
    <div class="row">
      <label>Your Name<input id="gName" value="${me.name}"/></label>
      <label>Area<select id="gArea">
        <option value="floor"${me.area==='floor'?' selected':''}>floor</option>
        <option value="loft"${me.area==='loft'?' selected':''}>loft</option>
        <option value="arena"${me.area==='arena'?' selected':''}>arena</option>
        <option value="den"${me.area==='den'?' selected':''}>den</option>
      </select></label>
      <label>Wager (Caps)<input id="gBet" type="number" value="100"></label>
    </div>
    ${gameInputsFor(table.game)}
    <div class="row">
      <button id="gBetBtn">Place Bet</button>
    </div>`;

  document.getElementById('gBetBtn').onclick=()=>{
    const payload = {
      id: table.id,
      name: document.getElementById('gName').value || 'Player',
      game: table.game,
      area: document.getElementById('gArea').value,
      amount: Number(document.getElementById('gBet').value)||0,
      meta: {
        choice: (document.getElementById('gChoice')||{}).value || null,
        A: (document.getElementById('gA')||{}).value || null,
        B: (document.getElementById('gB')||{}).value || null
      }
    };
    window.__socket.emit('place_bet', payload, (res)=>{
      if(!res?.ok){ append('❌ ' + (res.err||'Bet rejected')); return; }
      append('✅ Outcome → ' + JSON.stringify(res.outcome));
    });
  };

  window.__socket.on('round_resolved', (msg)=>{
    if(msg.id===table.id){
      append(`[Round] ${msg.name}: ` + JSON.stringify(msg.outcome));
    }
  });
}
