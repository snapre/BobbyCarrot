import type { SoundEffect } from './audio';

export function soundForGameEvent(event: string): SoundEffect | null {
  if (event === 'Carrot +1') return 'collect';
  if (event.startsWith('Key ')) return 'key';
  if (event.startsWith('Unlock ')) return 'unlock';
  if (event === 'Channel opened!') return 'open';
  if (event === 'Conveyor button toggled' || event === 'Stone button toggled') return 'button';
  if (event === 'stone changed' || event === 'stoneAngle changed') return 'stone';
  // "Trap pressed" repeats every frame. Arming happens just once when leaving.
  if (event === 'Trap armed') return 'armed';
  if (event === 'Hit trap') return 'die';
  if (event === 'Goal reached' || event === 'Level complete!') return 'win';
  return null;
}
