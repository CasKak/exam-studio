# ExamStudio 智能题库与自动判卷复习工作台

ExamStudio 是一款**离线可用、支持多课程隔离管理**的智能题库精读、组卷练习、自动判卷与错题巩固桌面软件（同时支持本地 Web 模式运行）。

## 核心特性

- **多课程与多题库包管理**：按课程隔离管理多个题库包、复习进度与错题本，内置《软件工程》预置题库（按教材 16 章目录编排，共 267 题 + 10 张高清参考图）。
- **讲义式题库精读**：支持按章节、题型、难度、标签、含图筛选与全文/选项搜索，支持隐藏/展开参考答案与大图灯箱查看。
- **智能组卷与仿真测验**：内置标准期末综合卷、课堂速测卷与通用模拟卷蓝图，支持自定义章节、题型、难度权重及即时判分/交卷统一判分模式。
- **离线全自动判卷**：
  - 客观题（单选、多选、判断、填空）支持规范化匹配与同义词容错。
  - 主观题（名词解释、简答、综合应用）内置核心得分点离线自动诊断，并可选配置兼容 OpenAI 接口的大模型二次复核。
- **错题本与自动巩固**：答错或主观题未达标自动收录，支持错题笔记、一键生成巩固卷与连续答对自动移出。
- **AI 辅助批量导题**：内置标准化 AI 整理提示词模板，支持 Markdown / JSON / Excel (`.xlsx`) 预览校对、去重检测与一键入库。
- **本地数据安全、双源检查更新与灵活卸载**：采用 Node.js 原生 `node:sqlite` 本地持久化存储，支持全量备份与安全恢复（自动脱敏密钥）；内置 **Gitee + GitHub 双源独立版本检测**（自动比对最高版本，支持分别展示双源真实版本与下载入口）；Windows 安装包支持覆盖升级保留数据，卸载向导支持自主选择保留或彻底清除本地用户数据目录。

## 下载安装（Windows 桌面版）

- **GitHub（完整单文件安装包，推荐直下）**：前往 [GitHub Releases](https://github.com/CasKak/exam-studio/releases/tag/v1.0.3) 直接下载 `ExamStudio-Setup-1.0.3.exe`，双击安装即可离线使用。
- **Gitee（国内高速，3 分卷 + 一键合并脚本）**：前往 [Gitee 发行版](https://gitee.com/CasKak/exam-studio/releases/tag/v1.0.3) 下载全部 4 个文件到同一目录，双击 `merge-ExamStudio-Setup-1.0.3.bat` 自动合并并校验 SHA256，生成 `ExamStudio-Setup-1.0.3.exe` 后双击安装即可离线使用。

> 旧版用户直接运行新版安装包即可覆盖升级，原有题库、错题本与做题记录自动保留。

## 从源码运行与构建

### 环境要求

- Node.js 24+（需支持内置 `node:sqlite`）
- npm 10+

### 开发模式

```bash
npm install
npm run dev
```

### 生产构建与本地 Web 启动

```bash
npm run build
npm start
```

在 Windows 上也可直接双击 `启动题库网站.bat` 自动检查环境并启动本地服务。

### 运行自动化测试

```bash
npm test
```

### 打包 Windows 桌面安装包（`.exe`）

```bash
npm run pack:win
```

生成的 NSIS 安装包位于 `release/ExamStudio-Setup-1.0.3.exe`。更多打包架构说明请参见 [docs/PACKAGING.md](./docs/PACKAGING.md)。
