const {cloudEnv}=require('./config')
const call=(method,opts={},obj=wx)=>new Promise((resolve,reject)=>{
  if(!obj||!obj[method])return reject(Error('当前环境不支持此功能'))
  obj[method]({...opts,success:resolve,fail:reject})
})
async function confirm(title,content,confirmText='确定') {
  const res=await call('showModal',{title,content,confirmText})
  return res.confirm
}
async function privacy() {
  if(wx.requirePrivacyAuthorize)await call('requirePrivacyAuthorize')
}
let init=false
async function recognize(data) {
  if(!cloudEnv||!wx.cloud)throw Error('请先配置云开发环境')
  if(!init){wx.cloud.init({env:cloudEnv,traceUser:false});init=true}
  wx.showLoading({title:'正在识别',mask:true})
  try{
    const {result}=await call('callFunction',{name:'recognize',data,config:{env:cloudEnv}},wx.cloud)
    if(result.error)throw Error(result.error)
    return result.items||[]
  }finally{wx.hideLoading()}
}
async function photo(kind) {
  if(!cloudEnv)throw Error('体验版未配置云识别，可先手动添加')
  if(!await confirm('同意本次照片识别？','照片将经微信云开发发送至腾讯云 TokenHub 视觉模型。请避开人脸和个人信息。结果仅供核对，不自动保存。','选照片'))return
  await privacy()
  const r=await call('chooseMedia',{count:1,mediaType:['image'],sourceType:['camera','album'],sizeType:['compressed']})
  const file=r.tempFiles[0]
  let path=file.tempFilePath
  const fs=wx.getFileSystemManager()
  for(const q of [70,45,25]){
    const compressed=await call('compressImage',{src:file.tempFilePath,quality:q,compressedWidth:q===70?1100:q===45?900:680})
    path=compressed.tempFilePath
    const {size}=await call('getFileInfo',{filePath:path},fs)
    if(size<=450000) {
      const {data}=await call('readFile',{filePath:path,encoding:'base64'},fs)
      if(!/^\/9j\/|^iVBORw0KGgo/.test(data))throw Error('请选择 JPEG 或 PNG 照片')
      return recognize({kind,photo:data})
    }
  }
  throw Error('图片偏大，请裁剪后重试')
}
module.exports={call,confirm,privacy,recognize,photo,online:!!cloudEnv}
