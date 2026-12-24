"""片持ち梁の曲げの有限要素解析(3 次元ソリッド)。結果を js/fem-data.js に書き出し、スライド 08c で表示する。

  要素   : 8 節点六面体 + 非適合モード(Wilson–Taylor)。曲げで硬くなりすぎる「せん断ロッキング」を防ぐ
  境界条件: 根元(x=0)の面を完全固定、先端(x=L)の面に下向きの集中荷重 P を面積に比例して配る
  解法   : scipy.sparse で全体剛性を組み、spsolve で解く
  応力   : 要素の各節点で求めて節点ごとに平均し、ミーゼス応力を出す
  単位   : mm, N, MPa

実行例(template.html のあるフォルダで):
  python FEM/beam.py                         既定の条件で解いて js/fem-data.js を書く
  python FEM/beam.py --p 20000 --nx 40       条件を変える(python FEM/beam.py -h で一覧)
  python FEM/beam.py --no-export             結果を表示するだけ(ファイルを書かない)
必要: numpy, scipy
"""
import argparse, json, pathlib, time
from dataclasses import dataclass, asdict

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "js" / "fem-data.js"

# 要素の 8 節点(自然座標 ξ, η, ζ = ±1)。並びは JS 側(js/view-fem.js)と同じ
CORNERS = np.array([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
                    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], float)


@dataclass
class Config:
    L: float = 1000.0     # 長さ [mm]
    B: float = 50.0       # 幅 [mm]
    HB: float = 100.0     # 高さ [mm]
    E: float = 206000.0   # ヤング率 [MPa]
    NU: float = 0.3       # ポアソン比
    P: float = 10000.0    # 先端荷重 [N](下向き)
    NX: int = 30          # 分割数(長さ方向)
    NY: int = 3           # 分割数(幅方向)
    NZ: int = 6           # 分割数(高さ方向)


# ---------- 材料 ----------
def elasticity(E, nu):
    """等方弾性の D 行列(6×6)。並び: εx, εy, εz, γxy, γyz, γzx"""
    lam = E * nu / ((1 + nu) * (1 - 2 * nu))
    mu = E / (2 * (1 + nu))
    D = np.zeros((6, 6))
    D[:3, :3] = lam
    D[np.arange(3), np.arange(3)] += 2 * mu
    D[np.arange(3, 6), np.arange(3, 6)] = mu
    return D


# ---------- 要素 ----------
def _fill(Bm, col, g):
    """勾配 g = (∂/∂x, ∂/∂y, ∂/∂z) を、変位 3 成分ぶんの列として B に書く"""
    gx, gy, gz = g
    Bm[0, col] = gx; Bm[1, col + 1] = gy; Bm[2, col + 2] = gz
    Bm[3, col] = gy; Bm[3, col + 1] = gx
    Bm[4, col + 1] = gz; Bm[4, col + 2] = gy
    Bm[5, col] = gz; Bm[5, col + 2] = gx


def bmatrix(xi, half):
    """自然座標 xi での B 行列。Bc: 節点変位 24 個ぶん、Bi: 非適合モード 9 個ぶん
    half = 要素の半分の寸法 (a, b, c)。要素は直方体なのでヤコビアンは対角で一定"""
    a, b, c = half
    Bc, Bi = np.zeros((6, 24)), np.zeros((6, 9))
    for i, n in enumerate(CORNERS):
        f = 1 + n * xi
        _fill(Bc, 3 * i, (n[0] * f[1] * f[2] / (8 * a), f[0] * n[1] * f[2] / (8 * b), f[0] * f[1] * n[2] / (8 * c)))
    for m in range(3):   # 非適合モード 1-ξ², 1-η², 1-ζ² の微分
        g = np.zeros(3); g[m] = -2 * xi[m] / half[m]
        _fill(Bi, 3 * m, g)
    return Bc, Bi


def element_stiffness(half, D):
    """要素剛性 Ke(24×24)と、非適合モードを節点変位から求める行列 R(α = -R u_e)"""
    detJ = np.prod(half)
    Kcc, Kci, Kii = np.zeros((24, 24)), np.zeros((24, 9)), np.zeros((9, 9))
    for xi in CORNERS / np.sqrt(3):   # 2×2×2 ガウス積分(重み 1)
        Bc, Bi = bmatrix(xi, half)
        Kcc += Bc.T @ D @ Bc * detJ
        Kci += Bc.T @ D @ Bi * detJ
        Kii += Bi.T @ D @ Bi * detJ
    R = np.linalg.solve(Kii, Kci.T)          # 静的縮約で内部自由度を消す
    return Kcc - Kci @ R, R


# ---------- メッシュ ----------
def mesh(cfg):
    """節点座標 (nn,3) と、要素ごとの節点番号 (ne,8)。節点番号は (i*(NY+1)+j)*(NZ+1)+k"""
    nx, ny, nz = cfg.NX, cfg.NY, cfg.NZ
    i, j, k = np.meshgrid(np.arange(nx + 1), np.arange(ny + 1), np.arange(nz + 1), indexing="ij")
    xyz = np.stack([i * cfg.L / nx, j * cfg.B / ny - cfg.B / 2, k * cfg.HB / nz - cfg.HB / 2], -1).reshape(-1, 3)
    nid = lambda i, j, k: (i * (ny + 1) + j) * (nz + 1) + k
    ei, ej, ek = [a.ravel() for a in np.meshgrid(np.arange(nx), np.arange(ny), np.arange(nz), indexing="ij")]
    conn = np.stack([nid(ei + (n[0] > 0), ej + (n[1] > 0), ek + (n[2] > 0)) for n in CORNERS], 1)
    return xyz, conn, nid


# ---------- 解析 ----------
def solve(cfg):
    t0 = time.perf_counter()
    D = elasticity(cfg.E, cfg.NU)
    half = np.array([cfg.L / cfg.NX, cfg.B / cfg.NY, cfg.HB / cfg.NZ]) / 2
    Ke, R = element_stiffness(half, D)
    xyz, conn, nid = mesh(cfg)
    nn, nd = len(xyz), 3 * len(xyz)
    edof = (3 * conn[:, :, None] + np.arange(3)).reshape(len(conn), 24)   # 要素ごとの自由度番号 (ne,24)

    # 全体剛性(全要素で Ke が同じなので、まとめて疎行列にする)
    rows = np.repeat(edof, 24, axis=1).ravel()
    cols = np.tile(edof, (1, 24)).ravel()
    K = sp.csr_matrix((np.tile(Ke.ravel(), len(conn)), (rows, cols)), shape=(nd, nd))

    # 荷重: 先端面の節点に、受け持ち面積に比例して配る
    f = np.zeros(nd)
    jj, kk = np.meshgrid(np.arange(cfg.NY + 1), np.arange(cfg.NZ + 1), indexing="ij")
    w = np.where((jj > 0) & (jj < cfg.NY), 1, .5) * np.where((kk > 0) & (kk < cfg.NZ), 1, .5)
    tip_nodes = nid(cfg.NX, jj, kk).ravel()
    f[3 * tip_nodes + 2] = -cfg.P * (w / w.sum()).ravel()

    # 境界条件: x=0 の節点を固定し、残りの自由度だけで解く
    fixed = np.isclose(xyz[:, 0], 0)
    free = ~np.repeat(fixed, 3)
    u = np.zeros(nd)
    u[free] = spla.spsolve(K[free][:, free].tocsc(), f[free])

    # 応力(要素の各節点で求め、節点ごとに平均)
    ue = u[edof]                                   # (ne,24)
    alpha = -ue @ R.T                              # 非適合モードの振幅 (ne,9)
    vm, sx, cnt = np.zeros(nn), np.zeros(nn), np.zeros(nn)
    for c, n in enumerate(CORNERS):
        Bc, Bi = bmatrix(n, half)
        sig = (ue @ Bc.T + alpha @ Bi.T) @ D       # (ne,6)。D は対称
        s0, s1, s2, s3, s4, s5 = sig.T
        v = np.sqrt(.5 * ((s0 - s1) ** 2 + (s1 - s2) ** 2 + (s2 - s0) ** 2) + 3 * (s3 ** 2 + s4 ** 2 + s5 ** 2))
        np.add.at(vm, conn[:, c], v); np.add.at(sx, conn[:, c], s0); np.add.at(cnt, conn[:, c], 1)
    vm /= cnt; sx /= cnt

    # はり理論(Euler–Bernoulli)との比較
    I = cfg.B * cfg.HB ** 3 / 12
    im = cfg.NX // 2
    return dict(
        u=u, vm=vm, ndof=int(free.sum()),
        tip=float(u[3 * tip_nodes + 2].mean()),
        tipTh=-cfg.P * cfg.L ** 3 / (3 * cfg.E * I),
        sigMid=float(sx[nid(im, np.arange(cfg.NY + 1), cfg.NZ)].mean()),
        sigTh=cfg.P * (cfg.L - im * cfg.L / cfg.NX) * (cfg.HB / 2) / I,
        vmMax=float(vm.max()), seconds=time.perf_counter() - t0,
    )


# ---------- 書き出し ----------
def export(cfg, res, path=OUT):
    """スライド用の js/fem-data.js(window.DATA.beam)を書く。数値は有効数字 6 桁に丸める"""
    r6 = lambda a: [float(f"{x:.6g}") for x in a]
    data = {"cfg": asdict(cfg), "u": r6(res["u"]), "vm": r6(res["vm"]),
            **{k: res[k] for k in ("ndof", "tip", "tipTh", "sigMid", "sigTh", "vmMax")}}
    path.write_text("// FEM/beam.py が生成(手で編集しない)。スライド 08c(js/view-fem.js)が読む\n"
                    "window.DATA = window.DATA || {};\nwindow.DATA.beam = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description="片持ち梁の有限要素解析(結果を js/fem-data.js に書き出す)")
    for k, v in asdict(Config()).items():
        ap.add_argument(f"--{k.lower()}", type=type(v), default=v, dest=k)
    ap.add_argument("--no-export", action="store_true", help="ファイルを書かない")
    a = vars(ap.parse_args())
    no_export = a.pop("no_export")
    cfg = Config(**a)

    res = solve(cfg)
    print(f"要素 {cfg.NX}×{cfg.NY}×{cfg.NZ} = {cfg.NX * cfg.NY * cfg.NZ}  自由度 {res['ndof']}  計算 {res['seconds'] * 1000:.0f} ms")
    print(f"先端たわみ      FEM {abs(res['tip']):8.4f} mm   はり理論 {abs(res['tipTh']):8.4f} mm")
    print(f"σx(中央・上面) FEM {res['sigMid']:8.3f} MPa  はり理論 {res['sigTh']:8.3f} MPa")
    print(f"最大ミーゼス応力    {res['vmMax']:8.2f} MPa")
    if not no_export:
        export(cfg, res)
        print(f"→ {OUT.relative_to(ROOT)} に書き出しました")


if __name__ == "__main__":
    main()
