<p align="center"><img src="assets/banner.png" alt="jellyfish desktop"></p>

<p align="center">
  <img src="https://img.shields.io/badge/Linux_Mint-22.3-C8B4FF?style=flat-square&labelColor=140A26" alt="Linux Mint 22.3">
  <img src="https://img.shields.io/badge/Cinnamon-6.6-C8B4FF?style=flat-square&labelColor=140A26" alt="Cinnamon 6.6">
  <img src="https://img.shields.io/badge/license-GPL--3.0-C8B4FF?style=flat-square&labelColor=140A26" alt="GPL-3.0">
</p>

A lavender and deep indigo desktop theme for **Linux Mint Cinnamon**. It covers the GTK theme, window buttons, icons, cursors, desklets, terminal, Visual Studio Code and Spotify, all built on a single colour palette.

![desktop](screenshots/desktop.png)

| VS Code | Spotify |
|---|---|
| ![vscode](screenshots/vscode.png) | ![spotify](screenshots/spotify.png) |

## Palette

![jellyfish palette](palette/palette.png)

The full list of 21 colours with hex codes is in [`palette/`](palette/README.md). The palette is also provided as CSS variables, JSON and a GIMP/Inkscape palette file.

## What's inside

| Folder | Contents |
|---|---|
| [`gtk-theme/`](gtk-theme) | Builds **Mint-Y-Dark-Jellyfish**: a copy of Mint-Y-Dark-Purple whose greys become dark purples of the same brightness, plus line-art ring window buttons and a lavender glass hover for panel icons |
| [`icons/`](icons) | Script that recolours the BeautySolar icon theme to match the palette |
| [`cursors/`](cursors) | **CatPawLineart**, a line-art cat-paw cursor theme |
| [`desklets/`](desklets) | Liquid-glass desklets: a **jellyfish tank** and a **system monitor** |
| [`terminal/`](terminal) | GNOME Terminal profile, a ✿ prompt and a **fastfetch** jellyfish |
| [`vscode/`](vscode) | **Jellyfish Purple** high-contrast colour theme |
| [`spotify/`](spotify) | Spicetify colour scheme |
| [`wallpaper/`](wallpaper) | Jellyfish wallpaper |

## Install

```bash
git clone https://github.com/sqeele/jellyfish-desktop
cd jellyfish-desktop
./install.sh
```

The installer prompts for each component separately, so any combination can be installed. Each component can also be installed on its own; usage is described at the top of every script.

**Requirements:**

- Linux Mint with Cinnamon (tested on Mint 22.3 / Cinnamon 6.6)
- [BeautySolar icons](https://www.gnome-look.org/p/2037657) in `~/.icons` (for the icon part)
- [Blur Cinnamon](https://cinnamon-spices.linuxmint.com/extensions/view/104) (optional) for the glass effect, see [Glass effect](#glass-effect-optional)

## Glass effect (optional)

The blurred glass behind the menu, panels and desklets comes from the [Blur Cinnamon](https://cinnamon-spices.linuxmint.com/extensions/view/104) extension. It is not part of the installer, as it is installed and configured through Cinnamon itself:

1. Open **System Settings › Extensions › Download**, search for **Blur Cinnamon** and install it.
2. In the **Manage** tab, select Blur Cinnamon and click **+** to enable it.
3. Click the **⚙** button to configure it. The screenshots use the **Liquid Glass** blur type for the menu and desklets.

The panels in the screenshots use their own, separate transparency and blur settings. These are a matter of preference and can be adjusted freely in the extension's **Panels** settings. To keep the panels transparent when a window is maximised, untick **Restore theme settings when a window is maximized**.

The lavender glass square behind hovered and open panel icons comes from the theme, not from Blur Cinnamon. For it to show, leave **Dim the background of hovered panel applets** switched off in the extension's **Panels** settings, as that option draws its own darker square on top.

## Undo

No original files are overwritten. Each script either creates a backup or prints the command needed to revert it.

- **GTK theme**: the script prints the revert commands when it finishes. Alternatively, select the previous theme in System Settings › Themes and delete `~/.themes/Mint-Y-Dark-Jellyfish`.
- **Icons**: see [`icons/README.md`](icons/README.md)
- **Terminal**: switch profiles in Terminal › Preferences; the prompt section in `~/.bashrc` is marked with comments, and a backup is saved as `~/.bashrc.before-jellyfish`.
- **Fastfetch**: `bash terminal/jellyfish-fastfetch.sh --undo`
- **Spotify**: `bash spotify/jellyfish-spotify.sh --undo`
- **Desklets and cursors**: remove them in System Settings or delete their directories.

## Credits

- **Wallpaper**: [photo](https://unsplash.com/photos/ssoKiuMV6sk) by [Jiayu Chan](https://unsplash.com/@soda_chan) on Unsplash ([Unsplash License](https://unsplash.com/license))
- **Icons**: [BeautySolar](https://www.gnome-look.org/p/2037657) by Sajjad Abdollahzadeh (GPL-3.0), recoloured with the script in `icons/`
- **Cursors**: based on [Cat Paw](https://www.gnome-look.org/p/2383652) by itotm (GPL-3.0)
- **GTK theme**: built from Linux Mint's [Mint-Y themes](https://github.com/linuxmint/mint-themes)
- **Glass blur**: [Blur Cinnamon](https://cinnamon-spices.linuxmint.com/extensions/view/104)
- **Tools**: [fastfetch](https://github.com/fastfetch-cli/fastfetch) and [Spicetify](https://spicetify.app)

## Licence

Released under [GPL-3.0](LICENSE), the licence of the icon and cursor themes this project is based on.
