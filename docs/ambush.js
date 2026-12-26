'use strict';

const ambushRoute='guide/choreography/west4a/e/sightlines';

// Bearings use the unrounded station and sequence origins in west4a. A horizontal
// slice at yard + 60 gives the solid obstructions. The simplified sight polygons
// are for drawing only. Each obstruction was tested separately against the BSP.
const yardPositions=[
  {
    name:'Porch',xy:[-2272,-1184],blocked:[2],
    detail:'By the door, the corner blocks position 2. Looking straight down the boards still puts both of the first pair’s positions in view.',
    field:'M567 326V254L646 191V38L547 196 430 205 396 170 338 61 305 43 157 34 6 107V255L33 396V468L21 510 400 357H567Z'
  },
  {
    name:'Trigger',xy:[-2496,-1192],blocked:[],
    detail:'Near the trigger, the corner clears. Look between 1 and 4 to just fit both marks at the edges of a 90° view. Turn to face 4 and all three others slip out of frame.',
    field:'M566 331V254L646 226V132L542 198 430 205 395 170 395 94 305 43 157 34 6 107V255L33 396V468L6 568H45V607H227L241 578 287 525 325 523 372 556 400 593V357H566Z'
  },
  {
    name:'Yard',xy:[-2608,-1240],blocked:[],
    detail:'A few steps farther, position 4 is behind your right shoulder. Look between 1 and 4 again. Both now fall outside the fan. The player’s movement alone has widened the split.',
    field:'M566 357V254L646 224V138L542 198 430 205 395 170 395 94 305 43 157 34 6 107V255L33 396V468L6 568H45V607H232L241 578 287 525 325 523 372 556 400 593V357Z'
  }
];
const yardMarks=[[-2912,-1168],[-2720,-1392],[-2776,-1072],[-2488,-1000]];
const yardPoint=([x,y])=>[Math.round((x+3024)*.56+55),Math.round((-y-655)*.56+30)];
function sightData(position,look){
  const {xy:[x,y],blocked}=yardPositions[position];
  return yardMarks.map(([mx,my],i)=>{
    // On the plan straight ahead points left. A right turn points up.
    const bearing=Math.atan2(my-y,x-mx)*180/Math.PI;
    const delta=(bearing-look+540)%360-180;
    const state=blocked.includes(i+1)?'Blocked':Math.abs(delta)<=45?'In view':delta>0?'Right':'Left';
    return {id:i+1,bearing:Math.round(bearing),angle:bearing,state};
  });
}
function firstPair(marks){
  const a=marks[0].angle,b=marks[3].angle;
  return {aim:Math.round((a+b)/2),gap:Math.round(b-a)};
}

function sightPlot(trap,position,look,marks){
  const {xy,field}=yardPositions[position];
  const [x,y]=yardPoint(xy);
  const point=(angle,d)=>[x-d*Math.cos(angle*Math.PI/180),y-d*Math.sin(angle*Math.PI/180)];
  const fan=`M${x} ${y}L${point(look-45,1050)} ${point(look+45,1050)}Z`;
  return `<svg class="sight-plot" viewBox="0 0 645 606" role="img" aria-label="Outpost One yard viewed from above. Approach from the right along the porch. The fan shows a 90 degree view. The list gives each numbered position’s visibility.">
    <defs>
      <pattern id="stone" width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
        <path d="M2 0V15" stroke="#a99774" opacity=".13" stroke-width="3"/>
      </pattern>
      <pattern id="boards" width="13" height="65" patternUnits="userSpaceOnUse">
        <rect width="13" height="65" fill="#564935"/><path d="M0 0V65M0 4H13" stroke="#332d22" stroke-width="2"/>
      </pattern>
      <pattern id="study-grid" width="36" height="36" patternUnits="userSpaceOnUse">
        <path d="M0 36V0H36" stroke="#eee0b8" opacity=".073" stroke-width="2"/>
      </pattern>
      <clipPath id="sight-area"><path d="${field}"/></clipPath>
      <linearGradient id="lit-sand" x2="0" y2="1">
        <stop stop-color="#403925"/><stop offset="1" stop-color="#2d2a21"/>
      </linearGradient>
    </defs>
    <rect width="645" height="606" fill="#181b17"/><rect width="645" height="606" fill="url(#stone)"/>
    <path d="M646 0H584V143L542 198 430 205 395 170V94L305 43 157 34 6 107V255L33 396V468L6 568H45V607H226L241 578 287 525 325 523 372 556 400 593V357H566V254H646Z" fill="url(#lit-sand)" stroke="#ab9471" stroke-width="3"/>
    <path d="M0 87L151 12 311 21 418 80V158L441 183 531 177 563 136V0M0 319L17 403 14 465 0 519M247 606L261 580 294 545 320 544 359 572 385 606" stroke="#726345" stroke-width="3"/>
    <path d="M346 304H512V201L542 198 566 166V357H400V544L370 554 346 536Z" fill="url(#boards)" stroke="#998062"/>
    <path d="M400 593V357H463M499 357H566V254H646" stroke="#c9ac84" stroke-width="6"/>
    <path d="M464 357h34m-34 0v34a34 34 0 0034-34" stroke="#c9ac84" stroke-dasharray="4 6"/>
    <rect width="645" height="606" fill="url(#study-grid)"/>
    <path d="M337 53V541" stroke="#efaa5a" stroke-width="17" opacity=".18"/>
    <path d="M337 53V541" stroke="#f5b369" stroke-width="3" stroke-dasharray="7 7"/>
    <g fill="#d5b58c" font-size="22">
      <text x="81" y="135">YARD</text><text x="453" y="441">OUTPOST</text>
      <text x="465" y="472">BUILDING</text>
      <text x="72" y="578">CRATES ↓</text>
      <text x="435" y="109">CANYON</text>
      <path d="M565 102H610V207Q610 221 591 221H564M576 209L564 221 576 233" stroke="#d5b58c" stroke-width="3" fill="none"/>
      <text transform="translate(381 505) rotate(-90)" text-anchor="start">PORCH</text>
      <text x="310" y="92" fill="#ffc378" text-anchor="end">TRIGGER</text><path d="M315 85H336" stroke="#ffc378" stroke-width="3"/>
    </g>
    <g clip-path="url(#sight-area)">
      <path d="${fan}" fill="#5de3c3" fill-opacity=".18" stroke="#74d2b7" stroke-width="2"/>
      <path d="M${x} ${y}L${point(look,850)}" stroke="#b9f9de" opacity=".68" stroke-dasharray="9 8" stroke-width="3"/>
    </g>
    ${trap.gates.map(({box:[a,b,w,h],end,start})=>`<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="3" fill="#211d17" stroke="#b4a087" stroke-width="2"/>
      <path d="M${a+6} ${b+6}l${w-12} ${h-12}M${a+6} ${b+h-6}l${w-12} -${h-12}M${start}L${end}" stroke="#a4906f" stroke-width="2"/>`).join('')}
    ${marks.map(({id,state})=>{
      const [tx,ty]=yardPoint(yardMarks[id-1]);
      const clear=state==='In view',blocked=state==='Blocked';
      const color=clear?'#88f1d4':blocked?'#c6c2b6':'#ffb65f';
      return `<path d="M${x} ${y}L${tx} ${ty}" stroke="${color}" stroke-width="3" stroke-dasharray="${clear?'none':blocked?'3 9':'11 10'}"/>
        ${blocked?'<path d="M390 345l24 24m0 -24l-24 24" stroke="#f0dfbf" stroke-width="5"/>':''}
        <circle cx="${tx}" cy="${ty}" r="22" fill="${clear?color:'#191c18'}" stroke="${color}" stroke-width="3"/>
        <text x="${tx}" y="${ty+10}" text-anchor="middle" font-size="31" fill="${clear?'#102d24':color}">${id}</text>`;
    }).join('')}
    <g transform="translate(${x} ${y}) rotate(${look})">
      <circle r="22" fill="#171a15" stroke="#fff1d3" stroke-width="3"/>
      <path d="M-19 0L12-11 7 0 12 11Z" fill="#fff1d3"/>
    </g>
  </svg>`;
}

function banditMotion(trap){
  // The model's trap sequence has 60 samples (0–59) at 45 samples/s.
  return trap.gates.slice().sort((a,b)=>a.actor-b.actor).map(({id,door,actor})=>{
    const cue=actor/10;
    return {id,cover:door/10,cue,head:cue+14/45,end:cue+59/45};
  });
}

function motionChart(trap){
  const percent=t=>(100*t/2.5).toFixed(2)+'%';
  return `<figure class="motion-chart" aria-label="Signals and estimated motion in seconds after crossing">
    <div class="motion-row motion-labels"><span>Pit</span><span>Cue</span>
      <div class="motion-axis" aria-hidden="true">${[0,.5,1,1.5,2,2.5].map(t=>`<span style="left:${percent(t)}">${t}</span>`).join('')}</div>
      <span>Head*</span><span>End*</span></div>
    ${banditMotion(trap).map(({id,cover,cue,head,end})=>`<div class="motion-row">
      <b>${id}</b><span>${cue.toFixed(1)}</span>
      <div class="motion-track"><span class="sr">Cover signal ${cover.toFixed(1)} seconds</span>
        <i style="left:${percent(cover)};width:${percent(cue-cover)}"></i>
        <i style="left:${percent(cue)};width:${percent(end-cue)}"></i>
        <i style="left:${percent(head)}"></i>
      </div>
      <span>${head.toFixed(2)}</span><span>${end.toFixed(2)}</span>
    </div>`).join('')}
    <figcaption>
      <div><span class="brass">━ Cover cue to bandit cue</span><span class="teal">━ Estimated motion</span><span>◆ Head at ground level</span></div>
      * Seconds from the trigger, assuming each bandit starts moving on cue. The diamond marks the first sample with part of the head hitbox above the dirt. The last column estimates when the movement ends.
    </figcaption>
  </figure>`;
}

function ambushStudy(trap){
  return `<section id="sightlines" tabindex="-1" aria-labelledby="ambush-title">
    <div class="line"><a class="kicker" href="#guide/choreography/west4a/e">↑ Outpost One · Trapdoor cues</a>
      <button class="plain-tool" data-share="${ambushRoute}" aria-label="Copy link to Outpost One sightlines">${icon('link')}</button>
    </div>
    <h2 id="ambush-title">Where the second bandit appears</h2>
    <p class="sight-lead">At the trigger, look down the porch. Bandit 1’s next position is almost straight ahead. Bandit 4 gets his cue <strong>0.1 seconds later</strong>, with a position <strong>92° to your right</strong>. The trap can feel like a flank before anyone has chosen to flank you.</p>
    <div class="sight-study">
      <figure class="sight-sheet">
        <div id="sight-map"></div>
        <figcaption class="chart-key"><span>➤ You</span><span>□ Pit</span><span class="teal">● In view</span><span class="brass">○ Off screen</span><span>× Blocked</span></figcaption>
      </figure>
      <div class="sight-controls">
        <div class="station-group" role="group" aria-label="Choose a position">
          ${yardPositions.map(({name},i)=>`<button data-stand="${i}">${name}</button>`).join('')}
        </div>
        <div class="line"><label for="sight-turn">Turn your view</label><output id="sight-bearing" for="sight-turn"></output></div>
        <input id="sight-turn" type="range" min="-140" max="140" step="1" value="0">
        <div class="turn-group" role="group" aria-label="Quick turns">
          <button data-turn="0">Straight</button><button data-turn="pair">Between 1 &amp; 4</button><button data-turn="4">Face 4</button>
        </div>
        <div id="pair-gap" class="minor"></div>
        <p id="station-note"></p>
        <div class="sight-readout" aria-live="polite" aria-atomic="true"></div>
        <p class="study-small">The men start underground. Numbers mark their next scripted positions, cued in order 1 → 4 → 3 → 2. Bearings are measured from straight down the porch and rounded independently. The 90° fan is illustrative.</p>
      </div>
    </div>
    <section class="sight-essay">
      <div><span class="kicker">Timing study</span><h3>How much do the climbs overlap?</h3>
        <p>The script sends all eight signals in 0.9 seconds. At the model’s own speed, a single climb takes about 1.31 seconds. The overlap gives the player several places to look at once.</p>
        <a href="#guide/choreography/west4a/e" class="back-chapter">Step through the eight cues ↑</a>
      </div>
      ${motionChart(trap)}
    </section>
    <section class="sight-essay">
      <div><span class="kicker">One recorded run</span><h3>What happens when you back up?</h3>
        <p>The approach runs from the cargo net through the canyon to the porch. Beyond the pits, stacked crates lead over a green container. The same bend that hides the yard on the way in gives you cover on the way out.</p>
      </div>
      <div class="run-notes">
        <a class="run-video" href="https://www.youtube.com/watch?v=eDONz68CaSk&amp;t=9382s" target="_blank" rel="noopener noreferrer">▶ Watch AlphaYellow’s playthrough ↗</a>
        <ol>
          <li><time>2:36:22</time><span>The canyon narrows. Four seconds later the player reaches the boards beside a closed door.</span></li>
          <li><time>2:36:35</time><span>The player has backed up, with rock covering the right side of the view.</span></li>
          <li><time>2:36:36</time><span>A bandit runs across the boards. The player fires at close range. The footage leaves his pit number uncertain.</span></li>
        </ol>
      </div>
    </section>
    <section class="sight-decision">
      <span class="kicker">Proposed direction</span>
      <h3>Keep the split. Give the pursuit a choice.</h3>
      <p>Keep the long porch, the empty doorway and the short gap between the first two cues. Let the broad hat and squared shoulders break the line of the dirt before the muzzle flashes. A scrape to the right could give an attentive player time to turn.</p>
      <p>Once the player ducks behind the rock, let the nearest bandit who saw the retreat check the bend. A partner with a view of the crates can guard the exit. If all four file around the same corner, the trap becomes a queue. If they track the player through stone, the cover stops making sense.</p>
    </section>
    <section class="sight-trials">
      <span class="kicker">Original game · Three runs pending</span>
      <h3>Does the ambush adapt?</h3>
      <p>Reload the same save in the canyon each time. Use the same weapon and difficulty. On every run, back up to the same rock at the first sign of movement.</p>
      <ol>
        <li><strong>Walk through</strong>Look straight down the boards. Record the first sound, first visible bandit and first shot. Which cue made you turn?</li>
        <li><strong>Wait at the door</strong>Stand still for ten seconds before repeating the walk. Does anything stir early? Count how many bandits follow you past the rock.</li>
        <li><strong>Fire early</strong>Wait at the same door, fire once into the dirt halfway through the wait, then cross. Does anyone respond before the crossing or change the pursuit?</li>
      </ol>
      <p>Note where each pursuer stops when sight is broken. Repeat a surprising result before attributing it to AI. A different first glimpse can come from the camera alone.</p>
    </section>
    <details class="study-note sight-sources">
      <summary>How the study was measured</summary>
      <p><strong>Yard.</strong> The installed west4a map places four bandits in one squad. Each has a scripted move up 104 units and across 80 to a second mark. The three viewpoints use nearby navigation points, with the middle one eight units short of the trigger boundary. The diagram simplifies the walls and porch. Rays to the four marks run horizontally through static level geometry 60 units above the yard. Props, moving doors, other actors, camera height and the player’s collision width can change the result.</p>
      <p><strong>Motion.</strong> The bandit model’s trap sequence contains 60 samples at 45 per second. The highest head hitbox corner first clears the yard at sample 14, counting from zero. Sample 59 ends the clip. The map also sends setup signals and uses relays. Only the cue delays are fixed in this chart. The first visible pixel, the first shot and the moment the AI takes control still need measuring in play.</p>
      <p><strong>Route.</strong> <a href="https://valvearchive.com/Games%20%28Third-Party%29/Gunman%20Chronicles/Documents/Gunman%20Chronicles%20Prima%20Official%20eGuide.pdf#page=137" target="_blank" rel="noopener noreferrer">Prima’s Official Strategy Guide, p. 132, steps 22–26 ↗</a> identifies the camouflaged pits and recommends a retreat into the canyon. The recorded run shows one player taking cover. Neither source establishes how the squad decides to pursue.</p>
    </details>
  </section>`;
}

function mountAmbush(root,trap){
  root.innerHTML=ambushStudy(trap);
  const dial=root.querySelector('#sight-turn');
  const stands=root.querySelectorAll('[data-stand]'),turns=root.querySelectorAll('[data-turn]');
  const bearingLabel=n=>n===0?'Straight':Math.abs(n)+'° '+(n>0?'right':'left');
  let position=1;
  function draw(){
    const look=Number(dial.value),marks=sightData(position,look);
    for(const b of stands)b.setAttribute('aria-pressed',Number(b.dataset.stand)===position);
    const label=bearingLabel(look);
    root.querySelector('#sight-bearing').textContent=label;
    dial.setAttribute('aria-valuetext',label);
    root.querySelector('#sight-map').innerHTML=sightPlot(trap,position,look,marks);
    root.querySelector('.sight-readout').innerHTML=marks.map(({id,bearing,state})=>
      `<div data-view="${state}"><b>${id}</b><span>${bearingLabel(bearing)}</span><strong>${state==='Left'||state==='Right'?'Off screen':state}</strong></div>`).join('');
  }
  function stand(i){
    position=i;
    root.querySelector('#pair-gap').textContent='Positions 1 and 4 · '+firstPair(sightData(i,0)).gap+'° apart';
    root.querySelector('#station-note').textContent=yardPositions[position].detail;
    draw();
  }
  dial.oninput=draw;
  for(const b of stands)b.onclick=()=>stand(Number(b.dataset.stand));
  for(const b of turns)b.onclick=()=>{
    const marks=sightData(position,0);
    dial.value=b.dataset.turn==='pair'?firstPair(marks).aim:b.dataset.turn==='4'?marks[3].bearing:0;
    draw();
  };
  stand(position);
}
