// Extremes of visible pixels per row and column, measured once at load.
export function outline(w: number, h: number) {
  const left = new Int32Array(h).fill(w),
    right = new Int32Array(h);
  const top = new Int32Array(w).fill(h),
    bottom = new Int32Array(w);
  return { left, right, top, bottom };
}

export type Obstacle = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
export function separation(
  shape: ReturnType<typeof outline> | undefined,
  image: Obstacle,
  rect: Obstacle,
  width: number,
  height: number,
  visible: Obstacle = image,
) {
  const { left, top, right, bottom } = image;
  if (
    rect.right <= left ||
    rect.left >= right ||
    rect.bottom <= top ||
    rect.top >= bottom
  )
    return;
  let l = left,
    r = right,
    t = top,
    b = bottom;
  if (shape) {
    const sx = (right - left) / shape.top.length,
      sy = (bottom - top) / shape.left.length;
    let minX = shape.top.length,
      maxX = 0,
      minY = shape.left.length,
      maxY = 0;
    const rowEnd = Math.min(
      shape.left.length,
      Math.ceil((rect.bottom - top) / sy),
    );
    for (
      let row = Math.max(0, Math.floor((rect.top - top) / sy));
      row < rowEnd;
      row++
    ) {
      minX = Math.min(minX, shape.left[row]);
      maxX = Math.max(maxX, shape.right[row]);
    }
    l = left + minX * sx;
    r = left + maxX * sx;
    if (l >= rect.right || r <= rect.left || l >= r) return;
    const colEnd = Math.min(
      shape.top.length,
      Math.ceil((rect.right - left) / sx),
    );
    for (
      let col = Math.max(0, Math.floor((rect.left - left) / sx));
      col < colEnd;
      col++
    ) {
      minY = Math.min(minY, shape.top[col]);
      maxY = Math.max(maxY, shape.bottom[col]);
    }
    t = top + minY * sy;
    b = top + maxY * sy;
    if (t >= rect.bottom || b <= rect.top || t >= b) return;
  }
  // Resolve along the nearest available face, even when the dock moves.
  return [
    { x: rect.left - r, y: 0 },
    { x: rect.right - l, y: 0 },
    { x: 0, y: rect.top - b },
    { x: 0, y: rect.bottom - t },
  ]
    .filter(
      (d) =>
        visible.left + d.x >= -0.001 &&
        visible.right + d.x <= width + 0.001 &&
        visible.top + d.y >= -0.001 &&
        visible.bottom + d.y <= height + 0.001,
    )
    .sort((a, b) => Math.abs(a.x + a.y) - Math.abs(b.x + b.y))[0];
}
