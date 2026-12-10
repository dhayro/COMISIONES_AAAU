// Ejecuta las pruebas de regresión con un servidor temporal contra la BD de prueba.
// Siempre usa comisiones_test y el puerto 5097: nunca apunta a producción.
// Requisito: la BD comisiones_test debe existir (ver tests/restaurar-bd-prueba.js).
const path = require('path');
const { spawn } = require('child_process');

const BD_PRUEBA = 'comisiones_test';
const PUERTO = '5097';
const raiz = path.join(__dirname, '..');

const esperarServidor = async (intentos = 30) => {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO}/api/health`);
      if (r.ok) return true;
    } catch (e) {
      // el servidor aún no responde
    }
    await new Promise((resolver) => setTimeout(resolver, 1000));
  }
  return false;
};

(async () => {
  const servidor = spawn(process.execPath, ['server.js'], {
    cwd: raiz,
    env: { ...process.env, DB_NAME: BD_PRUEBA, PORT: PUERTO },
    stdio: 'ignore',
  });

  const terminar = (codigo) => {
    servidor.kill();
    process.exit(codigo);
  };

  if (!(await esperarServidor())) {
    console.error(`El servidor de prueba no respondió en el puerto ${PUERTO}.`);
    terminar(2);
  }

  const pruebas = spawn(process.execPath, [path.join(__dirname, 'regresion.js')], { cwd: raiz, stdio: 'inherit' });
  pruebas.on('exit', (codigo) => terminar(codigo === null ? 1 : codigo));
})();
