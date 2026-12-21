const {machine,spec}=require('./catalog')
const weekdays=['一','二','三','四','五','六','日']
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)
const pad=n=>('0'+n).slice(-2)
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
function offset(d,n) {return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12)}
const idx=d=>(d.getDay()+6)%7
const empty=()=>({people:[],gyms:[],pid:'',gid:''})
function profile() {
  return {name:'',age:'',height:'',weight:'',days:[true,false,true,false,true,false,false],minutes:40,
    level:'入门',focus:'减脂',caution:false,meals:[],loads:{},logs:{},limits:{},history:{}}
}
function demo(now=new Date()) {
  const p=Object.assign(profile(),{id:uid(),name:'小满',age:28,height:168,weight:66,demo:true})
  p.history[key(now)]=66
  const gym={id:uid(),name:'示例训练馆',demo:true,items:['leg','pull','press','bike','ellipse','row','db'].map(k=>({
    ...machine(k),id:uid(),min:k==='db'?1:spec(k).weighted?2.5:'',step:k==='db'?1:spec(k).weighted?2.5:''
  }))}
  return {pid:p.id,gid:gym.id,gyms:[gym],people:[p]}
}
const active=db=>db.people.find(p=>p.id===db.pid)
const venue=db=>db.gyms.find(g=>g.id===db.gid)
function required(value,max=24) {
  const s=String(value||'').trim()
  if (!s || s.length>max) throw Error('请填写 1–'+max+' 个字的名称')
  return s
}
function num(v,low,high,label,integer=false) {
  if(!/^\d+(\.\d+)?$/.test(String(v).trim()) || +v<low || +v>high || (integer && !Number.isInteger(+v)))
    throw Error(label+'需为 '+low+'–'+high+(integer?' 的整数':''))
  return +v
}
function savePerson(db,f,today) {
  const p=db.people.find(x=>x.id===f.id)||Object.assign(profile(),{id:uid()})
  const name=required(f.name,12)
  if(db.people.some(x=>x.id!==p.id && x.name===name)) throw Error('此昵称已有档案')
  const age=num(f.age,20,99,'年龄',true), height=num(f.height,90,250,'身高'), weight=num(f.weight,25,400,'体重')
  const count=f.days.filter(Boolean).length
  if(count<1 || count>6) throw Error('请选择 1–6 个训练日')
  Object.assign(p,{name,age,height,weight,minutes:num(f.minutes,20,90,'时长',true),
    days:f.days.slice(),focus:f.focus,level:f.level,caution:!!f.caution})
  p.history[today]=weight
  if(!db.people.includes(p))db.people.push(p)
  db.pid=p.id
  if(!p.demo && (!venue(db)||venue(db).demo)) {
    const real=db.gyms.find(g=>!g.demo)
    if(real)db.gid=real.id
    else saveGym(db,{name:'我的健身房'})
  }
}
function saveGym(db,f) {
  const g=db.gyms.find(v=>v.id===f.id)||{id:uid(),items:[]}
  const name=required(f.name,18)
  if(db.gyms.some(v=>v.id!==g.id && v.name===name))throw Error('此健身房已有档案')
  g.name=name
  if(!db.gyms.includes(g))db.gyms.push(g)
  db.gid=g.id
}
function saveItem(db,f) {
  const g=venue(db)
  if(!g)throw Error('请先创建健身房')
  const m=spec(f.key),name=required(f.name)
  if(g.items.some(v=>v.name===name && v.id!==f.id))throw Error('同名器械已存在，可加编号')
  const old=g.items.find(v=>v.id===f.id)
  const min=m.weighted && f.min!==''?num(f.min,0,250,'起始重量'):''
  const step=m.weighted && f.step!==''?num(f.step,0.1,50,'增量'):''
  const item={id:old?old.id:uid(),name,key:m.key,min,step,note:String(f.note||'').trim().slice(0,80),enabled:m.key!=='other' && !!f.enabled}
  if(old) {
    if(old.key!==item.key)db.people.forEach(p=>delete p.loads[old.id])
    Object.assign(old,item)
  } else g.items.push(item)
  return item.id
}
function remove(db,type,id) {
  if(type==='people') {
    db.people=db.people.filter(p=>p.id!==id)
    if(id===db.pid)db.pid=db.people.length?db.people[0].id:''
    return
  }
  const gym=type==='gyms'?db.gyms.find(g=>g.id===id):venue(db)
  if(!gym)return
  const removed=gym.items.filter(i=>type==='gyms'||i.id===id)
  db.people.forEach(p=>removed.forEach(i=>delete p.loads[i.id]))
  if(type==='gyms'){
    db.gyms=db.gyms.filter(g=>g.id!==id)
    if(id===db.gid)db.gid=db.gyms.length?db.gyms[0].id:''
  }else gym.items=gym.items.filter(i=>i.id!==id)
}
module.exports={weekdays,uid,key,offset,idx,profile,empty,demo,active,venue,required,num,saveGym,savePerson,saveItem,remove}
