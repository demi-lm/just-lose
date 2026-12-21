const M=require('../../model')
const P=require('../../planner')
const F=require('../../food')
const C=require('../../catalog')
const S=require('../../services')
const {Band}=require('../../band')
const STORE='just-lose.v1'
const copy=x=>JSON.parse(JSON.stringify(x))
const ds=e=>e.currentTarget.dataset
const tip=title=>wx.showToast({title,icon:'none',duration:2400})
function error(e) {
  if(String(e.errMsg||'').includes('cancel'))return
  tip(e.message||'操作未完成，请检查权限和网络')
}
const blankLive={bpm:'',source:'',reading:'',status:'未连接',devices:[],busy:false,connected:false}
const tabs=['训练','饮食','场馆','档案']
Page({
  data:{
    ...blankLive,tabs,icons:['calendar','food','bar','user'],tab:0,broken:false,ready:false,panel:'',f:{},search:'',
    weekdays:M.weekdays,levels:['入门','进阶'],focuses:['减脂','力量'],durations:[20,30,40,50,60,75,90],
    periods:F.periods,scales:['千卡','千焦'],units:['克','毫升'],feels:['轻松','合适','吃力'],
    catalog:C.catalog,online:S.online,week:[],items:[],gyms:[],people:[],results:[],pending:[],
    shift:0,selected:0,foodDate:'',today:'',queryPerson:'',queryGym:'',manual:''
  },
  onLoad(){
    try{this.db=wx.getStorageSync(STORE)||M.empty()}catch(e){this.setData({broken:true});return}
    this.band=new Band(s=>this.setData(s),n=>this.rate(n,'蓝牙'))
    this.refresh({selected:M.idx(new Date()),foodDate:M.key(new Date())})
  },
  onShow(){
    if(!this.db)return
    this.checkDate()
    clearInterval(this.clock)
    this.clock=setInterval(()=>this.checkDate(),30000)
  },
  onHide(){clearInterval(this.clock);this.disconnect()},
  onUnload(){this.onHide()},
  checkDate(){
    const now=new Date()
    if(this.data.today!==M.key(now)){
      this.disconnect()
      this.refresh({shift:0,selected:M.idx(now),foodDate:M.key(now),panel:''})
    }
  },
  refresh(patch={}){
    const d={...this.data,...patch}
    const p=M.active(this.db),g=M.venue(this.db),now=new Date(),today=M.key(now)
    const gyms=this.db.gyms.map(v=>({id:v.id,name:v.name,count:v.items.length,active:v===g}))
    const people=this.db.people.map(v=>({id:v.id,name:v.name,active:v===p,demo:!!v.demo}))
    const base={...patch,today,ready:!!p,gyms,people,hasGyms:!!gyms.length,
      filteredPeople:people.filter(x=>x.name.includes(d.queryPerson)),filteredGyms:gyms.filter(x=>x.name.includes(d.queryGym))}
    if(!p){this.setData({...base,person:null,gym:null,meals:[],week:[],items:[],day:null,history:[],stats:null});return}
    const week=P.week(p,g,now,d.shift),day=week[d.selected]
    const meals=p.meals.filter(v=>v.date===d.foodDate)
    const items=(g?g.items:[]).map(it=>({...it,spec:C.spec(it.key),weight:P.load(p,it,!!p.limits[today]||P.body(p).cautious)}))
    const history=Object.keys(p.history).sort().reverse().slice(0,8).map(date=>({date,kg:p.history[date]}))
    const person={id:p.id,name:p.name,age:p.age,weight:p.weight,height:p.height,level:p.level,focus:p.focus,
      minutes:p.minutes,demo:!!p.demo,days:p.days.filter(Boolean).length}
    const limit=p.limits[today]||0
    this.setData({...base,person,gym:g?{id:g.id,name:g.name,demo:!!g.demo}:null,week,day,limit,history,
      weekTitle:week[0].date.slice(5).replace('-','.')+' – '+week[6].date.slice(5).replace('-','.'),
      planned:week.filter(x=>x.mins).length,completed:week.filter(x=>x.done).length,
      minutes:week.reduce((sum,x)=>sum+x.mins,0),stats:P.body(p),meals,
      kcal:Math.round(meals.reduce((sum,x)=>sum+x.kcal,0)*10)/10,
      scanned:meals.some(m=>m.source==='Open Food Facts'),
      items,filtered:items.filter(x=>(x.name+x.spec.name+x.note+x.spec.group).toLowerCase().includes(d.search.trim().toLowerCase()))})
  },
  // 写入成功后再切换 UI。存储失败时保留编辑内容和原有档案。
  change(fn,patch={},message=''){
    try{
      const next=copy(this.db)
      fn(next)
      try{wx.setStorageSync(STORE,next)}catch(e){throw Error('保存失败，请检查本机空间')}
      if(this.db.pid!==next.pid)this.disconnect()
      this.db=next
      this.refresh({panel:'',f:{},detail:null,results:[],pending:[],manual:'',...patch})
      if(message)tip(message)
      return true
    }catch(e){error(e);return false}
  },
  demo(){if(!this.db.people.length&&!this.db.gyms.length)this.change(db=>Object.assign(db,M.demo()))},
  tab(e){
    const tab=Number(ds(e).tab)
    this.refresh({tab,search:'',queryGym:'',queryPerson:'',panel:'',pending:[],results:[]})
    wx.pageScrollTo({scrollTop:0,duration:0})
  },
  weekChange(e){
    const delta=+ds(e).delta
    const shift=delta?this.data.shift+delta:0
    if(Math.abs(shift)>52)return tip('最多查看前后 52 周')
    this.refresh({shift,selected:shift?0:M.idx(new Date())})
  },
  selectDay(e){this.refresh({selected:+ds(e).i});wx.pageScrollTo({scrollTop:0,duration:150})},
  toggleLog(e){
    const day=this.data.day
    if(!day.mins||day.future)return
    if(day.done){
      S.confirm('撤销打卡？','这天将重新按照当前档案排课。').then(ok=>{
        if(ok)this.change(db=>delete M.active(db).logs[day.date])
      })
      return
    }
    const hard=ds(e).feel==='hard'
    this.change(db=>{
      const p=M.active(db)
      p.logs[day.date]={title:day.title,mins:day.mins,hard,gymName:day.gymName,
        moves:day.moves.map(m=>({...m,id:''})),reason:hard?'已记录吃力，后两天适当减量。':'训练已完成，记得补水和休息。'}
    },{},'已打卡')
  },
  open(e){
    const {panel,id}=ds(e)
    let f={}
    if(panel==='person'){
      const p=this.db.people.find(x=>x.id===id)
      if(p){
        const {age,height,weight,name,days,level,focus,minutes,caution}=p
        f={id,age,height,weight,name,days:days.slice(),level,focus,minutes,caution}
      }else f=M.profile()
    }
    if(panel==='gym')f=id?{id,name:this.data.gym.name}:{name:''}
    if(panel==='item'){
      const it=id&&M.venue(this.db).items.find(x=>x.id===id)
      f=it?copy(it):C.machine('press')
    }
    if(panel==='meal')return this.meal(id?this.data.meals.find(m=>m.id===id):F.blank())
    this.setData({panel,f,manual:'',results:[],pending:[],detail:null,itemSpec:C.spec(f.key)})
  },
  close(){this.setData({panel:'',f:{},manual:'',results:[],pending:[],detail:null})},
  input(e){
    const {field}=ds(e)
    const value=e.detail.value
    if(['search','queryPerson','queryGym'].includes(field))this.refresh({[field]:value})
    else if(field==='manual')this.setData({manual:value})
    else this.form(field,value)
  },
  form(field,value){
    const f={...this.data.f,[field]:value}
    const patch={f}
    if(this.data.panel==='meal'){try{patch.preview=F.kcal(f)}catch(e){patch.preview='—'}}
    this.setData(patch)
  },
  choose(e){
    const {field,value}=ds(e)
    if(field==='days'){
      const days=this.data.f.days.slice()
      days[+value]=!days[+value]
      this.form('days',days)
    }else if(field==='key'){
      const m=C.machine(value),old=this.data.f
      this.setData({f:{...old,...m,note:old.note,name:old.name===C.spec(old.key).name?m.name:old.name},itemSpec:C.spec(value)})
    }else if(field==='enabled'||field==='caution')this.form(field,!this.data.f[field])
    else this.form(field,field==='minutes'?Number(value):value)
  },
  save(){
    const {panel,f,today,foodDate,pending}=this.data
    if(panel==='person')this.change(db=>M.savePerson(db,f,today),{tab:0,selected:M.idx(new Date()),shift:0,queryPerson:'',foodDate:today},'计划已更新')
    if(panel==='gym')this.change(db=>M.saveGym(db,f),{tab:2,queryGym:'',search:''},'场馆已保存')
    if(panel==='item')this.change(db=>M.saveItem(db,f),{tab:2,search:''},'器械已保存')
    if(panel==='meal'){
      if(this.change(db=>F.saveMeal(M.active(db),f,foodDate),{},'已记录')&&pending.length)this.meal(pending[0],pending.slice(1))
    }
    if(panel==='load')this.change(db=>P.feedback(M.active(db),this.data.detail,f.kg,f.feel),{},'已更新个人试重')
  },
  switchTo(e){
    const {type,id}=ds(e)
    if(type==='people')this.change(db=>{db.pid=id},{tab:0,selected:M.idx(new Date()),shift:0,foodDate:this.data.today})
    if(type==='gyms')this.change(db=>{db.gid=id},{tab:2,search:''})
  },
  async remove(e) {
    const {id,type}=ds(e)
    const content={people:'同时清除该人的饮食、训练、体重和个人试重。',gyms:'同时清除场馆内器械及相关个人试重。',items:'清除这台器械及其试重。',meal:'从当天的饮食中移除这条记录。'}
    if(!await S.confirm('确认删除？',content[type]+'此操作无法撤销。','删除'))return
    this.change(db=>{
      if(type==='meal')M.active(db).meals=M.active(db).meals.filter(m=>m.id!==id)
      else M.remove(db,type,id)
    },{search:'',queryGym:'',queryPerson:''},'已删除')
  },
  async erase(){
    if(!await S.confirm('清空全部本机数据？','所有人的档案、训练和场馆将永久移除。','全部清空'))return
    try{wx.removeStorageSync(STORE)}catch(e){return tip('清空失败')}
    this.disconnect()
    this.db=M.empty()
    this.refresh({tab:0,panel:'',f:{},detail:null,results:[],filtered:[],pending:[],shift:0,selected:M.idx(new Date()),foodDate:M.key(new Date())})
  },
  detail(e){
    const {id,index}=ds(e)
    const it=id&&this.data.items.find(x=>x.id===id)
    if(!it){
      const move=this.data.day.moves[+index]
      if(move&&move.tip)wx.showModal({title:move.move,content:move.tip,showCancel:false})
      return
    }
    const prev=M.active(this.db).loads[id]
    this.setData({panel:'load',detail:{...it,links:C.links(it),prev:prev?prev.kg+' kg':'还没有记录'},f:{kg:'',feel:'合适'}})
  },
  copyLink(e){wx.setClipboardData({data:this.data.detail.links[ds(e).kind]})},
  dateChanged(e){this.refresh({foodDate:e.detail.value})},
  meal(value,pending=[]){
    const f={...F.blank(),...value}
    let preview='—'
    try{preview=F.kcal(f)}catch(e){}
    this.setData({panel:'meal',preview,f,pending})
  },
  skip(){const q=this.data.pending;if(q.length)this.meal(q[0],q.slice(1));else this.close()},
  async scan(){
    let code
    try{
      await S.privacy()
      const scan=await S.call('scanCode',{scanType:['barCode']})
      code=F.gtin(scan.result)
    }catch(e){error(e);return}
    const previous=M.active(this.db).meals.find(m=>m.barcode===code)
    if(previous){
      const {name,unit,scale,energy,source}=previous
      this.meal({name,unit,scale,energy,source,barcode:code})
      return tip('已读取本人上次记录，请核对')
    }
    let result
    if(S.online&&await S.confirm('查询包装热量？','仅将商品条码经云函数发给 Open Food Facts。可取消并按包装手填。','查询')){
      try{result=(await S.recognize({kind:'barcode',code}))[0]}catch(e){error(e)}
    }
    this.meal(result?{...result,source:'Open Food Facts',barcode:code}:{barcode:code,source:'包装手填'})
  },
  async photo(e){
    const {kind}=ds(e),pid=this.db.pid,gid=this.db.gid
    try{
      const rows=await S.photo(kind)
      if(!rows||pid!==this.db.pid||gid!==this.db.gid)return
      if(!rows.length)return tip('没有识别到，请换角度或手填')
      if(kind==='food'){
        const queue=rows.map(x=>({...x,source:'照片估算'}))
        this.meal(queue[0],queue.slice(1))
      }else{
        const results=rows.map(k=>({...C.machine(k),checked:!this.data.items.some(it=>it.key===k)}))
        this.setData({panel:'results',results})
      }
    }catch(e){error(e)}
  },
  check(e){
    const results=copy(this.data.results)
    results[+ds(e).i].checked=!results[+ds(e).i].checked
    this.setData({results})
  },
  accept(){
    const list=this.data.results.filter(r=>r.checked)
    if(!list.length)return tip('请选择需要添加的器械')
    this.change(db=>{
      const g=M.venue(db)
      list.forEach(r=>{
        let name=r.name,n=1
        while(g.items.some(it=>it.name===name))name=r.name+' '+(++n)
        M.saveItem(db,{...r,name})
      })
    },{search:''},'已添加并更新计划')
  },
  rate(bpm,source,peak=bpm,ts=Date.now()){
    const p=M.active(this.db)
    if(!p)return
    const day=M.key(new Date()),h=P.heart(p,peak)
    const raised=h.rank>(p.limits[day]||0)
    if(raised){
      P.adapt(p,peak,day)
      try{wx.setStorageSync(STORE,this.db)}catch(e){tip('当日调整未能持久保存')}
      this.refresh()
      if(h.rank===2)wx.showModal({title:'请先暂停训练',content:h.text,showCancel:false})
    }
    clearTimeout(this.expiry)
    const t=new Date(ts)
    this.setData({bpm,source:source+' · '+('0'+t.getHours()).slice(-2)+':'+('0'+t.getMinutes()).slice(-2),reading:(peak!==bpm?'峰值 '+peak+' · ':'')+h.text})
    this.expiry=setTimeout(()=>this.setData({bpm:'',source:'',reading:'读数已过期，请重新测量'}),source==='蓝牙'?20000:60000)
  },
  applyHR(){
    try{
      const {last,peak,n}=P.importRates(this.data.manual)
      this.rate(last.bpm,n>1?'导入 '+n+' 条':'手填',peak,last.ts)
      this.refresh({tab:0,panel:'',shift:0,selected:M.idx(new Date()),manual:''})
    }catch(e){error(e)}
  },
  findBand(){this.band.scan().catch(error)},
  connect(e){this.band.connect(ds(e).id).catch(error)},
  disconnect(){
    clearTimeout(this.expiry)
    if(this.band)this.band.stop()
    this.setData({...blankLive,manual:''})
  },
  privacy(){
    if(wx.openPrivacyContract)wx.openPrivacyContract({fail:()=>tip('请在正式小程序中查看')})
    else tip('请在正式版微信中查看')
  }
})
