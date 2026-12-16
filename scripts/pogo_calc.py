"""Calculos matematicos de Pokemon GO (float32, CPM, CP, Stat Product, Rango 1 y conteo de basicos)."""
import math
import struct


def _f32(x):
    return struct.unpack("<f", struct.pack("<f", float(x)))[0]


_CPI_F32 = tuple(
    _f32(v)
    for v in (
        0.094, 0.16639787, 0.21573247, 0.25572005, 0.29024988, 0.3210876, 0.34921268,
        0.3752356, 0.39956728, 0.4225, 0.44310755, 0.4627984, 0.48168495, 0.49985844,
        0.51739395, 0.5343543, 0.5507927, 0.5667545, 0.5822789, 0.5974, 0.6121573,
        0.6265671, 0.64065295, 0.65443063, 0.667934, 0.6811649, 0.69414365, 0.7068842,
        0.7193991, 0.7317, 0.7377695, 0.74378943, 0.74976104, 0.7556855, 0.76156384,
        0.76739717, 0.7731865, 0.77893275, 0.784637, 0.7903, 0.79530001, 0.8003,
        0.8053, 0.81029999, 0.81529999, 0.82029999, 0.82529999, 0.83029999, 0.83529999,
        0.84029999, 0.84529999,
    )
)


def _cpm_f32(level):
    idx = int(math.floor(level)) - 1
    if float(level).is_integer():
        return _CPI_F32[idx]
    c0 = _CPI_F32[idx]
    c1 = _CPI_F32[idx + 1]
    return _f32(math.sqrt(_f32(_f32(_f32(c0 * c0) + _f32(c1 * c1)) / _f32(2.0))))


_LV_F32 = tuple((1.0 + 0.5 * k, _cpm_f32(1.0 + 0.5 * k)) for k in range(101))
_LV_C2_F32 = tuple((l, c, _f32(c * c)) for l, c in _LV_F32)
_RANGO1_LVL_CACHE = {}
_RANGO1_FULL_CACHE = {}


def _calcular_rango1_completo(base_stats, cap, top=50, min_iv=0):
    """Calcula {a, d, h, l, cp} óptimos Rango 1 con precisión float32 idéntica a 06-iv-calculator.js."""
    key = (int(base_stats[0]), int(base_stats[1]), int(base_stats[2]), int(cap or 10000), int(top), int(min_iv))
    if key in _RANGO1_FULL_CACHE:
        return _RANGO1_FULL_CACHE[key]

    pack = struct.Struct("<f").pack
    unpack = struct.Struct("<f").unpack
    def f32(x):
        return unpack(pack(x))[0]

    ba, bd, bh = int(base_stats[0]), int(base_stats[1]), int(base_stats[2])
    if cap is None or cap >= 10000:
        max_k = min(len(_LV_C2_F32) - 1, round((top - 1) * 2))
        lvl, _, c2 = _LV_C2_F32[max_k]
        factor = f32(f32(f32(ba + 15) * f32(math.sqrt(f32(bd + 15)))) * f32(math.sqrt(f32(bh + 15))) / f32(10.0))
        cp = max(10, math.floor(f32(factor * c2)))
        res = {"a": 15, "d": 15, "h": 15, "l": int(lvl) if float(lvl).is_integer() else float(lvl), "cp": cp}
        _RANGO1_FULL_CACHE[key] = res
        return res

    max_k = min(len(_LV_C2_F32) - 1, round((top - 1) * 2))
    ivs = range(min_iv, 16)
    atk_arr = [(a, f32(ba + a)) for a in ivs]
    sq_d_arr = [(d, f32(math.sqrt(f32(bd + d)))) for d in ivs]
    sq_h_arr = [(h_iv, f32(math.sqrt(f32(bh + h_iv)))) for h_iv in ivs]
    ten = f32(10.0)

    best_tuple = None
    for a, atk in atk_arr:
        a_tot = ba + a
        k_a = max_k
        for d, sq_d in sq_d_arr:
            d_tot = bd + d
            atk_sqd = f32(atk * sq_d)
            k = k_a
            for h_iv, sq_h in sq_h_arr:
                factor = f32(f32(atk_sqd * sq_h) / ten)
                while k >= 0:
                    cp = max(10, math.floor(f32(factor * _LV_C2_F32[k][2])))
                    if cp <= cap:
                        break
                    k -= 1
                if k < 0:
                    break
                if h_iv == min_iv:
                    k_a = k
                lvl, c_val, _ = _LV_C2_F32[k]
                prod = _stat_prod_f32(a_tot, d_tot, bh + h_iv, c_val)
                cand = (prod, cp, a, d, h_iv, lvl)
                if best_tuple is None or cand > best_tuple:
                    best_tuple = cand

    if best_tuple is None:
        res = None
    else:
        _, cp_b, a_b, d_b, h_b, lvl_b = best_tuple
        res = {
            "a": a_b,
            "d": d_b,
            "h": h_b,
            "l": int(lvl_b) if float(lvl_b).is_integer() else float(lvl_b),
            "cp": cp_b,
        }
    _RANGO1_FULL_CACHE[key] = res
    return res


def calcular_conteo_basicos(energy_gain, energy_cost, turns_per_fast, throws=3):
    """Calcula básicos exactos para el 1.º, 2.º y 3.º lanzamiento con tope de 100 de energía."""
    if not energy_gain or energy_gain <= 0 or not energy_cost or energy_cost <= 0:
        return []
    turns = int(turns_per_fast) if turns_per_fast and turns_per_fast > 0 else 1
    energia = 0
    resultados = []
    for _ in range(throws):
        basicos = 0
        while energia < energy_cost:
            energia = min(100, energia + energy_gain)
            basicos += 1
        energia -= energy_cost
        resultados.append({"basicos": basicos, "turnos": basicos * turns})
    return resultados


def _calc_cp_f32(base_stats, ivs, c):
    cf = _f32(c)
    atk = _f32(base_stats[0] + ivs[0])
    sq_d = _f32(math.sqrt(_f32(base_stats[1] + ivs[1])))
    sq_h = _f32(math.sqrt(_f32(base_stats[2] + ivs[2])))
    factor = _f32(_f32(_f32(atk * sq_d) * sq_h) / _f32(10.0))
    c2 = _f32(cf * cf)
    return max(10, math.floor(_f32(factor * c2)))


def _stat_prod_f32(a_tot, d_tot, h_tot, c):
    cf = _f32(c)
    a_r = _f32(_f32(a_tot) * cf)
    d_r = _f32(_f32(d_tot) * cf)
    h_r = max(10, math.floor(_f32(_f32(h_tot) * cf)))
    return _f32(_f32(a_r * d_r) * _f32(h_r))


def calcular_nivel_rango1(base_stats, cap, top=50, min_iv=0):
    """Calcula el nivel óptimo Rango 1 (1..50 en pasos de 0.5) con precisión float32 idéntica a la Calculadora IV."""
    if cap is None or cap >= 10000:
        return int(top) if float(top).is_integer() else float(top)
    key = (int(base_stats[0]), int(base_stats[1]), int(base_stats[2]), int(cap), int(top), int(min_iv))
    if key in _RANGO1_LVL_CACHE:
        return _RANGO1_LVL_CACHE[key]

    pack = struct.Struct("<f").pack
    unpack = struct.Struct("<f").unpack
    def f32(x):
        return unpack(pack(x))[0]

    max_k = min(len(_LV_C2_F32) - 1, round((top - 1) * 2))
    ba, bd, bh = int(base_stats[0]), int(base_stats[1]), int(base_stats[2])
    ivs = range(min_iv, 16)
    atk_arr = [(a, f32(ba + a)) for a in ivs]
    sq_d_arr = [(d, f32(math.sqrt(f32(bd + d)))) for d in ivs]
    sq_h_arr = [(h_iv, f32(math.sqrt(f32(bh + h_iv)))) for h_iv in ivs]
    ten = f32(10.0)

    best_tuple = None
    for a, atk in atk_arr:
        a_tot = ba + a
        k_a = max_k
        for d, sq_d in sq_d_arr:
            d_tot = bd + d
            atk_sqd = f32(atk * sq_d)
            k = k_a
            for h_iv, sq_h in sq_h_arr:
                factor = f32(f32(atk_sqd * sq_h) / ten)
                while k >= 0:
                    cp = max(10, math.floor(f32(factor * _LV_C2_F32[k][2])))
                    if cp <= cap:
                        break
                    k -= 1
                if k < 0:
                    break
                if h_iv == min_iv:
                    k_a = k
                lvl, c_val, _ = _LV_C2_F32[k]
                prod = _stat_prod_f32(a_tot, d_tot, bh + h_iv, c_val)
                cand = (prod, cp, a, lvl)
                if best_tuple is None or cand > best_tuple:
                    best_tuple = cand

    res_lvl = best_tuple[3] if best_tuple is not None else 1.0
    res_val = int(res_lvl) if float(res_lvl).is_integer() else float(res_lvl)
    _RANGO1_LVL_CACHE[key] = res_val
    return res_val

POWERUP_BRACKETS = (
    (1.0, 2.5, 200, 1, 0), (3.0, 4.5, 400, 1, 0), (5.0, 6.5, 600, 1, 0), (7.0, 8.5, 800, 1, 0), (9.0, 10.5, 1000, 1, 0),
    (11.0, 12.5, 1300, 2, 0), (13.0, 14.5, 1600, 2, 0), (15.0, 16.5, 1900, 2, 0), (17.0, 18.5, 2200, 2, 0), (19.0, 20.5, 2500, 2, 0),
    (21.0, 22.5, 3000, 3, 0), (23.0, 24.5, 3500, 3, 0), (25.0, 25.5, 4000, 3, 0), (26.0, 26.5, 4000, 4, 0), (27.0, 28.5, 4500, 4, 0),
    (29.0, 30.5, 5000, 4, 0), (31.0, 32.5, 6000, 6, 0), (33.0, 34.5, 7000, 8, 0), (35.0, 36.5, 8000, 10, 0), (37.0, 38.5, 9000, 12, 0),
    (39.0, 39.5, 10000, 15, 0), (40.0, 41.5, 10000, 0, 10), (42.0, 43.5, 11000, 0, 12), (44.0, 45.5, 12000, 0, 15),
    (46.0, 47.5, 13000, 0, 17), (48.0, 49.5, 14000, 0, 20),
)


def calcular_coste_mejora(from_lvl, to_lvl, modifier="normal"):
    """Calcula polvo estelar, caramelos y caramelos XL para subir de nivel (identico a 06-iv-calculator.js)."""
    start = max(1.0, min(50.0, float(from_lvl or 1.0)))
    end = min(50.0, float(to_lvl or 1.0))
    if end <= start:
        return {"dust": 0, "candy": 0, "xl": 0}
    mult = 1.2 if modifier == "shadow" else (0.9 if modifier == "purified" else 1.0)
    dust = candy = xl = 0
    lvl = start
    while lvl < end - 1e-6:
        for lo, hi, d_c, c_c, x_c in POWERUP_BRACKETS:
            if lo <= lvl <= hi:
                dust += math.ceil(d_c * mult)
                candy += math.ceil(c_c * mult)
                xl += math.ceil(x_c * mult)
                break
        lvl = round(lvl + 0.5, 1)
    return {"dust": dust, "candy": candy, "xl": xl}
