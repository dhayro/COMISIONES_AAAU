// Build de producción con nombres versionados y sin dejar build/ vacío.
//
//   npm run build
//
// 1. Compila con react-scripts en build_nuevo/, agregando la versión al nombre de cada
//    JS/CSS (static/js/125.v202612101955.451ffbc6.chunk.js). Así un CDN (Cloudflare) nunca
//    tiene en caché un archivo con ese nombre, ni siquiera un 404, y no hace falta purgar.
// 2. Copia build_nuevo/ encima de build/ sin borrar los archivos anteriores (quien tenga el
//    sistema abierto con la versión vieja sigue pudiendo cargar sus pantallas) e
//    index.html se escribe al final, cuando todo lo demás ya está en su lugar.
// 3. Borra de build/static los archivos de versiones con más de DIAS_CONSERVAR días.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const APP = path.join(__dirname, '..');
const DIAS_CONSERVAR = 15;

// ---- Proceso hijo: ejecuta el build de CRA con los nombres modificados ----
if (process.argv.includes('--interno')) {
  const version = process.env.BUILD_VERSION;
  // react-scripts/scripts/build los define, pero el config se carga antes.
  process.env.NODE_ENV = 'production';
  process.env.BABEL_ENV = 'production';
  const rutaConfig = require.resolve('react-scripts/config/webpack.config', { paths: [APP] });
  const crearConfig = require(rutaConfig);
  require.cache[rutaConfig].exports = (entorno) => {
    const config = crearConfig(entorno);
    if (entorno === 'production') {
      const versionar = (nombre) => nombre.replace('[contenthash:8]', `${version}.[contenthash:8]`);
      config.output.filename = versionar(config.output.filename);
      config.output.chunkFilename = versionar(config.output.chunkFilename);
      for (const plugin of config.plugins) {
        if (plugin.constructor.name === 'MiniCssExtractPlugin') {
          plugin.options.filename = versionar(plugin.options.filename);
          plugin.options.chunkFilename = versionar(plugin.options.chunkFilename);
        }
      }
    }
    return config;
  };
  require(require.resolve('react-scripts/scripts/build', { paths: [APP] }));
  return;
}

// ---- Proceso principal ----
const ahora = new Date();
const dos = (n) => String(n).padStart(2, '0');
const version = `v${ahora.getFullYear()}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}${dos(ahora.getHours())}${dos(ahora.getMinutes())}`;
const NUEVO = path.join(APP, 'build_nuevo');
const FINAL = path.join(APP, 'build');

fs.rmSync(NUEVO, { recursive: true, force: true });
console.log(`Compilando versión ${version} en build_nuevo/ ...`);
const r = spawnSync(process.execPath, [__filename, '--interno'], {
  cwd: APP,
  stdio: 'inherit',
  env: { ...process.env, BUILD_PATH: 'build_nuevo', BUILD_VERSION: version },
});
if (r.status !== 0 || !fs.existsSync(path.join(NUEVO, 'index.html'))) {
  console.error('❌ El build falló: build/ no se tocó.');
  process.exit(1);
}

// Copia todo menos index.html; index.html al final.
const copiar = (origen, destino) => {
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
    const o = path.join(origen, e.name);
    const d = path.join(destino, e.name);
    if (e.isDirectory()) copiar(o, d);
    else if (!(origen === NUEVO && e.name === 'index.html')) fs.copyFileSync(o, d);
  }
};
copiar(NUEVO, FINAL);
fs.copyFileSync(path.join(NUEVO, 'index.html'), path.join(FINAL, 'index.html'));

// Limpieza de versiones antiguas (solo archivos versionados de static/).
const limite = Date.now() - DIAS_CONSERVAR * 86400000;
let borrados = 0;
for (const carpeta of ['js', 'css', 'media']) {
  const dir = path.join(FINAL, 'static', carpeta);
  if (!fs.existsSync(dir)) continue;
  for (const nombre of fs.readdirSync(dir)) {
    const ruta = path.join(dir, nombre);
    if (!fs.existsSync(path.join(NUEVO, 'static', carpeta, nombre)) && fs.statSync(ruta).mtimeMs < limite) {
      fs.rmSync(ruta);
      borrados += 1;
    }
  }
}
fs.rmSync(NUEVO, { recursive: true, force: true });
console.log(`\n✅ Publicada la versión ${version} en build/ (archivos antiguos eliminados: ${borrados})`);
