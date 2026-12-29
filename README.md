<p align="center"><img src="assets/inkloop.png" width="144" height="144" alt="Inkloop logo"></p>

# Inkloop

**What does your handwriting sound like?**

[Download Inkloop](https://github.com/TheColby/inkloop/raw/refs/heads/main/inkloop.html) and open it in a browser, press Play, clear the example and write your name. Export an editable HTML sketch and ask a friend to add a second color. Everything runs offline, including the encoders.

## Three instruments on one page

Choose a color and pick a sound from the drop-down. Each color remembers its own patch. Switching patches changes all strokes in that color. The 48 synthesized sounds range from organ stops and mallet instruments to FM bells, basses and pads. They are interpretations made with oscillators, not recordings.

Draw higher for higher notes. Tap for one attack. Horizontal lines repeat and vertical strokes stack notes into chords. Changes enter playback on release. Undo restores drawings, including after Clear. Save before closing.

## Tuning

Choose a root from C through B and a range of one to three octaves. The lower edge starts at the selected pitch class in octave 3, relative to A4 = 440 Hz. Bass and 16′ patches sound an octave lower.

The 71 presets include modes, just and Pythagorean tunings, and 31 equal divisions of the octave ranging from 5 to 96 divisions. Choose Custom to mix cents and frequency ratios, then press Enter or click outside the field. Try these intervals

    1/1 9/8 5/4 11/8 3/2 13/8 7/4

Use ascending values, up to 127 pitches per octave and 255 characters. Unison and the repeating octave are implicit. Dense scales automatically narrow the range when selected so the drawing’s 128 vertical positions can reach every degree. Widening the range manually can skip steps.

## Rhythm

Tempo is in quarter notes per minute. A beat here is one denominator unit. Each beat is divided into four equal steps. Meter controls barlines, and Beats per loop controls the total length. Click One bar to match the numerator.

| Meter | Beats | Duration at 120 BPM |
| --- | ---: | ---: |
| 7/8 | 7 | 1.75 s |
| 5/4 | 10 | 5 s |
| 13/16 | 26 | 3.25 s |
| 7/10 | 7 | 1.4 s |

Numerators run from 1 to 64 and denominators from 1 to 32, including non-powers of two. Loops are limited to 64 beats or 16 whole notes, whichever is shorter. Long or dense loops can take time to render.

## Export

- Editable HTML saves the complete instrument, strokes and settings. Open the file directly to edit. To load a first-version sketch into this build, append its old remix fragment to the new page URL.
- WAV and FLAC use identical 44.1 kHz, 16-bit mono samples with decays folded across the loop boundary. FLAC omits the optional MD5. Use either for sample-exact loops.
- MP3 uses 192 kbps mono via [lamejs](https://github.com/zhuker/lamejs) and [LAME](https://lame.sourceforge.io/). Encoder delay and padding may add silence. See vendor/NOTICE for LGPL details.
- MIDI uses format 0, approximates patches with General MIDI programs and assumes ±2 semitones of pitch bend. It supports 15 simultaneous combinations of color and pitch bend. Some players ignore bends. For non-power-of-two denominators, the exported meter and tempo are adjusted together to preserve timing.
- On HTTP or HTTPS, remix links store settings and strokes in the URL fragment. Anyone with the URL can read the sketch. Localhost links require the same local server.

## Development

Use Node 22 or newer. Edit template.html, app.js, engine.js or codecs.js and rebuild the self-contained file.

    node build.mjs
    node --test test.cjs

The build inlines vendor/lame.min.js unchanged. Replace that file to relink the encoder. Serve the built file as index.html for static hosting. The tests use a simulated DOM. Check real playback, downloads and touch input in browsers before release.

Created by Colby Leider.

## License

Colby Leider’s original Inkloop code is available under the [MIT License](LICENSE).

The bundled [lamejs MP3 encoder](https://github.com/zhuker/lamejs) retains its [LGPL v3 license](vendor/LGPL-3.0.txt). See the [third-party notice](vendor/NOTICE) and [encoder source](https://github.com/zhuker/lamejs/tree/master/src). The standalone HTML includes both licenses. To use a modified encoder, replace `vendor/lame.min.js` and run `node build.mjs`.
