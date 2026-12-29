#!/usr/bin/env python3
"""Make the app's test kit: the kit's wbw_check.py runs the page with mock.js; for the app, mock.js becomes
the real supabase-js + the fake Supabase (test/fake_supabase.js) + a fake phone for notifications (test/fake_push.js) + the app's bridge + the download recorder.
So the kit plays the page through the very same connection the app uses.

usage: python3 test/make_kit.py OUT_DIR   (the app's own copy of the kit's wbw_check.py is test/wbw_check.py)
"""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
parts = ['app/vendor/supabase.js', 'test/fake_supabase.js', 'test/fake_push.js', 'app/bridge.js', 'test/after_bridge.js']
open(os.path.join(out, 'mock.js'), 'w', encoding='utf-8').write('\n;\n'.join(open(os.path.join(ROOT, p), encoding='utf-8').read() for p in parts))
for f in ('wbw_check.py', 'grow_data.py', 'household.py'): shutil.copy(os.path.join(ROOT, 'test', f), os.path.join(out, f))
print('app kit ready in', out)
