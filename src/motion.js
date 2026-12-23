// Which way the phone is held, from gravity. Works even when Android's auto-rotate is off.
/** cb({ turn, lean, flat }): turn is 0, 90, -90 or 180 clockwise degrees that make things upright; lean is degrees off level. */
export function watchTurn(cb) {
  let turn = 0;
  const on = e => {
    const g = e.accelerationIncludingGravity;
    if (g?.x == null) return;
    const flat = Math.hypot(g.x, g.y) < 4;
    const a = Math.atan2(g.x, g.y) * 180 / Math.PI - (screen.orientation?.angle || 0);
    const near = Math.round(a / 90) * 90;
    // Switch only when clearly past the corner, so the picture does not flip back and forth at 45 degrees.
    if (!flat && Math.abs(a - near) < 32) turn = ((near + 540) % 360) - 180 || 0;
    if (turn === -180) turn = 180;
    cb({ turn, lean: a - near, flat });
  };
  addEventListener('devicemotion', on);
  return () => removeEventListener('devicemotion', on);
}
/** Copy of a video frame, rotated so the scene is upright. */
export function uprightFrame(video, turn) {
  const w = video.videoWidth, h = video.videoHeight, side = Math.abs(turn) === 90;
  const c = document.createElement('canvas'); c.width = side ? h : w; c.height = side ? w : h;
  const x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate(-turn * Math.PI / 180); x.drawImage(video, -w / 2, -h / 2);
  return c;
}
