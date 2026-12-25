document.addEventListener('DOMContentLoaded', async () => {
  const cfg = window.BOOKING_CONFIG;
  const form = document.querySelector('#booking-form');
  if (!cfg || !form) return;

  const $ = selector => document.querySelector(selector);
  const days = $('#booking-days');
  const times = $('#booking-times');
  const status = $('#booking-status');
  const result = $('#booking-result');
  const submit = $('#booking-submit');
  const auth = $('#booking-auth');
  const authForm = $('#booking-auth-form');
  const authStatus = $('#booking-auth-status');
  const authSwitch = $('#booking-auth-switch');
  const storageKey = 'oav_consultation_session_v1';
  let slots = [];
  let chosenDate = '';
  let chosenSlot = '';
  let month = new Date();
  month = new Date(Date.UTC(month.getFullYear(), month.getMonth(), 1));
  let mode = 'signin';

  const shortDate = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  const timeLabel = value => new Date(value).toLocaleTimeString('en-US', {hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});
  const zoneLabel = value => new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',timeZoneName:'short'}).formatToParts(new Date(value)).find(part => part.type === 'timeZoneName')?.value || 'ET';
  const monthKey = value => value.toISOString().slice(0,7);

  function stored() { try { return JSON.parse(localStorage.getItem(storageKey) || 'null'); } catch { return null; } }
  function save(value) { if (value) localStorage.setItem(storageKey, JSON.stringify(value)); else localStorage.removeItem(storageKey); }
  async function api(path, options = {}) {
    const response = await fetch(cfg.supabaseUrl + path, {
      ...options,
      headers: {apikey:cfg.publishableKey,'Content-Type':'application/json',...(options.headers || {})}
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.message || data.error_description || data.msg || data.error || 'Request failed.');
    return data;
  }
  async function session() {
    let value = stored();
    if (!value?.access_token) return null;
    if (Date.now() >= ((value.expires_at || 0) - 60) * 1000) {
      if (!value.refresh_token) { save(null); return null; }
      try {
        const fresh = await api('/auth/v1/token?grant_type=refresh_token', {method:'POST',body:JSON.stringify({refresh_token:value.refresh_token})});
        value = {...fresh,expires_at:Math.floor(Date.now()/1000) + fresh.expires_in};
        save(value);
      } catch { save(null); return null; }
    }
    try {
      value.user = await api('/auth/v1/user', {headers:{Authorization:`Bearer ${value.access_token}`}});
      save(value);
      return value.user?.email_confirmed_at ? value : null;
    } catch { save(null); return null; }
  }
  async function refreshAccount() {
    const current = await session();
    auth.hidden = Boolean(current);
    const email = form.elements.namedItem('email');
    if (current) { email.value = current.user.email; email.readOnly = true; }
    else { email.readOnly = false; }
    submit.querySelector('span:first-child').textContent = current ? 'Confirm consultation' : 'Sign in to confirm';
  }

  function render() {
    const dates = [...new Set(slots.map(item => item.date))].sort();
    const first = dates[0]?.slice(0,7) || monthKey(month);
    const last = dates.at(-1)?.slice(0,7) || first;
    const key = monthKey(month);
    $('#booking-month').textContent = month.toLocaleDateString('en-US', {month:'long',year:'numeric',timeZone:'UTC'});
    $('#booking-prev').disabled = key <= first;
    $('#booking-next').disabled = key >= last;
    const cells = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(label => {
      const item = document.createElement('span'); item.className = 'booking-weekday'; item.textContent = label; return item;
    });
    for (let i = 0; i < (month.getUTCDay()+6)%7; i++) cells.push(document.createElement('span'));
    const length = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth()+1, 0)).getUTCDate();
    for (let day = 1; day <= length; day++) {
      const value = `${key}-${String(day).padStart(2,'0')}`;
      const available = dates.includes(value);
      const button = document.createElement('button');
      button.type = 'button'; button.className = `booking-day${available?' is-available':''}${value===chosenDate?' active':''}`;
      button.textContent = day; button.disabled = !available;
      button.setAttribute('aria-label', `${shortDate(value)} ${available?'available':'unavailable'}`);
      button.setAttribute('aria-pressed', String(value === chosenDate));
      button.addEventListener('click', () => { chosenDate = value; chosenSlot = ''; render(); });
      cells.push(button);
    }
    days.replaceChildren(...cells);
    $('#booking-time-heading').textContent = chosenDate ? `Available times · ${shortDate(chosenDate)}` : 'Available times';
    $('#booking-time-empty').hidden = Boolean(chosenDate);
    times.replaceChildren(...(chosenDate ? slots.filter(item => item.date === chosenDate) : []).map(item => {
      const button = document.createElement('button'); button.type = 'button';
      button.textContent = timeLabel(item.starts_at);
      button.className = item.starts_at === chosenSlot ? 'active' : '';
      button.setAttribute('aria-pressed', String(item.starts_at === chosenSlot));
      button.addEventListener('click', () => {
        chosenSlot = item.starts_at;
        $('#booking-selected').textContent = `${shortDate(chosenDate)} at ${timeLabel(chosenSlot)} ${zoneLabel(chosenSlot)}`;
        render(); form.scrollIntoView({behavior:'smooth',block:'start'});
      });
      return button;
    }));
    form.hidden = !chosenSlot;
    status.textContent = dates.length ? 'Select an available day, then choose a time. All times are Eastern.' : 'No open times are available right now. Please contact our team.';
  }

  $('#booking-prev').addEventListener('click', () => { month = new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-1,1)); render(); });
  $('#booking-next').addEventListener('click', () => { month = new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1)); render(); });

  const projectFields = [...document.querySelectorAll('[data-project-date]')];
  const today = new Date().toLocaleDateString('sv-SE', {timeZone:'America/New_York'});
  const fullDate = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  let openField = null;
  function closePicker(field = openField) {
    if (!field) return;
    field.querySelector('.booking-date-popover')?.remove();
    field.querySelector('.booking-date-trigger').setAttribute('aria-expanded','false');
    if (openField === field) openField = null;
  }
  function setProjectDate(field, value) {
    const input = field.querySelector('input');
    input.value = value;
    const trigger = field.querySelector('.booking-date-trigger');
    trigger.querySelector('span').textContent = value ? fullDate(value) : 'Choose date';
    trigger.classList.toggle('has-value',Boolean(value));
    if (input.name === 'project_start') {
      const end = form.elements.namedItem('project_end');
      if (end.value && end.value < value) setProjectDate(projectFields.find(item => item.dataset.projectDate === 'project_end'),'');
    }
  }
  function openPicker(field) {
    if (openField) closePicker();
    openField = field;
    const trigger = field.querySelector('.booking-date-trigger');
    trigger.setAttribute('aria-expanded','true');
    const input = field.querySelector('input');
    const initial = input.value || (input.name === 'project_end' ? form.elements.namedItem('project_start').value : '') || today;
    let shownMonth = new Date(`${initial.slice(0,7)}-01T00:00:00Z`);
    const popover = document.createElement('div');
    popover.className = 'booking-date-popover';
    popover.setAttribute('role','dialog');
    popover.setAttribute('aria-label',`Choose ${input.name === 'project_start' ? 'project start' : 'project end'} date`);
    field.appendChild(popover);
    function renderPicker() {
      const minimum = input.name === 'project_end' && form.elements.namedItem('project_start').value > today ? form.elements.namedItem('project_start').value : today;
      const key = monthKey(shownMonth);
      const head = document.createElement('div'); head.className = 'booking-date-popover__head';
      const title = document.createElement('strong'); title.textContent = shownMonth.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
      const controls = document.createElement('div');
      for (const [label, direction] of [['Previous month',-1],['Next month',1]]) {
        const button = document.createElement('button'); button.type = 'button'; button.innerHTML = direction < 0 ? '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>' : '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
        button.setAttribute('aria-label',label); button.disabled = direction < 0 && key <= minimum.slice(0,7);
        button.addEventListener('click',() => { shownMonth = new Date(Date.UTC(shownMonth.getUTCFullYear(),shownMonth.getUTCMonth()+direction,1)); renderPicker(); });
        controls.appendChild(button);
      }
      head.append(title,controls);
      const grid = document.createElement('div'); grid.className = 'booking-date-popover__grid';
      for (const label of ['M','T','W','T','F','S','S']) { const cell = document.createElement('span'); cell.textContent = label; grid.appendChild(cell); }
      for (let i=0;i<(shownMonth.getUTCDay()+6)%7;i++) grid.appendChild(document.createElement('span'));
      const length = new Date(Date.UTC(shownMonth.getUTCFullYear(),shownMonth.getUTCMonth()+1,0)).getUTCDate();
      for (let day=1;day<=length;day++) {
        const value = `${key}-${String(day).padStart(2,'0')}`;
        const button = document.createElement('button'); button.type = 'button'; button.textContent = day; button.disabled = value < minimum;
        button.className = value === input.value ? 'active' : ''; button.setAttribute('aria-label',fullDate(value));
        button.addEventListener('click',() => { setProjectDate(field,value); closePicker(field); trigger.focus(); });
        grid.appendChild(button);
      }
      const foot = document.createElement('div'); foot.className = 'booking-date-popover__foot';
      const clear = document.createElement('button'); clear.type = 'button'; clear.textContent = 'Clear date';
      clear.addEventListener('click',() => { setProjectDate(field,''); closePicker(field); trigger.focus(); });
      foot.appendChild(clear); popover.replaceChildren(head,grid,foot);
    }
    renderPicker();
  }
  projectFields.forEach(field => field.querySelector('.booking-date-trigger').addEventListener('click',() => openField === field ? closePicker(field) : openPicker(field)));
  document.addEventListener('pointerdown',event => { if (openField && !openField.contains(event.target)) closePicker(); });
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && openField) { const trigger = openField.querySelector('.booking-date-trigger'); closePicker(); trigger.focus(); } });

  authSwitch.addEventListener('click', event => {
    event.preventDefault(); mode = mode === 'signin' ? 'signup' : 'signin'; authStatus.textContent = '';
    $('#booking-auth-title').textContent = mode === 'signup' ? 'Create an account to confirm' : 'Sign in to confirm';
    $('#booking-auth-submit').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
    authSwitch.textContent = mode === 'signup' ? 'Already have an account? Sign in' : 'New here? Create an account';
    authForm.elements.namedItem('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  });
  authForm.addEventListener('submit', async event => {
    event.preventDefault(); authStatus.textContent = '';
    const email = authForm.elements.namedItem('email').value.trim().toLowerCase();
    const password = authForm.elements.namedItem('password').value;
    const button = $('#booking-auth-submit'); button.disabled = true;
    try {
      if (mode === 'signup') {
        await api('/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + location.pathname), {
          method:'POST',body:JSON.stringify({email,password,data:{role_intents:['client'],consultation_brand:cfg.brand}})
        });
        authStatus.textContent = 'Check your email to confirm your account. Then return here and sign in to confirm a time.';
      } else {
        const value = await api('/auth/v1/token?grant_type=password', {method:'POST',body:JSON.stringify({email,password})});
        save({...value,expires_at:Math.floor(Date.now()/1000)+value.expires_in});
        const current = await session();
        if (!current) throw Error('Confirm your email before booking.');
        await refreshAccount();
        authStatus.textContent = '';
        result.textContent = 'Signed in. Review your details and confirm the consultation.';
      }
    } catch (error) { authStatus.textContent = error.message || 'Could not sign in.'; }
    finally { button.disabled = false; }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault(); result.textContent = '';
    const current = await session();
    if (!current) { auth.hidden = false; auth.scrollIntoView({behavior:'smooth',block:'center'}); authForm.elements.namedItem('email').focus(); return; }
    const services = [...form.querySelectorAll('input[name=service]:checked')].map(input => input.value);
    if (!services.length) { result.textContent = 'Choose at least one service.'; return; }
    if (!chosenSlot) { result.textContent = 'Choose an available time.'; return; }
    const values = Object.fromEntries(new FormData(form)); delete values.service;
    values.email = current.user.email;
    submit.disabled = true;
    try {
      const response = await api('/functions/v1/public-consultation', {
        method:'POST',headers:{Authorization:`Bearer ${current.access_token}`},
        body:JSON.stringify({action:'book',slot:chosenSlot,services,...values})
      });
      if (!response.consultation_id) throw Error('The booking could not be confirmed.');
      form.hidden = true; $('.booking-availability').hidden = true;
      $('.booking-success').hidden = false;
      $('.booking-success').textContent = `Your ${cfg.brandName} consultation is confirmed for ${shortDate(chosenDate)} at ${timeLabel(chosenSlot)} ${zoneLabel(chosenSlot)}. A calendar invitation is on its way to ${current.user.email}.`;
      status.textContent = 'Your consultation is confirmed.';
      status.scrollIntoView({behavior:'smooth'});
    } catch (error) { result.textContent = error.message || 'Could not confirm your consultation.'; }
    finally { submit.disabled = false; }
  });

  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('access_token') && hash.get('refresh_token')) {
    save({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_at:Math.floor(Date.now()/1000)+Number(hash.get('expires_in')||3600)});
    history.replaceState(null,'',location.pathname);
  }
  await refreshAccount();
  try {
    const data = await api('/functions/v1/public-consultation', {method:'POST',body:JSON.stringify({action:'availability'})});
    slots = data.slots || [];
    if (slots.length) month = new Date(`${slots[0].date.slice(0,7)}-01T00:00:00Z`);
    render();
  } catch (error) { render(); status.textContent = error.message || 'Could not load available times.'; }
});
