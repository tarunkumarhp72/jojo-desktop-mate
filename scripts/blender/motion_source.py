"""
Read a skeleton-only motion GLB (Tripo text-to-motion export) and sample world-space
joint positions/rotations per frame. Pure Python so it runs both inside Blender and
in plain CPython for previews.

Coordinates are glTF's (+Y up). Rotations are (w, x, y, z) tuples.
"""

from __future__ import annotations

import json
import math
import struct
from bisect import bisect_right

_COMPONENTS = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}


def q_mul(a, b):
    aw, ax, ay, az = a
    bw, bx, by, bz = b
    return (
        aw * bw - ax * bx - ay * by - az * bz,
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
    )


def q_rotate(q, v):
    w, x, y, z = q
    p = (0.0, v[0], v[1], v[2])
    r = q_mul(q_mul(q, p), (w, -x, -y, -z))
    return (r[1], r[2], r[3])


def q_slerp(a, b, t):
    dot = sum(a[i] * b[i] for i in range(4))
    if dot < 0.0:
        b = tuple(-c for c in b)
        dot = -dot
    if dot > 0.9995:
        out = tuple(a[i] + (b[i] - a[i]) * t for i in range(4))
    else:
        th = math.acos(dot)
        s = math.sin(th)
        wa = math.sin((1 - t) * th) / s
        wb = math.sin(t * th) / s
        out = tuple(a[i] * wa + b[i] * wb for i in range(4))
    n = math.sqrt(sum(c * c for c in out)) or 1.0
    return tuple(c / n for c in out)


class Motion:
    def __init__(self, path: str):
        with open(path, "rb") as fh:
            data = fh.read()
        magic, _version, _length = struct.unpack_from("<III", data, 0)
        if magic != 0x46546C67:
            raise ValueError(f"{path} is not a GLB file")
        offset = 12
        gltf = None
        binary = b""
        while offset < len(data):
            chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
            chunk = data[offset + 8 : offset + 8 + chunk_len]
            if chunk_type == 0x4E4F534A:
                gltf = json.loads(chunk.decode("utf8"))
            elif chunk_type == 0x004E4942:
                binary = chunk
            offset += 8 + chunk_len
        if gltf is None:
            raise ValueError(f"{path} has no JSON chunk")

        self._gltf = gltf
        self._bin = binary
        nodes = gltf["nodes"]
        self.names = [n.get("name", f"node{i}") for i, n in enumerate(nodes)]
        self.index = {name: i for i, name in enumerate(self.names)}
        self.parent = [-1] * len(nodes)
        for i, n in enumerate(nodes):
            for c in n.get("children", []):
                self.parent[c] = i
        self.rest_t = [tuple(n.get("translation", (0.0, 0.0, 0.0))) for n in nodes]
        r = [n.get("rotation", (0.0, 0.0, 0.0, 1.0)) for n in nodes]
        self.rest_r = [(q[3], q[0], q[1], q[2]) for q in r]

        # Topological order so parents resolve before children.
        self.order = []
        seen = set()

        def visit(i):
            if i in seen:
                return
            if self.parent[i] >= 0:
                visit(self.parent[i])
            seen.add(i)
            self.order.append(i)

        for i in range(len(nodes)):
            visit(i)

        self.tracks = {}  # (node, path) -> (times, values)
        anim = gltf["animations"][0]
        self.name = anim.get("name", "")
        self.duration = 0.0
        for ch in anim["channels"]:
            sampler = anim["samplers"][ch["sampler"]]
            times = self._accessor(sampler["input"])
            values = self._accessor(sampler["output"])
            path = ch["target"]["path"]
            if path == "rotation":
                values = [(v[3], v[0], v[1], v[2]) for v in values]
            self.tracks[(ch["target"]["node"], path)] = ([t[0] for t in times], values)
            self.duration = max(self.duration, times[-1][0])

    def _accessor(self, idx):
        acc = self._gltf["accessors"][idx]
        view = self._gltf["bufferViews"][acc["bufferView"]]
        if acc["componentType"] != 5126:
            raise ValueError("only float accessors are supported")
        n = _COMPONENTS[acc["type"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = view.get("byteStride", 4 * n)
        out = []
        for k in range(acc["count"]):
            out.append(struct.unpack_from("<" + "f" * n, self._bin, start + k * stride))
        return out

    def _sample(self, node, path, t, rest):
        track = self.tracks.get((node, path))
        if not track:
            return rest
        times, values = track
        if t <= times[0]:
            return values[0]
        if t >= times[-1]:
            return values[-1]
        i = bisect_right(times, t) - 1
        u = (t - times[i]) / (times[i + 1] - times[i])
        a, b = values[i], values[i + 1]
        if path == "rotation":
            return q_slerp(a, b, u)
        return tuple(a[k] + (b[k] - a[k]) * u for k in range(3))

    def world(self, t: float):
        """Return {name: (position, rotation)} in glTF world space at time t."""
        pos = [None] * len(self.names)
        rot = [None] * len(self.names)
        for i in self.order:
            lt = self._sample(i, "translation", t, self.rest_t[i])
            lr = self._sample(i, "rotation", t, self.rest_r[i])
            p = self.parent[i]
            if p < 0:
                pos[i] = tuple(lt)
                rot[i] = tuple(lr)
            else:
                off = q_rotate(rot[p], lt)
                pos[i] = (pos[p][0] + off[0], pos[p][1] + off[1], pos[p][2] + off[2])
                rot[i] = q_mul(rot[p], lr)
        return {self.names[i]: (pos[i], rot[i]) for i in range(len(self.names))}
