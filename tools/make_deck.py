"""生成《净界 CleanBoard》参赛 PPT（16:9，深色液态玻璃风格）。

运行：python tools/make_deck.py
输出：docs/净界CleanBoard-参赛PPT.pptx
"""
from __future__ import annotations

import os

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "docs", "shots")
OUT = os.path.join(ROOT, "docs", "净界CleanBoard-参赛PPT.pptx")

# 色板
BG = RGBColor(0x07, 0x0B, 0x18)
CARD = RGBColor(0x11, 0x1A, 0x2E)
CARD2 = RGBColor(0x0C, 0x14, 0x26)
LINE = RGBColor(0x2A, 0x36, 0x52)
TEXT = RGBColor(0xF3, 0xF7, 0xFF)
MUTED = RGBColor(0xA8, 0xB8, 0xD4)
MINT = RGBColor(0x8B, 0xF0, 0xD2)
BLUE = RGBColor(0x7C, 0xC8, 0xFF)
VIOLET = RGBColor(0xB9, 0xA1, 0xFF)
DARK = RGBColor(0x04, 0x23, 0x1D)

FONT = "微软雅黑"
FONT_NUM = "Segoe UI"

W, H = Inches(13.333), Inches(7.5)


def new_deck() -> Presentation:
    prs = Presentation()
    prs.slide_width = W
    prs.slide_height = H
    return prs


def blank(prs: Presentation):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = BG
    return slide


def text(slide, x, y, w, h, value, size=18, color=TEXT, bold=False,
         align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, font=FONT, spacing=1.15, italic=False):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    lines = value.split("\n")
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        run = p.add_run()
        run.text = line
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
        run.font.name = font
    return box


def rect(slide, x, y, w, h, fill=CARD, line=None, radius=0.08, shape=MSO_SHAPE.ROUNDED_RECTANGLE):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    s.shadow.inherit = False
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
        s.line.width = Pt(1)
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            s.adjustments[0] = radius
        except Exception:
            pass
    return s


def pill(slide, x, y, w, h, label, color=MINT, fill=CARD, size=12):
    rect(slide, x, y, w, h, fill=fill, line=LINE, radius=0.5, shape=MSO_SHAPE.ROUNDED_RECTANGLE)
    text(slide, x, y, w, h, label, size=size, color=color, align=PP_ALIGN.CENTER,
         anchor=MSO_ANCHOR.MIDDLE)


def picture(slide, name, x, y, w, h, border=True):
    path = os.path.join(SHOTS, name)
    if border:
        rect(slide, x - 0.04, y - 0.04, w + 0.08, h + 0.08, fill=CARD2, line=LINE, radius=0.04)
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    return pic


def header(slide, kicker, title, page):
    text(slide, 0.75, 0.42, 6, 0.3, kicker.upper(), size=11, color=MINT, bold=True)
    text(slide, 0.75, 0.72, 11.5, 0.7, title, size=32, bold=True)
    text(slide, 11.6, 0.5, 1.0, 0.3, f"{page:02d}", size=12, color=MUTED, align=PP_ALIGN.RIGHT, font=FONT_NUM)
    text(slide, 11.0, 0.5, 0.5, 0.3, "净界", size=10, color=RGBColor(0x5A, 0x6A, 0x88), align=PP_ALIGN.RIGHT)


def card(slide, x, y, w, h, title, body, color=MINT, title_size=16, body_size=13):
    rect(slide, x, y, w, h, fill=CARD, line=LINE, radius=0.07)
    rect(slide, x + 0.28, y + 0.26, 0.1, 0.28, fill=color, radius=0.5)
    text(slide, x + 0.52, y + 0.2, w - 0.75, 0.35, title, size=title_size, bold=True)
    text(slide, x + 0.28, y + 0.72, w - 0.56, h - 0.9, body, size=body_size, color=MUTED, spacing=1.35)


def footer(slide, page, label="净界 CleanBoard · 版权所有 © 2026 罗天祥（ltx71）"):
    text(slide, 0.75, 7.03, 8.5, 0.25, label, size=9, color=RGBColor(0x5E, 0x6E, 0x8C))


# ============================ 01 封面 ============================
def slide_cover(prs):
    s = blank(prs)
    rect(s, 7.55, 0, 5.78, 7.5, fill=CARD2, line=None, radius=0, shape=MSO_SHAPE.RECTANGLE)
    picture(s, "03-room.png", 7.75, 1.55, 5.35, 4.46, border=False)
    # 左侧光带
    rect(s, 0, 0, 0.09, 7.5, fill=MINT, radius=0, shape=MSO_SHAPE.RECTANGLE)

    pill(s, 0.9, 0.95, 4.2, 0.42, "中国大学生计算机设计大赛 · 软件应用", MINT, CARD)
    text(s, 0.9, 1.75, 6.3, 1.1, "净界 CleanBoard", size=48, bold=True)
    text(s, 0.9, 2.85, 6.4, 0.8, "让每一次值日，都有据可循。", size=24, color=MINT)
    text(s, 0.9, 3.75, 6.0, 1.4,
         "面向高校宿舍 / 教室 / 实验室的值日签到与存证平台\n手写签名 · 现场照片 · 服务端时间戳 · 名单核对",
         size=14, color=MUTED, spacing=1.5)
    text(s, 0.9, 5.55, 5.6, 0.9, "罗天祥  ltx71\n2026 年 12 月", size=13, color=TEXT, spacing=1.5)
    text(s, 0.9, 6.55, 6.4, 0.4, "github.com/ltx71/cleanboard", size=11, color=RGBColor(0x6F, 0x84, 0xA8), font=FONT_NUM)


# ============================ 02 痛点 ============================
def slide_pain(prs):
    s = blank(prs)
    header(s, "Problem", "一张 A4 纸，装不下 8 列值日信息", 2)
    text(s, 0.75, 1.5, 11.8, 0.8, "纸质签到表的问题不是排版，而是责任链缺失：谁值日、谁检查、何时提交、现场如何，四件事没有绑定。",
         size=15, color=MUTED)
    card(s, 0.75, 2.55, 3.8, 2.25, "写不下", "值日人员一多，姓名、电话、签名只能挤在边缘；\n换行、涂改、补写在所难免。", VIOLET)
    card(s, 4.78, 2.55, 3.8, 2.25, "看不清", "手写签名潦草，无法确认是否本人；\n检查人员签字常被代签。", BLUE)
    card(s, 8.81, 2.55, 3.8, 2.25, "查不动", "学院汇总要逐张翻纸录入；\n缺交、漏交只能靠人盯。", MINT)
    rect(s, 0.75, 5.2, 11.86, 1.25, fill=CARD2, line=LINE, radius=0.06)
    text(s, 1.05, 5.38, 0.5, 0.6, "“", size=44, color=MINT, bold=True)
    text(s, 1.55, 5.45, 10.6, 0.8, "我们要的不是把纸表扫描成 PDF，而是让每一次值日都留下可核验的签名、照片与时间。",
         size=16, color=TEXT, italic=True)
    footer(s, 2)


# ============================ 03 方案 ============================
def slide_solution(prs):
    s = blank(prs)
    header(s, "Solution", "五步闭环：建房间 → 邀请码 → 签名提交 → 复核 → 统计", 3)
    steps = [
        ("01", "创建场所", "学院 + 场所编号\n自动生成邀请码"),
        ("02", "成员加入", "手机号验证码登录\n输入邀请码"),
        ("03", "值日存证", "手写签名 + 9 张照片\n自动时间戳"),
        ("04", "主理人复核", "通过 / 要求整改\n填写意见"),
        ("05", "数据沉淀", "热力图 · 完成率\n名单核对"),
    ]
    x = 0.75
    for i, (num, title, body) in enumerate(steps):
        rect(s, x, 1.65, 2.18, 2.2, fill=CARD, line=LINE, radius=0.08)
        text(s, x + 0.2, 1.78, 0.8, 0.4, num, size=13, color=MINT, bold=True, font=FONT_NUM)
        text(s, x + 0.2, 2.15, 1.8, 0.4, title, size=15, bold=True)
        text(s, x + 0.2, 2.62, 1.82, 1.0, body, size=11, color=MUTED, spacing=1.35)
        if i < 4:
            text(s, x + 2.2, 2.55, 0.35, 0.4, "→", size=16, color=MINT)
        x += 2.5

    picture(s, "02-home.png", 1.55, 4.12, 6.4, 2.75)
    card(s, 8.25, 4.12, 4.35, 1.25, "一址多端", "同一套代码，手机、平板、电脑、鸿蒙浏览器均可安装使用，无需上架应用商店。", MINT, 14, 11.5)
    card(s, 8.25, 5.5, 4.35, 1.37, "角色可改名", "主理人 / 值日官可改成寝室长 / 值日生、班长 / 组员，适配不同学院。", BLUE, 14, 11.5)
    footer(s, 3)


# ============================ 04 界面 ============================
def slide_screens(prs):
    s = blank(prs)
    header(s, "Product", "四个界面，覆盖值日全流程", 4)
    shots = [
        ("01-login.png", "登录", "图形验证码 + 短信验证码", 0.75, 1.45),
        ("04-form.png", "记一笔值日", "三类签名 · 9 张照片 · 自动时间戳", 4.85, 1.45),
        ("05-detail.png", "存证详情", "签名、照片与复核结果", 0.75, 4.15),
        ("06-roster.png", "名单核对", "Excel 名单自动比对姓名学号", 4.85, 4.15),
    ]
    for name, title, sub, x, y in shots:
        picture(s, name, x, y, 3.8, 2.15)
        text(s, x, y + 2.2, 3.8, 0.28, title, size=12.5, bold=True)
        text(s, x, y + 2.46, 3.8, 0.26, sub, size=9.5, color=MUTED)
    rect(s, 9.1, 1.45, 3.5, 4.85, fill=CARD, line=LINE, radius=0.06)
    text(s, 9.4, 1.7, 2.9, 0.4, "设计语言", size=16, bold=True, color=MINT)
    text(s, 9.4, 2.2, 2.9, 3.9,
         "液态玻璃\n\n多层半透明 + 背景模糊\n渐变描边 + 镜面高光\n极光背景 + 噪点\n\n深色 / 浅色双主题\n\n移动端底部导航\n桌面端侧栏布局",
         size=11.5, color=MUTED, spacing=1.35)
    footer(s, 4)


# ============================ 05 能力 ============================
def slide_features(prs):
    s = blank(prs)
    header(s, "Capabilities", "六项核心能力，构成责任证据链", 5)
    items = [
        ("手写签名", "Canvas 压感笔宽、二次贝塞尔平滑、自动裁白；手指 / 触控笔 / 鼠标同一套代码。", MINT),
        ("现场照片", "本机相册或拍照，最长边 1600px、JPEG 0.82 压缩，最多 9 张，弱网可传。", BLUE),
        ("服务端时间戳", "提交时间只认服务器，客户端不可伪造；详情页以印章样式展示。", VIOLET),
        ("复核闭环", "通过 / 要求整改 + 意见；整改后可重新提交，状态全程可见。", MINT),
        ("名单核对", "自研 ZIP + XML 解析 xlsx / csv，按学号比对姓名，标出三类问题。", BLUE),
        ("邀请码时效", "1 / 7 / 30 天或永久，到期失效；重置后旧码立即作废。", VIOLET),
    ]
    for i, (title, body, color) in enumerate(items):
        x = 0.75 + (i % 3) * 4.0
        y = 1.55 + (i // 3) * 2.35
        card(s, x, y, 3.8, 2.05, title, body, color, 15, 11.5)
    footer(s, 5)


# ============================ 06 架构 ============================
def slide_arch(prs):
    s = blank(prs)
    header(s, "Architecture", "零依赖全栈：一个 Node 进程，一套 ES Modules", 6)

    layers = [
        (1.4, "客户端 PWA", "液态玻璃 UI · Canvas 签名 · 图片压缩 · Service Worker 离线壳", MINT),
        (2.85, "API 服务", "鉴权 · 校验 · 限流 · 图形验证码 · xlsx 解析 · 统计聚合", BLUE),
        (4.3, "存储", "原子 JSON 快照（临时文件 + rename）· 媒体文件目录", VIOLET),
    ]
    for y, title, body, color in layers:
        rect(s, 0.75, y, 7.4, 1.12, fill=CARD, line=LINE, radius=0.07)
        rect(s, 0.95, y + 0.16, 0.1, 0.8, fill=color, radius=0.5)
        text(s, 1.2, y + 0.16, 2.2, 0.35, title, size=15, bold=True)
        text(s, 1.2, y + 0.56, 6.6, 0.45, body, size=11, color=MUTED)
    for y in (2.56, 4.01):
        text(s, 4.2, y, 0.5, 0.25, "↓", size=16, color=MINT)

    rect(s, 8.45, 1.4, 4.15, 4.3, fill=CARD2, line=LINE, radius=0.06)
    text(s, 8.72, 1.6, 3.6, 0.35, "为什么不用框架？", size=15, bold=True, color=MINT)
    text(s, 8.72, 2.05, 3.6, 3.5,
         "· 现场断网、内网无 registry\n· 依赖安装失败 = 演示事故\n· 评委可逐行审阅\n· 无供应链与授权风险\n\n生产化：存储层已隔离，\n可平滑替换 SQLite / PostgreSQL。",
         size=11.5, color=MUTED, spacing=1.4)
    footer(s, 6)


# ============================ 07 技术 ============================
def slide_tech(prs):
    s = blank(prs)
    header(s, "Engineering", "四个“自己写”的关键实现", 7)
    rows = [
        ("签名", "记录指针坐标 + 压感，二次贝塞尔经过中点；导出时计算包围盒，2 倍分辨率白底 PNG，单张 2–4KB。"),
        ("图片", "createImageBitmap 处理 EXIF 方向，Canvas 等比压缩；服务端校验 PNG / JPEG / WebP 魔数，拒绝伪装文件。"),
        ("Excel", "ZIP 中央目录 → inflateRaw → SharedStrings → 单元格引用；支持姓名/学号表头别名，3000 条上限。"),
        ("验证码", "服务端生成 4 位数字，用 7 段线段绘制 SVG，不输出明文；HMAC 存储，3 分钟过期，一次一用。"),
    ]
    y = 1.55
    for i, (title, body) in enumerate(rows):
        rect(s, 0.75, y, 11.85, 1.15, fill=CARD if i % 2 == 0 else CARD2, line=LINE, radius=0.06)
        text(s, 0.98, y + 0.3, 0.9, 0.5, f"0{i+1}", size=18, color=MINT, bold=True, font=FONT_NUM)
        text(s, 1.85, y + 0.18, 1.3, 0.4, title, size=14, bold=True)
        text(s, 3.15, y + 0.16, 9.2, 0.9, body, size=11, color=MUTED, spacing=1.3)
        y += 1.26
    footer(s, 7)


# ============================ 08 安全 ============================
def slide_security(prs):
    s = blank(prs)
    header(s, "Security", "把“防代签、防刷、防越权”写进代码", 8)
    rows = [
        ("短信轰炸 / 脚本注册", "图形验证码 + 单手机号 60s 限流 + IP 40 次/小时"),
        ("验证码爆破", "5 次错误锁定；验证码 5 分钟过期，HMAC 存储"),
        ("会话伪造", "HMAC-SHA256 签名 + timingSafeEqual 比较"),
        ("越权访问房间", "每个接口校验成员身份；管理操作校验 ownerId"),
        ("恶意上传", "仅图片、魔数校验、单图 4MB、随机文件名"),
        ("XSS / 点击劫持", "用户内容 textContent；CSP + frame-ancestors 'none'"),
    ]
    y = 1.5
    for i, (threat, fix) in enumerate(rows):
        rect(s, 0.75, y, 5.3, 0.72, fill=CARD, line=LINE, radius=0.05)
        text(s, 0.95, y + 0.2, 4.9, 0.35, threat, size=12, color=TEXT)
        text(s, 6.25, y + 0.2, 0.45, 0.35, "→", size=13, color=MINT)
        rect(s, 6.75, y, 5.85, 0.72, fill=CARD2, line=LINE, radius=0.05)
        text(s, 6.95, y + 0.2, 5.45, 0.35, fix, size=11.5, color=MINT)
        y += 0.82

    text(s, 0.75, 6.45, 11.8, 0.4, "40 项端到端断言覆盖认证、邀请码、名单、签名、照片上限、越权与复核闭环。",
         size=11, color=MUTED)
    footer(s, 8)


# ============================ 09 场景 ============================
def slide_scenarios(prs):
    s = blank(prs)
    header(s, "Scenarios", "不止寝室：一套系统，三类场所", 9)
    scenes = [
        ("寝室", "寝室长 / 值日生", "每日轮值、周末大扫除、卫生检查", "301 寝室值日组"),
        ("教室", "班长 / 值日组", "课后打扫、考场布置、晚自习值日", "教三 204 值日组"),
        ("实验室", "实验室负责人", "实验后清理、危废归位、安全检查", "B302 实验室值日组"),
    ]
    for i, (title, role, desc, sample) in enumerate(scenes):
        x = 0.75 + i * 4.0
        rect(s, x, 1.55, 3.8, 2.75, fill=CARD, line=LINE, radius=0.07)
        text(s, x + 0.3, 1.75, 3.2, 0.5, title, size=20, bold=True, color=MINT)
        text(s, x + 0.3, 2.3, 3.2, 0.35, role, size=11, color=BLUE)
        text(s, x + 0.3, 2.78, 3.2, 1.0, desc, size=11.5, color=MUTED, spacing=1.4)
        text(s, x + 0.3, 3.78, 3.2, 0.3, sample, size=10, color=RGBColor(0x6F, 0x84, 0xA8))

    rect(s, 0.75, 4.6, 11.85, 1.55, fill=CARD2, line=LINE, radius=0.06)
    text(s, 1.05, 4.78, 3.0, 0.4, "三方价值", size=13, bold=True, color=MINT)
    text(s, 1.05, 5.2, 3.4, 0.75, "值日生：30 秒提交\n主理人：一眼看清谁没交", size=11, color=MUTED, spacing=1.5)
    text(s, 4.7, 5.2, 3.4, 0.75, "学院：名单核对 + 完成率\n宿管：异常记录可追溯", size=11, color=MUTED, spacing=1.5)
    text(s, 8.4, 5.2, 3.9, 0.75, "数据：本周提交 / 连续天数 / 28 天热力图 / 值日之星", size=11, color=MUTED, spacing=1.5)
    footer(s, 9)


# ============================ 10 结尾 ============================
def slide_end(prs):
    s = blank(prs)
    rect(s, 0, 0, 13.333, 7.5, fill=BG, radius=0, shape=MSO_SHAPE.RECTANGLE)
    rect(s, 0, 6.6, 13.333, 0.06, fill=MINT, radius=0, shape=MSO_SHAPE.RECTANGLE)
    text(s, 0.9, 1.2, 8, 0.4, "THANK YOU", size=13, color=MINT, bold=True, font=FONT_NUM)
    text(s, 0.9, 1.75, 9, 1.0, "让值日这件小事，", size=40, bold=True)
    text(s, 0.9, 2.7, 9, 1.0, "做得清清楚楚。", size=40, bold=True, color=MINT)
    text(s, 0.9, 3.95, 8.5, 1.0,
         "开源仓库：github.com/ltx71/cleanboard\n演示：node server/index.js → http://localhost:8787",
         size=13, color=MUTED, spacing=1.6)
    text(s, 0.9, 5.55, 11, 0.9,
         "下一步：真实短信与微信 OAuth · SQLite 适配 · 学期报表明细 · 软著申请 · 学院试点",
         size=11, color=RGBColor(0x8A, 0x9B, 0xBA))
    text(s, 0.9, 6.85, 11.5, 0.3, "© 2026 罗天祥（ltx71）· 保留所有权利 · 净界 CleanBoard", size=10, color=RGBColor(0x5E, 0x6E, 0x8C))


def main():
    prs = new_deck()
    slide_cover(prs)
    slide_pain(prs)
    slide_solution(prs)
    slide_screens(prs)
    slide_features(prs)
    slide_arch(prs)
    slide_tech(prs)
    slide_security(prs)
    slide_scenarios(prs)
    slide_end(prs)
    prs.save(OUT)
    print("saved", OUT, "slides:", len(prs.slides))


if __name__ == "__main__":
    main()
