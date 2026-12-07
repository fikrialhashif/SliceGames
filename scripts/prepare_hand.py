"""
One-off asset prep for the first-person hand (dev tool, not part of the game build).

Input : "Hand Rigged Done" by Tboneapple, CC BY 4.0
        https://sketchfab.com/3d-models/hand-rigged-done-c103842c683148458f9330c69ab1768d
        (download the .glb from Sketchfab; it is not committed)
Output: public/models/hand/{hand.json, hand.bin, skin.jpg, normal.png}

Changes made to the original (CC BY requires noting them):
  - mirrored into a right hand,
  - rescaled, and the rig re-mapped onto the 21 MediaPipe hand landmarks.

Usage: python3 scripts/prepare_hand.py path/to/model.glb
Needs: numpy, Pillow.
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

HAND_SIZE = 0.1  # wrist -> middle knuckle (m), same as src/config.ts
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'models', 'hand')

# Model joint index -> chain role. Model chains are [metacarpal, proximal, middle, distal].
CHAINS = {  # landmark ids for [MCP, PIP, DIP, TIP] and the model joints of the chain
    'index': ([5, 6, 7, 8], [15, 16, 17, 18]),
    'middle': ([9, 10, 11, 12], [11, 12, 13, 14]),
    'ring': ([13, 14, 15, 16], [7, 8, 9, 10]),
    'pinky': ([17, 18, 19, 20], [3, 4, 5, 6]),
}
THUMB = ([1, 2, 3, 4], [19, 20, 21])  # CMC, MCP, IP heads, then the tip
WRIST_JOINT = 1
# Model joint -> our bone index (bone k ends at landmark k + 1; 20 is the wrist stub).
BONE_OF = {0: 20, 1: 20, 2: 8, 19: 1, 20: 2, 21: 3}
for lms, js in CHAINS.values():
    BONE_OF[js[0]] = lms[0] - 1  # metacarpal: wrist -> MCP
    BONE_OF[js[1]] = lms[1] - 1
    BONE_OF[js[2]] = lms[2] - 1
    BONE_OF[js[3]] = lms[3] - 1


def load_glb(path):
    b = open(path, 'rb').read()
    n, _ = struct.unpack('<II', b[12:20])
    j = json.loads(b[20:20 + n])
    base = 20 + n + 8

    def view(i):
        bv = j['bufferViews'][i]
        o = base + bv.get('byteOffset', 0)
        return b[o:o + bv['byteLength']]

    def acc(i):
        a = j['accessors'][i]
        bv = j['bufferViews'][a['bufferView']]
        comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        dt = np.dtype({5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}[a['componentType']])
        stride = bv.get('byteStride') or comps * dt.itemsize
        o = base + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        rows = [np.frombuffer(b, dtype=dt, count=comps, offset=o + c * stride) for c in range(a['count'])]
        return np.array(rows)

    return j, acc, view


def main(src):
    j, acc, view = load_glb(src)
    mesh = next(m for m in j['meshes'] if 'JOINTS_0' in m['primitives'][0]['attributes'])
    p = mesh['primitives'][0]
    pos = acc(p['attributes']['POSITION']).astype(np.float64)
    nrm = acc(p['attributes']['NORMAL']).astype(np.float64)
    uv = acc(p['attributes']['TEXCOORD_0']).astype(np.float64)
    joints = acc(p['attributes']['JOINTS_0']).astype(np.int64)
    weights = acc(p['attributes']['WEIGHTS_0']).astype(np.float64)
    tris = acc(p['indices']).astype(np.int64).reshape(-1, 3)
    skin = j['skins'][0]
    ibm = acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    head = np.array([np.linalg.inv(m)[:3, 3] for m in ibm])
    mat = j['materials'][0]
    color = Image.open(io.BytesIO(view(j['images'][j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']))).convert('RGB')
    normal = Image.open(io.BytesIO(view(j['images'][j['textures'][mat['normalTexture']['index']]['source']]['bufferView']))).convert('RGB')
    dom = joints[np.arange(len(joints)), weights.argmax(1)]

    color_out, normal_out = color, normal

    # --- landmarks (bind space) ---
    L = np.zeros((21, 3))
    L[0] = head[WRIST_JOINT]

    def tip(jb, prev):
        axis = head[jb] - head[prev]
        axis /= np.linalg.norm(axis)
        sel = np.where(dom == jb)[0]
        proj = (pos[sel] - head[jb]) @ axis
        far = sel[proj >= np.percentile(proj, 97)]
        return pos[far].mean(0)

    for lms, js in CHAINS.values():
        L[lms[0]], L[lms[1]], L[lms[2]] = head[js[1]], head[js[2]], head[js[3]]
        L[lms[3]] = tip(js[3], js[2])
    L[1], L[2], L[3] = head[THUMB[1][0]], head[THUMB[1][1]], head[THUMB[1][2]]
    L[4] = tip(THUMB[1][2], THUMB[1][1])

    # --- mirror into a right hand, wrist at the origin, scale to HAND_SIZE ---
    flip = np.array([-1.0, 1.0, 1.0])
    pos, nrm, L = pos * flip, nrm * flip, L * flip
    tris = tris[:, [0, 2, 1]]
    s = HAND_SIZE / np.linalg.norm(L[9] - L[0])
    origin = L[0].copy()
    pos = (pos - origin) * s
    L = (L - origin) * s
    # Palm side check: for a right hand (L5-L0)x(L17-L0) points out of the palm,
    # which is the side the fingers curl toward.
    n = np.cross(L[5] - L[0], L[17] - L[0])
    # The model's palm is on its -y side (the side its fingers bend toward).
    print('palm normal y (should be < 0):', float(n[1]))

    # Wrist cross-section (for the procedural forearm): extent near the cut.
    up = (L[9] - L[0]) / np.linalg.norm(L[9] - L[0])
    nn = n / np.linalg.norm(n)
    across = np.cross(up, nn)
    near = pos[((pos - L[0]) @ up) < ((pos - L[0]) @ up).min() + 0.012]
    half_w = float(np.ptp(near @ across) / 2)
    half_d = float(np.ptp(near @ nn) / 2)

    # --- weights onto our bones, merged, top 4 ---
    ours = np.zeros((len(pos), 4), dtype=np.uint8)
    ow = np.zeros((len(pos), 4), dtype=np.float32)
    for v in range(len(pos)):
        acc_w = {}
        for k in range(4):
            if weights[v, k] > 0:
                b = BONE_OF[int(joints[v, k])]
                acc_w[b] = acc_w.get(b, 0) + weights[v, k]
        top = sorted(acc_w.items(), key=lambda x: -x[1])[:4]
        tot = sum(w for _, w in top)
        for k, (b, w) in enumerate(top):
            ours[v, k] = b
            ow[v, k] = w / tot

    os.makedirs(OUT, exist_ok=True)
    nv, ni = len(pos), tris.size
    blob = b''.join([
        pos.astype(np.float32).tobytes(),
        nrm.astype(np.float32).tobytes(),
        uv.astype(np.float32).tobytes(),
        ow.tobytes(),
        ours.tobytes(),
        tris.astype(np.uint32).tobytes(),
    ])
    open(os.path.join(OUT, 'hand.bin'), 'wb').write(blob)
    meta = {
        'vertices': nv,
        'indices': ni,
        'layout': ['position f32x3', 'normal f32x3', 'uv f32x2', 'weights f32x4', 'bones u8x4', 'index u32'],
        'rest': L.round(6).tolist(),
        'wristHalfWidth': round(half_w, 5),
        'wristHalfDepth': round(half_d, 5),
        'credit': 'Hand Rigged Done by Tboneapple (https://sketchfab.com/Tboneapple), CC BY 4.0 - mirrored, rescaled, re-rigged',
    }
    json.dump(meta, open(os.path.join(OUT, 'hand.json'), 'w'), indent=1)
    color_out.save(os.path.join(OUT, 'skin.jpg'), quality=90)
    normal_out.save(os.path.join(OUT, 'normal.png'), optimize=True)
    print('vertices', nv, 'triangles', ni // 3, 'wrist half w/d', half_w, half_d)


if __name__ == '__main__':
    main(sys.argv[1])
