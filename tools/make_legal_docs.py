"""生成软著材料：用户手册、源程序文档、申请信息与材料清单。

运行：python tools/make_legal_docs.py
输出：docs/软著/*.docx、*.md
"""
from __future__ import annotations

import os
import re
from datetime import date

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "软著")
SHOTS = os.path.join(ROOT, "docs", "shots")
os.makedirs(OUT, exist_ok=True)

SOFTWARE = "净界 CleanBoard 值日签到与存证平台"
SHORT = "净界 CleanBoard"
VERSION = "V1.0"
AUTHOR = "罗天祥"
TODAY = date(2026, 12, 2).strftime("%Y 年 %m 月 %d 日")
ACCENT = RGBColor(0x0F, 0x8F, 0x7A)
INK = RGBColor(0x1A, 0x24, 0x38)
GREY = RGBColor(0x66, 0x72, 0x86)
FONT = "微软雅黑"
MONO = "Consolas"
_number = [0]


def set_run_font(run, name=FONT, size=None, bold=None, color=None, mono=False):
    run.font.name = MONO if mono else name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


def base_document(landscape=False) -> Document:
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(29.7) if landscape else Cm(21)
    section.page_height = Cm(21) if landscape else Cm(29.7)
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.0)

    normal = doc.styles["Normal"]
    normal.font.name = FONT
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_after = Pt(4)

    for index, size in ((1, 17), (2, 13)):
        style = doc.styles[f"Heading {index}"]
        style.font.name = FONT
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = INK
        style.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        style.paragraph_format.space_before = Pt(14 if index == 1 else 10)
        style.paragraph_format.space_after = Pt(6)
    return doc


def add_page_number(paragraph):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = "PAGE"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instr)
    run._r.append(end)
    set_run_font(run, size=9, color=GREY)


def footer_text(doc, text):
    section = doc.sections[0]
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(text + "    第 ")
    set_run_font(run, size=9, color=GREY)
    add_page_number(p)
    run2 = p.add_run(" 页")
    set_run_font(run2, size=9, color=GREY)


def h1(doc, text):
    _number[0] = 0
    doc.add_heading(text, level=1)


def h2(doc, text):
    _number[0] = 0
    doc.add_heading(text, level=2)


def para(doc, text, size=10.5, color=INK, bold=False, align=None, space_after=4, indent=True):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    p.paragraph_format.space_after = Pt(space_after)
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    run = p.add_run(text)
    set_run_font(run, size=size, color=color, bold=bold)
    return p


def bullet(doc, text, size=10.5):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(text)
    set_run_font(run, size=size)
    return p


def numbered(doc, text, size=10.5):
    _number[0] += 1
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.9)
    p.paragraph_format.first_line_indent = Cm(-0.9)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(f"{_number[0]}.  {text}")
    set_run_font(run, size=size)
    return p


def note(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.5)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run(text)
    set_run_font(run, size=9, color=GREY)
    pPr = p._p.get_or_add_pPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), "F2F7F6")
    pPr.append(shading)


def picture(doc, name, caption, width_cm=15.2):
    path = os.path.join(SHOTS, name)
    if not os.path.exists(path):
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Cm(width_cm))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = cap.add_run(caption)
    set_run_font(run, size=9, color=GREY)


def cover(doc, kind):
    for _ in range(3):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(SHORT)
    set_run_font(run, size=34, bold=True, color=INK)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(kind)
    set_run_font(run, size=20, color=ACCENT, bold=True)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"（{SOFTWARE}）")
    set_run_font(run, size=11, color=GREY)

    for _ in range(5):
        doc.add_paragraph()

    for label, value in (("软件版本", VERSION), ("著作权人", AUTHOR), ("开发完成日期", TODAY)):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(f"{label}：{value}")
        set_run_font(run, size=12, color=INK)

    doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("版权所有 © 2026 罗天祥 · 保留所有权利")
    set_run_font(run, size=9, color=GREY)
    doc.add_page_break()


# ============================== 用户手册 ==============================
def build_manual():
    doc = base_document()
    cover(doc, "用户操作手册")
    footer_text(doc, f"{SHORT} {VERSION} 用户操作手册")

    h1(doc, "1 软件概述")
    para(doc, "净界 CleanBoard 是一套面向高校宿舍、教室、实验室与公共区域的值日签到与责任存证平台。"
              "它把纸质《值日签到表》迁移到手机与电脑：值日人员填写值日信息、手写签名、上传打扫照片，"
              "系统自动附加服务端时间戳；房间主理人逐条复核，学院可导入名单核对姓名与学号。")
    para(doc, "软件由三层组成：浏览器端（PWA）、Node.js 服务端、本地数据与媒体文件。"
              "同一套代码可在 Android、iOS、Windows、macOS 与鸿蒙浏览器中运行，也可安装到桌面。")

    h2(doc, "1.1 角色说明")
    bullet(doc, "主理人：创建房间、生成与重置邀请码、查看全部记录、复核、导入名单、移除成员。")
    bullet(doc, "值日官：通过邀请码加入房间、提交值日记录、查看复核结果。")
    bullet(doc, "角色称谓可在“房间设置”中修改，例如改为“寝室长 / 值日生”“班长 / 组员”。")

    h2(doc, "1.2 功能清单")
    for item in [
        "手机号 + 图形验证码 + 短信验证码登录，支持绑定微信 / QQ；",
        "创建寝室 / 教室 / 实验室 / 办公室 / 公共区域房间，生成 6 位邀请码；",
        "邀请码有效期可设为 1 天、7 天、30 天或永久；",
        "值日日期时间、房间号、负责人（寝室长）、值日人员、检查人员；",
        "所有姓名处支持手指 / 触控笔 / 鼠标手写签名；",
        "上传打扫后照片，最多 9 张，自动压缩；",
        "提交后自动记录服务端时间戳，详情页可查看；",
        "主理人复核：通过或要求整改，整改后可重新提交；",
        "导入 WPS / Excel 名单，按学号核对姓名；",
        "数据看板：本周提交、待复核、连续值日、累计存证、28 天热力图。",
    ]:
        bullet(doc, item)

    h1(doc, "2 运行环境")
    h2(doc, "2.1 服务端")
    bullet(doc, "操作系统：Windows 10/11、macOS 12+、主流 Linux 发行版；")
    bullet(doc, "运行时：Node.js 18.17 及以上（推荐 20 / 22 / 24），无需安装任何第三方依赖；")
    bullet(doc, "内存：256MB 以上；磁盘：200MB 以上（含照片与签名）；")
    bullet(doc, "网络：局域网或公网均可，默认端口 8787。")

    h2(doc, "2.2 客户端")
    bullet(doc, "Chrome / Edge / Safari / 鸿蒙浏览器近两年版本；")
    bullet(doc, "手机与电脑连接同一 Wi-Fi 时，可直接通过局域网地址访问；")
    bullet(doc, "支持“添加到主屏幕”，获得接近原生应用的体验。")

    h1(doc, "3 启动与访问")
    numbered(doc, "Windows 下双击项目根目录的“启动.cmd”；macOS / Linux 执行 sh start.sh。")
    numbered(doc, "也可以在命令行执行：node server/index.js。")
    numbered(doc, "终端会打印本机地址与局域网地址，例如 http://192.168.1.6:8787。")
    numbered(doc, "电脑浏览器打开本机地址；手机连接同一 Wi-Fi 后打开局域网地址。")
    note(doc, "首次运行会在 data/ 目录自动创建数据库与媒体目录；该目录包含用户与照片，请妥善备份。")

    h1(doc, "4 登录与资料")
    para(doc, "打开首页后进入登录页。输入 11 位手机号，填写右侧图形验证码，点击“获取验证码”。"
              "演示环境会在页面直接显示 6 位短信验证码；生产环境由短信服务商下发。")
    picture(doc, "01-login.png", "图 4-1 登录页：手机号 + 图形验证码 + 短信验证码")
    para(doc, "首次登录会自动创建账号，并进入资料完善页。姓名、学号与学院会展示给同房间成员，用于责任追溯。"
              "手机号仅用于登录与联系，不会公开展示完整号码。")
    note(doc, "图形验证码由服务端生成并校验，一次一用，3 分钟过期；连续输错需刷新。")

    h1(doc, "5 创建与加入房间")
    h2(doc, "5.1 创建房间")
    numbered(doc, "在首页点击“创建房间”。")
    numbered(doc, "选择场所类型：寝室、教室、实验室、办公室或公共区域，字段称谓会自动适配。")
    numbered(doc, "填写学院名称、房间号（如 301、教三 204）与房间名称。")
    numbered(doc, "按需修改角色称谓，点击“创建房间”。")
    numbered(doc, "创建成功后自动成为主理人，并获得 6 位邀请码。")
    picture(doc, "02-home.png", "图 5-1 首页：房间列表与创建入口")

    h2(doc, "5.2 加入房间")
    para(doc, "值日官在首页点击“输入邀请码”，输入主理人提供的 6 位邀请码即可加入。"
              "邀请码不区分大小写，已自动过滤 I、O、0、1 等易混淆字符。")
    note(doc, "邀请码可设置有效期。到期后无法再加入，但已加入的成员与历史记录不受影响；"
              "主理人可在“房间设置”中重置邀请码或修改有效期。")

    h1(doc, "6 提交值日记录")
    para(doc, "进入房间后点击“记一笔值日”，按五个步骤填写：值日信息、负责人、值日人员、检查人员、现场照片。")
    picture(doc, "04-form.png", "图 6-1 值日记录表单")
    h2(doc, "6.1 值日信息")
    para(doc, "选择值日日期与时间；房间号自动带入，无法手动篡改。系统会在提交时自动附加服务器时间。")
    h2(doc, "6.2 手写签名")
    para(doc, "点击“手写签名”打开签名板，用手指、触控笔或鼠标书写。支持撤销、清空与复用上次签名；"
              "确认后自动裁去空白并生成白底签名图。负责人、每位值日人员、检查人员都需要独立签名。")
    h2(doc, "6.3 现场照片")
    para(doc, "点击“从相册选择”或“现场拍照”，可一次选择多张，最多 9 张。照片会在本机压缩后上传，"
              "单张通常 200–400KB；可逐张删除后重新上传。")
    h2(doc, "6.4 提交与时间戳")
    para(doc, "点击“提交存证”。提交成功后跳转存证详情，页面展示服务端时间戳、全部签名与照片。"
              "记录状态为“待复核”，等待主理人处理。")

    h1(doc, "7 复核与整改")
    para(doc, "主理人打开存证详情，核对学生签名、联系电话与照片，可选择“通过”或“要求整改”。"
              "要求整改时必须填写整改意见，值日官会在详情页看到意见并可重新提交。")
    picture(doc, "05-detail.png", "图 7-1 存证详情：签名、照片、复核结果与时间戳")

    h1(doc, "8 名单核对")
    para(doc, "主理人进入“名单核对”，上传学院下发的 WPS / Excel 名单（.xlsx 或 .csv）。"
              "系统自动识别“姓名”“学号”表头，按学号比对成员资料，输出三类问题：")
    bullet(doc, "姓名不符：学号在名单中，但成员姓名与名单不一致；")
    bullet(doc, "学号不在名单：成员填写的学号未出现在名单中；")
    bullet(doc, "未填学号：成员尚未完善学号。")
    para(doc, "同时会列出值日记录中出现、但不在名单内的签名姓名（检查人员可能是辅导员或宿管，仅作提示）。"
              "点击“下载模板”可获得标准 CSV 模板。")
    picture(doc, "06-roster.png", "图 8-1 名单核对结果")

    h1(doc, "9 数据看板与个人中心")
    para(doc, "房间概览展示本周提交、待复核、连续值日、累计存证、完成率环图、近 28 天热力图与值日之星。"
              "所有统计按东八区自然日计算。")
    para(doc, "个人中心可修改姓名 / 学号 / 学院、绑定或解绑微信与 QQ、切换深色 / 浅色主题、"
              "安装到桌面以及退出登录。")
    picture(doc, "07-mobile.png", "图 9-1 移动端房间概览")

    h1(doc, "10 多端安装")
    bullet(doc, "Android / 鸿蒙：浏览器菜单选择“添加到主屏幕”，或点击页面安装提示；")
    bullet(doc, "iOS / iPadOS：使用 Safari 打开，点击分享 → 添加到主屏幕；")
    bullet(doc, "Windows / macOS：Chrome / Edge 地址栏右侧出现安装图标，点击安装；")
    bullet(doc, "桌面客户端（可选）：使用 Tauri / Electron 加载同一地址即可打包。")

    h1(doc, "11 常见问题")
    h2(doc, "11.1 手机打不开局域网地址？")
    para(doc, "确认手机与电脑连接同一个 Wi-Fi，且电脑防火墙允许 Node.js 访问专用网络；"
              "也可临时关闭防火墙测试。")
    h2(doc, "11.2 验证码收不到？")
    para(doc, "演示环境不会真实发送短信，验证码直接显示在登录页与终端；生产环境需配置短信服务商。")
    h2(doc, "11.3 照片上传失败？")
    para(doc, "单张图片需小于 25MB，格式为 JPG / PNG / WebP；建议一次不超过 9 张。"
              "弱网下可等待压缩完成后再提交。")
    h2(doc, "11.4 数据如何备份？")
    para(doc, "停止服务后复制整个 data/ 目录即可；恢复时覆盖回原位置。数据库为单文件 db.json，"
              "媒体文件位于 data/media/。")

    h1(doc, "12 版权声明")
    para(doc, f"本软件（{SOFTWARE}，{VERSION}）的著作权归 {AUTHOR} 所有，受《中华人民共和国著作权法》保护。"
              "未经书面许可，任何单位或个人不得复制、修改、商用或用于其他竞赛申报。")
    para(doc, "演示照片来自 Unsplash，遵循 Unsplash License；用户上传的照片与签名归上传者所有。")
    para(doc, f"版权所有 © 2026 {AUTHOR}（ltx71）。保留所有权利。", bold=True)

    path = os.path.join(OUT, "用户操作手册.docx")
    doc.save(path)
    return path


# ============================== 源程序 ==============================
def collect_source():
    patterns = [
        ("server", ".js"),
        ("web/js", ".js"),
        ("web/js/views", ".js"),
        ("web/css", ".css"),
        ("web", ".html"),
        ("tests", ".mjs"),
    ]
    files = []
    for folder, ext in patterns:
        base = os.path.join(ROOT, folder)
        if not os.path.isdir(base):
            continue
        for name in sorted(os.listdir(base)):
            if not name.endswith(ext):
                continue
            if folder == "web" and name != "index.html":
                continue
            files.append(os.path.join(base, name))
    if os.path.exists(os.path.join(ROOT, "web", "sw.js")):
        files.append(os.path.join(ROOT, "web", "sw.js"))

    lines = []
    for path in files:
        rel = os.path.relpath(path, ROOT).replace("\\", "/")
        lines.append(f"/* ==================== {rel} ==================== */")
        with open(path, "r", encoding="utf-8") as handle:
            for line in handle.read().splitlines():
                lines.append(line.rstrip())
        lines.append("")
    return lines


def build_source():
    lines = collect_source()
    total = len(lines)
    per_page = 50
    pages = (total + per_page - 1) // per_page if total else 0

    if total > 3000:
        body = lines[:1500] + lines[-1500:]
        shown_pages = 60
    else:
        body = lines
        shown_pages = pages

    doc = base_document()
    section = doc.sections[0]
    section.top_margin = Cm(1.6)
    section.bottom_margin = Cm(1.5)
    section.left_margin = Cm(1.8)
    section.right_margin = Cm(1.6)

    header_p = section.header.paragraphs[0]
    header_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = header_p.add_run(f"{SOFTWARE} {VERSION}  源程序")
    set_run_font(run, size=8, color=GREY)

    footer_text(doc, f"{SHORT} {VERSION} 源程序")

    # 封面
    for _ in range(6):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(SOFTWARE)
    set_run_font(run, size=26, bold=True)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("源 程 序")
    set_run_font(run, size=22, color=ACCENT)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"版本 {VERSION}    著作权人：{AUTHOR}")
    set_run_font(run, size=11, color=GREY)
    doc.add_page_break()

    index = 1
    for i, line in enumerate(body):
        p = doc.add_paragraph()
        pf = p.paragraph_format
        pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
        pf.line_spacing = Pt(11.5)
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        run = p.add_run(line if line else " ")
        set_run_font(run, size=7.5, mono=True, color=RGBColor(0x22, 0x22, 0x22))
        if i % per_page == per_page - 1 and index < shown_pages:
            doc.add_page_break()
            index += 1
        elif i % per_page == per_page - 1:
            if i != len(body) - 1:
                doc.add_page_break()
                index += 1

    path = os.path.join(OUT, "源程序.docx")
    doc.save(path)
    return path, total, shown_pages


def write_info(total_lines, pages):
    content = f"""# 软件著作权申请信息

## 一、软件基本信息

| 项目 | 内容 |
| --- | --- |
| 软件全称 | {SOFTWARE} |
| 软件简称 | 净界 CleanBoard |
| 版本号 | {VERSION} |
| 著作权人 | {AUTHOR}（GitHub: ltx71） |
| 开发完成日期 | 2026 年 12 月 2 日 |
| 首次发表日期 | 未发表 |
| 开发方式 | 独立开发 |
| 权利取得方式 | 原始取得 |
| 权利范围 | 全部权利 |
| 软件分类 | 应用软件 / 教育管理 |
| 源程序量 | 约 {total_lines} 行（提交前 30 页 + 后 30 页，共 60 页） |

## 二、开发与运行环境

| 项目 | 内容 |
| --- | --- |
| 开发硬件环境 | x86-64 个人计算机，16GB 内存，512GB 固态硬盘 |
| 运行硬件环境 | 个人计算机 / 云服务器 / 手机浏览器 |
| 开发操作系统 | Windows 11 |
| 开发工具 | Visual Studio Code、Node.js 24、Microsoft Edge |
| 开发语言 | JavaScript（ES Modules）、HTML5、CSS3 |
| 运行平台 | Windows / macOS / Linux / Android / iOS / 鸿蒙 |
| 运行支持软件 | Node.js 18.17 及以上；Chrome / Edge / Safari / 鸿蒙浏览器 |
| 代码规模 | 约 {total_lines} 行；文档 {pages} 页 |

## 三、软件功能与技术特点

### 3.1 主要功能

1. 手机号 + 图形验证码 + 短信验证码登录，支持微信 / QQ 绑定；
2. 创建寝室 / 教室 / 实验室 / 办公室 / 公共区域房间，生成带有效期的邀请码；
3. 值日记录提交：日期时间、负责人、值日人员、检查人员、三方手写签名、联系电话、最多 9 张现场照片；
4. 服务端自动时间戳，客户端不可伪造；
5. 主理人复核（通过 / 要求整改）与整改重提；
6. Excel / CSV 名单导入，按学号核对姓名，标记姓名不符、学号不在名单、未填学号；
7. 数据看板：本周提交、待复核、连续值日、累计存证、28 天热力图、值日之星；
8. PWA 多端安装，支持离线壳与局域网访问。

### 3.2 技术特点

- 零第三方依赖：Node.js 标准库 + 原生 ES Modules，拷贝即运行；
- 自研 xlsx 解析：ZIP 中央目录 + inflateRaw + SharedStrings + 单元格引用；
- 手写签名：Pointer Events + 压感笔宽 + 二次贝塞尔平滑 + 自动裁白；
- 图片压缩：Canvas 等比压缩，9 张照片控制在 3MB 以内；
- 服务端图形验证码：7 段线段绘制 SVG，HMAC 存储，一次一用；
- 液态玻璃视觉：多层半透明 + backdrop-filter + 渐变描边 + 鼠标跟随高光。

## 四、申请材料清单

- [ ] 软件著作权登记申请表（中国版权保护中心线上填写）
- [ ] 申请人身份证明（身份证正反面扫描件）
- [ ] 源程序文档（本目录 `源程序.docx`，前 30 页 + 后 30 页）
- [ ] 软件说明书 / 用户手册（本目录 `用户操作手册.docx`）
- [ ] 软件样品（可选：安装包或在线演示地址）

## 五、注意事项

1. 申请前需在中国版权保护中心完成实名认证；
2. 源程序与文档需体现同一软件，名称、版本号保持一致；
3. 文档中不得出现与著作权人无关的姓名或单位；
4. 自行申请官方费用较低，代理机构通常收取服务费；
5. 审核周期通常为 30–60 个工作日，可选择加急；
6. 本项目演示照片来自 Unsplash，仅用于界面展示，不构成软件核心内容。

---

版权所有 © 2026 {AUTHOR}（ltx71）。保留所有权利。
"""
    with open(os.path.join(OUT, "申请信息.md"), "w", encoding="utf-8") as handle:
        handle.write(content)

    checklist = f"""# 软著申请材料清单

> 软件：{SOFTWARE} {VERSION}
> 著作权人：{AUTHOR}

## 必交材料

| 序号 | 材料 | 说明 | 本目录文件 |
| --- | --- | --- | --- |
| 1 | 软件著作权登记申请表 | 中国版权保护中心线上填写并打印 | 线上生成 |
| 2 | 身份证明 | 身份证正反面扫描件 | 需自行准备 |
| 3 | 源程序 | 前 30 页 + 后 30 页，每页 50 行，共 60 页 | `源程序.docx` |
| 4 | 软件说明书 | 用户手册，含功能、操作、界面截图 | `用户操作手册.docx` |
| 5 | 软件样品 | 可选，安装包或演示地址 | 本地运行 / GitHub |

## 申请流程

1. 登录中国版权保护中心（register.ccopyright.com.cn），完成实名认证；
2. 选择“软件著作权登记”，填写软件名称、版本号、开发完成日期、权利归属；
3. 上传源程序与说明书 PDF；
4. 提交后等待受理与审查（一般 30–60 个工作日）；
5. 审核通过后下载电子证书。

## 提交前检查

- [ ] 软件名称与版本号在申请表、源程序、手册中完全一致
- [ ] 源程序每页 50 行，页眉含软件名称与版本号
- [ ] 手册含至少 10 张界面截图与操作步骤
- [ ] 文档中无其他单位/作者署名
- [ ] 代码中不含第三方闭源代码
- [ ] 已备份 `data/` 与演示视频

---

版权所有 © 2026 {AUTHOR}（ltx71）。保留所有权利。
"""
    with open(os.path.join(OUT, "材料清单.md"), "w", encoding="utf-8") as handle:
        handle.write(checklist)


def main():
    manual = build_manual()
    source, total, pages = build_source()
    write_info(total, pages)
    print("manual:", manual)
    print("source:", source, "lines:", total, "pages:", pages)


if __name__ == "__main__":
    main()
