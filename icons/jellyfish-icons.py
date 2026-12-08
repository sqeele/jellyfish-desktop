#!/usr/bin/env python3
"""Recolour the BeautySolar icon theme to match the jellyfish palette.

Each icon goes through three steps; shapes are never changed:
  1. purple:  every coloured part is moved into the purple range, keeping its
              brightness. Greys, black and white are left alone.
  2. solid:   the translucent background layer is made almost opaque and
              slightly darker, so the symbol on top stays readable.
  3. tone:    pink and magenta tones are shifted to the violet of the folder icons.

Plain single-colour symbolic icons are skipped. A backup of every changed icon
is saved in original-icons/ before anything is written.

Usage:  python3 jellyfish-icons.py [path-to-BeautySolar]   (default: ~/.icons/BeautySolar)
Undo:   the script prints the restore command when it finishes.
"""
import colorsys, os, re, sys, tarfile

THEME = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else "~/.icons/BeautySolar")
DIRS = ["apps", "devices", "mimetypes", "places", "actions"]
BACKUP = os.path.join(THEME, "original-icons", "before-jellyfish.tar.gz")
MARK = "<!-- jelly-tone -->"          # marks icons that are already finished

# ---- step 1: purple ----------------------------------------------------------
BAND = (245, 315)                       # hues (degrees) that already count as purple

def purple_hue(h):
    if BAND[0] <= h <= BAND[1]:
        return h                         # already purple: keep
    # walk backwards round the colour wheel from blue (220°): blue -> blue-violet,
    # cyan, green, yellow, orange, red, pink -> towards orchid purple
    d = (220 - h) % 360
    return 255 + d / 330 * 53

def recolour_hex(m):
    s = m.group(0)
    hx = s[1:]
    if len(hx) == 3:
        hx = "".join(c * 2 for c in hx)
    r, g, b = (int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4))
    h, l, sat = colorsys.rgb_to_hls(r, g, b)
    if sat < 0.15 or l < 0.06 or l > 0.97:
        return s                         # grey / black / white: leave
    nh = purple_hue(h * 360) / 360
    r, g, b = colorsys.hls_to_rgb(nh, l, sat)
    return "#%02X%02X%02X" % (round(r * 255), round(g * 255), round(b * 255))

HEX = re.compile(r"#(?:[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})(?![0-9A-Fa-f])")

# ---- step 2: solid -----------------------------------------------------------
KEEP = 0.13          # how much of the old see-through-ness is kept (0 = fully solid)
DARK = 0.45          # strength of the darker shade on the back layer

OP_RE = re.compile(r'(?<![-\w])opacity="([0-9.]+)"')
BACK_RE = re.compile(r'<(path|rect|circle|ellipse)\b[^>]*?(?<![-\w])opacity="([0-9.]+)"[^>]*?/>', re.S)

G_RE = re.compile(r'<g\b[^>]*?(?<![-\w])opacity="([0-9.]+)"[^>]*?>')
_k = round(1 - DARK, 2)
DARK_FILTER = ('<defs><filter id="jellyDark" color-interpolation-filters="sRGB"><feComponentTransfer>'
               '<feFuncR type="linear" slope="%s" intercept="0.035"/><feFuncG type="linear" slope="%s" intercept="0.018"/>'
               '<feFuncB type="linear" slope="%s" intercept="0.067"/></feComponentTransfer></filter></defs>' % (_k, _k, _k))

def raise_op(t):
    return OP_RE.sub(lambda q: 'opacity="%s"' % round(1 - (1 - float(q.group(1))) * KEEP, 2), t)

def solidify(s):
    if "data-jelly-solid" in s:
        return s                                      # already done
    m = BACK_RE.search(s)
    g = G_RE.search(s)
    if g and (not m or g.start() < m.start()):
        # the see-through layer is a group: make it solid and darken it with a filter
        head = g.group(0).replace("<g", '<g filter="url(#jellyDark)" data-jelly-solid="1"', 1)
        s = s[:g.start()] + raise_op(head) + s[g.end():]
        return re.sub(r"(<svg\b[^>]*>)", lambda q: q.group(1) + DARK_FILTER, s, count=1)
    if not m:
        return s                                      # no see-through layer: leave it
    back = m.group(0)
    shade = re.sub(r'\sfill="[^"]*"', "", back)
    shade = OP_RE.sub('opacity="%s"' % DARK, shade)
    shade = shade.replace("<" + m.group(1), '<%s fill="#140A26" data-jelly-solid="1"' % m.group(1), 1)
    return raise_op(s[:m.start()]) + raise_op(back) + shade + raise_op(s[m.end():])


# ---- step 3: tone ------------------------------------------------------------
HEX6 = re.compile(r'#([0-9a-fA-F]{6})\b')
def make(h_lo, h_hi, l_target, l_pull, s_scale):
    def fix(r, g, b):
        h, l, s = colorsys.rgb_to_hls(r/255, g/255, b/255)
        if s < 0.25 or l < 0.15 or l > 0.97:
            return None                                # greys, the dark shade, white
        hd = h * 360
        if not (200 <= hd <= 340):
            return None                                # not purple-ish: leave it
        nh = h_lo + (hd - 200) / 140 * (h_hi - h_lo)  # squeeze 200-340 into the theme's violet range
        if l < l_target:
            l = l + (l_target - l) * l_pull            # lift dark/saturated magentas a bit
        s = min(1, s * s_scale)
        r2, g2, b2 = colorsys.hls_to_rgb(nh / 360, l, s)
        return '#%02X%02X%02X' % tuple(round(v*255) for v in (r2, g2, b2))
    def apply(text):
        def sub(m):
            h = m.group(1); out = fix(*(int(h[i:i+2], 16) for i in (0, 2, 4)))
            return out or m.group(0)
        return HEX6.sub(sub, text)
    return apply
tone = make(250, 278, 0.66, 0.6, 1.0)   # violet range of the folder icons


# ---- helpers -----------------------------------------------------------------
def is_plain_symbolic(name, text):
    """True for real single-colour symbolic icons, which are left alone.
    Some BeautySolar icons use a -symbolic name but are full-colour (they
    contain gradients); those are recoloured like any other icon."""
    return "symbolic" in name and "Gradient" not in text

def backup_path(base):
    """First run: base. Later runs: base-2, base-3 ... so earlier backups are never replaced."""
    if not os.path.exists(base):
        return base
    stem = base[:-len(".tar.gz")]
    n = 2
    while os.path.exists("%s-%d.tar.gz" % (stem, n)):
        n += 1
    return "%s-%d.tar.gz" % (stem, n)


def jellyfy(text):
    text = HEX.sub(recolour_hex, text)
    text = solidify(text)
    text = tone(text)
    return text.rstrip() + "\n" + MARK + "\n"

def main():
    if not os.path.isdir(THEME):
        sys.exit("Theme folder not found: " + THEME)
    todo = []
    for d in DIRS:
        for root, _, files in os.walk(os.path.join(THEME, d)):
            for f in files:
                p = os.path.join(root, f)
                if not f.endswith(".svg") or os.path.islink(p):
                    continue
                try:
                    old = open(p, encoding="utf-8").read()
                except (UnicodeDecodeError, OSError):
                    continue
                if MARK in old or is_plain_symbolic(f, old):
                    continue
                new = jellyfy(old)
                if new.replace(MARK, "").strip() != old.strip():
                    todo.append((p, new))
    if not todo:
        print("Nothing to change: all icons are already recoloured.")
        return
    backup = backup_path(BACKUP)
    os.makedirs(os.path.dirname(backup), exist_ok=True)
    with tarfile.open(backup, "w:gz") as tar:
        for p, _ in todo:
            tar.add(p, arcname=os.path.relpath(p, THEME))
    print("Backup saved: " + backup)
    for p, new in todo:
        with open(p, "w", encoding="utf-8") as f:
            f.write(new)
    os.utime(THEME, None)
    print("Recoloured %d icons." % len(todo))
    print("If some icons do not update, log out and back in.")
    print("Undo: tar -xzf %s -C %s" % (backup, THEME))

if __name__ == "__main__":
    main()
