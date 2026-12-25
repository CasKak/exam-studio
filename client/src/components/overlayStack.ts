// Lightweight LIFO overlay stack so pressing Escape only closes the topmost modal or lightbox.
const stack: symbol[] = [];

export function pushOverlay(id: symbol): void {
  const idx = stack.indexOf(id);
  if (idx !== -1) stack.splice(idx, 1);
  stack.push(id);
}

export function popOverlay(id: symbol): void {
  const idx = stack.indexOf(id);
  if (idx !== -1) stack.splice(idx, 1);
}

export function isTopOverlay(id: symbol): boolean {
  return stack.length > 0 && stack[stack.length - 1] === id;
}
