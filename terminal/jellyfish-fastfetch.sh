#!/usr/bin/env bash
# Jellyfish fastfetch: shows a line-art jellyfish + system info in your
# terminal colours every time you open a terminal.
#
# Run:   bash ~/Downloads/jellyfish-fastfetch.sh
# Undo:  bash ~/Downloads/jellyfish-fastfetch.sh --undo
set -e
CONF="$HOME/.config/fastfetch"
START=">>> jellyfish fastfetch >>>"
END="<<< jellyfish fastfetch <<<"

remove_block() {
  [ -f "$HOME/.bashrc" ] && sed -i "/$START/,/$END/d" "$HOME/.bashrc"
}

if [ "$1" = "--undo" ]; then
  remove_block
  rm -f "$CONF/jellyfish.txt"
  if [ -f "$CONF/config.jsonc.before-jellyfish" ]; then
    mv "$CONF/config.jsonc.before-jellyfish" "$CONF/config.jsonc"
  else
    rm -f "$CONF/config.jsonc"
  fi
  echo "Removed. (fastfetch itself is still installed: sudo apt remove fastfetch)"
  exit 0
fi

# 1. install fastfetch if it isn't there yet
if ! command -v fastfetch >/dev/null 2>&1; then
  echo "fastfetch isn't installed. It can be installed from the official fastfetch PPA."
  read -r -p "Install it now? You'll be asked for your password. [Y/n] " ans
  if [[ ! "$ans" =~ ^[Nn] ]]; then
    sudo add-apt-repository -y ppa:zhangsongcui3371/fastfetch
    sudo apt update
    sudo apt install -y fastfetch
  else
    echo "Skipping install - the config will still be set up for later."
  fi
fi

# 2. config + jellyfish logo
mkdir -p "$CONF"
if [ -f "$CONF/config.jsonc" ] && ! grep -q jellyfish.txt "$CONF/config.jsonc" \
   && [ ! -f "$CONF/config.jsonc.before-jellyfish" ]; then
  cp "$CONF/config.jsonc" "$CONF/config.jsonc.before-jellyfish"
fi

cat > "$CONF/jellyfish.txt" <<'LOGO'
$1        _.-~~~~~~-._
$1     .-'  .  ~~  .  '-.
$1   .'  ~   .----.   ~  '.
$1  /  .   ,'      ',   .  \
$1 |  ~   (   ~~~~   )   ~  |
$1  \  .   '.______.'   .  /
$2    '~._.~-.____.-~._.~'
$3     ( (  ( (  ) )  ) )
$4     ) )  ) )  ( (  ( (
$3     ( (  ( (  ) )  ) )
$4      ) )  )    (  ( (
$5      (    (    )    )
$5         )        (
LOGO

cat > "$CONF/config.jsonc" <<'CONFIG'
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "file",
    "source": "~/.config/fastfetch/jellyfish.txt",
    "color": {
      "1": "38;2;217;204;255",
      "2": "38;2;164;140;255",
      "3": "38;2;140;158;255",
      "4": "38;2;183;156;255",
      "5": "38;2;116;82;255"
    },
    "padding": {
      "top": 1,
      "left": 2,
      "right": 4
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "1;38;2;200;180;255",
      "title": "38;2;230;222;255",
      "output": "38;2;230;222;255",
      "separator": "38;2;90;79;136"
    },
    "key": {
      "width": 10
    }
  },
  "modules": [
    {
      "type": "title",
      "format": "{#1;38;2;230;222;255}{1}{#38;2;193;114;255}✿{#1;38;2;230;222;255}{2}{#}"
    },
    {
      "type": "separator",
      "string": "─"
    },
    {
      "type": "os",
      "key": "OS"
    },
    {
      "type": "kernel",
      "key": "Kernel"
    },
    {
      "type": "uptime",
      "key": "Uptime"
    },
    {
      "type": "packages",
      "key": "Packages"
    },
    {
      "type": "shell",
      "key": "Shell"
    },
    {
      "type": "de",
      "key": "Desktop"
    },
    {
      "type": "theme",
      "key": "Theme"
    },
    {
      "type": "icons",
      "key": "Icons"
    },
    {
      "type": "cursor",
      "key": "Cursor"
    },
    {
      "type": "terminal",
      "key": "Terminal"
    },
    {
      "type": "cpu",
      "key": "CPU",
      "format": "{1}"
    },
    {
      "type": "memory",
      "key": "Memory"
    },
    {
      "type": "battery",
      "key": "Battery"
    },
    "break",
    {
      "type": "custom",
      "format": "{#38;2;27;18;64}███{#38;2;90;79;136}███{#38;2;116;82;255}███{#38;2;140;93;217}███{#38;2;140;158;255}███{#38;2;183;156;255}███{#38;2;200;180;255}███{#38;2;230;222;255}███{#}"
    }
  ]
}
CONFIG

# 3. show it when a terminal opens (not in VS Code's small terminal panel)
if [ -f "$HOME/.bashrc" ] && [ ! -f "$HOME/.bashrc.before-fastfetch" ]; then cp "$HOME/.bashrc" "$HOME/.bashrc.before-fastfetch"; fi
remove_block
cat >> "$HOME/.bashrc" <<'BASHRC'
# >>> jellyfish fastfetch >>>
if [[ $- == *i* ]] && [ "$TERM_PROGRAM" != "vscode" ] && command -v fastfetch >/dev/null 2>&1; then
  fastfetch
fi
# <<< jellyfish fastfetch <<<
BASHRC

echo "Installation complete. Open a new terminal window to see the result."
echo "Undo: bash $0 --undo"
