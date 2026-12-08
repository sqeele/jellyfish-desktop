// Jellyfish Tank – a see-through purple aquarium desklet for Cinnamon.
//
// How it works (short version):
//   * One St.DrawingArea is the whole tank. We draw on it with Cairo,
//     a bit like drawing on an HTML <canvas>.
//   * Everything is drawn in "tank units" (the width/height from the
//     settings) and then scaled to the real size of the drawing area, so
//     the picture and the swimming limits always match, on any screen.
//   * A timer runs ~30 times per second: it moves everything a little
//     (_update) and asks the area to redraw itself (_draw).
//   * Clicking the glass "taps" it: a paw print appears, ripples spread,
//     bubbles pop out and nearby jellyfish swim away.
//
// Values intended for customisation are marked with CUSTOMISE.
//
// Light on the battery: no light rays any more, and the animation runs at
// the frames per second chosen in the settings (default 20).

const Desklet = imports.ui.desklet;
const St = imports.gi.St;
const Clutter = imports.gi.Clutter;
const GLib = imports.gi.GLib;
const Settings = imports.ui.settings;
const Cairo = imports.cairo;

const CORNER = 22;            // roundness of the glass corners
const REF = 220;              // tank size the default look was designed for

// ---------------------------------------------------------------- helpers
function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// The colour picker in the settings gives "rgb(193,114,255)" or "rgba(...)".
function parseColor(str, fallback) {
    let m = /rgba?\(([^)]+)\)/.exec(str || "");
    if (!m) return fallback;
    let p = m[1].split(",").map(Number);
    return [p[0] / 255, p[1] / 255, p[2] / 255];
}

function roundedRect(cr, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    cr.newPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    cr.closePath();
}

// ---------------------------------------------------------------- liquid glass
// Apple-style "liquid glass": a mostly clear pane with a faint tint, light
// bending at the edges (a soft band just inside the rim) and a specular rim
// that catches the light at the corners.
// CUSTOMISE: tweak the numbers below to make the glass clearer or frostier

function drawGlassBody(cr, w, h, tint) {
    // faint tint, a little lighter at the top like light coming through
    let g = new Cairo.LinearGradient(0, 0, 0, h);
    g.addColorStopRGBA(0, 0.78, 0.66, 1.0, tint * 0.30);
    g.addColorStopRGBA(0.5, 0.42, 0.26, 0.78, tint * 0.42);
    g.addColorStopRGBA(1, 0.20, 0.09, 0.42, tint * 0.62);
    cr.setSource(g);
    cr.rectangle(0, 0, w, h);
    cr.fill();

    // light bending at the edges: a soft bright band just inside the rim
    for (let i = 0; i < 7; i++) {
        roundedRect(cr, 1.5 + i, 1.5 + i, w - 3 - 2 * i, h - 3 - 2 * i, CORNER - i);
        cr.setSourceRGBA(0.95, 0.88, 1.0, 0.075 * (1 - i / 7));
        cr.setLineWidth(1);
        cr.stroke();
    }
}

function drawGlassRim(cr, w, h) {
    // specular rim: brighter where the light hits (top-left and bottom-right),
    // almost invisible along the middle of the sides
    let rim = new Cairo.LinearGradient(0, 0, w, h);
    rim.addColorStopRGBA(0.00, 1, 1, 1, 0.55);
    rim.addColorStopRGBA(0.25, 1, 0.96, 1, 0.18);
    rim.addColorStopRGBA(0.50, 1, 0.96, 1, 0.06);
    rim.addColorStopRGBA(0.75, 1, 0.96, 1, 0.18);
    rim.addColorStopRGBA(1.00, 1, 1, 1, 0.45);
    roundedRect(cr, 0.75, 0.75, w - 1.5, h - 1.5, CORNER);
    cr.setSource(rim);
    cr.setLineWidth(1.5);
    cr.stroke();

    // thin darker line just inside the rim gives the glass some thickness
    roundedRect(cr, 2.2, 2.2, w - 4.4, h - 4.4, CORNER - 1.5);
    cr.setSourceRGBA(0.10, 0.03, 0.22, 0.22);
    cr.setLineWidth(1);
    cr.stroke();
}

// ---------------------------------------------------------------- creatures
class Jelly {
    constructor(tank) {
        this.baseSize = rand(14, 26);             // size before the size setting
        this.resize(tank);
        let b = this.bounds(tank);
        this.x = rand(b.left, b.right);
        this.y = rand(b.top, b.bottom);
        this.vx = 0;                              // extra push from taps
        this.phase = rand(0, Math.PI * 2);        // where in its "pulse" it is
        this.pulseSpeed = rand(1.6, 2.6);
        this.drift = rand(0, Math.PI * 2);        // slow side-to-side wander
        this.tint = rand(-0.08, 0.08);            // tiny colour variation
        this.rest = 0;                            // seconds left of "just sinking"
    }

    // Size = random base size × size setting, but never too big for the tank.
    resize(tank) {
        this.size = Math.min(this.baseSize * tank.sizeFactor, tank.maxJelly);
    }

    // Where this jelly may go so its whole body stays inside the glass.
    // (y is the bottom edge of the bell: the dome reaches ~1 × size above
    //  it and the tentacles hang up to ~1.8 × size below it.)
    bounds(tank) {
        let s = this.size, w = tank.W, h = tank.H;
        let side = s * 1.3 + 6;
        let top = s * 1.2 + 8;
        let bottom = h - 6 - s * 2.0;
        let left = side, right = w - side;
        if (right < left) left = right = w / 2;   // tank too small for this jelly:
        if (bottom < top) top = bottom = (top + bottom) / 2;  // keep it centred
        return { left: left, right: right, top: top, bottom: bottom };
    }

    update(dt, tank) {
        let speed = tank.speed;
        let k = this.size / 20;                   // bigger jellies cover more ground
        let b = this.bounds(tank);
        this.phase += dt * this.pulseSpeed * speed;
        this.drift += dt * 0.3 * speed;
        this.rest = Math.max(0, this.rest - dt * speed);

        // A jelly squeezes its bell to push itself up, then slowly sinks.
        // After bumping the top it rests (only sinks) for a few seconds.
        let push = this.rest > 0 ? 0 : Math.max(0, Math.sin(this.phase));
        if (this.y > b.bottom - 10 * k) push = Math.max(push, 0.6);  // don't sit on the sand
        this.y -= (push * 22 - 5) * k * dt * speed;
        this.x += (Math.sin(this.drift) * 6 * k + this.vx) * dt * speed;
        this.vx *= Math.pow(0.25, dt);            // the tap push fades out

        // keep the whole jellyfish inside the glass
        if (this.x < b.left) { this.x = b.left; this.vx = Math.abs(this.vx) * 0.5; }
        if (this.x > b.right) { this.x = b.right; this.vx = -Math.abs(this.vx) * 0.5; }
        if (this.y < b.top) { this.y = b.top; this.rest = rand(2, 5); }
        if (this.y > b.bottom) this.y = b.bottom;
    }
}

class Bubble {
    constructor(x, y, f) {
        this.x = x;
        this.y = y;
        this.f = f;                               // size of the tank compared to normal
        this.r = rand(1.2, 3.2) * f;
        this.speed = rand(14, 30) * f;
        this.wobble = rand(0, Math.PI * 2);
    }
    update(dt, speed) {
        this.y -= this.speed * dt * speed;
        this.wobble += dt * 4;
        this.x += Math.sin(this.wobble) * 0.3 * this.f;
    }
}

class Tap {                                       // paw print + ripples
    constructor(x, y) { this.x = x; this.y = y; this.age = 0; }
    get done() { return this.age > 1.4; }
}

// ---------------------------------------------------------------- desklet
function JellyfishTank(metadata, deskletId) {
    this._init(metadata, deskletId);
}

JellyfishTank.prototype = {
    __proto__: Desklet.Desklet.prototype,

    _init: function (metadata, deskletId) {
        Desklet.Desklet.prototype._init.call(this, metadata, deskletId);
        this.setHeader("Jellyfish Tank");

        // Values from the settings window (right-click → Configure)
        this.tankWidth = 320;
        this.tankHeight = 220;
        this.jellyCount = 5;
        this.jellySize = 1.0;
        this.autoSize = true;
        this.speed = 1.0;
        this.glassOpacity = 0.45;
        this.jellyColorStr = "rgb(200,180,255)";
        this.showBubbles = true;
        this.showSeaweed = true;
        this.fps = 20;

        this.settings = new Settings.DeskletSettings(this, metadata["uuid"], deskletId);
        let onChange = this._onSettingsChanged.bind(this);
        this.settings.bind("width", "tankWidth", onChange);
        this.settings.bind("height", "tankHeight", onChange);
        this.settings.bind("jelly-count", "jellyCount", onChange);
        this.settings.bind("jelly-size", "jellySize", onChange);
        this.settings.bind("auto-size", "autoSize", onChange);
        this.settings.bind("speed", "speed", onChange);
        this.settings.bind("glass-opacity", "glassOpacity", onChange);
        this.settings.bind("jelly-color", "jellyColorStr", onChange);
        this.settings.bind("bubbles", "showBubbles", onChange);
        this.settings.bind("seaweed", "showSeaweed", onChange);
        this.settings.bind("fps", "fps", onChange);

        this.time = 0;
        this.jellies = [];
        this.bubbles = [];
        this.taps = [];
        this.bubbleTimer = 0;

        this.area = new St.DrawingArea({ reactive: true });
        this.area.connect("repaint", (area) => this._draw(area));
        this.area.connect("button-release-event", (actor, event) => this._onClick(actor, event));
        this.setContent(this.area);

        this._onSettingsChanged();
    },

    // (Re)start the animation timer at the chosen frames per second.
    _startTimer: function () {
        if (this._timer) GLib.source_remove(this._timer);
        this._timerFps = this.fps;
        this._lastTick = GLib.get_monotonic_time();
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1000 / this.fps), () => this._tick());
    },

    _onSettingsChanged: function () {
        this.W = this.tankWidth;
        this.H = this.tankHeight;
        // envScale: how big this tank is compared to the 220 px design size.
        // It makes bubbles, seaweed and taps grow with the tank.
        this.envScale = clamp(Math.min(this.W, this.H) / REF, 0.6, 4);
        // sizeFactor: how big the jellyfish are (size setting × tank growth).
        this.sizeFactor = this.jellySize * (this.autoSize ? this.envScale : 1);
        // the biggest jelly that still fits (body is ~3.5 × size tall, ~2.6 × size wide)
        this.maxJelly = Math.max(4, Math.min((this.H - 16) / 3.3, (this.W - 14) / 2.6));

        // On HiDPI screens Cinnamon wants real pixels, so multiply by ui_scale.
        let ui = (typeof global !== "undefined" && global.ui_scale) ? global.ui_scale : 1;
        this.area.set_size(Math.round(this.W * ui), Math.round(this.H * ui));

        // the old default colour was quite pink: switch it to the new lighter lavender
        if (this.jellyColorStr === "rgb(193,114,255)") {
            this.jellyColorStr = "rgb(200,180,255)";
            this.settings.setValue("jelly-color", this.jellyColorStr);
        }
        this.jellyColor = parseColor(this.jellyColorStr, [0.78, 0.71, 1.0]);
        while (this.jellies.length < this.jellyCount) this.jellies.push(new Jelly(this));
        this.jellies.length = this.jellyCount;
        for (let j of this.jellies) {
            j.resize(this);
            j.update(0, this);                    // move back inside if needed
        }
        if (!this.showBubbles) this.bubbles = [];
        if (this._timerFps !== this.fps) this._startTimer();
        this.area.queue_repaint();
    },

    on_desklet_removed: function () {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
        if (this.settings) this.settings.finalize();
    },

    // --------------------------------------------------------- animation
    _tick: function () {
        let now = GLib.get_monotonic_time();
        let dt = Math.min((now - this._lastTick) / 1e6, 0.1);   // seconds
        this._lastTick = now;
        this._update(dt);
        this.area.queue_repaint();
        return GLib.SOURCE_CONTINUE;
    },

    _update: function (dt) {
        let w = this.W, h = this.H, f = this.envScale;
        this.time += dt * this.speed;

        for (let j of this.jellies) j.update(dt, this);

        if (this.showBubbles) {
            // a little stream of bubbles from the bottom
            this.bubbleTimer -= dt * this.speed;
            if (this.bubbleTimer <= 0) {
                this.bubbleTimer = rand(0.15, 0.6);   // CUSTOMISE: smaller = more bubbles
                this.bubbles.push(new Bubble(w * 0.82 + rand(-4, 4) * f, h - 8 * f, f));
            }
        }
        for (let b of this.bubbles) b.update(dt, this.speed);
        this.bubbles = this.bubbles.filter(b => b.y > -10 * f);

        for (let t of this.taps) t.age += dt;
        this.taps = this.taps.filter(t => !t.done);
    },

    _onClick: function (actor, event) {
        if (event.get_button() !== 1) return Clutter.EVENT_PROPAGATE;
        let [stageX, stageY] = event.get_coords();
        let [ok, ax, ay] = actor.transform_stage_point(stageX, stageY);
        if (!ok) return Clutter.EVENT_PROPAGATE;
        // from screen pixels to tank units
        let aw = actor.get_width() || this.W, ah = actor.get_height() || this.H;
        let x = ax * this.W / aw, y = ay * this.H / ah;
        let f = this.envScale;

        this.taps.push(new Tap(x, y));
        for (let i = 0; i < 6; i++) this.bubbles.push(new Bubble(x + rand(-8, 8) * f, y + rand(-4, 6) * f, f));
        // jellyfish near the tap get startled and swim away sideways
        let reach = 90 * f;
        for (let j of this.jellies) {
            let dx = j.x - x, dy = j.y - y;
            let dist = Math.hypot(dx, dy);
            if (dist < reach) {
                j.vx += (dx >= 0 ? 1 : -1) * (reach - dist) * 1.2;
                j.phase = Math.PI / 2;              // instant squeeze = quick jump up
                j.rest = 0;
            }
        }
        return Clutter.EVENT_PROPAGATE;
    },

    // --------------------------------------------------------- drawing
    _draw: function (area) {
        let cr = area.get_context();
        let [sw, sh] = area.get_surface_size();
        let w = this.W, h = this.H;

        // draw in tank units, stretched to whatever size the area really has
        cr.save();
        cr.scale(sw / w, sh / h);

        // everything inside the glass is clipped to the rounded shape
        cr.save();
        roundedRect(cr, 0, 0, w, h, CORNER);
        cr.clip();

        drawGlassBody(cr, w, h, this.glassOpacity);
        if (this.showSeaweed) this._drawSeaweed(cr, w, h);
        // smaller (= further away) jellies first, so big ones are in front
        let sorted = this.jellies.slice().sort((a, b) => a.size - b.size);
        for (let j of sorted) this._drawJelly(cr, j);
        this._drawBubbles(cr);
        for (let t of this.taps) this._drawTap(cr, t);

        cr.restore();
        drawGlassRim(cr, w, h);
        cr.restore();

        cr.$dispose();
    },



    _drawSeaweed: function (cr, w, h) {
        let f = this.envScale;
        cr.setLineCap(Cairo.LineCap.ROUND);
        let strands = [[0.08, 0.55], [0.13, 0.4], [0.88, 0.5], [0.93, 0.32]];
        for (let i = 0; i < strands.length; i++) {
            let [fx, fh] = strands[i];
            let baseX = w * fx, len = h * fh;
            cr.newPath();
            cr.moveTo(baseX, h);
            for (let s = 1; s <= 10; s++) {
                let t = s / 10;
                let sway = Math.sin(this.time * 1.2 + i + t * 3) * 7 * f * t;
                cr.lineTo(baseX + sway, h - len * t);
            }
            cr.setLineWidth((5 - i % 2) * f);
            cr.setSourceRGBA(0.42, 0.28, 0.85, 0.45);
            cr.stroke();
        }
    },


    // Line-art jellyfish "soft bell": a closed dome whose sides curve gently
    // into a soft bottom, plus 3 swaying tentacles. One colour, thick round
    // lines, no sharp points. Only outlines, so it is very light.
    _drawJelly: function (cr, j) {
        let c = this.jellyColor.map((v, i) => clamp(v + (i === 0 ? j.tint : -j.tint) * 0.5, 0, 1));
        let squeeze = Math.max(0, Math.sin(j.phase));   // 0 = relaxed, 1 = squeezed
        let s = j.size;
        let k = s / 20;                                 // lines grow with the jelly
        let bw = s * (1 - 0.12 * squeeze);              // bell half-width
        let bh = s * (0.85 + 0.12 * squeeze);           // bell height

        cr.save();
        cr.translate(j.x, j.y);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        cr.setSourceRGBA(c[0], c[1], c[2], 0.95);
        cr.setLineWidth(Math.max(1.5, 2.8 * k));       // CUSTOMISE: thicker/thinner lines

        // tentacles: each one is a single smooth S-curve that sways
        let len = s * 1.4, y0 = bh * 0.2;
        for (let n = -1; n <= 1; n++) {
            let x0 = n * bw * 0.45;
            let sway = Math.sin(j.phase * 1.3 + (n + 1) * 1.7) * 4 * k;
            cr.newPath();
            cr.moveTo(x0, y0);
            cr.curveTo(x0 + sway, y0 + len * 0.33, x0 - sway, y0 + len * 0.66, x0 + sway * 0.4, y0 + len);
            cr.stroke();
        }

        // the bell: round top, then the sides curve softly into the bottom
        cr.newPath();
        cr.save();
        cr.scale(1, bh / bw);
        cr.arc(0, 0, bw, Math.PI, 2 * Math.PI);         // top half of a circle, squashed to bh
        cr.restore();
        cr.curveTo(bw, bh * 0.2, bw * 0.8, bh * 0.26, bw * 0.55, bh * 0.2);
        cr.curveTo(bw * 0.25, bh * 0.12, -bw * 0.25, bh * 0.12, -bw * 0.55, bh * 0.2);
        cr.curveTo(-bw * 0.8, bh * 0.26, -bw, bh * 0.2, -bw, 0);
        cr.closePath();
        cr.stroke();

        cr.restore();
    },

    _drawBubbles: function (cr) {
        for (let b of this.bubbles) {
            cr.setLineWidth(b.f);
            cr.newPath();
            cr.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            cr.setSourceRGBA(1, 1, 1, 0.12);
            cr.fillPreserve();
            cr.setSourceRGBA(1, 0.92, 1, 0.55);
            cr.stroke();
            cr.newPath();
            cr.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2);
            cr.setSourceRGBA(1, 1, 1, 0.8);
            cr.fill();
        }
    },

    _drawTap: function (cr, t) {
        let f = this.envScale;
        let fade = Math.max(0, 1 - t.age / 1.4);
        // ripples
        cr.setLineWidth(1.5 * f);
        for (let r = 0; r < 2; r++) {
            let radius = (6 + t.age * 60 - r * 14) * f;
            if (radius <= 0) continue;
            cr.newPath();
            cr.arc(t.x, t.y, radius, 0, Math.PI * 2);
            cr.setSourceRGBA(1, 0.85, 1, 0.45 * fade);
            cr.stroke();
        }
        // paw print (fades away)
        let paw = [[0, 4, 6.5, 5.5], [-6.5, -4, 2.6, 3.2], [-2.3, -8, 2.6, 3.2], [2.3, -8, 2.6, 3.2], [6.5, -4, 2.6, 3.2]];
        cr.setSourceRGBA(1, 0.83, 0.96, 0.85 * fade);
        for (let [px, py, rx, ry] of paw) {
            cr.save();
            cr.translate(t.x + px * f, t.y + py * f);
            cr.scale(rx * f, ry * f);
            cr.newPath();
            cr.arc(0, 0, 1, 0, Math.PI * 2);
            cr.restore();
            cr.fill();
        }
    },

};

function main(metadata, deskletId) {
    return new JellyfishTank(metadata, deskletId);
}
