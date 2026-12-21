const {test}=require('node:test')
const assert=require('node:assert/strict')
const M=require('../miniprogram/model')
const P=require('../miniprogram/planner')
const F=require('../miniprogram/food')
const C=require('../miniprogram/catalog')
const B=require('../miniprogram/band')
const V=require('../cloudfunctions/recognize').test
const monday=new Date(2026,11,21,12)
function setup(){
  const db=M.demo(monday)
  return {db,p:M.active(db),g:M.venue(db)}
}
test('周一开头，周日与跨年度正确',()=>{
  const {p,g}=setup()
  const w=P.week(p,g,new Date(2027,0,3))
  assert.equal(w[0].date,'2026-12-28')
  assert.equal(w[6].date,'2027-01-03')
  assert.equal(w[6].today,true)
  assert.equal(P.week(p,g,new Date(2027,0,3),1)[0].date,'2027-01-04')
})
test('遍历全部训练日组合，避免连续力量日和跨周相邻',()=>{
  for(let n=1;n<127;n++){
    const days=M.weekdays.map((_,i)=>!!(n&(1<<i)))
    const list=P.strengthDays(days)
    assert.ok(list.length&&list.length<=3)
    for(const i of list)assert.ok(days[i]&&!list.includes((i+1)%7))
  }
})
test('身体数据、场馆、时长、目标参与排课，休息和空场馆可用',()=>{
  const {p,g}=setup()
  p.minutes=90
  assert.equal(P.week(p,g,monday)[0].mins,40)
  assert.equal(P.week(p,g,monday)[1].mins,0)
  assert.ok(P.week(p,null,monday)[0].moves.some(m=>m.move==='椅子坐起'))
  p.level='进阶';p.focus='力量'
  assert.match(P.week(p,g,monday)[0].moves[1].desc,/3 组/)
  g.items.unshift({...C.machine('walk'),id:'start'})
  assert.ok(P.week(p,g,monday)[0].moves.some(x=>x.id==='start'))
  p.weight=88
  assert.ok(!P.week(p,g,monday)[0].moves.some(x=>x.id==='start'))
  p.height=200
  assert.ok(P.week(p,g,monday)[0].moves.some(x=>x.id==='start'))
  p.weight=55
  assert.equal(P.week(p,g,monday)[0].title,'轻量恢复')
  assert.equal(P.body(p).cautious,true)
})
test('建档验证、同名拒绝、删除不影响其他人',()=>{
  const {db,p}=setup()
  assert.throws(()=>M.savePerson(db,{...p,age:17},'2026-01-01'))
  assert.throws(()=>M.savePerson(db,{...p,id:''},'2026-01-01'))
  M.savePerson(db,{...p,id:'',name:'第二人'},'2026-01-01')
  const other=M.active(db)
  other.meals.push({name:'测试'})
  assert.equal(p.meals.length,0)
  M.remove(db,'people',p.id)
  assert.equal(M.active(db).name,'第二人')
})
test('器械增删改查，禁用不排课，删除清理各人试重',()=>{
  const {db,g,p}=setup()
  M.saveGym(db,{name:'二号馆'})
  const id=M.saveItem(db,C.machine('leg'))
  assert.equal(g.items.length,7)
  const gym=M.venue(db)
  assert.ok(P.week(p,gym,monday)[0].moves.some(x=>x.id===id))
  M.saveItem(db,{...gym.items[0],name:'A',enabled:false})
  assert.equal(gym.items[0].name,'A')
  assert.ok(!P.week(p,gym,monday)[0].moves.some(x=>x.id===id))
  P.feedback(p,gym.items[0],5,'合适')
  M.remove(db,'items',id)
  assert.equal(p.loads[id],undefined)
  assert.equal(gym.items.length,0)
  M.remove(db,'gyms',gym.id)
  assert.equal(M.venue(db),g)
})
test('心率下调且不自动上调，极高读数暂停，次日减量',()=>{
  const {p,g}=setup(),day=M.key(monday)
  assert.equal(P.heart(p,110).rank,0)
  P.adapt(p,145,day);P.adapt(p,110,day)
  assert.equal(P.week(p,g,monday)[0].mins,24)
  P.adapt(p,180,day)
  assert.equal(P.week(p,g,monday)[0].mins,0)
  assert.equal(P.week(p,g,monday)[2].title,'轻量恢复')
  assert.throws(()=>P.heart(p,500))
})
test('iPhone 本地时间多样本按时排序，拒绝过期或无时间批量数据',()=>{
  assert.deepEqual(P.importRates('2026-12-21 11:58,108\n2026-12-21 11:56,142.0 bpm',+monday),
    {last:{ts:+monday-120000,bpm:108},peak:142,n:2})
  assert.throws(()=>P.importRates('2026-12-21 10:30,105',+monday))
  assert.throws(()=>P.importRates('90\n135',+monday))
  assert.equal(P.importRates('116').peak,116)
})
test('心率通知解析 8 位、16 位、未接触及短包',()=>{
  const read=a=>B.parse(Uint8Array.from(a).buffer)
  assert.equal(read([0,122]),122);assert.equal(read([1,125,0]),125)
  assert.equal(read([1,125]),null);assert.equal(read([4,105]),null)
  assert.equal(read([6,105]),105)
  assert.ok(B.uuid('00002a37-0000-1000-8000-00805f9b34fb','2A37'))
})
test('按个人反馈保守配重，缺失档位不推算公斤数',()=>{
  const {g,p}=setup(),it=g.items[0]
  assert.match(P.load(p,it),/2.5 kg/)
  assert.match(P.load(p,C.machine('leg')),/最轻/)
  P.feedback(p,it,10,'轻松');P.feedback(p,it,10,'轻松')
  assert.match(P.load(p,it),/^10 kg/)
  P.feedback(p,it,50,'轻松','2026-01-01');P.feedback(p,it,50,'轻松','2026-01-01')
  assert.match(P.load(p,it),/^50 kg/)
  P.feedback(p,it,50,'轻松','2026-01-03')
  assert.match(P.load(p,it),/^52.5 kg/)
  P.feedback(p,it,50,'吃力')
  assert.match(P.load(p,it),/^47.5 kg/)
  assert.match(P.load(p,it,true),/^2.5 kg/)
})
test('食品按实际份量换算千焦、千卡与零热量，校验商品码',()=>{
  assert.equal(F.kcal({scale:'千焦',energy:418.4,amount:250}),250)
  assert.equal(F.kcal({scale:'千卡',energy:116,amount:150}),174)
  assert.equal(F.kcal({scale:'千卡',energy:0,amount:130}),0)
  assert.throws(()=>F.kcal({energy:'',amount:32}))
  assert.equal(F.gtin('3017620422003'),'3017620422003')
  assert.throws(()=>F.gtin('3017620422004'))
  assert.throws(()=>F.gtin('https://example.com/'))
})
test('照片结果仅接收白名单，忽略无效份量和重复器械',()=>{
  assert.deepEqual(V.parseVision('gym','{"items":["db","curl","curl","foo","__proto__"]}'),['db','curl'])
  const raw={items:[{name:'饭',energy:123,amount:100},{name:'未知',energy:42,amount:-2}]}
  assert.equal(V.parseVision('food',JSON.stringify(raw)).length,1)
  assert.equal(V.valid({kind:'gym',photo:'file://xx'}),false)
  for(const [k,v] of Object.entries(V.types))assert.equal(C.spec(k).name,v)
  for(const row of C.catalog.filter(x=>x.key!=='other'))assert.match(C.links(row).video,/video\/BV\w{10}\/$/)
})
test('商品缺热量时不编造，千焦转换为千卡',()=>{
  assert.deepEqual(V.product({product:{product_name:'水'}}),[])
  assert.equal(V.product({product:{product_name:'茶',quantity:'500 ml',nutriments:{'energy-kj_100g':418.4}}})[0].energy,100)
})
test('模拟云函数鉴权、配额、食品与器械请求，不传用户档案',async()=>{
  let row,calls=[]
  const ref={get:async()=>({data:row}),set:async r=>{row=r.data}}
  const db={runTransaction:fn=>fn({collection:()=>({doc:()=>ref})})}
  const send=async(url,h,data)=>{
    calls.push({url,data})
    return {choices:[{message:{content:'{"items":["press"]}'}}]}
  }
  const e={kind:'gym',photo:'/9j/AAAA',nickname:'不应发出'},env={VISION_KEY:'stub',VISION_MODEL:'test'}
  assert.ok((await V.handler(e,'',db,env,send)).error)
  assert.ok((await V.handler(e,'test',db,{},send)).error)
  for(let i=0;i<12;i++)assert.deepEqual((await V.handler(e,'test',db,env,send)).items,['press'])
  assert.ok((await V.handler(e,'test',db,env,send)).error)
  assert.equal(calls.length,12)
  assert.equal(JSON.stringify(calls).includes('不应发出'),false)
})
