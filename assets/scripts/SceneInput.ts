import { input, Input, EventTouch } from 'cc';
import type { Point } from './BattleMap';
import type { Entry } from './Entry';

export type Hit = Point & {
    w: number;
    h: number;
    run: () => void;
    hud?: boolean;
    horizontal?: (dx: number) => void;
    swipe?: (dy: number) => void;
};
const inside = (a: Point, b: Point, w: number, h: number) =>
    Math.abs(a.x - b.x) <= w / 2 && Math.abs(a.y - b.y) <= h / 2;

export class SceneInput {
    constructor(private readonly scene: Entry) {}
    private press?: Hit;
    private horizontalDrag = false;
    private held = false;
    pressed(x: number, y: number) {
        return this.held && this.press?.x === x && this.press.y === y;
    }
    private finger = -1;
    private src = -1;
    selected = -1;
    drag?: Point;
    private origin: Point = { x: 0, y: 0 };

    get target() {
        return this.drag ?? (this.finger !== -1 && !this.press ? this.origin : undefined);
    }
    attach() {
        // Creator's web template only sets the legacy -ms-touch-action property.
        const canvas = typeof document !== 'undefined' && document.getElementById?.('GameCanvas');
        if (canvas && canvas.style) canvas.style.touchAction = 'none';
        input.on(Input.EventType.TOUCH_START, this.down, this);
        input.on(Input.EventType.TOUCH_MOVE, this.move, this);
        input.on(Input.EventType.TOUCH_END, this.up, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.cancelFinger, this);
    }
    detach() {
        input.off(Input.EventType.TOUCH_START, this.down, this);
        input.off(Input.EventType.TOUCH_MOVE, this.move, this);
        input.off(Input.EventType.TOUCH_END, this.up, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.cancelFinger, this);
    }
    private point(e: EventTouch) {
        const v = e.getUILocation();
        return {
            x: (v.x - this.scene.offset.x) / this.scene.scale,
            y: (this.scene.offset.y - v.y) / this.scene.scale,
        };
    }
    at(v: Point) {
        if (this.scene.page !== 'battle' || !this.scene.b.active || this.scene.confirm) return -1;
        const x = (v.x - this.scene.mapOffset.x) / this.scene.mapScale,
            y = (v.y - this.scene.mapOffset.y) / this.scene.mapScale;
        const { map, slots } = this.scene.b.fieldMap;
        const contains = (p: Point & { radius: number }) => (x - p.x) ** 2 + (y - p.y) ** 2 <= p.radius ** 2;
        const slot = slots.findIndex(contains);
        if (slot >= 0) return slot;
        for (let i = this.scene.b.field; i < this.scene.b.slots.length; i++) {
            // Leave a gap between adjacent cards even with the extra margin.
            const occupied = this.scene.b.slots[i];
            if (inside(v, this.scene.slot(i), occupied ? 132 : 116, occupied ? 134 : 122)) return i;
        }
        if (x < 0 || y < 0 || x > map.size.width || y > map.size.height) return -1;

        // The helmet and nameplate extend beyond the circular base. Exact hits above
        // always win. Resolve overlapping artwork by distance, never by merge value.
        let nearest = -1,
            distance = Infinity;
        for (let i = 0; i < slots.length; i++) {
            if (!this.scene.b.slots[i]) continue;
            const p = slots[i],
                dx = x - p.x,
                dy = y - p.y;
            if (Math.abs(dx) > 1.1 * p.radius || dy < -1.25 * p.radius || dy > 1.1 * p.radius) continue;
            const d = dx * dx + dy * dy;
            if (d < distance) {
                nearest = i;
                distance = d;
            }
        }
        // Any template circle left here is disabled for this stage.
        if (
            nearest < 0 ||
            map.slots.some(contains) ||
            this.scene.b.fieldMap.roads.some((r) => r.clearance({ x, y }) <= map.path.width / 2)
        )
            return -1;
        return nearest;
    }
    cancel() {
        this.finger = -1;
        this.held = false;
        this.press = undefined;
        this.drag = undefined;
        this.src = this.selected = -1;
    }
    private cancelFinger(e: EventTouch) {
        if (this.finger === (e.getID() ?? 0)) {
            this.cancel();
            this.scene.render();
        }
    }
    private down(e: EventTouch) {
        if (this.finger !== -1 || this.scene.hidden || this.scene.checking) return;
        this.finger = e.getID() ?? 0;
        const v = (this.origin = this.point(e));
        this.horizontalDrag = false;
        this.press = this.scene.hits.find((h) => inside(h, v, h.w, h.h));
        if (this.press?.hud) {
            this.held = true;
            this.scene.render();
        } else if (!this.press) {
            const i = this.at(v);
            this.src = i >= 0 && this.scene.b.slots[i] ? i : -1;
            if (this.selected >= 0 && i >= 0) this.scene.render();
        }
    }
    private move(e: EventTouch) {
        if (this.finger !== (e.getID() ?? 0)) return;
        const v = this.point(e);
        if (this.press?.horizontal) {
            const dx = v.x - this.origin.x;
            if (Math.abs(dx) > 6) this.horizontalDrag = true;
            if (this.horizontalDrag) this.press.horizontal(dx);
            return;
        }
        if (this.press?.swipe) {
            this.press.swipe(this.origin.y - v.y);
            return;
        }
        if (this.press?.hud) {
            const held = inside(this.press, v, this.press.w, this.press.h);
            if (this.held !== held) {
                this.held = held;
                this.scene.render();
            }
            return;
        }
        if (this.src < 0) return;
        if (!inside(v, this.origin, 22, 22) || this.drag) {
            // Small movements within the second tapped hero must not reverse the selection.
            if (!this.drag && this.selected >= 0 && this.selected !== this.src && this.at(v) === this.src)
                return;
            this.drag = v;
            this.selected = this.src;
            this.scene.render();
        }
    }
    private up(e: EventTouch) {
        if (this.finger !== (e.getID() ?? 0)) return;
        const v = this.point(e),
            target = this.at(v),
            button = this.press;
        // Fast swipes can arrive as START + END without an intermediate MOVE.
        const original = this.src;
        const dragged =
            !!this.drag || (original >= 0 && target !== original && !inside(v, this.origin, 22, 22));
        const from = dragged ? original : this.selected;
        this.finger = -1;
        this.src = -1;
        this.held = false;
        this.press = undefined;
        this.drag = undefined;
        if (button) {
            if (button.horizontal && (this.horizontalDrag || Math.abs(v.x - this.origin.x) > 6))
                button.horizontal(v.x - this.origin.x);
            else if (button.swipe) button.swipe(this.origin.y - v.y);
            else if (inside(button, v, button.w, button.h)) button.run();
        } else if (target >= 0 && from >= 0 && (dragged || target === this.at(this.origin))) {
            this.scene.flow.moveHero(from, target);
        } else this.selected = target === original ? original : -1;
        this.scene.render();
    }
}
