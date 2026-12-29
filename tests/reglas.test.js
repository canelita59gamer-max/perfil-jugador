// Pruebas de firestore.rules contra el emulador. Correr con el emulador encendido:
//   npx firebase-tools emulators:exec --only firestore,auth --project perfil-jugadores "node tests/reglas.test.js"
const assert = require('assert');
const E = require('./emulador');
const M = E.MAESTRA;
let n = 0;
async function es(esperado, promesa, que) {
  const r = await promesa;
  const st = typeof r === 'number' ? r : r.status;
  assert.strictEqual(st, esperado, `${que}: esperaba ${esperado} y dio ${st}`);
  n++;
  return r;
}

(async () => {
  await E.limpiar();
  // ---------- datos de prueba ----------
  await E.poner('staff/creador@t.co', { role: 'creador', modo: 'password' }, M);
  await E.poner('staff/admin@jogo.co', { role: 'admin', club: 'jogo', modo: 'password' }, M);
  await E.poner('staff/profe11@jogo.co', { role: 'profesor', club: 'jogo', categoria: 'Sub-11', modo: 'password' }, M);
  await E.poner('staff/admin@otro.co', { role: 'admin', club: 'otro', modo: 'password' }, M);
  await E.poner('staff/admin@susp.co', { role: 'admin', club: 'susp', modo: 'password' }, M);
  await E.poner('clubes/jogo', { nombre: 'Jogo', estado: 'activo' }, M);
  await E.poner('clubes/otro', { nombre: 'Otro', estado: 'activo' }, M);
  await E.poner('clubes/susp', { nombre: 'Suspendido', estado: 'suspendido' }, M);
  for (const c of ['jogo', 'otro', 'susp']) {
    await E.poner(`clubes/${c}/datos/general`, { categories: ['Sub-11', 'Sub-13'] }, M);
    await E.poner(`clubes/${c}/categorias/Sub-11`, { nombre: 'Sub-11' }, M);
    await E.poner(`clubes/${c}/categorias/Sub-13`, { nombre: 'Sub-13' }, M);
    await E.poner(`clubes/${c}/jugadores/p1`, { id: 'p1', name: 'Uno', categoria: 'Sub-11', cod: 'COD11' }, M);
    await E.poner(`clubes/${c}/jugadores/p2`, { id: 'p2', name: 'Dos', categoria: 'Sub-13', cod: 'COD13' }, M);
    await E.poner(`clubes/${c}/cartas/p1`, { id: 'p1', name: 'Uno', categoria: 'Sub-11' }, M);
    await E.poner(`clubes/${c}/cartas/p2`, { id: 'p2', name: 'Dos', categoria: 'Sub-13' }, M);
    await E.poner(`clubes/${c}/publico/Sub-11`, { nombre: 'Sub-11' }, M);
    await E.poner(`clubes/${c}/fotos/p1`, { data: 'x', categoria: 'Sub-11', actualizada: 1 }, M);
    await E.poner(`clubes/${c}/mensajes/m1`, { categoria: 'Sub-11', texto: 'hola', autor: 'a', creado: 1, enviado: false }, M);
    await E.poner(`clubes/${c}/accesos/COD11`, { jugador: 'p1', categoria: 'Sub-11' }, M);
    await E.poner(`clubes/${c}/fichas/p1`, { jugador: 'p1', categoria: 'Sub-11', valores: {}, actualizado: 1 }, M);
  }
  const creador = await E.entrar('creador@t.co');
  const admin = await E.entrar('admin@jogo.co');
  const profe = await E.entrar('profe11@jogo.co');
  const adminOtro = await E.entrar('admin@otro.co');
  const adminSusp = await E.entrar('admin@susp.co');
  const curioso = await E.entrar('nadie@gmail.com'); // cuenta real pero sin registro de staff
  const familia = await E.entrar();                 // sesión anónima

  // ---------- 0. Lista del staff: el admin ve, cambia y quita solo a la gente de su club ----------
  await es(200, E.consultar('', 'staff', 'club', 'jogo', admin.token), 'admin: lista el staff de su club');
  await es(403, E.consultar('', 'staff', 'club', 'otro', admin.token), 'admin: no lista el staff de otro club');
  await es(403, E.listar('staff', admin.token), 'admin: no lista todo el staff');
  await es(403, E.consultar('', 'staff', 'club', 'jogo', profe.token), 'profesor: no lista el staff');
  await es(200, E.poner('staff/profe11@jogo.co', { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'password' }, admin.token), 'admin: cambia la categoría de un profe');
  await es(200, E.poner('staff/profe11@jogo.co', { role: 'admin', club: 'jogo', modo: 'password' }, admin.token), 'admin: pasa un profe a administrador');
  await es(403, E.poner('staff/profe11@jogo.co', { role: 'creador', club: 'jogo', modo: 'password' }, admin.token), 'admin: no puede volver a nadie creador');
  await es(403, E.poner('staff/admin@otro.co', { role: 'profesor', club: 'otro', categoria: 'Sub-11', modo: 'password' }, admin.token), 'admin: no toca el staff de otro club');
  await es(403, E.borrar('staff/admin@otro.co', admin.token), 'admin: no quita a gente de otro club');
  await E.poner('staff/salio@jogo.co', { role: 'profesor', club: 'jogo', categoria: 'Sub-11', modo: 'password' }, M);
  await es(200, E.borrar('staff/salio@jogo.co', admin.token), 'admin: le quita el acceso a un profe que se fue');
  await E.poner('staff/profe11@jogo.co', { role: 'profesor', club: 'jogo', categoria: 'Sub-11', modo: 'password' }, M); // se deja como estaba

  // ---------- 0b. Códigos de primer uso para profes: el admin los crea y la cuenta de Google los reclama una vez ----------
  await es(200, E.poner('clubes/jogo/invitaciones/INV1', { rol: 'profesor', categoria: 'Sub-13', nombre: 'Profe Nuevo', creado: 1 }, admin.token), 'admin: crea código de profe');
  await es(403, E.poner('clubes/jogo/invitaciones/INV9', { rol: 'creador', nombre: 'X', creado: 1 }, admin.token), 'admin: no crea códigos de creador');
  await es(403, E.poner('clubes/otro/invitaciones/INV9', { rol: 'profesor', categoria: 'Sub-11', nombre: 'X', creado: 1 }, admin.token), 'admin: no crea códigos en otro club');
  await es(403, E.poner('clubes/jogo/invitaciones/INV9', { rol: 'profesor', categoria: 'Sub-11', nombre: 'X', creado: 1 }, profe.token), 'profesor: no crea códigos');
  await es(200, E.leer('clubes/jogo/invitaciones/INV1'), 'quien tiene el código lo puede abrir');
  await es(403, E.listar('clubes/jogo/invitaciones', profe.token), 'profesor: no lista códigos');
  await es(200, E.listar('clubes/jogo/invitaciones', admin.token), 'admin: lista los códigos de su club');
  const nuevo = await E.entrarGoogle('nuevo@gmail.com');
  const S = 'staff/nuevo@gmail.com', I = 'clubes/jogo/invitaciones/INV1';
  await es(403, E.lote([{ poner: S, datos: { role: 'admin', club: 'jogo', modo: 'google.com', inv: 'INV1' } }, { borrar: I }], nuevo.token), 'reclamo: no puede subirse de rol');
  await es(403, E.lote([{ poner: S, datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-11', modo: 'google.com', inv: 'INV1' } }, { borrar: I }], nuevo.token), 'reclamo: no puede cambiar de categoría');
  await es(403, E.lote([{ poner: S, datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'google.com', inv: 'INV1' } }], nuevo.token), 'reclamo: el código tiene que gastarse');
  await es(403, E.lote([{ poner: S, datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'google.com', inv: 'NOEXISTE' } }], nuevo.token), 'reclamo: código inventado');
  await es(403, E.lote([{ poner: 'staff/otro@gmail.com', datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'google.com', inv: 'INV1' } }, { borrar: I }], nuevo.token), 'reclamo: solo a su propio correo');
  await es(403, E.lote([{ poner: S, datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'google.com', inv: 'INV1' } }, { borrar: I }], curioso.token), 'reclamo: no con cuenta de clave');
  await es(200, E.lote([{ poner: S, datos: { role: 'profesor', club: 'jogo', categoria: 'Sub-13', modo: 'google.com', inv: 'INV1' } }, { borrar: I }], nuevo.token), 'reclamo: el profe entra con Google y el código');
  await es(404, E.leer(I, M), 'el código ya no existe después de usarse');
  await es(200, E.consultar('clubes/jogo', 'jugadores', 'categoria', 'Sub-13', nuevo.token), 'el profe nuevo ve su categoría');
  await es(403, E.consultar('clubes/jogo', 'jugadores', 'categoria', 'Sub-11', nuevo.token), 'el profe nuevo no ve otra categoría');
  await E.borrar(S, M);

  // ---------- 1. Sin sesión: solo la lista de clubes y abrir un código que ya se conoce ----------
  await es(200, E.listar('clubes'), 'sin sesión: lista de clubes');
  await es(200, E.leer('clubes/jogo/accesos/COD11'), 'sin sesión: abrir un código conocido');
  await es(403, E.listar('clubes/jogo/accesos'), 'sin sesión: listar códigos');
  for (const col of ['cartas', 'fotos', 'mensajes', 'publico', 'jugadores', 'categorias', 'fichas', 'pases', 'respaldos']) {
    await es(403, E.listar('clubes/jogo/' + col), 'sin sesión: ' + col);
  }
  await es(403, E.leer('clubes/jogo/datos/general'), 'sin sesión: datos generales');

  // ---------- 2. Con sesión pero sin pase ni registro: nada ----------
  for (const t of [familia.token, curioso.token]) {
    await es(403, E.listar('clubes/jogo/cartas', t), 'sin pase: cartas');
    await es(403, E.listar('clubes/jogo/fotos', t), 'sin pase: fotos');
    await es(403, E.leer('clubes/jogo/datos/general', t), 'sin pase: datos generales');
  }

  // ---------- 3. La familia saca su pase con un código válido ----------
  await es(403, E.poner(`clubes/jogo/pases/${familia.uid}`, { codigo: 'INVENTADO', creado: 1 }, familia.token), 'pase con código inventado');
  await es(403, E.poner(`clubes/jogo/pases/${curioso.uid}`, { codigo: 'COD11', creado: 1 }, familia.token), 'pase a nombre de otro');
  await es(403, E.poner(`clubes/jogo/pases/${familia.uid}`, { codigo: 'COD11', creado: 1, extra: 1 }, familia.token), 'pase con campos de más');
  await es(200, E.poner(`clubes/jogo/pases/${familia.uid}`, { codigo: 'COD11', creado: 1 }, familia.token), 'pase con código válido');
  await es(200, E.leer(`clubes/jogo/pases/${familia.uid}`, familia.token), 'la familia lee su pase');
  await es(403, E.leer(`clubes/jogo/pases/${familia.uid}`, curioso.token), 'otro no lee el pase ajeno');
  for (const col of ['cartas', 'fotos', 'mensajes', 'publico']) {
    await es(200, E.listar('clubes/jogo/' + col, familia.token), 'con pase: ' + col);
  }
  await es(200, E.leer('clubes/jogo/datos/general', familia.token), 'con pase: datos generales');
  for (const col of ['jugadores', 'categorias', 'fichas', 'respaldos', 'pases']) {
    await es(403, E.listar('clubes/jogo/' + col, familia.token), 'con pase NO ve lo privado: ' + col);
  }
  await es(403, E.leer('clubes/jogo/jugadores/p1', familia.token), 'con pase NO lee el jugador privado');
  await es(403, E.listar('clubes/otro/cartas', familia.token), 'el pase de un club no sirve en otro');
  await es(403, E.poner('clubes/jogo/cartas/p1', { id: 'p1', name: 'Cambiado', categoria: 'Sub-11' }, familia.token), 'la familia no edita cartas');
  await es(403, E.poner('clubes/jogo/datos/general', { categories: [] }, familia.token), 'la familia no edita el club');
  // un club suspendido no entrega pases
  await es(403, E.poner(`clubes/susp/pases/${familia.uid}`, { codigo: 'COD11', creado: 1 }, familia.token), 'pase en club suspendido');
  // si el club quita el código (sale el jugador), el pase deja de servir
  await E.borrar('clubes/jogo/accesos/COD11', M);
  await es(403, E.listar('clubes/jogo/cartas', familia.token), 'pase con código retirado');
  await E.poner('clubes/jogo/accesos/COD11', { jugador: 'p1', categoria: 'Sub-11' }, M);
  await es(200, E.listar('clubes/jogo/cartas', familia.token), 'pase vuelve a servir si vuelve el código');

  // ---------- 4. Administrador del club ----------
  for (const col of ['cartas', 'fotos', 'mensajes', 'jugadores', 'categorias', 'fichas', 'respaldos']) {
    await es(200, E.listar('clubes/jogo/' + col, admin.token), 'admin: ' + col);
  }
  await es(200, E.poner('clubes/jogo/jugadores/p3', { id: 'p3', name: 'Tres', categoria: 'Sub-13' }, admin.token), 'admin crea jugador');
  await es(200, E.poner('clubes/jogo/cartas/p3', { id: 'p3', name: 'Tres', categoria: 'Sub-13' }, admin.token), 'admin crea carta');
  await es(200, E.poner('clubes/jogo/jugadores/p3', { id: 'p3', name: 'Tres', categoria: 'Sub-11' }, admin.token), 'admin cambia de categoría');
  await es(200, E.poner('clubes/jogo/datos/general', { categories: ['Sub-11', 'Sub-13'], deportes: {} }, admin.token), 'admin edita el club');
  await es(403, E.listar('clubes/otro/jugadores', admin.token), 'admin NO ve jugadores de otro club');
  await es(403, E.listar('clubes/otro/cartas', admin.token), 'admin NO ve cartas de otro club');
  await es(403, E.poner('clubes/jogo', { nombre: 'Hackeado' }, admin.token), 'admin NO edita la ficha del club (solo el Creador)');
  await es(403, E.listar('clubes/jogo/cartas', adminOtro.token), 'admin de otro club NO ve este');

  // ---------- 5. Profesor: solo su categoría ----------
  const mios = await es(200, E.consultar('clubes/jogo', 'jugadores', 'categoria', 'Sub-11', profe.token), 'profe consulta su categoría');
  assert.ok(mios.docs.length >= 1 && mios.docs.every((d) => d.datos.categoria === 'Sub-11'), 'el profe solo recibe su categoría');
  await es(403, E.listar('clubes/jogo/jugadores', profe.token), 'profe NO lista todos los jugadores');
  await es(403, E.consultar('clubes/jogo', 'jugadores', 'categoria', 'Sub-13', profe.token), 'profe NO consulta otra categoría');
  await es(403, E.leer('clubes/jogo/jugadores/p2', profe.token), 'profe NO lee jugador de otra categoría');
  await es(200, E.leer('clubes/jogo/categorias/Sub-11', profe.token), 'profe lee su categoría');
  await es(403, E.leer('clubes/jogo/categorias/Sub-13', profe.token), 'profe NO lee otra categoría');
  await es(200, E.listar('clubes/jogo/cartas', profe.token), 'profe ve las cartas del club');
  await es(200, E.poner('clubes/jogo/jugadores/p4', { id: 'p4', name: 'Cuatro', categoria: 'Sub-11' }, profe.token), 'profe crea jugador en su categoría');
  await es(403, E.poner('clubes/jogo/jugadores/p5', { id: 'p5', name: 'Cinco', categoria: 'Sub-13' }, profe.token), 'profe NO crea en otra categoría');
  await es(200, E.poner('clubes/jogo/jugadores/p1', { id: 'p1', name: 'Uno editado', categoria: 'Sub-11' }, profe.token), 'profe edita su jugador');
  await es(403, E.poner('clubes/jogo/jugadores/p1', { id: 'p1', name: 'Uno', categoria: 'Sub-13' }, profe.token), 'profe NO pasa su jugador a otra categoría');
  await es(403, E.poner('clubes/jogo/jugadores/p2', { id: 'p2', name: 'Robado', categoria: 'Sub-11' }, profe.token), 'profe NO se trae un jugador ajeno');
  await es(403, E.poner('clubes/jogo/cartas/p2', { id: 'p2', name: 'Robado', categoria: 'Sub-11' }, profe.token), 'profe NO edita carta ajena');
  await es(403, E.borrar('clubes/jogo/jugadores/p2', profe.token), 'profe NO borra jugador ajeno');
  await es(200, E.borrar('clubes/jogo/jugadores/p4', profe.token), 'profe borra su jugador');
  await es(403, E.listar('clubes/jogo/fichas', profe.token), 'profe NO ve fichas personales');
  await es(403, E.poner('clubes/jogo/datos/general', { categories: [] }, profe.token), 'profe NO edita el club');
  await es(200, E.poner('clubes/jogo/respaldos/migracion-Sub-11', { cat: 'Sub-11', datos: '{}', creado: 1 }, profe.token), 'profe crea respaldo de migración');
  await es(403, E.poner('clubes/jogo/respaldos/migracion-Sub-11', { cat: 'Sub-11', datos: 'otro', creado: 2 }, profe.token), 'nadie edita un respaldo');
  await es(403, E.leer('clubes/jogo/respaldos/migracion-Sub-11', profe.token), 'profe NO lee respaldos');
  await es(200, E.leer('clubes/jogo/respaldos/migracion-Sub-11', admin.token), 'admin lee respaldos');
  await es(403, E.borrar('clubes/jogo/respaldos/migracion-Sub-11', admin.token), 'nadie borra un respaldo desde la página');

  // ---------- 6. Club suspendido: solo el Creador ----------
  await es(403, E.listar('clubes/susp/cartas', adminSusp.token), 'admin de club suspendido no ve');
  await es(403, E.listar('clubes/susp/jugadores', adminSusp.token), 'admin de club suspendido no ve lo privado');
  await es(200, E.listar('clubes/susp/cartas', creador.token), 'Creador ve club suspendido');

  // ---------- 7. Creador: todo ----------
  for (const c of ['jogo', 'otro']) {
    for (const col of ['cartas', 'jugadores', 'categorias', 'fichas', 'respaldos', 'fotos', 'mensajes']) {
      await es(200, E.listar(`clubes/${c}/${col}`, creador.token), `Creador: ${c}/${col}`);
    }
  }
  await es(200, E.poner('clubes/jogo', { nombre: 'Jogo', estado: 'activo', deportes: ['futbol', 'voleibol'] }, creador.token), 'Creador edita el club');

  // ---------- 8. Pagos: solo con el interruptor del Creador; la familia solo ve y avisa lo de su jugador ----------
  const cobro = (jug, cat, estado) => ({ jugador: jug, categoria: cat, concepto: 'Mensualidad de diciembre', tipo: 'mensualidad', mes: '2026-12', valor: 120000, vence: '2026-12-05', estado, creado: 1 });
  await E.poner('clubes/jogo/cobros/c1', cobro('p1', 'Sub-11', 'pendiente'), M);
  await E.poner('clubes/jogo/cobros/c2', cobro('p2', 'Sub-13', 'pendiente'), M);
  const comp = { jugador: 'p1', tipo: 'image/jpeg', data: 'data:image/jpeg;base64,xx', creado: 1 };
  // apagado: la familia no ve nada de pagos
  await es(403, E.consultar('clubes/jogo', 'cobros', 'jugador', 'p1', familia.token), 'pagos apagados: la familia no ve cobros');
  await es(403, E.poner('clubes/jogo/comprobantes/c1', comp, familia.token), 'pagos apagados: no sube comprobante');
  await E.poner('clubes/jogo', { nombre: 'Jogo', estado: 'activo', deportes: ['futbol', 'voleibol'], pagos: true }, M);
  await es(200, E.poner('clubes/jogo/datos/pagos', { banco: 'Bancolombia', tipo: 'Ahorros', numero: '123', titular: 'Club', qr: '', mensualidad: 120000, porCategoria: {}, dia: 5, nota: '', actualizado: 1 }, admin.token), 'admin configura cómo cobra');
  await es(403, E.poner('clubes/jogo/datos/pagos', { numero: '999' }, familia.token), 'la familia no cambia la cuenta');
  await es(403, E.poner('clubes/jogo/datos/pagos', { numero: '999' }, profe.token), 'el profe no cambia la cuenta');
  await es(200, E.leer('clubes/jogo/datos/pagos', familia.token), 'la familia ve a dónde pagar');
  await es(403, E.leer('clubes/jogo/datos/pagos', profe.token), 'el profe no ve los pagos');
  const suyos = await es(200, E.consultar('clubes/jogo', 'cobros', 'jugador', 'p1', familia.token), 'la familia consulta los cobros de su jugador');
  assert.ok(suyos.docs.length === 1 && suyos.docs[0].datos.jugador === 'p1', 'la familia solo recibe lo suyo');
  await es(403, E.consultar('clubes/jogo', 'cobros', 'jugador', 'p2', familia.token), 'la familia NO consulta cobros de otro jugador');
  await es(403, E.listar('clubes/jogo/cobros', familia.token), 'la familia NO lista todos los cobros');
  await es(403, E.listar('clubes/jogo/cobros', profe.token), 'el profe NO ve quién debe');
  await es(403, E.poner('clubes/jogo/cobros/c1', Object.assign(cobro('p1', 'Sub-11', 'pagado'), { enviado: 2 }), familia.token), 'la familia NO se marca como pagada');
  await es(403, E.poner('clubes/jogo/cobros/c1', Object.assign(cobro('p1', 'Sub-11', 'revision'), { valor: 1, enviado: 2 }), familia.token), 'la familia NO cambia el valor');
  await es(403, E.poner('clubes/jogo/comprobantes/c2', Object.assign({}, comp, { jugador: 'p2' }), familia.token), 'la familia NO sube comprobante de otro jugador');
  await es(403, E.poner('clubes/jogo/comprobantes/c1', Object.assign({}, comp, { tipo: 'text/html' }), familia.token), 'comprobante solo foto o PDF');
  await es(200, E.poner('clubes/jogo/comprobantes/c1', comp, familia.token), 'la familia sube su comprobante');
  await es(200, E.poner('clubes/jogo/cobros/c1', Object.assign(cobro('p1', 'Sub-11', 'revision'), { enviado: 2 }), familia.token), 'la familia avisa que pagó');
  await es(403, E.leer('clubes/jogo/comprobantes/c1', familia.token), 'la familia no relee comprobantes');
  await es(403, E.leer('clubes/jogo/comprobantes/c1', profe.token), 'el profe no ve comprobantes');
  await es(200, E.leer('clubes/jogo/comprobantes/c1', admin.token), 'admin ve el comprobante');
  await es(200, E.poner('clubes/jogo/cobros/c1', Object.assign(cobro('p1', 'Sub-11', 'pagado'), { enviado: 2, pagadoEn: 3, metodo: 'comprobante' }), admin.token), 'admin aprueba');
  await es(403, E.poner('clubes/jogo/cobros/c9', Object.assign(cobro('p1', 'Sub-11', 'pendiente'), { raro: 1 }), admin.token), 'cobro con campos de más');
  await es(403, E.poner('clubes/otro/cobros/c9', cobro('p1', 'Sub-11', 'pendiente'), admin.token), 'admin NO cobra en otro club');
  await es(403, E.listar('clubes/jogo/cobros', adminOtro.token), 'admin de otro club NO ve estos cobros');

  // ---------- 9. Plan del entrenamiento ----------
  const plan = (cat) => ({ categoria: cat, fecha: '2026-12-01', temas: ['Pase'], partes: { cal: [], pri: [], vc: [] }, ver: 'temas', publicado: false, autor: 'x', actualizado: 1 });
  await es(404, E.leer('clubes/jogo/planes/Sub-11__2026-12-09', profe.token), 'profe pregunta por un día sin plan (no existe, sin error de permiso)');
  await es(403, E.leer('clubes/jogo/planes/Sub-11__2026-12-09', familia.token), 'la familia no pregunta por planes');
  await es(200, E.poner('clubes/jogo/planes/Sub-11__2026-12-01', plan('Sub-11'), profe.token), 'profe crea el plan de su categoría');
  await es(403, E.poner('clubes/jogo/planes/Sub-13__2026-12-01', plan('Sub-13'), profe.token), 'profe NO crea plan de otra categoría');
  await es(403, E.poner('clubes/jogo/planes/Sub-11__2026-12-01', plan('Sub-13'), profe.token), 'profe NO pasa el plan a otra categoría');
  await es(403, E.poner('clubes/jogo/planes/Sub-11__2026-12-02', Object.assign(plan('Sub-11'), { raro: 1 }), profe.token), 'plan con campos de más');
  await es(200, E.poner('clubes/jogo/planes/Sub-13__2026-12-01', plan('Sub-13'), admin.token), 'admin crea plan de cualquier categoría');
  await es(403, E.leer('clubes/jogo/planes/Sub-11__2026-12-01', familia.token), 'la familia NO lee el plan privado');
  const pub = { categoria: 'Sub-11', fecha: '2026-12-01', temas: ['Pase'], ejercicios: [], ver: 'temas', actualizado: 1 };
  await es(200, E.poner('clubes/jogo/planesPub/Sub-11__2026-12-01', pub, profe.token), 'profe publica a las familias');
  await es(403, E.poner('clubes/jogo/planesPub/Sub-13__2026-12-01', Object.assign({}, pub, { categoria: 'Sub-13' }), profe.token), 'profe NO publica en otra categoría');
  await es(200, E.listar('clubes/jogo/planesPub', familia.token), 'la familia ve lo publicado');
  await es(403, E.poner('clubes/jogo/planesPub/Sub-11__2026-12-01', pub, familia.token), 'la familia NO publica');
  await es(403, E.listar('clubes/jogo/planesPub'), 'sin sesión no se ve lo publicado');
  const ej = { nombre: 'Rondo', autor: 'x', formacion: false, categoria: '', S: { cancha: 'cuadrado', items: [], pasos: [] }, creado: 1, actualizado: 1 };
  await es(200, E.poner('clubes/jogo/ejercicios/e1', ej, profe.token), 'profe guarda un ejercicio del club');
  await es(200, E.listar('clubes/jogo/ejercicios', admin.token), 'admin ve los ejercicios del club');
  await es(403, E.listar('clubes/jogo/ejercicios', familia.token), 'la familia NO ve la biblioteca');
  await es(403, E.listar('clubes/jogo/ejercicios', adminOtro.token), 'otro club NO ve la biblioteca');
  await es(403, E.poner('clubes/jogo/ejercicios/e2', Object.assign({}, ej, { raro: 1 }), profe.token), 'ejercicio con campos de más');

  // ---------- 10. Ficha del partido ----------
  const fp = (cat) => ({ categoria: cat, fecha: '2026-12-06', rival: 'Rival FC', local: true, nos: 2, ellos: 1, resumen: 'Bien', jugadas: [], ver: 'marcador', publicado: false, autor: 'x', actualizado: 1 });
  await es(404, E.leer('clubes/jogo/partidos/Sub-11__2026-12-13', profe.token), 'profe pregunta por un partido sin ficha (vacío, sin error)');
  await es(200, E.poner('clubes/jogo/partidos/Sub-11__2026-12-06', fp('Sub-11'), profe.token), 'profe crea la ficha de su categoría');
  await es(403, E.poner('clubes/jogo/partidos/Sub-13__2026-12-06', fp('Sub-13'), profe.token), 'profe NO crea ficha de otra categoría');
  await es(403, E.poner('clubes/jogo/partidos/Sub-11__2026-12-07', Object.assign(fp('Sub-11'), { raro: 1 }), profe.token), 'ficha con campos de más');
  await es(200, E.poner('clubes/jogo/partidos/Sub-13__2026-12-06', fp('Sub-13'), admin.token), 'admin crea ficha de cualquier categoría');
  await es(403, E.leer('clubes/jogo/partidos/Sub-11__2026-12-06', familia.token), 'la familia NO lee la ficha privada');
  await es(403, E.leer('clubes/jogo/partidos/Sub-11__2026-12-06', adminOtro.token), 'otro club NO lee la ficha');
  const fpub = { categoria: 'Sub-11', fecha: '2026-12-06', rival: 'Rival FC', local: true, nos: 2, ellos: 1, resumen: 'Bien', jugadas: [], ver: 'marcador', actualizado: 1 };
  await es(200, E.poner('clubes/jogo/partidosPub/Sub-11__2026-12-06', fpub, profe.token), 'profe publica el partido');
  await es(403, E.poner('clubes/jogo/partidosPub/Sub-13__2026-12-06', Object.assign({}, fpub, { categoria: 'Sub-13' }), profe.token), 'profe NO publica partido de otra categoría');
  await es(200, E.listar('clubes/jogo/partidosPub', familia.token), 'la familia ve el partido publicado');
  await es(403, E.poner('clubes/jogo/partidosPub/Sub-11__2026-12-06', fpub, familia.token), 'la familia NO publica partidos');
  await es(403, E.listar('clubes/jogo/partidosPub'), 'sin sesión no se ven los partidos');
  await es(403, E.poner('clubes/jogo/partidosPub/Sub-11__2026-12-06', Object.assign({}, fpub, { raro: 1 }), profe.token), 'partido publicado con campos de más');
  await es(200, E.poner('clubes/jogo/partidos/Sub-11__2026-12-08', Object.assign(fp('Sub-11'), { sets: '25-20, 18-25, 15-12' }), profe.token), 'vóley: el partido guarda los puntos de cada set');
  await es(200, E.poner('clubes/jogo/partidosPub/Sub-11__2026-12-08', Object.assign({}, fpub, { sets: '25-20, 18-25, 15-12' }), profe.token), 'vóley: el partido publicado muestra los sets');

  // ---------- 11. Datos que llena la familia (campos marcados con 👪 por el admin) ----------
  const campos = { campos: [{ k: 'eps', l: 'EPS', t: 'texto', fam: true }, { k: 'doc_num', l: 'Documento', t: 'texto', fam: true }, { k: 'salud', l: 'Salud', t: 'largo' }], familiaK: ['eps', 'doc_num'] };
  await es(200, E.poner('clubes/jogo/fichas/_campos', campos, admin.token), 'admin guarda qué campos llena la familia');
  await es(403, E.poner('clubes/jogo/fichas/_campos', Object.assign({}, campos, { raro: 1 }), admin.token), '_campos con llaves de más');
  await es(403, E.poner('clubes/jogo/fichas/_campos', campos, profe.token), 'profe NO cambia los campos');
  await es(200, E.leer('clubes/jogo/fichas/_campos', familia.token), 'la familia lee qué campos pide el club');
  await es(403, E.leer('clubes/jogo/fichas/_campos', curioso.token), 'alguien sin acceso NO lee los campos');
  await es(403, E.leer('clubes/jogo/fichas/p1', familia.token), 'la familia NO lee la ficha del admin');
  await es(403, E.listar('clubes/jogo/fichas', familia.token), 'la familia NO lista fichas');
  const fd = (v, por) => ({ valores: v, actualizado: 5, por: por || 'familia' });
  await es(200, E.poner('clubes/jogo/fichas/p1/familia/datos', fd({ eps: 'Sura', doc_num: '123' }), familia.token), 'la familia llena los datos de SU jugador');
  await es(200, E.leer('clubes/jogo/fichas/p1/familia/datos', familia.token), 'la familia relee lo que llenó');
  await es(403, E.poner('clubes/jogo/fichas/p1/familia/datos', fd({ eps: 'Sura', salud: 'asma' }), familia.token), 'la familia NO llena campos que no le tocan');
  await es(403, E.poner('clubes/jogo/fichas/p1/familia/datos', fd({ eps: 'Sura' }, 'admin'), familia.token), 'la familia NO se hace pasar por el admin');
  await es(403, E.poner('clubes/jogo/fichas/p1/familia/datos', Object.assign(fd({ eps: 'Sura' }), { raro: 1 }), familia.token), 'datos con llaves de más');
  await es(403, E.poner('clubes/jogo/fichas/p2/familia/datos', fd({ eps: 'Sura' }), familia.token), 'la familia NO llena los datos de otro jugador');
  await es(403, E.leer('clubes/jogo/fichas/p2/familia/datos', familia.token), 'la familia NO lee los datos de otro jugador');
  await es(403, E.poner('clubes/jogo/fichas/p1/familia/otro', fd({ eps: 'Sura' }), familia.token), 'solo existe el documento datos');
  await es(403, E.poner('clubes/jogo/fichas/_campos/familia/datos', fd({ eps: 'Sura' }), familia.token), 'nada cuelga de _campos');
  await es(403, E.borrar('clubes/jogo/fichas/p1/familia/datos', familia.token), 'la familia NO borra');
  await es(403, E.leer('clubes/jogo/fichas/p1/familia/datos', profe.token), 'profe NO lee lo que llenó la familia');
  await es(403, E.leer('clubes/jogo/fichas/p1/familia/datos', curioso.token), 'alguien sin acceso NO lo lee');
  await es(403, E.leer('clubes/jogo/fichas/p1/familia/datos', adminOtro.token), 'admin de otro club NO lo lee');
  await es(403, E.poner('clubes/otro/fichas/p1/familia/datos', fd({ eps: 'Sura' }), familia.token), 'la familia NO escribe en otro club');
  await es(200, E.leer('clubes/jogo/fichas/p1/familia/datos', admin.token), 'el admin lee lo que llenó la familia');
  await es(200, E.poner('clubes/jogo/fichas/p1/familia/datos', fd({ eps: 'Sura', salud: 'nada' }, 'admin'), admin.token), 'el admin prellena los datos');
  await es(403, E.poner('clubes/jogo/fichas/p1/familia/datos', fd({ eps: 'Sura' }, 'otro'), admin.token), 'por solo puede ser admin o familia');

  console.log(`reglas: ${n} comprobaciones OK`);
})().catch((e) => { console.error('FALLÓ:', e.message); process.exit(1); });
