let socket;
const $ = (id)=>document.getElementById(id);
const $$=(q)=>Array.from(document.querySelectorAll(q));

$$('.tabbtn').forEach(btn=>btn.addEventListener('click',()=>{
  $$('.tabbtn').forEach(b=>b.classList.remove('active'));
  $$('.tab').forEach(t=>t.classList.remove('show'));
  btn.classList.add('active');
  document.getElementById(btn.dataset.tab).classList.add('show');
  if(btn.dataset.tab==='lobby' || btn.dataset.tab==='observer') fetchTables();
  if(btn.dataset.tab==='admin') fetchLedger();
}));

function connect(){
  socket = io(SERVER_URL, { transports:['websocket'] });
  window.__socket = socket;
  socket.on('connect', ()=> console.log('Connected to', SERVER_URL));
  socket.on('tables_update', renderTables);
  socket.on('table_update', (t)=> updateTableCard(t));
}
connect();

function getMe(){ return JSON.parse(localStorage.getItem('rv_me')||'{"name":"Guest","area":"floor"}'); }
function setMe(x){ localStorage.setItem('rv_me', JSON.stringify(x)); }
function renderMe(){ const me=getMe(); $('meName').value=me.name; $('meArea').value=me.area; }
renderMe();
$('saveMe').onclick=()=>{ const me=getMe(); me.name=$('meName').value||'Guest'; me.area=$('meArea').value; setMe(me); $('meSaved').textContent='Saved.'; setTimeout(()=>$('meSaved').textContent='',800); };

function fetchTables(){ fetch(SERVER_URL+'/api/tables').then(r=>r.json()).then(renderTables).catch(console.error); }
function renderTables(list){
  const el=$('tables'); if(!Array.isArray(list)) return fetchTables();
  el.innerHTML='';
  list.forEach(t=> el.appendChild(tableCard(t)) );
  const obs=$('observerList'); if(obs){ obs.innerHTML=''; list.forEach(t=> obs.appendChild(tableCard(t,true))); }
}
function tableCard(t, obs=false){
  const d=document.createElement('div'); d.className='card'; d.id='tbl-'+t.id;
  d.innerHTML = `<h3>${t.name} — ${t.game}</h3>
    <div>Area: ${t.area} • Players: ${t.players.length}/${t.max} • Host: ${t.host}</div>
    <div class="row">
      ${obs?'<button data-act="spectate">Spectate</button>':'<button data-act="join">Join</button>'}
      ${t.host===getMe().name?'<button data-act="close">Close</button>':''}
    </div>`;
  d.onclick=(ev)=>{
    const act = ev.target?.dataset?.act; if(!act) return;
    if(act==='join') joinTable(t.id);
    if(act==='spectate') spectateTable(t.id);
    if(act==='close') closeTable(t.id);
  };
  return d;
}
function updateTableCard(t){
  const d = document.getElementById('tbl-'+t.id); if(!d) return;
  d.querySelector('div').innerHTML = `Area: ${t.area} • Players: ${t.players.length}/${t.max} • Host: ${t.host}`;
}

$('createTable').onclick=()=>{
  const me=getMe();
  const payload = {
    game: $('createGame').value,
    name: $('createName').value || `Velvet-${Date.now()%10000}`,
    area: me.area,
    max: Math.max(1, Math.min(10, Number($('createMax').value)||4)),
    host: me.name||'Guest'
  };
  socket.emit('create_table', payload, (res)=>{
    if(!res?.ok) return alert('Failed to create table.');
    fetchTables();
    joinTable(res.id);
  });
};

function joinTable(id){
  const me=getMe();
  socket.emit('join_table', { id, name: me.name });
  mountGameView(id);
}
function spectateTable(id){
  socket.emit('spectate_table', { id });
  mountGameView(id, true);
}
function closeTable(id){
  fetch(SERVER_URL+'/api/close/'+id, { method:'POST' }).then(fetchTables);
}

function mountGameView(id){
  fetch(SERVER_URL+'/api/tables').then(r=>r.json()).then(list=>{
    const t=list.find(x=>x.id===id); if(!t) return;
    $$('.tabbtn').forEach(b=>b.classList.remove('active'));
    $$('.tab').forEach(s=>s.classList.remove('show'));
    document.querySelector('[data-tab="games"]').classList.add('active');
    $('games').classList.add('show');
    const mount=$('mount'); mount.innerHTML='';
    mountGame(mount, t);
  });
}

function fetchLedger(){
  fetch(SERVER_URL+'/api/ledger').then(r=>r.json()).then(rows=>{
    const out = rows.map(r=>`${r.ts} — ${r.player} | ${r.game} | ${r.area} | bet ${r.amount} | outcome ${JSON.stringify(r.outcome)}`).join('\n');
    $('ledgerOut').textContent = out;
  }).catch(console.error);
}
$('saveHouse').onclick=()=>{
  localStorage.setItem('rv_house', JSON.stringify({
    cut: Number($('houseCut').value)||10,
    limits: {
      floor: Number($('limitFloor').value)||1000,
      loft: Number($('limitLoft').value)||3000,
      arena: Number($('limitArena').value)||2000,
      den: Number($('limitDen').value)||4000
    }
  }));
  alert('Saved locally (server has its own limits).');
};

fetchTables();
