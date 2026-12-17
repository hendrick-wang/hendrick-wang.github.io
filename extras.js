// Progressive enhancements. All publication data stays in index.html.
(() => {
  const $ = (selector, parent = document) => parent.querySelector(selector)
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)]
  const portrait = $('.avatar-image')
  const papers = $$('.pub')
  const icon = path => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">' + path + '</svg>'
  const magnifier = icon('<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5.5 5.5"/>')
  const cross = icon('<path d="m5 5 14 14M19 5 5 19"/>')

  // The document height changes when results, abstracts or earlier awards open.
  const progress = $('.reading-progress')
  function measureReading() {
    const page = document.documentElement
    const range = page.scrollHeight - page.clientHeight
    const fraction = range > 0 ? Math.min(1, Math.max(0, window.scrollY / range)) : 0
    progress.style.transform = 'scaleX(' + fraction + ')'
  }
  let pending = false
  function requestReading() {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      measureReading()
    })
  }
  window.addEventListener('scroll', requestReading, {passive:true})
  window.addEventListener('resize', requestReading)
  window.addEventListener('pageshow', requestReading)
  document.addEventListener('toggle', requestReading, true)
  if ('ResizeObserver' in window) new ResizeObserver(requestReading).observe($('main'))
  measureReading()

  // Only the month is displayed. The HTML snapshot also works offline and without JS.
  const updated = $('#last-updated')
  const monthInShanghai = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 7)
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  function showMonth(month) {
    if (month <= updated.dateTime) return
    updated.dateTime = month
    updated.textContent = monthLabel.format(Date.parse(month + '-01T00:00:00Z'))
  }
  async function updateMonth() {
    const key = 'homepage:main-month:v1'
    const now = Date.now()
    const current = monthInShanghai(now)
    let cached
    try { cached = JSON.parse(localStorage.getItem(key)) } catch {}
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(cached?.month) && cached.month <= current) {
      showMonth(cached.month)
      if (now >= cached.checked && now - cached.checked < 3600000) return
    }
    if (updated.dateTime >= current) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 6000)
    try {
      const response = await fetch('https://api.github.com/repos/hendrick-wang/hendrick-wang.github.io/commits?sha=main&per_page=1', {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal
      })
      if (!response.ok) return
      const [latest] = await response.json()
      const committed = Date.parse(latest?.commit?.committer?.date)
      if (!Number.isFinite(committed)) return
      const month = monthInShanghai(committed)
      showMonth(month)
      localStorage.setItem(key, JSON.stringify({ month, checked: now }))
    } catch {
      // Keep the last confirmed commit month if GitHub or storage is unavailable.
    } finally {
      clearTimeout(timeout)
    }
  }
  if ('IntersectionObserver' in window) {
    const footer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      footer.disconnect()
      updateMonth()
    }, {rootMargin: '400px'})
    footer.observe(updated)
  } else updateMonth()

  // Copy the local BibTeX record even when reading the site from a file URL.
  const status = $('.copy-status')
  for (const paper of papers) {
    const toggle = $('.abstract-toggle', paper)
    const abstract = $('.pub-abstract', paper)
    const copy = $('.copy-bib', paper)
    const manual = $('.manual-bib', paper)
    const pre = $('pre', manual)
    const citation = pre.textContent
    const title = $('.pub-title', paper).textContent
    let timeout
    toggle.hidden = copy.hidden = false
    function setAbstract(open) {
      toggle.setAttribute('aria-expanded', String(open))
      abstract.hidden = !open
      requestReading()
    }
    toggle.addEventListener('click', () => setAbstract(abstract.hidden))
    function closeManual() {
      manual.hidden = true
      copy.focus({preventScroll:true})
      requestReading()
    }
    $('button', manual).onclick = closeManual
    paper.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      if (!manual.hidden) {
        closeManual()
      } else if (!abstract.hidden) {
        setAbstract(false)
        toggle.focus({preventScroll:true})
      } else return
      event.preventDefault()
    })
    copy.onclick = async () => {
      clearTimeout(timeout)
      status.textContent = ''
      try {
        await navigator.clipboard.writeText(citation)
      } catch {
        // File previews can deny the async clipboard. Keep a selectable copy if
        // the browser also disables the legacy selection-based copy action.
        manual.hidden = false
        const selection = window.getSelection()
        selection.selectAllChildren(pre)
        let ok = false
        try { ok = document.execCommand('copy') } catch {}
        if (!ok) {
          pre.focus({preventScroll:true})
          selection.selectAllChildren(pre)
          manual.scrollIntoView({block:'nearest'})
          status.textContent = 'Select and copy the citation for ' + title + ' manually.'
          requestReading()
          return
        }
        selection.removeAllRanges()
      }
      manual.hidden = true
      copy.classList.add('success')
      status.textContent = 'BibTeX copied for ' + title
      timeout = setTimeout(() => copy.classList.remove('success'), 1900)
    }
  }

  // The portrait and the research figures share one accessible viewer.
  const pin = icon('<path d="M20 10c0 5.3-8 12-8 12S4 15.3 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.75"/>')
  const expand = icon('<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>')
  const viewer = document.createElement('dialog')
  viewer.id = 'media-viewer'
  viewer.setAttribute('aria-labelledby', 'viewer-title')
  viewer.innerHTML = `
    <div class="viewer-box">
      <div class="viewer-top">
        <h2 id="viewer-title" aria-live="polite"></h2>
        <button class="dismiss" aria-label="Close" autofocus>${cross}</button>
      </div>
      <div class="viewer-image"><img alt=""></div>
      <div class="viewer-video" hidden>
        <video playsinline preload="metadata" controls></video>
        <div class="video-loading" aria-hidden="true"></div>
      </div>
      <div class="viewer-end">
        <div class="paging">
          <button class="previous" title="Left arrow">Previous</button>
          <span class="position" aria-live="polite"></span>
          <button class="next" title="Right arrow">Next</button>
        </div>
        <div class="photo-caption" hidden>
          <a href="https://www.google.com/maps/search/?api=1&amp;query=Bosphorus%2C%20Istanbul" target="_blank" rel="noopener noreferrer">${pin} Bosphorus, Istanbul</a>
          <span>Age 22</span>
        </div>
        <a class="original" target="_blank" rel="noopener" title="Open full-size image" aria-label="Open full-size image"><span>Full size</span>${expand}</a>
      </div>
    </div>`
  portrait.setAttribute('aria-haspopup', 'dialog')
  portrait.setAttribute('aria-label', 'View portrait of Yuheng Wang')
  document.body.append(viewer)

  const titleOf = paper => $('.pub-title', paper).textContent.trim()
  let gallery = []
  let index = 0
  function displayImage() {
    const link = gallery[index]
    const personal = link === portrait
    const img = $('img', viewer)
    viewer.classList.toggle('portrait-view', personal)
    $('.paging', viewer).hidden = personal || gallery.length < 2
    $('.photo-caption', viewer).hidden = !personal
    $('#viewer-title').textContent = personal ? 'Yuheng Wang' : titleOf(link.closest('.pub'))
    $('.position', viewer).textContent = (index + 1) + ' / ' + gallery.length
    $('.original', viewer).href = img.src = link.href
    img.alt = $('img', link).alt
  }
  function openImage(event) {
    if (!viewer.showModal || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    const link = event.currentTarget
    gallery = link === portrait ? [portrait] : $$('.pub:not([hidden]) .pub-thumb')
    index = gallery.indexOf(link)
    displayImage()
    viewer.showModal()
  }
  function step(n) {
    if (gallery.length < 2) return
    index = (index + n + gallery.length) % gallery.length
    displayImage()
  }
  portrait.addEventListener('click', openImage)
  papers.forEach(paper => {
    const box = $('.pub-thumb', paper)
    const link = document.createElement('a')
    link.className = 'pub-thumb'
    link.href = $('img', box).src
    link.title = 'View full figure'
    link.setAttribute('aria-label', 'View figure for ' + titleOf(paper))
    link.append($('img', box))
    box.replaceWith(link)
    link.addEventListener('click', openImage)
    // The play control sits beside the link, never inside it.
    const source = $('.video-open', paper)
    if (!source) return
    const media = document.createElement('div')
    media.className = 'pub-media'
    link.replaceWith(media)
    media.append(link)
    const badge = document.createElement('button')
    badge.type = 'button'
    badge.className = 'video-badge'
    badge.setAttribute('aria-label', 'Play video for ' + titleOf(paper))
    badge.setAttribute('aria-haspopup', 'dialog')
    badge.addEventListener('click', () => openVideo(source))
    media.append(badge)
  })
  $('.next', viewer).onclick = () => step(1)
  $('.previous', viewer).onclick = () => step(-1)
  $('.dismiss', viewer).onclick = () => viewer.close()

  // Recorded demos share the same dialog, sized to a 16:9 player.
  const player = $('.viewer-video video', viewer)
  const videoBox = $('.viewer-video', viewer)
  function stopVideo() {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  function openVideo(button, event) {
    if (event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      event.preventDefault()
    }
    viewer.classList.remove('portrait-view')
    viewer.classList.add('video-view')
    $('.viewer-image', viewer).hidden = true
    videoBox.hidden = false
    $('#viewer-title').textContent = button.dataset.title
    $('.viewer-end', viewer).hidden = true
    if (player.getAttribute('src') !== button.dataset.video) {
      player.poster = button.dataset.poster || ''
      player.src = button.dataset.video
    }
    if (!viewer.open) viewer.showModal()
    player.play().catch(() => {})
  }
  player.addEventListener('playing', () => player.classList.add('ready'))
  $$('.video-open').forEach(button => {
    button.setAttribute('aria-haspopup', 'dialog')
    button.addEventListener('click', e => openVideo(button, e))
  })
  viewer.addEventListener('close', () => {
    stopVideo()
    player.classList.remove('ready')
    viewer.classList.remove('video-view')
    $('.viewer-image', viewer).hidden = false
    videoBox.hidden = true
    $('.viewer-end', viewer).hidden = false
  })
  viewer.addEventListener('click', e => {
    if (e.target === viewer || e.target.matches('.portrait-view .viewer-image img')) viewer.close()
  })
  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') step(1)
    if (e.key === 'ArrowLeft') step(-1)
  })
  let touch
  viewer.addEventListener('touchstart', e => {
    touch = e.touches.length === 1 && e.target.matches('img') ? e.touches[0] : null
  }, {passive:true})
  viewer.addEventListener('touchend', e => {
    if (!touch || window.visualViewport?.scale > 1) return
    const dx = e.changedTouches[0].clientX - touch.clientX
    const dy = e.changedTouches[0].clientY - touch.clientY
    if (Math.abs(dx) > Math.max(45, 2*Math.abs(dy))) step(dx < 0 ? 1 : -1)
    touch = null
  }, {passive:true})

  // Search without changing the surrounding sections or the order of the papers.
  const head = $('#publications .section-head')
  head.classList.add('paper-heading')
  head.insertAdjacentHTML('beforeend', `
    <button class="find-toggle" aria-label="Search publications" aria-keyshortcuts="/" title="Search publications (/)">${magnifier}<kbd>/</kbd></button>
    <div class="paper-find" role="search" hidden>
      ${magnifier}
      <input type="text" inputmode="search" placeholder="Title, author or venue" aria-label="Search papers by title, author or venue" autocomplete="off" spellcheck="false">
      <output aria-live="polite"></output>
      <button aria-label="Clear and close search" title="Clear and close (Esc)">${cross}</button>
    </div>`)
  const toggle = $('.find-toggle')
  const find = $('.paper-find')
  const field = $('input', find)
  const count = $('output', find)
  const normalize = text => text.toLowerCase().replace(/[†*]/g, '').replace(/\s+/g, ' ').trim()
  const entries = papers.map(paper => ({
    paper,
    award: normalize($('.oral, .spotlight', paper)?.textContent || ''),
    text: normalize([titleOf(paper), $('.pub-authors',paper).textContent, $('.pub-venue',paper).textContent].join(' '))
  }))
  let selectedWorks = null
  function filter() {
    const tokens = normalize(field.value).split(' ')
    let total = 0
    const author = normalize(field.value)
    $$('.coauthor').forEach(b => b.classList.toggle('selected', normalize(b.textContent) === author))
    entries.forEach(({paper, text, award}) => {
      // An Oral query should not match the end of “temporal”.
      const matches = token => /^(oral|spotlight)$/.test(token)
        ? token === award : text.includes(token) || award.includes(token)
      paper.hidden = selectedWorks ? !selectedWorks.has($('.pub-authors', paper)) : !tokens.every(matches)
      if (!paper.hidden) total++
    })
    requestReading()
    count.textContent = total === 0 ? 'No matches' : total + (total === 1 ? ' paper' : ' papers')
  }
  function search(query = '', works = null) {
    selectedWorks = works
    toggle.hidden = true
    find.hidden = false
    field.value = query
    filter()
    head.scrollIntoView({block: 'start'})
    if (works) {
      $('.paper-find button').focus({preventScroll: true})
    } else {
      field.focus({preventScroll: true})
      if (query) field.select()
    }
  }
  function clearSearch() {
    selectedWorks = null
    field.value = ''
    filter()
    find.hidden = true
    toggle.hidden = false
    toggle.focus({preventScroll: true})
  }
  toggle.onclick = () => search()
  field.oninput = () => { selectedWorks = null; filter() }
  field.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) field.blur()
  })
  $('button', find).onclick = clearSearch
  document.addEventListener('keydown', e => {
    if ($('dialog[open]') || e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.key === 'Escape' && !find.hidden) return clearSearch()
    if (e.key !== '/' || e.target.closest('input, textarea, select, [contenteditable]')) return
    e.preventDefault()
    search(field.value)
  })

  // Repeated collaborators become quiet shortcuts into the same search.
  // Keep the original emphasis and the superscripts intact.
  const groups = new Map()
  for (const authors of $$('.pub-authors')) {
    for (const node of [...authors.childNodes]) {
      if (node.nodeType !== Node.TEXT_NODE) continue
      for (const piece of node.data.split(',')) {
        const name = piece.trim()
        if (!name || name === 'et al.') continue
        if (!groups.has(name)) groups.set(name, new Set())
        groups.get(name).add(authors)
      }
    }
  }
  const repeated = [...groups].filter(([, works]) => works.size > 1)
  for (const [name, works] of repeated) {
    const buttons = []
    for (const authors of works) {
      const node = [...authors.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.data.split(',').some(s => s.trim() === name))
      if (!node) continue
      const run = node.splitText(node.data.indexOf(name))
      const tail = run.splitText(name.length)
      const b = document.createElement('button')
      b.className = 'coauthor'
      b.textContent = name
      b.title = 'View ' + works.size + ' papers with ' + name
      b.setAttribute('aria-label', b.title)
      // Keep the comma with the author button when a line wraps.
      if (tail.data.startsWith(',')) {
        const group = document.createElement('span')
        group.style.whiteSpace = 'nowrap'
        group.append(b, ',')
        tail.deleteData(0, 1)
        run.replaceWith(group)
      } else run.replaceWith(b)
      buttons.push(b)
      const highlight = active => buttons.forEach(btn => btn.classList.toggle('match',active))
      b.onmouseenter = b.onfocus = () => highlight(true)
      b.onmouseleave = b.onblur = () => highlight(false)
      b.onclick = () => { highlight(false); search(name, works) }
    }
  }

  // A small, personal bibliography tucked into the footer.
  const friends = [
    {
      key: 'ranUndergrad', name: 'Fengyuan Ran', school: 'PKU',
      url: 'https://periodblue.github.io/',
      note: 'My go-to research buddy back in undergrad.'
    },
    {
      key: 'sunMiddleSchool', name: 'Haoxiang Sun', school: 'UCB',
      url: 'https://hxiang-sun.com/',
      note: 'Haoxiang was in a lower grade at our middle school. We’ve been close friends ever since.'
    },
    {
      key: 'shiRoadTrip', name: 'Ruijie Shi', school: 'MIT',
      url: 'https://scholar.google.com/citations?user=1TbBPLYAAAAJ&hl=en',
      note: 'We interned together at Tsinghua and went on a road trip.'
    },
    {
      key: 'yangAllIn', name: 'Runde Yang', school: 'SJTU',
      url: 'https://sjtufreshman.github.io/',
      note: 'My first mentee. We share bylines at top conferences and a table for Texas Hold’em.'
    },
    {
      key: 'zhangHoops', name: 'Qiran Zhang', school: 'SJTU',
      url: 'https://positionprivacy.github.io/',
      note: 'My first junior labmate and my basketball buddy.'
    },
    {
      key: 'baoSummer2026', name: 'Zhuohan Bao', school: 'SJTU',
      url: 'https://yanghuabei-design.github.io/',
      note: 'My wonderfully creative mentee. We spent a perfect summer doing research together in 2026.'
    },
    {
      key: 'liFirstPaper', name: 'Bobo Li', school: 'NUS',
      url: 'https://www.libobo.site/',
      note: 'My senior labmate in Wuhan. We tackled tough problems together, and he helped me publish my first paper at a top conference.'
    },
    {
      key: 'feiCompass', name: 'Hao Fei', school: 'Oxford',
      url: 'https://haofei.vip/',
      note: 'My academic big brother in undergrad. Whenever I felt lost, he helped me find my way.'
    },
    {
      key: 'tangTeam1003', name: 'Xianhe Tang', school: 'Wuhan University',
      url: 'https://dblp.org/pid/412/4666.html',
      note: 'Xianhe and Pufeng have been like brothers to me since college. We won a national first prize in math modeling in 2024.'
    },
    {
      key: 'huangCaptain1003', name: 'Pufeng Huang', school: 'Wuhan University',
      url: 'https://dblp.org/pid/412/5244.html',
      note: 'One of my best friends from undergrad. Pufeng captained our math modeling team when we won a national first prize in 2024.'
    }
  ]
  const trigger = $('#friends')
  const library = $('#friend-library')
  const entry = $('.friend-entry', library)
  const shuffle = $('.friend-shuffle', library)
  const list = $('.friend-list', library)
  let current = 0
  const records = friends.map((friend, i) => {
    const record = $('template', entry).content.firstElementChild.cloneNode(true)
    const link = $('.friend-name', record)
    link.href = friend.url
    link.textContent = friend.name
    $('.friend-key', record).textContent = friend.key
    $('.friend-school', record).textContent = friend.school
    $('.friend-note', record).textContent = friend.note
    entry.append(record)
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = friend.name.split(' ')[0]
    button.setAttribute('aria-label', friend.name)
    button.onclick = () => showFriend(i)
    list.append(button)
    return { button, record }
  })

  // Point to the footer when there is room. On short screens use a centered dialog.
  function positionLibrary() {
    if (!library.open) return
    const anchor = trigger.getBoundingClientRect()
    const fits = anchor.top >= library.offsetHeight + 24 && anchor.top < innerHeight
    library.classList.toggle('at-footer', fits)
    if (!fits) return
    library.style.setProperty('--friend-bottom', (innerHeight - anchor.top + 11) + 'px')
    library.style.setProperty('--friend-tip', (anchor.left + anchor.width / 2 - library.getBoundingClientRect().left) + 'px')
  }
  function showFriend(i) {
    current = i
    records.forEach(({button, record}, j) => {
      button.setAttribute('aria-pressed', String(i === j))
      record.setAttribute('aria-hidden', String(i !== j))
    })
    if (!library.open) return
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      entry.animate([{ opacity: .3, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 180 })
    }
  }
  trigger.hidden = false
  trigger.onclick = () => {
    showFriend(current)
    library.showModal()
    positionLibrary()
  }
  shuffle.onclick = () => {
    const step = 1 + Math.floor(Math.random() * (friends.length - 1))
    showFriend((current + step) % friends.length)
    if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      $('svg', shuffle).animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 400, easing: 'ease-out' })
    }
  }
  library.onkeydown = event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const delta = event.key === 'ArrowLeft' ? -1 : 1
    showFriend((current + delta + friends.length) % friends.length)
    records[current].button.focus({ preventScroll: true })
  }
  $('.friend-close', library).onclick = () => library.close()
  library.onclick = event => { if (event.target === library) library.close() }
  window.addEventListener('resize', positionLibrary)
})()
