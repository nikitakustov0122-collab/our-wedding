// Создай отдельный проект в https://script.google.com/home/projects/create.
// Вставь этот код, выбери connectWedding и нажми «Выполнить» один раз.
// Работай из аккаунта владельца таблицы. Файл ключа должен оставаться личным.
const SITE = 'https://nastya-nikita-june-28.neki22.chatgpt.site';
const SHEET = '1a802c-7Ei3T_2C3GKB2ziuNxFiiEhhSMoKwTezlMEwc';
const FOLDER = '1KVfIvOM-APgMmycx8bw6GTauA5q-D8xr';
const KEY_FILE = '1w6wbgRMFDMlH2zx5zK0PWAtdwQnHsq3_';
const COLUMNS = ['ID', 'Получено (МСК)', 'Имя и фамилия', 'Тип ответа', 'Транспорт', 'Напитки', 'Ограничения по напиткам', 'Аллергии и продукты', 'Ночёвка', 'Тост', 'Конкурсы', 'Тишина после 22:00', 'Пожелание', 'Файл в Google Диске'];

function connectWedding() {
  syncWedding();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'syncWedding')) {
    ScriptApp.newTrigger('syncWedding').timeBased().everyMinutes(5).create();
  }
}
function syncWedding() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1500)) return;
  try {
    const secret = DriveApp.getFileById(KEY_FILE).getBlob().getDataAsString().trim();
    const folder = DriveApp.getFolderById(FOLDER);
    const doc = SpreadsheetApp.openById(SHEET);
    const sheet = doc.getSheetByName('Ответы гостей') || doc.insertSheet('Ответы гостей');
    if (!sheet.getLastRow()) {
      sheet.appendRow(COLUMNS);
      sheet.setFrozenRows(1);
    }
    const api = (path, method) => {
      const result = UrlFetchApp.fetch(SITE + '/api/sync' + path, {
        method:method || 'get', headers:{Authorization:'Bearer '+secret}, muteHttpExceptions:true
      });
      if (result.getResponseCode() !== 200) throw new Error('Сайт вернул код ' + result.getResponseCode());
      return result;
    };
    const items = JSON.parse(api('').getContentText()).items;
    items.forEach(item => {
      const existing = sheet.getRange(1,1,sheet.getLastRow(),1).createTextFinder(item.id).matchEntireCell(true).findNext();
      if (!existing) {
        const p = item.payload;
        let url = '';
        if (item.category !== 'survey') {
          const ext = item.category === 'wish' ? 'txt' : {'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'}[item.media_type];
          const filename = p.guest.replace(/[\\/\n\r]/g,' ') + ' · ' + item.id + '.' + ext;
          const matches = folder.getFilesByName(filename);
          let file;
          if (matches.hasNext()) file = matches.next();
          else if (item.category === 'wish') file = folder.createFile(filename,p.wish,MimeType.PLAIN_TEXT);
          else file = folder.createFile(api('/'+item.id).getBlob().setContentType(item.media_type).setName(filename));
          url = file.getUrl();
        }
        const row = [item.id,Utilities.formatDate(new Date(item.created),'Europe/Moscow','dd.MM.yyyy HH:mm'),
          p.guest,{survey:'Буду на свадьбе',wish:'Пожелание',video:'Видеопоздравление'}[item.category],
          p.transport,(p.drinks||[]).join(', '),p.drinkNote,p.allergy,p.night,p.toast,p.games?'Да':'',p.quiet?'Да':'',p.wish,url];
        sheet.appendRow(row.map(value => {
          const s = String(value || '');
          return /^[\s]*[=+@-]/.test(s) ? "'" + s : s;
        }));
        SpreadsheetApp.flush();
      }
      api('/'+item.id,'post');
    });
  } finally { lock.releaseLock(); }
}
