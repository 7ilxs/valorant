#!/usr/bin/env python3
"""
Compiles a Blender 4.x (.blend) VALORANT map from Google Drive directly into a
game-ready textured glTF 2.0 binary (.glb) + tactical gameplay metadata (.meta.json)
with verified walkable spawns, bomb sites, and bot navigation waypoints.
"""
import array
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


def mat4_from_trs(loc, rot_euler, size, rotmode=1, quat=None, rot_axis=None, rot_angle=0.0):
    lx, ly, lz = loc
    sx, sy, sz = size
    # Blender DNA_action_types.h:
    #   ROT_MODE_QUAT = 0
    #   ROT_MODE_XYZ  = 1, XZY = 2, YXZ = 3, YZX = 4, ZXY = 5, ZYX = 6
    #   ROT_MODE_AXISANGLE = -1
    if rotmode == 0 and quat is not None:
        # Blender quat is (w, x, y, z)
        qw, qx, qy, qz = quat
        ql = math.sqrt(qw * qw + qx * qx + qy * qy + qz * qz) or 1.0
        qw, qx, qy, qz = qw / ql, qx / ql, qy / ql, qz / ql
        r00 = 1 - 2 * (qy * qy + qz * qz)
        r01 = 2 * (qx * qy - qz * qw)
        r02 = 2 * (qx * qz + qy * qw)
        r10 = 2 * (qx * qy + qz * qw)
        r11 = 1 - 2 * (qx * qx + qz * qz)
        r12 = 2 * (qy * qz - qx * qw)
        r20 = 2 * (qx * qz - qy * qw)
        r21 = 2 * (qy * qz + qx * qw)
        r22 = 1 - 2 * (qx * qx + qy * qy)
    elif rotmode == -1 and rot_axis is not None:
        ax, ay, az = rot_axis
        al = math.sqrt(ax * ax + ay * ay + az * az) or 1.0
        ax, ay, az = ax / al, ay / al, az / al
        c = math.cos(rot_angle)
        s = math.sin(rot_angle)
        t = 1.0 - c
        r00 = t * ax * ax + c
        r01 = t * ax * ay - s * az
        r02 = t * ax * az + s * ay
        r10 = t * ax * ay + s * az
        r11 = t * ay * ay + c
        r12 = t * ay * az - s * ax
        r20 = t * ax * az - s * ay
        r21 = t * ay * az + s * ax
        r22 = t * az * az + c
    else:
        rx, ry, rz = rot_euler
        cx, sx_r = math.cos(rx), math.sin(rx)
        cy, sy_r = math.cos(ry), math.sin(ry)
        cz, sz_r = math.cos(rz), math.sin(rz)
        Rx = ((1.0, 0.0, 0.0), (0.0, cx, -sx_r), (0.0, sx_r, cx))
        Ry = ((cy, 0.0, sy_r), (0.0, 1.0, 0.0), (-sy_r, 0.0, cy))
        Rz = ((cz, -sz_r, 0.0), (sz_r, cz, 0.0), (0.0, 0.0, 1.0))

        def m3mul(a, b):
            return tuple(
                tuple(a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j] for j in range(3))
                for i in range(3)
            )

        # Blender Euler order 'ABC' means intrinsic A then B then C -> extrinsic R = Rc * Rb * Ra
        orders = {
            1: (Rz, Ry, Rx),  # XYZ
            2: (Ry, Rz, Rx),  # XZY
            3: (Rz, Rx, Ry),  # YXZ
            4: (Rx, Rz, Ry),  # YZX
            5: (Ry, Rx, Rz),  # ZXY
            6: (Rx, Ry, Rz),  # ZYX
        }
        mA, mB, mC = orders.get(rotmode, (Rz, Ry, Rx))
        R = m3mul(m3mul(mA, mB), mC)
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
    col_children_off = dna['Collection']['children'][0]
    col_flag_off = dna['Collection']['flag'][0]
    co_next_off = dna['CollectionObject']['next'][0]
    co_ob_off = dna['CollectionObject']['ob'][0]

    # 1. Map every Object ptr -> Collection name(s)
    obj_collections = {}
    SKIP_COL_PAT = re.compile(
        r'(vista|skybox|sky|clouds|ocean|backdrop|outside|exterior_far|lighting|lights|vfx|fx_|decal|foliage_far|birds|collision_box)',
        re.IGNORECASE,
    )
    for cstr, ptr, sidx, cnt, ds, de in block_list:
        if cstr != 'GR':
            continue
        cname = read_cstr(ds + id_name_off)[2:]  # strip 'GR'
        cur = struct.unpack_from('<Q', data, ds + col_gobject_off)[0]
        guard = 0
        while cur and cur in blocks and guard < 20000:
            guard += 1
            _, _, _, _, cods, _ = blocks[cur]
            ob_ptr = struct.unpack_from('<Q', data, cods + co_ob_off)[0]
            if ob_ptr:
                obj_collections.setdefault(ob_ptr, []).append(cname)
            cur = struct.unpack_from('<Q', data, cods + co_next_off)[0]

    # 2. Index Objects & compute full world transforms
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
        local_m = mat4_from_trs(loc, rot, size_v, rotmode, quat, rot_axis, rot_angle)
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

    # 3. Filter gameplay mesh objects (keep all real walls/architecture; skip only distant sky/vista/VFX/triggers)
    SKIP_OBJ_PAT = re.compile(
        r'(skybox|_sky\b|cloud|vista|lightleak|fog|water_far|fx_|particle|lens|bloom|sun|moon|mountain|distant|outer_ring|barrier_fx|camera|collider|navmesh|trigger|volume|grass_card|leaf_card|tree_card)',
        re.IGNORECASE,
    )

    candidate_objs = []
    for ptr, o in ob_info.items():
        if o['type'] != 1 or not o['data'] or o['data'] not in blocks:
            continue
        # Skip hidden objects (restrictflag bit 1 = viewport hide, bit 4 = render hide)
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
        candidate_objs.append((ptr, o, wm, cols))

    # Find dense gameplay core center via median of object positions
    if not candidate_objs:
        raise RuntimeError('No mesh objects found in .blend')

    xs_all = sorted(wm[12] for _, _, wm, _ in candidate_objs)
    ys_all = sorted(wm[13] for _, _, wm, _ in candidate_objs)
    zs_all = sorted(wm[14] for _, _, wm, _ in candidate_objs)
    med_x = xs_all[len(xs_all) // 2]
    med_y = ys_all[len(ys_all) // 2]
    med_z = zs_all[len(zs_all) // 2]

    # Keep objects within 95m horizontally and 45m vertically of playable core
    kept_objs = []
    for ptr, o, wm, cols in candidate_objs:
        wx, wy, wz = wm[12], wm[13], wm[14]
        if math.hypot(wx - med_x, wy - med_y) > 95.0 or abs(wz - med_z) > 45.0:
            continue
        kept_objs.append((ptr, o, wm, cols))

    print(f'[compile] Candidate mesh objects: {len(candidate_objs)} -> Playable core kept: {len(kept_objs)}')

    # 4. Helper to inspect Mesh CustomData layers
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

    # 5. Parse each unique Mesh datablock referenced by kept_objs
    used_mesh_ptrs = set(o['data'] for _, o, _, _ in kept_objs)
    parsed_meshes = {}  # mesh_ptr -> { 'verts', 'bbox', 'prims': [ {mat_ptr, pos, norm, uv, idx} ] }
    used_mat_ptrs = set()

    for mptr in used_mesh_ptrs:
        _, _, _, _, mds, _ = blocks[mptr]
        totvert = struct.unpack_from('<i', data, mds + me_totvert_off)[0]
        totpoly = struct.unpack_from('<i', data, mds + me_totpoly_off)[0]
        totloop = struct.unpack_from('<i', data, mds + me_totloop_off)[0]
        if totvert <= 2 or totpoly <= 0 or totloop <= 2 or totpoly > 45000:
            continue

        # Positions from vdata 'position' (type 48 = CD_PROP_FLOAT3)
        v_layers = read_customdata_layers(mds, me_vdata_off)
        pos_ptr = 0
        for lt, ln, lp in v_layers:
            if ln == 'position' and lp in blocks:
                pos_ptr = lp
                break
        if not pos_ptr:
            continue

        _, _, _, _, pos_ds, pos_de = blocks[pos_ptr]
        if pos_de - pos_ds < totvert * 12:
            continue
        raw_verts = struct.unpack_from(f'<{totvert * 3}f', data, pos_ds)

        # Compute local bbox & skip ultra-tiny clutter (<0.22m max extent) or massive sky spheres (>140m)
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
        if extent < 0.22 or extent > 150.0:
            continue

        # Corner verts & UV0 from ldata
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

        # Poly offsets
        poff_ptr = struct.unpack_from('<Q', data, mds + me_poly_offs_off)[0]
        if not poff_ptr or poff_ptr not in blocks:
            continue
        _, _, _, _, po_ds, po_de = blocks[poff_ptr]
        if po_de - po_ds < (totpoly + 1) * 4:
            continue
        poly_offs = struct.unpack_from(f'<{totpoly + 1}i', data, po_ds)

        # Material indices per face from pdata 'material_index'
        p_layers = read_customdata_layers(mds, me_pdata_off)
        mat_idx_arr = None
        for lt, ln, lp in p_layers:
            if ln == 'material_index' and lp in blocks:
                _, _, _, _, mi_ds, mi_de = blocks[lp]
                if mi_de - mi_ds >= totpoly * 4:
                    mat_idx_arr = struct.unpack_from(f'<{totpoly}i', data, mi_ds)
                break

        # Mesh material pointer list
        mesh_mat_ptr_arr = struct.unpack_from('<Q', data, mds + me_mat_off)[0]
        mesh_totcol = struct.unpack_from('<h', data, mds + me_totcol_off)[0]
        mat_slots = []
        if mesh_mat_ptr_arr and mesh_mat_ptr_arr in blocks and mesh_totcol > 0:
            _, _, _, _, mm_ds, mm_de = blocks[mesh_mat_ptr_arr]
            n_slots = min(mesh_totcol, (mm_de - mm_ds) // 8)
            mat_slots = list(struct.unpack_from(f'<{n_slots}Q', data, mm_ds))

        # Build per-material-slot triangle lists with flat/smooth-approximated normals & UVs
        # Deduplicate vertices by (vert_idx, q_u, q_v) per material slot for compact GLB!
        buckets = {}  # mat_ptr -> { 'vmap': {}, 'pos': [], 'uv': [], 'norm': [], 'idx': [] }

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

            # Compute face normal for simple validation & vertex normal accumulation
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
                    v = 1.0 - raw_uvs[li * 2 + 1]  # Blender bottom-left -> glTF top-left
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
            # Fan triangulate polygon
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
            # Compute smooth vertex normals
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
            tri_cnt = sum(len(pr['idx']) // 3 for pr in prims)
            byte_est = sum(
                (len(pr['pos']) + len(pr['norm']) + len(pr['uv'])) * 4
                + len(pr['idx']) * (2 if (max(pr['idx']) < 65536) else 4)
                for pr in prims
            )
            parsed_meshes[mptr] = {
                'bbox': (min_x, min_y, min_z, max_x, max_y, max_z),
                'extent': extent,
                'tris': tri_cnt,
                'byte_est': byte_est,
                'prims': prims,
            }

    # Filter kept_objs to only those with parsed meshes & check world scale
    final_objs = []
    for ptr, o, wm, cols in kept_objs:
        if o['data'] not in parsed_meshes:
            continue
        # Check object world scale isn't tiny
        sx = math.sqrt(wm[0] ** 2 + wm[1] ** 2 + wm[2] ** 2)
        sy = math.sqrt(wm[4] ** 2 + wm[5] ** 2 + wm[6] ** 2)
        sz = math.sqrt(wm[8] ** 2 + wm[9] ** 2 + wm[10] ** 2)
        max_s = max(sx, sy, sz)
        if parsed_meshes[o['data']]['extent'] * max_s < 0.25:
            continue
        final_objs.append((ptr, o, wm, cols))

    print(f'[compile] Parsed unique meshes: {len(parsed_meshes)}, final placed instances: {len(final_objs)}')

    # 6. Extract Materials & Primary Diffuse Packed Textures
    mat_to_info = {}  # mat_ptr -> { 'name', 'color': (r,g,b), 'img_ptr': int }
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
                            score = 0
                            if 'albedo_df' in low or 'default' in low or 'dummy' in low:
                                score = 1
                            elif '_df' in low or '_d.' in low or 'diffuse' in low or 'basecolor' in low or 'albedo' in low:
                                score = 10
                                if 'mask' in low or 'blend' in low:
                                    score = 6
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

        # Clamp fallback linear material color to grounded architectural values (avoid blinding 0.8 linear gray!)
        r = max(0.10, min(0.38, (r * 0.42) if math.isfinite(r) else 0.28))
        g = max(0.10, min(0.38, (g * 0.41) if math.isfinite(g) else 0.27))
        b = max(0.10, min(0.38, (b * 0.39) if math.isfinite(b) else 0.25))
        mat_to_info[mptr] = {'name': mname, 'color': (r, g, b), 'img_ptr': best_img}

    # Embed top 180 most-used textures so almost all architectural surfaces have real packed textures
    img_usage = {}
    for _, o, _, _ in final_objs:
        pm = parsed_meshes[o['data']]
        for pr in pm['prims']:
            mi = mat_to_info.get(pr['mat_ptr'])
            if mi and mi['img_ptr']:
                img_usage[mi['img_ptr']] = img_usage.get(mi['img_ptr'], 0) + 1

    top_imgs = [ip for ip, _ in sorted(img_usage.items(), key=lambda kv: -kv[1])[:180]]
    top_img_set = set(top_imgs)
    print(f'[compile] Converting {len(top_imgs)} packed PNG textures to 256px JPEG...')

    jobs = []
    for idx, iptr in enumerate(top_imgs):
        _, _, _, _, ids, _ = blocks[iptr]
        pf_ptr = struct.unpack_from('<Q', data, ids + im_pf_off)[0]
        _, _, _, _, pds, _ = blocks[pf_ptr]
        psz = struct.unpack_from('<i', data, pds + pf_sz_off)[0]
        pd_ptr = struct.unpack_from('<Q', data, pds + pf_data_off)[0]
        if pd_ptr in blocks and psz > 32:
            _, _, _, _, dds, dde = blocks[pd_ptr]
            png_bytes = data[dds : min(dde, dds + psz)]
            jobs.append((idx, png_bytes, 256, 76))

    jpeg_by_img_ptr = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        for idx, jpg in ex.map(convert_png_to_jpeg, jobs):
            if jpg:
                jpeg_by_img_ptr[top_imgs[idx]] = jpg

    print(f'[compile] Converted {len(jpeg_by_img_ptr)} JPEG textures ({sum(len(v) for v in jpeg_by_img_ptr.values())/1048576:.2f} MB)')

    # 7. Analyze walkable floors & zones across final_objs to center map at (0, 0, 0) in Three.js Y-up
    # Blender (bx, by, bz) -> Three.js (bx, bz, -by)
    floor_cells = {}  # (gx, gz) -> list of (y_height, zone_tag)
    zone_pts = {'atk': [], 'def': [], 'siteA': [], 'siteB': [], 'siteC': [], 'mid': []}

    for _, o, wm, cols in final_objs:
        pm = parsed_meshes[o['data']]
        col_joined = ' '.join(cols).lower()
        ztag = ''
        if re.search(r'(^|_)atk($|_|spawn)', col_joined) and 'path' not in col_joined:
            ztag = 'atk'
        elif re.search(r'(^|_)def($|_|spawn)', col_joined) and 'path' not in col_joined:
            ztag = 'def'
        elif re.search(r'(_a$|\b_a\b|site_?a|art_a$)', col_joined) and 'path' not in col_joined:
            ztag = 'siteA'
        elif re.search(r'(_b$|\b_b\b|site_?b|art_b$)', col_joined) and 'path' not in col_joined:
            ztag = 'siteB'
        elif re.search(r'(_c$|\b_c\b|site_?c|art_c$)', col_joined) and 'path' not in col_joined:
            ztag = 'siteC'
        elif 'mid' in col_joined:
            ztag = 'mid'

        # Sample triangles for walkable floor height map
        for pr in pm['prims']:
            pos_a = pr['pos']
            idx_a = pr['idx']
            step = 3 if len(idx_a) < 3000 else 9
            for t in range(0, len(idx_a), step):
                i0, i1, i2 = idx_a[t], idx_a[t + 1], idx_a[t + 2]
                p0 = mat4_transform_pt(wm, pos_a[i0 * 3], pos_a[i0 * 3 + 1], pos_a[i0 * 3 + 2])
                p1 = mat4_transform_pt(wm, pos_a[i1 * 3], pos_a[i1 * 3 + 1], pos_a[i1 * 3 + 2])
                p2 = mat4_transform_pt(wm, pos_a[i2 * 3], pos_a[i2 * 3 + 1], pos_a[i2 * 3 + 2])
                # Blender normal Z
                e1x, e1y, e1z = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
                e2x, e2y, e2z = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
                nx = e1y * e2z - e1z * e2y
                ny = e1z * e2x - e1x * e2z
                nz = e1x * e2y - e1y * e2x
                area2 = math.sqrt(nx * nx + ny * ny + nz * nz)
                if area2 < 0.08:
                    continue
                if abs(nz) / area2 > 0.88:  # flat horizontal surface
                    cx_b = (p0[0] + p1[0] + p2[0]) / 3.0
                    cy_b = (p0[1] + p1[1] + p2[1]) / 3.0
                    cz_b = (p0[2] + p1[2] + p2[2]) / 3.0
                    # Convert to Three.js (x = bx, y = bz, z = -by)
                    tx, ty, tz = cx_b, cz_b, -cy_b
                    gx = int(round(tx / 1.5))
                    gz = int(round(tz / 1.5))
                    floor_cells.setdefault((gx, gz), []).append(ty)
                    if ztag:
                        zone_pts[ztag].append((tx, ty, tz))

    # Determine dominant main ground floor Y using vertical histogram mode (avoids deep ocean/chasm/roof skew!)
    cell_low_ys = []
    cell_coords = []
    for (gx, gz), ys in floor_cells.items():
        ys.sort()
        y_low = ys[0]
        cell_low_ys.append(y_low)
        cell_coords.append((gx * 1.5, y_low, gz * 1.5))

    def dominant_floor_y(ys_list):
        if not ys_list:
            return med_z
        # 1.5m vertical histogram bins; favor dense main ground tier over roofs or deep abyssal floors
        bins = {}
        for yv in ys_list:
            b = int(math.floor(yv / 1.5))
            bins[b] = bins.get(b, 0) + 1
        # Pick the densest 3m window (b and b+1)
        best_bin = max(bins.keys(), key=lambda b: bins.get(b, 0) + bins.get(b + 1, 0))
        cluster = sorted(yv for yv in ys_list if best_bin * 1.5 <= yv <= (best_bin + 2) * 1.5)
        return cluster[len(cluster) // 3] if cluster else sorted(ys_list)[int(len(ys_list) * 0.28)]

    all_zone_ys = [
        p[1]
        for zkey in ('atk', 'def', 'siteA', 'siteB', 'siteC', 'mid')
        for p in zone_pts.get(zkey, [])
    ]
    if len(all_zone_ys) >= 40:
        floor_y_ref = dominant_floor_y(all_zone_ys)
    elif cell_low_ys:
        floor_y_ref = dominant_floor_y(cell_low_ys)
    else:
        floor_y_ref = med_z

    # Filter walkable cells near playable floor height [-4.0m .. +7.0m above floor_y_ref]
    walkable = [
        (x, y, z)
        for (x, y, z) in cell_coords
        if (floor_y_ref - 4.0) <= y <= (floor_y_ref + 7.0)
    ]
    if not walkable:
        walkable = cell_coords or [(med_x, floor_y_ref, -med_y)]

    # Center XZ on median of walkable arena
    wx_s = sorted(p[0] for p in walkable)
    wz_s = sorted(p[2] for p in walkable)
    center_tx = wx_s[len(wx_s) // 2]
    center_tz = wz_s[len(wz_s) // 2]

    # Shift everything so playable arena center is (0, 0) and main floor is Y = 0
    def shift_pt(pt):
        return (pt[0] - center_tx, pt[1] - floor_y_ref, pt[2] - center_tz)

    walkable_shifted = [shift_pt(p) for p in walkable]
    # Keep inner walkable set within 62m of center (large maps like Breeze/Icebox/Lotus span ~100-115m)
    walkable_core = [p for p in walkable_shifted if math.hypot(p[0], p[2]) <= 62.0]
    if len(walkable_core) < 20:
        walkable_core = walkable_shifted

    # Helper to pick verified open walkable point near a target (tx, tz)
    walk_set = set((int(round(x / 1.5)), int(round(z / 1.5))) for (x, _, z) in walkable_core)

    def openness_score(p):
        gx, gz = int(round(p[0] / 1.5)), int(round(p[2] / 1.5))
        s = 0
        for dx in (-2, -1, 0, 1, 2):
            for dz in (-2, -1, 0, 1, 2):
                if (gx + dx, gz + dz) in walk_set:
                    s += 1
        return s

    scored_walk = [(openness_score(p), p) for p in walkable_core]
    open_walk = [p for sc, p in scored_walk if sc >= 7] or walkable_core

    # Keep only cells belonging to major connected floor regions (eliminates stray floating vista islands)
    cell_to_pt = {(int(round(p[0] / 1.5)), int(round(p[2] / 1.5))): p for p in open_walk}
    visited_c = set()
    components = []
    for ckey in cell_to_pt.keys():
        if ckey in visited_c:
            continue
        comp = []
        q = [ckey]
        visited_c.add(ckey)
        while q:
            cx_g, cz_g = q.pop()
            comp.append(cell_to_pt[(cx_g, cz_g)])
            for dx in (-2, -1, 0, 1, 2):
                for dz in (-2, -1, 0, 1, 2):
                    if dx == 0 and dz == 0:
                        continue
                    nb = (cx_g + dx, cz_g + dz)
                    if nb in cell_to_pt and nb not in visited_c:
                        visited_c.add(nb)
                        q.append(nb)
        components.append(comp)
    if components:
        components.sort(key=len, reverse=True)
        largest_len = len(components[0])
        main_open_walk = []
        for comp in components:
            if len(comp) >= max(16, int(largest_len * 0.12)):
                main_open_walk.extend(comp)
        if len(main_open_walk) >= 24:
            open_walk = main_open_walk

    def pick_zone_center(ztag, fallback_filter):
        pts = [shift_pt(p) for p in zone_pts.get(ztag, []) if (floor_y_ref - 4.0) <= p[1] <= (floor_y_ref + 6.5)]
        if pts:
            mx = sum(p[0] for p in pts) / len(pts)
            mz = sum(p[2] for p in pts) / len(pts)
            # Snap to nearest open walkable point
            best = min(open_walk, key=lambda p: (p[0] - mx) ** 2 + (p[2] - mz) ** 2)
            return best
        subset = [p for p in open_walk if fallback_filter(p)] or open_walk
        return subset[len(subset) // 2]

    # Compute tactical spawns, sites, and waypoints
    min_wx = min(p[0] for p in open_walk)
    max_wx = max(p[0] for p in open_walk)
    min_wz = min(p[2] for p in open_walk)
    max_wz = max(p[2] for p in open_walk)

    atk_center = pick_zone_center('atk', lambda p: p[2] > (min_wz + max_wz) * 0.5 + (max_wz - min_wz) * 0.25)
    def_center = pick_zone_center('def', lambda p: p[2] < (min_wz + max_wz) * 0.5 - (max_wz - min_wz) * 0.25)
    # Ensure atk and def are well separated (>= 20m)
    if math.hypot(atk_center[0] - def_center[0], atk_center[2] - def_center[2]) < 18.0:
        atk_center = max(open_walk, key=lambda p: p[2])
        def_center = min(open_walk, key=lambda p: p[2])

    site_a_center = pick_zone_center('siteA', lambda p: p[0] < -4.0)
    site_b_center = pick_zone_center('siteB', lambda p: p[0] > 4.0)
    if math.hypot(site_a_center[0] - site_b_center[0], site_a_center[2] - site_b_center[2]) < 14.0:
        site_a_center = min(open_walk, key=lambda p: p[0])
        site_b_center = max(open_walk, key=lambda p: p[0])

    is_three_site = map_id.lower() in ('haven', 'lotus')
    site_c_center = None
    if is_three_site:
        site_c_center = pick_zone_center(
            'siteC',
            lambda p: min(
                math.hypot(p[0] - site_a_center[0], p[2] - site_a_center[2]),
                math.hypot(p[0] - site_b_center[0], p[2] - site_b_center[2]),
            ) > 12.0,
        )
        if (
            math.hypot(site_c_center[0] - site_a_center[0], site_c_center[2] - site_a_center[2]) < 10.0
            or math.hypot(site_c_center[0] - site_b_center[0], site_c_center[2] - site_b_center[2]) < 10.0
        ):
            site_c_center = max(
                open_walk,
                key=lambda p: min(
                    math.hypot(p[0] - site_a_center[0], p[2] - site_a_center[2]),
                    math.hypot(p[0] - site_b_center[0], p[2] - site_b_center[2]),
                    math.hypot(p[0] - atk_center[0], p[2] - atk_center[2]),
                ),
            )

    def pick_cluster_spawns(center, count=5):
        # Pick `count` open walkable points near `center`, spaced >= 1.6m apart
        by_dist = sorted(open_walk, key=lambda p: math.hypot(p[0] - center[0], p[2] - center[2]))
        chosen = []
        for p in by_dist:
            if all(math.hypot(p[0] - c[0], p[2] - c[2]) >= 1.6 for c in chosen):
                chosen.append(p)
                if len(chosen) >= count:
                    break
        while len(chosen) < count:
            chosen.append(center)
        return [{'x': round(p[0], 2), 'y': round(p[1] + 0.15, 2), 'z': round(p[2], 2)} for p in chosen]

    atk_spawns = pick_cluster_spawns(atk_center, 5)
    def_spawns = pick_cluster_spawns(def_center, 5)

    # Pick 32 evenly distributed walkable waypoints across corridors, mid, sites, and spawns
    waypoints = []
    wp_seeds = [atk_center, def_center, site_a_center, site_b_center]
    if site_c_center is not None:
        wp_seeds.append(site_c_center)
    for p in wp_seeds:
        waypoints.append(p)
    # Greedily pick farthest-point samples from open_walk
    while len(waypoints) < 32 and len(waypoints) < len(open_walk):
        best_p = max(
            open_walk,
            key=lambda p: min(math.hypot(p[0] - w[0], p[2] - w[2]) for w in waypoints),
        )
        if min(math.hypot(best_p[0] - w[0], best_p[2] - w[2]) for w in waypoints) < 3.2:
            break
        waypoints.append(best_p)

    # Build wall-cell occupancy grid (1.5m cells) from vertical wall triangles near playable floor height
    # so waypoint links ONLY cross unobstructed walkable corridors (prevents bots from walking into walls!)
    wall_occ = set()
    for _, o, wm, _ in final_objs:
        pm = parsed_meshes[o['data']]
        for pr in pm['prims']:
            pos_a = pr['pos']
            idx_a = pr['idx']
            step = 3 if len(idx_a) < 3000 else 9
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
                if area2 < 0.08:
                    continue
                if abs(nz) / area2 < 0.45:  # vertical wall surface
                    ty_min = min(p0[2], p1[2], p2[2]) - floor_y_ref
                    ty_max = max(p0[2], p1[2], p2[2]) - floor_y_ref
                    if ty_max < 0.6 or ty_min > 3.2:
                        continue
                    cx_t = ((p0[0] + p1[0] + p2[0]) / 3.0) - center_tx
                    cz_t = (-(p0[1] + p1[1] + p2[1]) / 3.0) - center_tz
                    wall_occ.add((int(round(cx_t / 1.5)), int(round(cz_t / 1.5))))

    def has_clear_corridor(pa, pb):
        dist_ab = math.hypot(pb[0] - pa[0], pb[2] - pa[2])
        steps = max(2, int(dist_ab / 0.9))
        for s in range(1, steps):
            frac = s / steps
            sx_t = pa[0] + (pb[0] - pa[0]) * frac
            sz_t = pa[2] + (pb[2] - pa[2]) * frac
            cell = (int(round(sx_t / 1.5)), int(round(sz_t / 1.5)))
            if cell in wall_occ:
                return False
        return True

    # Build waypoint connectivity graph (prefer clear wall-free corridors within 22m)
    wp_defs = []
    for i, p in enumerate(waypoints):
        dists = sorted(
            [(math.hypot(p[0] - q[0], p[2] - q[2]), j) for j, q in enumerate(waypoints) if j != i]
        )
        clear_neighbors = [
            f'wp_{j}'
            for d, j in dists
            if d < 24.0 and has_clear_corridor(p, waypoints[j])
        ][:5]
        if not clear_neighbors:
            clear_neighbors = [f'wp_{j}' for d, j in dists[:2] if d < 22.0]
        if not clear_neighbors and dists:
            clear_neighbors = [f'wp_{dists[0][1]}']
        wp_defs.append({
            'id': f'wp_{i}',
            'x': round(p[0], 2),
            'y': round(p[1] + 0.1, 2),
            'z': round(p[2], 2),
            'neighbors': clear_neighbors,
        })

    dm_spawns = [
        {'x': round(p[0], 2), 'y': round(p[1] + 0.15, 2), 'z': round(p[2], 2)}
        for p in waypoints[:10]
    ]

    sites_meta = [
        {
            'id': 'A',
            'label': 'SITE A',
            'x': round(site_a_center[0], 2),
            'y': round(site_a_center[1], 2),
            'z': round(site_a_center[2], 2),
            'radius': 6.0,
        },
        {
            'id': 'B',
            'label': 'SITE B',
            'x': round(site_b_center[0], 2),
            'y': round(site_b_center[1], 2),
            'z': round(site_b_center[2], 2),
            'radius': 6.0,
        },
    ]
    if site_c_center is not None:
        sites_meta.append({
            'id': 'C',
            'label': 'SITE C',
            'x': round(site_c_center[0], 2),
            'y': round(site_c_center[1], 2),
            'z': round(site_c_center[2], 2),
            'radius': 6.0,
        })

    # 7b. Cloudflare Pages & Fast-Load Size Guard (target <= 12.8 MiB, hard cap < 25 MiB)
    # Preserves ALL structural floors, walls, ramps, stairs, cover crates, and doors while trimming tiny ultra-high-poly clutter if needed.
    MAX_TARGET_BYTES = int(12.8 * 1024 * 1024)
    STRUCTURAL_KEEP_RE = re.compile(
        r'(floor|wall|ground|ramp|stair|step|crate|box|radianite|pillar|column|door|gate|arch|bridge|platform|deck|roof|ceil|site|terrain|curb|ledge|walkway|tunnel|hall|mid|spawn|tower|heaven|hell|main|hookah|shower|elbow|kitchen|boiler|tube|nest|dish|arcade|tree|rubble|mound|zip|tp|teleporter)',
        re.IGNORECASE,
    )
    CLUTTER_NAME_RE = re.compile(
        r'(foliage|plant|tree_?leaf|leaf|leaves|grass|vine|ivy|bush|flower|pot|wire|cable|rope|chain|debris|trash|paper|bottle|mug|book|chair|stool|lamp|lantern|sign|banner|cloth|curtain|awning|flag|pipe_?small|bolt|screw|vent_?small|graffiti|decal|rope|bird|fish|pigeon)',
        re.IGNORECASE,
    )

    used_final_mesh_ptrs = set(o['data'] for _, o, _, _ in final_objs)
    mesh_bytes = sum(parsed_meshes[mptr]['byte_est'] for mptr in used_final_mesh_ptrs)
    tex_bytes = sum(len(v) for v in jpeg_by_img_ptr.values())
    json_est_bytes = len(final_objs) * 190 + len(used_final_mesh_ptrs) * 420 + 180_000

    # If textures + geometry exceed budget, first compress textures slightly (192px q68, top 120)
    if mesh_bytes + tex_bytes + json_est_bytes > MAX_TARGET_BYTES and len(top_imgs) > 0:
        slim_imgs = top_imgs[:120]
        slim_jobs = []
        for idx, iptr in enumerate(slim_imgs):
            _, _, _, _, ids, _ = blocks[iptr]
            pf_ptr = struct.unpack_from('<Q', data, ids + im_pf_off)[0]
            _, _, _, _, pds, _ = blocks[pf_ptr]
            psz = struct.unpack_from('<i', data, pds + pf_sz_off)[0]
            pd_ptr = struct.unpack_from('<Q', data, pds + pf_data_off)[0]
            if pd_ptr in blocks and psz > 32:
                _, _, _, _, dds, dde = blocks[pd_ptr]
                slim_jobs.append((idx, data[dds : min(dde, dds + psz)], 192, 66))
        new_jpegs = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
            for idx, jpg in ex.map(convert_png_to_jpeg, slim_jobs):
                if jpg:
                    new_jpegs[slim_imgs[idx]] = jpg
        jpeg_by_img_ptr = new_jpegs
        tex_bytes = sum(len(v) for v in jpeg_by_img_ptr.values())
        print(f'[compile] Size guard compressed textures -> {len(jpeg_by_img_ptr)} @ 192px ({tex_bytes/1048576:.2f} MB)')

    # If STILL over budget, prune highest-cost small/decorative clutter unique meshes (never dropping core structure)
    if mesh_bytes + tex_bytes + json_est_bytes > MAX_TARGET_BYTES:
        mesh_names = {}
        mesh_max_world_ext = {}
        mesh_inst_count = {}
        mesh_min_dist = {}
        for _, o, wm, _ in final_objs:
            mp = o['data']
            mesh_inst_count[mp] = mesh_inst_count.get(mp, 0) + 1
            mesh_names.setdefault(mp, o['name'])
            sx = math.sqrt(wm[0] ** 2 + wm[1] ** 2 + wm[2] ** 2)
            sy = math.sqrt(wm[4] ** 2 + wm[5] ** 2 + wm[6] ** 2)
            sz = math.sqrt(wm[8] ** 2 + wm[9] ** 2 + wm[10] ** 2)
            w_ext = parsed_meshes[mp]['extent'] * max(sx, sy, sz)
            if w_ext > mesh_max_world_ext.get(mp, 0.0):
                mesh_max_world_ext[mp] = w_ext
            tx_o = wm[12] - center_tx
            tz_o = -wm[13] - center_tz
            d_o = math.hypot(tx_o, tz_o)
            if d_o < mesh_min_dist.get(mp, 1e9):
                mesh_min_dist[mp] = d_o

        prune_candidates = []
        for mp in used_final_mesh_ptrs:
            pm = parsed_meshes[mp]
            nm = mesh_names.get(mp, '')
            w_ext = mesh_max_world_ext.get(mp, pm['extent'])
            d_min = mesh_min_dist.get(mp, 0.0)
            is_clutter = bool(CLUTTER_NAME_RE.search(nm))
            is_struct = bool(STRUCTURAL_KEEP_RE.search(nm)) and not is_clutter
            # Priority tier: 0 = far outer vista/ring (>56m from center), 1 = clutter props, 2 = small/medium non-structural props, 3 = very dense non-structural meshes
            if d_min > 58.0 and not is_struct:
                tier = 0
            elif is_clutter:
                tier = 1
            elif not is_struct and w_ext < 2.4:
                tier = 2
            elif not is_struct and pm['byte_est'] > 45_000:
                tier = 3
            elif pm['byte_est'] > 120_000 and w_ext < 5.0:
                tier = 4
            else:
                continue
            # Within same tier, drop highest bytes-per-instance-extent first
            score = pm['byte_est'] / max(0.35, w_ext)
            prune_candidates.append((tier, -score, mp))

        prune_candidates.sort()
        dropped_mesh_ptrs = set()
        for tier, _, mp in prune_candidates:
            if mesh_bytes + tex_bytes + json_est_bytes <= MAX_TARGET_BYTES:
                break
            dropped_mesh_ptrs.add(mp)
            mesh_bytes -= parsed_meshes[mp]['byte_est']

        if dropped_mesh_ptrs:
            final_objs = [item for item in final_objs if item[1]['data'] not in dropped_mesh_ptrs]
            used_final_mesh_ptrs = set(o['data'] for _, o, _, _ in final_objs)
            print(
                f'[compile] Size guard pruned {len(dropped_mesh_ptrs)} heavy decorative meshes -> '
                f'meshes={len(used_final_mesh_ptrs)} instances={len(final_objs)} est={(mesh_bytes+tex_bytes+json_est_bytes)/1048576:.2f} MB'
            )

    # 8. Assemble glTF 2.0 Binary (.glb)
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

    # Add images & textures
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

    # Add default material (index 0) in grounded linear space
    materials.append({
        'name': 'DefaultArch',
        'pbrMetallicRoughness': {
            'baseColorFactor': [0.28, 0.27, 0.25, 1.0],
            'metallicFactor': 0.06,
            'roughnessFactor': 0.86,
        },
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
            'doubleSided': True,
        })

    # Add unique Meshes
    gltf_meshes = []
    mesh_ptr_to_gltf_idx = {}
    used_final_mesh_ptrs = set(o['data'] for _, o, _, _ in final_objs)

    def add_float_accessor(floats, comp_type_str, calc_minmax=False):
        arr = array.array('f', floats)
        boff, blen = append_bytes(arr.tobytes(), 4)
        bv_idx = len(buffer_views)
        buffer_views.append({'buffer': 0, 'byteOffset': boff, 'byteLength': blen, 'target': 34962})
        stride = 3 if comp_type_str == 'VEC3' else 2
        count = len(floats) // stride
        acc = {
            'bufferView': bv_idx,
            'componentType': 5126,
            'count': count,
            'type': comp_type_str,
        }
        if calc_minmax and count > 0:
            mins = [1e30] * stride
            maxs = [-1e30] * stride
            for i in range(0, len(floats), stride):
                for k in range(stride):
                    v = floats[i + k]
                    if v < mins[k]: mins[k] = v
                    if v > maxs[k]: maxs[k] = v
            acc['min'] = mins
            acc['max'] = maxs
        idx = len(accessors)
        accessors.append(acc)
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

    total_unique_tris = 0
    for mptr in used_final_mesh_ptrs:
        pm = parsed_meshes[mptr]
        g_prims = []
        for pr in pm['prims']:
            pos_acc = add_float_accessor(pr['pos'], 'VEC3', calc_minmax=True)
            norm_acc = add_float_accessor(pr['norm'], 'VEC3', calc_minmax=False)
            uv_acc = add_float_accessor(pr['uv'], 'VEC2', calc_minmax=False)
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
        gltf_meshes.append({'primitives': g_prims})

    # Root node transforms Blender (bx, by, bz) -> Three.js (bx - center_tx, bz - floor_y_ref, -by - center_tz)
    # Rotation -90 deg around X maps (x, y, z) -> (x, z, -y); then translation adds (-center_tx, -floor_y_ref, -center_tz)!
    child_indices = []
    nodes = [
        {
            'name': f'DriveMapRoot_{map_id}',
            'translation': [-center_tx, -floor_y_ref, -center_tz],
            'rotation': [-0.7071067811865476, 0.0, 0.0, 0.7071067811865476],
            'children': child_indices,
        }
    ]

    for _, o, wm, _ in final_objs:
        nidx = len(nodes)
        child_indices.append(nidx)
        nodes.append({
            'name': o['name'][:64],
            'mesh': mesh_ptr_to_gltf_idx[o['data']],
            'matrix': [round(v, 5) for v in wm],
        })

    # Pad binary buffer to 4 bytes
    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf_json = {
        'asset': {'version': '2.0', 'generator': 'VALORANT-DriveBlend2GLB'},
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
            'minX': round(min_wx - 4.0, 2),
            'maxX': round(max_wx + 4.0, 2),
            'minZ': round(min_wz - 4.0, 2),
            'maxZ': round(max_wz + 4.0, 2),
            'floorY': 0.0,
        },
        'attackerSpawns': atk_spawns,
        'defenderSpawns': def_spawns,
        'deathmatchSpawns': dm_spawns,
        'sites': sites_meta,
        'waypoints': wp_defs,
    }
    with open(out_meta, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2)

    glb_mb = os.path.getsize(out_glb) / 1048576.0
    print(f'[compile] DONE {out_glb} ({glb_mb:.2f} MB) | meshes={len(gltf_meshes)} instances={len(final_objs)} textures={len(images)}')
    print(f'[compile] Spawns: Atk={atk_spawns[0]} Def={def_spawns[0]} SiteA={sites_meta[0]} SiteB={sites_meta[1]}')


if __name__ == '__main__':
    if len(sys.argv) < 5:
        print('Usage: compile_drive_map.py <blend_path> <out_glb> <out_meta_json> <map_id>')
        sys.exit(1)
    compile_blend_to_glb(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4])
