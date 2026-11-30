# Origen de los datos

| Archivo | Copiado de | Fecha de copia | md5 |
|---|---|---|---|
| recursero_inau.csv | `c:\Data Science\INAU\outputs\recursero_inau.csv` | 2026-11-30 | a58c7dadc8564db48536063764b70add |

- 1.075 instituciones × 59 columnas. 999 con coordenadas, 76 sin geolocalizar.
- Fecha de corte del relevamiento: 12/08/2026.
- Fuente: relevamiento de estudiantes de la Diplomatura INFEIES (jul–ago 2026).
- Licencia de los datos: Licencia de Datos Abiertos de Uruguay (LDA-UY).
- Es el mismo CSV que alimenta `mapa_recursero_inau.html` (confirmado por Nico).

## Logos (`logos/`)

| Archivo | Copiado de | md5 |
|---|---|---|
| inau.png | `INAU\data\interim\logos\` | 200c3a3946ce2278062621ed3cd58345 |
| atlantida.jpg | `INAU\data\interim\logos\` | 31710e657ea999ef02a03060a4d650d7 |
| infeies.jpg | `INAU\data\interim\logos\` | 6b253b096744a487371f480ad027db4f |
| maptiler.svg | `INAU\data\interim\logos\` | be470ea8e9d8c2e6b1cff871ff49f826 |

## Cómo se actualiza

Este CSV no se corrige a mano acá. Si hay que corregir datos, se corrige en el
proyecto INAU (la "fábrica"), se regenera el CSV allá y se vuelve a copiar.
Al copiar, actualizar esta tabla (fecha y md5).
