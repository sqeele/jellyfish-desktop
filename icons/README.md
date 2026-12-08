# Icons

`jellyfish-icons.py` recolours the [BeautySolar](https://www.gnome-look.org/p/2037657) icon theme by Sajjad Abdollahzadeh (GPL-3.0) to match the jellyfish palette.

The icon files are not included in this repository, as the author has asked that the theme not be republished under a different name. Download the original theme from the link above and extract it into `~/.icons`.

## Usage

```
python3 jellyfish-icons.py
```

The script processes every icon in three steps and never changes the shapes:

1. **Purple**: all coloured parts are moved into the purple range, keeping their brightness. Greys, black and white are not changed.
2. **Solid**: the translucent background layer is made almost opaque and slightly darker, so the symbol on top remains readable.
3. **Tone**: remaining pink and magenta tones are shifted to the violet used for the folder icons.

Plain single-colour symbolic icons are skipped. Running the script again only processes icons that have not been recoloured yet.

`extras/menu-star.svg` is a white star icon for the Cinnamon menu button.

## Reverting

Before writing any changes, the script saves the original icons in `~/.icons/BeautySolar/original-icons/before-jellyfish.tar.gz` and prints the restore command when it finishes:

```
tar -xzf ~/.icons/BeautySolar/original-icons/before-jellyfish.tar.gz -C ~/.icons/BeautySolar
```
