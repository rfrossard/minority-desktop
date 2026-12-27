"""Prepara as malhas abertas dos objetos 3D: simplifica, acha as arestas que desenham a forma e grava public/objetos/*.bin.
Uso: python preparar.py PASTA [carro robo mao cerebro terra]. As fontes e licenças estão no NOTICE.md.
Precisa de: numpy, trimesh, fast-simplification, mujoco."""
import json, struct, sys
from pathlib import Path
import numpy as np, trimesh, fast_simplification as fs

SRC = Path(sys.argv[1]); OUT = Path(__file__).resolve().parents[2] / 'public' / 'objetos'
Q = 32000

def weld(v, f, tol=1e-5):
    key = np.round(v / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v[first], f

def slim(v, f, goal):
    if len(f) <= goal: return v, f
    for _ in range(4):
        a, b = fs.simplify(v.astype(np.float32), f.astype(np.int32), 1 - goal / len(f), agg=7)
        v, f = a.astype(float), b
        if len(f) <= goal * 1.1: break
    return v, f

def edges(v, f, angle=24, shortest=0.0, mesh=0.0):
    """Arestas vivas e bordas, com a força de cada uma; com mesh > 0, a malha inteira entra bem fraca."""
    m = trimesh.Trimesh(v, f, process=False)
    pairs, ang = m.face_adjacency_edges, np.degrees(m.face_adjacency_angles)
    keep = ang > angle
    e, w = [pairs[keep]], [np.clip(0.45 + (ang[keep] - angle) / 90, 0, 1)]
    if mesh: e.append(pairs[~keep]); w.append(np.full((~keep).sum(), mesh))
    rim = trimesh.grouping.group_rows(m.edges_sorted, require_count=1)
    e.append(m.edges_sorted[rim]); w.append(np.full(len(rim), 0.85))
    e, w = np.concatenate(e), np.concatenate(w)
    long = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) > shortest
    return e[long], w[long]

def write(name, parts, size, extra=None):
    """parts: [{n, v, f, e, w, ...}]. Coordenadas divididas por size e gravadas em 16 bits."""
    head, blob, tris, segs = [], b'', 0, 0
    for p in parts:
        v, f, e, w = p.pop('v'), p.pop('f'), p.pop('e'), p.pop('w')
        q = np.round(v / size * Q).astype('<i2')
        at = np.zeros((len(e), 2, 4), '<i2'); at[:, :, :3] = q[e]; at[:, :, 3] = np.round(w * Q)[:, None]
        body = np.zeros((len(q), 4), '<i2'); body[:, :3] = q
        big = len(q) > 65535
        head.append({**p, 'v': len(q), 'f': len(f), 'e': len(e), 'big': int(big)})
        for a in (body, f.astype('<u4' if big else '<u2'), at):
            blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
        tris += len(f); segs += len(e)
    j = json.dumps({'parts': head, **(extra or {})}, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-(len(j) + 4) % 4)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{name}.bin').write_bytes(struct.pack('<I', len(j)) + j + blob)
    print(f'{name}: {len(head)} partes, {tris} triângulos, {segs} arestas, {(len(j) + len(blob)) / 1e6:.2f} MB')

def join(items):
    v, f, n = [], [], 0
    for a, b in items: v.append(a); f.append(b + n); n += len(a)
    return np.concatenate(v), np.concatenate(f)

def carro():
    raw = (SRC / 'car.glb').read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + n]); data = raw[28 + n:]
    TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4', 5122: '<i2', 5120: 'i1'}
    def read(i):
        a = j['accessors'][i]; b = j['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC3': 3, 'VEC2': 2, 'VEC4': 4}[a['type']]
        t = np.dtype(TYPES[a['componentType']]); at = b.get('byteOffset', 0) + a.get('byteOffset', 0); step = b.get('byteStride', t.itemsize * w)
        q = np.frombuffer(data, np.uint8)[at:]; rows = np.lib.stride_tricks.as_strided(q, (a['count'], t.itemsize * w), (step, 1))
        return np.frombuffer(rows.tobytes(), t).reshape(-1, w).astype(float if t.kind == 'f' else np.int64)
    def matrix(x):
        m = np.eye(4)
        if 'matrix' in x: return np.array(x['matrix']).reshape(4, 4).T
        if 'rotation' in x: a, b, c, d = x['rotation']; m = trimesh.transformations.quaternion_matrix([d, a, b, c])
        m[:3, :3] = m[:3, :3] * np.array(x.get('scale', [1, 1, 1])); m[:3, 3] = x.get('translation', [0, 0, 0]); return m
    world = {}
    def walk(i, m): world[i] = m @ matrix(j['nodes'][i]); [walk(c, world[i]) for c in j['nodes'][i].get('children', [])]
    [walk(i, np.eye(4)) for i in j['scenes'][j.get('scene', 0)]['nodes']]
    # As partes que se separam. Emblema do volante e placa ficam de fora.
    def group(i, s):
        up = next((p for p, x in enumerate(j['nodes']) if i in x.get('children', [])), None); top = j['nodes'][up].get('name', '') if up is not None else ''
        for w in ('FrontL', 'FrontR', 'RearL', 'RearR'):
            if f'Wheel{w}' in (s, top) or s.startswith(f'Wheel{w}'): return ('freio' if 'Brake' in s else 'roda') + w
        if 'Emblem' in s or 'License' in s: return None
        if 'Hood' in s or 'Headlight' in s: return 'capo'
        if 'DoorL' in s: return 'portaL'
        if 'DoorR' in s: return 'portaR'
        if 'Roof' in s: return 'teto'
        if 'Rear' in s or 'Tail' in s or 'signals' in s: return 'traseira'
        if 'Seats' in s: return 'bancos'
        if 'Steering' in s: return 'volante'
        if 'Dash' in s or 'Pedal' in s or 'InteriorMid' in s: return 'painel'
        if 'Windshield' in s: return 'vidro'
        if 'Interior' in s: return 'cabine'
        if 'Underside' in s or 'Axles' in s or 'Engine' in s: return 'chassi'
        return 'carroceria'
    G = {}
    for i, x in enumerate(j['nodes']):
        if 'mesh' not in x: continue
        name = x.get('name') or ''; g = group(i, name)
        if not g: continue
        for p in j['meshes'][x['mesh']]['primitives']:
            v = read(p['attributes']['POSITION']); v = (world[i] @ np.c_[v, np.ones(len(v))].T).T[:, :3]
            G.setdefault(g, []).append((v, read(p['indices']).reshape(-1, 3), name))
    allv = np.concatenate([v for q in G.values() for v, _, _ in q]); lo, hi = allv.min(0), allv.max(0); print('  carro', lo.round(2), hi.round(2))
    mid = (lo + hi) / 2; mid[1] = lo[1]; size = (hi - lo).max()
    parts = []
    for g, items in G.items():
        V, E, W = [], [], []; n = 0; F = []
        for v, f, name in items:
            v, f = weld(v - mid, f, 2e-4)
            if not len(f): continue
            e, w = edges(v, f, 38 if 'Rim' in name or 'Wiper' in name else 27, 0.012)
            if 'Wiper' in name: w = w * 0.3
            sv, sf = slim(v, f, max(150, int(len(f) * 0.3)))
            if 'Wiper' in name: sv, sf = v[:0], f[:0]
            # As arestas vêm da malha original; o corpo, da simplificada.
            V += [sv, v[e].reshape(-1, 3)]; F.append(sf + n); n += len(sv); E.append(np.arange(len(e) * 2).reshape(-1, 2) + n); n += len(e) * 2; W.append(w)
        parts.append(pack(g, np.concatenate(V), np.concatenate(F), np.concatenate(E), np.concatenate(W)))
    write('carro', parts, size)

def pack(name, v, f, e, w, **more):
    """Junta corpo e arestas em uma lista de pontos só, sem repetir."""
    key, inv = np.unique(np.round(v, 6), axis=0, return_inverse=True); inv = inv.reshape(-1)
    c = (key.min(0) + key.max(0)) / 2
    return {'n': name, 'v': key, 'f': inv[f], 'e': inv[e], 'w': w, **more}

def robot(name, xml, floor, goal, keep=lambda b: True, pose=None, angle=30, skip=()):
    import mujoco
    m = mujoco.MjModel.from_xml_path(str(xml)); d = mujoco.MjData(m)
    if m.nkey and pose == 'key': mujoco.mj_resetDataKeyframe(m, d, 0)
    mujoco.mj_kinematics(m, d)
    ax = np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float)  # z para cima vira y para cima
    parts, seen = [], {}
    total = 0
    for b in range(1, m.nbody):
        items = []
        for g in range(m.body_geomadr[b], m.body_geomadr[b] + m.body_geomnum[b]):
            if g < 0 or m.geom_type[g] != mujoco.mjtGeom.mjGEOM_MESH or m.geom_group[g] >= 3: continue
            k = m.geom_dataid[g]; mesh = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_MESH, k)
            if any(s in mesh for s in skip): continue
            v = m.mesh_vert[m.mesh_vertadr[k]:m.mesh_vertadr[k] + m.mesh_vertnum[k]].astype(float); f = m.mesh_face[m.mesh_faceadr[k]:m.mesh_faceadr[k] + m.mesh_facenum[k]]
            R = np.zeros(9); mujoco.mju_quat2Mat(R, m.geom_quat[g]); items.append((v @ R.reshape(3, 3).T + m.geom_pos[g], f)); 
        n = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_BODY, b)
        ja = m.body_jntadr[b]; joint = {}
        if ja >= 0 and m.jnt_type[ja] == mujoco.mjtJoint.mjJNT_HINGE:
            joint = {'j': mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_JOINT, ja), 'a': [round(x, 5) for x in m.jnt_axis[ja].tolist()], 'l': [round(x, 3) for x in m.jnt_range[ja].tolist()]}
            if m.body_jntnum[b] > 1: print('  duas juntas em', n)
        node = {'n': n, 'p': int(m.body_parentid[b]) - 1, 'o': [round(x, 5) for x in m.body_pos[b].tolist()], 'q': [round(x, 5) for x in m.body_quat[b].tolist()], **joint}
        if items:
            v, f = weld(*join(items), 1e-4); total += len(f); parts.append((node, v, f))
        else: parts.append((node, np.zeros((0, 3)), np.zeros((0, 3), int)))
    out = []
    pts = []
    for i, (node, v, f) in enumerate(parts):
        if len(f):
            pts.append((d.xmat[i + 1].reshape(3, 3) @ v.T).T + d.xpos[i + 1])
            e, w = edges(v, f, angle, 0.002); sv, sf = slim(v, f, max(120, int(len(f) * goal / total)))
            n = len(sv); out.append({**pack(node['n'], np.concatenate([sv, v[e].reshape(-1, 3)]), sf, np.arange(len(e) * 2).reshape(-1, 2) + n, w), **node})
        else: out.append({**node, 'v': v, 'f': f, 'e': np.zeros((0, 2), int), 'w': np.zeros(0)})
    pts = np.concatenate(pts); lo, hi = pts.min(0), pts.max(0); print(' ', name, lo.round(3), hi.round(3)); size = float((hi - lo).max())
    write(name, out, size, {'size': size, 'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist()})

def cerebro():
    D = SRC / 'dl'
    LOBES = {
        'frontal': 'superiorfrontal rostralmiddlefrontal caudalmiddlefrontal parsopercularis parstriangularis parsorbitalis lateralorbitofrontal medialorbitofrontal frontalpole rostralanteriorcingulate caudalanteriorcingulate precentral paracentral',
        'parietal': 'postcentral superiorparietal inferiorparietal supramarginal precuneus posteriorcingulate isthmuscingulate',
        'temporal': 'superiortemporal middletemporal inferiortemporal bankssts fusiform transversetemporal entorhinal temporalpole parahippocampal insula',
        'occipital': 'lateraloccipital lingual cuneus pericalcarine',
    }
    def obj(p):
        v, f = [], []
        for l in p.read_text().splitlines():
            if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
            elif l.startswith('f '): f.append([int(x.split('/')[0]) - 1 for x in l.split()[1:4]])
        return np.array(v), np.array(f)
    find = {p.name[:-4]: p for d in ('pial_DK_obj', 'subcortical_obj') for p in (D / d).rglob('*.obj')}
    G = {}
    for h in 'lr':
        for lobe, names in LOBES.items(): G[f'{lobe}{h.upper()}'] = [obj(find[f'{h}h.pial.DK.{x}']) for x in names.split()]
        side = 'Left' if h == 'l' else 'Right'
        for a, b in (('cerebelo', 'Cerebellum-Cortex'), ('hipocampo', 'Hippocampus'), ('talamo', 'Thalamus-Proper'), ('amigdala', 'Amygdala'), ('nucleos', 'Caudate'), ('putamen', 'Putamen')): G[a + h.upper()] = [obj(find[f'{side}-{b}'])]
    G['tronco'] = [obj(find['Brain-Stem'])]
    G['caloso'] = [obj(find[x]) for x in find if x.startswith('CC_')]
    allv = np.concatenate([v for q in G.values() for v, _ in q]); lo, hi = allv.min(0), allv.max(0); print('  faces', {g: sum(len(f) for _, f in q) for g, q in G.items()}); print('  cérebro', lo.round(1), hi.round(1)); mid = (lo + hi) / 2; size = (hi - lo).max()
    parts = []
    for g, items in G.items():
        v, f = weld(*join(items), 1e-3); v = (v - mid)[:, [0, 2, 1]] * [1, 1, -1]  # RAS: y para a frente vira -z
        deep = g[:-1] in ('hipocampo', 'talamo', 'amigdala', 'nucleos', 'putamen') or g in ('tronco', 'caloso')
        v, f = slim(v, f, min(len(f), 700 if deep and g != 'tronco' else 1600 if g == 'tronco' else 4500 if 'cerebelo' in g else int(len(f) * 0.085)))
        # Os sulcos: arestas mais dobradas brilham; o resto da malha aparece fraco.
        m = trimesh.Trimesh(v, f, process=False); ang = np.degrees(m.face_adjacency_angles); convex = m.face_adjacency_convex
        w = np.where(ang > 28, np.clip((ang - 28) / 70, 0, 1) * np.where(convex, 0.9, 0.35) + 0.12, 0.09)
        keep = (ang > 28) | (np.arange(len(ang)) % 3 == 0)
        parts.append(pack(g, v, f, m.face_adjacency_edges[keep], w[keep]))
    write('cerebro', parts, size)

for job in sys.argv[2:] or ['carro', 'robo', 'mao', 'cerebro']:
    mm = SRC / 'mm'
    {'carro': carro, 'cerebro': cerebro,
     'robo': lambda: robot('robo', mm / 'unitree_g1/g1_with_hands.xml', 0, 52000, angle=32, skip=('logo',)),
     'mao': lambda: robot('mao', mm / 'shadow_hand/right_hand.xml', 0, 24000, angle=13)}[job]()
