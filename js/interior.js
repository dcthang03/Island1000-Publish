// The cutaway uses a consistent front view so the two open walls face the reader.
const roomUI=()=>'<dialog id="room"><div class="title"><h2></h2>'+button('roomClose','Đóng','','close')+'</div><canvas aria-label="Mặt cắt nội thất"></canvas><div id="floors"></div></dialog>'
let floorNo=1
const interiorActive=()=>$('#room').open
function hideFloor(){if(interiorActive())$('#room').close()}
function roomControls(){
 $('#interior').onclick=()=>{
  hideJournal()
  const m=models[visiting.residence.modelId]
  $('#room h2').textContent=m.name+' · Nội thất'
  floorNo=1
  const count=m.modelId[0]==='S'&&(Number(m.modelId.slice(1))-1)%10===7?2:Math.max(...m.blocks.map(b=>b[4]))
  $('#floors').innerHTML=Array.from({length:count},(_,i)=>'<button data-floor="'+(i+1)+'">Tầng '+(i+1)+'</button>').join('')
  for(const el of $$('[data-floor]'))el.onclick=()=>{floorNo=Number(el.dataset.floor);drawFloor()}
  $('#room').showModal();drawFloor()
 }
 $('#roomClose').onclick=hideFloor
}
function drawFloor(){
 dispatchEvent(new CustomEvent('spirit-floor',{detail:floorNo===1?visiting?.remote?.id:null}))
 for(const el of $$('[data-floor]'))pressed(el,Number(el.dataset.floor)===floorNo)
 const canvas=$('#room canvas'),c=canvas.getContext('2d'),m=models[visiting.residence.modelId]
 const designsPerStyle={S:10,M:5,L:5},unitsPerMetre=4
 const n=m.size,index=m.styleIndex??Number(m.modelId.slice(1))-1
 const w=visiting.parcel.width*4,d=visiting.parcel.depth*4
 const yard=visiting.residence.yard
 const [tx,ty]=[w/2+yard.offset[0]*4-m.pivot[0],d/2+yard.offset[1]*4-m.pivot[1]]
 const door=[w/2+4*yard.door[0],d/2+4*yard.door[1]]
 const [col,roof]=[['#f3dfb8','#b56247'],['#f0f3ed','#456d86'],['#d6bb95','#425d51'],['#eaccba','#87464e'],['#efede7','#444957']][Math.floor(index/designsPerStyle[n])]
 function plan(){
  const pools=yard.pool?[[w/2+yard.pool[0][0]*4,d/2+yard.pool[0][1]*4,dist(yard.pool[0],yard.pool[1])*4,dist(yard.pool[0],yard.pool[3])*4]]:[]
  const blocks=m.blocks.map(([x,y,b,h,k],i)=>{
   const openings=[]
   const loft=n==='S'&&index%10===7&&i===1
   for(const side of [0,1]){
    const len=side?h:b,count=Math.max(1,Math.floor(len/9))
    for(let f=1;f<=(loft?2:k);f++)for(let j=0;j<count;j++){
     const u=(j+.5)*len/count
     const main=f===1&&!side&&Math.abs(door[1]-ty-y-h)<.01&&Math.abs(door[0]-tx-x-u)<=len/count/2
     const width=main?4:5
     openings.push([f,side,(main?door[0]-tx-x:u)-width/2,width])
    }
   }
   return {a:tx+x,b:ty+y,w:b,h,k:loft?2:k,col,roof,loft,openings}
  })
  return {w,d,door,blocks,pools,porches:[[door[0]-6,door[1],12]]}
 }
 canvas.width=canvas.clientWidth*pixelScale;canvas.height=canvas.clientHeight*pixelScale
 const top=(floorNo-1)*3.2*4*1.06+15
 const scale=Math.min(canvas.width/(w+d+18),canvas.height/((w+d)*.53+top+12))
 c.translate(canvas.width/2-(w-d)*.5*scale,canvas.height/2+scale*(top/2-(w+d)*.265))
 c.scale(scale,scale)
 function poly(color,...points){
  c.beginPath()
  for(const [a,b,z=0] of points)c.lineTo(a-b,(a+b)*.53-z)
  c.closePath();c.fillStyle=color;c.fill()
 }
 function rect(x, y, w, d, col, z = 0) {
  poly(col, [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z])
}

function tone(col, k) {
  return 'rgb(' + [1, 3, 5].map(i => Math.floor(parseInt(col.slice(i, i + 2), 16) * k)).join(',') + ')'
}

function box(x, y, w, d, h, col, z = 0, roof = tone(col, 1.18)) {
  let a = x + w, b = y + d, t = z + h
  poly(col, [x, b, z], [a, b, z], [a, b, t], [x, b, t])
  poly(tone(col, .62), [a, y, z], [a, b, z], [a, b, t], [a, y, t])
  rect(x, y, w, d, roof, t)
}
const verticalScale = 2 * .53
const storey = 3.2 * unitsPerMetre * verticalScale
// Same local coordinates as the baked exterior sprites.
function facadeBays(length) {
  const count = Math.max(1, Math.floor(length / 9))
  return Array.from({length: count}, (_, i) => (i + .5) * length / count - 2.4)
}

function lowerFloors(x, y, b, count) {
  const a = x + b.w, v = y + b.h, col = b.col
  for (let i = 0; i < count; i++) {
    const z = i * storey
    box(x, y, b.w, b.h, storey, col, z, '#e9d7bb')
    for (let side of [0, 1]) {
      const length = side ? b.h : b.w
      function trim(p, width, r, h, color, depth = .45) {
        if (side) box(a, y + p, depth, width, h, color, z + r)
        else box(x + p, v, width, depth, h, color, z + r)
      }
      trim(0, length, 0, .95, '#ad9072')
      for (const [floor, face, u, width] of b.openings) {
        if (floor !== i + 1 || side !== face) continue
        const door = width === 4, sill = door ? 0 : 2.5 * verticalScale
        const height = (door ? 8.8 : 7.6) * verticalScale
        trim(u, width, sill, height, door ? '#714a34' : side ? '#385366' : '#527482')
        if (!door) {
          trim(u + 2.4, .16, sill, height, '#decfb1', .6)
          trim(u - .4, 5.6, sill - .4, .4, '#eddabc', .95)
        }
        trim(u - .4, width + .8, sill + height, .42, '#ead5b8', .85)
      }
      trim(0, length, storey - .86, .86, '#f5e6cd', .9)
    }
  }
}

function inside(x, y, n, m, floor) {
  const p = plan(n, m), d = p.d, j = Math.floor(m / designsPerStyle[n]), t = m % designsPerStyle[n]
  const [oak, wood, cloth, pale] = [
    ['#dfb37b', '#855537', '#217a76', '#fcdfaa'], ['#e7d4b6', '#785744', '#356693', '#bbdfe4'],
    ['#c79d72', '#654630', '#4b7758', '#d9e6bb'], ['#ecc097', '#803f36', '#b95546', '#f8d3bb'], ['#c6b8a6', '#463d38', '#475165', '#e7e1d1']
  ][j]
  rect(x + 1, y + 1, p.w - 2, d - 2, '#8daf68')
  rect(x + p.door[0] - 3, y + p.door[1], 6, d - p.door[1], '#eed6ae')
  for (let [a, b, w, h] of p.pools) {
    rect(x + a, y + b, w, h, '#fff2d6');
    rect(x + a + 2, y + b + 2, w - 4, h - 4, '#38b1c4')
    for (let z = 4; z < h - 3; z += 4) rect(x + a + 3, y + b + z, w - 6, .35, '#8adae4')
  }
  // Covered garden links between otherwise separate wings.
  const links=n==='M' ? [[],[[42,49,7,30]],[[28,40,7,31]],[],[[26,49,10,19]]][t] :
    n==='L' && t===4 ? [[37,43,9,19],[106,43,9,19]] :
    n==='L' && t===2 ? [[75,35,14,10]] : []
  for (const [a,b,w,h] of (visiting.residence.modelId==='M02'?[]:links)) {
    rect(tx+x+a,ty+y+b,w,h,'#ead5b6')
    for (const u of [a+.3,a+w-1]) for (const v of [b+.3,b+h-1])
      box(tx+x+u,ty+y+v,.7,.7,4.2,'#ceba9d')
  }
  for (let [a, b, w] of p.porches) rect(x + a, y + b, w, 7, '#bd906a')
  function shell(b, index) {
    const X = x + b.a, Y = y + b.b, W = b.w, H = b.h
    const loft = n === 'S' && t === 7, high = loft ? 2 : b.k
    const base = loft ? p.blocks[1] : b
    const span = Math.min(1, base.w / 26, base.h / 25)
    const sx = x + base.a + 1.2, sy = y + base.b + 1.15
    const reserved = high > 1 ? sy - Y + 10.6 * span : 0
    const thick = .66, wallHeight = Math.min(4.3, Math.min(W, H) * .17)
    function wall(a, v, len, alongY = false) {
      if (len < .25) return
      const w = alongY ? thick : len, h = alongY ? len : thick
      rect(X + a + .45, Y + v + .45, w + .6, h + .45, '#5b392634')
      box(X + a, Y + v, w, h, wallHeight, '#ddceba', 0, '#fff8e7')
      box(X + a + (alongY ? thick : 0), Y + v + (alongY ? 0 : thick), alongY ? .16 : w, alongY ? h : .16, .4, wood)
    }

    function frame(a, v, len, vertical, windowPane, outer = false) {
      const rim = windowPane ? .23 : Math.min(.38, len * .14)
      const sill = windowPane ? 2.5 * verticalScale : 0, head = (windowPane ? 10.1 : 8.8) * verticalScale, depth = outer ? 1 : thick + .12
      const trim = windowPane ? '#374e5a' : wood
      function bar(q, w, z, h, col, cap) {
        const off = outer ? thick : -.06
        box(X + a + (vertical ? off : q), Y + v + (vertical ? q : off), vertical ? depth : w, vertical ? w : depth, h, col, z, cap)
      }
      if (windowPane) {
        box(X + a, Y + v, vertical ? thick : len, vertical ? len : thick, sill, '#ddceba', 0, '#f8eddb')
        bar(0, len, sill, rim, trim, '#e4ebeb')
        bar(2.3, .2, sill + rim, head - sill - 2 * rim, trim)
      } else bar(0, len, 0, .1, wood, oak)
      for (const q of [0, len - rim]) bar(q, rim, sill, head - sill - rim, trim, oak)
      bar(0, len, head - rim, rim, trim, windowPane ? '#f6efe1' : oak)
    }

    function nearWalls() {
      for (const vertical of [false, true]) {
        const size = vertical ? H : W, offset = vertical ? b.b : b.a
        const seams = []
        for (const other of p.blocks) {
          if (other === b || other.k < floor || (other.loft && floor === 1)) continue
          if ((vertical ? other.a : other.b) !== (vertical ? b.a + W : b.b + H)) continue
          const a = (vertical ? other.b : other.a) - offset, end = a + (vertical ? other.h : other.w)
          if (end > 0 && a < size) seams.push([Math.max(0, a), Math.min(size, end)])
        }
        const ends = [...new Set([0, size, ...seams.flat()])].sort((a, b) => a - b)
        const point = q => vertical ? [W - thick, q] : [q, H - thick]
        for (let i = 1; i < ends.length; i++) {
          const a = ends[i - 1], len = ends[i] - a, shared = seams.some(([lo, hi]) => lo <= a && hi >= ends[i])
          const gap = Math.min(4, len * .62)
          const openings = shared ? [[floor, +vertical, a + (len - gap) / 2, gap]] : b.openings
          let pos = a
          for (const [storeyNumber, face, q, width] of openings) {
            if (storeyNumber !== floor || face !== +vertical || q < pos || q + width > a + len) continue
            wall(...point(pos), q - pos, vertical)
            frame(...point(q), width, vertical, !shared && width !== 4, !shared)
            pos = q + width
          }
          wall(...point(pos), a + len - pos, vertical)
        }
      }
    }

    function divider(a, v, len, vertical = false, fraction = .55) {
      const door = Math.min(4.2, len * .33), end = (len - door) * fraction
      wall(a, v, end, vertical)
      wall(a + (vertical ? 0 : end + door), v + (vertical ? end + door : 0), len - end - door, vertical)
      frame(a + (vertical ? 0 : end), v + (vertical ? end : 0), door, vertical, false)
    }

    function access() {
      const B = (u, v, w, h, z, col, r = 0, top) => box(sx + u * span, sy + v * span, w * span, h * span, z * span, col, r * span, top)
      // Lift shaft, sliding doors, floor indicator and call button
      B(0, 0, 6.8, 6.5, 9.6, '#425463', 0, '#91a2ab')
      B(.5, 6.5, 5.8, .18, 7.9, '#24313b')
      for (let u of [.75, 3.48]) {
        B(u, 6.72, 2.53, .16, 7.5, '#bacbd1')
        B(u + .3, 6.9, .3, .08, 7.45, '#dfedef')
      }
      B(2, 6.55, 2.8, .22, 1.12, '#172530', 8.12)
      for (let i = 0; i < floor; i++) B(2.2 + i * .4, 6.82, .22, .1, .5, '#91f8bd', 8.42)
      B(6.23, 6.61, .48, .32, 1.3, '#d49b48', 3.3)
      B(.48, 6.55, 5.85, 1, .14, '#d9e3dc')
      // Cutaway stairwell, with a recessed descending flight upstairs.
      const down = floor === high
      B(8, 0, 6.7, 10, .22, '#293741')
      for (let i = 0; i < 9; i++) {
        const z = down ? .32 + i * .12 : 5.2 - i * .56
        B(8.25, 1 + i * .98, 6.2, .97, z, down ? '#715339' : wood, 0, down ? tone(oak, .56 + i * .045) : oak)
        B(8.25, 1.83 + i * .98, 6.2, .14, .09, '#ffe5ba', z)
      }
      for (let u of [8, 14.3]) {
        for (let i of [0, 4, 8]) {
          const z = down ? 1 : 5.2 - i * .56
          B(u, 1.4 + i * .98, .29, .29, 2.45, '#394954', z)
        }
        const rail = (i, r) => [sx + u * span, sy + (1.4 + i * .98) * span, ((down ? 1 : 5.2 - i * .56) + r) * span]
        poly(wood, rail(0, 2.3), rail(8, 2.3), rail(8, 2.7), rail(0, 2.7))
      }
    }
    if (high > 1) access()
    const split = Math.max(reserved + 3, H * (.43 + .04 * ((m + index) % 3)))
    const a = Math.max(high > 1 ? sx - X + 15 * span : 0, W * (.56 + .045 * ((j + t) % 3)))
    if (W - a > 5.1) {
      wall(a, .65, split - .65, true)
      divider(a, split, W - a, false, .32)
    }
    if (high > 1) divider(0, split, W > 50 ? W * .42 : a, false, .68)
    if (high === 1) {
      divider(0, split, W > 50 ? W * .42 : a, false, .65)
      if (a > 22 && W <= 50) divider(a * .52, .7, split - .7, true)
    }
    if ((floor > 1 || H > 35) && H - split > 8) {
      const cut = W * (.40 + .06 * ((index + t + j) % 4))
      divider(cut, split + .66, H - split - .66, true, .35)
    }
    if (W > 50) {
      const mid = W * .42
      if (mid > 16) wall(mid, .65, split - .65, true)
      if (a - mid > 8) divider(mid, split, a - mid, false, .48)
    }
    nearWalls()
  }
  // Cutaway: keep only exterior wall segments on the two far sides.
  function backWalls(b) {
    const H = storey - .9
    for (const left of [true, false]) {
      const start = left ? b.b : b.a, stop = start + (left ? b.h : b.w), fixed = left ? b.a : b.b
      let spans = [[start, stop]]
      for (const z of p.blocks) {
        if (z === b || z.k < floor || (z.loft && floor === 1)) continue
        if ((left ? z.a + z.w : z.b + z.h) !== fixed) continue
        const lo = left ? z.b : z.a, hi = lo + (left ? z.h : z.w)
        spans = spans.flatMap(([a, d]) => [[a, Math.min(lo, d)], [Math.max(hi, a), d]]).filter(([a, d]) => d - a > .2)
      }

      function panelAt(q, length, z, height, depth, color, cap = color) {
        const a = x + (left ? fixed : q), v = y + (left ? q : fixed)
        box(a, v, left ? depth : length, left ? length : depth, height, color, z, cap)
      }
      for (const [a, d] of spans) {
        const w = d - a
        panelAt(a, w, 0, H, .65, left ? '#ffefd4' : pale, '#fff4da')
        panelAt(a, w, 0, .72, .86, wood, oak)
        panelAt(a, w, H - .48, .55, .88, wood, '#ffe9be')
        for (const local of facadeBays(stop - start)) {
          const q = start + local
          if (q < a || q + 5 > d) continue
          const pane = (off, len, z, height, color) => panelAt(q + off, len, z, height, .85, color)
          pane(0, 5, 2.5 * verticalScale, 7.6 * verticalScale, wood)
          pane(.3, 4.4, 3.3, 6.4, '#93cddd')
          pane(.3, 4.4, 3.3, 1.25, '#78a992')
          pane(.3, 4.4, 8.8, .8, '#cee9ea')
          pane(2.3, .24, 3.3, 6.4, '#fff6df')
          pane(.3, 4.4, 7.6, .22, '#fff6df')
          panelAt(q - .28, 5.56, 2.65, .35, 1.3, '#e6c69c', '#fff7df')
        }
      }
    }
  }
  for (let [index, b] of p.blocks.entries()) {
    const a = x + b.a, v = y + b.b, w = b.w, h = b.h
    if (b.loft && floor === 1) continue
    if (b.k < floor) {
      if (n === 'S' && t === 7) {
        lowerFloors(a, v, b, 1)
        rect(a + 1, v + 1, w - 2, h - 2, '#c6b49a', storey)
        box(a + 3, v + h - 4, w - 7, 2, 2, '#547941', storey)
      } else {
        lowerFloors(a, v, b, b.k)
        rect(a, v, w, h, b.roof, storey * b.k)
      }
      continue
    }
    if (!b.loft) lowerFloors(a, v, b, floor - 1)
    c.save();
    c.translate(0, -storey * (floor - 1))
    box(a, v, w, h, 1.1, wood, -1.1, oak)
    for (let i = 1; i < h; i += 1.6) rect(a, v + i, w, .1, '#72543d63')
    for (let i = 0; i < w - 1; i += 5) rect(a + i, v + .3, 4, .45, wood)
    backWalls(b)
    // Góc ở sát tường sau, chừa khoảng trống quanh thang và cửa ra vào.
    const left = a + w - 10.6, back = v + 1.35
    if (w >= 28 && h >= 20) {
      rect(left - .7, back - .2, 10, 8.5, pale)
      if (floor === 1) {
        box(left, back, 8.4, 3.4, 1.35, cloth)
        box(left, back, 8.4, .7, 3.25, cloth)
        for (const off of [0, 7.6]) box(left + off, back, .8, 3.4, 2, cloth)
        box(left + 1.6, back + 5, 5.2, 2, 1.3, wood, 0, oak)
        box(left + 3.3, back + 5.3, 1.2, 1, .8, '#477859', 1.3)
      } else {
        box(left + .3, back, 7, 8, 1.45, wood, 0, '#f4ecdf')
        box(left + .3, back, 7, .5, 3.1, wood)
        box(left + .3, back + 3, 7, 5, .45, cloth, 1.45)
        for (const off of [.9, 4.1]) box(left + off, back + 1, 2.5, 1.55, .5, '#fcf6e9', 1.45)
      }
    } else if (w >= 18 && h >= 16) {
      const right = a + w - 5.4
      box(right, back, 4.2, 2.5, 2.7, wood, 0, oak)
      box(right + .5, back + .3, 1.7, 1.2, .15, '#f3ebd5', 2.7)
      box(right + 1.3, back + 3, 1.9, 1.9, 1.6, cloth)
      box(right + 1.3, back + 4.6, 1.9, .32, 3.1, cloth)
    }
    shell(b, index)

    c.restore()
  }
}
 inside(0,0,n,index,floorNo)
}
