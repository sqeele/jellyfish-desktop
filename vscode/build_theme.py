# Builds the "Jellyfish Purple" VS Code colour theme as an installable .vsix file.
import json, zipfile, os

BG, SIDE, BORDER, LINE = "#16102A", "#120C22", "#2A2142", "#211936"
FG, MUTED, DIM = "#E6DEFF", "#8C82B5", "#6E6494"
LAV, VIOLET, DEEP, PERI = "#C8B4FF", "#C172FF", "#6E56E6", "#8C9EFF"
MINT, YELLOW, PINK, CYAN, ICE = "#7EE0B8", "#F5D38A", "#FF8FB3", "#A8E8F7", "#F4F0FF"
ANSI = ["#1B1240", "#FF6E9C", "#7EE0B8", "#F5D38A", "#8C9EFF", "#C172FF", "#7FD8F0", "#CFC2FF",
        "#5A4F88", "#FF8FB3", "#A3F0D0", "#FFE6A8", "#B3C0FF", "#D9B3FF", "#A8E8F7", "#F4F0FF"]
# high-contrast code colours (version 1.1)
T_FG, T_KW, T_FN, T_STR, T_NUM, T_CONST = "#F6F2FF", "#D29CFF", "#A9BCFF", "#8EF2C8", "#FFDE94", "#FFA6C4"
T_COM, T_PROP, T_OP, T_CLS = "#9A90C8", "#BDF2FF", "#E3DBFF", "#FFEDB0"
ANSI_NAMES = ["Black", "Red", "Green", "Yellow", "Blue", "Magenta", "Cyan", "White"]

colors = {
    # editor
    "editor.background": BG, "editor.foreground": T_FG,
    "editorLineNumber.foreground": "#8A80B4", "editorLineNumber.activeForeground": "#CFC2FF",
    "editor.lineHighlightBackground": LINE, "editor.lineHighlightBorder": "#00000000",
    "editorCursor.foreground": LAV,
    "editor.selectionBackground": DEEP + "66", "editor.inactiveSelectionBackground": DEEP + "33",
    "editor.selectionHighlightBackground": PERI + "26", "editor.wordHighlightBackground": PERI + "22",
    "editor.findMatchBackground": VIOLET + "55", "editor.findMatchHighlightBackground": VIOLET + "2A",
    "editorIndentGuide.background1": BORDER, "editorIndentGuide.activeBackground1": "#5A4F88",
    "editorWhitespace.foreground": "#3A3058", "editorRuler.foreground": BORDER,
    "editorBracketMatch.background": LAV + "22", "editorBracketMatch.border": LAV + "88",
    "editorBracketHighlight.foreground1": LAV, "editorBracketHighlight.foreground2": PERI,
    "editorBracketHighlight.foreground3": PINK, "editorBracketHighlight.foreground4": LAV,
    "editorBracketHighlight.foreground5": PERI, "editorBracketHighlight.foreground6": PINK,
    "editorBracketHighlight.unexpectedBracket.foreground": "#FF6E9C",
    "editorGutter.background": BG,
    "editorGutter.modifiedBackground": PERI, "editorGutter.addedBackground": MINT, "editorGutter.deletedBackground": "#FF6E9C",
    "editorError.foreground": "#FF6E9C", "editorWarning.foreground": YELLOW, "editorInfo.foreground": PERI,
    "editorWidget.background": SIDE, "editorWidget.border": BORDER,
    "editorSuggestWidget.background": SIDE, "editorSuggestWidget.border": BORDER,
    "editorSuggestWidget.selectedBackground": "#3A2D63", "editorSuggestWidget.highlightForeground": LAV,
    "editorHoverWidget.background": SIDE, "editorHoverWidget.border": BORDER,
    "diffEditor.insertedTextBackground": MINT + "22", "diffEditor.removedTextBackground": "#FF6E9C22",
    # tabs
    "editorGroupHeader.tabsBackground": SIDE, "editorGroup.border": BORDER,
    "tab.activeBackground": BG, "tab.inactiveBackground": SIDE, "tab.hoverBackground": "#241C36",
    "tab.activeForeground": ICE, "tab.inactiveForeground": MUTED,
    "tab.activeBorderTop": VIOLET, "tab.border": SIDE,
    "breadcrumb.foreground": "#7E73AD", "breadcrumb.focusForeground": FG,
    # side bar / activity bar / title bar
    "sideBar.background": SIDE, "sideBar.foreground": "#C9BFEA", "sideBar.border": BORDER,
    "sideBarSectionHeader.background": SIDE, "sideBarTitle.foreground": "#9E92CC",
    "activityBar.background": SIDE, "activityBar.foreground": LAV, "activityBar.inactiveForeground": DIM,
    "activityBar.activeBorder": LAV, "activityBar.border": BORDER,
    "activityBarBadge.background": DEEP, "activityBarBadge.foreground": "#FFFFFF",
    "titleBar.activeBackground": SIDE, "titleBar.activeForeground": "#B9AEDD",
    "titleBar.inactiveBackground": SIDE, "titleBar.inactiveForeground": DIM, "titleBar.border": BORDER,
    "list.activeSelectionBackground": "#2E2448", "list.activeSelectionForeground": ICE,
    "list.inactiveSelectionBackground": "#2A2140", "list.hoverBackground": "#241C36",
    "list.focusOutline": DEEP, "list.highlightForeground": LAV,
    # status bar
    "statusBar.background": DEEP, "statusBar.foreground": ICE, "statusBar.border": DEEP,
    "statusBar.noFolderBackground": DEEP, "statusBar.debuggingBackground": VIOLET,
    "statusBarItem.hoverBackground": "#7F69F0", "statusBarItem.remoteBackground": VIOLET,
    # panel + terminal
    "panel.background": SIDE, "panel.border": BORDER,
    "panelTitle.activeBorder": VIOLET, "panelTitle.activeForeground": ICE, "panelTitle.inactiveForeground": "#7E73AD",
    "terminal.background": SIDE, "terminal.foreground": FG,
    "terminalCursor.foreground": LAV, "terminal.selectionBackground": DEEP + "66",
    # inputs, buttons, menus
    "focusBorder": DEEP, "selection.background": DEEP + "88", "widget.shadow": "#0A061488",
    "input.background": "#241C36", "input.border": BORDER, "input.foreground": FG, "input.placeholderForeground": DIM,
    "inputOption.activeBorder": VIOLET,
    "dropdown.background": "#241C36", "dropdown.border": BORDER,
    "button.background": DEEP, "button.foreground": "#FFFFFF", "button.hoverBackground": "#7F69F0",
    "button.secondaryBackground": "#2E2448", "button.secondaryForeground": FG,
    "badge.background": DEEP, "badge.foreground": "#FFFFFF",
    "menu.background": SIDE, "menu.foreground": FG, "menu.selectionBackground": "#3A2D63", "menu.border": BORDER,
    "quickInput.background": SIDE, "notifications.background": SIDE, "notifications.border": BORDER,
    "scrollbarSlider.background": LAV + "22", "scrollbarSlider.hoverBackground": LAV + "38",
    "scrollbarSlider.activeBackground": LAV + "50",
    "textLink.foreground": "#B3C0FF", "textLink.activeForeground": LAV,
    # git colours in the file list
    "gitDecoration.modifiedResourceForeground": YELLOW, "gitDecoration.untrackedResourceForeground": MINT,
    "gitDecoration.deletedResourceForeground": "#FF6E9C", "gitDecoration.ignoredResourceForeground": "#5A4F88",
    "gitDecoration.conflictingResourceForeground": PINK,
}
for i, name in enumerate(ANSI_NAMES):
    colors[f"terminal.ansi{name}"] = ANSI[i]
    colors[f"terminal.ansiBright{name}"] = ANSI[i + 8]

def rule(name, scope, fg, style=None):
    s = {"foreground": fg}
    if style: s["fontStyle"] = style
    return {"name": name, "scope": scope, "settings": s}

token_colors = [
    rule("Comments", ["comment", "punctuation.definition.comment"], T_COM, "italic"),
    rule("Strings", ["string", "string.template"], T_STR),
    rule("Numbers", ["constant.numeric"], T_NUM),
    rule("true / false / null", ["constant.language"], T_CONST),
    rule("Keywords", ["keyword", "keyword.control", "storage.type", "storage.modifier", "keyword.other"], T_KW),
    rule("Operators", ["keyword.operator", "punctuation.separator", "punctuation.terminator", "punctuation.accessor"], T_OP),
    rule("Functions", ["entity.name.function", "support.function", "meta.function-call entity.name.function"], T_FN),
    rule("Variables", ["variable", "variable.other.readwrite"], T_FG),
    rule("Parameters", ["variable.parameter"], T_PROP),
    rule("Properties", ["variable.other.property", "support.variable.property", "meta.object-literal.key",
                        "support.type.property-name"], T_PROP),
    rule("Classes and types", ["entity.name.type", "entity.name.class", "support.class", "support.type"], T_CLS),
    rule("Template ${ }", ["punctuation.definition.template-expression"], T_KW),
    rule("HTML tags", ["entity.name.tag"], T_CONST),
    rule("HTML/CSS attributes", ["entity.other.attribute-name"], LAV),
    rule("CSS values", ["support.constant.property-value", "constant.other.color", "keyword.other.unit"], T_NUM),
    rule("Markdown headings", ["markup.heading", "entity.name.section"], LAV, "bold"),
    rule("Markdown bold", ["markup.bold"], PINK, "bold"),
    rule("Markdown italic", ["markup.italic"], CYAN, "italic"),
    rule("Invalid", ["invalid"], "#FF6E9C"),
]

theme = {
    "$schema": "vscode://schemas/color-theme",
    "name": "Jellyfish Purple",
    "type": "dark",
    "semanticHighlighting": True,
    "colors": colors,
    "tokenColors": token_colors,
    "semanticTokenColors": {
        "function": T_FN, "method": T_FN, "parameter": T_PROP, "property": T_PROP,
        "variable": T_FG, "class": T_CLS, "type": T_CLS, "keyword": T_KW,
    },
}

package = {
    "name": "jellyfish-purple", "displayName": "Jellyfish Purple",
    "description": "A soft purple colour theme that matches the Jellyfish Purple terminal.",
    "version": "1.1.0", "publisher": "jellyfish-desktop", "engines": {"vscode": "^1.70.0"},
    "categories": ["Themes"],
    "contributes": {"themes": [{"label": "Jellyfish Purple", "uiTheme": "vs-dark",
                                "path": "./themes/jellyfish-purple-color-theme.json"}]},
}

manifest = """<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="jellyfish-purple" Version="1.1.0" Publisher="jellyfish-desktop" />
    <DisplayName>Jellyfish Purple</DisplayName>
    <Description xml:space="preserve">A soft purple colour theme that matches the Jellyfish Purple terminal.</Description>
    <Tags>theme,color-theme,purple</Tags>
    <Categories>Themes</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.70.0" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui,workspace" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
  </Assets>
</PackageManifest>
"""
content_types = """<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json" /><Default Extension=".vsixmanifest" ContentType="text/xml" /></Types>
"""

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jellyfish-purple-1.1.0.vsix")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", content_types)
    z.writestr("extension.vsixmanifest", manifest)
    z.writestr("extension/package.json", json.dumps(package, indent=2))
    z.writestr("extension/themes/jellyfish-purple-color-theme.json", json.dumps(theme, indent=2))
print("built", out, os.path.getsize(out), "bytes;", len(colors), "UI colours,", len(token_colors), "code colour rules")
