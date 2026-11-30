"""Genera los archivos que lee la pagina, a partir del CSV y del .env.

Uso, desde la carpeta del proyecto:

    python herramientas/generar_datos.py

Escribe:
  js/instituciones.js  datos de las instituciones (va a git)
  js/clave.js          clave para el sitio publicado (va a git): MAPTILER_KEY_WEB
                       si existe; si no, MAPTILER_KEY
  js/clave_local.js    MAPTILER_KEY, para la copia local (NO va a git:
                       esta en .gitignore)

No modifica datos/recursero_inau.csv. No imprime claves.
Solo usa la libreria estandar de Python.
"""
import csv
import hashlib
import json
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV = os.path.join(RAIZ, "datos", "recursero_inau.csv")
ENV = os.path.join(RAIZ, ".env")
SALIDA_DATOS = os.path.join(RAIZ, "js", "instituciones.js")
SALIDA_CLAVE_WEB = os.path.join(RAIZ, "js", "clave.js")
SALIDA_CLAVE_LOCAL = os.path.join(RAIZ, "js", "clave_local.js")

FECHA_CORTE = "12/08/2026"   # ver datos/ORIGEN.md

# Etiquetas copiadas de c:\Data Science\INAU\src\publicar.py (TIPO_ETIQUETA,
# POB_ETIQUETA, DEPTO_TITULO), para que coincidan con el mapa actual.
TIPO_ETIQUETA = {
    "caif": "CAIF", "club_de_ninos": "Club de niños", "centro_juvenil": "Centro juvenil",
    "adicciones": "Adicciones", "acogimiento": "Acogimiento familiar",
    "primera_infancia": "Primera infancia", "genero": "Género",
    "justicia": "Justicia", "seguridad": "Seguridad", "cultura_deporte": "Cultura y deporte",
    "ced": "CED", "etaf": "ETAF", "ucdie": "UCDIE",
    "areas_pedagogicas": "Áreas pedagógicas", "ucc": "Uruguay Crece Contigo",
    "hogar": "Hogar", "escuela": "Escuela", "liceo": "Liceo",
    "policlinica_salud": "Policlínica / salud", "hospital": "Hospital",
    "asse": "ASSE", "mides": "MIDES", "inau": "INAU", "ong": "ONG",
    "intendencia": "Intendencia / municipio", "otro": "Otros",
    "crl": "Centro de Referencia Local", "proteccion_violencia": "Protección ante violencia",
    "salud_mental": "Salud mental", "discapacidad": "Discapacidad",
    "salud_primer_nivel": "Salud, primer nivel", "educacion_inicial": "Educación inicial",
    "organizacion_religiosa": "Organización religiosa", "organismo_nacional": "Organismo nacional",
    "proteccion_24h": "Protección 24 horas", "centro_interdisciplinario": "Centro interdisciplinario",
    "formacion_tecnica": "Formación técnica",
}
POB_ETIQUETA = {
    "pob_ninez": "niñez", "pob_adolescencia": "adolescencia",
    "pob_juventud": "juventud", "pob_adulto": "personas adultas",
    "pob_familia": "familias", "pob_mujer": "mujeres",
    "pob_discapacidad": "discapacidad", "pob_adulto_mayor": "personas mayores",
}
DEPTO_TITULO = {
    "ARTIGAS": "Artigas", "CANELONES": "Canelones", "CERRO LARGO": "Cerro Largo",
    "COLONIA": "Colonia", "DURAZNO": "Durazno", "FLORES": "Flores", "FLORIDA": "Florida",
    "LAVALLEJA": "Lavalleja", "MALDONADO": "Maldonado", "MONTEVIDEO": "Montevideo",
    "PAYSANDU": "Paysandú", "RIO NEGRO": "Río Negro", "RIVERA": "Rivera", "ROCHA": "Rocha",
    "SALTO": "Salto", "SAN JOSE": "San José", "SORIANO": "Soriano",
    "TACUAREMBO": "Tacuarembó", "TREINTA Y TRES": "Treinta y Tres",
}
MENORES = {"de", "del", "la", "las", "los", "y", "el", "en", "a"}

# Tres niveles de precision para el marcador (decision de Nico, 30/11):
#   1 = lleno: direccion exacta, cruce de calles o verificada
#   2 = claro: calle sin altura precisa
#   3 = hueco: centro de la localidad o heredada de otro registro
#   0 = sin geolocalizar (no va al mapa, si al buscador)
NIVEL = {
    "Dirección exacta": 1,
    "Cruce de calles": 1,
    "Verificada manualmente": 1,
    "Calle, sin altura precisa": 2,
    "Centro de la localidad, ubicación aproximada": 3,
    "Heredada de otro registro de la misma institución": 3,
    "Sin geolocalizar": 0,
}


def titulo(texto):
    """MAYUSCULAS -> Formato Titulo, con las palabras de enlace en minuscula."""
    partes = (texto or "").strip().lower().split()
    return " ".join(p if i and p in MENORES else p.capitalize() for i, p in enumerate(partes))


def telefonos(valor):
    """'43627701;43621797' -> [['4362 7701', '+59843627701'], ...]"""
    out = []
    for parte in (valor or "").split(";"):
        parte = parte.strip()
        d = re.sub(r"[^0-9]", "", parte)
        if len(d) < 7:
            continue
        mostrar = f"{d[:4]} {d[4:]}" if len(d) == 8 else parte
        out.append([mostrar, "+598" + d.lstrip("0")])
    return out


def leer_env():
    claves = {}
    if os.path.exists(ENV):
        with open(ENV, encoding="utf-8") as f:
            for linea in f:
                linea = linea.strip()
                if linea and not linea.startswith("#") and "=" in linea:
                    k, v = linea.split("=", 1)
                    claves[k.strip()] = v.strip().strip('"').strip("'")
    return claves


def generar_datos():
    with open(CSV, "rb") as f:
        md5 = hashlib.md5(f.read()).hexdigest()
    with open(CSV, encoding="utf-8-sig", newline="") as f:
        filas = list(csv.DictReader(f))

    pob_cols = list(POB_ETIQUETA)
    tipos_sin_etiqueta = sorted({r["tipo_institucion"] for r in filas} - set(TIPO_ETIQUETA))
    precisiones_raras = sorted({r["precision_ubicacion"] for r in filas} - set(NIVEL))
    if tipos_sin_etiqueta or precisiones_raras:
        sys.exit(f"ERROR: valores sin etiqueta. tipos={tipos_sin_etiqueta} "
                 f"precision={precisiones_raras}")

    inst = []
    for r in filas:
        tiene_coord = bool(r["lat"].strip() and r["lng"].strip())
        d = {
            "id": int(r["id_institucion"]),
            "nombre": r["nombre"].strip(),
            "tipo": r["tipo_institucion"],
            "depto": DEPTO_TITULO.get(r["departamento"].strip(), titulo(r["departamento"])),
            "localidad": titulo(r["localidad"]),
            "direccion": r["direccion"].strip(),
            "telefonos": telefonos(r["telefono"]),
            "emails": [e.strip() for e in r["email"].split(";") if e.strip()],
            "objetivos": r["objetivos"].strip(),
            "pob": [c for c in pob_cols if r[c] == "True"],
            "precision": r["precision_ubicacion"],
            "nivel": NIVEL[r["precision_ubicacion"]] if tiene_coord else 0,
        }
        if tiene_coord:
            d["lat"] = round(float(r["lat"]), 6)
            d["lng"] = round(float(r["lng"]), 6)
        inst.append(d)

    datos = {
        "fecha_corte": FECHA_CORTE,
        "csv_md5": md5,
        "tipos": TIPO_ETIQUETA,
        "poblaciones": POB_ETIQUETA,
        "instituciones": inst,
    }
    texto = ("/* Generado por herramientas/generar_datos.py a partir de "
             "datos/recursero_inau.csv. No editar a mano. */\n"
             "window.RECURSERO_DATOS = "
             + json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
             + ";\n")
    os.makedirs(os.path.dirname(SALIDA_DATOS), exist_ok=True)
    with open(SALIDA_DATOS, "w", encoding="utf-8", newline="\n") as f:
        f.write(texto)

    con = sum(1 for d in inst if "lat" in d)
    print(f"CSV: {len(filas)} filas, md5 {md5}")
    print(f"instituciones.js: {len(inst)} instituciones, {con} con coordenadas, "
          f"{len(inst) - con} sin; {len(texto.encode('utf-8')):,} bytes")
    niveles = {}
    for d in inst:
        niveles[d["nivel"]] = niveles.get(d["nivel"], 0) + 1
    print("por nivel de precision (1 lleno, 2 claro, 3 hueco, 0 sin ubicar):",
          dict(sorted(niveles.items())))


def escribir_clave(ruta, variable_js, valor, comentario):
    with open(ruta, "w", encoding="utf-8", newline="\n") as f:
        f.write(f"/* {comentario} Generado por herramientas/generar_datos.py. */\n"
                f"window.{variable_js} = {json.dumps(valor)};\n")


def generar_claves():
    env = leer_env()
    local = env.get("MAPTILER_KEY", "")
    # MapTiler gratis permite una sola clave activa (30/11): si no hay MAPTILER_KEY_WEB,
    # el sitio publicado usa MAPTILER_KEY, que tiene doarman.github.io entre sus origenes.
    web = env.get("MAPTILER_KEY_WEB", "") or local
    origen = "MAPTILER_KEY_WEB" if env.get("MAPTILER_KEY_WEB") else "MAPTILER_KEY"
    escribir_clave(SALIDA_CLAVE_WEB, "MAPTILER_KEY_WEB", web,
                   "Clave de MapTiler para el sitio publicado (doarman.github.io).")
    print("clave.js:", f"escrita con {origen}" if web
          else "SIN CLAVE: falta MAPTILER_KEY en .env (el sitio publicado no tendra fondo de mapa)")
    if local:
        escribir_clave(SALIDA_CLAVE_LOCAL, "MAPTILER_KEY_LOCAL", local,
                       "Clave de MapTiler para la copia local. NO SUBIR A GIT.")
        print("clave_local.js: escrita con MAPTILER_KEY")
    else:
        print("clave_local.js: no se escribio (falta MAPTILER_KEY en .env)")


if __name__ == "__main__":
    generar_datos()
    generar_claves()
