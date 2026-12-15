"""Check Expo's generated launch resources. Pass a prebuilt mobile project directory."""
import json
import plistlib
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def png_size(path):
    with path.open("rb") as stream:
        header = stream.read(24)
    assert header[:8] == b"\x89PNG\r\n\x1a\n", path
    return struct.unpack(">II", header[16:24])


def inspect_launch(project):
    fonts = {
        "AivoBody.ttf",
        "AivoHeading.ttf",
        "AivoButton.ttf",
        "AivoLabel.ttf",
        "AivoEyebrow.ttf",
        "Inter_400Regular.ttf",
        "Inter_700Bold.ttf",
    }
    ios = next((project / "ios").glob("*/SplashScreen.storyboard")).parent
    storyboard = ET.parse(ios / "SplashScreen.storyboard")
    mark = storyboard.find(".//image[@name='SplashScreenLogo']")
    assert (mark.get("width"), mark.get("height")) == ("128", "128")
    constraints = storyboard.findall(".//constraint[@firstItem='EXPO-SplashScreen']")
    assert {"centerX", "centerY"} <= {item.get("firstAttribute") for item in constraints}
    assert not storyboard.findall(".//label")
    info = plistlib.loads((ios / "Info.plist").read_bytes())
    assert info["UIUserInterfaceStyle"] == "Light"
    assert info["UIStatusBarStyle"] == "UIStatusBarStyleDarkContent"
    assert fonts <= set(info["UIAppFonts"])
    xcassets = ios / "Images.xcassets"
    rgb = json.loads((xcassets / "SplashScreenBackground.colorset/Contents.json").read_text())
    color = rgb["colors"][0]["color"]["components"]
    assert tuple(round(float(color[key]) * 255) for key in ("red", "green", "blue")) == (249, 248, 254)
    imageset = xcassets / "SplashScreenLogo.imageset"
    for entry in json.loads((imageset / "Contents.json").read_text())["images"]:
        width = 128 * int(entry["scale"][0])
        assert png_size(imageset / entry["filename"]) == (width, width)

    main = project / "android/app/src/main"
    res = main / "res"
    styles = ET.parse(res / "values/styles.xml")
    for theme in ("AppTheme", "Theme.App.SplashScreen"):
        style = styles.find(f".//style[@name='{theme}']")
        assert style.find("item[@name='android:windowLightStatusBar']").text == "true"
    launcher = styles.find(".//style[@name='Theme.App.SplashScreen']")
    assert launcher.find("item[@name='windowSplashScreenAnimatedIcon']").text == "@drawable/splashscreen_logo"
    assert launcher.find("item[@name='windowSplashScreenBackground']").text == "@color/splashscreen_background"
    colors = ET.parse(res / "values/colors.xml")
    assert colors.find("color[@name='splashscreen_background']").text.upper() == "#F9F8FE"
    strings = ET.parse(res / "values/strings.xml")
    assert strings.find("string[@name='expo_system_ui_user_interface_style']").text == "light"
    assert fonts <= {f.name for f in (main / "assets/fonts").glob("*.ttf")}
    sizes = {"mdpi": 288, "hdpi": 432, "xhdpi": 576, "xxhdpi": 864, "xxxhdpi": 1152}
    for density, width in sizes.items():
        assert png_size(res / f"drawable-{density}/splashscreen_logo.png") == (width, width)

    print("Verified generated iOS and Android launch resources, centered iOS sizing, light UI, "
          "status bars, #F9F8FE splash canvas, embedded Aivo and Inter font files, three iOS scales and five Android densities.")


if __name__ == "__main__":
    inspect_launch(Path(sys.argv[1]) if len(sys.argv) > 1 else Path.cwd())
