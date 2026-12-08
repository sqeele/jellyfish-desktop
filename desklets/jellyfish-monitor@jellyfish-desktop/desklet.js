// Jellyfish Monitor – clock + system stats in the same liquid glass as the
// Jellyfish Tank and Jellyfish Tasks desklets.
//
// The glass is drawn once (it only redraws when a setting changes). The
// numbers are plain St labels, refreshed every couple of seconds by reading
// small files in /proc and /sys, so it costs next to nothing.
//
// Values intended for customisation are marked with CUSTOMISE.

const Desklet = imports.ui.desklet;
const St = imports.gi.St;
const Clutter = imports.gi.Clutter;
const GLib = imports.gi.GLib;
const Gio = imports.gi.Gio;
const Settings = imports.ui.settings;
const Cairo = imports.cairo;

// ---------------------------------------------------------------- text styles
// CUSTOMISE: change these to restyle the text
const SHADOW = "text-shadow: 0px 1px 4px rgba(15,5,35,0.9);";
const CLOCK = "color: #F1ECFF; font-size: 38pt; font-weight: 300;" + SHADOW;
const DATE = "color: #C8B4FF; font-size: 10.5pt; font-weight: bold; margin-bottom: 14px;" + SHADOW;
const NAME = "color: rgba(235,228,255,0.95); font-size: 10pt; font-weight: bold;" + SHADOW;
const VALUE = "color: #C8B4FF; font-size: 10pt; font-weight: bold;" + SHADOW;
const FOOT = "color: rgba(200,188,240,0.9); font-size: 9pt; font-weight: bold;" + SHADOW;
const TRACK = "height: 7px; border-radius: 4px; background-color: rgba(200,180,255,0.16);" +
    "margin-top: 6px; margin-bottom: 12px;";

const FRAME_MS = 33;          // only used while a paw print fades
const CORNER = 22;            // roundness of the glass corners
const REF = 220;
const PAD_X = 24;             // left/right padding inside the glass

// ---------------------------------------------------------------- helpers
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function parseColor(str, fallback) {
    let m = /rgba?\(([^)]+)\)/.exec(str || "");
    if (!m) return fallback;
    let p = m[1].split(",").map(Number);
    return [p[0], p[1], p[2]];
}

function readFile(path) {
    try {
        let [ok, bytes] = GLib.file_get_contents(path);
        if (!ok) return null;
        if (typeof TextDecoder !== "undefined") return new TextDecoder().decode(bytes);
        return imports.byteArray.toString(bytes);
    } catch (e) {
        return null;
    }
}

function listDir(path) {
    let names = [];
    try {
        let en = Gio.File.new_for_path(path).enumerate_children("standard::name", 0, null);
        let info;
        while ((info = en.next_file(null)) !== null) names.push(info.get_name());
        en.close(null);
    } catch (e) { }
    return names.sort();
}

function gb(kb) { return (kb / 1048576).toFixed(1); }

function speed(bytesPerSec) {
    if (bytesPerSec >= 1048576) return (bytesPerSec / 1048576).toFixed(1) + " MB/s";
    if (bytesPerSec >= 1024) return Math.round(bytesPerSec / 1024) + " KB/s";
    return Math.round(bytesPerSec) + " B/s";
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
// exactly the same glass as Jellyfish Tasks
function drawGlassBody(cr, w, h, tint) {
    let g = new Cairo.LinearGradient(0, 0, 0, h);
    g.addColorStopRGBA(0, 0.78, 0.66, 1.0, tint * 0.30);
    g.addColorStopRGBA(0.5, 0.42, 0.26, 0.78, tint * 0.42);
    g.addColorStopRGBA(1, 0.20, 0.09, 0.42, tint * 0.62);
    cr.setSource(g);
    cr.rectangle(0, 0, w, h);
    cr.fill();
    for (let i = 0; i < 7; i++) {
        roundedRect(cr, 1.5 + i, 1.5 + i, w - 3 - 2 * i, h - 3 - 2 * i, CORNER - i);
        cr.setSourceRGBA(0.95, 0.88, 1.0, 0.075 * (1 - i / 7));
        cr.setLineWidth(1);
        cr.stroke();
    }
}

function drawGlassRim(cr, w, h) {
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
    roundedRect(cr, 2.2, 2.2, w - 4.4, h - 4.4, CORNER - 1.5);
    cr.setSourceRGBA(0.10, 0.03, 0.22, 0.22);
    cr.setLineWidth(1);
    cr.stroke();
}

class Tap {                                       // paw print + ripples
    constructor(x, y) { this.x = x; this.y = y; this.age = 0; }
    get done() { return this.age > 1.4; }
}

// ---------------------------------------------------------------- system readers
const Stats = {
    _cpuPrev: null,
    _netPrev: null,
    _battery: undefined,
    _tempPath: undefined,

    cpu() {                                       // % busy since last call
        let line = (readFile("/proc/stat") || "").split("\n")[0];
        let n = line.trim().split(/\s+/).slice(1).map(Number);
        if (n.length < 4 || n.some(isNaN)) return null;
        let idle = n[3] + (n[4] || 0), total = n.reduce((a, b) => a + b, 0);
        let prev = this._cpuPrev;
        this._cpuPrev = [idle, total];
        if (!prev || total === prev[1]) return null;
        return clamp(100 * (1 - (idle - prev[0]) / (total - prev[1])), 0, 100);
    },

    memory() {                                    // [used kB, total kB]
        let txt = readFile("/proc/meminfo") || "";
        let get = k => { let m = new RegExp("^" + k + ":\\s+(\\d+)", "m").exec(txt); return m ? +m[1] : null; };
        let total = get("MemTotal"), avail = get("MemAvailable");
        return total && avail !== null ? [total - avail, total] : null;
    },

    battery() {                                   // [percent, status] or null
        if (this._battery === undefined)
            this._battery = listDir("/sys/class/power_supply").find(n => /^BAT/.test(n)) || null;
        if (!this._battery) return null;
        let base = "/sys/class/power_supply/" + this._battery + "/";
        let cap = parseInt(readFile(base + "capacity"));
        if (isNaN(cap)) return null;
        return [cap, (readFile(base + "status") || "").trim()];
    },

    disk() {                                      // [used bytes, size bytes]
        try {
            let info = Gio.File.new_for_path("/").query_filesystem_info("filesystem::size,filesystem::free", null);
            let size = info.get_attribute_uint64("filesystem::size");
            let free = info.get_attribute_uint64("filesystem::free");
            return size ? [size - free, size] : null;
        } catch (e) { return null; }
    },

    temp() {                                      // °C of the CPU, or null
        if (this._tempPath === undefined) this._tempPath = this._findTemp();
        if (!this._tempPath) return null;
        let v = parseInt(readFile(this._tempPath));
        return isNaN(v) ? null : v / 1000;
    },

    _findTemp() {
        let want = ["coretemp", "k10temp", "zenpower", "cpu_thermal", "acpitz"];
        let hw = listDir("/sys/class/hwmon").map(d => {
            let base = "/sys/class/hwmon/" + d + "/";
            return { name: (readFile(base + "name") || "").trim(), path: base + "temp1_input" };
        });
        for (let w of want) {
            let hit = hw.find(h => h.name === w && readFile(h.path) !== null);
            if (hit) return hit.path;
        }
        let zones = listDir("/sys/class/thermal").filter(z => /^thermal_zone/.test(z));
        let pkg = zones.find(z => (readFile("/sys/class/thermal/" + z + "/type") || "").trim() === "x86_pkg_temp");
        let z = pkg || zones[0];
        return z ? "/sys/class/thermal/" + z + "/temp" : null;
    },

    network() {                                   // [down B/s, up B/s] or null
        let rx = 0, tx = 0;
        for (let line of (readFile("/proc/net/dev") || "").split("\n").slice(2)) {
            let m = /^\s*([^:]+):\s*(.*)$/.exec(line);
            if (!m || m[1] === "lo") continue;
            let f = m[2].trim().split(/\s+/).map(Number);
            rx += f[0] || 0; tx += f[8] || 0;
        }
        let now = GLib.get_monotonic_time() / 1e6;
        let prev = this._netPrev;
        this._netPrev = [rx, tx, now];
        if (!prev || now <= prev[2]) return null;
        let dt = now - prev[2];
        return [Math.max(0, (rx - prev[0]) / dt), Math.max(0, (tx - prev[1]) / dt)];
    },

    uptime() {
        let s = parseFloat(readFile("/proc/uptime"));
        if (isNaN(s)) return null;
        let d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
        return "up " + (d ? d + " d " : "") + (d || h ? h + " h " : "") + m + " min";
    },
};

// ---------------------------------------------------------------- desklet
function JellyfishMonitor(metadata, deskletId) {
    this._init(metadata, deskletId);
}

JellyfishMonitor.prototype = {
    __proto__: Desklet.Desklet.prototype,

    _init: function (metadata, deskletId) {
        Desklet.Desklet.prototype._init.call(this, metadata, deskletId);
        this.setHeader("Jellyfish Monitor");
        this.stats = Object.create(Stats);

        this.settings = new Settings.DeskletSettings(this, metadata["uuid"], deskletId);
        let look = this._onSettingsChanged.bind(this);
        let rows = () => { this._applyVisibility(); this._update(); };
        this.settings.bind("width", "tankWidth", look);
        this.settings.bind("height", "tankHeight", look);
        this.settings.bind("glass-opacity", "glassOpacity", look);
        this.settings.bind("accent-color", "accentStr", look);
        for (let [key, prop] of [["show-clock", "showClock"], ["clock-24h", "clock24"],
                                 ["show-cpu", "showCpu"], ["show-memory", "showMemory"],
                                 ["show-battery", "showBattery"], ["show-disk", "showDisk"],
                                 ["show-temp", "showTemp"], ["show-network", "showNetwork"]])
            this.settings.bind(key, prop, rows);
        this.settings.bind("interval", "interval", () => this._startTimer());

        this.taps = [];
        this._animTimer = 0;
        this._timer = 0;

        this.area = new St.DrawingArea({ reactive: true, x_expand: true, y_expand: true });
        this.area.connect("repaint", (area) => this._draw(area));
        this.area.connect("button-release-event", (actor, event) => this._onClick(actor, event));
        this.root = new St.Widget({ layout_manager: new Clutter.BinLayout() });
        this.root.add_child(this.area);
        this.root.add_child(this._buildUi());
        this.setContent(this.root);

        this._onSettingsChanged();
        this._applyVisibility();
        this._update();
        this._startTimer();
    },

    _onSettingsChanged: function () {
        this.W = this.tankWidth;
        this.H = this.tankHeight;
        this.envScale = clamp(Math.min(this.W, this.H) / REF, 0.6, 4);
        let ui = (typeof global !== "undefined" && global.ui_scale) ? global.ui_scale : 1;
        this.area.set_size(Math.round(this.W * ui), Math.round(this.H * ui));
        this.root.set_size(Math.round(this.W * ui), Math.round(this.H * ui));
        let c = parseColor(this.accentStr, [200, 180, 255]);
        this.barStyle = "height: 7px; border-radius: 4px; background-gradient-direction: horizontal;" +
            "background-gradient-start: #7452FF; background-gradient-end: rgb(" + c.join(",") + ");";
        this.trackPx = Math.max(40, this.W - 2 * PAD_X);
        if (this.rows) for (let k in this.rows) this.rows[k].track.set_style(TRACK + "width: " + this.trackPx + "px;");
        this.area.queue_repaint();
        if (this.rows) this._update();
    },

    // --------------------------------------------------------- layout
    _buildUi: function () {
        let ui = new St.BoxLayout({ vertical: true, x_expand: true, y_expand: true,
            style: "padding: 22px " + PAD_X + "px 18px " + PAD_X + "px;" });
        this.clockBox = new St.BoxLayout({ vertical: true });
        this.clockLabel = new St.Label({ text: "", style: CLOCK });
        this.dateLabel = new St.Label({ text: "", style: DATE });
        this.clockBox.add_child(this.clockLabel);
        this.clockBox.add_child(this.dateLabel);
        ui.add_child(this.clockBox);

        this.rows = {};
        for (let [key, title] of [["cpu", "CPU"], ["memory", "Memory"], ["battery", "Battery"],
                                  ["disk", "Disk"], ["temp", "Temperature"]]) {
            let box = new St.BoxLayout({ vertical: true });
            let top = new St.BoxLayout();
            let name = new St.Label({ text: title, x_expand: true, style: NAME });
            let value = new St.Label({ text: "–", style: VALUE });
            top.add_child(name);
            top.add_child(value);
            let track = new St.Widget({ style: TRACK });
            let fill = new St.Widget({ style: "height: 7px; width: 0px;" });
            track.add_child(fill);
            box.add_child(top);
            box.add_child(track);
            ui.add_child(box);
            this.rows[key] = { box, value, track, fill };
        }

        this.footBox = new St.BoxLayout({ style: "border-top: 1px solid rgba(200,180,255,0.22); padding-top: 10px; margin-top: 2px;" });
        this.downLabel = new St.Label({ text: "", x_expand: true, style: FOOT });
        this.upLabel = new St.Label({ text: "", x_expand: true, style: FOOT });
        this.uptimeLabel = new St.Label({ text: "", style: FOOT });
        this.footBox.add_child(this.downLabel);
        this.footBox.add_child(this.upLabel);
        this.footBox.add_child(this.uptimeLabel);
        ui.add_child(this.footBox);
        return ui;
    },

    _applyVisibility: function () {
        if (!this.rows) return;
        let vis = (actor, on) => on ? actor.show() : actor.hide();
        vis(this.clockBox, this.showClock);
        vis(this.rows.cpu.box, this.showCpu);
        vis(this.rows.memory.box, this.showMemory);
        vis(this.rows.battery.box, this.showBattery && this.stats.battery() !== null);
        vis(this.rows.disk.box, this.showDisk);
        vis(this.rows.temp.box, this.showTemp && this.stats.temp() !== null);
        vis(this.footBox, this.showNetwork);
    },

    _setRow: function (key, percent, text) {
        let r = this.rows[key];
        r.value.set_text(text);
        let px = Math.round(this.trackPx * clamp(percent || 0, 0, 100) / 100);
        r.fill.set_style(this.barStyle + "width: " + px + "px;" + (px < 8 ? "border-radius: 0px;" : ""));
    },

    // --------------------------------------------------------- refresh
    _startTimer: function () {
        if (this._timer) GLib.source_remove(this._timer);
        let secs = clamp(Math.round(this.interval || 2), 1, 10);
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, secs, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });
    },

    _update: function () {
        if (!this.rows) return;
        let s = this.stats;
        if (this.showClock) {
            let now = GLib.DateTime.new_now_local();
            this.clockLabel.set_text(now.format(this.clock24 ? "%H:%M" : "%-I:%M %p"));
            this.dateLabel.set_text(now.format("%A, %-d %B"));
        }
        if (this.showCpu) {
            let c = s.cpu();
            if (c !== null) this._setRow("cpu", c, Math.round(c) + "%");
        }
        if (this.showMemory) {
            let m = s.memory();
            if (m) this._setRow("memory", 100 * m[0] / m[1], gb(m[0]) + " / " + gb(m[1]) + " GB");
        }
        if (this.showBattery) {
            let b = s.battery();
            if (b) {
                let st = b[1] === "Charging" ? " · charging" : b[1] === "Full" ? " · full" : "";
                this._setRow("battery", b[0], b[0] + "%" + st);
            }
        }
        if (this.showDisk) {
            let d = s.disk();
            if (d) this._setRow("disk", 100 * d[0] / d[1],
                Math.round(d[0] / 1e9) + " / " + Math.round(d[1] / 1e9) + " GB");
        }
        if (this.showTemp) {
            let t = s.temp();
            if (t !== null) this._setRow("temp", t, Math.round(t) + " °C");
        }
        if (this.showNetwork) {
            let n = s.network();
            if (n) {
                this.downLabel.set_text("↓ " + speed(n[0]));
                this.upLabel.set_text("↑ " + speed(n[1]));
            }
            let u = s.uptime();
            if (u) this.uptimeLabel.set_text(u);
        }
    },

    on_desklet_removed: function () {
        if (this._timer) { GLib.source_remove(this._timer); this._timer = 0; }
        if (this._animTimer) { GLib.source_remove(this._animTimer); this._animTimer = 0; }
        if (this.settings) this.settings.finalize();
    },

    // --------------------------------------------------------- paw prints
    _tick: function () {
        let now = GLib.get_monotonic_time();
        let dt = Math.min((now - this._lastTick) / 1e6, 0.1);
        this._lastTick = now;
        for (let t of this.taps) t.age += dt;
        this.taps = this.taps.filter(t => !t.done);
        this.area.queue_repaint();
        if (this.taps.length) return GLib.SOURCE_CONTINUE;
        this._animTimer = 0;
        return GLib.SOURCE_REMOVE;
    },

    _onClick: function (actor, event) {
        if (event.get_button() !== 1) return Clutter.EVENT_PROPAGATE;
        let [stageX, stageY] = event.get_coords();
        let [ok, ax, ay] = actor.transform_stage_point(stageX, stageY);
        if (!ok) return Clutter.EVENT_PROPAGATE;
        let aw = actor.get_width() || this.W, ah = actor.get_height() || this.H;
        this.taps.push(new Tap(ax * this.W / aw, ay * this.H / ah));
        if (!this._animTimer) {
            this._lastTick = GLib.get_monotonic_time();
            this._animTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_MS, () => this._tick());
        }
        return Clutter.EVENT_PROPAGATE;
    },

    // --------------------------------------------------------- drawing
    _draw: function (area) {
        let cr = area.get_context();
        let [sw, sh] = area.get_surface_size();
        let w = this.W, h = this.H;
        cr.save();
        cr.scale(sw / w, sh / h);
        cr.save();
        roundedRect(cr, 0, 0, w, h, CORNER);
        cr.clip();
        drawGlassBody(cr, w, h, this.glassOpacity);
        for (let t of this.taps) this._drawTap(cr, t);
        cr.restore();
        drawGlassRim(cr, w, h);
        cr.restore();
        cr.$dispose();
    },

    _drawTap: function (cr, t) {
        let f = this.envScale;
        let fade = Math.max(0, 1 - t.age / 1.4);
        cr.setLineWidth(1.5 * f);
        for (let r = 0; r < 2; r++) {
            let radius = (6 + t.age * 60 - r * 14) * f;
            if (radius <= 0) continue;
            cr.newPath();
            cr.arc(t.x, t.y, radius, 0, Math.PI * 2);
            cr.setSourceRGBA(1, 0.85, 1, 0.45 * fade);
            cr.stroke();
        }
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
    return new JellyfishMonitor(metadata, deskletId);
}
