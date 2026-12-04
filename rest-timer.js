const restTimer = (() => {
  let mode = 'Countdown';
  const storageKey = 'health20-rest-timer';
  let duration = 60;
  let remaining = duration;
  let deadline = null;
  let interval;

  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved && Number.isInteger(saved.duration) && saved.duration > 0 && saved.duration < 360000 && Number.isInteger(saved.remaining)
        && saved.remaining >= 0 && (saved.mode === 'Stopwatch' || saved.remaining <= saved.duration)
        && (saved.deadline === null || Number.isFinite(saved.deadline))) {
      ({duration, remaining, deadline} = saved);
      mode = saved.mode === 'Stopwatch' ? 'Stopwatch' : 'Countdown';
    }
  } catch { /* The timer also works when browser storage is unavailable. */ }

  function persist() {
    try { sessionStorage.setItem(storageKey, JSON.stringify({duration, remaining, deadline, mode})); } catch {}
  }

  function secondsLeft() {
    if (deadline === null) return remaining;
    if (mode === 'Stopwatch') return Math.max(0, Math.floor((Date.now() - deadline) / 1000));
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  function update() {
    const seconds = secondsLeft();
    if (mode === 'Countdown' && deadline !== null && seconds === 0) {
      deadline = null;
      remaining = 0;
      persist();
      announce('Time’s up.');
    }
    const clock = document.getElementById('rest-clock');
    if (!clock) return;
    clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    document.getElementById('rest-toggle').textContent = deadline !== null ? 'Pause' :
      mode === 'Stopwatch' ? (remaining ? 'Resume' : 'Start') :
      remaining === 0 ? 'Start again' : remaining < duration ? 'Resume' : 'Start';
    for (const id of ['timer-mode', 'timer-min', 'timer-sec']) {
      const input = document.getElementById(id);
      if (input) input.disabled = deadline !== null;
    }
    document.getElementById('rest-status').textContent = mode === 'Countdown' && seconds === 0 ? 'Time’s up' : '';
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
    remaining = mode === 'Countdown' ? duration : 0;
  }

  document.addEventListener('click', event => {
    const id = event.target.closest('button')?.id;
    if (id === 'rest-reset') reset();
    else if (id === 'rest-toggle') {
      if (deadline !== null && (mode === 'Stopwatch' || secondsLeft() > 0)) {
        remaining = secondsLeft();
        deadline = null;
      } else {
        if (mode === 'Stopwatch') deadline = Date.now() - remaining * 1000;
        else {
          if (!readDuration()) return;
          deadline = Date.now() + (remaining || duration) * 1000;
        }
      }
    } else return;
    persist();
    sync();
  });
  function readDuration() {
    const minutes = document.getElementById('timer-min');
    const seconds = document.getElementById('timer-sec');
    seconds.setCustomValidity('');
    if (!minutes.reportValidity() || !seconds.reportValidity()) return false;
    const value = Number(minutes.value) * 60 + Number(seconds.value);
    if (value === 0) {
      seconds.setCustomValidity('Enter at least one second.');
      seconds.reportValidity();
      return false;
    }
    if (duration !== value) { duration = value; reset(); }
    return true;
  }

  document.addEventListener('change', event => {
    if (event.target.id === 'timer-mode') {
      mode = event.target.value;
      reset();
      document.getElementById('timer-length').hidden = mode === 'Stopwatch';
    } else if (['timer-min', 'timer-sec'].includes(event.target.id)) {
      if (!readDuration()) return;
    } else return;
    persist();
    sync();
  });

  function card() {
    return `<details class="rest-timer"><summary>Timer</summary><div class="timer-heading">
      <select id="timer-mode" aria-label="Timer mode"><option>Countdown</option>
      <option ${mode === 'Stopwatch' ? 'selected' : ''}>Stopwatch</option></select></div>
      <div class="rest-settings"><span id="rest-clock" role="timer" aria-label="Timer reading"></span>
      <div id="timer-length" ${mode === 'Stopwatch' ? 'hidden' : ''}>
      <label>Min<input id="timer-min" type="number" min="0" max="5999" step="1" inputmode="numeric" value="${Math.floor(duration / 60)}"></label>
      <label>Sec<input id="timer-sec" type="number" min="0" max="59" step="1" inputmode="numeric" value="${duration % 60}"></label></div></div>
      <span id="rest-status"></span>
      <div class="row"><button type="button" id="rest-toggle" class="primary">Start timer</button>
      <button type="button" id="rest-reset">Reset</button></div></details>`;
  }
  return {card, sync};
})();
