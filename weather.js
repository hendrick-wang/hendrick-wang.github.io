// Shanghai city center. No geolocation, API key or personal data in the request.
(() => {
  // Shanghai civil date (UTC+8) is independent of the visitor's time zone.
  function shanghaiSky(nowMs = Date.now()) {
    const minute = 60000, day = 1440 * minute, offset = 480 * minute
    const midnight = Math.floor((nowMs + offset) / day) * day - offset
    const date = new Date(midnight + offset).toISOString().slice(0, 10)
    const clock = ms => new Date(ms + offset + minute / 2).toISOString().slice(11, 16)
    const epoch = Date.UTC(2000, 0, 1, 12)
    const rad = Math.PI / 180
    const sin = degrees => Math.sin(degrees * rad)
    const wrap = degrees => (degrees % 360 + 360) % 360

    // USNO solar coordinates, standard apparent horizon (-50 arcmin).
    // https://aa.usno.navy.mil/faq/sun_approx
    const latitude = 31.2304 * rad
    const meanNoon = midnight + offset + (720 - 4 * 121.4737) * minute
    function crossing(direction) {
      let ms = meanNoon + direction * day / 4
      // Refine the solar position at the estimated time of each event.
      for (let i = 0; i < 2; i++) {
        const d = (ms - epoch) / day
        const g = 357.529 + 0.98560028 * d
        const q = 280.459 + 0.98564736 * d
        const lon = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) * rad
        const tilt = (23.439 - 0.00000036 * d) * rad
        const ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon)) / rad
        const dec = Math.asin(Math.sin(tilt) * Math.sin(lon))
        const equation = wrap(q - ra + 180) - 180
        const hourAngle = Math.acos((sin(-50 / 60) - Math.sin(latitude) * Math.sin(dec)) /
          (Math.cos(latitude) * Math.cos(dec))) / rad
        ms = meanNoon + (direction * hourAngle - equation) * 4 * minute
      }
      return Math.round(ms)
    }
    const sunriseMs = crossing(-1), sunsetMs = crossing(1)

    // Moon minus Sun ecliptic longitude. Use the leading terms of Meeus,
    // Astronomical Algorithms, ch. 47, at the actual instant (not local noon).
    const d = (nowMs - epoch) / day
    const D = 297.85019 + 12.19074912 * d   // mean elongation
    const M = 357.52911 + 0.98560028 * d    // solar anomaly
    const L = 134.96340 + 13.06499295 * d  // lunar anomaly
    const F = 93.27210 + 13.22935024 * d   // argument of latitude
    const solar = 1.915 * sin(M) + 0.020 * sin(2 * M)
    const lunar = 6.2888 * sin(L) + 1.2740 * sin(2 * D - L) + 0.6583 * sin(2 * D)
      + 0.2136 * sin(2 * L) - 0.1851 * sin(M) - 0.1143 * sin(2 * F)
      + 0.0588 * sin(2 * D - 2 * L) + 0.0571 * sin(2 * D - M - L)
      + 0.0533 * sin(2 * D + L) + 0.0458 * sin(2 * D - M)
      - 0.0409 * sin(M - L) - 0.0347 * sin(D) - 0.0304 * sin(M + L)
    const phase = wrap(D + lunar - solar) / 360
    return { date, sunrise: clock(sunriseMs), sunset: clock(sunsetMs), sunriseMs, sunsetMs, phase }
  }

  const credit = document.getElementById('weather-credit')
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737&current=temperature_2m,weather_code,is_day&timezone=Asia%2FShanghai'
  const lifetime = 15 * 60 * 1000
  const key = 'shanghai:weather:v1'
  let saved, busy = false
  try { saved = JSON.parse(localStorage.getItem(key)) } catch {}

  const cloud = '<path d="M6.5 17a4.5 4.5 0 0 1-.4-9 6.4 6.4 0 0 1 12.3 1.1A4 4 0 1 1 18 17Z"/>'
  const shower = '<path d="M6.5 15a4.5 4.5 0 0 1-.4-9 6.4 6.4 0 0 1 12.3 1.1A4 4 0 1 1 18 15"/>'
  const symbols = {
    sun: '<g class="sun"><circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/></g>',
    moon: '<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z"/>',
    partly: '<path class="sun" d="M4 12a5 5 0 1 1 9-5M2 3l1 1m4-3v1m6 0-1 1"/><path d="M8 20a4 4 0 1 1 .4-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1-1 7Z"/>',
    cloud, fog: cloud + '<path d="M4 20h15"/>',
    rain: shower + '<path d="m9 15-2 5m6-5-2 7m6-7-2 5"/>',
    snow: shower + '<path stroke-width="2.8" d="M8 18h.02m4 3h.02m4-3h.02"/>',
    storm: shower + '<path d="m13 11-4 6h5l-3 5"/>'
  }
  function conditions(code, day) {
    if (code <= 1) return [day ? 'sun' : 'moon', code === 0 ? 'Clear' : 'Mostly clear']
    if (code === 2) return [day ? 'partly' : 'cloud', 'Partly cloudy']
    if (code === 3) return ['cloud','Overcast']
    if (code === 45 || code === 48) return ['fog','Fog']
    if (code >= 95) return ['storm','Thunderstorm']
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow','Snow']
    if (code >= 80) return ['rain','Showers']
    return ['rain', code < 60 ? 'Drizzle' : 'Rain']
  }
  function isFresh(data) {
    if (!data || !Number.isFinite(data.savedAt) || !data.current) return false
    const {time, temperature_2m, weather_code, is_day} = data.current
    const age = Date.now() - data.savedAt
    const observedAge = Date.now() - Date.parse(time + '+08:00')
    return Number.isFinite(temperature_2m) && Number.isInteger(weather_code) &&
      (is_day === 0 || is_day === 1) && age >= 0 && age < lifetime &&
      observedAge > -900000 && observedAge < 3600000
  }

  const panel = document.getElementById('shanghai-sky')
  const part = selector => panel.querySelector(selector)
  const link = document.querySelector('.weather')
  const trigger = document.createElement('button')
  trigger.type = 'button'
  trigger.className = 'weather'
  trigger.setAttribute('aria-controls', panel.id)
  trigger.setAttribute('aria-expanded', 'false')
  part('.forecast').href = link.href
  trigger.append(...link.childNodes)
  link.replaceWith(trigger)
  const icon = trigger.querySelector('svg')
  const locationPin = icon.innerHTML
  const temperature = document.getElementById('temperature')
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', month: 'short', day: 'numeric'
  })

  // The illuminated limb is on the right while waxing and the left while waning.
  function moon(phase) {
    const cos = Math.cos(phase * 2 * Math.PI)
    const side = phase < .5 ? 1 : 0
    const inner = cos < 0 ? side : 1 - side
    const rx = 10 * Math.abs(cos)
    const svg = `<g class="moon-disc" fill="currentColor" stroke="none">
      <circle cx="12" cy="12" r="10" opacity=".17"/>
      <circle cx="12" cy="12" r="10" stroke="currentColor" fill="none" stroke-width=".8" opacity=".65"/>
      <path d="M12 2A10 10 0 0 ${side} 12 22A${rx} 10 0 0 ${inner} 12 2Z"/>
    </g>`
    const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
      'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']
    const quarter = Math.round(phase * 4)
    const index = Math.abs(phase * 4 - quarter) < .07 ? quarter * 2 : 2 * Math.floor(phase * 4) + 1
    return { svg, label: names[index % 8] + ' · ' + Math.round((1 - cos) * 50) + '%' }
  }

  function positionPanel() {
    if (panel.hidden) return
    const anchor = trigger.getBoundingClientRect()
    const center = anchor.left + anchor.width / 2
    const left = Math.max(12, Math.min(center - panel.offsetWidth / 2, document.documentElement.clientWidth - panel.offsetWidth - 12))
    panel.style.left = (left - trigger.parentElement.getBoundingClientRect().left) + 'px'
    panel.style.setProperty('--tip', (center - left) + 'px')
  }
  function setOpen(open, restoreFocus = false) {
    panel.hidden = !open
    trigger.setAttribute('aria-expanded', String(open))
    if (open) {
      display()
      if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({block:'nearest'})
    } else if (restoreFocus) trigger.focus({preventScroll:true})
  }
  trigger.onclick = () => setOpen(panel.hidden)
  part('button').onclick = () => setOpen(false, true)
  for (const type of ['pointerdown', 'focusin']) {
    document.addEventListener(type, event => {
      if (!panel.hidden && !trigger.parentElement.contains(event.target)) setOpen(false)
    })
  }
  window.addEventListener('resize', positionPanel)
  document.addEventListener('keydown', event => {
    if (!panel.hidden && event.key === 'Escape') {
      event.preventDefault()
      setOpen(false, true)
    }
  }, true)

  function display() {
    const now = Date.now()
    const sky = shanghaiSky(now)
    const lunar = moon(sky.phase)
    const day = now >= sky.sunriseMs && now < sky.sunsetMs
    const current = isFresh(saved) ? saved.current : null
    const [symbol, condition] = current ? conditions(current.weather_code, day) : [null, '']
    const showPhase = !day && document.documentElement.dataset.theme === 'ink'
    const markup = showPhase ? lunar.svg : symbols[symbol] || locationPin
    icon.innerHTML = markup
    temperature.textContent = current ? Math.round(current.temperature_2m) + '°C' : 'weather'
    credit.hidden = !current
    const weather = current ? condition + ' · ' + temperature.textContent : 'Weather'
    const label = ['Shanghai', weather, showPhase && lunar.label, 'Sunrise and sunset'].filter(Boolean).join(' · ')
    trigger.title = label
    trigger.setAttribute('aria-label', label)
    if (panel.hidden) return

    const localTime = new Date(now + 8 * 3600000).toISOString().slice(11,16)
    part('.sky-now').textContent = dateLabel.format(now) + ' · ' + localTime
    part('.sky-now').dateTime = sky.date + 'T' + localTime + '+08:00'
    for (const event of ['sunrise', 'sunset']) {
      const time = part('.' + event)
      time.dateTime = sky.date + 'T' + sky[event] + '+08:00'
      time.textContent = sky[event]
    }
    const duration = sky.sunsetMs - sky.sunriseMs
    const minutes = Math.round(duration / 60000)
    part('.day-length').textContent = Math.floor(minutes / 60) + 'h ' + String(minutes % 60).padStart(2, '0') + 'm'
    const marker = part('.day-marker')
    marker.style.display = day ? '' : 'none'
    if (day) {
      const t = (now - sky.sunriseMs) / duration
      marker.setAttribute('transform', 'translate(' + (25 + 230 * t) + ' ' + (59 - 182 * t * (1 - t)) + ')')
    }
    part('.phase-icon').innerHTML = lunar.svg
    part('.phase-name').textContent = lunar.label
    positionPanel()
  }
  new MutationObserver(display).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']})

  async function refresh() {
    if (document.hidden) return
    display()
    if (busy || isFresh(saved)) return
    busy = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6500)
    try {
      const response = await fetch(url, {signal: controller.signal, credentials:'omit', referrerPolicy:'no-referrer'})
      if (!response.ok) return
      const {current} = await response.json()
      saved = {savedAt: Date.now(), current}
      if (!isFresh(saved)) return
      display()
      try { localStorage.setItem(key, JSON.stringify(saved)) } catch {}
    } catch {
      // If the service is unavailable, keep the forecast link without a temperature.
    } finally {
      clearTimeout(timer)
      busy = false
    }
  }
  refresh()
  setInterval(refresh, 60000)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('online', refresh)
})()
