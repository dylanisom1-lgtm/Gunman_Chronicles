'use strict';

// Sample columns are documented in the manual's README. Counts refer to live targets.
const ferrinMetrics = [
  ['Xenomes → Rustbits',4,5],
  ['Rustbits → Xenomes',5,7],
  ['Rustbits → Tube creatures',6,7],
  ['Any actor → Player',7,14],
  ['Rustbits targeted by Xenomes',8,7],
  ['Rustbits alive',1,7],
  ['Xenomes alive',2,5],
  ['Tube creatures alive',3,2]
];

function ferrinTrace(series, column, limit){
  const y=value=>52-48*value/limit;
  const line=series.map((frame,i)=>`${i?'H':'M'}${frame[0]*20}${i?'V':' '}${y(frame[column])}`).join('');
  return `<svg aria-hidden="true" viewBox="0 0 400 56" preserveAspectRatio="none">
    <path d="M0 52H400M0 28H400M0 4H400M100 0V56M200 0V56M300 0V56" stroke="currentColor" opacity=".17"/>
    <path d="${line}V52H0Z" fill="currentColor" opacity=".14"/>
    <path d="${line}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
    <path d="M41 0V56" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function ferrinRow(run,rep,metric,step){
  const series=run.runs[rep], [,column,limit]=ferrinMetrics[metric];
  const frame=series[step], value=frame[column];
  const state=frame[10]?'Grate open':frame[9]?'Grate intact':run.id==='quiet'?'No shot':'Before shot';
  return `<div class="ferrin-row">
    <div><strong>${esc(run.label)}</strong><small>${state}</small></div>
    <div class="ferrin-trace">${ferrinTrace(series,column,limit)}<i style="left:${5*frame[0]}%"></i></div>
    <b>${value}<span class="sr"> at ${frame[0]} seconds</span></b>
  </div>`;
}

function hallPanel(runs){
  return `<figure class="evidence-box ferrin" id="hall" aria-label="Comparing targets under the vent">
    <div class="ferrin-top"><span class="minor">Ferrin Moon · 7C</span>
      <div class="ferrin-reps" role="group" aria-label="Repeat">
        <button type="button" data-rep="0" aria-pressed="true">Run A</button>
        <button type="button" data-rep="1" aria-pressed="false">Run B</button>
      </div>
    </div>
    <label class="ferrin-select">Compare counts
      <select id="ferrin-metric">${ferrinMetrics.map(([label],i)=>`<option value="${i}">${esc(label)}</option>`).join('')}</select>
    </label>
    <div class="ferrin-scale"><span>0 s</span><span>5</span><span>10</span><span>15</span><span>20 s</span></div>
    <div id="ferrin-series">${runs.map(r=>ferrinRow(r,0,0,20)).join('')}</div>
    <div class="ferrin-time"><label for="ferrin-step">Time from first save</label><output for="ferrin-step" id="ferrin-time">4.0 s</output></div>
    <input id="ferrin-step" aria-valuetext="4.0 seconds" type="range" min="0" max="100" step="1" value="20">
    <div class="ferrin-jumps" role="group" aria-label="Jump to time">${[0,2,4,10,20].map(t=>`<button type="button" data-second="${t}" aria-pressed="${t===4}">${t} s</button>`).join('')}</div>
    <span id="ferrin-summary" class="sr" role="status"></span>
    <figcaption>Arrows go from the actor to its selected enemy. Each row uses the same scale, <span id="ferrin-limit">0–5</span>. The dashed line marks the shot window near 2 s in the lower two runs. The solid line follows your time selection. <a href="#guide/alliance/method">How we counted</a></figcaption>
  </figure>`;
}

function bindHall(runs){
  const step=$('#ferrin-step'), metric=$('#ferrin-metric');
  let rep=0;
  function redraw(){
    const i=Number(step.value), m=Number(metric.value), [title,column,limit]=ferrinMetrics[m];
    const time=runs[0].runs[rep][i][0].toFixed(1);
    $('#ferrin-limit').textContent='0–'+limit;
    $('#ferrin-time').textContent=time+' s';
    step.setAttribute('aria-valuetext',time+' seconds');
    $('#ferrin-series').innerHTML=runs.map(r=>ferrinRow(r,rep,m,i)).join('');
    $('#ferrin-summary').textContent=[rep?'Run B':'Run A',title,time+' seconds',...runs.map(r=>r.label+' '+r.runs[rep][i][column])].join(', ');
    for(const b of $$('#hall [data-rep]'))b.setAttribute('aria-pressed',String(rep===Number(b.dataset.rep)));
    for(const b of $$('#hall [data-second]'))b.setAttribute('aria-pressed',String(i===Number(b.dataset.second)*5));
  }
  for(const b of $$('#hall [data-rep]'))b.onclick=()=>{rep=Number(b.dataset.rep);redraw();};
  for(const b of $$('#hall [data-second]'))b.onclick=()=>{step.value=Number(b.dataset.second)*5;redraw();};
  step.oninput=metric.onchange=redraw;
  redraw();
}

// Design exercise. These lines illustrate a proposal, separately from the observed trials.
function bridgeReply(link,stage,choice){
  const connected=link==='panel';
  const source={carried:'Old plans only',panel:'Live panel circuit',lost:'Last reading only'}[link];
  if(stage==='down'){
    if(!connected)return [source,'','The bridge is down. Leave the solved puzzle alone. With no live connection she has no access to the local records.'];
    if(choice==='yes')return [source,'“Six seconds. Keep the line open.”','She reads the record. You can disconnect early and cross. Her request gives her a reason to keep you here.'];
    if(choice==='no')return [source,'“Then we move.”','She drops the request. No read starts. The bridge stays down and essential warnings continue.'];
    return [source,'“That panel has an old transit log. Give me six seconds with it.”','The crossing is open. She wants the record for herself and needs your permission to read it.'];
  }
  if(stage==='found')return [source,'','You found the switch. Cancel the hint. The lever is yours to pull, even with a live connection.'];
  if(connected)return [source,'“The motor has power. The lock on this bank is still engaged.”','She can read the interlock. She cannot see through the wall or work the manual release. Follow the conduit.'];
  if(link==='lost')return [source,'“I had power on this bank. I’ve lost the panel.”','If the supply changes now she cannot know. Trace the cable or reconnect.'];
  return [source,'“They used to hide the release under the decking.”','She remembers a design convention. You can investigate it or find the lever without connecting her.'];
}

function bridgePanel(){
  return `<figure class="evidence-box ferrin bridge" id="bridge-proposal">
    <div class="minor">Design exercise · Icnus</div>
    <h4>What would she say?</h4>
    <div class="bridge-inputs">
      <label class="ferrin-select">Her access
        <select id="bridge-link"><option value="carried">Core carried</option><option value="panel" selected>Panel connected</option><option value="lost">Connection lost</option></select>
      </label>
      <label class="ferrin-select">Your progress
        <select id="bridge-stage"><option value="search">Looking for the switch</option><option value="found">Switch in sight</option><option value="down" selected>Bridge lowered</option></select>
      </label>
    </div>
    <div class="bridge-reader" role="status"></div>
    <div class="bridge-actions" role="group" aria-label="Permission for the transit log">
      <button type="button" data-log-choice="yes">Allow the read</button>
      <button type="button" data-log-choice="no">Decline</button>
    </div>
    <button type="button" class="bridge-reset" hidden>Reset the request</button>
    <figcaption>Change either condition to try another situation. The panel, transit log, six-second delay and sample lines are proposals. <a href="#guide/choreography/west6a">See the original drawbridge</a></figcaption>
  </figure>`;
}

function bindBridge(){
  const link=$('#bridge-link'), stage=$('#bridge-stage');
  const buttons=$$('#bridge-proposal [data-log-choice]'), reset=$('#bridge-proposal .bridge-reset');
  function show(choice){
    const [source,line,reason]=bridgeReply(link.value,stage.value,choice);
    $('#bridge-proposal .bridge-reader').innerHTML=`<span class="minor">${esc(source)}</span><strong>${esc(line||'Silence')}</strong><p>${esc(reason)}</p>`;
    $('#bridge-proposal .bridge-actions').hidden=Boolean(choice)||link.value!=='panel'||stage.value!=='down';
    reset.hidden=!choice;
  }
  for(const button of buttons)button.onclick=()=>{show(button.dataset.logChoice);reset.focus({preventScroll:true});};
  reset.onclick=()=>{show();buttons[0].focus({preventScroll:true});};
  link.onchange=stage.onchange=()=>show();
  show();
}

function ferrinTable(title,head,rows,caption){
  return `<figure class="evidence-box ferrin">
    <table><caption>${esc(title)}</caption>
      <thead><tr>${head.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([label,...cells])=>`<tr><th scope="row">${esc(label)}</th>${cells.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table><figcaption>${esc(caption)}</figcaption>
  </figure>`;
}

function ferrinPanel(id,runs){
  if(id==='clash')return hallPanel(runs);
  if(id==='friendly-fire')return ferrinTable('Friendly fire · 7B',['Hits','Health lost','Warning','Targeted you'],
    [['0','0','No','0 of 2'],['1','9.5','Yes','0 of 2'],['3','28.5','Yes','0 of 2']],
    'Health lost per run. A warning means the Mainframe’s warning cue registered in the sound display. The last column counts runs where the machine selected the player.');
  if(id==='core')return ferrinTable('Wall socket · 7D',['Equipped','Input','Hatch opened'],
    [['Core','Primary fire','2 of 2'],['Core','Use','0 of 2'],['Empty hands','Primary fire','0 of 2']],
    'Same approach and facing. Each observation continued for 7.2 seconds after the input.');
  if(id==='mainframe')return bridgePanel();
  if(id==='method')return `<div class="actions"><a class="study-link" href="#guide/outpost">${icon('signal')}Outpost One specification</a><a class="study-link" href="#guide/icnus/west5b">${icon('map')}Motor Pool survey</a></div>`;
  return '';
}

function bindFerrin(runs){
  bindHall(runs);
  bindBridge();
}
