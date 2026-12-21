const {key,offset,idx,weekdays,num}=require('./model')
const {spec}=require('./catalog')

function body(p) {
  const bmi=p.weight/Math.pow(p.height/100,2)
  const cautious=p.caution || p.age>70 || bmi<18.5
  const max=220-p.age
  const zone=cautious?'按专业建议':Math.round(max*0.5)+'–'+Math.round(max*0.70)
  const hint=cautious?'使用保守模式，暂停减脂目标及自动心率分区。请先咨询专业人员。':
    bmi>=25?'优先低冲击有氧，动作舒适比速度更重要。':'用能说完整句子的节奏，初练从轻松强度开始。'
  return {bmi:bmi.toFixed(1),cautious,lowImpact:bmi>=25||cautious,max,zone,hint}
}
function heart(p,bpm) {
  num(bpm,25,240,'心率',true)
  const b=body(p)
  if(b.cautious)return {rank:1,text:'仅记录，按专业建议控制强度。'}
  if(bpm<40 || bpm>b.max*0.85)return {rank:2,text:'先暂停运动，休息并复测。若胸痛、晕厥或异常气短，请立即求助急救。'}
  if(bpm>b.max*0.70)return {rank:1,text:'超出估算中等强度，先放慢，今天改为轻量。'}
  return {rank:0,text:bpm<b.max*0.5?'低于估算区间，不必追心率。':'在估算中等强度区间，留意体感。'}
}
// 手环实时读数只下调负荷。保存当日最高风险等级，避免短暂回落时自动加量。
function adapt(p,bpm,date) {
  const h=heart(p,bpm)
  p.limits[date]=Math.max(p.limits[date]||0,h.rank)
  return h
}
function importRates(text,now=Date.now()) {
  const rows=String(text).trim().split(/\r?\n/).filter(v=>v.trim())
  if(!rows.length||rows.length>500)throw Error('每次粘贴 1–500 行')
  const rates=rows.map(row=>{
    const m=row.trim().match(/^(?:(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?\s*[,，\t]\s*)?(\d{2,3}(?:\.\d+)?)\s*(?:bpm|次\/分|次\/分钟)?$/i)
    if(!m)throw Error('格式示例  2026-01-01 10:30,108')
    if(!m[1] && rows.length>1)throw Error('多条心率需包含日期时间')
    const ts=m[1]?new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0)).getTime():now
    if(!Number.isFinite(ts)||ts>now+30000||now-ts>30*60000)throw Error('只接受近 30 分钟的运动心率')
    return {ts,bpm:num(Math.round(+m[7]),25,240,'心率',true)}
  }).sort((a,b)=>a.ts-b.ts)
  return {last:rates[rates.length-1],peak:Math.max(...rates.map(r=>r.bpm)),n:rates.length}
}
function load(p,item,light=false) {
  const m=spec(item.key)
  if(!m.weighted)return m.key==='other'?'不自动配重':'轻阻力 · 可交谈'
  if(item.min==='')return '先试最轻档'
  const base=Number(item.min),step=Number(item.step)
  const last=p.loads[item.id]
  let w=base
  if(last && last.kg>=base && step>0 && !light) {
    const steps=Math.floor((last.kg-base+1e-7)/step)
    // 仅在两次轻松完成、步进不超过 5% 且用户确认动作标准时建议增加一档。
    const bump=last.easy>=2 && step<=last.kg*0.05 ? 1 : (last.hard?-1:0)
    w=base+Math.max(0,steps+bump)*step
  }
  return (w===0?'空载':Number(w.toFixed(2))+' kg')+(m.key==='db'?' / 只':'')+(w===base?' 起试':' 试做')
}
function feedback(p,item,kg,feel,day=key(new Date())) {
  kg=num(kg,0,400,'重量')
  if(item.min!=='' && kg<Number(item.min))throw Error('低于设备起始重量')
  const last=p.loads[item.id]
  const streak=last&&last.kg===kg ? (last.day===day ? last.easy : last.easy+1) : 1
  p.loads[item.id]={kg,day,hard:feel==='吃力',easy:feel==='轻松'?Math.max(1,streak):0}
}
const backup={
  '腿':{move:'椅子坐起',tip:'用靠墙的稳固椅子，缓慢坐下再站起。需要时扶稳。'},
  '推':{move:'靠墙俯卧撑',tip:'双手撑墙，身体成直线。屈肘靠近墙面，再缓慢推回。'},
  '拉':{move:'站姿夹背',tip:'双肩放松，肩胛骨轻轻向后靠近，再慢慢放松。'}
}
function strengthDays(days) {
  const result=[]
  for(let i=0;i<7;i++)if(days[i] && result.length<3 && !result.includes(i-1) && !(i===6 && result.includes(0)))result.push(i)
  return result
}
function session(p,gym,date,i,turn) {
  const day=key(date), b=body(p)
  const log=p.logs[day]
  if(log)return {...log,done:true}
  const fixed={title:'恢复日',mins:0,moves:[],reason:'留出休息时间，可按体感散步或舒展。'}
  if(p.limits[day]===2)return {...fixed,title:'暂停训练',reason:'运动心率需要复核，先停下休息。胸痛、晕厥或异常气短请立即求助急救。'}
  if(!p.days[i])return fixed
  const recent=[1,2].some(n=>{
    const t=key(offset(date,-n))
    return (p.logs[t] && p.logs[t].hard) || p.limits[t]>=2
  })
  const light=!!p.limits[day]||recent||b.cautious
  const mins=Math.min(light?Math.max(15,Math.floor(p.minutes*0.6)):p.minutes,p.level==='入门'?40:90)
  const all=(gym?gym.items:[]).filter(it=>it.enabled)
  const choose=group=>all.filter(it=>spec(it.key).group===group)
  let aerobics=choose('有氧')
  const smooth=aerobics.filter(it=>['bike','ellipse'].includes(it.key))
  if(b.lowImpact && smooth.length)aerobics=smooth
  const cardio=aerobics[turn%aerobics.length]
  const withStrength=!light && strengthDays(p.days).includes(i)
  const moves=[{move:'动态热身',desc:'5 分钟 · 慢走与关节活动'}]
  let available=mins-10
  if(withStrength) {
    const sets=mins<30?1:p.level==='进阶'&&mins>=40?(p.focus==='力量'?3:2):p.focus==='力量'?2:1
    const groups=['腿','推','拉']
    for(let j=0;j<3;j++){
      const group=groups[(j+turn)%3]
      const pool=choose(group)
      const it=pool[turn%pool.length]
      const exercise=it?spec(it.key):backup[group]
      const desc=sets+' 组 × 8–12 次 · '+(it?load(p,it):'徒手')
      moves.push({move:exercise.move,desc,tip:exercise.tip,id:it?it.id:'',device:it?it.name:''})
      available-=sets*3
    }
  }
  if(available>=3)moves.push({move:cardio?spec(cardio.key).move:'舒适步行',id:cardio?cardio.id:'',
    device:cardio?cardio.name:'',desc:available+' 分钟 · '+(light?'放松，可随时停止':'保持可交谈'),tip:cardio?spec(cardio.key).tip:'放松肩颈，选择平坦路面。'})
  moves.push({move:'整理放松',desc:'5 分钟 · 逐步减速，放松呼吸'})
  return {title:light?'轻量恢复':withStrength?(available>=3?'全身力量 + 有氧':'全身力量'):'舒适有氧',moves,mins,
    reason:p.limits[day]?'已根据运动心率降低今天的强度。':recent?'近两天负荷偏高，今天减少训练量。':b.hint,
    gymName:gym?gym.name:'徒手训练'}
}
function week(p,gym,now=new Date(),shift=0) {
  const first=offset(now,7*shift-idx(now))
  let turn=0
  return weekdays.map((label,i)=>{
    const date=offset(first,i),day=key(date)
    const result=session(p,gym,date,i,turn)
    if(p.days[i])turn++
    return {...result,label,date:day,number:date.getDate(),today:day===key(now),future:day>key(now),index:i}
  })
}
module.exports={body,heart,adapt,importRates,feedback,load,week,strengthDays}
