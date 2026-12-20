import base64
import hashlib
from pathlib import Path
import numpy as np
import pandas as pd

from sources.oft import FPS, FRAMES, PAIRS


def norm(x):
    return np.linalg.norm(x, axis=-1)


def unit(x):
    return x / np.maximum(norm(x)[..., None], 1e-6)


def load_pose(src: Path, name, rec, out=None):
    path = src / rec["csv"]
    df = pd.read_csv(path)
    tracks = [f"rank{i + 1}" for i in range(4)]
    columns = [f"{node}.{axis}" for node in ("Nose", "Body_C", "Ear_L", "Ear_R", "Neck", "Tail") for axis in "xy"]
    index = pd.MultiIndex.from_product([range(FRAMES), tracks])
    pose = df.set_index(["frame_idx", "track"])[columns].reindex(index).to_numpy(dtype="f").reshape(FRAMES, 4, 6, 2)
    if set(df.track.unique()) != set(tracks) or not np.isfinite(pose).all():
        raise ValueError(f"Incomplete rank data for {name}")
    if out is not None:
        packed = np.rint(pose * 10000)
        if np.max(np.abs(packed)) >= 32768:
            raise ValueError(f"Pose out of range for {name}")
        encoded = base64.b64encode(packed.astype("<i2").tobytes()).decode()
        (out / f"{name}.js").write_text(f'Recording.pose("{name}","{encoded}")\n', encoding="ascii")
    records = dict(name=name, frames=FRAMES, offset=rec["video_frame_offset"], bbox=rec["bbox_image_normalized"],
                   available=int(df.frame_idx.max()) + 1, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    return pose[::FPS // 10].reshape(-1, 10, 4, 6, 2).transpose(0, 2, 1, 3, 4), records


def translation(p):
    c = p[:, :, 1]
    blocks = p[:, :, [1, 4, 5]].reshape(len(p), 2, 5, 3, 2)
    path = norm(np.diff(blocks, axis=2)).sum(2)
    jump = blocks[:, :, -1] - blocks[:, :, 0]
    group = norm(jump.mean(2))
    efficiency = group / (.01 + path.mean(2))
    start = norm(c.reshape(len(p), 2, 5, 2).mean(2) - c[:, None, :3].mean(2))
    anchors = np.stack([c[:, i:i+3].mean(1) for i in (0, 2, 5, 7)], 1)
    a, b = np.triu_indices(4, 1)
    extent = norm(anchors[:, a] - anchors[:, b]).max(1)
    values = np.stack([path[..., 0], norm(jump[:, :, 0]), group, start, np.repeat(extent[:, None], 2, axis=1)], -1)
    return np.concatenate([np.log1p(values * 30), efficiency[..., None]], -1), extent


def kinematics(pose):
    size = np.quantile(norm(pose[..., 0, :] - pose[..., 5, :]), .9, axis=(0, 2)).astype("f")
    p = (pose / size[None, :, None, None, None]).reshape(-1, 10, 6, 2)
    c = p[:, :, 1]
    heading = unit(p[:, :, 4] - p[:, :, 5])
    axis = unit(heading.mean(1))
    rot = np.stack([axis, np.stack((-axis[:, 1], axis[:, 0]), -1)], -1)
    xyz = (p - c.mean(1)[:, None, None, :]) @ rot[:, None]
    relative = xyz - xyz[:, :, 1:2]
    graph = np.concatenate([xyz, relative, np.diff(xyz, axis=1, prepend=xyz[:, :1])*5,
                            np.diff(relative, axis=1, prepend=relative[:, :1])*5], -1)
    t, extent = translation(p)
    angles = np.unwrap(np.arctan2(heading[..., 1], heading[..., 0]), axis=1)
    turning = np.abs(np.diff(angles, axis=1)).sum(1) * (180 / np.pi) / .9
    speed = norm(np.diff(c, axis=1)).sum(1) / .9
    stride = norm(c[:, -1] - c[:, 0])
    length = norm(p[:, :, 0] - p[:, :, 5])
    baseline = np.stack([speed, turning, stride, extent, length.mean(1), length.std(1)], -1)
    ind = dict(graph=graph, translation=t, simple=baseline, xy=baseline[:, :2], motion=extent, speed=speed,
               trace=t.reshape(len(p), -1))
    return ind, size


def relations(pose, size, ind):
    a, b = np.array(PAIRS).T
    weight = (size[a] + size[b]) * .5
    center = pose[..., 1, :]
    velocity = np.diff(center, axis=2, prepend=center[:, :, :1]) * 10
    head = unit(pose[..., 0, :] - pose[..., 4, :])
    trunk = unit(pose[..., 4, :] - pose[..., 5, :])
    dot = lambda x, y: (x * y).sum(-1)
    delta = (center[:, b] - center[:, a]) / weight[None, :, None, None]
    d = norm(delta)
    closing = (d[:, :, 0] - d[:, :, -1]) / .9
    axis = unit(delta)
    directed = []
    for i, j, direction in ((a, b, axis), (b, a, -axis)):
        v = velocity[:, i] / size[i][None, :, None, None]
        f = dot(v, direction)
        nose = pose[..., 0, :][:, i]
        peer = pose[..., 0, :][:, j]
        n = norm(nose - peer) / weight[None, :, None]
        neck = norm(nose - pose[..., 4, :][:, j]) / weight[None, :, None]
        gate = np.tanh(norm(v) + norm(velocity[:, j]) / size[j][None, :, None])
        directed.append(np.stack([norm(v), f, np.sqrt(np.maximum(0, dot(v, v)-f*f)),
            dot(head[:, i], direction)*gate, dot(trunk[:, i], direction)*gate,
            dot(head[:, i], head[:, j])*gate, dot(unit(v), unit(velocity[:, j]))*gate,
            d*gate, n*gate, neck*gate, -np.diff(d, axis=2, prepend=d[:, :, :1])*10,
            norm(np.diff(head[:, i], axis=2, prepend=head[:, i, :1]))], -1))
    rel = np.stack(directed, 2).reshape(-1, 2, 10, directed[0].shape[-1])
    speeds = ind["speed"].reshape(-1, 4)
    motion = ind["motion"].reshape(-1, 4)
    high, low = np.maximum(speeds[:, a], speeds[:, b]), np.minimum(speeds[:, a], speeds[:, b])
    simple = np.stack([d.mean(2), closing, d.std(2), high, low, directed[0][..., 5].mean(-1)], -1).reshape(-1, 6)
    half = rel.reshape(-1, 2, 2, 5, rel.shape[-1]).mean(3)
    dynamic = half[..., [0, 1, 2, 10, 11]]
    symmetric = np.concatenate([dynamic.mean(1), np.abs(dynamic[:, 0]-dynamic[:, 1])], -1)
    trace = np.arcsinh(symmetric*3).reshape(len(rel), -1)
    pair = dict(trace=trace, relation=rel, simple=simple, xy=simple[:, :2], motion=np.maximum(motion[:, a], motion[:, b]).ravel(),
                speed=((high+low)/2).ravel())
    spread = norm(center - center.mean(1, keepdims=True)).mean(1) / size.mean()
    avg = speeds.mean(1)
    summary = np.stack([spread.mean(1), avg, speeds.std(1), spread[:, -1]-spread[:, 0],
                        d.mean(2).min(1), d.mean(2).max(1)], -1)
    links = trace.reshape(-1, 6, trace.shape[-1])
    members = ind["trace"].reshape(-1, 4, ind["trace"].shape[-1])
    collective = np.concatenate([links.mean(1), links.std(1), members.mean(1), members.std(1)], -1)
    group = dict(trace=collective, simple=summary, xy=summary[:, :2], motion=motion.max(1), speed=avg)
    return pair, group
