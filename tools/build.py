#!/usr/bin/env python3
"""Build the app from its source, one file per area.

src/page.html is the frame; src/styles/ are its styles and src/app/ its code, joined in the order below.
This writes:
  index.html   the page + the app's head (icon, manifest, app.css) + its data connection (config, Supabase, bridge),
               placed right after <body>, where the kit puts its mock.
  import.html  the account page (sign out, bring in a backup), with the page's own stylesheet so it looks the same.

usage: python3 tools/build.py                 writes index.html and import.html
       python3 tools/build.py --page OUT      writes only the joined page, for the kit
"""
import hashlib, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

STYLES = 'base report iphone helpers'.split()   # a later file wins over an earlier one
SCRIPTS = ('base facts bills debts card spending pocket budget transfers pay check plan wayout route brazil milestones energy compare ready balance advisor '
           'report year today week settings motion app').split()   # what a file works out while it loads only uses the files before it; app.js starts everything

def read(f): return open(os.path.join(ROOT, f), encoding='utf-8').read()
def joined():
    """The whole page as one text: the frame with every style and every area in it."""
    for d, ext, names in (('styles', '.css', STYLES), ('app', '.js', SCRIPTS)):
        there = sorted(os.listdir(os.path.join(ROOT, 'src', d))); listed = sorted(n + ext for n in names)
        if there != listed: sys.exit(f'build: src/{d} and its list in tools/build.py differ: {sorted(set(there) ^ set(listed))}')
    return (read('src/page.html').replace('{{STYLES}}', ''.join(read(f'src/styles/{n}.css') for n in STYLES))
            .replace('{{SCRIPTS}}', ''.join(read(f'src/app/{n}.js') for n in SCRIPTS)))

def v(f): return f + '?v=' + hashlib.sha1(open(os.path.join(ROOT, f), 'rb').read()).hexdigest()[:10]   # a new version of a file gets a new address, so phones never keep an old copy
def once(s, a, label):
    n = s.count(a)
    if n != 1: sys.exit(f'build: expected one {label} in the page, found {n}')

def main():
    page = joined()
    if sys.argv[1:2] == ['--page']: open(sys.argv[2], 'w', encoding='utf-8').write(page); return
    APP_HEAD = (f'<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><script src="{v("app/icon.js")}"></script>'
                '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
                '<meta name="apple-mobile-web-app-title" content="Week by Week"><meta name="apple-mobile-web-app-status-bar-style" content="default">'
                f'<link rel="stylesheet" href="{v("app/app.css")}">')
    APP_SCRIPTS = f'<script src="{v("app/config.js")}"></script><script src="{v("app/vendor/supabase.js")}"></script><script src="{v("app/bridge.js")}"></script>'

    once(page, '</head>', '</head>'); once(page, '<body>', '<body>')
    index = page.replace('</head>', APP_HEAD + '</head>', 1).replace('<body>', '<body>' + APP_SCRIPTS, 1)
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(index)

    style = re.search(r'<style>.*?</style>', page, flags=re.S).group(0)   # the page's stylesheet
    tpl = open(os.path.join(ROOT, 'app/import.tpl.html'), encoding='utf-8').read()
    imp = tpl.replace('{{APP_HEAD}}', APP_HEAD).replace('{{PAGE_STYLE}}', style).replace('{{APP_SCRIPTS}}', APP_SCRIPTS + f'<script src="{v("app/import.js")}"></script>')
    open(os.path.join(ROOT, 'import.html'), 'w', encoding='utf-8').write(imp)
    print(f'index.html {len(index):,} bytes, import.html {len(imp):,} bytes')

if __name__ == '__main__': main()
