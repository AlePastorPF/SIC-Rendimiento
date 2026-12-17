/* ============ ERROR DIAGNOSTICS ============ */
function showDebugBanner(msg){
  let b = document.getElementById('debug-banner');
  if(!b){
    b = document.createElement('div');
    b.id = 'debug-banner';
    b.style.cssText = 'position:fixed;bottom:0;left:0;right:0;background:#A8202E;color:#fff;padding:10px 16px;font-size:12px;z-index:99999;font-family:Arial,sans-serif;line-height:1.5;box-shadow:0 -2px 10px rgba(0,0,0,.3);';
    document.body.appendChild(b);
  }
  b.textContent = msg;
  b.style.display = 'block';
}
window.addEventListener('error', function(e){
  showDebugBanner('Se detecto un error cargando el reporte: ' + (e.message||'desconocido') + '. Si estas dentro de una vista previa, descarga el archivo .html y abrilo directamente en tu navegador.');
});

/* ============ STATE ============ */
let DATASET = [];
let MAXES = {};
let charts = { weekly:null, scatter:null };
let currentPage = 1;
const ROWS_PER_PAGE = 15;
let lastUpdateLabel = "planilla original";

/* ============ CHART.JS GLOBAL STYLE ============ */
if(typeof Chart !== 'undefined'){
  Chart.defaults.font.family = "'Poppins','Segoe UI',Arial,sans-serif";
  Chart.defaults.color = '#5B6470';
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(20,23,26,0.94)';
  Chart.defaults.plugins.tooltip.titleColor = '#ffffff';
  Chart.defaults.plugins.tooltip.bodyColor = '#E8F5FC';
  Chart.defaults.plugins.tooltip.titleFont = {weight:'700', size:12};
  Chart.defaults.plugins.tooltip.bodyFont = {size:11.5};
  Chart.defaults.plugins.tooltip.padding = 11;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.displayColors = false;
  Chart.defaults.plugins.tooltip.boxPadding = 4;
}
let LOGO_IMAGES = {};
let LOGO_IMAGES_SMALL = {};
let BALL_IMAGE = null;
let IMAGES_READY = false;

/* ============ OPPONENT LOGO MATCHING ============ */
const OPPONENT_PATTERNS = [
  {re:/champagnat/i, key:'Champagnat'},
  {re:/los\s*tilos/i, key:'LosTilos'},
  {re:/san\s*luis/i, key:'SanLuis'},
  {re:/san\s*cirano/i, key:'SanCirano'},
  {re:/\blprc\b/i, key:'LaPlata'},
  {re:/la\s*plata/i, key:'LaPlata'},
  {re:/\blmrc\b/i, key:'LosMatreros'},
  {re:/los\s*matreros/i, key:'LosMatreros'},
  {re:/plaza/i, key:'Plaza'},
  {re:/\bcrbv\b/i, key:'CRBV'},
  {re:/regatas\s*(bella\s*vista|b\.?\s*vista)/i, key:'CRBV'},
  {re:/\bcuba\b/i, key:'CUBA'},
  {re:/\bcasi\b/i, key:'CASI'},
  {re:/\bbac\b/i, key:'BAC'},
  {re:/belgrano\s*athletic/i, key:'BAC'},
  {re:/hindu/i, key:'Hindu'},
  {re:/newman/i, key:'Newman'},
  {re:/alumni/i, key:'Alumni'},
  {re:/atl[eé]tico\s*del\s*rosario/i, key:'Plaza'},
  {re:/\bba\b/i, key:'BA'},
  {re:/^buenos\s*aires$/i, key:'BA'},
  {re:/buenos\s*aires\s*c\s*&?\s*rc/i, key:'BA'}
];
function opponentLogoKey(actividad){
  for(const p of OPPONENT_PATTERNS){
    if(p.re.test(actividad)) return p.key;
  }
  return 'SIC';
}

const RUGBY_BALL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
<ellipse cx="20" cy="20" rx="17" ry="10.5" fill="#8B5A2B" stroke="#5A3818" stroke-width="1.5" transform="rotate(-32 20 20)"/>
<g stroke="#F4E9DC" stroke-width="1.3" transform="rotate(-32 20 20)">
<line x1="8" y1="20" x2="32" y2="20"/>
<line x1="14" y1="17" x2="14" y2="23"/>
<line x1="18" y1="16.3" x2="18" y2="23.7"/>
<line x1="22" y1="16.3" x2="22" y2="23.7"/>
<line x1="26" y1="17" x2="26" y2="23"/>
</g>
</svg>`;

function loadImage(src){
  return new Promise((resolve)=>{
    const img = new Image();
    img.onload = ()=>resolve(img);
    img.onerror = ()=>resolve(null);
    img.src = src;
  });
}

async function preloadImages(){
  const entries = Object.keys(LOGOS_B64);
  const results = await Promise.all(entries.map(k=>loadImage('data:image/png;base64,'+LOGOS_B64[k])));
  entries.forEach((k,i)=>{ LOGO_IMAGES[k] = results[i]; });
  const smallEntries = Object.keys(LOGOS_SMALL_B64);
  const smallResults = await Promise.all(smallEntries.map(k=>loadImage('data:image/png;base64,'+LOGOS_SMALL_B64[k])));
  smallEntries.forEach((k,i)=>{ LOGO_IMAGES_SMALL[k] = smallResults[i]; });
  BALL_IMAGE = await loadImage('data:image/svg+xml;utf8,'+encodeURIComponent(RUGBY_BALL_SVG));
  IMAGES_READY = true;
}

/* ============ DECODE RAW COLUMNAR DATA ============ */
function decodeRaw(raw){
  const cols = raw.cols;
  const dicts = raw.dicts;
  const idx = {};
  cols.forEach((c,i)=> idx[c]=i );
  return raw.data.map((row,i)=>{
    return {
      __id: i,
      Jugador: dicts.Jugador[row[idx.Jugador]],
      Temporada: row[idx.Temporada],
      Tipo: dicts.Tipo[row[idx.Tipo]],
      Actividad: dicts.Actividad[row[idx.Actividad]],
      Fecha: row[idx.Fecha],
      Puesto: dicts.Puesto[row[idx.Puesto]],
      Distancia: row[idx.Distancia]||0,
      HSR: row[idx.HSR]||0,
      EsfExpl: row[idx.EsfExpl]||0,
      RHIE: row[idx.RHIE]||0,
      BiG: row[idx.BiG]||0,
      Contactos: row[idx.Contactos]||0,
      MaxVel: row[idx.MaxVel]||0,
      DuracionMin: row[idx.DuracionMin]||0,
      MtsMin: row[idx.MtsMin]||0, MaxAcel: row[idx.MaxAcel]||0, ACDC: row[idx.ACDC]||0, ACDCmin: row[idx.ACDCmin]||0,
      DistExpMin: row[idx.DistExpMin]||0, DistExp: row[idx.DistExp]||0, EsfExplMin: row[idx.EsfExplMin]||0, PctHSR: row[idx.PctHSR]||0,
      RHIEMean: row[idx.RHIEMean]||0, RHIEMax: row[idx.RHIEMax]||0, BiGLargo: row[idx.BiGLargo]||0, BiGMedio: row[idx.BiGMedio]||0, BiGCorto: row[idx.BiGCorto]||0
    };
  });
}

/* ============ INDEX / MAXES ============ */
function safeDiv(v,m){ return m>0 ? (v/m) : 0; }

function computeMaxes(data){
  const m = {};
  data.forEach(r=>{
    const t = r.Temporada;
    if(!m[t]) m[t] = {Distancia:0,HSR:0,EsfExpl:0,RHIE:0,BiG:0,Contactos:0,MaxVel:0};
    const o = m[t];
    if(r.Distancia>o.Distancia) o.Distancia=r.Distancia;
    if(r.HSR>o.HSR) o.HSR=r.HSR;
    if(r.EsfExpl>o.EsfExpl) o.EsfExpl=r.EsfExpl;
    if(r.RHIE>o.RHIE) o.RHIE=r.RHIE;
    if(r.BiG>o.BiG) o.BiG=r.BiG;
    if(r.Contactos>o.Contactos) o.Contactos=r.Contactos;
    if(r.MaxVel>o.MaxVel) o.MaxVel=r.MaxVel;
  });
  return m;
}

function computeIndexForRow(r, maxes){
  const mo = maxes[r.Temporada];
  if(!mo) return 0;
  const parts = {
    Contactos: safeDiv(r.Contactos, mo.Contactos),
    Distancia: safeDiv(r.Distancia, mo.Distancia),
    EsfExpl: safeDiv(r.EsfExpl, mo.EsfExpl),
    RHIE: safeDiv(r.RHIE, mo.RHIE),
    HSR: safeDiv(r.HSR, mo.HSR),
    BiGinv: 1 - safeDiv(r.BiG, mo.BiG)
  };
  const idx = (parts.Contactos + parts.Distancia + parts.EsfExpl + parts.RHIE + parts.HSR + parts.BiGinv) / 6 * 100;
  return { value: idx, parts: parts };
}

function attachIndex(data){
  MAXES = computeMaxes(data);
  data.forEach(r=>{
    const res = computeIndexForRow(r, MAXES);
    r.Indice = res.value;
    r.IndiceParts = res.parts;
  });
  return data;
}

/* ============ SWC (per player, chronological) ============ */
function attachSWC(data){
  const byPlayer = {};
  data.forEach(r=>{
    if(!byPlayer[r.Jugador]) byPlayer[r.Jugador]=[];
    byPlayer[r.Jugador].push(r);
  });
  Object.keys(byPlayer).forEach(p=>{
    const arr = byPlayer[p].sort((a,b)=> parseLocalDate(a.Fecha) - parseLocalDate(b.Fecha));
    const vals = arr.map(r=>r.Indice);
    const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
    const variance = vals.reduce((a,b)=>a+(b-mean)*(b-mean),0)/Math.max(vals.length-1,1);
    const sd = Math.sqrt(variance);
    const swc = 0.2 * sd;
    arr.forEach((r,i)=>{
      r.SWC = swc;
      if(i===0){ r.PrevIndice = null; r.DeltaIndice = null; }
      else{
        r.PrevIndice = arr[i-1].Indice;
        r.DeltaIndice = r.Indice - arr[i-1].Indice;
      }
    });
  });
  return data;
}

function attachPlayerSeasonMax(data){
  const groups = {};
  data.forEach(r=>{
    const key = r.Jugador+'|'+r.Temporada;
    if(!groups[key]) groups[key] = [];
    groups[key].push(r);
  });
  Object.values(groups).forEach(arr=>{
    const maxIdx = Math.max(...arr.map(r=>r.Indice));
    arr.forEach(r=>{ r.PlayerSeasonMaxIndice = maxIdx>0 ? maxIdx : null; });
  });
  return data;
}

/* ============ RADAR COMPARISON: NORMALIZATION ============ */
const RADAR_METRICS = [
  {key:'Contactos', label:'Contactos'},
  {key:'Distancia', label:'Distancia'},
  {key:'EsfExpl', label:'Esf. Explosivos'},
  {key:'RHIE', label:'RHIE'},
  {key:'HSR', label:'HSR'},
  {key:'BiG', label:'BiG (menor = mejor)'}
];
let GLOBAL_MAXES = {Contactos:1,Distancia:1,EsfExpl:1,RHIE:1,HSR:1,BiG:1};

function computeGlobalMaxes(data){
  const m = {Contactos:0,Distancia:0,EsfExpl:0,RHIE:0,HSR:0,BiG:0};
  data.forEach(r=>{
    if(r.Contactos>m.Contactos) m.Contactos=r.Contactos;
    if(r.Distancia>m.Distancia) m.Distancia=r.Distancia;
    if(r.EsfExpl>m.EsfExpl) m.EsfExpl=r.EsfExpl;
    if(r.RHIE>m.RHIE) m.RHIE=r.RHIE;
    if(r.HSR>m.HSR) m.HSR=r.HSR;
    if(r.BiG>m.BiG) m.BiG=r.BiG;
  });
  Object.keys(m).forEach(k=>{ if(m[k]<=0) m[k]=1; });
  return m;
}

function radarNormalize(row){
  const out = {};
  RADAR_METRICS.forEach(m=>{
    const max = GLOBAL_MAXES[m.key] || 1;
    if(m.key==='BiG'){
      out[m.key] = Math.max(0, Math.min(100, (1 - row.BiG/max) * 100));
    } else {
      out[m.key] = Math.max(0, Math.min(100, (row[m.key]/max) * 100));
    }
  });
  return out;
}

/* ============ FORMAT HELPERS ============ */
function fmt1(v){ return (Math.round(v*10)/10).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1}); }
function fmt0(v){ return Math.round(v).toLocaleString('es-AR'); }
/* Convierte un string 'YYYY-MM-DD' (o un Date ya existente) en un Date de
   medianoche en la ZONA HORARIA LOCAL del navegador. Usar SIEMPRE esta
   funcion (y nunca "new Date('YYYY-MM-DD')" directo) para leer las fechas
   del dataset: "new Date('YYYY-MM-DD')" las interpreta como UTC, lo que en
   Argentina (UTC-3) hace que se muestren un dia antes del real. */
function parseLocalDate(input){
  if(input instanceof Date) return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  const s = String(input);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m){
    return new Date(parseInt(m[1],10), parseInt(m[2],10)-1, parseInt(m[3],10));
  }
  return new Date(s);
}

function fmtDate(d){
  const dt = parseLocalDate(d);
  const dd = String(dt.getDate()).padStart(2,'0');
  const mm = String(dt.getMonth()+1).padStart(2,'0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/* ============ PROXIMO PARTIDO (fixture oficial URBA Top 14 2026) ============ */
/* Fuente: fixture publicado por URBA para la Division Superior Top 14 2026
   (urba.org.ar/fixture). Se actualiza a mano cuando URBA publique cambios de
   fecha; el partido que se muestra se calcula solo, comparando la fecha de
   hoy contra este calendario completo (no hace falta tocar esto cada semana). */
const SIC_FIXTURE_2027 = [
  {fecha:'2027-03-13', rival:'Los Tilos', condicion:'Visitante'},
  {fecha:'2027-03-20', rival:'Regatas B Vista', condicion:'Local'},
  {fecha:'2027-04-03', rival:'Hindu', condicion:'Visitante'},
  {fecha:'2027-04-10', rival:'Belgrano Athletic', condicion:'Local'},
  {fecha:'2027-04-17', rival:'La Plata', condicion:'Visitante'},
  {fecha:'2027-04-24', rival:'Alumni', condicion:'Local'},
  {fecha:'2027-05-01', rival:'Atletico del Rosario', condicion:'Visitante'},
  {fecha:'2027-05-15', rival:'San Cirano', condicion:'Local'},
  {fecha:'2027-05-22', rival:'CUBA', condicion:'Visitante'},
  {fecha:'2027-05-29', rival:'Buenos Aires', condicion:'Local'},
  {fecha:'2027-06-05', rival:'CASI', condicion:'Visitante'},
  {fecha:'2027-06-12', rival:'San Luis', condicion:'Visitante'},
  {fecha:'2027-06-26', rival:'Newman', condicion:'Local'},
  {fecha:'2027-07-03', rival:'Los Tilos', condicion:'Local'},
  {fecha:'2027-07-10', rival:'Regatas B Vista', condicion:'Visitante'},
  {fecha:'2027-07-17', rival:'Hindu', condicion:'Local'},
  {fecha:'2027-07-31', rival:'Belgrano Athletic', condicion:'Visitante'},
  {fecha:'2027-08-07', rival:'La Plata', condicion:'Local'},
  {fecha:'2027-08-14', rival:'Alumni', condicion:'Visitante'},
  {fecha:'2027-08-21', rival:'Atletico del Rosario', condicion:'Local'},
  {fecha:'2027-08-28', rival:'San Cirano', condicion:'Visitante'},
  {fecha:'2027-09-11', rival:'CUBA', condicion:'Local'},
  {fecha:'2027-09-18', rival:'Buenos Aires', condicion:'Visitante'},
  {fecha:'2027-09-25', rival:'CASI', condicion:'Local'},
  {fecha:'2027-10-02', rival:'San Luis', condicion:'Local'},
  {fecha:'2027-10-09', rival:'Newman', condicion:'Visitante'}
];

function renderProximoPartido(){
  const widget = document.getElementById('proximo-partido-widget');
  if(!widget) return;
  const hoy = new Date();
  hoy.setHours(0,0,0,0);
  const proximos = SIC_FIXTURE_2027
    .filter(p => parseLocalDate(p.fecha) >= hoy)
    .sort((a,b)=> parseLocalDate(a.fecha) - parseLocalDate(b.fecha));
  const partido = proximos[0];
  if(!partido){
    widget.style.display = 'none';
    return;
  }
  const key = opponentLogoKey(partido.rival);
  const hasLogo = key !== 'SIC' && LOGOS_B64[key];
  const logoSrc = hasLogo ? ('data:image/png;base64,'+LOGOS_B64[key]) : '';
  const shield = hasLogo
    ? `<img src="${logoSrc}" alt="${partido.rival}" title="${partido.rival}">`
    : `<div class="proximo-sin-escudo" title="${partido.rival}">${partido.rival.split(' ').map(w=>w[0]).join('').slice(0,3).toUpperCase()}</div>`;
  widget.innerHTML = `
    <div class="proximo-label">Proximo partido</div>
    <div class="proximo-body">
      ${shield}
      <div class="proximo-info">
        <span class="proximo-condicion proximo-${partido.condicion.toLowerCase()}">${partido.condicion}</span>
        <span class="proximo-fecha">${fmtDate(partido.fecha)}</span>
      </div>
    </div>
  `;
  widget.style.display = 'flex';
}

/* ============ ALERTA DE VELOCIDAD (sin pico de temporada en +10 dias) ============ */
function renderSpeedAlert(){
  const container = document.getElementById('speed-alert-container');
  if(!container || !DATASET || DATASET.length===0) return;

  const temporadas = [...new Set(DATASET.map(r=>r.Temporada))];
  const currentSeason = temporadas.reduce((max,t)=> (t>max ? t : max), temporadas[0]);
  const seasonData = DATASET.filter(r=>r.Temporada===currentSeason && r.MaxVel>0);

  const byPlayer = {};
  seasonData.forEach(r=>{
    if(!byPlayer[r.Jugador]) byPlayer[r.Jugador] = [];
    byPlayer[r.Jugador].push(r);
  });

  const hoy = new Date();
  hoy.setHours(0,0,0,0);

  const alerts = [];
  Object.entries(byPlayer).forEach(([jugador, rows])=>{
    const seasonMaxVel = Math.max(...rows.map(r=>r.MaxVel));
    if(seasonMaxVel<=0) return;
    const threshold = seasonMaxVel*0.9;
    const qualifying = rows
      .filter(r=>r.MaxVel>=threshold)
      .sort((a,b)=> parseLocalDate(b.Fecha)-parseLocalDate(a.Fecha));
    if(qualifying.length===0) return;
    const lastHit = qualifying[0];
    const diasSince = Math.floor((hoy - parseLocalDate(lastHit.Fecha)) / 86400000);
    if(diasSince>10 && diasSince<=30){
      alerts.push({jugador, diasSince, lastFecha: lastHit.Fecha, seasonMaxVel, threshold});
    }
  });

  if(alerts.length===0){
    container.innerHTML = `<div class="speed-alert-ok">\u2705 Ningun jugador esta en la ventana de alerta: no hay nadie entre 10 y 30 dias sin alcanzar el 90% de su pico personal de la temporada ${currentSeason}.</div>`;
    return;
  }

  alerts.sort((a,b)=> b.diasSince-a.diasSince);

  container.innerHTML = alerts.map(a=>{
    const badgeClass = a.diasSince>=21 ? '' : 'warn-mid';
    return `<div class="speed-alert-item">
      <div class="speed-alert-jugador">${a.jugador}</div>
      <div class="speed-alert-detail">
        <span class="speed-alert-dias ${badgeClass}">${a.diasSince} dias</span>
        sin alcanzar el 90% (${fmt1(a.threshold)} km/h) de su pico de temporada (${fmt1(a.seasonMaxVel)} km/h) &middot; ultima vez: ${fmtDate(a.lastFecha)}
      </div>
    </div>`;
  }).join('');
}

function shortName(name){
  const parts = name.trim().split(/\s+/);
  if(parts.length===1) return parts[0];
  return parts[0][0]+'. '+parts[parts.length-1];
}
function shortActividad(r){
  const a = r.Actividad || '';
  const vsMatch = a.match(/vs\.?\s*(.+)/i);
  if(vsMatch){
    let riv = vsMatch[1].trim();
    riv = riv.replace(/\s*\(.*\)\s*$/,'').trim();
    return riv.length>14 ? riv.slice(0,13)+'.' : riv;
  }
  if(r.Tipo==='Entrenamiento') return 'Entren.';
  return a.length>14 ? a.slice(0,13)+'.' : a;
}

/* ============ FILTER STATE ============ */
function getFilterValues(){
  const startInput = document.getElementById('timeline-start');
  const endInput = document.getElementById('timeline-end');
  let tStart = startInput && startInput.value ? Number(startInput.value) : null;
  let tEnd = endInput && endInput.value ? Number(endInput.value) : null;
  if(tStart!==null && tEnd!==null && tStart>tEnd){ const t=tStart; tStart=tEnd; tEnd=t; }
  return {
    temporada: document.getElementById('f-temporada').value,
    tipo: document.getElementById('f-tipo').value,
    actividad: getCheckedValues(document.getElementById('f-actividad-list')),
    jugador: getCheckedValues(document.getElementById('f-jugador-list')),
    puesto: getCheckedValues(document.getElementById('f-puesto-list')),
    timelineStart: tStart,
    timelineEnd: tEnd
  };
}

function applyFilters(data, f){
  return data.filter(r=>{
    if(f.temporada!=='__ALL__' && String(r.Temporada)!==f.temporada) return false;
    if(f.tipo!=='__ALL__' && r.Tipo!==f.tipo) return false;
    if(f.actividad.length>0 && !f.actividad.includes(r.Actividad)) return false;
    if(f.jugador.length>0 && !f.jugador.includes(r.Jugador)) return false;
    if(f.puesto.length>0 && !f.puesto.includes(r.Puesto)) return false;
    if(f.timelineStart!==null && f.timelineEnd!==null){
      const di = dayIndex(r.Fecha);
      if(di<f.timelineStart || di>f.timelineEnd) return false;
    }
    return true;
  });
}

/* ============ GENERIC CHECKBOX-DROPDOWN HELPERS ============ */
let ALL_CHECKBOX_DROPDOWNS = [];

function getCheckedValues(list){
  if(!list) return [];
  return [...list.querySelectorAll('input[type="checkbox"]:checked')].map(cb=>cb.value);
}

function filterCheckboxItems(list, query){
  const q = query.trim().toLowerCase();
  list.querySelectorAll('.checkbox-item').forEach(item=>{
    const name = item.textContent.trim().toLowerCase();
    item.classList.toggle('no-match', q.length>0 && !name.includes(q));
  });
}

function updateDropdownLabel(listId, labelId, allLabel){
  const list = document.getElementById(listId);
  const label = document.getElementById(labelId);
  if(!list || !label) return;
  const selected = getCheckedValues(list);
  if(selected.length===0) label.textContent = allLabel;
  else if(selected.length<=2) label.textContent = selected.join(', ');
  else label.textContent = `${selected.length} seleccionados`;
}

function populateCheckboxList(listId, values, preserveSelection){
  const list = document.getElementById(listId);
  if(!list) return;
  const prevChecked = preserveSelection===false ? new Set() : new Set(getCheckedValues(list));
  if(values.length===0){
    list.innerHTML = '<div class="checkbox-empty">Sin opciones disponibles.</div>';
    return;
  }
  list.innerHTML = values.map(v=>{
    const esc = v.replace(/"/g,'&quot;');
    const checked = prevChecked.has(v) ? 'checked' : '';
    return `<label class="checkbox-item"><input type="checkbox" value="${esc}" ${checked}> ${v}</label>`;
  }).join('');
}

function closeAllDropdowns(except){
  ALL_CHECKBOX_DROPDOWNS.forEach(d=>{
    if(d.dropdown===except) return;
    d.dropdown.classList.remove('open');
    d.panel.hidden = true;
  });
}

function wireCheckboxDropdown(cfg){
  const dropdown = document.getElementById(cfg.dropdownId);
  const toggle = document.getElementById(cfg.toggleId);
  const panel = document.getElementById(cfg.panelId);
  const list = document.getElementById(cfg.listId);
  const search = document.getElementById(cfg.searchId);
  if(!dropdown || !toggle || !panel || !list) return;

  toggle.addEventListener('click', (e)=>{
    e.stopPropagation();
    closeAllDropdowns(dropdown);
    const isOpen = dropdown.classList.toggle('open');
    panel.hidden = !isOpen;
    if(isOpen && search){ search.value=''; filterCheckboxItems(list,''); search.focus(); }
  });
  if(search){
    search.addEventListener('click', (e)=>e.stopPropagation());
    search.addEventListener('input', ()=>{ filterCheckboxItems(list, search.value); });
  }
  list.addEventListener('change', (e)=>{
    if(e.target && e.target.type==='checkbox'){
      updateDropdownLabel(cfg.listId, cfg.labelId, cfg.allLabel);
      if(cfg.onChange) cfg.onChange();
    }
  });

  ALL_CHECKBOX_DROPDOWNS.push({dropdown, panel});
}

document.addEventListener('click', (e)=>{
  ALL_CHECKBOX_DROPDOWNS.forEach(d=>{
    if(d.dropdown.classList.contains('open') && !d.dropdown.contains(e.target)){
      d.dropdown.classList.remove('open');
      d.panel.hidden = true;
    }
  });
});


/* ============ TIMELINE ============ */
function dayIndex(dateStr){
  const dt = parseLocalDate(dateStr);
  return Math.floor(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate())/86400000);
}
function dayIndexToDate(idx){
  const utc = new Date(idx*86400000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}
function fmtShortDate(idx){
  return fmtDate(dayIndexToDate(idx));
}

function timelineScopeData(){
  const temp = document.getElementById('f-temporada').value;
  return DATASET.filter(r=> temp==='__ALL__' || String(r.Temporada)===temp);
}

function initTimelineDomain(){
  const scope = timelineScopeData();
  if(scope.length===0) return;
  const idxs = scope.map(r=>dayIndex(r.Fecha));
  const min = Math.min(...idxs);
  const max = Math.max(...idxs);
  const startInput = document.getElementById('timeline-start');
  const endInput = document.getElementById('timeline-end');
  startInput.min = min; startInput.max = max; startInput.step = 1; startInput.value = min;
  endInput.min = min; endInput.max = max; endInput.step = 1; endInput.value = max;
  updateTimelineFillAndLabel();
  renderTimelineMarkers(scope);
}

function updateTimelineFillAndLabel(){
  const startInput = document.getElementById('timeline-start');
  const endInput = document.getElementById('timeline-end');
  const fill = document.getElementById('timeline-range-fill');
  const label = document.getElementById('timeline-range-label');
  const min = Number(startInput.min), max = Number(startInput.max);
  let s = Number(startInput.value), e = Number(endInput.value);
  if(s>e){ const t=s; s=e; e=t; }
  const range = Math.max(max-min,1);
  const pctStart = ((s-min)/range)*100;
  const pctEnd = ((e-min)/range)*100;
  fill.style.left = pctStart+'%';
  fill.style.width = (pctEnd-pctStart)+'%';
  label.textContent = fmtShortDate(s) + '  \u2192  ' + fmtShortDate(e);
}

function renderTimelineMarkers(scope){
  const startInput = document.getElementById('timeline-start');
  const min = Number(startInput.min), max = Number(startInput.max);
  const range = Math.max(max-min,1);
  const seen = new Set();
  const uniqueActs = [];
  scope.slice().sort((a,b)=> parseLocalDate(a.Fecha)-parseLocalDate(b.Fecha)).forEach(r=>{
    if(seen.has(r.Actividad)) return;
    seen.add(r.Actividad);
    uniqueActs.push(r);
  });
  const currentActividades = new Set(getCheckedValues(document.getElementById('f-actividad-list')));
  const holder = document.getElementById('timeline-markers');
  holder.innerHTML = uniqueActs.map(r=>{
    const di = dayIndex(r.Fecha);
    const pct = ((di-min)/range)*100;
    const cls = ['timeline-marker'];
    if(r.Tipo==='Entrenamiento') cls.push('entren');
    if(currentActividades.has(r.Actividad)) cls.push('selected');
    const title = `${r.Actividad} - ${fmtDate(r.Fecha)}`.replace(/"/g,'&quot;');
    return `<div class="${cls.join(' ')}" style="left:${pct}%;" data-actividad="${r.Actividad.replace(/"/g,'&quot;')}" title="${title}"></div>`;
  }).join('');

  holder.querySelectorAll('.timeline-marker').forEach(el=>{
    el.addEventListener('click', ()=>{
      const act = el.getAttribute('data-actividad');
      const list = document.getElementById('f-actividad-list');
      list.querySelectorAll('input[type="checkbox"]').forEach(cb=>{ cb.checked = (cb.value===act); });
      updateDropdownLabel('f-actividad-list','f-actividad-label','Todas');
      renderAll();
    });
  });
}

/* ============ POPULATE FILTER OPTIONS ============ */
function populateFilters(keepSelection){
  const preserve = keepSelection===false ? false : true;
  const temporadas = [...new Set(DATASET.map(r=>r.Temporada))].sort((a,b)=>b-a);
  const selTemp = document.getElementById('f-temporada');
  const prevTemp = selTemp.value;
  selTemp.innerHTML = '<option value="__ALL__">Todas las temporadas</option>' +
    temporadas.map(t=>`<option value="${t}">${t}</option>`).join('');
  if(prevTemp && [...selTemp.options].some(o=>o.value===prevTemp)) selTemp.value = prevTemp;
  else if(temporadas.map(String).includes('2026')) selTemp.value = '2026';
  else if(temporadas.length) selTemp.value = String(temporadas[0]);

  refreshActividadYJugadorOptions(preserve);
  initTimelineDomain();
  try{ populateTop4Selector(); }catch(e){ console.error('top4 selector populate error', e); }
}

/* ============ Vinculacion bidireccional Jugador <-> Puesto ============ */
function refreshJugadorOptionsFromPuesto(){
  const f = getFilterValues();
  const scope = DATASET.filter(r=>{
    if(f.temporada!=='__ALL__' && String(r.Temporada)!==f.temporada) return false;
    if(f.puesto.length>0 && !f.puesto.includes(r.Puesto)) return false;
    return true;
  });
  const jugadores = [...new Set(scope.map(r=>r.Jugador))].sort();
  populateCheckboxList('f-jugador-list', jugadores, true);
  updateDropdownLabel('f-jugador-list','f-jugador-label','Todos los jugadores');
}

function refreshPuestoOptionsFromJugador(){
  const f = getFilterValues();
  const scope = DATASET.filter(r=>{
    if(f.temporada!=='__ALL__' && String(r.Temporada)!==f.temporada) return false;
    if(f.jugador.length>0 && !f.jugador.includes(r.Jugador)) return false;
    return true;
  });
  const puestosPresentes = [...new Set(scope.map(r=>r.Puesto).filter(p=>p && p.trim()!==''))];
  const puestos = POSITION_ORDER.filter(p=>puestosPresentes.includes(p))
    .concat(puestosPresentes.filter(p=>!POSITION_ORDER.includes(p)).sort());
  populateCheckboxList('f-puesto-list', puestos, true);
  updateDropdownLabel('f-puesto-list','f-puesto-label','Todos los puestos');
}

function refreshActividadYJugadorOptions(keepSelection){
  const f = getFilterValues();
  const scoped = DATASET.filter(r=>{
    if(f.temporada!=='__ALL__' && String(r.Temporada)!==f.temporada) return false;
    return true;
  });

  const selTipo = document.getElementById('f-tipo');
  const prevTipo = keepSelection ? selTipo.value : '__ALL__';
  const tipos = [...new Set(scoped.map(r=>r.Tipo))].sort();
  selTipo.innerHTML = '<option value="__ALL__">Todos</option>' + tipos.map(t=>`<option value="${t}">${t}</option>`).join('');
  if(prevTipo && [...selTipo.options].some(o=>o.value===prevTipo)) selTipo.value = prevTipo;
  else if(tipos.includes('Partido')) selTipo.value = 'Partido';

  const actividades = [...new Set(scoped.map(r=>r.Actividad))].sort();
  populateCheckboxList('f-actividad-list', actividades, keepSelection);
  updateDropdownLabel('f-actividad-list','f-actividad-label','Todas');

  const jugadores = [...new Set(scoped.map(r=>r.Jugador))].sort();
  populateCheckboxList('f-jugador-list', jugadores, keepSelection);
  updateDropdownLabel('f-jugador-list','f-jugador-label','Todos los jugadores');

  const puestosPresentes = [...new Set(scoped.map(r=>r.Puesto).filter(p=>p && p.trim()!==''))];
  const puestos = POSITION_ORDER.filter(p=>puestosPresentes.includes(p))
    .concat(puestosPresentes.filter(p=>!POSITION_ORDER.includes(p)).sort());
  populateCheckboxList('f-puesto-list', puestos, keepSelection);
  updateDropdownLabel('f-puesto-list','f-puesto-label','Todos los puestos');
}

/* ============ GAUGE (SVG speedometer) ============ */
function renderGauge(value, maxScale){
  const holder = document.getElementById('gauge-svg-holder');
  const w=280,h=175,cx=140,cy=155,r=118;
  const startAngle=180, endAngle=0;

  const toXY=(angDeg,rad)=>{
    const rd = angDeg*Math.PI/180;
    return [cx + rad*Math.cos(rd), cy - rad*Math.sin(rd)];
  };
  const arcPath=(fromDeg,toDeg,rad)=>{
    const [x1,y1]=toXY(fromDeg,rad);
    const [x2,y2]=toXY(toDeg,rad);
    const largeArc = Math.abs(fromDeg-toDeg) > 180 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rad} ${rad} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  const pct = Math.max(0,Math.min(1, maxScale>0 ? value/maxScale : 0));
  const needleAngle = startAngle - pct*(startAngle-endAngle);

  const zoneStops = [
    {from:180, to:120},
    {from:120, to:65},
    {from:65,  to:0}
  ];
  const zoneColors = ['#BFE6F7','#2FA8DE','#0E3A52'];

  let zonesSvg = '';
  zoneStops.forEach((z,i)=>{
    zonesSvg += `<path d="${arcPath(z.from,z.to,r)}" stroke="${zoneColors[i]}" stroke-width="20" fill="none" stroke-linecap="butt"/>`;
  });

  const majorStep = maxScale/8;
  let ticksSvg = '';
  let labelsSvg = '';
  for(let i=0;i<=8;i++){
    const val = i*majorStep;
    const ang = startAngle - (val/maxScale)*(startAngle-endAngle);
    const [ox,oy] = toXY(ang, r+11);
    const [ix,iy] = toXY(ang, r-3);
    ticksSvg += `<line x1="${ix.toFixed(2)}" y1="${iy.toFixed(2)}" x2="${ox.toFixed(2)}" y2="${oy.toFixed(2)}" stroke="#14171A" stroke-width="2.2"/>`;
    const [lx,ly] = toXY(ang, r+24);
    labelsSvg += `<text x="${lx.toFixed(2)}" y="${(ly+4).toFixed(2)}" font-size="10.5" font-weight="600" fill="#5B6470" text-anchor="middle">${Math.round(val)}</text>`;
    for(let j=1;j<4;j++){
      const subVal = val + (majorStep/4)*j;
      if(subVal>maxScale) break;
      const subAng = startAngle - (subVal/maxScale)*(startAngle-endAngle);
      const [sox,soy] = toXY(subAng, r+6);
      const [six,siy] = toXY(subAng, r-3);
      ticksSvg += `<line x1="${six.toFixed(2)}" y1="${siy.toFixed(2)}" x2="${sox.toFixed(2)}" y2="${soy.toFixed(2)}" stroke="#B9C1C9" stroke-width="1.2"/>`;
    }
  }

  const [nx,ny] = toXY(needleAngle, r-20);
  const [tailX,tailY] = toXY(needleAngle+180, 14);
  const needleWidth = 5;
  const perp = needleAngle+90;
  const [bx1,by1] = toXY(perp, needleWidth);
  const [bx2,by2] = toXY(perp+180, needleWidth);

  const svg = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <radialGradient id="hubGrad" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#4CB8E8"/>
        <stop offset="55%" stop-color="#14171A"/>
        <stop offset="100%" stop-color="#000"/>
      </radialGradient>
      <linearGradient id="needleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#E8455A"/>
        <stop offset="100%" stop-color="#A8202E"/>
      </linearGradient>
      <filter id="gaugeShadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#000" flood-opacity="0.28"/>
      </filter>
    </defs>
    <path d="${arcPath(182,-2,r+13)}" stroke="#DDE3E8" stroke-width="2" fill="none"/>
    ${zonesSvg}
    <path d="${arcPath(180,0,r+12)}" stroke="#0B0D0F" stroke-width="2.5" fill="none"/>
    <path d="${arcPath(180,0,r-11)}" stroke="#0B0D0F" stroke-width="2.5" fill="none"/>
    ${ticksSvg}
    ${labelsSvg}
    <g filter="url(#gaugeShadow)">
      <polygon points="${nx.toFixed(2)},${ny.toFixed(2)} ${bx1.toFixed(2)},${by1.toFixed(2)} ${tailX.toFixed(2)},${tailY.toFixed(2)} ${bx2.toFixed(2)},${by2.toFixed(2)}" fill="url(#needleGrad)"/>
      <circle cx="${cx}" cy="${cy}" r="13" fill="url(#hubGrad)" stroke="#000" stroke-width="1"/>
      <circle cx="${(cx-4)}" cy="${(cy-4)}" r="3.2" fill="#ffffff" opacity="0.55"/>
    </g>
  </svg>`;
  holder.innerHTML = svg;
}

/* ============ WEEKLY AGG (bar+line) ============ */
function isoWeekKey(dateStr){
  const d = parseLocalDate(dateStr);
  d.setHours(0,0,0,0);
  const day = (d.getDay()+6)%7;
  d.setDate(d.getDate()-day);
  return d;
}
function weekLabel(d){
  return d.toLocaleDateString('es-AR',{day:'2-digit',month:'short'});
}

function weeklyValueLabelsPlugin(showLabels){
  return {
    id:'weeklyValueLabels',
    afterDatasetsDraw(chart){
      if(!showLabels) return;
      const {ctx} = chart;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '700 10px Poppins, Arial, sans-serif';

      const barMeta = chart.getDatasetMeta(0);
      const distData = chart.data.datasets[0].data;
      ctx.fillStyle = '#136A9E';
      barMeta.data.forEach((el,i)=>{
        const v = distData[i];
        if(v===undefined || v===null) return;
        ctx.fillText(v.toLocaleString('es-AR'), el.x, el.y-8);
      });

      const lineMeta = chart.getDatasetMeta(1);
      const esfData = chart.data.datasets[1].data;
      ctx.fillStyle = '#14171A';
      lineMeta.data.forEach((el,i)=>{
        const v = esfData[i];
        if(v===undefined || v===null) return;
        ctx.fillText(String(v), el.x, el.y-10);
      });
      ctx.restore();
    }
  };
}

function renderWeeklyChart(filtered){
  const map = {};
  filtered.forEach(r=>{
    const wk = isoWeekKey(r.Fecha);
    const key = wk.getTime();
    if(!map[key]) map[key] = {date:wk, dist:0, esf:0};
    map[key].dist += r.Distancia;
    map[key].esf += r.EsfExpl;
  });
  const weeks = Object.values(map).sort((a,b)=>a.date-b.date);
  const labels = weeks.map(w=>weekLabel(w.date));
  const dist = weeks.map(w=>Math.round(w.dist));
  const esf = weeks.map(w=>Math.round(w.esf));

  const ctx = document.getElementById('chart-weekly');
  if(charts.weekly) charts.weekly.destroy();

  const canvasCtx = ctx.getContext && ctx.getContext('2d');
  let barGradient = '#2FA8DE';
  let lineAreaGradient = 'rgba(20,23,26,0.10)';
  if(canvasCtx){
    const bg = canvasCtx.createLinearGradient(0,0,0,300);
    bg.addColorStop(0,'#4CC3F0');
    bg.addColorStop(1,'#136A9E');
    barGradient = bg;
    const lg = canvasCtx.createLinearGradient(0,0,0,300);
    lg.addColorStop(0,'rgba(20,23,26,0.16)');
    lg.addColorStop(1,'rgba(20,23,26,0.0)');
    lineAreaGradient = lg;
  }

  charts.weekly = new Chart(ctx,{
    data:{
      labels: labels,
      datasets:[
        {type:'bar', label:'Distancia (m)', data:dist, backgroundColor:barGradient, hoverBackgroundColor:'#2FA8DE', borderRadius:5, yAxisID:'y', order:2, barThickness: labels.length>20?6: undefined},
        {type:'line', label:'Esfuerzos explosivos', data:esf, borderColor:'#14171A', backgroundColor:lineAreaGradient, fill:true, yAxisID:'y1', order:1, tension:.35, pointRadius:3.5, pointBackgroundColor:'#fff', pointBorderColor:'#14171A', pointBorderWidth:2, pointHoverRadius:6, borderWidth:2.5}
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{padding:{top:18}},
      interaction:{mode:'index', intersect:false},
      plugins:{ legend:{display:false},
        tooltip:{callbacks:{label:(c)=> c.dataset.label+': '+ c.formattedValue }}
      },
      scales:{
        x:{ ticks:{ maxRotation: labels.length>15?60:0, autoSkip: labels.length>25, font:{size:10.5} } , grid:{display:false} },
        y:{ position:'left', title:{display:true,text:'Distancia (m)', font:{size:11,weight:600}}, grid:{color:'#EEF1F4'}, ticks:{font:{size:10.5}} },
        y1:{ position:'right', title:{display:true,text:'Esf. explosivos', font:{size:11,weight:600}}, grid:{drawOnChartArea:false}, ticks:{font:{size:10.5}} }
      }
    },
    plugins:[weeklyValueLabelsPlugin(labels.length<=18)]
  });

  const weeklyNote = document.getElementById('weekly-note');
  if(weeklyNote){
    weeklyNote.textContent = labels.length<=18
      ? `Los valores sobre cada columna y punto son el total semanal de distancia y esfuerzos explosivos.`
      : `Mostrando ${labels.length} semanas. Los valores de referencia se ocultan cuando hay mas de 18 semanas para no saturar el grafico; use los filtros para acotar el periodo, o pase el mouse sobre cada punto.`;
  }
}

/* ============ SCATTER ============ */
function labelsPlugin(showLabels){
  return {
    id:'pointLabels',
    afterDatasetsDraw(chart){
      if(!showLabels) return;
      const {ctx} = chart;
      chart.data.datasets.forEach((ds,di)=>{
        const meta = chart.getDatasetMeta(di);
        meta.data.forEach((pt,i)=>{
          const d = ds.data[i];
          if(!d || !d._label) return;
          ctx.save();
          ctx.textAlign = 'left';
          ctx.font = '600 9.5px Poppins, Arial, sans-serif';
          ctx.fillStyle = '#14171A';
          ctx.fillText(d._label, pt.x+6, pt.y+1);
          ctx.font = '9px Poppins, Arial, sans-serif';
          ctx.fillStyle = '#8C94A0';
          ctx.fillText(d._actividadLabel, pt.x+6, pt.y+11);
          ctx.restore();
        });
      });
    }
  };
}

function pointImageFor(r){
  if(!IMAGES_READY) return undefined;
  if(r.Tipo==='Entrenamiento') return undefined;
  const key = opponentLogoKey(r.Actividad);
  return LOGO_IMAGES_SMALL[key] || LOGO_IMAGES_SMALL['SIC'] || undefined;
}

function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}

function meanLinesPlugin(meanX, meanY, nameX, nameY){
  return {
    id:'meanLines',
    afterDatasetsDraw(chart){
      const {ctx, chartArea, scales} = chart;
      if(!chartArea) return;
      const xPix = scales.x.getPixelForValue(meanX);
      const yPix = scales.y.getPixelForValue(meanY);
      ctx.save();
      ctx.setLineDash([6,4]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(20,23,26,0.55)';
      ctx.beginPath();
      ctx.moveTo(xPix, chartArea.top);
      ctx.lineTo(xPix, chartArea.bottom);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(47,168,222,0.85)';
      ctx.beginPath();
      ctx.moveTo(chartArea.left, yPix);
      ctx.lineTo(chartArea.right, yPix);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 10px Poppins, Arial, sans-serif';
      const labelX = 'Media '+(nameX||'X')+': '+fmt1(meanX);
      const wX = ctx.measureText(labelX).width;
      const pillX = Math.min(xPix+8, chartArea.right-wX-20);
      ctx.fillStyle = '#14171A';
      roundRect(ctx, pillX, chartArea.top+6, wX+16, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelX, pillX+8, chartArea.top+16);

      const labelY = 'Media '+(nameY||'Y')+': '+fmt1(meanY);
      const wY = ctx.measureText(labelY).width;
      const pillY = chartArea.right-wY-20;
      const pillYtop = Math.max(yPix-26, chartArea.top+6);
      ctx.fillStyle = '#2FA8DE';
      roundRect(ctx, pillY, pillYtop, wY+16, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#14171A';
      ctx.fillText(labelY, pillY+8, pillYtop+10);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
  };
}

function fmtAx(v){ return Math.abs(v)>=100 ? Math.round(v).toLocaleString('es-AR') : (Math.round(v*10)/10).toLocaleString('es-AR'); }
const SCATTER_PARAMS = [
  {key:'Indice', label:'Indice de Rugby Union'},
  {key:'DuracionMin', label:'Duracion (min)'},
  {key:'Distancia', label:'Distancia'},
  {key:'MtsMin', label:'Mts/Min'},
  {key:'MaxAcel', label:'Max Acel'},
  {key:'ACDC', label:'# ACDC'},
  {key:'ACDCmin', label:'# ACDC / min'},
  {key:'DistExpMin', label:'Dist Exp / min'},
  {key:'DistExp', label:'Dist Exp'},
  {key:'EsfExpl', label:'Esf Expl'},
  {key:'EsfExplMin', label:'Esf Expl / Min'},
  {key:'HSR', label:'HSR (>5 m/s)'},
  {key:'PctHSR', label:'% HSR (>5 m/s)'},
  {key:'RHIE', label:'RHIE Total Bouts'},
  {key:'RHIEMean', label:'RHIE Efforts per Bout - Mean'},
  {key:'RHIEMax', label:'RHIE Efforts per Bout - Max'},
  {key:'BiG', label:'# BiG'},
  {key:'BiGLargo', label:'BiG (Largo)'},
  {key:'BiGMedio', label:'BiG (Medio)'},
  {key:'BiGCorto', label:'BiG (Corto)'},
  {key:'Contactos', label:'Contactos'}
];
let scatterAxisX = 'Indice', scatterAxisY = 'Contactos';
let lastScatterData = null;
function scatterLabel(k){ const p = SCATTER_PARAMS.find(p=>p.key===k); return p ? p.label : k; }
function scatterVal(r,k){ const v = r[k]; return (v===null||v===undefined||isNaN(v)) ? 0 : Math.round(v*100)/100; }
function initScatterAxisSelects(){
  ['x','y'].forEach(ax=>{
    const sel = document.getElementById('scatter-axis-'+ax);
    if(!sel || sel.options.length) return;
    SCATTER_PARAMS.forEach(p=>{ const o=document.createElement('option'); o.value=p.key; o.textContent=p.label; sel.appendChild(o); });
    sel.value = ax==='x' ? scatterAxisX : scatterAxisY;
    sel.addEventListener('change', ()=>{
      if(ax==='x') scatterAxisX = sel.value; else scatterAxisY = sel.value;
      if(lastScatterData) renderScatter(lastScatterData);
    });
  });
}

function renderScatter(filtered){
  lastScatterData = filtered;
  initScatterAxisSelects();
  const xLabel = scatterLabel(scatterAxisX), yLabel = scatterLabel(scatterAxisY);
  const points = filtered.map(r=>({
    x: scatterVal(r, scatterAxisX),
    y: scatterVal(r, scatterAxisY),
    _label: filtered.length<=80 ? shortName(r.Jugador) : null,
    _actividadLabel: filtered.length<=80 ? shortActividad(r) : null,
    jugador: r.Jugador,
    actividad: r.Actividad,
    fecha: r.Fecha,
    tipo: r.Tipo
  }));
  const pointStyles = filtered.map(r=> pointImageFor(r) || 'circle');
  const usingAnyImages = IMAGES_READY;
  const meanX = points.length ? points.reduce((a,p)=>a+p.x,0)/points.length : 0;
  const meanY = points.length ? points.reduce((a,p)=>a+p.y,0)/points.length : 0;

  const ctx = document.getElementById('chart-scatter');
  if(charts.scatter) charts.scatter.destroy();
  const showLabels = points.length<=80;
  charts.scatter = new Chart(ctx,{
    type:'scatter',
    data:{ datasets:[{
      label:'Jugador / actividad',
      data: points,
      backgroundColor:'rgba(47,168,222,0.75)',
      borderColor:'#ffffff',
      borderWidth:1.5,
      hoverBackgroundColor:'#2FA8DE',
      hoverBorderColor:'#14171A',
      hoverBorderWidth:2,
      pointStyle: usingAnyImages ? pointStyles : undefined,
      pointRadius: 4.5,
      pointHoverRadius: 7
    }]},
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{padding:{right:60,top:16}},
      plugins:{
        legend:{display:false},
        tooltip:{ callbacks:{
          label:(c)=>{
            const d = c.raw;
            const tipoLbl = d.tipo==='Entrenamiento' ? 'Entrenamiento' : ('vs. '+d.actividad.replace(/^SIC\s*vs\s*/i,''));
            return [ d.jugador, tipoLbl, fmtDate(d.fecha), xLabel+': '+fmtAx(d.x)+'  '+yLabel+': '+fmtAx(d.y) ];
          }
        }}
      },
      scales:{
        x:{ title:{display:true,text:xLabel}, grid:{color:'#EEF1F4'} },
        y:{ title:{display:true,text:yLabel}, grid:{color:'#EEF1F4'}, beginAtZero:true }
      }
    },
    plugins:[labelsPlugin(showLabels), meanLinesPlugin(meanX, meanY, xLabel, yLabel)]
  });

  const note = document.getElementById('scatter-note');
  if(!showLabels){
    note.textContent = `Mostrando ${points.length} registros. Los nombres directos sobre el grafico se ocultan cuando hay mas de 80 puntos; use los filtros para reducirlos, o pase el mouse sobre un punto para ver el detalle.`;
  } else {
    note.textContent = `Mostrando ${points.length} registros. Pase el mouse sobre un punto para ver jugador, actividad y fecha.`;
  }
}

/* ============ KPI CARDS ============ */
const PARAM_LABELS = [
  {key:'Contactos', label:'Contactos'},
  {key:'Distancia', label:'Distancia'},
  {key:'EsfExpl', label:'Esf.Expl'},
  {key:'RHIE', label:'RHIE'},
  {key:'HSR', label:'HSR'},
  {key:'BiGinv', label:'BiG (inv)'}
];

function renderKpiCards(filtered, f, fullDataInSeason){
  const n = filtered.length;
  document.getElementById('kpi1-n').textContent = n + (n===1?' actividad':' actividades');

  if(n===0){
    document.getElementById('kpi1-value').textContent = '\u2014';
    document.getElementById('kpi1-params').innerHTML = '';
  } else {
    const avgIdx = filtered.reduce((a,r)=>a+r.Indice,0)/n;
    document.getElementById('kpi1-value').textContent = fmt1(avgIdx);
    const avgParts = {};
    PARAM_LABELS.forEach(p=> avgParts[p.key] = filtered.reduce((a,r)=>a+r.IndiceParts[p.key],0)/n );
    document.getElementById('kpi1-params').innerHTML = PARAM_LABELS.map(p=>{
      const pct = Math.round(avgParts[p.key]*100);
      return `<div class="param-row"><span class="param-name">${p.label}</span><div class="param-bar"><div class="param-bar-fill" style="width:${Math.min(100,Math.max(0,pct))}%"></div></div><span class="param-pct">${pct}%</span></div>`;
    }).join('');
  }

  const seasonAvg = fullDataInSeason.length ? fullDataInSeason.reduce((a,r)=>a+r.Indice,0)/fullDataInSeason.length : null;
  const kpi2val = document.getElementById('kpi2-value');
  const kpi2tag = document.getElementById('kpi2-tag');
  const kpi2foot = document.getElementById('kpi2-foot');
  if(n===0 || seasonAvg===null){
    kpi2val.textContent = '\u2014'; kpi2val.className='delta-value flat';
    kpi2tag.textContent = 'Sin datos'; kpi2tag.className='delta-tag flat';
    kpi2foot.textContent='';
  } else {
    const avgIdx = filtered.reduce((a,r)=>a+r.Indice,0)/n;
    const diff = avgIdx - seasonAvg;
    const cls = diff>1 ? 'up' : diff<-1 ? 'down' : 'flat';
    kpi2val.textContent = (diff>=0?'+':'')+fmt1(diff);
    kpi2val.className = 'delta-value '+cls;
    kpi2tag.textContent = cls==='up' ? 'Por encima del promedio' : cls==='down' ? 'Por debajo del promedio' : 'En linea con el promedio';
    kpi2tag.className = 'delta-tag '+cls;
    kpi2foot.textContent = `Promedio de temporada: ${fmt1(seasonAvg)} (${fullDataInSeason.length} actividades)`;
  }

  const kpi3val = document.getElementById('kpi3-value');
  const kpi3tag = document.getElementById('kpi3-tag');
  const kpi3foot = document.getElementById('kpi3-foot');
  if(f.jugador.length!==1){
    const withPrev = filtered.filter(r=>r.DeltaIndice!==null && r.DeltaIndice!==undefined);
    if(withPrev.length===0){
      kpi3val.textContent='\u2014'; kpi3val.className='delta-value flat';
      kpi3tag.textContent='Seleccione un jugador'; kpi3tag.className='delta-tag flat';
      kpi3foot.textContent='Elegi un unico jugador en los filtros para ver el detalle actividad a actividad.';
    } else {
      const meaningful = withPrev.filter(r=> Math.abs(r.DeltaIndice) >= r.SWC ).length;
      kpi3val.textContent = meaningful+' / '+withPrev.length;
      kpi3val.className='delta-value flat';
      kpi3tag.textContent='Cambios que superan el SWC';
      kpi3tag.className='delta-tag flat';
      kpi3foot.textContent='Cantidad de actividades, dentro de la seleccion, cuyo cambio de indice respecto de la actividad anterior del mismo jugador supera su Smallest Worthwhile Change.';
    }
  } else {
    const sorted = filtered.slice().sort((a,b)=> parseLocalDate(b.Fecha)-parseLocalDate(a.Fecha));
    const last = sorted[0];
    if(!last || last.DeltaIndice===null || last.DeltaIndice===undefined){
      kpi3val.textContent='\u2014'; kpi3val.className='delta-value flat';
      kpi3tag.textContent='Sin actividad anterior'; kpi3tag.className='delta-tag flat';
      kpi3foot.textContent='No hay un registro previo de este jugador para comparar.';
    } else {
      const cls = last.DeltaIndice >= last.SWC ? 'up' : last.DeltaIndice <= -last.SWC ? 'down' : 'flat';
      kpi3val.textContent = (last.DeltaIndice>=0?'+':'')+fmt1(last.DeltaIndice);
      kpi3val.className = 'delta-value '+cls;
      kpi3tag.textContent = cls==='up' ? 'Aumento relevante' : cls==='down' ? 'Disminucion relevante' : 'Sin cambio relevante';
      kpi3tag.className = 'delta-tag '+cls;
      kpi3foot.textContent = `Ultima actividad: ${last.Actividad} (${fmtDate(last.Fecha)}). SWC de ${last.Jugador}: ${fmt1(last.SWC)} puntos de indice.`;
    }
  }
}

/* ============ TABLE ============ */
/* ============ MEDALLAS (mejores marcas por columna) ============ */
const MEDAL_COLS = [
  {key:'Distancia', dir:'max'},
  {key:'HSR', dir:'max'},
  {key:'EsfExpl', dir:'max'},
  {key:'BiG', dir:'min'},
  {key:'Contactos', dir:'max'},
  {key:'MaxVel', dir:'max'},
  {key:'Indice', dir:'max'}
];
const MEDAL_ICONS = ['\ud83e\udd47','\ud83e\udd48','\ud83e\udd49'];

function computeMedals(rows){
  const map = {};
  if(!rows.length) return map;
  MEDAL_COLS.forEach(mc=>{
    const sorted = rows.slice().sort((a,b)=> mc.dir==='max' ? b[mc.key]-a[mc.key] : a[mc.key]-b[mc.key]);
    sorted.slice(0,3).forEach((r,i)=>{
      if(!map[r.__id]) map[r.__id] = {};
      map[r.__id][mc.key] = MEDAL_ICONS[i];
    });
  });
  return map;
}
function medalSpan(medal){
  return medal ? ` <span title="Una de las 3 mejores marcas de esta metrica, dentro de la seleccion actual">${medal}</span>` : '';
}

function renderTable(filtered){
  const sorted = filtered.slice().sort((a,b)=> parseLocalDate(b.Fecha)-parseLocalDate(a.Fecha));
  const medals = computeMedals(filtered);
  const totalPages = Math.max(1, Math.ceil(sorted.length/ROWS_PER_PAGE));
  if(currentPage>totalPages) currentPage = totalPages;
  const startIdx = (currentPage-1)*ROWS_PER_PAGE;
  const pageRows = sorted.slice(startIdx, startIdx+ROWS_PER_PAGE);

  const tbody = document.getElementById('table-body');
  const empty = document.getElementById('table-empty');
  if(sorted.length===0){
    tbody.innerHTML=''; empty.style.display='block';
  } else {
    empty.style.display='none';
    tbody.innerHTML = pageRows.map(r=>{
      let swcHtml;
      if(r.DeltaIndice===null || r.DeltaIndice===undefined){
        swcHtml = '<span class="tag-swc na">Sin dato previo</span>';
      } else {
        const cls = r.DeltaIndice >= r.SWC ? 'up' : r.DeltaIndice <= -r.SWC ? 'down' : 'flat';
        const arrow = cls==='up' ? '\u2191' : cls==='down' ? '\u2193' : '\u2248';
        swcHtml = `<span class="tag-swc ${cls}">${arrow} ${(r.DeltaIndice>=0?'+':'')}${fmt1(r.DeltaIndice)} (SWC ${fmt1(r.SWC)})</span>`;
      }
      const m = medals[r.__id] || {};
      return `<tr>
        <td>${r.Jugador}</td>
        <td>${r.Actividad}</td>
        <td>${fmtDate(r.Fecha)}</td>
        <td class="num">${fmt0(r.Distancia)}${medalSpan(m.Distancia)}</td>
        <td class="num">${fmt0(r.HSR)}${medalSpan(m.HSR)}</td>
        <td class="num">${fmt0(r.EsfExpl)}${medalSpan(m.EsfExpl)}</td>
        <td class="num">${fmt1(r.BiG)}${medalSpan(m.BiG)}</td>
        <td class="num">${fmt0(r.Contactos)}${medalSpan(m.Contactos)}</td>
        <td class="num">${fmt1(r.MaxVel)}${medalSpan(m.MaxVel)}</td>
        <td class="num">${fmt1(r.Indice)}${medalSpan(m.Indice)}</td>
        <td>${swcHtml}</td>
      </tr>`;
    }).join('');
  }

  document.getElementById('table-summary').textContent = `${sorted.length} registros`;
  document.getElementById('page-info').textContent = `Pagina ${currentPage} de ${totalPages}`;
  document.getElementById('page-prev').disabled = currentPage<=1;
  document.getElementById('page-next').disabled = currentPage>=totalPages;
}

/* ============ RADAR COMPARISON: UI ============ */
let radarCharts = { a:null, b:null };

function computeAverageRow(rows){
  const keys = ['Contactos','Distancia','EsfExpl','RHIE','HSR','BiG','MaxVel'];
  const avg = {};
  keys.forEach(k=>{ avg[k] = rows.reduce((s,r)=>s+(r[k]||0),0)/rows.length; });
  return avg;
}

/* Clave compuesta Actividad+Temporada+Fecha: algunos nombres de actividad se
   repiten (entre temporadas, o incluso dentro de la misma temporada en
   partidos de ida/vuelta), asi que usamos esta clave unica para no mezclar
   ocasiones distintas bajo un mismo nombre. */
function radarActKey(r){
  return `${r.Actividad}\u241E${r.Temporada}\u241E${r.Fecha}`;
}
function parseRadarActKey(key){
  const [actividad, temporada, fecha] = key.split('\u241E');
  return {actividad, temporada, fecha};
}

function getRadarGroup(side){
  const jugadores = getCheckedValues(document.getElementById(`radar-jugador-${side}-list`));
  const actKeys = getCheckedValues(document.getElementById(`radar-actividad-${side}-list`));
  const actSet = new Set(actKeys);
  const rows = DATASET.filter(r=>{
    if(jugadores.length>0 && !jugadores.includes(r.Jugador)) return false;
    if(actSet.size>0 && !actSet.has(radarActKey(r))) return false;
    return true;
  });
  return {jugadores, actKeys, rows};
}

function describeGroup(jugadores, actKeys, rows){
  const jugLabel = jugadores.length===0 ? 'Todos los jugadores' : jugadores.length===1 ? jugadores[0] : `${jugadores.length} jugadores`;
  let actLabel;
  if(actKeys.length===0){
    actLabel = 'todas las actividades';
  } else if(actKeys.length===1){
    const {actividad, fecha} = parseRadarActKey(actKeys[0]);
    actLabel = `${actividad} (${fmtDate(fecha)})`;
  } else {
    actLabel = `${actKeys.length} actividades`;
  }
  const base = `${jugLabel} \u2014 ${actLabel}`;
  return rows.length>1 ? `${base} \u00b7 promedio de ${rows.length}` : base;
}

function populateRadarJugadorList(side){
  const jugadores = [...new Set(DATASET.map(r=>r.Jugador))].sort();
  populateCheckboxList(`radar-jugador-${side}-list`, jugadores, true);
  updateDropdownLabel(`radar-jugador-${side}-list`, `radar-jugador-${side}-label`, 'Todos los jugadores');
}

function radarActividadOptionsOrdenadas(){
  const byKey = {};
  DATASET.forEach(r=>{
    const key = radarActKey(r);
    if(!byKey[key]) byKey[key] = r;
  });
  return Object.keys(byKey).sort((a,b)=> parseLocalDate(byKey[b].Fecha)-parseLocalDate(byKey[a].Fecha));
}

function populateRadarActividadList(side){
  const list = document.getElementById(`radar-actividad-${side}-list`);
  if(!list) return;
  const prevChecked = new Set(getCheckedValues(list));
  const keysOrdenadas = radarActividadOptionsOrdenadas();
  const byKey = {};
  DATASET.forEach(r=>{ const k=radarActKey(r); if(!byKey[k]) byKey[k]=r; });
  list.innerHTML = keysOrdenadas.map(key=>{
    const r = byKey[key];
    const esc = key.replace(/"/g,'&quot;');
    const checked = prevChecked.has(key) ? 'checked' : '';
    const label = `${r.Actividad} (${fmtDate(r.Fecha)})`;
    return `<label class="checkbox-item"><input type="checkbox" value="${esc}" ${checked}> ${label}</label>`;
  }).join('');
  updateDropdownLabel(`radar-actividad-${side}-list`, `radar-actividad-${side}-label`, 'Elegi una actividad');
}

function initComparisonSelectors(){
  populateRadarJugadorList('a');
  populateRadarActividadList('a');
  populateRadarJugadorList('b');
  populateRadarActividadList('b');

  const keysOrdenadas = radarActividadOptionsOrdenadas();

  if(keysOrdenadas[0]){
    const cbA = [...document.getElementById('radar-actividad-a-list').querySelectorAll('input[type="checkbox"]')].find(c=>c.value===keysOrdenadas[0]);
    if(cbA){ cbA.checked = true; updateDropdownLabel('radar-actividad-a-list','radar-actividad-a-label','Elegi una actividad'); }
  }
  if(keysOrdenadas[1]){
    const cbB = [...document.getElementById('radar-actividad-b-list').querySelectorAll('input[type="checkbox"]')].find(c=>c.value===keysOrdenadas[1]);
    if(cbB){ cbB.checked = true; updateDropdownLabel('radar-actividad-b-list','radar-actividad-b-label','Elegi una actividad'); }
  }

  renderRadarComparison();
}

function radarRawValueText(row, key){
  switch(key){
    case 'Contactos': return fmt0(row.Contactos);
    case 'Distancia': return fmt0(row.Distancia)+' m';
    case 'EsfExpl': return fmt0(row.EsfExpl);
    case 'RHIE': return fmt0(row.RHIE);
    case 'HSR': return fmt0(row.HSR)+' m';
    case 'BiG': return fmt1(row.BiG);
    default: return '';
  }
}

function radarValueLabelsPlugin(row, colorMain){
  return {
    id:'radarValueLabels',
    afterDatasetsDraw(chart){
      const {ctx} = chart;
      const scale = chart.scales.r;
      if(!scale) return;
      const meta = chart.getDatasetMeta(0);
      const cx = scale.xCenter, cy = scale.yCenter;
      ctx.save();
      ctx.font = '700 10px Poppins, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      meta.data.forEach((pt,i)=>{
        const dx = pt.x-cx, dy = pt.y-cy;
        const len = Math.sqrt(dx*dx+dy*dy) || 1;
        const nx = dx/len, ny = dy/len;
        const offset = 15;
        const lx = pt.x + nx*offset;
        const ly = pt.y + ny*offset;
        const text = radarRawValueText(row, RADAR_METRICS[i].key);
        const w = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(lx-w/2-3, ly-8, w+6, 16);
        ctx.fillStyle = colorMain;
        ctx.fillText(text, lx, ly+1);
      });
      ctx.restore();
    }
  };
}

function drawSingleRadar(canvasId, row, colorMain, colorFill){
  const norm = radarNormalize(row);
  const labels = RADAR_METRICS.map(m=>m.label);
  const values = RADAR_METRICS.map(m=>norm[m.key]);
  const ctx = document.getElementById(canvasId);
  const key = canvasId.endsWith('-a') ? 'a' : 'b';
  if(radarCharts[key]) radarCharts[key].destroy();
  radarCharts[key] = new Chart(ctx,{
    type:'radar',
    data:{
      labels: labels,
      datasets:[{
        data: values,
        backgroundColor: colorFill,
        borderColor: colorMain,
        borderWidth:2.5,
        pointBackgroundColor: colorMain,
        pointBorderColor:'#fff',
        pointBorderWidth:1.5,
        pointRadius:4,
        pointHoverRadius:6
      }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{ padding:18 },
      plugins:{
        legend:{display:false},
        tooltip:{ callbacks:{ label:(c)=> RADAR_METRICS[c.dataIndex].label+': '+fmt1(c.raw)+'/100 (valor real: '+radarRawValueText(row, RADAR_METRICS[c.dataIndex].key)+')' } }
      },
      scales:{
        r:{
          min:0, max:100,
          ticks:{ stepSize:20, showLabelBackdrop:false, font:{size:9}, color:'#B7C2CC' },
          pointLabels:{ font:{size:10.5, weight:600}, color:'#5B6470' },
          grid:{ color:'#E7EAED' },
          angleLines:{ color:'#E7EAED' }
        }
      }
    },
    plugins:[radarValueLabelsPlugin(row, colorMain)]
  });
  return norm;
}

function generateRadarInsights(normA, normB){
  const diffs = RADAR_METRICS.map(m=>({
    key:m.key, label:m.label,
    a:normA[m.key], b:normB[m.key],
    delta: normA[m.key]-normB[m.key]
  }));
  diffs.sort((x,y)=> Math.abs(y.delta)-Math.abs(x.delta));
  const notable = diffs.filter(d=>Math.abs(d.delta)>=12).slice(0,4);
  const trivial = diffs.filter(d=>Math.abs(d.delta)<5).length;

  const sumA = RADAR_METRICS.reduce((s,m)=>s+normA[m.key],0);
  const sumB = RADAR_METRICS.reduce((s,m)=>s+normB[m.key],0);
  const overallDiff = sumA-sumB;

  let html = '';
  let summary;
  if(notable.length===0){
    summary = `Perfiles fisicos muy similares: ninguna variable muestra una diferencia relevante entre el grafico A y el grafico B.`;
  } else if(Math.abs(overallDiff) < 15){
    summary = `Demanda fisica global similar entre ambos graficos, aunque con diferencias puntuales en algunos indicadores.`;
  } else if(overallDiff>0){
    summary = `El grafico A mostro, en conjunto, una demanda fisica mayor que el grafico B.`;
  } else {
    summary = `El grafico B mostro, en conjunto, una demanda fisica mayor que el grafico A.`;
  }
  html += `<div class="insight-summary">${summary}</div>`;

  if(notable.length>0){
    html += '<h4>Diferencias mas relevantes</h4><ul>';
    notable.forEach(d=>{
      const winner = d.delta>0 ? 'A' : 'B';
      const magnitude = Math.abs(d.delta)>=35 ? 'muy superior' : Math.abs(d.delta)>=20 ? 'notablemente superior' : 'superior';
      const winnerVal = winner==='A' ? d.a : d.b;
      const loserVal = winner==='A' ? d.b : d.a;
      html += `<li><b>${d.label}</b>: el grafico ${winner} fue ${magnitude} (${fmt1(winnerVal)} vs ${fmt1(loserVal)} sobre 100).</li>`;
    });
    html += '</ul>';
  }

  if(trivial===RADAR_METRICS.length){
    html += `<div style="margin-top:8px;color:var(--gris-claro);">No se detectaron patrones destacables: todas las variables estan dentro de un rango comparable.</div>`;
  } else if(notable.length>=3){
    html += `<div style="margin-top:8px;">Patron a destacar: el grafico ${overallDiff>0?'A':'B'} concentra ventajas en ${notable.length} de los ${RADAR_METRICS.length} indicadores analizados.</div>`;
  }

  return html;
}

function renderRadarComparison(){
  const groupA = getRadarGroup('a');
  const groupB = getRadarGroup('b');

  const titleAEl = document.getElementById('radar-title-a');
  const titleBEl = document.getElementById('radar-title-b');
  const badge = document.getElementById('radar-comparison-type');
  const insights = document.getElementById('radar-insights');

  if(groupA.rows.length===0 || groupB.rows.length===0){
    titleAEl.textContent = groupA.rows.length===0 ? 'Sin datos para esta seleccion' : describeGroup(groupA.jugadores, groupA.actKeys, groupA.rows);
    titleBEl.textContent = groupB.rows.length===0 ? 'Sin datos para esta seleccion' : describeGroup(groupB.jugadores, groupB.actKeys, groupB.rows);
    badge.textContent = '';
    insights.innerHTML = '<div class="empty-state">Elegi al menos una actividad (y opcionalmente uno o mas jugadores) en cada grafico para poder comparar.</div>';
    if(radarCharts.a){ radarCharts.a.destroy(); radarCharts.a=null; }
    if(radarCharts.b){ radarCharts.b.destroy(); radarCharts.b=null; }
    return;
  }

  const avgA = computeAverageRow(groupA.rows);
  const avgB = computeAverageRow(groupB.rows);

  titleAEl.textContent = describeGroup(groupA.jugadores, groupA.actKeys, groupA.rows);
  titleBEl.textContent = describeGroup(groupB.jugadores, groupB.actKeys, groupB.rows);

  const normA = drawSingleRadar('chart-radar-a', avgA, '#2FA8DE', 'rgba(47,168,222,0.28)');
  const normB = drawSingleRadar('chart-radar-b', avgB, '#14171A', 'rgba(20,23,26,0.16)');

  const sameJugadorSingle = groupA.jugadores.length===1 && groupB.jugadores.length===1 && groupA.jugadores[0]===groupB.jugadores[0];
  const sameActividadSingle = groupA.actKeys.length===1 && groupB.actKeys.length===1 && groupA.actKeys[0]===groupB.actKeys[0];
  if(sameJugadorSingle){
    badge.textContent = `Mismo jugador, distintas actividades \u2014 ${groupA.jugadores[0]}`;
  } else if(sameActividadSingle){
    badge.textContent = `Misma actividad, distintos grupos de jugadores \u2014 ${parseRadarActKey(groupA.actKeys[0]).actividad}`;
  } else {
    badge.textContent = 'Comparacion general';
  }

  insights.innerHTML = generateRadarInsights(normA, normB);
}

/* ============ TOP 4 MOST DEMANDING MATCHES ============ */
const TOP4_METRICS = [
  {key:'Distancia', label:'Distancia', fmt:fmt0, unit:'m'},
  {key:'HSR', label:'HSR', fmt:fmt0, unit:'m'},
  {key:'EsfExpl', label:'Esf. Expl.', fmt:fmt0, unit:''},
  {key:'RHIE', label:'RHIE', fmt:fmt0, unit:''},
  {key:'BiG', label:'BiG', fmt:fmt1, unit:''},
  {key:'Contactos', label:'Contactos', fmt:fmt0, unit:''}
];

function populateTop4Selector(preserveSelection){
  const list = document.getElementById('top4-checkbox-list');
  if(!list) return;
  const prevChecked = preserveSelection===false ? new Set() : getSelectedTop4Jugadores();
  const f = getFilterValues();
  const scope = DATASET.filter(r=> f.temporada==='__ALL__' || String(r.Temporada)===f.temporada);
  const jugadores = [...new Set(scope.map(r=>r.Jugador))].sort();

  if(jugadores.length===0){
    list.innerHTML = '<div class="checkbox-empty">No hay jugadores para esta temporada.</div>';
  } else {
    list.innerHTML = jugadores.map(j=>{
      const esc = j.replace(/"/g,'&quot;');
      const checked = prevChecked.has(j) ? 'checked' : '';
      return `<label class="checkbox-item"><input type="checkbox" value="${esc}" ${checked}> ${j}</label>`;
    }).join('');
  }
  updateTop4DropdownLabel();
}

function getSelectedTop4Jugadores(){
  const list = document.getElementById('top4-checkbox-list');
  if(!list) return new Set();
  return new Set([...list.querySelectorAll('input[type="checkbox"]:checked')].map(cb=>cb.value));
}

function updateTop4DropdownLabel(){
  const label = document.getElementById('top4-dropdown-label');
  if(!label) return;
  const selected = [...getSelectedTop4Jugadores()];
  if(selected.length===0){
    label.textContent = 'Todos los jugadores (Top 4 general)';
  } else if(selected.length<=2){
    label.textContent = selected.join(', ');
  } else {
    label.textContent = `${selected.length} jugadores seleccionados`;
  }
}

function filterTop4Checkboxes(query){
  const list = document.getElementById('top4-checkbox-list');
  if(!list) return;
  const q = query.trim().toLowerCase();
  list.querySelectorAll('.checkbox-item').forEach(item=>{
    const name = item.textContent.trim().toLowerCase();
    item.classList.toggle('no-match', q.length>0 && !name.includes(q));
  });
}

function top4CardHtml(r, i){
  const key = opponentLogoKey(r.Actividad);
  const logoSrc = LOGOS_B64[key] ? ('data:image/png;base64,'+LOGOS_B64[key]) : ('data:image/png;base64,'+LOGOS_B64['SIC']);
  const rival = r.Actividad.replace(/^SIC\s*vs\s*/i,'').replace(/^@?\s*SIC.*/i, 'SIC (local)');
  const metricsHtml = TOP4_METRICS.map(m=>`<div>${m.label}<br><span>${m.fmt(r[m.key])}${m.unit}</span></div>`).join('');
  return `<div class="top4-card">
      <div class="top4-rank"><span class="rank-num">${i+1}</span>Mas exigente</div>
      <div class="top4-logo-row">
        <img src="${logoSrc}" alt="">
        <div>
          <div class="top4-jugador">${r.Jugador}</div>
          <div class="top4-actividad">vs. ${rival} &middot; ${fmtDate(r.Fecha)}</div>
        </div>
      </div>
      <div class="top4-index">${fmt1(r.Indice)}</div>
      <div class="top4-index-pct">${r.PlayerSeasonMaxIndice ? fmt1(r.Indice/r.PlayerSeasonMaxIndice*100)+'% del maximo de temporada de '+r.Jugador.split(' ')[0] : ''}</div>
      <div class="top4-metrics">${metricsHtml}</div>
    </div>`;
}

function top4For(base, n){
  return base.slice().sort((a,b)=>b.Indice-a.Indice).slice(0, n||4);
}

function mostRecentActividadRows(rows){
  if(rows.length===0) return [];
  let best = rows[0];
  rows.forEach(r=>{ if(parseLocalDate(r.Fecha) > parseLocalDate(best.Fecha)) best = r; });
  return rows.filter(r=> r.Actividad===best.Actividad && r.Temporada===best.Temporada && r.Fecha===best.Fecha);
}

function renderTop4(f){
  const container = document.getElementById('top4-container');
  if(!container) return;

  let basePartidos = DATASET.filter(r=>r.Tipo==='Partido');
  if(f.temporada!=='__ALL__') basePartidos = basePartidos.filter(r=>String(r.Temporada)===f.temporada);

  const selectedJugadores = [...getSelectedTop4Jugadores()];

  if(selectedJugadores.length===0){
    // Sin jugadores elegidos: los 4 indices mas altos entre los jugadores de la ULTIMA actividad
    // (en vez de repetir al mismo jugador si domina el historico completo).
    let base = basePartidos;
    if(f.jugador.length>0) base = base.filter(r=>f.jugador.includes(r.Jugador));
    const ultimaActividadRows = mostRecentActividadRows(base);
    const top = top4For(ultimaActividadRows, 4);
    if(top.length===0){
      container.innerHTML = '<div class="empty-state">No hay partidos para los filtros seleccionados.</div>';
      return;
    }
    const sample = ultimaActividadRows[0];
    const rival = sample.Actividad.replace(/^SIC\s*vs\s*/i,'').replace(/^@?\s*SIC.*/i, 'SIC (local)');
    container.innerHTML = `
      <div class="chart-note screen-only-note" style="margin-bottom:10px;">Ultima actividad: <b>vs. ${rival} \u00b7 ${fmtDate(sample.Fecha)}</b> &mdash; los 4 indices de exigencia mas altos de ese partido. Elegi uno o mas jugadores arriba para ver el top 4 historico de cada uno.</div>
      <div class="top4-grid">${top.map((r,i)=>top4CardHtml(r,i)).join('')}</div>
    `;
    return;
  }

  // Un grupo por cada jugador seleccionado.
  const groupsHtml = selectedJugadores.map(jugador=>{
    const base = basePartidos.filter(r=>r.Jugador===jugador);
    const top = top4For(base, 4);
    const bodyHtml = top.length===0
      ? '<div class="empty-state">Este jugador no tiene partidos en la seleccion actual.</div>'
      : `<div class="top4-grid">${top.map((r,i)=>top4CardHtml(r,i)).join('')}</div>`;
    return `<div class="top4-player-group">
      <div class="top4-player-header">
        <h3>${jugador}</h3>
        <span class="count-pill">${top.length} partido${top.length===1?'':'s'}</span>
      </div>
      ${bodyHtml}
    </div>`;
  }).join('');

  container.innerHTML = groupsHtml;
}

/* ============ PODIO POR PUESTO ============ */
const POSITION_ORDER = ['Pilar','Hooker','Segunda Linea','Tercera Linea','Medio Scrum','Apertura','Centro','Wing','Fullback','Utilidad'];
const PODIO_MEDALS = ['\ud83e\udd47','\ud83e\udd48','\ud83e\udd49'];

function renderPuestoPodio(filtered){
  const container = document.getElementById('puesto-podio-container');
  if(!container) return;

  const base = filtered.filter(r=> r.Tipo==='Partido' && r.Puesto && r.Puesto.trim()!=='');
  if(base.length===0){
    container.innerHTML = '<div class="empty-state">No hay partidos para los filtros seleccionados.</div>';
    return;
  }

  // Si un jugador aparece en mas de un partido dentro de la seleccion, nos quedamos con su mejor indice.
  const bestByPlayerPuesto = {};
  base.forEach(r=>{
    const key = r.Puesto+'|'+r.Jugador;
    if(!bestByPlayerPuesto[key] || r.Indice>bestByPlayerPuesto[key].Indice){
      bestByPlayerPuesto[key] = r;
    }
  });
  const rows = Object.values(bestByPlayerPuesto);

  const byPuesto = {};
  rows.forEach(r=>{
    if(!byPuesto[r.Puesto]) byPuesto[r.Puesto] = [];
    byPuesto[r.Puesto].push(r);
  });

  const presentPositions = Object.keys(byPuesto);
  const orderedPositions = POSITION_ORDER.filter(p=>presentPositions.includes(p))
    .concat(presentPositions.filter(p=>!POSITION_ORDER.includes(p)).sort());

  container.innerHTML = orderedPositions.map(puesto=>{
    const top3 = byPuesto[puesto].slice().sort((a,b)=>b.Indice-a.Indice).slice(0,3);
    const itemsHtml = top3.map((r,i)=>`
      <div class="podio-item podio-rank-${i+1}">
        <div class="podio-medal">${PODIO_MEDALS[i]}</div>
        <div class="podio-info">
          <div class="podio-jugador">${r.Jugador}</div>
          <div class="podio-actividad">${r.Actividad} &middot; ${fmtDate(r.Fecha)}</div>
        </div>
        <div class="podio-indice">${fmt1(r.Indice)}</div>
      </div>
    `).join('');
    return `<div class="puesto-podio-card">
      <div class="puesto-podio-title">${puesto}</div>
      ${itemsHtml}
    </div>`;
  }).join('');
}

/* ============ PRINT: FULL TABLE (all filtered rows, no pagination) ============ */
function renderPrintTable(filtered){
  const sorted = filtered.slice().sort((a,b)=> parseLocalDate(b.Fecha)-parseLocalDate(a.Fecha));
  const medals = computeMedals(filtered);
  const holder = document.getElementById('print-full-table');
  if(sorted.length===0){ holder.innerHTML = ''; return; }
  const rowsHtml = sorted.map(r=>{
    let swcTxt;
    if(r.DeltaIndice===null || r.DeltaIndice===undefined){ swcTxt = 'Sin dato previo'; }
    else{
      const cls = r.DeltaIndice >= r.SWC ? 'Sube' : r.DeltaIndice <= -r.SWC ? 'Baja' : 'Estable';
      swcTxt = `${cls} (${(r.DeltaIndice>=0?'+':'')}${fmt1(r.DeltaIndice)}, SWC ${fmt1(r.SWC)})`;
    }
    const m = medals[r.__id] || {};
    return `<tr>
      <td>${r.Jugador}</td><td>${r.Actividad}</td><td>${fmtDate(r.Fecha)}</td>
      <td class="num">${fmt0(r.Distancia)}${medalSpan(m.Distancia)}</td><td class="num">${fmt0(r.HSR)}${medalSpan(m.HSR)}</td>
      <td class="num">${fmt0(r.EsfExpl)}${medalSpan(m.EsfExpl)}</td><td class="num">${fmt1(r.BiG)}${medalSpan(m.BiG)}</td>
      <td class="num">${fmt0(r.Contactos)}${medalSpan(m.Contactos)}</td><td class="num">${fmt1(r.MaxVel)}${medalSpan(m.MaxVel)}</td>
      <td class="num">${fmt1(r.Indice)}${medalSpan(m.Indice)}</td><td>${swcTxt}</td>
    </tr>`;
  }).join('');
  holder.innerHTML = `<table style="width:100%;border-collapse:collapse;">
    <thead><tr>
      <th>Jugador</th><th>Actividad</th><th>Fecha</th>
      <th class="num">Distancia (m)</th><th class="num">HSR (m)</th>
      <th class="num">Esf. Expl.</th><th class="num">BiG</th>
      <th class="num">Contactos</th><th class="num">Vel. Max (km/h)</th>
      <th class="num">Indice</th><th>SWC vs anterior</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>`;
}

let lastFilteredForPrint = [];

/* ============ MAIN RENDER ============ */
function renderAll(){
  const f = getFilterValues();
  const filtered = applyFilters(DATASET, f);

  document.getElementById('f-count').textContent = filtered.length + ' registros encontrados';
  try{ renderTimelineMarkers(timelineScopeData()); }catch(e){ console.error('timeline markers error', e); }

  try{
    if(filtered.length===0){
      renderGauge(0, 40);
      document.getElementById('gauge-value').textContent = '\u2014';
    } else {
      const maxVel = Math.max(...filtered.map(r=>r.MaxVel));
      const globalMax = Math.max(...DATASET.map(r=>r.MaxVel));
      const scaleMax = Math.ceil((globalMax||30)/5)*5;
      renderGauge(maxVel, scaleMax);
      document.getElementById('gauge-value').textContent = fmt1(maxVel);
    }
  }catch(e){ console.error('gauge render error', e); }

  let seasonScope;
  if(f.temporada==='__ALL__'){
    seasonScope = DATASET;
  } else {
    seasonScope = DATASET.filter(r=> String(r.Temporada)===f.temporada);
  }
  try{ renderKpiCards(filtered, f, seasonScope); }catch(e){ console.error('kpi cards render error', e); }
  try{ renderWeeklyChart(filtered); }catch(e){ console.error('weekly chart render error', e); }
  try{ renderScatter(filtered); }catch(e){ console.error('scatter render error', e); }
  try{ renderTop4(f); }catch(e){ console.error('top4 render error', e); }
  try{ renderPuestoPodio(filtered); }catch(e){ console.error('puesto podio render error', e); }
  currentPage = 1;
  try{ renderTable(filtered); }catch(e){ console.error('table render error', e); }
  lastFilteredForPrint = filtered;
  try{ renderPrintTable(filtered); }catch(e){ console.error('print table render error', e); }
}

/* ============ FILE UPLOAD / UPDATE ============ */
function processWorkbook(wb){
  const sheetName = wb.SheetNames.includes('GPS') ? 'GPS' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, {defval:null, raw:true});

  const sessionRows = rows.filter(r=> r['Periodo']==='Session');

  function parseFecha(v){
    if(v instanceof Date) return v;
    if(typeof v === 'number'){
      const d = XLSX.SSF.parse_date_code(v);
      if(d) return new Date(Date.UTC(d.y,d.m-1,d.d));
    }
    if(typeof v === 'string'){
      const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if(m) return new Date(Date.UTC(+m[3], +m[2]-1, +m[1]));
      const dt = new Date(v);
      if(!isNaN(dt)) return dt;
    }
    return null;
  }

  const groups = {};
  sessionRows.forEach(r=>{
    const fecha = parseFecha(r['Fecha']);
    if(!fecha) return;
    const jugador = r['Jugador']; if(!jugador) return;
    const temporada = r['Temporada'];
    const tipo = r['Etiqueta de Actividad'];
    const actividad = r['Actividad'];
    const puesto = r['Puesto'];
    const key = [jugador,temporada,tipo,actividad,fecha.toISOString().slice(0,10),puesto].join('|');
    if(!groups[key]) groups[key] = {
      Jugador:jugador, Temporada:temporada, Tipo:tipo, Actividad:actividad,
      Fecha:fecha.toISOString().slice(0,10), Puesto:puesto,
      Distancia:0,HSR:0,EsfExpl:0,RHIE:0,BiG:0,Contactos:0,MaxVel:0,DuracionMin:0, _n:0
    };
    const g = groups[key];
    g.Distancia += num(r['Distancia']);
    g.HSR += num(r['HSR (>5 m/s)']);
    g.EsfExpl += num(r['Esf Expl']);
    g.RHIE += num(r['RHIE Total Bouts']);
    g.BiG += num(r[' # BiG ']);
    g.Contactos += num(r['Contactos']);
    g.MaxVel += num(r['Max Vel']);
    g.DuracionMin += num(r['Duracion (min)']);
    g._n += 1;
  });

  function num(v){ return (typeof v==='number' && !isNaN(v)) ? v : 0; }

  const out = Object.values(groups).map((g,i)=>{
    const n = g._n||1;
    return {
      __id: i,
      Jugador:g.Jugador, Temporada:g.Temporada, Tipo:g.Tipo, Actividad:g.Actividad,
      Fecha:g.Fecha, Puesto:g.Puesto,
      Distancia:g.Distancia/n, HSR:g.HSR/n, EsfExpl:g.EsfExpl/n, RHIE:g.RHIE/n,
      BiG:g.BiG/n, Contactos:g.Contactos/n, MaxVel:g.MaxVel/n, DuracionMin:g.DuracionMin/n
    };
  });
  return out;
}

function handleFile(file){
  const reader = new FileReader();
  reader.onload = function(e){
    try{
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, {type:'array', cellDates:true});
      const processed = processWorkbook(wb);
      if(processed.length===0){
        alert('No se encontraron filas con Periodo = "Session" en el archivo. Verifique que la planilla tenga el mismo formato que SIC_Carga.');
        return;
      }
      DATASET = attachIndex(processed);
      DATASET = attachSWC(DATASET);
      DATASET = attachPlayerSeasonMax(DATASET);
      GLOBAL_MAXES = computeGlobalMaxes(DATASET);
      lastUpdateLabel = file.name;
      document.getElementById('last-update-pill').textContent = 'Actualizado: '+file.name;
      populateFilters();
      try{ initComparisonSelectors(); }catch(e){ console.error('comparison selectors error', e); }
      renderAll();
      try{ renderSpeedAlert(); }catch(e){ console.error('speed alert error', e); }
    } catch(err){
      alert('No se pudo procesar el archivo. Verifique que sea una planilla .xlsx con el mismo formato que SIC_Carga.');
      console.error(err);
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ============ INIT ============ */
async function initApp(){
  try{ renderProximoPartido(); }catch(e){ console.error('proximo partido error', e); }
  document.getElementById('btn-print').addEventListener('click', ()=>{
    try{ renderPrintTable(lastFilteredForPrint); }catch(e){ console.error('print table error', e); }
    try{
      window.print();
    }catch(e){
      console.error('window.print failed', e);
      alert('No se pudo abrir el dialogo de impresion. Si estas viendo este reporte dentro de una vista previa (por ejemplo, dentro del chat), descarga el archivo .html y abrilo directamente en tu navegador (Chrome o Edge) para poder imprimir.');
    }
  });
  window.addEventListener('beforeprint', ()=>{
    try{ renderPrintTable(lastFilteredForPrint); }catch(e){ console.error('beforeprint error', e); }
  });

  ['f-temporada'].forEach(id=>{
    document.getElementById(id).addEventListener('change', ()=>{
      refreshActividadYJugadorOptions(false);
      initTimelineDomain();
      try{ populateTop4Selector(); }catch(e){ console.error('top4 selector populate error', e); }
      renderAll();
    });
  });
  document.getElementById('f-tipo').addEventListener('change', renderAll);

  wireCheckboxDropdown({
    dropdownId:'f-actividad-dropdown', toggleId:'f-actividad-toggle', panelId:'f-actividad-panel',
    listId:'f-actividad-list', searchId:'f-actividad-search', labelId:'f-actividad-label',
    allLabel:'Todas',
    onChange: ()=>{ try{ renderAll(); }catch(e){ console.error('renderAll error', e); } }
  });
  wireCheckboxDropdown({
    dropdownId:'f-jugador-dropdown', toggleId:'f-jugador-toggle', panelId:'f-jugador-panel',
    listId:'f-jugador-list', searchId:'f-jugador-search', labelId:'f-jugador-label',
    allLabel:'Todos los jugadores',
    onChange: ()=>{
      try{ refreshPuestoOptionsFromJugador(); }catch(e){ console.error('refresh puesto error', e); }
      try{ renderAll(); }catch(e){ console.error('renderAll error', e); }
    }
  });
  wireCheckboxDropdown({
    dropdownId:'f-puesto-dropdown', toggleId:'f-puesto-toggle', panelId:'f-puesto-panel',
    listId:'f-puesto-list', searchId:null, labelId:'f-puesto-label',
    allLabel:'Todos los puestos',
    onChange: ()=>{
      try{ refreshJugadorOptionsFromPuesto(); }catch(e){ console.error('refresh jugador error', e); }
      try{ renderAll(); }catch(e){ console.error('renderAll error', e); }
    }
  });

  // Dropdown de casilleros para el Top 4 por jugador
  const top4Dropdown = document.getElementById('top4-dropdown');
  const top4Toggle = document.getElementById('top4-dropdown-toggle');
  const top4Panel = document.getElementById('top4-dropdown-panel');
  const top4List = document.getElementById('top4-checkbox-list');
  const top4Search = document.getElementById('top4-search');

  top4Toggle.addEventListener('click', (e)=>{
    e.stopPropagation();
    const isOpen = top4Dropdown.classList.toggle('open');
    top4Panel.hidden = !isOpen;
    if(isOpen){ top4Search.value=''; filterTop4Checkboxes(''); top4Search.focus(); }
  });
  document.addEventListener('click', (e)=>{
    if(top4Dropdown.classList.contains('open') && !top4Dropdown.contains(e.target)){
      top4Dropdown.classList.remove('open');
      top4Panel.hidden = true;
    }
  });
  top4Search.addEventListener('input', ()=>{ filterTop4Checkboxes(top4Search.value); });
  top4List.addEventListener('change', (e)=>{
    if(e.target && e.target.type==='checkbox'){
      updateTop4DropdownLabel();
      try{ renderTop4(getFilterValues()); }catch(err){ console.error('top4 render error', err); }
    }
  });
  document.getElementById('top4-clear').addEventListener('click', ()=>{
    top4List.querySelectorAll('input[type="checkbox"]:checked').forEach(cb=>{ cb.checked=false; });
    updateTop4DropdownLabel();
    try{ renderTop4(getFilterValues()); }catch(e){ console.error('top4 render error', e); }
  });

  ['timeline-start','timeline-end'].forEach(id=>{
    document.getElementById(id).addEventListener('input', ()=>{
      updateTimelineFillAndLabel();
      renderAll();
    });
  });
  document.getElementById('f-reset').addEventListener('click', ()=>{
    populateFilters(false); // false = no preservar seleccion (limpia actividad/jugador tambien)
    document.getElementById('top4-checkbox-list').querySelectorAll('input[type="checkbox"]:checked').forEach(cb=>{ cb.checked=false; });
    updateTop4DropdownLabel();
    renderAll();
  });

  ['a','b'].forEach(side=>{
    wireCheckboxDropdown({
      dropdownId:`radar-jugador-${side}-dropdown`, toggleId:`radar-jugador-${side}-toggle`, panelId:`radar-jugador-${side}-panel`,
      listId:`radar-jugador-${side}-list`, searchId:`radar-jugador-${side}-search`, labelId:`radar-jugador-${side}-label`,
      allLabel:'Todos los jugadores',
      onChange: ()=>{ try{ renderRadarComparison(); }catch(e){ console.error('radar render error', e); } }
    });
    wireCheckboxDropdown({
      dropdownId:`radar-actividad-${side}-dropdown`, toggleId:`radar-actividad-${side}-toggle`, panelId:`radar-actividad-${side}-panel`,
      listId:`radar-actividad-${side}-list`, searchId:`radar-actividad-${side}-search`, labelId:`radar-actividad-${side}-label`,
      allLabel:'Elegi una actividad',
      onChange: ()=>{ try{ renderRadarComparison(); }catch(e){ console.error('radar render error', e); } }
    });
  });

  document.getElementById('page-prev').addEventListener('click', ()=>{
    if(currentPage>1){ currentPage--; renderTable(applyFilters(DATASET, getFilterValues())); }
  });
  document.getElementById('page-next').addEventListener('click', ()=>{
    currentPage++; renderTable(applyFilters(DATASET, getFilterValues()));
  });

  document.getElementById('btn-update').addEventListener('click', ()=>{
    document.getElementById('file-input').click();
  });
  document.getElementById('file-input').addEventListener('change', (e)=>{
    if(e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
  });

  DATASET = decodeRaw(RAW_DATA);
  DATASET = attachIndex(DATASET);
  DATASET = attachSWC(DATASET);
  DATASET = attachPlayerSeasonMax(DATASET);
  GLOBAL_MAXES = computeGlobalMaxes(DATASET);

  populateFilters();
  try{ initComparisonSelectors(); }catch(e){ console.error('comparison selectors error', e); }
  try{ renderAll(); }catch(e){ console.error('renderAll error', e); }
  try{ renderSpeedAlert(); }catch(e){ console.error('speed alert error', e); }

  preloadImages().then(()=>{
    try{ renderTop4(getFilterValues()); }catch(e){ console.error('renderTop4 error', e); }
    try{ renderScatter(lastFilteredForPrint); }catch(e){ console.error('scatter re-render error', e); }
  }).catch(e=>console.error('preloadImages error', e));

  window.addEventListener('resize', ()=>{});
}

/* ============ PASSWORD GATE (usuario + contrasena) ============ */
function checkCredentials(){
  const userVal = document.getElementById('user-input').value.trim();
  const pwVal = document.getElementById('pw-input').value;
  const err = document.getElementById('pw-err');
  if(userVal === CORRECT_USERNAME && pwVal === CORRECT_PASSWORD){
    document.getElementById('gate').style.display='none';
    document.getElementById('app').style.display='block';
    if(!window.__APP_INIT__){ window.__APP_INIT__=true; initApp(); }
    try{ sessionStorage.setItem('sic_auth','1'); }catch(e){}
  } else {
    err.textContent = 'Usuario o contrasena incorrectos. Intente nuevamente.';
    document.getElementById('pw-input').value='';
    document.getElementById('pw-input').focus();
  }
}
document.getElementById('pw-btn').addEventListener('click', checkCredentials);
document.getElementById('pw-input').addEventListener('keydown', (e)=>{ if(e.key==='Enter') checkCredentials(); });
document.getElementById('user-input').addEventListener('keydown', (e)=>{ if(e.key==='Enter') document.getElementById('pw-input').focus(); });

(function tryAutoAuth(){
  try{
    if(sessionStorage.getItem('sic_auth')==='1'){
      document.getElementById('gate').style.display='none';
      document.getElementById('app').style.display='block';
      window.__APP_INIT__=true;
      initApp();
    }
  }catch(e){}
})();
