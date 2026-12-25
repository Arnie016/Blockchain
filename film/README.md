# SMALLER

A five and a half minute film about the machine that prints computer chips. You start at human height
and shrink, step by step, until you are standing between atoms. 1920 × 1080, 24 frames per second, with
narration, sound and captions.

Every picture is computed by the code in this folder. There is no stock footage, no image generator and no
video generator. The person is a skinned body with simulated cloth, and the transistor is the real output of
`../nanosheet-fab`.

The finished video is not stored here because of its size. The steps below rebuild it.

## How it is made

| Part | Files |
| --- | --- |
| Script, pauses and captions | `script.py` |
| Narration (Kokoro, runs offline) | `tts.py`, checked by speech recognition in `asr.py` |
| Timeline, title and map data | `prep.py` writes `timeline.txt` and `assets/` |
| Person: body, suit, hood, mask, goggles | `human/build.py`, cloth in `human/sim.cpp`, poses in `pose.h` and `person.h` |
| Transistor volume | `dump.mjs` exports it from Nanosheet Fab in a browser |
| Solid objects, by path tracing (Embree and Open Image Denoise) | `rt.h`, models in `solid.h` |
| Light, plasma, sparks and dust, as moving points | `core.h` |
| Scenes and cameras | `shots.h`, `shots_a.h` to `shots_e.h` |
| Sound and music, synthesised | `sound.py` |
| Captions and labels | `subs.py` |

## Rebuild

Needs a C++17 compiler, ffmpeg with libass, Python 3 with numpy, scipy, Pillow and soundfile, and Node with
Playwright. Put Embree 4.4 in `rt/embree` and Open Image Denoise 2.3 in `rt/oidn`, or point `RT` at them.
Kokoro's model and voice files go in `tts/`, the Red Hat Display and Red Hat Text fonts in `fonts/`, and a
night map of Earth at `assets/night.jpg`, and Natural Earth's 1:50m countries at
`assets/ne_50m_admin_0_countries.geojson`. `prep.py` holds the path of the title font near the top.

```sh
python3 tts.py && python3 prep.py            # narration, then timeline and map data
(cd human && blender -b -P build.py -- <mpfb2 data> && g++ -O3 -march=native -ffast-math -std=c++17 -o sim sim.cpp \
  && xargs -P4 -L1 ./sim < jobs.txt)         # the person, then the cloth for each pose
node dump.mjs                                # transistor, with the repo served on port 8772
./mk.sh film_bin && cp film_bin film_run
python3 sound.py && python3 subs.py          # mix.wav and film.ass
./all.sh                                     # 85 pieces into seg/; can be stopped and restarted
```

`python3 chk.py` checks the pieces and `./join.sh smaller.mp4` joins them, burns in the captions and adds the sound. On the finished film, `check_speech.py` compares the narration with the captions (give it a 16 kHz mono WAV) and `check_sync.py` compares flashes with bangs. `pv.py` draws quick previews, for
example `python3 pv.py out.png 640 3 5.0 b6+.5 z4+1`.

## What is real and what is imagined

Figures up to the Jalapeño chip come from the sources below. Shapes are simplified: the inside of the machine
is laid out so it can be understood, not copied from drawings. Sizes, speeds and counts are rounded.

Everything after "imagine ten more years of it" is imagination, not a forecast.

- ASML, [mechanics and mechatronics](https://www.asml.com/en/technology/lithography-principles/mechanics-and-mechatronics):
  mask acceleration, 20,000 position checks a second, accuracy, people involved
- ASML, [light and lasers](https://www.asml.com/en/technology/lithography-principles/light-and-lasers): tin drops,
  the two laser pulses, plasma temperature
- [Interview with ZEISS on EUV mirrors](https://world-of-photonics.com/en/photonics-industry-portal/dr-kuerz/): a mirror
  the size of Germany would deviate by 0.1 mm
- Intel, [installing a High NA machine](https://www.youtube.com/watch?v=WHmRj2mZ-dk): size, weight and crates
- OpenAI, [the Jalapeño inference chip](https://openai.com/index/openai-broadcom-jalapeno-inference-chip/), and
  [Broadcom's release](https://www.broadcom.com/company/news/product-releases/64506)

Not affiliated with or endorsed by any company named.

## Licences of what it uses

Body data from MakeHuman (CC0). Kokoro (Apache 2.0). Red Hat fonts (SIL Open Font License). Embree and Open
Image Denoise (Apache 2.0). Night map:
[The earth at night](https://commons.wikimedia.org/wiki/File:The_earth_at_night.jpg), NASA Earth Observatory (public domain).
Border of Germany from Natural Earth (public domain).
