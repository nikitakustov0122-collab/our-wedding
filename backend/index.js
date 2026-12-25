const maxVideo = 25 * 1024 * 1024;
const maxBody = maxVideo + 20 * 1024;
const keyDigest = '5744bf3fe9625ab429806fa248a9f65e2697cbf83d8d5f512947677c3917617c';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const headers = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
const json = (body,status=200) => Response.json(body,{status,headers});
const error = (message,status=400) => json({message}, status);
const extensions = {'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'};
function nonempty(value,limit) { return typeof value === 'string' && value.trim().length > 0 && value.length <= limit; }

async function accept(request,env) {
  if (request.method !== 'POST') return error('Метод недоступен.',405);
  if (request.headers.get('Origin') !== env.PAGES_ORIGIN) return error('Открой форму приглашения.',403);
  const bytes = Number(request.headers.get('Content-Length'));
  if (!bytes || bytes > maxBody) return error('Файл слишком большой.',413);
  if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data;')) return error('Неверный формат.',415);
  const form = await request.formData();
  const id = form.get('id'), category = form.get('category'), name = form.get('guest');
  if (!uuid.test(id) || !nonempty(name,120) || !['survey','wish','video'].includes(category)) return error('Проверь имя и поля формы.');
  const payload = {guest:name.trim()};
  const text = field => String(form.get(field) || '').trim();
  let video = null;
  if (category === 'survey') {
    for (const [field,options] of Object.entries({
      transport:['На своей машине','Такси Марсель','Пока не знаю'],
      night:['Да, гуляем до утра!','Нет, буду спать дома'],
      toast:['Готовлю речь века!','Поздравлю молодожёнов лично']
    })) {
      payload[field] = text(field);
      if (!options.includes(payload[field])) return error('Проверь обязательные ответы.');
    }
    payload.drinks = [...new Set(form.getAll('drinks'))];
    if (payload.drinks.some(d => !['Игристое','Белое вино','Красное вино','Сидр','Безалкогольное'].includes(d))) return error('Проверь выбранные напитки.');
    for (const field of ['drinkNote','allergy']) {
      payload[field] = text(field);
      if (payload[field].length > 4000) return error('Сократи ответ до 4000 символов.');
    }
    if (form.get('games') !== 'on' || form.get('quiet') !== 'on') return error('Подтверди обе договорённости.');
    payload.games = payload.quiet = true;
  } else if (category === 'wish') {
    if (!nonempty(form.get('wish'),4000)) return error('Напиши пожелание длиной до 4000 символов.');
    payload.wish = text('wish');
  } else {
    video = form.get('video');
    if (!video || !extensions[video.type] || !video.size || video.size > maxVideo) return error('Выбери MP4, MOV или WebM размером до 25 МБ.');
    const sig = new Uint8Array(await video.slice(0,12).arrayBuffer());
    const webm = sig[0]===0x1a && sig[1]===0x45 && sig[2]===0xdf && sig[3]===0xa3;
    const atom = String.fromCharCode(...sig.slice(4,8));
    if (video.type === 'video/webm' ? !webm : !['ftyp','moov','mdat','wide','free'].includes(atom)) return error('Не удалось распознать формат видео.');
  }
  const created = new Date().toISOString();
  // A conditional insert atomically reserves space for the pending private upload.
  await env.DB.prepare('INSERT OR IGNORE INTO guest_messages(id,category,payload,created,media_type,media_size,exported) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM guest_messages WHERE exported < 1) < 4000 AND (SELECT COALESCE(SUM(media_size),0) FROM guest_messages WHERE exported < 1) + ? <= 5368709120')
    .bind(id,category,JSON.stringify(payload),created,video?.type||null,video?.size||0,video?-1:0,video?.size||0).run();
  const row = await env.DB.prepare('SELECT category,exported,media_type,media_size,payload FROM guest_messages WHERE id=?').bind(id).first();
  if (!row) return error('Сейчас не получается принять ответ. Напиши нам в Telegram.',503);
  if (row.category !== category || row.media_size !== (video?.size || 0) || (row.exported < 1 && row.payload !== JSON.stringify(payload))) return error('Данные изменились. Открой форму ещё раз.',409);
  if (video && row.exported === -1) {
    await env.BUCKET.put('greetings/'+id,video.stream(),{httpMetadata:{contentType:video.type},onlyIf:{etagDoesNotMatch:'*'}});
    await env.DB.prepare('UPDATE guest_messages SET exported=0 WHERE id=? AND exported=-1').bind(id).run();
  }
  return json({saved:true});
}
async function sync(request,env,url) {
  const credential = request.headers.get('Authorization') || '';
  if (!credential.startsWith('Bearer ') || credential.length > 200) return error('Нет доступа.',403);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(credential.slice(7))));
  if (Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('') !== keyDigest) return error('Нет доступа.',403);
  if (url.pathname === '/api/sync' && request.method === 'GET') {
    const {results} = await env.DB.prepare('SELECT id,category,payload,created,media_type FROM guest_messages WHERE exported=0 ORDER BY created LIMIT 8').all();
    return json({items:results.map(r=>({...r,payload:JSON.parse(r.payload)}))});
  }
  const id = url.pathname.split('/')[3];
  if (!uuid.test(id)) return error('Не найдено.',404);
  if (request.method === 'GET') {
    const media = await env.BUCKET.get('greetings/'+id);
    return media ? new Response(media.body,{headers:{...headers,'Content-Type':media.httpMetadata.contentType}}) : error('Не найдено.',404);
  }
  if (request.method === 'POST') {
    const row = await env.DB.prepare('SELECT category,exported FROM guest_messages WHERE id=?').bind(id).first();
    if (!row || row.exported < 0) return error('Не найдено.',404);
    // Keep an idempotency receipt after Drive and Sheets have received the data.
    await env.DB.prepare("UPDATE guest_messages SET exported=1,payload='{}' WHERE id=?").bind(id).run();
    if(row.category === 'video') await env.BUCKET.delete('greetings/'+id);
    return json({done:true});
  }
  return error('Метод недоступен.',405);
}
export default {async fetch(request,env) {
  const url = new URL(request.url);
  try {
    if (url.pathname === '/api/guest') {
      if (request.headers.get('Origin') !== env.PAGES_ORIGIN) return error('Нет доступа.',403);
      const response = request.method === 'OPTIONS' ? new Response(null,{status:204}) : await accept(request,env);
      response.headers.set('Access-Control-Allow-Origin',env.PAGES_ORIGIN);
      response.headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
      response.headers.set('Vary','Origin');
      return response;
    }
    if (url.pathname === '/api/sync' || url.pathname.startsWith('/api/sync/')) return await sync(request,env,url);
    if (url.pathname.startsWith('/api/')) return error('Не найдено.',404);
    return error('Не найдено.',404);
  } catch { return error('Не удалось завершить отправку. Попробуй ещё раз.',503); }
}};
