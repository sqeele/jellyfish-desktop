#!/usr/bin/env bash
# jellyfish desktop - installer for Linux Mint Cinnamon
# Prompts for each component separately. Every component can be reverted; see README.md.
cd "$(dirname "$0")"

ask() { read -r -p "$1 [y/N] " a; [[ "$a" =~ ^[Yy] ]]; }
line() { echo; echo "── $1"; }

echo "jellyfish desktop installer"
echo "Type y to install a component, or press Enter to skip it."

line "Wallpaper"
if ask "Jellyfish wallpaper (photo by Jiayu Chan on Unsplash)?"; then
  W=$(ls wallpaper/*.jpg wallpaper/*.png 2>/dev/null | head -1)
  if [ -n "$W" ]; then
    mkdir -p "$HOME/Pictures" && cp "$W" "$HOME/Pictures/"
    gsettings set org.cinnamon.desktop.background picture-uri "file://$HOME/Pictures/$(basename "$W")"
    echo "Wallpaper set."
  else
    echo "No wallpaper file found. Download it from https://unsplash.com/photos/ssoKiuMV6sk"
  fi
fi

line "GTK theme"
if ask "Purple windows, panels and line-art ring window buttons (Mint-Y-Dark-Jellyfish)?"; then
  python3 gtk-theme/make-jellyfish-theme.py --desktop
  echo "Press Alt+F2, type r and press Enter to reload Cinnamon and apply the title bar changes."
fi

line "Icons"
if ask "Recolour the BeautySolar icon theme purple?"; then
  if [ -d "$HOME/.icons/BeautySolar" ]; then
    python3 icons/jellyfish-icons.py
    cp icons/extras/menu-star.svg "$HOME/.icons/BeautySolar/apps/scalable/jellyfish-menu-star.svg"
    echo "Menu icon installed. To use it, right-click the menu button > Configure > Icon > jellyfish-menu-star."
  else
    echo "BeautySolar is not installed. Download it from https://www.gnome-look.org/p/2037657,"
    echo "extract it into ~/.icons and run the installer again."
  fi
fi

line "Cursors"
if ask "CatPawLineart cursor theme?"; then
  mkdir -p "$HOME/.icons"
  for t in cursors/*.tar.gz; do tar -xzf "$t" -C "$HOME/.icons"; done
  echo "Select CatPawLineart in System Settings > Themes > Mouse Pointer."
fi

line "Desklets"
if ask "Glass desklets (jellyfish tank and system monitor)?"; then
  D="$HOME/.local/share/cinnamon/desklets"
  mkdir -p "$D" && cp -r desklets/* "$D/"
  echo "To add a desklet, right-click the desktop and choose Add Desklets."
fi

line "Terminal"
if ask "Jellyfish Purple terminal profile + ✿ prompt?"; then bash terminal/jellyfish-terminal.sh; fi
if ask "Fastfetch jellyfish when a terminal opens?"; then bash terminal/jellyfish-fastfetch.sh; fi

line "Apps"
if ask "VS Code colour theme?"; then
  if command -v code >/dev/null; then code --install-extension vscode/jellyfish-purple-1.1.0.vsix
  else echo "Visual Studio Code (code) was not found. Skipping."; fi
fi
if ask "Spotify theme (via Spicetify)?"; then bash spotify/jellyfish-spotify.sh; fi

echo
echo "Installation complete."
echo "Optional: install the Blur Cinnamon extension for the glass effect (see the Glass effect section in README.md)."
