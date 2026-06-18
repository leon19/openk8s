export interface KeyEvent {
  name: string;
  shift?: boolean;
  ctrl?: boolean;
  sequence?: string;
}

export function isUp(key: KeyEvent): boolean {
  return key.name === "up" || key.name === "k";
}

export function isDown(key: KeyEvent): boolean {
  return key.name === "down" || key.name === "j";
}

export function isSlash(key: KeyEvent): boolean {
  return key.sequence === "/" || key.name === "slash";
}
