# 寨主快摇人 · 微信小游戏

**下一项 · [WX-01 微信开发者工具验收](RELEASE-TODO.md#wx)**　ADMIN-02 待同一微信包真机复验。　用户确认第 7～10 关样章、五章 30 关验收、联网、微信登录、云存档及音乐音效均已完成。用户确认 UX-03 四项试玩通过，微信真机体验正常。BAL-01 和 BAL-01.1 暂缓，等大规模真人试玩后再评估。AD-01 暂缓，首发不接广告。

**ECO-03 结算冲突排查**　先更新服务端，再更新微信包。旧服务的 409 空对象无法区分原因。新版 START_MISMATCH 表示开局记录与账号、关卡或版本不匹配，RECEIPT_MISMATCH 表示同一局已有不同结算。LEVEL_LOCKED 返回待通关的 stage 和 nextLevel，按提示补关，客户端优先同步对应胜局，再重试原回执。保留本地缓存，旧档迁移见 ECO-06。可用以下只读查询核对开局、当前进度、回执和流水，参数为对局 ID。

```sql
SELECT b.version, b.level, COALESCE(p.cleared,0) AS cleared, r.body, l.delta
FROM battle_versions b
LEFT JOIN battle_progress p ON p.player=b.player
LEFT JOIN player_receipts r ON r.player=b.player AND r.id=b.id
LEFT JOIN silver_ledger l ON l.player=b.player AND l.business_id=CONCAT('battle:',b.id)
WHERE b.id=?;
```

[动态关卡改造清单](RELEASE-TODO-2.md) · MAP-01～07 待开发，涵盖后台制图、远程发布、开局加载与同包验收。

**ADMIN-05 发布前模拟**　用 edit 权限在后台填已保存的草稿编号，点「导出模拟配置」。服务端在同一事务内检查版本、校验草稿并导出线上配置、草稿和地图。线上版本变化后请重新导出。将下载文件放到项目根目录，运行 `npm run compare:release -- simulation-1.json report.json`，按实际编号替换文件名，输出须为新文件。可用 `npm run compare:release -- tests/fixtures/admin05-report.json replay.json` 复跑[示例](tests/fixtures/admin05-report.json)，请保留对应版本的战斗代码。

每关每版用 8 个相同种子、前两名军师、初始五人池和两套策略（入口铺满优先、分散合成优先）各跑 32 局，自动增援，强化选首项。关卡顺序、招募池或军师池不同会中止。报告按线上、草稿、草稿减线上列出胜率（0～1）、场均漏敌、出场首领数和每名出场首领平均剩余血量（击杀计零，未出场为 null），另列各关首胜和重玩银两。收支沿用后台预览，计各关首胜及重玩各一次、任务和活动各一次、两次无尽里程碑和一次无尽首领奖励，扣除全员培养、建筑和专精升满费用。该预算与模拟胜负独立，自动战斗结果仅供版本对照。

**ECO-06 旧档迁移与防重复**　在 server 执行 `npm run build`、`npm run migrate`。仅在切换到服务端经济的维护窗口使用。现有客户端仍本地结算，暂勿批量迁移。先核实 player_saves 中的 v5 云档、玩家 ID 与修订号，再使用已配置数据库环境变量的终端执行 `node dist/legacy.js import 玩家ID 原修订号`。本地独有进度需先同步。已有服务端进度或交易冲突时需人工核对。迁移冻结旧云档，旧端读取切换时快照，修改上传返回 409。已领任务与活动重试返回 legacy=true、amount=0。仅保留当前进行中活动的待领资格。

使用 `node dist/legacy.js restore 玩家ID 原修订号` 恢复备份并冲销入账，修订号递增。新增回执或流水后拒绝自动恢复。独立库 eco06_test 建表后，在根目录运行 `ECO06_TEST=1 NET_HTTP=1 NET_MYSQL=1 node --test tests/legacy.test.cjs tests/cloud.test.cjs`，沿用建库连接变量。[验收结果](docs/eco/06/check.txt)

**ECO-05 任务与限时活动**　在 server 执行 `npm run build` 和 `npm run migrate` 创建 reward_progress。登录后向 `POST /v1/claims` 提交 kind（quest 或 challenge）、target（任务或活动 ID）、version。首次按当前版本判定，活动要求无尽达标结算与领取均在服务器时间的活动期内（含开始、不含截止）。同账号同类型同 ID 只发一次，重试返回原 amount、balance 和 duplicate=true。新一期需换 ID。独立空库迁移后在根目录执行 `MYSQL_DATABASE=eco05_test ECO05_TEST=1 node --test tests/rewards.test.cjs`，连接参数沿用迁移环境。

通关、建筑、培养和重玩读取服务端记录。招募、击杀、合成、零漏怪只累计带有效 actions 的版本锁定结算。可选[回放协议](server/src/rewards.ts)使用默认阵容、军师 0 和对局 ID 末 8 位十六进制种子，支持 [0,帧数]（30 帧/秒）、[1] 招募、[2,源格,目标格] 移动、[3] 开战、[4,增益索引] 选择、[5,格位] 遣散。上限 1500 条、54000 帧。当前客户端仍本地领奖，未接入回放，局外加成和自选阵容尚未纳入回放。无回放时无尽波数沿用 ECO-03 校验。

**ECO-04 招募与升级**　在 server 目录执行 `npm run build` 和 `npm run migrate` 创建 player_growth。带登录凭证请求 `POST /v1/purchases`，提交 id（12～64 位小写字母、数字或连字符）、version、kind、target、level（购买前等级）、cost。hero 指定好汉 ID，未拥有时首次培养即招募。building 指定 hall、treasury 或 armory。shock 指定 lu。成功返回原报价、newLevel、balance 和 duplicate，同单重试返回原快照。报价失效或余额不足返回 409。客户端暂沿用本地养成，尚未切换到此接口。使用已迁移的独立空库，设置 MYSQL_USER、MYSQL_DATABASE=eco04_test 和 ECO04_TEST=1，在根目录执行 `node --test tests/purchases.test.cjs`（需要创建触发器权限）。

**ECO-03 战斗结算**　在 server 目录执行 `npm run build` 和 `npm run migrate`，新增 battle_progress。新版 `POST /v1/settlements` 只提交 id、version、level、result，试炼附 waves，胜利或守住至少一波时附 durationMs。服务端核对玩家、开局版本、解锁进度和最低用时，返回 amount、balance、cleared、best 和 duplicate。重试返回原交易快照。无版本回执仅保留历史兼容，不发银两。

服务端新账户从零开始。客户端仍按本地档显示，客户端购买接入与旧档迁移待 ECO-06。迁移前已有进度的玩家可能遇到跳关拒绝，带金额的旧版锁定对局请求也会被拒绝，暂勿直接切换线上。成绩检查不包含战斗回放。使用迁移后的独立空库，在根目录运行 `MYSQL_DATABASE=eco03_test ECO03_TEST=1 node --test tests/releases.test.cjs`，其余 MYSQL_* 连接参数沿用迁移环境。

**ECO-02 账户与流水**　在 server 目录运行 `npm run build` 和 `npm run migrate` 建立 silver_accounts 与 silver_ledger。仅服务端调用 [postSilver](server/src/silver.ts)，首次记账从零开始。同一玩家的业务 ID 必须稳定且带业务前缀，重试返回原交易的前后余额。关联写入使用回调提供的同一事务连接，只在首次记账时执行。旧档迁移见 ECO-06。

在独立 MySQL 库 `eco02_test` 完成上述迁移后，保留相同的 MYSQL_* 环境变量，在仓库根目录运行 `ECO02_TEST=1 node --test tests/silver.test.cjs`。每次测试使用随机玩家并保留流水。

**ECO-01 经济配置**　沿用 CFG 的完整版本发布与回滚。关卡用 `stages[].firstRewards` 和 `repeatRewards`，聚宝阁每级重玩加成用 `village.treasury.perLevel`。任务与活动用 `quests[].silver` 和 `challenge.silver`。招募与培养共用 `trainingCosts`，建筑与专精分别用 `village` 下各建筑的 `costs` 和 `shockMastery.costs`。

试炼每逢第 5 波的倍数发 `tuning["endless.milestoneSilver"]`，每逢第 10 波的倍数再加 `tuning["endless.bossSilver"]`。两项均为 1～999999 的整数，省略时各为 5 两。仅按本局配置计算超过旧纪录的部分。例如两项设为 7 和 11，从第 5 波提高到第 15 波，新增 18 + 7 = 25 两。[版本与收支测试](tests/config.test.cjs)

**ADMIN-08 自定义密码**　在支持 Bash 的服务器 server 目录执行 `node admin-account.cjs admin --custom`，隐藏输入两遍密码（15～256 位）。脚本仅输出配置。已有 admin 时只替换对应对象中的 salt 和 hash，保留权限及其他账号。首次创建默认只读。先确认服务端支持密码登录并已部署 ADMIN-07，再更新 .env 并重启 PM2。

**ADMIN-07 启动保护**　管理员配置无效时整组账号停用，日志提示 Invalid ADMIN_ACCOUNTS。检查 server/.env 中的 JSON、重复账号及 PM2 环境变量，修正后重启。旧版若因配置无法启动，先注释新增的 ADMIN_ACCOUNTS 行并重启，确认 /health 恢复。

**ADMIN-06 后台登录与查人**　在可信终端运行 `node server/admin-account.cjs admin`，保存随机密码。把输出的 ADMIN_ACCOUNTS 配置到服务端环境，已有账号时仅合并数组中的新对象，账号名不能重复。默认只读，需要完整管理权限时将该账号 permissions 改为 `["view","edit","publish","rollback"]`。重新编译并部署服务端与 admin.html，重启后在受限管理网络打开 /v1/admin。更换密码需重新生成并替换对应对象。密码登录单进程每分钟限 15 次，同时只处理一次验证。旧密钥用户留空账号，在密码框粘贴密钥。

登录后点选最近注册的玩家，或按昵称片段、完整数字编号搜索。点「查看该玩家统计」可带入当前选择。战斗与经济页保存草稿后自动转到版本发布页。

**ADMIN-01 旧密钥兼容**　默认无账号。每人用 `node -e "const c=require('node:crypto'),k=c.randomBytes(32).toString('hex'); console.log(k,c.createHash('sha256').update(k).digest('hex'))"` 在安全终端生成登录密钥和摘要。密钥单独保管，服务端环境变量示例为 `ADMIN_ACCOUNTS='[{"name":"reader","digest":"替换为第二列摘要","permissions":["view"]}]'`。账号名限小写字母、数字、下划线和短横线，最长 48 位。更改后重启服务。仅经 HTTPS 对外提供接口，限制管理网段，数据库及下方 CLI 权限限运维人员。

**ADMIN-02 战斗配置管理**　部署时将 [admin.html](server/admin.html) 放在服务端 dist 同级。浏览器打开同源 `/v1/admin`，用 view 读取线上配置及下一版本号（POST current，传 `{}`）。页面编辑需同时具备 view 和 edit。选关和波次后可直接修改基础值、全局、章节及单关倍率，同类敌人共享对应倍率。下方分类编辑技能、波次、建筑等参数。预览按一级无增益计算，移速显示至六位小数。

保存后按编号校验并查看差异。发布人用 publish 发布指定草稿，回滚人用 rollback 填写历史版本号恢复。操作后重新读取线上配置。复测需使用空的独立库 admin02_test，先迁移并编译服务端和测试，再执行 `ADMIN02_TEST=1 node --test tests/admin-battle.test.cjs`，需本机 Chrome。尚未部署或用同一微信包复验。

**ADMIN-04 每日运营数据**　用有 view 权限的账号打开 `/v1/admin`，按北京时间自然日、配置版本、关卡查询。可勾选「仅查所选玩家」复用玩家查询中的选择。仅统计有开局记录的对局，活跃按玩家去重，合计不能直接相加。通关率为主线胜局数除以主线已结算局数，无分母时显示 —。流失分布以当日所选版本中每人最后一次开局为准，同毫秒取 ID 较大者，先选末局再筛关卡。分别列出主线末局战败和末局未结算，后者含试炼和进行中的对局，迟到回执会更新历史数据，不能据此判定玩家永久流失。银两按流水入账日和版本统计正向产出、负向消耗绝对值，排除旧档迁移和回滚。战斗收益归属开局关卡，其他收支仅列在全部关卡的「非关卡」行。

**ADMIN-03 经济与活动管理（ECO-07）**　在同一管理页调整关卡、试炼、任务和活动奖励，以及好汉、建筑、震击专精价格。活动起止使用北京时间，如 `2027-01-05T00:00:00+08:00`，含开始、不含结束。调整波数和时间沿用原活动 ID，已领取者不会重领。收支预览比较读取时的线上值与本地编辑值，每关首胜、重玩各一次，试炼首次达 10 波，任务、成就与活动各一次，全部升满，不计重玩建筑加成与余额上限。发布前用草稿编号核对差异。

玩家流水用 view 权限调用 `ledger`，传 player（64 位小写十六进制玩家标识），按序号倒序每页 50 条。下一页将 next 作为 before 传入，balance 为 null 表示无账户。复测在独立空库 admin03_test 迁移后运行 `ADMIN03_TEST=1 node --test tests/admin-economy.test.cjs`，编译及 Chrome 要求同 ADMIN-02。

所有操作向 `/v1/admin/<操作>` POST JSON。账号登录向 login 提交 `{"name":"账号","password":"密码"}`，后续请求用返回的 token 作为 Bearer 凭证。旧版 login 用 `Authorization: Bearer <登录密钥>` 和 `{}`，随后用返回的 token 替换密钥。单进程内每人仅最新会话有效，30 分钟过期，logout 传 `{}`，重启清空会话。

| 权限 | 操作与请求体 |
| --- | --- |
| view | current、ledger、diff，其中 diff 传 `{"id":1}`，history 传 `{}` 或筛选条件 |
| edit | draft 传 `{"rules":完整配置对象}`，validate 传草稿 id |
| publish | publish 传 `{"id":1}` |
| rollback | rollback 传 `{"version":69}` |

history 可组合传 actor（如 `admin/reader`）、version（目标版本）、from 和 until（毫秒时间戳，含起点不含终点）。按事件 id 倒序每页最多 20 条，下一页传 beforeId 为上页末条 id。changes 给出相对操作时线上版本的字段差异。独立空库 `admin01_test` 迁移后在根目录执行 `ADMIN01_TEST=1 node --test tests/admin.test.cjs`。

**CFG-04 发布与回滚**　先在 server 目录执行 `npm run build`、`npm run migrate` 并上线服务，再更新微信包。使用有库权限的本机账号运行以下命令。草稿文件为完整 rules 对象，version 填历史最高发布号加一，首次为 70。将示例中的 1 替换成 draft 返回的 id。

```sh
cd server
node --env-file-if-exists=.env dist/releases.js draft /path/to/rules.json
node --env-file-if-exists=.env dist/releases.js diff 1
node --env-file-if-exists=.env dist/releases.js validate 1
node --env-file-if-exists=.env dist/releases.js publish 1
node --env-file-if-exists=.env dist/releases.js history
node --env-file-if-exists=.env dist/releases.js rollback 69
```

[发布工具](server/src/releases.ts)记录草稿、发布和回滚的系统用户名与时间。发布时重新校验草稿及基准版本，回滚保留已发布的快照，后续版本号继续递增。69 由随包种子提供。在线开局通过带登录凭证的 `POST /v1/config/start` 提交 level 和 version，服务端只接受当前版本。缓存也需确认，冲突或断网时点击“重新读取”。结算沿用返回的对局 id 和版本，保留旧客户端无版本回执兼容。新版结算协议见 ECO-03。[独立库验收](tests/releases.test.cjs)需已迁移的空库 `MYSQL_DATABASE=cfg04_test` 及 `CFG04_TEST=1`。

**CFG-03 战斗数值配置化**　配置 69 保持原值。新版本可在 rules 顶层增加可选的 `tuning` 对象。以下为[固定种子测试](tests/tuning.test.cjs)用例。

```json
{
    "tuning": {
        "chapter3.normal.hp": 0.9,
        "tiger-defense.boss.hp": 0.85,
        "global.lu.damage": 1.25
    }
}
```

- 倍率按 `global`、`chapter1` 至 `chapter5`、关卡 levelId 相乘，缺省为 1，单项大于 0 且不超过 10。无限试炼只用全局和 `endless`。支持 `normal.hp`、`elite.hp`、`boss.hp`、`speed`、`armor`、`reward` 和 `好汉ID.damage`。血量含波次成长、基础攻击含培养，整数属性叠完倍率四舍五入，速度保留小数。战斗加成后沿用原有伤害与铜钱向下取整。
- 关卡 waves 每行一波，最多 100 波，末波一名首领。`关卡ID.interval` 为批次间隔秒数，省略则按 span 平摊。`关卡ID.bossAt` 为末波开始后的秒数，范围为 0 至 span。
- `weight.强化ID` 为正权重，默认 1，三选一不重复抽取。`trainingLimit` 为 1 至 3，降低时保留已购等级，震击专精仍需原培养三级才能购买。`endless.linear`、`endless.threshold`、`endless.quadratic`、`endless.bossQuadratic` 分别控制每波血量增长、二次增长起点（从零计波）、普通与首领二次增长系数。其余基础参数沿用 [levels.json](assets/resources/levels.json)。

**CFG-02 客户端加载与缓存**　发布微信包前先部署 CFG-01 接口。微信登录后、每次开局及重新挑战时拉取当前配置，超时为 5 秒。客户端按内置资源和规则校验完整返回值，通过后按环境与玩家缓存到 `ls.config.1`。请求失败或内容无效时重新校验最近成功的副本。没有可用副本时显示“配置读取失败，请联网重试”，暂停在线开局与结算。Web 离线预览继续读取包内 levels.json。[加载逻辑](assets/scripts/OnlineConfig.ts) · [场景测试](tests/loading.test.cjs)

**CFG-01 配置读取**　服务启动时用游戏校验逻辑和本地地图检查[配置 69](server/src/config-69.json)，失败则停止启动。公开接口 `GET /v1/config/current?schema=1` 和 `GET /v1/config/69?schema=1` 均返回 `{schema, version, rules}`。schema 是客户端支持的配置格式，省略时默认 1，格式不兼容返回 409，版本号格式错误返回 400，未收录版本返回 404。初始版本为 69，地图资源仍随包分发。发布和回滚见 CFG-04。[接口与异常输入测试](tests/config.test.cjs)

**BAL-02 局外银两（配置 69）**　前六关不变，第 7～30 关首胜从 360 两逐关增加 10 两，重玩基础奖励为首胜的 30%。五章首胜分别为 1,350、2,310、2,670、3,030、3,390 两。七人培养含招募共 5,250 两，三座建筑共 4,500 两，震击专精共 1,500 两。仅计首胜，第 28 关首次足够全部升满，30 关结余 1,500 两。旧档保留余额和等级。

**战场人物**　宽松格位的好汉放大 15%，密集格位按间距同步缩小人物和名牌。储备栏、拖放范围保持不变。[水车湾满阵](docs/v13/ux-03/mill-fit-8.png) · [双桥锁江满阵](docs/v13/ux-03/hero-size.png)

**微信请求地址**　[Network.ts](assets/scripts/Network.ts) 中的生产地址为 `https://protect-copycat.lfc.pub`。微信真机和开发者工具（`build/wechatgame-m5`）默认使用微信登录并访问生产数据，Web 预览保持离线。请在微信公众平台确认该域名已加入 request 合法域名。

**NestJS 11 + TypeScript 服务端**　使用 Node.js 22.9+ 和 MySQL 8，在 MySQL 中先创建空库或指定已有游戏库。首次部署在仓库根目录执行 `cp -n server/.env.example server/.env`，填好数据库连接、小游戏 WX_APPID 和 WX_SECRET，也可直接注入环境变量。升级前备份已有库。

**服务器用 PM2 部署**　以同一个部署用户运行，首次安装 PM2 后，每次更新代码都在仓库根目录执行 `npm run deploy`。

```sh
npm install -g pm2  # 已安装可跳过
npm run deploy
```

[部署脚本](server/deploy.sh) 会安装服务端依赖、编译、迁移数据库，再按 [PM2 配置](server/ecosystem.config.js) 启动或重启单实例 `protect-copycat`。工作目录为 server/，入口是 dist/main.js，读取 server/.env。健康检查通过后执行 `pm2 save`，保存当前用户的整个 PM2 进程列表。若要开机自启，首次部署后执行 `pm2 startup`，按终端提示执行生成的系统命令。查看日志用 `pm2 logs protect-copycat`。

首次切换前停掉占用同一端口的前台服务。更新会原地替换依赖和编译产物，重启有短暂停机。失败时脚本退出，不自动回滚。也可在 server/ 目录直接运行 `bash deploy.sh`。

**本地前台启动**

```sh
npm run server
```

这条命令按 server/package-lock.json 安装服务端依赖（含 Nest CLI 和 TypeScript），将 [server/src](server/src) 编译到 server/dist，执行建表和旧玩家资料字段升级，然后前台启动。迁移账号需要建表和修改表权限。另开终端执行 `curl -fsS http://127.0.0.1:8787/health` 应返回 `{"ok":true}`。日常重启或进程管理器使用 `npm --prefix server start`，使用已编译产物，跳过安装、编译和迁移。会话保存在内存中，保持单实例，重启后需重新登录。精简部署保留根 package.json、server/、assets/scripts/ 和 assets/resources/maps/ 的相对路径。服务端构建先将共享校验代码编译到 server/compiled-rules/，修改共享脚本后需重新构建。排行榜和结算使用服务端快照中的关卡顺序。修改 PORT 时同步更新 Nginx。

开发入口为 [main.ts](server/src/main.ts)，由 [AppModule](server/src/app.module.ts) 组合 auth、profile、save、rank、settlements、health 六个模块，各自包含 Controller、Service 和 Module。database 管理连接池及迁移。首次运行后在根目录执行 `npm --prefix server run start:dev` 可监听源码变化，运行前先停掉同端口服务。单独编译用 `npm --prefix server run build`，根目录 `npm test` 也会先编译服务端。

**后端反向代理**　[protect-copycat.lfc.pub.conf](protect-copycat.lfc.pub.conf) 由 Nginx 的 http 块加载，默认使用同机 127.0.0.1:8787 和 Let’s Encrypt 证书。首次签发可先仅加载 80 端口块，验证目录为 /var/www/letsencrypt。证书就绪后加载完整配置并执行 `nginx -t && nginx -s reload`。配置接口需转发 `/v1/config/current`、数字版本和 `/v1/config/start`。更新代理后用 `curl -fsS "https://protect-copycat.lfc.pub/v1/config/current?schema=1"` 核对返回的配置 JSON。联调期间限制访问来源，公网开放前核验奖励。

**首次克隆**　历史验收资料 `docs/` 仅在本地保留，文中的相关链接在新克隆中不可用。微信构建前在本机配置 `local/wechat.json` 或环境变量 `WECHAT_APPID`。数据库密码和微信密钥放在服务器环境变量或本地 `.env` 中。提交时保留 `server/schema.sql`、两份 npm 锁文件和 `assets` 下的 `.meta` 文件。数据库备份放在根目录 `backups/`。

微信首屏保留加载进度条，隐藏 Cocos 标志和标语。请用 `npm run build:wx` 生成 `build/wechatgame-m5`，脚本会在 Creator 导出后应用并检查此设置。

**无尽随行军师**　通关第一章后，从首页进入「无限试炼」，选择吴用、公孙胜、朱武或宋江，再点「上山布阵」。首次默认吴用，本机按账号记住上次无尽出战的军师。返回不保存改选，主线选择独立。

首页字标使用 [寨主快摇人原图](branding/title.png)，见[放大字标后的首页](docs/brand/size390.png)。运行 `node tools/menu-art.cjs --title` 可单独导出标题，再用 `npm run build:wx` 重建微信包。

**[上线前制作清单](RELEASE-TODO.md)**　首发须完成[五章共 30 关](RELEASE-TODO.md#campaign-30)及[联网、微信登录、云存档、玩家资料、排行榜](RELEASE-TODO.md#online)。五章 30 关已可玩，联网和微信登录已通过本地联调，微信真机待测。


**[AUDIO-01 音乐与音效](docs/audio/01/README.md)**　[普通战斗](assets/resources/musicBattle.mp3)每 96 秒循环，弹拨、竹笛和弦乐轮换。[首领战](assets/resources/musicBoss.mp3)每 32 秒循环。首领进退、切后台或系统中断后各曲从暂停处续播，短音效不重放。结算和重试清除进度。用 `python3 tools/check-audio.py` 核对循环与混音，重建 Web 后运行 `npm run check:preview -- --sound` 验证播放位置。微信真机待验。

**NET-01 / AUTH-01 本地模拟账号**　只在微信开发者工具中启用。启动本地服务 `bash tools/wx-local.sh`，在开发者工具控制台执行 `wx.setStorageSync("liangshan.localApi", true)` 后重新编译。恢复生产环境时执行 `wx.removeStorageSync("liangshan.localApi")` 并重新编译。真机忽略该开关。

**[RANK-01 周榜与历史总榜](docs/rank/02/README.md)**　点击榜单顶部标签可切换周榜和历史总榜，文字两侧的留白也可点击。闯关按不同胜关数，再比各关最快用时之和。无尽按最高守住波数，再比守完这些波的最短用时。同分同速并列，名次按 1、1、3 计算，前三名共享对应奖牌。周榜按服务器收件时间统计，北京时间周一零点重置。仅周榜列表下方显示“每周一0点重置”。未计时成绩排在同分计时成绩之后。补位玩家使用固定模拟用时，真实玩家的旧成绩不补造用时。榜单可上下滑动。

**GUIDE-01 / PROFILE-02 微信离线资料**　微信真机离线新档直进首关，暂停放弃回首页即弹「初入梁山」。已有进度直接进首页时也会补弹。未确认重启优先补弹，确认后仅本机保存，不分配联网 ID，不展示排行榜。[模拟场景与网络测试](docs/profile/02/offline.log)通过 94 项、跳过 3 项，[微信构建](docs/profile/02/offline-build.log)通过 207 项资源检查。实体设备待复测。

**PROFILE-01 / PROFILE-02 资料编辑**　首页点头像打开[「寨主资料」](docs/profile/02/design/profile-design-390.png)，与「初入梁山」共用圆形头像栏。横滑或点箭头翻页，金圈勾选当前头像。点笔形输入框改名，点骰子随机取名，登录后可点 ID 栏复制。已确认账号摇骰子或换头像后，点右上角「×」保留原资料，点「确定」才保存。[场景测试](docs/profile/02/editor.log)通过 85 项、跳过 2 项，[隔离库联调](docs/profile/02/editor-mysql.log)通过 3 项，[微信构建](docs/profile/02/editor-build.log)通过。模拟服务登录、读档、排名均返回 200，已确认账号预览未改动原资料。真机未测。

**[PROFILE-02 首次身份确认](docs/profile/02/README.md)**　联网新玩家从首关回首页即弹窗，零通关未确认时同机重启优先补弹。头像栏默认显示四个半头像，两端渐隐，拖动时跟手移动。点击玩家 ID 或复制图标可复制数字并查看提示。[本轮场景测试](docs/profile/02/avatar.log)通过 85 项、跳过 2 项，[微信包检查](docs/profile/02/avatar-build.log)通过。下方预填昵称，可手输或掷骰，点「确定」保存。[场景回归](docs/profile/02/home.log)及[资料接口联调](docs/profile/02/home-mysql.log)通过。[全量回归](docs/profile/02/home-regression.log)通过 446 项，跳过 3 项，失败 0 项。微信包 207 项资源检查通过，真机待验。

**[GUIDE-01 新玩家直进第一关](docs/guide/01/loading.log)**　登录读档后，新档以吴用和默认五人阵容进首关，首次召唤由玩家操作。仅保存声音或引导状态时，重启从首关开局，保留已完成的引导步骤。失守可重试或返回主页，已有任务进度、银两或通关记录时重启进入首页。18 项场景测试通过，含模拟微信登录切号和新建场景读档。微信真机、进程冷启动及远端联调待验。

**[PROFILE-01 本地验收](docs/profile/01/README.md)**　[HTTP 与 MySQL 9 项通过](docs/profile/01/mysql.log)。16 路登录同一编号，重名第 2 次成功，老档保留 123 两。模拟断网刷新、免费换名、招募史进后换头像，服务重启后资料保留。当时默认离线，远端和微信双机待验。

**[SAVE-01 本地验收](docs/save/01/README.md)**　旧档确认绑定，跨设备模拟恢复 30 关。冲突时备份本机 99 两，读取云端 200 两。[HTTP 与 MySQL 联调 7 项通过](docs/save/01/mysql.log)，16 路同版写入仅 1 次成功，单份损坏可修复。当时默认离线，真实双机及远端待验。

**[AUTH-01 本地验收](docs/auth/01/README.md)**　模拟微信换码，[HTTP 与 MySQL 5 项通过](docs/auth/01/mysql.log)。同账号换机重发去重，不同账号同编号独立写入。验证失败重试、会话过期及切号后原档 123 两和一条待同步记录恢复。[437 项测试和类型检查通过](docs/auth/01/regression.log)。当时默认离线，真实微信换码、双机和远端待验。

**[NET-01 本地验收](docs/net/01/README.md)**　后端使用 MySQL 8.4。[HTTP 联调 3 项通过](docs/net/01/mysql.log)，16 个并发请求仅写入 1 条。首关回执丢失后重发，读档仍为 1 关、100 两。模拟断网、超时、连续 503 后恢复。当时默认离线，远端域名、测试服和微信真机待联调。

**[PROD-04.3 五章预算与存档迁移](docs/prod/04-3/README.md)**　前十二关 ID 和顺序已固定。修复模拟回退十二关配置时章节主档损坏导致再升级丢进度的问题。六关、十二关旧档从 123 两起步，通关 30 关后回退重玩原末关，再升级均保留 30 关，余额分别为 23,628 和 20,568 两。431 项测试和类型检查通过。制作预算 167 人时，加载为本机解码实测，内存为纹理估算。未安装历史客户端，微信真机待 WX-03。

**PROD-04.4 第二章水泊险渡本地验收通过**　配置 68，种子 17，朱武七人池，史进、秦明各一级。入口优先、自动补员并选首张牌。第 7～11 关先合成连胜，蛟龙闸首领剩 686 血冲门，进度仍为 11 关、2,500 两。同种子重试先铺阵，击杀 633 人，零漏敌。六关首胜共 3,150 两，新场景读档后进入青竹径并开战，重玩蛟龙闸另得 195 两。未改数值。真人试玩、微信真机与进程冷启动未测。[场景脚本](tools/check-water.cjs) · [逐局记录](docs/prod/04-4/chapter-2/results.log)。

**PROD-04.4 第一章梁山山道本地验收通过**　配置 68，新档吴用五人池。首关种子 1，按引导召唤、拖放并合成林冲，首胜后花 50 两培养鲁智深至一级。第 2～6 关种子 17，入口优先、先合成、自动补员并选首张牌。两赢童贯单人守寨失守，仍通关 5 关、持有 950 两。同种子重试击杀 336 人，零漏敌。六关首胜共 1,350 两，读档进入第 7 关时余额 1,300 两，重玩第 6 关另得 105 两。[场景脚本](tools/check-mountain.cjs) · [逐局记录](docs/prod/04-4/chapter-1/results.log)。未测真人、微信真机和进程冷启动。

**PROD-04.4 第五章官军围山本地验收通过**　配置 68，种子 17，朱武七人池，史进、秦明各一级。入口优先，先合成，自动补员并选首张牌。第 25～30 关首胜共 8,550 两。忠义堂前两次均击败第 25 波首领（9,720 血），击杀 1,153 人，零漏敌。重玩另得 465 两，余额 9,015 两。首胜与重玩后分别用新场景读档，均停在第 30 关，无下一关入口。[场景脚本](tools/check-siege.cjs) · [逐局记录与界面文字](docs/prod/04-4/chapter-5/results.log)。本轮未测真人、微信真机和进程冷启动。

**PROD-04.4 第四章峡谷雄关本地验收通过**　配置 68，种子 17，朱武七人池，史进、秦明各一级。入口优先，自动补员并选首张牌。第 19～22 关先合成。赤壁栈关先合成时首领剩 1,162 血冲门，进度停在 22 关，银两仍为 4,300。同种子点重试改先铺阵，击杀 943 人。天险关沿用先铺阵，击杀 973 人，零漏敌。六关首胜共 6,750 两，读档进入第 25 关辕门道，重玩天险关另得 375 两。未调数值。[场景脚本](tools/check-canyon.cjs) · [逐局记录](docs/prod/04-4/chapter-4/results.log)。真人、微信真机和冷启动未测。

**PROD-04.4 第三章密林伏击本地验收通过**　配置 68，朱武七人池，史进、秦明各一级。第 13～17 关用种子 17，第 18 关用 3668340004。入口优先，自动补员、选首张牌。伏虎林先铺阵时首领剩 6,880 血冲门，进度和银两不变。同种子重试先合成，793 击杀、零漏敌。六关首胜共 4,950 两，读档进入第 19 关，重玩伏虎林另得 285 两。七人零培养对照仍复现四组羁绊胜、六组羁绊负（首领剩 1,377 血）。未调数值。[场景脚本](tools/check-forest.cjs) · [逐局记录](docs/prod/04-4/chapter-3/results.log)。真人、微信真机和冷启动未测。

**[BOND-01.3 图鉴与战斗提示](docs/bond/01-3/README.md)**　聚义堂可查看六组羁绊，好汉详情列出搭档和效果。战况按钮显示激活数，暂停后上下滑动查看组合。

**BOND-01.2 七人覆盖与自动检查**　v0.4.95 / 配置 68 / 存档 5。六组覆盖七人，保留全员等概率召唤。「少华旧交」史进与鲁智深攻速 +5%，「五虎骁将」秦明与林冲对首领伤害 +8%。两组均仅成员受益，数值经 BOND-01.4 验证后保留。[专项用例](tests/bonds.test.cjs) · [全量回归](docs/bond/01-2/test.log)。

**BOND-01.1 配置与结算规则**　配置 67 原四组数值不变。范围字段 `scope` 省略或填 `all` 时，所有符合效果类型的好汉受益，填 `members` 时仅限该组成员。不同组同类加成按百分点相加，同组只算一次。合成爆发按合成后的好汉判定。[测试记录](docs/bond/01-1/test.log) · [类型检查](docs/bond/01-1/typecheck.log)。

**[BOND-01.4 平衡与回归](docs/bond/01-4/README.md)**　保留配置 68 两组数值。五人池两版均 1,919/1,920 胜，七人池由 1,677 增至 1,695 胜。427 项测试通过，双端各 207 项资源校验通过。微信模拟器和真机未测。

**[BAL-01.1 闯关难度第一轮](docs/bal/01-1/README.md)**　v0.4.94 / 配置 67 / 存档 5。30 关首波血量不变，后续非首领随波增强，首领逐关单独调整。自动补员胜局从 3,827 降至 3,596（每轮 3,840 局）。[终关同种子对照](docs/bal/01-1/browser.json)中，召唤 10 次后停手于第 15 波失守，重试持续合成、召唤 35 次后零漏敌通关。无尽模式保持原配置。

**PROD-04.4 [第三十关忠义堂前](docs/prod/04-4/stage-30/README.md)**　v0.4.93 / 配置 66 / 存档 5。连环寨首胜解锁主线终关。三入口、9 台、25 波，首胜 1,550 两，重玩 465 两。两翼绕行，南路直取忠义堂。建议林冲守左侧中台，鲁智深和武松守中轴两侧，为第 25 波南路首领留足火力。

**PROD-04.4 [第二十九关连环寨](docs/prod/04-4/stage-29/README.md)**　v0.4.92 / 配置 65 / 存档 5。铁骑坡首胜解锁。分路再合 10 台、25 波，首胜 1,500 两，重玩 450 两。敌军从西口分兵，绕过内寨后在东门前汇合。建议先守内寨四台，再向南北两侧补员。

**PROD-04.4 [第二十八关铁骑坡](docs/prod/04-4/stage-28/README.md)**　v0.4.91 / 配置 64 / 存档 5。烽火营首胜解锁。单路 11 台、25 波，首胜 1,450 两，重玩 435 两。骑兵从西北营门出发，绕东弯冲下长坡，沿南侧拒马折返攻寨。建议林冲守中央高台，花荣守南弯内侧。

**PROD-04.4 [第二十七关烽火营](docs/prod/04-4/stage-27/README.md)**　v0.4.90 / 配置 63 / 存档 5。点将台首胜解锁。双入口 12 台、25 波，首胜 1,400 两，重玩 420 两。南北两军在烽火台东侧汇合，绕过南弯后沿东墙北上。先守汇合口与南弯，烽火台西侧的木台留给林冲或花荣。

**PROD-04.4 [第二十六关点将台](docs/prod/04-4/stage-26/README.md)**　v0.4.89 / 配置 62 / 存档 5。辕门道首胜解锁。12 台、25 波，首胜 1,350 两，重玩 405 两。敌军从东南营门分两路绕台，在东北寨门前汇合。优先守高台东侧双台，再补西路。

**PROD-04.4 [第二十五关辕门道](docs/prod/04-4/stage-25/README.md)**　v0.4.88 / 配置 61 / 存档 5。天险关首胜开启第五章官军围山。单路 11 台、25 波，首胜 1,300 两，重玩 390 两。敌军从西北辕门沿军道折返，经南营沿东墙北上。建议先守中央回弯与东墙，再补南营。

**PROD-04.4 [第二十四关天险关](docs/prod/04-4/stage-24/README.md)**　v0.4.87 / 配置 60 / 存档 5。赤壁栈关首胜解锁。双入口 12 台、25 波，首胜 1,250 两，重玩 375 两。敌军从北营分兵，沿两侧崖道南下，汇合后沿中央石阶攻寨。建议先守石阶下方双台，再补两翼回弯。

**PROD-04.4 [第二十三关赤壁栈关](docs/prod/04-4/stage-23/README.md)**　v0.4.86 / 配置 59 / 存档 5。一线天首胜解锁。单路 11 台、25 波，首胜 1,200 两，重玩 360 两。敌军从左上营地经西桥下到谷底，沿东崖北上，绕过北桥再折返攻寨。建议先守西桥与谷底横桥两端。

**PROD-04.4 [第二十二关一线天](docs/prod/04-4/stage-22/README.md)**　v0.4.85 / 配置 58 / 存档 5。鹰嘴岩首胜解锁。9 台、25 波，首胜 1,150 两，重玩 345 两。敌军从西营分兵，短路直过中央石桥，长路绕北侧吊桥，在东坡汇合后沿南桥攻寨。建议先守中央双台与东坡，再补南桥。

**PROD-04.4 [第二十一关鹰嘴岩](docs/prod/04-4/stage-21/README.md)**　v0.4.84 / 配置 57 / 存档 5。悬索渡首胜解锁。单路 12 台，25 波，首胜 1,100 两，重玩 330 两。敌军从右上向西过桥，沿西崖南下，翻过鹰首桥后经南桥折返寨门。建议先守西北弯和鹰首桥西坡，再补东坡与寨前。

**PROD-04.4 [第二十关悬索渡](docs/prod/04-4/stage-20/README.md)**　v0.4.83 / 配置 56 / 存档 5。断崖梯首胜解锁。按实图设 10 台，25 波，首胜 1,050 两，重玩 315 两。两路敌军从上方营地过桥，在下方石梁汇合后沿中央石阶攻寨。建议先守石梁下方两台，再补左右桥头。

**PROD-04.4 [第十九关断崖梯](docs/prod/04-4/stage-19/README.md)**　v0.4.82 / 配置 55 / 存档 5。伏虎林首胜开启第四章峡谷雄关。10 台、25 波，首胜 1,000 两，重玩 300 两。敌军从左下登阶，经两座吊桥攻向左上寨门。建议先守石阶内侧、东弯和寨前。

**PROD-04.4 [第十八关伏虎林](docs/prod/04-4/stage-18/README.md)**　v0.4.81 / 配置 54 / 存档 5。隐松栈首胜解锁。13 台、25 波，首胜 950 两，重玩 285 两。敌军自左下分两路过桥，在右上汇合后攻寨。建议先守入口与分岔口，再补合流段。

**PROD-04.4 [第十七关隐松栈](docs/prod/04-4/stage-17/README.md)**　v0.4.80 / 配置 53 / 存档 5。落叶坳首胜解锁。11 台、25 波，首胜 900 两，重玩 270 两。敌军从右下向西绕行，沿北坡折返进寨。建议先守西侧回弯和中央折角。

**PROD-04.4 [第十六关落叶坳](docs/prod/04-4/stage-16/README.md)**　v0.4.79 / 配置 52 / 存档 5。猿啼涧首胜解锁。11 台、25 波，首胜 850 两，重玩 255 两。两路从右侧进兵，宜先守中央汇合口与西寨。

**PROD-04.4 [第十五关猿啼涧](docs/prod/04-4/stage-15/README.md)**　v0.4.78 / 配置 51 / 存档 5。古槐坪首胜解锁。11 台、25 波，首胜 800 两，重玩 240 两。优先在藤桥两侧布阵，兼顾相邻纵道。

**[布阵提示](docs/prod/post-highlight.png)**　选中或拖动好汉时，木台沿台面显示椭圆高亮，储备格保留圆角矩形，射程仍为圆形。拖到已有好汉的位置时，仅用台面或卡槽高亮标记落点，绿色表示合成，金色表示换位，人物两侧不再画方括号。运行 `npm run check:preview -- --post-highlight` 复测青竹径。

**PROD-04.4 [第十四关古槐坪](docs/prod/04-4/stage-14/README.md)**　v0.4.77 / 配置 50 / 存档 5。青竹径首胜解锁。敌军从左下分两路攻向西北寨门。11 台、25 波，首胜 750 两，重玩 225 两。优先守西侧短路。

**PROD-01 · 盘山古道反向行军**　[首关](docs/prod/01-ascent/pass-ready.png)和[无尽](docs/prod/01-ascent/m5-02-loss-ready.png)采用[新底图](docs/prod/01-ascent/source.png)。敌军从左下入口 (196, 664) 沿 S 形山路攻向右上寨门 (564, 80)。15 个台位和全程长度不变，布阵时两处转弯提示朝上。移除额外路牌、石阶、雾层和敌人缩放。

**JYT-05 全员召唤池**　[聚义堂](docs/jyt/05/menus-320-pool.png)取消换阵，顶部仅居中显示人数和银两，初始五人未培养时显示「培养 0 级」，招募史进或秦明直接获得培养 1 级。未拥有的好汉标注「招募需50两银子」。闯关和无尽模式每次普通召唤从所有已拥有好汉中独立等概率抽取，初始五人，招募史进、秦明后最多七人。旧档保留培养和专精，原编队不再限制召唤。普通召唤仍为 100 铜钱，羁绊按实际在场好汉激活。[五人首胜和七人重玩战报](docs/jyt/05/summon.json) · [重启首抽](docs/jyt/05/summon-restart.png) · [开局穷举](docs/jyt/05/openings.json)

**M5-01 [无尽模式准备页](docs/endless/center-390.png)**　弹窗随屏幕高度和安全区调整位置，随行军师居中排列在目标说明与上山布阵之间。

**M5-01 无尽模式退出确认**　暂停时点击「放弃本局并返回」，选择「取消」留在暂停页，选择「确认放弃」返回首页。闯关模式保持原操作。

**PROD-04.4 行军箭头**　v0.4.76 / 配置 49 / 存档 5。前十关保留底图箭头。从第 11 关起，布阵和交战时沿敌军实际路线绘制棕色箭头，汇合后只画一排。Chrome 320×568 实测[芦花汊](docs/prod/04-4/arrows/cove.png)、[蛟龙闸](docs/prod/04-4/arrows/sluice.png)、[青竹径](docs/prod/04-4/arrows/bamboo.png)。[366 项测试、类型检查与双端构建通过](docs/prod/04-4/arrows/results.log)。微信开发者工具和真机待测。

**PROD-04.4 第十三关[青竹径](docs/prod/04-4/stage-13/README.md)**　v0.4.75 / 配置 49 / 存档 5。蛟龙闸首胜解锁[第三章](docs/prod/04-4/stage-13/fields-bamboo-unlocked.png)。[三段坡道](docs/prod/04-4/stage-13/fields-bamboo-rise.png) · [十台满阵](docs/prod/04-4/stage-13/fields-bamboo-full-small.png) · [首胜](docs/prod/04-4/stage-13/fields-bamboo-result.png) · [验证记录](docs/prod/04-4/stage-13/results.log)。Chrome 25 波 673 击杀，零漏敌。首胜 700 两，重玩基础 210 两。364 项测试、类型检查及双端构建通过。微信战场分包余 587,814 字节。微信开发者工具、真机和真人试玩待测。

**[PROD-03.4 银两和铜钱](docs/prod/03-4/currency/README.md)**　v0.4.74 / 配置 48 / 存档 5。[首页](docs/prod/03-4/currency/prod-home-fresh320.png)、[建设](docs/prod/03-4/currency/village-320-locked.png)与[首胜奖励](docs/prod/03-4/currency/escort-320-0.png)写明「两银子」。[召唤和吴用加成](docs/prod/03-4/currency/hud-402-ready.png)统一使用铜钱。[结算](docs/prod/03-4/currency/summon-first.png)分行显示两种货币。

**PROD-03.4 选关页精简**　v0.4.73 / 配置 47 / 存档 5。去掉顶部开局数值和吴用卡片下方的补充说明，保留卡面加成。[小屏](docs/prod/03-4/escort/text/after-320.png) · [模拟微信安全区](docs/prod/03-4/escort/text/after-402.png) · [验证记录](docs/prod/03-4/escort/text/results.log)。

**PROD-03.4 随行军师**　v0.4.72 / 配置 47 / 存档 5。移除汤隆，吴用、公孙胜、朱武、宋江四张卡与上方关卡区左右对齐。[小屏](docs/prod/03-4/escort/four/320-1.png) · [模拟微信安全区](docs/prod/03-4/escort/four/402-3.png) · [验证记录](docs/prod/03-4/escort/four/results.log)。

**[JYT-04 局内召唤与全流程回归](docs/jyt/04/README.md)**　v0.4.71 / 配置 46 / 存档 5。局内[普通召唤](docs/jyt/04/after.png)每次 100 铜钱，五人各 20%。用首胜的 100 两永久招募史进和秦明，[换阵](docs/jyt/04/team.png)重玩得 30 两。[重启后首抽](docs/jyt/04/restart.png)与[两局战报](docs/jyt/04/summon.json)核对通过。[359 项测试、双端构建和 Chrome 回归](docs/jyt/04/results.log)。

**[JYT-03 精简闯关流程](docs/jyt/03/README.md)**　v0.4.70 / 配置 46 / 存档 5。新档可从首页直接[选军师](docs/jyt/03/320-adviser.png)、[上山迎敌](docs/jyt/03/402-fresh-fight.png)。换阵后立即进关、[失守重试](docs/jyt/03/320-stage-1.png)和[重启后跨章](docs/jyt/03/402-stage-7.png)均沿用已保存的五人。[357 项测试、双端资源校验与 Chrome 回归](docs/jyt/03/flow.log)。

**[JYT-02 五人自由编队](docs/jyt/02/README.md)**　v0.4.70 / 配置 46 / 存档 5。聚义堂可从已拥有的好汉中任选五人，[史进与秦明可同队](docs/jyt/02/402-saved.png)。换人立即保存，旧档按原位置还原。[小屏](docs/jyt/02/320-saved.png) · [第七关羁绊](docs/jyt/02/402-stage-7.png) · [357 项测试、双端构建和 Chrome 回归](docs/jyt/02/results.log)。

**[JYT-01 首页聚义堂与永久招募](docs/jyt/01/README.md)**　v0.4.68 / 配置 46 / 存档 5。[首页](docs/jyt/01/home.png)进入[聚义堂](docs/jyt/01/list.png)，查看好汉传、培养或花 50 两指定招募史进、秦明。旧档已有好汉无需再付银两。[354 项测试、双端构建与 Chrome 实测](docs/jyt/01/results.log)通过，微信开发者工具和真机待测。

**PROD-04.4 第十二关[蛟龙闸](docs/prod/04-4/stage-12/README.md)**　v0.4.67 / 配置 46。芦花汊首胜解锁。[双入口](docs/prod/04-4/stage-12/fields-dragon-sluice-fight.png) · [小屏满阵](docs/prod/04-4/stage-12/fields-sluice-full-small.png) · [验证记录](docs/prod/04-4/stage-12/results.log)。九台拖放、350 项测试、类型检查和双端构建通过。Chrome 24 波 633 击杀，零漏敌。首胜 650 两，重玩基础 195 两。微信战场分包余 855,314 字节。开局难度、真机和真人试玩待验证。

**PROD-04.4 第十一关[芦花汊](docs/prod/04-4/stage-11/README.md)**　v0.4.66 / 配置 45。双桥锁江首胜解锁。[战场](docs/prod/04-4/stage-11/fields-reed-cove.png) · [小屏满阵](docs/prod/04-4/stage-11/fields-cove-full-small.png) · [验证记录](docs/prod/04-4/stage-11/results.log)。10 台拖放、348 项测试、类型检查、双端构建和 Chrome 通关通过。22 波 567 击杀，零漏敌。首胜 600 两，重玩基础 180 两。微信战场分包余 72,837 字节，真机和真人试玩待测。

PROD-04.2 · v0.4.65 双桥锁江统一 12 格好汉和名牌尺寸，保留原触控范围。[长屏满阵](docs/prod/04-2/stage-10/fields-bridges-full.png) · [小屏满阵](docs/prod/04-2/stage-10/fields-bridges-full-small.png) · [345 项测试、类型检查、双端构建和 Chrome 通关记录](docs/prod/04-2/stage-10/hero-size.log)。微信真机待复测。

**PROD-04.2 第十关[双桥锁江](docs/prod/04-2/stage-10/README.md)**　v0.4.64 / 配置 44。直接使用用户原图，[长屏](docs/prod/04-2/stage-10/fields-double-bridge.png) · [小屏](docs/prod/04-2/stage-10/fields-bridges-small.png) · [实测](docs/prod/04-2/stage-10/results.log)。12 台拖放、双路过桥、344 项测试、类型检查和双端构建通过。Chrome 20 波 507 击杀，零漏敌。微信真机及真人试玩待测。

**PROD-04.2 第九关[芦苇荡](docs/prod/04-2/stage-09/README.md)**　v0.4.63 / 配置 43。按用户设计图接入[战场](docs/prod/04-2/stage-09/fields-reed-marsh.png)，12 台双尺寸拖放、[抵门](docs/prod/04-2/stage-09/reeds-gate.png)与重试通过。Chrome 从六关旧档连通，19 波 464 击杀，零漏敌，模拟战斗 541.1 秒，[首胜](docs/prod/04-2/stage-09/fields-reeds-result.png) 500 两，重玩基础 150 两。[测试与双端构建记录](docs/prod/04-2/stage-09/results.log) · [192 局模拟](docs/prod/04-2/stage-09/strategy.json)。微信开发者工具、真机和真人试玩待测。

**PROD-04.2 / PROD-04.4 战场底稿**　[第 10～30 关草图总览](docs/prod/layouts-10-30/overview.png) · [逐关 PNG、SVG 和坐标](docs/prod/layouts-10-30/README.md) · [打包下载](docs/prod/layouts-10-30.zip)。第 10～13 关已接入，第 14～30 关已有布局底稿，待逐关制作和验收。

**PROD-04.2 战场改版**　[第七关](docs/prod/04-2/refit/fields-lake-pass.png)直接采用提供的设计图，[第八关](docs/prod/04-2/refit/fields-mill-bend.png)按同一风格重绘并校准十个圆台。[新版对照与验证记录](docs/prod/04-2/refit/README.md)。338 项测试、类型检查、双端构建及 Chrome 连通通过，两关零漏敌。微信真机和真人试玩待测。

以下为改版前记录。

v0.4.62 · PROD-04.2 · 2026-12-29 · 配置 42，第二章第八关[水车湾](docs/prod/04-2/mill/README.md)已可玩。[战场](docs/prod/04-2/mill/fields-mill-bend.png) · [末波](docs/prod/04-2/mill/fields-mill-boss.png) · [首胜](docs/prod/04-2/mill/fields-mill-result.png) · [实测记录](docs/prod/04-2/mill/results.log)。Chrome 从六关旧档连通第七、八关，水车湾 18 波 408 击杀，零漏敌，模拟时间 564.167 秒，首胜 450 两，重玩基础 135 两。两种尺寸逐台拖放、抵门重试、主备档重启、338 项测试、类型检查和双端构建通过。微信开发者工具、真机及真人试玩待测。

运行 `npm run check:preview -- --fields` 验证第七关解锁第八关及首胜读档，`npm run check:preview -- --mill` 复测两种尺寸、失守重试与混合兵种预警。

**PROD-04.2 寨门修正**　[修正前](docs/prod/04-2/fields-lake-pass.png) · [修正后](docs/prod/04-2/gate/fields-lake-pass.png) · [骑兵到门](docs/prod/04-2/gate/fields-gate.png)。末段向上转入门洞，终点 (621, 616)。Chrome 402×874，运行 `npm run check:preview -- --gate` 复测。

v0.4.61 · WX-03 已拆出战场背景。微信本地主包 1,999,512 B，公共资源包 3,116,602 B，战场包 1,075,844 B。[双端构建与分包验证](docs/wx-03/split.log)。微信开发者工具编译、上传和真机冷启动待测。

v0.4.60 · PROD-04.2 配置 41，第七关[水泊险渡](docs/prod/04-2/README.md)已接入。[七关同尺寸对照](docs/prod/04-2/compare.png) · [首胜](docs/prod/04-2/fields-result.png) · [验证记录](docs/prod/04-2/results.log)。10 格拖放、334 项测试、类型检查及 build/web-mobile、build/wechatgame-m5 构建通过。Chrome 自动触控 17 波零漏敌，436.967 秒，首胜 400 两。微信开发者工具、真机及真人试玩待测。

v0.4.60 · PROD-04.1 每章六关，保留原六关 ID 和顺序。当时正式配置为六关，扩容测试临时追加至 13 关。[锁定](docs/prod/04-1/chapters-locked.png) · [第七关小屏](docs/prod/04-1/chapters-seven.png) · [模拟微信安全区](docs/prod/04-1/chapters-safe.png) · [重玩](docs/prod/04-1/chapters-replay.png) · [实测记录](docs/prod/04-1/results.log)。运行 `npm run check:preview -- --chapters` 复测。

**PROD-03.3 第 2～6 关战场改版**　[黄泥冈](docs/prod/03-3/refit/yellow-ridge.png) · [回马坡](docs/prod/03-3/refit/loop-pass.png) · [分马岭](docs/prod/03-3/refit/fork-pass.png) · [双溪口](docs/prod/03-3/refit/twin-pass.png) · [拒马关](docs/prod/03-3/refit/juma-pass.png) · [验证记录](docs/prod/03-3/refit/results.log)。运行 `npm run check:preview -- --fields` 复测八关布阵与出兵。地形、路标和圆台取自设计稿，面板数值随存档和波次更新。

**PROD-02.1 菜单文字居中**　按红色牌面定位 8 处龙纹按钮文字与投影，按顶部牌匾定位章节、任务、好汉与阵容标题。点击区域不变。[选关调整前](docs/prod/02-1/alignment/levels-before.png) · [调整后](docs/prod/02-1/alignment/levels-after.png) · [任务调整前](docs/prod/02-1/alignment/tasks-before.png) · [调整后](docs/prod/02-1/alignment/tasks-after.png) · [实测记录](docs/prod/02-1/alignment/results.log)。

**PROD-02.1 首页「开始闯关」居中**　文字和投影下移 7 个设计像素，按钮和点击区域不变。[调整前](docs/prod/02-1/start/before.png) · [调整后](docs/prod/02-1/start/after.png) · [小屏](docs/prod/02-1/start/small.png) · [模拟微信安全区](docs/prod/02-1/start/safe.png) · [验证记录](docs/prod/02-1/start/results.log)。

**PROD-02.1 首页改版**　[原图内容区 654×1416](docs/prod/02-1/reference/prod-home-reference.png) · [模拟微信安全区](docs/prod/02-1/reference/prod-home-safe.png) · [小屏](docs/prod/02-1/reference/prod-home-fresh320.png) · [验证记录](docs/prod/02-1/reference/results.log)。按用户提供的 672×1439 截图定位，使用 tools/home-slices.cjs 从原图拆出 8 个控件素材，保留挂件浮动、银两、试炼纪录和奖励更新。330 项测试和类型检查通过，网页验证四种状态、静音切换、活动、选关往返与试炼。已重新构建 build/wechatgame-m5，核对[首页脚本和 8 张分包图片](docs/prod/02-1/reference/wx.log)。微信开发者工具重新编译及真机待测。

v0.4.59 · [限时活动](docs/prod/03-4/event/m5-04-ready.png) 达标后显示「已达成」。奖励超过余额上限时提示至少要花费多少两，截止前腾出余额即可领取。运行 `npm run check:preview -- --challenge` 复测。[验证记录](docs/prod/03-4/event/results.log)

v0.4.58 · [无限试炼](docs/prod/03-4/endless/m5-02-tie.png) 追平纪录时提示下一档奖励波数，主页按银两上限预告可到账金额。运行 `npm run check:preview -- --endless` 复测。[验证记录](docs/prod/03-4/endless/results.log)

v0.4.57 · [任务与成就](docs/prod/03-4/quests/m3-03-320-task.png) 领取后显示条目名、奖励和余额。运行 `npm run check:preview -- --quests` 复测进度、连点、余额上限及重启。[验证记录](docs/prod/03-4/quests/results.log)

v0.4.56 · [培养确认](docs/prod/03-4/training/training-320-qin-ming-0.png) 显示解锁收益和专精等级变化。运行 `npm run check:preview -- --training-ui` 复测秦明和鲁智深的培养、取消与存档。[验证记录](docs/prod/03-4/training/results.log)

v0.4.55 · [梁山建设](docs/prod/03-4/village/village-320-locked.png) 显示缺少的银两，[升级确认](docs/prod/03-4/village/village-320-treasury.png) 可核对效果变化和剩余余额。运行 `npm run check:preview -- --village` 复测。

v0.4.54 · [好汉列表](docs/prod/03-4/heroes/heroes-320-list.png) 标明入阵资格，[人物小传](docs/prod/03-4/heroes/heroes-402-shi-jin.png) 调整了卷轴留白。运行 `npm run check:preview -- --heroes` 复测。

v0.4.53 · [换阵草稿](docs/prod/03-4/formation/formation-320-draft.png) 与[已保存阵容](docs/prod/03-4/formation/formation-402-saved.png) 已区分。运行 `npm run check:preview -- --formation` 复测。

v0.4.74 · [随行军师](docs/prod/03-4/currency/escort-320-0.png) 在卡面显示军师效果。运行 `npm run check:preview -- --escort` 复测四人切换、返回、进战和重启。

v0.4.51 · [拒马关末波抵门、站位和战报](docs/prod/03-3/juma/README.md) 已更新。运行 `npm run check:preview -- --juma-cycle` 复测旧档、跨图、失守重试和通关重玩。

v0.4.50 · [双溪口双入口、站位与战报](docs/prod/03-3/twin/README.md) 已更新。运行 `npm run check:preview -- --twin` 复测双入口，`npm run check:preview -- --twin-cycle` 复测旧档和跨图。

v0.4.49 · [分马岭分流、汇合与战报](docs/prod/03-3/fork/README.md) 已更新。运行 `npm run check:preview -- --fork` 复测两路，`npm run check:preview -- --fork-cycle` 复测旧档和跨图。

v0.4.48 · [回马坡环路、泥地与战报](docs/prod/03-3/loop/README.md) 已更新。运行 `npm run check:preview -- --loop-cycle` 复测旧档和跨图，`npm run check:preview -- --mud` 复测绕行和泥地。

v0.4.47 · [黄泥冈地标、站位与战报](docs/prod/03-3/ridge/README.md) 已更新。运行 `npm run check:preview -- --ridge-cycle` 复测跨图、重试与重玩。

v0.4.46 · [盘山古道弯道、站位与战报](docs/prod/03-3/pass/README.md) 已更新。运行 `npm run check:preview -- --pass-cycle` 复测旧档跨图与重玩。

**PROD-02.3 强化三选一补测**　[首领波 402×874](docs/prod/01-4/choice/hud-402-choice-3.png) · [双行说明 320×568](docs/prod/01-4/choice/hud-320-choice-1.png) · [验证记录](docs/prod/01-4/choice/results.log)。按提供的截图拆出龙纹框、卷轴和卡面。敌情、警告、序号与强化效果随战局更新。运行 `npm run check:preview -- --hud` 可复测指定组合的显示和点击，微信真机待测。

v0.4.45 · [首领动作与破门判定](docs/prod/03-2/boss/README.md) 已接入。运行 `npm run check:preview -- --chief` 对照击杀与破门两条路径。

v0.4.44 · [快刀兵动作与半血疾跑验证](docs/prod/03-2/blade/README.md) 已接入。运行 `npm run check:preview -- --dash` 对照拒马关 60 帧。

v0.4.43 · [弓箭手动作与倒计时验证](docs/prod/03-2/archer/README.md) 已接入。运行 `npm run check:preview -- --bow` 对照拒马关 60 帧。

v0.4.42 · [攻城兵动作与撞门验证](docs/prod/03-2/siege/README.md) 已接入。运行 `npm run check:preview -- --ram` 对照拒马关 60 帧。

v0.4.41 · [精英动作与小屏遮挡验证](docs/prod/03-2/elite/README.md) 已接入。运行 `npm run check:preview -- --elite` 对照黄泥冈 60 帧。

v0.4.40 · [骑兵动作与转角验证](docs/prod/03-2/cavalry/README.md) 已接入。运行 `npm run check:preview -- --cavalry` 对照首关 60 帧。

**PROD-01.3 / PROD-01.4 战斗界面复测**　[首关实机尺寸网页预览](docs/prod/01-4/refit/hud-402-ready.png) · [出兵](docs/prod/01-4/refit/hud-402-speed.png) · [小屏](docs/prod/01-4/refit/hud-320-ready.png) · [验证记录](docs/prod/01-4/refit/results.log)。按提供的图 2 拆分盘山古道和共用控件，15 个圆台、入口与寨门随地形固定。数值、操作和角色由游戏实时驱动。318 项测试通过，网页验证 320×568 和 402×874，微信真机待测。 运行 `npm run art -- --pass` 与 `npm run art -- --hud` 从参考图重新生成素材。

v0.4.39 · [重甲兵动作与混编验证](docs/prod/03-2/armor/README.md) 已接入。运行 `npm run check:preview -- --armor` 对照首关 60 帧。

v0.4.38 · [步兵分件动作与常速录像](docs/prod/03-2/README.md) 已接入。运行 `npm run check:preview -- --soldier` 对照首关 60 帧。

微信发布请运行 `npm run build:wx`，再导入 `build/wechatgame-m5`。启动预加载 `resources`。前 15 关使用 `battlefields`，第 16～25 关按需加载 `battlefields2`，第 26 关起使用 `battlefields3`。新增地图配置 `"backgroundBundle": "battlefields3"`，背景放在 `assets/battlefields3/<backgroundRef>.jpg`，保留对应 .meta。直接用 Creator 导出会跳过微信拆包步骤。`npm run build:wx -- --check` 只读复核分包配置、四个分包的 `game.js` 对各自 `index.js` 的引用、资源和每包 4 MiB 预算。

v0.4.37 · [好汉列表、详情、任务与成就、招募阵容](docs/prod/02-4/menus/README.md) 已统一菜单样式。运行 `npm run check:preview -- --menus` 复测。

v0.4.36 · [七将资源与录像](docs/prod/03-1/README.md) · [秦明狼牙重击](docs/prod/03-1/qin/README.md) · [鲁智深技能图标](docs/prod/03-1/qin/lu.png)。运行 `npm run check:preview -- --qin` 复测。

v0.4.35 · [史进快棍连击](docs/prod/03-1/shi/README.md) · [常速](docs/prod/03-1/shi/shi-1.mp4) · [三倍速同屏](docs/prod/03-1/shi/shi-3.mp4)。运行 `npm run check:preview -- --shi` 复测。

v0.4.34 · [花荣搭箭拉弓](docs/prod/03-1/hua/README.md) · [常速](docs/prod/03-1/hua/hua-1.mp4) · [三倍速同屏](docs/prod/03-1/hua/hua-3.mp4)。运行 `npm run check:preview -- --hua` 复测。

v0.4.33 · [李逵双斧错开挥出](docs/prod/03-1/li/stagger/change.png) · [常速](docs/prod/03-1/li/stagger/li-1.mp4) · [三倍速](docs/prod/03-1/li/stagger/li-3.mp4)。每帧只显示一道短斧光，伤害判定不变。

v0.4.32 · [李逵双斧横扫](docs/prod/03-1/li/README.md) · [常速录像](docs/prod/03-1/li/li-1.mp4) · [三倍速同屏](docs/prod/03-1/li/li-3.mp4)。运行 `npm run check:preview -- --li` 复测。

v0.4.31 · [武松双刀连斩](docs/prod/03-1/wu/README.md) · [常速录像](docs/prod/03-1/wu/wu-1.mp4) · [三倍速同屏](docs/prod/03-1/wu/wu-3.mp4)。运行 `npm run check:preview -- --wu` 复测。

v0.4.30 · [林冲突刺加长前后对照](docs/prod/03-1/lin/reach/compare.png) · [常速录像](docs/prod/03-1/lin/reach/lin-1.mp4)。实际射程和伤害不变。

v0.4.29 · PROD-02.4 已由用户确认通过。[林冲资源和动作](docs/prod/03-1/lin/README.md) · [三倍速同屏录像](docs/prod/03-1/lin/lin-3.mp4)。网页构建位于 `build/web-mobile`，运行 `npm run check:preview -- --lin` 复测。

首关样板　[鲁智深角色](docs/prod/01-1/README.md) · [攻击动作](docs/prod/01-2/README.md) · [盘山古道](docs/prod/01-3/README.md) · [战斗界面与按钮](docs/prod/01-4/README.md) · [样板评审和复测](docs/prod/01-5/README.md) · [网页试玩包](docs/prod/01-5/web-0.4.21.zip) · [常速实操](docs/prod/01-5/review.mp4)

v0.4.28 · [五页改版与前后对照](docs/prod/02-4/layout/README.md) · [网页试玩包](docs/prod/02-4/layout/playtest-0.4.28.zip)。微信开发者工具导入 `build/wechatgame-m5`。运行 `npm run check:preview -- --layout` 复测胶囊避让、底部安全区及拖放。

v0.4.27 · [拖拽与点选引导、试玩包](docs/prod/02-4/guide/README.md) · [上一版首局录像](docs/prod/02-4/README.md) · [战斗流程](docs/prod/02-3/README.md) · [首关阵容与敌军](docs/prod/02-2/README.md) · [首页与选关](docs/prod/02-1/README.md) · Cocos Creator 3.8.8 + TypeScript，竖屏 2D 单机塔防。已实现十关，通关后按顺序解锁。采用本地存档，不依赖业务服务器或远程资源。

**[MAP-06 拒马关](docs/v13/map-06/README.md)**　配置 40，存档 5。第六关「两赢童贯」使用专属地图，通关「梁山聚义」后解锁。运行 `node tools/compare-zigzag.cjs --chapter` 对照折箭岭和拒马关。

**[MAP-05 回马坡泥地](docs/v13/map-05/README.md)**　第三关东侧泥地使敌军当前移速降低 25%。重建网页后运行 `npm run check:preview -- --mud`，按同一名步兵在上方直道、泥地、下方直道的位移和游戏时间[核对速度](docs/v13/map-05/speed/map-05-after.log)。运行 `node tools/compare-twin.cjs --mud` 对照同图有无泥地的战果。

**[MAP-04 回马坡](docs/v13/map-04/README.md)**　配置 38，存档 5。第三关顺时针绕行一圈，返回路口后转向左下方的寨门。重建网页后运行 `npm run check:preview -- --loop` 复测小屏，运行 `node tools/compare-twin.cjs --loop` 对照新旧地图。

**[MAP-03 分马岭](docs/v13/map-03/README.md)**　配置 37，存档 5。第四关单入口分流，左右两路在寨门前汇合。重建网页后运行 `npm run check:preview -- --fork` 复测小屏，运行 `node tools/compare-twin.cjs --fork` 对照新旧地图。

**[MAP-02 双溪口](docs/v13/map-02/README.md)**　配置 36，存档 5。第五关两路同时出兵，共守一座寨门。重建网页后运行 `npm run check:preview -- --twin` 复测小屏，运行 `node tools/compare-twin.cjs` 对照新旧地图。

**[MAP-01 折箭岭](docs/v13/map-01/README.md)**　配置 35，存档 5。第六关首次采用 Z 形路。运行 `node tools/compare-zigzag.cjs` 对照新旧路形。

**[M4-18 强化「擒贼擒王」](docs/v13/m4-18/README.md)**　配置 34，存档 5。普攻对精英和首领增伤 10%。重建网页后运行 `npm run check:preview -- --hunt` 复测两份旧档，运行 `node tools/compare-hunt.cjs` 复测[六关胜率](docs/v13/m4-18/balance.json)。

**[M4-17 武花羁绊](docs/v13/m4-17/README.md)**　配置 33，存档 5。武松与花荣同阵时单体伤害 +3%。[撤回花荣](docs/v13/m4-17/legacy-progress-without-hua.png) · [四组生效](docs/v13/m4-17/legacy-progress-four.png) · [六关对照](docs/v13/m4-17/balance.json)。

**[M4-16 军师「汤隆」历史记录](docs/v13/m4-16/README.md)**　配置 32 加入，配置 47 移出随行军师名单。运行 `npm run check:preview -- --tang` 验证两份旧档保留汤隆战报，运行 `node tools/compare-tang.cjs` 对照配置 31 和 32。

**[M4-15 快刀兵](docs/v13/m4-15/README.md)**　「两赢童贯」第 7、11、13 波各出现两名快刀兵。[半血后移速翻倍](docs/v13/m4-15/sprint.png)，抵门造成 135 点伤害，击杀基础奖励 30 铜钱。重建预览后运行 `npm run check:preview -- --blade` 复测两份旧档，运行 `node tools/compare-archer.cjs --blade` 对照配置 30 和 31。

**[M4-14 霹雳火秦明](docs/v13/m4-14/README.md)**　[战前换人](docs/v13/m4-14/team.png)可选史进或秦明。秦明用狼牙棒重击最近的单个敌人。重建预览后运行 `npm run check:preview -- --qin-ming` 复测旧档和合成，运行 `npm run --silent compare:lineups -- --qin-ming` 对照六关战果。

**[FIX-02 战斗倍速](docs/v13/fix-02/speed.png)**　点右上角「暂停」左侧的按钮，按 1 → 2 → 3 → 1 倍速循环切换。出兵、移动、攻击和波间倒计时同步加速。暂停恢复保留倍速，新局从 1 倍开始。重建预览后运行 `npm run check:preview -- --speed` 复测。

**[ART-03 音效](docs/v13/art-03/README.md)**　新增召唤、布阵、迎敌和命中反馈。主页声音开关自动保存，切后台停声，返回后恢复背景音乐与环境声，不重放旧动作。重建预览后运行 `npm run check:preview -- --sound` 复测。

**[ART-02 动画与战斗反馈](docs/v13/art-02/README.md)**　[同步命中](docs/v13/art-02/contact.png) · [暂停恢复](docs/v13/art-02/recover.png) · [合成](docs/v13/art-02/merge.png)。重建预览后运行 `npm run check:preview -- --motion` 复测小屏密集战斗。

**[ART-01 正式美术](docs/v13/art-01/README.md)**　[鲁智深资料](docs/v13/art-01/detail.png) · [六将七兵](docs/v13/art-01/roster.png) · [盘山古道](docs/v13/art-01/field.png) · [黄泥冈](docs/v13/art-01/ridge.png)。重建预览后运行 `npm run check:preview -- --art` 复测 320×568 小屏。

**[ENG-02 场景拆分](docs/v13/eng-02/README.md)**　界面、输入和战斗流程分三批拆出。每批 228 项测试通过，六关与无限试炼共 14 局固定种子战果一致。运行 `npm run check:scene` 可复测。

**[ENG-01 性能对照](docs/v13/eng-01/README.md)**　坐标未变的节点跳过位置写入。首关第 4 波 Chrome 复测 34 个完整采样窗口均达到 30 FPS。两端构建后运行 `npm run check:preview -- --perf` 可复测。微信双端性能待 [WX-03](RELEASE-TODO.md#wx) 验收。

**[M5-07 鲁智深震击专精](docs/v13/m5-07/README.md)**　普通培养 3 级后开放两级专精，满级震击半径从 155 增至 165。[4,992 局对照](docs/v13/m5-07/balance.json)中主线胜场变化很小，试炼平均守住波数基本持平。

**[M5-06 盾坊](docs/v13/m5-06/README.md)**　通关第 2 关后，在[梁山建设](docs/v13/m5-06/village.png)升级盾坊，每级增加 50 点开局护盾。满级配朱武[开局 350 点](docs/v13/m5-06/opening.png)，再选「铁壁梁山」可达 650 点。主线、无限试炼均生效。

**[M5-04 限时挑战「雪夜守寨」](docs/v13/m5-04/README.md)**　从[主页](docs/v13/m5-04/home.png)点限时活动报名，在无限试炼中单局守住 5 波，截止前回活动页领取 30 两。北京时间 2026-12-27 00:00 开放，2027-01-03 00:00 截止。可在 `assets/resources/levels.json` 的 `challenge` 修改时间、目标及奖励。[重启领奖实测](docs/v13/m5-04/ledger.json)。

**[M5-03 长期难度与收益](docs/v13/m5-03/README.md)**　第 21 波起分别提高首领与其他敌人的生命增长速度。[1,536 局对照](docs/v13/m5-03/balance.json)中平均局长由 48.29 降至 36.04 分钟。保留旧纪录和奖励档位，高纪录更难刷新。[Chrome 长局采样](docs/v13/m5-03/long.json) · 微信工程 `build/wechatgame-m5/` 待双端复测。

**无限试炼 · 解锁条件（M5-01.2）**　点击未解锁的无限试炼，会弹窗显示第一章进度。点「前往闯关」直接选中下一关，点「返回」关闭弹窗。通关第一章全部 6 关后可进入试炼选择军师。限时活动中的试炼挑战也需要通关第一章。旧档保留最高波数，已达成的活动奖励仍可在截止前领取。

**无限试炼 · 满员引导（FIX-04）**　第 11 波起，战场和储备栏都满了、又没有同名同级的组合时，游戏会自动暂停。点「继续战斗」，选中战场或储备栏的好汉，再点左下角「召唤合成」即可原地升一级。比普通召唤更费铜钱，无需先遣返。每局最多提示一次，已用过召唤合成的当局跳过弹窗。

**无限试炼 · 定向召唤（FIX-03）**　同名同级可一直合成。第 11 波起，点选战场或储备中的好汉，左下角会显示[召唤合成和价格](docs/prod/03-4/currency/fix-03-price.png)。点击后召唤同名同级好汉并[原地升一级](docs/prod/03-4/currency/fix-03-merged.png)，满员也能用。价格为 100 铜钱 × 2 的当前等级次方，例如选中 2 级花 400 铜钱，5 级花 3,200 铜钱。每次计一次召唤，保留「英雄集结」免费机会。点空白处取消选择，仍可花 100 铜钱随机召唤 1 级好汉。

**[M5-02 无限试炼纪录与奖励](docs/v13/m5-02/README.md)**　[主页](docs/v13/m5-02/restart.png)显示最高守住波数和下一档奖励。首次守住第 5、15、25… 波各得 5 两，第 10、20、30… 波各得 10 两。[失守结算](docs/v13/m5-02/loss.png)一次发齐新跨过的档位，主动放弃不结算。试炼沿用当前阵容、军师和养成，每 5 波有精英，每 10 波另有首领。[M5-01 出兵规则](docs/v13/m5-01/README.md)。

**[M4-13 弓箭手](docs/v13/m4-13/README.md)**　配置 26，存档 5。「两赢童贯」第 6、10、15 波出现弓箭手。停步蓄力 1.5 秒后射击寨门一次，150 点伤害先扣护盾，抵门另计。[小屏预告](docs/v13/m4-13/narrow-notice.png) · [箭击实测](docs/v13/m4-13/shot.png) · [六关对照](docs/v13/m4-13/balance.json)。

**[M4-12 攻城兵](docs/v13/m4-12/README.md)**　配置 25，存档 5。「两赢童贯」第 5 波首次出现[攻城兵](docs/v13/m4-12/legacy-siege.png)，每人抵门造成 400 点伤害，护盾优先抵扣。[窄屏预告](docs/v13/m4-12/narrow-choice.png) · [护盾实测](docs/v13/m4-12/legacy-after.png) · [57,600 局对照](docs/v13/m4-12/balance.json)。微信工程 `build/wechatgame-m4/` 待项目方复测。

**[M4-11 军师「宋江」](docs/v13/m4-11/README.md)**　配置 24，存档 5。[四位军师选关](docs/v13/m4-11/short-menu.png)新增宋江，全军攻速 +10%，与「枪林如雨」叠加后远程攻速 +25%。[战况](docs/v13/m4-11/safe-details.png) · [28,800 局对照](docs/v13/m4-11/balance.json) · [首领逐击](docs/v13/m4-11/boss.json)。微信工程 `build/wechatgame-m4/` 待项目方复测。

**[M4-10 防御军师「朱武」](docs/v13/m4-10/README.md)**　配置 23，存档 5。[选关](docs/v13/m4-10/short-menu.png)选朱武，开局获得 200 点护盾。与铁壁梁山[叠加到 500 点](docs/v13/m4-10/wall.png)，[首领抵门仍会失守](docs/v13/m4-10/boss.png)。[三位军师六关对照](docs/v13/m4-10/balance.json)。

**[M4-09 合成强化「合成爆发」](docs/v13/m4-09/README.md)**　配置 22，存档 5。选中后，战斗中合到战场圆台可伤害附近敌人。[强化卡](docs/v13/m4-09/82-choice.png) · [拖动预览](docs/v13/m4-09/27-preview.png) · [首领拦截](docs/v13/m4-09/timing.json)。

**[M4-08 召唤强化「英雄集结」](docs/v13/m4-08/README.md)**　配置 21，存档 5。选中后[下一次召唤免费](#局内强化)，储备已满也能保留机会。[短屏实测](docs/jyt/04/free.png) · [六关对照](docs/v13/m4-08/balance.json) · [首领复测](docs/v13/m4-08/recovery.json)。

**[M4-07 远程强化「枪林如雨」](docs/v13/m4-07/README.md)**　配置 20，存档 5。[第 2、4 波三选一](#局内强化)，选中后本局远程攻速 +15%，后续召唤也生效。[窄屏](docs/v13/m4-07/23-wave2.png) · [旧档触摸](docs/v13/m4-07/touch.json) · [六关对照](docs/v13/m4-07/balance.json)。

**[M4-06 李逵与鲁智深的范围羁绊](docs/v13/m4-06/README.md)**　配置 19，存档 5。两人同时上阵，震击与挥斧伤害 +5%。[战前阵容](docs/v13/m4-06/fresh-progress-team.png) · [三组生效](docs/v13/m4-06/fresh-progress-active.png) · [首领逐击](docs/v13/m4-06/boss.json) · [六关对照](docs/v13/m4-06/balance.json)。

**[M4-05 林冲与花荣的远程羁绊](docs/v13/m4-05/README.md)**　配置 18，存档 5。林冲与花荣同时上阵，远程伤害 +3%。[战前条件](docs/v13/m4-05/fresh-progress-team.png) · [双组生效](docs/v13/m4-05/fresh-progress-active.png) · [六关对照](docs/v13/m4-05/balance.json)。

**[M4-04 史进与战前阵容](docs/v13/m4-04/README.md)**　配置 17，存档 5。旧档沿用默认五将。史进解锁后可替换一人，每次只从所选五人中等概率召唤。[选关换人](docs/v13/m4-04/fresh-swap.png) · [六种阵容对照](docs/v13/m4-04/balance.json)。

**[M4-03 第六关与第 4～6 关联调](docs/v13/m4-03/README.md)**　配置 16，存档 5。五关通关档可直接选「两赢童贯」，保留银两、建筑、培养和任务领取状态。[M4-02 第五关与选关扩容](docs/v13/m4-02/README.md) · [M4-01 第四关与旧档验收](docs/v13/m4-01/README.md)

**M3-04 局外成长本机验收通过**　[两档账目和难度对照](docs/v13/m3-04/README.md) · [交付与导入](docs/v13/m3-04/IMPORT.md) · [M3-03 任务与成就](docs/v13/m3-03/README.md) · [M3-02 好汉解锁与基础培养](docs/v13/m3-02/README.md) · [M3-01 银两与梁山建设](docs/v13/m3-01/README.md)。配置 13，存档 5。M3 微信工程单独构建到 `build/wechatgame-m3/`。微信测试由项目方自行进行。

**M2-07 三关候选版 v0.1.4**　原工程保留在 `build/wechatgame/`。　[交付报告与地图启停表](docs/v13/m2-07/README.md) · [导入和回退](docs/v13/m2-07/IMPORT.md) · [本轮五局记录](docs/v13/m2-07/trials.json)。配置 9，存档 2。空目录安装、89 项测试、双构建、类型检查和 Chrome 触摸回归通过。项目方负责 WX-01 模拟器复测，WX-02～03 双端实测待补，M2 尚未验收。

[M5-05 周期玩法评估](docs/v13/m5-05/README.md)已完成。本版保留永久试炼纪录，雪夜守寨到期后不会自动续期。

[EVAL-01　60 关扩容评估](docs/v13/eval-01/README.md)已完成。60 关配置与存档读回通过，当时选关界面第七关开始重叠，现由 PROD-04.1 分章解决。扩展至 60 关留待首发后评估。

ART-01～03 记录原型素材接入、动作时点和音效功能。首发范围已确定为前 30 关，全主线难度调整见 BAL-01.1。

[UX-03 真人试玩](RELEASE-TODO.md#ux-03)与 [WX-01～03 微信验收](RELEASE-TODO.md#wx)在新清单跟进。[原型开发记录](TODO.md)和 [M2-07 历史候选包](TODO.md#m2-07)仅供追溯。

## V1.3 战场地图 · MAP-06 本机验证，微信模拟器和双端真机待验

[修改报告与测试记录](docs/v13/m1-report.md) · [首关布阵](docs/v13/guide-start.png) · [弯道震击](docs/v13/range-shock-live.png) · [定向穿刺](docs/v13/range-spear-live.png) · [胜利结算](docs/v13/settlement.png)

配置版本 40。第三关单圈环路带泥地，第四关单入口分叉，第五关双入口，其余关卡单入口。每关一座寨门和 5 个独立储备位。通关后按顺序解锁下一关。

| 关卡 | 地图 | 路形 | 圆台 | 波数 |
|---|---|---|---:|---:|
| 初上梁山 | [盘山古道](assets/resources/maps/s-pass.json) | S 形，左下进、右上出 | 15 | 5 |
| 智取生辰纲 | [黄泥冈](assets/resources/maps/yellow-ridge.json) | U 形，右上进、左上出 | 13 | 7 |
| 三打祝家庄 | [回马坡](assets/resources/maps/loop-pass.json) | 左上进，顺时针一圈，左下出 | 13 | 10 |
| 大破连环马 | [分马岭](assets/resources/maps/fork-pass.json) | 上方分叉，下方汇合，右路较短 | 12 | 12 |
| 梁山聚义 | [双溪口](assets/resources/maps/twin-pass.json) | 左右同时进兵，下方中央守门 | 12 | 14 |
| 两赢童贯 | [拒马关](assets/resources/maps/juma-pass.json) | 左上进，折向左下，再沿底道向右抵门 | 12 | 16 |

**第二关布阵**　敌人沿右侧下行，在底部掉头，再沿左侧上行。试把花荣放在右侧直路内侧的中间圆台，兼顾来敌与回程。李逵可守底部内弯，武松可在左侧补漏。[黄泥冈全图](docs/v13/ridge-guide-start.png) · [花荣跨臂射程](docs/v13/ux-02/ridge-range-archer.png) · [内弯群攻](docs/v13/ridge-bend.png)

**第三关布阵**　[回马坡](docs/v13/map-05/field.png)共 10 波 160 人。敌人第一次经过路口向右上方前进，进入[东侧泥地](docs/v13/map-05/speed/map-05-mud.png)时减速 25%，身旁显示「慢」。敌军挤在一起时共用标记，战场下方按实际人数提示。[离开泥地](docs/v13/map-05/speed/map-05-clear.png)即解除地形减速，绕行一圈后从[左下方出环](docs/v13/map-05/exit.png)。可在泥地内侧布置近战好汉，延长攻击时间。林冲可守环内靠近路口的圆台，鲁智深守路口左侧。花荣会优先攻击剩余路程较短的敌人。

**第四关布阵**　[分马岭](docs/v13/map-03/field.png)共 12 波 220 人，其中骑兵 88 人。奇数波首人向左，偶数波首人向右，之后交替分流。右路短 112，后出发的敌人也可能先到。试把林冲放在岔口下方，花荣守[汇合处](docs/v13/map-03/join.png)，第 2、4 波选牌后补齐两侧火力。

**第五关布阵**　[双溪口](docs/v13/map-02/field.png)左右两路共 14 波、274 人。中间上方的圆台能同时照顾两路，左右内弯各放一人，寨门上方留人补漏。第 2、4 波选牌后分别补 5、3 人，[对照测试](docs/v13/map-02/balance.json)中先铺满再合成的两种站位均全胜。

**第六关布阵**　「两赢童贯」共 16 波、336 人，第 5 波起骑兵和重甲兵交替增多。左上入口内侧可放林冲，右侧上弯和斜坡旁可放远程好汉，第 2、4 波选完强化后补强沿路火力，右下寨门前留人补漏。第 16 波首领沿全线行进，抵门即败。

**攻城兵**　第 5、8、12、14 波分别有 1、1、2、2 名。第 4 波后先看[下一波预告](docs/v13/m4-12/short-choice.png)。认准赤盔、撞木和朱红名牌，及时补强回程火力。每名基础生命 480，第六关实际生命 864，护甲 7，移速 41，击杀基础奖励 40 铜钱。武松对精英和首领的额外伤害不适用。漏过一名会消耗 400 点护盾或耐久，抵门不给铜钱。朱武与铁壁梁山的 [500 点护盾](docs/v13/m4-12/legacy-countdown.png)可完整挡住一次，仍会计入漏怪。


[历史验收](docs/v12/acceptance.md) · [长期路线与数据设计](docs/v12/roadmap.md) · [V1.2 历史需求](docs/v12/requirements.md)。旧版战场截图和路线规则仅供历史对照。

## 随行军师

在[选关页](docs/prod/03-4/currency/escort-320-0.png)点一位军师，选中的卡片变红。吴用的加成直接显示在卡面上，选中[公孙胜](docs/prod/03-4/currency/escort-320-1.png)、朱武或宋江时，卡片下方另有说明。切换关卡和重新挑战会沿用选择，重启游戏默认吴用。军师不占圆台、不参与召唤和羁绊。

| 军师 | 效果 |
|---|---|
| 吴用 | 击杀铜钱 +15% |
| 公孙胜 | 全军伤害 +10% |
| 朱武 | 开局为寨门增加 200 点护盾 |
| 宋江 | 全军攻速 +10% |

宋江从开局起让近战和远程好汉更快打出下一击，[换入史进](docs/v13/m4-11/lineup-fresh-opening.png)、后续召唤和合成也有效。公孙胜提高每次攻击和合成爆发的伤害。[查看战况](docs/v13/m4-11/safe-details.png) · [六人实测攻击间隔](docs/v13/m4-11/README.md#出手间隔与伤害)

朱武的护盾从[备战](docs/v13/m4-10/safe-opening.png)开始生效。普通漏怪先扣盾，超出部分才扣寨门耐久。全额挡住也计入漏怪。护盾跨波保留，选择「铁壁梁山」时再加 300 点。忠义堂每级增加 50 点耐久。首领到门直接失守。[重试](docs/v13/m4-10/retry.png)时重新获得开局护盾，上局强化清空。

## 局内强化

第 2 波结束后，从铁壁梁山、聚义生财、近战狂潮、震慑敌军、枪林如雨、英雄集结、合成爆发、擒贼擒王中随机展示[三张不同的牌](docs/v13/m4-18/wave2.png)。第 4 波从未选的七项中[再抽三项](docs/v13/m4-18/wave4.png)。选择时战斗暂停，选定后立即生效，仅限本局。重试重新抽取。

**擒贼擒王**让普攻对精英和首领的伤害提高 10%。武松原有的 70% 增伤仍然生效，两项相乘后向下取整，再扣护甲。范围和穿刺攻击逐个判断目标，合成爆发不受影响。

**合成爆发**选中后，把同名同级、未满级的好汉拖到战场圆台合成。等敌人走进[橙色预览圈](docs/v13/m4-09/82-preview.png)再松手，落点半径 180 内的每名敌人受到一次基础伤害 200 的攻击。[命中人数和铜钱](docs/v13/m4-09/82-hit.png)会立即显示。从储备拖到战场可以触发，合到储备格或在波间合成都只升级。空爆不会留到下一波。

爆发受公孙胜 +10% 和李鲁羁绊 +5% 加成，按合成后阵容判定。加成相加后向下取整，再扣护甲，至少造成 1 点伤害。好汉等级、培养、近战和远程增伤均不影响爆发。击杀照常享受吴用和聚义生财加成。

**英雄集结**让下一次普通召唤免费。[不足 100 铜钱](docs/jyt/04/free.png)也可以点「免费召唤」。[储备满时](docs/jyt/04/full.png)先上阵、合成或遣返腾出空位，机会可以留到下一波。成功召唤一人后[恢复 100 铜钱](docs/jyt/04/used.png)，再次点击会按原价召唤。主线免费召唤也计入「招兵买马」，确认遣返返还 50 铜钱，免费机会不会恢复。仍从所选五人中等概率抽取。

[枪林如雨](docs/v13/m4-07/16-wave4.png)使林冲、花荣的攻速提高 15%，只上阵其中一人也有效。其他军师随行时，基础间隔和剩余冷却都除以 1.15，林冲和花荣的冷却分别为 1 秒和 0.8 秒。宋江随行时，远程攻速合计 +25%，冷却分别为 0.92 秒和 0.736 秒。选牌时剩余冷却乘以 1.10 / 1.25，保留进度。后续召唤和合成的远程好汉同样受益。两人同阵时另有[林花羁绊](#上阵羁绊)的 3% 伤害加成。

## M3 局外成长

从[主页](docs/prod/03-4/currency/prod-home-fresh320.png)点「梁山建设」查看余额和效果。通关后银两自动入账，首胜和重玩只取一项。失败、放弃或中断没有银两。上限 999,999 两，选关和结算显示实际可入账数。局内铜钱仍只用于本局召唤。

| 关卡 | 首胜 | 重玩获胜基础奖励 |
|---|---:|---:|
| 初上梁山 | 100 两 | 30 两 |
| 智取生辰纲 | 150 两 | 45 两 |
| 三打祝家庄 | 200 两 | 60 两 |
| 大破连环马 | 250 两 | 75 两 |
| 梁山聚义 | 300 两 | 90 两 |
| 两赢童贯 | 350 两 | 105 两 |

[忠义堂、聚宝阁和盾坊](docs/v13/m5-06/village.png)均从 0 级开始，升到 1、2、3 级分别花费 100、400、1,000 两。点升级后[确认花费](docs/v13/m5-06/confirm.png)。忠义堂每级增加 50 点寨门耐久，首领抵门仍直接失败。聚宝阁每级给重玩胜利额外增加 10 两。奖励、成本和增量均为首轮试算，可在 [levels.json](assets/resources/levels.json) 调整。

### 出战阵容

新档直接点「开始闯关」，[选关和军师](docs/prod/03-4/currency/escort-402-0.png)后点「上山布阵」，即可使用默认五将。

要换人时，从首页进入[聚义堂](docs/jyt/03/hall.png)，点右上方「出战阵容」。从已拥有的好汉里任选五名不同的好汉，史进、秦明可以[同时出战](docs/jyt/02/402-saved.png)。

先[点选候补](docs/jyt/02/320-pick.png)，再点下方要换下的好汉。换人免费，立即保存。再点一次候补可取消选择。点「去招募」可查看未拥有的好汉。没有选中候补时，点阵中好汉可查看详情和培养。点「恢复默认五将」立即换回初始阵容。换下的好汉保留培养等级，切关、重试和重启沿用已保存的五人顺序。

史进与秦明都优先攻击最近的单个敌人。史进射程 180，每 0.4 秒出手一次。秦明射程 175，每 1.8 秒出手一次。

[普通召唤](docs/prod/03-4/currency/hud-402-ready.png)每次花 100 铜钱，从出战五人中独立抽取，每人概率 20%。同名好汉可以重复上阵，同名同级才能合成。战斗结束后局内好汉和合成等级清空，永久拥有的好汉、培养等级与阵容保留。

### 上阵羁绊

在聚义堂右上角点[羁绊图鉴](docs/bond/01-3/320-book.png)查看六组组合，点好汉头像查看[搭档与效果](docs/bond/01-3/402-detail.png)。两人上阵时会提示羁绊名称。战斗中点「暂停」或「战况」，上下滑动查看各组状态。

| 同时上阵 | 加成 | 受益对象 |
|---|---:|---|
| 鲁智深与武松 | 近战 +15% | 鲁智深、武松、李逵、史进、秦明 |
| 林冲与花荣 | 远程 +3% | 林冲的每个穿刺目标和花荣的箭击 |
| 李逵与鲁智深 | 范围 +5% | 震击、挥斧与合成爆发命中的所有目标 |
| 武松与花荣 | 单体 +3% | 武松、花荣、史进、秦明 |
| 史进与鲁智深 | 攻速 +5% | 仅两人，与宋江的攻速加成相加，从下一次出手起计算冷却 |
| 秦明与林冲 | 对首领伤害 +8% | 仅两人，穿刺逐个目标判断，精英不计入 |

伤害加成相加。前四组同阵时，武松增伤 18%，花荣增伤 6%，李逵与鲁智深各增伤 20%，再选近战狂潮并由公孙胜随行，李逵与鲁智深各增伤 55%。[实测扣血与护甲](docs/v13/m4-06/README.md#伤害与离场)

暂停列表先显示「已激活」，再显示「差一人」「未上阵」「未招募」。已招齐的组合中，只有一人在圆台上时显示「差一人」，两人都没上圆台时显示「未上阵」。储备不参与，重复上阵不叠层。合成、换位后按落点重新判定。[用史进换下鲁智深](docs/v13/m4-06/fresh-progress-missing.png)会同时影响鲁武和李鲁。[撤回场上最后一名鲁智深](docs/v13/m4-17/legacy-progress-withdraw.png)后，林花和武花仍生效。

### 聚义堂、好汉传与培养

在[首页](docs/jyt/01/home.png)点「聚义堂」，从[七人列表](docs/jyt/01/list.png)查看技能、射程和下一级攻击。新档直接拥有鲁智深、林冲、武松、花荣和李逵，可以入阵、读小传。五人初始培养 0 级，升至 1 级每人 50 两。

选[史进](docs/prod/03-4/currency/jyt-shi-jin-confirm.png)或[秦明](docs/jyt/01/qin-ming-confirm.png)，点「永久招募」再确认，每人 50 两，含小传和 1 级培养。招募后阵容保持不变。所有好汉升至 2 级另付 200 两，升至 3 级另付 500 两。银两与梁山建设共用。确认后立即存档，取消或在确认前切后台不会扣费。

鲁智深普通培养满级后，在同一页花 500、1,000 两升级[震击专精](docs/v13/m5-07/confirm.png)。每级增加 5 点震击半径，仍需在射程 167 内，最多命中 6 人。主线和试炼均生效，换下后保留等级。

| 好汉 | 每级增加的基础攻击 | 未培养 → 满级 |
|---|---:|---:|
| 鲁智深 | 2 | 48 → 54 |
| 林冲 | 3 | 66 → 75 |
| 武松 | 4 | 98 → 110 |
| 花荣 | 2 | 37 → 43 |
| 李逵 | 1 | 25 → 28 |
| [史进](docs/v13/m4-04/fresh-max.png) | 2 | 32 → 38（招募后从 34 起） |
| [秦明](docs/v13/m4-14/max.png) | 6 | 150 → 168（招募后从 156 起） |

[战场选中已培养的好汉](docs/v13/m3-02/trained.png)可查看培养等级和基础攻击。每次开局从原配置计算一次基础攻击，局内再按合成等级和军师等效果计算伤害。普通召唤从 1 级开始，主线合成上限 5 级。培养费用和每级增量是试算值，见 [levels.json](assets/resources/levels.json) 的 `trainingCosts` 和各英雄的 `training`。

### 任务与成就

点[首页的「任务与成就」](docs/jyt/01/home.png)，查看进度和待领数量。完成后点对应行的「领取」，银两可用于建设和培养。首批八项各领一次，合计 330 两，金额按首轮试算配置。没有每日重置。领取后若会超过 999,999 两，[奖励保留待领](docs/v13/m3-03/limit.png)。

| [守寨任务](docs/jyt/04/quest.png) | 领取条件 | 奖励 | [梁山成就](docs/v13/m3-03/achievements.png) | 领取条件 | 奖励 |
|---|---|---:|---|---|---:|
| 招兵买马 | 累计召唤 10 人 | 20 两 | 固若金汤 | 零漏怪获胜 1 次 | 50 两 |
| 迎击来敌 | 累计击杀 100 人 | 30 两 | 连破三关 | 通过 3 个不同关卡 | 80 两 |
| 合力守寨 | 在 2 局中完成过合成 | 30 两 | 安营扎寨 | 任意两种建筑达到 1 级 | 40 两 |
| 再战告捷 | 重玩已通过的关卡并获胜 1 次 | 40 两 | 群英聚义 | 2 位好汉培养达到 1 级 | 40 两 |

主线胜利和失守都累计召唤、击杀和发生过合成的局数。免费召唤也计入「招兵买马」，聚义堂永久招募和无限试炼不计入。同一局多次合成只算一局。重试从新局开始，上一局只结算一次。主动退出或中途被系统回收不累计当局进度。建筑和培养按种类、人数统计，重复升级同一项不会增加数量。

「连破三关」仍在第三关达成，后续通关不会重置领取状态。英雄品质、108 将收集与完整图鉴、碎片、升星、更多军师与羁绊、60 关主线、活动与装备仍待后续排期。

## 设计假设

保留既有可玩内容，按阶段评估。直接从编辑器预览 Battle 时自动召唤一个测试单位。正式入口始终从 Boot 进入，不给免费单位。首局合成提示遵守独立等权抽取，保留跳过选项，不能保证五抽内一定成对。

## 立即试玩

微信开发者工具中打开小游戏项目「寨主快摇人」。重新导入时，在「小游戏 → 导入」选择 `build/wechatgame-m5/`。复测 M3 或 M2 时分别选择 `build/wechatgame-m3/` 或 `build/wechatgame/`，使用独立的测试档。导入后按本地配置核对 AppID，选择「不使用云服务」，编译后点「开始闯关」。工具栏「预览」可由具有开发权限的微信扫码进行真机测试。本轮已完成微信小游戏构建和资源校验，交互回归使用 Chrome。用户已在真机确认拖动合成问题解决，微信模拟器及双端完整验收仍待进行。首页「聚义堂」可查看七人定位、基础攻击、间隔和射程。

首关布阵时，放好第一人后可以继续召唤，也可以直接迎敌。出现同名同级好汉时，[合成提示](docs/v13/ux-01/opening.png)会点出名字和操作方法。五抽都不同也能开战，杀敌攒够 100 铜钱后可[再召唤](docs/v13/ux-01/earned.png)。保留这五人时，第六人必定与其中一人同名。

首次迎敌后不重复基础教学。若首关尚未通关、还没合成也没跳过，重试或重启后遇到对子会再提示。完成合成或点「跳过」后，仍可看金框自行合成。有通关记录或已完成基础教学的旧档沿用普通布阵。复测建议使用独立空档，保留原有进度。

1. 在[选关页](docs/prod/03-4/currency/escort-402-0.png)从左到右、从上到下选关。红色表示当前选择，灰色表示尚未解锁。第五、六关并排显示在最后一行。选关后直接选军师，使用聚义堂已保存的阵容。[吴用增加铜钱，公孙胜提高伤害，朱武提供开局护盾，宋江提高攻速](#随行军师)。点「上山布阵」。
   若战场加载失败，可点「重新读取」重试当前关卡，也可点「返回选关」。关卡、地图 ID 和出错字段见控制台。
2. 初始 500 铜钱，召唤原价 100 铜钱。首关敌人从左下入口沿箭头攻向右上寨门，可先占右侧回弯内的圆台。将储备栏好汉拖到圆台，或先点好汉再点目标。拖到道路或空地会取消操作。至少上阵一人才能迎敌。
3. 同名同级拖在一起升级，主线最高五级，无限试炼不封顶。拖影下方的小圆点标出指尖位置。对准另一名好汉的头像或名牌，看到「松手合成」后松手，也可以依次点选两人。不同好汉或不同等级会交换位置，两个同名满级好汉留在原位。战场和储备栏全满且无人可合成时，点「储备已满 · 遣返」会推荐一名等级最低的储备好汉。核对姓名和等级后确认，返还 50 铜钱并腾出储备格。想自己选人，可直接点储备好汉，再点右下角「遣返」。[六组羁绊](#上阵羁绊)可同时生效。
4. 战场上方显示地图和兵种。林冲和花荣优先攻击剩余路程最短的敌人。鲁智深、李逵和武松优先就近攻击，分别擅长震击减速、身边群攻和重击精英或首领。第 2、4 波后各选一项强化。看清下一波的兵种和首领预告再选，选定后才开始 3 秒倒计时。倒计时开始和结束时都能继续拖动布阵。
5. 首领到门直接失败，击败首领后需清完剩余敌人。点「暂停」或「战况」可暂歇或退出。切后台会取消拖动和未确认的遣返，战斗或波间返回需手动继续。退出或系统回收会丢弃未结束的一局。
6. 声音、引导、关卡进度、银两、建筑、培养、出战阵容和任务领取状态保存在 `ls.progress.5` 及 `.backup`。初始五将直接拥有。史进、秦明在 `training` 中有 1～3 级记录即为已招募，沿用旧档等级。可选字段 `shockLevel` 保存震击专精等级，旧档默认 0。可选字段 `armory` 保存盾坊等级，旧档默认 0。可选字段 `challenges` 按活动 ID 保存待领或已领状态，旧档默认为空。试炼最高守住波数保存在可选字段 `endlessBest`，旧档默认 0。可选字段 `lineup` 按位置保存五名不同且已拥有的好汉 ID。旧档按 `swap` 还原原换人位置，改阵时写入完整名单。若仅主档名单损坏，尝试读取备档名单，仍按主档判断是否拥有。没有有效选择时使用默认五将。从 v5 到 v1 逐版读取，每版主档优先。v1～v4 原档只读，下次保存写入 v5。M3、M4-01 和 M4-02 的 v5 终档分别补开第四、五、六关。旧版本无法识别超出其关数的进度，回测请用独立存储。v4 保留培养，v3 及以上保留银两和建筑。按已有通关数、建筑和培养人数补计成就，需手动领取。旧档没有完整对局历史，其他计数从零开始。已过关卡按重玩计奖，不补发历史首胜。清理小游戏数据会丢失进度。重新挑战不保留当局铜钱和强化。
7. 前五关首胜各解锁下一关。末关结算会区分[首次通关](docs/v13/m4-03/tong-guan.png)与[再次通关](docs/v13/m4-03/replay.png)，可重新挑战或返回主页。重开游戏后从主页进入选关，默认选中已解锁的最后一关。

**查看攻击范围**　点选场上英雄，或拖到目标圆台，查看该位置的射程。敌人中心落在白圈内或边界上都能被选中。[花荣](docs/v13/ux-02/range-archer.png)射程 380，为七人中最远，每箭只打一个目标。[同格林冲](docs/v13/ux-02/range-spear-after-swap.png)有效射程 360，取射程与穿透长度的较小值。有目标时显示[直线穿透带](docs/v13/ux-02/range-spear-live.png)，无目标时只显示选敌范围。鲁智深的震击只命中射程内且在主目标周围的敌人。李逵以自身为中心。

![首关单入口、双回弯与路侧格位](docs/v13/guide-start.png)

## 从源码构建

本机版本为 macOS、Node.js 22.22.1、npm 10.9.4、Cocos Creator 3.8.8、微信开发者工具 2.02.2611301 RC。打开 Cocos 源工程时选择包含此 README 的根目录，启动场景为 `assets/Boot.scene`，依次进入 MainMenu、Battle。原 Liangshan.scene 保留作兼容入口，不参与新构建。命令行构建前关闭同一路径的 Creator 编辑窗口。脚本默认使用 macOS 的 3.8.8 路径，其他安装位置将环境变量 `COCOS_CREATOR` 设为编辑器可执行文件路径。

```sh
npm ci
npm --prefix server ci
npm test
npm run build:preview
npm run build:wx
npm run typecheck
```

首次导入或构建会生成 `temp/tsconfig.cocos.json` 和引擎声明，完整类型检查依赖它们。纯逻辑测试可独立运行。构建脚本 `tools/build.cjs` 写入启动场景、竖屏方向和 AppID，构建后校验场景引用、平台、项目类型、配置、入口脚本和 28 项资源。只复检已有产物可运行 `npm run build:wx -- --check` 或 `npm run build:preview -- --check`。微信构建前通过环境变量 WECHAT_APPID 或 local/wechat.json 的 appid 字段提供项目方的小游戏 AppID。源码归档不带本机配置。不要公开原需求、构建包和本地配置。不要在输出目录手改游戏逻辑。

也可在 Creator 的「项目 → 构建发布」中选微信小游戏，指定同一 AppID，勾选 Boot、MainMenu、Battle 并将 Boot 设为首场景，选择竖屏，将 M5 输出目录名设为 wechatgame-m5。微信开发者工具位于 `/Applications/wechatwebdevtools.app`。导入时选择对应版本的本机构建目录或微信包的解压目录。

### M3-04 本地归档

以下操作仅用于归档中的 v0.2.3 源码。在 M3 源码内完成双构建和回归后运行 `npm run package:m3`。脚本复检两端产物，在 `build/M3-0.2.3/` 生成源码、脱敏微信工程、导入说明与 SHA256SUMS。微信 ZIP 中的 AppID 留空，原工作区配置保持不变。请按[导入说明](docs/v13/m3-04/IMPORT.md)核对文件并隔离不同版本的测试档。

### M2-07 本地归档

以下操作仅用于归档中的 v0.1.4 源码。M3 已隔离输出目录，禁止混包。在 M2 源码内重建两份产物并完成触摸回归，再用 Python 3 和 Node.js 执行 `npm run package:m2`。脚本复检已有构建，在 `build/M2-0.1.4/` 生成源码、微信工程、导入说明和 SHA256SUMS。若另有 2026-12-23 的原始 `build/梁山守寨-源码-0.1.3.zip` 和 `build/梁山守寨-微信小游戏-0.1.3.zip`，运行 `npm run package:m2 -- --rollback` 可生成本次使用的 `build/M2-0.1.4-with-rollback/`，同时包含两份脱敏回退包。

进入交付目录运行 `shasum -a 256 -c SHA256SUMS`。将两个候选 ZIP 解压到独立空目录。微信副本的 `project.config.json` 已清空 `appid`，需在本机填回小游戏 AppID。若要对归档做结构复检，将微信副本放在解压源码的 `build/wechatgame/`，配置相同 AppID，安装依赖后执行 `npm run build:wx -- --check`。实际导入、编译及主包读数另在微信开发者工具验证。

### 本地回归

```sh
npm run build:preview
npm run check:preview
npm run check:preview -- --retry
npm run check:preview -- --range
npm run check:preview -- --m0 --full
npm run check:preview -- --ridge --retry --range
npm run check:preview -- --ridge --full
npm run check:preview -- --manor --full
npm run check:preview -- --campaign
npm run check:preview -- --fourth
npm run check:preview -- --fifth
npm run check:preview -- --sixth
npm run check:preview -- --levels
npm run check:preview -- --endless
npm run check:preview -- --reinforce
npm run check:preview -- --siege
npm run --silent compare:siege
npm run --silent compare:siege -- --boss
npm run check:preview -- --advisers
npm run --silent compare:advisers
npm run --silent compare:advisers -- --boss
npm run check:preview -- --lineup
npm run check:preview -- --burst
npm run --silent compare:burst
npm run --silent compare:burst -- --timing
npm run check:preview -- --rally
npm run --silent compare:rally
npm run --silent compare:rally -- --recover
npm run check:preview -- --haste
npm run --silent compare:haste
npm run check:preview -- --bonds
npm run --silent compare:bonds
npm run --silent compare:lineups
npm run --silent compare:balance -- --choices
npm run check:preview -- --growth
npm run check:preview -- --legacy
npm run --silent compare:growth
npm run check:preview -- --quests
npm run check:preview -- --training
npm run check:preview -- --guide
npm run --silent measure:guide
npm run --silent compare:balance
```

预览回归按关卡的 `mapId`、启用格和 `slotId` 定位。首关固定种子 17，召唤 5 人后将第四位林冲拖到第一位林冲的名牌边角，用试玩记录确认第 8 次操作完成合成。[松手前](docs/v13/m2-merge-edge.png) · [合成后](docs/v13/m2-merge-result.png)。短流程会放弃临时对局以读取记录。`--retry` 在临时浏览器中拦截所测关卡的背景请求并返回 503，检查报错字段后恢复请求、点击重新读取，继续验证布阵与合成。`--range` 另生成射程、拖动换位、不同屏幕比例和模拟微信安全区截图。

单关测试 `--ridge` 和 `--manor` 使用独立的浏览器上下文，预置已通过前置关卡的测试存档。配合 `--full` 使用时，`--ridge` 检查黄泥冈 7 波及第三关解锁，`--manor` 检查环路布局、10 波通关、重新挑战和返回首关布阵。两者均检查两次强化、14 次召唤和首次合成。

**[弓箭手回归](docs/v13/m4-13/README.md)**　`npm run check:preview -- --archer` 验证两份 v5 旧档、三种小屏、暂停恢复和抵门重试。`node tools/compare-archer.cjs` 比较配置 25、26 的六关结果。

**[攻城兵回归](docs/v13/m4-12/README.md)**　`--siege` 使用两份 v5 旧档，复测第六关三种屏幕预告、攻城兵击杀、抵门和重试。截图与战报写入 `logs/m4-12-*`。`npm run --silent compare:siege` 按相同种子比较配置 24、25，追加 `-- --boss` 复盘只召唤五人时胜负变化的六局。

**[军师回归](docs/v13/m4-11/README.md)**　`--advisers` 验证两份旧档、三种视口、切关、攻速与护盾叠加、首领到门和重试，输出至 `logs/m4-11-*`。`npm run --silent compare:advisers` 沿用配置 24，在六关对照四位军师不补员、两次补员、延后补员的铜钱、漏怪、耐久、通关与首领拦截。追加 `-- --boss` 查看宋江和公孙胜胜负相反的两例首领逐击和分散布阵复测。下列 M4-05～09 专项模拟沿用原两位军师。

**[合成爆发回归](docs/v13/m4-09/README.md)**　`--burst` 验证两份旧档、三种屏幕、拖动预览、中断恢复、命中和奖励，输出至 `logs/m4-09-*`。`npm run --silent compare:burst` 对照六项池、七项池关闭爆发和正式七项池。追加 `-- --timing` 对照波间合成和首领进圈时合成。

**[免费召唤回归](docs/v13/m4-08/README.md)**　`--rally` 用两份旧档验证三张卡位、满储备、遣返、后台恢复与铜钱收支，输出至 `logs/m4-08-*`。`npm run --silent compare:rally` 对照五项池、六项池关闭免费、正式六项池，分别测试只召唤五人、两次补员和第 4 波后集中补员。追加 `-- --recover` 复测存档报告中两次补员由胜转败的五局。

**[远程攻速回归](docs/v13/m4-07/README.md)**　`--haste` 在三种视口用 M4-06 旧档验证两次强化、连点、后续召唤与实际出手，输出至 `logs/m4-07-*`。`npm run --silent compare:haste` 按同种子对照四项池、五项池关闭加速、五项池开启加速，记录选项变化、胜负和首领逐击。

**[四组羁绊回归](docs/v13/m4-17/README.md)**　`--bonds` 读取 M4-04 两份换人档和两份恢复默认档，验证战前提示、合成换位、撤回与重新上阵，输出至 `logs/m4-17-*`。运行 `node tools/compare-wu-hua.cjs` 对照配置 32 和 33。`npm run --silent compare:bonds` 沿用配置 19 的四项强化池，对照范围加成开关与首领拦截。追加 `-- --boss` 查看第四关逐击记录，追加 `-- --ranged` 单独对照 M4-05 远程加成。

**[史进与阵容回归](docs/v13/m4-04/README.md)**　`--lineup` 读取两份 M4-03 六关终档的副本，检查解锁、培养、换人、重启、战斗、重试和恢复默认。第六关分别选宋江和吴用，核对史进首击后的冷却及战报。截图和结果写入 `logs/m4-11-lineup-*`。`npm run --silent compare:lineups` 对六种阵容分别穷举开局，并按相同种子比较六关仅召唤五人与两次补员的表现。

**[局外成长联调](docs/v13/m3-04/README.md)**　`--growth` 从空档开始，`--legacy` 使用 M3-02 的 v4 历史档。两者各完成前三关并重玩第三关，穿插消费和领奖，模拟主备写入失败，重启后按常速验证林冲首击。战报、账目和截图输出至 `logs/m3-04-*`。运行 `npm run --silent compare:growth` 对照六组成长配置，汇总同种子胜负变化和由胜转败时首领受到的每次伤害。原两位军师的六关记录共 [57,600 局](docs/v13/m4-03/balance.json)。

**[连续六关与任务领奖回归](docs/v13/m4-03/README.md)**　单独运行 `npm run check:preview -- --campaign`。用同一临时 Chrome 环境从空档失守、重试、连过六关并重玩末关，重载后检查选关、设置和中断局。升级两座建筑，培养两名好汉，逐笔领取八项奖励，重启后再测试备份、v2 / v1 旧档和损坏存档。种子 1，战斗和波间每帧推进 0.2 秒，仅用于功能验证。截图、战报和账目写入 `logs/m4-03-*.png`、`logs/m4-03-trials.json` 和 `logs/m4-03-claims.json`。

**[第六关与选关回归](docs/v13/m4-03/README.md)**　`--sixth` 分别用 M4-02 的主档和备份进入第六关，复测培养、成就、首胜、重玩与重启，输出 `logs/m4-03-fresh.json` 和 `logs/m4-03-legacy.json`。`--levels` 用正式六关配置验证锁定、窄屏、短屏、安全区、军师与开战。`npm run --silent compare:balance -- --choices` 对照第 4～6 关在两次强化后分别最多追加召唤 5、3 人的表现。

**[第五关旧档回归](docs/v13/m4-02/README.md)**　`--fifth` 分别用 M4-01 主档和备份进入第五关，验证第五关首胜后解锁第六关及重玩收益。

**[第四关旧档回归](docs/v13/m4-01/README.md#两份-m3-终档)**　单独运行 `npm run check:preview -- --fourth`。读取 M3-04 两份 v5 终档的副本，分别从主档和备份进入第四关，核对首胜、重试、重玩、成长、八项领取状态与重启。结果写入 `logs/m4-01-fresh.json` 和 `logs/m4-01-legacy.json`。

**[任务与成就专项回归](docs/v13/m3-03/README.md)**　运行 `npm run check:preview -- --quests`，检查 v4 迁移、空档、领取与重启、主档损坏、窄屏与模拟安全区、主动退出和银两上限。输出 `logs/m3-03-migration.json` 和对应截图。

**[召唤与全流程回归](docs/jyt/04/README.md)**　运行 `npm run check:preview -- --summon`，从零银两新档首胜、招募两人、换阵重玩至重启后再次召唤。战报和存档写入 `logs/summon.json`，截图写入 `logs/summon-*.png`。

**[五人自由编队](docs/jyt/02/README.md)与[闯关流程回归](docs/jyt/03/README.md)**　运行 `npm run check:preview -- --formation`。两种尺寸验证新档直达开战、军师切换、旧档位置、双将同队、换阵后直接进关、失守重试、跨章、羁绊及恢复默认，截图写入 `logs/formation-*.png`。

**[聚义堂回归](docs/jyt/01/README.md)**　运行 `npm run check:preview -- --juyitang`。在临时 Chrome 存档中确认两次招募、取消、连点、重启和备份恢复，核对培养、银两、换人和章节。截图写入 `logs/jyt-*.png`。

**[好汉培养回归](docs/v13/m3-02/README.md)**　单独运行 `npm run check:preview -- --training`。在临时 Chrome 环境以 v3 两座建筑各一级、余额 310 两的测试档核对解锁、升级、取消、连点、重启和跨关。首关同一种子和格位下对比一级林冲的首击伤害，输出 `logs/m3-02-damage.json` 和 `logs/m3-02-*.png`。

**[首局合成回归](docs/v13/m2-acceptance.md#ux-01)**　单独运行 `npm run check:preview -- --guide`，用常速 Chrome 检查种子 4 的战中成对与种子 1 的备战成对、重进和跳过，输出 `logs/ux-01-*.png` 与 `logs/ux-01-trials.json`。运行 `npm run --silent measure:guide` 可复现按提示合成的五抽穷举模拟。

**[射程与跨图布阵对照](docs/v13/m2-acceptance.md#ux-02)**　运行 `npm run --silent compare:ranges` 比较七组射程的逐格覆盖、固定波次命中和历史四项强化池的黄泥冈七波结果。运行 `npm run --silent compare:maps` 输出[配置 22 四局明细](docs/v13/m4-09/maps.json)，可与[配置 9 历史结果](docs/v13/ux-02/maps.json)对照。固定第二关第 7 波，武松在黄泥冈后移能拦下首领，在盘山古道留在前段能提前约 6.07 秒击杀首领。追加 `-- --m2-05` 可复现[配置 8 基线](docs/v13/m2-05.md)。对照只使用内存副本。

**[UX-03 难度和合成节奏](docs/v13/ux-03/README.md)**　运行 `npm run --silent compare:balance` 输出[分组统计](docs/v13/ux-03/summary.json)，追加 `-- --csv` 输出[逐局明细](docs/v13/ux-03/runs.csv)。当前四位军师与四种布阵共用 100 个种子。历史记录使用两位军师。配置 9 即时补员的首关 800 局均在 180～300 秒内完成，全部达到三级。优先合成时四级出现率为 59.75%，先铺满时为 6.50%。仅靠开局五人，三关胜率逐关下降。正式配置未调整。当时真人样本 0 人，后续可按[观察表](docs/v13/ux-03/playtest.csv)单独采样。WX-01 微信开发者工具复测结果待回填。

本地测试构建供桌面 Chrome 验证触摸和布局。测试脚本仅监听本机回环地址，使用临时浏览器上下文，退出后关闭服务。短测试生成截图，完整测试约需 4 分钟，模拟触摸完成首关，断言胜利、重载后的通关进度、引导状态及试玩记录。测试用时间戳固定随机种子，正式游戏每局按实际时间生成。自动点击依赖固定布局与时序，调整节奏、设备尺寸或 UI 后需同步调整脚本。截图位于 `logs/`。参见[验收记录](docs/v13/m1-report.md)。打开 Creator 后可另用 `node tools/check-editor.cjs` 检查编辑器预览，需先创建 logs 目录。

### 本地试玩记录

结算或主动放弃后，在开发者工具的本地存储中查看 `ls.trials.1`，最多保留 10 局。记录和通关存档分开，不上传。中途被系统回收的对局不写入。结算后点「重新挑战」会更新上一条记录的 `retryReason`，区分首领到门、寨门耐久耗尽和通关重玩。

- `preparation` 为备战秒数，扣除手动暂停。`elapsed` 为有效战斗秒数，含波间倒计时。`total` 为前台累计秒数，包含备战、暂停和强化选择，不含后台及恢复时跳过的帧。
- `pairAt` 和 `mergeAt` 记录首次可合成、首次合成的前台秒数及操作序号。成功召唤、移动、交换、合成、遣返各计一次，未触发时为 `null`。原 `pair` 和 `merge` 仍按战斗时钟计时。
- `guideRun` 的 `first` 表示新档首次进入首关，`retry` 表示带着未完成的合成引导重进，其余为 `null`。`mergeHintAt` 记录本局首次显示专项提示，`guideSkipAt` 记录点击跳过，两者不增加操作序号。
- `adviserId` 记录本局军师 ID，吴用、公孙胜、朱武、宋江分别为 `wu-yong`、`gong-sun-sheng`、`zhu-wu`、`song-jiang`。旧战报保留汤隆的 `tang-long`。`gate` 只记寨门耐久，护盾抵消的漏怪也计入 `leaks`。
- 配置 22 起，`bursts`、`burstHits`、`burstKills` 分别记录合成爆发次数、命中人次、击杀人数。爆发击杀已计入 `kills`。
- 配置 21 起，`recruits` 中有 `freeRecruits` 次免费召唤。选过英雄集结但未使用时，`buffIds` 包含 `rally`，`freeRecruits` 仍为 0。
- 配置 29 起，鲁智深在召唤池且已升专精时，战报记录 `shockLevel`。
- 配置 17 起，`recruitPool` 按抽取顺序记录本局五个好汉 ID。`training` 只列本局召唤池中已培养的好汉，换下的好汉仍保留永久培养。
- 配置 12 起，`questGains` 按 `questId` 记录本局结算推动的进度，达到目标后停止累计。手动领取的银两不计入战斗通关奖励。
- 配置 11 起，`training` 按 `heroId` 记录开战时的永久培养等级，只列培养达到 1 级的阵中英雄。战报里的 `highest` 仍表示本局最高合成等级。
- 配置 10 起，胜局的 `reward` 记录首胜标记 `first`、基础银两 `base`、聚宝阁加成 `bonus` 和实际到账 `amount`。失败或放弃时为 `null`。
- 另有配置版本、关卡、地图 ID、随机种子、军师、强化下标、击杀、每波漏怪、召唤、最高等级、结余铜钱和寨门耐久。

**统计首局合成率**　将各测试档的 `ls.trials.1` 分别导出为 JSON 数组，每档只取一份，避免重复。运行 `npm run --silent measure:guide -- docs/v13/ux-01/trials.json` 可检查脚本样例，换成一个或多个导出路径即可统计自己的样本。分母为有记录的 `first` 局，含跳过、失守和主动放弃。分子为其中 `mergeAt` 非空的局。无样本返回 `null`。旧记录、重试、系统中断或已被最近十局挤出的首局不计入。请分开统计脚本与真人试玩。

## 工程说明

| 文件 | 职责 |
|---|---|
| `assets/scripts/Battle.ts` | 纯逻辑、固定步长、召唤与合成、目标选择、增益、波次和结算 |
| `assets/scripts/BattleMap.ts` | 地图解析、路宽和格位占地校验、弧长表、位置采样 |
| `assets/scripts/Targeting.ts` | 选敌、射程、攻击方向、群攻和穿透命中 |
| `assets/scripts/BondSystem.ts` | 根据上阵成员计算羁绊，排除储备和重复叠层 |
| `assets/scripts/Quests.ts`、`tests/quests.test.cjs` | 任务与成就规则、进度累计、旧档成就恢复、领奖和上限检查 |
| `assets/scripts/Training.ts`、`tests/training.test.cjs` | 永久招募、扣费校验、培养信息与战前属性计算 |
| `tests/bonds.test.cjs`、`tools/check-bonds.cjs`、`tools/compare-wu-hua.cjs` | 六组羁绊判定、攻速和伤害，以及原四组旧档触摸与六关对照 |
| `tests/lineup.test.cjs`、`tools/check-formation.cjs`、`tools/check-lineup.cjs`、`tools/compare-lineups.cjs` | 换人、羁绊、战前触摸、阵容对照 |
| `assets/scripts/Growth.ts`、`tests/growth.test.cjs` | 银两试算、建筑成本与效果、成长配置和存档边界测试 |
| `assets/scripts/Trial.ts` | 试玩计时、首次合成操作顺序、结算和重试记录 |
| `assets/scripts/Entry.ts` | 生命周期、导航、适配、音效、读写进度与加载重试 |
| `assets/scripts/MenuView.ts`、`BattleView.ts`、`SceneUI.ts` | 菜单、战场 HUD、弹窗和共用控件 |
| `assets/scripts/SceneInput.ts` | 触摸监听、命中检测、点选、拖动与取消 |
| `assets/scripts/BattleFlow.ts` | 战局创建、帧推进、合成、引导和结算 |
| `assets/scripts/SceneAssets.ts` | 按菜单或当前战场取配置、预制体、图片与音效，复用 Cocos 缓存 |
| `assets/scripts/Paint.ts`、`assets/resources/Actor.prefab` | 复用界面节点、图形、精灵和角色预制体 |
| `assets/scripts/Platform.ts`、`Progress.ts` | 微信窗口和安全区、Cocos 生命周期、本地存储适配、备份和恢复 |
| `assets/resources/levels.json` | 基础数值、角色、射程、攻击形状、军师、羁绊、强化、波次、关卡奖励、建筑、培养和任务定义 |
| `assets/resources/maps/*.json` | 地图尺寸、道路节点、入口、寨门、资源和圆台 |
| `tests/battle.test.cjs`、`tests/map.test.cjs`、`tests/entry.test.cjs`、`tests/ridge.test.cjs` | Node 内置测试框架，覆盖战斗、触摸、前后台、引导、记录和异常情况 |
| `tools/art.cjs`、`tools/sounds.py` | 原创程序绘制和音效合成源文件。已包含成品，不要求重新生成 |

**按关加载**　菜单读取公共配置 `levels.json`、菜单图像、好汉头像、菜单音乐、环境声和点击音效。进入战场后只解析所选地图，加载本关背景、寨门、圆台、召唤池好汉、波次中出现的敌人和战斗音效。共享资源优先读取 Cocos 缓存。换图时清除上局回调和画面引用，旧请求无法覆盖新战场。微信分包方式见上方 WX-03 说明。

**配置约定**　关卡按 `mapId` 引用 `assets/resources/maps/<mapId>.json`，文件名须与图内 ID 对应。测试和构建前校验全关卡，运行时检查公共配置及选中关卡。可选的 `slotOverrides` 按格位 ID 覆盖启用状态，例如 `{"post-1": false}`。每关只使用本局启用的圆台。关卡仍按主线顺序解锁。波次兼容原有五列 `[步兵数, 重甲数, 骑兵数, 精英数, 首领数]`，在 `waveColumns` 末尾追加 `siege`、`archer` 和 `blade` 后可选填第六列攻城兵数、第七列弓箭手数和第八列快刀兵数，省略的末尾列按 0 处理，各类型按人数均匀穿插，按入口数分批同时生成。地图可在 `path.additionalRoutes` 中增加入口，每项给出 `entranceNodeId` 和完整的 `nodes`，终点与主路寨门 ID、坐标一致。每波轮换起始入口，末批人数不足时按顺序分配。各关 span 是单波首尾出怪间隔，单位秒。`heroes` 提供七份模板，`reservePool` 规定史进和秦明的展示顺序，`recruitPool` 规定默认五将及顺序，`unlock: "training"` 标记需永久招募的候选人。换入时沿用被替换者的抽取位置。按 waveColumns、buffPool 解析敌人与强化模板。campaign 和 adviserPool 分别规定线性关卡和军师顺序。追加主线关卡时保留历史 ID 和顺序。召唤池顺序决定同一种子下的召唤结果。首领仍在第五列，只能在末波出现一名。每帧最多补算 0.25 秒，战斗每秒模拟 30 步。黄泥冈有独立地表，复用寨门、圆台、角色和音效，不使用远程资源、分包或额外下载。

**资源维护**　秦明使用 `npm run art -- --qin-ming` 单独重绘。鲁智深使用 `npm run art -- --lu` 单独重绘。[攻城兵](assets/resources/unit11.png)用 `npm run art -- --siege` 单独重绘。史进的[头像与战斗图](assets/resources/unit10.png)由 [角色绘制脚本](tools/art.cjs) 生成，单独重绘可运行 `npm run art -- --shi-jin`。第 2～6 关使用 `node tools/field-slices.cjs 2.png 3.png 4.png 5.png 6.png` 从五张 672×1464 原稿提取，旧版 tools/ridge.cjs 不再用于正式资源。如需重绘全部资源，运行 `npm run art`。标题使用本机宋体，跨平台字体渲染可能不同。已安装 ffmpeg 时可用 `python3 tools/sounds.py` 重建短音效。更换角色图建议保持路径、透明背景和对应 .meta。战斗动作与命中反馈由 BattleFlow、BattleView 和 Paint 驱动。

**范围**　实现范围与未测项见验收记录。当前使用本地存档。首发新增的五项在线功能须通过 [WX-04 双端联合验收](RELEASE-TODO.md#wx)。支付、局内断线续战、周期活动和完整 108 将仍未接入。未上传、提审或发布。
