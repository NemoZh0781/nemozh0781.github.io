(() => {
  'use strict'
  const $=selector=>document.querySelector(selector)
  const all=selector=>Array.from(document.querySelectorAll(selector))
  const data=JSON.parse($('#data').textContent)
  const doc=document.documentElement
  const language=$('.language')
  const stage=$('.stage')
  const slider=$('.slider')
  const menu=$('.menu')
  const nav=$('#navigation')
  const header=$('.masthead')
  const figure=$('.compare')
  const status=$('#load-status')
  const local=location.protocol==='file:' || Boolean(data.standalone)
  let lang=doc.lang==='en'?'en':'zh'
  let selected=0, requested=0, generation=0
  const activeNav=all('nav a').map(a=>[a,$(a.hash)])
  const digit=n=>String(n).padStart(2,'0')

  if(data.standalone) {
    for(const key of ['rgb','ir'])data.images[0][key].src=$('.channel.'+key).src
  }
  function showSplit(){
    const value=Number(slider.value)
    stage.style.setProperty('--split',value+'%')
    slider.setAttribute('aria-valuetext',data.rangeText[lang].replace('{value}',value).replace('{other}',100-value))
    $('.rgb-tag').hidden=stage.clientWidth*value/100<(innerWidth>1160?153:93)
    $('.ir-tag').hidden=stage.clientWidth*(100-value)/100<(innerWidth>1160?159:99)
  }
  slider.addEventListener('input',showSplit)
  // The native range control handles mouse, touch, arrows, PageUp/Down and Home/End.
  if (window.ResizeObserver) new ResizeObserver(showSplit).observe(stage)
  else window.addEventListener('resize',showSplit)
  function showCaption(){
    const scene=data.images[selected]
    $('.scene-name').textContent=scene.name[lang]
    $('.condition').textContent=scene.condition[lang]
    $('#scene-description').textContent=scene.alt[lang]
    $('.count b').textContent=digit(selected+1)
    figure.dataset.scene=scene.id
  }
  async function loadBand(scene,band){
    const img=new Image(1440,720)
    img.className='channel '+band
    img.alt=''
    img.draggable=false
    const {small,src}=scene[band]
    if(small) {
      img.sizes=data.sceneSizes
      img.srcset=small+' 768w, '+src+' 1440w'
    }
    img.src=src
    await img.decode()
    if (!img.naturalWidth) throw Error('Incomplete pair')
    return img
  }
  async function changeScene(delta) {
    requested=(requested+delta+data.images.length)%data.images.length
    const id=++generation,scene=data.images[requested]
    figure.setAttribute('aria-busy','true')
    status.textContent=data.load[lang]
    status.classList.add('sr')
    try{
      const layers=await Promise.all(['ir','rgb'].map(band=>loadBand(scene,band)))
      if(id!==generation)return
      // Never show the RGB view from one scene over a thermal view from another.
      $('.layers').replaceChildren(...layers)
      selected=requested
      showCaption()
      status.textContent=''
    } catch {
      if(id===generation) {
        requested=selected
        status.classList.remove('sr')
        status.textContent=data.error[lang]
      }
    } finally {
      if(id===generation) figure.setAttribute('aria-busy','false')
    }
  }
  $('.prev').addEventListener('click',()=>changeScene(-1))
  $('.next').addEventListener('click',()=>changeScene(1))

  // Four possible probes, each scored by two fixed rules. The text stays in the page for translation.
  const choices=all('.probe-options button')
  const answers=all('.probe-output')
  choices.forEach((control,index)=>control.addEventListener('click',()=>{
    choices.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===index)))
    answers.forEach((answer,k)=>{answer.hidden=k!==index})
  }))

  const paper=$('.paper-view'), trigger=$('.paper-trigger')
  if(paper?.showModal&&trigger){
    const viewport=$('.paper-window'), size=$('.paper-scale')
    const mode=(detail)=>{
      paper.classList.toggle('detail',detail)
      size.firstElementChild.hidden=detail
      size.lastElementChild.hidden=!detail
      viewport.scrollTo(0,0)
    }
    trigger.hidden=false
    trigger.addEventListener('click',()=>{
      const image=$('.manuscript-image').cloneNode()
      image.loading='eager'
      image.removeAttribute('data-alt')
      viewport.replaceChildren(image)
      mode(window.innerWidth<760||window.innerHeight<490)
      paper.showModal()
      document.body.classList.add('reading')
    })
    size.addEventListener('click',()=>mode(!paper.classList.contains('detail')))
    $('.paper-close').addEventListener('click',()=>paper.close())
    paper.addEventListener('click',event=>{
      if(event.target!==paper)return
      const r=paper.getBoundingClientRect()
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)paper.close()
    })
    paper.addEventListener('keydown',event=>{
      if(!paper.classList.contains('detail')||event.altKey||event.ctrlKey||event.metaKey)return
      const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
      const direction=steps[event.key]
      if(!direction)return
      event.preventDefault()
      viewport.scrollBy(direction[0]*Math.round(viewport.clientWidth*.45),direction[1]*Math.round(viewport.clientHeight*.45))
    })
    paper.addEventListener('close',()=>{
      if(paper.open)return
      document.body.classList.remove('reading')
      viewport.replaceChildren()
      trigger.focus({preventScroll:true})
    })
    window.addEventListener('pagehide',()=>{if(paper.open)paper.close()})
  }

  // Posters are regular relative MP4 links with no preload or third-party players.
  // The player gets its first source only in response to a user gesture.
  const theater=$('.screening')
  if(theater?.showModal){
    const tiles=all('.film')
    const closeButton=$('.dismiss')
    const notice=$('.cinema-error')
    const cc=$('.caption-switch')
    const preferences={zh:true,en:false}
    let selectedTrack=null
    cc.addEventListener('click',()=>{
      if(!selectedTrack)return
      const enabled=selectedTrack.mode!=='showing'
      for(const t of Array.from(theater.querySelector('video').textTracks))t.mode='disabled'
      selectedTrack.mode=enabled?'showing':'disabled'
      preferences[lang]=enabled
      cc.setAttribute('aria-pressed',String(enabled))
    })
    let playing=0
    let opener=null
    function clearPlayer(){
      const v=theater.querySelector('video')
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
    function showFilm(index){
      if(theater.open)clearPlayer()
      const link=tiles[index], film=data.films[index]
      playing=index
      $('#film-heading').textContent=link.querySelector('strong').textContent
      $('#edition').textContent=link.querySelector('small').textContent
      $('#synopsis').textContent=film.description[lang]
      notice.hidden=true
      notice.querySelector('a').href=link.href
      const previous=theater.querySelector('video')
      const player=previous.cloneNode(false)
      previous.replaceWith(player)
      player.width=Number(link.dataset.width)
      player.height=Number(link.dataset.height)
      player.style.aspectRatio=player.width+' / '+player.height
      player.addEventListener('error',()=>{
        if(theater.open&&player.isConnected&&player.hasAttribute('src'))notice.hidden=false
      })
      selectedTrack=null
      cc.hidden=true
      if(film.captions.length&&window.VTTCue){
        const tracks=film.captions.every(row=>row[3])?['zh','en']:['zh']
        for(const [i,locale] of tracks.entries()){
          const track=player.addTextTrack('subtitles',locale==='zh'?'中文':'English',locale)
          for(const row of film.captions){
            const cue=new VTTCue(Number(row[0]),Number(row[1]),row[2+i])
            // The feature uses a title strip above the picture and burnt-in English below.
            if(row[3]){
              cue.snapToLines=false
              cue.line=15
              cue.lineAlign='start'
            }else cue.line=1
            track.addCue(cue)
          }
          if(locale===lang)selectedTrack=track
          track.mode=lang===locale&&preferences[lang]?'showing':'disabled'
        }
        if(selectedTrack){
          cc.hidden=false
          const sync=()=>{
            if(player.isConnected&&player.hasAttribute('src')&&selectedTrack){
              cc.setAttribute('aria-pressed',String(selectedTrack.mode==='showing'))
            }
          }
          cc.setAttribute('aria-pressed',String(selectedTrack.mode==='showing'))
          player.textTracks.addEventListener('change',sync)
        }
      }
      if(!theater.open){
        theater.showModal()
        document.body.classList.add('watching')
      }
      player.src=link.href
      player.play().catch(()=>{ /* The native Play control remains available. */ })
    }
    $('.hero-film')?.addEventListener('click',event=>{
      opener=event.currentTarget
      showFilm(0)
    })
    tiles.forEach((tile,index)=>{
      tile.setAttribute('aria-haspopup','dialog')
      tile.addEventListener('click',event=>{
        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
        event.preventDefault()
        opener=tile
        showFilm(index)
      })
    })
    $('.next-film').hidden=tiles.length<2
    $('.next-film').addEventListener('click',()=>showFilm((playing+1)%tiles.length))
    closeButton.addEventListener('click',()=>theater.close())
    theater.addEventListener('click',event=>{
      if(event.target!==theater)return
      const r=theater.getBoundingClientRect()
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)theater.close()
    })
    theater.addEventListener('close',()=>{
      if(theater.open)return
      clearPlayer()
      document.body.classList.remove('watching')
      opener?.focus({preventScroll:true})
    })
    window.addEventListener('pagehide',()=>{if(theater.open)theater.close()})
  }

  if(!theater?.showModal) $('.hero-film')?.remove()

  function toggleMenu(open) {
    menu.setAttribute('aria-expanded',String(open))
    nav.classList.toggle('open',open)
  }
  menu.addEventListener('click',event=>{
    toggleMenu(!nav.classList.contains('open'))
    if(nav.classList.contains('open') && !event.detail) nav.querySelector('a').focus({preventScroll:true})
  })
  document.addEventListener('click',event=>{if(!menu.contains(event.target))toggleMenu(false)})
  document.addEventListener('focusin',event=>{if(!header.contains(event.target))toggleMenu(false)})
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && nav.classList.contains('open')) {
      toggleMenu(false)
      menu.focus()
    }
  })
  const small=matchMedia('(max-width: 800px)')
  small.addEventListener('change',()=>toggleMenu(false))
  nav.addEventListener('click',event=>{
    const a=event.target.closest('a')
    if(!a || !small.matches)return
    toggleMenu(false)
    const section=$(a.hash)
    section.tabIndex=-1
    section.focus({preventScroll:true})
  })
  function updateNav() {
    const threshold=header.offsetHeight+Math.max(60,innerHeight*.18)
    const bottom=scrollY+innerHeight>=doc.scrollHeight-3
    const match=bottom?activeNav.at(-1):activeNav.filter(([,section])=>section.getBoundingClientRect().top<threshold).at(-1)
    for(const [a] of activeNav) {
      if(match?.[0]===a)a.setAttribute('aria-current','location')
      else a.removeAttribute('aria-current')
    }
  }
  let queued=false
  window.addEventListener('scroll',()=>{
    if(!queued) requestAnimationFrame(()=>{queued=false;updateNav()})
    queued=true
  },{passive:true})
  window.addEventListener('resize',updateNav)
  function refreshLanguageLink() {
    const other=lang==='zh'?'en':'zh'
    const next=local?'?lang='+other:data.filename[other]
    language.setAttribute('href',next+location.hash)
    language.hreflang=other==='zh'?'zh-CN':'en'
  }
  function readingPosition(){
    const top=header.offsetHeight+16
    const atEnd=scrollY+innerHeight>=doc.scrollHeight-3
    if (atEnd) return ()=>scrollTo(0,doc.scrollHeight)
    if (scrollY<3) return ()=>scrollTo(0,0)
    const candidates=all('[data-preserve],article,.totals,.compare,footer,h2').map(el=>({el,rect:el.getBoundingClientRect()}))
      .filter(({rect})=>rect.bottom>top && rect.top<innerHeight)
    const nearest=candidates.sort((a,b)=>Math.abs(a.rect.top-top)-Math.abs(b.rect.top-top))[0]
    return ()=>{if(nearest)scrollBy(0,nearest.el.getBoundingClientRect().top-nearest.rect.top)}
  }
  function setLanguage(next,changeURL){
    const restore=readingPosition()
    lang=next
    doc.lang=lang==='zh'?'zh-CN':'en'
    for (const key of ['t','aria-label','alt','content']) {
      const attr='data-'+key
      for (const el of all('['+attr+']')) {
        const translated=data.dictionary[el.getAttribute(attr)][lang]
        if(key==='t')el.textContent=translated
        else el.setAttribute(key,translated)
      }
    }
    const canonical=data.base+(lang==='en'?data.filename.en:'')
    $('link[rel=canonical]').href=canonical
    $('meta[property="og:url"]').content=canonical
    $('meta[property="og:locale"]').content=lang==='zh'?'zh_CN':'en_US'
    $('meta[property="og:locale:alternate"]').content=lang==='zh'?'en_US':'zh_CN'
    showCaption()
    showSplit()
    if(status.textContent)status.textContent=figure.getAttribute('aria-busy')==='true'?data.load[lang]:data.error[lang]
    if(changeURL){
      const target=new URL(location.href)
      if(local) target.searchParams.set('lang',lang)
      else {
        target.pathname=target.pathname.replace(/[^/]*$/,'')+(lang==='en'?data.filename.en:'')
        target.searchParams.delete('lang')
      }
      // Some file viewers disallow history changes. Translation still works in place.
      try {history.replaceState(null,'',target.href)} catch {}
    }
    refreshLanguageLink()
    restore()
    updateNav()
  }
  language.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return
    event.preventDefault()
    toggleMenu(false)
    setLanguage(lang==='zh'?'en':'zh',true)
  })
  function syncLocation(){
    const param=new URLSearchParams(location.search).get('lang')
    const next=local && ['zh','en'].includes(param) ? param : location.pathname.endsWith('/en.html')?'en':'zh'
    if(next!==lang)setLanguage(next,false)
    if(location.hash==='#credits')$('#credits').open=true
    refreshLanguageLink()
    updateNav()
  }
  window.addEventListener('popstate',syncLocation)
  window.addEventListener('hashchange',syncLocation)
  window.addEventListener('pageshow',()=>{showSplit();updateNav()})
  doc.classList.remove('no-js')
  syncLocation()
  showCaption()
  showSplit()
})()
