# Schneidet die gemalten Bögen (4 x 3 Motive auf Weiß, 1024 x 768) frei und legt sie als bilder/symbole-NN.webp ab.
# Aufruf: python3 bilder/symbole.py AUSGABE bogen02.jpg bogen03.jpg ...   (Nummer kommt aus dem Dateinamen)
import sys, re, cv2, numpy as np
Z = 192  # Kantenlänge eines Symbols
def frei(im):
    """Deckkraft und Farbe ohne weißen Rand"""
    f = im.astype(np.float32); dunkel = 255 - im.min(2).astype(np.int32)
    n, lab, st, _ = cv2.connectedComponentsWithStats((dunkel <= 14).astype(np.uint8), connectivity=4)
    rand = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    weg = np.zeros(n, bool); weg[list(rand)] = True
    for i in range(1, n):  # Löcher: Räder, Ring, Schläger. Nur reines Weiß, helle Farbe bleibt
        if not weg[i] and st[i, 4] >= 10 and np.median(dunkel[lab == i]) <= 5: weg[i] = True
    grund = weg[lab]; voll = (~grund).astype(np.uint8)
    tief = cv2.erode(voll, np.ones((3, 3), np.uint8), iterations=2)
    kern = np.where(tief > 0, 0, 1).astype(np.uint8)
    _, nah = cv2.distanceTransformWithLabels(kern, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(kern == 0); tab = np.zeros((nah.max() + 1, 2), int); tab[nah[ys, xs]] = np.c_[ys, xs]
    F = f[tab[nah][..., 0], tab[nah][..., 1]]
    saum = (cv2.dilate(voll, np.ones((3, 3), np.uint8)) > 0) & (tief == 0)
    nahe = cv2.distanceTransform(kern, cv2.DIST_L2, 5) <= 4  # dünne Striche behalten ihre eigene Farbe
    a = voll.astype(np.float32); W = 255 - F
    m = np.clip(((255 - f) * W).sum(2) / np.maximum((W * W).sum(2), 1), 0, 1)
    s = saum & nahe; a[s] = m[s]; c = f.copy(); c[s] = F[s]
    d = saum & ~nahe; a[d] = np.clip((dunkel[d] - 14) / 80., 0, 1); c[d] = np.clip(255 - (255 - f[d]) / np.maximum(a[d], .2)[:, None], 0, 255)
    return c, a
def bogen(pfad, ziel):
    im = cv2.imread(pfad); assert im.shape == (768, 1024, 3), (pfad, im.shape)
    c, a = frei(im); dunkel = 255 - im.min(2).astype(np.int32)
    n, lab, st, mi = cv2.connectedComponentsWithStats((a > .15).astype(np.uint8), connectivity=8)
    zelle = np.full(n, -1)
    for i in range(1, n):  # nach Flächen trennen, nicht stur nach Raster
        if st[i, 4] < 25 or dunkel[lab == i].max() < 25: continue
        zelle[i] = int(mi[i][1] // 256) * 4 + int(mi[i][0] // 256)
        if st[i, 2] > 290 or st[i, 3] > 290: print("Achtung, berührt Nachbarn:", pfad, st[i])
    wo = zelle[lab]; aus = np.zeros((3 * Z, 4 * Z, 4), np.uint8)
    for k in range(12):
        t = cv2.dilate((wo == k).astype(np.uint8), np.ones((3, 3), np.uint8)) * a
        ys, xs = np.nonzero(t > .1); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        A = t[y0:y1, x0:x1]; P = c[y0:y1, x0:x1] * A[..., None]; q = (Z - 8) / max(A.shape); g = (max(1, round(A.shape[1] * q)), max(1, round(A.shape[0] * q)))
        fl = cv2.INTER_AREA if q < 1 else cv2.INTER_CUBIC
        A = np.clip(cv2.resize(A, g, interpolation=fl), 0, 1); P = cv2.resize(P, g, interpolation=fl) / np.maximum(A, 1e-3)[..., None]
        y, x = (k // 4) * Z + (Z - g[1]) // 2, (k % 4) * Z + (Z - g[0]) // 2
        aus[y:y + g[1], x:x + g[0]] = np.dstack([np.clip(P, 0, 255), A * 255]).round().astype(np.uint8)
    from PIL import Image
    Image.fromarray(cv2.cvtColor(aus, cv2.COLOR_BGRA2RGBA)).save(ziel, quality=80, method=6, alpha_quality=90)
if __name__ == "__main__":
    for p in sys.argv[2:]: bogen(p, f"{sys.argv[1]}/symbole-{re.findall(r'(\d+)\.\w+$', p)[0]}.webp")
