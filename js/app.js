/* Recursero Institucional y Territorial — lógica de la página.
   Pantalla 1: mapa con buscador y filtros.
   Pantalla 2: ficha de cada institución + "Reportar un error" (simulado: no envía ni guarda nada).
   Sin servidor, sin cookies, sin seguimiento. Los datos vienen de js/instituciones.js. */
(function () {
  'use strict';

  var D = window.RECURSERO_DATOS;
  if (!D || !window.L) {
    document.body.insertAdjacentHTML('afterbegin',
      '<p class="sin-js">No se pudieron cargar los datos o el mapa. Volver a abrir la página.</p>');
    return;
  }

  var INST = D.instituciones;
  var TIPOS = D.tipos;
  var POB = D.poblaciones;
  var TOTAL = INST.length;
  var porId = {};
  var CON_MAPA = 0;

  // ------------------------------------------------------------ utilidades
  function $(id) { return document.getElementById(id); }
  function norm(s) {
    return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function miles(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function cantidad(n, uno, varios) { return miles(n) + ' ' + (n === 1 ? uno : varios); }
  var mqEscritorio = window.matchMedia('(min-width: 900px)');
  function esEscritorio() { return mqEscritorio.matches; }

  var ICONO_TEL = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>';
  var ICONO_LLEGAR = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>';
  var ICONO_MAIL ='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>';

  // ------------------------------------------------------------ datos
  INST.forEach(function (x) {
    x.tipoEtiqueta = TIPOS[x.tipo] || x.tipo;
    var loc = x.localidad && norm(x.localidad) !== norm(x.depto) ? x.localidad : '';
    x.lugar = [loc, x.depto].filter(Boolean).join(', ');
    x.nombreNorm = norm(x.nombre);
    x.busca = norm([x.nombre, x.tipoEtiqueta, x.localidad, x.depto, x.direccion].join(' '));
    porId[x.id] = x;
    if (x.lat != null) CON_MAPA++;
  });
  var orden = INST.slice().sort(function (a, b) {
    return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
  });
  orden.forEach(function (x, i) { x.orden = i; });

  var DEPTOS = [];
  var TIPOS_ORDEN = [];
  (function () {
    var d = {}, t = {};
    INST.forEach(function (x) {
      if (x.depto) d[x.depto] = 1;
      t[x.tipo] = (t[x.tipo] || 0) + 1;
    });
    DEPTOS = Object.keys(d).sort(function (a, b) { return a.localeCompare(b, 'es'); });
    // tipos por cantidad, de mayor a menor; "Otros" siempre al final
    TIPOS_ORDEN = Object.keys(t).sort(function (a, b) {
      if (a === 'otro') return 1;
      if (b === 'otro') return -1;
      return t[b] - t[a] || TIPOS[a].localeCompare(TIPOS[b], 'es');
    });
  })();

  function rellenar(sel, valor) {
    var el = document.querySelectorAll(sel);
    for (var i = 0; i < el.length; i++) el[i].textContent = valor;
  }
  rellenar('[data-total]', miles(TOTAL));
  rellenar('[data-con-mapa]', miles(CON_MAPA));
  rellenar('[data-sin-mapa]', miles(TOTAL - CON_MAPA));
  rellenar('[data-fecha]', D.fecha_corte);

  // ------------------------------------------------------------ estado y filtros
  var estado = { frase: '', palabras: [], depto: '', tipos: {}, nTipos: 0, pob: {}, nPob: 0 };
  var visibles = [];

  function pasa(x, salvo) {
    var i;
    if (salvo !== 'texto') {
      for (i = 0; i < estado.palabras.length; i++) {
        if (x.busca.indexOf(estado.palabras[i]) < 0) return false;
      }
    }
    if (salvo !== 'depto' && estado.depto && x.depto !== estado.depto) return false;
    if (salvo !== 'tipo' && estado.nTipos && !estado.tipos[x.tipo]) return false;
    if (salvo !== 'pob' && estado.nPob) {
      for (i = 0; i < x.pob.length; i++) if (estado.pob[x.pob[i]]) return true;
      return false;
    }
    return true;
  }

  function hayFiltros() { return !!(estado.depto || estado.nTipos || estado.nPob); }

  function filtrar() {
    visibles = orden.filter(function (x) { return pasa(x); });
    if (estado.frase) {
      // primero las que tienen la búsqueda completa en el nombre
      visibles.sort(function (a, b) {
        var pa = a.nombreNorm.indexOf(estado.frase) >= 0 ? 0 : 1;
        var pb = b.nombreNorm.indexOf(estado.frase) >= 0 ? 0 : 1;
        return pa - pb || a.orden - b.orden;
      });
    }
  }

  function actualizar() {
    filtrar();
    pintarConteo();
    pintarLista(false);
    programarMapa();
    var n = (estado.depto ? 1 : 0) + estado.nTipos + estado.nPob;
    $('filtros-n').hidden = n === 0;
    $('filtros-n').textContent = n;
    $('btn-filtros').setAttribute('aria-label', n ? 'Filtros, ' + n + ' activos' : 'Filtros');
    if (filtrosConstruidos) actualizarFiltros();
  }

  // ------------------------------------------------------------ conteo y lista
  function pintarConteo() {
    var conMapa = 0;
    visibles.forEach(function (x) { if (x.marker) conMapa++; });
    var sin = visibles.length - conMapa;
    var filtrado = estado.palabras.length || hayFiltros();
    $('conteo-principal').textContent = filtrado
      ? miles(visibles.length) + ' de ' + miles(TOTAL) + ' instituciones relevadas'
      : miles(TOTAL) + ' instituciones relevadas';
    $('conteo-detalle').textContent = miles(conMapa) + ' en el mapa' +
      (sin ? ' · ' + miles(sin) + ' sin ubicación' : '');
  }

  function iconoHtml(x) {
    return x.nivel
      ? '<span class="pt pt-' + x.nivel + '" aria-hidden="true"></span>'
      : '<span class="sin-ubic" aria-hidden="true"></span>';
  }

  var BLOQUE = 150;
  var mostrados = BLOQUE;
  function pintarLista(mantener) {
    if (!mantener) mostrados = BLOQUE;
    var n = Math.min(visibles.length, mostrados);
    var h = [];
    for (var i = 0; i < n; i++) {
      var x = visibles[i];
      var sub = x.tipoEtiqueta + (x.lugar ? ' · ' + x.lugar : '') +
        (x.nivel ? '' : ' · sin ubicación en el mapa');
      h.push('<li><button type="button" class="item" data-id="' + x.id + '">' + iconoHtml(x) +
        '<span class="item-texto"><span class="item-nombre">' + esc(x.nombre) + '</span>' +
        '<span class="item-sub">' + esc(sub) + '</span></span></button></li>');
    }
    if (visibles.length > n) {
      h.push('<li class="lista-mas"><button type="button" class="boton boton-secundario" data-mas>' +
        'Mostrar ' + miles(Math.min(BLOQUE * 2, visibles.length - n)) + ' más</button></li>');
    }
    $('lista').innerHTML = h.join('');
    $('lista-vacia').hidden = visibles.length > 0;
    if (!mantener) $('vista-lista').scrollTop = 0;
  }

  $('lista').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-mas')) {
      mostrados += BLOQUE * 2;
      pintarLista(true);
      return;
    }
    var x = porId[b.getAttribute('data-id')];
    if (x) seleccionar(x, 'lista');
  });

  // ------------------------------------------------------------ mapa
  var enWeb = location.hostname === 'doarman.github.io';
  var clave = enWeb ? window.MAPTILER_KEY_WEB
    : (window.MAPTILER_KEY_LOCAL || window.MAPTILER_KEY_WEB);

  var mapaEl = $('mapa');
  var mapa = L.map(mapaEl, { minZoom: 5, maxZoom: 18, zoomSnap: 0.5 });

  var limitesTodos = L.latLngBounds([]);
  INST.forEach(function (x) { if (x.lat != null) limitesTodos.extend([x.lat, x.lng]); });
  mapa.fitBounds(limitesTodos, { padding: [16, 16] });

  if (clave) {
    L.tileLayer('https://api.maptiler.com/maps/openstreetmap/256/{z}/{x}/{y}{r}.jpg?key=' + clave, {
      maxZoom: 18,
      attribution: '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">&copy; MapTiler</a> ' +
        '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; colaboradores de OpenStreetMap</a>'
    }).addTo(mapa);
  } else {
    var Aviso = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd: function () {
        var d = L.DomUtil.create('div', 'aviso-mapa');
        d.textContent = 'Fondo de mapa no disponible: falta la clave de MapTiler.';
        return d;
      }
    });
    mapa.addControl(new Aviso());
  }

  // logo de MapTiler (lo pide su plan gratuito)
  var LogoMapTiler = L.Control.extend({
    options: { position: 'bottomleft' },
    onAdd: function () {
      var a = L.DomUtil.create('a', 'logo-maptiler');
      a.href = 'https://www.maptiler.com/';
      a.target = '_blank';
      a.rel = 'noopener';
      a.innerHTML = '<img src="logos/maptiler.svg" width="67" height="20" alt="MapTiler">';
      return a;
    }
  });
  mapa.addControl(new LogoMapTiler());

  // leyenda de precisión
  var Leyenda = L.Control.extend({
    options: { position: 'topright' },
    onAdd: function () {
      var d = L.DomUtil.create('div', 'leyenda');
      d.innerHTML = '<div class="leyenda-titulo">Ubicación</div>' +
        '<div class="leyenda-fila"><span class="pt pt-1"></span>Exacta</div>' +
        '<div class="leyenda-fila"><span class="pt pt-2"></span>Calle sin altura</div>' +
        '<div class="leyenda-fila"><span class="pt pt-3"></span>Aproximada</div>';
      L.DomEvent.disableClickPropagation(d);
      return d;
    }
  });
  mapa.addControl(new Leyenda());

  var ICONOS = {};
  [1, 2, 3].forEach(function (n) {
    ICONOS[n] = L.divIcon({
      className: 'marcador',
      html: '<span class="pt pt-' + n + '"></span>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
  });

  var grupo = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    chunkedLoading: true,
    maxClusterRadius: function (z) { return z >= 13 ? 35 : 60; },
    iconCreateFunction: function (c) {
      var n = c.getChildCount();
      var s = n < 10 ? 36 : n < 100 ? 42 : 50;
      return L.divIcon({ className: 'grupo', html: '<div>' + n + '</div>', iconSize: [s, s] });
    }
  });

  INST.forEach(function (x) {
    if (x.lat == null) return;
    x.marker = L.marker([x.lat, x.lng], {
      icon: ICONOS[x.nivel], title: x.nombre, alt: x.nombre, riseOnHover: true
    });
    x.marker.on('click', function () { seleccionar(x, 'mapa'); });
  });
  mapa.addLayer(grupo);

  var firmaMapa = null;
  var relojMapa = null;
  function programarMapa() {
    clearTimeout(relojMapa);
    relojMapa = setTimeout(pintarMapa, 120);
  }
  function pintarMapa() {
    var capas = [], ids = [];
    visibles.forEach(function (x) {
      if (x.marker) { capas.push(x.marker); ids.push(x.id); }
    });
    var firma = ids.sort().join(',');
    if (firma === firmaMapa) return;
    firmaMapa = firma;
    grupo.clearLayers();
    grupo.addLayers(capas);
  }

  function encuadrar() {
    var b = L.latLngBounds([]);
    visibles.forEach(function (x) { if (x.marker) b.extend([x.lat, x.lng]); });
    if (b.isValid()) mapa.fitBounds(b, { padding: [30, 30], maxZoom: 15 });
  }

  // institución seleccionada: aro dorado en una capa propia, por encima de todo
  mapa.createPane('seleccion');
  mapa.getPane('seleccion').style.zIndex = 650;
  mapa.getPane('seleccion').style.pointerEvents = 'none';
  var marcaSel = null;
  function marcarSeleccion(x) {
    if (marcaSel) { mapa.removeLayer(marcaSel); marcaSel = null; }
    if (!x || !x.marker) return;
    marcaSel = L.marker([x.lat, x.lng], {
      icon: L.divIcon({ className: 'seleccion', html: '<div></div>', iconSize: [40, 40] }),
      pane: 'seleccion', interactive: false, keyboard: false
    }).addTo(mapa);
  }

  // en celular, la ficha tapa la parte de abajo del mapa: cuántos píxeles
  function tapado() {
    if (esEscritorio()) return 0;
    var arribaPanel = $('panel').getBoundingClientRect().top;
    var abajoMapa = mapaEl.getBoundingClientRect().bottom;
    return Math.max(0, abajoMapa - arribaPanel);
  }

  function mostrarEnMapa(x, acercar) {
    if (!x.marker) return;
    var ll = L.latLng(x.lat, x.lng);
    var abajo = tapado();
    var tam = mapa.getSize();
    var z = mapa.getZoom();
    if (acercar) {
      z = Math.max(z, x.nivel === 3 ? 14 : 16);
    } else {
      var p = mapa.latLngToContainerPoint(ll);
      if (p.x > 40 && p.x < tam.x - 40 && p.y > 40 && p.y < tam.y - abajo - 30) return;
    }
    // centrar el punto en la parte del mapa que queda a la vista
    var centro = mapa.unproject(mapa.project(ll, z).add([0, abajo / 2]), z);
    mapa.flyTo(centro, z, { duration: acercar ? 0.8 : 0.4 });
  }

  // ------------------------------------------------------------ capas (lista, ficha, ventanas)
  // Cada capa abierta agrega un paso al historial, así el botón "atrás" del
  // celular la cierra en vez de salir de la página.
  var capas = [];
  var focoPrevio = {};
  var despues = null;
  var cerrando = false;   // history.back() es asíncrono: evita retroceder dos veces

  function tope() { return capas[capas.length - 1]; }

  function abrirCapa(c) {
    capas.push(c);
    history.pushState({ capa: c, n: capas.length }, '');
    mostrarCapa(c, true);
  }

  function cerrarCapa(luego) {
    if (cerrando) return;
    if (!capas.length) { if (luego) luego(); return; }
    cerrando = true;
    despues = luego || null;
    history.back();
  }

  window.addEventListener('popstate', function (e) {
    cerrando = false;
    var n = (e.state && e.state.n) || 0;
    while (capas.length > n) mostrarCapa(capas.pop(), false);
    if (despues) { var f = despues; despues = null; f(); }
  });

  function mostrarCapa(c, abierta) {
    if (c === 'lista' || c === 'ficha') {
      if (c === 'ficha' && !abierta) { actual = null; marcarSeleccion(null); }
      pintarPanel();
      return;
    }
    var modal = $('modal-' + c);
    if (abierta) {
      focoPrevio[c] = document.activeElement;
      modal.hidden = false;
      var primero = modal.querySelector('.boton-cerrar');
      if (primero) primero.focus();
    } else {
      modal.hidden = true;
      if (c === 'filtros') alCerrarFiltros();
      if (focoPrevio[c] && document.contains(focoPrevio[c])) focoPrevio[c].focus();
    }
  }

  function pintarPanel() {
    var ficha = capas.indexOf('ficha') >= 0;
    var lista = capas.indexOf('lista') >= 0;
    $('panel').className = 'panel ' + (ficha ? 'p-ficha' : lista ? 'p-lista' : 'p-cerrado');
    $('vista-ficha').hidden = !ficha;
    $('panel-accion').textContent = lista ? 'Ver mapa' : 'Ver lista';
    $('panel-alternar').setAttribute('aria-expanded', lista ? 'true' : 'false');
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-volver]')) cerrarCapa();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && capas.length && tope() !== 'lista') cerrarCapa();
  });

  $('panel-alternar').addEventListener('click', function () {
    if (esEscritorio()) return;
    if (tope() === 'lista') cerrarCapa();
    else if (capas.indexOf('lista') < 0) abrirCapa('lista');
  });

  // en celular, al buscar se muestra la lista de resultados
  function mostrarLista() {
    if (cerrando) return;   // ya hay un cierre en curso, que vuelve a llamar acá
    if (tope() === 'ficha') { cerrarCapa(mostrarLista); return; }
    if (!esEscritorio() && capas.indexOf('lista') < 0) abrirCapa('lista');
  }

  // ------------------------------------------------------------ buscador
  var buscar = $('buscar');
  var relojBuscar = null;
  buscar.addEventListener('input', function () {
    clearTimeout(relojBuscar);
    relojBuscar = setTimeout(function () {
      estado.frase = norm(buscar.value).trim().replace(/\s+/g, ' ');
      estado.palabras = estado.frase ? estado.frase.split(' ') : [];
      actualizar();
      if (estado.frase) mostrarLista();
    }, 150);
  });
  buscar.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); buscar.blur(); }
  });

  // ------------------------------------------------------------ ventana de filtros
  var filtrosConstruidos = false;
  var firmaAlAbrir = '';
  function firmaFiltros() {
    return estado.depto + '|' + Object.keys(estado.tipos).sort() + '|' + Object.keys(estado.pob).sort();
  }

  function construirFiltros() {
    $('filtro-depto').innerHTML = '<option value="">Todos los departamentos</option>' +
      DEPTOS.map(function (d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
    $('filtro-pob').innerHTML = Object.keys(POB).map(function (c) {
      return '<button type="button" class="chip-filtro" data-pob="' + c + '" aria-pressed="false">' +
        esc(cap(POB[c])) + ' <span class="n"></span></button>';
    }).join('');
    $('filtro-tipo').innerHTML = TIPOS_ORDEN.map(function (c) {
      return '<label class="casilla"><input type="checkbox" data-tipo="' + c + '">' +
        '<span class="casilla-texto">' + esc(TIPOS[c]) + '</span>' +
        '<span class="casilla-n"></span></label>';
    }).join('');
    filtrosConstruidos = true;
  }

  function actualizarFiltros() {
    var cDepto = {}, cTipo = {}, cPob = {};
    INST.forEach(function (x) {
      if (x.depto && pasa(x, 'depto')) cDepto[x.depto] = (cDepto[x.depto] || 0) + 1;
      if (pasa(x, 'tipo')) cTipo[x.tipo] = (cTipo[x.tipo] || 0) + 1;
      if (pasa(x, 'pob')) x.pob.forEach(function (p) { cPob[p] = (cPob[p] || 0) + 1; });
    });

    var sel = $('filtro-depto');
    sel.value = estado.depto;
    for (var i = 1; i < sel.options.length; i++) {
      var o = sel.options[i];
      o.textContent = o.value + ' (' + miles(cDepto[o.value] || 0) + ')';
    }
    var chips = $('filtro-pob').querySelectorAll('[data-pob]');
    for (i = 0; i < chips.length; i++) {
      var p = chips[i].getAttribute('data-pob');
      chips[i].setAttribute('aria-pressed', estado.pob[p] ? 'true' : 'false');
      chips[i].querySelector('.n').textContent = miles(cPob[p] || 0);
    }
    var casillas = $('filtro-tipo').querySelectorAll('.casilla');
    for (i = 0; i < casillas.length; i++) {
      var inp = casillas[i].querySelector('input');
      var t = inp.getAttribute('data-tipo');
      var n = cTipo[t] || 0;
      inp.checked = !!estado.tipos[t];
      casillas[i].querySelector('.casilla-n').textContent = miles(n);
      casillas[i].classList.toggle('cero', n === 0 && !inp.checked);
    }
    $('filtros-ver').textContent = visibles.length
      ? 'Ver ' + cantidad(visibles.length, 'institución', 'instituciones')
      : 'Sin resultados';
  }

  $('btn-filtros').addEventListener('click', function () {
    if (!filtrosConstruidos) construirFiltros();
    actualizarFiltros();
    firmaAlAbrir = firmaFiltros();
    abrirCapa('filtros');
  });

  function alCerrarFiltros() {
    if (firmaFiltros() !== firmaAlAbrir) {
      pintarMapa();
      encuadrar();
    }
  }

  $('filtro-depto').addEventListener('change', function () {
    estado.depto = this.value;
    actualizar();
  });
  $('filtro-pob').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pob]');
    if (!b) return;
    var p = b.getAttribute('data-pob');
    if (estado.pob[p]) delete estado.pob[p]; else estado.pob[p] = true;
    estado.nPob = Object.keys(estado.pob).length;
    actualizar();
  });
  $('filtro-tipo').addEventListener('change', function (e) {
    var t = e.target.getAttribute('data-tipo');
    if (!t) return;
    if (e.target.checked) estado.tipos[t] = true; else delete estado.tipos[t];
    estado.nTipos = Object.keys(estado.tipos).length;
    actualizar();
  });

  function limpiarFiltros() {
    estado.depto = '';
    estado.tipos = {}; estado.nTipos = 0;
    estado.pob = {}; estado.nPob = 0;
  }
  $('filtros-limpiar').addEventListener('click', function () {
    limpiarFiltros();
    actualizar();
  });
  document.querySelector('[data-limpiar-todo]').addEventListener('click', function () {
    limpiarFiltros();
    buscar.value = '';
    estado.frase = ''; estado.palabras = [];
    actualizar();
    pintarMapa();
    encuadrar();
  });

  // ------------------------------------------------------------ ficha
  var actual = null;

  function textoUbicacion(x) {
    switch (x.precision) {
      case 'Dirección exacta': return '<strong>Ubicación precisa:</strong> dirección exacta.';
      case 'Cruce de calles': return '<strong>Ubicación precisa:</strong> cruce de calles.';
      case 'Verificada manualmente': return '<strong>Ubicación precisa:</strong> verificada manualmente.';
      case 'Calle, sin altura precisa':
        return '<strong>Ubicación aproximada:</strong> calle sin altura exacta. El punto puede estar a unas cuadras.';
      case 'Centro de la localidad, ubicación aproximada':
        return '<strong>Ubicación aproximada:</strong> centro de la localidad. El punto no marca la puerta de la institución.';
      case 'Heredada de otro registro de la misma institución':
        return '<strong>Ubicación aproximada:</strong> tomada de otro registro de la misma institución.';
      default:
        return '<strong>Sin ubicación en el mapa.</strong> La dirección relevada no pudo ubicarse.';
    }
  }

  function pintarFicha(x) {
    var h = [];
    h.push('<p class="ficha-tipo">' + esc(x.tipoEtiqueta) + '</p>');
    h.push('<h2 class="ficha-nombre" id="ficha-nombre">' + esc(x.nombre) + '</h2>');
    if (x.lugar) h.push('<p class="ficha-lugar">' + esc(x.lugar) + '</p>');

    var acciones = [];
    if (x.telefonos.length) {
      acciones.push('<a class="boton boton-principal" href="tel:' + esc(x.telefonos[0][1]) + '">' +
        ICONO_TEL + 'Llamar</a>');
    }
    if (x.emails.length) {
      acciones.push('<a class="boton boton-secundario" href="mailto:' + esc(x.emails[0]) + '">' +
        ICONO_MAIL + 'Escribir</a>');
    }
    if (x.lat != null) {
      // igual que el mapa actual: indicaciones de Google Maps hasta el punto
      acciones.push('<a class="boton boton-secundario" target="_blank" rel="noopener" ' +
        'href="https://www.google.com/maps/dir/?api=1&amp;destination=' +
        x.lat.toFixed(5) + ',' + x.lng.toFixed(5) + '">' + ICONO_LLEGAR + 'Cómo llegar</a>');
    }
    if (acciones.length) h.push('<div class="ficha-acciones">' + acciones.join('') + '</div>');

    var datos = [];
    if (x.direccion) datos.push(['Dirección', esc(x.direccion)]);
    if (x.telefonos.length) {
      datos.push([x.telefonos.length > 1 ? 'Teléfonos' : 'Teléfono', x.telefonos.map(function (t) {
        return '<a href="tel:' + esc(t[1]) + '">' + esc(t[0]) + '</a>';
      }).join(' · ')]);
    }
    if (x.emails.length) {
      datos.push([x.emails.length > 1 ? 'Correos' : 'Correo', x.emails.map(function (m) {
        return '<a href="mailto:' + esc(m) + '">' + esc(m) + '</a>';
      }).join('<br>')]);
    }
    if (datos.length) {
      h.push('<dl class="ficha-datos">' + datos.map(function (d) {
        return '<dt>' + d[0] + '</dt><dd>' + d[1] + '</dd>';
      }).join('') + '</dl>');
    }

    if (x.pob.length) {
      h.push('<h3>Población que atiende</h3><div class="chips">' + x.pob.map(function (p) {
        return '<span class="chip">' + esc(cap(POB[p])) + '</span>';
      }).join('') + '</div>');
    }

    if (x.objetivos) {
      var largo = x.objetivos.length > 260;
      h.push('<h3>Objetivos</h3><p class="ficha-objetivos' + (largo ? ' recortado' : '') +
        '" id="ficha-obj">' + esc(x.objetivos) + '</p>');
      if (largo) {
        h.push('<button type="button" class="boton boton-texto ver-mas" data-ver-mas ' +
          'aria-expanded="false" aria-controls="ficha-obj">Ver más</button>');
      }
    }

    h.push('<div class="ficha-ubicacion">' + iconoHtml(x) + '<span>' + textoUbicacion(x) + '</span></div>');
    h.push('<div class="ficha-reportar"><button type="button" class="boton boton-secundario" data-reportar>' +
      'Reportar un error</button><span class="demo">Demostración</span></div>');

    var f = $('ficha');
    f.innerHTML = h.join('');
    f.setAttribute('aria-labelledby', 'ficha-nombre');
  }

  function seleccionar(x, origen) {
    actual = x;
    pintarFicha(x);
    if (tope() !== 'ficha') abrirCapa('ficha');
    marcarSeleccion(x);
    $('vista-ficha').scrollTop = 0;
    $('ficha').focus({ preventScroll: true });
    mostrarEnMapa(x, origen !== 'mapa');
  }

  $('ficha').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-ver-mas')) {
      var p = $('ficha-obj');
      var abierto = p.classList.toggle('recortado') === false;
      b.textContent = abierto ? 'Ver menos' : 'Ver más';
      b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    } else if (b.hasAttribute('data-reportar')) {
      abrirReporte();
    }
  });

  // ------------------------------------------------------------ reportar un error (simulado)
  var CAMPOS = ['Nombre', 'Tipo de institución', 'Dirección', 'Ubicación en el mapa',
    'Teléfono', 'Correo', 'Población u objetivos', 'Otro'];
  $('reporte-campos').innerHTML = CAMPOS.map(function (c) {
    return '<label class="casilla"><input type="checkbox" name="campo" value="' + esc(c) + '">' +
      '<span class="casilla-texto">' + esc(c) + '</span></label>';
  }).join('');

  function abrirReporte() {
    if (!actual) return;
    $('form-reporte').reset();
    $('form-reporte').hidden = false;
    $('reporte-gracias').hidden = true;
    $('reporte-inst').textContent = actual.nombre;
    abrirCapa('reporte');
  }
  $('form-reporte').addEventListener('submit', function (e) {
    e.preventDefault();          // demostración: no se envía ni se guarda nada
    $('form-reporte').hidden = true;
    $('reporte-gracias').hidden = false;
    $('reporte-gracias').focus();
  });

  // ------------------------------------------------------------ acerca de y portada
  $('btn-acerca').addEventListener('click', function () { abrirCapa('acerca'); });

  var app = $('app');
  app.setAttribute('aria-hidden', 'true');
  $('entrar').addEventListener('click', function () {
    $('portada').hidden = true;
    app.removeAttribute('aria-hidden');
    mapa.invalidateSize();
    if (esEscritorio()) buscar.focus();
  });

  // ------------------------------------------------------------ arranque
  actualizar();
  pintarMapa();
})();
