import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


class Body(nn.Module):
    def __init__(self):
        super().__init__()
        graph = torch.eye(6)
        for i, j in [(0, 2), (0, 3), (2, 4), (3, 4), (4, 1), (1, 5)]:
            graph[i, j] = graph[j, i] = 1
        self.register_buffer("edges", graph / graph.sum(-1, keepdim=True))
        self.first = nn.Linear(16, 16)
        self.second = nn.Linear(32, 16)
        self.temporal = nn.Sequential(nn.Conv1d(32, 32, 3, padding=1), nn.GELU(),
                                      nn.Conv1d(32, 16, 3, padding=1), nn.GELU())
        self.motion = nn.Sequential(nn.Linear(6, 16), nn.GELU(), nn.Linear(16, 16))
        self.output = nn.Sequential(nn.Linear(32, 16), nn.LayerNorm(16))

    def forward(self, x, t, augment=False):
        if augment:
            x = x + torch.randn_like(x) * .008
            sign = torch.randint(0, 2, (len(x), 1, 1, 1)) * 2 - 1
            x[..., 1::2] *= sign
            t = t + torch.randn_like(t) * .025
        for layer in (self.first, self.second):
            x = F.gelu(layer(torch.cat([x, self.edges @ x], -1)))
        x = torch.cat([x.mean(2), x.amax(2)], -1).transpose(1, 2)
        blocks = self.temporal(x).reshape(len(x), 16, 2, 5).mean(-1).transpose(1, 2)
        return self.output(torch.cat([blocks, self.motion(t)], -1))


class Dyad(nn.Module):
    def __init__(self):
        super().__init__()
        self.input = nn.Linear(12+16*2, 24)
        self.tcn = nn.Sequential(nn.Conv1d(24, 24, 5, padding=2), nn.GELU(),
                                 nn.Conv1d(24, 24, 5, padding=4, dilation=2), nn.GELU())
        self.output = nn.Sequential(nn.Linear(48, 16), nn.LayerNorm(16))

    def forward(self, rel, token, augment=False):
        if augment:
            rel = rel + torch.randn_like(rel)*.04
            rel = rel * (torch.rand(len(rel), 1, 30, 1) > .12)
            token = token + torch.randn_like(token)*.035
        z = torch.cat([token, token.flip(1)], -1).repeat_interleave(5, dim=2)
        z = self.input(torch.cat([rel, z], -1)).reshape(-1, 30, 24).transpose(1, 2)
        z = (z + self.tcn(z)).reshape(len(rel), 2, 24, 6, 5).mean(-1).transpose(-1, -2)
        return self.output(torch.cat([z.mean(1), (z[:, 0]-z[:, 1]).abs()], -1))


def loss(left, right):
    def match(a, b):
        scores = F.normalize(a) @ F.normalize(b).T / .15
        idx = torch.arange(len(a))
        return (F.cross_entropy(scores, idx) + F.cross_entropy(scores.T, idx)) / 2
    return (match(left.flatten(1), right.flatten(1)) +
            match(left.flatten(0, 1), right.flatten(0, 1))) / 2


def fit(kind, inputs, split, seed, save):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    net = Body() if kind == "individual" else Dyad()
    opt = torch.optim.AdamW(net.parameters(), lr=.002)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, 10, eta_min=.0002)
    train = np.concatenate([rng.choice(np.where(split == e)[0], 600, replace=False) for e in np.unique(split[split < 5])])
    val = rng.choice(np.where((split == 5) | (split == 6))[0], 768, replace=False)
    data = [torch.as_tensor(x, dtype=torch.float32) for x in inputs]
    history = []
    best = np.inf
    for _ in range(10):
        net.train()
        for idx in np.array_split(rng.permutation(train), 24):
            batch = [x[idx] for x in data]
            opt.zero_grad()
            err = loss(net(*batch, True), net(*batch, True))
            err.backward()
            opt.step()
        scheduler.step()
        net.eval()
        with torch.no_grad(), torch.random.fork_rng():
            torch.manual_seed(892)
            scores = []
            for idx in np.array_split(val, 6):
                batch = [x[idx] for x in data]
                scores.append(loss(net(*batch, True), net(*batch, True)).item())
            history.append(float(np.mean(scores)))
            if history[-1] < best:
                best = history[-1]
                weights = {k: v.clone() for k, v in net.state_dict().items()}
    net.load_state_dict(weights)
    torch.save(weights, save)
    with torch.no_grad():
        embedded = torch.cat([net(*(x[i:i+256] for x in data)) for i in range(0, len(split), 256)])
    return embedded.numpy(), history
