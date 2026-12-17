// PDF de papeleta y vale (A5 y A4 con dos copias), Parte diario y Excel de combustible.
// Réplica en HTML + puppeteer de las plantillas TCPDF de SISAD (papeleta.php, papeleta1.php, vale.php,
// vale1.php, partediario.php, Excel/combustible.php).
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { PDFDocument } = require('pdf-lib');
const { lanzarNavegador } = require('../shared/navegador');

const LOGO = `data:image/png;base64,${fs.readFileSync(path.join(__dirname, '..', 'assets', 'papeletas', 'ANA.png')).toString('base64')}`;
const AZUL = '#2C4BA8';
const GRIS = '#DEDBE0';
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const esc = (v) =>
  v == null ? '' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dmy = (ymd) => (ymd ? ymd.slice(0, 10).split('-').reverse().join('/') : '');
const hora = (fechaHora) => (fechaHora ? fechaHora.slice(11, 16) : '');
const num2 = (n) => Number(n || 0).toFixed(2);
const miles = (n) => (n == null ? '' : Number(n).toLocaleString('en-US'));

// Etiqueta + texto (ya escapado) en renglones subrayados: el texto sigue a la etiqueta y, si es largo,
// continúa en los renglones de abajo a todo el ancho. Las líneas que excedan el texto quedan ocultas.
const RENGLON_MM = 5.6;
const renglones = (etiqueta, textoEscapado) => {
  const lineas = Array.from({ length: 10 }, (_, k) => `<i style="top:calc(${((k + 1) * RENGLON_MM).toFixed(1)}mm - 1px)"></i>`).join('');
  return `<div class="renglones">${lineas}<div class="txt"><span class="et">${etiqueta}</span> ${textoEscapado}</div></div>`;
};

// El texto de las firmas cambia si el ámbito es una ALA (sección 15.1).
const esALA = (ambito) => String(ambito?.nombre_corto || '').toUpperCase().startsWith('ALA');
const nombreAmbito = (ambito) => String(ambito?.nombre_largo || ambito?.nombre_corto || '').toUpperCase();

// "10/12/2026", "10 AL 12/12/2026" o "28/11/2026 AL 02/12/2026"
const diaComision = (salida, retorno) => {
  const s = salida.slice(0, 10);
  const r = retorno ? retorno.slice(0, 10) : s;
  if (s === r) return dmy(s);
  if (s.slice(0, 7) === r.slice(0, 7)) return `${s.slice(8, 10)} AL ${dmy(r)}`;
  return `${dmy(s)} AL ${dmy(r)}`;
};

const fechaLarga = (ymd) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  return `${DIAS[d.getUTCDay()]}, ${ymd.slice(8, 10)} de ${MESES[d.getUTCMonth()]} del ${ymd.slice(0, 4)}`;
};

const ESTILOS_BASE = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Helvetica, Arial, sans-serif; color: #000; }
  table { border-collapse: collapse; }
  .azul { color: ${AZUL}; }
  .linea { border-bottom: 1px solid #000; }
  .punteada { border-bottom: 1px dotted #000; }
  b { font-weight: bold; }
`;

// ===================== PAPELETA =====================
const hojaPapeleta = (p) => {
  const ambitoNum = p.ambitoNumero;
  const ala = esALA(ambitoNum);
  return `
  <div class="hoja">
    <table class="cab">
      <tr>
        <td style="width:36%;text-align:center;font-size:7pt">
          <img src="${LOGO}" style="width:42mm;height:auto"><br><span class="azul">${esc(nombreAmbito(ambitoNum))}</span>
        </td>
        <td style="width:28%;text-align:center;font-size:16pt;vertical-align:top;padding-top:2mm"><b>${esc(p.anio)}</b></td>
        <td style="width:36%;text-align:right;font-size:14pt;vertical-align:top;padding-top:1mm">
          N° ${esc(p.numero)}
          <div class="azul" style="font-size:7pt;text-align:center;margin-top:9mm">OFICINA DE ADMINISTRACIÓN<br>UNIDAD DE LOGÍSTICA</div>
        </td>
      </tr>
    </table>
    <div class="titulo">PAPELETA DE SALIDA DE VEHÍCULOS OFICIALES</div>
    <table class="cuerpo">
      <tr><td class="et" style="width:48%">DIRECCIÓN U OFICINA SOLICITANTE:</td><td class="linea">${esc(p.comisionado_ambito || '')}</td></tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:42%">NOMBRE DEL COMISIONADO:</td><td class="linea">${esc(String(p.comisionado_nombre).toUpperCase())}</td></tr>
      ${p.personal_adicional ? `<tr><td colspan="2" class="linea">${esc(String(p.personal_adicional).toUpperCase())}</td></tr>` : ''}
    </table>
    ${renglones('ENTIDAD(ES) DE DESTINO:', esc(p.destino))}
    ${renglones('MOTIVO DE LA COMISIÓN:', esc(p.motivo))}
    <table class="cuerpo">
      <tr>
        <td class="et" style="width:28%">DÍA DE LA COMISIÓN:</td><td class="linea" style="width:22%">${esc(diaComision(p.fecha_salida, p.fecha_retorno))}</td>
        <td class="et" style="width:19%;text-align:right">HORA DESDE:</td><td class="linea" style="width:10%">${esc(hora(p.fecha_salida))}</td>
        <td class="et" style="width:11%;text-align:right">HASTA:</td><td class="linea" style="width:10%">${esc(hora(p.fecha_retorno))}</td>
      </tr>
    </table>
    <div class="nota">NOTA: LA MOVILIDAD SE SOLICITARÁ CON UN DÍA DE ANTICIPACIÓN.<br>
      <span style="padding-left:9mm">LA PAPELETA DEBERÁ CONTAR CON LOS V°B° CORRESPONDIENTES</span></div>
    <div class="subtitulo"><u>PARA SER LLENADO POR EL RESPONSABLE ADMINISTRATIVO</u></div>
    <table class="cuerpo">
      <tr>
        <td class="et" style="width:15%">VEHÍCULO:</td><td class="linea" style="width:45%">${esc(p.vehiculo_descripcion)}</td>
        <td class="et" style="width:24%;padding-left:1mm">PLACA DE RODAJE:</td><td class="linea">${esc(p.placa)}</td>
      </tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:15%">CHOFER:</td><td class="linea">${esc(String(p.chofer_nombre).toUpperCase())}</td></tr>
    </table>
    <table class="cuerpo">
      <tr>
        <td class="et" style="width:30%">HORA DE SALIDA:</td><td class="linea" style="width:20%">${esc(p.hora_salida_real || '')}</td>
        <td class="et" style="width:30%">HORA DE RETORNO:</td><td class="linea" style="width:20%">${esc(p.hora_retorno_real || '')}</td>
      </tr>
      <tr>
        <td class="et">KM. DE SALIDA:</td><td class="linea">${esc(p.km_salida ?? '')}</td>
        <td class="et">KM. DE RETORNO:</td><td class="linea">${esc(p.km_retorno ?? '')}</td>
      </tr>
    </table>
    <div style="text-align:right;margin-top:5mm">${esc(fechaLarga(p.fecha_documento))}</div>
    <table class="firmas">
      <tr>
        <td>______________________<br>Vº Bº ${ala ? 'RESPONSABLE ADMINISTRATIVO DE LA ALA' : 'ADMINISTRADOR DE LA AAA'}</td>
        <td>_______________________<br>Vº Bº COMISIONADO</td>
        <td>______________________<br>Vº Bº ${ala ? 'ADMINISTRADOR DE ALA' : 'DIRECTOR DE AAA'}</td>
      </tr>
    </table>
  </div>`;
};

const ESTILOS_HOJA = `
  .hoja { position: relative; width: 148mm; height: 210mm; padding: 3mm 10mm 0 10mm; font-size: 8.5pt; overflow: hidden; }
  .cab { width: 100%; }
  .titulo { text-align: center; font-weight: bold; font-size: 14pt; margin: 2mm 0 2mm; }
  .cuerpo { width: 100%; margin-top: 2.2mm; }
  .cuerpo td { padding: 1mm 1mm 0.6mm 0; vertical-align: bottom; }
  .cuerpo td.et { font-weight: bold; white-space: nowrap; }
  /* Etiqueta y texto en la misma línea; si el texto es largo sigue en los renglones de abajo (todo el ancho).
     Cada renglón lleva su línea (bordes reales, nítidos en el PDF); las que sobran quedan recortadas por
     el alto del texto, y la etiqueta tapa con fondo blanco la línea bajo ella. */
  .renglones { position: relative; overflow: hidden; margin-top: 2.2mm; line-height: 5.6mm; }
  .renglones i { position: absolute; left: 0; right: 0; height: 0; border-bottom: 1px solid #000; }
  .renglones .txt { position: relative; z-index: 1; }
  .renglones .et { font-weight: bold; background: #fff; padding: 0 2mm 2.5mm 0; }
  .nota { font-weight: bold; margin-top: 2mm; }
  .subtitulo { text-align: center; font-weight: bold; margin: 3mm 0 3mm; }
  .firmas { position: absolute; left: 10mm; right: 10mm; bottom: 22mm; width: calc(100% - 20mm); font-size: 8pt; }
  .firmas td { width: 33.3%; text-align: center; vertical-align: top; padding: 0 1mm; }
`;

// ===================== VALE =====================
const hojaVale = (p, vale) => {
  const ambitoNum = p.ambitoNumero;
  const ala = esALA(ambitoNum);
  const filas = [...vale.detalles];
  while (filas.length < 6) filas.push(null);
  const [anio, mes, dia] = vale.fecha.split('-');
  return `
  <div class="hoja">
    <div style="width:44mm;text-align:center;font-size:7pt">
      <img src="${LOGO}" style="width:42mm;height:auto"><br><span class="azul">${esc(nombreAmbito(ambitoNum))}</span>
    </div>
    <div class="titulo" style="margin-top:1mm;font-size:12.5pt;white-space:nowrap">VALE DE SUMINISTRO DE COMBUSTIBLE Y/O LUBRICANTE</div>
    <table style="width:100%">
      <tr>
        <td style="width:62%;text-align:right;font-size:14pt;vertical-align:bottom;padding-right:6mm"><b>N° ${esc(vale.numero)}</b></td>
        <td style="text-align:right">
          <table class="caja" style="margin-left:auto">
            <tr><td>DIA</td><td>MES</td><td>AÑO</td></tr>
            <tr><td>${dia}</td><td>${mes}</td><td>${anio}</td></tr>
          </table>
        </td>
      </tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:26%">Señor(es) Grifo:</td><td class="punteada">${esc(vale.proveedor_nombre)}</td>
          <td style="width:26%;text-align:right">Sirvase atender a</td></tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:40%">Conductor y/o Solicitante:</td><td class="punteada">${esc(String(p.chofer_nombre).toUpperCase())}</td></tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:10%">Area:</td><td class="punteada">${esc(p.chofer_ambito || p.comisionado_ambito || '')}</td></tr>
    </table>
    <table class="cuerpo">
      <tr><td class="et" style="width:20%">Vehículo:</td><td class="punteada" style="width:45%">${esc(p.vehiculo_descripcion)}</td>
          <td class="et" style="width:17%;text-align:center">Placa:</td><td class="punteada" style="text-align:center">${esc(p.placa)}</td></tr>
    </table>
    <table class="productos">
      <tr><td style="width:18%">Cantidad</td><td style="width:18%">Und. de Med.</td><td>Tipo de Combustible y/o Lubricante</td></tr>
      ${filas
        .map((f) =>
          f
            ? `<tr><td>${esc(Number(f.cantidad))}</td><td>${esc(f.unidad_medida)}</td><td style="text-align:left">${esc(f.combustible_nombre)}${f.detalle ? ` - ${esc(f.detalle)}` : ''}</td></tr>`
            : '<tr><td>&nbsp;</td><td></td><td></td></tr>'
        )
        .join('')}
    </table>
    <table class="cuerpo" style="margin-top:4mm">
      <tr><td class="et" style="width:30%">Justificación:</td><td class="punteada">&nbsp;</td></tr>
      <tr><td colspan="2" class="punteada">${esc(vale.justificacion)}</td></tr>
    </table>
    <div style="font-weight:bold;margin-top:4mm">PARA SER LLENADO POR EL RESPONSABLE ADMINISTRATIVO (En caso de vehículo oficial) :</div>
    <table class="cuerpo">
      <tr>
        <td class="et" style="width:10%">Fecha :</td><td class="punteada" style="width:22%">${esc(dmy(p.fecha_salida))}</td>
        <td class="et" style="width:24%;text-align:right">Hora de salida:</td><td class="punteada" style="width:9%">${esc(p.hora_salida_real || '')}</td>
        <td class="et" style="width:25%;text-align:right">Hora de retorno:</td><td class="punteada">${esc(p.hora_retorno_real || '')}</td>
      </tr>
    </table>
    <table class="cuerpo">
      <tr>
        <td class="et" style="width:25%">KM. de Salida:</td><td class="punteada" style="width:25%">${esc(p.km_salida ?? '')}</td>
        <td class="et" style="width:25%;text-align:center">KM. de Retorno:</td><td class="punteada">${esc(p.km_retorno ?? '')}</td>
      </tr>
    </table>
    <table class="firmas">
      <tr>
        <td>_______________________<br>Firma de Solicitante</td>
        <td>______________________<br>Vº Bº Administrador de ${ala ? 'ALA' : 'la AAA'}</td>
        <td>______________________<br>Vº Bº ${ala ? 'Responsable Administrativo de la ALA' : 'Logistica'}</td>
      </tr>
    </table>
  </div>`;
};

const ESTILOS_VALE = `
  .caja td { border: 1px solid #000; padding: 1mm 2.5mm; text-align: center; font-size: 8.5pt; }
  .productos { width: 100%; margin-top: 3mm; }
  .productos td { border: 1px solid #000; padding: 1.2mm 1.5mm; text-align: center; height: 6.5mm; }
`;

// ===================== RENDER =====================
const renderPdf = async (html, opciones) => {
  const browser = await lanzarNavegador(puppeteer);
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    return Buffer.from(await page.pdf({ printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, ...opciones }));
  } finally {
    await browser.close();
  }
};

const documento = (estilos, cuerpo) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${ESTILOS_BASE}${estilos}</style></head><body>${cuerpo}</body></html>`;

// A5: una hoja. A4: horizontal con dos copias lado a lado (original y copia), como papeleta1.php / vale1.php.
const componer = (hoja, formato) => {
  if (formato === 'A4') {
    return {
      cuerpo: `<div style="display:flex;width:297mm;height:210mm">${hoja}${hoja}</div>`,
      opciones: { format: 'A4', landscape: true },
    };
  }
  return { cuerpo: hoja, opciones: { format: 'A5' } };
};

const pdfPapeleta = async (papeleta, formato = 'A5') => {
  const { cuerpo, opciones } = componer(hojaPapeleta(papeleta), formato);
  return renderPdf(documento(ESTILOS_HOJA, cuerpo), opciones);
};

const pdfVale = async (papeleta, vale, formato = 'A5') => {
  const { cuerpo, opciones } = componer(hojaVale(papeleta, vale), formato);
  return renderPdf(documento(ESTILOS_HOJA + ESTILOS_VALE, cuerpo), opciones);
};

// ===================== PARTE DIARIO =====================
const cabeceraArea = (ambito) => `
  <div style="width:62mm;text-align:center;font-size:7pt">
    <img src="${LOGO}" style="width:42mm;height:auto"><br><span class="azul">${esc(nombreAmbito(ambito))}</span>
  </div>`;

const hojaConductor = (ambito, h) => {
  const filas = [...h.viajes];
  while (filas.length < 19) filas.push(null);
  return `
  <div class="pagina-h">
    ${cabeceraArea(ambito)}
    <div style="text-align:center;font-weight:bold;font-size:11pt;margin-top:2mm">FORMATO 05<br>PARTE DIARIO DEL CONDUCTOR</div>
    <table class="datos">
      <tr>
        <td class="et">CONDUCTOR</td><td class="punteada">: ${esc(h.asignacion?.chofer)}</td>
        <td class="et">PLACA</td><td class="punteada">: ${esc(h.asignacion?.placa)}</td>
        <td class="et">CONSUMO DE COMBUSTIBLE</td><td class="punteada" colspan="3">: ${h.consumo.monto ? num2(h.consumo.monto) : ''}</td>
      </tr>
      <tr>
        <td class="et">VEHICULO</td><td class="punteada">: ${esc(h.asignacion?.vehiculo)}</td>
        <td class="et">N° DE VALE</td><td class="punteada">: ${esc(h.consumo.comprobante)}</td>
        <td class="et">GALONES</td><td class="punteada">: ${h.consumo.galones ? num2(h.consumo.galones) : ''}</td>
        <td class="et" style="text-align:right">FECHA</td><td class="punteada">: ${esc(dmy(h.fecha))}</td>
      </tr>
    </table>
    <table class="grilla">
      <tr class="gris">
        <td rowspan="2" style="width:5%">N°</td><td rowspan="2" style="width:23%">NOMBRES Y APELLIDOS (USUARIO)<br>DIRECCION/OFICINA</td>
        <td rowspan="2" style="width:17%">ENTIDAD VISITADA - DISTRITO</td><td colspan="2">HORA</td><td colspan="2">KILOMETRAJE</td>
        <td rowspan="2" style="width:6%">FIRMA</td>
      </tr>
      <tr class="gris"><td>SALIDA</td><td>RETORNO</td><td>SALIDA</td><td>RETORNO</td></tr>
      ${filas
        .map((v, i) =>
          v
            ? `<tr><td>${i + 1}</td><td class="izq">${esc(v.comisionado)}${v.personal_adicional ? `<br>${esc(v.personal_adicional)}` : ''}</td>
               <td class="izq">${esc(v.destino)}</td><td>${esc(v.salida || '')}</td><td>${esc(v.retorno || '')}</td>
               <td>${esc(v.km_salida ?? '')}</td><td>${esc(v.km_retorno ?? '')}</td><td></td></tr>`
            : '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'
        )
        .join('')}
    </table>
    <table style="width:100%;margin-top:3mm;font-size:7pt">
      <tr><td style="width:10%"><b>OBSERVACIONES</b></td><td class="punteada" style="width:50%">:</td><td></td></tr>
      <tr><td colspan="2" class="punteada" style="height:10mm"></td>
          <td style="text-align:center;vertical-align:bottom">____________________________<br>FIRMA DEL CONDUCTOR</td></tr>
    </table>
  </div>`;
};

const ESTILOS_PARTE_H = `
  .pagina-h { width: 297mm; height: 210mm; padding: 5mm 5mm 3mm 5mm; font-size: 7pt; page-break-after: always; overflow: hidden; }
  .pagina-h:last-child { page-break-after: auto; }
  .datos { width: 100%; margin-top: 1mm; font-size: 7pt; }
  .datos td { padding: 0.8mm 1mm; vertical-align: top; }
  .datos td.et { font-weight: bold; white-space: nowrap; }
  .grilla { width: 100%; margin-top: 3mm; font-size: 7pt; }
  .grilla td { border: 1px solid #000; text-align: center; height: 6mm; padding: 0 1mm; }
  .grilla td.izq { text-align: left; }
  .grilla tr.gris td { background: ${GRIS}; font-weight: bold; }
`;

// Tabla de consumo + resumen por vehículo. La usan la página 2 del Parte diario y el Excel.
const tablaConsumo = (d, { excel = false } = {}) => {
  const td = (contenido, estilo = '', extra = '') => `<td ${extra} style="${estilo}">${contenido}</td>`;
  const filas = d.consumo
    .map(
      (f) => `<tr>
        ${td(esc(f.numeroVale))}${td(esc(dmy(f.fecha)))}${td(esc(f.placa))}${td(esc(f.tipo), 'text-align:center')}
        ${td(esc(f.chofer), 'text-align:left')}${td(num2(f.monto), 'text-align:right')}${td(num2(f.galones), 'text-align:right')}
        ${td(num2(f.precio), 'text-align:right')}${td(miles(f.kmSalida), 'text-align:right')}${td(miles(f.kmRetorno), 'text-align:right')}
      </tr>`
    )
    .join('');
  const subtotales = d.subtotales
    .map(
      (s) => `<tr class="neg">${td('')}${td('')}${td('')}${td(esc(s.tipo), 'text-align:center')}
        ${td('SUB TOTAL S/.', 'text-align:right')}${td(num2(s.monto), 'text-align:right')}${td(num2(s.galones), 'text-align:right')}
        ${td('')}${td('')}${td('')}</tr>`
    )
    .join('');
  const resumen = d.resumen
    .map(
      (p) =>
        p.filas
          .map(
            (r) => `<tr>${td(esc(r.placa))}${td(esc(r.chofer))}${td(esc(r.combustible))}${td(num2(r.monto), 'text-align:right')}
              ${td(r.galones ? num2(r.galones) : '', 'text-align:right')}${td(r.inicio ?? '')}${td(r.fin ?? '')}${td(r.km)}${td(Math.round(r.kmPorGalon))}</tr>`
          )
          .join('') +
        `<tr class="neg">${td('Total Parcial', 'text-align:left', 'colspan="3"')}${td(num2(p.monto), 'text-align:right')}
          ${td(num2(p.galones), 'text-align:right')}${td('')}${td('')}${td(p.km)}${td('')}</tr>`
    )
    .join('');

  return `
  <table class="consumo"${excel ? ' border="1"' : ''}>
    <tr class="gris">
      <td style="width:9%">N° DE VALE SUMI...</td><td style="width:9%">FECHA</td><td style="width:9%">PLACA</td>
      <td style="width:12%">TIPO DE COMB.</td><td style="width:23%">CHOFER</td><td>MONTO S/.</td><td>GALONES</td>
      <td>PRECIO POR GALON</td><td>KM AL SALIR</td><td>KM AL VOLVER</td>
    </tr>
    ${filas}${subtotales}
    <tr class="neg">${td('TOTAL DE VALES UTILIZADOS', 'text-align:center', 'colspan="3"')}${td(d.totales.vales, 'text-align:center')}
      ${td('TOTAL S/.', 'text-align:right')}${td(num2(d.totales.monto), 'text-align:right')}
      ${td(num2(d.totales.galones), 'text-align:right')}${td('')}${td('')}${td('')}</tr>
  </table>
  <div style="font-weight:bold;font-size:9pt;margin:6mm 0 1mm">RESUMEN MENSUAL POR VEHICULOS</div>
  <table class="consumo"${excel ? ' border="1"' : ''}>
    <tr class="gris"><td rowspan="2">PLACA</td><td rowspan="2">ASIG.</td><td rowspan="2">COMBUSTIBLE</td>
      <td colspan="2">CONSUMO EN</td><td colspan="4">KILOMETRAJE</td></tr>
    <tr class="gris"><td>S/.</td><td>GALONES</td><td>INICIO</td><td>FIN</td><td>KM</td><td>KM/Gl</td></tr>
    ${resumen}
    <tr class="neg">${td('TOTAL GENERAL', 'text-align:left', 'colspan="3"')}${td(num2(d.totalGeneral.monto), 'text-align:right')}
      ${td(num2(d.totalGeneral.galones), 'text-align:right')}${td('')}${td('')}${td(d.totalGeneral.km)}${td('')}</tr>
  </table>`;
};

const ESTILOS_CONSUMO = `
  .pagina-v { width: 210mm; padding: 5mm 5mm; font-size: 7pt; }
  .consumo { width: 100%; font-size: 7pt; }
  .consumo td { border: 1px solid #000; padding: 0.8mm 1mm; text-align: center; }
  .consumo tr.gris td { background: ${GRIS}; font-weight: bold; }
  .consumo tr.neg td { font-weight: bold; }
`;

const pdfParteDiario = async (d) => {
  const final = await PDFDocument.create();
  const agregar = async (buffer) => {
    const doc = await PDFDocument.load(buffer);
    const paginas = await final.copyPages(doc, doc.getPageIndices());
    paginas.forEach((p) => final.addPage(p));
  };

  if (d.hojas.length) {
    const html = documento(ESTILOS_PARTE_H, d.hojas.map((h) => hojaConductor(d.ambito, h)).join(''));
    await agregar(await renderPdf(html, { format: 'A4', landscape: true }));
  }
  const pagina2 = `<div class="pagina-v">${cabeceraArea(d.ambito)}
    <div style="text-align:center;font-weight:bold;font-size:13pt;margin:4mm 0 5mm">${esc(d.titulo)}</div>
    ${d.consumo.length ? tablaConsumo(d) : '<p style="text-align:center;font-size:9pt">No hay salidas registradas en el rango.</p>'}</div>`;
  await agregar(await renderPdf(documento(ESTILOS_CONSUMO, pagina2), { format: 'A4' }));
  return Buffer.from(await final.save());
};

// Excel: tabla HTML que Excel abre como hoja (igual que Excel/combustible.php).
const excelCombustible = (d) => `﻿<html><head><meta charset="utf-8"><style>${ESTILOS_CONSUMO}</style></head><body>
  <table><tr><td colspan="10" style="text-align:center;font-weight:bold">${esc(nombreAmbito(d.ambito))}</td></tr>
  <tr><td colspan="10" style="text-align:center;font-weight:bold;font-size:14px">${esc(d.titulo)}</td></tr><tr><td colspan="10"></td></tr></table>
  ${tablaConsumo(d, { excel: true })}</body></html>`;


// ===================== ANEXOS DE COMBUSTIBLE (directiva) =====================
const num3 = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const soles = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const precioGl = (n) => (n == null ? '' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }));
const PEND = '<span class="pend">PENDIENTE</span>';

const ESTILOS_ANEXOS = `
  .anexo { width: 210mm; min-height: 297mm; padding: 8mm 9mm 6mm; font-size: 7pt; page-break-after: always; position: relative; }
  .anexo:last-child { page-break-after: auto; }
  .anexo h1 { text-align: center; font-size: 11pt; margin: 2mm 0 0; text-decoration: underline; }
  .anexo h2 { text-align: center; font-size: 11pt; margin: 3mm 0 4mm; text-decoration: underline; }
  .marco { border: 1px solid #000; padding: 3mm 3mm 5mm; }
  .marco h3 { text-align: center; font-size: 8.5pt; margin: 1mm 0 2mm; text-decoration: underline; }
  .rotulo { width: 95mm; margin: 0 auto 1.5mm; text-align: center; }
  .rotulo .valor { border-bottom: 1px dashed #555; font-weight: bold; font-size: 8pt; min-height: 4mm; }
  .rotulo .cap { font-size: 6pt; color: #555; font-weight: bold; }
  .anx { width: 100%; border-collapse: collapse; margin-top: 2mm; }
  .anx td { border: 1px solid #000; padding: 0.9mm 1mm; text-align: center; height: 5.2mm; }
  .anx tr.cab td { background: #c8c8c8; font-weight: bold; font-size: 6.3pt; }
  .anx td.izq { text-align: left; }
  .anx td.der { text-align: right; }
  .anx tr.tot td { font-weight: bold; }
  .anx td.sin { border: none; }
  .anx small { font-size: 5.5pt; color: #444; }
  .pend { color: #c62828; font-weight: bold; font-size: 5.5pt; }
  .nota { font-size: 6.5pt; color: #c62828; margin-top: 2mm; }
  .vacio { text-align: center; font-size: 9pt; margin-top: 20mm; }
  `;

const rotulo = (valor, caption) => `<div class="rotulo"><div class="valor">${esc(valor)}</div><div class="cap">${caption}</div></div>`;

const tablaVehiculos = (vehiculos, totales) => {
  const filas = vehiculos
    .map(
      (r) => `<tr><td>${esc(r.placa)}</td><td>${esc(r.sede)}</td><td>${esc(r.combustible)}</td>
        <td class="der">${num3(r.galones)}</td><td class="der">${r.pendientes && !r.monto ? PEND : soles(r.monto)}</td>
        <td class="der">${r.km != null ? miles(r.km) : ''}</td><td>${r.inicio != null ? miles(r.inicio) : ''}</td>
        <td>${r.fin != null ? miles(r.fin) : ''}</td><td>${r.rendimiento != null ? r.rendimiento.toFixed(2) : ''}</td></tr>`
    )
    .join('');
  const relleno = '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 5 - vehiculos.length));
  return `<table class="anx">
    <tr class="cab"><td style="width:11%">Placa de</td><td style="width:19%">Sede central</td><td style="width:12%">Tipo de</td>
      <td colspan="2">Cantidad</td><td style="width:10%">Km.</td><td colspan="2">Lectura del Odómetro</td><td style="width:10%">Rendimiento</td></tr>
    <tr class="cab"><td>Rodaje</td><td>Órgano desconcentrado</td><td>Combustible</td><td style="width:10%">Galones</td><td style="width:11%">S/</td>
      <td>Recorridos</td><td style="width:9%">Km. Inicio</td><td style="width:9%">Km. Final</td><td>Km./Gl.</td></tr>
    ${filas}${relleno}
    <tr class="tot"><td class="izq" colspan="3">TOTAL</td><td class="der">${num3(totales.galones)}</td><td class="der">S/ ${soles(totales.monto)}</td>
      <td class="sin" colspan="4"></td></tr>
  </table>`;
};

const hojaAnexo7 = (ambito, h) => {
  const filas = h.vales
    .map(
      (v) => `<tr><td>${esc(v.vale_numero)}${v.origen === 'COMPROBANTE' ? '<br><small>Comprobante</small>' : v.credito ? `<br><small style="white-space:nowrap">Créd. ${esc(v.credito)}</small>` : ''}</td><td>${esc(dmy(v.fecha))}</td>
        <td>${esc(v.placa)}</td><td>${esc(v.producto)}</td><td class="izq">${esc(v.chofer)}</td><td>${esc(v.oficina_apoya || '')}</td>
        <td class="der">${num3(v.galones)}</td><td class="der">${v.registrado ? soles(v.monto) : PEND}</td>
        <td class="der">${precioGl(v.precio)}</td><td>${v.km_salida != null ? miles(v.km_salida) : ''}</td><td></td></tr>`
    )
    .join('');
  const relleno = '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 10 - h.vales.length));
  const pendientes = h.vales.filter((v) => !v.registrado).length;
  return `<div class="anexo">
    ${cabeceraArea(ambito)}
    <h1>Anexo Nº 7</h1>
    <h2>CONTROL DEL ABASTECIMIENTO DE COMBUSTIBLE</h2>
    <div class="marco">
      <h3>REPORTE MENSUAL DE CONSUMO DE COMBUSTIBLE</h3>
      ${rotulo(h.tipo, 'TIPO DE COMBUSTIBLE')}${rotulo(h.mesNombre, 'MES - AÑO')}
      <table class="anx">
        <tr class="cab"><td style="width:11%">Nº de Vale</td><td style="width:8%">Fecha</td><td style="width:8%">Placa</td>
          <td style="width:9%">Tipo de Comb.</td><td style="width:13%">Chofer</td><td style="width:10%">Oficina que Apoya</td>
          <td style="width:7%">Galones</td><td style="width:8%">Monto S/.</td><td style="width:6%">Precio por Gl.</td>
          <td style="width:7%">Lectura del km. al abastecer</td><td>Firma del chofer</td></tr>
        ${filas}${relleno}
        <tr class="tot"><td class="sin" colspan="2"></td><td colspan="3" class="der">Total de vales utilizados</td><td>${h.totalVales}</td>
          <td class="der">${num3(h.totales.galones)}</td><td class="der" style="white-space:nowrap;font-size:6.3pt">S/ ${soles(h.totales.monto)}</td><td class="sin" colspan="3"></td></tr>
      </table>
      ${pendientes ? `<div class="nota">${pendientes} vale(s) sin vale de crédito registrado: su monto no suma al total.</div>` : ''}
      <h3 style="margin-top:6mm">CONSUMO MENSUAL POR VEHÍCULO</h3>
      ${rotulo(h.tipo, 'TIPO DE COMBUSTIBLE')}${rotulo(h.mesNombre, 'MES - AÑO')}
      ${tablaVehiculos(h.vehiculos, h.totalesVehiculos)}
    </div>
  </div>`;
};

const hojaAnexo8 = (ambito, h) => `<div class="anexo">
    ${cabeceraArea(ambito)}
    <h1>Anexo Nº 8</h1>
    <h2>CONTROL DEL ABASTECIMIENTO DE COMBUSTIBLE CONSOLIDADO</h2>
    <div class="marco" style="padding-top:5mm">
      <h3>CONTROL DEL ABASTECIMIENTO DE COMBUSTIBLE CONSOLIDADO</h3>
      ${rotulo(h.mesNombre, 'MES - AÑO')}
      ${tablaVehiculos(h.vehiculos, h.totales)}
    </div>
  </div>`;

const hojaVacia = (ambito, titulo, periodo) => `<div class="anexo">${cabeceraArea(ambito)}<h2>${esc(titulo)}</h2>
  <p class="vacio">No hay vales de combustible en el período ${esc(periodo)}.</p></div>`;

// Un Anexo N° 7 seguido de un Anexo N° 8 para todo el rango, en un solo PDF.
const pdfAnexosCombustible = async (d) => {
  const cuerpo = d.hayDatos
    ? hojaAnexo7(d.ambito, d.anexo7) + hojaAnexo8(d.ambito, d.anexo8)
    : hojaVacia(d.ambito, 'CONTROL DEL ABASTECIMIENTO DE COMBUSTIBLE', d.periodo);
  return renderPdf(documento(ESTILOS_ANEXOS, cuerpo), { format: 'A4' });
};

module.exports = { pdfPapeleta, pdfVale, pdfParteDiario, excelCombustible, pdfAnexosCombustible, diaComision, fechaLarga };
