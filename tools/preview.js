// 只编译本项目用到的 WXML 子集，供无微信开发者工具时验证本地交互。
const fs=require('node:fs')
const path=require('node:path')
const base=path.resolve(__dirname,'..','miniprogram')
const read=f=>fs.readFileSync(path.join(base,f),'utf8')
const page=f=>read('pages/main/'+f)
function expand(file){
  return page(file).replace(/<include src="([\w.]+)"\s*\/>/g,(_,f)=>expand(f))
}
function parse(s){
  const tree={children:[]},stack=[tree]
  const re=/<(\/?)([\w-]+)((?:[^"<>]|"[^"]*")*)>|([^<]+)/g
  let m
  while((m=re.exec(s))){
    const parent=stack.at(-1)
    if(m[4]){if(m[4].trim())parent.children.push({text:m[4].trim()});continue}
    if(m[1]){if(stack.pop().tag!==m[2])throw Error('未匹配标签 '+m[2]);continue}
    const a={}
    for(const [,k,v] of m[3].matchAll(/([:\w-]+)(?:="([^"]*)")?/g))a[k]=v??''
    const child={tag:m[2],a,children:[]}
    parent.children.push(child)
    if(!m[3].endsWith('/'))stack.push(child)
  }
  if(stack.length!==1)throw Error('标签未关闭')
  return tree.children
}
function escape(v){
  return String(v==null?'':v).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
}
function markup(str) {
  return str.split(/({{[^{}]*}})/g).map(q=>q.startsWith('{{')?'esc('+q.slice(2,-2)+')':JSON.stringify(q)).join('+')
}
function renderCode(nodes){
  let code=''
  for(const node of nodes){
    if(node.text){code+='o+='+markup(node.text)+';\n';continue}
    const {tag,a,children}=node
    const unwrap=x=>x.slice(2,-2)
    if(a['wx:for'])code+='('+unwrap(a['wx:for'])+').forEach((item,index)=>{\n'
    if(a['wx:if'])code+='if('+unwrap(a['wx:if'])+'){\n'
    if('wx:else' in a)code+='else{\n'
    const name={view:'div',text:'span','scroll-view':'section',input:'input',textarea:'textarea',picker:'label'}[tag]
    if(!name&&tag!=='block')throw Error(tag)
    if(name){
      code+='o+="<'+name+'";'
      for(let [k,v] of Object.entries(a)){
        if(k.startsWith('wx:')||['enhanced','show-scrollbar','scroll-y'].includes(k))continue
        if(tag==='picker'&&k!=='class')continue
        if(tag==='textarea'&&k==='value')continue
        if(k==='type'&&['digit','number'].includes(v)){k='inputmode';v='decimal'}
        if(k.startsWith('bind'))k='data-'+k
        code+='o+='+JSON.stringify(' '+k+'="')+'+'+markup(v)+'+\'"\';'
      }
      code+='o+=">";'
      if(tag==='textarea')code+='o+='+markup(a.value)+';'
      if(tag==='picker')code+='o+=\'<input type="date" data-bindchange="'+a.bindchange+'" max="\'+esc(today)+\'" value="\'+esc(foodDate)+\'">\';'
    }
    code+=renderCode(children)
    if(name&&name!=='input')code+='o+="</'+name+'>";\n'
    if(a['wx:if']||'wx:else' in a)code+='}\n'
    if(a['wx:for'])code+='});\n'
  }
  return code
}
function compile(){
  const code='function render(data){let o="";with(data){\n'+renderCode(parse(expand('index.wxml')))+'}return o}'
  return code
}
function bundle(){
  const modules=['config','catalog','model','planner','food','services','band','pages/main/index']
  const js=modules.map(k=>JSON.stringify(k)+':function(module,require){\n'+read(k+'.js')+'\n}').join(',\n')
  const style=page('index.wxss').replace('@import "icons.wxss";',page('icons.wxss')).replace(/([\d.]+)rpx/g,(_,n)=>'calc(var(--r) * '+n+')').replace(/\bpage\{/,'body{')
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>轻练周记 · 本机交互预览</title><style>'+
    style+fs.readFileSync(path.join(__dirname,'preview.css'),'utf8')+'</style><body><aside>轻练周记 · 本机预览　蓝牙、拍照、扫码需在微信中使用</aside><main></main><output hidden></output><script>\n'+
    'const modules={'+js+'};const esc='+escape.toString()+';\n'+compile()+'\n'+fs.readFileSync(path.join(__dirname,'runtime.js'),'utf8')+'\n</script></body></html>'
  const out=path.join(__dirname,'..','dist')
  fs.mkdirSync(out,{recursive:true})
  fs.writeFileSync(path.join(out,'JustLose-preview.html'),html)
  return html
}
if(require.main===module)bundle()
module.exports={compile,escape,expand,bundle}
