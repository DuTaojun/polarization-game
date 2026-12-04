import math, json

def cr(points, n=18, alpha=0.5):
    pts = [points[0]] + list(points) + [points[-1]]
    out = []
    for i in range(len(pts) - 3):
        p0, p1, p2, p3 = pts[i], pts[i+1], pts[i+2], pts[i+3]
        def tj(a, b, t):
            d = math.dist(a, b)
            return t + (d ** alpha if d > 0 else 1e-4)
        t0 = 0.0
        t1 = tj(p0, p1, t0)
        t2 = tj(p1, p2, t1)
        t3 = tj(p2, p3, t2)
        for k in range(n):
            f = k / n
            t = t1 + (t2 - t1) * f
            def lerp(a, b, ta, tb):
                if tb - ta < 1e-9: return (a[0], a[1])
                u = (t - ta) / (tb - ta)
                return (a[0] + (b[0]-a[0])*u, a[1] + (b[1]-a[1])*u)
            a1 = lerp(p0, p1, t0, t1)
            a2 = lerp(p1, p2, t1, t2)
            a3 = lerp(p2, p3, t2, t3)
            b1 = lerp(a1, a2, t0, t2)
            b2 = lerp(a2, a3, t1, t3)
            out.append(lerp(b1, b2, t1, t2))
    out.append(points[-1])
    return out

def width_at(profile, t):
    for i in range(len(profile) - 1):
        t0, w0 = profile[i]; t1, w1 = profile[i+1]
        if t <= t1 or i == len(profile) - 2:
            u = 0 if t1 == t0 else (t - t0) / (t1 - t0)
            u = max(0.0, min(1.0, u))
            # smoothstep for soft taper
            u = u * u * (3 - 2 * u)
            return w0 + (w1 - w0) * u
    return profile[-1][1]

def ribbon(points, profile, wmax, shear=0.0):
    dense = cr(points, 18)
    n = len(dense)
    left, right = [], []
    for i, p in enumerate(dense):
        t = i / (n - 1)
        x, y = p
        x = x + (50 - y) * shear
        # tangent
        a = dense[max(0, i-1)]; b = dense[min(n-1, i+1)]
        dx, dy = b[0]-a[0], b[1]-a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = -dy/L, dx/L
        w = width_at(profile, t) * wmax / 2
        left.append((x + nx*w, y + ny*w))
        right.append((x - nx*w, y - ny*w))
    def fmt(seq):
        return 'L'.join(f'{v[0]:.1f} {v[1]:.1f}' for v in seq)
    d = f'M{fmt(left)}L{fmt(list(reversed(right)))}Z'
    return d

def center(points, shear=0.0):
    dense = cr(points, 10)
    out = []
    for p in dense:
        out.append((p[0] + (50 - p[1]) * shear, p[1]))
    return 'M' + 'L'.join(f'{v[0]:.1f} {v[1]:.1f}' for v in out)

SHEAR = 0.055
S = {
 'sweep': ([(6,30),(19,25.2),(36,21.4),(54,18.4),(66,16.6),(74.6,16.4),(80.4,19.6),(83,26.4),(83.6,36),(82,49),(75.4,64),(62,73.8),(45,78),(32,78.7),(30.4,78.8)],
           [(0,0.15),(0.1,0.78),(0.26,1.0),(0.46,1.0),(0.64,0.96),(0.82,0.9),(0.93,0.78),(1,0.05)], 10.8),
 'stem': ([(31.2,21),(30.9,36),(30.3,55),(30,68),(29.2,79),(27.6,86.4),(23.4,90.4),(17.6,90.2),(13.4,86.6)],
           [(0,0.5),(0.1,1.0),(0.5,0.94),(0.74,0.8),(0.9,0.6),(1,0.14)], 11.0),
}
rib = {k: ribbon(v[0], v[1], v[2], SHEAR) for k, v in S.items()}
cen = {k: center(v[0], SHEAR) for k, v in S.items()}
for k in rib: print(k, len(rib[k]))
json.dump({'ribbon': rib, 'center': cen}, open('paths.json','w'))
