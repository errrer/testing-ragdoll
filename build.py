#!/usr/bin/env python3
"""Assemble the game. Player, arm, gore and ragdoll code is sliced verbatim out of Unedited: Blackout."""
import re, subprocess, pathlib, sys
here = pathlib.Path(__file__).parent
S = (here/'../src/blackout.html').read_text()

def cut(a, b=None, include_end=False):
    i = S.index(a)
    if b is None:  # one whole line
        return S[i:S.index('\n', i)] + '\n'
    j = S.index(b, i + len(a))
    if include_end:
        j = S.index('\n', j) + 1
    return S[i:j]

pre = []   # pure helpers the engine needs first
pre.append(cut('/* ───────────── math', '/* ───────────── level'))
pre.append(cut('const TS=512;', 'const texScale='))
pre.append(cut('const texScale='))

mid = []
# meshes: rounded boxes, cylinders, limbs
mid.append(cut('/* rounded box: size', 'function setLayer'))
mid.append(cut('function setLayer'))
mid.append(cut('const cache=new Map();', 'let pistolParts'))
mid.append(cut('const unb64='))
mid.append('const armMesh={};\n')
mid.append(cut('function buildArms(){', '/* rotation that turns'))
mid.append(cut('/* rotation that turns', 'function drawArm'))
# the soldier: kit, skeleton, body, ragdoll
mid.append(cut('/* ── the kit a soldier', '/* sun shadows'))
mid.append(cut('/* ───────────── enemy skeleton', 'function collide('))
mid.append(cut('function simRagdoll', '/* ───────────── audio'))
# gore
mid.append(cut('/* ───────────── injuries', 'function alertAll'))
mid.append(cut('/* one record per target', 'function dealHits'))
mid.append(cut('/* the visible part of a death', 'function onKill'))
mid.append(cut('function mkEnt(o){', 'const corpseLimit'))
mid.append(cut('/* ───────────── active ragdolls', 'function updateKnocked'))
mid.append(cut('function updateGetUp', '/* ───────────── sandbox'))
mid.append(cut('function quad(out_'))
mid.append(cut('function puff('))
gib = re.search(r"gibMesh=\[\[1,1,1,\.38\].*?boneMesh=part\('c',\[\.8,1,2,7,'y'\],PLAIN\);", S).group(0)
mid.append('let gibMesh=[],boneMesh;\nfunction buildGibs(){%s}\n' % gib)

# material shaders: printed cloth, torn flesh, wound soak; blood/particle shader
def shader(a, b): return cut(a, b)
mats = shader(' /* printed cloth', ' if(uCamo>0')
flesh = shader(' if(uWet>.5){float k', ' if(vL==7){col=vC*14.;}')
fx = cut('fx=prog(`', 'const quadVS')
fx = fx.replace('fx=prog(', 'const FX_SRC=[', 1).rstrip()
assert fx.endswith(');'), fx[-40:]
fx = fx[:-2] + '];\n'
chunks = 'const BO_CLOTH=%s;\nconst BO_FLESH=%s;\n' % (__import__('json').dumps(mats), __import__('json').dumps(flesh))

arms = cut('<script>const ARMS=', '</script>')[len('<script>'):]

mine = lambda n: (here/'s'/n).read_text()
js = "import RAPIER from '@dimforge/rapier3d-compat';\n" + arms + '\n' + ''.join(pre) + mine('core.js') + ''.join(mid) + chunks + fx + \
     mine('render.js') + mine('models.js') + mine('game.js')
(here/'build').mkdir(exist_ok=True)
(here/'build/all.js').write_text(js)
out = here/'build/bundle.js'
r = subprocess.run([str(here/'node_modules/.bin/esbuild'), str(here/'build/all.js'), '--bundle', '--format=iife', '--charset=utf8',
                    '--log-level=warning', '--outfile=' + str(out)] + ([] if '--dev' in sys.argv else ['--minify']))