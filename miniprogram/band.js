const {call,privacy,confirm}=require('./services')
function uuid(v,id) {
  const s=String(v).toUpperCase()
  return s===id || s==='0000'+id+'-0000-1000-8000-00805F9B34FB'
}
function parse(buffer) {
  if(!buffer||buffer.byteLength<2)return null
  const data=new DataView(buffer),flags=data.getUint8(0)
  if((flags&4)&&!(flags&2))return null
  if((flags&1)&&buffer.byteLength<3)return null
  const n=(flags&1)?data.getUint16(1,true):data.getUint8(1)
  return n>=25&&n<=240?n:null
}
class Band {
  constructor(update,read){this.update=update;this.read=read;this.generation=0}
  async scan() {
    if(!await confirm('连接心率设备','仅查找附近广播标准心率服务的设备。蓝牙名称和实时心率不会上传，切换档案或进入后台会断开。','继续'))return
    await privacy()
    this.stop()
    const token=this.generation
    try{
      await call('openBluetoothAdapter')
      if(token!==this.generation)return
      this.open=true
      const devices=[]
      this.found=res=>{
        if(token!==this.generation||this.id)return
        for(const d of res.devices)if(d.deviceId&&!devices.some(x=>x.deviceId===d.deviceId))
          devices.push({deviceId:d.deviceId,name:d.name||d.localName||'心率设备 '+(devices.length+1)})
        this.update({devices:devices.slice(0,20)})
      }
      wx.onBluetoothDeviceFound(this.found)
      this.update({status:'搜索标准心率广播中…',devices:[],busy:true})
      await call('startBluetoothDevicesDiscovery',{services:['180D'],allowDuplicatesKey:false})
      if(token!==this.generation||this.id)return
      this.timer=setTimeout(()=>{
        wx.stopBluetoothDevicesDiscovery({})
        this.update({busy:false,status:devices.length?'选择你的设备':'未找到广播，可手动录入'})
      },12000)
    }catch(e){if(token===this.generation)this.stop('请检查手机蓝牙及微信权限')}
  }
  async connect(id) {
    if(this.id||!this.open)return
    clearTimeout(this.timer)
    wx.stopBluetoothDevicesDiscovery({})
    this.id=id
    const token=this.generation,opts={deviceId:id}
    this.update({status:'正在连接…',devices:[],busy:true})
    try{
      await call('createBLEConnection',{...opts,timeout:12000})
      if(token!==this.generation){wx.closeBLEConnection(opts);return}
      this.state=e=>{if(e.deviceId===id && !e.connected && token===this.generation)this.stop('连接已断开')}
      wx.onBLEConnectionStateChange(this.state)
      const {services}=await call('getBLEDeviceServices',opts)
      if(token!==this.generation)return
      opts.serviceId=services.find(s=>uuid(s.uuid,'180D')).uuid
      const {characteristics}=await call('getBLEDeviceCharacteristics',opts)
      if(token!==this.generation)return
      opts.characteristicId=characteristics.find(c=>uuid(c.uuid,'2A37') && c.properties.notify).uuid
      this.listener=e=>{
        if(token!==this.generation||e.deviceId!==id||!uuid(e.characteristicId,'2A37'))return
        const n=parse(e.value)
        if(n)this.read(n)
      }
      wx.onBLECharacteristicValueChange(this.listener)
      await call('notifyBLECharacteristicValueChange',{...opts,state:true})
      if(token===this.generation)this.update({status:'蓝牙已连接',connected:true,busy:false})
    }catch(e){if(token===this.generation)this.stop('连接失败或未开放心率服务')}
  }
  stop(status='未连接') {
    this.generation++
    clearTimeout(this.timer)
    if(this.found && wx.offBluetoothDeviceFound)wx.offBluetoothDeviceFound(this.found)
    if(this.listener && wx.offBLECharacteristicValueChange)wx.offBLECharacteristicValueChange(this.listener)
    if(this.state && wx.offBLEConnectionStateChange)wx.offBLEConnectionStateChange(this.state)
    if(this.id)wx.closeBLEConnection({deviceId:this.id})
    if(this.open){wx.stopBluetoothDevicesDiscovery({});wx.closeBluetoothAdapter({})}
    this.open=false;this.id='';this.state=this.found=this.listener=null
    this.update({status,connected:false,busy:false,devices:[]})
  }
}
module.exports={parse,uuid,Band}
