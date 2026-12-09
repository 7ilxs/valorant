#!/usr/bin/env python3
"""
Compiles a Blender 4.x (.blend) VALORANT map from Google Drive directly into a
game-ready KHR_mesh_quantization textured glTF 2.0 binary (.glb) + tactical
gameplay metadata (.meta.json) aligned 1:1 with the official VALORANT minimap,
with verified walkable spawns, bomb sites, waypoints, and playable-area bitmask.
"""
import array
import base64
import concurrent.futures
import json
import math
import os
import re
import struct
import subprocess
import sys
import tempfile
import urllib.request


# ---------------------------------------------------------------------------
# 1. Blender SDNA Parser (supports Blender 4.0 - 4.5 64-bit LE uncompressed)
# ---------------------------------------------------------------------------
def parse_dna(dna: bytes):
    assert dna[:4] == b'SDNA', 'Invalid SDNA block'
    p = 4

    def align4(x):
        return (x + 3) & ~3

    assert dna[p : p + 4] == b'NAME'
    p += 4
    n_names = struct.unpack_from('<I', dna, p)[0]
    p += 4
    names = []
    for _ in range(n_names):
        e = dna.index(b'\x00', p)
        names.append(dna[p:e].decode('ascii', errors='replace'))
        p = e + 1
    p = align4(p)

    assert dna[p : p + 4] == b'TYPE'
    p += 4
    n_types = struct.unpack_from('<I', dna, p)[0]
    p += 4
    types = []
    for _ in range(n_types):
        e = dna.index(b'\x00', p)
        types.append(dna[p:e].decode('ascii', errors='replace'))
        p = e + 1
    p = align4(p)

    assert dna[p : p + 4] == b'TLEN'
    p += 4
    tlens = struct.unpack_from(f'<{n_types}H', dna, p)
    p += 2 * n_types
    p = align4(p)

    assert dna[p : p + 4] == b'STRC'
    p += 4
    n_structs = struct.unpack_from('<I', dna, p)[0]
    p += 4

    structs = {}
    struct_sizes = {}
    for _ in range(n_structs):
        ti, nf = struct.unpack_from('<HH', dna, p)
        p += 4
        fields = {}
        off = 0
        for _ in range(nf):
            ft, fn = struct.unpack_from('<HH', dna, p)
            p += 4
            fname = names[fn]
            ftype = types[ft]
            is_ptr = fname.startswith('*') or fname.startswith('(*')
            arr = 1
            if '[' in fname:
                for m in re.findall(r'\[(\d+)\]', fname):
                    arr *= int(m)
            sz = (8 if is_ptr else tlens[ft]) * arr
            cname = fname.lstrip('*').split('[')[0]
            if cname not in fields:
                fields[cname] = (off, sz, ftype, fname)
            off += sz
        sname = types[ti]
        structs[sname] = fields
        struct_sizes[sname] = off
    return structs, struct_sizes


# ---------------------------------------------------------------------------
# 2. 4x4 Matrix Math (Column-Major for glTF & Blender)
# ---------------------------------------------------------------------------
def mat4_identity():
    return [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]


def mat4_mul(a, b):
    # Column-major A * B
    out = [0.0] * 16
    for c in range(4):
        b0 = b[c * 4 + 0]
        b1 = b[c * 4 + 1]
        b2 = b[c * 4 + 2]
        b3 = b[c * 4 + 3]
        out[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
        out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
        out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
        out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
    return out


def mat3_mul(a, b):
    return (
        (
            a[0][0] * b[0][0] + a[0][1] * b[1][0] + a[0][2] * b[2][0],
            a[0][0] * b[0][1] + a[0][1] * b[1][1] + a[0][2] * b[2][1],
            a[0][0] * b[0][2] + a[0][1] * b[1][2] + a[0][2] * b[2][2],
        ),
        (
            a[1][0] * b[0][0] + a[1][1] * b[1][0] + a[1][2] * b[2][0],
            a[1][0] * b[0][1] + a[1][1] * b[1][1] + a[1][2] * b[2][1],
            a[1][0] * b[0][2] + a[1][1] * b[1][2] + a[1][2] * b[2][2],
        ),
        (
            a[2][0] * b[0][0] + a[2][1] * b[1][0] + a[2][2] * b[2][0],
            a[2][0] * b[0][1] + a[2][1] * b[1][1] + a[2][2] * b[2][1],
            a[2][0] * b[0][2] + a[2][1] * b[1][2] + a[2][2] * b[2][2],
        ),
    )


def mat3_from_quat(quat):
    qw, qx, qy, qz = quat
    ql = math.sqrt(qw * qw + qx * qx + qy * qy + qz * qz) or 1.0
    qw, qx, qy, qz = qw / ql, qx / ql, qy / ql, qz / ql
    return (
        (1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)),
        (2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)),
        (2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)),
    )


def mat3_from_axis_angle(axis, angle):
    ax, ay, az = axis
    al = math.sqrt(ax * ax + ay * ay + az * az) or 1.0
    ax, ay, az = ax / al, ay / al, az / al
    c = math.cos(angle)
    s = math.sin(angle)
    t = 1.0 - c
    return (
        (t * ax * ax + c, t * ax * ay - s * az, t * ax * az + s * ay),
        (t * ax * ay + s * az, t * ay * ay + c, t * ay * az - s * ax),
        (t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c),
    )


def mat3_from_euler(rot_euler, rotmode=1):
    rx, ry, rz = rot_euler
    cx, sx_r = math.cos(rx), math.sin(rx)
    cy, sy_r = math.cos(ry), math.sin(ry)
    cz, sz_r = math.cos(rz), math.sin(rz)
    Rx = ((1.0, 0.0, 0.0), (0.0, cx, -sx_r), (0.0, sx_r, cx))
    Ry = ((cy, 0.0, sy_r), (0.0, 1.0, 0.0), (-sy_r, 0.0, cy))
    Rz = ((cz, -sz_r, 0.0), (sz_r, cz, 0.0), (0.0, 0.0, 1.0))
    orders = {
        1: (Rz, Ry, Rx),  # XYZ
        2: (Ry, Rz, Rx),  # XZY
        3: (Rz, Rx, Ry),  # YXZ
        4: (Rx, Rz, Ry),  # YZX
        5: (Ry, Rx, Rz),  # ZXY
        6: (Rx, Ry, Rz),  # ZYX
    }
    mA, mB, mC = orders.get(rotmode, (Rz, Ry, Rx))
    return mat3_mul(mat3_mul(mA, mB), mC)


def mat4_from_trs(
    loc,
    rot_euler,
    size,
    rotmode=1,
    quat=None,
    rot_axis=None,
    rot_angle=0.0,
    drot_euler=None,
    dquat=None,
    drot_axis=None,
    drot_angle=0.0,
):
    lx, ly, lz = loc
    sx, sy, sz = size
    # Blender DNA_action_types.h:
    #   ROT_MODE_QUAT = 0
    #   ROT_MODE_XYZ  = 1, XZY = 2, YXZ = 3, YZX = 4, ZXY = 5, ZYX = 6
    #   ROT_MODE_AXISANGLE = -1
    if rotmode == 0 and quat is not None:
        R = mat3_from_quat(quat)
        if dquat is not None and (abs(dquat[0] - 1.0) > 1e-5 or any(abs(v) > 1e-5 for v in dquat[1:])):
            R = mat3_mul(mat3_from_quat(dquat), R)
    elif rotmode == -1 and rot_axis is not None:
        R = mat3_from_axis_angle(rot_axis, rot_angle)
        if drot_axis is not None and abs(drot_angle) > 1e-5:
            R = mat3_mul(mat3_from_axis_angle(drot_axis, drot_angle), R)
    else:
        R = mat3_from_euler(rot_euler, rotmode)
        if drot_euler is not None and any(abs(v) > 1e-5 for v in drot_euler):
            R = mat3_mul(mat3_from_euler(drot_euler, rotmode), R)

    r00, r01, r02 = R[0]
    r10, r11, r12 = R[1]
    r20, r21, r22 = R[2]

    return [
        r00 * sx, r10 * sx, r20 * sx, 0.0,
        r01 * sy, r11 * sy, r21 * sy, 0.0,
        r02 * sz, r12 * sz, r22 * sz, 0.0,
        lx,       ly,       lz,       1.0,
    ]


def mat4_transform_pt(m, x, y, z):
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def transform_bbox_world(wm, bbox):
    min_x, min_y, min_z, max_x, max_y, max_z = bbox
    wmin_x = wmin_y = wmin_z = 1e30
    wmax_x = wmax_y = wmax_z = -1e30
    for cx in (min_x, max_x):
        for cy in (min_y, max_y):
            for cz in (min_z, max_z):
                wx, wy, wz = mat4_transform_pt(wm, cx, cy, cz)
                if wx < wmin_x: wmin_x = wx
                if wx > wmax_x: wmax_x = wx
                if wy < wmin_y: wmin_y = wy
                if wy > wmax_y: wmax_y = wy
                if wz < wmin_z: wmin_z = wz
                if wz > wmax_z: wmax_z = wz
    return (wmin_x, wmin_y, wmin_z, wmax_x, wmax_y, wmax_z)


# ---------------------------------------------------------------------------
# 3. Official VALORANT Minimap & Callout Loader (valorant-api.com + cache)
# ---------------------------------------------------------------------------
OFFICIAL_CACHE_DIR = '/tmp/val_official_cache'


def load_official_valorant_map_info(map_id: str):
    """
    Loads official VALORANT minimap parameters (xMultiplier, yMultiplier, xScalarToAdd, yScalarToAdd),
    official callouts, and rasterizes the official displayIcon PNG into a 128x128 playable mask
    plus detected tan bomb-site clusters.
    """
    os.makedirs(OFFICIAL_CACHE_DIR, exist_ok=True)
    maps_json_path = os.path.join(OFFICIAL_CACHE_DIR, 'maps.json')
    maps_data = None
    if os.path.exists(maps_json_path) and os.path.getsize(maps_json_path) > 1000:
        try:
            with open(maps_json_path, 'r', encoding='utf-8') as f:
                maps_data = json.load(f)
        except Exception:
            maps_data = None

    if maps_data is None:
        try:
            req = urllib.request.Request(
                'https://valorant-api.com/v1/maps',
                headers={'User-Agent': 'Mozilla/5.0'},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                maps_data = json.loads(resp.read().decode('utf-8'))
            with open(maps_json_path, 'w', encoding='utf-8') as f:
                json.dump(maps_data, f)
        except Exception as exc:
            print(f'[compile] Warning: could not fetch valorant-api.com/v1/maps: {exc}')
            return None

    target = map_id.lower().strip()
    entry = None
    for m in maps_data.get('data') or []:
        if (m.get('displayName') or '').lower().strip() == target:
            entry = m
            break
    if not entry:
        return None

    x_mul = entry.get('xMultiplier')
    y_mul = entry.get('yMultiplier')
    x_add = entry.get('xScalarToAdd')
    y_add = entry.get('yScalarToAdd')
    icon_url = entry.get('displayIcon')
    if not (x_mul and y_mul and icon_url):
        return None

    png_path = os.path.join(OFFICIAL_CACHE_DIR, f'{target}_displayicon.png')
    if not (os.path.exists(png_path) and os.path.getsize(png_path) > 500):
        try:
            req = urllib.request.Request(icon_url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=20) as resp:
                with open(png_path, 'wb') as f:
                    f.write(resp.read())
        except Exception as exc:
            print(f'[compile] Warning: could not fetch official minimap PNG for {target}: {exc}')
            return None

    # Rasterize official displayIcon to 128x128 RGBA using ImageMagick convert
    W = 128
    H = 128
    raw_path = os.path.join(OFFICIAL_CACHE_DIR, f'{target}_128.rgba')
    try:
        subprocess.run(
            ['convert', png_path, '-filter', 'Box', '-resize', f'{W}x{H}!', '-depth', '8', f'rgba:{raw_path}'],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=15,
        )
        with open(raw_path, 'rb') as f:
            rgba = f.read()
        if len(rgba) != W * H * 4:
            return None
    except Exception as exc:
        print(f'[compile] Warning: could not rasterize official minimap PNG for {target}: {exc}')
        return None

    # Classify pixels:
    # - Playable floor/architecture: alpha > 28 and NOT off-map teal/cyan TP connector arrows (e.g. Bind)
    # - Official tan bomb-site plant zone: alpha > 128 and warm tan tint (r - b >= 10 and g - b >= 5)
    raw_mask = bytearray(W * H)
    site_mask = bytearray(W * H)
    for py in range(H):
        for px in range(W):
            idx = py * W + px
            r = rgba[idx * 4 + 0]
            g = rgba[idx * 4 + 1]
            b = rgba[idx * 4 + 2]
            a = rgba[idx * 4 + 3]
            if a > 28:
                is_cyan_tp_arrow = (g > r + 28 and b > r + 22 and r < 72)
                if not is_cyan_tp_arrow:
                    raw_mask[idx] = 1
                    if a > 120 and (r - b) >= 10 and (g - b) >= 5 and r >= 60:
                        site_mask[idx] = 1

    # Keep only significant connected components (>= 45 pixels) to strip stray legends/arrows
    visited = bytearray(W * H)
    clean_mask = bytearray(W * H)
    for start in range(W * H):
        if not raw_mask[start] or visited[start]:
            continue
        comp = []
        q = [start]
        visited[start] = 1
        while q:
            cur = q.pop()
            comp.append(cur)
            cx = cur % W
            cy = cur // W
            for dy in (-1, 0, 1):
                ny = cy + dy
                if ny < 0 or ny >= H:
                    continue
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = cx + dx
                    if nx < 0 or nx >= W:
                        continue
                    nidx = ny * W + nx
                    if raw_mask[nidx] and not visited[nidx]:
                        visited[nidx] = 1
                        q.append(nidx)
        if len(comp) >= 45:
            for cidx in comp:
                clean_mask[cidx] = 1

    # Extract connected tan bomb-site plant zone centroids in UV space
    sv = bytearray(W * H)
    tan_clusters = []
    for start in range(W * H):
        if not (site_mask[start] and clean_mask[start]) or sv[start]:
            continue
        comp = []
        q = [start]
        sv[start] = 1
        while q:
            cur = q.pop()
            comp.append(cur)
            cx = cur % W
            cy = cur // W
            for dy in (-1, 0, 1):
                ny = cy + dy
                if ny < 0 or ny >= H:
                    continue
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx = cx + dx
                    if nx < 0 or nx >= W:
                        continue
                    nidx = ny * W + nx
                    if site_mask[nidx] and clean_mask[nidx] and not sv[nidx]:
                        sv[nidx] = 1
                        q.append(nidx)
        if len(comp) >= 8:
            su = sum(((c % W) + 0.5) / W for c in comp) / len(comp)
            sv_c = sum(((c // W) + 0.5) / H for c in comp) / len(comp)
            tan_clusters.append({'u': su, 'v': sv_c, 'pixels': len(comp)})

    # Compute exact interior distance (in mask cells) from nearest outside cell
    dist_in = [0] * (W * H)
    bfs = []
    for py in range(H):
        for px in range(W):
            idx = py * W + px
            if not clean_mask[idx]:
                continue
            # Check if adjacent to outside
            edge = False
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = px + dx, py + dy
                if nx < 0 or nx >= W or ny < 0 or ny >= H or not clean_mask[ny * W + nx]:
                    edge = True
                    break
            if edge:
                dist_in[idx] = 1
                bfs.append(idx)
    head = 0
    while head < len(bfs):
        cur = bfs[head]
        head += 1
        d = dist_in[cur]
        cx = cur % W
        cy = cur // W
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < W and 0 <= ny < H:
                nidx = ny * W + nx
                if clean_mask[nidx] and dist_in[nidx] == 0:
                    dist_in[nidx] = d + 1
                    bfs.append(nidx)

    # Compute Blender XY bounding box of clean_mask
    # u = (-by * 100) * x_mul + x_add  => by = -((u - x_add) / x_mul) / 100
    # v = ( bx * 100) * y_mul + y_add  => bx =  ((v - y_add) / y_mul) / 100
    bmin_x = bmin_y = 1e9
    bmax_x = bmax_y = -1e9
    for py in range(H):
        v = (py + 0.5) / H
        bx = ((v - y_add) / y_mul) / 100.0
        for px in range(W):
            if not clean_mask[py * W + px]:
                continue
            u = (px + 0.5) / W
            by = -((u - x_add) / x_mul) / 100.0
            if bx < bmin_x: bmin_x = bx
            if bx > bmax_x: bmax_x = bx
            if by < bmin_y: bmin_y = by
            if by > bmax_y: bmax_y = by

    # Pack 128x128 bitmask into compact base64 (2048 bytes)
    packed = bytearray((W * H + 7) // 8)
    for i in range(W * H):
        if clean_mask[i]:
            packed[i >> 3] |= 1 << (i & 7)
    bits_b64 = base64.b64encode(bytes(packed)).decode('ascii')

    print(
        f'[compile] Official VALORANT minimap loaded for {target}: '
        f'playableCells={sum(clean_mask)}, tanSites={len(tan_clusters)}, '
        f'blenderXY=[{bmin_x:.1f}..{bmax_x:.1f}]x[{bmin_y:.1f}..{bmax_y:.1f}]'
    )
    return {
        'width': W,
        'height': H,
        'xMul': float(x_mul),
        'yMul': float(y_mul),
        'xAdd': float(x_add),
        'yAdd': float(y_add),
        'mask': clean_mask,
        'distIn': dist_in,
        'bitsB64': bits_b64,
        'tanSites': tan_clusters,
        'callouts': entry.get('callouts') or [],
        'blenderBBox': (bmin_x, bmin_y, bmax_x, bmax_y),
    }


def convert_png_to_jpeg(args):
    idx, png_bytes, size_px, quality = args
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tf_in:
        tf_in.write(png_bytes)
        in_path = tf_in.name
    out_path = in_path + '.jpg'
    try:
        subprocess.run(
            [
                'convert',
                in_path,
                '-resize',
                f'{size_px}x{size_px}>',
                '-background',
                '#808080',
                '-alpha',
                'remove',
                '-alpha',
                'off',
                '-quality',
                str(quality),
                out_path,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=15,
        )
        with open(out_path, 'rb') as f:
            return idx, f.read()
    except Exception:
        return idx, None
    finally:
        for p in (in_path, out_path):
            try:
                os.unlink(p)
            except OSError:
                pass


def compile_blend_to_glb(blend_path: str, out_glb: str, out_meta: str, map_id: str):
    print(f'[compile] Loading {blend_path}...')
    official = load_official_valorant_map_info(map_id)

    with open(blend_path, 'rb') as f:
        data = f.read()

    if data[:7] != b'BLENDER':
        raise RuntimeError(f'Not an uncompressed .blend file: {data[:12]!r}')

    pos = 12
    blocks = {}
    block_list = []
    dna_data = None
    while pos + 24 <= len(data):
        code, size, old_ptr, sdna_idx, count = struct.unpack_from('<4sIQII', data, pos)
        cstr = code.rstrip(b'\x00').decode('ascii', errors='replace')
        ds = pos + 24
        de = ds + size
        if cstr == 'DNA1':
            dna_data = data[ds:de]
        elif cstr == 'ENDB':
            break
        else:
            blk = (cstr, old_ptr, sdna_idx, count, ds, de)
            blocks[old_ptr] = blk
            block_list.append(blk)
        pos = de

    dna, sizes = parse_dna(dna_data)

    def read_cstr(offset, max_len=66):
        end = data.find(b'\x00', offset, offset + max_len)
        if end < 0:
            end = offset + max_len
        return data[offset:end].decode('utf-8', errors='replace')

    # Field offsets
    id_name_off = dna['ID']['name'][0]
    ob_type_off = dna['Object']['type'][0]
    ob_parent_off = dna['Object']['parent'][0]
    ob_data_off = dna['Object']['data'][0]
    ob_loc_off = dna['Object']['loc'][0]
    ob_size_off = dna['Object']['size'][0]
    ob_rot_off = dna['Object']['rot'][0]
    ob_rotmode_off = dna['Object']['rotmode'][0]
    ob_quat_off = dna['Object']['quat'][0] if 'quat' in dna['Object'] else None
    ob_rotaxis_off = dna['Object']['rotAxis'][0] if 'rotAxis' in dna['Object'] else None
    ob_rotangle_off = dna['Object']['rotAngle'][0] if 'rotAngle' in dna['Object'] else None
    ob_dloc_off = dna['Object']['dloc'][0] if 'dloc' in dna['Object'] else None
    ob_dscale_off = dna['Object']['dscale'][0] if 'dscale' in dna['Object'] else None
    ob_drot_off = dna['Object']['drot'][0] if 'drot' in dna['Object'] else None
    ob_dquat_off = dna['Object']['dquat'][0] if 'dquat' in dna['Object'] else None
    ob_drotaxis_off = dna['Object']['drotAxis'][0] if 'drotAxis' in dna['Object'] else None
    ob_drotangle_off = dna['Object']['drotAngle'][0] if 'drotAngle' in dna['Object'] else None
    ob_parentinv_off = dna['Object']['parentinv'][0]
    ob_mat_off = dna['Object']['mat'][0]
    ob_totcol_off = dna['Object']['totcol'][0]
    ob_restrict_off = dna['Object']['restrictflag'][0] if 'restrictflag' in dna['Object'] else None

    me_mat_off = dna['Mesh']['mat'][0]
    me_totcol_off = dna['Mesh']['totcol'][0]
    me_totvert_off = dna['Mesh']['totvert'][0]
    me_totpoly_off = dna['Mesh']['totpoly'][0]
    me_totloop_off = dna['Mesh']['totloop'][0]
    me_poly_offs_off = dna['Mesh']['poly_offset_indices'][0]
    me_vdata_off = dna['Mesh']['vdata'][0]
    me_pdata_off = dna['Mesh']['pdata'][0]
    me_ldata_off = dna['Mesh']['ldata'][0]

    cd_layers_off = dna['CustomData']['layers'][0]
    cd_totlayer_off = dna['CustomData']['totlayer'][0]
    cdl_size = sizes['CustomDataLayer']
    cdl_type_off = dna['CustomDataLayer']['type'][0]
    cdl_name_off = dna['CustomDataLayer']['name'][0]
    cdl_data_off = dna['CustomDataLayer']['data'][0]

    ma_r_off = dna['Material']['r'][0]
    ma_g_off = dna['Material']['g'][0]
    ma_b_off = dna['Material']['b'][0]
    ma_nt_off = dna['Material']['nodetree'][0]

    nt_nodes_off = dna['bNodeTree']['nodes'][0]
    bn_next_off = dna['bNode']['next'][0]
    bn_idname_off = dna['bNode']['idname'][0]
    bn_id_off = dna['bNode']['id'][0]

    im_pf_off = dna['Image']['packedfile'][0]
    pf_sz_off = dna['PackedFile']['size'][0]
    pf_data_off = dna['PackedFile']['data'][0]

    col_gobject_off = dna['Collection']['gobject'][0]
    co_next_off = dna['CollectionObject']['next'][0]
    co_ob_off = dna['CollectionObject']['ob'][0]

    # 1. Map every Object ptr -> Collection name(s)
    obj_collections = {}
    SKIP_COL_PAT = re.compile(
        r'(vista|skybox|sky|clouds|ocean_far|backdrop|outside_far|exterior_far|lighting|lights|vfx|fx_|foliage_far|birds|collision_box)',
        re.IGNORECASE,
    )
    for cstr, ptr, sidx, cnt, ds, de in block_list:
        if cstr != 'GR':
            continue
        cname = read_cstr(ds + id_name_off)[2:]  # strip 'GR'
        cur = struct.unpack_from('<Q', data, ds + col_gobject_off)[0]
        guard = 0
        while cur and cur in blocks and guard < 25000:
            guard += 1
            _, _, _, _, cods, _ = blocks[cur]
            ob_ptr = struct.unpack_from('<Q', data, cods + co_ob_off)[0]
            if ob_ptr:
                obj_collections.setdefault(ob_ptr, []).append(cname)
            cur = struct.unpack_from('<Q', data, cods + co_next_off)[0]

    # 2. Index Objects & compute full world transforms (including all delta transforms)
    ob_info = {}
    for cstr, ptr, sidx, cnt, ds, de in block_list:
        if cstr != 'OB':
            continue
        name = read_cstr(ds + id_name_off)[2:]
        otype = struct.unpack_from('<h', data, ds + ob_type_off)[0]
        parent_ptr = struct.unpack_from('<Q', data, ds + ob_parent_off)[0]
        data_ptr = struct.unpack_from('<Q', data, ds + ob_data_off)[0]
        loc = struct.unpack_from('<3f', data, ds + ob_loc_off)
        size_v = struct.unpack_from('<3f', data, ds + ob_size_off)
        rot = struct.unpack_from('<3f', data, ds + ob_rot_off)
        rotmode = struct.unpack_from('<h', data, ds + ob_rotmode_off)[0]
        quat = struct.unpack_from('<4f', data, ds + ob_quat_off) if ob_quat_off is not None else None
        rot_axis = struct.unpack_from('<3f', data, ds + ob_rotaxis_off) if ob_rotaxis_off is not None else None
        rot_angle = struct.unpack_from('<f', data, ds + ob_rotangle_off)[0] if ob_rotangle_off is not None else 0.0
        drot = struct.unpack_from('<3f', data, ds + ob_drot_off) if ob_drot_off is not None else None
        dquat = struct.unpack_from('<4f', data, ds + ob_dquat_off) if ob_dquat_off is not None else None
        drot_axis = struct.unpack_from('<3f', data, ds + ob_drotaxis_off) if ob_drotaxis_off is not None else None
        drot_angle = struct.unpack_from('<f', data, ds + ob_drotangle_off)[0] if ob_drotangle_off is not None else 0.0
        if ob_dloc_off is not None:
            dl = struct.unpack_from('<3f', data, ds + ob_dloc_off)
            loc = (loc[0] + dl[0], loc[1] + dl[1], loc[2] + dl[2])
        if ob_dscale_off is not None:
            dscl = struct.unpack_from('<3f', data, ds + ob_dscale_off)
            if all(math.isfinite(v) and abs(v) > 1e-6 for v in dscl):
                size_v = (size_v[0] * dscl[0], size_v[1] * dscl[1], size_v[2] * dscl[2])
        pinv = list(struct.unpack_from('<16f', data, ds + ob_parentinv_off))
        ob_mat_ptr = struct.unpack_from('<Q', data, ds + ob_mat_off)[0]
        ob_totcol = struct.unpack_from('<i', data, ds + ob_totcol_off)[0]
        restrict = struct.unpack_from('<h', data, ds + ob_restrict_off)[0] if ob_restrict_off is not None else 0
        local_m = mat4_from_trs(
            loc,
            rot,
            size_v,
            rotmode,
            quat,
            rot_axis,
            rot_angle,
            drot,
            dquat,
            drot_axis,
            drot_angle,
        )
        ob_info[ptr] = {
            'name': name,
            'type': otype,
            'parent': parent_ptr,
            'data': data_ptr,
            'local': local_m,
            'pinv': pinv,
            'mat_ptr': ob_mat_ptr,
            'totcol': ob_totcol,
            'restrict': restrict,
        }

    world_mat_cache = {}

    def get_world_mat(ptr, depth=0):
        if ptr in world_mat_cache:
            return world_mat_cache[ptr]
        if depth > 16 or ptr not in ob_info:
            return mat4_identity()
        o = ob_info[ptr]
        m = o['local']
        if o['parent'] and o['parent'] in ob_info:
            pm = get_world_mat(o['parent'], depth + 1)
            m = mat4_mul(pm, mat4_mul(o['pinv'], m))
        world_mat_cache[ptr] = m
        return m

    # 3. Filter candidate gameplay mesh objects (never drop real walls/floors/architecture!)
    SKIP_OBJ_PAT = re.compile(
        r'(skybox|_sky\b|cloud|lightleak|fog|water_far|fx_|particle|lens|bloom|sun|moon|mountain_far|distant_vista|outer_ring|barrier_fx|camera|collider|navmesh|trigger|volume|grass_card|leaf_card|tree_card|aoblocker)',
        re.IGNORECASE,
    )

    candidate_objs = []
    for ptr, o in ob_info.items():
        if o['type'] != 1 or not o['data'] or o['data'] not in blocks:
            continue
        if o['restrict'] & 4:
            continue
        cols = obj_collections.get(ptr, [])
        if cols and all(SKIP_COL_PAT.search(c) for c in cols):
            continue
        if SKIP_OBJ_PAT.search(o['name']):
            continue
        wm = get_world_mat(ptr)
        wx, wy, wz = wm[12], wm[13], wm[14]
        if not (math.isfinite(wx) and math.isfinite(wy) and math.isfinite(wz)):
            continue
        # Reject degenerate zero-scale matrices
        sx = math.sqrt(wm[0] ** 2 + wm[1] ** 2 + wm[2] ** 2)
        sy = math.sqrt(wm[4] ** 2 + wm[5] ** 2 + wm[6] ** 2)
        sz = math.sqrt(wm[8] ** 2 + wm[9] ** 2 + wm[10] ** 2)
        if min(sx, sy, sz) < 1e-5:
            continue
        candidate_objs.append((ptr, o, wm, cols))

    if not candidate_objs:
        raise RuntimeError('No mesh objects found in .blend')

    # Helper to inspect Mesh CustomData layers
    def read_customdata_layers(mesh_ds, cd_off):
        layers = []
        lptr = struct.unpack_from('<Q', data, mesh_ds + cd_off + cd_layers_off)[0]
        ltot = struct.unpack_from('<i', data, mesh_ds + cd_off + cd_totlayer_off)[0]
        if not lptr or lptr not in blocks or ltot <= 0:
            return layers
        _, _, _, _, lds, _ = blocks[lptr]
        for i in range(ltot):
            base = lds + i * cdl_size
            ltype = struct.unpack_from('<i', data, base + cdl_type_off)[0]
            lname = read_cstr(base + cdl_name_off, 64)
            ldata_ptr = struct.unpack_from('<Q', data, base + cdl_data_off)[0]
            layers.append((ltype, lname, ldata_ptr))
        return layers

    # 4. Pre-compute local bbox for every candidate unique Mesh so we can filter objects by WORLD BBOX
    # (never dropping large walls/floors whose origin sits outside the playable center!)
    mesh_local_bboxes = {}
    for _, o, _, _ in candidate_objs:
        mptr = o['data']
        if mptr in mesh_local_bboxes:
            continue
        _, _, _, _, mds, _ = blocks[mptr]
        totvert = struct.unpack_from('<i', data, mds + me_totvert_off)[0]
        totpoly = struct.unpack_from('<i', data, mds + me_totpoly_off)[0]
        totloop = struct.unpack_from('<i', data, mds + me_totloop_off)[0]
        if totvert <= 2 or totpoly <= 0 or totloop <= 2 or totpoly > 250000:
            mesh_local_bboxes[mptr] = None
            continue
        v_layers = read_customdata_layers(mds, me_vdata_off)
        pos_ptr = 0
        for _, ln, lp in v_layers:
            if ln == 'position' and lp in blocks:
                pos_ptr = lp
                break
        if not pos_ptr:
            mesh_local_bboxes[mptr] = None
            continue
        _, _, _, _, pos_ds, pos_de = blocks[pos_ptr]
        if pos_de - pos_ds < totvert * 12:
            mesh_local_bboxes[mptr] = None
            continue
        raw_verts = struct.unpack_from(f'<{totvert * 3}f', data, pos_ds)
        min_x = min_y = min_z = 1e9
        max_x = max_y = max_z = -1e9
        for i in range(0, totvert * 3, 3):
            vx, vy, vz = raw_verts[i], raw_verts[i + 1], raw_verts[i + 2]
            if vx < min_x: min_x = vx
            if vx > max_x: max_x = vx
            if vy < min_y: min_y = vy
            if vy > max_y: max_y = vy
            if vz < min_z: min_z = vz
            if vz > max_z: max_z = vz
        extent = max(max_x - min_x, max_y - min_y, max_z - min_z)
        if extent < 0.16 or extent > 300.0:
            mesh_local_bboxes[mptr] = None
            continue
        mesh_local_bboxes[mptr] = (min_x, min_y, min_z, max_x, max_y, max_z, extent)

    # Determine core Blender XY & Z bounds (using official Valorant minimap bbox when available!)
    if official is not None:
        obx0, oby0, obx1, oby1 = official['blenderBBox']
        # Estimate core Z from objects overlapping official minimap XY
        core_zs = []
        for _, o, wm, _ in candidate_objs:
            lb = mesh_local_bboxes.get(o['data'])
            if not lb:
                continue
            wb = transform_bbox_world(wm, lb[:6])
            if wb[3] >= obx0 and wb[0] <= obx1 and wb[4] >= oby0 and wb[1] <= oby1:
                core_zs.append((wb[2] + wb[5]) * 0.5)
        core_zs.sort()
        med_z = core_zs[len(core_zs) // 2] if core_zs else 0.0
        # Keep everything whose world bbox overlaps official minimap + 18m surrounding architecture margin
        pad_xy = 18.0
        kept_objs = []
        for ptr, o, wm, cols in candidate_objs:
            lb = mesh_local_bboxes.get(o['data'])
            if not lb:
                continue
            wb = transform_bbox_world(wm, lb[:6])
            w_ext = max(wb[3] - wb[0], wb[4] - wb[1], wb[5] - wb[2])
            if w_ext < 0.22 or w_ext > 260.0:
                continue
            if wb[3] < obx0 - pad_xy or wb[0] > obx1 + pad_xy:
                continue
            if wb[4] < oby0 - pad_xy or wb[1] > oby1 + pad_xy:
                continue
            if wb[5] < med_z - 32.0 or wb[2] > med_z + 48.0:
                continue
            kept_objs.append((ptr, o, wm, cols, wb))
    else:
        xs_all = sorted(wm[12] for _, _, wm, _ in candidate_objs)
        ys_all = sorted(wm[13] for _, _, wm, _ in candidate_objs)
        zs_all = sorted(wm[14] for _, _, wm, _ in candidate_objs)
        med_x = xs_all[len(xs_all) // 2]
        med_y = ys_all[len(ys_all) // 2]
        med_z = zs_all[len(zs_all) // 2]
        kept_objs = []
        for ptr, o, wm, cols in candidate_objs:
            lb = mesh_local_bboxes.get(o['data'])
            if not lb:
                continue
            wb = transform_bbox_world(wm, lb[:6])
            w_ext = max(wb[3] - wb[0], wb[4] - wb[1], wb[5] - wb[2])
            if w_ext < 0.22 or w_ext > 260.0:
                continue
            cx_w = (wb[0] + wb[3]) * 0.5
            cy_w = (wb[1] + wb[4]) * 0.5
            cz_w = (wb[2] + wb[5]) * 0.5
            if math.hypot(cx_w - med_x, cy_w - med_y) > 120.0 or abs(cz_w - med_z) > 50.0:
                continue
            kept_objs.append((ptr, o, wm, cols, wb))

    print(f'[compile] Candidate mesh objects: {len(candidate_objs)} -> Playable core kept: {len(kept_objs)}')

    # 5. Parse each unique Mesh datablock referenced by kept_objs
    used_mesh_ptrs = set(o['data'] for _, o, _, _, _ in kept_objs)
    parsed_meshes = {}
    used_mat_ptrs = set()

    for mptr in used_mesh_ptrs:
        lb = mesh_local_bboxes.get(mptr)
        if not lb:
            continue
        min_x, min_y, min_z, max_x, max_y, max_z, extent = lb
        _, _, _, _, mds, _ = blocks[mptr]
        totvert = struct.unpack_from('<i', data, mds + me_totvert_off)[0]
        totpoly = struct.unpack_from('<i', data, mds + me_totpoly_off)[0]
        totloop = struct.unpack_from('<i', data, mds + me_totloop_off)[0]

        v_layers = read_customdata_layers(mds, me_vdata_off)
        pos_ptr = next((lp for _, ln, lp in v_layers if ln == 'position' and lp in blocks), 0)
        if not pos_ptr:
            continue
        _, _, _, _, pos_ds, _ = blocks[pos_ptr]
        raw_verts = struct.unpack_from(f'<{totvert * 3}f', data, pos_ds)

        l_layers = read_customdata_layers(mds, me_ldata_off)
        cvert_ptr = 0
        uv_ptr = 0
        for lt, ln, lp in l_layers:
            if ln == '.corner_vert' and lp in blocks:
                cvert_ptr = lp
            elif (ln == 'UV0' or ln == 'UVMap' or lt == 49) and not uv_ptr and lp in blocks:
                uv_ptr = lp
        if not cvert_ptr:
            continue

        _, _, _, _, cv_ds, cv_de = blocks[cvert_ptr]
        if cv_de - cv_ds < totloop * 4:
            continue
        corner_verts = struct.unpack_from(f'<{totloop}i', data, cv_ds)

        raw_uvs = None
        if uv_ptr:
            _, _, _, _, uv_ds, uv_de = blocks[uv_ptr]
            if uv_de - uv_ds >= totloop * 8:
                raw_uvs = struct.unpack_from(f'<{totloop * 2}f', data, uv_ds)

        poff_ptr = struct.unpack_from('<Q', data, mds + me_poly_offs_off)[0]
        if not poff_ptr or poff_ptr not in blocks:
            continue
        _, _, _, _, po_ds, po_de = blocks[poff_ptr]
        if po_de - po_ds < (totpoly + 1) * 4:
            continue
        poly_offs = struct.unpack_from(f'<{totpoly + 1}i', data, po_ds)

        p_layers = read_customdata_layers(mds, me_pdata_off)
        mat_idx_arr = None
        for _, ln, lp in p_layers:
            if ln == 'material_index' and lp in blocks:
                _, _, _, _, mi_ds, mi_de = blocks[lp]
                if mi_de - mi_ds >= totpoly * 4:
                    mat_idx_arr = struct.unpack_from(f'<{totpoly}i', data, mi_ds)
                break

        mesh_mat_ptr_arr = struct.unpack_from('<Q', data, mds + me_mat_off)[0]
        mesh_totcol = struct.unpack_from('<h', data, mds + me_totcol_off)[0]
        mat_slots = []
        if mesh_mat_ptr_arr and mesh_mat_ptr_arr in blocks and mesh_totcol > 0:
            _, _, _, _, mm_ds, mm_de = blocks[mesh_mat_ptr_arr]
            n_slots = min(mesh_totcol, (mm_de - mm_ds) // 8)
            mat_slots = list(struct.unpack_from(f'<{n_slots}Q', data, mm_ds))

        buckets = {}
        for p_i in range(totpoly):
            l_start = poly_offs[p_i]
            l_end = poly_offs[p_i + 1]
            n_c = l_end - l_start
            if n_c < 3 or l_end > totloop:
                continue
            mslot = mat_idx_arr[p_i] if mat_idx_arr is not None else 0
            m_ptr = mat_slots[mslot] if 0 <= mslot < len(mat_slots) else (mat_slots[0] if mat_slots else 0)
            if m_ptr:
                used_mat_ptrs.add(m_ptr)

            b = buckets.get(m_ptr)
            if b is None:
                b = {'vmap': {}, 'pos': [], 'uv': [], 'idx': []}
                buckets[m_ptr] = b

            v0i = corner_verts[l_start]
            if v0i < 0 or v0i >= totvert:
                continue
            c_indices = []
            valid = True
            for k in range(n_c):
                li = l_start + k
                vi = corner_verts[li]
                if vi < 0 or vi >= totvert:
                    valid = False
                    break
                if raw_uvs is not None:
                    u = raw_uvs[li * 2]
                    v = 1.0 - raw_uvs[li * 2 + 1]
                    if not (math.isfinite(u) and math.isfinite(v)):
                        u, v = 0.0, 0.0
                else:
                    u, v = 0.0, 0.0
                key = (vi, int(round(u * 256)), int(round(v * 256)))
                out_vi = b['vmap'].get(key)
                if out_vi is None:
                    out_vi = len(b['pos']) // 3
                    b['vmap'][key] = out_vi
                    b['pos'].extend((raw_verts[vi * 3], raw_verts[vi * 3 + 1], raw_verts[vi * 3 + 2]))
                    b['uv'].extend((u, v))
                c_indices.append(out_vi)
            if not valid:
                continue
            a0 = c_indices[0]
            for k in range(1, n_c - 1):
                a1 = c_indices[k]
                a2 = c_indices[k + 1]
                if a0 != a1 and a1 != a2 and a0 != a2:
                    b['idx'].extend((a0, a1, a2))

        prims = []
        for m_ptr, b in buckets.items():
            if not b['idx']:
                continue
            nv = len(b['pos']) // 3
            nx = [0.0] * nv
            ny = [0.0] * nv
            nz = [0.0] * nv
            pos_a = b['pos']
            idx_a = b['idx']
            for t in range(0, len(idx_a), 3):
                i0, i1, i2 = idx_a[t], idx_a[t + 1], idx_a[t + 2]
                p0x, p0y, p0z = pos_a[i0 * 3], pos_a[i0 * 3 + 1], pos_a[i0 * 3 + 2]
                e1x, e1y, e1z = pos_a[i1 * 3] - p0x, pos_a[i1 * 3 + 1] - p0y, pos_a[i1 * 3 + 2] - p0z
                e2x, e2y, e2z = pos_a[i2 * 3] - p0x, pos_a[i2 * 3 + 1] - p0y, pos_a[i2 * 3 + 2] - p0z
                fx = e1y * e2z - e1z * e2y
                fy = e1z * e2x - e1x * e2z
                fz = e1x * e2y - e1y * e2x
                nx[i0] += fx; ny[i0] += fy; nz[i0] += fz
                nx[i1] += fx; ny[i1] += fy; nz[i1] += fz
                nx[i2] += fx; ny[i2] += fy; nz[i2] += fz
            norms = []
            for vi in range(nv):
                l = math.sqrt(nx[vi] * nx[vi] + ny[vi] * ny[vi] + nz[vi] * nz[vi])
                if l > 1e-8:
                    norms.extend((nx[vi] / l, ny[vi] / l, nz[vi] / l))
                else:
                    norms.extend((0.0, 0.0, 1.0))
            prims.append({
                'mat_ptr': m_ptr,
                'pos': pos_a,
                'norm': norms,
                'uv': b['uv'],
                'idx': idx_a,
            })

        if prims:
            # Quantized byte estimate: POSITION(8B/v) + NORMAL(4B/v) + UV(4..8B/v) + INDICES(2..4B/i)
            byte_est = 0
            tri_cnt = 0
            for pr in prims:
                nv_p = len(pr['pos']) // 3
                tri_cnt += len(pr['idx']) // 3
                uv_a = pr['uv']
                uv_min = min(uv_a) if uv_a else 0.0
                uv_max = max(uv_a) if uv_a else 0.0
                uv_stride = 4 if (-1.0 <= uv_min and uv_max <= 1.0) else 8
                byte_est += nv_p * (8 + 4 + uv_stride) + len(pr['idx']) * (2 if max(pr['idx']) < 65536 else 4)
            cx_m = (min_x + max_x) * 0.5
            cy_m = (min_y + max_y) * 0.5
            cz_m = (min_z + max_z) * 0.5
            hx_m = max(1e-4, (max_x - min_x) * 0.5)
            hy_m = max(1e-4, (max_y - min_y) * 0.5)
            hz_m = max(1e-4, (max_z - min_z) * 0.5)
            parsed_meshes[mptr] = {
                'bbox': (min_x, min_y, min_z, max_x, max_y, max_z),
                'q_center': (cx_m, cy_m, cz_m),
                'q_half': (hx_m, hy_m, hz_m),
                'extent': extent,
                'tris': tri_cnt,
                'byte_est': byte_est,
                'prims': prims,
            }

    final_objs = [item for item in kept_objs if item[1]['data'] in parsed_meshes]
    print(f'[compile] Parsed unique meshes: {len(parsed_meshes)}, final placed instances: {len(final_objs)}')

    # 6. Extract Materials & Primary Diffuse Packed Textures
    mat_to_info = {}
    used_img_ptrs = set()

    for mptr in used_mat_ptrs:
        if mptr not in blocks:
            continue
        _, _, _, _, ds, _ = blocks[mptr]
        mname = read_cstr(ds + id_name_off)[2:]
        r = struct.unpack_from('<f', data, ds + ma_r_off)[0]
        g = struct.unpack_from('<f', data, ds + ma_g_off)[0]
        b = struct.unpack_from('<f', data, ds + ma_b_off)[0]
        nt_ptr = struct.unpack_from('<Q', data, ds + ma_nt_off)[0]

        best_img = 0
        best_score = -1
        if nt_ptr in blocks:
            _, _, _, _, ntds, _ = blocks[nt_ptr]
            cur = struct.unpack_from('<Q', data, ntds + nt_nodes_off)[0]
            guard = 0
            while cur and cur in blocks and guard < 250:
                guard += 1
                _, _, _, _, nds, _ = blocks[cur]
                idname = read_cstr(nds + bn_idname_off, 64)
                if idname == 'ShaderNodeTexImage':
                    iptr = struct.unpack_from('<Q', data, nds + bn_id_off)[0]
                    if iptr in blocks:
                        _, _, _, _, ids, _ = blocks[iptr]
                        iname = read_cstr(ids + id_name_off)[2:]
                        pf_ptr = struct.unpack_from('<Q', data, ids + im_pf_off)[0]
                        if pf_ptr and pf_ptr in blocks:
                            low = iname.lower()
                            if 'albedo_df' in low or 'default' in low or 'dummy' in low:
                                score = 1
                            elif '_df' in low or '_d.' in low or 'diffuse' in low or 'basecolor' in low or 'albedo' in low:
                                score = 6 if ('mask' in low or 'blend' in low) else 10
                            elif '_nm' in low or 'normal' in low or '_mra' in low or '_orm' in low or '_r.' in low or 'rough' in low:
                                score = -10
                            else:
                                score = 3
                            if score > best_score:
                                best_score = score
                                best_img = iptr
                cur = struct.unpack_from('<Q', data, nds + bn_next_off)[0]

        if best_img and best_score >= 2:
            used_img_ptrs.add(best_img)
        else:
            best_img = 0

        r = max(0.10, min(0.38, (r * 0.42) if math.isfinite(r) else 0.28))
        g = max(0.10, min(0.38, (g * 0.41) if math.isfinite(g) else 0.27))
        b = max(0.10, min(0.38, (b * 0.39) if math.isfinite(b) else 0.25))
        mat_to_info[mptr] = {'name': mname, 'color': (r, g, b), 'img_ptr': best_img}

    # Embed top 180 most-used textures
    img_usage = {}
    for _, o, _, _, _ in final_objs:
        pm = parsed_meshes[o['data']]
        for pr in pm['prims']:
            mi = mat_to_info.get(pr['mat_ptr'])
            if mi and mi['img_ptr']:
                img_usage[mi['img_ptr']] = img_usage.get(mi['img_ptr'], 0) + 1

    top_imgs = [ip for ip, _ in sorted(img_usage.items(), key=lambda kv: -kv[1])[:180]]
    print(f'[compile] Converting {len(top_imgs)} packed PNG textures to 256px JPEG...')

    def build_jpeg_bank(img_list, size_px, quality):
        jobs = []
        for idx, iptr in enumerate(img_list):
            _, _, _, _, ids, _ = blocks[iptr]
            pf_ptr = struct.unpack_from('<Q', data, ids + im_pf_off)[0]
            _, _, _, _, pds, _ = blocks[pf_ptr]
            psz = struct.unpack_from('<i', data, pds + pf_sz_off)[0]
            pd_ptr = struct.unpack_from('<Q', data, pds + pf_data_off)[0]
            if pd_ptr in blocks and psz > 32:
                _, _, _, _, dds, dde = blocks[pd_ptr]
                jobs.append((idx, data[dds : min(dde, dds + psz)], size_px, quality))
        out_map = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
            for idx, jpg in ex.map(convert_png_to_jpeg, jobs):
                if jpg:
                    out_map[img_list[idx]] = jpg
        return out_map

    jpeg_by_img_ptr = build_jpeg_bank(top_imgs, 256, 76)
    print(f'[compile] Converted {len(jpeg_by_img_ptr)} JPEG textures ({sum(len(v) for v in jpeg_by_img_ptr.values())/1048576:.2f} MB)')

    # 7. Zero-Wall-Loss Size Guard (Target <= 19.5 MiB, Hard Cap < 24 MiB for Cloudflare Pages 25 MiB limit)
    # NEVER prunes structural walls, floors, ceilings, Shell_* meshes, or large architecture inside official minimap!
    MAX_TARGET_BYTES = int(19.5 * 1024 * 1024)
    CLUTTER_NAME_RE = re.compile(
        r'(plushie|foliage|plant|leaf|leaves|grass|vine|ivy|bush|flower|pot|wire|cable|rope|chain|debris|trash|paper|bottle|mug|book|chair|stool|lamp|lantern_prop|sign|banner|cloth|curtain|awning|flag|pipe_?small|bolt|screw|vent_?small|graffiti|decal|bird|fish|pigeon|statue|relief|vase|rug)',
        re.IGNORECASE,
    )
    STRUCTURAL_KEEP_RE = re.compile(
        r'(^shell_|floor|wall|ground|ramp|stair|step|crate|box|radianite|pillar|column|door|gate|arch|bridge|platform|deck|roof|ceil|site|terrain|curb|ledge|walkway|tunnel|hall|mid|spawn|tower|heaven|hell|main|hookah|shower|elbow|kitchen|boiler|tube|nest|dish|arcade|rubble|mound|building|bldg|cliff|rock|temple|facade|block)',
        re.IGNORECASE,
    )

    def est_total_bytes(objs_list, tex_map):
        used_m = set(o['data'] for _, o, _, _, _ in objs_list)
        mb = sum(parsed_meshes[mp]['byte_est'] for mp in used_m)
        tb = sum(len(v) for v in tex_map.values())
        jb = len(objs_list) * 165 + len(used_m) * 440 + 180_000
        return mb + tb + jb, used_m

    cur_est, used_final_mesh_ptrs = est_total_bytes(final_objs, jpeg_by_img_ptr)
    if cur_est > MAX_TARGET_BYTES and top_imgs:
        jpeg_by_img_ptr = build_jpeg_bank(top_imgs[:140], 192, 68)
        cur_est, used_final_mesh_ptrs = est_total_bytes(final_objs, jpeg_by_img_ptr)
        print(f'[compile] Size guard compressed textures -> {len(jpeg_by_img_ptr)} @ 192px (est {cur_est/1048576:.2f} MB)')

    if cur_est > MAX_TARGET_BYTES and top_imgs:
        jpeg_by_img_ptr = build_jpeg_bank(top_imgs[:108], 160, 62)
        cur_est, used_final_mesh_ptrs = est_total_bytes(final_objs, jpeg_by_img_ptr)
        print(f'[compile] Size guard compressed textures -> {len(jpeg_by_img_ptr)} @ 160px (est {cur_est/1048576:.2f} MB)')

    if cur_est > MAX_TARGET_BYTES:
        # Classify each unique mesh by whether ANY instance sits inside official minimap
        mesh_names = {}
        mesh_max_ext = {}
        mesh_inside_official = {}
        for _, o, wm, _, wb in final_objs:
            mp = o['data']
            mesh_names.setdefault(mp, o['name'])
            w_ext = max(wb[3] - wb[0], wb[4] - wb[1], wb[5] - wb[2])
            if w_ext > mesh_max_ext.get(mp, 0.0):
                mesh_max_ext[mp] = w_ext
            inside = True
            if official is not None:
                W_m, H_m = official['width'], official['height']
                cx_b = (wb[0] + wb[3]) * 0.5
                cy_b = (wb[1] + wb[4]) * 0.5
                u = (-cy_b * 100.0) * official['xMul'] + official['xAdd']
                v = (cx_b * 100.0) * official['yMul'] + official['yAdd']
                px = int(u * W_m)
                py = int(v * H_m)
                inside = False
                for dy in (-2, -1, 0, 1, 2):
                    for dx in (-2, -1, 0, 1, 2):
                        nx, ny = px + dx, py + dy
                        if 0 <= nx < W_m and 0 <= ny < H_m and official['mask'][ny * W_m + nx]:
                            inside = True
                            break
                    if inside:
                        break
            if inside:
                mesh_inside_official[mp] = True

        prune_candidates = []
        for mp in used_final_mesh_ptrs:
            pm = parsed_meshes[mp]
            nm = mesh_names.get(mp, '')
            w_ext = mesh_max_ext.get(mp, pm['extent'])
            in_off = mesh_inside_official.get(mp, False)
            is_clutter = bool(CLUTTER_NAME_RE.search(nm))
            is_struct = bool(STRUCTURAL_KEEP_RE.search(nm)) and not is_clutter
            # NEVER drop structural walls/floors/architecture inside the official minimap!
            if in_off and (is_struct or w_ext >= 2.2):
                if not is_clutter:
                    continue
            if not in_off and not is_struct:
                tier = 0
            elif is_clutter:
                tier = 1
            elif not in_off:
                tier = 2
            elif w_ext < 1.8:
                tier = 3
            else:
                continue
            score = pm['byte_est'] / max(0.35, w_ext)
            prune_candidates.append((tier, -score, mp))

        prune_candidates.sort()
        dropped_mesh_ptrs = set()
        for _, _, mp in prune_candidates:
            if cur_est <= MAX_TARGET_BYTES:
                break
            dropped_mesh_ptrs.add(mp)
            cur_est -= parsed_meshes[mp]['byte_est']

        if dropped_mesh_ptrs:
            final_objs = [item for item in final_objs if item[1]['data'] not in dropped_mesh_ptrs]
            cur_est, used_final_mesh_ptrs = est_total_bytes(final_objs, jpeg_by_img_ptr)
            print(
                f'[compile] Zero-wall-loss size guard pruned {len(dropped_mesh_ptrs)} decorative/outer meshes -> '
                f'meshes={len(used_final_mesh_ptrs)} instances={len(final_objs)} est={cur_est/1048576:.2f} MB'
            )

    # 8. Analyze exact walkable floors, headroom, & vertical walls across final_objs
    # Blender (bx, by, bz) -> Three.js unshifted (tx = bx, ty = bz, tz = -by)
    def is_in_official_blender_xy(bx, by, margin_cells=0):
        if official is None:
            return True
        W_m, H_m = official['width'], official['height']
        u = (-by * 100.0) * official['xMul'] + official['xAdd']
        v = (bx * 100.0) * official['yMul'] + official['yAdd']
        px = int(u * W_m)
        py = int(v * H_m)
        if margin_cells == 0:
            return 0 <= px < W_m and 0 <= py < H_m and official['mask'][py * W_m + px] != 0
        for dy in range(-margin_cells, margin_cells + 1):
            ny = py + dy
            if ny < 0 or ny >= H_m:
                continue
            for dx in range(-margin_cells, margin_cells + 1):
                nx = px + dx
                if 0 <= nx < W_m and official['mask'][ny * W_m + nx]:
                    return True
        return False

    def official_dist_in_blender_xy(bx, by):
        if official is None:
            return 3
        W_m, H_m = official['width'], official['height']
        u = (-by * 100.0) * official['xMul'] + official['xAdd']
        v = (bx * 100.0) * official['yMul'] + official['yAdd']
        px = int(u * W_m)
        py = int(v * H_m)
        if 0 <= px < W_m and 0 <= py < H_m:
            return official['distIn'][py * W_m + px]
        return 0

    NON_SOLID_MAT_RE = re.compile(
        r'(^|[_\-\s./])(decal|foliage|leaf|leaves|vine|vines|ivy|bush|cloth|curtain|awning|banner|flag|wire|wires|cable|rope|papers|graffiti|fx|vfx|particle|trigger|sky|cloud|fog)([_\-\s./0-9]|$)',
        re.IGNORECASE,
    )

    floor_cells_raw = {}  # (gx, gz) -> list of ty (unshifted bz)
    wall_spans = {}       # (wx_g, wz_g) -> list of (ymin, ymax) unshifted bz
    ceil_cells = {}       # (gx, gz) -> list of ty (unshifted bz)

    for _, o, wm, cols, wb in final_objs:
        pm = parsed_meshes[o['data']]
        # Skip objects completely outside official minimap for floor/spawn analysis
        if official is not None:
            obx0, oby0, obx1, oby1 = official['blenderBBox']
            if wb[3] < obx0 - 4 or wb[0] > obx1 + 4 or wb[4] < oby0 - 4 or wb[1] > oby1 + 4:
                continue
        for pr in pm['prims']:
            mi = mat_to_info.get(pr['mat_ptr'])
            mname = mi['name'] if mi else ''
            if mname and NON_SOLID_MAT_RE.search(mname):
                continue
            pos_a = pr['pos']
            idx_a = pr['idx']
            step = 3 if len(idx_a) < 4500 else 6
            for t in range(0, len(idx_a), step):
                i0, i1, i2 = idx_a[t], idx_a[t + 1], idx_a[t + 2]
                p0 = mat4_transform_pt(wm, pos_a[i0 * 3], pos_a[i0 * 3 + 1], pos_a[i0 * 3 + 2])
                p1 = mat4_transform_pt(wm, pos_a[i1 * 3], pos_a[i1 * 3 + 1], pos_a[i1 * 3 + 2])
                p2 = mat4_transform_pt(wm, pos_a[i2 * 3], pos_a[i2 * 3 + 1], pos_a[i2 * 3 + 2])
                e1x, e1y, e1z = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
                e2x, e2y, e2z = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
                nx = e1y * e2z - e1z * e2y
                ny = e1z * e2x - e1x * e2z
                nz = e1x * e2y - e1y * e2x
                area2 = math.sqrt(nx * nx + ny * ny + nz * nz)
                if area2 < 0.04:
                    continue
                abs_nz = abs(nz) / area2
                cx_b = (p0[0] + p1[0] + p2[0]) / 3.0
                cy_b = (p0[1] + p1[1] + p2[1]) / 3.0
                cz_b = (p0[2] + p1[2] + p2[2]) / 3.0
                if not is_in_official_blender_xy(cx_b, cy_b, margin_cells=1):
                    continue
                tx, ty, tz = cx_b, cz_b, -cy_b
                if abs_nz > 0.72:
                    # Rasterize triangle AABB across 1.0m floor grid so large floor slabs cover every cell!
                    tx_min = min(p0[0], p1[0], p2[0])
                    tx_max = max(p0[0], p1[0], p2[0])
                    tz_min = min(-p0[1], -p1[1], -p2[1])
                    tz_max = max(-p0[1], -p1[1], -p2[1])
                    gx0 = int(math.floor(tx_min))
                    gx1 = int(math.floor(tx_max))
                    gz0 = int(math.floor(tz_min))
                    gz1 = int(math.floor(tz_max))
                    if (gx1 - gx0) * (gz1 - gz0) <= 64:
                        for gx in range(gx0, gx1 + 1):
                            for gz in range(gz0, gz1 + 1):
                                if is_in_official_blender_xy(gx + 0.5, -(gz + 0.5), margin_cells=0):
                                    floor_cells_raw.setdefault((gx, gz), []).append(ty)
                    else:
                        # Sample interior points of giant floor slab
                        step_g = max(1, int(math.sqrt(((gx1 - gx0 + 1) * (gz1 - gz0 + 1)) / 64)))
                        for gx in range(gx0, gx1 + 1, step_g):
                            for gz in range(gz0, gz1 + 1, step_g):
                                if is_in_official_blender_xy(gx + 0.5, -(gz + 0.5), margin_cells=0):
                                    floor_cells_raw.setdefault((gx, gz), []).append(ty)
                    ceil_cells.setdefault((int(round(tx)), int(round(tz))), []).append(ty)
                elif abs_nz < 0.42:
                    ymin_t = min(p0[2], p1[2], p2[2])
                    ymax_t = max(p0[2], p1[2], p2[2])
                    if ymax_t - ymin_t >= 0.35:
                        # Sample edges along 1.0m wall grid
                        for qa, qb in ((p0, p1), (p1, p2), (p2, p0)):
                            elen = math.hypot(qb[0] - qa[0], qb[1] - qa[1])
                            nsteps = max(1, min(16, int(elen * 1.4)))
                            for s in range(nsteps + 1):
                                f_s = s / nsteps
                                sx_b = qa[0] + (qb[0] - qa[0]) * f_s
                                sy_b = qa[1] + (qb[1] - qa[1]) * f_s
                                wall_spans.setdefault((int(round(sx_b)), int(round(-sy_b))), []).append((ymin_t, ymax_t))

    # Determine official reference elevation from Riot callouts when available, cross-checked with floor histogram!
    callout_zs = []
    if official is not None:
        for c in official['callouts']:
            loc = c.get('location') or {}
            if 'z' in loc and math.isfinite(loc['z']):
                callout_zs.append(loc['z'] / 100.0)
    all_floor_ys = []
    for ys in floor_cells_raw.values():
        ys.sort()
        all_floor_ys.append(ys[0])

    def dominant_floor_y(ys_list):
        if not ys_list:
            return med_z
        bins = {}
        for yv in ys_list:
            b = int(math.floor(yv / 1.5))
            bins[b] = bins.get(b, 0) + 1
        best_bin = max(bins.keys(), key=lambda b: bins.get(b, 0) + bins.get(b + 1, 0))
        cluster = sorted(yv for yv in ys_list if best_bin * 1.5 <= yv <= (best_bin + 2) * 1.5)
        return cluster[len(cluster) // 2] if cluster else sorted(ys_list)[len(ys_list) // 2]

    if callout_zs:
        callout_zs.sort()
        c_min_z = callout_zs[0] - 4.5
        c_max_z = callout_zs[-1] + 5.5
        band_ys = [yv for yv in all_floor_ys if c_min_z <= yv <= c_max_z]
        floor_y_ref = dominant_floor_y(band_ys if len(band_ys) >= 30 else callout_zs)
        min_play_z = callout_zs[0] - 4.0
        max_play_z = callout_zs[-1] + 5.0
    else:
        floor_y_ref = dominant_floor_y(all_floor_ys)
        min_play_z = floor_y_ref - 5.5
        max_play_z = floor_y_ref + 8.5

    # Compute center_tx, center_tz from official minimap center (or median floor)
    if official is not None:
        obx0, oby0, obx1, oby1 = official['blenderBBox']
        center_tx = round((obx0 + obx1) * 0.5, 2)
        center_tz = round(((-oby0) + (-oby1)) * 0.5, 2)
    else:
        xs_f = sorted(gx + 0.5 for (gx, _) in floor_cells_raw.keys())
        zs_f = sorted(gz + 0.5 for (_, gz) in floor_cells_raw.keys())
        center_tx = round(xs_f[len(xs_f) // 2], 2) if xs_f else 0.0
        center_tz = round(zs_f[len(zs_f) // 2], 2) if zs_f else 0.0

    # Build multi-tier walkable surface list: cluster floor heights in each (gx, gz) cell within [min_play_z, max_play_z]
    def is_wall_blocked(gx, gz, fy):
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                spans = wall_spans.get((gx + dx, gz + dz))
                if not spans:
                    continue
                for y0, y1 in spans:
                    # Wall overlaps player torso [fy + 0.45 .. fy + 1.65]
                    if y1 > fy + 0.45 and y0 < fy + 1.65:
                        if dx == 0 and dz == 0:
                            return True
        return False

    def has_headroom(gx, gz, fy):
        ys = ceil_cells.get((gx, gz))
        if not ys:
            return True
        for yv in ys:
            if fy + 0.55 < yv < fy + 1.95:
                return False
        return True

    walkable_tiers = {}  # (gx, gz) -> list of valid walkable unshifted floor Ys
    for (gx, gz), ys in floor_cells_raw.items():
        if not is_in_official_blender_xy(gx + 0.5, -(gz + 0.5), margin_cells=0):
            continue
        valid_ys = sorted(yv for yv in ys if min_play_z <= yv <= max_play_z)
        if not valid_ys:
            continue
        # Cluster heights within 0.55m into distinct tiers so crates/ledges NEVER overwrite ground floor!
        tiers = []
        cur_cluster = [valid_ys[0]]
        for yv in valid_ys[1:]:
            if yv - cur_cluster[-1] <= 0.55:
                cur_cluster.append(yv)
            else:
                tiers.append(cur_cluster[len(cur_cluster) // 2])
                cur_cluster = [yv]
        tiers.append(cur_cluster[len(cur_cluster) // 2])
        walkable_tiers[(gx, gz)] = tiers

    # Build flat list of walkable candidates (tx_s, ty_s, tz_s, gx, gz, dist_in, wall_clear, crate_bump)
    def shift_pt(bx, bz, by):
        return (bx - center_tx, bz - floor_y_ref, -by - center_tz)

    walk_set = set(walkable_tiers.keys())
    cell_low_y = {k: v[0] for k, v in walkable_tiers.items()}
    walk_candidates = []  # list of dicts in shifted Three.js coords
    for (gx, gz), tiers in walkable_tiers.items():
        # Count 5x5 floor openness & compute local 3x3 median lowest floor height
        open_sc = 0
        nb_lows = []
        for dx in (-2, -1, 0, 1, 2):
            for dz in (-2, -1, 0, 1, 2):
                k = (gx + dx, gz + dz)
                if k in walk_set:
                    open_sc += 1
                    if abs(dx) <= 1 and abs(dz) <= 1:
                        nb_lows.append(cell_low_y[k])
        nb_lows.sort()
        local_ground_z = nb_lows[len(nb_lows) // 2] if nb_lows else tiers[0]
        bx = gx + 0.5
        by = -(gz + 0.5)
        din = official_dist_in_blender_xy(bx, by)
        for fy in tiers:
            w_free = not is_wall_blocked(gx, gz, fy)
            h_ok = has_headroom(gx, gz, fy)
            crate_bump = max(0.0, fy - local_ground_z - 0.35)
            walk_candidates.append({
                'x': bx - center_tx,
                'y': fy - floor_y_ref,
                'z': -by - center_tz,
                'bx': bx,
                'by': by,
                'bz': fy,
                'gx': gx,
                'gz': gz,
                'open': open_sc,
                'din': din,
                'clear': w_free and h_ok,
                'crate_bump': crate_bump,
            })

    if not walk_candidates:
        walk_candidates.append({
            'x': 0.0, 'y': 0.0, 'z': 0.0,
            'bx': center_tx, 'by': -center_tz, 'bz': floor_y_ref,
            'gx': int(round(center_tx)), 'gz': int(round(center_tz)),
            'open': 9, 'din': 3, 'clear': True, 'crate_bump': 0.0,
        })

    # Prefer wall-clear, headroom-clear, interior cells
    clear_walk = [c for c in walk_candidates if c['clear'] and c['open'] >= 6] or walk_candidates

    # Helper: snap an official (bx, by, optional target_bz) to best verified walkable cell!
    def snap_official_point(target_bx, target_by, target_bz=None, max_r=14.0, prefer_deep=False):
        target_tx = target_bx - center_tx
        target_tz = -target_by - center_tz
        best = None
        best_score = 1e18
        for radius in (max_r, max_r * 1.8, 45.0, 200.0):
            for c in clear_walk:
                d_xz = math.hypot(c['x'] - target_tx, c['z'] - target_tz)
                if d_xz > radius:
                    continue
                z_pen = abs(c['bz'] - target_bz) * 2.4 if target_bz is not None else 0.0
                crate_pen = c['crate_bump'] * 7.0
                # Strongly penalize being right on the minimap boundary (din <= 1) or narrow crevice
                edge_pen = (3.5 if c['din'] <= 1 else 0.0) + (2.5 if c['open'] < 10 else 0.0)
                deep_bonus = -min(c['din'], 5) * (0.9 if prefer_deep else 0.25) - min(c['open'], 20) * 0.08
                score = d_xz + z_pen + crate_pen + edge_pen + deep_bonus
                if score < best_score:
                    best_score = score
                    best = c
            if best is not None:
                break
        return best or clear_walk[0]

    # 9. Compute EXACT official Attacker Spawns, Defender Spawns, Bomb Sites (A/B/C), and Waypoints
    atk_center = None
    def_center = None
    site_centers = {}  # 'A' | 'B' | 'C' -> candidate dict
    callout_snapped = []

    if official is not None:
        x_mul, y_mul, x_add, y_add = official['xMul'], official['yMul'], official['xAdd'], official['yAdd']

        def uv_to_bxy(u, v):
            return (((v - y_add) / y_mul) / 100.0, -((u - x_add) / x_mul) / 100.0)

        # Parse official callouts
        off_sites_raw = {}
        off_atk_raw = None
        off_def_raw = None
        for c in official['callouts']:
            loc = c.get('location') or {}
            if 'x' not in loc or 'y' not in loc:
                continue
            bx_c = loc['x'] / 100.0
            by_c = -loc['y'] / 100.0
            bz_c = (loc['z'] / 100.0) if 'z' in loc else None
            sr = (c.get('superRegionName') or '').strip()
            rn = (c.get('regionName') or '').strip()
            if rn == 'Spawn' and 'Attacker' in sr:
                off_atk_raw = (bx_c, by_c, bz_c)
            elif rn == 'Spawn' and 'Defender' in sr:
                off_def_raw = (bx_c, by_c, bz_c)
            elif rn == 'Site' and sr in ('A', 'B', 'C'):
                off_sites_raw[sr] = (bx_c, by_c, bz_c)
            # Snap every callout for rich waypoint coverage!
            sn = snap_official_point(bx_c, by_c, bz_c, max_r=14.0)
            callout_snapped.append(sn)

        # Match tan bomb-site plant zones from official minimap PNG to A / B / C!
        # (Fixes slight callout-pin offsets on Pearl & Sunset automatically!)
        tan_bxy = [(*uv_to_bxy(t['u'], t['v']), t['pixels']) for t in official['tanSites']]
        used_tans = set()
        for sid in ('A', 'B', 'C'):
            if sid not in off_sites_raw:
                continue
            rbx, rby, rbz = off_sites_raw[sid]
            best_ti = None
            best_td = 1e9
            for ti, (tbx, tby, _) in enumerate(tan_bxy):
                if ti in used_tans:
                    continue
                d = math.hypot(tbx - rbx, tby - rby)
                if d < best_td and d < 22.0:
                    best_td = d
                    best_ti = ti
            if best_ti is not None:
                used_tans.add(best_ti)
                tbx, tby, _ = tan_bxy[best_ti]
                site_centers[sid] = snap_official_point(tbx, tby, rbz, max_r=10.0, prefer_deep=True)
            else:
                site_centers[sid] = snap_official_point(rbx, rby, rbz, max_r=14.0, prefer_deep=True)

        if off_atk_raw is not None:
            atk_center = snap_official_point(off_atk_raw[0], off_atk_raw[1], off_atk_raw[2], max_r=16.0, prefer_deep=True)
        if off_def_raw is not None:
            def_center = snap_official_point(off_def_raw[0], off_def_raw[1], off_def_raw[2], max_r=16.0, prefer_deep=True)

    # Fallbacks if official metadata was unavailable
    if atk_center is None:
        atk_center = max(clear_walk, key=lambda c: c['z'])
    if def_center is None:
        def_center = min(clear_walk, key=lambda c: c['z'])
    if 'A' not in site_centers:
        site_centers['A'] = min(clear_walk, key=lambda c: c['x'])
    if 'B' not in site_centers:
        site_centers['B'] = max(clear_walk, key=lambda c: c['x'])

    def pick_cluster_spawns(center, count=5):
        # Pick 5 open, wall-free, same-tier walkable spawn slots near center (>= 1.8m apart)
        same_tier = [
            c for c in clear_walk
            if abs(c['y'] - center['y']) <= 0.85 and c['din'] >= 1 and c['open'] >= 8
        ] or clear_walk
        by_dist = sorted(
            same_tier,
            key=lambda c: math.hypot(c['x'] - center['x'], c['z'] - center['z']) - min(c['din'], 4) * 0.35,
        )
        chosen = [center]
        for c in by_dist:
            if math.hypot(c['x'] - center['x'], c['z'] - center['z']) > 12.0:
                continue
            if all(math.hypot(c['x'] - p['x'], c['z'] - p['z']) >= 1.85 for p in chosen):
                chosen.append(c)
                if len(chosen) >= count:
                    break
        while len(chosen) < count:
            chosen.append(center)
        return [{'x': round(p['x'], 2), 'y': round(p['y'] + 0.12, 2), 'z': round(p['z'], 2)} for p in chosen]

    atk_spawns = pick_cluster_spawns(atk_center, 5)
    def_spawns = pick_cluster_spawns(def_center, 5)

    # Build 44 well-distributed walkable waypoints seeded from spawns, sites, and ALL official callouts
    waypoints = []
    wp_seeds = [atk_center, def_center]
    for sid in ('A', 'B', 'C'):
        if sid in site_centers:
            wp_seeds.append(site_centers[sid])
    wp_seeds.extend(callout_snapped)

    for p in wp_seeds:
        if all(math.hypot(p['x'] - w['x'], p['z'] - w['z']) >= 2.8 for w in waypoints):
            waypoints.append(p)

    # Greedily add farthest-point samples across clear_walk so EVERY corridor of the official minimap has waypoints
    while len(waypoints) < 44 and len(waypoints) < len(clear_walk):
        best_p = max(
            clear_walk,
            key=lambda p: min(math.hypot(p['x'] - w['x'], p['z'] - w['z']) for w in waypoints),
        )
        if min(math.hypot(best_p['x'] - w['x'], best_p['z'] - w['z']) for w in waypoints) < 4.5:
            break
        waypoints.append(best_p)

    def has_clear_corridor(pa, pb):
        dist_ab = math.hypot(pb['x'] - pa['x'], pb['z'] - pa['z'])
        steps = max(2, int(dist_ab / 0.85))
        for s in range(1, steps):
            frac = s / steps
            sx_b = pa['bx'] + (pb['bx'] - pa['bx']) * frac
            sy_b = pa['by'] + (pb['by'] - pa['by']) * frac
            sz_b = pa['bz'] + (pb['bz'] - pa['bz']) * frac
            if not is_in_official_blender_xy(sx_b, sy_b, margin_cells=1):
                return False
            gx = int(round(sx_b))
            gz = int(round(-sy_b))
            if is_wall_blocked(gx, gz, sz_b):
                return False
        return True

    wp_defs = []
    for i, p in enumerate(waypoints):
        dists = sorted(
            [(math.hypot(p['x'] - q['x'], p['z'] - q['z']), j) for j, q in enumerate(waypoints) if j != i]
        )
        clear_neighbors = [
            f'wp_{j}'
            for d, j in dists
            if d < 26.0 and has_clear_corridor(p, waypoints[j])
        ][:6]
        if not clear_neighbors:
            clear_neighbors = [f'wp_{j}' for d, j in dists[:2] if d < 24.0]
        if not clear_neighbors and dists:
            clear_neighbors = [f'wp_{dists[0][1]}']
        wp_defs.append({
            'id': f'wp_{i}',
            'x': round(p['x'], 2),
            'y': round(p['y'] + 0.1, 2),
            'z': round(p['z'], 2),
            'neighbors': clear_neighbors,
        })

    # 12 well-spaced Deathmatch spawns across the map
    dm_chosen = [atk_center, def_center]
    for p in waypoints:
        if len(dm_chosen) >= 12:
            break
        if all(math.hypot(p['x'] - q['x'], p['z'] - q['z']) >= 9.0 for q in dm_chosen):
            dm_chosen.append(p)
    dm_spawns = [
        {'x': round(p['x'], 2), 'y': round(p['y'] + 0.12, 2), 'z': round(p['z'], 2)}
        for p in dm_chosen
    ]

    sites_meta = []
    for sid in ('A', 'B', 'C'):
        if sid in site_centers:
            sc = site_centers[sid]
            sites_meta.append({
                'id': sid,
                'label': f'SITE {sid}',
                'x': round(sc['x'], 2),
                'y': round(sc['y'], 2),
                'z': round(sc['z'], 2),
                'radius': 6.0,
            })

    # Compute exact tight world bounds from official minimap (or walkable set)
    if official is not None:
        obx0, oby0, obx1, oby1 = official['blenderBBox']
        min_wx = obx0 - center_tx
        max_wx = obx1 - center_tx
        min_wz = (-oby1) - center_tz
        max_wz = (-oby0) - center_tz
    else:
        min_wx = min(c['x'] for c in clear_walk)
        max_wx = max(c['x'] for c in clear_walk)
        min_wz = min(c['z'] for c in clear_walk)
        max_wz = max(c['z'] for c in clear_walk)

    min_floor_y_rel = round(min(c['y'] for c in walk_candidates), 2)
    max_floor_y_rel = round(max(c['y'] for c in walk_candidates), 2)

    # 10. Assemble KHR_mesh_quantization glTF 2.0 Binary (.glb)
    bin_chunks = bytearray()

    def append_bytes(b: bytes, align=4):
        while len(bin_chunks) % align != 0:
            bin_chunks.append(0)
        off = len(bin_chunks)
        bin_chunks.extend(b)
        return off, len(b)

    buffer_views = []
    accessors = []
    images = []
    textures = []
    samplers = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    materials = []

    img_ptr_to_tex_idx = {}
    for iptr, jpg_bytes in jpeg_by_img_ptr.items():
        boff, blen = append_bytes(jpg_bytes, 4)
        bv_idx = len(buffer_views)
        buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen})
        img_idx = len(images)
        images.append({'bufferView': bv_idx, 'mimeType': 'image/jpeg'})
        tex_idx = len(textures)
        textures.append({'sampler': 0, 'source': img_idx})
        img_ptr_to_tex_idx[iptr] = tex_idx

    # Default solid opaque material (index 0)
    materials.append({
        'name': 'DefaultArch',
        'pbrMetallicRoughness': {
            'baseColorFactor': [0.28, 0.27, 0.25, 1.0],
            'metallicFactor': 0.06,
            'roughnessFactor': 0.86,
        },
        'alphaMode': 'OPAQUE',
        'doubleSided': True,
    })

    mat_ptr_to_gltf_idx = {0: 0}
    for mptr, mi in mat_to_info.items():
        tex_idx = img_ptr_to_tex_idx.get(mi['img_ptr'])
        pbr = {
            'metallicFactor': 0.08,
            'roughnessFactor': 0.82,
        }
        if tex_idx is not None:
            pbr['baseColorTexture'] = {'index': tex_idx}
            pbr['baseColorFactor'] = [1.0, 1.0, 1.0, 1.0]
        else:
            r, g, b = mi['color']
            pbr['baseColorFactor'] = [round(r, 3), round(g, 3), round(b, 3), 1.0]
        mat_ptr_to_gltf_idx[mptr] = len(materials)
        materials.append({
            'name': mi['name'][:48],
            'pbrMetallicRoughness': pbr,
            'alphaMode': 'OPAQUE',
            'doubleSided': True,
        })

    # Quantized accessor helpers (glTF 2.0 + KHR_mesh_quantization compliant, 4-byte aligned strides)
    def add_quant_pos_accessor(floats, q_center, q_half):
        cx, cy, cz = q_center
        inv_hx, inv_hy, inv_hz = 1.0 / q_half[0], 1.0 / q_half[1], 1.0 / q_half[2]
        nv = len(floats) // 3
        arr = array.array('h')
        mins = [32767, 32767, 32767]
        maxs = [-32767, -32767, -32767]
        for i in range(0, len(floats), 3):
            qx = max(-32767, min(32767, int(round((floats[i] - cx) * inv_hx * 32767.0))))
            qy = max(-32767, min(32767, int(round((floats[i + 1] - cy) * inv_hy * 32767.0))))
            qz = max(-32767, min(32767, int(round((floats[i + 2] - cz) * inv_hz * 32767.0))))
            if qx < mins[0]: mins[0] = qx
            if qx > maxs[0]: maxs[0] = qx
            if qy < mins[1]: mins[1] = qy
            if qy > maxs[1]: maxs[1] = qy
            if qz < mins[2]: mins[2] = qz
            if qz > maxs[2]: maxs[2] = qz
            arr.extend((qx, qy, qz, 0))  # 8-byte stride (4-byte aligned per glTF 2.0 spec)
        boff, blen = append_bytes(arr.tobytes(), 4)
        bv_idx = len(buffer_views)
        buffer_views.append({
            'buffer': 0,
            'byteOffset': boff,
            'byteLength': blen,
            'byteStride': 8,
            'target': 34962,
        })
        idx = len(accessors)
        accessors.append({
            'bufferView': bv_idx,
            'componentType': 5122,  # SHORT
            'normalized': True,
            'count': nv,
            'type': 'VEC3',
            'min': mins,
            'max': maxs,
        })
        return idx

    def add_quant_norm_accessor(floats):
        nv = len(floats) // 3
        arr = array.array('b')
        for i in range(0, len(floats), 3):
            nx = max(-127, min(127, int(round(floats[i] * 127.0))))
            ny = max(-127, min(127, int(round(floats[i + 1] * 127.0))))
            nz = max(-127, min(127, int(round(floats[i + 2] * 127.0))))
            arr.extend((nx, ny, nz, 0))  # 4-byte stride (4-byte aligned per glTF 2.0 spec)
        boff, blen = append_bytes(arr.tobytes(), 4)
        bv_idx = len(buffer_views)
        buffer_views.append({
            'buffer': 0,
            'byteOffset': boff,
            'byteLength': blen,
            'byteStride': 4,
            'target': 34962,
        })
        idx = len(accessors)
        accessors.append({
            'bufferView': bv_idx,
            'componentType': 5120,  # BYTE
            'normalized': True,
            'count': nv,
            'type': 'VEC3',
        })
        return idx

    def add_uv_accessor(floats):
        nv = len(floats) // 2
        if nv == 0:
            arr = array.array('f', floats)
            boff, blen = append_bytes(arr.tobytes(), 4)
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34962})
            idx = len(accessors)
            accessors.append({'bufferView': bv_idx, 'componentType': 5126, 'count': 0, 'type': 'VEC2'})
            return idx
        uv_min = min(floats)
        uv_max = max(floats)
        if 0.0 <= uv_min and uv_max <= 1.0:
            arr = array.array('H', (max(0, min(65535, int(round(v * 65535.0)))) for v in floats))
            boff, blen = append_bytes(arr.tobytes(), 4)
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34962})
            idx = len(accessors)
            accessors.append({
                'bufferView': bv_idx,
                'componentType': 5123,  # UNSIGNED_SHORT
                'normalized': True,
                'count': nv,
                'type': 'VEC2',
            })
            return idx
        elif -1.0 <= uv_min and uv_max <= 1.0:
            arr = array.array('h', (max(-32767, min(32767, int(round(v * 32767.0)))) for v in floats))
            boff, blen = append_bytes(arr.tobytes(), 4)
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34962})
            idx = len(accessors)
            accessors.append({
                'bufferView': bv_idx,
                'componentType': 5122,  # SHORT
                'normalized': True,
                'count': nv,
                'type': 'VEC2',
            })
            return idx
        else:
            arr = array.array('f', floats)
            boff, blen = append_bytes(arr.tobytes(), 4)
            bv_idx = len(buffer_views)
            buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34962})
            idx = len(accessors)
            accessors.append({
                'bufferView': bv_idx,
                'componentType': 5126,  # FLOAT
                'count': nv,
                'type': 'VEC2',
            })
            return idx

    def add_index_accessor(indices):
        max_i = max(indices)
        if max_i < 65536:
            arr = array.array('H', indices)
            comp_type = 5123
        else:
            arr = array.array('I', indices)
            comp_type = 5125
        boff, blen = append_bytes(arr.tobytes(), 4)
        bv_idx = len(buffer_views)
        buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34963})
        idx = len(accessors)
        accessors.append({
            'bufferView': bv_idx,
            'componentType': comp_type,
            'count': len(indices),
            'type': 'SCALAR',
        })
        return idx

    gltf_meshes = []
    mesh_ptr_to_gltf_idx = {}
    mesh_ptr_to_dequant_mat = {}
    used_final_mesh_ptrs = set(o['data'] for _, o, _, _, _ in final_objs)

    total_unique_tris = 0
    for mptr in used_final_mesh_ptrs:
        pm = parsed_meshes[mptr]
        qc = pm['q_center']
        qh = pm['q_half']
        g_prims = []
        for pr in pm['prims']:
            pos_acc = add_quant_pos_accessor(pr['pos'], qc, qh)
            norm_acc = add_quant_norm_accessor(pr['norm'])
            uv_acc = add_uv_accessor(pr['uv'])
            idx_acc = add_index_accessor(pr['idx'])
            total_unique_tris += len(pr['idx']) // 3
            g_prims.append({
                'attributes': {
                    'POSITION': pos_acc,
                    'NORMAL': norm_acc,
                    'TEXCOORD_0': uv_acc,
                },
                'indices': idx_acc,
                'material': mat_ptr_to_gltf_idx.get(pr['mat_ptr'], 0),
            })
        mesh_ptr_to_gltf_idx[mptr] = len(gltf_meshes)
        mesh_ptr_to_dequant_mat[mptr] = [
            qh[0], 0.0,   0.0,   0.0,
            0.0,   qh[1], 0.0,   0.0,
            0.0,   0.0,   qh[2], 0.0,
            qc[0], qc[1], qc[2], 1.0,
        ]
        gltf_meshes.append({'primitives': g_prims})

    # Root node transforms Blender (bx, by, bz) -> Three.js (bx - center_tx, bz - floor_y_ref, -by - center_tz)
    child_indices = []
    nodes = [
        {
            'name': f'DriveMapRoot_{map_id}',
            'translation': [-center_tx, -floor_y_ref, -center_tz],
            'rotation': [-0.7071067811865476, 0.0, 0.0, 0.7071067811865476],
            'children': child_indices,
        }
    ]

    for _, o, wm, _, _ in final_objs:
        nidx = len(nodes)
        child_indices.append(nidx)
        deq = mesh_ptr_to_dequant_mat[o['data']]
        full_m = mat4_mul(wm, deq)
        nodes.append({
            'mesh': mesh_ptr_to_gltf_idx[o['data']],
            'matrix': [round(v, 5) for v in full_m],
        })

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf_json = {
        'asset': {'version': '2.0', 'generator': 'VALORANT-DriveBlend2GLB'},
        'extensionsUsed': ['KHR_mesh_quantization'],
        'extensionsRequired': ['KHR_mesh_quantization'],
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': nodes,
        'meshes': gltf_meshes,
        'materials': materials,
        'textures': textures,
        'samplers': samplers,
        'images': images,
        'accessors': accessors,
        'bufferViews': buffer_views,
        'buffers': [{'byteLength': len(bin_chunks)}],
    }

    json_bytes = json.dumps(gltf_json, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    with open(out_glb, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total_len))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_chunks), 0x004E4942))
        f.write(bin_chunks)

    meta = {
        'mapId': map_id,
        'sourceBlend': os.path.basename(blend_path),
        'glbUrl': f'/models/maps/{os.path.basename(out_glb)}',
        'uniqueMeshes': len(gltf_meshes),
        'placedObjects': len(final_objs),
        'uniqueTriangles': total_unique_tris,
        'embeddedTextures': len(images),
        'bounds': {
            'minX': round(min_wx - 2.0, 2),
            'maxX': round(max_wx + 2.0, 2),
            'minZ': round(min_wz - 2.0, 2),
            'maxZ': round(max_wz + 2.0, 2),
            'floorY': 0.0,
        },
        'attackerSpawns': atk_spawns,
        'defenderSpawns': def_spawns,
        'deathmatchSpawns': dm_spawns,
        'sites': sites_meta,
        'waypoints': wp_defs,
    }
    if official is not None:
        meta['officialPlayableMask'] = {
            'width': official['width'],
            'height': official['height'],
            'xMul': official['xMul'],
            'yMul': official['yMul'],
            'xAdd': official['xAdd'],
            'yAdd': official['yAdd'],
            'centerTx': center_tx,
            'centerTz': center_tz,
            'minFloorY': min_floor_y_rel,
            'maxFloorY': max_floor_y_rel,
            'bitsB64': official['bitsB64'],
        }

    with open(out_meta, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2)

    glb_mb = os.path.getsize(out_glb) / 1048576.0
    print(
        f'[compile] DONE {out_glb} ({glb_mb:.2f} MB) | '
        f'meshes={len(gltf_meshes)} instances={len(final_objs)} textures={len(images)}'
    )
    print(f'[compile] Spawns: Atk={atk_spawns[0]} Def={def_spawns[0]} Sites={[(s["id"], s["x"], s["y"], s["z"]) for s in sites_meta]}')


if __name__ == '__main__':
    if len(sys.argv) < 5:
        print('Usage: compile_drive_map.py <blend_path> <out_glb> <out_meta_json> <map_id>')
        sys.exit(1)
    compile_blend_to_glb(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4])
