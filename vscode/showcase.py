"""
Jellyfish tank: a small terminal aquarium demo.

Open this file in Visual Studio Code to preview the Jellyfish Purple theme,
or run it with:  python3 showcase.py
"""
import random
import time
from dataclasses import dataclass

LAVENDER = "\033[38;2;200;180;255m"   # the palette's "Jelly" colour
RESET = "\033[0m"
WIDTH, HEIGHT = 48, 12


@dataclass
class Jellyfish:
    name: str
    x: float
    y: float
    speed: float = 0.6
    sleepy: bool = False

    def swim(self) -> None:
        """Drift up slowly and wobble a little from side to side."""
        if self.sleepy:
            return
        self.x += random.uniform(-1, 1)
        self.y -= self.speed
        if self.y < 0:                      # reached the surface: start again
            self.y = HEIGHT - 1

    def sprite(self) -> str:
        return "(ᵔᴥᵔ)" if self.name == "Mochi" else "(◠‿◠)"


def draw(tank: list[Jellyfish], frame: int) -> str:
    rows = [[" "] * WIDTH for _ in range(HEIGHT)]
    for jelly in tank:
        col = int(jelly.x) % (WIDTH - 5)
        row = int(jelly.y)
        for i, ch in enumerate(jelly.sprite()):
            rows[row][col + i] = ch
    bubbles = "°" if frame % 2 else "o"
    rows[-1][frame % WIDTH] = bubbles
    return "\n".join("".join(r) for r in rows)


def main(frames: int = 40) -> None:
    tank = [Jellyfish(name, random.uniform(0, WIDTH), random.uniform(0, HEIGHT))
            for name in ("Luna", "Mochi", "Pearl")]
    tank[2].sleepy = True

    for frame in range(frames):
        for jelly in tank:
            jelly.swim()
        print("\033[H\033[J" + LAVENDER + draw(tank, frame) + RESET)
        print(f"frame {frame + 1}/{frames} · {len(tank)} jellyfish · deep sea mode")
        time.sleep(0.12)


if __name__ == "__main__":
    main()
