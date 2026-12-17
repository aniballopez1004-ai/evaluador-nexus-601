/**
 * Google Apps Script — Sincronización Bidireccional con Google Sheets (Nexus 601)
 * Guarda automáticamente cada evaluación remota (doPost) y permite al Panel Admin
 * descargar todas las respuestas en vivo desde cualquier dispositivo (doGet).
 *
 * Pasos de instalación (2 minutos):
 * 1. Crea o abre un Google Sheet -> menú Extensiones -> Apps Script.
 * 2. Borra el contenido, pega TODO este código y guarda (Ctrl+S).
 * 3. Haz clic en "Implementar" -> "Nueva implementación" -> tipo "Aplicación web".
 *    - Ejecutar como: "Yo"
 *    - Quién tiene acceso: "Cualquier persona"
 * 4. Autoriza los permisos, copia la URL terminada en /exec y compártela/pégala en data.js (DEFAULT_WEBHOOK_URL).
 */

var SHEET_NAME = 'Respuestas_App';

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    var headers = ['Timestamp', 'ID', 'Nombre', 'Rol', 'Area'];
    ['C1', 'C2', 'C3', 'C4'].forEach(function (c) {
      for (var i = 1; i <= 10; i++) headers.push(c + '_Crit' + i);
      headers.push(c + '_Atributos', c + '_Comentario');
    });
    headers.push('Raw_JSON');
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    var sheet = getOrCreateSheet_();
    var rawText = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(rawText);

    // Evitar duplicados por ID si ya existe la fila
    var id = data.id || ('eval_' + new Date().getTime());
    data.id = id;
    if (sheet.getLastRow() > 1) {
      var existingIds = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
      for (var r = 0; r < existingIds.length; r++) {
        if (String(existingIds[r][0]) === String(id)) {
          return ContentService.createTextOutput(JSON.stringify({ ok: true, duplicate: true }))
            .setMimeType(ContentService.MimeType.JSON);
        }
      }
    }

    var row = [
      data.timestamp || new Date().toISOString(),
      id,
      (data.evaluator && data.evaluator.name) || '',
      (data.evaluator && data.evaluator.role) || '',
      (data.evaluator && data.evaluator.area) || ''
    ];

    ['d1', 'd2', 'd3', 'd4'].forEach(function (d) {
      var rt = (data.ratings && data.ratings[d]) || {};
      for (var i = 1; i <= 10; i++) row.push(rt['c' + i] !== undefined ? rt['c' + i] : '');
      row.push(((data.attributes && data.attributes[d]) || []).join(' | '));
      row.push((data.comments && data.comments[d]) || '');
    });

    row.push(JSON.stringify(data));
    sheet.appendRow(row);

    return ContentService.createTextOutput(JSON.stringify({ ok: true, id: id }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  try {
    var sheet = getOrCreateSheet_();
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var records = [];

    if (lastRow > 1) {
      var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      var jsonColIdx = headers.indexOf('Raw_JSON');
      var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

      for (var r = 0; r < values.length; r++) {
        var row = values[r];
        if (jsonColIdx >= 0 && row[jsonColIdx]) {
          try {
            var parsed = JSON.parse(String(row[jsonColIdx]));
            if (parsed && parsed.id && parsed.evaluator && parsed.ratings) {
              records.push(parsed);
              continue;
            }
          } catch (ignore) {}
        }
        // Fallback: reconstruir registro desde las columnas si se editó manualmente en Sheets
        var rec = {
          id: String(row[1] || ('sheet_row_' + (r + 2))),
          timestamp: row[0] ? new Date(row[0]).toISOString() : new Date().toISOString(),
          source: 'Google Sheets',
          evaluator: {
            name: String(row[2] || 'Evaluador'),
            role: String(row[3] || 'Estudiante'),
            area: String(row[4] || '')
          },
          ratings: { d1: {}, d2: {}, d3: {}, d4: {} },
          attributes: { d1: [], d2: [], d3: [], d4: [] },
          comments: { d1: '', d2: '', d3: '', d4: '' }
        };
        var col = 5;
        ['d1', 'd2', 'd3', 'd4'].forEach(function (d) {
          for (var i = 1; i <= 10; i++) {
            var num = Number(row[col++]);
            if (!isNaN(num)) rec.ratings[d]['c' + i] = num;
          }
          var attrs = String(row[col++] || '').trim();
          rec.attributes[d] = attrs ? attrs.split(' | ').filter(Boolean) : [];
          rec.comments[d] = String(row[col++] || '');
        });
        records.push(rec);
      }
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true, count: records.length, records: records }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.toString(), records: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
