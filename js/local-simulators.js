/**
 * LabTouch — Offline Built-in Topic-to-Simulator Engine (English & Tamil)
 * Runs 100% locally in the browser with ZERO API key, ZERO backend cost, and ZERO data collection.
 * Converts typed topics or uploaded .txt/.md/.csv notes into self-contained interactive HTML/SVG simulators.
 */

const CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;">`;

function wrapSimDoc(title, accent, styles, bodyHtml, scriptJs) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${CSP_META}
<title>${escapeHtml(title)}</title>
<style>
  *,*::before,*::after{box-sizing:border-box}
  body{margin:0;padding:16px;font-family:ui-sans-serif,system-ui,-apple-system,"Noto Sans Tamil",sans-serif;background:#f6f8fa;color:#111827;line-height:1.45}
  .sim-grid{display:grid;grid-template-columns:1fr;gap:14px;max-width:1100px;margin:0 auto}
  @media(min-width:740px){.sim-grid{grid-template-columns:1.35fr 0.9fr;align-items:start}}
  .panel{background:#ffffff;border:1px solid #d5dde5;border-radius:12px;padding:14px}
  .stage svg,.stage canvas{display:block;width:100%;height:auto;background:#fbfcfd;border:1px solid #e2e8f0;border-radius:8px}
  .readings{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:12px}
  .rbox{background:#f8fafc;border:1px solid #d5dde5;border-radius:8px;padding:8px 10px}
  .rlabel{font-size:12px;font-weight:600;color:#475569}
  .rval{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:20px;font-weight:700;color:#111827;font-variant-numeric:tabular-nums}
  .runit{font-size:13px;font-weight:500;color:#475569;margin-left:2px}
  .rsub{font-size:11.5px;color:#64748b;margin-top:2px}
  .ctrl{margin-bottom:14px}
  .ctrl:last-child{margin-bottom:0}
  .crow{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}
  .clabel{font-size:14px;font-weight:700;color:#111827}
  .cval{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;font-weight:700;color:${accent};font-variant-numeric:tabular-nums}
  .srow{display:grid;grid-template-columns:42px 1fr 42px;gap:6px;align-items:center}
  input[type=range]{width:100%;height:42px;cursor:pointer;accent-color:${accent};margin:0}
  .btn,.sbtn{min-height:42px;border:1px solid #b4c0cc;background:#fff;color:#111827;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;padding:6px 12px}
  .btn:hover,.sbtn:hover{background:#eef2f6}
  .btn-accent{background:${accent};border-color:${accent};color:#fff}
  .btn-accent:hover{filter:brightness(0.92)}
  .btn-ok{background:#047857;border-color:#047857;color:#fff}
  .btn-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
  .seg-row{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .seg-btn{min-height:42px;border:1px solid #b4c0cc;background:#fff;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer}
  .seg-btn.active{background:${accent};border-color:${accent};color:#fff}
  .note{margin-top:10px;padding:8px 10px;border-radius:8px;background:#eef3ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:13px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .warn{margin-top:8px;padding:8px 10px;border-radius:8px;background:#fffbeb;border:1px solid #fcd34d;color:#b45309;font-size:13px;font-weight:600}
  .warn[hidden]{display:none}
  .big-font body,.big-font .clabel,.big-font .rlabel{font-size:16px}
  ${styles || ''}
  @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
</head>
<body>
${bodyHtml}
<script>
window.addEventListener('error',function(e){try{parent.postMessage({type:'labtouch:sim-error',message:String(e.message||'Runtime error')},'*');}catch(_){}});
window.addEventListener('unhandledrejection',function(e){try{parent.postMessage({type:'labtouch:sim-error',message:String((e.reason&&e.reason.message)||e.reason||'Unhandled error')},'*');}catch(_){}});
${scriptJs}
</script>
</body>
</html>`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractNumbers(text) {
  const matches = String(text || '').match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number) : [];
}

// ------------------------------------------------------------
// 1. Ohm's Law Circuit Simulator
// ------------------------------------------------------------
function buildCircuitSim(lang) {
  const ta = lang === 'Tamil';
  const styles = `
    @keyframes flow{from{stroke-dashoffset:0}to{stroke-dashoffset:-36}}
    .dots{stroke-dasharray:4 32;stroke-linecap:round;animation:flow var(--dur,1.2s) linear infinite}
    .dots.stop{animation:none;opacity:0}
  `;
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg viewBox="0 0 640 360" width="640" height="360" role="img" aria-label="${ta ? 'ஓம் விதி மின்சுற்று' : "Ohm's Law Circuit"}">
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
            <stop offset="50%" stop-color="#facc15" stop-opacity="0.5"/>
            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <path d="M 98 140 L 98 70 L 210 70 M 304 70 L 392 70 M 456 70 L 538 70 L 538 146 M 538 220 L 538 290 L 400 290 M 252 290 L 98 290 L 98 214" fill="none" stroke="#1e293b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        <path id="dots" class="dots" d="M 98 140 L 98 70 L 538 70 L 538 290 L 98 290 L 98 214" fill="none" stroke="#2563eb" stroke-width="7"/>
        <g id="arrows" fill="#1d4ed8">
          <polygon points="160,70 147,62 147,78"/>
          <polygon points="352,70 339,62 339,78"/>
          <polygon points="538,260 530,247 546,247"/>
          <polygon points="175,290 188,282 188,298"/>
        </g>
        <!-- Battery -->
        <rect x="70" y="140" width="56" height="74" fill="#fbfcfd"/>
        <line x1="72" y1="152" x2="124" y2="152" stroke="#1d4ed8" stroke-width="5" stroke-linecap="round"/>
        <line x1="84" y1="168" x2="112" y2="168" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
        <line x1="72" y1="186" x2="124" y2="186" stroke="#1d4ed8" stroke-width="5" stroke-linecap="round"/>
        <line x1="84" y1="202" x2="112" y2="202" stroke="#1e293b" stroke-width="7" stroke-linecap="round"/>
        <text x="58" y="150" text-anchor="end" font-family="monospace" font-size="18" font-weight="700" fill="#1d4ed8">+</text>
        <text x="58" y="210" text-anchor="end" font-family="monospace" font-size="18" font-weight="700" fill="#475569">−</text>
        <text x="140" y="170" font-size="14" font-weight="700" fill="#475569">${ta ? 'மின்கலம்' : 'Battery'}</text>
        <text id="svgV" x="140" y="194" font-family="monospace" font-size="20" font-weight="700">6.0 V</text>
        <!-- Switch -->
        <g id="swHit" style="cursor:pointer" role="button" tabindex="0">
          <rect x="195" y="28" width="124" height="72" fill="transparent"/>
          <text id="svgSwState" x="257" y="30" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#047857">${ta ? 'மூடி உள்ளது' : 'CLOSED'}</text>
          <circle cx="210" cy="70" r="8" fill="#fff" stroke="#1e293b" stroke-width="3.5"/>
          <circle cx="304" cy="70" r="8" fill="#fff" stroke="#1e293b" stroke-width="3.5"/>
          <line id="blade" x1="210" y1="70" x2="304" y2="70" stroke="#047857" stroke-width="6.5" stroke-linecap="round"/>
          <text x="257" y="102" text-anchor="middle" font-size="13" font-weight="600" fill="#475569">${ta ? 'சுவிட்ச் (தட்டுக)' : 'Switch (tap)'}</text>
        </g>
        <!-- Ammeter -->
        <circle cx="424" cy="70" r="32" fill="#fff" stroke="#1e293b" stroke-width="3.5"/>
        <text x="424" y="61" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#1d4ed8">A</text>
        <text id="svgI" x="424" y="84" text-anchor="middle" font-family="monospace" font-size="15" font-weight="700">2.00</text>
        <text x="424" y="122" text-anchor="middle" font-size="13" font-weight="600" fill="#475569">${ta ? 'அம்மீட்டர்' : 'Ammeter'}</text>
        <!-- Bulb -->
        <circle id="halo" cx="538" cy="183" r="72" fill="url(#glow)" opacity="0.5"/>
        <circle id="glass" cx="538" cy="183" r="32" fill="#fef08a" stroke="#b45309" stroke-width="3"/>
        <path id="fil" d="M 522 178 L 528 192 L 534 176 L 540 192 L 546 176 L 552 190" fill="none" stroke="#d97706" stroke-width="3.2" stroke-linecap="round"/>
        <text x="492" y="172" text-anchor="end" font-size="14" font-weight="700" fill="#475569">${ta ? 'விளக்கு' : 'Bulb'}</text>
        <text id="svgP" x="492" y="194" text-anchor="end" font-family="monospace" font-size="18" font-weight="700" fill="#b45309">12.0 W</text>
        <text id="svgBr" x="492" y="214" text-anchor="end" font-size="13" font-weight="600" fill="#475569"></text>
        <!-- Resistor -->
        <rect x="252" y="268" width="148" height="44" fill="#fbfcfd"/>
        <polyline points="252,290 264,273 284,307 304,273 324,307 344,273 364,307 384,273 400,290" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linejoin="round"/>
        <text x="326" y="260" text-anchor="middle" font-size="14" font-weight="700" fill="#475569">${ta ? 'மின்தடை' : 'Resistor'}</text>
        <text id="svgR" x="326" y="334" text-anchor="middle" font-family="monospace" font-size="20" font-weight="700">3.0 Ω</text>
      </svg>
      <div class="note" id="eq">I = 6.0 V ÷ 3.0 Ω = 2.00 A</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'மின்னழுத்தம் (V)' : 'Voltage (V)'}</div><div class="rval"><span id="rV">6.0</span><span class="runit">V</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'மின்தடை (R)' : 'Resistance (R)'}</div><div class="rval"><span id="rR">3.0</span><span class="runit">Ω</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'மின்னோட்டம் (I)' : 'Current (I)'}</div><div class="rval"><span id="rI">2.00</span><span class="runit">A</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'மின்திறன் (P)' : 'Power (P)'}</div><div class="rval"><span id="rP">12.0</span><span class="runit">W</span></div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'மின்னழுத்தம் (V)' : 'Voltage (V)'}</span><span class="cval" id="cvV">6.0 V</span></div>
        <div class="srow"><button class="sbtn" id="vDec">−</button><input type="range" id="vIn" min="0" max="12" step="0.5" value="6"><button class="sbtn" id="vInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'மின்தடை (R)' : 'Resistance (R)'}</span><span class="cval" id="cvR">3.0 Ω</span></div>
        <div class="srow"><button class="sbtn" id="rDec">−</button><input type="range" id="rIn" min="1" max="20" step="0.5" value="3"><button class="sbtn" id="rInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-ok" id="swBtn" style="flex:1">${ta ? 'சுவிட்சைத் திற' : 'Open Switch'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
      <div class="warn" id="warnBox" hidden>${ta ? 'அதிக மின்திறன் (> 24 W): விளக்கு மிகச் சூடாகியுள்ளது.' : 'High power (> 24 W): bulb is overloaded in this model.'}</div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn" id="pCheck" style="width:100%;text-align:left">${ta ? 'சரிபார்ப்பு: 6 V, 3 Ω → 2.00 A' : 'Check: 6 V, 3 Ω → 2.00 A'}</button>
        <button class="btn" id="pDoubleR" style="width:100%;text-align:left">${ta ? 'மின்தடை இரட்டிப்பு: 6 V, 6 Ω → 1.00 A' : 'Double R: 6 V, 6 Ω → 1.00 A'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  let V = 6, R = 3, closed = true;
  const ta = ${ta ? 'true' : 'false'};
  const $ = id => document.getElementById(id);
  function labelP(p){
    if(!closed || p<=0) return ta?'அணைந்துள்ளது':'Off';
    if(p<3) return ta?'மிக மங்கல்':'Very dim';
    if(p<8) return ta?'மங்கல்':'Dim';
    if(p<16) return ta?'பிரகாசம்':'Bright';
    if(p<=24) return ta?'மிகப் பிரகாசம்':'Very bright';
    return ta?'மிகச் சூடு':'Too hot';
  }
  function update(){
    const I = closed ? V/R : 0;
    const P = V*I;
    const norm = Math.min(1, P/24);
    $('vIn').value = V; $('rIn').value = R;
    $('cvV').textContent = V.toFixed(1)+' V'; $('cvR').textContent = R.toFixed(1)+' Ω';
    $('rV').textContent = V.toFixed(1); $('rR').textContent = R.toFixed(1);
    $('rI').textContent = I.toFixed(2); $('rP').textContent = P.toFixed(1);
    $('svgV').textContent = V.toFixed(1)+' V'; $('svgR').textContent = R.toFixed(1)+' Ω';
    $('svgI').textContent = I.toFixed(2); $('svgP').textContent = P.toFixed(1)+' W';
    $('svgBr').textContent = labelP(P);
    $('eq').textContent = closed ? ('I = '+V.toFixed(1)+' V ÷ '+R.toFixed(1)+' Ω = '+I.toFixed(2)+' A') : (ta?'சுவிட்ச் திறந்துள்ளது → I = 0.00 A':'Switch open → I = 0.00 A');
    $('swBtn').textContent = closed ? (ta?'சுவிட்சைத் திற':'Open Switch') : (ta?'சுவிட்சை மூடு':'Close Switch');
    $('swBtn').className = 'btn ' + (closed ? 'btn-ok' : '');
    $('blade').setAttribute('x2', closed?'304':'292');
    $('blade').setAttribute('y2', closed?'70':'42');
    $('blade').setAttribute('stroke', closed?'#047857':'#b91c1c');
    $('svgSwState').textContent = closed ? (ta?'மூடி உள்ளது':'CLOSED') : (ta?'திறந்துள்ளது':'OPEN');
    $('svgSwState').setAttribute('fill', closed?'#047857':'#b91c1c');
    const dots = $('dots');
    if(!closed || I<0.001){ dots.classList.add('stop'); $('arrows').setAttribute('opacity','0.2'); }
    else { dots.classList.remove('stop'); $('arrows').setAttribute('opacity','1'); dots.style.setProperty('--dur', Math.max(0.28, Math.min(3, 2.2/Math.max(I,0.25))).toFixed(2)+'s'); }
    $('halo').setAttribute('opacity', (norm*0.9).toFixed(2));
    $('halo').setAttribute('r', String(Math.round(32 + norm*58)));
    $('glass').setAttribute('fill', !closed||P<=0 ? '#f1f5f9' : P>24 ? '#fde68a' : '#fef08a');
    $('glass').setAttribute('stroke', !closed||P<=0 ? '#475569' : P>24 ? '#b91c1c' : '#b45309');
    $('fil').setAttribute('stroke', !closed||P<=0 ? '#64748b' : P>24 ? '#dc2626' : '#d97706');
    $('warnBox').hidden = !(closed && P>24);
  }
  const cl = (v,a,b)=>Math.max(a,Math.min(b,v));
  $('vIn').oninput = e => { V = parseFloat(e.target.value); update(); };
  $('rIn').oninput = e => { R = parseFloat(e.target.value); update(); };
  $('vDec').onclick = () => { V = cl(V-0.5,0,12); update(); };
  $('vInc').onclick = () => { V = cl(V+0.5,0,12); update(); };
  $('rDec').onclick = () => { R = cl(R-0.5,1,20); update(); };
  $('rInc').onclick = () => { R = cl(R+0.5,1,20); update(); };
  $('swBtn').onclick = $('swHit').onclick = () => { closed = !closed; update(); };
  $('resetBtn').onclick = () => { V=6; R=3; closed=true; update(); };
  $('pCheck').onclick = () => { V=6; R=3; closed=true; update(); };
  $('pDoubleR').onclick = () => { V=6; R=6; closed=true; update(); };
  update();`;

  return {
    title: ta ? 'எளிய மின்சுற்று (ஓம் விதி)' : 'Simple Electric Circuit (Ohm’s Law)',
    subject: ta ? 'இயற்பியல்' : 'Physics',
    summary: ta
      ? 'மின்னழுத்தம் (V) மற்றும் மின்தடை (R) ஆகியவற்றை மாற்றி, சுவிட்சைத் திறந்து/மூடி மின்னோட்டம் மற்றும் விளக்கு வெளிச்சம் எவ்வாறு மாறுகின்றன என்பதைக் காணுங்கள்.'
      : 'Change voltage (V) and resistance (R), toggle the switch, and observe electric current (I = V/R) and bulb brightness based on power.',
    formulas: ['I = V / R', 'P = V × I'],
    simplifications: ta
      ? [
          'இணைப்புக் கம்பிகளுக்கும் சுவிட்சுக்கும் மின்தடை 0 Ω என்று கொள்ளப்படுகிறது.',
          'மின்கலம் நிலையான மின்னழுத்தத்தை வழங்குகிறது (உள் மின்தடை இல்லை).',
          'மின்தடை R நிலையானது; உண்மையான விளக்கில் வெப்பத்தால் R மாறும்.',
          'விளக்கு வெளிச்சம் 0–24 W அளவுகோலில் காட்டப்படுகிறது; அம்புக்குறிகள் மரபு மின்னோட்டத்தை (+ → −) காட்டுகின்றன.',
        ]
      : [
          'Connecting wires and the switch are ideal (0 Ω resistance).',
          'The battery maintains constant voltage with zero internal resistance.',
          'Resistance R stays constant (real filaments increase R when hot).',
          'Bulb brightness uses a 0–24 W power scale; arrows show conventional current (+ to −).',
        ],
    simulatorHtml: wrapSimDoc('Circuit Simulator', '#1d4ed8', styles, body, js),
    questions: ta
      ? [
          { question: '3 Ω மின்தடையில் 6 V கொடுத்தால் மின்னோட்டம் என்ன?', options: ['0.5 A', '2 A', '3 A', '18 A'], correctIndex: 1, explanation: 'I = V / R = 6 V ÷ 3 Ω = 2 A.' },
          { question: 'மின்னழுத்தம் மாறாமல் மின்தடை இரட்டிப்பானால் மின்னோட்டம்?', options: ['இரட்டிப்பாகும்', 'பாதியாகும்', 'மாறாது', 'நான்கு மடங்காகும்'], correctIndex: 1, explanation: 'I = V / R என்பதால் R இரட்டிப்பானால் I பாதியாகும்.' },
          { question: 'சுவிட்ச் திறந்தால் மின்னோட்டம் என்ன?', options: ['0 A', 'பாதி', 'அதே அளவு', 'இரட்டிப்பு'], correctIndex: 0, explanation: 'திறந்த சுவிட்சில் மின்சுற்று முழுமையடையாது; I = 0 A.' },
          { question: 'மின்திறனின் (P) சூத்திரம் எது?', options: ['P = V + I', 'P = V / I', 'P = V × I', 'P = R / V'], correctIndex: 2, explanation: 'மின்திறன் P = V × I.' },
          { question: '6 V மின்சுற்றில் 2 A மின்னோட்டம் சென்றால் மின்திறன்?', options: ['3 W', '4 W', '8 W', '12 W'], correctIndex: 3, explanation: 'P = 6 V × 2 A = 12 W.' },
        ]
      : [
          { question: 'A 6 V battery is connected across a 3 Ω resistor. What is the current?', options: ['0.5 A', '2 A', '3 A', '18 A'], correctIndex: 1, explanation: 'I = V / R = 6 V ÷ 3 Ω = 2 A.' },
          { question: 'If voltage stays constant and resistance doubles, the current:', options: ['Doubles', 'Becomes half', 'Stays the same', 'Quadruples'], correctIndex: 1, explanation: 'Because I = V / R, doubling R cuts current in half.' },
          { question: 'When the switch is opened, the current drops to:', options: ['0 A', 'Half', 'Same', 'Double'], correctIndex: 0, explanation: 'An open switch breaks the loop so no current can flow.' },
          { question: 'Which formula gives electrical power?', options: ['P = V + I', 'P = V / I', 'P = V × I', 'P = R / V'], correctIndex: 2, explanation: 'Power equals voltage times current: P = V × I.' },
          { question: 'A 6 V circuit carries 2 A. What is the power?', options: ['3 W', '4 W', '8 W', '12 W'], correctIndex: 3, explanation: 'P = 6 V × 2 A = 12 W.' },
        ],
  };
}

// ------------------------------------------------------------
// 2. Pulleys Simulator (1, 2, or 4 rope segments)
// ------------------------------------------------------------
function buildPulleySim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="psvg" viewBox="0 0 600 360" width="600" height="360" role="img" aria-label="Pulley system"></svg>
      <div class="note" id="peq">Effort = 100 N ÷ 4 = 25.0 N</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'சுமை (Load)' : 'Load'}</div><div class="rval"><span id="rL">100</span><span class="runit">N</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'கயிறு பகுதிகள் (n)' : 'Rope segments'}</div><div class="rval"><span id="rN">4</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'முயற்சி விசை' : 'Effort'}</div><div class="rval"><span id="rE">25.0</span><span class="runit">N</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'இழுக்கும் தூரம்' : 'Rope pull'}</div><div class="rval"><span id="rD">4.0</span><span class="runit">m</span></div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'தாங்கும் கயிறு பகுதிகள் (n)' : 'Supporting rope segments (n)'}</span></div>
        <div class="seg-row">
          <button class="seg-btn" data-n="1">1</button>
          <button class="seg-btn" data-n="2">2</button>
          <button class="seg-btn active" data-n="4">4</button>
        </div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'சுமை (Load)' : 'Load'}</span><span class="cval" id="cvL">100 N</span></div>
        <div class="srow"><button class="sbtn" id="lDec">−</button><input type="range" id="lIn" min="20" max="200" step="10" value="100"><button class="sbtn" id="lInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'உயர்த்தும் தூரம்' : 'Lift height'}</span><span class="cval" id="cvH">1.0 m</span></div>
        <div class="srow"><button class="sbtn" id="hDec">−</button><input type="range" id="hIn" min="0.5" max="2.5" step="0.5" value="1"><button class="sbtn" id="hInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-accent" id="pCheck" style="flex:1">${ta ? '100 N, 4 கயிறு → 25 N' : 'Check: 100 N, 4 ropes → 25 N'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  let n = 4, load = 100, h = 1.0;
  const ta = ${ta ? 'true' : 'false'};
  const $ = id => document.getElementById(id);
  function draw(){
    const svg = $('psvg');
    const effort = load / n;
    const pull = h * n;
    const blockY = 275 - h * 52;
    let html = '<rect x="0" y="0" width="600" height="360" fill="#fbfcfd"/>';
    html += '<rect x="110" y="24" width="380" height="16" rx="4" fill="#334155"/>';
    // Supporting vertical rope segments
    const startX = 280 - ((n-1)*28)/2;
    for(let i=0;i<n;i++){
      const x = startX + i*28;
      html += '<line x1="'+x+'" y1="40" x2="'+x+'" y2="'+blockY+'" stroke="#334155" stroke-width="4"/>';
    }
    // Top fixed pulley(s)
    html += '<circle cx="280" cy="64" r="26" fill="#fff" stroke="#1d4ed8" stroke-width="4"/>';
    html += '<circle cx="280" cy="64" r="5" fill="#1d4ed8"/>';
    // Free pulling rope to the right
    const pullEndY = 120 + Math.min(180, pull * 18);
    html += '<line x1="306" y1="64" x2="430" y2="64" stroke="#1d4ed8" stroke-width="4" stroke-dasharray="6 4"/>';
    html += '<line x1="430" y1="64" x2="430" y2="'+pullEndY+'" stroke="#1d4ed8" stroke-width="4.5"/>';
    html += '<polygon points="430,'+(pullEndY+12)+' 420,'+(pullEndY-2)+' 440,'+(pullEndY-2)+'" fill="#1d4ed8"/>';
    html += '<text x="448" y="'+(pullEndY-4)+'" font-family="monospace" font-size="16" font-weight="700" fill="#1d4ed8">'+effort.toFixed(1)+' N</text>';
    html += '<text x="448" y="'+(pullEndY+16)+'" font-size="13" font-weight="600" fill="#475569">'+(ta?'முயற்சி':'Effort')+' ('+pull.toFixed(1)+' m)</text>';
    // Movable pulley for n > 1
    if(n>1){
      html += '<circle cx="280" cy="'+(blockY-18)+'" r="24" fill="#fff" stroke="#1d4ed8" stroke-width="4"/>';
      html += '<circle cx="280" cy="'+(blockY-18)+'" r="5" fill="#1d4ed8"/>';
    }
    // Load box
    html += '<rect x="230" y="'+blockY+'" width="100" height="58" rx="6" fill="#e2e8f0" stroke="#334155" stroke-width="3"/>';
    html += '<text x="280" y="'+(blockY+34)+'" text-anchor="middle" font-family="monospace" font-size="20" font-weight="700" fill="#111827">'+load+' N</text>';
    // Height marker
    html += '<line x1="150" y1="333" x2="150" y2="'+(blockY+58)+'" stroke="#047857" stroke-width="2.5" stroke-dasharray="4 3"/>';
    html += '<text x="142" y="'+((333+blockY+58)/2)+'" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="#047857">'+h.toFixed(1)+' m</text>';
    html += '<line x1="110" y1="335" x2="470" y2="335" stroke="#cbd5e1" stroke-width="2"/>';
    svg.innerHTML = html;
    $('rL').textContent = load; $('rN').textContent = n;
    $('rE').textContent = effort.toFixed(1); $('rD').textContent = pull.toFixed(1);
    $('cvL').textContent = load+' N'; $('cvH').textContent = h.toFixed(1)+' m';
    $('peq').textContent = (ta?'முயற்சி = ':'Effort = ')+load+' N ÷ '+n+' = '+effort.toFixed(1)+' N  ·  '+(ta?'கயிறு தூரம் = ':'Rope = ')+h.toFixed(1)+' × '+n+' = '+pull.toFixed(1)+' m';
    document.querySelectorAll('.seg-btn').forEach(b=>b.classList.toggle('active', Number(b.dataset.n)===n));
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  document.querySelectorAll('.seg-btn').forEach(b=>b.onclick=()=>{ n=Number(b.dataset.n); draw(); });
  $('lIn').oninput=e=>{ load=Number(e.target.value); draw(); };
  $('hIn').oninput=e=>{ h=Number(e.target.value); draw(); };
  $('lDec').onclick=()=>{ load=cl(load-10,20,200); $('lIn').value=load; draw(); };
  $('lInc').onclick=()=>{ load=cl(load+10,20,200); $('lIn').value=load; draw(); };
  $('hDec').onclick=()=>{ h=cl(h-0.5,0.5,2.5); $('hIn').value=h; draw(); };
  $('hInc').onclick=()=>{ h=cl(h+0.5,0.5,2.5); $('hIn').value=h; draw(); };
  $('pCheck').onclick=$('resetBtn').onclick=()=>{ n=4; load=100; h=1; $('lIn').value=100; $('hIn').value=1; draw(); };
  draw();`;

  return {
    title: ta ? 'கப்பிகளும் முயற்சி விசையும்' : 'Pulleys & Mechanical Advantage',
    subject: ta ? 'இயற்பியல்' : 'Physics',
    summary: ta
      ? '1, 2 அல்லது 4 தாங்கும் கயிறு பகுதிகளை ஒப்பிட்டு முயற்சி விசை மற்றும் இழுக்கும் தூரத்தை அளவிடுங்கள்.'
      : 'Compare 1, 2, or 4 supporting rope segments and measure ideal effort force and rope pull distance.',
    formulas: ['Effort = Load / n', 'Rope distance = Lift × n'],
    simplifications: ta
      ? ['கப்பிகள் மற்றும் கயிறு உராய்வற்றவை (Ideal, frictionless).', 'கப்பிகளின் எடை புறக்கணிக்கப்படுகிறது.', 'வேலை (Effort × Distance) மாறாமல் இருக்கும்.']
      : ['Pulleys and ropes are ideal and frictionless.', 'Mass of the pulleys and rope is ignored.', 'Total work stays conserved (Effort × rope distance = Load × lift).'],
    simulatorHtml: wrapSimDoc('Pulley Simulator', '#1d4ed8', '', body, js),
    questions: ta
      ? [
          { question: '4 தாங்கும் கயிறுகளில் 100 N சுமைக்கு எவ்வளவு முயற்சி விசை தேவை?', options: ['10 N', '25 N', '50 N', '400 N'], correctIndex: 1, explanation: 'Effort = 100 N ÷ 4 = 25 N.' },
          { question: 'கயிறு பகுதிகள் அதிகரிக்கும்போது இழுக்க வேண்டிய கயிறு தூரம்?', options: ['குறையும்', 'மாறாது', 'அதிகரிக்கும்', 'பூஜ்ஜியம் ஆகும்'], correctIndex: 2, explanation: 'தூரம் = உயரம் × n, எனவே அதிகரிக்கும்.' },
          { question: '1 கயிறு கொண்ட நிலைக் கப்பியின் நன்மை என்ன?', options: ['விசை குறையும்', 'இழுக்கும் திசை மாறும்', 'வேலை குறையும்', 'வேகம் அதிகரிக்கும்'], correctIndex: 1, explanation: 'முயற்சி = சுமை, ஆனால் கீழ்நோக்கி இழுக்கலாம்.' },
          { question: '2 கயிறுகளில் சுமையை 1 m உயர்த்த எவ்வளவு கயிறு இழுக்க வேண்டும்?', options: ['0.5 m', '1 m', '2 m', '4 m'], correctIndex: 2, explanation: '1 m × 2 = 2 m.' },
          { question: '4 கயிறுகளில் 200 N சுமைக்கு முயற்சி விசை?', options: ['25 N', '50 N', '100 N', '200 N'], correctIndex: 1, explanation: '200 N ÷ 4 = 50 N.' },
        ]
      : [
          { question: 'A 100 N load on 4 supporting rope segments needs what effort?', options: ['10 N', '25 N', '50 N', '400 N'], correctIndex: 1, explanation: 'Effort = Load / n = 100 N ÷ 4 = 25 N.' },
          { question: 'As you add more rope segments, the rope pull distance:', options: ['Decreases', 'Stays the same', 'Increases', 'Becomes zero'], correctIndex: 2, explanation: 'You pull n times farther to lift the same height.' },
          { question: 'A single fixed pulley (n = 1) mainly helps by:', options: ['Cutting force in half', 'Changing pull direction', 'Reducing total work', 'Adding energy'], correctIndex: 1, explanation: 'Effort still equals load, but you can pull downward.' },
          { question: 'With 2 rope segments, lifting a load 1 m needs how much rope pulled?', options: ['0.5 m', '1 m', '2 m', '4 m'], correctIndex: 2, explanation: 'Rope distance = 1 m × 2 = 2 m.' },
          { question: 'What effort lifts a 200 N load using 4 rope segments?', options: ['25 N', '50 N', '100 N', '200 N'], correctIndex: 1, explanation: '200 N ÷ 4 = 50 N.' },
        ],
  };
}

// ------------------------------------------------------------
// 3. Simple Pendulum Simulator
// ------------------------------------------------------------
function buildPendulumSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg viewBox="0 0 560 350" width="560" height="350" role="img" aria-label="Simple pendulum">
        <rect x="0" y="0" width="560" height="350" fill="#fbfcfd"/>
        <rect x="150" y="24" width="260" height="12" rx="4" fill="#334155"/>
        <line x1="280" y1="36" x2="280" y2="310" stroke="#94a3b8" stroke-width="2" stroke-dasharray="5 5"/>
        <line id="rod" x1="280" y1="36" x2="280" y2="200" stroke="#1e293b" stroke-width="3.5"/>
        <circle cx="280" cy="36" r="5" fill="#1e293b"/>
        <circle id="bob" cx="280" cy="200" r="22" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="3"/>
        <text id="svgL" x="294" y="130" font-family="monospace" font-size="16" font-weight="700" fill="#1d4ed8">L = 1.00 m</text>
      </svg>
      <div class="note" id="teq">T = 2π√(1.00 / 9.8) = 2.01 s</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'நீளம் (L)' : 'Length (L)'}</div><div class="rval"><span id="rL">1.00</span><span class="runit">m</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'ஈர்ப்பு (g)' : 'Gravity (g)'}</div><div class="rval"><span id="rG">9.8</span><span class="runit">m/s²</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'அலைவுநேரம் (T)' : 'Period (T)'}</div><div class="rval"><span id="rT">2.01</span><span class="runit">s</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'அதிர்வெண் (f)' : 'Frequency (f)'}</div><div class="rval"><span id="rF">0.50</span><span class="runit">Hz</span></div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'கயிறு நீளம் (L)' : 'String length (L)'}</span><span class="cval" id="cvL">1.00 m</span></div>
        <div class="srow"><button class="sbtn" id="lDec">−</button><input type="range" id="lIn" min="0.2" max="2.5" step="0.1" value="1.0"><button class="sbtn" id="lInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'ஈர்ப்பு முடுக்கம் (g)' : 'Gravity (g)'}</span><span class="cval" id="cvG">9.8 m/s²</span></div>
        <div class="srow"><button class="sbtn" id="gDec">−</button><input type="range" id="gIn" min="1.6" max="15" step="0.2" value="9.8"><button class="sbtn" id="gInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'தொடக்கக் கோணம் (θ)' : 'Release angle (θ)'}</span><span class="cval" id="cvA">15°</span></div>
        <div class="srow"><button class="sbtn" id="aDec">−</button><input type="range" id="aIn" min="5" max="25" step="1" value="15"><button class="sbtn" id="aInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-accent" id="ppBtn" style="flex:1">${ta ? 'நிறுத்து' : 'Pause'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
      <div class="btn-row">
        <button class="btn" id="pEarth" style="flex:1">${ta ? 'பூமி (9.8)' : 'Earth (9.8)'}</button>
        <button class="btn" id="pMoon" style="flex:1">${ta ? 'நிலவு (1.6)' : 'Moon (1.6)'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  let L=1.0, g=9.8, ang=15, running=true, simT=0, last=performance.now();
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reducedMotion) running = false;
  const $=id=>document.getElementById(id);
  const ta=${ta?'true':'false'};
  let currentT = 2*Math.PI*Math.sqrt(L/g);
  function calc(){
    currentT = 2*Math.PI*Math.sqrt(L/g);
    const f = 1/currentT;
    $('cvL').textContent=L.toFixed(2)+' m'; $('cvG').textContent=g.toFixed(1)+' m/s²'; $('cvA').textContent=ang+'°';
    $('rL').textContent=L.toFixed(2); $('rG').textContent=g.toFixed(1);
    $('rT').textContent=currentT.toFixed(2); $('rF').textContent=f.toFixed(2);
    $('svgL').textContent='L = '+L.toFixed(2)+' m';
    $('teq').textContent='T = 2π√('+L.toFixed(2)+' / '+g.toFixed(1)+') = '+currentT.toFixed(2)+' s';
    return currentT;
  }
  function renderBob(){
    const w = 2*Math.PI/currentT;
    const theta = (ang*Math.PI/180)*Math.cos(w*simT);
    const px = 85 + L*76;
    const bx = 280 + px*Math.sin(theta);
    const by = 36 + px*Math.cos(theta);
    $('rod').setAttribute('x2', bx.toFixed(1)); $('rod').setAttribute('y2', by.toFixed(1));
    $('bob').setAttribute('cx', bx.toFixed(1)); $('bob').setAttribute('cy', by.toFixed(1));
    $('svgL').setAttribute('x', ((280+bx)/2 + 12).toFixed(1)); $('svgL').setAttribute('y', ((36+by)/2).toFixed(1));
  }
  function tick(now){
    const dt = Math.min(0.05, (now-last)/1000); last=now;
    if(running) simT += dt;
    renderBob();
    requestAnimationFrame(tick);
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  $('lIn').oninput=e=>{L=parseFloat(e.target.value); calc(); renderBob();};
  $('gIn').oninput=e=>{g=parseFloat(e.target.value); calc(); renderBob();};
  $('aIn').oninput=e=>{ang=parseInt(e.target.value,10); calc(); renderBob();};
  $('lDec').onclick=()=>{L=cl(L-0.1,0.2,2.5); $('lIn').value=L; calc(); renderBob();};
  $('lInc').onclick=()=>{L=cl(L+0.1,0.2,2.5); $('lIn').value=L; calc(); renderBob();};
  $('gDec').onclick=()=>{g=cl(g-0.2,1.6,15); $('gIn').value=g; calc(); renderBob();};
  $('gInc').onclick=()=>{g=cl(g+0.2,1.6,15); $('gIn').value=g; calc(); renderBob();};
  $('aDec').onclick=()=>{ang=cl(ang-1,5,25); $('aIn').value=ang; calc(); renderBob();};
  $('aInc').onclick=()=>{ang=cl(ang+1,5,25); $('aIn').value=ang; calc(); renderBob();};
  $('ppBtn').textContent=running?(ta?'நிறுத்து':'Pause'):(ta?'தொடர்':'Play');
  $('ppBtn').onclick=()=>{running=!running; $('ppBtn').textContent=running?(ta?'நிறுத்து':'Pause'):(ta?'தொடர்':'Play');};
  $('pEarth').onclick=()=>{g=9.8; $('gIn').value=9.8; calc(); renderBob();};
  $('pMoon').onclick=()=>{g=1.6; $('gIn').value=1.6; calc(); renderBob();};
  $('resetBtn').onclick=()=>{L=1.0; g=9.8; ang=15; simT=0; running=!reducedMotion; $('lIn').value=1; $('gIn').value=9.8; $('aIn').value=15; $('ppBtn').textContent=running?(ta?'நிறுத்து':'Pause'):(ta?'தொடர்':'Play'); calc(); renderBob();};
  calc(); renderBob();
  requestAnimationFrame(tick);`;

  return {
    title: ta ? 'எளிய ஊசல் (Simple Pendulum)' : 'Simple Pendulum',
    subject: ta ? 'இயற்பியல்' : 'Physics',
    summary: ta
      ? 'கயிறு நீளம் (L), ஈர்ப்பு விசை (g) மற்றும் சிறிய கோணத்தை மாற்றி ஊசலின் அலைவுநேரம் T = 2π√(L/g) எவ்வாறு மாறுகிறது என்பதைப் பாருங்கள்.'
      : 'Adjust string length, gravity, and small release angle to observe swinging motion and period T = 2π√(L/g).',
    formulas: ['T = 2π√(L / g)', 'f = 1 / T'],
    simplifications: ta
      ? ['சிறிய கோணங்களுக்கு (≤ 25°) மட்டுமே T = 2π√(L/g) மிகத் துல்லியமானது.', 'காற்றுத் தடையும் கயிறு எடையும் புறக்கணிக்கப்படுகின்றன.', 'ஊசல் குண்டின் எடை அலைவுநேரத்தை மாற்றாது.']
      : ['Small-angle formula T = 2π√(L/g) is used (best below 15°–25°).', 'Air resistance and string mass are ignored.', 'Bob mass does not change the period.'],
    simulatorHtml: wrapSimDoc('Pendulum Simulator', '#1d4ed8', '', body, js),
    questions: ta
      ? [
          { question: 'g = 9.8 m/s² இல் 1 m ஊசலின் அலைவுநேரம் சுமார் எவ்வளவு?', options: ['1.00 s', '2.01 s', '3.14 s', '9.80 s'], correctIndex: 1, explanation: 'T = 2π√(1 / 9.8) ≈ 2.01 s.' },
          { question: 'கயிறு நீளம் 4 மடங்கானால் அலைவுநேரம்?', options: ['மாறாது', 'பாதியாகும்', 'இரட்டிப்பாகும்', '4 மடங்காகும்'], correctIndex: 2, explanation: '√4 = 2 என்பதால் T இரட்டிப்பாகும்.' },
          { question: 'நிலவில் (g = 1.6 m/s²) ஊசல் எவ்வாறு ஆடும்?', options: ['வேகமாக', 'மெதுவாக', 'அதே வேகம்', 'ஆடாது'], correctIndex: 1, explanation: 'g குறையும்போது அலைவுநேரம் அதிகரிக்கும் (மெதுவாக).' },
          { question: 'T = 2 s என்றால் அதிர்வெண் (f)?', options: ['0.5 Hz', '1 Hz', '2 Hz', '4 Hz'], correctIndex: 0, explanation: 'f = 1 / T = 1 / 2 = 0.5 Hz.' },
          { question: 'அலைவுநேரத்தை எது மாற்றாது?', options: ['நீளம்', 'ஈர்ப்பு', 'குண்டின் எடை', 'கோள்'], correctIndex: 2, explanation: 'T = 2π√(L/g) சூத்திரத்தில் நிறை (mass) இல்லை.' },
        ]
      : [
          { question: 'A 1 m pendulum at g = 9.8 m/s² has a period of about:', options: ['1.00 s', '2.01 s', '3.14 s', '9.80 s'], correctIndex: 1, explanation: 'T = 2π√(1 / 9.8) ≈ 2.01 s.' },
          { question: 'If the string length becomes 4 times longer, the period:', options: ['Stays same', 'Halves', 'Doubles', 'Quadruples'], correctIndex: 2, explanation: 'Because √4 = 2, the period doubles.' },
          { question: 'On the Moon (lower gravity), a pendulum swings:', options: ['Faster', 'Slower', 'Same speed', 'Stops'], correctIndex: 1, explanation: 'Lower g increases the period T.' },
          { question: 'If period T = 2.0 s, the frequency f is:', options: ['0.5 Hz', '1.0 Hz', '2.0 Hz', '4.0 Hz'], correctIndex: 0, explanation: 'f = 1 / T = 0.5 Hz.' },
          { question: 'Which factor does NOT affect an ideal pendulum’s period?', options: ['Length', 'Gravity', 'Bob mass', 'Planet'], correctIndex: 2, explanation: 'Mass does not appear in T = 2π√(L/g).' },
        ],
  };
}

// ------------------------------------------------------------
// 4. Atom Builder (first 20 elements)
// ------------------------------------------------------------
function buildAtomSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="asvg" viewBox="0 0 520 340" width="520" height="340" role="img" aria-label="Bohr atom model"></svg>
      <div class="note" id="aeq">Carbon (C) · Shells: 2, 4</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'தனிமம்' : 'Element'}</div><div class="rval" id="rName" style="font-size:17px">Carbon</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'நிறை எண்' : 'Mass no.'}</div><div class="rval" id="rMass">12</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'மின்னூட்டம்' : 'Charge'}</div><div class="rval" id="rChg">0</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'கூடுகள்' : 'Shells'}</div><div class="rval" id="rShell" style="font-size:17px">2, 4</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'புரோட்டான்கள் (p⁺)' : 'Protons (p⁺)'}</span><span class="cval" id="cvP">6</span></div>
        <div class="srow"><button class="sbtn" id="pDec">−</button><input type="range" id="pIn" min="1" max="20" step="1" value="6"><button class="sbtn" id="pInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'நியூட்ரான்கள் (n⁰)' : 'Neutrons (n⁰)'}</span><span class="cval" id="cvN">6</span></div>
        <div class="srow"><button class="sbtn" id="nDec">−</button><input type="range" id="nIn" min="0" max="22" step="1" value="6"><button class="sbtn" id="nInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'எலக்ட்ரான்கள் (e⁻)' : 'Electrons (e⁻)'}</span><span class="cval" id="cvE">6</span></div>
        <div class="srow"><button class="sbtn" id="eDec">−</button><input type="range" id="eIn" min="0" max="20" step="1" value="6"><button class="sbtn" id="eInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-accent" id="neutBtn" style="flex:1">${ta ? 'நடுநிலை அணு' : 'Make Neutral'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  const EL = [
    ['H','Hydrogen','ஹைட்ரஜன்'],['He','Helium','ஹீலியம்'],['Li','Lithium','லித்தியம்'],['Be','Beryllium','பெரிலியம்'],
    ['B','Boron','போரான்'],['C','Carbon','கார்பன்'],['N','Nitrogen','நைட்ரஜன்'],['O','Oxygen','ஆக்சிஜன்'],
    ['F','Fluorine','ஃபுளோரின்'],['Ne','Neon','நியான்'],['Na','Sodium','சோடியம்'],['Mg','Magnesium','மெக்னீசியம்'],
    ['Al','Aluminium','அலுமினியம்'],['Si','Silicon','சிலிக்கான்'],['P','Phosphorus','பாஸ்பரஸ்'],['S','Sulfur','சல்பர்'],
    ['Cl','Chlorine','குளோரின்'],['Ar','Argon','ஆர்கான்'],['K','Potassium','பொட்டாசியம்'],['Ca','Calcium','கால்சியம்']
  ];
  const ta=${ta?'true':'false'};
  let p=6, n=6, e=6;
  const $=id=>document.getElementById(id);
  function shells(count){
    const caps=[2,8,8,2], out=[];
    let rem=count;
    for(const c of caps){ if(rem<=0) break; const take=Math.min(c,rem); out.push(take); rem-=take; }
    return out;
  }
  function draw(){
    const el = EL[p-1];
    const name = ta ? el[2]+' ('+el[0]+')' : el[1]+' ('+el[0]+')';
    const mass = p+n, chg = p-e, sh = shells(e);
    const chgStr = chg>0 ? '+'+chg : String(chg);
    const shStr = sh.length ? sh.join(', ') : '0';
    $('cvP').textContent=p; $('cvN').textContent=n; $('cvE').textContent=e;
    $('rName').textContent=name; $('rMass').textContent=mass; $('rChg').textContent=chgStr; $('rShell').textContent=shStr;
    $('aeq').textContent=name+' · '+(ta?'அணு எண்: ':'Z = ')+p+' · '+(ta?'நிறை: ':'A = ')+mass+' · '+(ta?'கூடுகள்: ':'Shells: ')+shStr;
    let h = '<rect x="0" y="0" width="520" height="340" fill="#fbfcfd"/>';
    const cx=260, cy=170;
    const radii=[56,92,126,156];
    sh.forEach((cnt, idx)=>{
      const r=radii[idx];
      h+='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="#0f766e" stroke-width="2" stroke-dasharray="5 4"/>';
      for(let i=0;i<cnt;i++){
        const a=(2*Math.PI*i)/cnt - Math.PI/2;
        const ex=cx+r*Math.cos(a), ey=cy+r*Math.sin(a);
        h+='<circle cx="'+ex.toFixed(1)+'" cy="'+ey.toFixed(1)+'" r="7" fill="#1d4ed8" stroke="#fff" stroke-width="1.5"/>';
      }
    });
    h+='<circle cx="'+cx+'" cy="'+cy+'" r="28" fill="#0f766e"/>';
    h+='<text x="'+cx+'" y="'+(cy-3)+'" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="#fff">'+p+'p+</text>';
    h+='<text x="'+cx+'" y="'+(cy+15)+'" text-anchor="middle" font-family="monospace" font-size="12" font-weight="600" fill="#ccfbf1">'+n+'n</text>';
    $('asvg').innerHTML=h;
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  $('pIn').oninput=ev=>{p=Number(ev.target.value); draw();};
  $('nIn').oninput=ev=>{n=Number(ev.target.value); draw();};
  $('eIn').oninput=ev=>{e=Number(ev.target.value); draw();};
  $('pDec').onclick=()=>{p=cl(p-1,1,20); $('pIn').value=p; draw();};
  $('pInc').onclick=()=>{p=cl(p+1,1,20); $('pIn').value=p; draw();};
  $('nDec').onclick=()=>{n=cl(n-1,0,22); $('nIn').value=n; draw();};
  $('nInc').onclick=()=>{n=cl(n+1,0,22); $('nIn').value=n; draw();};
  $('eDec').onclick=()=>{e=cl(e-1,0,20); $('eIn').value=e; draw();};
  $('eInc').onclick=()=>{e=cl(e+1,0,20); $('eIn').value=e; draw();};
  $('neutBtn').onclick=()=>{e=p; $('eIn').value=e; draw();};
  $('resetBtn').onclick=()=>{p=6; n=6; e=6; $('pIn').value=6; $('nIn').value=6; $('eIn').value=6; draw();};
  draw();`;

  return {
    title: ta ? 'அணு கட்டமைப்பு (முதல் 20 தனிமங்கள்)' : 'Atom Builder (First 20 Elements)',
    subject: ta ? 'வேதியியல்' : 'Chemistry',
    summary: ta
      ? 'புரோட்டான், நியூட்ரான், எலக்ட்ரான்களைச் சேர்த்து அணுவின் பெயர், நிறை எண், மின்னூட்டம் மற்றும் எலக்ட்ரான் கூடுகளைப் பாருங்கள்.'
      : 'Add protons, neutrons, and electrons for elements 1 to 20 to inspect element name, mass number, net charge, and shells.',
    formulas: ['Mass number = p + n', 'Charge = p − e'],
    simplifications: ta
      ? ['முதல் 20 தனிமங்களுக்கான எளிய போர் கூடு அமைப்பு (2, 8, 8, 2) காட்டப்படுகிறது.', 'உட்கருவின் அளவு காட்சிக்காகப் பெரிதாக்கப்பட்டுள்ளது.']
      : ['Uses the simplified Bohr shell model (2, 8, 8, 2) for the first 20 elements.', 'Nucleus and electrons are not drawn to physical scale.'],
    simulatorHtml: wrapSimDoc('Atom Builder', '#0f766e', '', body, js),
    questions: ta
      ? [
          { question: 'ஒரு தனிமத்தைத் தீர்மானிக்கும் துகள் எது?', options: ['புரோட்டான்', 'நியூட்ரான்', 'எலக்ட்ரான்', 'கூடு'], correctIndex: 0, explanation: 'புரோட்டான்களின் எண்ணிக்கையே அணு எண்.' },
          { question: '6 புரோட்டான், 6 நியூட்ரான் உள்ள கார்பனின் நிறை எண்?', options: ['6', '12', '18', '0'], correctIndex: 1, explanation: 'நிறை எண் = p + n = 6 + 6 = 12.' },
          { question: '11 புரோட்டான், 10 எலக்ட்ரான் உள்ள அணுவின் மின்னூட்டம்?', options: ['−1', '0', '+1', '+11'], correctIndex: 2, explanation: 'Charge = p − e = 11 − 10 = +1.' },
          { question: 'முதல் கூட்டில் (K shell) அதிகபட்சம் எத்தனை எலக்ட்ரான்கள் இருக்கலாம்?', options: ['2', '4', '8', '18'], correctIndex: 0, explanation: 'முதல் கூட்டில் 2 எலக்ட்ரான்கள் மட்டுமே.' },
          { question: 'ஆக்சிஜன் (Z = 8) நடுநிலை அணுவின் எலக்ட்ரான் கூடு அமைப்பு?', options: ['2, 6', '2, 8', '4, 4', '2, 4, 2'], correctIndex: 0, explanation: '8 எலக்ட்ரான்கள் = 2, 6.' },
        ]
      : [
          { question: 'Which particle determines the identity of an element?', options: ['Protons', 'Neutrons', 'Electrons', 'Shells'], correctIndex: 0, explanation: 'The atomic number equals the number of protons.' },
          { question: 'Carbon with 6 protons and 6 neutrons has mass number:', options: ['6', '12', '18', '0'], correctIndex: 1, explanation: 'Mass number = p + n = 6 + 6 = 12.' },
          { question: 'An atom with 11 protons and 10 electrons has charge:', options: ['−1', '0', '+1', '+11'], correctIndex: 2, explanation: 'Charge = p − e = 11 − 10 = +1.' },
          { question: 'How many electrons fit in the first shell (K shell)?', options: ['2', '4', '8', '18'], correctIndex: 0, explanation: 'The first shell holds up to 2 electrons.' },
          { question: 'A neutral Oxygen atom (8 electrons) has shell layout:', options: ['2, 6', '2, 8', '4, 4', '2, 4, 2'], correctIndex: 0, explanation: '8 electrons fill as 2 in the first shell and 6 in the second.' },
        ],
  };
}

// ------------------------------------------------------------
// 5. Acid–Base Titration Simulator (HCl + NaOH at 25 °C)
// ------------------------------------------------------------
function buildTitrationSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="tsvg" viewBox="0 0 600 340" width="600" height="340" role="img" aria-label="Titration curve and flask"></svg>
      <div class="note" id="teq">25.0 mL 0.10 M HCl + 25.0 mL 0.10 M NaOH → pH 7.00</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'சேர்த்த NaOH' : 'Added NaOH'}</div><div class="rval"><span id="rVb">25.0</span><span class="runit">mL</span></div></div>
        <div class="rbox"><div class="rlabel">pH</div><div class="rval" id="rPh">7.00</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'சமநிலை அளவு' : 'Equivalence'}</div><div class="rval"><span id="rEq">25.0</span><span class="runit">mL</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'நிறங்காட்டி நிறம்' : 'Indicator'}</div><div class="rval" id="rCol" style="font-size:15px">Pale pink</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'சேர்க்கப்பட்ட NaOH அளவு' : 'Added NaOH volume'}</span><span class="cval" id="cvVb">25.0 mL</span></div>
        <div class="srow"><button class="sbtn" id="vbDec">−</button><input type="range" id="vbIn" min="0" max="50" step="0.5" value="25"><button class="sbtn" id="vbInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'HCl செறிவு (25 mL)' : 'HCl concentration (25 mL)'}</span><span class="cval" id="cvCa">0.10 M</span></div>
        <div class="srow"><button class="sbtn" id="caDec">−</button><input type="range" id="caIn" min="0.05" max="0.20" step="0.01" value="0.10"><button class="sbtn" id="caInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'NaOH செறிவு' : 'NaOH concentration'}</span><span class="cval" id="cvCb">0.10 M</span></div>
        <div class="srow"><button class="sbtn" id="cbDec">−</button><input type="range" id="cbIn" min="0.05" max="0.20" step="0.01" value="0.10"><button class="sbtn" id="cbInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn btn-accent" id="pCheck" style="flex:1">${ta ? 'சரிபார்ப்பு: pH 7 (25 mL)' : 'Check: pH 7 at 25 mL'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  const Va = 25;
  const ta = ${ta?'true':'false'};
  let Ca=0.10, Cb=0.10, Vb=25.0;
  const $=id=>document.getElementById(id);
  function calcPh(vb){
    const na = Ca*Va, nb = Cb*vb, total = Va+vb;
    const diff = na - nb;
    if(Math.abs(diff) < 1e-6) return 7.0;
    if(diff > 0) return -Math.log10(diff/total);
    const pOH = -Math.log10((-diff)/total);
    return 14 - pOH;
  }
  function colInfo(ph){
    if(ph < 8.2) return { fill:'#e0f2fe', text: ta?'நிறமற்றது (அமிலம்/நடுநிலை)':'Colourless' };
    if(ph < 9.5) return { fill:'#fbcfe8', text: ta?'இளஞ்சிவப்பு':'Pale pink' };
    return { fill:'#ec4899', text: ta?'அடர் இளஞ்சிவப்பு':'Deep pink' };
  }
  function draw(){
    const ph = calcPh(Vb);
    const veq = (Ca*Va)/Cb;
    const ci = colInfo(ph);
    $('cvVb').textContent=Vb.toFixed(1)+' mL'; $('cvCa').textContent=Ca.toFixed(2)+' M'; $('cvCb').textContent=Cb.toFixed(2)+' M';
    $('rVb').textContent=Vb.toFixed(1); $('rPh').textContent=ph.toFixed(2);
    $('rEq').textContent=veq.toFixed(1); $('rCol').textContent=ci.text;
    $('teq').textContent='25 mL '+Ca.toFixed(2)+' M HCl + '+Vb.toFixed(1)+' mL '+Cb.toFixed(2)+' M NaOH → pH '+ph.toFixed(2);
    let h='<rect x="0" y="0" width="600" height="340" fill="#fbfcfd"/>';
    // Flask on left
    h+='<rect x="92" y="26" width="22" height="122" rx="3" fill="#fff" stroke="#334155" stroke-width="2.5"/>';
    h+='<rect x="95" y="46" width="16" height="80" fill="#dbeafe"/>';
    h+='<line x1="103" y1="148" x2="103" y2="178" stroke="#60a5fa" stroke-width="2.5" stroke-dasharray="4 5"/>';
    h+='<polygon points="78,195 128,195 156,288 50,288" fill="#ffffff" stroke="#334155" stroke-width="3"/>';
    h+='<polygon points="62,250 144,250 154,286 52,286" fill="'+ci.fill+'"/>';
    h+='<text x="103" y="314" text-anchor="middle" font-size="13" font-weight="700" fill="#334155">'+ci.text+'</text>';
    // pH curve on right
    const gx=225, gy=38, gw=340, gh=245;
    h+='<line x1="'+gx+'" y1="'+gy+'" x2="'+gx+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<line x1="'+gx+'" y1="'+(gy+gh)+'" x2="'+(gx+gw)+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<line x1="'+gx+'" y1="'+(gy+gh*0.5)+'" x2="'+(gx+gw)+'" y2="'+(gy+gh*0.5)+'" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h+='<text x="'+(gx-8)+'" y="'+(gy+gh*0.5+5)+'" text-anchor="end" font-family="monospace" font-size="12" fill="#475569">7</text>';
    h+='<text x="'+(gx-8)+'" y="'+(gy+6)+'" text-anchor="end" font-family="monospace" font-size="12" fill="#475569">14</text>';
    h+='<text x="'+(gx-8)+'" y="'+(gy+gh+4)+'" text-anchor="end" font-family="monospace" font-size="12" fill="#475569">0</text>';
    let pts='';
    for(let v=0;v<=50;v+=0.5){
      const px=gx+(v/50)*gw;
      const py=gy+gh-(Math.max(0,Math.min(14,calcPh(v)))/14)*gh;
      pts+=px.toFixed(1)+','+py.toFixed(1)+' ';
    }
    h+='<polyline points="'+pts+'" fill="none" stroke="#0f766e" stroke-width="3.2"/>';
    const mx=gx+(Vb/50)*gw, my=gy+gh-(Math.max(0,Math.min(14,ph))/14)*gh;
    h+='<circle cx="'+mx.toFixed(1)+'" cy="'+my.toFixed(1)+'" r="7" fill="#be185d" stroke="#fff" stroke-width="2"/>';
    h+='<text x="'+(gx+gw/2)+'" y="'+(gy+gh+30)+'" text-anchor="middle" font-size="13" font-weight="600" fill="#475569">'+(ta?'NaOH அளவு (mL)':'NaOH added (mL)')+'</text>';
    h+='<text x="'+gx+'" y="'+(gy+gh+18)+'" text-anchor="middle" font-family="monospace" font-size="11" fill="#64748b">0</text>';
    h+='<text x="'+(gx+gw/2)+'" y="'+(gy+gh+18)+'" text-anchor="middle" font-family="monospace" font-size="11" fill="#64748b">25</text>';
    h+='<text x="'+(gx+gw)+'" y="'+(gy+gh+18)+'" text-anchor="middle" font-family="monospace" font-size="11" fill="#64748b">50</text>';
    $('tsvg').innerHTML=h;
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  $('vbIn').oninput=e=>{Vb=parseFloat(e.target.value); draw();};
  $('caIn').oninput=e=>{Ca=parseFloat(e.target.value); draw();};
  $('cbIn').oninput=e=>{Cb=parseFloat(e.target.value); draw();};
  $('vbDec').onclick=()=>{Vb=cl(Vb-0.5,0,50); $('vbIn').value=Vb; draw();};
  $('vbInc').onclick=()=>{Vb=cl(Vb+0.5,0,50); $('vbIn').value=Vb; draw();};
  $('caDec').onclick=()=>{Ca=cl(Math.round((Ca-0.01)*100)/100,0.05,0.20); $('caIn').value=Ca; draw();};
  $('caInc').onclick=()=>{Ca=cl(Math.round((Ca+0.01)*100)/100,0.05,0.20); $('caIn').value=Ca; draw();};
  $('cbDec').onclick=()=>{Cb=cl(Math.round((Cb-0.01)*100)/100,0.05,0.20); $('cbIn').value=Cb; draw();};
  $('cbInc').onclick=()=>{Cb=cl(Math.round((Cb+0.01)*100)/100,0.05,0.20); $('cbIn').value=Cb; draw();};
  $('pCheck').onclick=$('resetBtn').onclick=()=>{Ca=0.10; Cb=0.10; Vb=25.0; $('caIn').value=0.1; $('cbIn').value=0.1; $('vbIn').value=25; draw();};
  draw();`;

  return {
    title: ta ? 'அமில–கார தரம் பார்த்தல் (HCl + NaOH)' : 'Acid–Base Titration (HCl + NaOH)',
    subject: ta ? 'வேதியியல்' : 'Chemistry',
    summary: ta
      ? '25 °C வெப்பநிலையில் 25 mL HCl உடன் NaOH சேர்த்து pH வளைவு மற்றும் பினாப்தலீன் நிற மாற்றத்தைக் காணுங்கள்.'
      : 'Add NaOH to 25 mL HCl at 25 °C and watch the live pH curve and phenolphthalein colour change.',
    formulas: ['HCl + NaOH → NaCl + H₂O', 'C₁V₁ = C₂V₂'],
    simplifications: ta
      ? ['25 °C இல் வலிமையான அமிலம் மற்றும் வலிமையான காரத்தின் முழுமையான அயனியாக்கம்.', 'பினாப்தலீன் சுமார் pH 8.2 இல் இளஞ்சிவப்பாக மாறத் தொடங்கும்.']
      : ['Assumes complete dissociation of strong acid and strong base at 25 °C.', 'Phenolphthalein begins turning pale pink near pH 8.2.'],
    simulatorHtml: wrapSimDoc('Titration Simulator', '#0f766e', '', body, js),
    questions: ta
      ? [
          { question: '25 mL 0.1 M HCl உடன் எவ்வளவு 0.1 M NaOH சேர்த்தால் pH 7 ஆகும்?', options: ['12.5 mL', '25 mL', '35 mL', '50 mL'], correctIndex: 1, explanation: 'சம செறிவில் சம அளவு (25 mL) தேவை.' },
          { question: 'அமில நிலையில் பினாப்தலீன் நிறம் என்ன?', options: ['நிறமற்றது', 'இளஞ்சிவப்பு', 'நீலம்', 'மஞ்சள்'], correctIndex: 0, explanation: 'pH 8.2 க்குக் கீழ் நிறமற்றது.' },
          { question: 'அதிக NaOH சேர்த்தால் கரைசலின் pH?', options: ['குறையும்', 'மாறாது', 'அதிகரிக்கும்', '0 ஆகும்'], correctIndex: 2, explanation: 'காரம் அதிகமானால் pH > 7 ஆகும்.' },
          { question: 'சமநிலை புள்ளியில் pH (வலிமையான அமிலம் + காரம்)?', options: ['1', '5', '7', '12'], correctIndex: 2, explanation: '25 °C இல் நடுநிலை pH = 7.' },
          { question: 'HCl + NaOH வினையின் விளைபொருட்கள்?', options: ['NaCl + H₂O', 'NaH + ClO', 'H₂ + O₂', 'NaOH + Cl₂'], correctIndex: 0, explanation: 'உப்பும் நீரும் உருவாகின்றன.' },
        ]
      : [
          { question: '25 mL of 0.1 M HCl reaches pH 7 after adding how much 0.1 M NaOH?', options: ['12.5 mL', '25 mL', '35 mL', '50 mL'], correctIndex: 1, explanation: 'Equal concentrations need equal volumes (C₁V₁ = C₂V₂).' },
          { question: 'What colour is phenolphthalein in acidic solution?', options: ['Colourless', 'Pink', 'Blue', 'Yellow'], correctIndex: 0, explanation: 'Below pH 8.2 phenolphthalein stays colourless.' },
          { question: 'Adding excess NaOH past equivalence makes pH:', options: ['Drop below 7', 'Stay at 7', 'Rise above 7', 'Become 0'], correctIndex: 2, explanation: 'Excess OH⁻ ions make the solution basic (pH > 7).' },
          { question: 'At 25 °C, the equivalence point pH of HCl + NaOH is:', options: ['1.0', '5.0', '7.0', '12.0'], correctIndex: 2, explanation: 'Strong acid + strong base gives neutral pH 7.0.' },
          { question: 'What are the products of HCl + NaOH?', options: ['NaCl + H₂O', 'NaH + ClO', 'H₂ + O₂', 'NaOH + Cl₂'], correctIndex: 0, explanation: 'Acid + base produces salt and water.' },
        ],
  };
}

// ------------------------------------------------------------
// 6. States of Matter Simulator (Water at 1 atm)
// ------------------------------------------------------------
function buildStatesSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <canvas id="mc" width="540" height="310" style="width:100%;height:auto" role="img" aria-label="${ta ? 'பொருளின் நிலைகள் துகள் இயக்கம்' : 'States of matter particle motion'}"></canvas>
      <div class="note" id="seq">25 °C · Liquid water</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'வெப்பநிலை' : 'Temperature'}</div><div class="rval"><span id="rTemp">25</span><span class="runit">°C</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'நிலை (1 atm)' : 'State (1 atm)'}</div><div class="rval" id="rState" style="font-size:17px">Liquid</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'துகள் இயக்கம்' : 'Motion'}</div><div class="rval" id="rMot" style="font-size:15px">Sliding</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'வெப்பநிலை (°C)' : 'Temperature (°C)'}</span><span class="cval" id="cvTemp">25 °C</span></div>
        <div class="srow"><button class="sbtn" id="tDec">−</button><input type="range" id="tIn" min="-20" max="130" step="1" value="25"><button class="sbtn" id="tInc">+</button></div>
      </div>
      <div class="btn-row">
        <button class="btn" id="pIce" style="flex:1">${ta ? 'பனி (−10 °C)' : 'Ice (−10 °C)'}</button>
        <button class="btn" id="pLiq" style="flex:1">${ta ? 'நீர் (25 °C)' : 'Liquid (25 °C)'}</button>
        <button class="btn" id="pGas" style="flex:1">${ta ? 'நீராவி (115 °C)' : 'Steam (115 °C)'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  let temp = 25;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ta = ${ta?'true':'false'};
  const cv = document.getElementById('mc'), ctx = cv.getContext('2d');
  const $=id=>document.getElementById(id);
  const parts = [];
  for(let i=0;i<36;i++){
    const col=i%6, row=Math.floor(i/6);
    parts.push({ x:160+col*44, y:125+row*28, hx:160+col*44, hy:125+row*28, vx:(Math.random()-0.5)*2, vy:(Math.random()-0.5)*2 });
  }
  function stateInfo(t){
    if(t < 0) return { name: ta?'பனி (திட)':'Ice (solid)', mot: ta?'அதிர்வு மட்டும்':'Vibrating in place', col:'#0284c7', bg:'#e0f2fe' };
    if(t === 0) return { name: ta?'உருகுதல்':'Melting (0 °C)', mot: ta?'உடைந்து நகர்தல்':'Breaking lattice', col:'#0369a1', bg:'#e0f2fe' };
    if(t < 100) return { name: ta?'நீர் (திரவ)':'Liquid water', mot: ta?'ஒன்றின் மீது நகர்தல்':'Sliding past', col:'#0f766e', bg:'#f0fdfa' };
    if(t === 100) return { name: ta?'கொதித்தல்':'Boiling (100 °C)', mot: ta?'விரைந்து தப்பித்தல்':'Escaping rapidly', col:'#b45309', bg:'#fffbeb' };
    return { name: ta?'நீராவி (வாயு)':'Steam (gas)', mot: ta?'விரைவான கட்டற்ற இயக்கம்':'Fast & free', col:'#b45309', bg:'#f8fafc' };
  }
  function syncUI(){
    const st = stateInfo(temp);
    $('cvTemp').textContent=temp+' °C'; $('rTemp').textContent=temp;
    $('rState').textContent=st.name; $('rMot').textContent=st.mot;
    $('seq').textContent=temp+' °C · 1 atm · '+st.name+' · '+st.mot;
  }
  function renderParticles(move){
    const st = stateInfo(temp);
    ctx.fillStyle = st.bg; ctx.fillRect(0,0,cv.width,cv.height);
    const speed = temp<=0 ? 0.6 : temp<100 ? 0.8 + (temp/100)*2.2 : 3.8 + ((temp-100)/30)*2;
    for(const p of parts){
      if(move){
        if(temp <= 0){
          const j = 1.5 + (temp+20)*0.08;
          p.x = p.hx + (Math.random()-0.5)*j*2;
          p.y = p.hy + (Math.random()-0.5)*j*2;
        } else if(temp < 100){
          p.x += p.vx*speed*0.45; p.y += p.vy*speed*0.45;
          if(p.x<40||p.x>500) p.vx*=-1;
          if(p.y<140||p.y>288) p.vy*=-1;
          p.y = Math.max(140, Math.min(288, p.y));
        } else {
          p.x += p.vx*speed*0.95; p.y += p.vy*speed*0.95;
          if(p.x<18||p.x>522) p.vx*=-1;
          if(p.y<18||p.y>292) p.vy*=-1;
        }
      }
      ctx.beginPath(); ctx.arc(p.x,p.y,9,0,Math.PI*2);
      ctx.fillStyle=st.col; ctx.fill();
      ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
    }
  }
  function frame(){
    renderParticles(!reducedMotion);
    if(!reducedMotion) requestAnimationFrame(frame);
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  function onTempChange(){ syncUI(); if(reducedMotion) renderParticles(false); }
  $('tIn').oninput=e=>{temp=Number(e.target.value); onTempChange();};
  $('tDec').onclick=()=>{temp=cl(temp-5,-20,130); $('tIn').value=temp; onTempChange();};
  $('tInc').onclick=()=>{temp=cl(temp+5,-20,130); $('tIn').value=temp; onTempChange();};
  $('pIce').onclick=()=>{temp=-10; $('tIn').value=temp; onTempChange();};
  $('pLiq').onclick=()=>{temp=25; $('tIn').value=temp; onTempChange();};
  $('pGas').onclick=()=>{temp=115; $('tIn').value=temp; onTempChange();};
  syncUI(); frame();`;

  return {
    title: ta ? 'பொருளின் நிலைகள் (நீர், 1 atm)' : 'States of Matter (Water at 1 atm)',
    subject: ta ? 'வேதியியல்' : 'Chemistry',
    summary: ta
      ? 'வெப்பநிலையை மாற்றி பனி, நீர் மற்றும் நீராவியில் துகள்களின் இயக்கத்தை நேரடியாகப் பாருங்கள்.'
      : 'Slide the temperature of water at 1 atm to observe particle motion in ice, liquid water, and steam.',
    formulas: ['0 °C = melting / freezing', '100 °C = boiling / condensation'],
    simplifications: ta
      ? ['அழுத்தம் 1 atm என நிலையாகக் கொள்ளப்படுகிறது.', 'துகள்களின் எண்ணிக்கையும் அளவும் காட்சிக்காக எளிமைப்படுத்தப்பட்டுள்ளன.']
      : ['Pressure is fixed at 1 atm.', 'Particle count and size are simplified for clear viewing.'],
    simulatorHtml: wrapSimDoc('States of Matter', '#0f766e', '', body, js),
    questions: ta
      ? [
          { question: '1 atm இல் நீரின் உருகுநிலை என்ன?', options: ['−10 °C', '0 °C', '50 °C', '100 °C'], correctIndex: 1, explanation: 'நீர் 0 °C இல் உருகுகிறது / உறைகிறது.' },
          { question: '1 atm இல் நீரின் கொதிநிலை என்ன?', options: ['50 °C', '80 °C', '100 °C', '120 °C'], correctIndex: 2, explanation: 'நீர் 100 °C இல் கொதிக்கிறது.' },
          { question: 'பனியில் (திட நிலை) துகள்கள் எவ்வாறு இயங்குகின்றன?', options: ['அதிர்வு மட்டும்', 'கட்டற்ற ஓட்டம்', 'வேகமாகப் பறக்கும்', 'இயக்கம் இல்லை'], correctIndex: 0, explanation: 'திட நிலையில் துகள்கள் ஒரே இடத்தில் அதிர்கின்றன.' },
          { question: 'வெப்பநிலை அதிகரிக்கும்போது துகள்களின் சராசரி வேகம்?', options: ['குறையும்', 'மாறாது', 'அதிகரிக்கும்', 'பூஜ்ஜியமாகும்'], correctIndex: 2, explanation: 'வெப்ப ஆற்றல் துகள் இயக்கத்தை அதிகரிக்கிறது.' },
          { question: 'கொள்கலன் முழுவதையும் நிரப்பும் நிலை எது?', options: ['பனி', 'நீர்', 'நீராவி', 'எதுவுமில்லை'], correctIndex: 2, explanation: 'வாயு (நீராவி) கொள்கலன் முழுவதையும் நிரப்பும்.' },
        ]
      : [
          { question: 'At 1 atm, water melts/freezes at:', options: ['−10 °C', '0 °C', '50 °C', '100 °C'], correctIndex: 1, explanation: 'Water changes between ice and liquid at 0 °C.' },
          { question: 'At 1 atm, water boils at:', options: ['50 °C', '80 °C', '100 °C', '120 °C'], correctIndex: 2, explanation: 'Water boils at 100 °C at 1 atm.' },
          { question: 'In ice (solid), water molecules mostly:', options: ['Vibrate in place', 'Move freely everywhere', 'Escape upward', 'Freeze with zero motion'], correctIndex: 0, explanation: 'Solid particles vibrate around fixed positions.' },
          { question: 'Heating water makes particles move:', options: ['Slower', 'Same speed', 'Faster', 'Stop'], correctIndex: 2, explanation: 'Higher temperature gives particles more kinetic energy.' },
          { question: 'Which state expands to fill the entire container?', options: ['Ice', 'Liquid water', 'Steam (gas)', 'None'], correctIndex: 2, explanation: 'Gas molecules move freely and fill the whole container.' },
        ],
  };
}

// ------------------------------------------------------------
// 7. Photosynthesis Rate Simulator (Biology)
// ------------------------------------------------------------
function buildPhotosynthesisSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <canvas id="pc" width="540" height="310" style="width:100%;height:auto" role="img" aria-label="${ta ? 'ஒளிச்சேர்க்கை ஆக்சிஜன் குமிழிகள்' : 'Photosynthesis oxygen bubbles animation'}"></canvas>
      <div class="note" id="peq">O₂ bubbles rate: 64%</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'ஒளி' : 'Light'}</div><div class="rval"><span id="rL">70</span><span class="runit">%</span></div></div>
        <div class="rbox"><div class="rlabel">CO₂</div><div class="rval"><span id="rC">60</span><span class="runit">%</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'வெப்பநிலை' : 'Temp'}</div><div class="rval"><span id="rT">28</span><span class="runit">°C</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'வேகம்' : 'Rate'}</div><div class="rval"><span id="rRate">64</span><span class="runit">%</span></div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl"><div class="crow"><label class="clabel" for="lIn">${ta ? 'ஒளித் தீவிரம்' : 'Light intensity'}</label><span class="cval" id="cvL">70%</span></div><input type="range" id="lIn" min="0" max="100" value="70"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="cIn">${ta ? 'CO₂ அளவு' : 'CO₂ level'}</label><span class="cval" id="cvC">60%</span></div><input type="range" id="cIn" min="0" max="100" value="60"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="tIn">${ta ? 'வெப்பநிலை (°C)' : 'Temperature (°C)'}</label><span class="cval" id="cvT">28 °C</span></div><input type="range" id="tIn" min="5" max="48" value="28"></div>
      <div class="btn-row">
        <button class="btn btn-accent" id="ppBtn" style="flex:1">${ta ? 'நிறுத்து' : 'Pause'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
    </div>
  </div>`;
  const js = `
  let light=70, co2=60, temp=28;
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = !reducedMotion;
  const ta = ${ta ? 'true' : 'false'};
  const cv=document.getElementById('pc'), ctx=cv.getContext('2d');
  const $=id=>document.getElementById(id);
  const bubbles = Array.from({length:22}, ()=>({x:235+Math.random()*70, y:60+Math.random()*185, r:3+Math.random()*4}));
  function rate(){
    const tFactor = Math.max(0, 1 - Math.pow((temp-28)/18, 2));
    const lim = Math.min(light/100, co2/100);
    return Math.round(lim * tFactor * 100);
  }
  function syncUI(){
    const r = rate();
    $('cvL').textContent=light+'%'; $('cvC').textContent=co2+'%'; $('cvT').textContent=temp+' °C';
    $('rL').textContent=light; $('rC').textContent=co2; $('rT').textContent=temp; $('rRate').textContent=r;
    $('peq').textContent='6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂  ·  Rate = '+r+'%';
    $('ppBtn').textContent=running?(ta?'நிறுத்து':'Pause'):(ta?'தொடர்':'Play');
    return r;
  }
  function renderScene(move){
    const r = rate();
    ctx.fillStyle='#ecfeff'; ctx.fillRect(0,0,540,310);
    ctx.fillStyle='#fde047'; ctx.globalAlpha=0.15+light*0.008; ctx.beginPath(); ctx.arc(80,65,46,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1;
    ctx.strokeStyle='#15803d'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(270,295); ctx.lineTo(270,175); ctx.stroke();
    ctx.fillStyle='#16a34a';
    [[242,235,-0.5],[298,225,0.5],[248,195,-0.4],[294,190,0.4]].forEach(([x,y,a])=>{ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.beginPath();ctx.ellipse(0,0,28,12,0,0,Math.PI*2);ctx.fill();ctx.restore();});
    const showCount = Math.round((r/100)*bubbles.length);
    for(let i=0;i<showCount;i++){
      const b=bubbles[i];
      if(move){ b.y -= 0.6 + r*0.03; if(b.y<18) { b.y=245; b.x=235+Math.random()*70; } }
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fillStyle='rgba(255,255,255,0.85)'; ctx.fill(); ctx.strokeStyle='#0284c7'; ctx.lineWidth=1.5; ctx.stroke();
    }
  }
  function draw(){
    renderScene(running);
    requestAnimationFrame(draw);
  }
  $('lIn').oninput=e=>{light=Number(e.target.value); syncUI(); renderScene(false);};
  $('cIn').oninput=e=>{co2=Number(e.target.value); syncUI(); renderScene(false);};
  $('tIn').oninput=e=>{temp=Number(e.target.value); syncUI(); renderScene(false);};
  $('ppBtn').onclick=()=>{running=!running; syncUI();};
  $('resetBtn').onclick=()=>{light=70;co2=60;temp=28;running=!reducedMotion;$('lIn').value=70;$('cIn').value=60;$('tIn').value=28;syncUI();renderScene(false);};
  syncUI(); renderScene(false); draw();`;

  return {
    title: ta ? 'ஒளிச்சேர்க்கை வேகம்' : 'Photosynthesis Rate Lab',
    subject: ta ? 'உயிரியல்' : 'Biology',
    summary: ta ? 'ஒளி, CO₂ மற்றும் வெப்பநிலை மாறும்போது ஆக்சிஜன் குமிழிகளின் வேகத்தைக் காணுங்கள்.' : 'Adjust light, CO₂, and temperature to see how oxygen production responds.',
    formulas: ['6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂'],
    simplifications: ta ? ['சிறந்த வெப்பநிலை சுமார் 28 °C எனக் கொள்ளப்பட்டுள்ளது.'] : ['Optimal temperature is centered near 28 °C.'],
    simulatorHtml: wrapSimDoc('Photosynthesis Simulator', '#0f766e', '', body, js),
    questions: ta
      ? [
          { question: 'ஒளிச்சேர்க்கையில் வெளியாகும் வாயு?', options: ['ஆக்சிஜன்', 'நைட்ரஜன்', 'மீத்தேன்', 'குளோரின்'], correctIndex: 0, explanation: 'நீர்த்தாவரங்கள் O₂ குமிழிகளை வெளியிடும்.' },
          { question: 'ஒளி பூஜ்ஜியமானால் ஒளிச்சேர்க்கை வேகம்?', options: ['அதிகரிக்கும்', '0%', '50%', '100%'], correctIndex: 1, explanation: 'ஒளி இல்லாமல் ஒளிச்சேர்க்கை நடைபெறாது.' },
          { question: 'தாவரத்திற்கு வேண்டிய வாயு?', options: ['CO₂', 'O₂', 'Ar', 'He'], correctIndex: 0, explanation: 'கார்பன் டை ஆக்சைடு அவசியம்.' },
          { question: 'மிக அதிக வெப்பநிலையில் (48 °C) வேகம்?', options: ['அதிகரிக்கும்', 'குறையும்', 'மாறாது', 'இரட்டிப்பு'], correctIndex: 1, explanation: 'என்சைம்கள் பாதிக்கப்படும்.' },
          { question: 'உருவாகும் உணவுப் பொருள்?', options: ['குளுக்கோஸ்', 'உப்பு', 'அமிலம்', 'மணல்'], correctIndex: 0, explanation: 'C₆H₁₂O₆ (குளுக்கோஸ்) உருவாகிறது.' },
        ]
      : [
          { question: 'Which gas bubbles are released during photosynthesis?', options: ['Oxygen', 'Nitrogen', 'Methane', 'Chlorine'], correctIndex: 0, explanation: 'Plants release O₂ as a by-product.' },
          { question: 'At 0% light intensity, the photosynthesis rate is:', options: ['100%', '50%', '0%', 'Unchanged'], correctIndex: 2, explanation: 'Light energy drives the reaction.' },
          { question: 'Which gas do plants absorb for photosynthesis?', options: ['CO₂', 'O₂', 'Argon', 'Helium'], correctIndex: 0, explanation: 'Carbon dioxide is used to build glucose.' },
          { question: 'At very high temperature (48 °C), the rate:', options: ['Drops sharply', 'Doubles', 'Stays maximum', 'Never changes'], correctIndex: 0, explanation: 'Enzymes denature at extreme heat.' },
          { question: 'Which sugar is produced?', options: ['Glucose', 'Salt', 'Sulfuric acid', 'Urea'], correctIndex: 0, explanation: 'C₆H₁₂O₆ is glucose.' },
        ],
  };
}

// ------------------------------------------------------------
// 8. Supply & Demand Simulator (Economics)
// ------------------------------------------------------------
function buildSupplyDemandSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="esvg" viewBox="0 0 560 340" width="560" height="340" role="img" aria-label="Supply and Demand"></svg>
      <div class="note" id="eeq">Equilibrium: P = ₹50 · Q = 50 units</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'சமநிலை விலை' : 'Eq. Price'}</div><div class="rval">₹<span id="rP">50</span></div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'சமநிலை அளவு' : 'Eq. Qty'}</div><div class="rval" id="rQ">50</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl"><div class="crow"><label class="clabel" for="dIn">${ta ? 'தேவை மாற்றம் (Demand)' : 'Demand shift'}</label><span class="cval" id="cvD">0</span></div><input type="range" id="dIn" min="-30" max="30" step="5" value="0"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="sIn">${ta ? 'வழங்கல் மாற்றம் (Supply)' : 'Supply shift'}</label><span class="cval" id="cvS">0</span></div><input type="range" id="sIn" min="-30" max="30" step="5" value="0"></div>
      <div class="btn-row"><button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button></div>
    </div>
  </div>`;
  const js = `
  let dS=0, sS=0;
  const ta = ${ta ? 'true' : 'false'};
  const $=id=>document.getElementById(id);
  function draw(){
    const Q = Math.max(5, Math.min(95, (100 + dS + sS)/2));
    const P = Math.max(5, Math.min(95, Q - sS));
    $('cvD').textContent=dS; $('cvS').textContent=sS;
    $('rP').textContent=Math.round(P); $('rQ').textContent=Math.round(Q);
    $('eeq').textContent=(ta?'சமநிலை: ':'Equilibrium: ')+'P = ₹'+Math.round(P)+' · Q = '+Math.round(Q);
    const gx=68,gy=34,gw=452,gh=248;
    const tx=q=>gx+(q/100)*gw, ty=p=>gy+gh-(p/100)*gh;
    let h='<rect x="0" y="0" width="560" height="340" fill="#fbfcfd"/>';
    [0,50,100].forEach(v=>{
      h+='<line x1="'+gx+'" y1="'+ty(v)+'" x2="'+(gx+gw)+'" y2="'+ty(v)+'" stroke="#e2e8f0" stroke-width="1"/>';
      h+='<line x1="'+tx(v)+'" y1="'+gy+'" x2="'+tx(v)+'" y2="'+(gy+gh)+'" stroke="#e2e8f0" stroke-width="1"/>';
      h+='<text x="'+(gx-10)+'" y="'+(ty(v)+4)+'" text-anchor="end" font-family="monospace" font-size="11.5" fill="#64748b">'+v+'</text>';
      h+='<text x="'+tx(v)+'" y="'+(gy+gh+18)+'" text-anchor="middle" font-family="monospace" font-size="11.5" fill="#64748b">'+v+'</text>';
    });
    h+='<line x1="'+gx+'" y1="'+gy+'" x2="'+gx+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<line x1="'+gx+'" y1="'+(gy+gh)+'" x2="'+(gx+gw)+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<defs><clipPath id="ec"><rect x="'+gx+'" y="'+gy+'" width="'+gw+'" height="'+gh+'"/></clipPath></defs>';
    h+='<g clip-path="url(#ec)">';
    h+='<line x1="'+tx(0)+'" y1="'+ty(100+dS)+'" x2="'+tx(100)+'" y2="'+ty(dS)+'" stroke="#1d4ed8" stroke-width="3.5"/>';
    h+='<line x1="'+tx(0)+'" y1="'+ty(-sS)+'" x2="'+tx(100)+'" y2="'+ty(100-sS)+'" stroke="#b45309" stroke-width="3.5"/>';
    h+='</g>';
    h+='<line x1="'+gx+'" y1="'+ty(P)+'" x2="'+tx(Q)+'" y2="'+ty(P)+'" stroke="#047857" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h+='<line x1="'+tx(Q)+'" y1="'+ty(P)+'" x2="'+tx(Q)+'" y2="'+(gy+gh)+'" stroke="#047857" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h+='<circle cx="'+tx(Q)+'" cy="'+ty(P)+'" r="8" fill="#047857" stroke="#fff" stroke-width="2"/>';
    h+='<text x="'+tx(Q)+'" y="'+(ty(P)-12)+'" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#047857">E (₹'+Math.round(P)+', '+Math.round(Q)+')</text>';
    h+='<text x="'+(gx+gw/2)+'" y="'+(gy+gh+40)+'" text-anchor="middle" font-size="13" font-weight="700" fill="#334155">'+(ta?'அளவு (Quantity)':'Quantity (Q)')+'</text>';
    h+='<text x="20" y="'+(gy+gh/2)+'" text-anchor="middle" font-size="13" font-weight="700" fill="#334155" transform="rotate(-90 20 '+(gy+gh/2)+')">'+(ta?'விலை (₹)':'Price (₹)')+'</text>';
    h+='<rect x="'+(gx+gw-210)+'" y="8" width="14" height="4" fill="#1d4ed8"/><text x="'+(gx+gw-190)+'" y="14" font-size="12" font-weight="700" fill="#1d4ed8">'+(ta?'தேவை (D)':'Demand (D)')+'</text>';
    h+='<rect x="'+(gx+gw-105)+'" y="8" width="14" height="4" fill="#b45309"/><text x="'+(gx+gw-85)+'" y="14" font-size="12" font-weight="700" fill="#b45309">'+(ta?'வழங்கல் (S)':'Supply (S)')+'</text>';
    $('esvg').innerHTML=h;
  }
  $('dIn').oninput=e=>{dS=Number(e.target.value); draw();};
  $('sIn').oninput=e=>{sS=Number(e.target.value); draw();};
  $('resetBtn').onclick=()=>{dS=0;sS=0;$('dIn').value=0;$('sIn').value=0;draw();};
  draw();`;

  return {
    title: ta ? 'வழங்கலும் தேவையும்' : 'Supply & Demand Equilibrium',
    subject: ta ? 'பொருளியல்' : 'Economics',
    summary: ta ? 'தேவை மற்றும் வழங்கல் வளைவுகளை நகர்த்தி சமநிலை விலை மற்றும் அளவைக் காணுங்கள்.' : 'Shift demand and supply curves to observe equilibrium price and quantity.',
    formulas: ['Qd = Qs at equilibrium'],
    simplifications: ta ? ['நேர்கோட்டுத் தேவை மற்றும் வழங்கல் வளைவுகள் பயன்படுத்தப்பட்டுள்ளன.'] : ['Uses simple linear supply and demand curves.'],
    simulatorHtml: wrapSimDoc('Supply & Demand', '#b45309', '', body, js),
    questions: ta
      ? [
          { question: 'தேவை அதிகரிக்கும்போது சமநிலை விலை?', options: ['உயரும்', 'குறையும்', 'மாறாது', 'பூஜ்ஜியமாகும்'], correctIndex: 0, explanation: 'தேவை உயர்ந்தால் விலை உயரும்.' },
          { question: 'வழங்கல் அதிகரிக்கும்போது சமநிலை விலை?', options: ['உயரும்', 'குறையும்', 'மாறாது', 'இரட்டிப்பு'], correctIndex: 1, explanation: 'அதிக வழங்கல் விலையைக் குறைக்கும்.' },
          { question: 'சமநிலை புள்ளியில் எது சமமாக இருக்கும்?', options: ['Qd = Qs', 'Qd > Qs', 'Qd < Qs', 'P = 0'], correctIndex: 0, explanation: 'தேவை அளவும் வழங்கல் அளவும் சமம்.' },
          { question: 'விலை உயர்ந்தால் தேவை அளவு?', options: ['குறையும்', 'உயரும்', 'மாறாது', 'முடிவிலி'], correctIndex: 0, explanation: 'தேவை விதிப்படி எதிர்மாறானது.' },
          { question: 'நீலக் கோடு எதைக் குறிக்கிறது?', options: ['தேவை', 'வழங்கல்', 'வரி', 'இலாபம்'], correctIndex: 0, explanation: 'கீழ்நோக்கிச் சாயும் கோடு தேவை.' },
        ]
      : [
          { question: 'When demand shifts up (increases), equilibrium price:', options: ['Rises', 'Falls', 'Stays same', 'Becomes zero'], correctIndex: 0, explanation: 'Higher demand pushes prices upward.' },
          { question: 'When supply increases, equilibrium price:', options: ['Rises', 'Falls', 'Stays same', 'Doubles'], correctIndex: 1, explanation: 'Greater supply lowers the equilibrium price.' },
          { question: 'At equilibrium, which is true?', options: ['Qd = Qs', 'Qd > Qs', 'Qd < Qs', 'Price is 0'], correctIndex: 0, explanation: 'Quantity demanded equals quantity supplied.' },
          { question: 'By the law of demand, higher price means:', options: ['Lower quantity demanded', 'Higher quantity demanded', 'Zero supply', 'No change'], correctIndex: 0, explanation: 'Consumers buy less at higher prices.' },
          { question: 'The downward-sloping blue line represents:', options: ['Demand', 'Supply', 'Tax', 'Savings'], correctIndex: 0, explanation: 'Demand slopes downward.' },
        ],
  };
}

// ------------------------------------------------------------
// 9. History — Interactive Timeline & Cause–Effect Explorer
// ------------------------------------------------------------
function parseTimelineEvents(rawText, ta) {
  const lines = String(rawText || '').split(/\n+/);
  const found = [];
  for (const line of lines) {
    const m = line.match(/\b(\d{3,4}(?:\s?(?:BC|BCE|AD|CE))?)\s*[:\-–—.,]\s*(.+)/i);
    if (m && m[2].trim().length >= 4) {
      found.push({
        year: m[1].trim(),
        title: m[2].trim().slice(0, 68),
        cause: m[2].trim().slice(0, 120),
        impact: ta
          ? 'உங்கள் குறிப்புகளில் குறிப்பிடப்பட்ட முக்கியத் திருப்புமுனை.'
          : 'Key turning point noted in your uploaded history material.',
      });
    }
  }
  return found.slice(0, 7);
}

function buildHistoryTimelineSim(topicText, lang) {
  const ta = lang === 'Tamil';
  const parsed = parseTimelineEvents(topicText, ta);
  const defaultEvents = ta
    ? [
        { year: '1857', title: 'முதல் சுதந்திரப் போர்', cause: 'பிரிட்டிஷ் கிழக்கிந்திய கம்பெனியின் அடக்குமுறை மற்றும் கொள்கைகளுக்கு எதிரான அதிருப்தி.', impact: 'கம்பெனி ஆட்சி முடிந்து பிரிட்டிஷ் நேரடி ஆட்சி தொடங்கியது.' },
        { year: '1885', title: 'இந்திய தேசிய காங்கிரஸ்', cause: 'படித்த இந்தியர்கள் அரசியல் உரிமைகளுக்காக ஒன்றிணைந்தனர்.', impact: 'தேசிய அளவிலான சுதந்திர இயக்கத்திற்கு அடித்தளம்.' },
        { year: '1930', title: 'தண்டி யாத்திரை (உப்பு சத்தியாகிரகம்)', cause: 'உப்பு வரிக்கு எதிராக மகாத்மா காந்தியின் அஹிம்சை போராட்டம்.', impact: 'லட்சக்கணக்கான மக்கள் சட்டமறுப்பு இயக்கத்தில் பங்கேற்றனர்.' },
        { year: '1942', title: 'வெள்ளையனே வெளியேறு இயக்கம்', cause: 'உடனடி சுதந்திரக் கோரிக்கை மற்றும் கிரிப்ஸ் தூதுக்குழு தோல்வி.', impact: 'பிரிட்டிஷ் ஆட்சி இந்தியாவில் தொடர முடியாத நிலை உருவானது.' },
        { year: '1947', title: 'இந்திய சுதந்திரம்', cause: 'நீண்ட மக்கள் போராட்டங்கள் மற்றும் பேச்சுவார்த்தைகள்.', impact: 'ஆகஸ்ட் 15, 1947 அன்று இந்தியா சுதந்திர நாடாகியது.' },
        { year: '1950', title: 'இந்திய அரசியலமைப்பு நடைமுறை', cause: 'டாக்டர் பி.ஆர். அம்பேத்கர் தலைமையில் வரைவுக் குழு அரசியலமைப்பை உருவாக்கியது.', impact: 'ஜனவரி 26, 1950 அன்று இந்தியா குடியரசானது.' },
      ]
    : [
        { year: '1857', title: 'First War of Independence', cause: 'Widespread anger against East India Company policies and military rules.', impact: 'Company rule ended and the British Crown took direct control.' },
        { year: '1885', title: 'Indian National Congress Formed', cause: 'Educated leaders united to demand a voice in government.', impact: 'Created a nationwide platform for the freedom movement.' },
        { year: '1930', title: 'Dandi March (Salt Satyagraha)', cause: 'British tax on salt, a daily necessity for every citizen.', impact: 'Sparked mass peaceful civil disobedience across India.' },
        { year: '1942', title: 'Quit India Movement', cause: 'Failure of wartime talks and urgent demand for complete freedom.', impact: 'Made continued British rule politically unsustainable.' },
        { year: '1947', title: 'Independence of India', cause: 'Decades of mass struggle and negotiations.', impact: 'India became an independent nation on 15 August 1947.' },
        { year: '1950', title: 'Constitution Takes Effect', cause: 'Drafting Committee chaired by Dr. B.R. Ambedkar completed the Constitution.', impact: 'India became a sovereign democratic republic on 26 January 1950.' },
      ];

  const events = parsed.length >= 3 ? parsed : defaultEvents;
  const maxIdx = events.length - 1;
  const eventsJson = JSON.stringify(events).replace(/</g, '\\u003c');

  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="hsvg" viewBox="0 0 600 175" width="600" height="175" role="img" aria-label="History timeline"></svg>
      <div class="note" id="hYearLine">${escapeHtml(events[0].year)} — ${escapeHtml(events[0].title)}</div>
      <div style="margin-top:12px;background:#f8fafc;border:1px solid #d5dde5;border-radius:10px;padding:12px 14px">
        <div class="seg-row" style="margin-bottom:10px">
          <button class="seg-btn active" data-tab="event">${ta ? 'நிகழ்வு' : 'Event'}</button>
          <button class="seg-btn" data-tab="cause">${ta ? 'காரணம்' : 'Cause'}</button>
          <button class="seg-btn" data-tab="impact">${ta ? 'விளைவு' : 'Impact'}</button>
        </div>
        <div id="hCardTitle" style="font-size:17px;font-weight:700;color:#111827;margin-bottom:4px"></div>
        <div id="hCardBody" style="font-size:14.5px;color:#334155;line-height:1.5"></div>
      </div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'ஆண்டு' : 'Year'}</div><div class="rval" id="rYear">${escapeHtml(events[0].year)}</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'படி' : 'Milestone'}</div><div class="rval"><span id="rStep">1</span><span class="runit">/ ${events.length}</span></div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'காலக்கோட்டில் நகர்க' : 'Scrub timeline'}</span><span class="cval" id="cvStep">1 / ${events.length}</span></div>
        <input type="range" id="idxIn" min="0" max="${maxIdx}" step="1" value="0">
      </div>
      <div class="btn-row">
        <button class="btn" id="prevBtn" style="flex:1">← ${ta ? 'முந்தையது' : 'Previous'}</button>
        <button class="btn btn-accent" id="nextBtn" style="flex:1">${ta ? 'அடுத்தது' : 'Next'} →</button>
      </div>
      <div class="btn-row" style="margin-top:14px;flex-direction:column">
        <div style="font-size:13px;font-weight:700;color:#475569">${ta ? 'நிகழ்வுக்குத் தாவவும்' : 'Jump to event'}</div>
        <div id="jumpList" style="display:flex;flex-direction:column;gap:6px"></div>
      </div>
    </div>
  </div>`;

  const js = `
  const EV = ${eventsJson};
  const ta = ${ta ? 'true' : 'false'};
  let idx = 0, tab = 'event';
  const $=id=>document.getElementById(id);
  function draw(){
    const e = EV[idx];
    const svg = $('hsvg');
    let h = '<rect x="0" y="0" width="600" height="175" fill="#fbfcfd"/>';
    h += '<line x1="48" y1="88" x2="552" y2="88" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/>';
    const step = EV.length > 1 ? 504 / (EV.length - 1) : 0;
    const activeX = 48 + idx * step;
    h += '<line x1="48" y1="88" x2="'+activeX+'" y2="88" stroke="#b45309" stroke-width="5" stroke-linecap="round"/>';
    EV.forEach((ev, i)=>{
      const x = 48 + i * step;
      const isAct = i === idx;
      const col = isAct ? '#b45309' : (i < idx ? '#047857' : '#ffffff');
      const stroke = isAct ? '#78350f' : '#475569';
      h += '<g class="tnode" data-i="'+i+'" style="cursor:pointer">';
      h += '<circle cx="'+x+'" cy="88" r="'+(isAct?16:10)+'" fill="'+col+'" stroke="'+stroke+'" stroke-width="3"/>';
      h += '<text x="'+x+'" y="'+(i%2===0?52:134)+'" text-anchor="middle" font-family="monospace" font-size="'+(isAct?15:12)+'" font-weight="700" fill="'+(isAct?'#92400e':'#334155')+'">'+String(ev.year).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</text>';
      h += '</g>';
    });
    svg.innerHTML = h;
    svg.querySelectorAll('.tnode').forEach(g=>{ g.onclick = ()=>{ idx = Number(g.dataset.i); draw(); }; });
    $('idxIn').value = idx;
    $('cvStep').textContent = (idx+1)+' / '+EV.length;
    $('rYear').textContent = e.year;
    $('rStep').textContent = idx+1;
    $('hYearLine').textContent = e.year+' — '+e.title;
    $('hCardTitle').textContent = e.year+': '+e.title;
    $('hCardBody').textContent = tab==='cause' ? e.cause : tab==='impact' ? e.impact : (e.cause+' → '+e.impact);
    document.querySelectorAll('.seg-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
    $('prevBtn').disabled = idx===0;
    $('nextBtn').disabled = idx===EV.length-1;
  }
  const jlist = $('jumpList');
  EV.forEach((ev, i)=>{
    const b = document.createElement('button');
    b.className = 'btn'; b.style.textAlign='left'; b.style.minHeight='40px'; b.style.padding='6px 10px';
    b.textContent = ev.year + ' · ' + ev.title;
    b.onclick = ()=>{ idx=i; draw(); };
    jlist.appendChild(b);
  });
  $('idxIn').oninput=e=>{ idx=Number(e.target.value); draw(); };
  $('prevBtn').onclick=()=>{ if(idx>0){ idx--; draw(); } };
  $('nextBtn').onclick=()=>{ if(idx<EV.length-1){ idx++; draw(); } };
  document.querySelectorAll('.seg-btn').forEach(b=>b.onclick=()=>{ tab=b.dataset.tab; draw(); });
  draw();`;

  return {
    title: ta ? 'வரலாறு: ஊடாடும் காலக்கோடு' : 'History: Interactive Timeline',
    subject: ta ? 'சமூக அறிவியல் · வரலாறு' : 'Social Science · History',
    summary: ta
      ? 'காலக்கோட்டை நகர்த்தி முக்கிய வரலாற்று நிகழ்வுகளின் காரணம், நிகழ்வு மற்றும் விளைவுகளை ஆராயுங்கள்.'
      : 'Move through the timeline to compare the cause, event, and impact of each historical milestone.',
    formulas:
      parsed.length >= 3
        ? [ta ? `உங்கள் குறிப்புகளிலிருந்து ${parsed.length} நிகழ்வுகள் எடுக்கப்பட்டன` : `${parsed.length} events read from your notes`]
        : ['1857 → 1885 → 1930 → 1942 → 1947 → 1950'],
    simplifications: ta
      ? ['காலக்கோடு முக்கியத் திருப்புமுனைகளை மட்டுமே சுருக்கமாகக் காட்டுகிறது.']
      : ['Timeline highlights key turning points; type "Year: Event" lines in your notes to plot your own chapter.'],
    simulatorHtml: wrapSimDoc('History Timeline', '#b45309', '', body, js),
    questions: (() => {
      const qs = events.slice(0, 5).map((ev, i) => {
        const otherYears = events.filter((_, j) => j !== i).map((x) => x.year);
        while (otherYears.length < 3) otherYears.push(String(1900 + otherYears.length * 15));
        const opts = [ev.year, otherYears[0], otherYears[1], otherYears[2]];
        const correctIndex = i % 4;
        const rotated = opts.map((_, k) => opts[(k - correctIndex + 4) % 4]);
        return {
          question: ta ? `"${ev.title}" எந்த ஆண்டில் நடைபெற்றது?` : `In which year did "${ev.title}" happen?`,
          options: rotated,
          correctIndex,
          explanation: `${ev.year}: ${ev.title}.`,
        };
      });
      if (qs.length < 5 && events.length >= 2) {
        const first = events[0];
        const otherTitles = events.filter((_, j) => j !== 0).map((x) => x.title);
        while (otherTitles.length < 3) otherTitles.push(ta ? 'தொடர்பில்லாத நிகழ்வு' : 'Unrelated event');
        qs.push({
          question: ta ? 'இந்தக் காலக்கோட்டில் முதலில் வரும் நிகழ்வு எது?' : 'Which event comes first on this timeline?',
          options: [first.title, otherTitles[0], otherTitles[1], otherTitles[2]],
          correctIndex: 0,
          explanation: `${first.year}: ${first.title}.`,
        });
      }
      if (qs.length < 5 && events.length >= 2) {
        const last = events[events.length - 1];
        const otherTitles = events.filter((_, j) => j !== events.length - 1).map((x) => x.title);
        while (otherTitles.length < 3) otherTitles.push(ta ? 'தொடர்பில்லாத நிகழ்வு' : 'Unrelated event');
        qs.push({
          question: ta ? 'இந்தக் காலக்கோட்டில் கடைசியாக வரும் நிகழ்வு எது?' : 'Which event comes last on this timeline?',
          options: [otherTitles[0], last.title, otherTitles[1], otherTitles[2]],
          correctIndex: 1,
          explanation: `${last.year}: ${last.title}.`,
        });
      }
      return qs.slice(0, 5);
    })(),
  };
}

// ------------------------------------------------------------
// 10. Geography — Latitude, Longitude, Time Zones & Climate Simulator
// ------------------------------------------------------------
function buildGeographyGlobeSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="gsvg" viewBox="0 0 560 320" width="560" height="320" role="img" aria-label="Earth latitude and longitude simulator"></svg>
      <div class="note" id="geq">20.0°N, 82.5°E · UTC+5:30 · Tropical / Monsoon</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'காலநிலை மண்டலம்' : 'Climate zone'}</div><div class="rval" id="rZone" style="font-size:15px">Tropical</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'சூரிய நேரம் (GMT)' : 'Solar time'}</div><div class="rval" id="rTime" style="font-size:17px">UTC+5:30</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'பருவகாலம்' : 'Season'}</div><div class="rval" id="rSeas" style="font-size:15px">Summer</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'அட்சரேகை / தீர்க்கரேகை' : 'Position'}</div><div class="rval" id="rPos" style="font-size:14px">20°N, 82.5°E</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'அட்சரேகை (Latitude)' : 'Latitude'}</span><span class="cval" id="cvLat">20°N</span></div>
        <div class="srow"><button class="sbtn" id="latDec">−</button><input type="range" id="latIn" min="-90" max="90" step="5" value="20"><button class="sbtn" id="latInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'தீர்க்கரேகை (Longitude)' : 'Longitude'}</span><span class="cval" id="cvLon">82.5°E</span></div>
        <div class="srow"><button class="sbtn" id="lonDec">−</button><input type="range" id="lonIn" min="-180" max="180" step="7.5" value="82.5"><button class="sbtn" id="lonInc">+</button></div>
      </div>
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'மாதம் (பருவகாலம்)' : 'Month (season)'}</span><span class="cval" id="cvMon">June</span></div>
        <input type="range" id="monIn" min="1" max="12" step="1" value="6">
      </div>
      <div class="btn-row">
        <button class="btn btn-accent" id="pIndia" style="flex:1">${ta ? 'இந்தியா (IST)' : 'India (IST)'}</button>
        <button class="btn" id="pEq" style="flex:1">${ta ? 'நிலநடுக்கோடு' : 'Equator'}</button>
        <button class="btn" id="pLon" style="flex:1">${ta ? 'லண்டன்' : 'London'}</button>
        <button class="btn" id="pArc" style="flex:1">${ta ? 'ஆர்க்டிக்' : 'Arctic'}</button>
      </div>
    </div>
  </div>`;

  const js = `
  let lat=20, lon=82.5, mon=6;
  const ta=${ta?'true':'false'};
  const MONTHS = ta
    ? ['ஜனவரி','பிப்ரவரி','மார்ச்','ஏப்ரல்','மே','ஜூன்','ஜூலை','ஆகஸ்ட்','செப்டம்பர்','அக்டோபர்','நவம்பர்','டிசம்பர்']
    : ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const $=id=>document.getElementById(id);
  function fmtLat(v){ return v===0?'0°':Math.abs(v)+'°'+(v>0?'N':'S'); }
  function fmtLon(v){ return v===0?'0°':Math.abs(v)+'°'+(v>0?'E':'W'); }
  function fmtUtc(l){
    const mins = Math.round(l * 4);
    const sign = mins>=0?'+':'−';
    const a = Math.abs(mins);
    return 'UTC'+sign+Math.floor(a/60)+':'+String(a%60).padStart(2,'0');
  }
  function getZone(v){
    const a=Math.abs(v);
    if(a<=23.5) return ta?'வெப்ப மண்டலம் (Tropical)':'Torrid / Tropical';
    if(a<=66.5) return ta?'மிதவெப்ப மண்டலம்':'Temperate';
    return ta?'குளிர் மண்டலம் (Polar)':'Frigid / Polar';
  }
  function getSeason(v,m){
    if(Math.abs(v)<=10) return ta?'வெப்ப / பருவமழை':'Equatorial / Warm';
    const north = v>0;
    const summer = [5,6,7,8].includes(m);
    const winter = [11,12,1,2].includes(m);
    if(summer) return north ? (ta?'கோடைக்காலம்':'Summer') : (ta?'குளிர்காலம்':'Winter');
    if(winter) return north ? (ta?'குளிர்காலம்':'Winter') : (ta?'கோடைக்காலம்':'Summer');
    return north ? (m<5?(ta?'வசந்தம்':'Spring'):(ta?'இலையுதிர்':'Autumn')) : (m<5?(ta?'இலையுதிர்':'Autumn'):(ta?'வசந்தம்':'Spring'));
  }
  function draw(){
    const cx=280, cy=160, r=122;
    const px = cx + (lon/180)*r*0.92;
    const py = cy - (lat/90)*r*0.95;
    let h = '<rect x="0" y="0" width="560" height="320" fill="#fbfcfd"/>';
    // Globe clipped circle
    h += '<defs><clipPath id="gc"><circle cx="'+cx+'" cy="'+cy+'" r="'+r+'"/></clipPath></defs>';
    h += '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="#e0f2fe" stroke="#0f766e" stroke-width="3"/>';
    h += '<g clip-path="url(#gc)">';
    // Climate bands
    h += '<rect x="150" y="'+(cy-r)+'" width="260" height="36" fill="#bae6fd" opacity="0.75"/>';
    h += '<rect x="150" y="'+(cy+r-36)+'" width="260" height="36" fill="#bae6fd" opacity="0.75"/>';
    h += '<rect x="150" y="'+(cy-34)+'" width="260" height="68" fill="#fef3c7" opacity="0.8"/>';
    // Tropics & Equator
    h += '<line x1="'+(cx-r)+'" y1="'+cy+'" x2="'+(cx+r)+'" y2="'+cy+'" stroke="#b45309" stroke-width="2.5"/>';
    h += '<line x1="'+(cx-r)+'" y1="'+(cy-32)+'" x2="'+(cx+r)+'" y2="'+(cy-32)+'" stroke="#d97706" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h += '<line x1="'+(cx-r)+'" y1="'+(cy+32)+'" x2="'+(cx+r)+'" y2="'+(cy+32)+'" stroke="#d97706" stroke-width="1.5" stroke-dasharray="4 4"/>';
    // Prime Meridian
    h += '<line x1="'+cx+'" y1="'+(cy-r)+'" x2="'+cx+'" y2="'+(cy+r)+'" stroke="#0f766e" stroke-width="2" stroke-dasharray="4 4"/>';
    // Selected coordinate pin
    h += '<line x1="'+(cx-r)+'" y1="'+py+'" x2="'+(cx+r)+'" y2="'+py+'" stroke="#1d4ed8" stroke-width="1.8" opacity="0.7"/>';
    h += '<line x1="'+px+'" y1="'+(cy-r)+'" x2="'+px+'" y2="'+(cy+r)+'" stroke="#1d4ed8" stroke-width="1.8" opacity="0.7"/>';
    h += '<circle cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="9" fill="#b91c1c" stroke="#fff" stroke-width="2.5"/>';
    h += '</g>';
    h += '<text x="'+(cx+r+14)+'" y="'+(cy+5)+'" font-size="12" font-weight="700" fill="#b45309">'+(ta?'நிலநடுக்கோடு 0°':'Equator 0°')+'</text>';
    h += '<text x="'+(cx+r+14)+'" y="'+(cy-28)+'" font-size="11" font-weight="600" fill="#92400e">23.5°N</text>';
    h += '<text x="'+(cx+r+14)+'" y="'+(cy+36)+'" font-size="11" font-weight="600" fill="#92400e">23.5°S</text>';
    h += '<text x="'+cx+'" y="'+(cy-r-10)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#0f766e">90°N</text>';
    h += '<text x="'+cx+'" y="'+(cy+r+20)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#0f766e">90°S</text>';
    $('gsvg').innerHTML = h;
    const z=getZone(lat), u=fmtUtc(lon), s=getSeason(lat,mon);
    $('cvLat').textContent=fmtLat(lat); $('cvLon').textContent=fmtLon(lon); $('cvMon').textContent=MONTHS[mon-1];
    $('rZone').textContent=z; $('rTime').textContent=u; $('rSeas').textContent=s; $('rPos').textContent=fmtLat(lat)+', '+fmtLon(lon);
    $('geq').textContent=fmtLat(lat)+', '+fmtLon(lon)+' · '+u+' · '+z;
  }
  const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  $('latIn').oninput=e=>{lat=Number(e.target.value); draw();};
  $('lonIn').oninput=e=>{lon=Number(e.target.value); draw();};
  $('monIn').oninput=e=>{mon=Number(e.target.value); draw();};
  $('latDec').onclick=()=>{lat=cl(lat-5,-90,90); $('latIn').value=lat; draw();};
  $('latInc').onclick=()=>{lat=cl(lat+5,-90,90); $('latIn').value=lat; draw();};
  $('lonDec').onclick=()=>{lon=cl(lon-7.5,-180,180); $('lonIn').value=lon; draw();};
  $('lonInc').onclick=()=>{lon=cl(lon+7.5,-180,180); $('lonIn').value=lon; draw();};
  $('pIndia').onclick=()=>{lat=20;lon=82.5;$('latIn').value=lat;$('lonIn').value=lon;draw();};
  $('pEq').onclick=()=>{lat=0;lon=0;$('latIn').value=lat;$('lonIn').value=lon;draw();};
  $('pLon').onclick=()=>{lat=50;lon=0;$('latIn').value=lat;$('lonIn').value=lon;draw();};
  $('pArc').onclick=()=>{lat=70;lon=0;$('latIn').value=lat;$('lonIn').value=lon;draw();};
  draw();`;

  return {
    title: ta ? 'புவியியல்: அட்சரேகை, தீர்க்கரேகை & காலநிலை' : 'Geography: Latitude, Longitude & Time Zones',
    subject: ta ? 'சமூக அறிவியல் · புவியியல்' : 'Social Science · Geography',
    summary: ta
      ? 'அட்சரேகை, தீர்க்கரேகை மற்றும் மாதத்தை மாற்றி காலநிலை மண்டலம், இந்தியத் திட்ட நேரம் (UTC+5:30) மற்றும் பருவகாலம் எவ்வாறு மாறுகின்றன என்பதைப் பாருங்கள்.'
      : 'Move latitude, longitude, and month to explore climate zones, solar time offsets from GMT (including IST UTC+5:30), and seasons.',
    formulas: ['15° longitude = 1 hour', '1° longitude = 4 minutes'],
    simplifications: ta
      ? ['உள்ளூர் சூரிய நேரம் தீர்க்கரேகை அடிப்படையில் கணக்கிடப்படுகிறது (அரசியல் எல்லை மாற்றங்கள் இல்லை).']
      : ['Solar time is computed strictly from longitude (15° = 1 hour); real political time zone borders bend around countries.'],
    simulatorHtml: wrapSimDoc('Geography Globe', '#0f766e', '', body, js),
    questions: ta
      ? [
          { question: 'இந்தியத் திட்ட நேரத்திற்கான (IST) தீர்க்கரேகை எது?', options: ['0°', '66.5°E', '82.5°E', '180°'], correctIndex: 2, explanation: '82.5°E × 4 நிமிடம் = 330 நிமிடம் = UTC+5:30.' },
          { question: '15° தீர்க்கரேகை மாற்றம் எவ்வளவு நேர வேறுபாட்டைத் தரும்?', options: ['15 நிமிடம்', '30 நிமிடம்', '1 மணிநேரம்', '2 மணிநேரம்'], correctIndex: 2, explanation: '360° ÷ 24 மணி = 15° per hour.' },
          { question: '23.5°N முதல் 23.5°S வரை உள்ள மண்டலம்?', options: ['வெப்ப மண்டலம்', 'குளிர் மண்டலம்', 'மிதவெப்ப மண்டலம்', 'பாலைவனம்'], correctIndex: 0, explanation: 'சூரியக் கதிர்கள் நேரடியாக விழும் வெப்ப மண்டலம்.' },
          { question: 'ஜூன் மாதத்தில் வட அரைக்கோளத்தில் என்ன பருவம்?', options: ['குளிர்காலம்', 'கோடைக்காலம்', 'இலையுதிர்', 'பனிக்காலம்'], correctIndex: 1, explanation: 'வட அரைக்கோளம் சூரியனை நோக்கிச் சாய்ந்துள்ளது.' },
          { question: '0° தீர்க்கரேகை எவ்வாறு அழைக்கப்படுகிறது?', options: ['நிலநடுக்கோடு', 'கிரீன்விச் முதன்மைத் தீர்க்கரேகை', 'கடக ரேகை', 'மகர ரேகை'], correctIndex: 1, explanation: 'இதிலிருந்தே GMT/UTC நேரம் கணக்கிடப்படுகிறது.' },
        ]
      : [
          { question: 'Which longitude sets Indian Standard Time (UTC+5:30)?', options: ['0°', '66.5°E', '82.5°E', '180°'], correctIndex: 2, explanation: '82.5° × 4 minutes = 330 min = 5 hours 30 minutes.' },
          { question: 'Every 15° of longitude corresponds to a time difference of:', options: ['15 minutes', '30 minutes', '1 hour', '2 hours'], correctIndex: 2, explanation: 'Earth turns 360° in 24 hours → 15° per hour.' },
          { question: 'The climate zone between 23.5°N and 23.5°S is:', options: ['Torrid / Tropical', 'Frigid / Polar', 'Temperate', 'Tundra'], correctIndex: 0, explanation: 'This belt receives the most direct sunlight.' },
          { question: 'In June, the Northern Hemisphere experiences:', options: ['Winter', 'Summer', 'Autumn', 'Polar night'], correctIndex: 1, explanation: 'The Northern Hemisphere tilts toward the Sun in June.' },
          { question: 'What is the 0° longitude line called?', options: ['Equator', 'Prime Meridian', 'Tropic of Cancer', 'Arctic Circle'], correctIndex: 1, explanation: 'GMT/UTC time is measured east and west from the Prime Meridian.' },
        ],
  };
}

// ------------------------------------------------------------
// 11. Civics — Parliament Majority & Coalition Simulator
// ------------------------------------------------------------
function buildCivicsParliamentSim(lang) {
  const ta = lang === 'Tamil';
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="csvg" viewBox="0 0 560 270" width="560" height="270" role="img" aria-label="Parliament seat majority simulator"></svg>
      <div class="note" id="ceq">Majority mark: 272 seats</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'மொத்த இடங்கள்' : 'Total seats'}</div><div class="rval" id="rTot">543</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'பெரும்பான்மை' : 'Majority needed'}</div><div class="rval" id="rMaj">272</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'முன்னணி கட்சி' : 'Leading party'}</div><div class="rval" id="rLead" style="font-size:15px">Party A</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'ஆட்சி நிலை' : 'Result'}</div><div class="rval" id="rRes" style="font-size:14px">Majority</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl">
        <div class="crow"><span class="clabel">${ta ? 'அவை அளவு' : 'House size'}</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
          <button class="seg-btn active" id="h543">${ta ? 'மக்களவை (543)' : 'Lok Sabha (543)'}</button>
          <button class="seg-btn" id="h100">${ta ? 'எளிய மாதிரி (100)' : 'Simple (100)'}</button>
        </div>
      </div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="aIn">${ta ? 'கட்சி A (நீலம்)' : 'Party A (blue)'}</label><span class="cval" id="cvA">280</span></div><input type="range" id="aIn" min="0" max="543" step="1" value="280"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="bIn">${ta ? 'கட்சி B (பச்சை)' : 'Party B (green)'}</label><span class="cval" id="cvB">160</span></div><input type="range" id="bIn" min="0" max="543" step="1" value="160"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="cIn">${ta ? 'கட்சி C (மஞ்சள்)' : 'Party C (amber)'}</label><span class="cval" id="cvC">103</span></div><input type="range" id="cIn" min="0" max="543" step="1" value="103"></div>
      <div style="font-size:12px;color:#475569;margin-bottom:8px">${ta ? 'குறிப்பு: கட்சி C மாற்றும்போது மொத்த இடங்களை நிலையாக வைத்திருக்க கட்சி B சரிசெய்யப்படும்.' : 'Note: Adjusting Party C balances Party B so total seats stay fixed.'}</div>
      <div class="btn-row">
        <button class="btn" id="pCoal" style="flex:1">${ta ? 'கூட்டணி நிலை' : 'Try Coalition'}</button>
        <button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button>
      </div>
    </div>
  </div>`;

  const js = `
  let total=543, a=280, b=160;
  const ta=${ta?'true':'false'};
  const $=id=>document.getElementById(id);
  function draw(){
    const maj = Math.floor(total/2) + 1;
    a = Math.min(a, total);
    b = Math.min(b, total - a);
    const c = Math.max(0, total - a - b);
    $('aIn').max=total; $('bIn').max=total; $('cIn').max=total;
    $('aIn').value=a; $('bIn').value=b; $('cIn').value=c;
    $('cvA').textContent=a; $('cvB').textContent=b; $('cvC').textContent=c;
    $('rTot').textContent=total; $('rMaj').textContent=maj;
    const arr=[[ta?'கட்சி A':'Party A',a,'#1d4ed8'],[ta?'கட்சி B':'Party B',b,'#047857'],[ta?'கட்சி C':'Party C',c,'#d97706']];
    arr.sort((x,y)=>y[1]-x[1]);
    const hasMaj = arr[0][1] >= maj;
    const res = hasMaj ? (ta?'தனிப் பெரும்பான்மை':'Single-party majority') : (ta?'கூட்டணி ஆட்சி தேவை':'Coalition required');
    $('rLead').textContent=arr[0][0]+' ('+arr[0][1]+')';
    $('rRes').textContent=res;
    $('ceq').textContent=(ta?'பெரும்பான்மை = ':'Majority = ')+maj+' / '+total+' · '+res;
    const bx=40, by=110, bw=480, bh=54;
    const wa=(a/total)*bw, wb=(b/total)*bw, wc=(c/total)*bw;
    const mx=bx+(maj/total)*bw;
    let h='<rect x="0" y="0" width="560" height="270" fill="#fbfcfd"/>';
    h+='<rect x="'+bx+'" y="'+by+'" width="'+wa.toFixed(1)+'" height="'+bh+'" fill="#1d4ed8"/>';
    h+='<rect x="'+(bx+wa).toFixed(1)+'" y="'+by+'" width="'+wb.toFixed(1)+'" height="'+bh+'" fill="#047857"/>';
    h+='<rect x="'+(bx+wa+wb).toFixed(1)+'" y="'+by+'" width="'+wc.toFixed(1)+'" height="'+bh+'" fill="#d97706"/>';
    h+='<rect x="'+bx+'" y="'+by+'" width="'+bw+'" height="'+bh+'" fill="none" stroke="#1e293b" stroke-width="2.5"/>';
    h+='<line x1="'+mx.toFixed(1)+'" y1="'+(by-28)+'" x2="'+mx.toFixed(1)+'" y2="'+(by+bh+24)+'" stroke="#b91c1c" stroke-width="3" stroke-dasharray="6 4"/>';
    h+='<text x="'+mx.toFixed(1)+'" y="'+(by-36)+'" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#b91c1c">'+(ta?'பெரும்பான்மை ':'Majority ')+maj+'</text>';
    h+='<text x="'+bx+'" y="'+(by+bh+48)+'" font-size="14" font-weight="700" fill="#1d4ed8">A: '+a+'</text>';
    h+='<text x="'+(bx+140)+'" y="'+(by+bh+48)+'" font-size="14" font-weight="700" fill="#047857">B: '+b+'</text>';
    h+='<text x="'+(bx+280)+'" y="'+(by+bh+48)+'" font-size="14" font-weight="700" fill="#b45309">C: '+c+'</text>';
    h+='<text x="280" y="34" text-anchor="middle" font-size="15" font-weight="700" fill="#111827">'+res+'</text>';
    $('csvg').innerHTML=h;
  }
  $('aIn').oninput=e=>{a=Number(e.target.value); draw();};
  $('bIn').oninput=e=>{b=Number(e.target.value); draw();};
  $('cIn').oninput=e=>{const c=Number(e.target.value); b=Math.max(0, total-a-c); draw();};
  $('h543').onclick=()=>{total=543; a=280; b=160; $('h543').classList.add('active'); $('h100').classList.remove('active'); draw();};
  $('h100').onclick=()=>{total=100; a=54; b=28; $('h100').classList.add('active'); $('h543').classList.remove('active'); draw();};
  $('pCoal').onclick=()=>{a=Math.round(total*0.41); b=Math.round(total*0.33); draw();};
  $('resetBtn').onclick=()=>{total=543; a=280; b=160; $('h543').classList.add('active'); $('h100').classList.remove('active'); draw();};
  draw();`;

  return {
    title: ta ? 'குடிமையியல்: பாராளுமன்றப் பெரும்பான்மை & கூட்டணி' : 'Civics: Parliament Majority & Coalitions',
    subject: ta ? 'சமூக அறிவியல் · குடிமையியல்' : 'Social Science · Civics',
    summary: ta
      ? 'கட்சிகளின் இடங்களை மாற்றி தனிப் பெரும்பான்மை (272 / 543) அல்லது கூட்டணி ஆட்சி எப்போது உருவாகிறது என்பதைப் பாருங்கள்.'
      : 'Adjust seat counts across parties to see when a party wins a clear majority (272 of 543 seats) or needs a coalition.',
    formulas: ['Majority = floor(Total / 2) + 1'],
    simplifications: ta ? ['சுயேச்சைகள் மற்றும் காலியான இடங்கள் இன்றி 3 கட்சிகளின் எளிய மாதிரி.'] : ['Simplified 3-party house model without vacant seats or independents.'],
    simulatorHtml: wrapSimDoc('Civics Majority Simulator', '#1d4ed8', '', body, js),
    questions: ta
      ? [
          { question: '543 உறுப்பினர்கள் கொண்ட மக்களவையில் பெரும்பான்மை பெற எத்தனை இடங்கள் தேவை?', options: ['200', '271', '272', '300'], correctIndex: 2, explanation: '543 / 2 = 271.5 → 272 இடங்கள் தேவை.' },
          { question: 'எந்த ஒரு கட்சிக்கும் பெரும்பான்மை கிடைக்காவிட்டால்?', options: ['கூட்டணி ஆட்சி', 'தேர்தல் ரத்து', 'நீதிமன்ற ஆட்சி', 'வெளிநாட்டு ஆட்சி'], correctIndex: 0, explanation: 'பல கட்சிகள் சேர்ந்து கூட்டணி அமைக்கும்.' },
          { question: '100 இடங்கள் கொண்ட அவையில் பெரும்பான்மை?', options: ['50', '51', '60', '75'], correctIndex: 1, explanation: 'பாதியை விட ஒன்று அதிகம் = 51.' },
          { question: 'சட்டங்களை இயற்றும் பிரிவு எது?', options: ['சட்டமன்றம் (Legislature)', 'காவல்துறை', 'வங்கி', 'தபால் துறை'], correctIndex: 0, explanation: 'பாராளுமன்றம்/சட்டமன்றம் சட்டம் இயற்றும்.' },
          { question: 'ஜனநாயகத்தில் அரசைத் தேர்ந்தெடுப்பவர்கள்?', options: ['மக்கள் (வாக்காளர்கள்)', 'அரசர்', 'இராணுவம்', 'நிறுவனங்கள்'], correctIndex: 0, explanation: 'மக்களே வாக்களித்துப் பிரதிநிதிகளைத் தேர்ந்தெடுப்பார்கள்.' },
        ]
      : [
          { question: 'How many seats are needed for a majority in the 543-seat Lok Sabha?', options: ['200', '271', '272', '300'], correctIndex: 2, explanation: 'More than half of 543 is 272 seats.' },
          { question: 'When no single party reaches the majority mark, governments form via:', options: ['A coalition', 'No legislature', 'Courts only', 'Single ruler'], correctIndex: 0, explanation: 'Parties combine seats to cross the majority threshold.' },
          { question: 'In a 100-seat house, what is the simple majority mark?', options: ['50', '51', '60', '75'], correctIndex: 1, explanation: 'floor(100 / 2) + 1 = 51 seats.' },
          { question: 'Which branch of government makes the laws?', options: ['Legislature', 'Judiciary', 'Press', 'Banks'], correctIndex: 0, explanation: 'Parliament (Legislature) debates and passes laws.' },
          { question: 'In a democracy, who chooses elected representatives?', options: ['Citizens (voters)', 'Monarchs', 'Companies', 'Foreign states'], correctIndex: 0, explanation: 'Free and fair elections let voters choose representatives.' },
        ],
  };
}

// ------------------------------------------------------------
// 12. Smart Concept Map & Recall Explorer (for any other text/Social Science notes)
// ------------------------------------------------------------
function buildConceptMapSim(topicText, gradeLevel, lang) {
  const ta = lang === 'Tamil';
  const clean = String(topicText || '').trim();
  const rawParts = clean
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
  const titleLine = rawParts[0]?.slice(0, 72) || (ta ? 'கருத்து வரைபடம்' : 'Concept Explorer');
  const cards = (rawParts.length >= 2 ? rawParts : [
    titleLine,
    ta ? 'முக்கியக் காரணங்களை எழுதிப் பாருங்கள்.' : 'Identify the main causes or reasons behind this topic.',
    ta ? 'இதன் தாக்கமும் விளைவுகளும் என்ன?' : 'Describe the key impacts or effects on people and society.',
    ta ? 'இதை இன்றைய உலகத்துடன் ஒப்பிட்டுப் பாருங்கள்.' : 'Connect this concept to a real-world example today.',
  ]).slice(0, 6);

  const cardsJson = JSON.stringify(cards).replace(/</g, '\\u003c');
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="msvg" viewBox="0 0 560 250" width="560" height="250" role="img" aria-label="Interactive concept map"></svg>
      <div style="margin-top:12px;background:#f8fafc;border:1px solid #d5dde5;border-radius:10px;padding:12px 14px">
        <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:4px" id="mStepLbl">${ta ? 'படி 1' : 'Point 1'}</div>
        <div id="mCardText" style="font-size:16px;font-weight:600;color:#111827;line-height:1.5"></div>
      </div>
    </div>
    <div class="panel">
      <div class="btn-row" style="margin-top:0">
        <button class="btn" id="prevBtn" style="flex:1">← ${ta ? 'முந்தையது' : 'Previous'}</button>
        <button class="btn btn-accent" id="nextBtn" style="flex:1">${ta ? 'அடுத்தது' : 'Next'} →</button>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <button class="btn" id="hideBtn" style="width:100%">${ta ? 'பயிற்சி: உரையை மறை / காட்டு' : 'Study Mode: Hide / Show text'}</button>
      </div>
      <div style="margin-top:12px;font-size:12.5px;color:#475569;line-height:1.45">
        ${ta
          ? 'சிறந்த ஊடாடும் மாதிரிகளுக்கு: வரலாறு (1857, 1947), புவியியல் (அட்சரேகை, தீர்க்கரேகை), குடிமையியல் (பாராளுமன்றம், தேர்தல்), பொருளியல் (வழங்கல், தேவை) என்று தட்டச்சு செய்யுங்கள்.'
          : 'For full interactive models in Social Science, mention History (timeline/1857/1947), Geography (latitude/longitude/climate), Civics (parliament/election/majority), or Economics (supply/demand).'}
      </div>
    </div>
  </div>`;

  const js = `
  const C = ${cardsJson};
  const ta = ${ta ? 'true' : 'false'};
  let idx = 0, hidden = false;
  const $=id=>document.getElementById(id);
  function draw(){
    let h = '<rect x="0" y="0" width="560" height="250" fill="#fbfcfd"/>';
    const cx=280, cy=125;
    C.forEach((_, i)=>{
      const a = (2*Math.PI*i)/C.length - Math.PI/2;
      const nx = cx + Math.cos(a)*175;
      const ny = cy + Math.sin(a)*82;
      h += '<line x1="'+cx+'" y1="'+cy+'" x2="'+nx.toFixed(1)+'" y2="'+ny.toFixed(1)+'" stroke="'+(i===idx?'#1d4ed8':'#cbd5e1')+'" stroke-width="'+(i===idx?4:2)+'"/>';
      h += '<g class="mnode" data-i="'+i+'" style="cursor:pointer">';
      h += '<circle cx="'+nx.toFixed(1)+'" cy="'+ny.toFixed(1)+'" r="'+(i===idx?24:18)+'" fill="'+(i===idx?'#1d4ed8':'#ffffff')+'" stroke="#1d4ed8" stroke-width="2.5"/>';
      h += '<text x="'+nx.toFixed(1)+'" y="'+(ny+5).toFixed(1)+'" text-anchor="middle" font-family="monospace" font-size="14" font-weight="700" fill="'+(i===idx?'#fff':'#1d4ed8')+'">'+(i+1)+'</text>';
      h += '</g>';
    });
    h += '<circle cx="'+cx+'" cy="'+cy+'" r="40" fill="#0f766e"/>';
    h += '<text x="'+cx+'" y="'+(cy+5)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">'+(ta?'தலைப்பு':'Topic')+'</text>';
    $('msvg').innerHTML=h;
    $('msvg').querySelectorAll('.mnode').forEach(g=>{ g.onclick=()=>{ idx=Number(g.dataset.i); hidden=false; draw(); }; });
    $('mStepLbl').textContent = (ta?'கருத்து ':'Point ')+(idx+1)+' / '+C.length;
    $('mCardText').textContent = hidden ? (ta?'(நினைவுபடுத்திப் பார்த்து மீண்டும் தட்டவும்)':'(Recall this point from memory, then tap Show text)') : C[idx];
    $('prevBtn').disabled = idx===0;
    $('nextBtn').disabled = idx===C.length-1;
  }
  $('prevBtn').onclick=()=>{ if(idx>0){ idx--; hidden=false; draw(); } };
  $('nextBtn').onclick=()=>{ if(idx<C.length-1){ idx++; hidden=false; draw(); } };
  $('hideBtn').onclick=()=>{ hidden=!hidden; draw(); };
  draw();`;

  return {
    title: titleLine,
    subject: ta ? 'சமூக அறிவியல் / பொதுப் பாடம்' : 'Social Science / Topic Notes',
    summary: ta
      ? 'உங்கள் குறிப்புகளிலிருந்து உருவாக்கப்பட்ட ஊடாடும் கருத்து வரைபடம். ஒவ்வொரு எண்ணையும் தட்டிப் படியுங்கள் அல்லது மறைத்து நினைவுபடுத்திப் பாருங்கள்.'
      : 'Interactive concept map built directly from your notes. Tap each numbered node to step through key points or hide text for recall practice.',
    formulas: [],
    simplifications: ta
      ? ['ஆஃப்லைன் உரைக் குறிப்பு அடிப்படையிலான கருத்து வரைபடம்.']
      : ['Offline concept map generated directly from the text you entered.'],
    simulatorHtml: wrapSimDoc(titleLine, '#0f766e', '', body, js),
    questions: [
      { question: ta ? 'இந்தத் தலைப்பின் முதல் முக்கியப் புள்ளி எது?' : 'Which is the first key point of this topic?', options: [cards[0].slice(0, 60), ta ? 'தொடர்பில்லாத தகவல்' : 'Unrelated random note', ta ? 'கணிதக் கூட்டுத்தொகை' : 'Blank value', ta ? 'எதுவுமில்லை' : 'None of the above'], correctIndex: 0, explanation: cards[0] },
      { question: ta ? 'வரைபடத்தின் நடுவிலுள்ள வட்டம் எதைக் குறிக்கிறது?' : 'What does the centre node represent?', options: [ta ? 'முக்கியத் தலைப்பு' : 'Main topic', ta ? 'வகுப்பு எண்' : 'Page number', ta ? 'வெற்றுப் பகுதி' : 'Empty slot', ta ? 'வரி' : 'Tax'], correctIndex: 0, explanation: ta ? 'எல்லாக் கருத்துகளும் முக்கியத் தலைப்புடன் இணைக்கப்பட்டுள்ளன.' : 'All points connect back to the main topic.' },
      { question: ta ? 'மறை/காட்டு (Study Mode) எதற்காக உதவுகிறது?' : 'What is Study Mode (Hide/Show text) best for?', options: [ta ? 'நினைவுத்திறன் பயிற்சிக்கு' : 'Active recall practice', ta ? 'கோப்பை நீக்க' : 'Deleting notes', ta ? 'ஒலி மாற்ற' : 'Audio mute', ta ? 'வண்ணம் மாற்ற' : 'Theme change'], correctIndex: 0, explanation: ta ? 'சுயமாக நினைத்துப் பார்த்துப் படிப்பது நன்றாகப் புரிய உதவும்.' : 'Testing yourself from memory strengthens learning.' },
      { question: ta ? 'இந்தச் சோதனையில் எத்தனை முக்கியப் புள்ளிகள் உள்ளன?' : 'How many numbered points appear in this map?', options: [String(Math.max(1, cards.length - 1)), String(cards.length), String(cards.length + 2), '10'], correctIndex: 1, explanation: `${cards.length}.` },
      { question: ta ? 'ஆஃப்லைன் முறையில் சமூக அறிவியல் மாதிரிகளைப் பெற எந்தச் சொற்களைப் பயன்படுத்தலாம்?' : 'Which keywords launch dedicated Social Science simulators?', options: [ta ? 'வரலாறு, புவியியல், குடிமையியல், பொருளியல்' : 'History, Geography, Civics, Economics', ta ? 'மட்டும் HTML' : 'Only HTML', ta ? 'வீடியோ' : 'Video', ta ? 'விளையாட்டு' : 'Game'], correctIndex: 0, explanation: ta ? 'இந்த நான்கு பிரிவுகளுக்கும் தனித்தனி ஊடாடும் மாதிரிகள் உள்ளன.' : 'All four Social Science branches have dedicated interactive simulators.' },
    ],
  };
}

// ------------------------------------------------------------
// 13. Generic Math Ratio Graph (ONLY for math/equation inputs)
// ------------------------------------------------------------
function buildMathRatioSim(topicText, gradeLevel, lang) {
  const ta = lang === 'Tamil';
  const clean = String(topicText || '').trim();
  const titleLine = clean.split(/[\n.!?]/)[0].trim().slice(0, 70) || (ta ? 'கணித வரைபடம்' : 'Math Graph');
  const nums = extractNumbers(clean);
  const initX = nums[0] ? Math.min(50, Math.max(1, nums[0])) : 10;
  const initK = nums[1] ? Math.min(10, Math.max(1, nums[1])) : 2;
  const body = `
  <div class="sim-grid">
    <div class="panel stage">
      <svg id="gsvg" viewBox="0 0 560 280" width="560" height="280"></svg>
      <div class="note" id="geq">y = k × x</div>
      <div class="readings">
        <div class="rbox"><div class="rlabel">${ta ? 'உள்ளீடு (x)' : 'Input (x)'}</div><div class="rval" id="rX">${initX}</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'மாறிலி (k)' : 'Factor (k)'}</div><div class="rval" id="rK">${initK}</div></div>
        <div class="rbox"><div class="rlabel">${ta ? 'வெளியீடு (y)' : 'Output (y)'}</div><div class="rval" id="rY">${(initX * initK).toFixed(1)}</div></div>
      </div>
    </div>
    <div class="panel">
      <div class="ctrl"><div class="crow"><label class="clabel" for="xIn">${ta ? 'உள்ளீடு (x)' : 'Input value (x)'}</label><span class="cval" id="cvX">${initX}</span></div><input type="range" id="xIn" min="0" max="50" step="1" value="${initX}"></div>
      <div class="ctrl"><div class="crow"><label class="clabel" for="kIn">${ta ? 'பெருக்கல் காரணி (k)' : 'Multiplier (k)'}</label><span class="cval" id="cvK">${initK}</span></div><input type="range" id="kIn" min="0.5" max="10" step="0.5" value="${initK}"></div>
      <div class="btn-row"><button class="btn" id="resetBtn">${ta ? 'மீட்டமை' : 'Reset'}</button></div>
    </div>
  </div>`;
  const js = `
  let x=${initX}, k=${initK};
  const $=id=>document.getElementById(id);
  function draw(){
    const y=x*k;
    $('cvX').textContent=x; $('cvK').textContent=k;
    $('rX').textContent=x; $('rK').textContent=k; $('rY').textContent=y.toFixed(1);
    $('geq').textContent='y = '+k+' × '+x+' = '+y.toFixed(1);
    const gx=66,gy=28,gw=460,gh=206;
    const maxY=Math.max(50, Math.ceil((50*k)/50)*50);
    const tx=v=>gx+(v/50)*gw, ty=v=>gy+gh-Math.min(1,v/maxY)*gh;
    let h='<rect x="0" y="0" width="560" height="280" fill="#fbfcfd"/>';
    [0,0.5,1].forEach(f=>{
      const yv=Math.round(maxY*f), xv=Math.round(50*f);
      h+='<line x1="'+gx+'" y1="'+ty(yv)+'" x2="'+(gx+gw)+'" y2="'+ty(yv)+'" stroke="#e2e8f0" stroke-width="1"/>';
      h+='<text x="'+(gx-10)+'" y="'+(ty(yv)+4)+'" text-anchor="end" font-family="monospace" font-size="11.5" fill="#64748b">'+yv+'</text>';
      h+='<text x="'+tx(xv)+'" y="'+(gy+gh+17)+'" text-anchor="middle" font-family="monospace" font-size="11.5" fill="#64748b">'+xv+'</text>';
    });
    h+='<line x1="'+gx+'" y1="'+gy+'" x2="'+gx+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<line x1="'+gx+'" y1="'+(gy+gh)+'" x2="'+(gx+gw)+'" y2="'+(gy+gh)+'" stroke="#475569" stroke-width="2"/>';
    h+='<line x1="'+tx(0)+'" y1="'+ty(0)+'" x2="'+tx(50)+'" y2="'+ty(50*k)+'" stroke="#1d4ed8" stroke-width="3.5"/>';
    h+='<line x1="'+gx+'" y1="'+ty(y)+'" x2="'+tx(x)+'" y2="'+ty(y)+'" stroke="#047857" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h+='<line x1="'+tx(x)+'" y1="'+ty(y)+'" x2="'+tx(x)+'" y2="'+(gy+gh)+'" stroke="#047857" stroke-width="1.5" stroke-dasharray="4 4"/>';
    h+='<circle cx="'+tx(x)+'" cy="'+ty(y)+'" r="8" fill="#047857" stroke="#fff" stroke-width="2"/>';
    h+='<text x="'+(gx+10)+'" y="'+(gy+16)+'" font-family="monospace" font-size="12.5" font-weight="700" fill="#1d4ed8">y = '+k+'x</text>';
    h+='<text x="'+(gx+gw/2)+'" y="'+(gy+gh+38)+'" text-anchor="middle" font-size="13" font-weight="700" fill="#334155">x</text>';
    h+='<text x="20" y="'+(gy+gh/2)+'" text-anchor="middle" font-size="13" font-weight="700" fill="#334155">y</text>';
    $('gsvg').innerHTML=h;
  }
  $('xIn').oninput=e=>{x=Number(e.target.value); draw();};
  $('kIn').oninput=e=>{k=Number(e.target.value); draw();};
  $('resetBtn').onclick=()=>{x=${initX};k=${initK};$('xIn').value=x;$('kIn').value=k;draw();};
  draw();`;

  return {
    title: titleLine,
    subject: ta ? 'கணிதம்' : 'Mathematics',
    summary: ta ? 'நேர் விகித சமன்பாடு (y = k × x) வரைபடம்.' : 'Direct proportion graph explorer (y = k × x).',
    formulas: ['y = k × x'],
    simplifications: ta ? ['நேரியல் மாதிரி.'] : ['Linear proportional model.'],
    simulatorHtml: wrapSimDoc(titleLine, '#1d4ed8', '', body, js),
    questions: [
      { question: ta ? 'y = k × x இல் x இரட்டிப்பானால் y?' : 'In y = k × x, if x doubles, y:', options: ta ? ['இரட்டிப்பாகும்', 'பாதியாகும்', 'மாறாது', '0 ஆகும்'] : ['Doubles', 'Halves', 'Same', '0'], correctIndex: 0, explanation: 'Direct proportion.' },
      { question: ta ? 'x = 0 என்றால் y?' : 'When x = 0, y is:', options: ['0', 'k', '1', '2'], correctIndex: 0, explanation: 'k × 0 = 0.' },
      { question: ta ? 'k அதிகரித்தால் சாய்வு?' : 'As k increases, the slope:', options: ta ? ['செங்குத்தாகும்', 'தட்டையாகும்', 'மாறாது', '0'] : ['Steeper', 'Flatter', 'Same', '0'], correctIndex: 0, explanation: 'k is the slope.' },
      { question: 'k = 3, x = 10 → y = ?', options: ['13', '30', '3.3', '7'], correctIndex: 1, explanation: '3 × 10 = 30.' },
      { question: 'k = 2, x = 5 → y = ?', options: ['7', '10', '2.5', '3'], correctIndex: 1, explanation: '2 × 5 = 10.' },
    ],
  };
}

export function generateLocalSimulator({ topicText = '', gradeLevel = 'Class 9–10', outputLanguage = 'English', refineInstruction = '' }) {
  const combined = `${topicText} ${refineInstruction}`.toLowerCase();
  let sim;

  if (/circuit|ohm|voltage|resistor|bulb|மின்சுற்று|ஓம்|மின்னழுத்தம்|மின்தடை|விளக்கு/.test(combined)) {
    sim = buildCircuitSim(outputLanguage);
  } else if (/pulley|rope|effort|\bload\b|கப்பி|கயிறு|முயற்சி|சுமை/.test(combined)) {
    sim = buildPulleySim(outputLanguage);
  } else if (/pendulum|swing|\bperiod\b|ஊசல்|அலைவுநேரம்/.test(combined)) {
    sim = buildPendulumSim(outputLanguage);
  } else if (/atom|proton|neutron|electron|\belement\b|அணு|புரோட்டான்|நியூட்ரான்|எலக்ட்ரான்/.test(combined)) {
    sim = buildAtomSim(outputLanguage);
  } else if (/titrat|\bhcl\b|\bnaoh\b|\bph\b|\bacid\b|\bbase\b|phenol|தரம்|அமில|கார|பினாப்தலீன்/.test(combined)) {
    sim = buildTitrationSim(outputLanguage);
  } else if (/state.*matter|\bice\b|liquid|steam|\bboil|\bmelt|பொருளின் நிலை|பனி|நீராவி|கொதி/.test(combined)) {
    sim = buildStatesSim(outputLanguage);
  } else if (/photo.*synth|photosynth|chlorophyll|ஒளிச்சேர்க்கை/.test(combined)) {
    sim = buildPhotosynthesisSim(outputLanguage);
  } else if (/supply|demand|econom|\bprice\b|market|வழங்கல்|தேவையும்|பொருளியல்|விலை|சந்தை/.test(combined)) {
    sim = buildSupplyDemandSim(outputLanguage);
  } else if (/geography|latitude|longitude|equator|climate|monsoon|time zone|meridian|season|hemisphere|tropic|polar|புவியியல்|அட்சரேகை|தீர்க்கரேகை|நிலநடுக்கோடு|காலநிலை|பருவமழை|நேர மண்டலம்|அரைக்கோளம்|துருவ|கடக|மகர/.test(combined)) {
    sim = buildGeographyGlobeSim(outputLanguage);
  } else if (/civics|democracy|parliament|constitution|election|vote|coalition|majority|lok sabha|rajya sabha|legislature|judiciary|executive|government|\bbill\b|குடிமையியல்|ஜனநாயகம்|பாராளுமன்றம்|அரசியலமைப்பு|தேர்தல்|வாக்கு|கூட்டணி|பெரும்பான்மை|மக்களவை|சட்டமன்றம்/.test(combined)) {
    sim = buildCivicsParliamentSim(outputLanguage);
  } else if (
    /history|timeline|independence|freedom movement|gandhi|revolution|empire|mughal|chola|maurya|ashoka|gupta|british|\bwar\b|\b1857\b|\b1930\b|\b1947\b|\b1950\b|வரலாறு|காலக்கோடு|சுதந்திர|காந்தி|புரட்சி|பேரரசு|மௌரிய|சோழ|முகலாய|போர்/.test(combined) ||
    parseTimelineEvents(topicText, false).length >= 3
  ) {
    sim = buildHistoryTimelineSim(topicText || refineInstruction, outputLanguage);
  } else if (/\bequation\b|\bslope\b|\balgebra\b|\bratio\b|\by\s*=\s*|சமன்பாடு|விகிதம்|சாய்வு/.test(combined)) {
    sim = buildMathRatioSim(topicText || refineInstruction, gradeLevel, outputLanguage);
  } else {
    sim = buildConceptMapSim(topicText || refineInstruction, gradeLevel, outputLanguage);
  }

  return {
    ...sim,
    gradeLevel,
  };
}
