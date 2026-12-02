"""Where the film's working files are: outside the repository, because they come to about six gigabytes and some
are licensed. The default is ~/renders/pucksley/film1, beside the other films' work in ~/renders; set
PUCKSLEY_FILM_DIR to put them somewhere else.

  assets/        what was fetched or paid for once: the Poly Haven models (fetch_assets.py), the music and its
                 stems (film_music.py), the sound effects (film_effects.py), the lines already spoken
                 (film_voice.py), the talking face's frames from Openspline (face_capture.py) and its portrait
  out/           everything rendered or mixed from them, which can all be made again: the drawn pieces, frames,
                 finished frames, the sound tracks, stills and logs
  out/renders/   the finished films

The keys for ElevenLabs, Azure Speech and Epidemic Sound are read from the file named by FILM_KEYS, or
~/renders/Keys.txt (KEYS here), which every film shares.
"""
import os

HOME = os.path.expanduser('~')
ROOT = os.environ.get('PUCKSLEY_FILM_DIR', os.path.join(HOME, 'renders', 'pucksley', 'film1'))
ASSETS, OUT = os.path.join(ROOT, 'assets'), os.path.join(ROOT, 'out')
RENDERS = os.path.join(OUT, 'renders')
KEYS = os.path.join(HOME, 'renders', 'Keys.txt')            # the default only: FILM_KEYS, when set, wins
for _d in (ASSETS, OUT, RENDERS):
    os.makedirs(_d, exist_ok=True)


def asset(*parts):
    return os.path.join(ASSETS, *parts)


def out(*parts):
    return os.path.join(OUT, *parts)
