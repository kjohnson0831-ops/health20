const restTimer = (() => {
  const durations = [30, 60, 90, 120, 180];
  const storageKey = 'health20-rest-timer';
  let duration = 60;
  let remaining = duration;
  let deadline = null;
  let interval;

  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved && durations.includes(saved.duration) && Number.isInteger(saved.remaining)
        && saved.remaining >= 0 && saved.remaining <= saved.duration
        && (saved.deadline === null || Number.isFinite(saved.deadline))) {
      ({duration, remaining, deadline} = saved);
    }
  } catch { /* The timer also works when browser storage is unavailable. */ }

  function persist() {
    try { sessionStorage.setItem(storageKey, JSON.stringify({duration, remaining, deadline})); } catch {}
  }

  function secondsLeft() {
    return deadline === null ? remaining : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  function update() {
    const seconds = secondsLeft();
    if (deadline !== null && seconds === 0) {
      deadline = null;
      remaining = 0;
      persist();
      announce('Rest complete.');
    }
    const clock = document.getElementById('rest-clock');
    if (!clock) return;
    clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    document.getElementById('rest-toggle').textContent = deadline !== null ? 'Pause' :
      remaining === 0 ? 'Start again' : remaining < duration ? 'Resume' : 'Start timer';
    document.getElementById('rest-duration').disabled = deadline !== null;
    document.getElementById('rest-status').textContent = seconds === 0 ? 'Rest complete' : '';
  }

  function sync() {
    if (interval !== undefined) clearInterval(interval);
    update();
    if (deadline !== null) interval = setInterval(() => {
      update();
      if (deadline === null) clearInterval(interval);
    }, 250);
  }

  function reset() {
    deadline = null;
    remaining = duration;
  }

  document.addEventListener('click', event => {
    const id = event.target.closest('button')?.id;
    if (id === 'rest-reset') reset();
    else if (id === 'rest-toggle') {
      if (deadline !== null && secondsLeft() > 0) {
        remaining = secondsLeft();
        deadline = null;
      } else {
        deadline = Date.now() + ((deadline === null && remaining) || duration) * 1000;
      }
    } else return;
    persist();
    sync();
  });
  document.addEventListener('change', event => {
    if (event.target.id !== 'rest-duration') return;
    duration = Number(event.target.value);
    reset();
    persist();
    sync();
  });

  function card() {
    return `<section class="rest-timer"><h2>Rest timer</h2>
      <div class="rest-settings"><span id="rest-clock" role="timer" aria-label="Rest time remaining"></span>
      <label>Rest length <select id="rest-duration">${durations.map(n =>
        `<option value="${n}" ${n === duration ? 'selected' : ''}>${n} sec</option>`).join('')}</select></label></div>
      <span id="rest-status"></span>
      <div class="row"><button type="button" id="rest-toggle" class="primary">Start timer</button>
      <button type="button" id="rest-reset">Reset</button></div></section>`;
  }
  return {card, sync};
})();
