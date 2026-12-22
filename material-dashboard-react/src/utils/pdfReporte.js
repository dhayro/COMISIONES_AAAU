// Maquetación común de los reportes en PDF (jsPDF): márgenes, ajuste de texto y saltos de página.
// jsPDF no parte los textos largos por sí solo; sin esto se salen de la hoja.
export const MARGEN_PDF = { left: 14, right: 14, top: 15, bottom: 18 };

export const crearMaquetador = (doc) => {
  const anchoPagina = doc.internal.pageSize.getWidth();
  const altoPagina = doc.internal.pageSize.getHeight();
  const anchoUtil = anchoPagina - MARGEN_PDF.left - MARGEN_PDF.right;
  const limiteInferior = altoPagina - MARGEN_PDF.bottom;

  // Pasa a una hoja nueva si lo que viene no entra. Devuelve la posición donde escribir.
  const asegurarEspacio = (y, alto) => {
    if (y + alto <= limiteInferior || y <= MARGEN_PDF.top) return y;
    doc.addPage();
    return MARGEN_PDF.top;
  };

  // Divide según la fuente y el tamaño activos en ese momento.
  const dividir = (texto) =>
    doc.splitTextToSize(
      String(texto ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/\t/g, ' ')
        .trim(),
      // jsPDF mide hasta un 1 % menos de lo que se imprime; se deja holgura para no pasar el margen
      anchoUtil * 0.98
    );

  // Escribe dentro de los márgenes, en las líneas que hagan falta. Devuelve la siguiente posición.
  const escribir = (texto, y, interlineado = 4) => {
    let posicion = y;
    dividir(texto).forEach((linea) => {
      posicion = asegurarEspacio(posicion, 0);
      doc.text(linea, MARGEN_PDF.left, posicion);
      posicion += interlineado;
    });
    return posicion;
  };

  const numerarPaginas = () => {
    const total = doc.getNumberOfPages();
    doc.setFont(undefined, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    for (let i = 1; i <= total; i += 1) {
      doc.setPage(i);
      doc.text(`Página ${i} de ${total}`, anchoPagina / 2, altoPagina - 10, { align: 'center' });
    }
  };

  return { asegurarEspacio, dividir, escribir, numerarPaginas };
};
