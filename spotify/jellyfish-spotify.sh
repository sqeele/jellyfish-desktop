#!/usr/bin/env bash
# Jellyfish theme for Spotify (uses Spicetify, the standard Spotify theming tool).
#
# Run:   bash ~/Downloads/jellyfish-spotify.sh
# Undo:  bash ~/Downloads/jellyfish-spotify.sh --undo
#
# Open Spotify and log in at least once before running this.
set -e
SP="$HOME/.spicetify/spicetify"
command -v spicetify >/dev/null 2>&1 && SP="$(command -v spicetify)"

if [ "$1" = "--undo" ]; then
  "$SP" restore && echo "Spotify is back to normal."
  exit 0
fi

# 1. which Spotify do you have?
KIND=""
if [ -x /usr/share/spotify/spotify ] || [ -f /usr/share/spotify/Apps/xpui.spa ]; then
  KIND=deb; SPOT=/usr/share/spotify
elif command -v flatpak >/dev/null 2>&1 && flatpak info com.spotify.Client >/dev/null 2>&1; then
  KIND=flatpak
  for base in /var/lib/flatpak "$HOME/.local/share/flatpak"; do
    d="$base/app/com.spotify.Client/x86_64/stable/active/files/extra/share/spotify"
    [ -d "$d" ] && SPOT="$d" && break
  done
elif [ -d /snap/spotify ]; then
  echo "Your Spotify is the Snap version, which can't be themed (Snap apps are read-only)."
  echo "Install Spotify from its .deb repository instead, then run this again."
  exit 1
fi
if [ -z "$KIND" ] || [ -z "$SPOT" ]; then
  echo "Couldn't find Spotify. Install it, open it and log in once, then run this again."
  exit 1
fi
echo "Found Spotify ($KIND): $SPOT"

# 2. Spicetify
if [ ! -x "$SP" ]; then
  echo "Spicetify isn't installed yet. It's downloaded from its official GitHub."
  read -r -p "Install it now? [Y/n] " ans
  [[ "$ans" =~ ^[Nn] ]] && exit 0
  curl -fsSL https://raw.githubusercontent.com/spicetify/cli/main/install.sh | sh
  SP="$HOME/.spicetify/spicetify"
fi
"$SP" config >/dev/null 2>&1 || true          # creates its config file on first run

# 3. the Jellyfish theme files
T="$HOME/.config/spicetify/Themes/Jellyfish"
mkdir -p "$T"
cat > "$T/color.ini" <<'EOF'
; Jellyfish - same palette as the terminal, VS Code and window theme
[Base]
text               = E6DEFF
subtext            = A99CCF
main               = 1E1730
main-elevated      = 2A2140
highlight          = 2E2545
highlight-elevated = 3A2F57
sidebar            = 1B1529
player             = 140A26
card               = 2A2140
shadow             = 0B0616
selected-row       = C8B4FF
button             = C8B4FF
button-active      = D9CCFF
button-disabled    = 5A4F88
tab-active         = 3A2F57
notification       = 6E56E6
notification-error = E0728C
misc               = 5A4F88
EOF
cat > "$T/user.css" <<'EOF'
/* Jellyfish for Spotify - colours come from color.ini.
   Kept small on purpose so Spotify updates don't break it. */

::selection { background-color: rgba(200, 180, 255, 0.35); }

/* soft lavender scrollbars */
::-webkit-scrollbar-thumb,
.os-scrollbar-handle {
  background-color: rgba(200, 180, 255, 0.22) !important;
  border-radius: 8px !important;
}
::-webkit-scrollbar-thumb:hover,
.os-scrollbar-handle:hover {
  background-color: rgba(200, 180, 255, 0.4) !important;
}

/* dark play/pause symbol on the lavender buttons */
.encore-bright-accent-set,
button[data-testid="play-button"] span,
.main-playButton-PlayButton {
  --text-base: #1B1240 !important;
  color: #1B1240 !important;
}
EOF

# 4. let Spicetify write into Spotify's folder (asks for your password)
if [ "$KIND" = flatpak ]; then
  PREFS="$HOME/.var/app/com.spotify.Client/config/spotify/prefs"
  [ -f "$PREFS" ] || PREFS="$HOME/.config/spotify/prefs"
  "$SP" config spotify_path "$SPOT" prefs_path "$PREFS"
fi
if [ ! -w "$SPOT" ] || [ ! -w "$SPOT/Apps" ]; then
  echo "Spicetify needs permission to change Spotify's files (asks for your password once)."
  sudo chmod a+wr "$SPOT"
  sudo chmod a+wr -R "$SPOT/Apps"
fi

# 5. switch it on
"$SP" config current_theme Jellyfish color_scheme Base inject_css 1 replace_colors 1
if "$SP" backup apply; then :; else "$SP" apply; fi

echo
echo "Installation complete. Spotify restarts with the Jellyfish theme applied."
echo "If the theme disappears after a Spotify update, reapply it with:  $SP backup apply"
echo "Undo: bash $0 --undo"
