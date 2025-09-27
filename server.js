require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const db = new Pool({ connectionString: process.env.DATABASE_URL });

const rooms = new Map();

function newId(){ return Math.random().toString(36).slice(2,8).toUpperCase(); }
function houseCut(){ return Number(process.env.HOUSE_CUT||10); }
function limits(){ return { floor:1000, loft:3000, arena:2000, den:4000 }; }
function skim(win){
  const cut = Math.floor((houseCut()/100)*win);
  return { payout: win - cut, cut };
}

function drawCard(){ return Math.floor(Math.random()*13)+1; }
function cardValueBlackjack(v){ return v>=10 ? 10 : v; }
function bestBlackjackTotal(hand){
  let sum = 0, aces = 0;
  for(const v of hand){
    if(v===1){ aces++; sum += 1; }
    else sum += cardValueBlackjack(v);
  }
  while(aces>0 && sum+10 <= 21){ sum += 10; aces--; }
  return sum;
}

function baccaratTotal(hand){
  const mapped = hand.map(v=> v>=10 ? 0 : v);
  const s = mapped.reduce((a,b)=>a+b,0);
  return s % 10;
}

io.on('connection', (socket)=>{
  socket.on('create_table', (payload, ack)=>{
    const id = newId();
    rooms.set(id, { id, ...payload, players:[payload.host], observers:[], created_at: Date.now() });
    io.emit('tables_update', Array.from(rooms.values()));
    ack?.({ ok:true, id });
  });

  socket.on('join_table', ({ id, name })=>{
    const r = rooms.get(id); if(!r) return;
    if(!r.players.includes(name) && r.players.length < r.max) r.players.push(name);
    socket.join(id); io.to(id).emit('table_update', r); io.emit('tables_update', Array.from(rooms.values()));
  });

  socket.on('spectate_table', ({ id })=>{
    const r = rooms.get(id); if(!r) return;
    socket.join(id); io.to(id).emit('table_update', r);
  });

  socket.on('place_bet', async ({ id, name, game, area, amount, meta }, ack)=>{
    try{
      const L = limits(); if(amount<=0 || amount>L[area]) return ack?.({ ok:false, err:'Bet exceeds area limits' });

      let outcome = { result:null, win:0, payout:0, cut:0 };

      if(game==='Roulette'){
        const n = Math.floor(Math.random()*37);
        const red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
        const col=n===0?'green':(red.includes(n)?'red':'black');
        let win=0;
        const c=(meta?.choice||'').toLowerCase();
        if(!isNaN(Number(c)) && Number(c)===n) win = amount*35;
        else if(['red','black'].includes(c) && n!==0 && c===col) win = amount*2;
        else if(['even','odd'].includes(c) && n!==0 && ((c==='even'&&n%2===0)||(c==='odd'&&n%2===1))) win = amount*2;
        const skimmed = skim(win);
        outcome = { game, result:{n, col}, win, ...skimmed };
      }

      else if(game==='Blackjack'){
        const player = [drawCard(), drawCard()];
        const dealer = [drawCard(), drawCard()];
        let p = bestBlackjackTotal(player);
        let d = bestBlackjackTotal(dealer);
        while(d<17){ dealer.push(drawCard()); d = bestBlackjackTotal(dealer); }
        let win = 0;
        if(p>21) win = 0;
        else if(d>21 || p>d) win = amount*2;
        else if(p===d) win = amount;
        else win = 0;
        const skimmed = skim(win);
        outcome = { game, result:{ player, dealer, p, d }, win, ...skimmed };
      }

      else if(game==='Baccarat'){
        const player = [drawCard(), drawCard()];
        const banker = [drawCard(), drawCard()];
        const pt = baccaratTotal(player);
        const bt = baccaratTotal(banker);
        const betOn = (meta?.choice||'player').toLowerCase();
        let win = 0;
        if(pt>bt && betOn==='player') win = amount*2;
        if(bt>pt && betOn==='banker') win = Math.floor(amount*1.95);
        if(pt===bt && betOn==='tie') win = amount*9;
        const skimmed = skim(win);
        outcome = { game, result:{ player, banker, pt, bt }, win, ...skimmed };
      }

      else if(game==='Dice Duel'){
        const a = Math.floor(Math.random()*6)+1;
        const b = Math.floor(Math.random()*6)+1;
        let win = a>b ? amount*2 : (a===b ? amount : 0);
        const skimmed = skim(win);
        outcome = { game, result:{a,b}, win, ...skimmed };
      }

      else if(game==='High–Low'){
        const n = Math.floor(Math.random()*13)+1;
        const guess = (meta?.choice||'High').toLowerCase();
        const isHigh = n>=8;
        let win = ((guess==='high'&&isHigh)||(guess==='low'&&!isHigh)) ? amount*2 : 0;
        const skimmed = skim(win);
        outcome = { game, result:{n, isHigh}, win, ...skimmed };
      }

      else if(game==='Slots'){
        const SYM = ['🍒','🍋','🔔','⭐','💎'];
        const PAY = { '🍒🍒🍒':5, '🍋🍋🍋':8, '🔔🔔🔔':10, '⭐⭐⭐':15, '💎💎💎':25 };
        const r1 = SYM[Math.floor(Math.random()*SYM.length)];
        const r2 = SYM[Math.floor(Math.random()*SYM.length)];
        const r3 = SYM[Math.floor(Math.random()*SYM.length)];
        const key = r1+r2+r3;
        const mult = PAY[key] || (r1===r2 || r2===r3 || r1===r3 ? 2 : 0);
        let win = mult ? Math.floor(amount*mult) : 0;
        const skimmed = skim(win);
        outcome = { game, result:{reels:[r1,r2,r3], mult}, win, ...skimmed };
      }

      else if(game==='Video Poker'){
        const hand = [drawCard(),drawCard(),drawCard(),drawCard(),drawCard()];
        const counts = {}; hand.forEach(v=>counts[v]=(counts[v]||0)+1);
        let mult=0; const vals = Object.values(counts).sort((a,b)=>b-a);
        if(vals[0]===4) mult=25;
        else if(vals[0]===3 && vals[1]===2) mult=9;
        else if(vals[0]===3) mult=3;
        else if(vals[0]===2 && vals[1]===2) mult=2;
        else if(vals[0]===2) mult=1.5;
        let win = mult ? Math.floor(amount*mult) : 0;
        const skimmed = skim(win);
        outcome = { game, result:{hand, mult}, win, ...skimmed };
      }

      else if(game==='Keno'){
        const pick = Math.max(1, Math.min(10, parseInt(meta?.choice||'5')));
        const draw = Math.floor(Math.random()*10)+1;
        const mult = (pick===draw) ? 8 : 0;
        let win = mult ? amount*mult : 0;
        const skimmed = skim(win);
        outcome = { game, result:{pick, draw, mult}, win, ...skimmed };
      }

      else if(game==='War'){
        const you = drawCard(), dealer = drawCard();
        let win = you>dealer ? amount*2 : (you===dealer ? amount : 0);
        const skimmed = skim(win);
        outcome = { game, result:{you,dealer}, win, ...skimmed };
      }

      else if(game==='Wheel of Fate'){
        const seg = Math.max(1, Math.min(10, parseInt(meta?.choice||'7')));
        const hit = Math.floor(Math.random()*10)+1;
        const mult = (seg===hit) ? 9 : 0;
        let win = mult ? amount*mult : 0;
        const skimmed = skim(win);
        outcome = { game, result:{seg, hit, mult}, win, ...skimmed };
      }

      else if(game==='Fight Bets'){
        const winner = Math.random()<0.5 ? (meta?.A||'A') : (meta?.B||'B');
        const win = amount*2;
        const skimmed = skim(win);
        outcome = { game, result:{winner}, win, ...skimmed };
      }

      else {
        const winFlip = Math.random()<0.48;
        const win = winFlip ? amount*2 : 0;
        const skimmed = skim(win);
        outcome = { game, result: winFlip?'win':'lose', win, ...skimmed };
      }

      await db.query(
        'insert into ledger(ts, player, game, area, amount, outcome) values (now(), $1, $2, $3, $4, $5)',
        [name||'Player', game, area, amount, outcome]
      );

      ack?.({ ok:true, outcome });
      if(id) io.to(id).emit('round_resolved', { id, name, game, outcome });
    }catch(e){
      console.error(e);
      ack?.({ ok:false, err:'server_error' });
    }
  });
});

app.get('/api/tables', (req,res)=> res.json(Array.from(rooms.values())));
app.get('/api/ledger', async (req,res)=>{
  const { rows } = await db.query('select * from ledger order by ts desc limit 1000');
  res.json(rows);
});
app.post('/api/close/:id', (req,res)=>{
  rooms.delete(req.params.id);
  io.emit('tables_update', Array.from(rooms.values()));
  res.json({ ok:true });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, ()=> console.log('Red Velvet backend running on', PORT));
