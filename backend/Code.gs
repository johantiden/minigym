// Google Apps Script backend for Minigym.
// Paste into Extensions > Apps Script in your Google Sheet.
//
// Setup instructions:
// 1. In Extensions > Apps Script, paste this file.
// 2. (Optional but recommended) In Project Settings (gear icon) > Script Properties,
//    add a property named TOKEN and set its value to your shared family passphrase.
// 3. Click Deploy > New deployment > Select type: Web app.
//    - Execute as: Me
//    - Who has access: Anyone
// 4. Copy the Web app URL (ends with /exec) and paste it into the Minigym app settings.
//
// NOTE: Whenever you edit this script in Apps Script, you MUST create a new version:
// Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.

const SET_COLS = ["id", "date", "exercise", "user", "weight_kg", "reps", "extra", "created_at"];
const SESSION_COLS = ["date", "attendees"];
const EXERCISE_COLS = ["name"];
const DEFAULT_EXERCISES = [
  "Walking Lunges",
  "Lateral Raises",
  "Romanian Deadlift",
  "Pistol Squats"
];

function sheet_(name, cols, initialRows) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight("bold");
    if (initialRows && initialRows.length) {
      sh.getRange(2, 1, initialRows.length, cols.length)
        .setNumberFormat("@")
        .setValues(initialRows);
    }
  }
  return sh;
}

function getExercises_() {
  const sh = sheet_("Exercises", EXERCISE_COLS, DEFAULT_EXERCISES.map(e => [e]));
  const rows = rows_(sh);
  const list = rows.map(r => String(r[0] || "").trim()).filter(Boolean);
  return list.length ? list : DEFAULT_EXERCISES;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Convert various date formats or Date objects from Sheets into "YYYY-MM-DD"
function dateStr_(d) {
  if (d instanceof Date) {
    return Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(d || "").trim();
}

// Safely parse numbers from sheet cells regardless of locale (e.g. "12,5" vs 12.5)
function num_(v) {
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  if (!v) return 0;
  const n = Number(String(v).trim().replace(",", "."));
  return isNaN(n) ? 0 : n;
}

function rows_(sh) {
  const v = sh.getDataRange().getValues();
  return v.slice(1);
}

// Verify passphrase against Script Properties TOKEN
function checkAuth_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty("TOKEN");
  if (!expected) return true; // If no TOKEN is set in Script Properties, allow requests
  return Boolean(token && String(token).trim() === expected.trim());
}

function doGet(e) {
  try {
    const token = e && e.parameter && e.parameter.token;
    if (!checkAuth_(token)) {
      return json_({ error: "Unauthorized" });
    }

    const date = e && e.parameter && e.parameter.date;
    if (!date) {
      return json_({ error: "Missing date parameter" });
    }

    const sets = rows_(sheet_("Sets", SET_COLS))
      .filter(r => dateStr_(r[1]) === date)
      .map(r => ({
        id: String(r[0]),
        date: dateStr_(r[1]),
        exercise: String(r[2]),
        user: String(r[3]),
        weight: num_(r[4]),
        reps: num_(r[5]),
        extra: String(r[6] || "")
      }));

    const sess = rows_(sheet_("Sessions", SESSION_COLS)).find(r => dateStr_(r[0]) === date);
    let attendees = null;
    if (sess && sess[1]) {
      try {
        attendees = JSON.parse(sess[1]);
      } catch (_) {
        attendees = null;
      }
    }

    const exercises = getExercises_();
    return json_({ sets: sets, attendees: attendees, exercises: exercises });
  } catch (err) {
    return json_({ error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(10000);
    if (!locked) return json_({ error: "Server busy (lock timeout)" });

    if (!e || !e.postData || !e.postData.contents) {
      return json_({ error: "Missing post body" });
    }

    const b = JSON.parse(e.postData.contents);
    if (!checkAuth_(b.token)) {
      return json_({ error: "Unauthorized" });
    }

    if (b.action === "addSet") {
      const sh = sheet_("Sets", SET_COLS);
      const row = sh.getLastRow() + 1;
      sh.getRange(row, 1, 1, SET_COLS.length)
        .setNumberFormats([["@", "@", "@", "@", "General", "0", "@", "@"]])
        .setValues([[
          String(b.id),
          String(b.date),
          String(b.exercise),
          String(b.user),
          num_(b.weight),
          Math.round(num_(b.reps)),
          String(b.extra || ""),
          new Date().toISOString()
        ]]);
    } else if (b.action === "deleteSet") {
      const sh = sheet_("Sets", SET_COLS);
      const lastRow = sh.getLastRow();
      if (lastRow > 1) {
        const ids = sh.getRange(1, 1, lastRow, 1).getValues().flat().map(String);
        const i = ids.indexOf(String(b.id));
        if (i > 0) sh.deleteRow(i + 1);
      }
    } else if (b.action === "attendees") {
      const sh = sheet_("Sessions", SESSION_COLS);
      const lastRow = sh.getLastRow();
      let i = -1;
      if (lastRow > 1) {
        const dates = sh.getRange(1, 1, lastRow, 1).getValues().flat().map(dateStr_);
        i = dates.indexOf(dateStr_(b.date));
      }
      const val = JSON.stringify(b.users || []);
      if (i > 0) {
        sh.getRange(i + 1, 2).setNumberFormat("@").setValue(val);
      } else {
        const r = sh.getLastRow() + 1;
        sh.getRange(r, 1, 1, 2).setNumberFormat("@").setValues([[dateStr_(b.date), val]]);
      }
    } else {
      return json_({ error: "Unknown action" });
    }

    return json_({ ok: true });
  } catch (err) {
    return json_({ error: String(err) });
  } finally {
    if (locked) {
      try {
        lock.releaseLock();
      } catch (_) {}
    }
  }
}
