// Shanghai city center. No geolocation, API key or personal data in the request.
(() => {
  const link = document.querySelector('.weather')
  const fallback = link.innerHTML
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
  function display(data) {
    if (!isFresh(data)) {
      if (!credit.hidden) link.innerHTML = fallback
      link.title = 'Shanghai weather forecast'
      link.removeAttribute('aria-label')
      credit.hidden = true
      return
    }
    const {time, temperature_2m, weather_code, is_day} = data.current
    const [symbol, description] = conditions(weather_code, is_day)
    const temperature = Math.round(temperature_2m) + '°C'
    link.querySelector('svg').innerHTML = symbols[symbol]
    link.querySelector('#temperature').textContent = temperature
    link.title = 'Shanghai · ' + description + ' · ' + temperature + ' at ' + time.slice(11,16) + ' local time · Weather by Open-Meteo'
    link.setAttribute('aria-label', link.title)
    credit.hidden = false
  }
  async function refresh() {
    if (document.hidden || busy) return
    if (isFresh(saved)) {
      if (credit.hidden) display(saved)
      return
    }
    display(null)
    busy = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6500)
    try {
      const response = await fetch(url, {signal: controller.signal, credentials:'omit', referrerPolicy:'no-referrer'})
      if (!response.ok) return
      const {current} = await response.json()
      saved = {savedAt: Date.now(), current}
      if (!isFresh(saved)) return
      display(saved)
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
