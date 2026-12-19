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

Con --luoghi scrive invece luoghi.json: castelli, città, comuni e abbazie veri da Wikidata (CC0), nelle coordinate del
mondo, per mettere rocche, città, villaggi e monasteri nei posti veri (deciso con l'utente, 29/11/2026).

Uso (da tools/dem):  python make_regione.py [--regione nordmarche]            (rilievo)
                     python make_regione.py [--regione nordmarche] --luoghi   (luoghi veri)
Regioni: la tabella REGIONI qui sotto; nel gioco la stessa regione va in js/mondo/reale.js (REGIONI) e in js/save.js
(AUTOSAVE_REALE, i suoi slot).
Dipendenze: numpy, rasterio, scipy (pip install numpy rasterio scipy)
"""

import argparse
import base64
import gzip
import json
import math
from collections import deque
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
# Regioni (una voce per regione, deciso con l'utente il 17/12/2026: più regioni reali): bordi, titolo e le scelte sui luoghi
# veri (città aggiunte a mano, rocche sempre in testa, città storiche e moderne). Si sceglie con --regione.
REGIONI = {
    'nordmarche': {
        'nome': 'nordmarche', 'titolo': 'Nord Marche e Romagna',
        'lat': 43.795, 'lon': 12.29, 'ovest': -41000.0, 'est': 107000.0, 'nord': 41000.0, 'sud': -41000.0,
        # Aggiunti a mano: mancano dalle classi interrogate (i castelli di San Marino non sono comuni italiani).
        'aggiunti': [{'tipo': 'citta', 'nome': 'San Marino', 'lat': 43.9356, 'lon': 12.4473, 'peso': 1000}],
        # Sempre in testa fra le rocche (deciso con l'utente: «Gradara e San Marino assolutamente»).
        'primi': ('Gradara', 'San Marino'),
        # Città storiche (oltre ai comuni di almeno CITTA['abitanti'], tolti i centri moderni).
        'citta': {'abitanti': 30000, 'storiche': {'Urbino', 'Sansepolcro', 'Fossombrone', 'Cagli', 'Città di Castello'},
                  'moderne': {'Riccione', 'Bellaria-Igea Marina', 'Falconara Marittima', 'Vallefoglia', 'Chiaravalle',
                              'Castelfidardo', 'Misano Adriatico'}},
    },
    # Dolomiti (deciso con l'utente il 17/12/2026): da Madonna di Campiglio e dal Brenta a Sappada e al Comelico, da Trento,
    # Feltre e Belluno alla Pusteria; 150×91 km. Le cime oltre 3000 m si comprimono sotto 3270 m (`cime`): il formato
    # (decimetri su 16 bit) arriva a 3276,7 m e un taglio netto farebbe le cime piatte. Fra i castelli niente forti
    # dell'Ottocento e della Grande Guerra (`escludi`).
    'dolomiti': {
        'nome': 'dolomiti', 'titolo': 'Dolomiti',
        'lat': 46.44, 'lon': 11.775, 'ovest': -75000.0, 'est': 75000.0, 'nord': 45500.0, 'sud': -45500.0,
        # Partenza nel cuore delle Dolomiti: Castel Colz in Alta Badia, sotto il Sella (Castel Wolkenstein, in Val
        # Gardena, è addossato alla parete: lì la rocca col borgo non ci sta).
        'aggiunti': [], 'primi': ('Colz',),
        'citta': {'abitanti': 30000, 'storiche': set(), 'moderne': set()},
        'cime': {'da': 3000.0, 'tetto': 3270.0},
        'escludi': r'^(forte|batteria|opera|tagliata|sbarramento|punta|caserma|blockhaus|werk|sperre)\b',
        # Laghetti solo dove la conca ha acqua vera nella WBM (almeno questa parte): in montagna il modello di superficie
        # ha conche fra case e alberi dei fondovalle e sugli altipiani carsici (Pale, Sella), senz'acqua (misura: 279 su 301).
        'laghiAcqua': 0.3,
        # Rilievo a 10 m (TINITALY, suolo nudo) dove c'è, cioè in Italia; fuori (Austria) Copernicus. Tessere a 15,625 m
        # (deciso con l'utente il 18/12/2026: più definizione; Copernicus e TINITALY differiscono di oltre 10 m in un punto
        # su quattro, quindi tutta la regione sul rilievo nuovo, Carta e griglia comprese).
        'fonte': 'tinitaly', 'tessera': 15.625,
        # Laghi veri (deciso con l'utente il 19/12/2026): Braies, Misurina, Antorno, Fedaia…; i bacini di fondovalle tolti.
        'laghiVeri': True,
    },
}
CELLA = 1000.0
PASSO = 62.5
TESSERA = {'passo': 31.25, 'lato': 8000.0}
# Rialzi del modello di superficie in pianura (m): mediana su ~280 m, pendenza della superficie lisciata (σ 250 m),
# piena sotto la prima soglia e nulla sopra la seconda (~2,3° e ~4,6°).
# Solo dove il terreno lisciato varia poco entro ~1 km (dislivello, m) e al più di `massimo` m (case e alberi).
# Niente laghi veri (deciso con l'utente, 30/11/2026): i bacini artificiali (Montedoglio, Ridracoli, Mercatale) davano
# acqua sospesa sopra la valle scavata dai fiumi; al loro posto resta la superficie piana del modello, un fondovalle.
# Laghetti nelle conche chiuse del rilievo fine (richiesta dell'utente: «qualche lago anche se non così grande in varie
# conche»): dove l'acqua resterebbe ferma fino al punto in cui la conca trabocca, con `area` km², profonde almeno
# `profondita` m e con al più `monte` km² che vi scolano (avvallamenti, non tratti di fiume sbarrati da ponti o dighe nel
# modello di superficie: lì il fiume scava sotto il lago).
CONCHE = {'area': (0.02, 1.0), 'profondita': 3.0, 'monte': 3.0, 'margine': 2}


def conche(h, passo):
    """Laghetti delle conche chiuse sulla griglia h (riempimento con coda di priorità dal bordo e dal mare)."""
    import heapq
    nz, nx = h.shape
    N, H = nz * nx, h.ravel()
    f = np.full(N, np.inf)
    vis = np.zeros(N, bool)
    ric = np.full(N, -1)
    bordo = np.zeros((nz, nx), bool)
    bordo[0, :] = bordo[-1, :] = bordo[:, 0] = bordo[:, -1] = True
    bordo |= h < 0
    coda = []
    for i in np.flatnonzero(bordo.ravel()):
        heapq.heappush(coda, (H[i], i))
        vis[i] = True
    ordine = []
    vicini = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    while coda:
        v, i = heapq.heappop(coda)
        f[i] = v
        ordine.append(i)
        r, c = divmod(i, nx)
        for dr, dc in vicini:
            rr, cc = r + dr, c + dc
            if 0 <= rr < nz and 0 <= cc < nx:
                j = rr * nx + cc
                if not vis[j]:
                    vis[j] = True
                    ric[j] = i
                    heapq.heappush(coda, (max(H[j], v), j))
    monte = np.ones(N)
    for i in reversed(ordine):
        if ric[i] >= 0:
            monte[ric[i]] += monte[i]
    monte = (monte * passo * passo / 1e6).reshape(nz, nx)
    prof, F = (f - H).reshape(nz, nx), f.reshape(nz, nx)
    lab, n = ndimage.label(prof > 0.3)
    idx = np.arange(1, n + 1)
    area = ndimage.sum(np.ones_like(prof), lab, idx) * passo * passo / 1e6
    dmax = ndimage.maximum(prof, lab, idx)
    amax = ndimage.maximum(monte, lab, idx)
    K = CONCHE
    laghi = []
    for k in np.flatnonzero((area >= K['area'][0]) & (area <= K['area'][1]) & (dmax >= K['profondita']) & (amax <= K['monte'])):
        m = lab == k + 1
        ys, xs = np.where(m)
        g = K['margine']
        r0, r1 = max(0, ys.min() - g), min(nz - 1, ys.max() + g)
        c0, c1 = max(0, xs.min() - g), min(nx - 1, xs.max() + g)
        sub = m[r0:r1 + 1, c0:c1 + 1]
        dist = np.clip(np.ceil(ndimage.distance_transform_edt(sub)), 0, 255).astype(np.uint8)
        laghi.append({'x0': c0 * passo, 'z0': r0 * passo, 'nx': int(sub.shape[1]), 'nz': int(sub.shape[0]),
                      'livello': round(float(F[m].max()), 1), 'area': round(float(area[k]), 3),
                      'distanza': base64.b64encode(dist.tobytes()).decode('ascii')})
    return laghi
# Laghi veri (deciso con l'utente il 19/12/2026): i laghi con nome di Wikidata, la riva dal rilievo a 10 m (TINITALY dà
# l'acqua come superficie piana: punti alla stessa quota, pendenza quasi nulla); dove non è piana del tutto (Misurina,
# Antorno: superficie interpolata) si allarga la tolleranza. I bacini artificiali (`bacini`, per nome) si tolgono: al
# posto dell'acqua una valle scavata dalla quota del lago a quella del fiume sotto la diga, diga compresa. Con
# `sbarramento` (Fedaia) il lago resta e la diga diventa uno sbarramento naturale (scarpata di detriti).
LAGHI_VERI = {
    'raggio': 250.0,          # m attorno al punto di Wikidata in cui cercare l'acqua
    'prove': ((0.3, 0.015), (2.0, 0.05), (3.0, 0.065), (4.0, 0.08)),   # (tolleranza di quota m, pendenza massima) dalla più stretta
    'minimo': 0.002,          # km²: sotto, non è un lago (o il rilievo non lo vede)
    'larga': 0.004,           # km²: sotto, si prova la tolleranza successiva
    'tettoLargo': 0.5,        # km²: con le tolleranze larghe al più così (oltre, l'acqua è «uscita» nei prati)
    'oltreArea': 3.0,         # con le tolleranze larghe al più tante volte l'area di Wikidata, se c'è
    'cresce': 2.2,            # con la tolleranza successiva il lago può crescere al più di tante volte
    'finestra': (1500.0, 9000.0),   # m: metà lato della finestra di ricerca (minima, massima)
    'margine': 2,             # punti attorno alla riva nel riquadro del lago
    # Valle dei bacini tolti: fondo dalla quota del fiume sotto la diga (al punto di uscita) a quella del lago (in fondo),
    # fianchi a `fianco` (pendenza), raccordo a cono attraverso la diga (`cono`, pendenza, fino a `diga` m).
    'fianco': 0.45, 'cono': 0.35, 'diga': 400.0, 'sotto': (150.0, 700.0),
    'scarpata': 0.5,          # sbarramento naturale: pendenza della scarpata di detriti a valle, per `diga` m
}


def _componente(a, g, r, c, tol, gmax):
    v = a[r, c]
    m = (np.abs(a - v) < tol) & (g < gmax)
    lab, _ = ndimage.label(m)
    k = lab[r, c]
    if not k:
        return None
    comp = ndimage.binary_fill_holes(lab == k)
    if comp[0].any() or comp[-1].any() or comp[:, 0].any() or comp[:, -1].any():
        return 'bordo'
    return comp


def cercaLago(h, P, x, z, area=None):
    """Maschera del lago attorno al punto (x, z) del mondo, su h (passo P): (r0, c0, maschera, livello, prova) o None.
    Se l'acqua tocca il bordo della finestra, la finestra raddoppia (fino a `finestra`[1])."""
    K = LAGHI_VERI
    W = K['finestra'][0]
    if area:
        W = min(K['finestra'][1], max(W, 2.5 * math.sqrt(area) * 1000))
    while True:
        r = _cercaLago(h, P, x, z, W, area)
        if r != 'bordo' or W >= K['finestra'][1]:
            return None if r == 'bordo' else r
        W = min(K['finestra'][1], 2 * W)


def _cercaLago(h, P, x, z, W, area=None):
    K = LAGHI_VERI
    nz, nx = h.shape
    rc, cc = int(round(z / P)), int(round(x / P))
    w = int(W / P)
    r0, r1, c0, c1 = max(0, rc - w), min(nz, rc + w + 1), max(0, cc - w), min(nx, cc + w + 1)
    a = h[r0:r1, c0:c1]
    if np.isnan(a).any():
        a = np.where(np.isnan(a), -1e4, a)
    gy, gx = np.gradient(a, P)
    g = np.hypot(gx, gy)
    rr, cr = rc - r0, cc - c0
    s = int(K['raggio'] / P)
    ys, xs = np.mgrid[-s:s + 1, -s:s + 1]
    dentro = (ys ** 2 + xs ** 2 <= s * s)
    trovato = None
    for i, (tol, gmax) in enumerate(K['prove']):
        # Seme: il punto più piano vicino al punto di Wikidata (che può stare sulla riva).
        sub = g[max(0, rr - s):rr + s + 1, max(0, cr - s):cr + s + 1]
        msk = dentro[:sub.shape[0], :sub.shape[1]] if rr - s >= 0 and cr - s >= 0 else np.ones_like(sub, bool)
        cand = np.argwhere((sub < gmax) & msk)
        if not len(cand):
            continue
        # i semi candidati più vicini al punto, al più 12 (componenti diverse)
        d = np.hypot(cand[:, 0] + max(0, rr - s) - rr, cand[:, 1] + max(0, cr - s) - cr)
        migliore = None
        for j in np.argsort(d)[:200:16]:
            sr, sc = cand[j][0] + max(0, rr - s), cand[j][1] + max(0, cr - s)
            comp = _componente(a, g, sr, sc, tol, gmax)
            if isinstance(comp, str):
                if i == 0:
                    return 'bordo'
                continue
            if comp is not None and (migliore is None or comp.sum() > migliore.sum()):
                migliore = comp
        if migliore is None:
            continue
        km2 = migliore.sum() * P * P / 1e6
        if i > 0 and km2 > K['tettoLargo']:
            break
        # Superficie interpolata (non piana): la tolleranza più larga se il lago cresce al più di `cresce` volte.
        if trovato is not None and km2 > K['cresce'] * trovato[0].sum() * P * P / 1e6:
            break
        # Con l'area nota (Wikidata) la tolleranza larga non può farlo molto più grande (prati piani attorno).
        if i > 0 and area and km2 > max(K['oltreArea'] * area, K['minimo'] * 4):
            break
        if trovato is not None or km2 >= K['minimo']:
            trovato = (migliore, i)
        if km2 >= K['larga'] and i == 0:
            break
    if trovato is None:
        return None
    comp, i = trovato
    return r0, c0, comp, float(np.median(a[comp])), i


def lagoInElenco(r0, c0, comp, livello, P, nome):
    """Voce di regione.json (laghi.elenco) con passo proprio, nome e punto più lontano dalle rive."""
    g = LAGHI_VERI['margine']
    ys, xs = np.where(comp)
    a0, a1, b0, b1 = max(0, ys.min() - g), ys.max() + g + 1, max(0, xs.min() - g), xs.max() + g + 1
    sub = np.zeros((a1 - a0, b1 - b0), bool)
    m = comp[a0:a1, b0:b1]
    sub[:m.shape[0], :m.shape[1]] = m
    edt = ndimage.distance_transform_edt(sub)
    dist = np.clip(np.ceil(edt), 0, 255).astype(np.uint8)
    k = np.unravel_index(np.argmax(edt), edt.shape)
    return {'nome': nome, 'x0': (c0 + b0) * P, 'z0': (r0 + a0) * P, 'nx': int(sub.shape[1]), 'nz': int(sub.shape[0]),
            'passo': P, 'livello': round(livello, 1), 'area': round(float(comp.sum() * P * P / 1e6), 3),
            'cx': round((c0 + b0 + k[1]) * P, 1), 'cz': round((r0 + a0 + k[0]) * P, 1),
            'distanza': base64.b64encode(dist.tobytes()).decode('ascii')}


def togliBacino(h, P, r0, c0, comp, livello):
    """Valle al posto del bacino (in place su h): restituisce (riga, colonna) dell'uscita e la quota del fiume sotto."""
    K = LAGHI_VERI
    ys, xs = np.where(comp)
    m = int(K['sotto'][1] / P) + 2
    a0, a1 = max(0, ys.min() + r0 - m), min(h.shape[0], ys.max() + r0 + m + 1)
    b0, b1 = max(0, xs.min() + c0 - m), min(h.shape[1], xs.max() + c0 + m + 1)
    A = h[a0:a1, b0:b1]
    M = np.zeros(A.shape, bool)
    M[ys + r0 - a0, xs + c0 - b0] = True
    # Uscita: il punto fuori dal lago, a 150–700 m dalla riva, più basso (il fiume sotto la diga); la riva più vicina.
    dFuori = ndimage.distance_transform_edt(~M) * P
    anello = (dFuori >= K['sotto'][0]) & (dFuori <= K['sotto'][1])
    q = np.where(anello, A, np.inf)
    ub = np.unravel_index(np.argmin(q), q.shape)
    hb = float(A[ub])
    rive = np.argwhere(M)
    j = np.argmin(np.hypot(rive[:, 0] - ub[0], rive[:, 1] - ub[1]))
    uscita = tuple(rive[j])
    # Fondo: dalla quota del fiume (+2 m) all'uscita fino alla quota del lago nel punto più lontano dall'uscita
    # (distanza dentro il lago), con i fianchi dalla riva.
    dist = np.full(A.shape, np.inf)
    dist[uscita] = 0
    # distanza geodetica dentro il lago (8 vicini, a ondate)
    coda = deque([uscita])
    while coda:
        r, c = coda.popleft()
        for dr, dc, w in ((-1, 0, 1), (1, 0, 1), (0, -1, 1), (0, 1, 1), (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)):
            rr, cc = r + dr, c + dc
            if 0 <= rr < A.shape[0] and 0 <= cc < A.shape[1] and M[rr, cc] and dist[rr, cc] > dist[r, c] + w:
                dist[rr, cc] = dist[r, c] + w
                coda.append((rr, cc))
    dmax = dist[M & np.isfinite(dist)].max()
    t = np.where(M & np.isfinite(dist), dist / max(dmax, 1), 1)
    fondo = hb + 2 + (livello - hb - 2) * np.sqrt(t)
    dRiva = ndimage.distance_transform_edt(M) * P
    nuovo = np.maximum(fondo, livello - K['fianco'] * dRiva)
    A[M] = np.minimum(A[M], nuovo[M])
    # Diga e gola: cono dall'uscita (scava attraverso la diga) fino a `diga` m.
    yy, xx = np.mgrid[0:A.shape[0], 0:A.shape[1]]
    dU = np.hypot(yy - uscita[0], xx - uscita[1]) * P
    cono = hb + 2 + K['cono'] * dU
    vicino = (dU < K['diga']) & ~M
    A[vicino] = np.minimum(A[vicino], cono[vicino])
    return (a0 + uscita[0], b0 + uscita[1]), hb


def sbarramento(h, P, r0, c0, comp, livello):
    """Sbarramento naturale al posto della diga (in place): scarpata di detriti dal ciglio del lago verso valle."""
    K = LAGHI_VERI
    ys, xs = np.where(comp)
    m = int(K['diga'] / P) + 2
    a0, a1 = max(0, ys.min() + r0 - m), min(h.shape[0], ys.max() + r0 + m + 1)
    b0, b1 = max(0, xs.min() + c0 - m), min(h.shape[1], xs.max() + c0 + m + 1)
    A = h[a0:a1, b0:b1]
    M = np.zeros(A.shape, bool)
    M[ys + r0 - a0, xs + c0 - b0] = True
    dFuori = ndimage.distance_transform_edt(~M) * P
    rampa = livello + 2 - K['scarpata'] * dFuori
    fuori = (~M) & (dFuori < K['diga'])
    A[fuori] = np.maximum(A[fuori], rampa[fuori])


# Bacini artificiali da togliere (Dolomiti): Wikidata li segna come laghi artificiali solo in parte; questi per nome.
# I bacini artificiali piccoli (sotto `piccolo` km²) fuori dall'elenco restano come laghetti (pozze di malga e di
# impianti, che sembrano naturali); Fedaia resta con lo sbarramento naturale.
BACINI = {
    'togli': ('Santa Giustina', 'Vernago', 'Centro Cadore', 'Auronzo', 'Valdaora', 'Cavia', 'Valle di Cadore', 'Val Noana',
              'Vajont', 'Cà Zul', 'Zoccolo', 'Cà Selva', 'Sauris', 'Ravedis', 'Piazze', 'Tramonti', 'Fortezza', 'Pontesei',
              'Val Gallina', 'Stua', 'Ghirlo', 'Vodo di Cadore', 'Rio di Pusteria'),
    'sbarramento': ('Fedaia',),
    'artificiali': ('Q131681', 'Q3215290'),
    'piccolo': 0.05,
}


def destino(nome, tipi, area):
    """'lago', 'togli' o 'sbarramento' per un lago di Wikidata."""
    B = BACINI
    if any(n in nome for n in B['sbarramento']):
        return 'sbarramento'
    if any(n in nome for n in B['togli']):
        return 'togli'
    if tipi & set(B['artificiali']) and area >= B['piccolo']:
        return 'togli'
    return 'lago'


RIALZI = {'mediana': 280.0, 'liscia': 250.0, 'piano': (0.04, 0.08), 'tetto': 1.5,
          'dintorni': 1000.0, 'dislivello': (30.0, 60.0), 'massimo': 30.0}
FONDALE = {'costa': 40.0, 'perKm': 3.0}
# TINITALY 1.1 (INGV, CC BY 4.0): servizio WCS in UTM 32N a 10 m; si scarica a blocchi di `blocco` m (cache locale).
# Al confine della copertura (Italia) il rilievo passa a Copernicus in `raccordo` m.
TINITALY = {'wcs': 'https://tinitaly.pi.ingv.it/TINItaly_1_1/wcs', 'copertura': 'TINItaly_1_1__tinitaly_dem',
            'blocco': 20000, 'raccordo': 500,
            'citazione': 'TINITALY 1.1: Tarquini S., Isola I., Favalli M., Battistini A., Dotta G. (2023), INGV, '
                         'https://doi.org/10.13127/tinitaly/1.1, CC BY 4.0'}
ATTRIBUZIONE = ('© DLR e.V. 2010–2014 e © Airbus Defence and Space GmbH 2014–2018, forniti nell\'ambito di '
                'COPERNICUS dall\'Unione Europea e dall\'ESA; tutti i diritti riservati')


def tessere(lat0, lat1, lon0, lon1):
    for la in range(math.floor(lat0), math.floor(lat1) + 1):
        for lo in range(math.floor(lon0), math.floor(lon1) + 1):
            n = f'N{la:02d}' if la >= 0 else f'S{-la:02d}'
            e = f'E{lo:03d}' if lo >= 0 else f'W{-lo:03d}'
            yield URL.format(n=n, e=e), DEM.format(n=n, e=e), WBM.format(n=n, e=e)


def scaricaTinitaly(R, crs, cache):
    """Blocchi TINITALY (GeoTIFF UTM 32N, 10 m) che coprono la regione con 1 km di margine; scaricati una volta sola."""
    import urllib.request
    from rasterio.warp import transform
    xs = np.linspace(R['ovest'], R['est'], 60)
    ys = np.linspace(R['sud'], R['nord'], 60)
    X, Y = np.meshgrid(xs, ys)
    e, n = transform(crs, CRS.from_epsg(32632), X.ravel(), Y.ravel())
    B = TINITALY['blocco']
    e0, e1 = math.floor((min(e) - 1000) / B) * B, math.ceil((max(e) + 1000) / B) * B
    n0, n1 = math.floor((min(n) - 1000) / B) * B, math.ceil((max(n) + 1000) / B) * B
    cache.mkdir(parents=True, exist_ok=True)
    file = []
    for x in range(int(e0), int(e1), B):
        for y in range(int(n0), int(n1), B):
            f = cache / f'tinitaly_{x}_{y}.tif'
            if not f.exists():
                url = (f"{TINITALY['wcs']}?service=WCS&version=2.0.1&request=GetCoverage&CoverageId={TINITALY['copertura']}"
                       f"&format=image/tiff&subset=E({x},{x + B})&subset=N({y},{y + B})")
                with urllib.request.urlopen(url, timeout=300) as r:
                    f.write_bytes(r.read())
            file.append(str(f))
    print(f'TINITALY: {len(file)} blocchi in {cache}')
    return file


def misto(cop, tin, passo, piana=None):
    """Quote TINITALY dove ci sono, Copernicus fuori; raccordo lineare di TINITALY['raccordo'] m dal bordo della
    copertura. `piana(h)`: correzione del solo Copernicus (rialzi del modello di superficie), sul riquadro dove serve."""
    fuori = np.isnan(tin)
    if not fuori.any():
        return tin
    d = ndimage.distance_transform_edt(~fuori) * passo
    peso = np.clip(d / TINITALY['raccordo'], 0, 1)
    if piana is not None:
        ys, xs = np.where(peso < 1)
        m = int(np.ceil(2000 / passo))
        r0, r1, c0, c1 = max(0, ys.min() - m), ys.max() + m + 1, max(0, xs.min() - m), xs.max() + m + 1
        cop = cop.copy()
        cop[r0:r1, c0:c1] = piana(cop[r0:r1, c0:c1])
    out = np.where(fuori, cop, peso * np.nan_to_num(tin) + (1 - peso) * cop).astype(np.float32)
    print(f'  TINITALY sul {(~fuori).mean() * 100:.1f} % dei punti')
    return out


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


def comprimiCime(h, R):
    """Quote oltre R['cime']['da'] compresse verso R['cime']['tetto'] (tanh): stessa forma e stesso ordine, mai piatte."""
    if 'cime' not in R:
        return h
    a, b = R['cime']['da'], R['cime']['tetto']
    return np.where(h > a, a + (b - a) * np.tanh((h - a) / (b - a)), h).astype(h.dtype)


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


# ─── Luoghi veri (Wikidata) ──────────────────────────────────────────────
WIKIDATA = 'https://query.wikidata.org/sparql'
# Castelli e fortificazioni; comuni; abbazie e monasteri. Tipi di fortificazione tenuti (le mura e le porte no).
FORTI = {'castello', 'rocca', 'forte', 'fortezza', 'castello in rovina', 'fortificazione'}
MONASTERI = r'abbazia|monastero|eremo|santuario|badia|camaldoli|avellana|verna|convento'


def interroga(q):
    import urllib.parse
    import urllib.request
    url = WIKIDATA + '?' + urllib.parse.urlencode({'query': q, 'format': 'json'})
    req = urllib.request.Request(url, headers={'User-Agent': 'KnightDawn-dev/0.1 (game data prep)'})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)['results']['bindings']


def laghiWikidata(R, crs):
    """Laghi con nome di Wikidata nella regione: [{nome, tipi, area (km² o None), x, z (m del mondo)}]."""
    import re
    from rasterio.warp import transform
    km = 111000 * math.cos(math.radians(R['lat']))
    sw = (R['lon'] + R['ovest'] / km, R['lat'] + R['sud'] / 111000)
    ne = (R['lon'] + R['est'] / km, R['lat'] + R['nord'] / 111000)
    q = (f'SELECT ?i ?l ?de ?lld ?t ?c ?a WHERE {{ SERVICE wikibase:box {{ ?i wdt:P625 ?c . '
         f'bd:serviceParam wikibase:cornerSouthWest "Point({sw[0]} {sw[1]})"^^geo:wktLiteral . '
         f'bd:serviceParam wikibase:cornerNorthEast "Point({ne[0]} {ne[1]})"^^geo:wktLiteral . }} '
         '?i wdt:P31 ?t . VALUES ?t { wd:Q23397 wd:Q131681 wd:Q3215290 } OPTIONAL { ?i wdt:P2046 ?a } '
         'OPTIONAL { ?i rdfs:label ?l FILTER(lang(?l)="it") } OPTIONAL { ?i rdfs:label ?de FILTER(lang(?de)="de") } '
         'OPTIONAL { ?i rdfs:label ?lld FILTER(lang(?lld)="lld") } }')
    voci = {}
    for b in interroga(q):
        m = re.match(r'Point\(([-\d.]+) ([-\d.]+)\)', b['c']['value'])
        nome = next((b[k]['value'] for k in ('l', 'de', 'lld') if k in b), '')
        if not m or not nome:
            continue
        v = voci.setdefault(b['i']['value'], {'nome': nome[0].upper() + nome[1:], 'tipi': set(), 'lon': float(m[1]),
                                              'lat': float(m[2]), 'area': None})
        v['tipi'].add(b['t']['value'].rsplit('/', 1)[-1])
        if 'a' in b:
            a = float(b['a']['value'])
            v['area'] = a / 1e6 if a > 50 else a           # qualche voce in m² invece che in km²
    voci = sorted(voci.values(), key=lambda v: (-(v['area'] or 0), v['nome']))
    xs, ys = transform(CRS.from_epsg(4326), crs, [v['lon'] for v in voci], [v['lat'] for v in voci])
    L, A = dimensioni(R)
    out = []
    for v, x, y in zip(voci, xs, ys):
        v['x'], v['z'] = x - R['ovest'], R['nord'] - y
        if 0 <= v['x'] <= L and 0 <= v['z'] <= A:
            out.append(v)
    return out


def laghiVeri(R, crs, h, P):
    """Laghi veri su h (quote dei punti a passo P, modificate qui: bacini tolti, sbarramenti): voci di laghi.elenco e
    maschera dei punti di lago."""
    h0 = h.copy()
    occupato = np.zeros(h.shape, bool)
    elenco, tolti, persi = [], [], []
    for v in laghiWikidata(R, crs):
        r = cercaLago(h0, P, v['x'], v['z'], v['area'])
        if r is None:
            persi.append(v['nome'])
            continue
        r0, c0, comp, livello, prova = r
        ys, xs = np.where(comp)
        if occupato[ys + r0, xs + c0].mean() > 0.3:       # lo stesso lago con due voci
            continue
        occupato[ys + r0, xs + c0] = True
        km2 = comp.sum() * P * P / 1e6
        d = destino(v['nome'], v['tipi'], km2)
        if d == 'togli' and prova > 0:
            # Riva non piana del tutto: il bacino potrebbe comprendere i prati attorno, e scavarli farebbe danni.
            persi.append(v['nome'] + ' (bacino, riva incerta)')
            continue
        if d == 'togli':
            togliBacino(h, P, r0, c0, comp, livello)
            occupato[ys + r0, xs + c0] = False
            tolti.append(f"{v['nome']} ({km2:.2f} km²)")
            continue
        if d == 'sbarramento':
            sbarramento(h, P, r0, c0, comp, livello)
        elenco.append(lagoInElenco(r0, c0, comp, livello, P, v['nome']))
    print(f"laghi veri: {len(elenco)} ({sum(l['area'] for l in elenco):.1f} km²); bacini tolti {len(tolti)}: {', '.join(tolti)}")
    print(f"  non trovati nel rilievo ({len(persi)}): {', '.join(persi)}")
    return elenco, occupato


def luoghiVeri(R, crs, dove):
    import re
    from rasterio.warp import transform
    km = 111000 * math.cos(math.radians(R['lat']))
    sw = (R['lon'] + R['ovest'] / km - 0.02, R['lat'] + R['sud'] / 111000 - 0.02)
    ne = (R['lon'] + R['est'] / km + 0.02, R['lat'] + R['nord'] / 111000 + 0.02)
    box = (f'SERVICE wikibase:box {{ ?i wdt:P625 ?c . bd:serviceParam wikibase:cornerSouthWest "Point({sw[0]} {sw[1]})"^^geo:wktLiteral . '
           f'bd:serviceParam wikibase:cornerNorthEast "Point({ne[0]} {ne[1]})"^^geo:wktLiteral . }}')
    Q = {
        'castelli': f'SELECT DISTINCT ?i ?l ?c ?s (GROUP_CONCAT(DISTINCT ?tl; separator="|") AS ?tipi) WHERE {{ {box} ?i wdt:P31 ?t . '
                    '?t wdt:P279* ?k . VALUES ?k { wd:Q23413 wd:Q57821 } ?i wikibase:sitelinks ?s . '
                    'OPTIONAL { ?i rdfs:label ?l FILTER(lang(?l)="it") } OPTIONAL { ?t rdfs:label ?tl FILTER(lang(?tl)="it") } } '
                    'GROUP BY ?i ?l ?c ?s',
        'comuni': f'SELECT DISTINCT ?i ?l ?c ?s ?p WHERE {{ {box} ?i wdt:P31 wd:Q747074 . ?i wikibase:sitelinks ?s . '
                  'OPTIONAL { ?i wdt:P1082 ?p } OPTIONAL { ?i rdfs:label ?l FILTER(lang(?l)="it") } }',
        'abbazie': f'SELECT DISTINCT ?i ?l ?c ?s WHERE {{ {box} ?i wdt:P31 ?t . ?t wdt:P279* ?k . '
                   'VALUES ?k { wd:Q160742 wd:Q44613 wd:Q1440300 } ?i wikibase:sitelinks ?s . '
                   'OPTIONAL { ?i rdfs:label ?l FILTER(lang(?l)="it") } }',
    }
    L, A = dimensioni(R)

    def leggi_(nome):
        righe = interroga(Q[nome])
        out = []
        for b in righe:
            m = re.match(r'Point\(([-\d.]+) ([-\d.]+)\)', b['c']['value'])
            nomeIt = b.get('l', {}).get('value', '')
            if not m or not nomeIt or re.match(r'^Q\d+$', nomeIt):
                continue
            out.append({'id': b['i']['value'].rsplit('/', 1)[-1], 'nome': nomeIt, 'lon': float(m[1]), 'lat': float(m[2]),
                        'peso': int(b['s']['value']), 'tipi': set(b.get('tipi', {}).get('value', '').split('|')) - {''},
                        'abitanti': float(b['p']['value']) if 'p' in b else 0.0})
        return out

    def proietta(lista):
        if not lista:
            return []
        xs, ys = transform(CRS.from_epsg(4326), crs, [o['lon'] for o in lista], [o['lat'] for o in lista])
        tenuti = []
        for o, x, y in zip(lista, xs, ys):
            o['x'], o['z'] = round(x - R['ovest'], 1), round(R['nord'] - y, 1)
            if 0 <= o['x'] <= L and 0 <= o['z'] <= A:
                tenuti.append(o)
        return tenuti

    def unici(lista, metri):
        lista.sort(key=lambda o: (-o['peso'], o['nome']))
        out = []
        for o in lista:
            if all(math.hypot(o['x'] - u['x'], o['z'] - u['z']) > metri for u in out):
                out.append(o)
        return out

    castelli = [c for c in leggi_('castelli') if c['tipi'] & FORTI
                and not re.match(r'^(mura|porta|torre civica|lunetta|bastione|camminament)', c['nome'], re.I)
                and not (R.get('escludi') and re.match(R['escludi'], c['nome'], re.I))]
    comuni = leggi_('comuni')
    abbazie = [a for a in leggi_('abbazie') if re.search(MONASTERI, a['nome'], re.I)]
    CITTA = R['citta']
    for a_ in R['aggiunti']:
        comuni.append({'id': '', 'nome': a_['nome'], 'lon': a_['lon'], 'lat': a_['lat'], 'peso': a_['peso'], 'tipi': set(),
                       'abitanti': 0.0, 'citta': True})
    castelli, comuni, abbazie = proietta(castelli), proietta(comuni), proietta(abbazie)
    for c in castelli:
        if any(p in c['nome'] for p in R['primi']):
            c['peso'] += 1000
    castelli, abbazie = unici(castelli, 700), unici(abbazie, 1500)
    # Nomi generici («Rocca Malatestiana», «castello malatestiano»): si aggiunge il comune più vicino.
    generico = re.compile(r'^(rocca|castello|fortezza|forte)( (malatestian[ao]|roveresca|feltresca|medicea|dei conti|del comune|di ))?$', re.I)
    for c in castelli:
        vicino = min(comuni, key=lambda p: math.hypot(p['x'] - c['x'], p['z'] - c['z']), default=None)
        if vicino and math.hypot(vicino['x'] - c['x'], vicino['z'] - c['z']) < 6000:
            c['comune'] = vicino['nome']
            if generico.match(c['nome'].strip()) or len(c['nome'].split()) <= 2:
                c['nome'] = f"{c['nome'][0].upper()}{c['nome'][1:]} di {vicino['nome']}"
    citta = [p for p in comuni if p.get('citta') or p['nome'] in CITTA['storiche']
             or (p['abitanti'] >= CITTA['abitanti'] and p['nome'] not in CITTA['moderne'])]
    villaggi = [p for p in comuni if p not in citta]
    pulisci = lambda lista, campi: [{k: o[k] for k in campi if k in o} for o in lista]
    out = {
        'fonte': 'Wikidata (CC0), interrogata il ' + __import__('datetime').date.today().isoformat(),
        'formato': 'x, z in metri del mondo (da ovest, da nord); peso = voci di Wikipedia collegate (rocche, abbazie), abitanti (comuni)',
        'rocche': pulisci(castelli, ('nome', 'comune', 'x', 'z', 'peso', 'id')),
        'citta': pulisci(sorted(citta, key=lambda p: -(p['abitanti'] or p['peso'])), ('nome', 'x', 'z', 'abitanti', 'id')),
        'villaggi': pulisci(sorted(villaggi, key=lambda p: -p['abitanti']), ('nome', 'x', 'z', 'abitanti', 'id')),
        'monasteri': pulisci(abbazie, ('nome', 'x', 'z', 'peso', 'id')),
    }
    (dove / 'luoghi.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f"luoghi veri: {len(out['rocche'])} castelli, {len(out['citta'])} città, {len(out['villaggi'])} comuni, "
          f"{len(out['monasteri'])} monasteri")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', type=Path, default=OUT)
    ap.add_argument('--luoghi', action='store_true', help='scrive solo luoghi.json (Wikidata)')
    ap.add_argument('--regione', choices=sorted(REGIONI), default='nordmarche', help='regione da preparare (REGIONI)')
    ap.add_argument('--cache', type=Path, default=Path.home() / '.cache' / 'knightdawn', help='blocchi TINITALY scaricati')
    a = ap.parse_args()
    R = REGIONI[a.regione]
    crs = CRS.from_proj4(f'+proj=tmerc +lat_0={R["lat"]} +lon_0={R["lon"]} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs')
    if a.luoghi:
        dove = a.out / R['nome']
        dove.mkdir(parents=True, exist_ok=True)
        luoghiVeri(R, crs, dove)
        return
    km = 111000 * math.cos(math.radians(R['lat']))
    T = list(tessere(R['lat'] + R['sud'] / 111000 - 0.03, R['lat'] + R['nord'] / 111000 + 0.03,
                     R['lon'] + R['ovest'] / km - 0.03, R['lon'] + R['est'] / km + 0.03))
    dem = [u + d for u, d, _ in T]
    wbm = [u + w for u, _, w in T]
    print('tessere:', ', '.join(d.split('/')[-1] for d in dem))
    tin = scaricaTinitaly(R, crs, a.cache / 'tinitaly') if R.get('fonte') == 'tinitaly' else None
    def rilievo(passo, piana=None, carta=False):
        leggi_ = celle if carta else leggi
        cop = leggi_(dem, crs, R, passo, Resampling.average, -32767)
        if not tin:
            return cop
        return misto(cop, leggi_(tin, crs, R, passo, Resampling.average, -9999), passo, piana)

    # Griglia fine: media dei campioni a 30 m attorno a ogni punto (un campione ogni 62,5 m con il cubico
    # prenderebbe a caso un tetto o una cima d'albero del modello di superficie).
    print('griglia fine…')
    h = comprimiCime(rilievo(PASSO), R)
    w = leggi(wbm, crs, R, PASSO, Resampling.nearest, None)
    assert not np.isnan(h).any(), 'buchi nel DEM'
    mareG = mareAperto(np.nan_to_num(w).astype(np.uint8))
    hG = fondale(h, mareG, PASSO)

    print('carta…')
    hc = comprimiCime(rilievo(CELLA, carta=True), R)
    # Mare della Carta: più di metà della cella è mare nella griglia fine (punti dentro la cella).
    rows, cols = hc.shape
    k = int(round(CELLA / PASSO))
    frazione = mareG[:-1, :-1].reshape(rows, k, cols, k).mean(axis=(1, 3))
    mareC = frazione > 0.5
    hC = fondale(hc, mareC, CELLA)

    print('rilievo delle tessere…')
    P, L = R.get('tessera', TESSERA['passo']), TESSERA['lato']
    if tin:
        # TINITALY è il suolo nudo: i rialzi si spianano solo dove resta Copernicus (riquadro fuori dalla copertura).
        hT0 = rilievo(P)
        hT = comprimiCime(rilievo(P, piana=lambda q: spianaRialzi(q, P)), R)
        hT0 = comprimiCime(hT0, R)
    else:
        hT = comprimiCime(leggi(dem, crs, R, P, Resampling.average, -32767), R)
    wT = leggi(wbm, crs, R, P, Resampling.nearest, None)
    assert not np.isnan(hT).any(), 'buchi nel DEM (tessere)'
    mareT = mareAperto(np.nan_to_num(wT).astype(np.uint8))
    if not tin:
        hT0 = hT
        hT = spianaRialzi(hT, P)
    print(f'rialzi spianati: {(hT0 - hT > 0.5).mean() * 100:.1f} % dei punti, al più {(hT0 - hT).max():.1f} m')
    veri, inLago = [], None
    if R.get('laghiVeri'):
        # Laghi veri sul rilievo delle tessere; i bacini tolti e gli sbarramenti cambiano le quote: la stessa differenza
        # va sulla griglia (punto ogni 62,5 m = ogni k punti) e sulla Carta (media sulla cella).
        prima = hT.copy()
        veri, inLago = laghiVeri(R, crs, hT, P)
        delta = hT - prima
        k = int(round(PASSO / P))
        hG = hG + ndimage.uniform_filter(delta, k + 1)[::k, ::k][:hG.shape[0], :hG.shape[1]]
        kc = int(round(CELLA / P))
        hC = hC + delta[:rows * kc, :cols * kc].reshape(rows, kc, cols, kc).mean(axis=(1, 3))
        print(f'  quote cambiate: {(delta != 0).mean() * 100:.2f} % dei punti, scavo fino a {-delta.min():.0f} m')

    print('conche…')
    laghi = conche(hG, PASSO)
    if 'laghiAcqua' in R:
        acqua = np.nan_to_num(w).astype(np.uint8) >= 2          # WBM: 2 lago, 3 fiume
        tenuti = []
        for l in laghi:
            d = np.frombuffer(base64.b64decode(l['distanza']), np.uint8).reshape(l['nz'], l['nx']) > 0
            r0, c0 = int(round(l['z0'] / PASSO)), int(round(l['x0'] / PASSO))
            if (acqua[r0:r0 + l['nz'], c0:c0 + l['nx']] & d).sum() >= R['laghiAcqua'] * d.sum():
                tenuti.append(l)
        print(f"laghetti con acqua vera: {len(tenuti)} su {len(laghi)}")
        laghi = tenuti
    if inLago is not None:
        # Le conche dentro un lago vero (lo stesso lago visto dalla griglia) lasciano il posto al lago vero.
        tenuti = []
        for l in laghi:
            d = np.frombuffer(base64.b64decode(l['distanza']), np.uint8).reshape(l['nz'], l['nx']) > 0
            r0, c0 = int(round(l['z0'] / P)), int(round(l['x0'] / P))
            k = int(round(PASSO / P))
            sotto = inLago[r0:r0 + l['nz'] * k:k, c0:c0 + l['nx'] * k:k][:l['nz'], :l['nx']]
            if not (sotto[:d.shape[0], :d.shape[1]] & d[:sotto.shape[0], :sotto.shape[1]]).any():
                tenuti.append(l)
        print(f"laghetti dentro i laghi veri: {len(laghi) - len(tenuti)}")
        laghi = tenuti + veri
    print(f"laghetti: {len(laghi)}, {sum(l['area'] for l in laghi):.1f} km²")

    dove = a.out / R['nome']
    dove.mkdir(parents=True, exist_ok=True)
    np.round(hC * 10).astype('<i2').tofile(dove / 'carta.bin')
    mareC.astype(np.uint8).tofile(dove / 'mare.bin')
    qG = np.round(hG * 10)
    (dove / 'griglia.bin.gz').write_bytes(gzip.compress(differenze(qG).tobytes(), compresslevel=9, mtime=0))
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
        'nome': R['nome'], 'titolo': R['titolo'],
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
        'luoghi': 'luoghi.json',
        'laghi': {'passo': PASSO, 'elenco': laghi,
                  'fonte': 'conche chiuse della griglia fine (CONCHE)' + ('; laghi veri: nomi e posizioni da Wikidata (CC0), '
                           'rive dal rilievo (LAGHI_VERI), bacini artificiali tolti (BACINI)' if veri else ''),
                  'formato': 'x0, z0 (m), nx × nz punti (passo dell\'elenco, o `passo` della voce); distanza: base64 di '
                             'Uint8, punti dalla riva (0 = terra); laghi veri: nome, cx, cz (m: punto più lontano dalle rive)'},
        'fondale': FONDALE,
        'quote': {'min': float(terra.min()), 'max': float(terra.max()), 'mare': float(mareG.mean())},
        'fonte': 'TINITALY 1.1 (10 m) e Copernicus GLO-30 (fuori dall\'Italia; WBM)' if tin else 'Copernicus GLO-30 (DEM e WBM)',
        'attribuzione': (TINITALY['citazione'] + '. Copernicus: ' + ATTRIBUZIONE) if tin else ATTRIBUZIONE,
    }
    if 'cime' in R:
        meta['cime'] = {**R['cime'], 'nota': 'quote oltre «da» compresse verso «tetto» (tanh), limite del formato 3276,7 m'}
    (dove / 'regione.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for f in sorted(dove.iterdir()):
        print(f'{f.name:16s} {f.stat().st_size / 1024:8.1f} KB')
    print(f'terra {terra.min():.1f}–{terra.max():.1f} m · mare {mareG.mean() * 100:.1f} % della griglia, '
          f'{mareC.mean() * 100:.1f} % della Carta')


if __name__ == '__main__':
    main()
