// Code.gs - Google Apps Script for Kad Nikah

const SPREADSHEET_ID = '1mqMOcEKDM67WYQQL76Q8xaVPzJX1yn7hcz7g_Ou5eWc';

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function readText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= maxLength ? text : null;
}

function sheetText(text) {
  // Apps Script interprets strings starting with = as formulas.
  return /^[=+@'-]/.test(text) ? "'" + text : text;
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonResponse({ success: false, message: 'Invalid submission' });
  }

  const name = readText(data && data.name, 100);
  if (!name) return jsonResponse({ success: false, message: 'Invalid name' });

  let sheetName, headers, values;
  if (data.type === 'guestbook') {
    const comment = readText(data.comment, 1000);
    if (!comment) return jsonResponse({ success: false, message: 'Invalid comment' });
    sheetName = 'Ucapan';
    headers = ['Timestamp', 'Name', 'Comment'];
    values = [sheetText(name), sheetText(comment)];
  } else if (data.type === 'rsvp') {
    if (data.status !== 'HADIR' && data.status !== 'TIDAK HADIR') {
      return jsonResponse({ success: false, message: 'Invalid RSVP status' });
    }
    const attending = data.status === 'HADIR';
    const countText = typeof data.count === 'number' || typeof data.count === 'string' ? String(data.count) : '';
    if (attending && !/^(?:[1-9]|10)$/.test(countText)) {
      return jsonResponse({ success: false, message: 'Invalid guest count' });
    }
    sheetName = 'RSVP';
    headers = ['Timestamp', 'Name', 'Bilangan', 'Status'];
    values = [sheetText(name), attending ? Number(countText) : 0, data.status];
  } else {
    return jsonResponse({ success: false, message: 'Invalid type' });
  }

  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(10000);
    if (!locked) return jsonResponse({ success: false, message: 'Please try again' });

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
    if (sheet.getLastRow() === 0) sheet.appendRow(headers);
    sheet.appendRow([new Date(), ...values]);
    SpreadsheetApp.flush();
    return jsonResponse({ success: true });
  } catch (err) {
    Logger.log('Submission failed: ' + err.message);
    return jsonResponse({ success: false, message: 'Unable to save submission' });
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doGet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName('Ucapan');
  const rows = sheet ? sheet.getLastRow() - 1 : 0;
  if (rows <= 0) return jsonResponse([]);

  const messages = sheet.getRange(2, 2, rows, 2).getDisplayValues()
    .reverse()
    .filter(([name]) => name)
    .map(([name, comment]) => ({ name, comment }));
  return jsonResponse(messages);
}
