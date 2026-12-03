export const gameCardDeleteWidth = 82;
const touchSlop = 10;

export class GameCardGestures {
  revealed = false;
  private startX = 0;
  private startY = 0;
  private moved = false;
  private previewStarted = false;

  startTouch(x: number, y: number) {
    this.startX = x;
    this.startY = y;
    this.moved = false;
    this.previewStarted = false;
  }

  shouldSwipe(x: number, y: number, deletable: boolean) {
    const dx = x - this.startX;
    const dy = y - this.startY;
    this.moved ||= Math.hypot(dx, dy) > touchSlop;
    return (
      deletable &&
      !this.previewStarted &&
      (dx < -touchSlop || (this.revealed && dx > touchSlop)) &&
      Math.abs(dx) > Math.abs(dy)
    );
  }

  canPress() {
    return !this.moved && !this.previewStarted;
  }

  beginPreview() {
    if (!this.canPress()) return false;
    this.previewStarted = true;
    return true;
  }

  closeSwipe() {
    this.revealed = false;
  }

  get restingTranslation() {
    return this.revealed ? -gameCardDeleteWidth : 0;
  }

  translationAt(x: number) {
    const offset = this.restingTranslation + x - this.startX;
    return Math.max(-gameCardDeleteWidth, Math.min(0, offset));
  }

  settleSwipe(x: number) {
    this.revealed = this.translationAt(x) <= -gameCardDeleteWidth / 2;
    return this.restingTranslation;
  }
}
