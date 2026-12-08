#!/usr/bin/env python3
"""Make "Mint-Y-Dark-Jellyfish": a copy of Mint-Y-Dark-Purple whose greys
become dark purples of the same brightness. The original theme in
/usr/share/themes is only read, never changed.

Run:   python3 make-jellyfish-theme.py              (build + switch Applications theme
                                                     and title bars, ring buttons)
       python3 make-jellyfish-theme.py --desktop    (also switch the Desktop theme:
                                                     purple panels and menus, lavender glass hover)
       python3 make-jellyfish-theme.py --no-buttons (keep the original window buttons)
Undo:  the script prints the exact undo commands at the end.
"""
import math, os, re, shutil, subprocess, sys

SRC = os.environ.get("JELLY_SRC", "/usr/share/themes/Mint-Y-Dark-Purple")
DST = os.environ.get("JELLY_DST", os.path.expanduser("~/.themes/Mint-Y-Dark-Jellyfish"))
NAME = "Mint-Y-Dark-Jellyfish"
MARKER = ".made-by-jellyfish-script"
HUE, CHROMA = 296.0, 0.045          # same violet as the terminal / VS Code theme
TEXT_EXT = (".css", ".rc", ".svg", "gtkrc", "themerc")

# ---- OKLab colour maths -------------------------------------------------
def _s2l(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def _l2s(c):
    c = min(1.0, max(0.0, c))
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
def _cbrt(x): return math.copysign(abs(x) ** (1 / 3), x)

def purplify(r, g, b):
    """Return (r,g,b): greys get a violet tint of identical lightness."""
    R, G, B = _s2l(r / 255), _s2l(g / 255), _s2l(b / 255)
    l = _cbrt(0.4122214708*R + 0.5363325363*G + 0.0514459929*B)
    m = _cbrt(0.2119034982*R + 0.6806995451*G + 0.1073969566*B)
    s = _cbrt(0.0883024619*R + 0.2817188376*G + 0.6299787005*B)
    L = 0.2104542553*l + 0.7936177850*m - 0.0040720468*s
    A = 1.9779984951*l - 2.4285922050*m + 0.4505937099*s
    Bb = 0.0259040371*l + 0.7827717662*m - 0.8086757660*s
    if math.hypot(A, Bb) >= 0.03 or L > 0.97:      # already coloured, or white
        return r, g, b
    up = min(1, max(0, (L - 0.06) / 0.09))           # black stays black
    down = min(1, max(0, (0.97 - L) / 0.37))
    c = CHROMA * up * ((0.45 + 0.55 * down) if L > 0.6 else 1)
    if c <= 0:
        return r, g, b
    A, Bb = c * math.cos(math.radians(HUE)), c * math.sin(math.radians(HUE))
    l = (L + 0.3963377774*A + 0.2158037573*Bb) ** 3
    m = (L - 0.1055613458*A - 0.0638541728*Bb) ** 3
    s = (L - 0.0894841775*A - 1.2914855480*Bb) ** 3
    out = (4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
           -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
           -0.0041960863*l - 0.7034186147*m + 1.7076147010*s)
    return tuple(round(_l2s(x) * 255) for x in out)

# ---- text replacement ---------------------------------------------------
HEX = re.compile(r'(?<![\w&-])(?<!url\()(?<!href=")#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![\w-])')
FUNC = re.compile(r'\b(rgba?)\(\s*(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*(?:[,/][^)]*)?)\)', re.I)

def _hex_sub(m):
    h = m.group(1)
    full = "".join(ch * 2 for ch in h) if len(h) == 3 else h
    rgb = tuple(int(full[i:i+2], 16) for i in (0, 2, 4))
    new = purplify(*rgb)
    if new == rgb:
        return m.group(0)
    out = "#%02x%02x%02x" % new
    return out.upper() if h.isupper() and not h.isdigit() else out

def _func_sub(m):
    rgb = tuple(int(m.group(i)) for i in (2, 4, 6))
    if max(rgb) > 255:
        return m.group(0)
    new = purplify(*rgb)
    if new == rgb:
        return m.group(0)
    return "%s(%d%s%d%s%d%s)" % (m.group(1), new[0], m.group(3), new[1], m.group(5), new[2], m.group(7))

def recolor_text(text):
    return FUNC.sub(_func_sub, HEX.sub(_hex_sub, text))


# ---- window buttons: line-art rings (design B) ------------------------------
RING, RING_CLOSE, RING_OFF = "#C8B4FF", "#B28CFF", "#5D5478"
FILL, FILL_CLOSE = "#C8B4FF", "#B28CFF"
PRESS, PRESS_CLOSE = "#A994F5", "#8C5DD9"
GLYPH = "#1B1240"
GLYPHS = {
    "close": '<path d="M6.4 6.4l5.2 5.2M11.6 6.4l-5.2 5.2"/>',
    "minimize": '<path d="M6 9h6"/>',
    "maximize": '<rect x="6.2" y="6.2" width="5.6" height="5.6" rx="1.2"/>',
    "restore": '<rect x="5.6" y="7.4" width="5" height="5" rx="1.1"/><path d="M7.6 5.6h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6"/>',
}

def button_svg(kind, state, px=18):
    """kind: close/minimize/maximize/restore; state: normal/hover/pressed/backdrop"""
    close = kind == "close"
    if state in ("normal", "backdrop"):
        col = RING_OFF if state == "backdrop" else (RING_CLOSE if close else RING)
        body = '<circle cx="9" cy="9" r="6.6" fill="none" stroke="%s" stroke-width="1.7"/>' % col
    else:
        col = (FILL_CLOSE if close else FILL) if state == "hover" else (PRESS_CLOSE if close else PRESS)
        body = ('<circle cx="9" cy="9" r="7.45" fill="%s"/>' % col +
                '<g fill="none" stroke="%s" stroke-width="1.6" stroke-linecap="round" '
                'stroke-linejoin="round">%s</g>' % (GLYPH, GLYPHS[kind]))
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" '
            'viewBox="0 0 18 18">%s</svg>\n' % (px, px, body))

def write_button_svgs(folder, px=18):
    os.makedirs(folder, exist_ok=True)
    for kind in GLYPHS:
        for state in ("normal", "hover", "pressed", "backdrop"):
            with open(os.path.join(folder, "%s-%s.svg" % (kind, state)), "w") as f:
                f.write(button_svg(kind, state, px))

def gtk_button_css(btn, maximized_prefix, imgdir, muffin=False):
    """btn: list of selector templates containing {f} for the function."""
    def sel(f, pseudo="", restore=False):
        return ",\n".join((maximized_prefix + " " if restore else "") + b.format(f=f) + pseudo for b in btn)
    out = ["\n/* ---- jellyfish line-art window buttons ---- */"]
    allsel = ",\n".join(sel(f, p) for f in ("close", "maximize", "minimize")
                        for p in ("", ":hover", ":active", ":checked", ":backdrop", ":backdrop:hover"))
    # The old symbol is hidden in every way GTK and Cinnamon's title bars draw it:
    # transparent colour (symbolic icons), shrunk to nothing, no shadow.
    out.append(allsel + " {\n  background-color: transparent;\n  border-color: transparent;\n"
               "  box-shadow: none;\n  background-size: 16px 16px;\n  background-position: center;\n"
               "  background-repeat: no-repeat;\n  color: transparent;\n  -gtk-icon-shadow: none;\n"
               "  -gtk-icon-transform: scale(0.01); }")
    out.append(",\n".join(b.format(f=f) + " image" for f in ("close", "maximize", "minimize") for b in btn) +
               " {\n  opacity: 0;\n  color: transparent;\n  -gtk-icon-transform: scale(0.01); }")
    for f, kinds in (("close", [("close", False)]), ("minimize", [("minimize", False)]),
                     ("maximize", [("maximize", False), ("restore", True)])):
        for kind, restore in kinds:
            for pseudo, state in (("", "normal"), (":backdrop", "backdrop"), (":hover", "hover"),
                                  (":backdrop:hover", "hover"), (":active", "pressed"), (":checked", "pressed")):
                out.append('%s {\n  background-image: url("%s/%s-%s.svg"); }' %
                           (sel(f, pseudo, restore), imgdir, kind, state))
    if muffin:
        # Cinnamon's own title bars (Muffin) draw the symbol through a separate
        # "image" layer that doesn't carry the close/maximize/minimize class,
        # so hide it for every title-bar button there.
        out.append(".ssd headerbar button.titlebutton image,\n.ssd .titlebar button.titlebutton image,\n"
                   "headerbar.default-decoration button.titlebutton image,\n"
                   ".titlebar.default-decoration button.titlebutton image,\n"
                   ".default-decoration button.titlebutton image {\n  opacity: 0;\n  color: transparent;\n"
                   "  -gtk-icon-shadow: none;\n  -gtk-icon-transform: scale(0.01); }")
    return "\n".join(out) + "\n"

GTK3_BTN = ["headerbar button.titlebutton.{f}", ".titlebar button.titlebutton.{f}"]
GTK4_BTN = ["windowcontrols button.{f}", "windowcontrols > button.{f}"]

PANEL_HOVER_CSS = """
/* jellyfish: lavender glass behind hovered and focused panel items */
.applet-box:hover, .applet-box:checked,
.window-list-item-box:hover, .window-list-item-box:groupFocus,
.window-list-item-box:active, .window-list-item-box:checked,
.window-list-item-box:focus, .window-list-item-box:running,
.grouped-window-list-item-box:hover, .grouped-window-list-item-box:focus {
  background-color: rgba(200, 180, 255, 0.16);
  background-image: none;
  box-shadow: inset 0 0 0 1px rgba(200, 180, 255, 0.28);
  border-radius: 6px; }
"""

def add_panel_hover(theme):
    css = os.path.join(theme, "cinnamon", "cinnamon.css")
    if not os.path.isfile(css):
        return False
    with open(css, "a", encoding="utf-8") as f:
        f.write(PANEL_HOVER_CSS)
    return True

def add_gtk_buttons(theme):
    for sub, btn in (("gtk-3.0", GTK3_BTN), ("gtk-4.0", GTK4_BTN),
                     ("libadwaita-1.5", GTK4_BTN), ("libadwaita-1.7", GTK4_BTN)):
        d = os.path.join(theme, sub)
        if not os.path.isdir(d):
            continue
        write_button_svgs(os.path.join(d, "jelly-buttons"))
        css = gtk_button_css(btn, "window.maximized", "jelly-buttons", muffin=(sub == "gtk-3.0"))
        for name in ("gtk.css", "gtk-dark.css", "base.css"):
            p = os.path.join(d, name)
            if os.path.isfile(p):
                with open(p, "a", encoding="utf-8") as f:
                    f.write(css)

def add_wm_buttons(theme, src_metacity):
    """Copy the title-bar (Muffin/metacity) theme and swap in ring buttons."""
    import xml.etree.ElementTree as ET
    xml_path = os.path.join(src_metacity, "metacity-theme-3.xml")
    if not os.path.isfile(xml_path):
        return False
    dst = os.path.join(theme, "metacity-1")
    shutil.copytree(src_metacity, dst, symlinks=False)
    for root, dirs, files in os.walk(dst):
        for x in dirs: os.chmod(os.path.join(root, x), 0o755)
        for x in files: os.chmod(os.path.join(root, x), 0o644)
    write_button_svgs(dst, px=48)   # big source stays sharp on HiDPI screens
    tree = ET.parse(os.path.join(dst, "metacity-theme-3.xml"))
    top = tree.getroot()
    unfocused = set()
    for fs in top.iter("frame_style_set"):
        for fr in fs.iter("frame"):
            if fr.get("focus") == "no" and fr.get("style"):
                unfocused.add(fr.get("style"))
    statemap = {"normal": "normal", "prelight": "hover", "pressed": "pressed"}
    needed = set()
    for style in top.iter("frame_style"):
        unf = style.get("name") in unfocused
        for b in style.findall("button"):
            fn, st = b.get("function"), b.get("state")
            if fn not in ("close", "maximize", "minimize") or st not in statemap:
                continue
            old = (b.get("draw_ops") or "").lower()
            kind = "restore" if (fn == "maximize" and ("unmax" in old or "restore" in old)) else fn
            state = statemap[st]
            if unf and state == "normal":
                state = "backdrop"
            name = "jelly_%s_%s" % (kind, state)
            needed.add((name, kind, state))
            for child in list(b):
                b.remove(child)
            b.set("draw_ops", name)
    pos = 1 if len(top) and top[0].tag == "info" else 0
    for name, kind, state in sorted(needed):
        d = ET.Element("draw_ops", {"name": name})
        ET.SubElement(d, "image", {"filename": "%s-%s.svg" % (kind, state),
                                   "x": "(width-16)/2", "y": "(height-16)/2",
                                   "width": "16", "height": "16"})
        d.tail = "\n"
        top.insert(pos, d)
    tree.write(os.path.join(dst, "metacity-theme-3.xml"), encoding="utf-8", xml_declaration=True)
    for old in ("metacity-theme-1.xml", "metacity-theme-2.xml"):
        p = os.path.join(dst, old)
        if os.path.exists(p):
            os.remove(p)        # make sure the patched v3 file is the one used
    return bool(needed)

def gget(schema, key):
    try:
        r = subprocess.run(["gsettings", "get", schema, key], capture_output=True, text=True)
        return r.stdout.strip().strip("'") if r.returncode == 0 else None
    except Exception:
        return None

# ---- build ----------------------------------------------------------------
def main():
    if not os.path.isdir(SRC):
        sys.exit("Can't find %s - is Mint-Y-Dark-Purple installed?" % SRC)
    prev_wm = None
    if os.path.exists(DST):
        if not os.path.exists(os.path.join(DST, MARKER)):
            sys.exit("%s exists but wasn't made by this script - not touching it." % DST)
        lines = open(os.path.join(DST, MARKER)).read().splitlines()
        prev_wm = next((l.split("=", 1)[1] for l in lines if l.startswith("previous-wm=")), None)
        shutil.rmtree(DST)                       # rebuild our own copy
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    shutil.copytree(SRC, DST, symlinks=False)    # real copies, never links back
    for root, dirs, files in os.walk(DST):
        for d in dirs:
            os.chmod(os.path.join(root, d), 0o755)
        for f in files:
            os.chmod(os.path.join(root, f), 0o644)

    changed = 0
    for root, _, files in os.walk(DST):
        for f in files:
            if not f.endswith(TEXT_EXT):
                continue
            p = os.path.join(root, f)
            try:
                old = open(p, encoding="utf-8").read()
            except UnicodeDecodeError:
                continue
            new = recolor_text(old)
            if new != old:
                open(p, "w", encoding="utf-8").write(new)
                changed += 1

    idx = os.path.join(DST, "index.theme")
    t = open(idx).read()
    wm_src_name = (re.search(r"^MetacityTheme=(.*)$", t, re.M) or [None, "Mint-Y"])[1].strip()

    add_panel_hover(DST)

    buttons = "--no-buttons" not in sys.argv
    wm_done = False
    if buttons:
        add_gtk_buttons(DST)
        for base in (os.environ.get("JELLY_WM_SRC"),
                     os.path.join("/usr/share/themes", wm_src_name, "metacity-1"),
                     os.path.expanduser("~/.themes/%s/metacity-1" % wm_src_name)):
            if base and os.path.isdir(base):
                try:
                    wm_done = add_wm_buttons(DST, base)
                except Exception as e:
                    print("Title-bar buttons skipped (%s)" % e)
                    shutil.rmtree(os.path.join(DST, "metacity-1"), ignore_errors=True)
                break

    t = re.sub(r"^Name=.*$", "Name=" + NAME, t, flags=re.M)
    t = re.sub(r"^GtkTheme=.*$", "GtkTheme=" + NAME, t, flags=re.M)
    if wm_done:
        t = re.sub(r"^MetacityTheme=.*$", "MetacityTheme=" + NAME, t, flags=re.M)
    t = re.sub(r"^Comment=.*$", "Comment=Mint-Y-Dark-Purple with jellyfish-purple greys", t, flags=re.M)
    open(idx, "w").write(t)

    if prev_wm is None:
        cur = gget("org.cinnamon.desktop.wm.preferences", "theme")
        prev_wm = cur if cur and cur != NAME else wm_src_name
    with open(os.path.join(DST, MARKER), "w") as f:
        f.write("made by make-jellyfish-theme.py\nprevious-wm=%s\n" % prev_wm)

    print("Built %s (%d files recoloured%s)" % (DST, changed,
          ", ring buttons added" + ("" if wm_done else " (apps only)") if buttons else ""))
    try:
        subprocess.run(["gsettings", "set", "org.cinnamon.desktop.interface", "gtk-theme", NAME], check=True)
        print("Applications theme -> " + NAME)
        if wm_done:
            subprocess.run(["gsettings", "set", "org.cinnamon.desktop.wm.preferences", "theme", NAME], check=True)
            print("Title bars -> " + NAME)
        elif gget("org.cinnamon.desktop.wm.preferences", "theme") == NAME:
            subprocess.run(["gsettings", "set", "org.cinnamon.desktop.wm.preferences", "theme", prev_wm], check=True)
            print("Title bars -> back to " + prev_wm)
        if "--desktop" in sys.argv:
            subprocess.run(["gsettings", "set", "org.cinnamon.theme", "name", NAME], check=True)
            print("Desktop theme -> " + NAME)
    except Exception as e:
        print("Couldn't switch automatically (%s). Pick %s in System Settings > Themes." % (e, NAME))
    print("\nUndo everything:")
    print("  gsettings set org.cinnamon.desktop.interface gtk-theme 'Mint-Y-Dark-Purple'")
    if wm_done:
        print("  gsettings set org.cinnamon.desktop.wm.preferences theme '%s'" % prev_wm)
    if "--desktop" in sys.argv:
        print("  gsettings set org.cinnamon.theme name 'Mint-Y-Dark-Purple'")
    print("  rm -rf %s" % DST)

if __name__ == "__main__":
    main()
