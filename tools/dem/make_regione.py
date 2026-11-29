#!/usr/bin/env python3
"""Knight Dawn — rilievo vero di una regione per la modalità reale (Carta e griglia fine).

Legge Copernicus GLO-30 da AWS (rilievo DEM e maschera delle acque WBM), lo riproietta su un piano locale
in metri (Mercatore trasverso centrato sulla regione: deformazione < 0,01 % entro 41 km dal centro) e scrive
in assets/terrain/<nome>/:
  regione.json      metadati: area, proiezione, dimensioni, fonte, attribuzione, formati
  carta.bin         Carta a celle di 1 km: Int16 LE, decimetri, righe da nord, valore al centro della cella
                    (media della cella); mare negativo (fondale stilizzato, sotto)
  mare.bin          Uint8 per cella della Carta: 1 = mare (più di metà della cella è mare aperto nella WBM)
  griglia.bin.gz    griglia fine a 62,5 m: punti da 0 a larghezza e altezza (+1 per lato), Int16 LE in decimetri,
                    ogni riga in differenze dal punto precedente (il primo dallo zero), poi gzip
  tessere/c_r.bin.gz  dettaglio delle Scene a 31,25 m in tessere da 8 km (257×257 punti, il bordo in comune con le
                    vicine; più corte sul bordo est e sud), stesso formato della griglia; le tessere di solo mare
                    non si scrivono (resta la griglia)

Il fondale non c'è nel DEM (il mare vale ~0): si stilizza come nel mondo generato, 40 m già al primo punto di
mare (con meno l'interpolazione liscia delle Scene sposta la costa verso il largo) e poi 3 m per km dalla costa.
Le quote di terra sotto lo zero si portano a 0,5 m (resta terra).

Uso (da tools/dem):  python make_regione.py
Dipendenze: numpy, rasterio, scipy (pip install numpy rasterio scipy)
"""

import argparse
import base64
import gzip
import json
import math
from pathlib import Path

import numpy as np
import rasterio
from rasterio.crs import CRS
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / 'assets' / 'terrain'
URL = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{n}_00_{e}_00_DEM/'
DEM = 'Copernicus_DSM_COG_10_{n}_00_{e}_00_DEM.tif'
WBM = 'AUXFILES/Copernicus_DSM_COG_10_{n}_00_{e}_00_WBM.tif'

# Nord Marche e Romagna, solo entroterra più l'angolo di mare a nord-est (deciso con l'utente, 29/11/2026):
# quadrato di 82 km da 11,78 a 12,80 E e da 43,43 a 44,16 N. Comprende Tavullia, il Catria e il versante
# toscano del Mandrioli (per avere le due valli dei valichi).
# Allungata a est fino ad Ancona e al Conero (13,62 E, deciso con l'utente il 29/11/2026): 148×82 km. Bordi in metri sul
# piano locale (x verso est, y verso nord) attorno al centro della proiezione, che resta quello del quadrato di prima:
# così bordo ovest, bordo nord e coordinate del mondo non cambiano.
REGIONE = {'nome': 'nordmarche', 'lat': 43.795, 'lon': 12.29, 'ovest': -41000.0, 'est': 107000.0, 'nord': 41000.0, 'sud': -41000.0}
CELLA = 1000.0
PASSO = 62.5
TESSERA = {'passo': 31.25, 'lato': 8000.0}
# Rialzi del modello di superficie in pianura (m): mediana su ~280 m, pendenza della superficie lisciata (σ 250 m),
# piena sotto la prima soglia e nulla sopra la seconda (~2,3° e ~4,6°).
# Solo dove il terreno lisciato varia poco entro ~1 km (dislivello, m) e al più di `massimo` m (case e alberi).
# Laghi (WBM codice 2) di almeno `area` km²: Montedoglio, Ridracoli, Mercatale e una cava allagata (decisione
# dell'utente: i laghi artificiali si tengono). Più piccoli di una cella della Carta: si disegnano dalla maschera fine.
LAGHI = {'area': 0.25, 'margine': 3}
RIALZI = {'mediana': 280.0, 'liscia': 250.0, 'piano': (0.04, 0.08), 'tetto': 1.5,
          'dintorni': 1000.0, 'dislivello': (30.0, 60.0), 'massimo': 30.0}
FONDALE = {'costa': 40.0, 'perKm': 3.0}
ATTRIBUZIONE = ('© DLR e.V. 2010–2014 e © Airbus Defence and Space GmbH 2014–2018, forniti nell\'ambito di '
                'COPERNICUS dall\'Unione Europea e dall\'ESA; tutti i diritti riservati')


def tessere(lat0, lat1, lon0, lon1):
    for la in range(math.floor(lat0), math.floor(lat1) + 1):
        for lo in range(math.floor(lon0), math.floor(lon1) + 1):
            n = f'N{la:02d}' if la >= 0 else f'S{-la:02d}'
            e = f'E{lo:03d}' if lo >= 0 else f'W{-lo:03d}'
            yield URL.format(n=n, e=e), DEM.format(n=n, e=e), WBM.format(n=n, e=e)


def dimensioni(R):
    return R['est'] - R['ovest'], R['nord'] - R['sud']


def leggi(sorgenti, crs, R, passo, metodo, nodata):
    """Ricampiona sulla griglia di punti (passo) della regione R; il primo punto sta nell'angolo nord-ovest."""
    L, A = dimensioni(R)
    nx, nz = int(round(L / passo)) + 1, int(round(A / passo)) + 1
    out = np.full((nz, nx), np.nan, np.float32)
    t = from_origin(R['ovest'] - passo / 2, R['nord'] + passo / 2, passo, passo)
    for url in sorgenti:
        with rasterio.open(url) as src:
            buf = np.full((nz, nx), np.nan, np.float32)
            reproject(rasterio.band(src, 1), buf, src_nodata=nodata, dst_transform=t, dst_crs=crs,
                      dst_nodata=np.nan, resampling=metodo)
            out = np.where(np.isnan(out), buf, out)
    return out


def celle(sorgenti, crs, R, cella, metodo, nodata):
    """Ricampiona sulle celle (centro della cella) della regione R."""
    L, A = dimensioni(R)
    nx, nz = int(round(L / cella)), int(round(A / cella))
    out = np.full((nz, nx), np.nan, np.float32)
    t = from_origin(R['ovest'], R['nord'], cella, cella)
    for url in sorgenti:
        with rasterio.open(url) as src:
            buf = np.full((nz, nx), np.nan, np.float32)
            reproject(rasterio.band(src, 1), buf, src_nodata=nodata, dst_transform=t, dst_crs=crs,
                      dst_nodata=np.nan, resampling=metodo)
            out = np.where(np.isnan(out), buf, out)
    return out


def fondale(h, mare, passo):
    """Quote con il mare a fondale stilizzato: −(costa + perKm × distanza dalla costa in km)."""
    d = ndimage.distance_transform_edt(mare) * passo / 1000.0
    h = np.where(mare, -(FONDALE['costa'] + FONDALE['perKm'] * np.maximum(0.0, d - passo / 1000.0)), np.maximum(h, 0.5))
    return h


def spianaRialzi(h, passo):
    """Modello di superficie: case, filari e boschi alzano la pianura di metri (fino a ~30 m nei paesi). Dove il terreno
    è piano (pendenza della superficie lisciata sotto RIALZI['piano'], con rampa) ciò che supera la mediana dei dintorni
    di più di RIALZI['tetto'] m si abbassa al tetto; in collina e in montagna non si tocca (lì i rialzi sono veri)."""
    lato = int(round(RIALZI['mediana'] / passo)) | 1
    med = ndimage.median_filter(h, size=lato, mode='nearest')
    gy, gx = np.gradient(ndimage.gaussian_filter(h, RIALZI['liscia'] / passo), passo)
    p = np.hypot(gx, gy)
    a, b = RIALZI['piano']
    peso = np.clip((b - p) / (b - a), 0, 1)
    # Rupi e pianori (San Leo, Maiolo): attorno il terreno lisciato cambia di molto entro ~1 km; lì non si tocca.
    k = int(round(RIALZI['dintorni'] / passo)) | 1
    dislivello = ndimage.maximum_filter(med, size=k) - ndimage.minimum_filter(med, size=k)
    a, b = RIALZI['dislivello']
    peso *= np.clip((b - dislivello) / (b - a), 0, 1)
    sopra = np.clip(h - med - RIALZI['tetto'], 0, RIALZI['massimo'])
    return h - peso * sopra


def mareAperto(wbm):
    """Mare: codice 1 della WBM, solo la parte collegata al bordo (niente pozze isolate)."""
    m = wbm == 1
    lab, _ = ndimage.label(m)
    bordo = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    return np.isin(lab, list(bordo))


def differenze(q):
    d = np.diff(q.astype(np.int32), axis=1, prepend=0)
    assert d.min() >= -32768 and d.max() <= 32767
    return d.astype('<i2')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', type=Path, default=OUT)
    a = ap.parse_args()
    R = REGIONE
    crs = CRS.from_proj4(f'+proj=tmerc +lat_0={R["lat"]} +lon_0={R["lon"]} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs')
    km = 111000 * math.cos(math.radians(R['lat']))
    T = list(tessere(R['lat'] + R['sud'] / 111000 - 0.03, R['lat'] + R['nord'] / 111000 + 0.03,
                     R['lon'] + R['ovest'] / km - 0.03, R['lon'] + R['est'] / km + 0.03))
    dem = [u + d for u, d, _ in T]
    wbm = [u + w for u, _, w in T]
    print('tessere:', ', '.join(d.split('/')[-1] for d in dem))

    # Griglia fine: media dei campioni a 30 m attorno a ogni punto (un campione ogni 62,5 m con il cubico
    # prenderebbe a caso un tetto o una cima d'albero del modello di superficie).
    print('griglia fine…')
    h = leggi(dem, crs, R, PASSO, Resampling.average, -32767)
    w = leggi(wbm, crs, R, PASSO, Resampling.nearest, None)
    assert not np.isnan(h).any(), 'buchi nel DEM'
    mareG = mareAperto(np.nan_to_num(w).astype(np.uint8))
    hG = fondale(h, mareG, PASSO)

    print('carta…')
    hc = celle(dem, crs, R, CELLA, Resampling.average, -32767)
    # Mare della Carta: più di metà della cella è mare nella griglia fine (punti dentro la cella).
    rows, cols = hc.shape
    k = int(round(CELLA / PASSO))
    frazione = mareG[:-1, :-1].reshape(rows, k, cols, k).mean(axis=(1, 3))
    mareC = frazione > 0.5
    hC = fondale(hc, mareC, CELLA)

    dove = a.out / R['nome']
    dove.mkdir(parents=True, exist_ok=True)
    np.round(hC * 10).astype('<i2').tofile(dove / 'carta.bin')
    mareC.astype(np.uint8).tofile(dove / 'mare.bin')
    qG = np.round(hG * 10)
    (dove / 'griglia.bin.gz').write_bytes(gzip.compress(differenze(qG).tobytes(), compresslevel=9, mtime=0))
    print('tessere…')
    P, L = TESSERA['passo'], TESSERA['lato']
    hT = leggi(dem, crs, R, P, Resampling.average, -32767)
    wT = leggi(wbm, crs, R, P, Resampling.nearest, None)
    assert not np.isnan(hT).any(), 'buchi nel DEM (tessere)'
    mareT = mareAperto(np.nan_to_num(wT).astype(np.uint8))
    hT0 = hT
    laghi = []
    lab, nl = ndimage.label(np.nan_to_num(wT).astype(np.uint8) == 2)
    for k in range(1, nl + 1):
        m = lab == k
        area = m.sum() * P * P / 1e6
        if area < LAGHI['area']:
            continue
        ys, xs = np.where(m)
        g = LAGHI['margine']
        r0, r1 = max(0, ys.min() - g), min(m.shape[0] - 1, ys.max() + g)
        c0, c1 = max(0, xs.min() - g), min(m.shape[1] - 1, xs.max() + g)
        sub = m[r0:r1 + 1, c0:c1 + 1]
        # Distanza dalla riva in punti (0 fuori, 1 sul primo punto d'acqua), per il fondo e per la riva.
        d = np.clip(np.ceil(ndimage.distance_transform_edt(sub)), 0, 255).astype(np.uint8)
        laghi.append({'x0': c0 * P, 'z0': r0 * P, 'nx': int(sub.shape[1]), 'nz': int(sub.shape[0]),
                      'livello': round(float(np.median(hT0[m])), 1), 'area': round(float(area), 2),
                      'distanza': base64.b64encode(d.tobytes()).decode('ascii')})
    print('laghi:', ', '.join(f"{l['area']} km² a {l['livello']} m" for l in laghi))
    hT = spianaRialzi(hT, P)
    print(f'rialzi spianati: {(hT0 - hT > 0.5).mean() * 100:.1f} % dei punti, al più {(hT0 - hT).max():.1f} m')
    qT = np.round(fondale(hT, mareT, P) * 10)
    k = int(round(L / P))                          # punti per lato di tessera, meno quello in comune
    ntr, ntc = int(math.ceil((qT.shape[0] - 1) / k)), int(math.ceil((qT.shape[1] - 1) / k))
    cartellaT = (a.out / R['nome'] / 'tessere')
    cartellaT.mkdir(parents=True, exist_ok=True)
    for f in cartellaT.glob('*.bin.gz'):
        f.unlink()
    presenti, peso = [], 0
    for r in range(ntr):
        for c in range(ntc):
            blocco = qT[r * k:r * k + k + 1, c * k:c * k + k + 1]
            if mareT[r * k:r * k + k + 1, c * k:c * k + k + 1].all():
                continue
            dati = gzip.compress(differenze(blocco).tobytes(), compresslevel=9, mtime=0)
            (cartellaT / f'{c}_{r}.bin.gz').write_bytes(dati)
            presenti.append([c, r, blocco.shape[1], blocco.shape[0]])
            peso += len(dati)
    print(f'tessere: {len(presenti)} su {ntr * ntc}, {peso / 1024 / 1024:.1f} MB')
    terra = hG[~mareG]
    meta = {
        'nome': R['nome'], 'titolo': 'Nord Marche e Romagna',
        'centro': {'lat': R['lat'], 'lon': R['lon']},
        'bordi': {k: R[k] for k in ('ovest', 'est', 'nord', 'sud')},
        'larghezza': dimensioni(R)[0], 'altezza': dimensioni(R)[1],
        'proiezione': crs.to_proj4(),
        'carta': {'file': 'carta.bin', 'mare': 'mare.bin', 'cols': cols, 'rows': rows, 'cella': CELLA,
                  'formato': 'Int16 LE, decimetri, righe da nord, centro della cella'},
        'griglia': {'file': 'griglia.bin.gz', 'nx': hG.shape[1], 'nz': hG.shape[0], 'passo': PASSO,
                    'formato': 'gzip di Int16 LE in decimetri, ogni riga in differenze dal punto precedente'},
        'tessere': {'cartella': 'tessere/', 'passo': P, 'lato': L, 'punti': k + 1, 'colonne': ntc, 'righe': ntr,
                    'presenti': presenti, 'rialzi': RIALZI,
                    'formato': 'come la griglia; [c, r, nx, nz] per tessera, file c_r.bin.gz, origine (c·lato, r·lato)'},
        'laghi': {'passo': P, 'elenco': laghi,
                  'formato': 'x0, z0 (m), nx × nz punti; distanza: base64 di Uint8, punti dalla riva (0 = terra)'},
        'fondale': FONDALE,
        'quote': {'min': float(terra.min()), 'max': float(terra.max()), 'mare': float(mareG.mean())},
        'fonte': 'Copernicus GLO-30 (DEM e WBM)', 'attribuzione': ATTRIBUZIONE,
    }
    (dove / 'regione.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for f in sorted(dove.iterdir()):
        print(f'{f.name:16s} {f.stat().st_size / 1024:8.1f} KB')
    print(f'terra {terra.min():.1f}–{terra.max():.1f} m · mare {mareG.mean() * 100:.1f} % della griglia, '
          f'{mareC.mean() * 100:.1f} % della Carta')


if __name__ == '__main__':
    main()
