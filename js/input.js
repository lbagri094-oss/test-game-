// ============================================
// INPUT HANDLER
// ============================================

export class InputHandler {
    constructor() {
        this.keys = {};
        this.swipe = { startX: 0, startY: 0, active: false };
        this.actions = [];
        this.doubleTapTimer = 0;
        this.lastTap = 0;
        this._onKeyDown = this._onKeyDown.bind(this);
        this._onKeyUp = this._onKeyUp.bind(this);
        this._onTouchStart = this._onTouchStart.bind(this);
        this._onTouchEnd = this._onTouchEnd.bind(this);
    }

    attach() {
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('touchstart', this._onTouchStart, { passive: false });
        window.addEventListener('touchend', this._onTouchEnd, { passive: false });
    }

    detach() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('touchstart', this._onTouchStart);
        window.removeEventListener('touchend', this._onTouchEnd);
    }

    _onKeyDown(e) {
        if (this.keys[e.code]) return;
        this.keys[e.code] = true;
        switch (e.code) {
            case 'ArrowLeft': case 'KeyA': this.actions.push('LEFT'); break;
            case 'ArrowRight': case 'KeyD': this.actions.push('RIGHT'); break;
            case 'Space': e.preventDefault(); this.actions.push('JUMP'); break;
            case 'ControlLeft': case 'ControlRight': e.preventDefault(); this.actions.push('SLIDE'); break;
            case 'ArrowDown': case 'KeyS': this.actions.push('SLIDE'); break;
            case 'KeyG': this.actions.push('GRAVITY'); break;
        }
    }

    _onKeyUp(e) {
        this.keys[e.code] = false;
    }

    _onTouchStart(e) {
        const t = e.touches[0];
        this.swipe.startX = t.clientX;
        this.swipe.startY = t.clientY;
        this.swipe.active = true;

        // Double tap detection for gravity
        const now = Date.now();
        if (now - this.lastTap < 300) {
            this.actions.push('GRAVITY');
            this.lastTap = 0;
        } else {
            this.lastTap = now;
        }
    }

    _onTouchEnd(e) {
        if (!this.swipe.active) return;
        this.swipe.active = false;
        const ct = e.changedTouches[0];
        const dx = ct.clientX - this.swipe.startX;
        const dy = ct.clientY - this.swipe.startY;
        const minDist = 30;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > minDist) {
            this.actions.push(dx > 0 ? 'RIGHT' : 'LEFT');
        } else if (Math.abs(dy) > minDist) {
            this.actions.push(dy < 0 ? 'JUMP' : 'SLIDE');
        }
    }

    poll() {
        const a = [...this.actions];
        this.actions.length = 0;
        return a;
    }
}
