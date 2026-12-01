export function friendshipLevel(value) {
  return Number.isInteger(value) && value >= 1 && value <= 10 ? value : null;
}
