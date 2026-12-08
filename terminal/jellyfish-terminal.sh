#!/bin/bash
# Jellyfish Purple – terminal theme for GNOME Terminal (Linux Mint)
#
# What this does:
#   1. Adds a NEW terminal profile called "Jellyfish Purple" (your old
#      profile stays) and makes it the default for new terminal windows.
#      Running the script again updates the same profile.
#   2. Adds the jellyfish prompt to the end of ~/.bashrc (a backup is saved first).
#
# Run it with:   bash jellyfish-terminal.sh
# Undo:          see the notes printed at the end.

set -e

echo "Installing the Jellyfish Purple terminal theme..."

# ---------------------------------------------------------------- 1. profile
LIST=$(gsettings get org.gnome.Terminal.ProfilesList list)
# If "Jellyfish Purple" already exists (script run before), update that one
UUID=""
for id in $(echo "$LIST" | tr -d "[],'"); do
    if [ "$(dconf read "/org/gnome/terminal/legacy/profiles:/:$id/visible-name")" = "'Jellyfish Purple'" ]; then
        UUID="$id"
    fi
done
if [ -z "$UUID" ]; then
    UUID=$(cat /proc/sys/kernel/random/uuid)
    if [ "$LIST" = "@as []" ] || [ -z "$LIST" ]; then
        NEW_LIST="['$UUID']"
    else
        NEW_LIST="${LIST%]}, '$UUID']"
    fi
    gsettings set org.gnome.Terminal.ProfilesList list "$NEW_LIST"
fi

P="/org/gnome/terminal/legacy/profiles:/:$UUID"
dconf write "$P/visible-name" "'Jellyfish Purple'"
dconf write "$P/use-theme-colors" "false"
dconf write "$P/background-color" "'#140A26'"
dconf write "$P/foreground-color" "'#E6DEFF'"
dconf write "$P/bold-color-same-as-fg" "true"
dconf write "$P/palette" "['#1B1240', '#FF6E9C', '#7EE0B8', '#F5D38A', '#8C9EFF', '#C172FF', '#7FD8F0', '#CFC2FF', '#5A4F88', '#FF8FB3', '#A3F0D0', '#FFE6A8', '#B3C0FF', '#D9B3FF', '#A8E8F7', '#F4F0FF']"
dconf write "$P/cursor-colors-set" "true"
dconf write "$P/cursor-background-color" "'#C8B4FF'"
dconf write "$P/cursor-foreground-color" "'#140A26'"
dconf write "$P/cursor-shape" "'block'"
dconf write "$P/highlight-colors-set" "true"
dconf write "$P/highlight-background-color" "'#6E56E6'"
dconf write "$P/highlight-foreground-color" "'#F4F0FF'"
# solid background (no transparency)
dconf write "$P/use-theme-transparency" "false"
dconf write "$P/use-transparent-background" "false"

OLD_DEFAULT=$(gsettings get org.gnome.Terminal.ProfilesList default)
gsettings set org.gnome.Terminal.ProfilesList default "'$UUID'"
echo "  ✓ \"Jellyfish Purple\" profile is set up and is the default"

# ---------------------------------------------------------------- 2. prompt
BASHRC="$HOME/.bashrc"
if grep -q ">>> jellyfish prompt >>>" "$BASHRC" 2>/dev/null; then
    # an older version is there: take it out, the new one is added below
    sed -i '/>>> jellyfish prompt >>>/,/<<< jellyfish prompt <<</d' "$BASHRC"
    sed -i -e :a -e '/^\n*$/{$d;N;ba' -e '}' "$BASHRC"     # drop blank lines left at the end
else
    cp "$BASHRC" "$BASHRC.before-jellyfish" 2>/dev/null || true
fi
{
    cat <<'PROMPT'

# >>> jellyfish prompt >>>
# Two-line paw prompt. Uses the terminal's own palette colours, so it
# matches whatever terminal theme is active. Remove this block to undo.
__jelly_prompt() {
    local last=$?
    local r='\[\e[0m\]' dim='\[\e[90m\]' name='\[\e[1;95m\]' dir='\[\e[1;94m\]'
    local br='\[\e[1;36m\]' ok='\[\e[1;35m\]' bad='\[\e[1;31m\]'
    local branch
    branch=$(git symbolic-ref --short HEAD 2>/dev/null || git rev-parse --short HEAD 2>/dev/null)
    # ✿ is a text character (not an emoji), so it takes the lavender
    # text colour  CUSTOMISE: can be replaced with another character, e.g. ✦
    # \u = your user name, \h = the computer's name
    PS1="${name}✿${r} ${name}\u\h${r}${dim} in ${r}${dir}\w${r}"
    if [ -n "$branch" ]; then
        PS1+="${dim} on ${r}${br}${branch}${r}"
    fi
    if [ "$last" -eq 0 ]; then
        PS1+="\n${ok}❯${r} "
    else
        PS1+="\n${bad}❯${r} "            # pink-red arrow: the last command failed
    fi
}
[[ "$PROMPT_COMMAND" == *__jelly_prompt* ]] || PROMPT_COMMAND="__jelly_prompt${PROMPT_COMMAND:+; $PROMPT_COMMAND}"
# <<< jellyfish prompt <<<
PROMPT
} >> "$BASHRC"
echo "  ✓ prompt added to ~/.bashrc (backup of your original: ~/.bashrc.before-jellyfish)"

echo
echo "Installation complete. Open a new terminal window to apply the changes."
echo
echo "To go back later:"
echo "  • Old colours: Terminal menu (☰) → Preferences → pick your old profile → ⋮ → Set as default"
echo "    (your old default profile id was: $OLD_DEFAULT)"
echo "  • Old prompt:  open ~/.bashrc and delete the lines between"
echo "                 '>>> jellyfish prompt >>>' and '<<< jellyfish prompt <<<'"
