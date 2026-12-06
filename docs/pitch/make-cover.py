"""Build the SWARMEX cover image (16:9) from a real capture of the city.

    python docs/pitch/make-cover.py

Writes docs/pitch/cover-1920x1080.png and docs/pitch/cover-1280x720.png.

The art is the running game, not an illustration: the fitted city capture is
dimmed under a teal scrim, then the pixel wordmark and the mono labels are drawn
on top with the same palette and the same 64-grid pixel rule the game art uses.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = Path(__file__).parent
ART = HERE / "art"

# The city palette.
DEEP = (0x18, 0x2B, 0x35)
INK = (0x0C, 0x16, 0x1B)
MINT = (0x74, 0xEA, 0xD8)
AMBER = (0xFF, 0xBF, 0x53)
CORAL = (0xF4, 0x7B, 0x68)
CREAM = (0xF4, 0xE6, 0xC9)

MONO = "C:/Windows/Fonts/consola.ttf"
MONO_BOLD = "C:/Windows/Fonts/consolab.ttf"

# 5x7 pixel glyphs, the same lettering the in-game signs use.
GLYPHS = {
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
}


def wordmark(value, scale, color=CREAM, shadow=INK):
    """Pixel lettering with a one-pixel ink drop shadow."""
    gap = 1
    width = len(value) * (5 + gap) * scale
    height = 7 * scale
    image = Image.new("RGBA", (width + scale, height + scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    for layer, ink in ((1, shadow), (0, color)):
        cursor = layer * scale
        for letter in value.upper():
            glyph = GLYPHS[letter]
            for row, line in enumerate(glyph):
                for column, bit in enumerate(line):
                    if bit != "1":
                        continue
                    x = cursor + column * scale
                    y = row * scale + layer * scale
                    draw.rectangle((x, y, x + scale - 1, y + scale - 1), fill=ink)
            cursor += (5 + gap) * scale
    return image


def coin(size):
    """The mark: a mint coin holding an ink skyline and a coin moon."""
    grid = 64
    small = Image.new("RGBA", (grid, grid), (0, 0, 0, 0))
    draw = ImageDraw.Draw(small)
    draw.ellipse((2, 2, grid - 3, grid - 3), fill=MINT)
    draw.ellipse((5, 5, grid - 6, grid - 6), fill=DEEP)
    for left, top, right in [
        (12, 44, 18),
        (20, 34, 27),
        (29, 26, 36),
        (38, 40, 44),
        (46, 32, 52),
    ]:
        draw.rectangle((left, top, right, 53), fill=INK)
    for x, y, color in [
        (14, 46, MINT),
        (15, 49, AMBER),
        (22, 36, AMBER),
        (24, 39, MINT),
        (31, 28, MINT),
        (33, 31, AMBER),
        (31, 34, CORAL),
        (40, 42, MINT),
        (41, 46, AMBER),
        (47, 34, AMBER),
        (49, 37, MINT),
    ]:
        draw.rectangle((x, y, x + 1, y + 1), fill=color)
    draw.rectangle((11, 54, grid - 12, 55), fill=MINT)
    draw.ellipse((29, 10, 38, 19), fill=AMBER)
    draw.rectangle((33, 12, 34, 17), fill=INK)
    return small.resize((size, size), Image.NEAREST)


def cover(width, height, source="city.png", zoom=1.18):
    shot = Image.open(ART / source).convert("RGB")
    scale = max(width / shot.width, height / shot.height) * zoom
    scaled = shot.resize(
        (int(shot.width * scale) + 1, int(shot.height * scale) + 1), Image.LANCZOS
    )
    left = (scaled.width - width) // 2
    top = (scaled.height - height) // 2
    canvas = scaled.crop((left, top, left + width, top + height)).convert("RGBA")
    # The game is drawn for a dark room; lift it so it survives as a thumbnail.
    canvas = ImageEnhance.Brightness(canvas).enhance(1.55)
    canvas = ImageEnhance.Contrast(canvas).enhance(1.08)
    canvas = ImageEnhance.Color(canvas).enhance(1.2)

    # Scrim that leans left, so the type is readable and the city stays visible.
    scrim = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(scrim)
    for x in range(width):
        across = 1 - x / width
        alpha = 255 * (0.14 + 0.52 * across ** 1.6)
        draw.line((x, 0, x, height), fill=(*INK, int(alpha)))
    for y in range(height):
        extra = 255 * 0.16 * (1 - y / height)
        draw.line((0, y, width, y), fill=(*INK, int(extra)))
    canvas = Image.alpha_composite(canvas, scrim)

    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        (-width * 0.12, height * 0.05, width * 0.55, height * 0.72),
        fill=(*DEEP, 90),
    )
    canvas = Image.alpha_composite(canvas, glow.filter(ImageFilter.GaussianBlur(width // 14)))

    # Frame: a hairline mint border and a pixel corner tick, like the site chrome.
    hair = ImageDraw.Draw(canvas)
    inset = max(6, width // 120)
    hair.rectangle(
        (inset, inset, width - inset - 1, height - inset - 1),
        outline=(*MINT, 70),
        width=max(1, width // 640),
    )

    pad = int(width * 0.07)
    mark_size = int(height * 0.115)
    canvas.alpha_composite(coin(mark_size), (pad, int(height * 0.13)))

    kicker_font = ImageFont.truetype(MONO_BOLD, int(height * 0.026))
    kicker = "WELCOME TO THE CITY OF"
    kicker_xy = (pad + mark_size + int(width * 0.018), int(height * 0.155))
    # Tracked-out mono, the way the site labels its panels.
    cursor = kicker_xy[0]
    for letter in kicker:
        canvas.alpha_composite(
            Image.new("RGBA", (1, 1)), (0, 0)
        )  # keep the draw order explicit
        hair.text((cursor, kicker_xy[1]), letter, font=kicker_font, fill=(*MINT, 255))
        cursor += hair.textlength(letter, font=kicker_font) + int(height * 0.008)

    word = wordmark("SWARMEX", max(4, int(height * 0.0175)))
    canvas.alpha_composite(word, (pad, int(height * 0.215)))

    tag_font = ImageFont.truetype(MONO_BOLD, int(height * 0.033))
    tag = "A CITY WHERE CRYPTO MEETS ENTERTAINMENT."
    canvas.alpha_composite(Image.new("RGBA", (1, 1)), (0, 0))
    hair.text((pad, int(height * 0.245) + word.height), tag, font=tag_font, fill=(*AMBER, 255))

    rule_y = int(height * 0.245) + word.height + int(height * 0.075)
    hair.rectangle((pad, rule_y, pad + int(width * 0.09), rule_y + max(3, height // 260)), fill=(*AMBER, 255))

    blurb_font = ImageFont.truetype(MONO, int(height * 0.024))
    lines = [
        "An AI agent follows CoinGecko prices and the crypto news,",
        "and publishes them into a pixel-art city you can walk through.",
    ]
    for index, line in enumerate(lines):
        hair.text(
            (pad, rule_y + int(height * 0.045) + index * int(height * 0.038)),
            line,
            font=blurb_font,
            fill=(*CREAM, 225),
        )

    # Chips along the bottom: what is inside, in the site's own words.
    chips = ["COINGECKO", "HEDERA TESTNET", "SAUCERSWAP", "PHASER + REACT"]
    chip_font = ImageFont.truetype(MONO_BOLD, int(height * 0.021))
    chip_h = int(height * 0.045)
    chip_y = height - pad - chip_h
    chip_x = pad
    for chip in chips:
        chip_w = int(hair.textlength(chip, font=chip_font)) + int(width * 0.02)
        hair.rectangle(
            (chip_x, chip_y, chip_x + chip_w, chip_y + chip_h),
            outline=(*MINT, 120),
            width=max(1, width // 900),
        )
        hair.text(
            (chip_x + int(width * 0.01), chip_y + int(chip_h * 0.28)),
            chip,
            font=chip_font,
            fill=(*MINT, 235),
        )
        chip_x += chip_w + int(width * 0.012)

    return canvas.convert("RGB")


def main():
    for width, height, name in (
        (1920, 1080, "cover-1920x1080.png"),
        (1280, 720, "cover-1280x720.png"),
    ):
        image = cover(width, height)
        image.save(HERE / name)
        print("wrote", name, image.size)


if __name__ == "__main__":
    main()
