// The table is the only data source. All dates stay in the calendar shown there.
(() => {
  const section = document.getElementById('fitness')
  const find = selector => section.querySelector(selector)
  const records = find('.fit-records')
  const data = Array.from(records.querySelectorAll('tbody tr'), row => {
    const time = row.querySelector('time')
    return {
      date: time.dateTime, label: time.textContent,
      day: Date.parse(time.dateTime) / 86400000,
      fat: parseFloat(row.cells[1].textContent),
      weight: parseFloat(row.cells[2].textContent),
      sm: parseFloat(row.cells[3].textContent),
      source: row.dataset.source
    }
  })
  const last = data.length - 1
  if (last < 1 || data.some((d,i) => !Number.isFinite(d.day + d.fat + d.weight) ||
    (i > 0 && d.day <= data[i-1].day))) return

  const controls = find('.fit-switch')
  const figure = find('.fit-chart')
  const plot = find('.fit-plot')
  const svg = find('.fit-plot svg')
  const cursor = find('.fit-cursor')
  const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const shortDate = day => formatDate.format(new Date(day * 86400000))
  const duration = data[last].day - data[0].day
  const label = { fat: 'Body fat', weight: 'Weight' }
  const unit = { fat: '%', weight: ' kg' }
  let metric = 'fat', current = last, points = []

  // Shape-preserving cubic Hermite interpolation. Flat runs stay flat, and
  // the curve never extends beyond the two values on either side of a gap.
  function trace(points) {
    const slopes = points.slice(1).map(([x,y],i) => (y-points[i][1]) / (x-points[i][0]))
    const tangent = i => {
      if (!i) return slopes[0]
      if (i === last) return slopes[last-1]
      const a = slopes[i-1], b = slopes[i]
      return a*b > 0 ? 2*a*b/(a+b) : 0
    }
    let path = 'M' + points[0]
    for (let i = 1; i <= last; i++) {
      const [x,y] = points[i-1], [x2,y2] = points[i]
      const h = (x2-x)/3
      path += ' C' + [x+h, y+h*tangent(i-1), x2-h, y2-h*tangent(i), x2, y2]
    }
    return path
  }

  function select(i, force = false) {
    if (!points.length || (i === current && !force)) return
    current = i
    const d = data[i]
    const delta = Math.round((d[metric] - data[0][metric])*10) / 10
    const value = d[metric].toFixed(1) + unit[metric]
    const sign = delta === 0 ? '' : delta < 0 ? '−' : '+'
    const change = sign + Math.abs(delta).toFixed(1) + (metric === 'fat' ? ' pts' : ' kg')
    find('.fit-value').textContent = value
    find('.fit-change').textContent = i ? change + ' since ' + shortDate(data[0].day) : 'First measurement'
    find('.fit-change').title = i && metric === 'fat' ? change.replace('pts', 'percentage points') : ''
    const time = find('.fit-meta time')
    time.dateTime = d.date
    time.textContent = d.label
    find('.fit-other').textContent = metric === 'fat' ? d.weight.toFixed(1) + ' kg' : d.fat.toFixed(1) + '% body fat'
    const detail = Number.isFinite(d.sm) ? d.sm.toFixed(1) + ' kg SM' : d.source
    find('.fit-extra').hidden = !detail
    find('.fit-extra').textContent = detail || ''
    plot.setAttribute('aria-valuenow', i+1)
    plot.setAttribute('aria-valuetext', d.label + ', body fat ' + d.fat.toFixed(1) + '%, weight ' +
      d.weight.toFixed(1) + ' kg' + (detail ? ', ' + detail : ''))
    const [x,y] = points[i]
    cursor.setAttribute('transform', 'translate(' + [x,y] + ')')
    const guide = find('.fit-cursor line')
    guide.setAttribute('y1', 14-y)
    guide.setAttribute('y2', plot.clientHeight-32-y)
    figure.classList.toggle('exploring', i !== last)
  }

  function draw() {
    const width = plot.clientWidth, height = plot.clientHeight
    if (!width || !height) return
    const small = width < 460
    const left = small ? 36 : 43, right = width - (small ? 21 : 25)
    const bottom = height - 32
    const values = data.map(d => d[metric])
    const high = Math.max(...values), low = Math.min(...values)
    const step = Math.max(1, Math.round((high-low)/2.5))
    const floor = low - step*0.32
    const x = day => left + (day - data[0].day) / duration * (right - left)
    const y = value => 29 + (high - value) / (high - floor) * (bottom-29)
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    plot.setAttribute('aria-label', label[metric] + ' by measurement date')

    const grid = []
    for (let v = Math.floor(high); v > floor; v -= step) {
      const row = Math.round(y(v)) + .5
      grid.push('<path d="M' + left + ',' + row + 'H' + right + '"/>',
        '<text x="' + (left-9) + '" y="' + (row+4) + '" text-anchor="end">' + v + (metric==='fat' ? '%' : '') + '</text>')
    }
    const intervals = width < 300 ? 2 : small ? 3 : 4
    for (let i=0; i<=intervals; i++) {
      const day = data[0].day + Math.round(duration*i/intervals)
      grid.push('<text x="' + x(day) + '" y="' + (height-8) + '" text-anchor="middle">' + shortDate(day) + '</text>')
    }
    find('.fit-grid').innerHTML = grid.join('')
    points = data.map(d => [x(d.day), y(d[metric])])
    const path = trace(points)
    find('.line').setAttribute('d', path)
    find('.area').setAttribute('d', path + ' V' + bottom + ' H' + left + ' Z')
    find('.dots').innerHTML = points.map(([cx,cy]) =>
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (small ? 2.5 : 3.4) + '"/>').join('')
    // On a descending final segment, keep the label below the incoming line.
    const falling = values[last-1] > values[last]
    const endX = right + (falling ? -14 : 5)
    const endY = points[last][1] + (falling ? 6 : -13)
    find('.fit-ends').innerHTML =
      '<text x="' + (left-5) + '" y="' + (points[0][1]-13) + '">' + values[0].toFixed(1) + unit[metric] + '</text>' +
      '<text x="' + endX + '" y="' + endY + '" text-anchor="end">' + values[last].toFixed(1) + unit[metric] + '</text>'
    select(current,true)
  }

  // A wide hit area keeps even consecutive readings reachable on a phone.
  function inspect(event) {
    const x = event.clientX - plot.getBoundingClientRect().left
    let nearest = 0
    for (let i=1; i<=last; i++) {
      if (Math.abs(x-points[i][0]) < Math.abs(x-points[nearest][0])) nearest=i
    }
    select(nearest)
  }
  plot.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return
    if (e.pointerType !== 'mouse') plot.setPointerCapture(e.pointerId)
    inspect(e)
  })
  plot.addEventListener('pointermove', e => {
    if (e.isPrimary && (e.pointerType === 'mouse' || e.buttons)) inspect(e)
  })
  plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') select(last) })
  plot.addEventListener('pointercancel', () => select(last))
  document.addEventListener('pointerdown', e => {
    if (!section.contains(e.target)) select(last)
  })
  plot.addEventListener('keydown', e => {
    const targets = {ArrowLeft: current-1, ArrowDown: current-1, ArrowRight: current+1,
      ArrowUp: current+1, Home: 0, End: last, Escape: last}
    if (!Object.hasOwn(targets,e.key)) return
    e.preventDefault()
    select(Math.max(0,Math.min(last,targets[e.key])))
  })
  plot.addEventListener('blur', e => { if (!section.contains(e.relatedTarget)) select(last) })
  for (const button of controls.children) {
    button.addEventListener('click', () => {
      metric = button.dataset.metric
      for (const b of controls.children) b.setAttribute('aria-pressed', b === button)
      draw()
    })
  }
  find('.fit-records summary span').textContent = data.length + ' measurements'
  plot.setAttribute('aria-valuemax', data.length)
  controls.hidden = figure.hidden = false
  draw()
  records.open = false
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(plot)
  else window.addEventListener('resize', draw)
})()
