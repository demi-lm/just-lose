// 动作模板只对应已确认的器械类别。视频为第三方公开链接，不下载或嵌入。
const rows = [
  ['press','坐姿推胸机','推','坐姿推胸','座椅调到手柄与胸部同高，肩背贴垫。呼气向前推，肘部保留微屈，缓慢回位。','BV1cUevzTEb4','坐姿器械推胸详解'],
  ['pull','高位下拉机','拉','高位下拉','固定大腿，躯干略向后倾。沉肩后将肘向下带，拉到上胸附近，避免颈后下拉和借力摆动。','BV1s1421b71f','高位下拉动作教学'],
  ['leg','坐姿腿举机','腿','坐姿腿举','调整靠背与安全限位，腰背和骨盆贴垫。双脚踩实，膝盖朝脚尖方向，伸腿时不锁膝。','BV1E3ySYRE9G','腿举机设置与动作要领'],
  ['row','坐姿划船机','拉','坐姿划船','挺胸，肩膀远离耳朵。双肘向后沿身侧拉，手柄靠近腹部后缓慢还原。','BV1m2421L7tw','坐姿划船 · 器械版'],
  ['db','哑铃','腿','高脚杯深蹲','先练徒手坐起。双手将一只轻哑铃贴在胸前，髋部后移，脚掌踩稳，在可控制的幅度内下蹲。','BV1X2421P7TL','哑铃深蹲详解'],
  ['shoulder','坐姿推肩机','推','坐姿推肩','靠背支撑躯干，手柄略高于肩膀，手腕在肘上方。平稳向上推，避免耸肩或腰部反弓。','BV1tV4y1j7UU','固定器械推肩教程'],
  ['fly','蝴蝶机','推','蝴蝶机夹胸','把手调至胸部高度，肘部保持微屈。向内合拢，回程停在肩部舒适的位置。','BV19x4y147PJ','蝴蝶机夹胸入门'],
  ['curl','坐姿腿弯举机','腿','坐姿腿弯举','膝盖对准转轴，垫子靠近脚跟上方，稳住骨盆再缓慢屈膝。','BV1Hx4y1Y7TN','坐姿腿弯举教程'],
  ['ext','腿屈伸机','腿','坐姿腿屈伸','膝关节对准器械转轴。垫子放在小腿下端，伸直时避免踢甩和猛锁膝。','BV1DT421a7Lq','坐姿腿屈伸详解'],
  ['hip','髋外展机','腿','坐姿髋外展','背部靠稳，双膝外侧贴垫。缓慢打开到舒适角度，控制回程。','BV1C34y1V7XF','坐姿髋外展与内收'],
  ['cable','龙门架','拉','直臂下压','将滑轮固定在高位，双膝微屈，髋部后移。手肘微屈保持角度，向大腿方向下压。','BV1Mz421z7Nc','直臂下压详解'],
  ['glute','臀推机','腿','器械臀推','先请场馆教练协助调节限位与护垫。双脚踩实，臀部发力抬髋，避免腰椎过伸。','BV1cN411U7KY','臀推机使用教程'],
  ['bike','动感单车','有氧','轻阻力骑行','调好座高，踏板最低点时膝盖仍微屈。先坐姿低阻力骑行，保持呼吸平稳。','BV1mv411L7AT','动感单车调节方法'],
  ['walk','跑步机','有氧','平地快走','夹好安全扣，从低速平坡开始。目视前方，自然摆臂，减速停稳再下机。','BV1fpLv6MEgh','跑步机与椭圆机入门'],
  ['ellipse','椭圆机','有氧','椭圆机慢踩','扶住固定把手再上机，脚跟踩稳，身体直立，先用低阻力练习。','BV1QFdTYHENg','椭圆机入门'],
  ['erg','有氧划船器','有氧','低阻划船','先蹬腿再展髋，最后拉手柄。回程按手、躯干、腿的顺序，腰背保持中立。','BV1FP4y1W7P6','划船机分解教学'],
  ['other','其他器械','自定义','仅存档','先确认器械类型和限位。暂不自动编排未知动作，可编辑并选择对应类型。','','']
]
const catalog = rows.map(([key,name,group,move,tip,bv,video])=>({
  key,name,group,move,tip,bv,video, weighted: group !== '有氧' && group !== '自定义'
}))
function spec(key) { return catalog.find(x => x.key === key) || catalog[catalog.length - 1] }
function machine(key) {
  const m=spec(key)
  return {key:m.key,name:m.name,min:'',step:'',note:'',enabled:m.key!=='other'}
}
function links(item) {
  const m=spec(item.key)
  const query=encodeURIComponent((m.key==='other'?item.name:m.name+' '+m.move)+' 新手 使用教程')
  return {bili:'https://search.bilibili.com/all?keyword='+query,
    douyin:'https://www.douyin.com/search/'+query,video:m.bv?'https://www.bilibili.com/video/'+m.bv+'/':''}
}
module.exports={catalog,spec,machine,links}
