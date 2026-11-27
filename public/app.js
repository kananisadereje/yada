const $=s=>document.querySelector(s),api=(u,o)=>fetch(u,o).then(async r=>{const d=await r.json();if(!r.ok)throw d;return d});
const KIND={encouragement:'Jajjabina',appreciation:'Galata',complaint:'Komii',improvement:'Fooyya’iinsa'};
const ST={new:'Haaraa',in_review:'Ilaalamaa jira',responded:'Deebii argateera',closed:'Cufameera',escalated:'Ol-guddifameera'};
const esc=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
api('/api/offices').then(o=>$('#office').innerHTML=o.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join(''));
const stats=()=>api('/api/stats').then(d=>$('#st').innerHTML='<tr><th>Waajjira</th><th>Yaada</th><th>Madaallii</th></tr>'+d.offices.map(o=>`<tr><td>${esc(o.name)}</td><td>${o.n}</td><td>${o.rating?o.rating+' / 5':'-'}</td></tr>`).join(''));
stats();
$('#anon').onchange=e=>$('#contact').hidden=e.target.checked;
$('#f').onsubmit=async e=>{e.preventDefault();$('#res').innerHTML='';
 try{const d=await api('/api/feedback',{method:'POST',body:new FormData(e.target)});
  $('#res').innerHTML=`<div class="msg">Galatoomi! Yaadni kee ergameera. Lakkoofsa hordoffii kee:<br><b>${d.tracking_no}</b><br>Lakkoofsa kana kuusi.</div>`;
  e.target.reset();$('#contact').hidden=false;stats();
 }catch(x){$('#res').innerHTML=`<div class="msg">${esc(x.error||'Rakkoon uumame')}</div>`}};
async function track(){const no=$('#tn').value.trim();if(!no)return;
 try{const d=await api('/api/track/'+encodeURIComponent(no));
  $('#tr').innerHTML=`<div class="msg"><b>${d.tracking_no}</b><br>${esc(d.office)} · ${KIND[d.kind]} · <span class="tag">${ST[d.status]||d.status}</span><p>${esc(d.title)}</p>`+
   (d.responses.length?'<strong>Deebii:</strong>'+d.responses.map(r=>`<p>${esc(r.body)}</p>`).join(''):'<p>Deebiin amma hin kennamne.</p>')+
   (d.responses.length&&!d.rated?`<div class="stars" aria-label="Tajaajila madaali">${[1,2,3,4,5].map(n=>`<button data-n="${n}" aria-label="${n}">★</button>`).join('')}</div>`:'')+'</div>';
  document.querySelectorAll('.stars button').forEach(b=>b.onclick=async()=>{await api(`/api/track/${no}/rate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stars:b.dataset.n})});track();stats()});
 }catch(x){$('#tr').innerHTML=`<div class="msg">${esc(x.error||'Rakkoon uumame')}</div>`}}
$('#tb').onclick=track;$('#tn').onkeydown=e=>e.key==='Enter'&&track();
