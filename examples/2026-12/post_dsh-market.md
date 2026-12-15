# DSH｜dsh-market｜DSH 插件市场

> 社区整理，非官方评价。以下信息来自公开仓库与核验记录，核验日期见文末。

**项目地址：** https://github.com/dsh-market/dsh-market

**它解决什么：** DSH 插件市场。【待补：一个具体场景，例如"用它在一屏里对比 5 个插件的安装方式，再决定装哪个"】

**核验结果：** README 给出安装命令，package.json 声明 dsh.bundle，属于标准 Cordis 插件包。License 为 MIT。

**怎么装：**
```shell
# 从 GitHub 安装（本包为纯 ESM，无构建步骤；生产环境建议把 #main 换成具体 commit）
dsh plugin --profile web add github:dsh-market/dsh-market
# 已发布到 npm 时也可以：
dsh plugin --profile web add dshmarket
```

**值得注意：** 【待补：一个可验证的数字或前后对比，没有就写"尚未实测"】

- 仓库：https://github.com/dsh-market/dsh-market
- 集成方式：bundle+install（Cordis 插件包，可用 dsh plugin add 安装）
- License：MIT
- 最近更新：0 天前
- 核验评分：100 / 100（安装 15 + bundle 10 + 版本区间 10 + 文档 15 + License 10 + 维护 20 + 星标 20）
- 核验日期：2026-12-15

—— 社区运营整理

---

## 发布前检查项（radar_post 自动生成）

- 标题长度合规
- 标题用了 DSH｜项目｜一句话 格式
- 正文首行有"社区整理、非官方评价"声明
- 正文含安装命令
- 安装命令走 github: 源，不假设 npm 发布
- 核验字段与核验日期已附
