const wharfU = -1484, wharfV = 476 * .53
// Orthographic camera frame shared by both lighting passes and the picking mask.
const quayBox = {x: wharfU - 424, y: wharfV - 269, width: 840, height: 500}
function glide(x) {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x)
}

function shipPose(t) {
  let a = -460, b = 1154, angle = 0, speed = 0
  if (t > 0 && t < 4.8) {
    b += 239 * glide(t / 4.8);
    speed = -Math.sin(Math.PI * t / 4.8) * .48
  } else if (t >= 4.8 && t < 8) {
    let k = (t - 4.8) / 3.2
    angle = Math.PI * glide(k)
    a += 19 * Math.sin(angle);
    b = 1393 + 17 * Math.sin(2 * angle)
  } else if (t >= 8 && t < 15.2) {
    angle = Math.PI
    const k = (t - 8) / 7.2
    b = 1393 + 1160 * k * k * (2 - k);
    speed = Math.min(1, 3 * k)
  } else if (t >= 15.2) {
    const k = Math.max(0, (24.6 - t) / 9.4)
    b = 1154 + 1399 * k * k * (2 - k);
    speed = Math.min(1, 3 * k)
  }
  return {a, b, u: a - b, v: (a + b) * .53, angle, speed}
}

function reflections(ms) {
  if (!visibleAt(wharfU, wharfV, 405)) return
  const t = ms / 1000
  c.fillStyle = '#d3f7f2'
  for (let i = 0; i < 100; i++) {
    const rim = i % 2 ? 15 : -37
    const a = rim + (i % 2 ? 1 : -1) * (1 + i % 7 * .86) + Math.sin(t + i * .5), b = 82 + (i * 53) % 177
    const q = (Math.cos(i * 9 + t * 2) + 1) / 2
    c.globalAlpha = (.09 + .26 * q) * (1 - .5 * (worldLight?.night ?? 0))
    c.fillRect(wharfU + a - b, wharfV + .53 * (a + b), 1 + q * 5, .86)
  }
  c.globalAlpha = 1
}

function drawShip(ms) {
  const {u, v, angle, speed} = shipPose(runTime)
  if (!visibleAt(u, v, 202) || u <= -2900) return
  const opacity = glide((u + 2900) / 185)
  const time = ms * .001
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const loc = (x, y, z = 0) => {
    let a = x * cos + y * sin, b = x * sin - y * cos
    return [u + a - b, v + .53 * (a + b) - z * 1.2]
  }
  const frame = Math.round(angle * 48 / Math.PI)
  const im = portArt[frame === 0 ? 2 : frame === 48 ? 3 : 4]
  if (!im.naturalWidth) return
  c.save();
  c.globalAlpha = opacity
  const bob = Math.sin(time * 1.37) * .83 + .35 * Math.cos(time * .73)
  const tip = loc(0, 72), tail = loc(0, -73)
  c.fillStyle = '#0e3a4571';
  c.beginPath()
  for (const [x, y] of [[0, 88], [-17, 61], [-24, 7], [-19, -68], [-8, -84], [12, -82], [24, -50], [24, 19], [14, 70]]) {
    const a = loc(x, y);
    c.lineTo(a[0] + 6, a[1] + 6)
  }
  c.closePath();
  c.fill()
  c.strokeStyle = '#a4d5cb7a';
  c.lineWidth = 1.6
  c.beginPath();
  c.moveTo(...tip);
  c.lineTo(...loc(18, 49));
  c.lineTo(...loc(23, 6));
  c.lineTo(...loc(18, -62));
  c.lineTo(...tail);
  c.stroke()
  const q = Math.abs(speed)
  c.fillStyle = '#cdeee7'
  for (let i = 0; i < 64; i++) {
    const y = -73 + ((i * 11.27 + Math.sin(i + time) * 2) % 144), x = (i % 2 ? 1 : -1) * (23 - Math.pow(Math.abs(y) / 74, 3) * 8 + Math.sin(i * 3.2) * 2.5)
    const p = loc(x, y)
    c.globalAlpha = opacity * (.1 + (1 + Math.sin(i * 3.1 + time * 2)) * .13)
    c.fillRect(...p, 3 + Math.sin(i * 15.7) * 2, 1)
  }
  if (q > .01) {
    for (let i = 0; i < 138; i++) {
      const f = (time * 1.18 + i * .618) % 1, edge = i % 2 ? 1 : -1
      const a = (16 + f * 42 * q) * edge + 10 * Math.sin(i * 2.1), b = -Math.sign(speed) * (54 + f * 154 * q)
      const [x, y] = loc(a, b)
      c.globalAlpha = opacity * (.24 + .32 * Math.abs(Math.sin(i * .9))) * (1 - f) * q
      c.beginPath();
      c.ellipse(x, y, 1 + 4.5 * f, 1.3 + f, .1, 0, 7);
      c.fill()
    }
  }
  c.globalAlpha = opacity
  if (frame === 0 || frame === 48) c.drawImage(im, u - 144, v - 165 + bob, 288, 240)
  else c.drawImage(im, ((frame - 1) % 8) * 288, Math.floor((frame - 1) / 8) * 240, 288, 240, u - 144, v - 165 + bob, 288, 240)
  if (!underway) {
    c.lineWidth = .76;
    c.strokeStyle = '#63472b'
    for (const k of [-1, 1]) {
      const [x, y] = loc(-16, 55 * k, 19)
      const a = loc(-36, 75 * k, 10)
      c.beginPath();
      c.moveTo(x, y + bob);
      c.quadraticCurveTo((x + a[0]) / 2, (y + a[1]) / 2 + 5, ...a);
      c.stroke()
    }
  }
  const [sx, sy] = loc(0, -6, 66)
  for (let j = 0; j < 17; j++) {
    const p = (time * (.29 + .07 * q) + j / 17) % 1
    const x = sx + (24 + q * 20) * p + Math.sin(j + .75 * time) * p * 7 - speed * p * 45 * (sin + cos)
    const y = sy + bob - p * 55 + Math.sin(j * 7.58) * 5 * p - speed * p * 26 * (sin - cos)
    const radius = 3 + p * 14
    c.fillStyle = j % 2 ? '#535558' : '#adb1ae';
    c.globalAlpha = opacity * (1 - p) * (.21 + .17 * q)
    c.beginPath();
    c.arc(x, y, radius, 0, 7);
    c.fill()
  }
  const lantern = worldLight?.ship ?? Number(phase === 2 || phase === 3)
  if (lantern) for (const k of [-1, 1]) {
    const [x, y] = loc(19 * k, 15, 43)
    c.globalAlpha = opacity * lantern;
    c.fillStyle = '#ffdf78';
    c.shadowColor = '#ffe896';
    c.shadowBlur = 11
    c.beginPath();
    c.arc(x, y + bob, 3, 0, 7);
    c.fill()
  }
  c.restore()
}
