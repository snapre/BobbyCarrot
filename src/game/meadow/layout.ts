import type { GameState } from '../types';
import { isWalkableTileId } from '../walkability';

export function boardOf(state: GameState) {
  const { cols, data } = state.tilemap;
  const walls = new Set<number>();
  const beds = new Set<number>();
  for (const e of state.entities) {
    const cell = Math.round(e.pos.y / state.tileSize) * cols + Math.round(e.pos.x / state.tileSize);
    if (e.kind === 'wall' && !e.dead) walls.add(cell);
    // Harvested carrots retain their positions in the save.
    if (e.kind === 'carrot') beds.add(cell);
  }
  const cells = data.flatMap((id, i) =>
    isWalkableTileId(id) || walls.has(i) ? [{ x: i % cols, z: Math.floor(i / cols), wall: walls.has(i) }] : [],
  );
  const xs = cells.map((cell) => cell.x);
  const zs = cells.map((cell) => cell.z);
  if (!cells.length) {
    xs.push(0, cols - 1);
    zs.push(0, state.tilemap.rows - 1);
  }
  const minX = Math.min(...xs),
    maxX = Math.max(...xs);
  const minZ = Math.min(...zs),
    maxZ = Math.max(...zs);
  function kind(x: number, z: number) {
    if (x < 0 || x >= cols) return 'grass';
    const i = z * cols + x;
    return walls.has(i) ? 'wall' : isWalkableTileId(data[i]) ? 'path' : 'grass';
  }
  return { cells, minX, maxX, minZ, maxZ, kind, planted: (x: number, z: number) => beds.has(z * cols + x) };
}
export type Board = ReturnType<typeof boardOf>;

// The play area is framed independently of the empty padding in the level file.
export function framing(board: Board, width: number, height: number, controlsHeight: number, controlsWidth: number) {
  const { minX, maxX, minZ, maxZ } = board;
  const cols = maxX - minX + 1,
    rows = maxZ - minZ + 1;
  const portrait = width / height < 0.95 || controlsHeight > 0;
  const pitch = ((rows > 11 || cols > 11 ? 50 : 44) * Math.PI) / 180;
  const tilt = Math.sin(pitch);
  const fov = portrait ? 19 : 28;
  const focal = height / (2 * Math.tan((fov * Math.PI) / 360));
  // Leave room above the far edge for the barn. Compact controls sit in
  // two rows on narrow screens, instead of along the bottom edge.
  const farY = portrait ? Math.min(height * 0.25, 124 + width * 0.094) : height * 0.135;
  const top = portrait ? farY + Math.min(49, height * 0.054) : height * 0.204;
  const bottom = Math.min(height * 0.38, Math.max(controlsHeight, height * 0.187));
  const usable = Math.max(1, width - 2 * controlsWidth);
  const pixels = Math.max(
    1,
    Math.min(
      usable / (cols + 0.88 + (usable * rows * 0.5 * Math.cos(pitch)) / focal),
      ((height - bottom - top) / ((rows + 0.23) * tilt)) * 0.975,
      height / 8.4,
    ),
  );
  const cx = (minX + maxX) * 0.5,
    cz = (minZ + maxZ) * 0.5;
  const distance = focal / pixels;
  const slope = Math.cos(pitch) / distance;
  // Project actual near and far grid edges, then shift the lens to keep both
  // outside the HUD. The lens never follows a moving player.
  const screen = (z: number) => (pixels * tilt * (z - cz)) / (1 - slope * (z - cz));
  const center = (top + height - bottom - screen(minZ - 0.5) - screen(maxZ + 0.5)) * 0.5;
  const offset = (2 * center) / height - 1;
  const ground = (y: number) => cz + (y - center) / (pixels * tilt + (y - center) * slope);
  const back = Math.min(minZ - 1.05, Math.max(minZ - rows * 0.48 - 1, ground(farY)));
  const front = Math.max(
    maxZ + 0.99,
    Math.min(maxZ + rows * 0.32 + 1, ground(portrait ? height - bottom + 7 : height * 0.884)),
  );
  const depth = front - back;
  const span = Math.max(cols + 1.9, Math.min(depth * 1.65, (0.942 * width * (1 - slope * (front - cz))) / pixels));
  return {
    cx,
    cz,
    pitch,
    tilt,
    span,
    depth,
    distance,
    fov,
    offset,
    back,
    front,
    left: cx - span / 2,
    right: cx + span / 2,
    pixels,
  };
}
export type View = ReturnType<typeof framing>;
