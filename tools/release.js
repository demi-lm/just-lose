const fs=require('node:fs')
const p=JSON.parse(fs.readFileSync('project.config.json'))
const {cloudEnv}=require('../miniprogram/config')
const checks=[
 ['真实 AppID',/^wx[0-9a-f]{16}$/i.test(p.appid)],
 ['云环境 ID',!!cloudEnv],
 ['请求域名校验',p.setting.urlCheck===true],
 ['隐私配置开关',require('../miniprogram/app.json').__usePrivacyCheck__===true]
]
for (const [label,ok] of checks)console.log(ok?'通过':'待配置',label)
console.log('本地预查不验证云资源、手机权限、备案和微信审核状态。')
if(checks.some(c=>!c[1]))process.exitCode=1
