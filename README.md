# 优教育中学星星计划

学生入口 `/`；教师入口 `/?staff=1`。学生页面不显示教师登入按钮。

## 后台部署

1. 在绑定的 Google Sheet 内打开 Extensions → Apps Script，将 `apps-script/Code.gs` 放入脚本编辑器。
2. 运行 `setupStarSystem`，以学校管理员账号批准访问 Google Sheet 与发送验证码邮件的权限。
3. 选择 Deploy → New deployment → Web app。执行身份选择管理员，访问选择 Anyone。接口对所有请求检查私有 API_KEY；表格保持私有。
4. 复制 `/exec` 部署网址。打开 Project Settings → Script properties 查看 `API_KEY`。
5. 在 Vercel 添加 `APPS_SCRIPT_URL`（部署网址）与 `APPS_SCRIPT_KEY`（API_KEY），包括 Preview 与 Production 环境，然后重新部署。
6. 使用预览验证注册、教师密码启用和审核入账后再合并分支到 main。

不需要 Google Cloud 服务账号 JSON，也不需要 Google OAuth Web Client。Apps Script 和邮件发送受 Google 账号的使用配额限制。

## 登入与权限

学生首次填写华语全名、年级和电话，服务器生成学号并存档至 Students。本设备保存姓名、年级、学号和电话；以后使用学号或电话登入。

教师首次设置或忘记密码：输入指定邮箱并收取验证码，设置6位数字密码。之后邮箱加密码登入。验证码10分钟过期，最多尝试5次；密码连续尝试受15分钟次数限制。密码通过 Vercel scrypt 派生后传给后台，后台保存带私密密钥的验证摘要，不保存明文密码。密码重设使旧会话失效。

Crystal 可审核全校申请并查看完整名册。其他教师仅处理分配给自己且属于所教科目的申请。表格与脚本编辑权限只交给可信管理员；请勿排序或删除 Requests 与 Ledger 行，它们按对应行记录幂等奖励。

## 现状

刷题和礼物为准备中页面，待提供练习链接和礼物目录后开放。Apps Script 源码已准备好；部署授权、环境变量配置与线上实际联调仍须完成才能启用。

## Form 4 BM 每日十题

练习直达链接：https://uedusecondarystar.vercel.app/?practice=1 。仅 Form 4 学生可用，未登入者先按学号或电话号码登入。原始学校题库为90题、16个主题，每日10题，以马来西亚时间2026-12-05为轮换起点，9天一轮，每天00:00换题。正确选项位置每天打乱，提交后显示得分、答案和中文解释。完成全部10题即自动获得5星，无分数门槛，每个学生每天只奖励一次。

第一次实际提交会在现有 Google Sheet 自动创建 PracticeLog，记录日期、学生、分数和答案；奖励记入 Ledger。通过打卡编号查重并在脚本锁内写入，重复提交不会重复发星。
