// Paste into Extensions > Apps Script in your Google Sheet.
// Tabs are created automatically: "Sets" and "Sessions".

const SET_COLS = ["id", "date", "exercise", "user", "weight_kg", "reps", "extra", "created_at"];
const SESSION_COLS = ["date", "attendees"];

function sheet_(name, cols) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(cols); sh.setFrozenRows(1); }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Dates are stored as plain text so Sheets doesn't reformat them.
function rows_(sh) {
  const v = sh.getDataRange().getDisplayValues();
  return v.slice(1);
}

function doGet(e) {
  try {
    const date = e.parameter.date;
    const sets = rows_(sheet_("Sets", SET_COLS))
      .filter(r => r[1] === date)
      .map(r => ({ id: r[0], date: r[1], exercise: r[2], user: r[3], weight: Number(r[4]), reps: Number(r[5]), extra: r[6] }));
    const sess = rows_(sheet_("Sessions", SESSION_COLS)).find(r => r[0] === date);
    return json_({ sets: sets, attendees: sess ? JSON.parse(sess[1]) : null });
  } catch (err) { return json_({ error: String(err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === "addSet") {
      const sh = sheet_("Sets", SET_COLS);
      sh.getRange(sh.getLastRow() + 1, 1, 1, SET_COLS.length)
        .setNumberFormat("@")
        .setValues([[b.id, b.date, b.exercise, b.user, b.weight, b.reps, b.extra || "", new Date().toISOString()]]);
      sh.getRange(sh.getLastRow(), 5, 1, 2).setNumberFormat("0.##"); // weight, reps as numbers
    } else if (b.action === "deleteSet") {
      const sh = sheet_("Sets", SET_COLS);
      const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().flat();
      const i = ids.indexOf(b.id);
      if (i > 0) sh.deleteRow(i + 1);
    } else if (b.action === "attendees") {
      const sh = sheet_("Sessions", SESSION_COLS);
      const dates = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().flat();
      const i = dates.indexOf(b.date);
      const val = JSON.stringify(b.users);
      if (i > 0) sh.getRange(i + 1, 2).setNumberFormat("@").setValue(val);
      else { const r = sh.getLastRow() + 1; sh.getRange(r, 1, 1, 2).setNumberFormat("@").setValues([[b.date, val]]); }
    }
    return json_({ ok: true });
  } catch (err) { return json_({ error: String(err) }); }
  finally { lock.releaseLock(); }
}
