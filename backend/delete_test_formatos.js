const mysql = require('mysql2/promise');

(async () => {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: '',
      database: 'comisiones_db'
    });

    const numeros = ['001-CRAF-2026', '015-EEAR-2026', '016-DKT-2026', '014-EEAR-2026'];

    for (const numero of numeros) {
      const [rows] = await conn.query('SELECT id FROM formato_emisiones WHERE numero_documento = ?', [numero]);
      if (rows.length > 0) {
        const id = rows[0].id;
        // Eliminar detalles primero (FK constraint)
        await conn.query('DELETE FROM formato_emisiones_detalles WHERE formato_emision_id = ?', [id]);
        // Eliminar formato
        await conn.query('DELETE FROM formato_emisiones WHERE id = ?', [id]);
        console.log(`✅ Eliminado: ${numero} (ID: ${id})`);
      } else {
        console.log(`❌ No encontrado: ${numero}`);
      }
    }

    console.log('\n✅ Eliminacion completada');
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    if (conn) await conn.end();
  }
})();
