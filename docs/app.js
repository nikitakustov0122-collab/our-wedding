'use strict';

const $ = selector => document.querySelector(selector);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const guestKey = 'wedding-guest-name';
function readGuest() {
  try { return sessionStorage.getItem(guestKey) || ''; } catch { return ''; }
}

const smallScreen = matchMedia('(max-width: 720px)');
function motionEnabled() {
  return !reducedMotion.matches || getMusicSetting('wedding-motion') === 'on';
}
function setMotion() {
  document.documentElement.classList.toggle('motion-off', !motionEnabled());
}
setMotion();
const motionButton = document.createElement('button');
motionButton.className = 'motion-choice';
document.body.append(motionButton);
function refreshChoice() {
  setMotion();
  motionButton.hidden = !reducedMotion.matches;
  motionButton.textContent = motionEnabled() ? 'Уменьшить движение' : 'Включить анимацию';
}
motionButton.onclick = () => {
  rememberMusic('wedding-motion', motionEnabled() ? 'off' : 'on');
  refreshChoice();
  window.dispatchEvent(new Event('resize'));
};
reducedMotion.addEventListener('change', refreshChoice);
refreshChoice();

if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('observe');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -2%', threshold: 0.035 });
  document.querySelectorAll('.reveal').forEach(section => observer.observe(section));
}

const agenda = $('.agenda');
if (agenda) {
  const trail = $('#trail');
  const heart = $('#traveller');
  const length = trail.getTotalLength();
  let frame = 0;
  let position = 0;
  let target = 0;
  function paint() {
    frame = 0;
    position += (target - position) * 0.19;
    const remaining = Math.abs(target - position);
    if (remaining < 0.0005) position = target;
    const point = trail.getPointAtLength(length * position);
    const next = trail.getPointAtLength(Math.min(length, length * position + 1));
    const tilt = Math.max(-28, Math.min(28, -Math.atan2(next.x - point.x, next.y - point.y) * 28));
    heart.setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ') rotate(' + tilt + ')');
    if (position !== target) frame = requestAnimationFrame(paint);
  }
  function measure() {
    const rect = agenda.getBoundingClientRect();
    target = Math.max(0, Math.min(1, (innerHeight * .57 - rect.top) / Math.max(1, rect.height * .90)));
    if (!motionEnabled()) position = target;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  document.addEventListener('scroll', measure, { passive: true, capture: true });
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  reducedMotion.addEventListener('change', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(agenda);
  document.fonts.ready.then(measure);
  measure();
}

const gallery = $('.gallery');
if (gallery) {
  const looks = [
    [521, 'Бордовый брючный костюм'], [517, 'Райан Гослинг приветствует гостей'],
    [509, 'Платье серо-оливкового оттенка'], [518, 'Райан Гослинг с тростью, в бордовом костюме'],
    [510, 'Длинное шоколадное платье'], [519, 'Райан Гослинг в светло-сером'],
    [511, 'Парный образ в розовых и серых тонах'], [516, 'Райан Гослинг в костюме цвета айвори'],
    [512, 'Ягодное и розовое вечерние платья'], [520, 'Райан Гослинг в шоколадной тройке'],
    [513, 'Брючные костюмы в карамельном и бежевом'],
    [515, 'Светлые образы для пары']
  ];
  let slide = 0;
  const image = $('#look');
  const nextSlide = direction => {
    slide = (slide + direction + looks.length) % looks.length;
    const [id, description] = looks[slide];
    image.src = 'assets/look-' + id + '.webp';
    image.alt = description;
    $('#count').textContent = String(slide + 1).padStart(2, '0') + ' / ' + looks.length;
    if (!reducedMotion.matches) image.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 230 });
  };
  gallery.querySelectorAll('[data-move]').forEach(button => button.addEventListener('click', () => nextSlide(Number(button.dataset.move))));
  gallery.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault(); nextSlide(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  let touchStart;
  image.addEventListener('touchstart', event => {
    touchStart = [event.touches[0].clientX,event.touches[0].clientY];
  }, { passive: true });
  image.addEventListener('touchend', event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart[0];
    const dy = event.changedTouches[0].clientY - touchStart[1];
    if (Math.abs(dx) > 35 && Math.abs(dx) > 1.3 * Math.abs(dy)) nextSlide(dx < 0 ? 1 : -1);
    touchStart = null;
  }, { passive: true });
}

const rsvp = $('#rsvp');
if (rsvp) {
  const name = $('#guest');
  name.value = readGuest();
  name.addEventListener('input', () => name.setCustomValidity(''));
  rsvp.addEventListener('submit', event => {
    event.preventDefault();
    const guest = name.value.trim();
    if (!guest) {
      name.setCustomValidity('Введи имя и фамилию'); name.reportValidity(); return;
    }
    try { sessionStorage.setItem(guestKey, guest); } catch {}
    goTo(event.submitter?.value === 'no' ? 'no' : 'yes');
  });
  const button = $('#no');
  let escapes = 0;
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || escapes >= 2 || reducedMotion.matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const bounds = button.parentElement.getBoundingClientRect();
    const side = escapes === 0 ? 1 : -1;
    const room = side === 1 ? innerWidth - bounds.right : bounds.left;
    button.style.setProperty('--dodge', side * Math.max(0, Math.min(room - 16, bounds.width * .92)) + 'px');
    escapes++;
  });
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) button.style.removeProperty('--dodge'); });
}

const music = $('#party-music');
const musicButton = $('.music-toggle');
const preferenceKey = 'wedding-music-preference';
const positionKey = 'wedding-music-position';
function getMusicSetting(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function rememberMusic(key, value) {
  try { sessionStorage.setItem(key, value); } catch {}
}
function updateRecord() {
  const playing = !music.paused && !music.ended;
  const label = playing ? 'Поставить музыку на паузу' : 'Включить музыку';
  musicButton.setAttribute('aria-pressed', String(playing));
  musicButton.setAttribute('aria-label', label);
  musicButton.title = label;
}
const panels = {home: $('#view-home'), yes: $('#view-yes'), no: $('#view-no')};
const titles = {home:'Ждём на свадьбе!', yes:'Анкета гостя', no:'Мы всё равно тебя любим!'};
const paths = {home:'index.html#reply', yes:'yes.html', no:'no.html'};
const pageFromUrl = () => ({yes:'yes',no:'no'}[location.pathname.split('/').pop().replace(/\.html$/,'')] || 'home');
let currentPage = pageFromUrl();
const guestField = $('#guest-name');
function showPage(page, navigate) {
  currentPage = page;
  for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== page;
  document.body.className = page === 'home' ? 'home' : 'inner';
  document.body.id = 'top';
  document.title = titles[page] + ' · Настя и Никита';
  const guest = $('#guest').value.trim() || readGuest();
  if (page === 'yes' && guest) guestField.value = guest;
  if (page === 'no' && guest) $('#greeting-name').value = guest;
  if (navigate) {
    const target = page === 'home' && location.hash ? document.getElementById(location.hash.slice(1)) : null;
    window.scrollTo({top:target ? scrollY + target.getBoundingClientRect().top - 12 : 0, behavior:'instant'});
    const focus = target || panels[page].querySelector('main');
    focus.tabIndex = -1;
    focus.focus({preventScroll:true});
  }
}
function goTo(page) {
  history.pushState({page}, '', paths[page]);
  showPage(page, true);
}
document.querySelectorAll('a[href="index.html#reply"]').forEach(link => link.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  goTo('home');
}));
window.addEventListener('popstate', () => {
  const page = pageFromUrl();
  if (currentPage !== page) showPage(page, true);
});
const danceArt = $('.dance-art');
function positionDancers() {
  (smallScreen.matches ? $('#dress') : $('.dress-copy')).append(danceArt);
}
smallScreen.addEventListener('change', positionDancers);
positionDancers();
showPage(currentPage, false);

const petals = $('#petals');
const envelope = $('.envelope');
const entrance = currentPage === 'home' && !location.hash;
let burstStarted = false;
function burst() {
  if (!entrance || burstStarted || currentPage !== 'home' || !motionEnabled()) return;
  burstStarted = true;
  petals.hidden = false;
  const image = new Image();
  image.alt = '';
  image.onload = () => setTimeout(() => { petals.hidden = true; image.remove(); }, 11200);
  image.onerror = () => { petals.hidden = true; };
  image.src = 'assets/petals.webp';
  petals.replaceChildren(image);
}
function openEnvelope() {
  if (envelope.hidden) return;
  envelope.classList.remove('waiting');
  $('.open-envelope').hidden = true;
  setTimeout(() => { envelope.hidden = true; }, 4350);
}
if (entrance && motionEnabled()) {
  const preload = document.createElement('link');
  Object.assign(preload,{rel:'preload', as:'image', href:'assets/petals.webp'});
  document.head.append(preload);
  if (smallScreen.matches) {
    envelope.classList.add('waiting');
    envelope.hidden = false;
    $('.open-envelope').hidden = false;
  } else burst();
}
music.volume = .34;
music.addEventListener('loadedmetadata', () => {
  const time = Number(getMusicSetting(positionKey));
  if (time > 0 && time < music.duration) music.currentTime = time;
}, {once:true});
music.addEventListener('playing', () => {
  updateRecord();
  openEnvelope();
  if (smallScreen.matches) burst();
});
music.addEventListener('pause', updateRecord);
function startMusic(fromGesture = false) {
  music.play().catch(error => {
    updateRecord();
    if (error.name === 'NotSupportedError' || (fromGesture && !envelope.hidden)) {
      $('#music-feedback').textContent = 'Музыку можно включить пластинкой в углу.';
      openEnvelope();
      burst();
    }
  });
}
musicButton.addEventListener('click', () => {
  if (music.paused) { rememberMusic(preferenceKey, 'play'); startMusic(true); }
  else { rememberMusic(preferenceKey, 'pause'); music.pause(); }
});
document.addEventListener('click', event => {
  if (!musicButton.contains(event.target) && getMusicSetting(preferenceKey) !== 'pause' && music.paused) startMusic(true);
});
const storedPause = getMusicSetting(preferenceKey) === 'pause';
if (storedPause) { openEnvelope(); burst(); }
else startMusic();
addEventListener('pagehide', () => {
  if (music.readyState >= 1) rememberMusic(positionKey, String(music.currentTime));
});
addEventListener('pageshow', event => {
  if (event.persisted && getMusicSetting(preferenceKey) !== 'pause') startMusic();
});

const survey = $('#survey');
const greeting = $('#greeting');
let greetingType = 'wish';
for (const button of document.querySelectorAll('[data-panel]')) {
  button.onclick = () => {
    greetingType = button.dataset.panel;
    greeting.hidden = greetingType === 'gift';
    $('#gift-info').hidden = greetingType !== 'gift';
    for (const key of ['video','wish']) {
      const show = greetingType === key;
      $('#'+key).hidden = $('#'+key+'-label').hidden = !show;
      $('#'+key).required = show;
      $('#'+key).disabled = !show;
    }
    greeting.querySelector('.status').textContent = '';
    if (!greeting.hidden) (greetingType === 'wish' ? $('#wish') : $('#video')).focus({preventScroll:true});
  };
}
const busy = new WeakSet();
function refreshSubmit() {
  $('#send').disabled = busy.has(survey) || !survey.elements.games.checked || !survey.elements.quiet.checked;
}
survey.addEventListener('input', refreshSubmit);
refreshSubmit();
const attempts = new WeakMap();
async function sendForm(form, category) {
  if (busy.has(form)) return;
  const data = new FormData(form);
  const guest = data.get('guest').trim();
  const status = form === survey ? $('#result') : form.querySelector('.status');
  const submit = form.querySelector('[type=submit]');
  status.hidden = false;
  if (!guest) { status.textContent = 'Напиши своё имя.'; return; }
  const file = data.get('video');
  if (file && (file.size === 0 || file.size > 25 * 1024 * 1024)) {
    status.textContent = 'Выбери видео размером до 25 МБ.'; return;
  }
  const signature = JSON.stringify([category,...Array.from(data, ([k,v]) => [k,typeof v === 'string' ? v : [v.name,v.size,v.lastModified]])]);
  if (attempts.get(form)?.signature !== signature) attempts.set(form, {signature,id:crypto.randomUUID()});
  data.set('id', attempts.get(form).id);
  data.set('category',category);
  busy.add(form);
  submit.disabled = true;
  status.textContent = file ? 'Загружаем видео…' : 'Отправляем…';
  try {
    const response = await fetch(new URL('/api/guest', window.WEDDING_API || location.origin), {method:'POST',body:data});
    const result = await response.json();
    if (!response.ok || !result.saved) throw new Error(result.message || 'Не удалось отправить. Попробуй ещё раз.');
    status.textContent = category === 'survey' ? 'Спасибо! Мы получили твою анкету.' : 'Спасибо! Мы получили твоё поздравление.';
  } catch (error) {
    status.textContent = error instanceof TypeError || error instanceof SyntaxError ? 'Связь прервалась. Попробуй отправить ещё раз.' : error.message;
  } finally {
    busy.delete(form);
    submit.disabled = false;
    refreshSubmit();
  }
}
survey.onsubmit = event => { event.preventDefault(); sendForm(survey,'survey'); };
greeting.onsubmit = event => { event.preventDefault(); sendForm(greeting,greetingType); };
