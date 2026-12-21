const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const preview=require('../tools/preview')
const render=new Function('esc',preview.compile()+';return render')(preview.escape)
const M=require('../miniprogram/model')
let def,store
global.Page=obj=>{def=obj}
global.wx={getStorageSync:()=>store,setStorageSync:(k,v)=>{store=structuredClone(v)},
  showToast:()=>{},showModal:o=>o.success&&o.success({confirm:true}),pageScrollTo:()=>{},removeStorageSync:()=>{store=null}}
require('../miniprogram/pages/main/index')
const evt=(dataset,value)=>({currentTarget:{dataset},detail:{value}})
function start(){
  store=null
  const page={...def,data:structuredClone(def.data),setData(patch){Object.assign(this.data,patch);render(this.data)}}
  page.onLoad()
  return page
}
test('模板引用、事件、脚本和页面入口一致',()=>{
  const project=JSON.parse(fs.readFileSync('project.config.json'))
  const app=JSON.parse(fs.readFileSync(project.miniprogramRoot+'app.json'))
  for(const page of app.pages)for(const suffix of ['wxml','wxss','js','json'])assert.ok(fs.existsSync(project.miniprogramRoot+page+'.'+suffix))
  for(const m of preview.expand('index.wxml').matchAll(/bind(?:tap|change|input)="(\w+)"/g))assert.equal(typeof def[m[1]],'function',m[1])
  new vm.Script(preview.bundle().split('<script>')[1].split('</script>')[0])
})
test('从欢迎页新建档案并生成徒手计划，校验输入转义',()=>{
  const page=start()
  page.open(evt({panel:'person'}))
  Object.assign(page.data.f,{name:'<x>',age:24,height:168,weight:64})
  page.save()
  assert.ok(page.data.ready)
  assert.equal(page.data.items.length,0)
  assert.match(render(page.data),/&lt;x&gt;/)
})
test('完整本地页面路径、心率调整、试重、饮食录入和删除',async()=>{
  const a=start()
  a.demo()
  for(const tab of [0,1,2,3])a.tab(evt({tab}))
  for(const panel of ['privacy','gym','heart','item','meal','person']){a.open(evt({panel}));a.close()}
  const id=a.data.items[0].id
  a.detail(evt({id}));a.form('kg','10');a.save()
  assert.equal(M.active(store).loads[id].kg,10)
  a.open(evt({panel:'meal'}))
  a.form('name','米饭');a.form('energy','116');a.form('amount','100')
  a.save()
  assert.equal(a.data.kcal,116)
  a.open(evt({panel:'meal',id:a.data.meals[0].id}));a.form('amount','200');a.save()
  assert.equal(a.data.kcal,232)
  await a.remove(evt({type:'meal',id:a.data.meals[0].id}))
  assert.equal(a.data.kcal,0)
  a.open(evt({panel:'heart'}));a.input(evt({field:'manual'},'152'));a.applyHR()
  assert.equal(a.data.limit,1)
  await a.erase();assert.equal(a.data.ready,false)
})
test('照片候选项逐一核对，扫码历史仅对本人有效',async()=>{
  const api=require('../miniprogram/services'),a=start()
  a.demo()
  api.photo=async kind=>kind==='gym'?['db','fly']:[{name:'食物甲',amount:100,energy:200},{name:'食物乙',amount:150,energy:30}]
  await a.photo(evt({kind:'gym'}))
  assert.equal(a.data.results[0].checked,false)
  assert.equal(a.data.items.length,7)
  a.accept()
  assert.equal(a.data.items.length,8)
  await a.photo(evt({kind:'food'}))
  assert.equal(a.data.meals.length,0)
  a.save();assert.equal(a.data.f.name,'食物乙');a.skip()
  assert.equal(a.data.meals.length,1)
  wx.scanCode=o=>o.success({result:'3017620422003'})
  await a.scan();a.form('name','商品');a.form('amount',100);a.form('energy',100);a.save()
  await a.scan();assert.equal(a.data.f.name,'商品');a.close()
  a.open(evt({panel:'person'}))
  Object.assign(a.data.f,{age:25,name:'切换',height:177,weight:70});a.save()
  await a.scan();assert.equal(a.data.f.name,'')
})
