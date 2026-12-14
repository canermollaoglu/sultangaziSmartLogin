"""Generate assets/avatar-points.bin: a dense 3D point cloud of the presenter.

Inputs (kept OUT of the project so no photo is ever shipped):
  grid.rgba  raw premultiplied RGBA of the background-removed avatar, GX x GY  (from raw.swift)
  landmarks.json  Vision face landmarks, normalized, origin top-left            (from seg.swift)
Output layout (little endian):
  uint32 N, float32 FIG_W, float32 FIG_H,
  int16[N*3] xyz * 4000,
  uint8[N*5] brightness, edge, jaw, hot(orange pin), rand
Usage: python3 make_points.py grid.rgba GX GY landmarks.json out.bin
"""
import sys, json, math, random, struct
src, GX, GY, lmf, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
random.seed(7)
raw = open(src, 'rb').read()
LM = json.load(open(lmf))
N = GX * GY
FIG_H = 7.2; FIG_W = FIG_H * GX / GY
K = GX / 340.0  # thresholds were tuned at GX=340

inside = bytearray(N); lum = [0.0] * N; hot = bytearray(N)
for i in range(N):
    r, g, b, a = raw[i*4:i*4+4]
    if a > 110:
        inside[i] = 1
        r, g, b = min(1, r / a), min(1, g / a), min(1, b / a)
        lum[i] = .2126*r + .7152*g + .0722*b
        hot[i] = 1 if (r > .6 and r - b > .3 and r - g > .15) else 0

INF = 1e9
dist = [INF if inside[i] else 0.0 for i in range(N)]
def at(x, y):
    return 0.0 if (x < 0 or y < 0 or x >= GX or y >= GY) else dist[y*GX + x]
for y in range(GY):
    for x in range(GX):
        i = y*GX + x
        if dist[i]:
            dist[i] = min(dist[i], at(x-1, y)+1, at(x, y-1)+1, at(x-1, y-1)+1.414, at(x+1, y-1)+1.414)
for y in range(GY-1, -1, -1):
    for x in range(GX-1, -1, -1):
        i = y*GX + x
        if dist[i]:
            dist[i] = min(dist[i], at(x+1, y)+1, at(x, y+1)+1, at(x+1, y+1)+1.414, at(x-1, y+1)+1.414)
dmax = max(dist)

def mean(p): return [sum(q[0] for q in p)/len(p), sum(q[1] for q in p)/len(p)]
(fx0, fy0), (fx1, fy1) = LM['faceBox']
fcx = (fx0+fx1)/2; fcy = (fy0+fy1)/2 - (fy1-fy0)*.08
frx = (fx1-fx0)/2*1.02; fry = (fy1-fy0)/2*1.32
crest = LM.get('noseCrest', []); nose = LM.get('nose', [])
tip = max(nose, key=lambda p: p[1]) if nose else [fcx, fcy]
lips = mean(LM['outerLips']); inner = mean(LM['innerLips'])
eyes = [mean(LM[k]) for k in ('leftEye', 'rightEye') if LM.get(k)]
chinY = max(p[1] for p in LM['faceContour'])
ar = GY / GX
def ss(x, a, b):
    t = min(1, max(0, (x-a)/(b-a))); return t*t*(3-2*t)
def g2(u, v, cx, cy, s):
    dx = u-cx; dy = (v-cy)*ar; return math.exp(-(dx*dx+dy*dy)/(s*s))

depth = [0.0]*N; edge = [0.0]*N; jaw = [0.0]*N; faceM = [0.0]*N
for y in range(GY):
    for x in range(GX):
        i = y*GX + x
        if not inside[i]: continue
        u = (x+.5)/GX; v = (y+.5)/GY; d = dist[i]
        z = math.sqrt(d/dmax) * 1.05 * ss(d, 0, 7*K)
        ex = (u-fcx)/frx; ey = (v-fcy)/fry; r2 = ex*ex + ey*ey
        if r2 < 1: z += math.sqrt(1-r2) * .55
        faceM[i] = 1 - ss(r2, .75, 1.05)
        for k, p in enumerate(crest): z += g2(u, v, p[0], p[1], .016) * .05 * (k+1)/len(crest)
        z += g2(u, v, tip[0], tip[1]-.01, .022) * .22
        z += g2(u, v, lips[0], lips[1], .03) * .07
        z += g2(u, v, fcx, fy1+.005, .03) * .06
        for e in eyes: z -= g2(u, v, e[0], e[1], .02) * .07
        depth[i] = z
        edge[i] = 1 - min(1, max(0, (d-1)/(2.2*K)))
        wy = ss(v, inner[1]-.002, inner[1]+.008) * (1 - ss(v, chinY-.005, chinY+.03))
        wx = 1 - ss(abs(u-fcx), frx*.45, frx*.95)
        jaw[i] = wy*wx
for _ in range(4):
    tmp = depth[:]
    for y in range(1, GY-1):
        for x in range(1, GX-1):
            i = y*GX + x
            if not inside[i]: continue
            s = 0.0; n = 0
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    j = i + dy*GX + dx
                    if inside[j]: s += tmp[j]; n += 1
            depth[i] = s/n

def L(x, y): return lum[min(GY-1, max(0, y))*GX + min(GX-1, max(0, x))]
pts = []
for y in range(GY):
    for x in range(GX):
        i = y*GX + x
        if not inside[i]: continue
        gx = L(x+1, y-1) + 2*L(x+1, y) + L(x+1, y+1) - L(x-1, y-1) - 2*L(x-1, y) - L(x-1, y+1)
        gy = L(x-1, y+1) + 2*L(x, y+1) + L(x+1, y+1) - L(x-1, y-1) - 2*L(x, y-1) - L(x+1, y-1)
        grad = min(1, math.hypot(gx, gy) * 1.6 * K)
        bBody = min(1, .1 + .5*lum[i]**1.3 + 1.1*grad + .5*edge[i])
        bFace = min(1, max(.04, (lum[i]-.32)*1.9))
        f = faceM[i]
        b = bBody + (bFace-bBody)*f
        keep = (.45 + .55*b) + (1 - (.45 + .55*b))*f
        if random.random() > keep: continue
        jx = random.random()-.5; jy = random.random()-.5
        X = ((x+.5+jx)/GX - .5) * FIG_W
        Y = -((y+.5+jy)/GY - .5) * FIG_H
        Z = depth[i] + (random.random()-.5)*.03
        pts.append((X, Y, Z, b, edge[i], jaw[i], hot[i], random.random()))

random.shuffle(pts)  # so any prefix is an even subsample (used on phones)
with open(out, 'wb') as fh:
    fh.write(struct.pack('<Iff', len(pts), FIG_W, FIG_H))
    fh.write(b''.join(struct.pack('<hhh', round(p[0]*4000), round(p[1]*4000), round(p[2]*4000)) for p in pts))
    fh.write(bytes(v for p in pts for v in (round(p[3]*255), round(p[4]*255), round(p[5]*255), p[6]*255, round(p[7]*255))))
print('points', len(pts))
