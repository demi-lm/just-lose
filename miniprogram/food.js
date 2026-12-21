const {uid,required,num}=require('./model')
const periods=['早餐','午餐','晚餐','加餐']
const blank=()=>({name:'',amount:'',energy:'',unit:'克',scale:'千卡',period:periods[[0,1,2].filter(i=>new Date().getHours()>=[10,15,21][i]).length],source:'手填',barcode:''})
function gtin(v) {
  const code=String(v).trim()
  if(!/^(\d{8}|\d{12,14})$/.test(code))throw Error('请扫包装上的商品条形码')
  const sum=code.split('').reverse().reduce((n,c,i)=>n+(i%2?3:1)*Number(c),0)
  if(sum%10!==0)throw Error('条码校验不通过，请重扫')
  return code
}
function kcal(f) {
  const e=num(f.energy,0,f.scale==='千焦'?4184:1000,'每百单位能量')
  const n=num(f.amount,0.1,5000,'摄入份量')
  return Math.round(e*n/(f.scale==='千焦'?4.184:1)/10)/10
}
function saveMeal(p,f,date) {
  const name=required(f.name,40)
  const row={...f,name,date,kcal:kcal(f),id:f.id||uid(),barcode:f.barcode?gtin(f.barcode):''}
  const i=p.meals.findIndex(x=>x.id===row.id)
  if(i<0)p.meals.unshift(row)
  else p.meals[i]=row
}
module.exports={blank,kcal,gtin,saveMeal,periods}
