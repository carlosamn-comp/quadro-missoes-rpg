export function getLevelTitle(level: number): string {
  if (level >= 5) {
    return 'Lenda';
  }
  if (level >= 3) {
    return 'Herói';
  }
  if (level >= 2) {
    return 'Aventureiro';
  }
  return 'Recruta';
}
