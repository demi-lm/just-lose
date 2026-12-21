// 浏览器仅模拟本地 API。无账号、网络请求、蓝牙或图片上传。
let page,toastTimer
const cached={},main=document.querySelector('main')
function require(path){
  const n=path.replace(/^(\.\.?\/)+/,'')
  if(!cached[n]){cached[n]={exports:{}};modules[n](cached[n],require)}
  return cached[n].exports
}
function toast(title){
  const el=document.querySelector('output')
  el.textContent=title;el.hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2600)
}
const wx={
  getStorageSync:k=>JSON.parse(localStorage.getItem('preview.'+k)||'null'),
  setStorageSync:(k,v)=>localStorage.setItem('preview.'+k,JSON.stringify(v)),
  removeStorageSync:k=>localStorage.removeItem('preview.'+k),
  showToast:({title})=>toast(title),
  pageScrollTo:()=>window.scrollTo(0,0),
  setClipboardData:async({data})=>{try{await navigator.clipboard.writeText(data);toast('链接已复制')}catch(e){window.prompt('复制链接',data)}},
  showModal:({title,content,showCancel,success})=>{
    const body=title+'\n\n'+content
    if(showCancel===false)alert(body)
    else success({confirm:confirm(body)})
  }
}
function Page(def){
  page=def
  def.setData=patch=>{
    const previous=def.data.panel
    const field=document.activeElement?.dataset?.field
    const cursor=field&&document.activeElement.selectionStart
    const top=document.querySelector('section')?.scrollTop||0
    Object.assign(def.data,patch)
    main.innerHTML=render(def.data)
    const box=document.querySelector('section')
    if(box&&previous===def.data.panel)box.scrollTop=top
    document.body.style.overflow=box?'hidden':''
    if(field && previous===def.data.panel){
      const el=document.querySelector('[data-field="'+field+'"]')
      if(el){el.focus({preventScroll:true});el.setSelectionRange(cursor,cursor)}
    }
  }
  def.onLoad()
}
for(const [event,attr] of [['click','bindtap'],['input','bindinput'],['change','bindchange']]){
  main.addEventListener(event,e=>{
    const el=e.target.closest('[data-'+attr+']')
    if(!el)return
    const handler=el.dataset[attr]
    if(['photo','scan','findBand','privacy'].includes(handler))return toast('请在微信真机上使用此功能')
    page[handler]({currentTarget:el,detail:{value:el.value}})
  })
}
require('pages/main/index')
window.addEventListener('focus',()=>{if(page?.db)page.checkDate()})
