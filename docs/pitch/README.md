# Submission copy and cover art

| File | What it is |
| --- | --- |
| `answer-plain.txt` | Answer to "how you built it" (stack, wiring, partner tech, the hacky bits), plain text for pasting |
| `description-plain.txt` | Answer to "what is this project", plain text for pasting |
| `cover-1920x1080.png` | 16:9 cover image, 1920x1080 |
| `cover-1280x720.png` | The same cover at 720p |
| `make-cover.py` | Builds both covers |
| `art/` | The captures the cover is built from |

## The cover

The cover is the running game, not an illustration. `make-cover.py` takes
`art/city.png` (the fitted city), lifts it so it survives as a thumbnail, lays a
left-leaning scrim under the type, then draws the pixel `SWARMEX` wordmark, the
tagline, a two-line blurb and four chips (`COINGECKO`, `HEDERA TESTNET`,
`SAUCERSWAP`, `PHASER + REACT`). The wordmark uses the same 5x7 pixel glyphs as
the in-game signs, so the type matches the city.

Rebuild with:

```bash
python docs/pitch/make-cover.py
```

To use a different capture, change the `source=` argument in `main()` - for
example `source="welcome.png"` for the front door, or `"fair.png"` for the
rides. All three captures are in `art/`.

Measured on the finished image: 5.0:1 contrast between the wordmark and the
scrim behind it, and the city stays legible across the right half.
