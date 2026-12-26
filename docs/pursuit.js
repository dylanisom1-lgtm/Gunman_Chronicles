'use strict';

const trialRoute='guide/choreography/west4a/e/trials';
function isTrialLink(hash){
  return hash==='#'+trialRoute||hash.startsWith('#'+trialRoute+'/');
}
const approaches=[
  ['walk','Walk','Cross without pausing at the door. Back up as the first lid rises and stop just beyond the bend.'],
  ['wait','Wait','Wait ten seconds at the door. Cross and repeat the short retreat. All four covers stayed shut during the pause.'],
  ['fire','Fire early','Fire once into the dirt halfway through the ten-second wait. Cross and repeat the short retreat. The shot left all four men concealed.'],
  ['deep','Go deeper','Take the walk route. At the usual stopping point, keep moving past the boulder. Three different men rounded the bend in each run.']
];

function trialStudy(){
  return `<section id="trials" tabindex="-1" aria-labelledby="trial-title">
    <div class="line"><a href="#${ambushRoute}" class="kicker">↑ Outpost One · Sightlines</a>
      <button class="plain-tool" id="share-trial" data-share="${trialRoute}" aria-label="Copy link to this run and time">${icon('link')}</button>
    </div>
    <h2 id="trial-title">Who follows you around the bend?</h2>
    <p class="sight-lead">Stop inside the canyon and the bandits shoot from the approach. Go farther and three of them follow. <strong>Bandit 2 gets the last cue and leads the chase</strong> in both long retreats.</p>
    <div class="trial-head">
      <div class="station-group trial-choices" role="group" aria-label="Approach and retreat">
        ${approaches.map(([id,label])=>`<button data-route-test="${id}">${label}</button>`).join('')}
      </div>
      <div class="station-group trial-repeats" role="group" aria-label="Repetition">
        <button data-repeat="1">Run 1</button><button data-repeat="2">Run 2</button>
      </div>
    </div>
    <div class="trial-grid">
      <figure class="sight-sheet">
        <div id="pursuit-plan"></div>
        <figcaption class="chart-key trial-key"><span class="teal">➤ Player</span>
          <div role="group" aria-label="Trace one bandit"><span class="brass">Trace</span>
            ${[1,2,3,4].map(id=>`<button data-marker="${id}" aria-label="Trace bandit ${id}">${id}</button>`).join('')}
          </div>
        </figcaption>
      </figure>
      <div class="trial-controls">
        <div class="line"><label for="run-time">Time after crossing</label><output for="run-time" id="trial-time"></output></div>
        <input id="run-time" type="range" min="0" step="1">
        <div class="turn-group trial-stops" role="group" aria-label="Jump to a sample">
          <button data-second="3.1">First shot</button><button data-second="6.6">Porch</button>
          <button data-second="12">12 s</button><button data-second="20">20 s</button>
        </div>
        <p id="run-instruction"></p>
        <div class="trial-readout" aria-live="polite" aria-atomic="true"></div>
        <p class="study-small">The table shows when each bandit first fired, reached the porch box and crossed the dashed line. Times are in seconds. A dash means the event went unobserved in 20 seconds.</p>
        <div class="trial-table" role="group" aria-label="Follow a bandit"></div>
      </div>
    </div>
    <p class="trial-hint">Switch between <strong>Walk</strong> and <strong>Go deeper</strong> at 12 seconds. Watch 2 find a new firing angle. On the deeper route, trace 3 to the end. He comes around the rock, turns back and finishes in the yard.</p>
    <section class="sight-trials">
      <span class="kicker">Playtest · Xash3D FWGS · Four routes, two runs each</span>
      <h3>The reveal held. The pursuit changed.</h3>
      <ol>
        <li><strong>Before the crossing</strong>Waiting and firing early both left the lids closed. All four men still had full health, ammunition and no recorded target at the last check before the crossing.</li>
        <li><strong>First contact</strong>On the first walk the lid moved almost immediately. Bandit 1 broke the surface by about 0.8 s. His click appeared on the sound display around 2.6 s, then a call. He fired first at about 3.1 s in all eight runs.</li>
        <li><strong>After the retreat</strong>Bandit 2 reached the porch approach first at 6.6 s every time. No one crossed the bend line in six short retreats, yet the player took damage there in all six. In both longer runs, 2 crossed at 8.4 s, 3 at 13.8 s and 1 at 18.4 s.</li>
      </ol>
      <p>Bandit 4 never spent a round in the observed window. His position varied. Watching him stay behind gives us a design idea, but it doesn’t establish that he was guarding anything. The clearest repeatable change came from moving farther into the canyon.</p>
    </section>
    <details class="study-note sight-sources">
      <summary>Test setup, timing and limits</summary>
      <p><strong>Compatibility runs.</strong> The retail launcher closed on startup. These are single-player runs of the installed west4a map with the original bandit code in a temporary copy using Xash3D FWGS 0.21, Windows x86 build 4287. Behavior may differ in the retail engine. The published diagram contains measurements only.</p>
      <p><strong>Starting conditions.</strong> A restored save left the pistol unusable, so every counted run started the map fresh. A temporary entity override moved the start to the canyon and added a Gauss pistol and ammunition. The squad, triggers and terrain were unchanged. Each run began on medium difficulty with 100 health, no armor and 60 rounds. Both shot tests registered 59 before the crossing. Setup runs were excluded.</p>
      <p><strong>Movement.</strong> The same recorded inputs faced down the porch, walked over the trigger and began backing up about 0.12 s later. The short route ended just beyond the bend around 6.4 s. The longer test added 1.12 s of backward input there. No player shots followed the crossing. Collisions and damage shifted the final positions slightly. The deeper route was added after the first six trials.</p>
      <p><strong>Reading the plot.</strong> Time zero is the estimated start of the first lid’s rotation. With a 20 ms simulation step, saves sampled the crossing, then roughly every 0.1 s through the opening and 0.2 s thereafter. A drop in loaded rounds marks a shot. The map begins at 2.6 s after all four climbs. It joins sampled positions and offsets crowded labels. The porch box covers the boards and adjoining dirt beside the door. The dashed line crosses the canyon beyond the projecting rock.</p>
      <p><strong>Limits.</strong> The sound display identified active channels with audio output muted. The first audible warning, what makes a human turn and precisely when control passes to the AI remain open. Two repeats per route can reveal a pattern. They cannot establish the squad’s intentions, prove that noise went unheard or isolate why a particular path changed.</p>
    </details>
    <section class="sight-decision">
      <span class="kicker">Design decision · Prototype tests</span>
      <h3>Keep the surprise. Make the handoff visible.</h3>
      <p><strong>Preserve the split.</strong> Keep the long porch, empty doorway and staggered reveal. Let the broad hat and square shoulders clear the dirt before the muzzle flash. Try a scrape from the right as a fair warning.</p>
      <p><strong>Expand the pursuit.</strong> Let the first witness call the retreat. A closer partner can answer and check the last place the player was seen. Someone with a view of the crates holds the exit. The fourth man can take over if the scout loses contact or gets hurt. Assign jobs by what each man can see and reach.</p>
      <p><strong>Reconsider the early shot.</strong> Try a muffled warning from one pit and a shift of aim from another. Keep the trap concealed. A careful player should have a chance to spot the danger before committing.</p>
      <p><strong>Retire the blind chase.</strong> Test a silent change of direction behind the boulder. The scout should check the old position, search briefly and fall back if the trail goes cold. Interrupt the call and the guard should keep watching the crates until he gets his own cue.</p>
      <p><strong>Pass condition.</strong> Without debug labels, a player can point out the pursuer and the guard, explain what gave them away and use that knowledge to slip past one of them on a second try.</p>
      <a class="back-chapter" href="#guide/outpost">Read the Outpost One encounter specification →</a>
    </section>
  </section>`;
}

// Each sample contains the elapsed seconds, health, player and four bandit
// positions in yardPoint coordinates. The markers stay at measured positions.
// Put a leader on a number when badges would cover another actor.
function badgeSites(points,focus){
  const taken=[points[0]],sites=[];
  for(const id of [focus,...[1,2,3,4].filter(i=>i!==focus)]){
    const [x,y]=points[id];
    const clear=([a,b],peers,d)=>peers.every(([c,e])=>Math.hypot(a-c,b-e)>=d);
    const options=[[x,y]];
    for(const r of [58,86,114])for(let k=0;k<12;k++)
      options.push([x+Math.round(r*Math.cos(k*Math.PI/6)),y+Math.round(r*Math.sin(k*Math.PI/6))]);
    const site=options.find(([a,b])=>a>=30&&a<=802&&b>=-31&&b<=594&&
      clear([a,b],taken,56)&&clear([a,b],points.filter((_,i)=>i!==id),32))||[x,y];
    taken.push(site);
    sites.push({id,x,y,a:site[0],b:site[1]});
  }
  return sites;
}

function pursuitPlan(frames,index,focus){
  const [seconds,hp,...points]=frames[index];
  const badges=badgeSites(points,focus);
  const trail=i=>frames.slice(0,index+1).map(f=>f[i+2]).join(' ');
  const [px,py]=points[0];
  return `<svg viewBox="0 -64 836 690" class="sight-plot pursuit-plot" role="img" aria-label="Overhead at ${seconds} seconds, ${hp} health. Tracing bandit ${focus} from the yard toward the canyon.">
    <rect y="-64" width="836" height="690" fill="#181b17"/>
    <rect y="-64" width="836" height="690" fill="url(#stone)"/>
    <path d="M836-64H584V143L542 198 430 205 395 170V94L305 43 157 34 6 107V255L33 396V468L6 568H45V627H226L241 578 287 525 325 523 372 556 400 593V357H566V254H836Z" stroke="#b19a73" stroke-width="3" fill="url(#lit-sand)"/>
    <path d="M346 304H512V201L542 198 566 166V357H400V544L370 554 346 536Z" fill="url(#boards)" stroke="#998062"/>
    <path d="M400 593V357H463M499 357H566V254H836" stroke="#c9ac84" stroke-width="6"/>
    <path d="M464 357h34m-34 0v34a34 34 0 0034-34" stroke="#c9ac84" stroke-dasharray="4 6"/>
    <path d="M721 143L764 104 767 50 717 17 681 24 643 74 644 92 691 138Z" fill="#211f1a" stroke="#b19a73" stroke-width="4"/>
    <rect y="-64" width="836" height="690" fill="url(#study-grid)"/>
    <g fill="#cfb48c" font-size="27">
      <text x="100" y="143">YARD</text><text x="530" y="482">OUTPOST</text>
      <text x="413" y="81">CANYON</text><text x="430" y="163" fill="#f1debd">BEND</text>
      <text x="547" y="416">PORCH</text>
      <path d="M535 409L508 373V358" fill="none" stroke="#cfb48c" stroke-width="3"/>
    </g>
    <path d="M566 173H836" stroke="#f1debd" stroke-dasharray="13 10" stroke-width="4"/>
    <rect x="395" y="192" width="189" height="166" stroke="#c3a670" stroke-width="3" fill="#ffd597" fill-opacity=".055"/>
    <polyline points="${trail(0)}" stroke="#8de2d0" stroke-width="5" stroke-dasharray="10 7" stroke-linejoin="round"/>
    <polyline points="${trail(focus)}" stroke="#ffb160" stroke-width="6" stroke-linejoin="round"/>
    ${badges.map(({x,y,a,b})=>x===a&&y===b?'':`<path d="M${x} ${y}L${a} ${b}" stroke="#ffeed0" stroke-width="3"/><circle cx="${x}" cy="${y}" r="6" fill="#ffeed0"/>`).join('')}
    <path d="M-25 0L17-17 11 0 17 17Z" transform="translate(${px} ${py})" fill="#8de2d0" stroke="#122926" stroke-width="4"/>
    ${badges.map(({id,a,b})=>`<circle cx="${a}" cy="${b}" r="25" fill="${id===focus?'#ffb160':'#1a1d19'}" stroke="${id===focus?'#362111':'#eedab8'}" stroke-width="4"/>
      <text x="${a}" y="${b+12}" font-size="35" text-anchor="middle" fill="${id===focus?'#1b180e':'#f9edcd'}">${id}</text>`).join('')}
  </svg>`;
}

function trialSelection(runs,hash){
  const [route,run,second,actor]=isTrialLink(hash)?hash.slice(trialRoute.length+2).split('/'):[];
  const record=runs.find(r=>r.condition===route&&r.run===Number(run))||runs.find(r=>r.condition==='deep'&&r.run===1);
  const at=t=>record.frames.findIndex(f=>f[0]===t);
  return {record,index:at(Number(second))<0?at(12):at(Number(second)),focus:/^[1-4]$/.test(actor)?Number(actor):2};
}

function trialRows(record){
  const when=t=>t===null?'—':t.toFixed(1);
  const cols=['First shot','Porch','Bend'];
  return `<div aria-hidden="true"><span>Trace</span>${cols.map(c=>`<span>${c}</span>`).join('')}</div>`+
    [1,2,3,4].map(id=>{
      const times=[record.firstShot,record.porch,record.bend].map(values=>values[id-1]);
      const label=times.map((t,i)=>cols[i]+' '+(t===null?'unobserved':when(t)+' seconds')).join(', ');
      return `<button data-trace="${id}" aria-label="Bandit ${id}, ${label}"><b>${id}</b>${times.map(t=>`<span>${when(t)}</span>`).join('')}</button>`;
    }).join('');
}

function bindTrials(root,runs){
  const find=s=>root.querySelector(s),all=s=>root.querySelectorAll(s);
  const dial=find('#run-time'),table=find('.trial-table');
  let {record,index,focus}=trialSelection(runs,location.hash);
  const pressed=(s,test)=>{for(const b of all(s))b.setAttribute('aria-pressed',test(b.dataset));};
  function draw(){
    const [time,hp]=record.frames[index],stamp=time.toFixed(1)+' s';
    dial.value=index;
    dial.setAttribute('aria-valuetext',stamp);
    find('#trial-time').textContent=stamp;
    find('#pursuit-plan').innerHTML=pursuitPlan(record.frames,index,focus);
    const passed=record.bend.map((t,i)=>({t,id:i+1})).filter(b=>b.t!==null&&b.t<=time).sort((a,b)=>a.t-b.t);
    find('.trial-readout').textContent=hp+' HP · Past the bend so far — '+(passed.map(b=>b.id).join(' → ')||'none');
    find('#share-trial').dataset.share=[trialRoute,record.condition,record.run,time,focus].join('/');
    pressed('[data-trace]',d=>Number(d.trace)===focus);
    pressed('[data-marker]',d=>Number(d.marker)===focus);
    pressed('[data-second]',d=>Number(d.second)===time);
  }
  function show(condition,run){
    record=runs.find(r=>r.condition===condition&&r.run===run);
    dial.max=record.frames.length-1;
    pressed('[data-route-test]',d=>d.routeTest===condition);
    pressed('[data-repeat]',d=>Number(d.repeat)===run);
    find('#run-instruction').textContent=approaches.find(a=>a[0]===condition)[2];
    table.innerHTML=trialRows(record);
    for(const b of all('[data-trace]'))b.onclick=()=>{focus=Number(b.dataset.trace);draw();};
    draw();
  }
  for(const b of all('[data-route-test]'))b.onclick=()=>show(b.dataset.routeTest,record.run);
  for(const b of all('[data-repeat]'))b.onclick=()=>show(record.condition,Number(b.dataset.repeat));
  for(const b of all('[data-marker]'))b.onclick=()=>{focus=Number(b.dataset.marker);draw();};
  for(const b of all('[data-second]'))b.onclick=()=>{
    index=record.frames.findIndex(f=>f[0]===Number(b.dataset.second));draw();
  };
  dial.oninput=()=>{index=Number(dial.value);draw();};
  show(record.condition,record.run);
}
